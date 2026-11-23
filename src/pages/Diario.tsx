import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/common/PageHeader";
import { JournalForm } from "@/components/journal/JournalForm";
import { JournalHistory } from "@/components/journal/JournalHistory";
import { QuestionsDialog } from "@/components/journal/QuestionsDialog";
import { useJournal } from "@/hooks/useJournal";
import { localISODate } from "@/lib/format";

const shift = (iso: string, n: number) => localISODate(new Date(new Date(`${iso}T12:00:00`).getTime() + n * 864e5));

export default function Diario() {
  const { questions, entries, save, addQuestion, updateQuestion } = useJournal();
  const today = localISODate();
  const [day, setDay] = useState(today);
  const all = questions.data ?? [];
  const active = all.filter((q) => q.active);
  const entry = entries.data?.find((e) => e.day === day);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Geral" title="Diário"
        description="Feedback do dia para manter o histórico da sua rotina. Só você vê."
        actions={<QuestionsDialog questions={active} add={addQuestion} update={updateQuestion} />} />

      <div className="mb-4 flex items-center gap-2">
        <Button size="icon" variant="outline" onClick={() => setDay(shift(day, -1))} aria-label="Dia anterior"><ChevronLeft className="size-4" /></Button>
        <Input type="date" className="w-44" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Dia" />
        <Button size="icon" variant="outline" disabled={day >= today} onClick={() => setDay(shift(day, 1))} aria-label="Próximo dia"><ChevronRight className="size-4" /></Button>
        {day !== today && <Button variant="ghost" onClick={() => setDay(today)}>Hoje</Button>}
      </div>

      {questions.isLoading || entries.isLoading || !all.length
        ? <Skeleton className="h-96 rounded-xl" />
        : <JournalForm key={`${day}-${entry?.updated_at ?? ""}`} questions={active} entry={entry} saving={save.isPending}
            onSave={(answers) => save.mutate({ day, answers })} />}

      <JournalHistory entries={entries.data ?? []} questions={all} current={day} onOpen={setDay} />
    </div>
  );
}
