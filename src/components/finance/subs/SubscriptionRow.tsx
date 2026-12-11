// Uma assinatura na lista: nome, valor, ciclo, próxima cobrança, onde cobra e ações (paguei, editar, cancelar).
import { useState } from "react";
import { CheckCircle2, ExternalLink, Pencil, RotateCcw, XCircle, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Payable } from "@/integrations/supabase/types";
import { brl, localISODate } from "@/lib/format";
import { shortDate } from "@/lib/labels";
import { CYCLE_LABEL, daysUntil, dueText, monthlyOf, type SubCycle } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";

export type SubActions = { edit: (p: Payable) => void; pay: (p: Payable) => void; cancel: (p: Payable) => void; reactivate: (p: Payable) => void };

function Due({ p }: { p: Payable }) {
  const d = daysUntil(p.due_date, localISODate());
  const tone = d < 0 ? "text-destructive" : d <= 3 ? "text-warning" : "text-muted-foreground";
  return <p className={cn("text-xs", tone)}>{shortDate(p.due_date)} · {dueText(p)}</p>;
}

function Cancel({ p, cancel }: { p: Payable; cancel: SubActions["cancel"] }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <Button size="icon" variant="ghost" className="size-8" aria-label={`Cancelar ${p.title}`} title="Cancelei esta assinatura" onClick={() => setAsk(true)}><XCircle className="size-4" /></Button>;
  return (
    <span className="flex items-center gap-1 text-xs">
      Cancelou?
      <Button size="sm" variant="destructive" className="h-7 px-2" onClick={() => cancel(p)}>Sim</Button>
      <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setAsk(false)}>Não</Button>
    </span>
  );
}

export function SubscriptionRow({ p, where, act }: { p: Payable; where?: string; act: SubActions }) {
  const cycle = CYCLE_LABEL[(p.recurrence === "none" ? "monthly" : p.recurrence) as SubCycle];
  const cancelled = p.status === "cancelado";
  return (
    <div className={cn("flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3", cancelled && "opacity-60")}>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 font-medium">
          {p.title}
          {p.link && <a href={p.link} target="_blank" rel="noreferrer" aria-label={`Abrir ${p.title}`} className="text-muted-foreground hover:text-foreground"><ExternalLink className="size-3.5" /></a>}
          {p.auto_pay && !cancelled && <span className="flex items-center gap-0.5 rounded bg-primary/10 px-1.5 text-[10px] font-medium text-primary"><Zap className="size-3" />débito automático</span>}
        </p>
        {cancelled ? <p className="text-xs text-muted-foreground">Cancelada</p> : <Due p={p} />}
        {where && <p className="text-xs text-muted-foreground">{where}</p>}
      </div>
      <div className="text-right">
        <p className="font-heading font-semibold tabular-nums">{brl(Number(p.amount))}</p>
        {p.currency === "USD" && p.amount_foreign ? <p className="text-[11px] text-muted-foreground">US$ {Number(p.amount_foreign).toFixed(2).replace(".", ",")}</p> : null}
        <p className="text-[11px] text-muted-foreground">{cycle}{p.recurrence !== "monthly" ? ` · ${brl(monthlyOf(p))}/mês` : ""}</p>
      </div>
      <div className="flex w-full items-center justify-end gap-0.5 border-t pt-2 sm:w-auto sm:border-0 sm:pt-0">
        {cancelled ? (
          <Button size="sm" variant="ghost" onClick={() => act.reactivate(p)}><RotateCcw className="size-4" />Reativar</Button>
        ) : (
          <>
            <Button size="sm" variant="ghost" onClick={() => act.pay(p)} title="Lança esta cobrança como paga e cria a próxima"><CheckCircle2 className="size-4" />Paguei</Button>
            <Button size="icon" variant="ghost" className="size-8" aria-label={`Editar ${p.title}`} onClick={() => act.edit(p)}><Pencil className="size-4" /></Button>
            <Cancel p={p} cancel={act.cancel} />
          </>
        )}
      </div>
    </div>
  );
}
