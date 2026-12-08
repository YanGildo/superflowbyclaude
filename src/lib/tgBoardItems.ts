// Peças de dentro de um bloco do Quadro: botão, plano, texto e cada mídia.
// Dá para copiar, colar, duplicar, apagar e arrastar uma peça de um bloco para outro (a seta vai junto).
import { createContext } from "react";
import type { TgMedia } from "@/integrations/supabase/types";
import { shortId, type TgBoardButton, type TgBoardData, type TgBoardKind } from "./tgBoard";

/** Referência de uma peça: "b:<id do botão>", "p:<id do plano>", "t" (texto) ou "m:<posição da mídia>". */
export type ItemRef = string;
export type BoardItem =
  | { kind: "button"; button: TgBoardButton }
  | { kind: "plan"; offerId: string; custom?: { text?: string; color?: TgBoardButton["color"] } }
  | { kind: "text"; text: string }
  | { kind: "media"; media: TgMedia };

const ACCEPTS: Record<BoardItem["kind"], TgBoardKind[]> = {
  button: ["message", "plans", "downsell"],
  plan: ["message", "plans", "downsell", "combo"],
  text: ["message", "plans", "downsell", "combo", "bump", "upsell"],
  media: ["message", "plans", "downsell", "combo", "bump", "upsell"],
};
const NAMES: Record<BoardItem["kind"], string> = { button: "botão", plan: "plano", text: "texto", media: "mídia" };
export const itemName = (i: BoardItem) => NAMES[i.kind];
export const accepts = (kind: TgBoardKind, item: BoardItem) => ACCEPTS[item.kind].includes(kind);

/** Pega a peça do bloco (ou null se não existe mais). */
export function takeItem(d: TgBoardData, ref: ItemRef): BoardItem | null {
  const [k, v] = [ref.slice(0, 1), ref.slice(2)];
  if (k === "b") { const b = (d.buttons ?? []).find((x) => x.id === v); return b ? { kind: "button", button: b } : null; }
  if (k === "p") return (d.offer_ids ?? []).includes(v) ? { kind: "plan", offerId: v, custom: d.plan_buttons?.[v] } : null;
  if (k === "t") return d.text ? { kind: "text", text: d.text } : null;
  const m = (d.media ?? [])[Number(v)];
  return m ? { kind: "media", media: m } : null;
}

/** Tira a peça do bloco. */
export function removeItem(d: TgBoardData, ref: ItemRef): TgBoardData {
  const [k, v] = [ref.slice(0, 1), ref.slice(2)];
  if (k === "b") return { ...d, buttons: (d.buttons ?? []).filter((x) => x.id !== v) };
  if (k === "p") {
    const pb = Object.fromEntries(Object.entries(d.plan_buttons ?? {}).filter(([k2]) => k2 !== v));
    return { ...d, offer_ids: (d.offer_ids ?? []).filter((x) => x !== v), exclusive: (d.exclusive ?? []).filter((x) => x !== v), plan_buttons: pb };
  }
  if (k === "t") return { ...d, text: "" };
  return { ...d, media: (d.media ?? []).filter((_, i) => i !== Number(v)) };
}

type Added = { data: TgBoardData; handle?: string } | null;

function addButton(d: TgBoardData, b: TgBoardButton, keepId: boolean): Added {
  const taken = (d.buttons ?? []).some((x) => x.id === b.id);
  const button = { ...b, id: keepId && !taken ? b.id : shortId() };
  return { data: { ...d, buttons: [...(d.buttons ?? []), button] }, handle: button.url ? undefined : button.id };
}

function addPlan(kind: TgBoardKind, d: TgBoardData, item: Extract<BoardItem, { kind: "plan" }>): Added {
  if ((d.offer_ids ?? []).includes(item.offerId)) return null;
  const pb = item.custom ? { ...(d.plan_buttons ?? {}), [item.offerId]: item.custom } : d.plan_buttons;
  return { data: { ...d, offer_ids: [...(d.offer_ids ?? []), item.offerId], ...(pb ? { plan_buttons: pb } : {}) }, handle: kind === "combo" ? undefined : item.offerId };
}

/**
 * Põe a peça no bloco. Devolve o bloco novo e a bolinha (seta) da peça nele: a do botão ganha id novo se já existir,
 * a do plano é o próprio plano. null = este bloco não aceita a peça (ou o plano já está nele).
 */
export function addItem(kind: TgBoardKind, d: TgBoardData, item: BoardItem, keepId = false): Added {
  if (!accepts(kind, item)) return null;
  if (item.kind === "button") return addButton(d, item.button, keepId);
  if (item.kind === "plan") return addPlan(kind, d, item);
  if (item.kind === "text") return { data: { ...d, text: d.text ? `${d.text}\n\n${item.text}` : item.text } };
  return (d.media ?? []).length >= 10 ? null : { data: { ...d, media: [...(d.media ?? []), item.media] } };
}

/** Bolinha (seta) de uma peça, se tiver. */
export function handleOf(d: TgBoardData, ref: ItemRef): string | undefined {
  const it = takeItem(d, ref);
  if (it?.kind === "button") return it.button.url ? undefined : it.button.id;
  if (it?.kind === "plan") return it.offerId;
  return undefined;
}

export type ItemPick = { node: string; ref: ItemRef };
/** Peças escolhidas no Quadro (clique; Ctrl+clique soma) e as ações sobre elas; os blocos leem daqui para desenhar o destaque. */
export type ItemsApi = {
  /** A última escolhida (a que mostra a barrinha de ações). */
  picked: ItemPick | null;
  picks: ItemPick[];
  /** add = Ctrl+clique: soma (ou tira) da seleção em vez de trocar. ref null = limpa. */
  pick: (node: string, ref: ItemRef | null, add?: boolean) => void;
  copy: () => void; duplicate: () => void; remove: () => void;
  /** Solta peças arrastadas em outro bloco. copy = Ctrl/Alt segurado (copia em vez de mover). */
  drop: (list: ItemPick[], to: string, copy: boolean) => void;
  /** Peça nova vinda da aba esquerda (botão, plano). */
  add: (to: string, item: BoardItem) => void;
};
/** O que vai no arraste: peças de blocos (list) ou uma peça nova da aba esquerda (item). */
export type ItemDrag = { list?: ItemPick[]; item?: BoardItem };
export const ITEM_DRAG = "application/superflow-tg-item";
export const BoardItemsContext = createContext<ItemsApi>({ picked: null, picks: [], pick: () => undefined, copy: () => undefined, duplicate: () => undefined, remove: () => undefined, drop: () => undefined, add: () => undefined });

/** Planos usados por um bloco (vitrine, combo, mensagem, order bump, upsell). */
export const offersIn = (d: TgBoardData) => [...(d.offer_ids ?? []), ...(d.offer_id ? [d.offer_id] : [])];

/** Troca os planos do bloco pelas cópias (map: original → cópia). Botões personalizados e "só um destes" vão junto. */
export function remapOffers(d: TgBoardData, map: Map<string, string>): TgBoardData {
  if (!map.size) return d;
  const m = (id: string) => map.get(id) ?? id;
  return {
    ...d,
    ...(d.offer_ids ? { offer_ids: d.offer_ids.map(m) } : {}),
    ...(d.exclusive ? { exclusive: d.exclusive.map(m) } : {}),
    ...(d.offer_id ? { offer_id: m(d.offer_id) } : {}),
    ...(d.plan_buttons ? { plan_buttons: Object.fromEntries(Object.entries(d.plan_buttons).map(([k, v]) => [m(k), v])) } : {}),
  };
}
