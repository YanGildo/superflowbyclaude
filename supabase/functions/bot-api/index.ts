// Edge Function "bot-api" — robôs próprios (feitos fora do Superflow).
//   POST /bot-api/ingest  o robô manda leads, cliques, vendas e eventos (chave de integração do robô)
//   POST /bot-api/admin   painel (só logado + admin do espaço): create_external · set_external · api_key · revoke_api_key
// Nunca liga webhook nem responde no Telegram: o robô continua no código da pessoa.
import { asUser, db, loadBot, SUPABASE_URL, type Bot } from "./db.ts";
import { handleIngest, newApiKey, revokeApiKey } from "./ingest.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const EXTRA = (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);

/** Só o site do Superflow (e as prévias da Vercel) chama o painel pelo navegador. Igual à função "telegram". */
function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin");
  const ok = !!o && (EXTRA.includes(o) || /^https:\/\/superflowbyclaude(-[a-z0-9-]+)?\.vercel\.app$/.test(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));
  return { ...(ok ? { "Access-Control-Allow-Origin": o as string } : {}), Vary: "Origin", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
}

/** Erros do banco não vão crus para a tela. */
const INTERNAL = /violates|relation |column |syntax error|duplicate key|permission denied for|function .* does not exist|null value in|invalid input syntax|JWT|PGRST/i;
const publicMessage = (e: unknown) => {
  const m = (e as Error)?.message ?? "Erro";
  if (INTERNAL.test(m)) { console.error("interno", m); return "Não consegui concluir agora. Tente de novo em instantes."; }
  return m;
};

async function canManage(auth: string, ws: string) {
  const { data, error } = await asUser(auth).rpc("is_manager", { _ws: ws });
  if (error || data !== true) throw new Error("Só quem administra o espaço pode fazer isso.");
}

async function tgCall(token: string, method: string, body: Any = {}) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!j?.ok) throw new Error(j?.description ?? `Telegram ${method} falhou`);
  return j.result;
}

/** Robô próprio sem token: só nome e @. */
async function createExternal(auth: string, b: Any) {
  const name = String(b.name ?? "").trim();
  const username = String(b.username ?? "").trim().replace(/^@/, "") || null;
  if (!name && !username) throw new Error("Dê um nome ao robô (ou o @ dele).");
  if (username && !/^[A-Za-z0-9_]{4,32}$/.test(username)) throw new Error("Esse @ não parece de um bot do Telegram.");
  const { data: row, error } = await asUser(auth).from("bots").insert({
    workspace_id: b.workspace_id, business_id: b.business_id ?? null, name: name || `@${username}`, username, mode: "externo",
  }).select("id").single();
  if (error) throw new Error(error.message);
  return { id: row.id, username: username ?? name, mode: "externo" };
}

/** Vira robô próprio. Se o webhook do robô estiver apontando para o Superflow, solta (o código da pessoa assume). Não mexe em webhook de outro sistema. */
async function setExternal(bot: Bot) {
  await db.from("bots").update({ mode: "externo", webhook_set_at: null, status: "inativo" }).eq("id", bot.id);
  if (!bot.token_secret_id) return { mode: "externo" };
  const { data: token } = await db.rpc("tg_read_secret", { _secret: bot.token_secret_id });
  if (!token) return { mode: "externo" };
  const ours = `${SUPABASE_URL}/functions/v1/telegram/tg/${bot.id}`;
  const info = await tgCall(String(token), "getWebhookInfo").catch(() => null);
  if (info?.url === ours) await tgCall(String(token), "deleteWebhook", { drop_pending_updates: false });
  return { mode: "externo", released: info?.url === ours };
}

async function handleAdmin(req: Request, json: (b: unknown, s?: number) => Response) {
  const auth = req.headers.get("authorization") ?? "";
  const { data: who } = await asUser(auth).auth.getUser();
  if (!who?.user) return json({ error: "Faça login de novo." }, 401);
  const { data: okRate } = await db.rpc("rate_ok", { _key: `botapi:${who.user.id}`, _max: 30, _secs: 60 });
  if (okRate === false) return json({ error: "Muitas ações seguidas. Espere um minuto." }, 429);
  const b: Any = await req.json().catch(() => ({}));
  if (b.action === "create_external") {
    await canManage(auth, String(b.workspace_id ?? ""));
    return json(await createExternal(auth, b));
  }
  const bot = b.bot_id ? await loadBot(String(b.bot_id)) : null;
  if (!bot) return json({ error: "Robô não encontrado." }, 404);
  await canManage(auth, bot.workspace_id);
  if (b.action === "set_external") return json(await setExternal(bot));
  if (bot.mode !== "externo") return json({ error: "A chave de integração é só para robô próprio. Edite o robô e escolha \"Robô próprio\"." }, 400);
  if (b.action === "api_key") return json(await newApiKey(bot));
  if (b.action === "revoke_api_key") return json(await revokeApiKey(bot));
  return json({ error: "Ação desconhecida." }, 400);
}

Deno.serve(async (req) => {
  const headers = cors(req);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return new Response("ok");
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...headers } });
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  const route = parts[parts.indexOf("bot-api") + 1];
  try {
    if (route === "ingest") return await handleIngest(req);
    if (route === "admin") return await handleAdmin(req, json);
  } catch (e) {
    return json({ error: publicMessage(e) }, 400);
  }
  return json({ error: "rota desconhecida" }, 404);
});
