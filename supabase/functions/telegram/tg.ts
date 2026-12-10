// Chamadas à API do Telegram (Bot API).
import QRCode from "npm:qrcode@1.5.4";
import { db } from "./db.ts";

const API = "https://api.telegram.org";

// deno-lint-ignore no-explicit-any
import { videoExtra } from "./vdims.ts";
export async function tg<T = any>(token: string, method: string, payload: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch(`${API}/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const b = await r.json().catch(() => ({}));
  if (!b?.ok) throw new Error(b?.description ?? `Telegram ${method} falhou (${r.status})`);
  return b.result as T;
}

/** Manda a imagem do QR Code do PIX (gerada aqui, sem serviço externo). */
export async function sendQr(token: string, chatId: number, code: string, caption: string, extra: Record<string, unknown> = {}) {
  const png: Uint8Array = await QRCode.toBuffer(code, { type: "png", width: 480, margin: 2 });
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("caption", caption);
  for (const [k, v] of Object.entries(extra)) form.append(k, typeof v === "string" ? v : JSON.stringify(v));
  form.append("photo", new Blob([new Uint8Array(png)], { type: "image/png" }), "pix.png");
  const r = await fetch(`${API}/bot${token}/sendPhoto`, { method: "POST", body: form });
  const b = await r.json().catch(() => ({}));
  if (!b?.ok) throw new Error(b?.description ?? "sendPhoto falhou");
}

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const brl = (n: number) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// deno-lint-ignore no-explicit-any
type Any = any;
const FIELD: Record<string, string> = { photo: "photo", video: "video", audio: "audio" };
/** file_id que o Telegram devolveu para a mídia (foto: o maior tamanho). */
export const fileIdOf = (msg: Any, type: string): string | null =>
  (type === "photo" ? msg?.photo?.at?.(-1)?.file_id : msg?.[FIELD[type] ?? "document"]?.file_id) ?? null;

/** Cache de mídias: depois da 1ª vez, o robô reenvia pelo file_id (na hora, sem o Telegram baixar o arquivo de novo). */
export async function cachedIds(botKey: string, urls: string[]) {
  if (!urls.length) return new Map<string, string>();
  const { data } = await db.from("tg_media_cache").select("url,file_id").eq("bot_key", botKey).in("url", urls);
  return new Map((data ?? []).map((r: Any) => [r.url as string, r.file_id as string]));
}
export async function remember(botKey: string, url: string, fileId: string | null) {
  if (fileId) await db.from("tg_media_cache").upsert({ bot_key: botKey, url, file_id: fileId }).then(() => undefined, () => undefined);
}

/** Manda até 3 mídias (foto, vídeo, áudio). Fotos e vídeos juntos viram um álbum. Devolve os ids das mensagens enviadas. */
export async function sendMedia(token: string, chatId: number, media: { url: string; type: string }[], extra: Record<string, unknown> = {}): Promise<number[]> {
  const list = media.filter((m) => m?.url).slice(0, 3);
  const key = token.split(":")[0];
  const ids = await cachedIds(key, list.map((m) => m.url)).catch(() => new Map<string, string>());
  const src = (m: { url: string }) => ids.get(m.url) ?? m.url;
  const sent: number[] = [];
  const visual = list.filter((m) => m.type !== "audio");
  if (visual.length > 1) {
    const r = await tg<Any[]>(token, "sendMediaGroup", { chat_id: chatId, ...extra, media: await Promise.all(visual.map(async (m) => ({ type: m.type === "video" ? "video" : "photo", media: src(m), ...(await videoExtra(m)) }))) });
    for (const [i, msg] of (r ?? []).entries()) {
      sent.push(msg.message_id);
      if (!ids.has(visual[i].url)) await remember(key, visual[i].url, fileIdOf(msg, visual[i].type === "video" ? "video" : "photo"));
    }
  } else if (visual.length === 1) {
    const m = visual[0], type = m.type === "video" ? "video" : "photo";
    const r = await tg<Any>(token, type === "video" ? "sendVideo" : "sendPhoto", { chat_id: chatId, ...extra, [type]: src(m), ...(await videoExtra(m)) });
    sent.push(r.message_id);
    if (!ids.has(m.url)) await remember(key, m.url, fileIdOf(r, type));
  }
  for (const a of list.filter((m) => m.type === "audio")) {
    const r = await tg<Any>(token, "sendAudio", { chat_id: chatId, ...extra, audio: src(a) });
    sent.push(r.message_id);
    if (!ids.has(a.url)) await remember(key, a.url, fileIdOf(r, "audio"));
  }
  return sent;
}
