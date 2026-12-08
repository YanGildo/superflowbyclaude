// Peças dentro dos blocos (botão, plano, texto, mídia): escolher, copiar/colar (Ctrl+C / Ctrl+V), duplicar, apagar e arrastar entre blocos.
import { useCallback, useState } from "react";
import type { Edge } from "@xyflow/react";
import { toast } from "sonner";
import { addItem, handleOf, itemName, removeItem, takeItem, type BoardItem, type ItemRef, type ItemsApi } from "@/lib/tgBoardItems";
import type { TgBoardData } from "@/lib/tgBoard";
import type { BoardFlowNode } from "./BoardNode";

export const CLIP_KEY = "superflow.quadro.copia";
export type ItemClip = { type: "item"; item: BoardItem; at: number };

type Opts = {
  nodes: BoardFlowNode[]; setNodes: (f: (ns: BoardFlowNode[]) => BoardFlowNode[]) => void; setEdges: (f: (es: Edge[]) => Edge[]) => void;
  /** Faz cópias independentes dos planos (original → cópia). */
  clone: (ids: string[]) => Promise<Map<string, string>>;
};

const refOf = (item: BoardItem, handle?: string, data?: TgBoardData): ItemRef =>
  item.kind === "button" ? `b:${handle ?? item.button.id}` : item.kind === "plan" ? `p:${item.offerId}` : item.kind === "text" ? "t" : `m:${Math.max(0, (data?.media?.length ?? 1) - 1)}`;

export function useBoardItems({ nodes, setNodes, setEdges, clone }: Opts) {
  /** Copiar um plano cria um plano novo igual: editar a cópia (etiqueta, grupo, preço) não mexe no original. */
  const own = async (item: BoardItem): Promise<BoardItem | null> => {
    if (item.kind !== "plan") return item;
    try {
      const id = (await clone([item.offerId])).get(item.offerId);
      return id ? { ...item, offerId: id } : null;
    } catch (e) { toast.error(`Não consegui copiar o plano: ${(e as Error).message}`); return null; }
  };
  const [picked, setPicked] = useState<{ node: string; ref: ItemRef } | null>(null);
  const nodeOf = useCallback((id: string) => nodes.find((n) => n.id === id), [nodes]);
  const patch = (id: string, data: TgBoardData) => setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...data, stats: n.data.stats } } : n)));

  /** Põe a peça no bloco "to". from/oldHandle: de onde veio (para levar ou copiar a seta). */
  const place = (to: string, item: BoardItem, move?: { from: string; handle?: string }) => {
    const target = nodeOf(to);
    const res = target && addItem(target.type as never, target.data, item, !!move);
    if (!target || !res) { toast.info(`Esse bloco não aceita ${item.kind === "plan" ? "esse plano (ou ele já está lá)" : itemName(item)}.`); return null; }
    patch(to, res.data);
    const h = move?.handle;
    if (h && res.handle && move) {
      setEdges((es) => {
        const mine = es.filter((e) => e.source === move.from && e.sourceHandle === h);
        const moved = mine.map((e) => ({ ...e, id: `${to}-${res.handle}-${e.target}`, source: to, sourceHandle: res.handle }));
        return [...es, ...moved];
      });
    }
    return res;
  };

  const copy = useCallback(() => {
    const n = picked && nodeOf(picked.node);
    const item = n && picked ? takeItem(n.data, picked.ref) : null;
    if (!item) return;
    try { localStorage.setItem(CLIP_KEY, JSON.stringify({ type: "item", item, at: Date.now() } satisfies ItemClip)); } catch { /* sem armazenamento */ }
    toast.success(`${itemName(item)[0].toUpperCase()}${itemName(item).slice(1)} copiado. Escolha um bloco e aperte Ctrl+V.`);
  }, [picked, nodeOf]);

  /** Cola a peça copiada dentro do bloco (a seta do botão/plano fica livre para você ligar). */
  const paste = async (to: string, item: BoardItem) => {
    const mine = await own(item);
    if (mine && place(to, mine)) toast.success(`${itemName(item)} colado no bloco (cópia independente).`);
  };

  const duplicate = async () => {
    const n = picked && nodeOf(picked.node);
    const item = n && picked ? takeItem(n.data, picked.ref) : null;
    const mine = item && await own(item);
    if (n && mine && picked) place(n.id, mine, { from: n.id, handle: handleOf(n.data, picked.ref) });
  };

  const remove = () => {
    const n = picked && nodeOf(picked.node);
    if (!n || !picked) return;
    const h = handleOf(n.data, picked.ref);
    patch(n.id, removeItem(n.data, picked.ref));
    if (h) setEdges((es) => es.filter((e) => !(e.source === n.id && e.sourceHandle === h)));
    setPicked(null);
  };

  /** Mover: a peça some do bloco de origem e a seta antiga sai junto (a nova já está no bloco de destino). */
  const detach = (src: BoardFlowNode, ref: ItemRef, h: string | undefined, other: boolean) => {
    if (other) patch(src.id, removeItem(src.data, ref));
    if (h) setEdges((es) => es.filter((e) => !(e.source === src.id && e.sourceHandle === h)));
  };

  const drop = async (from: string, ref: ItemRef, to: string, asCopy: boolean) => {
    const src = nodeOf(from);
    const found = src ? takeItem(src.data, ref) : null;
    if (!src || !found || (from === to && !asCopy)) return;
    const item = asCopy ? await own(found) : found;
    if (!item) return;
    const h = handleOf(src.data, ref);
    const res = place(to, item, { from, handle: h });
    if (!res) return;
    if (!asCopy) detach(src, ref, h, from !== to);
    setPicked({ node: to, ref: refOf(item, res.handle, res.data) });
  };

  const api: ItemsApi = { picked, pick: (node, ref) => setPicked(ref ? { node, ref } : null), copy, duplicate: () => void duplicate(), remove, drop: (...a) => void drop(...a) };
  return { items: api, pasteItem: paste };
}
