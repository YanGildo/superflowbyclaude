// Quadro › Menu: o menu de comandos do robô (☰ no Telegram), no painel da direita.
import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { TgCommand, TgFlow } from "@/integrations/supabase/types";
import { tgAdmin } from "@/hooks/useTelegram";
import { useMergeFlowSettings } from "@/hooks/useFlowSettings";
import { CommandsEditor } from "../CommandsEditor";

export function CommandsPanel({ flow, onClose }: { flow: TgFlow; onClose: () => void }) {
  const [draft, setDraft] = useState<TgCommand[] | undefined>(flow.settings?.commands);
  const [dirty, setDirty] = useState(false);
  const m = useMergeFlowSettings(flow.id, "Menu salvo.");
  const save = async () => {
    await m.mutateAsync({ commands: (draft ?? []).filter((c) => c.command && c.description) });
    setDirty(false);
    const r = await tgAdmin<{ robos: number; falhas: string[] }>({ action: "set_commands", flow_id: flow.id }).catch((e: Error) => ({ robos: 0, falhas: [e.message] }));
    if (r.falhas.length) toast.error(`Menu não atualizado no Telegram: ${r.falhas.join("; ")}`);
    else if (r.robos) toast.success(`Menu atualizado no Telegram (${r.robos} robô${r.robos > 1 ? "s" : ""}).`);
  };
  return (
    <aside className="w-[360px] shrink-0 space-y-4 overflow-y-auto border-l bg-card p-4" aria-label="Menu de comandos">
      <div className="flex items-center gap-2">
        <p className="font-heading font-semibold">Menu de comandos (☰)</p>
        <Button type="button" size="icon" variant="ghost" className="ml-auto size-8" aria-label="Fechar" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <CommandsEditor value={draft} onChange={(v) => { setDraft(v); setDirty(true); }} />
      <Button className="w-full" disabled={!dirty || m.isPending} onClick={() => void save()}>{m.isPending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{dirty ? "Salvar menu" : "Menu salvo"}</Button>
      <p className="text-[11px] text-muted-foreground">O mesmo menu aparece em Fluxo › Robôs.</p>
    </aside>
  );
}
