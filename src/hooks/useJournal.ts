// Diário: perguntas editáveis + uma entrada por dia. Privado por pessoa (vale em qualquer espaço).
import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { JournalEntry, JournalKind, JournalQuestion } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/auth";

const KEY = ["journal"];

/** Perguntas iniciais, criadas na primeira vez que a pessoa abre o Diário. */
const DEFAULT_QUESTIONS: { text: string; kind: JournalKind }[] = [
  { text: "Qual a nota de satisfação comigo mesmo neste dia que vivi?", kind: "nota" },
  { text: "Quais coisas que fiz considero adequadas com a imagem foda que imagino de mim mesmo?", kind: "texto" },
  { text: "Quais coisas que fiz considero meio incongruentes com a imagem foda que imagino de mim mesmo?", kind: "texto" },
  { text: "O que aprendi que poderia fazer para me sentir melhor em relação a mim mesmo?", kind: "texto" },
  { text: "Como poderia agir da forma que a melhor versão de mim mesmo agiria?", kind: "texto" },
];

export function useJournal() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const seeded = useRef(false);
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });
  const fail = (e: Error) => toast.error(e.message);

  const questions = useQuery({
    queryKey: [...KEY, "questions", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("journal_questions").select("*").order("position").order("created_at");
      if (error) throw error;
      return (data ?? []) as JournalQuestion[];
    },
  });
  const entries = useQuery({
    queryKey: [...KEY, "entries", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("journal_entries").select("*").order("day", { ascending: false }).limit(365);
      if (error) throw error;
      return (data ?? []) as JournalEntry[];
    },
  });

  // Tabela vazia = primeira visita. Removidas ficam como active=false, então não re-semeia.
  useEffect(() => {
    if (seeded.current || !questions.data || questions.data.length > 0) return;
    seeded.current = true;
    void supabase.from("journal_questions").insert(DEFAULT_QUESTIONS.map((q, i) => ({ ...q, position: i })))
      .then(({ error }) => { if (error) toast.error(error.message); else void refresh(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions.data]);

  const save = useMutation({
    mutationFn: async (v: { day: string; answers: JournalEntry["answers"] }) => {
      const { error } = await supabase.from("journal_entries")
        .upsert({ day: v.day, answers: v.answers, updated_at: new Date().toISOString() }, { onConflict: "user_id,day" });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Diário salvo"); void refresh(); }, onError: fail,
  });
  const addQuestion = useMutation({
    mutationFn: async (v: { text: string; kind: JournalKind; position: number }) => {
      const { error } = await supabase.from("journal_questions").insert(v);
      if (error) throw error;
    },
    onSuccess: refresh, onError: fail,
  });
  const updateQuestion = useMutation({
    mutationFn: async (v: { id: string; values: Partial<Pick<JournalQuestion, "text" | "kind" | "position" | "active">> }) => {
      const { error } = await supabase.from("journal_questions").update(v.values).eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: refresh, onError: fail,
  });
  return { questions, entries, save, addQuestion, updateQuestion };
}
