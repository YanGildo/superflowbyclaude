import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { WidgetData } from "@/integrations/supabase/types";
import { HELPERS, MAX_ITEMS, type Tone, type WidgetDef } from "@/lib/widgetScripts";

const TONE: Record<Tone, string> = { muted: "text-[#9aa3b2]", red: "text-[#f87171]", green: "text-[#4ade80]", accent: "text-[#a78bfa]" };

/** Prévia no tamanho médio do iPhone, com as mesmas linhas que o Scriptable vai desenhar. */
function Preview({ w, data }: { w: WidgetDef; data?: WidgetData }) {
  return (
    <div className="flex aspect-[2.15/1] w-full flex-col overflow-hidden rounded-[22px] bg-[#0f1115] p-4 text-[#f5f5f7] shadow-inner">
      <p className="mb-1.5 text-[10px] font-bold tracking-wide text-[#a78bfa]">{w.name.toUpperCase()}</p>
      {data
        ? w.build(data, MAX_ITEMS.medium, HELPERS).map((r, i) => (
          <p key={i} className={`truncate leading-snug ${r.b ? "font-bold" : ""} ${r.c ? TONE[r.c] : ""}`} style={{ fontSize: r.s ?? 12 }}>{r.t}</p>
        ))
        : <Skeleton className="h-full bg-white/10" />}
    </div>
  );
}

export function WidgetCard({ w, data, code }: { w: WidgetDef; data?: WidgetData; code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    toast.success(`Código do widget "${w.name}" copiado`);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <Preview w={w} data={data} />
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
