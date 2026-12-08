import { memo } from "react";
import { NodeResizeControl, ResizeControlVariant, useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import { Handle, Position } from "@xyflow/react";
import { cn } from "@/lib/utils";
import { useOffers } from "@/hooks/useTelegram";
import type { TgBlockStats } from "@/hooks/useTgBoard";
import { tgBlock, type TgBoardData, type TgBoardKind } from "@/lib/tgBoard";
import { useBoardTheme } from "@/lib/tgBoardTheme";
import { useCollapse, useOpenPreview, useRunBlock } from "@/lib/tgBoardFlow";
import { Eye, Play } from "lucide-react";
import { StatsBar } from "./BoardStats";
import { ComboView, DelayView, Keyboard, MessageView, Out, PlansView, StartView, YesNoView } from "./TgView";
import { PixView } from "./PixView";
import { buttonKeys, planKeys } from "@/lib/tgBoardKeys";
import { DropZone } from "./DropZone";
import type { TgOffer } from "@/integrations/supabase/types";

export type BoardFlowNode = Node<TgBoardData & { stats?: TgBlockStats; hiddenCount?: number }, TgBoardKind>;

/** Rodapé do bloco recolhido: quantos blocos estão escondidos e o botão de expandir. */
function Collapsed({ id, count }: { id: string; count: number }) {
  const toggle = useCollapse();
  return (
    <button type="button" className="nodrag flex w-full items-center justify-center gap-1 rounded-b-xl border-t bg-muted px-2 py-1 text-[11px] font-medium hover:bg-accent"
      onClick={(e) => { e.stopPropagation(); toggle(id, false); }}>
      ▸ {count} {count === 1 ? "bloco recolhido" : "blocos recolhidos"} · Expandir
    </button>
  );
}

function MessageBody({ id, data, offers }: { id: string; data: TgBoardData; offers: TgOffer[] }) {
  return (
    <>
      <MessageView id={id} data={data} keys={[]} />
      <Keyboard rows={[...planKeys(data, offers), ...buttonKeys(data)]} node={id} />
      <div className="relative pt-1 text-right text-[11px] opacity-60">em seguida (sem clique)<Out id="next" /></div>
    </>
  );
}

function Body({ id, type, data }: { id: string; type: TgBoardKind; data: TgBoardData }) {
  const offers = useOffers().data ?? [];
  if (type === "message") return <MessageBody id={id} data={data} offers={offers} />;
  if (type === "plans" || type === "downsell") return <PlansView id={id} data={data} offers={offers} />;
  if (type === "combo") return <ComboView id={id} data={data} offers={offers} />;
  if (type === "bump" || type === "upsell") return <YesNoView id={id} type={type} data={data} offers={offers} />;
  if (type === "pix") return <PixView data={data} />;
  if (type === "delay") return <DelayView data={data} />;
  return <StartView />;
}

/** Olhinho (prévia no celular) e ▶ (manda o bloco para a conta de teste no Telegram). */
function HeaderActions({ id, type }: { id: string; type: TgBoardKind }) {
  const openPreview = useOpenPreview();
  const runBlock = useRunBlock();
  if (type === "delay") return null;
  const btn = "nodrag grid size-6 shrink-0 place-items-center rounded hover:bg-white/20";
  const click = (f: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); f(); };
  return (
    <div className="ml-auto flex shrink-0 items-center">
      {type !== "start" && <button type="button" className={btn} aria-label="Ver prévia no celular" title="Ver prévia no celular" onClick={click(() => openPreview(id))}><Eye className="size-4" /></button>}
      {runBlock && <button type="button" className={btn} aria-label="Enviar este bloco para a minha conta de teste no Telegram" title="Enviar para a conta de teste no Telegram" onClick={click(() => runBlock(id))}><Play className="size-4" /></button>}
    </div>
  );
}

/** Bloco do quadro: cabeçalho colorido e, embaixo, a mensagem inteira do jeito que aparece no Telegram (a altura acompanha o texto; a largura dá para puxar pelas bordas quando o bloco está selecionado). Cada botão tem sua bolinha de saída. */
function BoardNodeImpl({ id, type, data, selected }: NodeProps<BoardFlowNode>) {
  const def = tgBlock(type);
  const t = useBoardTheme();
  const Icon = def.icon;
  const { updateNode } = useReactFlow();
  return (
    <div className={cn("flex w-full min-w-[240px] flex-col rounded-xl border bg-card shadow-sm", selected && "ring-2 ring-ring ring-offset-2 ring-offset-background")}>
      {selected && (["left", "right"] as const).map((p) => (
        <NodeResizeControl key={p} position={p} variant={ResizeControlVariant.Line} minWidth={240} maxWidth={900} resizeDirection="horizontal" onResizeEnd={() => updateNode(id, { height: undefined })} className="!border-x-2 !border-primary" />
      ))}
      {type !== "start" && <Handle type="target" position={Position.Left} className="!size-3 !border-2 !border-card !bg-muted-foreground" />}
      <div className="flex items-center gap-2 rounded-t-xl px-3 py-1.5 text-white" style={{ background: data.color || def.color }}>
        <Icon className="size-4 shrink-0" />
        <p className="truncate text-[13px] font-semibold">{data.label || def.label}</p>
        <HeaderActions id={id} type={type} />
      </div>
      {data.stats && <StatsBar type={type} s={data.stats} />}
      <DropZone id={id} className={cn("px-2 py-2", !data.collapsed && "rounded-b-xl")} style={{ background: t.chat }}>
        <Body id={id} type={type} data={data} />
      </DropZone>
      {data.collapsed && <Collapsed id={id} count={data.hiddenCount ?? 0} />}
    </div>
  );
}

export const BoardNode = memo(BoardNodeImpl);
