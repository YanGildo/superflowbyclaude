import { Crown, Medal } from "lucide-react";
import { brl, useBots } from "@/hooks/useTelegram";
import { useTopBuyers } from "@/hooks/useTgPanel";
import type { TgFlow } from "@/integrations/supabase/types";
import { Card } from "./Fields";

const MEDAL = ["text-yellow-500", "text-zinc-400", "text-amber-700"];
const nameOf = (l: { first_name: string | null; last_name: string | null; username: string | null }) =>
  [l.first_name, l.last_name].filter(Boolean).join(" ") || (l.username ? `@${l.username}` : "Sem nome");

/** Top assinantes: ranking de quem mais gastou nos robôs deste fluxo. */
export function TopSection({ flow }: { flow: TgFlow }) {
  const bots = (useBots().data ?? []).filter((b) => b.default_flow_id === flow.id).map((b) => b.id);
  const q = useTopBuyers(bots);
  const list = q.data ?? [];
  return (
    <Card title="Top assinantes" description="Quem mais gastou nos robôs deste fluxo, somando todas as compras.">
      {!bots.length && <p className="text-sm text-muted-foreground">Ligue um robô a este fluxo (seção Robôs) para ver o ranking.</p>}
      {bots.length > 0 && !list.length && !q.isLoading && <p className="text-sm text-muted-foreground">Ninguém comprou ainda.</p>}
      <ol className="divide-y rounded-lg border">
        {list.map((l, i) => (
          <li key={l.id} className="flex items-center gap-3 px-3 py-2 text-sm">
            <span className="w-6 text-center font-heading tabular-nums text-muted-foreground">{i < 3 ? <Medal className={`mx-auto size-4 ${MEDAL[i]}`} /> : i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{nameOf(l)}{i === 0 && <Crown className="ml-1 inline size-3.5 text-warning" />}</p>
              <p className="text-xs text-muted-foreground">{l.username ? `@${l.username} · ` : ""}cliente desde {new Date(l.first_seen_at).toLocaleDateString("pt-BR")}{l.is_blocked ? " · bloqueou o robô" : ""}</p>
            </div>
            <b className="font-heading tabular-nums text-success">{brl(Number(l.total_spent))}</b>
          </li>
        ))}
      </ol>
    </Card>
  );
}
