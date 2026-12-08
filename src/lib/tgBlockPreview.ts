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

function vipVars({ data, offers, vip }: In) {
  const o = lifetimeOf((vip?.offers ?? []).map((id) => offers.find((x) => x.id === id)).filter(Boolean) as TgOffer[]);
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

function keysPreview({ type, data, offers }: In): Out {
  const keys = type === "message" ? buttonKeys(data) : [...planKeys(data, offers), ...buttonKeys(data)];
  if (type === "combo") keys.push({ id: "ok", text: data.finish_text || "💰 Finalizar" }, ...(data.as_bump ? [{ id: "skip", text: data.skip_text || "➡️ Não, quero só o meu plano" }] : []));
  return { text: fillSample(data.text || DEFAULT_TEXT[type] || ""), buttons: keys.map((k) => k.text) };
}

/** Texto e botões do bloco, prontos para mostrar. */
export function blockPreview(p: In): Out {
  if (p.type === "downsell" && p.data.dynamic) return dynamicPreview(p);
  if (p.type === "upsell" || p.type === "bump") return yesNoPreview(p);
  return keysPreview(p);
}
