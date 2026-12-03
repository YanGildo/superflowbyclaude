// Oferta internacional: para quem está fora do Brasil (não paga PIX). Texto no idioma escolhido, preço em outra moeda e link de pagamento.
import { colorOf, db, paint, type Bot, type Flow } from "./db.ts";
import { sendMedia, tg } from "./tg.ts";

const money = (n: number, cur: string) => {
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD" }).format(Number(n)); } catch { return `${cur} ${n}`; }
};

export const intlOn = (flow: Flow | null) => !!flow?.settings.intl?.enabled && (flow.settings.intl.plans ?? []).some((p) => p.name && /^https:\/\//.test(p.url));

/** Botão do /start ("Estou fora do Brasil"). */
export const intlButton = (flow: Flow | null) => paint({ text: (flow?.settings.intl?.button_text || "🌎 Outside Brazil? Tap here").slice(0, 60), callback_data: "intl" }, colorOf(flow, "intl"));

/** Manda a oferta internacional e registra que ela foi vista. */
export async function sendIntl(bot: Bot, flow: Flow | null, token: string, chatId: number, leadId: string) {
  const o = flow?.settings.intl;
  if (!o || !intlOn(flow)) return "";
  if (o.media?.length) await sendMedia(token, chatId, o.media).catch(() => {});
  const plans = (o.plans ?? []).filter((p) => p.name && /^https:\/\//.test(p.url)).slice(0, 10);
  const rows = plans.map((p) => [paint({ text: `${p.name} · ${money(p.price, p.currency)}`.slice(0, 64), url: p.url }, colorOf(flow, "pay"))]);
  await tg(token, "sendMessage", { chat_id: chatId, text: o.text || "🌎 Choose your plan below. Payment by card:", parse_mode: "HTML", reply_markup: { inline_keyboard: rows } });
  await db.from("bot_events").insert({ workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: leadId, type: "clique", meta: { etapa: "internacional" } }).then(() => undefined, () => undefined);
  return "";
}
