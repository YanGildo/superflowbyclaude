// Gera o PIX (NXGate) e manda para o lead com o QR, o copia e cola e o botão "Já paguei".
import { db, fill, loadGateway, logMessage, SUPABASE_URL, type Bot, type Flow } from "./db.ts";
import { gatewayConfig, type Payment } from "./deliver.ts";
import { createCharge } from "./nxgate.ts";
import type { Offer } from "./plans.ts";
import { brl, esc, sendQr, tg } from "./tg.ts";

const DEFAULT_PIX = "💸 <b>{plano}</b> — {valor}\n\nCopie o código abaixo e pague no app do seu banco (PIX copia e cola):";

async function pickGateway(bot: Bot, offer: Offer) {
  const id = offer.gateway_id ?? bot.gateway_id;
  if (id) return await loadGateway(id);
  const { data } = await db.from("gateways").select("*").eq("workspace_id", bot.workspace_id).eq("active", true)
    .eq("provider", "nxgate").order("priority").limit(1).maybeSingle();
  return data;
}

export async function sendPix(bot: Bot, flow: Flow | null, token: string, chatId: number, p: Payment, label: string, firstName: string) {
  const buttons = { inline_keyboard: [[{ text: "✅ Já paguei", callback_data: `check:${p.id}` }]] };
  if (p.pix_code) {
    await sendQr(token, chatId, p.pix_code, `PIX de ${brl(p.amount)} — ${label}`).catch((e) => console.error("qr", e.message));
  }
  const head = fill(flow?.settings.pix_text || DEFAULT_PIX, { nome: esc(firstName), plano: esc(label), valor: brl(p.amount) });
  const text = p.pix_code
    ? `${head}\n\n<code>${esc(p.pix_code)}</code>\n\nAssim que o pagamento cair, eu libero seu acesso aqui. Se demorar, toque em <b>Já paguei</b>.`
    : `💸 Seu PIX de ${brl(p.amount)} está sendo gerado. Toque em <b>Já paguei</b> depois de pagar, ou em alguns segundos para ver o código.`;
  await tg(token, "sendMessage", { chat_id: chatId, parse_mode: "HTML", reply_markup: buttons, text });
  await logMessage(bot.workspace_id, p.lead_id, "out", text, "pix");
}

export interface PixOrder {
  offer: Offer; amount: number; kind: string; extras?: Offer[]; stepId?: string | null; campaignId?: string | null;
}

/** Cria a cobrança (ou reaproveita um PIX igual gerado há menos de 20 min) e manda para o lead. */
export async function createPix(bot: Bot, flow: Flow | null, token: string, chatId: number, leadId: string, from: { first_name?: string; last_name?: string }, o: PixOrder) {
  const extras = o.extras ?? [];
  const total = Math.round((o.amount + extras.reduce((s, x) => s + Number(x.price), 0)) * 100) / 100;
  const label = [o.offer.name, ...extras.map((x) => x.name)].join(" + ");
  const since = new Date(Date.now() - 20 * 60_000).toISOString();
  const { data: recent } = await db.from("payments").select("*").eq("lead_id", leadId).eq("offer_id", o.offer.id).eq("kind", o.kind)
    .eq("amount", total).eq("status", "gerado").gte("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (recent) { await sendPix(bot, flow, token, chatId, recent as Payment, label, from.first_name ?? ""); return "Reenviei o seu PIX."; }

  const gw = await pickGateway(bot, o.offer);
  if (!gw) return "Pagamento indisponível no momento.";
  const id = crypto.randomUUID();
  const charge = await createCharge(await gatewayConfig(gw), {
    amount: total, description: label.slice(0, 255), magicId: id,
    webhook: `${SUPABASE_URL}/functions/v1/telegram/pay/${gw.id}`,
    payerName: [from.first_name, from.last_name].filter(Boolean).join(" ") || undefined,
  });
  const { data: p, error } = await db.from("payments").insert({
    id, workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: leadId, offer_id: o.offer.id, gateway_id: gw.id, kind: o.kind,
    extra_offer_ids: extras.map((x) => x.id), step_id: o.stepId ?? null, campaign_id: o.campaignId ?? null,
    external_id: charge.externalId, amount: total, pix_code: charge.code, raw: charge.raw, qr_sent: !!charge.code,
  }).select("*").single();
  if (error) throw new Error(error.message);
  // O evento "pix_gerado" é registrado pelo gatilho payments_on_create do banco.
  await sendPix(bot, flow, token, chatId, p as Payment, label, from.first_name ?? "");
  return "PIX gerado!";
}
