// Edge Function "telegram" — vendas pelo Telegram com PIX.
//   POST /telegram/tg/<bot_id>       webhook do Telegram (confere o cabeçalho secreto)
//   POST /telegram/pay/<gateway_id>  webhook do gateway (confere a assinatura; confirma na API antes de liberar)
//   POST /telegram/admin             ações do painel (só logado + admin do espaço)
//   POST /telegram/cron              agendador: renovação, expulsão, PIX expirado (senha do cofre)
// Tokens e chaves ficam no cofre (Vault). Nada disso vai para o navegador.
import { CORS, handleAdmin } from "./admin.ts";
import { handleTelegram } from "./bot.ts";
import { handlePay } from "./pay.ts";
import { handleCron } from "./cron.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return new Response("ok");
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  const i = parts.indexOf("telegram");
  const [route, id] = parts.slice(i + 1);
  const uuid = /^[0-9a-f-]{36}$/i.test(id ?? "");
  try {
    if (route === "tg" && uuid) return await handleTelegram(req, id);
    if (route === "pay" && uuid) return await handlePay(req, id);
    if (route === "admin") return await handleAdmin(req);
    if (route === "cron") return await handleCron(req);
  } catch (e) {
    console.error(route, (e as Error).message);
    return new Response("erro", { status: 500 });
  }
  return new Response("rota desconhecida", { status: 404 });
});
