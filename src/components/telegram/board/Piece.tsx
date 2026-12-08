import { useContext, type ReactNode } from "react";
import { Copy, CopyPlus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BoardItemsContext, ITEM_DRAG, type ItemDrag, type ItemRef } from "@/lib/tgBoardItems";

function PieceBar({ count }: { count: number }) {
  const api = useContext(BoardItemsContext);
  const btn = "grid size-6 place-items-center rounded hover:bg-accent";
  const stop = (f: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); f(); };
  return (
    <div className="absolute -top-7 right-0 z-20 flex items-center gap-0.5 rounded-md border bg-popover p-0.5 text-popover-foreground shadow-md" role="toolbar" aria-label={count > 1 ? `${count} peças` : "Peça"}>
      {count > 1 && <span className="px-1 text-[11px] font-medium">{count}</span>}
      <button type="button" className={btn} title="Copiar (Ctrl+C) — cole em outro bloco com Ctrl+V" aria-label="Copiar" onClick={stop(api.copy)}><Copy className="size-3.5" /></button>
      <button type="button" className={btn} title="Duplicar (Ctrl+D)" aria-label="Duplicar" onClick={stop(api.duplicate)}><CopyPlus className="size-3.5" /></button>
      <button type="button" className={cn(btn, "text-destructive")} title="Apagar (Delete)" aria-label="Apagar" onClick={stop(api.remove)}><Trash2 className="size-3.5" /></button>
    </div>
  );
}

/** Uma peça dentro do bloco (botão, plano, texto ou mídia): clique escolhe (Ctrl+clique soma), arraste leva para outro bloco (Ctrl/Alt = copia). */
export function Piece({ node, at, children, className }: { node?: string; at: ItemRef; children: ReactNode; className?: string }) {
  const api = useContext(BoardItemsContext);
  if (!node) return <>{children}</>;
  const on = api.picks.some((p) => p.node === node && p.ref === at);
  const main = api.picked?.node === node && api.picked.ref === at;
  // Arrastar uma peça que está entre as escolhidas leva todas; senão, só ela.
  const drag: ItemDrag = { list: on ? api.picks : [{ node, ref: at }] };
  return (
    <div
      draggable
      title="Clique para copiar/apagar · Ctrl+clique escolhe várias · arraste para outro bloco (segure Ctrl para copiar)"
      onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData(ITEM_DRAG, JSON.stringify(drag)); e.dataTransfer.effectAllowed = "copyMove"; }}
      onClick={(e) => api.pick(node, at, e.ctrlKey || e.metaKey)}
      className={cn("nodrag relative cursor-grab rounded-md active:cursor-grabbing", on && "ring-2 ring-amber-400 ring-offset-1 ring-offset-transparent", className)}
    >
      {children}
      {main && <PieceBar count={api.picks.length} />}
    </div>
  );
}
