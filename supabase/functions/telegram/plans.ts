// Planos do fluxo e a mensagem com os botões de compra (usada no /start, renovação e downsell).
import { cached, colorOf, db, paint, type Bot, type Flow } from "./db.ts";
import { brl, esc, tg } from "./tg.ts";

export type Offer = {
  id: string; name: string; description: string | null; price: number; access_days: number | null;
  gateway_id: string | null; business_id: string | null; role: string; delivery: Record<string, unknown> | null;
  /** Etiqueta do produto: planos com a mesma (ex.: "Acervo" mensal/trimestral/vitalício) são versões do mesmo grupo. */
  tag?: string | null;
};
const COLS = "id,name,description,price,access_days,gateway_id,business_id,role,delivery,tag";

/** Produtos ativos do fluxo do robô, do papel pedido (plano, pack, upsell, bump). Robôs antigos sem fluxo: os ligados ao robô. */
export async function offersOf(bot: Bot, roles: string[] = ["plano"]): Promise<Offer[]> {
  return await cached(`offers:${bot.default_flow_id ?? bot.id}:${roles.join(",")}`, 15_000, async () => {
    let q = db.from("offers").select(COLS).eq("active", true).in("role", roles);
    q = bot.default_flow_id ? q.eq("flow_id", bot.default_flow_id) : q.eq("bot_id", bot.id);
    const { data } = await q.order("position").order("price");
    return (data ?? []) as Offer[];
  });
}

export async function offerById(id: string | null | undefined): Promise<Offer | null> {
  if (!id) return null;
  const { data } = await db.from("offers").select(COLS).eq("id", id).maybeSingle();
  return (data as Offer | null) ?? null;
}

export const period = (d: number | null) => (d == null ? "vitalício" : d === 1 ? "1 dia" : `${d} dias`);
export const discounted = (price: number, pct: number) => (pct > 0 ? Math.max(0.01, Math.round(price * (100 - pct)) / 100) : Number(price));
export const clampPct = (n: unknown) => Math.min(90, Math.max(0, Number(n ?? 0) || 0));

type Btn = { text: string; callback_data?: string; url?: string };
/** Lista de planos com botões. `cb(i, offer)` monta o callback de cada botão. */
export async function sendPlans(bot: Bot, flow: Flow | null, token: string, chatId: number, intro: string, opts: {
  pct?: number; cb?: (i: number, o: Offer) => string; extra?: Btn[][]; offers?: Offer[]; sent?: (messageId: number) => void;
  /** true = lista os planos também no texto; sem valor, segue a opção do fluxo (padrão: só botões). */
  list?: boolean;
} = {}) {
  const offers = opts.offers ?? await offersOf(bot);
  if (!offers.length) {
    const r = await tg<{ message_id: number }>(token, "sendMessage", { chat_id: chatId, text: `${intro}\n\n(Nenhum plano disponível no momento.)`, parse_mode: "HTML" });
    opts.sent?.(r.message_id);
    return intro;
  }
  const pct = clampPct(opts.pct);
  const cb = opts.cb ?? ((_i: number, o: Offer) => `buy:${o.id}`);
  const lines = offers.map((o) => {
    const now = discounted(o.price, pct);
    const was = pct ? `<s>${brl(o.price)}</s> ` : "";
    return `• <b>${esc(o.name)}</b> — ${was}${brl(now)} (${period(o.access_days)})${o.description ? `\n  ${esc(o.description)}` : ""}`;
  });
  // Por padrão os planos só aparecem nos botões; listar no texto é opcional (Planos › "Listar os planos no texto").
  const list = opts.list ?? flow?.settings.list_plans === true;
  const text = list ? `${intro}\n\n${lines.join("\n")}` : intro;
  const r = await tg<{ message_id: number }>(token, "sendMessage", {
    chat_id: chatId, text, parse_mode: "HTML",
    reply_markup: { inline_keyboard: [
      ...offers.map((o, i) => [paint({ text: `${o.name} · ${brl(discounted(o.price, pct))}`, callback_data: cb(i, o) }, flow?.settings.button_colors?.plan?.[o.id] ?? colorOf(flow, "plans"))]),
      ...(opts.extra ?? []),
    ] },
  });
  opts.sent?.(r.message_id);
  return text;
}
