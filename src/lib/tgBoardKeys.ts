// Teclas (botões do Telegram) de um bloco do Quadro: planos com preço e botões; cada uma é uma peça que dá para copiar/arrastar.
import type { TgOffer } from "@/integrations/supabase/types";
import { brl } from "./format";
import type { TgBoardButton, TgBoardData } from "./tgBoard";

export type Key = { id?: string; text: string; color?: TgBoardButton["color"]; url?: string; at?: string; tag?: string | null; side?: string };

const planKey = (o: TgOffer, d: TgBoardData): Key => {
  const pct = Number(d.discount ?? 0);
  const price = pct ? Math.max(0.01, Math.round(Number(o.price) * (100 - pct)) / 100) : Number(o.price);
  const custom = d.plan_buttons?.[o.id];
  return { id: o.id, text: custom?.text || `${o.name} · ${brl(price)}`, color: custom?.color, at: `p:${o.id}`, tag: o.tag };
};
/** Botões de um bloco como teclas do Telegram (cada um é uma peça que dá para copiar/arrastar). */
export const buttonKeys = (d: TgBoardData): Key[] => (d.buttons ?? []).filter((b) => b.text || !b.url).map((b) => ({ id: b.url ? undefined : b.id, text: b.text, color: b.color, url: b.url, at: `b:${b.id}` }));
/** Planos de um bloco como teclas (com preço e o texto/cor personalizados). */
export const planKeys = (d: TgBoardData, offers: TgOffer[]): Key[] => {
  const chosen = (d.offer_ids ?? []).map((x) => offers.find((o) => o.id === x)).filter(Boolean) as TgOffer[];
  const missing = (d.offer_ids ?? []).filter((x) => !offers.some((o) => o.id === x));
  return [...chosen.map((o) => planKey(o, d)), ...missing.map((x) => ({ id: x, text: "plano apagado", at: `p:${x}` }))];
};

