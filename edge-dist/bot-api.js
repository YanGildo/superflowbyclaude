// supabase/functions/bot-api/db.ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
var SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
var db = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
var asUser = (authHeader) => createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY") ?? "", { auth: { persistSession: false }, global: { headers: { Authorization: authHeader } } });
async function loadBot(id) {
  const { data } = await db.from("bots").select("*").eq("id", id).maybeSingle();
  return data ?? null;
}
async function attachOrigin(ws, leadId, param) {
  if (!param) return;
  if (/^c[0-9a-f]{32}$/.test(param)) {
    const h = param.slice(1);
    const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    const { data: click } = await db.from("tracking_clicks").select("id,link_id").eq("id", id).eq("workspace_id", ws).maybeSingle();
    if (click) await db.from("bot_leads").update({ click_id: click.id, link_id: click.link_id }).eq("id", leadId).is("click_id", null);
    return;
  }
  const { data: link } = await db.from("tracking_links").select("id").eq("slug", param).eq("workspace_id", ws).maybeSingle();
  if (link) await db.from("bot_leads").update({ link_id: link.id }).eq("id", leadId).is("link_id", null);
}

// supabase/functions/bot-api/ingest.ts
var MAX = 500;
var TYPES = ["perfil", "lead", "clique", "venda", "bloqueou", "evento"];
var STATUS = ["gerado", "pago", "expirado", "cancelado", "reembolsado", "falhou"];
var hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
var hashKey = async (key) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
async function newApiKey(bot) {
  const raw = new Uint8Array(24);
  crypto.getRandomValues(raw);
  const key = `sf_${hex(raw.buffer)}`;
  const { error } = await db.from("bot_api_keys").upsert({ bot_id: bot.id, workspace_id: bot.workspace_id, key_hash: await hashKey(key), created_at: (/* @__PURE__ */ new Date()).toISOString(), last_used_at: null });
  if (error) throw new Error(error.message);
  await db.from("bots").update({ api_key_prefix: key.slice(0, 9), api_key_created_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", bot.id);
  return { key, prefix: key.slice(0, 9) };
}
async function revokeApiKey(bot) {
  await db.from("bot_api_keys").delete().eq("bot_id", bot.id);
  await db.from("bots").update({ api_key_prefix: null, api_key_created_at: null }).eq("id", bot.id);
  return { ok: true };
}
var when = (v) => {
  if (typeof v === "number") return new Date(v < 1e12 ? v * 1e3 : v).toISOString();
  const d = typeof v === "string" ? new Date(v) : null;
  return d && !isNaN(d.getTime()) ? d.toISOString() : (/* @__PURE__ */ new Date()).toISOString();
};
var txt = (v, max = 200) => v == null || v === "" ? null : String(v).slice(0, max);
var userId = (e) => {
  const id = Number(e.user_id ?? e.usuario?.id ?? e.user?.id ?? e.telegram_id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
async function lead(bot, e, uid) {
  const u = e.usuario ?? e.user ?? e;
  const fields = { last_seen_at: when(e.quando ?? e.at) };
  for (const [k, src] of [["first_name", u.first_name ?? u.nome], ["last_name", u.last_name ?? u.sobrenome], ["username", u.username], ["language_code", u.language_code ?? u.idioma]]) {
    if (src != null) fields[k] = txt(src, 80);
  }
  if (u.is_premium != null || u.premium != null) fields.is_premium = !!(u.is_premium ?? u.premium);
  const { data: found } = await db.from("bot_leads").select("id").eq("bot_id", bot.id).eq("telegram_user_id", uid).maybeSingle();
  if (found) {
    await db.from("bot_leads").update(fields).eq("id", found.id);
    return found.id;
  }
  const origem = txt(e.origem ?? e.start_param ?? e.start, 64);
  const at = when(e.quando ?? e.at);
  const { data, error } = await db.from("bot_leads").insert({
    ...fields,
    workspace_id: bot.workspace_id,
    bot_id: bot.id,
    telegram_user_id: uid,
    chat_id: Number(e.chat_id) || uid,
    start_param: origem,
    first_seen_at: at
  }).select("id").single();
  if (error) throw new Error(error.message);
  await db.from("bot_events").insert({ workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: data.id, type: "start", meta: { origem, via: "api" }, at });
  await attachOrigin(bot.workspace_id, data.id, origem).catch(() => {
  });
  return data.id;
}
async function externalGateway(ws) {
  const { data } = await db.from("gateways").select("id").eq("workspace_id", ws).eq("provider", "externo").limit(1).maybeSingle();
  if (data) return data.id;
  const { data: row, error } = await db.from("gateways").insert({ workspace_id: ws, provider: "externo", name: "Rob\xF4 pr\xF3prio (API)", active: false, priority: 99 }).select("id").single();
  if (error) throw new Error(error.message);
  return row.id;
}
async function sale(bot, e, leadId) {
  const ext = txt(e.id ?? e.venda_id ?? e.transaction_id, 120);
  if (!ext) throw new Error("venda sem id");
  const amount = Number(e.valor ?? e.amount);
  if (!(amount > 0) || amount > 1e7) throw new Error("valor inv\xE1lido");
  const status = String(e.status ?? "pago");
  if (!STATUS.includes(status)) throw new Error(`status inv\xE1lido (use ${STATUS.join(", ")})`);
  const gw = await externalGateway(bot.workspace_id);
  const external_id = `${bot.id}:${ext}`;
  const { data: found } = await db.from("payments").select("id,status").eq("gateway_id", gw).eq("external_id", external_id).maybeSingle();
  let row = found;
  if (!row) {
    const raw = { via: "api", produto: txt(e.produto ?? e.plano, 120), plano: txt(e.plano, 120), metodo: txt(e.metodo, 30), extras: e.extras ?? null };
    const { data, error } = await db.from("payments").insert({
      workspace_id: bot.workspace_id,
      bot_id: bot.id,
      lead_id: leadId,
      gateway_id: gw,
      external_id,
      amount,
      status: "gerado",
      raw,
      created_at: when(e.criada_em ?? e.quando ?? e.at)
    }).select("id,status").single();
    if (error) throw new Error(error.message);
    row = data;
  }
  if (!row || row.status === status || row.status === "pago" && !["reembolsado", "cancelado"].includes(status)) return;
  const patch = { status, updated_at: (/* @__PURE__ */ new Date()).toISOString() };
  if (status === "pago") patch.paid_at = when(e.pago_em ?? e.quando ?? e.at);
  await db.from("payments").update(patch).eq("id", row.id);
}
async function profile(bot, e) {
  const caps = {
    nome: txt(e.nome, 80),
    versao: txt(e.versao, 30),
    recursos: Array.isArray(e.recursos) ? e.recursos.slice(0, 30).map((r) => String(r).slice(0, 40)) : [],
    descricao: txt(e.descricao, 300),
    atualizado: (/* @__PURE__ */ new Date()).toISOString()
  };
  await db.from("bots").update({ capabilities: caps }).eq("id", bot.id);
}
async function one(bot, e) {
  const type = String(e?.tipo ?? e?.type ?? "");
  if (!TYPES.includes(type)) throw new Error(`tipo desconhecido "${type}" (use ${TYPES.join(", ")})`);
  if (type === "perfil") return await profile(bot, e);
  const uid = userId(e);
  if (!uid && type !== "venda") throw new Error("faltou user_id (id do Telegram da pessoa)");
  const leadId = uid ? await lead(bot, e, uid) : null;
  const at = when(e.quando ?? e.at);
  const base = { workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: leadId, at };
  if (type === "lead") return;
  if (type === "venda") return await sale(bot, e, leadId);
  if (type === "clique") {
    await db.from("bot_events").insert({ ...base, type: "clique", meta: { botao: txt(e.botao, 80), etapa: txt(e.etapa, 80), via: "api" } });
    return;
  }
  if (type === "bloqueou") {
    await db.from("bot_leads").update({ is_blocked: true }).eq("id", leadId);
    await db.from("bot_events").insert({ ...base, type: "bloqueou", meta: { via: "api" } });
    return;
  }
  if (type === "evento") {
    const nome = txt(e.nome, 60);
    if (!nome) throw new Error("evento sem nome");
    const dados = JSON.stringify(e.dados ?? {}).length <= 4e3 ? e.dados ?? {} : {};
    await db.from("bot_events").insert({ ...base, type: "externo", amount: Number(e.valor) > 0 ? Number(e.valor) : null, meta: { nome, dados } });
    return;
  }
  throw new Error(`tipo desconhecido "${type}" (use perfil, lead, clique, venda, bloqueou, evento)`);
}
async function handleIngest(req) {
  const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
  const key = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim() || req.headers.get("x-superflow-key") || "";
  if (!/^sf_[0-9a-f]{48}$/.test(key)) return json({ erro: "chave ausente ou inv\xE1lida" }, 401);
  const { data: k } = await db.from("bot_api_keys").select("bot_id").eq("key_hash", await hashKey(key)).maybeSingle();
  const bot = k ? await loadBot(k.bot_id) : null;
  if (!bot) return json({ erro: "chave inv\xE1lida" }, 401);
  const { data: ok } = await db.rpc("rate_ok", { _key: `ingest:${bot.id}`, _max: 120, _secs: 60 });
  if (ok === false) return json({ erro: "muitos envios: no m\xE1ximo 120 por minuto (mande em lotes de at\xE9 500 eventos)" }, 429);
  const body = await req.json().catch(() => null);
  if (!body) return json({ erro: "corpo precisa ser JSON" }, 400);
  const list = Array.isArray(body) ? body : Array.isArray(body.eventos) ? body.eventos : [body];
  if (list.length > MAX) return json({ erro: `no m\xE1ximo ${MAX} eventos por envio` }, 413);
  const recusados = [];
  for (const [i, e] of list.entries()) {
    try {
      await one(bot, e);
    } catch (err) {
      recusados.push({ i, motivo: err.message });
    }
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await db.from("bots").update({ last_ingest_at: now }).eq("id", bot.id);
  await db.from("bot_api_keys").update({ last_used_at: now }).eq("bot_id", bot.id);
  return json({ ok: true, aceitos: list.length - recusados.length, recusados });
}

// supabase/functions/bot-api/index.ts
var EXTRA = (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
function cors(req) {
  const o = req.headers.get("origin");
  const ok = !!o && (EXTRA.includes(o) || /^https:\/\/superflowbyclaude(-[a-z0-9-]+)?\.vercel\.app$/.test(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));
  return { ...ok ? { "Access-Control-Allow-Origin": o } : {}, Vary: "Origin", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
}
var INTERNAL = /violates|relation |column |syntax error|duplicate key|permission denied for|function .* does not exist|null value in|invalid input syntax|JWT|PGRST/i;
var publicMessage = (e) => {
  const m = e?.message ?? "Erro";
  if (INTERNAL.test(m)) {
    console.error("interno", m);
    return "N\xE3o consegui concluir agora. Tente de novo em instantes.";
  }
  return m;
};
async function canManage(auth, ws) {
  const { data, error } = await asUser(auth).rpc("is_manager", { _ws: ws });
  if (error || data !== true) throw new Error("S\xF3 quem administra o espa\xE7o pode fazer isso.");
}
async function tgCall(token, method, body = {}) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!j?.ok) throw new Error(j?.description ?? `Telegram ${method} falhou`);
  return j.result;
}
async function createExternal(auth, b) {
  const name = String(b.name ?? "").trim();
  const username = String(b.username ?? "").trim().replace(/^@/, "") || null;
  if (!name && !username) throw new Error("D\xEA um nome ao rob\xF4 (ou o @ dele).");
  if (username && !/^[A-Za-z0-9_]{4,32}$/.test(username)) throw new Error("Esse @ n\xE3o parece de um bot do Telegram.");
  const { data: row, error } = await asUser(auth).from("bots").insert({
    workspace_id: b.workspace_id,
    business_id: b.business_id ?? null,
    name: name || `@${username}`,
    username,
    mode: "externo"
  }).select("id").single();
  if (error) throw new Error(error.message);
  return { id: row.id, username: username ?? name, mode: "externo" };
}
async function setExternal(bot) {
  await db.from("bots").update({ mode: "externo", webhook_set_at: null, status: "inativo" }).eq("id", bot.id);
  if (!bot.token_secret_id) return { mode: "externo" };
  const { data: token } = await db.rpc("tg_read_secret", { _secret: bot.token_secret_id });
  if (!token) return { mode: "externo" };
  const ours = `${SUPABASE_URL}/functions/v1/telegram/tg/${bot.id}`;
  const info = await tgCall(String(token), "getWebhookInfo").catch(() => null);
  if (info?.url === ours) await tgCall(String(token), "deleteWebhook", { drop_pending_updates: false });
  return { mode: "externo", released: info?.url === ours };
}
async function handleAdmin(req, json) {
  const auth = req.headers.get("authorization") ?? "";
  const { data: who } = await asUser(auth).auth.getUser();
  if (!who?.user) return json({ error: "Fa\xE7a login de novo." }, 401);
  const { data: okRate } = await db.rpc("rate_ok", { _key: `botapi:${who.user.id}`, _max: 30, _secs: 60 });
  if (okRate === false) return json({ error: "Muitas a\xE7\xF5es seguidas. Espere um minuto." }, 429);
  const b = await req.json().catch(() => ({}));
  if (b.action === "create_external") {
    await canManage(auth, String(b.workspace_id ?? ""));
    return json(await createExternal(auth, b));
  }
  const bot = b.bot_id ? await loadBot(String(b.bot_id)) : null;
  if (!bot) return json({ error: "Rob\xF4 n\xE3o encontrado." }, 404);
  await canManage(auth, bot.workspace_id);
  if (b.action === "set_external") return json(await setExternal(bot));
  if (bot.mode !== "externo") return json({ error: 'A chave de integra\xE7\xE3o \xE9 s\xF3 para rob\xF4 pr\xF3prio. Edite o rob\xF4 e escolha "Rob\xF4 pr\xF3prio".' }, 400);
  if (b.action === "api_key") return json(await newApiKey(bot));
  if (b.action === "revoke_api_key") return json(await revokeApiKey(bot));
  return json({ error: "A\xE7\xE3o desconhecida." }, 400);
}
Deno.serve(async (req) => {
  const headers = cors(req);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return new Response("ok");
  const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...headers } });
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
