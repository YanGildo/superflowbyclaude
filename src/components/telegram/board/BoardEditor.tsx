import { CommandsPanel } from "./CommandsPanel";
import { BoardCollapseContext, BoardFlowContext, BoardPreviewContext, BoardRunContext } from "@/lib/tgBoardFlow";
import { collapsedView } from "@/lib/tgBoardCollapse";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Controls, MiniMap, MarkerType, SelectionMode, useReactFlow, type Edge, type NodeTypes } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { tgAdmin, useOffers } from "@/hooks/useTelegram";
import { useFlowSteps } from "@/hooks/useTgPanel";
import { useBoardStats, type TgBlockStats } from "@/hooks/useTgBoard";
import type { TgFlow, TgFlowSettings, TgOffer } from "@/integrations/supabase/types";
import { PALETTE, saleTemplate, type TgBoard, type TgBoardData, type TgBoardKind } from "@/lib/tgBoard";
import { boardFromForm } from "@/lib/tgBoardImport";
import { BoardItemsContext } from "@/lib/tgBoardItems";
import { BoardThemeContext, InlineEditContext, savedTheme, saveTheme, type BoardTheme } from "@/lib/tgBoardTheme";
import { BoardNode, type BoardFlowNode } from "./BoardNode";
import { BoardMenu, type MenuActions, type MenuState } from "./BoardMenu";
import { BoardToolbar } from "./BoardToolbar";
import { Inspector } from "./Inspector";
import { useBoardModel } from "./useBoardModel";
import { VersionsPanel } from "./VersionsPanel";
import { PaletteItems } from "./PaletteItems";
import type { BoardItem } from "@/lib/tgBoardItems";
import { toast } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import { MobileSheet } from "./BoardMobile";
import { useBoardFullscreen } from "@/hooks/useBoardFullscreen";
import { useLongPress } from "@/lib/longPress";

const nodeTypes: NodeTypes = { start: BoardNode, message: BoardNode, plans: BoardNode, combo: BoardNode, downsell: BoardNode, bump: BoardNode, pix: BoardNode, upsell: BoardNode, delay: BoardNode };
const edgeOptions = { type: "smoothstep", markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 }, style: { strokeWidth: 1.75 } };
const DRAG = "application/superflow-tg-block";
const EMPTY: TgBlockStats = { pessoas: 0, vistos: 0, toques: 0 };

function Palette({ onAdd, offers, onAddItem }: { onAdd: (k: TgBoardKind, data?: Partial<TgBoardData>) => void; offers: TgOffer[]; onAddItem: (item: BoardItem) => void }) {
  const groups = [...new Set(PALETTE.map((b) => b.group))];
  return (
    <aside className="w-52 shrink-0 space-y-4 overflow-y-auto border-r bg-card p-3" aria-label="Blocos">
      <p className="text-xs text-muted-foreground md:hidden">Toque num bloco para pôr no quadro. No quadro: um dedo move, dois dedos dão zoom, tocar num bloco abre a edição.</p>
      <p className="hidden text-xs text-muted-foreground md:block">Clique ou arraste para o quadro. Arraste no vazio para selecionar vários; segure espaço (ou o botão do meio) e arraste para mover o quadro; roda do mouse move, Ctrl + roda dá zoom. Botão direito abre mais opções.</p>
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">{g}</p>
          {PALETTE.filter((b) => b.group === g).map((b) => (
            <button key={b.key} type="button" draggable title={b.hint}
              onDragStart={(e) => { e.dataTransfer.setData(DRAG, b.key); e.dataTransfer.effectAllowed = "move"; }}
              onClick={() => onAdd(b.kind, b.data?.())} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent">
              <span className="flex size-6 shrink-0 items-center justify-center rounded text-white" style={{ background: b.color }}><b.icon className="size-3.5" /></span>{b.label}
            </button>
          ))}
        </div>
      ))}
      <PaletteItems offers={offers} onAdd={onAddItem} />
    </aside>
  );
}

function ConfirmDelete({ count, onYes, onNo }: { count: number; onYes: () => void; onNo: () => void }) {
  return (
    <div role="alertdialog" aria-label="Confirmar" className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-destructive/40 bg-card px-3 py-2 text-sm shadow-lg">
      Apagar {count === 1 ? "este bloco" : `${count} blocos`}? <span className="text-xs text-muted-foreground">(dá para desfazer com Ctrl+Z)</span>
      <button type="button" onClick={onNo} className="rounded px-2 py-1 hover:bg-accent">Cancelar</button>
      <button type="button" autoFocus onClick={onYes} className="rounded bg-destructive px-2 py-1 text-destructive-foreground">Apagar</button>
    </div>
  );
}

type Ui = ReturnType<typeof useUi>;

const rootClass = (fs: boolean) => (fs ? "fixed inset-0 z-40 flex flex-col bg-background" : "flex h-full flex-col");

/** Celular: um dedo move o quadro (no computador, arrastar no vazio seleciona). */
const touchProps = (mobile: boolean) => (mobile ? { panOnDrag: true, selectionOnDrag: false, panOnScroll: false, zoomOnPinch: true } : { panOnDrag: [1], selectionOnDrag: true, panOnScroll: true });

/** Estado da tela: tema, menu do botão direito, confirmação de apagar, edição no bloco e bloco aberto no painel. */
function useUi() {
  const [sel, setSel] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuState>(null);
  const [ask, setAsk] = useState<string[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [theme, setThemeState] = useState<BoardTheme>(savedTheme);
  const setTheme = (t: BoardTheme) => { setThemeState(t); saveTheme(t); };
  const [showStats, setShowStats] = useState(true);
  const [days, setDays] = useState<number | null>(30);
  const [preview, setPreview] = useState(false);
  const mobile = useIsMobile();
  const fs = useBoardFullscreen();
  const [blocks, setBlocks] = useState(false);
  return { mobile, fs, blocks, setBlocks, sel, setSel, menu, setMenu, ask, setAsk, editing, setEditing, theme, setTheme, showStats, setShowStats, days, setDays, preview, setPreview };
}

function useActions(ui: Ui, model: ReturnType<typeof useBoardModel>, wrapper: React.RefObject<HTMLDivElement | null>): MenuActions {
  const { screenToFlowPosition, fitView } = useReactFlow();
  const add = (kind: TgBoardKind, at?: { x: number; y: number }, data?: Partial<TgBoardData>) => {
    const box = wrapper.current?.getBoundingClientRect();
    ui.setSel(model.addAt(kind, at ?? screenToFlowPosition({ x: (box?.left ?? 0) + (box?.width ?? 800) / 2, y: (box?.top ?? 0) + (box?.height ?? 600) / 2 }), data));
  };
  return {
    editText: (id) => ui.setEditing(id), configure: (id) => ui.setSel(id), duplicate: model.duplicate, remove: (id) => ui.setAsk([id]), patch: model.patchNode,
    add, removeEdge: (id) => model.dropEdges([id]), undo: model.history.undo, redo: model.history.redo, fit: () => fitView({ padding: 0.15 }), theme: ui.theme, setTheme: ui.setTheme,
    copy: (id) => model.copy([id]), paste: model.paste, organize: () => { model.organize(); setTimeout(() => fitView({ padding: 0.15, duration: 300 }), 60); },
  };
}

type Hooks = { onDirty?: (dirty: boolean) => void; register?: (save: () => Promise<void>) => void; onOpenFlow?: (id: string) => void };

/** Setas: cada uma sai um pouco mais longe do bloco que a anterior (não ficam uma em cima da outra) e as do bloco escolhido ficam em destaque. */
function useShownEdges(edges: Edge[], sel: string | null) {
  return useMemo(() => edges.map((e, i) => ({
    ...e, pathOptions: { offset: 16 + (i % 8) * 9, borderRadius: 10 },
    className: sel && (e.source === sel || e.target === sel) ? "sf-edge-hl" : undefined,
    zIndex: sel && (e.source === sel || e.target === sel) ? 5 : 0,
  })), [edges, sel]);
}

/** Conta para a página das abas se há alteração não salva e entrega o "salvar" (para trocar de aba salvando). Também guarda se o painel de versões está aberto. */
function useLinkSave(model: { dirty: boolean; save: () => Promise<void> }, { onDirty, register }: Hooks) {
  const state = useState<Panel>(null);
  useEffect(() => { onDirty?.(model.dirty); }, [model.dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { register?.(() => model.save()); }, [model.save]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

/** Painel da direita: o bloco escolhido (Inspector) ou o histórico de versões. */
type Panel = "versoes" | "menu" | null;

function Side({ node, versions, flow, wsId, model, ui, onCloseVersions, onRestore, onOpenFlow }: {
  node: BoardFlowNode | null; versions: Panel; flow: TgFlow; wsId: string; model: ReturnType<typeof useBoardModel>; ui: Ui;
  onCloseVersions: () => void; onRestore: (b: TgBoard) => void; onOpenFlow: (id: string) => void;
}) {
  const mobile = useIsMobile();
  return (
    <MobileSheet mobile={mobile} open={!!node || !!versions} title="Bloco" onClose={() => { ui.setSel(null); onCloseVersions(); }}>
      <SideBody node={node} versions={versions} flow={flow} wsId={wsId} model={model} ui={ui} onCloseVersions={onCloseVersions} onRestore={onRestore} onOpenFlow={onOpenFlow} />
    </MobileSheet>
  );
}

function SideBody({ node, versions, flow, wsId, model, ui, onCloseVersions, onRestore, onOpenFlow }: Parameters<typeof Side>[0]) {
  if (node) return <Inspector key={node.id} flow={flow} wsId={wsId} type={node.type as TgBoardKind} data={node.data} set={(p) => model.patchNode(node.id, p)} onClose={() => ui.setSel(null)} onDelete={() => ui.setAsk([node.id])} preview={ui.preview} setPreview={ui.setPreview} />;
  if (versions === "menu") return <CommandsPanel key={flow.id} flow={flow} onClose={onCloseVersions} />;
  return versions ? <VersionsPanel flow={flow} onClose={onCloseVersions} onRestore={onRestore} onOpenFlow={onOpenFlow} /> : null;
}

function Canvas({ flow, wsId, onDirty, register, onOpenFlow }: { flow: TgFlow; wsId: string } & Hooks) {
  const ui = useUi();
  const model = useBoardModel(flow, ui.setAsk);
  const [versions, setVersions] = useLinkSave(model, { onDirty, register });
  const shownEdges = useShownEdges(model.edges, ui.sel);
  const { screenToFlowPosition, fitView } = useReactFlow();
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flow.id);
  const steps = (useFlowSteps().data ?? []).filter((s) => s.flow_id === flow.id);
  const wrapper = useRef<HTMLDivElement>(null);
  const stats = useBoardStats(flow.id, ui.days, ui.showStats).data;
  const shown = useMemo(() => {
    const fold = collapsedView(model.nodes, model.edges);
    if (!ui.showStats && !fold.counts.size) return model.nodes;
    return model.nodes.map((n) => ({
      ...n, hidden: fold.hidden.has(n.id),
      data: { ...n.data, ...(ui.showStats ? { stats: stats?.[n.id] ?? EMPTY } : {}), ...(n.data.collapsed ? { hiddenCount: fold.counts.get(n.id) ?? 0 } : {}) },
    }));
  }, [model.nodes, model.edges, stats, ui.showStats]);
  const a = useActions(ui, model, wrapper);
  const load = (b: TgBoard) => { model.apply(b); ui.setSel(null); setTimeout(() => fitView({ padding: 0.15 }), 60); };
  const template = () => {
    const extra = (role: string) => offers.find((o) => o.role === role)?.id;
    load(saleTemplate(offers.filter((o) => (o.role ?? "plano") === "plano").map((o) => o.id), extra("bump"), extra("upsell")));
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    const item = PALETTE.find((b) => b.key === e.dataTransfer.getData(DRAG));
    if (item) a.add(item.kind, screenToFlowPosition({ x: e.clientX, y: e.clientY }), item.data?.());
  };
  const node = model.nodes.find((n) => n.id === ui.sel) ?? null;
  const menuNode = ui.menu?.kind === "node" ? model.nodes.find((n) => n.id === ui.menu?.id) : undefined;
  const at = (e: { clientX: number; clientY: number }) => ({ x: e.clientX, y: e.clientY });
  // Toque: segurar o dedo num bloco, numa seta ou no fundo abre o mesmo menu do botão direito.
  const hold = useLongPress(({ x, y, target }) => {
    const nodeEl = target.closest<HTMLElement>(".react-flow__node");
    const edgeEl = target.closest<HTMLElement>(".react-flow__edge");
    const edgeId = edgeEl?.getAttribute("data-id") ?? edgeEl?.getAttribute("data-testid")?.replace("rf__edge-", "");
    if (nodeEl?.dataset.id) ui.setMenu({ x, y, kind: "node", id: nodeEl.dataset.id });
    else if (edgeId) ui.setMenu({ x, y, kind: "edge", id: edgeId });
    else if (target.closest(".react-flow__pane")) ui.setMenu({ x, y, kind: "pane", at: screenToFlowPosition({ x, y }) });
  });
  const runBlock = (id: string) => {
    const unsaved = model.status !== "salvo";
    tgAdmin<{ enviados: number }>({ action: "run_block", flow_id: flow.id, node_id: id })
      .then((r) => toast.success(`Enviado para ${r.enviados} conta(s) de teste.${unsaved ? " O quadro tem mudanças não salvas: foi a versão salva." : ""}`))
      .catch((e: Error) => toast.error(e.message));
  };
  const confirmDelete = (ids: string[]) => { model.removeNodes(ids); if (ui.sel && ids.includes(ui.sel)) ui.setSel(null); ui.setAsk(null); };

  return (
    <BoardThemeContext.Provider value={ui.theme}>
      <InlineEditContext.Provider value={{ editing: ui.editing, setEditing: ui.setEditing }}>
      <BoardFlowContext.Provider value={flow.settings ?? {}}>
      <BoardPreviewContext.Provider value={(id) => { ui.setSel(id); ui.setPreview(true); }}>
      <BoardRunContext.Provider value={runBlock}>
      <BoardCollapseContext.Provider value={(id, c) => model.patchNode(id, { collapsed: c })}>
      <BoardItemsContext.Provider value={model.items}>
        <div className={rootClass(ui.fs.on)}>
          <BoardToolbar mobile={ui.mobile} fullscreen={ui.fs.on} onFullscreen={() => void ui.fs.toggle()} onBlocks={() => ui.setBlocks(true)} flow={flow} onOrganize={a.organize} status={model.status} setEngine={model.setEngine} onSave={() => void model.save()} onVersions={() => { ui.setSel(null); setVersions((v) => (v === "versoes" ? null : "versoes")); }} onMenu={() => { ui.setSel(null); setVersions((v) => (v === "menu" ? null : "menu")); }} history={model.history} theme={ui.theme} setTheme={ui.setTheme} onTemplate={template}
            onImport={() => load(boardFromForm((flow.settings ?? {}) as TgFlowSettings, offers, steps))}
            statsUi={{ on: ui.showStats, setOn: ui.setShowStats, days: ui.days, setDays: ui.setDays, stats }} />
          <div className="flex min-h-0 flex-1">
            <MobileSheet mobile={ui.mobile} open={ui.blocks} onClose={() => ui.setBlocks(false)} title="Blocos">
              <Palette onAdd={(k, d) => { a.add(k, undefined, d); ui.setBlocks(false); }} offers={offers}
                onAddItem={(item) => (ui.sel ? model.items.add(ui.sel, item) : toast.info("Arraste para dentro de um bloco, ou escolha o bloco antes de clicar."))} />
            </MobileSheet>
            <div ref={wrapper} className="relative min-w-0 flex-1" {...hold} onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }} onDrop={onDrop}>
              {ui.ask && <ConfirmDelete count={ui.ask.length} onYes={() => confirmDelete(ui.ask ?? [])} onNo={() => ui.setAsk(null)} />}
              <ReactFlow<BoardFlowNode, Edge> nodes={shown} edges={shownEdges} elevateEdgesOnSelect nodeTypes={nodeTypes} defaultEdgeOptions={edgeOptions} colorMode={ui.theme === "escuro" ? "dark" : "light"}
                onNodesChange={model.onNodesChange} onEdgesChange={model.onEdgesChange} onConnect={model.onConnect} deleteKeyCode={null}
                onNodeClick={(_, n) => ui.setSel(n.id)} onPaneClick={() => { ui.setSel(null); model.items.pick("", null); }} fitView minZoom={0.15} proOptions={{ hideAttribution: true }}
                {...touchProps(ui.mobile)} selectionMode={SelectionMode.Partial} multiSelectionKeyCode={["Shift", "Meta", "Control"]}
                onNodeContextMenu={(e, n) => { e.preventDefault(); ui.setMenu({ ...at(e), kind: "node", id: n.id }); }}
                onEdgeContextMenu={(e, ed) => { e.preventDefault(); ui.setMenu({ ...at(e), kind: "edge", id: ed.id }); }}
                onPaneContextMenu={(e) => { e.preventDefault(); ui.setMenu({ ...at(e), kind: "pane", at: screenToFlowPosition(at(e)) }); }}>
                <Background variant={BackgroundVariant.Dots} gap={18} size={1} />
                <Controls showInteractive={false} />
                {!ui.mobile && <MiniMap pannable zoomable />}
              </ReactFlow>
            </div>
            <Side node={node} versions={versions} flow={flow} wsId={wsId} model={model} ui={ui}
              onCloseVersions={() => setVersions(null)} onRestore={(b) => { load(b); toast.info("Versão carregada. Confira e clique em Salvar para ficar com ela."); }} onOpenFlow={(id) => onOpenFlow?.(id)} />
          </div>
        </div>
        {ui.menu && <BoardMenu menu={ui.menu} close={() => ui.setMenu(null)} a={a} node={menuNode ? { type: menuNode.type as TgBoardKind, data: menuNode.data } : undefined} />}
      </BoardItemsContext.Provider>
      </BoardCollapseContext.Provider>
      </BoardRunContext.Provider>
      </BoardPreviewContext.Provider>
      </BoardFlowContext.Provider>
      </InlineEditContext.Provider>
    </BoardThemeContext.Provider>
  );
}

/** Quadro do fluxo (o robô segue este desenho quando ligado). */
export function BoardEditor({ flow, wsId, ...hooks }: { flow: TgFlow; wsId: string } & Hooks) {
  return <ReactFlowProvider><Canvas key={flow.id} flow={flow} wsId={wsId} {...hooks} /></ReactFlowProvider>;
}
