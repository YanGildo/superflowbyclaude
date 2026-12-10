// Financeiro › Assinaturas: ferramentas, IA, streaming… com vencimentos, custo por mês e por ano.
import { useMemo, useState } from "react";
import { Plus, Repeat } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, EmptyState } from "@/components/common/PageHeader";
import { Summary } from "@/components/finance/Summary";
import { SubscriptionForm } from "@/components/finance/subs/SubscriptionForm";
import { SubscriptionRow, type SubActions } from "@/components/finance/subs/SubscriptionRow";
import { useAccounts, useCards, useFinMutations, usePaidSubscriptions, useSubscriptionBills } from "@/hooks/useFinance";
import type { Payable } from "@/integrations/supabase/types";
import { brl, localISODate } from "@/lib/format";
import { daysUntil, isActive, monthlyOf } from "@/lib/subscriptions";

function useSubActions(edit: (p: Payable) => void): SubActions {
  const m = useFinMutations("payables");
  return {
    edit,
    pay: (p) => m.patch.mutate({ id: p.id, values: { status: "pago" } }, { onSuccess: () => toast.success(`${p.title}: cobrança lançada. A próxima já foi criada.`) }),
    cancel: (p) => m.patch.mutate({ id: p.id, values: { status: "cancelado" } }, { onSuccess: () => toast(`${p.title} cancelada. Não entra mais no fluxo de caixa.`) }),
    reactivate: (p) => m.patch.mutate({ id: p.id, values: { status: "pendente" } }, { onSuccess: () => toast.success(`${p.title} reativada.`) }),
  };
}

function useWhere() {
  const { data: cards = [] } = useCards();
  const { data: accounts = [] } = useAccounts();
  return (p: Payable) => (p.card_id ? `Cartão ${cards.find((c) => c.id === p.card_id)?.name ?? ""}` : accounts.find((a) => a.id === p.account_id)?.name);
}

function useNumbers(active: Payable[], paid: Payable[]) {
  return useMemo(() => {
    const month = active.reduce((t, p) => t + monthlyOf(p), 0);
    const week = active.filter((p) => daysUntil(p.due_date) <= 7).reduce((t, p) => t + Number(p.amount), 0);
    const paidYear = paid.reduce((t, p) => t + Number(p.amount), 0);
    return { month, week, paidYear };
  }, [active, paid]);
}

function SubSummary({ n, count, year }: { n: ReturnType<typeof useNumbers>; count: number; year: string }) {
  const s = count === 1 ? "" : "s";
  return (
    <Summary items={[
      { label: "Por mês", value: n.month, hint: `${count} assinatura${s} ativa${s}` },
      { label: "Por ano", value: n.month * 12, hint: "no ritmo de hoje" },
      { label: "Próximos 7 dias", value: n.week, tone: n.week ? "bad" : "muted", hint: "cobranças que vêm aí" },
      { label: `Pago em ${year}`, value: n.paidYear, tone: "muted", hint: "o que já saiu este ano" },
    ]} />
  );
}

export default function Assinaturas() {
  const year = localISODate().slice(0, 4);
  const q = useSubscriptionBills();
  const paid = usePaidSubscriptions(`${year}-01-01`);
  const [form, setForm] = useState<{ open: boolean; sub?: Payable | null }>({ open: false });
  const act = useSubActions((p) => { setForm({ open: true, sub: p }); window.scrollTo({ top: 0, behavior: "smooth" }); });
  const where = useWhere();
  const all = q.data ?? [];
  const active = all.filter(isActive);
  const cancelled = all.filter((p) => p.status === "cancelado");
  const n = useNumbers(active, paid.data ?? []);
  return (
    <div>
      <PageHeader eyebrow="Financeiro" title="Assinaturas" description="Ferramentas, IA, streaming e tudo que cobra todo mês ou todo ano. Entra sozinho no fluxo de caixa e nos lançamentos."
        actions={!form.open && <Button onClick={() => setForm({ open: true })}><Plus className="size-4" />Nova assinatura</Button>} />
      <SubscriptionForm key={form.sub?.id ?? "nova"} open={form.open} sub={form.sub} onOpenChange={(o) => setForm({ open: o })} />
      <SubSummary n={n} count={active.length} year={year} />
      {q.isLoading ? <Skeleton className="h-40 w-full" /> : active.length === 0 && !form.open ? (
        <EmptyState icon={Repeat} title="Nenhuma assinatura cadastrada" description="Cadastre Claude, ElevenLabs, Telegram Premium, streaming… e veja quanto custa tudo por mês."
          action={<Button onClick={() => setForm({ open: true })}><Plus className="size-4" />Nova assinatura</Button>} />
      ) : (
        <section className="space-y-1.5" aria-label="Assinaturas ativas">
          <h2 className="mb-2 text-sm font-semibold">Próximas cobranças <span className="font-normal text-muted-foreground">· {brl(active.reduce((t, p) => t + Number(p.amount), 0))}</span></h2>
          {active.map((p) => <SubscriptionRow key={p.id} p={p} where={where(p)} act={act} />)}
        </section>
      )}
      {cancelled.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">Canceladas ({cancelled.length})</summary>
          <div className="mt-2 space-y-1.5">{cancelled.map((p) => <SubscriptionRow key={p.id} p={p} act={act} />)}</div>
        </details>
      )}
    </div>
  );
}
