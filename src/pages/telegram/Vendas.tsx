import { useMemo, useState } from "react";
import { BadgeCheck, CircleDollarSign, QrCode, Percent } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { SectionTabs, Stat } from "@/components/personal/Bits";
import { Pill } from "@/components/telegram/Bits";
import { brl, useOffers, usePaymentEvents, usePayments } from "@/hooks/useTelegram";
import type { PaymentEvent, TgPayment } from "@/integrations/supabase/types";

const STATUS: Record<TgPayment["status"], { label: string; tone: "good" | "warn" | "bad" | "muted" }> = {
  gerado: { label: "Aguardando", tone: "warn" }, pago: { label: "Pago", tone: "good" }, expirado: { label: "Expirado", tone: "muted" },
  cancelado: { label: "Cancelado", tone: "muted" }, reembolsado: { label: "Reembolsado", tone: "bad" }, falhou: { label: "Falhou", tone: "bad" },
};
const EVENT: Record<string, string> = {
  liberado: "Acesso liberado", ja_liberado: "Já estava liberado", nao_confirmado: "Gateway ainda não confirmou",
  ignorado: "Aviso informativo", sem_pedido: "Pedido não encontrado", recebido: "Recebido",
};
const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const who = (p: TgPayment) => {
  const l = p.bot_leads;
  return l ? [l.first_name, l.last_name].filter(Boolean).join(" ") + (l.username ? ` @${l.username}` : "") : "—";
};

function Totals({ list }: { list: TgPayment[] }) {
  const paid = list.filter((p) => p.status === "pago");
  const revenue = paid.reduce((s, p) => s + Number(p.amount), 0);
  const conv = list.length ? Math.round((100 * paid.length) / list.length) : 0;
  return (
    <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat icon={CircleDollarSign} label="Receita" value={brl(revenue)} tone={revenue ? "good" : undefined} />
      <Stat icon={BadgeCheck} label="Vendas pagas" value={paid.length} hint={paid.length ? `Ticket médio ${brl(revenue / paid.length)}` : undefined} />
      <Stat icon={QrCode} label="PIX gerados" value={list.length} />
      <Stat icon={Percent} label="Conversão do PIX" value={`${conv}%`} hint="pagos ÷ gerados" />
    </div>
  );
}

function Events({ list }: { list: PaymentEvent[] }) {
  if (!list.length) return <p className="text-sm text-muted-foreground">Nenhum aviso de pagamento recebido ainda.</p>;
  return (
    <div className="overflow-hidden rounded-xl border bg-card text-sm">
      {list.map((e) => (
        <div key={e.id} className="flex flex-wrap items-center gap-2 border-b px-4 py-2 last:border-0">
          <span className="w-24 shrink-0 text-xs text-muted-foreground">{when(e.created_at)}</span>
          <span className="flex-1">{EVENT[e.status] ?? e.status}</span>
          <span className="text-xs text-muted-foreground">{e.event}</span>
          <Pill tone={e.signature_ok ? "good" : e.signature_ok === false ? "bad" : "muted"}>{e.signature_ok ? "Assinado" : e.signature_ok === false ? "Assinatura inválida" : "Sem assinatura"}</Pill>
        </div>
      ))}
    </div>
  );
}

/** Painel de vendas do Telegram (fase 2: PIX, pagamentos e avisos do gateway). */
export default function Vendas() {
  const [days, setDays] = useState("30");
  const pq = usePayments(Number(days));
  const offers = useOffers().data ?? [];
  const events = usePaymentEvents().data ?? [];
  const [tab, setTab] = useState("vendas");
  const list = useMemo(() => pq.data ?? [], [pq.data]);
  return (
    <div>
      <PageHeader eyebrow="Vendas Telegram" title="Vendas" description="Cada PIX gerado no robô, o que foi pago e os avisos que o gateway mandou. As vendas pagas já entram no Financeiro." />
      <SectionTabs label="Período" tab={days} go={setDays} tabs={[{ id: "1", label: "Hoje" }, { id: "7", label: "7 dias" }, { id: "30", label: "30 dias" }, { id: "90", label: "90 dias" }]} />
      {pq.isLoading ? <Skeleton className="h-24 rounded-xl" /> : <Totals list={list} />}
      <SectionTabs label="Lista" tab={tab} go={setTab} tabs={[{ id: "vendas", label: "Pedidos" }, { id: "avisos", label: "Avisos do gateway" }]} />
      {tab === "avisos" ? <Events list={events} /> : !list.length ? (
        <EmptyState icon={QrCode} title="Nenhum PIX no período" description="Quando alguém tocar numa oferta no robô, o pedido aparece aqui." />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card text-sm">
          {list.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-3 border-b px-4 py-2.5 last:border-0">
              <span className="w-24 shrink-0 text-xs text-muted-foreground">{when(p.created_at)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{who(p)}</p>
                <p className="truncate text-xs text-muted-foreground">{offers.find((o) => o.id === p.offer_id)?.name ?? "—"}</p>
              </div>
              <span className="font-heading">{brl(p.amount)}</span>
              <Pill tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Pill>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
