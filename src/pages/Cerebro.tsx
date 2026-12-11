import { useEffect } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/common/PageHeader";
import { BrainConnect } from "@/components/cerebro/BrainConnect";
import { BrainPrefs } from "@/components/cerebro/BrainPrefs";
import { BrainAI } from "@/components/cerebro/BrainAI";
import { useBrain } from "@/hooks/useBrain";

const BUTTONS: [string, string][] = [
  ["📝 Anotação", "vai para Notas rápidas."],
  ["✅ Tarefa", "escolha hoje, amanhã ou sem data; aparece em Tarefas."],
  ["⏰ Lembrete", "escreva o que e quando (14:30, amanhã 9h, sexta 10h, em 20 min). Na hora, chega com ✅ Feito, +1 h e Amanhã 9h."],
  ["💸 Gasto", "ex.: 35,90 almoço → escolha a categoria; vira saída em Lançamentos."],
  ["📅 Agenda de hoje", "compromissos, lembretes, tarefas do dia e contas que vencem hoje."],
  ["📋 Pendentes", "atrasadas, de hoje e sem prazo, com botão para marcar como feita."],
];

export default function Cerebro() {
  const { bot, setup } = useBrain();
  const missing = bot.isSuccess && !bot.data;
  // Primeira visita: cria o registro do robô (ainda sem token).
  useEffect(() => { if (missing && setup.isIdle) setup.mutate(); }, [missing, setup]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader eyebrow="Geral" title="Segundo cérebro"
        description="Um robô de Telegram só seu: anote, crie tarefas, lembretes e gastos com botões ou escrevendo do seu jeito, e receba um resumo do dia." />

      {!bot.data ? <Skeleton className="h-96 rounded-xl" /> : (
        <>
          <BrainConnect bot={bot.data} />
          <BrainPrefs key={`${bot.data.summary_on}-${bot.data.summary_hour}-${bot.data.business_id ?? ""}`} bot={bot.data} />
          <BrainAI key={`${bot.data.ai_on}-${bot.data.ai_cap_brl}`} bot={bot.data} />
          <section className="rounded-xl border bg-card p-4">
            <h2 className="font-heading text-base font-semibold">Como usar os botões</h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              {BUTTONS.map(([b, t]) => <li key={b}><strong>{b}</strong> <span className="text-muted-foreground">— {t}</span></li>)}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Toda confirmação tem ↩️ Desfazer. Comandos: /agenda, /pendentes, /cancelar.</p>
          </section>
        </>
      )}
    </div>
  );
}
