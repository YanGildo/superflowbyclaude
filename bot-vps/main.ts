// Robô do Telegram rodando na VPS: o mesmo código da função "telegram" do Supabase (edge-dist/telegram.js).
// Servidor sempre ligado = sem "partida a frio". O trabalho depois da resposta segue em segundo plano, como no Supabase.
import QRCode from "npm:qrcode@1.5.4";
const g = globalThis as unknown as { __SF_QR: unknown; EdgeRuntime: unknown };
g.__SF_QR = QRCode;
g.EdgeRuntime = { waitUntil: (p: Promise<unknown>) => p.catch((e) => console.error("segundo plano", (e as Error).message)) };
await import("./telegram.js");
