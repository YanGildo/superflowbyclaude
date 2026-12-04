import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Music } from "lucide-react";
import { cn } from "@/lib/utils";
import { brl, useOffers } from "@/hooks/useTelegram";
import type { TgBlockStats } from "@/hooks/useTgBoard";
import { OutCount, StatsBar } from "./BoardStats";
import { outputsOf, tgBlock, type TgBoardData, type TgBoardKind } from "@/lib/tgBoard";

export type BoardFlowNode = Node<TgBoardData & { stats?: TgBlockStats }, TgBoardKind>;

/** Blocos cujas saídas não são botões (não têm toques para contar). */
const QUIET: TgBoardKind[] = ["start", "pix", "delay"];

const strip = (s?: string) => (s ?? "").replace(/<[^>]+>/g, "").trim();

function Thumbs({ media }: { media?: TgBoardData["media"] }) {
  if (!media?.length) return null;
  return (
    <div className="mt-2 grid grid-cols-3 gap-1">
      {media.slice(0, 3).map((m, i) => (
        <div key={i} className="aspect-square overflow-hidden rounded bg-muted">
          {m.type === "photo" && <img src={m.url} alt="" className="size-full object-cover" />}
          {m.type === "video" && <video src={m.url} muted preload="metadata" className="size-full object-cover" />}
          {m.type === "audio" && <div className="grid size-full place-items-center"><Music className="size-4 text-muted-foreground" /></div>}
        </div>
      ))}
    </div>
  );
}

function OfferLine({ data }: { data: TgBoardData }) {
  const offer = (useOffers().data ?? []).find((o) => o.id === data.offer_id);
  if (!offer) return <p className="mt-1 text-xs text-destructive">Escolha o produto</p>;
  return <p className="mt-1 text-xs"><b>{offer.name}</b> · {brl(Number(offer.price))}{data.discount ? ` (-${data.discount}%)` : ""}</p>;
}

const delayText = (d: TgBoardData) => `${d.minutes ? `Espera ${d.minutes} min` : "Na hora"}${d.only_if_not_bought !== false && d.minutes ? " · só se não comprou" : ""}`;

function LinkButtons({ data }: { data: TgBoardData }) {
  return <>{(data.buttons ?? []).filter((b) => b.url).map((b) => <p key={b.id} className="mt-1 truncate rounded bg-muted px-2 py-0.5 text-[11px]">🔗 {b.text}</p>)}</>;
}

function ContentBody({ type, data }: { type: TgBoardKind; data: TgBoardData }) {
  const text = strip(data.text);
  const plans = type === "plans" || type === "downsell";
  return (
    <>
      {text && <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs">{text}</p>}
      {plans && !data.offer_ids?.length && <p className="mt-1 text-xs text-destructive">Escolha os planos</p>}
      {type === "downsell" && !!data.discount && <p className="mt-1 text-[11px] font-semibold text-destructive">-{data.discount}%</p>}
      <Thumbs media={data.media} />
      {type === "message" && <LinkButtons data={data} />}
    </>
  );
}

const SIMPLE: Partial<Record<TgBoardKind, (d: TgBoardData) => string>> = {
  start: () => "Quando a pessoa manda /start",
  delay: delayText,
  pix: () => "Gera o PIX do que a pessoa escolheu",
};

function Body({ type, data }: { type: TgBoardKind; data: TgBoardData }) {
  const simple = SIMPLE[type];
  if (simple) return <p className="mt-1 text-xs text-muted-foreground">{simple(data)}</p>;
  if (type === "bump" || type === "upsell") return <OfferLine data={data} />;
  return <ContentBody type={type} data={data} />;
}

/** Bloco do quadro: cabeçalho colorido, prévia (texto, miniaturas) e uma bolinha de saída por botão/plano/resposta. */
function BoardNodeImpl({ type, data, selected }: NodeProps<BoardFlowNode>) {
  const def = tgBlock(type);
  const offers = useOffers().data ?? [];
  const name = (id: string) => offers.find((o) => o.id === id)?.name ?? "plano";
  const outs = outputsOf({ type, data }, name);
  const Icon = def.icon;
  return (
    <div className={cn("w-[230px] rounded-xl border bg-card shadow-sm", selected && "ring-2 ring-ring ring-offset-2 ring-offset-background")}>
      {type !== "start" && <Handle type="target" position={Position.Left} className="!size-3 !border-2 !border-card !bg-muted-foreground" />}
      <div className="flex items-center gap-2 rounded-t-xl px-3 py-2 text-white" style={{ background: def.color }}>
        <Icon className="size-4 shrink-0" />
        <p className="truncate text-[13px] font-semibold">{data.label || def.label}</p>
      </div>
      {data.stats && <StatsBar type={type} s={data.stats} />}
      <div className="px-3 pb-2 pt-1"><Body type={type} data={data} /></div>
      {outs.length > 0 && (
        <div className="border-t">
          {outs.map((o) => (
            <div key={o.id} className="relative flex items-center justify-end gap-2 px-3 py-1 text-[11px] text-muted-foreground">
              {data.stats && !QUIET.includes(type) && <OutCount n={data.stats.saidas?.[o.id]} />}
              <span className="truncate">{o.label}</span>
              <Handle id={o.id} type="source" position={Position.Right} className="!size-3 !border-2 !border-card !bg-primary" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export const BoardNode = memo(BoardNodeImpl);
