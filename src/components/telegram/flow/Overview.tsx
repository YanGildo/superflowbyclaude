import { useState } from "react";
import { BarChart3, Crown, DollarSign, Eye, Rocket, Trophy, Users, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { brl, useOffers  } from "@/hooks/useTelegram";
import { PERIODS, sinceOf, useFlowStats, useOfferClicks, type Period } from "@/hooks/useTgPanel";
import type { TgFlow, TgFlowStats, TgStageStats } from "@/integrations/supabase/types";

const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
const money = (n: number) => brl(Number(n ?? 0));

function Tile({ icon: I, label, value, tone }: { icon: typeof Users; label: string; value: string | number; tone?: string }) {
  return (
    <div className="rounded-lg border bg-background/60 p-3 text-center">
      <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-muted-foreground"><I className="size-3.5" />{label}</p>
      <p className={cn("mt-1 font-heading text-xl font-semibold tabular-nums", tone)}>{value}</p>
    </div>
  );
}

/** Leads, VIPs e receita do fluxo (topo da seção Robôs). */
export function FlowSummary({ flow }: { flow: TgFlow }) {
  const st = useFlowStats().data?.[flow.id];
  return (
    <section className="rounded-xl border bg-card p-4" aria-label="Resumo do fluxo">
      <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold"><BarChart3 className="size-4 text-primary" />Resumo do fluxo</h3>
      <div className="grid grid-cols-3 gap-2">
        <Tile icon={Users} label="Leads" value={st?.leads ?? 0} />
        <Tile icon={Crown} label="VIPs ativos" value={st?.vips ?? 0} tone="text-warning" />
        <Tile icon={DollarSign} label="Receita" value={money(st?.receita_total ?? 0)} tone="text-success" />
      </div>
    </section>
  );
}

/** Faixa no topo de cada etapa de venda: PIX gerados · pagos · conversão · receita (desde o começo). */
export function StageStrip({ flow, stage }: { flow: TgFlow; stage: string }) {
  const s: TgStageStats | undefined = useFlowStats().data?.[flow.id]?.por_etapa?.[stage];
  if (!s?.gerados) return <p className="mb-3 rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">Ainda sem PIX gerado nesta etapa.</p>;
  return (
    <p className="mb-3 flex flex-wrap items-center gap-x-2 rounded-lg border bg-card px-3 py-2 text-sm">
      <BarChart3 className="size-4 text-primary" aria-hidden />
      <b>{s.gerados}</b> PIX gerados · <b className="text-success">{s.pagos}</b> pagos · <b className="text-primary">{pct(s.pagos, s.gerados)}%</b> conversão · <b className="text-success">{money(s.receita)}</b>
    </p>
  );
}

const STAGES: { id: string; label: string; tab: string; icon: typeof Zap }[] = [
  { id: "inicial", label: "Boas-vindas", tab: "boas-vindas", icon: Zap },
  { id: "upsell", label: "Upsell", tab: "upsell", icon: Rocket },
  { id: "downsell", label: "Downsell", tab: "downsell", icon: Rocket },
  { id: "pack", label: "Packs", tab: "packs", icon: Rocket },
  { id: "renovacao", label: "Renovação", tab: "assinatura", icon: Rocket },
  { id: "remarketing", label: "Remarketing", tab: "conversoes", icon: Rocket },
];

function StageCard({ label, s, onOpen }: { label: string; s: TgStageStats; onOpen?: () => void }) {
  const c = pct(s.pagos, s.gerados);
  return (
    <article className="rounded-xl border bg-card p-4">
      <div className="mb-3 flex items-center justify-between"><h4 className="font-heading font-semibold">{label}</h4>{onOpen && <button type="button" onClick={onOpen} className="text-xs text-primary hover:underline">Ver seção</button>}</div>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <div><dt className="text-[11px] text-muted-foreground">Gerados</dt><dd className="font-heading text-lg">{s.gerados}</dd></div>
        <div><dt className="text-[11px] text-muted-foreground">Pagos</dt><dd className="font-heading text-lg text-success">{s.pagos}</dd></div>
        <div><dt className="text-[11px] text-muted-foreground">Receita</dt><dd className="font-heading text-lg text-success">{money(s.receita)}</dd></div>
      </dl>
      <div className="mt-3 flex items-center justify-between text-xs"><span className="text-muted-foreground">Conversão</span><b className="text-primary">{c}%</b></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, c)}%` }} /></div>
    </article>
  );
}

function bestOf(st: TgFlowStats) {
  let best: { label: string; tab: string; s: TgStageStats } | null = null;
  for (const x of STAGES) {
    const s = st.por_etapa?.[x.id];
    if (s?.pagos && (!best || Number(s.receita) > Number(best.s.receita))) best = { label: x.label, tab: x.tab, s };
  }
  return best;
}

function Best({ st, go }: { st: TgFlowStats; go: (t: string) => void }) {
  const best = bestOf(st);
  if (!best) return null;
  return (
    <section className="flex flex-wrap items-center gap-3 rounded-xl border border-success/40 bg-success/5 p-4">
      <Trophy className="size-5 text-success" aria-hidden />
      <div className="flex-1"><p className="text-[11px] font-medium text-success">Mais vendido</p><p className="font-heading font-semibold">{best.label}</p>
        <p className="text-xs text-muted-foreground">{best.s.pagos} vendas · {money(best.s.receita)} · {pct(best.s.pagos, best.s.gerados)}% conversão</p></div>
      <button type="button" onClick={() => go(best.tab)} className="inline-flex items-center gap-1 text-sm text-primary hover:underline"><Eye className="size-4" />Ir para a seção</button>
    </section>
  );
}

const EMPTY: TgFlowStats = { leads: 0, vips: 0, receita_total: 0, starts: 0, gerados: 0, pagos: 0, receita: 0, por_etapa: {}, por_plano: {}, bump: { pedidos: 0, aceitos: 0, pagos: 0 } };

function PeriodTabs({ p, setP }: { p: Period; setP: (p: Period) => void }) {
  return (
    <div className="flex flex-wrap gap-1" role="tablist" aria-label="Período">
      {PERIODS.filter((x) => x.id !== "ontem").map((x) => (
        <button key={x.id} type="button" role="tab" aria-selected={p === x.id} onClick={() => setP(x.id)}
          className={cn("rounded-full border px-3 py-1 text-sm", p === x.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>{x.label}</button>
      ))}
    </div>
  );
}

function Totals({ st }: { st: TgFlowStats }) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold"><BarChart3 className="size-4 text-primary" />Resumo geral</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Tile icon={Users} label="/start" value={st.starts} />
        <Tile icon={Zap} label="PIX gerados" value={st.gerados} />
        <Tile icon={DollarSign} label="Pagos" value={st.pagos} tone="text-success" />
        <Tile icon={DollarSign} label="Receita" value={money(st.receita)} tone="text-success" />
        <Tile icon={BarChart3} label="Conversão" value={`${pct(st.pagos, st.starts)}%`} tone="text-primary" />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{pct(st.gerados, st.starts)}% de quem deu /start gerou PIX · {pct(st.pagos, st.starts)}% pagou</p>
    </section>
  );
}

function BumpCard({ bump, go }: { bump: TgFlowStats["bump"]; go: (t: string) => void }) {
  if (!bump?.pedidos) return null;
  return (
    <article className="rounded-xl border bg-card p-4">
      <div className="mb-3 flex items-center justify-between"><h4 className="font-heading font-semibold">Order bump</h4><button type="button" onClick={() => go("bump")} className="text-xs text-primary hover:underline">Ver seção</button></div>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <div><dt className="text-[11px] text-muted-foreground">Pedidos</dt><dd className="font-heading text-lg">{bump.pedidos}</dd></div>
        <div><dt className="text-[11px] text-muted-foreground">Aceitos</dt><dd className="font-heading text-lg">{bump.aceitos}</dd></div>
        <div><dt className="text-[11px] text-muted-foreground">Pagos</dt><dd className="font-heading text-lg text-success">{bump.pagos}</dd></div>
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">Aceitação: <b className="text-primary">{pct(bump.aceitos, bump.pedidos)}%</b></p>
    </article>
  );
}

/** Por plano: quantos tocaram no botão, quantos compraram e quanto rendeu. */
function PlanFunnel({ flow, st, since }: { flow: TgFlow; st: TgFlowStats; since?: string }) {
  const clicks = useOfferClicks(since).data ?? {};
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flow.id);
  const rows = offers.map((o) => ({ o, c: clicks[o.id] ?? 0, v: st.por_plano?.[o.id] })).filter((r) => r.c || r.v?.vendas);
  if (!rows.length) return null;
  return (
    <section className="rounded-xl border bg-card p-4">
      <h3 className="mb-1 font-heading text-base font-semibold">Por plano</h3>
      <p className="mb-3 text-xs text-muted-foreground">Toques no botão do plano (mesmo sem gerar PIX) e vendas pagas. Os toques começaram a ser contados em 03/12/2026.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-[11px] text-muted-foreground"><tr><th className="py-1 font-medium">Plano</th><th className="font-medium">Toques</th><th className="font-medium">Vendas</th><th className="font-medium">Toque → venda</th><th className="text-right font-medium">Receita</th></tr></thead>
          <tbody className="divide-y">
            {rows.map(({ o, c, v }) => (
              <tr key={o.id}><td className="py-1.5">{o.name}</td><td className="tabular-nums">{c}</td><td className="tabular-nums text-success">{v?.vendas ?? 0}</td>
                <td className="tabular-nums text-primary">{c ? `${pct(v?.vendas ?? 0, c)}%` : "—"}</td><td className="text-right tabular-nums text-success">{money(v?.receita ?? 0)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Conversões do fluxo por período: resumo, mais vendido e um cartão por etapa. */
export function ConversionsSection({ flow, go }: { flow: TgFlow; go: (t: string) => void }) {
  const [p, setP] = useState<Period>("tudo");
  const since = p === "tudo" ? undefined : sinceOf(p).toISOString();
  const st = useFlowStats(since).data?.[flow.id] ?? EMPTY;
  const stages = STAGES.filter((x) => st.por_etapa?.[x.id]);
  return (
    <div className="space-y-4">
      <PeriodTabs p={p} setP={setP} />
      <Totals st={st} />
      <Best st={st} go={go} />
      <PlanFunnel flow={flow} st={st} since={since} />
      <div className="grid gap-3 sm:grid-cols-2">
        {stages.map((x) => <StageCard key={x.id} label={x.label} s={st.por_etapa[x.id]} onOpen={x.tab !== "conversoes" ? () => go(x.tab) : undefined} />)}
        <BumpCard bump={st.bump} go={go} />
      </div>
      {!st.gerados && <p className="text-sm text-muted-foreground">Nenhum PIX gerado neste período.</p>}
    </div>
  );
}
