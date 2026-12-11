import type { CashDay } from "@/lib/cashflow";
import { compactNumber } from "@/lib/overview";
import { localISODate } from "@/lib/format";
import { cn } from "@/lib/utils";

const WEEK = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function Day({ d, onOpen }: { d: CashDay; onOpen: (d: CashDay) => void }) {
  const negative = d.balance != null && d.balance < 0;
  const today = d.date === localISODate();
  return (
    <button type="button" onClick={() => onOpen(d)} aria-label={`Dia ${Number(d.date.slice(8))}${negative ? ", saldo negativo" : ""}`}
      className={cn("flex min-h-24 flex-col items-stretch gap-0.5 p-1.5 text-left transition hover:bg-accent/60",
        d.inMonth ? "bg-card" : "bg-muted/40 text-muted-foreground", negative && d.inMonth && "bg-destructive/10 hover:bg-destructive/15",
        today && "ring-2 ring-inset ring-primary")}>
      <span className={cn("text-[11px] font-semibold", today ? "text-primary" : "text-muted-foreground")}>{Number(d.date.slice(8))}</span>
      {d.in > 0 && <span className="text-[11px] font-medium tabular-nums text-success">+{compactNumber(d.in)}</span>}
      {d.out > 0 && <span className="text-[11px] font-medium tabular-nums text-destructive">−{compactNumber(d.out)}</span>}
      {d.balance != null && (
        <span className={cn("mt-auto text-xs font-semibold tabular-nums", negative ? "text-destructive" : "text-foreground")}>
          {compactNumber(d.balance)}
        </span>
      )}
    </button>
  );
}

/** Celular: lista dos dias do mês com movimento (e hoje), com entradas, saídas e saldo do fim do dia. */
function DayList({ weeks, onOpen }: { weeks: CashDay[][]; onOpen: (d: CashDay) => void }) {
  const today = localISODate();
  const days = weeks.flat().filter((d) => d.inMonth && (d.in > 0 || d.out > 0 || d.date === today));
  if (!days.length) return <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground md:hidden">Nenhuma entrada ou saída neste mês.</p>;
  return (
    <div className="overflow-hidden rounded-xl border bg-card md:hidden" aria-label="Dias do mês com movimento">
      {days.map((d) => {
        const negative = d.balance != null && d.balance < 0;
        return (
          <button key={d.date} type="button" onClick={() => onOpen(d)}
            className={cn("flex min-h-12 w-full items-center gap-3 border-b px-3 py-2 text-left last:border-0 active:bg-accent", negative && "bg-destructive/10")}>
            <span className={cn("w-12 shrink-0 text-center", d.date === today && "text-primary")}>
              <span className="block font-heading text-lg font-semibold leading-none">{Number(d.date.slice(8))}</span>
              <span className="text-[10px] uppercase text-muted-foreground">{WEEK[new Date(`${d.date}T12:00:00`).getDay()]}</span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col text-xs tabular-nums">
              {d.in > 0 && <span className="text-success">+{compactNumber(d.in)}</span>}
              {d.out > 0 && <span className="text-destructive">−{compactNumber(d.out)}</span>}
              {!d.in && !d.out && <span className="text-muted-foreground">Sem movimento</span>}
            </span>
            {d.balance != null && <span className={cn("text-sm font-semibold tabular-nums", negative ? "text-destructive" : "text-foreground")}>{compactNumber(d.balance)}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Calendário do mês: entradas e saídas de cada dia e o saldo projetado no fim do dia. */
export function CashCalendar({ weeks, onOpen }: { weeks: CashDay[][]; onOpen: (d: CashDay) => void }) {
  return (
    <>
    <DayList weeks={weeks} onOpen={onOpen} />
    <div className="hidden overflow-x-auto md:block">
      <div className="grid min-w-[700px] grid-cols-7 gap-px overflow-hidden rounded-xl border bg-border" role="grid" aria-label="Calendário de fluxo de caixa">
        {WEEK.map((w) => <p key={w} className="bg-muted px-2 py-1.5 text-center text-[11px] font-semibold uppercase text-muted-foreground">{w}</p>)}
        {weeks.flat().map((d) => <Day key={d.date} d={d} onOpen={onOpen} />)}
      </div>
    </div>
    </>
  );
}
