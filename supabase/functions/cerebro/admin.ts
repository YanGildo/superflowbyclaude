// Segundo cérebro · ações do painel (só a pessoa logada, sobre o próprio robô): /cerebro/admin
// save_token · save_ai_key · link · status · test_summary · reset_webhook
import Anthropic from "npm:@anthropic-ai/sdk@1.20.0";
import { MODEL } from "./ai.ts";
import { asUser, brainToken, COMMANDS, db, SUPABASE_URL, tg, webhookSecret, type Any, type Brain } from "./db.ts";
import { summaryView } from "./views.ts";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const TOKEN_RE = /^\d+:[\w-]{20,}$/;

async function mine(auth: string): Promise<Brain> {
  const { data: id, error } = await asUser(auth).rpc("brain_setup");
  if (error || !id) throw new Error(error?.message ?? "Entre na sua conta.");
  const { data } = await db.from("brain_bots").select("*").eq("id", id).single();
  return data as Brain;
}

async function setWebhook(b: Brain, token: string) {
  await tg(token, "setWebhook", {
    url: `${SUPABASE_URL}/functions/v1/cerebro/tg/${b.id}`, secret_token: await webhookSecret(b.id),
    allowed_updates: ["message", "callback_query"], drop_pending_updates: true,
  });
  await tg(token, "setMyCommands", { commands: COMMANDS });
  await db.from("brain_bots").update({ webhook_set_at: new Date().toISOString(), last_error: null }).eq("id", b.id);
}

async function saveToken(auth: string, token: string) {
  token = String(token ?? "").trim();
  if (!TOKEN_RE.test(token)) throw new Error("Token inválido. Copie o token inteiro que o @BotFather mandou.");
  const b = await mine(auth);
  const me: Any = await tg(token, "getMe").catch(() => { throw new Error("O Telegram recusou esse token."); });
  const { data: sales } = await db.from("bots").select("id").eq("telegram_bot_id", me.id).limit(1).maybeSingle();
  if (sales) throw new Error(`O @${me.username} já é um robô de vendas no Superflow. Crie um bot novo no @BotFather só para o Segundo cérebro.`);
  const { data: other } = await db.from("brain_bots").select("id").eq("telegram_bot_id", me.id).neq("id", b.id).limit(1).maybeSingle();
  if (other) throw new Error(`O @${me.username} já está ligado a outra conta.`);
  const { error } = await asUser(auth).rpc("brain_store_token", { _value: token });
  if (error) throw new Error(error.message);
  const changed = b.telegram_bot_id !== me.id;
  await db.from("brain_bots").update({
    telegram_bot_id: me.id, username: me.username,
    // Bot novo: a conta ligada antes não vale mais.
    ...(changed ? { tg_user_id: null, chat_id: null, state: {}, last_update_id: 0 } : {}),
  }).eq("id", b.id);
  await setWebhook({ ...b, telegram_bot_id: me.id }, token);
  return { username: me.username };
}

/** Chave da API do Claude: confere com a Anthropic (consulta grátis do modelo) e guarda no cofre. */
async function saveAiKey(auth: string, key: string) {
  key = String(key ?? "").trim();
  if (!/^sk-ant-[\w-]{20,}$/.test(key)) throw new Error("Chave inválida. Ela começa com sk-ant- (copie inteira no console da Anthropic).");
  await mine(auth);
  try { await new Anthropic({ apiKey: key, maxRetries: 1 }).models.retrieve(MODEL); } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new Error("A Anthropic recusou essa chave.");
    throw e;
  }
  const { error } = await asUser(auth).rpc("brain_store_ai_key", { _value: key });
  if (error) throw new Error(error.message);
  return { ok: true };
}

async function link(auth: string) {
  const b = await mine(auth);
  if (!b.username) throw new Error("Salve o token do bot primeiro.");
  const { data: code, error } = await asUser(auth).rpc("brain_link_code");
  if (error) throw new Error(error.message);
  return { code, url: `https://t.me/${b.username}?start=${code}` };
}

async function status(auth: string) {
  const b = await mine(auth);
  if (!b.token_secret_id) return { ok: false, reason: "sem_token" };
  const info: Any = await tg(await brainToken(b), "getWebhookInfo");
  const want = `${SUPABASE_URL}/functions/v1/cerebro/tg/${b.id}`;
  return { ok: info.url === want, pending: info.pending_update_count ?? 0, last_error: info.last_error_message ?? null };
}

async function testSummary(auth: string) {
  const b = await mine(auth);
  if (!b.chat_id) throw new Error("Ligue o robô à sua conta do Telegram primeiro.");
  const v = await summaryView(b);
  await tg(await brainToken(b), "sendMessage", {
    chat_id: b.chat_id, text: v.text, parse_mode: "HTML", ...(v.buttons.length ? { reply_markup: { inline_keyboard: v.buttons } } : {}),
  });
  return { sent: true };
}

export async function handleAdmin(req: Request): Promise<Response> {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth) return json({ error: "Entre na sua conta." }, 401);
  const { data: u } = await asUser(auth).auth.getUser();
  if (!u?.user) return json({ error: "Entre na sua conta." }, 401);
  const b: Any = await req.json().catch(() => ({}));
  try {
    if (b.action === "save_token") return json(await saveToken(auth, b.token));
    if (b.action === "save_ai_key") return json(await saveAiKey(auth, b.key));
    if (b.action === "link") return json(await link(auth));
    if (b.action === "status") return json(await status(auth));
    if (b.action === "test_summary") return json(await testSummary(auth));
    if (b.action === "reset_webhook") { const me = await mine(auth); await setWebhook(me, await brainToken(me)); return json({ ok: true }); }
    return json({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
}
