import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { WidgetData } from "@/integrations/supabase/types";
import { cleanRow, FAMILIES, HELPERS, heroSize, PALETTE, type Row, type Tone, type WidgetDef } from "@/lib/widgetScripts";

type Size = "small" | "medium" | "large";
const SIZES: { id: Size; label: string; w: number; h: number }[] = [
  { id: "small", label: "Pequeno", w: 170, h: 170 }, { id: "medium", label: "Médio", w: 364, h: 170 }, { id: "large", label: "Grande", w: 364, h: 382 },
];
const toneColor = (c?: Tone) => (c ? { muted: PALETTE.muted, red: PALETTE.red, green: PALETTE.green, accent: PALETTE.accent }[c] : PALETTE.text);

function Rows({ rows, f }: { rows: Row[]; f: (typeof FAMILIES)[Size] }) {
  const shown = rows.slice(0, f.rows + 1);
  const extra = rows.length - shown.length;
  return (
    <div className="flex min-h-0 flex-col" style={{ gap: f.rowGap }}>
      {shown.map((r, i) => (r.b ? (
        <p key={i} className="line-clamp-2 font-bold leading-tight" style={{ fontSize: i === 0 ? heroSize(cleanRow(r.t), f.hero) : f.row + 1, color: toneColor(r.c) }}>{cleanRow(r.t)}</p>
      ) : (
        <p key={i} className="flex items-center gap-[5px] truncate leading-snug" style={{ fontSize: f.row, color: r.c && r.c !== "accent" ? toneColor(r.c) : PALETTE.text }}>
          <span style={{ color: toneColor(r.c ?? "accent"), fontSize: f.row * 0.55 }}>●</span><span className="truncate">{cleanRow(r.t)}</span>
        </p>
      )))}
      {extra > 0 && <p style={{ fontSize: f.row, color: PALETTE.muted }}>+{extra} no Superflow</p>}
    </div>
  );
}

/** Prévia no tamanho real do iPhone (pequeno, médio, grande), com o mesmo layout do Scriptable. */
function Preview({ w, data, size }: { w: WidgetDef; data?: WidgetData; size: Size }) {
  const f = FAMILIES[size];
  const dim = SIZES.find((x) => x.id === size) ?? SIZES[1];
  const rows = data ? w.build(data, f.rows, HELPERS) : [];
  const centered = rows.slice(0, f.rows + 1).length <= Math.ceil((f.rows + 1) / 2);
  return (
    <div className="flex justify-center rounded-xl bg-[#1d2a3a] p-4" aria-label={`Prévia do widget ${dim.label.toLowerCase()}`}>
      <div className="flex shrink-0 flex-col overflow-hidden rounded-[22px] shadow-lg"
        style={{ width: dim.w, maxWidth: "100%", aspectRatio: `${dim.w}/${dim.h}`, padding: f.pad, background: `linear-gradient(${PALETTE.top}, ${PALETTE.bottom})`, color: PALETTE.text }}>
        <div className="flex items-center gap-1.5">
          <span className="flex items-center justify-center font-black" style={{ width: f.logo, height: f.logo, borderRadius: f.logo * 0.3, background: PALETTE.accent, color: PALETTE.logoText, fontSize: f.logo * 0.62 }}>S</span>
          <span className="flex flex-col leading-none">
            <span className="font-heading font-bold" style={{ fontSize: f.brand }}>Superflow</span>
            <span className="mt-0.5 font-medium" style={{ fontSize: f.by, color: PALETTE.muted }}>by RG Marketing</span>
          </span>
          {f.name && <span className="ml-auto truncate font-semibold" style={{ fontSize: f.by + 1, color: PALETTE.accent }}>{w.name}</span>}
        </div>
        <div className="flex min-h-0 flex-1 flex-col" style={{ justifyContent: centered ? "center" : "flex-start", paddingTop: centered ? 0 : f.gap }}>
          {data ? <Rows rows={rows} f={f} /> : <Skeleton className="h-full bg-white/10" />}
        </div>
        {f.footer && <p style={{ fontSize: f.by, color: PALETTE.muted }}>Atualizado às {new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</p>}
      </div>
    </div>
  );
}

export function WidgetCard({ w, data, code }: { w: WidgetDef; data?: WidgetData; code: string }) {
  const [copied, setCopied] = useState(false);
  const [size, setSize] = useState<Size>("medium");
  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    toast.success(`Código do widget "${w.name}" copiado`);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <Preview w={w} data={data} size={size} />
      <div className="flex gap-1 self-center rounded-lg border p-0.5" role="tablist" aria-label={`Tamanho do widget ${w.name}`}>
        {SIZES.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={size === x.id} onClick={() => setSize(x.id)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${size === x.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>{x.label}</button>
        ))}
      </div>
      <div className="flex-1">
        <p className="font-heading font-semibold">{w.name}</p>
        <p className="text-sm text-muted-foreground">{w.description}</p>
      </div>
      <Button variant="outline" onClick={() => void copy()}>
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}Copiar código
      </Button>
    </div>
  );
}
