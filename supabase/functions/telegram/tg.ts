// Chamadas à API do Telegram (Bot API).
import QRCode from "npm:qrcode@1.5.4";

const API = "https://api.telegram.org";

// deno-lint-ignore no-explicit-any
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
export async function sendQr(token: string, chatId: number, code: string, caption: string) {
  const png: Uint8Array = await QRCode.toBuffer(code, { type: "png", width: 480, margin: 2 });
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("caption", caption);
  form.append("photo", new Blob([new Uint8Array(png)], { type: "image/png" }), "pix.png");
  const r = await fetch(`${API}/bot${token}/sendPhoto`, { method: "POST", body: form });
  const b = await r.json().catch(() => ({}));
  if (!b?.ok) throw new Error(b?.description ?? "sendPhoto falhou");
}

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const brl = (n: number) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Manda até 3 mídias (foto, vídeo, áudio) por link. Fotos e vídeos juntos viram um álbum. */
export async function sendMedia(token: string, chatId: number, media: { url: string; type: string }[]) {
  const list = media.filter((m) => m?.url).slice(0, 3);
  const visual = list.filter((m) => m.type !== "audio");
  if (visual.length > 1) {
    await tg(token, "sendMediaGroup", { chat_id: chatId, media: visual.map((m) => ({ type: m.type === "video" ? "video" : "photo", media: m.url })) });
  } else if (visual.length === 1) {
    const m = visual[0];
    await tg(token, m.type === "video" ? "sendVideo" : "sendPhoto", { chat_id: chatId, [m.type === "video" ? "video" : "photo"]: m.url });
  }
  for (const a of list.filter((m) => m.type === "audio")) await tg(token, "sendAudio", { chat_id: chatId, audio: a.url });
}
