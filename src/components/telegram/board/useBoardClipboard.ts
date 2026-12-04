// Copiar e colar blocos (Ctrl+C / Ctrl+V), inclusive entre fluxos (abas): fica guardado no navegador.
import { useCallback, useEffect } from "react";
import type { Edge } from "@xyflow/react";
import { toast } from "sonner";
import { shortId } from "@/lib/tgBoard";
import type { BoardFlowNode } from "./BoardNode";

const KEY = "superflow.quadro.copia";
type Clip = { nodes: BoardFlowNode[]; edges: Edge[] };

const typing = (el: EventTarget | null) => { const t = el as HTMLElement | null; return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable); };

function read(): Clip | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "null") as Clip | null; } catch { return null; }
}

type Opts = { nodes: BoardFlowNode[]; edges: Edge[]; setNodes: (f: (ns: BoardFlowNode[]) => BoardFlowNode[]) => void; setEdges: (f: (es: Edge[]) => Edge[]) => void };

export function useBoardClipboard({ nodes, edges, setNodes, setEdges }: Opts) {
  const copy = useCallback((ids?: string[]) => {
    const pick = nodes.filter((n) => (ids ? ids.includes(n.id) : n.selected) && n.type !== "start");
    if (!pick.length) return;
    const set = new Set(pick.map((n) => n.id));
    const clip: Clip = { nodes: pick.map((n) => ({ ...n, selected: false, data: { ...n.data, stats: undefined } })), edges: edges.filter((e) => set.has(e.source) && set.has(e.target)) };
    try { localStorage.setItem(KEY, JSON.stringify(clip)); } catch { /* sem armazenamento */ }
    toast.success(`${pick.length} bloco(s) copiado(s). Cole aqui ou em outro fluxo com Ctrl+V.`);
  }, [nodes, edges]);

  /** Cola com as setas entre eles. at = posição do canto (botão direito); sem at, um pouco abaixo do original. */
  const paste = useCallback((at?: { x: number; y: number }) => {
    const clip = read();
    if (!clip?.nodes.length) return toast.info("Nada copiado ainda. Selecione blocos e aperte Ctrl+C.");
    const ids = new Map(clip.nodes.map((n) => [n.id, shortId()]));
    const nid = (old: string) => ids.get(old) ?? old;
    const minX = Math.min(...clip.nodes.map((n) => n.position.x)), minY = Math.min(...clip.nodes.map((n) => n.position.y));
    const dx = at ? at.x - minX : 60, dy = at ? at.y - minY : 60;
    const fresh = clip.nodes.map((n) => ({ ...n, id: nid(n.id), position: { x: n.position.x + dx, y: n.position.y + dy }, selected: true, data: structuredClone(n.data) }));
    const links = clip.edges.map((e) => ({ ...e, id: `${nid(e.source)}-${e.sourceHandle}-${nid(e.target)}`, source: nid(e.source), target: nid(e.target), selected: false }));
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), ...fresh]);
    setEdges((es) => [...es, ...links]);
  }, [setNodes, setEdges]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || typing(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === "c") { copy(); }
      else if (k === "v") { e.preventDefault(); paste(); }
      else if (k === "d") { e.preventDefault(); copy(); paste(); }
      else if (k === "a") { e.preventDefault(); setNodes((ns) => ns.map((n) => ({ ...n, selected: true }))); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [copy, paste, setNodes]);

  return { copy, paste };
}
