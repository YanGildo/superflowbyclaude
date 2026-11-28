import { useState } from "react";
import { BadgeCheck, CircleDollarSign, Percent, Play, QrCode, Receipt } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/common/PageHeader";
import { SectionTabs, Stat } from "@/components/personal/Bits";
import { RevenueBar } from "@/components/telegram/RevenueBar";
import { brl } from "@/hooks/useTelegram";
import { leadName, PERIODS, useActivity, useSummary, type Period } from "@/hooks/useTgPanel";
import type { TgEvent, TgSummary } from "@/integrations/supabase/types";

const WEEK = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function Week({ s }: { s?: TgSummary }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400_000);
    const key = d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    return { key, label: WEEK[new Date(`${key}T12:00:00`).getDay()], valor: Number(s?.por_dia.find((x) => x.dia === key)?.valor ?? 0) };
  });
  const max = Math.max(1, ...days.map((d) => d.valor));
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="mb-3 text-sm font-medium">Receita dos últimos 7 dias</p>
      <div className="flex h-36 items-end gap-2" role="img" aria-label={`Receita por dia: ${days.map((d) => `${d.label} ${brl(d.valor)}`).join(", ")}`}>
        {days.map((d) => (
          <div key={d.key} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-[10px] text-muted-foreground">{d.valor ? brl(d.valor).replace(",00", "") : ""}</span>
            <div className="w-full rounded-t-md bg-primary/80" style={{ height: `${Math.max(2, (d.valor / max) * 100)}px` }} />
            <span className="text-xs text-muted-foreground">{d.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const EVENT: Record<string, { label: string; tone: string }> = {
  start: { label: "Novo lead", tone: "text-primary" }, pix_gerado: { label: "PIX gerado", tone: "text-warning" },
  pix_pago: { label: "Venda aprovada", tone: "text-success" }, entregue: { label: "Acesso entregue", tone: "text-success" },
  vip_removido: { label: "Acesso vencido", tone: "text-muted-foreground" }, bloqueou: { label: "Bloqueou o robô", tone: "text-destructive" },
};
const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? "agora" : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
};

function Activity({ list }: { list: TgEvent[] }) {
  return (
    <div className="rounded-xl border bg-card">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <p className="text-sm font-medium">Atividade</p>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="size-2 animate-pulse rounded-full bg-success" />ao vivo</span>
      </div>
      {!list.length ? <p className="p-4 text-sm text-muted-foreground">Nada ainda. Quando alguém mandar /start no robô, aparece aqui.</p> : (
        <ul className="max-h-[420px] overflow-y-auto">
          {list.map((e) => (
            <li key={e.id} className="flex items-center gap-3 border-b px-4 py-2.5 text-sm last:border-0">
              <span className={`w-32 shrink-0 font-medium ${EVENT[e.type]?.tone ?? ""}`}>{EVENT[e.type]?.label ?? e.type}</span>
              <span className="min-w-0 flex-1 truncate">{leadName(e.bot_leads)}{e.amount ? ` · ${brl(e.amount)}` : ""}</span>
              <span className="shrink-0 text-xs text-muted-foreground" title={new Date(e.at).toLocaleString("pt-BR")}>{ago(e.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Dashboard do Telegram: vendas e conversão do período + atividade ao vivo. */
export default function Dashboard() {
  const [p, setP] = useState<Period>("hoje");
  const s = useSummary(p);
  const week = useSummary("7").data;
  const feed = useActivity().data ?? [];
  const d = s.data;
  const conv = d?.gerados ? Math.round((1000 * d.pagos) / d.gerados) / 10 : 0;
  const ticket = d?.pagos ? Number(d.pagos_valor) / d.pagos : 0;
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Dashboard" description="Quanto os robôs venderam e o que está acontecendo agora." />
      <RevenueBar />
      <SectionTabs label="Período" tab={p} go={(x) => setP(x as Period)} tabs={PERIODS} />
      {s.isLoading || !d ? <Skeleton className="h-28 rounded-xl" /> : (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Stat icon={CircleDollarSign} label="Vendas aprovadas" value={brl(Number(d.pagos_valor))} tone={d.pagos ? "good" : undefined} hint={`${conv}% dos PIX pagos`} />
          <Stat icon={Percent} label="Conversão" value={`${conv}%`} hint={`${d.pagos} pagos de ${d.gerados} PIX`} />
          <Stat icon={Play} label="Starts" value={d.starts} hint="pessoas que iniciaram o robô" />
          <Stat icon={Receipt} label="Ticket médio" value={brl(ticket)} />
          <Stat icon={BadgeCheck} label="PIX pagos" value={d.pagos} hint={`de ${d.gerados} gerados`} />
          <Stat icon={QrCode} label="PIX pendentes" value={d.pendentes} hint={brl(Number(d.pendentes_valor))} tone={d.pendentes ? "warn" : undefined} />
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Week s={week} />
        <Activity list={feed} />
      </div>
    </div>
  );
}
