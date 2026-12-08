// Peças dentro dos blocos (botão, plano, texto, mídia): escolher (Ctrl+clique = várias), copiar/colar (Ctrl+C / Ctrl+V),
// duplicar, apagar e arrastar entre blocos. Tudo vale para todas as peças escolhidas de uma vez.
import { useCallback, useState } from "react";
import type { Edge } from "@xyflow/react";
import { toast } from "sonner";
import { addItem, handleOf, itemName, removeItem, takeItem, type BoardItem, type ItemPick, type ItemRef, type ItemsApi } from "@/lib/tgBoardItems";
import type { TgBoardData } from "@/lib/tgBoard";
import type { BoardFlowNode } from "./BoardNode";

export const CLIP_KEY = "superflow.quadro.copia";
/** item: formato antigo (uma peça só), ainda aceito ao colar. */
export type ItemClip = { type: "item"; items?: BoardItem[]; item?: BoardItem; at: number };
export const clipItems = (c: ItemClip) => c.items ?? (c.item ? [c.item] : []);

type Opts = {
  nodes: BoardFlowNode[]; setNodes: (f: (ns: BoardFlowNode[]) => BoardFlowNode[]) => void; setEdges: (f: (es: Edge[]) => Edge[]) => void;
  /** Faz cópias independentes dos planos (original → cópia). */
  clone: (ids: string[]) => Promise<Map<string, string>>;
};

const refOf = (item: BoardItem, handle?: string, data?: TgBoardData): ItemRef =>
  item.kind === "button" ? `b:${handle ?? item.button.id}` : item.kind === "plan" ? `p:${item.offerId}` : item.kind === "text" ? "t" : `m:${Math.max(0, (data?.media?.length ?? 1) - 1)}`;
const same = (a: ItemPick, b: ItemPick) => a.node === b.node && a.ref === b.ref;
// Tirar mídias da maior posição para a menor: tirar uma muda a posição das seguintes.
const mediaAt = (ref: ItemRef) => (ref.startsWith("m:") ? Number(ref.slice(2)) : -1);
const byMediaDesc = (a: ItemPick, b: ItemPick) => mediaAt(b.ref) - mediaAt(a.ref);
const plural = (n: number, one: string) => (n === 1 ? one : `${n} peças`);

export function useBoardItems({ nodes, setNodes, setEdges, clone }: Opts) {
  /** Copiar um plano cria um plano novo igual: editar a cópia (etiqueta, grupo, preço) não mexe no original. */
  const own = async (item: BoardItem): Promise<BoardItem | null> => {
    if (item.kind !== "plan") return item;
    try {
      const id = (await clone([item.offerId])).get(item.offerId);
      return id ? { ...item, offerId: id } : null;
    } catch (e) { toast.error(`Não consegui copiar o plano: ${(e as Error).message}`); return null; }
  };
  const [picks, setPicks] = useState<ItemPick[]>([]);
  const nodeOf = useCallback((id: string) => nodes.find((n) => n.id === id), [nodes]);

  /** Rascunho dos blocos: várias peças mudam o mesmo bloco em sequência; grava tudo de uma vez no fim. */
  const draft = () => {
    const work = new Map<string, TgBoardData>();
    const get = (id: string) => work.get(id) ?? nodeOf(id)?.data;
    const commit = () => setNodes((ns) => ns.map((n) => { const d = work.get(n.id); return d ? { ...n, data: { ...d, stats: n.data.stats } } : n; }));
    return { get, set: (id: string, d: TgBoardData) => work.set(id, d), commit };
  };
  /** Peças escolhidas que ainda existem, com o conteúdo e a seta de cada uma (lidas antes de qualquer mudança). */
  const taken = (list: ItemPick[], get: (id: string) => TgBoardData | undefined) => list.flatMap((p) => {
    const d = get(p.node);
    const item = d && takeItem(d, p.ref);
    return item && d ? [{ ...p, item, handle: handleOf(d, p.ref) }] : [];
  });
  const dropEdges = (gone: { node: string; handle?: string }[]) => {
    const keys = new Set(gone.filter((g) => g.handle).map((g) => `${g.node}|${g.handle}`));
    if (keys.size) setEdges((es) => es.filter((e) => !keys.has(`${e.source}|${e.sourceHandle}`)));
  };

  type Got = ReturnType<typeof taken>[number];
  type Link = { from: string; h: string; nh: string };

  /** Põe cada peça no rascunho do bloco "to"; devolve onde cada uma ficou e as setas a levar. */
  const placeAll = async (b: ReturnType<typeof draft>, got: Got[], at: { to: string; type: string }, asCopy: boolean) => {
    const { to, type } = at;
    const out = { links: [] as Link[], placed: [] as ItemPick[], moved: [] as Got[], refused: 0 };
    for (const g of got) {
      const item = asCopy ? await own(g.item) : g.item;
      const res = item && addItem(type as never, b.get(to) ?? {}, item, !asCopy);
      if (!item || !res) { out.refused++; continue; }
      b.set(to, res.data);
      if (g.handle && res.handle) out.links.push({ from: g.node, h: g.handle, nh: res.handle });
      out.placed.push({ node: to, ref: refOf(item, res.handle, res.data) });
      if (!asCopy) out.moved.push(g);
    }
    return out;
  };
  const copyEdges = (to: string, links: Link[]) => {
    if (links.length) setEdges((es) => [...es, ...links.flatMap((x) => es.filter((e) => e.source === x.from && e.sourceHandle === x.h).map((e) => ({ ...e, id: `${to}-${x.nh}-${e.target}`, source: to, sourceHandle: x.nh })))]);
  };

  /** Leva (ou copia) as peças para o bloco "to". A seta vai junto: mover tira a antiga, copiar faz uma cópia dela. */
  const transfer = async (list: ItemPick[], to: string, asCopy: boolean) => {
    const target = nodeOf(to);
    if (!target) return;
    const b = draft();
    const r = await placeAll(b, taken(list, b.get).filter((g) => asCopy || g.node !== to), { to, type: target.type ?? "message" }, asCopy);
    for (const g of [...r.moved].sort(byMediaDesc)) { const d = b.get(g.node); if (d) b.set(g.node, removeItem(d, g.ref)); }
    b.commit();
    copyEdges(to, r.links);
    dropEdges(r.moved);
    if (r.refused) toast.info(`${r.refused === 1 ? "Uma peça não coube" : `${r.refused} peças não couberam`} nesse bloco (ele não aceita esse tipo, ou o plano já está lá).`);
    if (r.placed.length) setPicks(r.placed);
  };

  const copy = () => {
    const items = taken(picks, (id) => nodeOf(id)?.data).map((g) => g.item);
    if (!items.length) return;
    try { localStorage.setItem(CLIP_KEY, JSON.stringify({ type: "item", items, at: Date.now() } satisfies ItemClip)); } catch { /* sem armazenamento */ }
    const what = items.length === 1 ? itemName(items[0]) : `${items.length} peças`;
    toast.success(`${what[0].toUpperCase()}${what.slice(1)} ${items.length === 1 ? "copiado" : "copiadas"}. Escolha um bloco e aperte Ctrl+V.`);
  };

  /** Cola as peças copiadas dentro do bloco (as setas ficam livres para você ligar). own = cópias independentes dos planos. */
  const put = async (to: string, items: BoardItem[], independent: boolean) => {
    const target = nodeOf(to);
    if (!target) return;
    const b = draft();
    let ok = 0;
    for (const it of items) {
      const mine = independent ? await own(it) : it;
      const res = mine && addItem(target.type as never, b.get(to) ?? {}, mine);
      if (res) { b.set(to, res.data); ok++; }
    }
    b.commit();
    if (!ok) toast.info("Esse bloco não aceita essa peça (ou o plano já está nele).");
    else if (independent) toast.success(`${plural(ok, itemName(items[0]))} ${ok === 1 ? "colado" : "coladas"} no bloco (cópia independente).`);
  };

  const duplicate = async () => {
    for (const node of [...new Set(picks.map((p) => p.node))]) await transfer(picks.filter((p) => p.node === node), node, true);
  };

  const remove = () => {
    const b = draft();
    const got = taken(picks, b.get);
    for (const g of [...got].sort(byMediaDesc)) { const d = b.get(g.node); if (d) b.set(g.node, removeItem(d, g.ref)); }
    b.commit();
    dropEdges(got);
    setPicks([]);
  };

  const pick = (node: string, ref: ItemRef | null, add = false) => setPicks((ps) => {
    if (!ref) return [];
    const p = { node, ref };
    if (!add) return [p];
    return ps.some((x) => same(x, p)) ? ps.filter((x) => !same(x, p)) : [...ps, p];
  });

  const api: ItemsApi = {
    picked: picks[picks.length - 1] ?? null, picks, pick, copy, duplicate: () => void duplicate(), remove,
    drop: (list, to, asCopy) => void transfer(list, to, asCopy),
    add: (to, item) => void put(to, [item], false),
  };
  return { items: api, pasteItems: (to: string, items: BoardItem[]) => put(to, items, true) };
}
