// Ações do painel (só pessoa logada que administra o espaço): /telegram/admin
// create_bot · delete_bot · cache_media · cache_status · set_commands · save_bot_token · set_mode · reset_webhook · bot_status · save_gateway_keys · refresh_groups · test_gateway · send_message
// test_charge (PIX de verdade, valor escolhido, para a conta de teste) · set_test_lead (liga/desliga a conta de teste) · run_block (▶ do quadro: manda o bloco salvo para as contas de teste)
import { applyCommands } from "./commands.ts";
import { asUser, botToken, db, loadBot, loadFlow, loadGateway, logMessage, SUPABASE_URL, webhookSecret, type Bot, type Flow } from "./db.ts";
import { ctxFor, run } from "./board.ts";
import { setTestMenu } from "./testmode.ts";
import { testCharge } from "./testcharge.ts";
import { test as testGatewayKey } from "./gateways.ts";
import { tg } from "./tg.ts";
import { testWebhook } from "./webhooks.ts";
import { cacheFlow } from "./cache.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const UPDATES = ["message", "callback_query", "my_chat_member", "chat_member"];

async function canManage(auth: string, ws: string) {
  const { data, error } = await asUser(auth).rpc("is_manager", { _ws: ws });
  if (error || data !== true) throw new Error("Só quem administra o espaço pode fazer isso.");
}

// TG_WEBHOOK_BASE (opcional): o robô responde de outro servidor (ex.: a VPS, https://bot.seudominio.com). Vazio = Supabase.
const HOOK_BASE = (Deno.env.get("TG_WEBHOOK_BASE") ?? "").replace(/\/+$/, "") || `${SUPABASE_URL}/functions/v1`;

// O Telegram chama de Amsterdã; sem isto a função roda em Frankfurt e cada consulta ao banco (São Paulo) custa ~200 ms.
const HOOK_REGION = Deno.env.get("TG_WEBHOOK_BASE") ? "" : `?forceFunctionRegion=${Deno.env.get("TG_FUNCTION_REGION") ?? "sa-east-1"}`;
const ourUrl = (bot: Bot) => `${HOOK_BASE}/telegram/tg/${bot.id}${HOOK_REGION}`;
/** É o nosso endereço (com ou sem a região fixa: webhooks antigos não tinham). */
const isOurs = (bot: Bot, url?: string) => !!url && url.split("?")[0] === ourUrl(bot).split("?")[0];
async function setWebhook(bot: Bot, token: string) {
  await tg(token, "setWebhook", {
    url: ourUrl(bot), secret_token: await webhookSecret(bot.id),
    allowed_updates: UPDATES, drop_pending_updates: true,
  });
  await db.from("bots").update({ webhook_set_at: new Date().toISOString(), status: "ativo", last_error: null }).eq("id", bot.id);
}

const TOKEN_RE = /^\d+:[\w-]{20,}$/;

/** O mesmo bot do Telegram não pode estar em dois robôs do Superflow. Explica qual é o outro. */
async function notTaken(me: Any, ws: string, selfId: string | null) {
  let q = db.from("bots").select("id,name,workspace_id").eq("telegram_bot_id", me.id);
  if (selfId) q = q.neq("id", selfId);
  const { data: other } = await q.limit(1).maybeSingle();
  if (!other) return;
  if (other.workspace_id === ws) throw new Error(`Esse token é do @${me.username}, que já está cadastrado aqui como "${other.name}". Para vender com ele, abra esse robô em Meus robôs › Editar › "Vender pelo Superflow". Para um robô novo, crie outro bot no @BotFather.`);
  throw new Error(`O @${me.username} já está ligado a outro espaço do Superflow. Use um bot novo do @BotFather.`);
}

/** Robô novo já com o token: confere o token no Telegram, cria o cadastro e guarda o token no cofre. Nome em branco = nome do bot no Telegram. */
async function createBot(auth: string, b: Any) {
  const token = String(b.token ?? "").trim();
  if (!TOKEN_RE.test(token)) throw new Error("Esse não parece um token do BotFather (formato 123456:ABC...).");
  const me = await tg<Any>(token, "getMe").catch(() => { throw new Error("O Telegram recusou esse token. Copie de novo do @BotFather."); });
  await notTaken(me, b.workspace_id, null);
  const { data: row, error } = await asUser(auth).from("bots").insert({
    workspace_id: b.workspace_id, business_id: b.business_id ?? null, name: String(b.name ?? "").trim() || me.first_name || me.username,
    default_flow_id: b.default_flow_id || null, gateway_id: b.gateway_id || null, mode: "registro",
  }).select("*").single();
  if (error) throw new Error(error.message);
  try {
    await saveBotToken(auth, { bot_id: row.id, token });
  } catch (e) {
    await db.from("bots").delete().eq("id", row.id);
    throw e;
  }
  const fresh = b.mode === "ativo" ? await loadBot(row.id) : null;
  if (fresh) await setMode(fresh, "ativo");
  return { id: row.id, username: me.username, mode: b.mode === "ativo" ? "ativo" : "registro" };
}

async function saveBotToken(auth: string, b: Any) {
  const bot = await loadBot(b.bot_id);
  if (!bot) throw new Error("Robô não encontrado.");
  const token = String(b.token ?? "").trim();
  if (!TOKEN_RE.test(token)) throw new Error("Esse não parece um token do BotFather (formato 123456:ABC...).");
  // Confere o token com o Telegram antes de guardar.
  const me = await tg<Any>(token, "getMe").catch(() => { throw new Error("O Telegram recusou esse token. Copie de novo do @BotFather."); });
  await notTaken(me, bot.workspace_id, bot.id);
  const { error } = await asUser(auth).rpc("tg_store_secret", { _kind: "bot_token", _id: bot.id, _value: token });
  if (error) throw new Error(error.message);
  const { error: upErr } = await db.from("bots").update({ username: me.username, telegram_bot_id: me.id, name: bot.name || me.first_name }).eq("id", bot.id);
  if (upErr) throw new Error(upErr.message);
  // Robô "só registro": guarda o token e os dados, mas NÃO liga o webhook (não tira o robô do outro sistema).
  if (bot.mode === "ativo") await setWebhook({ ...bot }, token);
  return { username: me.username, mode: bot.mode ?? "registro" };
}

const hostOf = (url: string) => { try { return new URL(url).host; } catch { return null; } };

/** Liga (o Superflow responde) ou deixa só como registro (devolve o robô: tira o webhook do Superflow). */
async function setMode(bot: Bot, mode: string) {
  if (mode !== "ativo" && mode !== "registro") throw new Error("Modo inválido.");
  await db.from("bots").update({ mode }).eq("id", bot.id);
  const token = bot.token_secret_id ? await botToken(bot) : null;
  if (!token) return { mode };
  if (mode === "ativo") { await setWebhook(bot, token); return { mode }; }
  const info = await tg<Any>(token, "getWebhookInfo");
  // Só mexe se o robô estiver apontando para o Superflow; se já estiver em outro sistema, deixa como está.
  if (isOurs(bot, info.url)) await tg(token, "deleteWebhook", { drop_pending_updates: false });
  await db.from("bots").update({ webhook_set_at: null, status: "inativo" }).eq("id", bot.id);
  return { mode, released: isOurs(bot, info.url) };
}

/** Remove o robô do Superflow: devolve o robô no Telegram (tira o webhook do Superflow), mantém os fluxos e os pagamentos. */
async function deleteBot(bot: Bot) {
  if (bot.token_secret_id) await setMode(bot, "registro").catch((e) => console.error("remover robô", (e as Error).message));
  await db.from("bot_flows").update({ bot_id: null }).eq("bot_id", bot.id);
  const { error } = await db.from("bots").delete().eq("id", bot.id);
  if (error) throw new Error(error.message);
  return { ok: true };
}

async function botStatus(bot: Bot) {
  const token = await botToken(bot);
  const info = await tg<Any>(token, "getWebhookInfo");
  const connected = isOurs(bot, info.url);
  return {
    connected, pending: info.pending_update_count ?? 0, mode: bot.mode ?? "registro",
    // Onde o robô está ligado hoje (só o endereço do site, sem o resto do link).
    elsewhere: !connected && info.url ? hostOf(info.url) : null,
    last_error: info.last_error_message ?? null,
    last_error_at: info.last_error_date ? new Date(info.last_error_date * 1000).toISOString() : null,
  };
}

async function refreshGroups(bot: Bot) {
  const token = await botToken(bot);
  const { data: groups } = await db.from("vip_groups").select("id,chat_id").eq("bot_id", bot.id);
  let ok = 0;
  for (const g of groups ?? []) {
    try {
      const m = await tg<Any>(token, "getChatMember", { chat_id: g.chat_id, user_id: bot.telegram_bot_id });
      const admin = m.status === "administrator";
      const { data: chat } = await db.from("vip_groups").select("kind").eq("id", g.id).maybeSingle();
      await db.from("vip_groups").update({
        bot_is_admin: admin, can_invite: admin && !!m.can_invite_users, can_ban: admin && !!m.can_restrict_members,
        can_post: admin && (chat?.kind !== "canal" || !!m.can_post_messages), updated_at: new Date().toISOString(),
      }).eq("id", g.id);
      if (admin) ok++;
    } catch {
      await db.from("vip_groups").update({ bot_is_admin: false, can_invite: false, can_ban: false, can_post: false }).eq("id", g.id);
    }
  }
  return { total: groups?.length ?? 0, admin: ok };
}

async function saveGatewayKeys(auth: string, b: Any) {
  const gw = await loadGateway(b.gateway_id);
  if (!gw) throw new Error("Gateway não encontrado.");
  const user = asUser(auth);
  // SyncPay usa client_id + client_secret: guardamos os dois juntos no cofre.
  const key = gw.provider === "syncpay"
    ? (b.client_id || b.client_secret ? JSON.stringify({ client_id: String(b.client_id ?? "").trim(), client_secret: String(b.client_secret ?? "").trim() }) : null)
    : b.api_key;
  if (gw.provider === "syncpay" && key && (!b.client_id?.trim() || !b.client_secret?.trim())) throw new Error("Cole o Client ID e o Client Secret juntos.");
  for (const [kind, value] of [["gateway_key", key], ["gateway_webhook", b.hmac]] as const) {
    if (!value || !String(value).trim()) continue;
    const { error } = await user.rpc("tg_store_secret", { _kind: kind, _id: gw.id, _value: String(value).trim() });
    if (error) throw new Error(error.message);
  }
  return { webhook_url: `${SUPABASE_URL}/functions/v1/telegram/pay/${gw.id}` };
}

/** Testa a chave salva (NXGate: consulta uma cobrança inexistente; SyncPay: pede um token). */
async function testGateway(b: Any) {
  const gw = await loadGateway(b.gateway_id);
  if (!gw) throw new Error("Gateway não encontrado.");
  return await testGatewayKey(gw);
}

/** Chaves de rastreamento (Meta, TikTok, UTMify) vão para o cofre. Em branco = não troca. */
async function saveTrackingKeys(auth: string, b: Any) {
  const user = asUser(auth);
  let saved = 0;
  for (const [kind, value] of [["meta_token", b.meta_token], ["tiktok_token", b.tiktok_token], ["utmify_token", b.utmify_token]] as const) {
    if (!value || !String(value).trim()) continue;
    const { error } = await user.rpc("tg_store_secret", { _kind: kind, _id: b.profile_id, _value: String(value).trim() });
    if (error) throw new Error(error.message);
    saved++;
  }
  return { saved };
}

/** Espaço dono do cadastro (robô, gateway, perfil de rastreamento ou webhook). */
async function ownerOf(b: Any): Promise<string | null> {
  if (b.bot_id) return (await loadBot(b.bot_id))?.workspace_id ?? null;
  if (b.gateway_id) return (await loadGateway(b.gateway_id))?.workspace_id ?? null;
  const [table, id] = b.profile_id ? ["tracking_profiles", b.profile_id] : b.webhook_id ? ["outgoing_webhooks", b.webhook_id] : b.flow_id ? ["bot_flows", b.flow_id] : b.lead_id ? ["bot_leads", b.lead_id] : [null, null];
  if (!table) return null;
  const { data } = await db.from(table).select("workspace_id").eq("id", id).maybeSingle();
  return (data?.workspace_id as string) ?? null;
}

/** Mensagem enviada pelo painel para um lead (Clientes › conversa). Precisa poder editar o Telegram. */
async function sendToLead(auth: string, b: Any) {
  const { data: lead } = await db.from("bot_leads").select("id,workspace_id,bot_id,chat_id").eq("id", b.lead_id).maybeSingle();
  if (!lead) throw new Error("Lead não encontrado.");
  const { data: lvl } = await asUser(auth).rpc("member_level", { _ws: lead.workspace_id, _module: "telegram" });
  if (Number(lvl) < 2) throw new Error("Você não tem permissão para mandar mensagens.");
  const text = String(b.text ?? "").trim().slice(0, 4000);
  if (!text) throw new Error("Escreva a mensagem.");
  const bot = await loadBot(lead.bot_id);
  if (!bot) throw new Error("Robô não encontrado.");
  try {
    await tg(await botToken(bot), "sendMessage", { chat_id: lead.chat_id, text });
  } catch (e) {
    const m = (e as Error).message;
    if (/blocked|deactivated/i.test(m)) { await db.from("bot_leads").update({ is_blocked: true }).eq("id", lead.id); throw new Error("Esse lead bloqueou o robô."); }
    throw e;
  }
  await logMessage(lead.workspace_id, lead.id, "out", text, "painel");
  return { ok: true };
}

export async function handleAdmin(req: Request): Promise<Response> {
  const auth = req.headers.get("authorization") ?? "";
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...corsFor(req) } });
  const { data: who } = await asUser(auth).auth.getUser();
  if (!who?.user) return json({ error: "Faça login de novo." }, 401);
  // Limite: 60 ações por minuto por pessoa.
  const { data: okRate } = await db.rpc("rate_ok", { _key: `admin:${who.user.id}`, _max: 60, _secs: 60 });
  if (okRate === false) return json({ error: "Muitas ações seguidas. Espere um minuto e tente de novo." }, 429);
  const b: Any = await req.json().catch(() => ({}));
  try {
    if (b.action === "send_message") return json(await sendToLead(auth, b));
    const ws = b.action === "create_bot" ? String(b.workspace_id ?? "") : await ownerOf(b);
    if (!ws) throw new Error("Cadastro não encontrado.");
    await canManage(auth, ws);
    if (b.action === "create_bot") return json(await createBot(auth, b));
    if (b.action === "save_tracking_keys") return json(await saveTrackingKeys(auth, b));
    if (b.action === "test_webhook") return json(await testWebhook(b.webhook_id));
    if (b.action === "cache_media") return json(await cacheFlow(String(b.flow_id), 12, true));
    if (b.action === "cache_status") return json(await cacheFlow(String(b.flow_id), 0, true));
    if (b.action === "set_commands") return json(await setFlowCommands(String(b.flow_id)));
    if (b.action === "set_test_lead") return json(await setTestLead(b));
    if (b.action === "run_block") return json(await runBlockForTesters(String(b.flow_id), String(b.node_id)));
    const target = (b.bot_id ? await loadBot(b.bot_id) : await loadGateway(b.gateway_id))!;
    if (b.action === "save_bot_token") return json(await saveBotToken(auth, b));
    if (b.action === "set_mode") return json(await setMode(target as Bot, String(b.mode)));
    if (b.action === "reset_webhook") {
      if ((target as Bot).mode !== "ativo") throw new Error("Esse robô está como \"Só registro\". Mude para \"Vender pelo Superflow\" antes de reconectar.");
      await setWebhook(target as Bot, await botToken(target as Bot)); return json({ ok: true });
    }
    if (b.action === "test_charge") return json(await testCharge(target as Bot, b.amount));
    if (b.action === "bot_status") return json(await botStatus(target as Bot));
    if (b.action === "delete_bot") return json(await deleteBot(target as Bot));
    if (b.action === "refresh_groups") return json(await refreshGroups(target as Bot));
    if (b.action === "save_gateway_keys") return json(await saveGatewayKeys(auth, b));
    if (b.action === "test_gateway") return json(await testGateway(b));
    throw new Error("Ação desconhecida.");
  } catch (e) {
    return json({ error: publicMessage(e) }, 400);
  }
}

/** Só o site do Superflow (e as prévias da Vercel) pode chamar o painel pelo navegador. Outros endereços: ALLOWED_ORIGINS (separados por vírgula). */
const EXTRA = (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export function allowedOrigin(origin: string | null) {
  if (!origin) return null;
  if (EXTRA.includes(origin)) return origin;
  if (/^https:\/\/superflowbyclaude(-[a-z0-9-]+)?\.vercel\.app$/.test(origin)) return origin;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  return null;
}
export function corsFor(req: Request): Record<string, string> {
  const o = allowedOrigin(req.headers.get("origin"));
  return {
    ...(o ? { "Access-Control-Allow-Origin": o } : {}), Vary: "Origin",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

/** Erros do banco/servidor não vão crus para a tela (podem mostrar nomes internos). */
const INTERNAL = /violates|relation |column |syntax error|duplicate key|permission denied for|function .* does not exist|null value in|invalid input syntax|JWT|PGRST/i;
export function publicMessage(e: unknown) {
  const m = (e as Error)?.message ?? "Erro";
  if (INTERNAL.test(m)) { console.error("interno", m); return "Não consegui concluir agora. Tente de novo em instantes."; }
  return m;
}

/** Atualiza o menu de comandos de todos os robôs que usam o fluxo. */
async function setFlowCommands(flowId: string) {
  const { data: bots } = await db.from("bots").select("*").eq("default_flow_id", flowId).not("token_secret_id", "is", null);
  const { data: flow } = await db.from("bot_flows").select("id,name,settings").eq("id", flowId).maybeSingle();
  let ok = 0;
  const falhas: string[] = [];
  for (const bot of (bots ?? []) as Bot[]) {
    try { await applyCommands(await botToken(bot), flow as Flow | null); ok++; } catch (e) { falhas.push(`${bot.name}: ${(e as Error).message}`); }
  }
  return { robos: ok, falhas };
}

/** Liga/desliga a conta de teste de um lead e ajusta o menu ☰ só no chat dele (/proxima, /recomecar). */
async function setTestLead(b: Any) {
  const on = b.on === true;
  const { data: lead } = await db.from("bot_leads").update({ is_test: on }).eq("id", b.lead_id).select("id,bot_id,chat_id").maybeSingle();
  if (!lead) throw new Error("Lead não encontrado.");
  const bot = await loadBot(lead.bot_id);
  // O menu é um extra: se o robô não estiver ligado, a marca de teste vale do mesmo jeito.
  if (bot?.mode === "ativo" && bot.token_secret_id) await setTestMenu(await botToken(bot), lead.chat_id, await loadFlow(bot), on).catch((e) => console.error("menu teste", (e as Error).message));
  return { ok: true };
}

/** ▶ do quadro: roda o bloco (versão salva) nas contas de teste dos robôs que seguem este fluxo, como se a pessoa tivesse chegado nele. */
async function runBlockForTesters(flowId: string, nodeId: string) {
  const { data: bots } = await db.from("bots").select("id").eq("default_flow_id", flowId).eq("mode", "ativo");
  const ids = (bots ?? []).map((x: Any) => x.id as string);
  const { data: leads } = ids.length ? await db.from("bot_leads").select("id,bot_id").in("bot_id", ids).eq("is_test", true).eq("is_blocked", false) : { data: [] };
  if (!leads?.length) throw new Error("Nenhuma conta de teste nos robôs deste fluxo. Mande /start no robô com a sua conta e, em Clientes, abra a sua ficha e ligue \"Conta de teste\".");
  let n = 0;
  for (const l of leads as Any[]) {
    const c = await ctxFor(l.bot_id, l.id);
    if (!c || c.flow.id !== flowId || !c.board.nodes.some((x) => x.id === nodeId)) continue;
    await run(c, nodeId);
    n++;
  }
  if (!n) throw new Error("O robô ainda não tem esse bloco: salve o quadro (Ctrl+S) e confira se \"O robô segue este quadro\" está ligado.");
  return { enviados: n };
}
