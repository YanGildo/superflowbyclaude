// Copiar e colar blocos (Ctrl+C / Ctrl+V), inclusive entre fluxos (abas): fica guardado no navegador.
import { useCallback, useEffect } from "react";
import type { Edge } from "@xyflow/react";
import { toast } from "sonner";
import { shortId } from "@/lib/tgBoard";
import { offersIn, remapOffers, type BoardItem, type ItemsApi } from "@/lib/tgBoardItems";
import { withCollapsed } from "@/lib/tgBoardCollapse";
import type { BoardFlowNode } from "./BoardNode";
import { CLIP_KEY as KEY, clipItems, type ItemClip } from "./useBoardItems";

type Clip = { type?: "blocks"; nodes: BoardFlowNode[]; edges: Edge[] };

const typing = (el: EventTarget | null) => { const t = el as HTMLElement | null; return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable); };

function readAny(): Clip | ItemClip | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "null") as Clip | ItemClip | null; } catch { return null; }
}
const read = (): Clip | null => { const c = readAny(); return c && c.type !== "item" ? c : null; };

/** Um quadro só tem um Início: colando onde já existe um, o Início copiado fica de fora e os blocos que saíam dele
 *  (loose) ficam selecionados para você ligar no botão certo. */
function noSecondStart(clip: Clip | null, nodes: BoardFlowNode[]): (Clip & { loose?: string[] }) | null {
  const extra = clip?.nodes.find((n) => n.type === "start");
  if (!clip || !extra || !nodes.some((n) => n.type === "start")) return clip;
  const loose = clip.edges.filter((e) => e.source === extra.id).map((e) => e.target);
  toast.info(loose.length
    ? "Este quadro já tem um Início, então colei sem ele. Os blocos que saíam do Início estão selecionados: ligue-os no botão de onde devem sair."
    : "Este quadro já tem um Início.");
  return { nodes: clip.nodes.filter((n) => n !== extra), edges: clip.edges.filter((e) => e.source !== extra.id && e.target !== extra.id), loose };
}

type Opts = {
  nodes: BoardFlowNode[]; edges: Edge[]; setNodes: (f: (ns: BoardFlowNode[]) => BoardFlowNode[]) => void; setEdges: (f: (es: Edge[]) => Edge[]) => void;
  items: ItemsApi; pasteItems: (to: string, items: BoardItem[]) => void | Promise<void>;
  clone: (ids: string[]) => Promise<Map<string, string>>;
};

export function useBoardClipboard({ nodes, edges, setNodes, setEdges, items, pasteItems, clone }: Opts) {
  const copy = useCallback((ids?: string[]) => {
    // Bloco recolhido leva junto o que ele esconde. O Início só vai junto quando está recolhido (ao colar, vê se o quadro já tem um).
    const chosen = nodes.filter((n) => (ids ? ids.includes(n.id) : n.selected) && (n.type !== "start" || n.data.collapsed)).map((n) => n.id);
    const all = withCollapsed(chosen, nodes, edges);
    const pick = nodes.filter((n) => all.includes(n.id));
    if (!pick.length) return;
    const set = new Set(pick.map((n) => n.id));
    const clip: Clip = { type: "blocks", nodes: pick.map((n) => ({ ...n, selected: false, data: { ...n.data, stats: undefined } })), edges: edges.filter((e) => set.has(e.source) && set.has(e.target)) };
    try { localStorage.setItem(KEY, JSON.stringify(clip)); } catch { /* sem armazenamento */ }
    toast.success(`${pick.length} bloco(s) copiado(s). Cole aqui ou em outro fluxo com Ctrl+V.`);
  }, [nodes, edges]);

  /** Cola com as setas entre eles. at = posição do canto (botão direito); sem at, um pouco abaixo do original. */
  const paste = useCallback(async (at?: { x: number; y: number }) => {
    const clip = noSecondStart(read(), nodes);
    if (!clip?.nodes.length) return toast.info("Nada copiado ainda. Selecione blocos e aperte Ctrl+V.");
    // Os planos dos blocos colados viram cópias próprias: mexer na cópia não muda o original.
    const map = await clone(clip.nodes.flatMap((n) => offersIn(n.data))).catch((e: Error) => { toast.error(`Planos não copiados: ${e.message}`); return new Map<string, string>(); });
    const ids = new Map(clip.nodes.map((n) => [n.id, shortId()]));
    const nid = (old: string) => ids.get(old) ?? old;
    const minX = Math.min(...clip.nodes.map((n) => n.position.x)), minY = Math.min(...clip.nodes.map((n) => n.position.y));
    const dx = at ? at.x - minX : 60, dy = at ? at.y - minY : 60;
    const fresh = clip.nodes.map((n) => ({ ...n, id: nid(n.id), position: { x: n.position.x + dx, y: n.position.y + dy }, selected: !clip.loose || clip.loose.includes(n.id), data: remapOffers(structuredClone(n.data), map) }));
    const links = clip.edges.map((e) => {
      const h = e.sourceHandle ? map.get(e.sourceHandle) ?? e.sourceHandle : e.sourceHandle;
      return { ...e, id: `${nid(e.source)}-${h}-${nid(e.target)}`, source: nid(e.source), sourceHandle: h, target: nid(e.target), selected: false };
    });
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), ...fresh]);
    setEdges((es) => [...es, ...links]);
  }, [nodes, setNodes, setEdges, clone]);

  /** Ctrl+V: peça copiada vai para dentro do bloco escolhido; blocos copiados viram blocos novos. */
  const pasteAny = useCallback(() => {
    const clip = readAny();
    if (clip?.type !== "item") return paste();
    const to = nodes.find((n) => n.selected)?.id ?? items.picked?.node;
    if (!to) return toast.info("Clique no bloco onde quer colar e aperte Ctrl+V.");
    void pasteItems(to, clipItems(clip));
  }, [nodes, items.picked, paste, pasteItems]);

  /** Teclas de peça (Delete/Esc) — devolve true se tratou. */
  const pieceKey = useCallback((e: KeyboardEvent) => {
    if (items.picked && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); e.stopImmediatePropagation(); items.remove(); return true; }
    if (e.key === "Escape") { items.pick("", null); return true; }
    return false;
  }, [items]);

  /** Atalhos com Ctrl: valem para a peça escolhida, senão para os blocos. */
  const ctrlKey = useCallback((e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (k === "c") return items.picked ? items.copy() : copy();
    if (k === "v") { e.preventDefault(); return pasteAny(); }
    if (k === "d") { e.preventDefault(); if (items.picked) return items.duplicate(); copy(); return paste(); }
    if (k === "a") { e.preventDefault(); setNodes((ns) => ns.map((n) => ({ ...n, selected: true }))); }
  }, [items, copy, paste, pasteAny, setNodes]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || pieceKey(e)) return;
      if (e.ctrlKey || e.metaKey) ctrlKey(e);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [pieceKey, ctrlKey]);

  return { copy, paste };
}
