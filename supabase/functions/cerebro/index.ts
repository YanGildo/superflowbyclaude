// Edge Function "cerebro" — Segundo cérebro: robô de Telegram só do dono.
//   POST /cerebro/tg/<id>   webhook do Telegram (confere o cabeçalho secreto e a conta ligada)
//   POST /cerebro/admin     ações do painel (só logado, sobre o próprio robô)
//   POST /cerebro/cron      lembretes e resumo diário (senha do cofre)
// O token do bot fica no cofre (Vault). Nada disso vai para o navegador.
import { CORS, handleAdmin } from "./admin.ts";
import { handleTelegram } from "./bot.ts";
import { handleCron } from "./cron.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return new Response("ok");
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  const [route, id] = parts.slice(parts.indexOf("cerebro") + 1);
  try {
    if (route === "tg" && /^[0-9a-f-]{36}$/i.test(id ?? "")) return await handleTelegram(req, id);
    if (route === "admin") return await handleAdmin(req);
    if (route === "cron") return await handleCron(req);
  } catch (e) {
    console.error(route, (e as Error).message);
    return new Response("erro", { status: 500 });
  }
  return new Response("rota desconhecida", { status: 404 });
});
