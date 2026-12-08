// Menu de botões do formulário (Boas-vindas › Menu de botões).
// No /start aparecem só os nomes (ex.: "💎 Acervo VIP", "🔥 VIP2"), sem preço.
// Tocou → o robô manda a tela daquele item: mídia + texto + os planos dele (com preço) + combo, se ligado.
// Só os botões de plano geram PIX; os do menu só levam para outra tela. Mesma ideia do bloco "Mensagem" com botões no Quadro.
import { colorOf, fill, paint, type Bot, type Flow, type Media } from "./db.ts";
import { offersOf, sendPlans } from "./plans.ts";
import { esc, sendMedia, tg } from "./tg.ts";

export type MenuItem = {
  id: string; text: string; message?: string; media?: Media[]; offer_ids?: string[];
  combo?: boolean; list_plans?: boolean; color?: "primary" | "success" | "danger" | null;
};

export const menuItems = (flow: Flow | null): MenuItem[] =>
  flow?.settings.menu?.enabled ? (flow.settings.menu.items ?? []).filter((i) => i?.id && i.text) : [];

/** Teclado do menu (vai no /start no lugar da lista de planos). */
export const menuRows = (flow: Flow | null) =>
  menuItems(flow).map((i) => [paint({ text: i.text.slice(0, 64), callback_data: `mn:${i.id}`.slice(0, 64) }, i.color ?? colorOf(flow, "plans"))]);

/** Botão do combo (o mesmo do formulário), para repetir dentro da tela de cada item. */
export function comboRow(flow: Flow | null) {
  const c = flow?.settings.combo;
  return c?.enabled && (c.offer_ids ?? []).length ? [paint({ text: (c.button_text || "🎁 Monte seu combo").slice(0, 64), callback_data: "cmb:open" }, colorOf(flow, "plans"))] : null;
}

/** Tela de um item do menu: mídia, texto e os planos daquele item. Devolve o texto enviado (para o histórico). */
export async function sendMenuItem(bot: Bot, flow: Flow | null, token: string, chatId: number, itemId: string, firstName: string) {
  const item = menuItems(flow).find((i) => i.id === itemId);
  if (!item) return null;
  if (item.media?.length) await sendMedia(token, chatId, item.media).catch((e) => console.error("mídia menu", (e as Error).message));
  const all = await offersOf(bot, ["plano", "pack"]);
  const offers = (item.offer_ids ?? []).map((id) => all.find((o) => o.id === id)).filter(Boolean) as typeof all;
  const extra = [item.combo !== false ? comboRow(flow) : null, [{ text: "↩️ Voltar", callback_data: "plans" }]].filter(Boolean) as Record<string, unknown>[][];
  const intro = fill(item.message || `<b>${esc(item.text)}</b>`, { nome: esc(firstName) });
  if (!offers.length) {
    await tg(token, "sendMessage", { chat_id: chatId, text: intro, parse_mode: "HTML", reply_markup: { inline_keyboard: extra } });
    return intro;
  }
  return await sendPlans(bot, flow, token, chatId, intro, { offers, extra: extra as never, list: item.list_plans === true ? true : undefined });
}
