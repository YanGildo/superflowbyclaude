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
import { brl, useBots, useOffers, usePayments } from "@/hooks/useTelegram";
import { useFlows } from "@/hooks/useTgPanel";

/** Fluxos: o que o robô fala e vende. Lista + editor por seções. */
export default function Fluxos() {
  const fq = useFlows();
  const bots = useBots().data ?? [];
  const offers = useOffers().data ?? [];
  const pays = usePayments(3650).data ?? [];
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
          {list.map((f) => {
            const fb = bots.filter((b) => b.default_flow_id === f.id);
            const ids = new Set(offers.filter((o) => o.flow_id === f.id).map((o) => o.id));
            const fp = pays.filter((p) => p.offer_id && ids.has(p.offer_id));
            const paid = fp.filter((p) => p.status === "pago");
            return (
              <article key={f.id} className="flex flex-col rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-heading text-base font-semibold">{f.name}</h2>
                  {!fb.length && <Pill tone="warn">Sem robô</Pill>}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{fb.length ? fb.map((b) => (b.username ? `@${b.username}` : b.name)).join(", ") : "Nenhum robô usando"} · {ids.size} {ids.size === 1 ? "plano" : "planos"}</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="rounded-md bg-muted/50 p-2"><dt className="text-[11px] text-muted-foreground">PIX</dt><dd className="font-heading">{fp.length}</dd></div>
                  <div className="rounded-md bg-muted/50 p-2"><dt className="text-[11px] text-muted-foreground">Conversão</dt><dd className="font-heading">{fp.length ? Math.round((100 * paid.length) / fp.length) : 0}%</dd></div>
                  <div className="rounded-md bg-muted/50 p-2"><dt className="text-[11px] text-muted-foreground">Receita</dt><dd className="font-heading">{brl(paid.reduce((s, p) => s + Number(p.amount), 0)).replace(",00", "")}</dd></div>
                </dl>
                <Button className="mt-3" variant="outline" onClick={() => setParams({ f: f.id, tab: "boas-vindas" })}>Editar fluxo</Button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
