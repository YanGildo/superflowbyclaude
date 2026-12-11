import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { currentYM, localISODate, monthLabel, shiftMonth } from "@/lib/format";
import { WEEKDAYS, groupByDate, monthGrid, type CalendarEvent } from "@/lib/marketing";
import { cn } from "@/lib/utils";

function DayCell({ day, events, today }: { day: string | null; events: CalendarEvent[]; today: string }) {
  if (!day) return <div className="min-h-24 bg-muted/30" />;
  return (
    <div className={cn("min-h-24 space-y-1 bg-card p-1.5", day === today && "ring-2 ring-inset ring-primary")}>
      <p className={cn("text-[11px] font-semibold", day === today ? "text-primary" : "text-muted-foreground")}>{Number(day.slice(8))}</p>
      {events.slice(0, 4).map((e) => (
        <button key={e.id} type="button" onClick={e.onOpen} title={`${e.kind}: ${e.title}`}
          className="block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium text-white hover:opacity-90"
          style={{ background: e.color }}>
          {e.title}
        </button>
      ))}
      {events.length > 4 && <p className="px-1 text-[10px] text-muted-foreground">+{events.length - 4}</p>}
    </div>
  );
}

/** Celular: mês compacto (bolinhas por dia) e, embaixo, a lista do dia escolhido. */
function MobileMonth({ ym, byDate, today }: { ym: string; byDate: Map<string, CalendarEvent[]>; today: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  const first = monthGrid(ym).flat().find(Boolean) ?? today;
  const day = picked && picked.slice(0, 7) === ym ? picked : today.slice(0, 7) === ym ? today : first;
  const list = byDate.get(day) ?? [];
  return (
    <div className="space-y-3 md:hidden">
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border bg-border">
        {WEEKDAYS.map((w) => <p key={w} className="bg-muted py-1 text-center text-[10px] font-semibold uppercase text-muted-foreground">{w.slice(0, 1)}</p>)}
        {monthGrid(ym).flat().map((d, i) => {
          if (!d) return <div key={`x${i}`} className="bg-muted/30" />;
          const evs = byDate.get(d) ?? [];
          return (
            <button key={d} type="button" onClick={() => setPicked(d)} aria-pressed={d === day} aria-label={`Dia ${Number(d.slice(8))}, ${evs.length} item(ns)`}
              className={cn("flex min-h-11 flex-col items-center justify-center gap-0.5 bg-card py-1", d === day && "bg-primary text-primary-foreground", d !== day && d === today && "text-primary")}>
              <span className="text-xs font-semibold">{Number(d.slice(8))}</span>
              <span className="flex h-1.5 gap-0.5">{evs.slice(0, 3).map((e) => <span key={e.id} className="size-1.5 rounded-full" style={{ background: d === day ? "currentColor" : e.color }} />)}</span>
            </button>
          );
        })}
      </div>
      <div className="rounded-xl border bg-card">
        <p className="border-b px-3 py-2 text-sm font-semibold capitalize">{new Date(`${day}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</p>
        {list.length === 0 ? <p className="px-3 py-4 text-sm text-muted-foreground">Nada neste dia.</p> : list.map((e) => (
          <button key={e.id} type="button" onClick={e.onOpen} className="flex min-h-11 w-full items-center gap-2.5 border-b px-3 py-2 text-left last:border-0 active:bg-accent">
            <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: e.color }} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{e.title}</span>
              <span className="block text-xs text-muted-foreground">{e.kind}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Calendário mensal simples: cada evento é uma etiqueta colorida no dia. */
export function MonthCalendar({ events, legend }: { events: CalendarEvent[]; legend?: { label: string; color: string }[] }) {
  const [ym, setYm] = useState(currentYM());
  const byDate = groupByDate(events);
  const today = localISODate();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => setYm(shiftMonth(ym, -1))}><ChevronLeft className="size-4" /></Button>
          <p className="min-w-36 text-center font-heading font-semibold capitalize">{monthLabel(ym)}</p>
          <Button variant="ghost" size="icon" aria-label="Próximo mês" onClick={() => setYm(shiftMonth(ym, 1))}><ChevronRight className="size-4" /></Button>
          <Button variant="outline" size="sm" onClick={() => setYm(currentYM())}>Hoje</Button>
        </div>
        {legend && (
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            {legend.map((l) => <span key={l.label} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: l.color }} />{l.label}</span>)}
          </div>
        )}
      </div>
      <MobileMonth ym={ym} byDate={byDate} today={today} />
      <div className="hidden overflow-x-auto md:block">
        <div className="grid min-w-[640px] grid-cols-7 gap-px overflow-hidden rounded-xl border bg-border">
          {WEEKDAYS.map((w) => <p key={w} className="bg-muted px-2 py-1.5 text-center text-[11px] font-semibold uppercase text-muted-foreground">{w}</p>)}
          {monthGrid(ym).flat().map((d, i) => <DayCell key={d ?? `x${i}`} day={d} events={d ? byDate.get(d) ?? [] : []} today={today} />)}
        </div>
      </div>
    </div>
  );
}
