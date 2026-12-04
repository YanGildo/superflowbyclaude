import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { TgBot } from "@/integrations/supabase/types";
import { tgAdmin } from "@/hooks/useTelegram";
import { useBotUsage } from "@/hooks/useTgBots";

/** Remover o robô do Superflow, com confirmação ali mesmo (diz o que some junto). */
export function RemoveBot({ bot }: { bot: TgBot }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const usage = useBotUsage(bot.id, ask).data;
  const qc = useQueryClient();
  const go = async () => {
    setBusy(true);
    try {
      await tgAdmin({ action: "delete_bot", bot_id: bot.id });
      toast.success(`${bot.name} removido`);
      await qc.invalidateQueries({ queryKey: ["crm"] });
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };
  if (!ask) return <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setAsk(true)}><Trash2 className="size-4" />Remover</Button>;
  return (
    <div className="mt-3 w-full rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
      <p className="font-medium">Remover {bot.name} do Superflow?</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
        <li>Some junto: {usage ? `${usage.leads} cliente(s), ${usage.groups} grupo(s)/canal(is) cadastrados` : "clientes e grupos deste robô"}, conversas e números.</li>
        <li>Ficam: os fluxos, os planos e o histórico de pagamentos.</li>
        <li>O bot continua existindo no Telegram. Se ele estava vendendo pelo Superflow, para de responder até você ligar em outro sistema.</li>
      </ul>
      <div className="mt-2 flex gap-2">
        <Button size="sm" variant="destructive" disabled={busy} onClick={go}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}Remover de vez</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setAsk(false)}>Cancelar</Button>
      </div>
    </div>
  );
}
