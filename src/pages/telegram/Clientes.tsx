import { useMemo, useState } from "react";
import { Ban, Hourglass, Search, Sparkles, UserCheck, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { Stat } from "@/components/personal/Bits";
import { Pill } from "@/components/telegram/Bits";
import { LeadSheet } from "@/components/telegram/LeadSheet";
import { brl, useBots, usePayments } from "@/hooks/useTelegram";
import { leadName, useLeadCounts, useLeads } from "@/hooks/useTgPanel";
import type { TgLead, TgLeadCounts } from "@/integrations/supabase/types";

type Status = "novo" | "pendente" | "pago" | "bloqueado";
const STATUS: Record<Status, { label: string; tone: "good" | "warn" | "bad" | "muted" }> = {
  novo: { label: "Novo", tone: "muted" }, pendente: { label: "PIX pendente", tone: "warn" }, pago: { label: "Comprou", tone: "good" }, bloqueado: { label: "Bloqueou", tone: "bad" },
};
const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

function Counts({ c }: { c?: TgLeadCounts }) {
  const v = (n?: number) => n ?? "—";
  return (
    <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
      <Stat icon={Users} label="Total de leads" value={v(c?.total)} />
      <Stat icon={Sparkles} label="Novos" value={v(c?.novos)} />
      <Stat icon={Hourglass} label="PIX pendente" value={v(c?.pendentes)} tone={c?.pendentes ? "warn" : undefined} />
      <Stat icon={UserCheck} label="Compraram" value={v(c?.pagos)} tone={c?.pagos ? "good" : undefined} />
      <Stat icon={Ban} label="Bloquearam" value={v(c?.bloqueados)} />
    </div>
  );
}

function LeadRow({ l, s, bot, onOpen }: { l: TgLead; s: Status; bot?: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-2.5 sm:px-4 text-left last:border-0 hover:bg-muted/50">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{leadName(l)}</p>
        <p className="truncate text-xs text-muted-foreground">{l.username ? `@${l.username} · ` : ""}{bot ?? "—"}{l.start_param ? ` · ${l.start_param}` : ""}</p>
      </div>
      {Number(l.total_spent) > 0 && <span className="font-heading">{brl(l.total_spent)}</span>}
      <Pill tone={STATUS[s].tone}>{STATUS[s].label}</Pill>
      <span className="w-full text-[11px] text-muted-foreground sm:w-28 sm:text-right sm:text-xs">Visto {when(l.last_seen_at)}</span>
    </button>
  );
}

/** Clientes dos robôs: situação de cada lead, filtros e a conversa. */
export default function Clientes() {
  const lq = useLeads();
  const counts = useLeadCounts().data;
  const bots = useBots().data ?? [];
  const pays = usePayments(3650).data;
  const pending = useMemo(() => new Set((pays ?? []).filter((p) => p.status === "gerado").map((p) => p.lead_id)), [pays]);
  const [q, setQ] = useState(""); const [bot, setBot] = useState(""); const [st, setSt] = useState<"" | Status>("");
  const [open, setOpen] = useState<TgLead | null>(null);
  const statusOf = (l: TgLead): Status => (l.is_blocked ? "bloqueado" : Number(l.total_spent) > 0 ? "pago" : pending.has(l.id) ? "pendente" : "novo");
  const list = (lq.data ?? []).filter((l) => (!bot || l.bot_id === bot) && (!st || statusOf(l) === st)
    && (!q || `${leadName(l)} ${l.username ?? ""} ${l.telegram_user_id}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Clientes" description="Todo mundo que iniciou seus robôs. Toque em alguém para ver as compras, os acessos e conversar." />
      <Counts c={counts} />
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative w-full min-w-0 flex-1 sm:w-auto sm:min-w-[200px]">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, @ ou ID" className="h-9 pl-8" aria-label="Buscar lead" />
        </div>
        <select aria-label="Robô" value={bot} onChange={(e) => setBot(e.target.value)} className="h-10 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm sm:h-9 sm:flex-none">
          <option value="">Todos os robôs</option>{bots.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select aria-label="Situação" value={st} onChange={(e) => setSt(e.target.value as Status | "")} className="h-10 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm sm:h-9 sm:flex-none">
          <option value="">Todas as situações</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>
      {lq.isLoading ? <Skeleton className="h-40 rounded-xl" /> : !list.length ? (
        <EmptyState icon={Users} title="Nenhum lead" description="Quando alguém mandar /start no robô, aparece aqui." />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card text-sm">
          {list.slice(0, 300).map((l) => <LeadRow key={l.id} l={l} s={statusOf(l)} bot={bots.find((b) => b.id === l.bot_id)?.name} onOpen={() => setOpen(l)} />)}
          {list.length > 300 && <p className="px-4 py-2 text-xs text-muted-foreground">Mostrando 300 de {list.length}. Use a busca ou os filtros.</p>}
        </div>
      )}
      <LeadSheet lead={open} onClose={() => setOpen(null)} />
    </div>
  );
}
