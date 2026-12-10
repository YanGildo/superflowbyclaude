// Combo "monte o seu": a pessoa marca vários grupos/planos; o preço muda pela quantidade marcada.
// Usado pelo Quadro (bloco "Monte seu combo") e pelo formulário (Planos › Combo). Mesma regra nos dois.
//   price_mode "pct"   → faixas de desconto: { min: 2, pct: 10 } = 2 ou mais itens, 10% off
//   price_mode "fixed" → valor fechado por quantidade: { qty: 2, price: 34.9 } = 2 itens por R$34,90
import { discounted, type Offer } from "./plans.ts";
import { brl } from "./tg.ts";

export type ComboCfg = {
  text?: string; offer_ids?: string[]; exclusive?: string[]; finish_text?: string;
  price_mode?: "pct" | "fixed"; tiers?: { min: number; pct: number }[]; prices?: { qty: number; price: number }[];
  plan_buttons?: Record<string, { text?: string; color?: "primary" | "success" | "danger" }>;
  /** Order bump: o desconto vale só para os grupos novos; o plano escolhido mantém o preço dele (ex.: já veio de um downsell). */
  extras_only?: boolean;
};

const fixedFor = (cfg: ComboCfg, n: number) => (cfg.prices ?? []).find((p) => Number(p.qty) === n && Number(p.price) > 0);

/** Desconto em % da maior faixa que vale para a quantidade. */
export const comboPct = (cfg: ComboCfg, n: number) =>
  Math.min(90, Math.max(0, ...((cfg.tiers ?? []).filter((t) => n >= Number(t.min)).map((t) => Number(t.pct)))));

/** Total do combo e o rótulo do desconto. Valor fechado só vale para a quantidade exata cadastrada. */
export function comboPrice(cfg: ComboCfg, sel: Offer[]) {
  const full = Math.round(sel.reduce((t, o) => t + Number(o.price), 0) * 100) / 100;
  if (cfg.price_mode === "fixed") {
    const f = fixedFor(cfg, sel.length);
    const total = f ? Math.min(full, Number(f.price)) : full;
    return { total, full, label: f && total < full ? ` (de ${brl(full)})` : "" };
  }
  const pct = comboPct(cfg, sel.length);
  return { total: discounted(full, pct), full, label: pct ? ` (-${pct}%)` : "" };
}

/** Linhas que explicam as faixas (vão embaixo do texto do combo). */
export function comboRules(cfg: ComboCfg) {
  if (cfg.price_mode === "fixed") {
    return (cfg.prices ?? []).filter((p) => Number(p.price) > 0).sort((a, b) => a.qty - b.qty)
      .map((p) => `${p.qty} ${p.qty === 1 ? "item" : "itens"}: <b>${brl(Number(p.price))}</b>`).join("\n");
  }
  return (cfg.tiers ?? []).filter((t) => t.pct > 0).map((t) => `${t.min}+ itens: <b>-${t.pct}%</b>`).join("\n");
}

/** Marca/desmarca respeitando "só um destes" (ex.: Acervo mensal × vitalício). */
export function toggle(cfg: ComboCfg, picked: string[], id: string) {
  const ex = cfg.exclusive ?? [];
  return picked.includes(id) ? picked.filter((x) => x !== id) : [...picked.filter((x) => !(ex.includes(id) && ex.includes(x))), id];
}

type Kb = Record<string, unknown>[][];
/** Teclado: ⬜/✅ em cada item e, embaixo, finalizar com o total. cb(id) = callback de marcar; ok = callback de finalizar. */
export function comboKeyboard(cfg: ComboCfg, offers: Offer[], picked: string[], cb: (id: string) => string, ok: string, paint: (b: Record<string, unknown>, c: string | null) => Record<string, unknown>): Kb {
  const custom = cfg.plan_buttons ?? {};
  const rows: Kb = offers.map((o) => [paint({ text: `${picked.includes(o.id) ? "✅" : "⬜"} ${(custom[o.id]?.text || `${o.name} · {valor}`).replace(/\{valor\}/g, brl(Number(o.price)))}`.slice(0, 64), callback_data: cb(o.id) }, custom[o.id]?.color ?? null)]);
  const sel = offers.filter((o) => picked.includes(o.id));
  if (sel.length) {
    const p = comboPrice(cfg, sel);
    rows.push([paint({ text: `${cfg.finish_text || "💰 Finalizar"} · ${brl(p.total)}${p.label}`.slice(0, 64), callback_data: ok }, "success")]);
  }
  return rows;
}

/** Itens do combo, na ordem escolhida, só os que ainda existem e estão ativos. */
export const comboOffers = (cfg: ComboCfg, all: Offer[]) => (cfg.offer_ids ?? []).map((id) => all.find((o) => o.id === id)).filter(Boolean) as Offer[];

/** Order bump: item com a mesma etiqueta do plano escolhido (ex.: Acervo mensal → Acervo vitalício) é upgrade. */
export const isUpgrade = (base: Offer, o: Offer) => !!base.tag && o.tag === base.tag && o.id !== base.id;

/** O que entra no preço do bump: o upgrade marcado toma o lugar do plano (paga um só, não os dois). */
export function bumpSel(base: Offer, sel: Offer[]) {
  const up = sel.find((o) => isUpgrade(base, o));
  const extras = sel.filter((o) => o !== up);
  return { main: up ?? base, extras, all: [up ?? base, ...extras] };
}

/** Preço do order bump. Normal: desconto do combo sobre tudo. "extras_only": plano escolhido pelo preço dele + desconto só nos novos
 * (a faixa conta o plano escolhido: 2 = ele + 1 novo). */
export function bumpPrice(cfg: ComboCfg, base: Offer, sel: Offer[]) {
  const b = bumpSel(base, sel);
  if (!cfg.extras_only) return { ...comboPrice(cfg, b.all), b };
  const round = (n: number) => Math.round(n * 100) / 100;
  const main = Number(b.main.price);
  const fullEx = round(b.extras.reduce((t, o) => t + Number(o.price), 0));
  let ex = fullEx, label = "";
  if (cfg.price_mode === "fixed") {
    const f = fixedFor(cfg, b.extras.length);
    if (f && Number(f.price) < fullEx) { ex = Number(f.price); label = ` (de ${brl(round(main + fullEx))})`; }
  } else {
    const pct = comboPct(cfg, b.all.length);
    if (pct && b.extras.length) { ex = discounted(fullEx, pct); label = ` (-${pct}% nos novos)`; }
  }
  return { total: round(main + ex), full: round(main + fullEx), label, b };
}

/** Observação automática no texto do bump quando há upgrade na lista. */
export const upgradeNote = (base: Offer, offers: Offer[]) => {
  const up = offers.find((o) => isUpgrade(base, o));
  return up ? `⬆️ <i>Upgrade: marcando <b>${up.name}</b>, ele substitui o seu ${base.name}. Você paga só a diferença, não os dois.</i>` : "";
};
