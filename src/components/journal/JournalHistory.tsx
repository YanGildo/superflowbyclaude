import type { JournalEntry, JournalQuestion } from "@/integrations/supabase/types";
import { cn } from "@/lib/utils";

const dayLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });

/** Histórico: um cartão por dia, com nota e respostas (inclusive de perguntas já removidas). */
export function JournalHistory({ entries, questions, current, onOpen }: {
  entries: JournalEntry[]; questions: JournalQuestion[]; current: string; onOpen: (day: string) => void;
}) {
  const scoreQ = questions.find((q) => q.kind === "nota" && q.active) ?? questions.find((q) => q.kind === "nota");
  if (!entries.length) return null;
  return (
    <section className="mt-8 space-y-2">
      <h2 className="font-heading text-lg font-semibold">Histórico</h2>
      {entries.map((e) => {
        const score = scoreQ ? e.answers[scoreQ.id] : undefined;
        const texts = questions.filter((q) => q.kind === "texto" && e.answers[q.id]);
        return (
          <details key={e.id} className={cn("group rounded-lg border bg-card", e.day === current && "border-primary")}>
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
              <span className="flex-1 text-sm font-medium capitalize">{dayLabel(e.day)}</span>
              {score !== undefined && <span className="rounded-md bg-primary/10 px-2 py-0.5 text-sm font-semibold text-primary">Nota {score}</span>}
              <button type="button" className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                onClick={(ev) => { ev.preventDefault(); onOpen(e.day); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
            </summary>
            <div className="space-y-3 border-t px-4 py-3">
              {texts.length === 0 && <p className="text-sm text-muted-foreground">Sem respostas em texto.</p>}
              {texts.map((q) => (
                <div key={q.id}>
                  <p className="text-xs font-medium text-muted-foreground">{q.text}</p>
                  <p className="whitespace-pre-wrap text-sm">{String(e.answers[q.id])}</p>
                </div>
              ))}
            </div>
          </details>
        );
      })}
    </section>
  );
}
