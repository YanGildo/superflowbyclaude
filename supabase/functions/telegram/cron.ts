// Agendador (/telegram/cron, a cada minuto pelo pg_cron, com senha do cofre):
// 0) fila de downsell/upsell; a cada 10 min: 1) avisos de renovação antes de vencer; 2) quem venceu sai do grupo; 3) PIX parado há 24 h vira "expirado".
import { dailySummary } from "./daily.ts";
import { botToken, db, fill, loadBot, loadFlow, logMessage, sameText, type Bot, type Flow } from "./db.ts";
import { clampPct, sendPlans } from "./plans.ts";
import { runCampaigns, runGroupPosts } from "./remarketing.ts";
import { runQueue } from "./steps.ts";
import { runWebhooks } from "./webhooks.ts";
import { runBoardQueue } from "./board.ts";
import { runMediaCache } from "./cache.ts";
import { esc, sendMedia, tg } from "./tg.ts";

// deno-lint-ignore no-explicit-any
type Any = any;

/** Apaga do chat as mensagens que passaram do prazo (boas-vindas com "apagar depois de um tempo"). */
async function runDeletes() {
  const { data } = await db.from("tg_scheduled_deletes").select("id,bot_id,chat_id,message_ids").eq("done", false).lte("due_at", new Date().toISOString()).limit(100);
  let n = 0;
  for (const r of (data ?? []) as Any[]) {
    const bot = await loadBot(r.bot_id);
    const token = bot ? await botToken(bot).catch(() => "") : "";
    if (token) await tg(token, "deleteMessages", { chat_id: r.chat_id, message_ids: r.message_ids }).then(() => n++, (e) => console.error("apagar", (e as Error).message));
    await db.from("tg_scheduled_deletes").update({ done: true }).eq("id", r.id);
  }
  return n;
}

const DAY = 86_400_000;
const DEFAULT_RENEW = "⏰ {nome}, seu acesso ao <b>{plano}</b> vence em {dias} dia(s) ({data_expiracao}). Renove agora para não perder:";
const DEFAULT_TODAY = "⏰ {nome}, seu acesso ao <b>{plano}</b> vence hoje. Renove agora para não perder:";
const DEFAULT_EXPIRED = "Seu acesso ao <b>{plano}</b> venceu. Quando quiser voltar, é só escolher um plano:";

type Sub = { id: string; lead_id: string; payment_id: string | null; offer_id: string | null; vip_group_id: string; ends_at: string; notices: number[] };
type Ctx = { bot: Bot; token: string; flow: Flow | null };
const ctxCache = new Map<string, Ctx | null>();

async function ctxOf(botId: string | null): Promise<Ctx | null> {
  if (!botId) return null;
  if (ctxCache.has(botId)) return ctxCache.get(botId) ?? null;
  const bot = await loadBot(botId);
  const ctx = bot ? { bot, token: await botToken(bot).catch(() => ""), flow: await loadFlow(bot) } : null;
  ctxCache.set(botId, ctx && ctx.token ? ctx : null);
  return ctxCache.get(botId) ?? null;
}

const dmy = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const daysLeft = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / DAY));

async function leadOf(id: string) {
  const { data } = await db.from("bot_leads").select("id,workspace_id,first_name,chat_id,telegram_user_id,is_blocked").eq("id", id).maybeSingle();
  return data as Any;
}
async function botOfPayment(paymentId: string | null) {
  if (!paymentId) return null;
  const { data } = await db.from("payments").select("bot_id").eq("id", paymentId).maybeSingle();
  return (data?.bot_id as string | null) ?? null;
}
async function offerName(id: string | null) {
  if (!id) return "seu plano";
  const { data } = await db.from("offers").select("name").eq("id", id).maybeSingle();
  return (data?.name as string) ?? "seu plano";
}

/** Avisos de renovação (uma vez por dia escolhido, por compra). */
async function notices() {
  const horizon = new Date(Date.now() + 15 * DAY).toISOString();
  const { data } = await db.from("subscriptions").select("id,lead_id,payment_id,offer_id,vip_group_id,ends_at,notices")
    .eq("status", "ativa").not("ends_at", "is", null).lte("ends_at", horizon).gt("ends_at", new Date().toISOString()).limit(300);
  const done = new Set<string>();
  let sent = 0;
  for (const s of (data ?? []) as Sub[]) {
    const key = `${s.lead_id}:${s.payment_id}`;
    if (done.has(key)) continue;
    const ctx = await ctxOf(await botOfPayment(s.payment_id));
    if (!ctx) continue;
    const days = (ctx.flow?.settings.renew_days ?? [3, 1, 0]).map(Number);
    const left = daysLeft(s.ends_at);
    if (!days.includes(left) || (s.notices ?? []).includes(left)) continue;
    done.add(key);
    const lead = await leadOf(s.lead_id);
    if (!lead || lead.is_blocked) continue;
    const vars = { nome: esc(lead.first_name ?? ""), plano: esc(await offerName(s.offer_id)), dias: String(left), data_expiracao: dmy(s.ends_at) };
    const tpl = left === 0 ? DEFAULT_TODAY : ctx.flow?.settings.renew_text || DEFAULT_RENEW;
    try {
      if (ctx.flow?.settings.renew_media?.length) await sendMedia(ctx.token, lead.chat_id, ctx.flow.settings.renew_media).catch(() => {});
      const text = await sendPlans(ctx.bot, ctx.flow, ctx.token, lead.chat_id, fill(tpl, vars), { pct: clampPct(ctx.flow?.settings.renew_discount), cb: (_i, o) => `renew:${o.id}` });
      await logMessage(lead.workspace_id, lead.id, "out", text, "renovacao");
      sent++;
    } catch (e) { console.error("aviso", (e as Error).message); }
    // Marca o aviso em todas as assinaturas da mesma compra (grupo + canal etc.).
    const { data: same } = await db.from("subscriptions").select("id,notices").eq("lead_id", s.lead_id).eq("payment_id", s.payment_id);
    for (const x of same ?? []) await db.from("subscriptions").update({ notices: [...(x.notices ?? []), left], warned_at: new Date().toISOString() }).eq("id", x.id);
  }
  return sent;
}

/** Quem venceu: tira do grupo (se o fluxo pedir), marca como expirado e manda a oferta de volta. */
async function expire() {
  const { data } = await db.from("subscriptions").select("id,lead_id,payment_id,offer_id,vip_group_id,ends_at,notices")
    .eq("status", "ativa").not("ends_at", "is", null).lte("ends_at", new Date().toISOString()).limit(200);
  const told = new Set<string>();
  let removed = 0;
  for (const s of (data ?? []) as Sub[]) {
    const ctx = await ctxOf(await botOfPayment(s.payment_id));
    const lead = await leadOf(s.lead_id);
    const kick = ctx?.flow?.settings.kick_on_expire !== false && ctx?.flow?.settings.expire_action !== "manter";
    let status = "expirada";
    if (ctx && lead && kick) {
      const { data: g } = await db.from("vip_groups").select("chat_id").eq("id", s.vip_group_id).maybeSingle();
      try {
        // Ban + unban = remove do grupo, mas deixa entrar de novo se pagar.
        await tg(ctx.token, "banChatMember", { chat_id: g?.chat_id, user_id: lead.telegram_user_id });
        await tg(ctx.token, "unbanChatMember", { chat_id: g?.chat_id, user_id: lead.telegram_user_id, only_if_banned: true });
        status = "removido"; removed++;
      } catch (e) { console.error("remover", (e as Error).message); }
    }
    await db.from("subscriptions").update({ status, removed_at: status === "removido" ? new Date().toISOString() : null }).eq("id", s.id);
    if (ctx && lead) {
      await db.from("bot_events").insert({ workspace_id: lead.workspace_id, bot_id: ctx.bot.id, lead_id: lead.id, type: "vip_removido", offer_id: s.offer_id });
      const key = `${s.lead_id}:${s.payment_id}`;
      if (!told.has(key) && !lead.is_blocked) {
        told.add(key);
        const vars = { nome: esc(lead.first_name ?? ""), plano: esc(await offerName(s.offer_id)) };
        try {
          const text = await sendPlans(ctx.bot, ctx.flow, ctx.token, lead.chat_id, fill(ctx.flow?.settings.expire_text || DEFAULT_EXPIRED, vars), { pct: clampPct(ctx.flow?.settings.renew_discount), cb: (_i, o) => `renew:${o.id}` });
          await logMessage(lead.workspace_id, lead.id, "out", text, "expirou");
        } catch (e) { console.error("expirou", (e as Error).message); }
      }
    }
  }
  return removed;
}

/** PIX gerado há mais de 24 h sem pagar vira "expirado" (se pagar depois, o "Já paguei" ainda confere). */
async function stalePix() {
  const { data } = await db.from("payments").update({ status: "expirado", updated_at: new Date().toISOString() })
    .eq("status", "gerado").lt("created_at", new Date(Date.now() - DAY).toISOString()).select("id");
  return data?.length ?? 0;
}

export async function handleCron(req: Request): Promise<Response> {
  const { data: secret } = await db.rpc("tg_cron_secret");
  if (!secret || !sameText(req.headers.get("x-cron-secret") ?? "", String(secret))) return new Response("não autorizado", { status: 401 });
  ctxCache.clear();
  // A fila (downsell/upsell) roda a cada minuto; o resto a cada 10 minutos.
  const tenth = new Date().getUTCMinutes() % 10 === 0 || req.headers.get("x-cron-all") === "1";
  const out = { etapas: await runQueue(), remarketing: await runCampaigns(), posts: await runGroupPosts(), webhooks: await runWebhooks(), apagadas: await runDeletes(), quadro: await runBoardQueue(), cache: await runMediaCache(), ...(tenth ? { avisos: await notices(), removidos: await expire(), pix_expirados: await stalePix(), resumo_dia: await dailySummary() } : {}) };
  return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
}
