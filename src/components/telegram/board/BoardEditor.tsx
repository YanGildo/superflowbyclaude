import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Controls, MiniMap, MarkerType,
  addEdge, useEdgesState, useNodesState, useReactFlow, type Connection, type Edge, type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Check, LayoutTemplate, Loader2, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useCrmMutations } from "@/hooks/useCrm";
import { useOffers } from "@/hooks/useTelegram";
import { useBoardStats, type TgBlockStats } from "@/hooks/useTgBoard";
import type { TgFlow } from "@/integrations/supabase/types";
import { newNode, saleTemplate, TG_BLOCKS, type TgBoard, type TgBoardData, type TgBoardKind } from "@/lib/tgBoard";
import { BoardNode, type BoardFlowNode } from "./BoardNode";
import { Inspector } from "./Inspector";
import { StatsControls } from "./BoardStats";

const nodeTypes: NodeTypes = { start: BoardNode, message: BoardNode, plans: BoardNode, downsell: BoardNode, bump: BoardNode, pix: BoardNode, upsell: BoardNode, delay: BoardNode };
const edgeOptions = { type: "smoothstep", markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 }, style: { strokeWidth: 1.75 } };
const EMPTY: TgBlockStats = { pessoas: 0, vistos: 0, toques: 0 };
const DRAG = "application/superflow-tg-block";

function Palette({ onAdd }: { onAdd: (k: TgBoardKind) => void }) {
  const groups = [...new Set(TG_BLOCKS.map((b) => b.group))];
  return (
    <aside className="w-48 shrink-0 space-y-4 overflow-y-auto border-r bg-card p-3" aria-label="Blocos">
      <p className="text-xs text-muted-foreground">Clique ou arraste para o quadro.</p>
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">{g}</p>
          {TG_BLOCKS.filter((b) => b.group === g && b.kind !== "start").map((b) => (
            <button key={b.kind} type="button" draggable title={b.hint}
              onDragStart={(e) => { e.dataTransfer.setData(DRAG, b.kind); e.dataTransfer.effectAllowed = "move"; }}
              onClick={() => onAdd(b.kind)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent">
              <span className="flex size-6 items-center justify-center rounded text-white" style={{ background: b.color }}><b.icon className="size-3.5" /></span>{b.label}
            </button>
          ))}
        </div>
      ))}
    </aside>
  );
}

const toFlow = (b?: TgBoard) => ({
  nodes: (b?.nodes ?? []).map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data })) as BoardFlowNode[],
  edges: (b?.edges ?? []).map((e) => ({ id: e.id, source: e.source, sourceHandle: e.sourceHandle, target: e.target })) as Edge[],
});
const fromFlow = (nodes: BoardFlowNode[], edges: Edge[]): TgBoard => ({
  nodes: nodes.map(({ id, type, position, data }) => ({ id, type: type as TgBoardKind, position, data: { ...data, stats: undefined } as TgBoardData })),
  edges: edges.map(({ id, source, sourceHandle, target }) => ({ id, source, sourceHandle: sourceHandle ?? "out", target })),
});
const initial = (b?: TgBoard): TgBoard => (b?.nodes?.length ? b : { nodes: [newNode("start", { x: 0, y: 200 })], edges: [] });

function useAutosave(flow: TgFlow, nodes: BoardFlowNode[], edges: Edge[]) {
  const m = useCrmMutations("bot_flows");
  const [status, setStatus] = useState<"salvo" | "salvando">("salvo");
  const first = useRef(true);
  const latest = useRef(flow.settings);
  latest.current = flow.settings;
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setStatus("salvando");
    const t = setTimeout(async () => {
      await m.patch.mutateAsync({ id: flow.id, values: { settings: { ...(latest.current ?? {}), board: fromFlow(nodes, edges) }, updated_at: new Date().toISOString() } }).catch(() => undefined);
      setStatus("salvo");
    }, 900);
    return () => clearTimeout(t);
  }, [nodes, edges]); // eslint-disable-line react-hooks/exhaustive-deps
  const setEngine = (on: boolean) => m.patch.mutate({ id: flow.id, values: { settings: { ...(flow.settings ?? {}), board: fromFlow(nodes, edges), engine: on ? "quadro" : undefined } } });
  return { status, setEngine };
}

type StatsUi = { on: boolean; setOn: (v: boolean) => void; days: number | null; setDays: (d: number | null) => void; stats?: Record<string, TgBlockStats> };

function Toolbar({ flow, status, onTemplate, setEngine, statsUi }: { flow: TgFlow; status: string; onTemplate: () => void; setEngine: (on: boolean) => void; statsUi: StatsUi }) {
  const on = (flow.settings as { engine?: string })?.engine === "quadro";
  const [ask, setAsk] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3 border-b bg-card px-4 py-2">
      <label className="flex items-center gap-2 text-sm font-medium">
        <Switch checked={on} onCheckedChange={setEngine} aria-label="Usar o quadro no robô" />
        {on ? <span className="flex items-center gap-1 text-success"><Rocket className="size-4" />O robô está seguindo este quadro</span> : "Usar este quadro no robô (desligado: o robô usa o fluxo de formulário)"}
      </label>
      <StatsControls {...statsUi} />
      <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">{status === "salvando" ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}{status === "salvando" ? "Salvando…" : "Tudo salvo"}</span>
      {!ask ? <Button size="sm" variant="outline" onClick={() => setAsk(true)}><LayoutTemplate className="size-4" />Usar modelo pronto</Button> : (
        <span className="flex items-center gap-2 rounded-md border border-warning/50 bg-warning/10 px-2 py-1 text-xs">
          Troca o quadro atual pelo modelo. Continuar?
          <Button size="sm" variant="ghost" onClick={() => setAsk(false)}>Não</Button>
          <Button size="sm" onClick={() => { setAsk(false); onTemplate(); }}>Sim, usar modelo</Button>
        </span>
      )}
    </div>
  );
}

function Canvas({ flow, wsId }: { flow: TgFlow; wsId: string }) {
  const start = useMemo(() => toFlow(initial((flow.settings as { board?: TgBoard })?.board)), [flow.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [nodes, setNodes, onNodesChange] = useNodesState<BoardFlowNode>(start.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(start.edges);
  const [sel, setSel] = useState<string | null>(null);
  const { screenToFlowPosition, fitView } = useReactFlow();
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flow.id);
  const { status, setEngine } = useAutosave(flow, nodes, edges);
  const wrapper = useRef<HTMLDivElement>(null);
  const [showStats, setShowStats] = useState(true);
  const [days, setDays] = useState<number | null>(30);
  const stats = useBoardStats(flow.id, days, showStats).data;
  const shown = useMemo(() => (showStats ? nodes.map((n) => ({ ...n, data: { ...n.data, stats: stats?.[n.id] ?? EMPTY } })) : nodes), [nodes, stats, showStats]);

  const add = useCallback((kind: TgBoardKind, at?: { x: number; y: number }) => {
    const box = wrapper.current?.getBoundingClientRect();
    const pos = at ?? screenToFlowPosition({ x: (box?.left ?? 0) + (box?.width ?? 800) / 2, y: (box?.top ?? 0) + (box?.height ?? 600) / 2 });
    const n = newNode(kind, pos) as unknown as BoardFlowNode;
    setNodes((ns) => [...ns, n]);
    setSel(n.id);
  }, [screenToFlowPosition, setNodes]);
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    const kind = e.dataTransfer.getData(DRAG) as TgBoardKind;
    if (kind) add(kind, screenToFlowPosition({ x: e.clientX, y: e.clientY }));
  };
  const onConnect = useCallback((c: Connection) => setEdges((es) => addEdge({ ...c, id: `${c.source}-${c.sourceHandle}-${c.target}` }, es)), [setEdges]);
  const template = () => {
    const plans = offers.filter((o) => (o.role ?? "plano") === "plano").map((o) => o.id);
    const extra = (role: string) => offers.find((o) => o.role === role)?.id;
    const t = toFlow(saleTemplate(plans, extra("bump"), extra("upsell")));
    setNodes(t.nodes); setEdges(t.edges); setSel(null);
    setTimeout(() => fitView({ padding: 0.15 }), 50);
  };
  const node = nodes.find((n) => n.id === sel) ?? null;
  const patch = (p: Partial<TgBoardData>) => setNodes((ns) => ns.map((n) => (n.id === sel ? { ...n, data: { ...n.data, ...p } } : n)));
  const remove = () => { setNodes((ns) => ns.filter((n) => n.id !== sel)); setEdges((es) => es.filter((e) => e.source !== sel && e.target !== sel)); setSel(null); };

  return (
    <div className="flex h-full flex-col">
      <Toolbar flow={flow} status={status} onTemplate={template} setEngine={setEngine} statsUi={{ on: showStats, setOn: setShowStats, days, setDays, stats }} />
      <div className="flex min-h-0 flex-1">
        <Palette onAdd={(k) => add(k)} />
        <div ref={wrapper} className="min-w-0 flex-1" onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }} onDrop={onDrop}>
          <ReactFlow<BoardFlowNode, Edge> nodes={shown} edges={edges} nodeTypes={nodeTypes} defaultEdgeOptions={edgeOptions}
            onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect}
            onNodeClick={(_, n) => setSel(n.id)} onPaneClick={() => setSel(null)} fitView deleteKeyCode={["Delete", "Backspace"]} proOptions={{ hideAttribution: true }}>
            <Background variant={BackgroundVariant.Dots} gap={18} size={1} />
            <Controls showInteractive={false} />
            <MiniMap pannable zoomable className="!bg-card" />
          </ReactFlow>
        </div>
        {node && <Inspector key={node.id} flowId={flow.id} wsId={wsId} type={node.type as TgBoardKind} data={node.data} set={patch} onClose={() => setSel(null)} onDelete={remove} />}
      </div>
    </div>
  );
}

/** Quadro do fluxo (o robô segue este desenho quando ligado). */
export function BoardEditor({ flow, wsId }: { flow: TgFlow; wsId: string }) {
  return <ReactFlowProvider><Canvas key={flow.id} flow={flow} wsId={wsId} /></ReactFlowProvider>;
}
