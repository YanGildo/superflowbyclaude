// Gera o PIX (no primeiro gateway que funcionar) e manda para o lead com o QR, o copia e cola e o botão "Já paguei".
import { colorOf, db, fill, later, logMessage, paint, SUPABASE_URL, type Bot, type Flow } from "./db.ts";
import { schedulePixSeq } from "./steps.ts";
import type { Payment } from "./deliver.ts";
import { candidates, chargeWithFallback } from "./gateways.ts";
import { track } from "./tracking.ts";
import type { Offer } from "./plans.ts";
import { brl, esc, sendMedia, sendQr, tg } from "./tg.ts";

const DEFAULT_PIX = "💸 <b>{plano}</b> — {valor}\n\nCopie o código abaixo e pague no app do seu banco (PIX copia e cola):";

const NAMES = ["Lucas", "Ana", "Pedro", "Julia", "Rafael", "Bruna", "Gabriel", "Camila", "Mateus", "Larissa", "Felipe", "Beatriz"];

/** Prova social: uma das mensagens cadastradas, sorteada ({nome} vira um nome qualquer). */
async function socialProof(flow: Flow | null, token: string, chatId: number, label: string) {
  const sp = flow?.settings.social_proof;
  const list = (sp?.messages ?? []).map((m) => m.trim()).filter(Boolean);
  if (!sp?.enabled || !list.length) return;
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  await tg(token, "sendMessage", { chat_id: chatId, parse_mode: "HTML", text: fill(pick(list), { nome: pick(NAMES), plano: esc(label) }) }).catch(() => {});
}

export async function sendPix(bot: Bot, flow: Flow | null, token: string, chatId: number, p: Payment, label: string, firstName: string) {
  const s = flow?.settings ?? {};
  const buttons = { inline_keyboard: [[paint({ text: "✅ Já paguei", callback_data: `check:${p.id}` }, colorOf(flow, "pay"))]] };
  if (s.pix_media?.length) await sendMedia(token, chatId, s.pix_media).catch((e) => console.error("mídia pix", e.message));
  const head = fill(s.pix_text || DEFAULT_PIX, { nome: esc(firstName), plano: esc(label), valor: brl(p.amount) });
  const tail = "Assim que o pagamento cair, eu libero seu acesso aqui. Se demorar, toque em <b>Já paguei</b>.";
  const showQr = s.pix_show_qr !== false;
  let text: string;
  if (!p.pix_code) {
    text = `💸 Seu PIX de ${brl(p.amount)} está sendo gerado. Toque em <b>Já paguei</b> depois de pagar, ou em alguns segundos para ver o código.`;
    await tg(token, "sendMessage", { chat_id: chatId, parse_mode: "HTML", reply_markup: buttons, text });
  } else if (s.pix_layout === "compacto" && showQr) {
    // Compacto: QR + texto + código + botão numa mensagem só.
    text = `${head}\n\n<code>${esc(p.pix_code)}</code>`;
    const ok = await sendQr(token, chatId, p.pix_code, text.slice(0, 1024), { parse_mode: "HTML", reply_markup: buttons }).then(() => true, () => false);
    if (!ok) await tg(token, "sendMessage", { chat_id: chatId, parse_mode: "HTML", reply_markup: buttons, text: `${text}\n\n${tail}` });
  } else {
    if (showQr) await sendQr(token, chatId, p.pix_code, `PIX de ${brl(p.amount)} — ${label}`).catch((e) => console.error("qr", e.message));
    if (s.pix_code_separate) {
      // Código numa mensagem separada: mais fácil de copiar no celular.
      text = `${head}\n\n${tail}`;
      await tg(token, "sendMessage", { chat_id: chatId, parse_mode: "HTML", text });
      await tg(token, "sendMessage", { chat_id: chatId, parse_mode: "HTML", reply_markup: buttons, text: `<code>${esc(p.pix_code)}</code>` });
    } else {
      text = `${head}\n\n<code>${esc(p.pix_code)}</code>\n\n${tail}`;
      await tg(token, "sendMessage", { chat_id: chatId, parse_mode: "HTML", reply_markup: buttons, text });
    }
  }
  await logMessage(bot.workspace_id, p.lead_id, "out", text, "pix");
  await socialProof(flow, token, chatId, label);
}

export interface PixOrder {
  offer: Offer; amount: number; kind: string; extras?: Offer[]; stepId?: string | null; campaignId?: string | null;
  /** Valor final já calculado (combo com desconto). Se vier, substitui plano + extras. */
  total?: number;
  /** Chamado quando o PIX novo é criado (o quadro usa para esperar o pagamento). */
  onCreated?: (p: Payment) => Promise<void>;
}

/** Cria a cobrança (ou reaproveita um PIX igual gerado há menos de 20 min) e manda para o lead. */
export async function createPix(bot: Bot, flow: Flow | null, token: string, chatId: number, leadId: string, from: { first_name?: string; last_name?: string }, o: PixOrder) {
  const extras = o.extras ?? [];
  // Preço único por cliente: soma de 1 a 9 centavos fixos por lead (cada PIX fica com um valor só daquele cliente).
  const cents = flow?.settings.price_variation ? (parseInt(leadId.replace(/-/g, "").slice(-6), 16) % 9) + 1 : 0;
  const base = o.total != null ? o.total : o.amount + extras.reduce((s, x) => s + Number(x.price), 0);
  const total = Math.round(base * 100 + cents) / 100;
  const label = [o.offer.name, ...extras.map((x) => x.name)].join(" + ");
  const since = new Date(Date.now() - 20 * 60_000).toISOString();
  const { data: recent } = await db.from("payments").select("*").eq("lead_id", leadId).eq("offer_id", o.offer.id).eq("kind", o.kind)
    .eq("amount", total).eq("status", "gerado").gte("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (recent) { await sendPix(bot, flow, token, chatId, recent as Payment, label, from.first_name ?? ""); return "Reenviei o seu PIX."; }

  const list = await candidates(bot.workspace_id, [o.offer.gateway_id, bot.gateway_id]);
  if (!list.length) return "Pagamento indisponível no momento.";
  const id = crypto.randomUUID();
  // Se o primeiro gateway falhar, tenta o próximo ligado (ordem de prioridade da tela Gateways).
  const { gateway: gw, charge, tried } = await chargeWithFallback(list, {
    amount: total, description: label.slice(0, 255), magicId: id,
    webhookFor: (g) => `${SUPABASE_URL}/functions/v1/telegram/pay/${g.id}`,
    payerName: [from.first_name, from.last_name].filter(Boolean).join(" ") || undefined,
  });
  const { data: p, error } = await db.from("payments").insert({
    id, workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: leadId, offer_id: o.offer.id, gateway_id: gw.id, kind: o.kind,
    extra_offer_ids: extras.map((x) => x.id), step_id: o.stepId ?? null, campaign_id: o.campaignId ?? null,
    external_id: charge.externalId, amount: total, pix_code: charge.code, raw: tried.length ? { gateway: charge.raw, fallback_de: tried } : charge.raw, qr_sent: !!charge.code,
  }).select("*").single();
  if (error) throw new Error(error.message);
  if (o.onCreated) await o.onCreated(p as Payment).catch((e) => console.error("quadro pix", (e as Error).message));
  // O evento "pix_gerado" é registrado pelo gatilho payments_on_create do banco.
  await sendPix(bot, flow, token, chatId, p as Payment, label, from.first_name ?? "");
  await track("pix", { bot, leadId, payment: p as Payment, label });
  // Downsell "PIX gerado": só no formulário (no Quadro, quem faz isso é a saída "Não pagou" do bloco PIX).
  if ((flow?.settings as { engine?: string } | undefined)?.engine !== "quadro" && o.kind !== "renovacao") later(schedulePixSeq(bot, leadId));
  return "PIX gerado!";
}
