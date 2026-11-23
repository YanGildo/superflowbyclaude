import { useState } from "react";
import { ArrowDown, ArrowUp, ListChecks, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SimpleSelect } from "@/components/common/RefSelect";
import type { JournalKind, JournalQuestion } from "@/integrations/supabase/types";
import type { useJournal } from "@/hooks/useJournal";

const KINDS: { value: JournalKind; label: string }[] = [{ value: "texto", label: "Texto" }, { value: "nota", label: "Nota 1–10" }];
type J = ReturnType<typeof useJournal>;

/** Editar, reordenar, remover e criar perguntas. Removidas somem do formulário, mas o histórico continua. */
export function QuestionsDialog({ questions, add, update }: { questions: JournalQuestion[]; add: J["addQuestion"]; update: J["updateQuestion"] }) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<JournalKind>("texto");
  const nextPos = questions.reduce((m, q) => Math.max(m, q.position), -1) + 1;

  // Troca a posição com a vizinha (posições são únicas: semeadas 0..n e novas = maior + 1).
  const move = (i: number, dir: -1 | 1) => {
    const a = questions[i], b = questions[i + dir];
    if (!b) return;
    update.mutate({ id: a.id, values: { position: b.position } });
    update.mutate({ id: b.id, values: { position: a.position } });
  };
  const create = () => {
    if (!text.trim()) return;
    add.mutate({ text: text.trim(), kind, position: nextPos }, { onSuccess: () => setText("") });
  };

  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="outline"><ListChecks className="size-4" />Perguntas</Button></DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Perguntas do diário</DialogTitle>
          <DialogDescription>Edite o texto (salva ao sair do campo), mude a ordem ou remova. Respostas antigas continuam no histórico.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
          {questions.map((q, i) => (
            <div key={q.id} className="flex items-center gap-1.5">
              <Input defaultValue={q.text} aria-label={`Pergunta ${i + 1}`}
                onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== q.text) update.mutate({ id: q.id, values: { text: v } }); }} />
              <div className="w-32 shrink-0"><SimpleSelect value={q.kind} options={KINDS} onChange={(v) => update.mutate({ id: q.id, values: { kind: v } })} /></div>
              <Button size="icon" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir"><ArrowUp className="size-4" /></Button>
              <Button size="icon" variant="ghost" disabled={i === questions.length - 1} onClick={() => move(i, 1)} aria-label="Descer"><ArrowDown className="size-4" /></Button>
              <Button size="icon" variant="ghost" className="text-muted-foreground hover:text-destructive" aria-label={`Remover ${q.text}`}
                onClick={() => update.mutate({ id: q.id, values: { active: false } })}><Trash2 className="size-4" /></Button>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-1.5 border-t pt-3">
          <Input placeholder="Nova pergunta" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
          <div className="w-32 shrink-0"><SimpleSelect value={kind} options={KINDS} onChange={setKind} /></div>
          <Button onClick={create} disabled={!text.trim() || add.isPending}><Plus className="size-4" />Adicionar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
