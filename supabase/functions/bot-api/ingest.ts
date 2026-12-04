// Robô próprio (feito fora do Superflow) mandando dados: POST /bot-api/ingest
// Cabeçalho: Authorization: Bearer sf_<chave>. A chave é de um robô só; aqui guardamos só o hash dela.
// Corpo: um evento ou { "eventos": [ ... ] } (até 500). Tipos: perfil, lead, clique, venda, bloqueou, evento.
// Venda nunca libera acesso a nada: só registra o que o robô já cobrou e entregou do lado dele.
import { attachOrigin, db, loadBot, type Bot } from "./db.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const MAX = 500;
const TYPES = ["perfil", "lead", "clique", "venda", "bloqueou", "evento"];
const STATUS = ["gerado", "pago", "expirado", "cancelado", "reembolsado", "falhou"];

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const hashKey = async (key: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));

/** Gera uma chave nova para o robô (a anterior para de valer). Devolve a chave inteira só agora. */
export async function newApiKey(bot: Bot) {
  const raw = new Uint8Array(24);
  crypto.getRandomValues(raw);
  const key = `sf_${hex(raw.buffer)}`;
  const { error } = await db.from("bot_api_keys").upsert({ bot_id: bot.id, workspace_id: bot.workspace_id, key_hash: await hashKey(key), created_at: new Date().toISOString(), last_used_at: null });
  if (error) throw new Error(error.message);
  await db.from("bots").update({ api_key_prefix: key.slice(0, 9), api_key_created_at: new Date().toISOString() }).eq("id", bot.id);
  return { key, prefix: key.slice(0, 9) };
}

export async function revokeApiKey(bot: Bot) {
  await db.from("bot_api_keys").delete().eq("bot_id", bot.id);
  await db.from("bots").update({ api_key_prefix: null, api_key_created_at: null }).eq("id", bot.id);
  return { ok: true };
}

const when = (v: unknown) => {
  if (typeof v === "number") return new Date(v < 1e12 ? v * 1000 : v).toISOString();
  const d = typeof v === "string" ? new Date(v) : null;
  return d && !isNaN(d.getTime()) ? d.toISOString() : new Date().toISOString();
};
const txt = (v: unknown, max = 200) => (v == null || v === "" ? null : String(v).slice(0, max));
const userId = (e: Any) => {
  const id = Number(e.user_id ?? e.usuario?.id ?? e.user?.id ?? e.telegram_id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/** Cria ou atualiza o lead pelo id do Telegram. Lead novo conta como "start" no painel e liga à origem (link rastreado). */
async function lead(bot: Bot, e: Any, uid: number) {
  const u = e.usuario ?? e.user ?? e;
  const fields: Record<string, unknown> = { last_seen_at: when(e.quando ?? e.at) };
  for (const [k, src] of [["first_name", u.first_name ?? u.nome], ["last_name", u.last_name ?? u.sobrenome], ["username", u.username], ["language_code", u.language_code ?? u.idioma]] as const) {
    if (src != null) fields[k] = txt(src, 80);
  }
  if (u.is_premium != null || u.premium != null) fields.is_premium = !!(u.is_premium ?? u.premium);
  const { data: found } = await db.from("bot_leads").select("id").eq("bot_id", bot.id).eq("telegram_user_id", uid).maybeSingle();
  if (found) {
    await db.from("bot_leads").update(fields).eq("id", found.id);
    return found.id as string;
  }
  const origem = txt(e.origem ?? e.start_param ?? e.start, 64);
  const at = when(e.quando ?? e.at);
  const { data, error } = await db.from("bot_leads").insert({
    ...fields, workspace_id: bot.workspace_id, bot_id: bot.id, telegram_user_id: uid, chat_id: Number(e.chat_id) || uid, start_param: origem, first_seen_at: at,
  }).select("id").single();
  if (error) throw new Error(error.message);
  await db.from("bot_events").insert({ workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: data.id, type: "start", meta: { origem, via: "api" }, at });
  await attachOrigin(bot.workspace_id, data.id, origem).catch(() => {});
  return data.id as string;
}

/** Gateway "Robô próprio (API)": só para as vendas que robôs próprios mandam. Fica desligado: nunca gera cobrança. */
async function externalGateway(ws: string) {
  const { data } = await db.from("gateways").select("id").eq("workspace_id", ws).eq("provider", "externo").limit(1).maybeSingle();
  if (data) return data.id as string;
  const { data: row, error } = await db.from("gateways").insert({ workspace_id: ws, provider: "externo", name: "Robô próprio (API)", active: false, priority: 99 }).select("id").single();
  if (error) throw new Error(error.message);
  return row.id as string;
}

/** Venda: cria a cobrança (conta como "pix gerado") e muda o status. Mesmo id = mesma venda (nunca conta duas vezes). */
async function sale(bot: Bot, e: Any, leadId: string | null) {
  const ext = txt(e.id ?? e.venda_id ?? e.transaction_id, 120);
  if (!ext) throw new Error("venda sem id");
  const amount = Number(e.valor ?? e.amount);
  if (!(amount > 0) || amount > 1e7) throw new Error("valor inválido");
  const status = String(e.status ?? "pago");
  if (!STATUS.includes(status)) throw new Error(`status inválido (use ${STATUS.join(", ")})`);
  const gw = await externalGateway(bot.workspace_id);
  const external_id = `${bot.id}:${ext}`;
  const { data: found } = await db.from("payments").select("id,status").eq("gateway_id", gw).eq("external_id", external_id).maybeSingle();
  let row = found as { id: string; status: string } | null;
  if (!row) {
    const raw = { via: "api", produto: txt(e.produto ?? e.plano, 120), plano: txt(e.plano, 120), metodo: txt(e.metodo, 30), extras: e.extras ?? null };
    const { data, error } = await db.from("payments").insert({
      workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: leadId, gateway_id: gw, external_id, amount, status: "gerado", raw,
      created_at: when(e.criada_em ?? e.quando ?? e.at),
    }).select("id,status").single();
    if (error) throw new Error(error.message);
    row = data;
  }
  // Pago não volta para "gerado"; reembolso só depois de pago.
  if (!row || row.status === status || (row.status === "pago" && !["reembolsado", "cancelado"].includes(status))) return;
  const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
  if (status === "pago") patch.paid_at = when(e.pago_em ?? e.quando ?? e.at);
  await db.from("payments").update(patch).eq("id", row.id);
}

async function profile(bot: Bot, e: Any) {
  const caps = {
    nome: txt(e.nome, 80), versao: txt(e.versao, 30),
    recursos: Array.isArray(e.recursos) ? e.recursos.slice(0, 30).map((r: unknown) => String(r).slice(0, 40)) : [],
    descricao: txt(e.descricao, 300), atualizado: new Date().toISOString(),
  };
  await db.from("bots").update({ capabilities: caps }).eq("id", bot.id);
}

async function one(bot: Bot, e: Any) {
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
    const dados = JSON.stringify(e.dados ?? {}).length <= 4000 ? e.dados ?? {} : {};
    await db.from("bot_events").insert({ ...base, type: "externo", amount: Number(e.valor) > 0 ? Number(e.valor) : null, meta: { nome, dados } });
    return;
  }
  throw new Error(`tipo desconhecido "${type}" (use perfil, lead, clique, venda, bloqueou, evento)`);
}

export async function handleIngest(req: Request): Promise<Response> {
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
  const key = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim() || req.headers.get("x-superflow-key") || "";
  if (!/^sf_[0-9a-f]{48}$/.test(key)) return json({ erro: "chave ausente ou inválida" }, 401);
  const { data: k } = await db.from("bot_api_keys").select("bot_id").eq("key_hash", await hashKey(key)).maybeSingle();
  const bot = k ? await loadBot(k.bot_id) : null;
  if (!bot) return json({ erro: "chave inválida" }, 401);
  const { data: ok } = await db.rpc("rate_ok", { _key: `ingest:${bot.id}`, _max: 120, _secs: 60 });
  if (ok === false) return json({ erro: "muitos envios: no máximo 120 por minuto (mande em lotes de até 500 eventos)" }, 429);
  const body: Any = await req.json().catch(() => null);
  if (!body) return json({ erro: "corpo precisa ser JSON" }, 400);
  const list: Any[] = Array.isArray(body) ? body : Array.isArray(body.eventos) ? body.eventos : [body];
  if (list.length > MAX) return json({ erro: `no máximo ${MAX} eventos por envio` }, 413);
  const recusados: { i: number; motivo: string }[] = [];
  for (const [i, e] of list.entries()) {
    try { await one(bot, e); } catch (err) { recusados.push({ i, motivo: (err as Error).message }); }
  }
  const now = new Date().toISOString();
  await db.from("bots").update({ last_ingest_at: now }).eq("id", bot.id);
  await db.from("bot_api_keys").update({ last_used_at: now }).eq("bot_id", bot.id);
  return json({ ok: true, aceitos: list.length - recusados.length, recusados });
}
