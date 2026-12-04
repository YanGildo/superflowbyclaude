// Edge Function "telegram" — vendas pelo Telegram com PIX.
//   POST /telegram/tg/<bot_id>       webhook do Telegram (confere o cabeçalho secreto)
//   POST /telegram/pay/<gateway_id>  webhook do gateway (confere a assinatura; confirma na API antes de liberar)
//   POST /telegram/admin             ações do painel (só logado + admin do espaço)
//   POST /telegram/ingest            robô próprio manda leads, cliques e vendas (chave de integração do robô)
//   POST /telegram/cron              agendador: renovação, expulsão, PIX expirado (senha do cofre)
// Tokens e chaves ficam no cofre (Vault). Nada disso vai para o navegador.
import { corsFor, handleAdmin } from "./admin.ts";
import { db } from "./db.ts";
import { handleTelegram } from "./bot.ts";
import { handlePay } from "./pay.ts";
import { handleCron } from "./cron.ts";
import { handleIngest } from "./ingest.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsFor(req) });
  if (req.method !== "POST") return new Response("ok");
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  const i = parts.indexOf("telegram");
  const [route, id] = parts.slice(i + 1);
  const uuid = /^[0-9a-f-]{36}$/i.test(id ?? "");
  // Limite de avisos de pagamento por IP (120/min): segura robôs tentando adivinhar ou sobrecarregar.
  if (route === "pay") {
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "sem-ip";
    const { data: ok } = await db.rpc("rate_ok", { _key: `pay:${ip}`, _max: 120, _secs: 60 });
    if (ok === false) return new Response("muitos pedidos", { status: 429 });
  }
  try {
    if (route === "tg" && uuid) return await handleTelegram(req, id);
    if (route === "pay" && uuid) return await handlePay(req, id);
    if (route === "admin") return await handleAdmin(req);
    if (route === "ingest") return await handleIngest(req);
    if (route === "cron") return await handleCron(req);
  } catch (e) {
    console.error(route, (e as Error).message);
    return new Response("erro", { status: 500 });
  }
  return new Response("rota desconhecida", { status: 404 });
});
