// Aviso de venda no canal de notificações (formato completo, igual ao registro da SharkBot).
import { botToken, db, loadFlow, type Bot } from "./db.ts";
import type { Payment } from "./deliver.ts";
import { brl, esc, tg } from "./tg.ts";

// deno-lint-ignore no-explicit-any
type Any = any;

const CATEGORIA: Record<string, string> = { inicial: "Plano Normal", downsell: "Plano Downsell", upsell: "Upsell", pack: "Pack avulso", renovacao: "Renovação", remarketing: "Remarketing", cobranca_teste: "🧪 Cobrança de teste" };
const DURACAO = (d: number | null | undefined) => (d == null ? "Vitalício" : d === 30 ? "Mensal" : d === 365 ? "Anual" : d === 7 ? "Semanal" : `${d} dias`);

/** "25d 19h 20m 41s" */
function since(from: string | null | undefined, to: string | null | undefined) {
  if (!from) return "—";
  let s = Math.max(0, Math.floor((new Date(to ?? Date.now()).getTime() - new Date(from).getTime()) / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  return `${d ? `${d}d ` : ""}${d || h ? `${h}h ` : ""}${m}m ${s}s`;
}

/** Começo do dia de hoje no horário de Brasília. */
function todayStart() {
  const now = new Date();
  const day = now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return new Date(`${day}T00:00:00-03:00`).toISOString();
}

/** Vendas e faturamento de hoje da mesma campanha (link rastreado) — ou do tráfego orgânico. */
async function campaignToday(ws: string, linkId: string | null) {
  let q = db.from("payments").select("amount, bot_leads!inner(link_id)").eq("workspace_id", ws).eq("status", "pago").gte("paid_at", todayStart());
  q = linkId ? q.eq("bot_leads.link_id", linkId) : q.is("bot_leads.link_id", null);
  const { data } = await q.limit(5000);
  const rows = (data ?? []) as Any[];
  return { n: rows.length, total: rows.reduce((t, r) => t + Number(r.amount), 0) };
}

async function campaignName(linkId: string | null) {
  if (!linkId) return "Orgânico/Direto";
  const { data } = await db.from("tracking_links").select("name,slug,utm").eq("id", linkId).maybeSingle();
  return (data?.name || data?.utm?.utm_campaign || data?.slug || "Link rastreado") as string;
}

async function load(pid: string) {
  const { data: p } = await db.from("payments").select("*, offers(name,price,access_days), gateways(provider,name)").eq("id", pid).maybeSingle();
  const { data: lead } = p?.lead_id ? await db.from("bot_leads").select("*").eq("id", p.lead_id).maybeSingle() : { data: null };
  const extraIds = (p?.extra_offer_ids ?? []) as string[];
  const { data: extras } = extraIds.length ? await db.from("offers").select("name,price").in("id", extraIds) : { data: [] };
  return { p: p as Any, lead: lead as Any, extras: (extras ?? []) as Any[] };
}

/** Os grupos comprados nesta venda (plano + extras do combo/bump), para saber de cara qual VIP foi. */
const vipNames = (p: Any, extras: Any[]) =>
  [p.offers?.name, ...extras.map((x) => x.name)].filter(Boolean).join(" + ") || (p.kind === "cobranca_teste" ? "Cobrança de teste" : "—");

function priceLines(p: Any, extras: Any[]) {
  const base = Number(p.offers?.price ?? p.amount) + extras.reduce((t, x) => t + Number(x.price), 0);
  const lines: string[] = [];
  if (extras.length) lines.push(`➕ <b>Order bump:</b> ${esc(extras.map((x) => x.name).join(", "))}`);
  const pct = base > 0 ? Math.round((1 - Number(p.amount) / base) * 100) : 0;
  if (pct >= 1) lines.push(`💸 <b>Desconto:</b> ${pct}% (de ${brl(base)} por ${brl(Number(p.amount))})`);
  return lines;
}

/** Texto completo do aviso de venda. */
export async function saleText(bot: Bot, pid: string) {
  const { p, lead, extras } = await load(pid);
  if (!p) return null;
  const linkId = (lead?.link_id as string | null) ?? null;
  const today = await campaignToday(p.workspace_id, linkId);
  const nome = [lead?.first_name, lead?.last_name].filter(Boolean).join(" ") || "—";
  return [
    "📋 <b>REGISTRO</b>", "✅ <b>Pagamento Aprovado!</b>", `💎 <b>VIP:</b> ${esc(vipNames(p, extras))}`, "",
    `🤖 <b>Bot:</b> @${esc(bot.username ?? bot.name)}`,
    `🆔 <b>ID Bot:</b> <code>${bot.telegram_bot_id ?? bot.id}</code>`,
    `🆔 <b>ID Cliente:</b> <code>${lead?.telegram_user_id ?? "—"}</code>`,
    `👤 <b>Nome de Perfil:</b> ${esc(nome)}`,
    `🔗 <b>Username:</b> ${lead?.username ? `@${esc(lead.username)}` : "Sem username"}`,
    `🌍 <b>Idioma:</b> ${esc(lead?.language_code ?? "—")}`,
    `⭐ <b>Telegram Premium:</b> ${lead?.is_premium ? "Sim" : "Não"}`, "",
    `📦 <b>Categoria:</b> ${CATEGORIA[p.kind ?? "inicial"] ?? esc(p.kind ?? "")}`,
    `📦 <b>Plano:</b> ${esc(p.offers?.name ?? (p.kind === "cobranca_teste" ? "Cobrança de teste" : "—"))}`,
    ...priceLines(p, extras),
    `💵 <b>Valor:</b> ${brl(Number(p.amount))}`,
    `⏱ <b>Duração:</b> ${p.offers ? DURACAO(p.offers.access_days) : "—"}`,
    `⏳ <b>Tempo Conversão:</b> ${since(lead?.first_seen_at, p.paid_at)}`, "",
    `🔑 <b>ID Transação Interna:</b> <code>${p.id}</code>`,
    `🏦 <b>ID Transação Gateway:</b> <code>${esc(String(p.external_id ?? "—"))}</code>`,
    "💱 <b>Tipo Moeda:</b> BRL", "💳 <b>Método Pagamento:</b> pix",
    `🏛 <b>Plataforma Pagamento:</b> ${esc(p.gateways?.provider ?? p.gateways?.name ?? "—")}`, "",
    `📣 <b>Campanha:</b> ${esc(await campaignName(linkId))}`,
    `📊 <b>Vendas desta campanha hoje:</b> ${today.n}`,
    `💰 <b>Faturamento desta campanha hoje:</b> ${brl(today.total)}`,
  ].join("\n");
}

/** Canal de notificações do fluxo: manda o registro completo de cada venda (o robô precisa poder postar lá). */
/** Chat do grupo de notificações do fluxo do robô (null se não tiver). */
export async function notifyChat(bot: Bot): Promise<number | null> {
  const gid = (await loadFlow(bot))?.settings.notify_group_id;
  if (!gid) return null;
  const { data: g } = await db.from("vip_groups").select("chat_id").eq("id", gid).maybeSingle();
  return (g?.chat_id as number | undefined) ?? null;
}

export async function notifySale(bot: Bot, p: Payment) {
  const chat = await notifyChat(bot);
  if (!chat) return;
  const text = await saleText(bot, p.id);
  if (text) await tg(await botToken(bot), "sendMessage", { chat_id: chat, parse_mode: "HTML", text, link_preview_options: { is_disabled: true } });
}
