// Prévia de um bloco do quadro "como chega no Telegram": texto com as variáveis trocadas, mídias e botões.
// Para os blocos que seguem a VIP, dá para escolher "ver como quem abriu tal VIP".
import type { TgMedia, TgOffer } from "@/integrations/supabase/types";
import { comboTotal, isPack, type TgBoardData, type TgBoardKind } from "@/lib/tgBoard";
import { lifetimeOf } from "@/lib/tgBoardFlow";
import { fillSample } from "@/lib/tgPreview";
import { buttonKeys, planKeys } from "@/lib/tgBoardKeys";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const off = (price: number, pct: number) => (pct ? Math.max(0.01, Math.round(price * (100 - pct)) / 100) : price);
const fill = (t: string, v: Record<string, string>) => fillSample(t.replace(/\{([\w.]+)\}/g, (m, k) => v[k] ?? m));

export type Vip = { id: string; name: string; offers: string[] };
type In = { type: TgBoardKind; data: TgBoardData; offers: TgOffer[]; vip?: Vip };

/** Mídias que saem para quem abriu esta VIP. */
export const previewMedia = (d: TgBoardData, vip?: Vip): TgMedia[] =>
  (d.media ?? []).filter((m) => !(d.media_for?.[m.url]?.length) || (!!vip && d.media_for[m.url].includes(vip.id)));

/** Vitalício da VIP aberta (o plano do downsell que segue a VIP e a base do order bump em combo). */
const vipOffer = ({ offers, vip }: In) => lifetimeOf((vip?.offers ?? []).map((id) => offers.find((x) => x.id === id)).filter(Boolean) as TgOffer[]);

function vipVars(p: In) {
  const { data, vip } = p;
  const o = vipOffer(p);
  const full = Number(o?.price ?? 0);
  const name = vip?.name ?? "VIP";
  return { vip: name, VIP: name.toLocaleUpperCase("pt-BR"), produto: o?.name ?? "Plano", valor: brl(off(full, Number(data.discount ?? 0))), de: brl(full) };
}

function packVars({ data, offers }: In) {
  const items = (data.offer_ids ?? []).map((id) => offers.find((o) => o.id === id)).filter(Boolean) as TgOffer[];
  const t = comboTotal(data, items.map((o) => Number(o.price)));
  return { produtos: items.map((o) => `• <b>${o.name}</b>`).join("\n"), quantidade: String(items.length), valor: brl(t.total), de: brl(t.full) };
}

function oneVars({ data, offers }: In) {
  const o = offers.find((x) => x.id === data.offer_id);
  return { produto: o?.name ?? "Produto", valor: brl(off(Number(o?.price ?? 0), Number(data.discount ?? 0))) };
}

const DEFAULT_TEXT: Partial<Record<TgBoardKind, string>> = {
  plans: "Escolha seu plano:", downsell: "Ainda dá tempo! Liberei um desconto para você:", combo: "Monte seu combo 👇",
  bump: "Antes de pagar: quer levar também <b>{produto}</b> por mais {valor}?", upsell: "Quer turbinar seu acesso? <b>{produto}</b> por apenas {valor}:",
};

type Out = { text: string; buttons: string[] };

function dynamicPreview(p: In): Out {
  const v = vipVars(p);
  return { text: fill(p.data.text || "Ainda dá tempo! Liberei um desconto no <b>{vip}</b>:", v), buttons: [fill(p.data.buy_text || "{produto} · {valor}", v).replace(/<[^>]+>/g, "")] };
}

function yesNoPreview(p: In): Out {
  const pack = p.type === "upsell" && isPack(p.data);
  const v = pack ? packVars(p) : oneVars(p);
  const text = fill(p.data.text || (pack ? "🎁 Leve também:\n{produtos}\n\nDe <s>{de}</s> por apenas <b>{valor}</b>" : DEFAULT_TEXT[p.type] ?? ""), v);
  return { text, buttons: [fill(p.data.yes_text || (pack ? "✅ Quero os {quantidade} por {valor}" : "✅ Sim, quero ({valor})"), v), p.data.no_text || "Não, obrigado"] };
}

/** Linhas das faixas do combo, iguais às do robô (combo.ts#comboRules). */
function comboRules(d: TgBoardData) {
  if (d.price_mode === "fixed") {
    return (d.prices ?? []).filter((p) => Number(p.price) > 0).sort((a, b) => a.qty - b.qty)
      .map((p) => `${p.qty} ${p.qty === 1 ? "item" : "itens"}: <b>${brl(Number(p.price))}</b>`).join("\n");
  }
  return (d.tiers ?? []).filter((t) => t.pct > 0).map((t) => `${t.min}+ itens: <b>-${t.pct}%</b>`).join("\n");
}

/** Combo (e order bump em combo) como a primeira mensagem do robô: itens ⬜, faixas no texto e, no bump, "só o meu plano · preço". */
function comboPreview(p: In): Out {
  const d = p.data;
  const base = d.as_bump ? vipOffer(p) : undefined;
  const baseVal = brl(Number(base?.price ?? 0));
  const items = (d.offer_ids ?? []).map((id) => p.offers.find((o) => o.id === id)).filter((o): o is TgOffer => !!o && o.id !== base?.id);
  const head = fill(d.text || (d.as_bump ? "Antes de pagar: quer levar mais grupos com desconto? 👇" : "Monte seu combo 👇"), { produto: base?.name ?? "", valor: baseVal });
  const rules = comboRules(d);
  const label = (o: TgOffer) => (d.plan_buttons?.[o.id]?.text || `${o.name} · {valor}`).replace(/\{valor\}/g, brl(Number(o.price)));
  const buttons = items.map((o) => `⬜ ${label(o)}`);
  if (d.as_bump) buttons.push(`${d.skip_text || "➡️ Não, quero só o meu plano"} · ${baseVal}`);
  return { text: `${head}${rules ? `\n\n${rules}` : ""}`, buttons: eyeBtn(d, buttons) };
}

const eyeBtn = (d: TgBoardData, b: string[]) => (d.preview_eye ? [...b, d.preview_btn || "👁 Toque aqui para ver a prévia"] : b);

/** Planos com "listar no texto": nome, preço riscado e preço com desconto (board.ts#runPlans). */
function planLines(d: TgBoardData, offers: TgOffer[]) {
  const pct = Number(d.discount ?? 0);
  return ((d.offer_ids ?? []).map((id) => offers.find((o) => o.id === id)).filter(Boolean) as TgOffer[])
    .map((o) => `• <b>${o.name}</b> — ${pct ? `<s>${brl(Number(o.price))}</s> ` : ""}${brl(off(Number(o.price), pct))}`).join("\n");
}

function keysPreview({ type, data, offers }: In): Out {
  const plans = type !== "message" || (data.offer_ids ?? []).length > 0;
  const keys = plans ? [...planKeys(data, offers), ...buttonKeys(data)] : buttonKeys(data);
  const head = fillSample(data.text || DEFAULT_TEXT[type] || "");
  const text = plans && data.list_plans === true ? `${head}\n\n${planLines(data, offers)}` : head;
  return { text, buttons: keys.map((k) => k.text) };
}

/** Texto e botões do bloco, prontos para mostrar. */
export function blockPreview(p: In): Out {
  if (p.type === "downsell" && p.data.dynamic) return dynamicPreview(p);
  if (p.type === "upsell" || p.type === "bump") return yesNoPreview(p);
  if (p.type === "combo") return comboPreview(p);
  return keysPreview(p);
}
