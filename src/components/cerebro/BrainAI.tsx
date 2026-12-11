import { useState } from "react";
import { KeyRound, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Pill, SecretPanel } from "@/components/telegram/Bits";
import type { BrainBot } from "@/integrations/supabase/types";
import { brainAdmin, useBrain } from "@/hooks/useBrain";
import { brl } from "@/lib/format";

const EXAMPLES = ["gastei 40 no mercado", "me lembra de ligar pro contador sexta 10h", "quanto gastei com comida este mês?", "o que eu anotei sobre o site?"];

/** Fase 2: escrever do seu jeito. A chave da API do Claude vai para o cofre; o gasto do mês tem teto. */
export function BrainAI({ bot }: { bot: BrainBot }) {
  const { aiSettings, refresh } = useBrain();
  const [keyOpen, setKeyOpen] = useState(false);
  const [on, setOn] = useState(bot.ai_on);
  const [cap, setCap] = useState(String(bot.ai_cap_brl));
  const hasKey = Boolean(bot.ai_key_secret_id);
  const thisMonth = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
  const spent = bot.ai_month === thisMonth ? Number(bot.ai_cost_brl) : 0;
  const calls = bot.ai_month === thisMonth ? bot.ai_calls : 0;
  const dirty = on !== bot.ai_on || Number(cap) !== Number(bot.ai_cap_brl);

  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 font-heading text-base font-semibold"><Sparkles className="size-4" />4. Escrever do seu jeito (IA)</h2>
        <Pill tone={hasKey && bot.ai_on ? "good" : "warn"}>{!hasKey ? "Falta a chave" : bot.ai_on ? "Ligado" : "Desligado"}</Pill>
      </div>
      <div className="mt-3 space-y-3 text-sm">
        <p className="text-muted-foreground">Mande mensagens normais para o robô, por exemplo: {EXAMPLES.map((e) => `“${e}”`).join(", ")}. Ele usa o Claude Haiku e sempre pede <b>✅ Salvar</b> antes de gravar. Só lê o seu espaço privado.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={hasKey ? "outline" : "default"} onClick={() => setKeyOpen(true)}><KeyRound className="size-4" />{hasKey ? "Trocar chave" : "Colar chave da API do Claude"}</Button>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex items-center gap-2"><Switch id="brain-ai-on" checked={on} onCheckedChange={setOn} /><Label htmlFor="brain-ai-on">Texto livre ligado</Label></div>
          <div className="space-y-1.5"><Label htmlFor="brain-ai-cap">Teto por mês (R$)</Label>
            <Input id="brain-ai-cap" type="number" min={0} max={1000} step={5} value={cap} onChange={(e) => setCap(e.target.value)} className="h-9 w-28" /></div>
          <Button size="sm" disabled={!dirty || aiSettings.isPending} onClick={() => aiSettings.mutate({ on, cap: Math.max(0, Number(cap) || 0) })}>Salvar</Button>
        </div>
        <p className="text-xs text-muted-foreground">Este mês: <b>{brl(spent)}</b> de {brl(Number(bot.ai_cap_brl))} · {calls} mensagens. Passou do teto, o robô volta para só os botões até o mês virar (e te avisa).</p>
      </div>
      <SecretPanel open={keyOpen} onOpenChange={setKeyOpen} title="Chave da API do Claude"
        description={<p className="text-xs text-muted-foreground">Crie em console.anthropic.com → API Keys. Vai direto para o cofre do banco e não aparece mais na tela.</p>}
        fields={[{ key: "key", label: "Chave", placeholder: "sk-ant-…", required: true }]}
        onSubmit={async (v) => { await brainAdmin({ action: "save_ai_key", key: v.key }); toast.success("Chave salva. Já pode escrever para o robô."); await refresh(); }} />
    </section>
  );
}
