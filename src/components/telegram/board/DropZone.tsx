import { useContext, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { BoardItemsContext, ITEM_DRAG, type ItemDrag } from "@/lib/tgBoardItems";

/** Corpo do bloco: recebe peças arrastadas de outros blocos (botão, plano, texto, mídia). Ctrl/Alt ao soltar = copiar. */
export function DropZone({ id, className, style, children }: { id: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  const api = useContext(BoardItemsContext);
  const [over, setOver] = useState(false);
  const ours = (e: React.DragEvent) => e.dataTransfer.types.includes(ITEM_DRAG);
  return (
    <div
      className={cn(className, over && "outline-dashed outline-2 outline-amber-400")}
      style={style}
      onDragOver={(e) => { if (!ours(e)) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = e.ctrlKey || e.altKey || e.metaKey ? "copy" : "move"; setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false);
        if (!ours(e)) return;
        e.preventDefault(); e.stopPropagation();
        try {
          const d = JSON.parse(e.dataTransfer.getData(ITEM_DRAG)) as ItemDrag;
          if (d.item) api.add(id, d.item);
          else if (d.list?.length) api.drop(d.list, id, e.ctrlKey || e.altKey || e.metaKey);
        } catch { /* arraste de outra coisa */ }
      }}
    >
      {children}
    </div>
  );
}
