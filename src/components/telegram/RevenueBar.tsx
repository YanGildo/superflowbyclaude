import { useState } from "react";
import { Pencil } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useSummary } from "@/hooks/useTgPanel";
import { brl } from "@/hooks/useTelegram";

const KEY = "sf-tg-meta";
const readGoal = () => { try { return Number(localStorage.getItem(KEY)) || 50000; } catch { return 50000; } };

/** Faturamento total (todas as gateways) com a meta do Yan. Fica no topo das telas do Telegram. */
export function RevenueBar() {
  const total = Number(useSummary("tudo").data?.faturamento_total ?? 0);
  const [goal, setGoal] = useState(readGoal);
  const [editing, setEditing] = useState(false);
  const pct = Math.min(100, Math.round((100 * total) / Math.max(goal, 1)));
  const save = (v: string) => {
    const n = Number(v.replace(/\D/g, "")) || 50000;
    setGoal(n); setEditing(false);
    try { localStorage.setItem(KEY, String(n)); } catch { /* sem armazenamento: vale só agora */ }
  };
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">Faturamento total (todas as gateways)</p>
        <p className="font-heading text-lg font-semibold">{brl(total)}</p>
      </div>
      <div className="min-w-[160px] flex-1">
        <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da meta">
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{pct}% da meta</p>
      </div>
      {editing ? (
        <Input autoFocus defaultValue={String(goal)} className="h-8 w-32" inputMode="numeric" aria-label="Meta de faturamento"
          onBlur={(e) => save(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save((e.target as HTMLInputElement).value)} />
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted">
          Meta {brl(goal)} <Pencil className="size-3" />
        </button>
      )}
    </div>
  );
}
