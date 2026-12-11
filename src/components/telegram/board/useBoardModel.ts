// Estado do quadro: blocos, setas, salvar (na mão, com histórico), desfazer e as ações de editar.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addEdge, useEdgesState, useNodesState, type Connection, type Edge } from "@xyflow/react";
import { useCrmMutations } from "@/hooks/useCrm";
import { tgAdmin } from "@/hooks/useTelegram";
import { useSaveVersion } from "@/hooks/useBoardVersions";
import { canonJson, fetchSavedBoard } from "@/hooks/useFlowSettings";
import { toast } from "sonner";
import type { TgFlow } from "@/integrations/supabase/types";
import { newNode, shortId, type TgBoard, type TgBoardData, type TgBoardKind } from "@/lib/tgBoard";
import type { BoardFlowNode } from "./BoardNode";
import { useBoardHistory } from "./useBoardHistory";
import { useBoardClipboard } from "./useBoardClipboard";
import { useBoardItems } from "./useBoardItems";
import { useCloneOffers } from "@/hooks/useTgOffers";
import { offersIn, remapOffers } from "@/lib/tgBoardItems";
import { autoLayout, LAYOUT_MODES, nextLayout, type LayoutMode } from "@/lib/tgBoardLayout";
import { clearBoardDraft, readBoardDraft, writeBoardDraft, type BoardDraft } from "@/lib/boardDraft";

export const toFlow = (b?: TgBoard) => ({
  nodes: (b?.nodes ?? []).map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data, width: n.width ?? (n.type === "start" || n.type === "delay" ? 240 : 300) })) as BoardFlowNode[],
  edges: (b?.edges ?? []).map((e) => ({ id: e.id, source: e.source, sourceHandle: e.sourceHandle, target: e.target })) as Edge[],
});
const fromFlow = (nodes: BoardFlowNode[], edges: Edge[]): TgBoard => ({
  nodes: nodes.map(({ id, type, position, data, width }) => ({ id, type: type as TgBoardKind, position, data: { ...data, stats: undefined } as TgBoardData, ...(width ? { width: Math.round(width) } : {}) })),
  edges: edges.map(({ id, source, sourceHandle, target }) => ({ id, source, sourceHandle: sourceHandle ?? "out", target })),
});
const initial = (b?: TgBoard): TgBoard => (b?.nodes?.length ? b : { nodes: [newNode("start", { x: 0, y: 200 })], edges: [] });
const boardKey = (b: TgBoard) => JSON.stringify(b);

const mediaKey = (b: TgBoard) => b.nodes.flatMap((n) => (n.data.media ?? []).map((x) => x.url)).sort().join("|");

/** O quadro no servidor mudou desde que foi aberto (ou desde o último salvar daqui)? */
async function changedElsewhere(flowId: string, base: string | null) {
  const now = await fetchSavedBoard(flowId).catch(() => undefined);
  return now !== undefined && canonJson(now) !== base;
}

/**
 * Salvar na mão (botão Salvar ou Ctrl+S). Cada salvamento guarda uma versão no histórico.
 * Enquanto houver alteração não salva, o navegador pergunta antes de sair da página e o rascunho fica guardado
 * (trocar de tela no Superflow e voltar não perde nada). savedKey = o quadro do servidor; draft = rascunho reaberto.
 */
function useBoardSave(flow: TgFlow, board: TgBoard, savedKey: string, draft: BoardDraft | null) {
  const m = useCrmMutations("bot_flows");
  const saveVersion = useSaveVersion();
  const [saving, setSaving] = useState(false);
  const latest = useRef(flow.settings);
  latest.current = flow.settings;
  const key = boardKey(board);
  const saved = useRef<string | null>(null);
  if (saved.current === null) saved.current = savedKey;
  const lastMedia = useRef(mediaKey(board));
  const dirty = key !== saved.current;
  const base = useRef<string | null>(null);
  if (base.current === null) base.current = draft ? draft.base : canonJson((flow.settings as { board?: unknown })?.board ?? null);
  useEffect(() => { if (dirty) writeBoardDraft(flow.id, { board, base: base.current }); else clearBoardDraft(flow.id); }, [dirty, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useCallback(async (note?: string, force?: boolean) => {
    setSaving(true);
    try {
      if (!force && (await changedElsewhere(flow.id, base.current))) {
        toast.warning("Este quadro foi alterado em outro lugar (outra aba ou pelo Claude).", {
          description: "Recarregue para ver a versão nova, ou salve por cima (o que mudou lá se perde).", duration: 20000,
          action: { label: "Salvar por cima", onClick: () => void save(note, true) }, cancel: { label: "Recarregar", onClick: () => window.location.reload() },
        });
        return;
      }
      await m.patch.mutateAsync({ id: flow.id, values: { settings: { ...(latest.current ?? {}), board }, updated_at: new Date().toISOString() } });
      saved.current = key;
      base.current = canonJson(board);
      await saveVersion(flow.id, board, note).catch(() => undefined);
      // Mídia nova no quadro: manda já para o canal de cache (sem esperar o agendador).
      const media = mediaKey(board);
      if (media !== lastMedia.current && latest.current?.notify_group_id) void tgAdmin({ action: "cache_media", flow_id: flow.id }).catch(() => undefined);
      lastMedia.current = media;
      toast.success("Quadro salvo");
    } catch (e) { toast.error(`Não salvou: ${(e as Error).message}`); } finally { setSaving(false); }
  }, [board, key, flow.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); if (dirty) void save(); } };
    const onLeave = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", onLeave); };
  }, [dirty, save]);
  // O interruptor do robô usa o quadro já salvo (não salva alterações pela metade).
  const setEngine = (on: boolean) => m.patch.mutate({ id: flow.id, values: { settings: { ...(flow.settings ?? {}), engine: on ? "quadro" : undefined } } });
  return { status: saving ? "salvando" : dirty ? "pendente" : "salvo", dirty, save, setEngine };
}

const typing = (el: EventTarget | null) => { const t = el as HTMLElement | null; return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable); };

/** Delete/Backspace: blocos pedem confirmação; ligações saem direto. */
function useDeleteKey(nodes: BoardFlowNode[], edges: Edge[], ask: (ids: string[]) => void, dropEdges: (ids: string[]) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "Delete" && e.key !== "Backspace") || typing(e.target)) return;
      const ids = nodes.filter((n) => n.selected && n.type !== "start").map((n) => n.id);
      if (ids.length) { e.preventDefault(); ask(ids); return; }
      const es = edges.filter((x) => x.selected).map((x) => x.id);
      if (es.length) { e.preventDefault(); dropEdges(es); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nodes, edges, ask, dropEdges]);
}


/** Organiza seguindo as setas. Cada clique troca o jeito: colunas → linhas por tipo → de cima para baixo. */
function useOrganize(nodes: BoardFlowNode[], edges: Edge[], setNodes: (f: (ns: BoardFlowNode[]) => BoardFlowNode[]) => void) {
  const last = useRef<LayoutMode | null>(null);
  return () => {
    const mode = last.current ? nextLayout(last.current) : "colunas";
    last.current = mode;
    const pos = autoLayout(nodes, edges, mode);
    setNodes((ns) => ns.map((n) => ({ ...n, position: pos.get(n.id) ?? n.position })));
    toast(`Organizado: ${LAYOUT_MODES.find((m) => m.id === mode)?.label}`, { description: "Clique em Organizar de novo para ver outro jeito." });
  };
}

/** Quadro inicial: o rascunho não salvo, se houver; senão o do servidor. */
function useBoardStart(flow: TgFlow) {
  const draft = useMemo(() => readBoardDraft(flow.id), [flow.id]);
  const server = useMemo(() => toFlow(initial((flow.settings as { board?: TgBoard })?.board)), [flow.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = useMemo(() => (draft ? toFlow(draft.board) : server), [draft, server]);
  return { draft, server, start };
}

/** Tudo que mexe nos blocos e setas do quadro. */
export function useBoardModel(flow: TgFlow, ask: (ids: string[]) => void) {
  const { draft, server, start } = useBoardStart(flow);
  const [nodes, setNodes, onNodesChange] = useNodesState<BoardFlowNode>(start.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(start.edges);
  const board = useMemo(() => fromFlow(nodes, edges), [nodes, edges]);
  const save = useBoardSave(flow, board, boardKey(fromFlow(server.nodes, server.edges)), draft);
  const apply = useCallback((b: TgBoard) => { const f = toFlow(b); setNodes(f.nodes); setEdges(f.edges); }, [setNodes, setEdges]);
  const history = useBoardHistory(board, apply, boardKey);
  const onConnect = useCallback((c: Connection) => setEdges((es) => addEdge({ ...c, id: `${c.source}-${c.sourceHandle}-${c.target}` }, es)), [setEdges]);
  const patchNode = useCallback((id: string, p: Partial<TgBoardData>) => setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...p } } : n))), [setNodes]);
  const dropEdges = useCallback((ids: string[]) => setEdges((es) => es.filter((e) => !ids.includes(e.id))), [setEdges]);
  const removeNodes = (ids: string[]) => {
    setNodes((ns) => ns.filter((n) => !ids.includes(n.id)));
    setEdges((es) => es.filter((e) => !ids.includes(e.source) && !ids.includes(e.target)));
  };
  const insert = (n: BoardFlowNode) => setNodes((ns) => [...ns.map((x) => ({ ...x, selected: false })), { ...n, selected: true }]);
  const addAt = (kind: TgBoardKind, pos: { x: number; y: number }, data?: Partial<TgBoardData>) => { const n = { ...newNode(kind, pos, data), width: kind === "delay" ? 240 : 300 } as unknown as BoardFlowNode; insert(n); return n.id; };
  const clone = useCloneOffers(flow.id);
  const duplicate = async (id: string) => {
    const o = nodes.find((n) => n.id === id);
    if (!o) return;
    const map = await clone(offersIn(o.data)).catch(() => new Map<string, string>());
    insert({ ...o, id: shortId(), position: { x: o.position.x + 40, y: o.position.y + 40 }, data: remapOffers(structuredClone({ ...o.data, stats: undefined }), map) });
  };
  useDeleteKey(nodes, edges, ask, dropEdges);
  const { items, pasteItems } = useBoardItems({ nodes, setNodes, setEdges, clone });
  const clip = useBoardClipboard({ nodes, edges, setNodes, setEdges, items, pasteItems, clone });
  const organize = useOrganize(nodes, edges, setNodes);
  return { nodes, edges, onNodesChange, onEdgesChange, onConnect, apply, history, ...save, patchNode, dropEdges, removeNodes, addAt, duplicate, organize, items, ...clip };
}
