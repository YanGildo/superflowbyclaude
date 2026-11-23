import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { JournalEntry, JournalQuestion } from "@/integrations/supabase/types";

type Answers = JournalEntry["answers"];

/** Nota de 1 a 10 em botões (dá para tirar a nota clicando de novo). */
function ScorePicker({ value, onChange, label }: { value?: number; onChange: (v?: number) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} onClick={() => onChange(value === n ? undefined : n)}
          className={cn("size-9 rounded-md border text-sm font-medium transition-colors",
            value === n ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
          {n}
        </button>
      ))}
    </div>
  );
}

/** Formulário do dia. Remonte (key) ao trocar de dia para recarregar as respostas. */
export function JournalForm({ questions, entry, saving, onSave }: {
  questions: JournalQuestion[]; entry?: JournalEntry; saving: boolean; onSave: (a: Answers) => void;
}) {
  const [answers, setAnswers] = useState<Answers>(entry?.answers ?? {});
  const set = (id: string, v?: string | number) => setAnswers((a) => {
    const { [id]: _old, ...rest } = a;
    return v === undefined || v === "" ? rest : { ...rest, [id]: v };
  });

  return (
    <form className="space-y-5 rounded-xl border bg-card p-5" onSubmit={(e) => { e.preventDefault(); onSave(answers); }}>
      {questions.map((q, i) => (
        <div key={q.id} className="space-y-2">
          <label htmlFor={`q-${q.id}`} className="block text-sm font-medium">{i + 1}. {q.text}</label>
          {q.kind === "nota"
            ? <ScorePicker label={q.text} value={typeof answers[q.id] === "number" ? (answers[q.id] as number) : undefined} onChange={(v) => set(q.id, v)} />
            : <Textarea id={`q-${q.id}`} rows={3} value={String(answers[q.id] ?? "")} onChange={(e) => set(q.id, e.target.value)} />}
        </div>
      ))}
      <div className="flex items-center justify-end gap-3">
        {entry && <span className="text-xs text-muted-foreground">Salvo em {new Date(entry.updated_at).toLocaleString("pt-BR")}</span>}
        <Button type="submit" disabled={saving}>{saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}Salvar dia</Button>
      </div>
    </form>
  );
}
