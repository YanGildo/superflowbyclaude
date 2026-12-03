import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { InlineForm } from "@/components/common/InlineForm";
import { Pill } from "@/components/telegram/Bits";
import { FlowEditor } from "@/components/telegram/flow/FlowEditor";
import { useCrmMutations } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";
import { brl, useBots, useOffers } from "@/hooks/useTelegram";
import { useFlowStats, useFlows } from "@/hooks/useTgPanel";
import type { TgBot, TgFlow, TgFlowStats } from "@/integrations/supabase/types";

const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);

function Stat({ label, value, tone = "" }: { label: string; value: string | number; tone?: string }) {
  return <div className="rounded-md bg-muted/50 p-2"><dt className="text-[11px] text-muted-foreground">{label}</dt><dd className={`font-heading tabular-nums ${tone}`}>{value}</dd></div>;
}

/** Cartão do fluxo na lista: robôs, planos e os números (leads, VIPs, receita, /start, conversão). */
const ZERO = { leads: 0, vips: 0, receita_total: 0, starts: 0, pagos: 0 };
const botNames = (bots: TgBot[]) => (bots.length ? bots.map((b) => (b.username ? `@${b.username}` : b.name)).join(", ") : "Nenhum robô usando");

function FlowCard({ flow, bots, plans, st: raw, open }: { flow: TgFlow; bots: TgBot[]; plans: number; st?: TgFlowStats; open: (tab: string) => void }) {
  const st = raw ?? ZERO;
  return (
    <article className="flex flex-col rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-heading text-base font-semibold">{flow.name}</h2>
        {!bots.length && <Pill tone="warn">Sem robô</Pill>}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{botNames(bots)} · {plans} {plans === 1 ? "plano" : "planos"}</p>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
        <Stat label="Leads" value={st.leads} />
        <Stat label="VIPs" value={st.vips} tone="text-warning" />
        <Stat label="Receita" value={brl(Number(st.receita_total)).replace(",00", "")} tone="text-success" />
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">{st.starts} /start · {pct(st.pagos, st.starts)}% compraram</p>
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" variant="outline" onClick={() => open("conversoes")}>Conversões</Button>
        <Button className="flex-1" onClick={() => open("boas-vindas")}>Editar fluxo</Button>
      </div>
    </article>
  );
}

/** Fluxos: o que o robô fala e vende. Lista + editor por seções. */
export default function Fluxos() {
  const fq = useFlows();
  const bots = useBots().data ?? [];
  const offers = useOffers().data ?? [];
  const stats = useFlowStats().data ?? {};
  const m = useCrmMutations("bot_flows");
  const scope = useScope();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const open = (fq.data ?? []).find((f) => f.id === params.get("f"));
  if (open) return (
    <FlowEditor flow={open} wsId={scope.wsId as string} tab={params.get("tab") ?? "boas-vindas"}
      setTab={(t) => setParams({ f: open.id, tab: t })} onBack={() => setParams({})} />
  );
  const list = fq.data ?? [];
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Fluxos" description="O que o robô fala e vende: boas-vindas, planos, mensagens do PIX e renovação. Um fluxo pode rodar em vários robôs."
        actions={!creating && <Button onClick={() => setCreating(true)}><Plus className="size-4" />Criar fluxo</Button>} />
      <InlineForm open={creating} onOpenChange={setCreating} title="Novo fluxo" className="mb-4" submitLabel="Criar e abrir"
        description="Dê um nome. Em seguida o editor abre para você ligar o robô e cadastrar os planos."
        fields={[{ key: "name", label: "Nome do fluxo", required: true, placeholder: "Acervo VIP" }]} initial={null} pending={m.save.isPending}
        onSubmit={async (v) => { const id = await m.save.mutateAsync({ ...v, settings: {}, business_id: scope.businessIdForNew }); setParams({ f: id, tab: "robos" }); }} />
      {fq.isLoading ? <Skeleton className="h-40 rounded-xl" /> : !list.length ? (
        !creating && <EmptyState icon={Workflow} title="Crie seu primeiro fluxo" description="Depois coloque um robô nele e cadastre os planos." action={<Button onClick={() => setCreating(true)}><Plus className="size-4" />Criar fluxo</Button>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((f) => <FlowCard key={f.id} flow={f} bots={bots.filter((b) => b.default_flow_id === f.id)} plans={offers.filter((o) => o.flow_id === f.id && (o.role ?? "plano") === "plano").length}
            st={stats[f.id]} open={(tab) => setParams({ f: f.id, tab })} />)}
        </div>
      )}
    </div>
  );
}
