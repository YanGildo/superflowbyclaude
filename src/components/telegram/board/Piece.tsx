import { useContext, type ReactNode } from "react";
import { Copy, CopyPlus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BoardItemsContext, ITEM_DRAG, type ItemRef } from "@/lib/tgBoardItems";

function PieceBar() {
  const api = useContext(BoardItemsContext);
  const btn = "grid size-6 place-items-center rounded hover:bg-accent";
  const stop = (f: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); f(); };
  return (
    <div className="absolute -top-7 right-0 z-20 flex gap-0.5 rounded-md border bg-popover p-0.5 text-popover-foreground shadow-md" role="toolbar" aria-label="Peça">
      <button type="button" className={btn} title="Copiar (Ctrl+C) — cole em outro bloco com Ctrl+V" aria-label="Copiar" onClick={stop(api.copy)}><Copy className="size-3.5" /></button>
      <button type="button" className={btn} title="Duplicar (Ctrl+D)" aria-label="Duplicar" onClick={stop(api.duplicate)}><CopyPlus className="size-3.5" /></button>
      <button type="button" className={cn(btn, "text-destructive")} title="Apagar (Delete)" aria-label="Apagar" onClick={stop(api.remove)}><Trash2 className="size-3.5" /></button>
    </div>
  );
}

/** Uma peça dentro do bloco (botão, plano, texto ou mídia): clique escolhe, arraste leva para outro bloco (Ctrl/Alt = copia). */
export function Piece({ node, at, children, className }: { node?: string; at: ItemRef; children: ReactNode; className?: string }) {
  const api = useContext(BoardItemsContext);
  if (!node) return <>{children}</>;
  const on = api.picked?.node === node && api.picked.ref === at;
  return (
    <div
      draggable
      title="Clique para copiar/apagar · arraste para outro bloco (segure Ctrl para copiar)"
      onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData(ITEM_DRAG, JSON.stringify({ from: node, ref: at })); e.dataTransfer.effectAllowed = "copyMove"; }}
      onClick={() => api.pick(node, at)}
      className={cn("nodrag relative cursor-grab rounded-md active:cursor-grabbing", on && "ring-2 ring-amber-400 ring-offset-1 ring-offset-transparent", className)}
    >
      {children}
      {on && <PieceBar />}
    </div>
  );
}
