import { useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { BrainBot } from "@/integrations/supabase/types";
import { brainAdmin, useBrain } from "@/hooks/useBrain";
import { useWorkspace } from "@/lib/workspace";

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const NONE = "";

/** Resumo diário (liga/desliga, hora) e o negócio onde entram tarefas e gastos do robô. */
export function BrainPrefs({ bot }: { bot: BrainBot }) {
  const { settings } = useBrain();
  const { businesses, workspace } = useWorkspace();
  const [on, setOn] = useState(bot.summary_on);
  const [hour, setHour] = useState(bot.summary_hour);
  const [biz, setBiz] = useState(bot.business_id ?? NONE);
  const [sending, setSending] = useState(false);
  // O robô grava no seu espaço privado; os negócios só aparecem quando ele está aberto.
  const list = workspace?.id === bot.workspace_id ? businesses.filter((b) => !b.archived_at) : [];
  const dirty = on !== bot.summary_on || hour !== bot.summary_hour || biz !== (bot.business_id ?? NONE);

  const test = async () => {
    setSending(true);
    try { await brainAdmin({ action: "test_summary" }); toast.success("Resumo enviado no Telegram"); }
    catch (e) { toast.error((e as Error).message); } finally { setSending(false); }
  };

  return (
    <section className="rounded-xl border bg-card p-4">
      <h2 className="font-heading text-base font-semibold">3. Resumo diário e onde salvar</h2>
      <div className="mt-3 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Switch id="brain-summary" checked={on} onCheckedChange={setOn} />
          <Label htmlFor="brain-summary">Mandar resumo todo dia às</Label>
          <select aria-label="Hora do resumo" className="h-9 rounded-md border bg-background px-2 text-sm" value={hour} disabled={!on}
            onChange={(e) => setHour(Number(e.target.value))}>
            {HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </select>
        </div>
        <p className="text-xs text-muted-foreground">O resumo traz a agenda de hoje, os pendentes (com botão para marcar como feito) e quanto você gastou ontem.</p>
        <div className="space-y-1.5">
          <Label htmlFor="brain-biz">Negócio das tarefas, lembretes e gastos</Label>
          <select id="brain-biz" className="h-9 w-full max-w-xs rounded-md border bg-background px-2 text-sm" value={biz} onChange={(e) => setBiz(e.target.value)}>
            <option value={NONE}>Sem negócio</option>
            {list.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            {biz && !list.some((b) => b.id === biz) && <option value={biz}>Negócio atual</option>}
          </select>
          <p className="text-xs text-muted-foreground">Tudo vai para o seu espaço privado (Meu Superflow). Anotações vão para Notas rápidas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={!dirty || settings.isPending} onClick={() => settings.mutate({ summary_on: on, summary_hour: hour, business_id: biz || null })}>Salvar</Button>
          <Button size="sm" variant="outline" disabled={!bot.chat_id || sending} onClick={() => void test()}><Send className="size-4" />Mandar resumo agora</Button>
        </div>
      </div>
    </section>
  );
}
