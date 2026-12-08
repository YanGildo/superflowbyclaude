// Aba esquerda › Botões e planos: peças soltas para arrastar para dentro de um bloco (ou clicar com o bloco escolhido).
import { Link2, MousePointerClick, Tag } from "lucide-react";
import type { TgOffer } from "@/integrations/supabase/types";
import { brl } from "@/lib/format";
import { shortId } from "@/lib/tgBoard";
import { ITEM_DRAG, type BoardItem, type ItemDrag } from "@/lib/tgBoardItems";

type Row = { key: string; label: string; hint: string; icon: typeof Tag; make: () => BoardItem };

const BUTTONS: Row[] = [
  { key: "btn", label: "Botão", hint: "Botão com seta: liga em outro bloco", icon: MousePointerClick, make: () => ({ kind: "button", button: { id: shortId(), text: "Novo botão" } }) },
  { key: "link", label: "Botão com link", hint: "Abre um link (canal, suporte, site)", icon: Link2, make: () => ({ kind: "button", button: { id: shortId(), text: "Abrir link", url: "https://t.me/" } }) },
];

function Item({ row, onAdd }: { row: Row; onAdd: (item: BoardItem) => void }) {
  return (
    <button type="button" draggable title={`${row.hint} · arraste para dentro de um bloco (ou clique com o bloco escolhido)`}
      onDragStart={(e) => { e.dataTransfer.setData(ITEM_DRAG, JSON.stringify({ item: row.make() } satisfies ItemDrag)); e.dataTransfer.effectAllowed = "copy"; }}
      onClick={() => onAdd(row.make())} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent">
      <span className="flex size-6 shrink-0 items-center justify-center rounded border bg-background"><row.icon className="size-3.5" /></span>
      <span className="min-w-0 flex-1 truncate">{row.label}</span>
    </button>
  );
}

/** Botões e os planos deste fluxo, prontos para soltar dentro de um bloco. */
export function PaletteItems({ offers, onAdd }: { offers: TgOffer[]; onAdd: (item: BoardItem) => void }) {
  const plans: Row[] = offers.map((o) => ({
    key: o.id, label: `${o.tag ? `[${o.tag}] ` : ""}${o.name} · ${brl(Number(o.price))}`, hint: "Plano com seta própria", icon: Tag,
    make: () => ({ kind: "plan", offerId: o.id }),
  }));
  return (
    <>
      <div>
        <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">Botões</p>
        {BUTTONS.map((r) => <Item key={r.key} row={r} onAdd={onAdd} />)}
      </div>
      {plans.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">Planos deste fluxo</p>
          {plans.map((r) => <Item key={r.key} row={r} onAdd={onAdd} />)}
        </div>
      )}
    </>
  );
}
