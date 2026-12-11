import { useMemo, useState } from "react";
import { BadgeCheck, Hourglass, Percent, QrCode } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { PushCard } from "@/components/telegram/PushCard";
import { SectionTabs, Stat } from "@/components/personal/Bits";
import { Pill } from "@/components/telegram/Bits";
import { RevenueBar } from "@/components/telegram/RevenueBar";
import { brl, useGateways, useOffers, usePaymentEvents, usePayments } from "@/hooks/useTelegram";
import { leadName } from "@/hooks/useTgPanel";
import type { PaymentEvent, TgPayment } from "@/integrations/supabase/types";

const STATUS: Record<TgPayment["status"], { label: string; tone: "good" | "warn" | "bad" | "muted" }> = {
  gerado: { label: "Pendente", tone: "warn" }, pago: { label: "Pago", tone: "good" }, expirado: { label: "Expirado", tone: "muted" },
  cancelado: { label: "Cancelado", tone: "muted" }, reembolsado: { label: "Reembolsado", tone: "bad" }, falhou: { label: "Falhou", tone: "bad" },
  teste: { label: "🧪 Teste", tone: "muted" },
};
const KIND: Record<string, string> = { inicial: "", renovacao: "Renovação", upsell: "Upsell", downsell: "Downsell", remarketing: "Remarketing", cobranca_teste: "🧪 Cobrança de teste" };
const EVENT: Record<string, string> = {
  liberado: "Acesso liberado", ja_liberado: "Já estava liberado", nao_confirmado: "Gateway ainda não confirmou",
  ignorado: "Aviso informativo", sem_pedido: "Pedido não encontrado", recebido: "Recebido",
};
const PERIODS = [{ id: "1", label: "Hoje" }, { id: "7", label: "7 dias" }, { id: "30", label: "30 dias" }, { id: "90", label: "90 dias" }, { id: "3650", label: "Tudo" }];
const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const sum = (l: TgPayment[]) => l.reduce((s, p) => s + Number(p.amount), 0);

function Totals({ list }: { list: TgPayment[] }) {
  const paid = list.filter((p) => p.status === "pago");
  const pend = list.filter((p) => p.status === "gerado");
  const conv = list.length ? Math.round((1000 * paid.length) / list.length) / 10 : 0;
  return (
    <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat icon={QrCode} label="PIX gerados" value={list.length} hint={brl(sum(list))} />
      <Stat icon={BadgeCheck} label="PIX pagos" value={paid.length} hint={brl(sum(paid))} tone={paid.length ? "good" : undefined} />
      <Stat icon={Hourglass} label="Pendentes" value={pend.length} hint={brl(sum(pend))} tone={pend.length ? "warn" : undefined} />
      <Stat icon={Percent} label="Conversão do PIX" value={`${conv}%`} hint={`${paid.length} pagos de ${list.length}`} />
    </div>
  );
}

function Events({ list }: { list: PaymentEvent[] }) {
  if (!list.length) return <p className="text-sm text-muted-foreground">Nenhum aviso de pagamento recebido ainda.</p>;
  return (
    <div className="overflow-hidden rounded-xl border bg-card text-sm">
      {list.map((e) => (
        <div key={e.id} className="flex flex-wrap items-center gap-2 border-b px-3 py-2 last:border-0 sm:px-4">
          <span className="w-full text-[11px] text-muted-foreground sm:w-24 sm:shrink-0 sm:text-xs">{when(e.created_at)}</span>
          <span className="flex-1">{EVENT[e.status] ?? e.status}</span>
          <span className="text-xs text-muted-foreground">{e.event}</span>
          <Pill tone={e.signature_ok ? "good" : e.signature_ok === false ? "bad" : "muted"}>{e.signature_ok ? "Assinado" : e.signature_ok === false ? "Assinatura inválida" : "Sem assinatura"}</Pill>
        </div>
      ))}
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-10 min-w-0 flex-1 basis-[40%] rounded-md border bg-background px-2 text-sm sm:h-9 sm:flex-none sm:basis-auto">
      <option value="">{label}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

function Row({ p, offer, gateway }: { p: TgPayment; offer?: string; gateway?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-2.5 last:border-0 sm:px-4">
      <span className="order-last w-full text-[11px] text-muted-foreground sm:order-none sm:w-24 sm:shrink-0 sm:text-xs">{when(p.created_at)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{leadName(p.bot_leads)}</p>
        <p className="truncate text-xs text-muted-foreground">{[offer ?? "—", KIND[p.kind ?? "inicial"], gateway].filter(Boolean).join(" · ")}</p>
      </div>
      <span className="font-heading">{brl(p.amount)}</span>
      <Pill tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Pill>
    </div>
  );
}

/** Financeiro do Telegram: PIX gerados, pagos e pendentes de todas as gateways + avisos do gateway. */
export default function Financeiro() {
  const [days, setDays] = useState("30");
  const [tab, setTab] = useState("pedidos");
  const [f, setF] = useState({ gateway: "", status: "", offer: "" });
  const pq = usePayments(Number(days));
  const offers = useOffers().data ?? [];
  const gateways = useGateways().data ?? [];
  const events = usePaymentEvents().data ?? [];
  const list = useMemo(() => (pq.data ?? []).filter((p) =>
    (!f.gateway || p.gateway_id === f.gateway) && (!f.status || p.status === f.status) && (!f.offer || p.offer_id === f.offer)), [pq.data, f]);
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Financeiro" description="Cada PIX gerado nos robôs, de todas as gateways. As vendas pagas também entram no Financeiro geral do Superflow." />
      <PushCard />
      <RevenueBar />
      <SectionTabs label="Período" tab={days} go={setDays} tabs={PERIODS} />
      {pq.isLoading ? <Skeleton className="h-24 rounded-xl" /> : <Totals list={list} />}
      <SectionTabs label="Lista" tab={tab} go={setTab} tabs={[{ id: "pedidos", label: "Transações" }, { id: "avisos", label: "Avisos do gateway" }]} />
      {tab === "avisos" ? <Events list={events} /> : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <Select label="Todas as gateways" value={f.gateway} onChange={(v) => setF({ ...f, gateway: v })} options={gateways.map((g) => ({ value: g.id, label: g.name }))} />
            <Select label="Todos os status" value={f.status} onChange={(v) => setF({ ...f, status: v })} options={Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))} />
            <Select label="Todos os planos" value={f.offer} onChange={(v) => setF({ ...f, offer: v })} options={offers.map((o) => ({ value: o.id, label: o.name }))} />
          </div>
          {!list.length ? <EmptyState icon={QrCode} title="Nenhum PIX no período" description="Quando alguém escolher um plano no robô, o pedido aparece aqui." /> : (
            <div className="overflow-hidden rounded-xl border bg-card text-sm">
              {list.map((p) => <Row key={p.id} p={p} offer={offers.find((o) => o.id === p.offer_id)?.name} gateway={gateways.find((g) => g.id === p.gateway_id)?.name} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
