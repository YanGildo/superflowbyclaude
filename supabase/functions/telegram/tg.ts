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
