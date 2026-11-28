import { Link } from "react-router-dom";
import { CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/common/PageHeader";
import { Pill } from "@/components/telegram/Bits";
import { RevenueBar } from "@/components/telegram/RevenueBar";
import { useBots, useGateways, useOfferGroups, useOffers, usePaymentEvents, useSecretStatus, useVipGroups } from "@/hooks/useTelegram";
import { useFlows } from "@/hooks/useTgPanel";
import { findIssues, type Severity } from "@/lib/tgIssues";

const SEV: Record<Severity, { label: string; tone: "bad" | "warn" | "muted" }> = {
  venda: { label: "Custando venda agora", tone: "bad" }, trafego: { label: "Perdendo tráfego", tone: "warn" }, aviso: { label: "Atenção", tone: "muted" },
};

/** Pendências: o que está travando as vendas agora. */
export default function Pendencias() {
  const bots = useBots(); const flows = useFlows(); const offers = useOffers(); const links = useOfferGroups();
  const groups = useVipGroups(); const gateways = useGateways(); const secrets = useSecretStatus(); const events = usePaymentEvents();
  const loading = [bots, flows, offers, links, groups, gateways, secrets].some((q) => q.isLoading);
  const issues = loading ? [] : findIssues({
    bots: bots.data ?? [], flows: flows.data ?? [], offers: offers.data ?? [], links: links.data ?? [], groups: groups.data ?? [],
    gateways: gateways.data ?? [], secrets: secrets.data, events: events.data ?? [],
  });
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Pendências" description="O que está travando suas vendas agora. Cada item some sozinho assim que for resolvido." />
      <RevenueBar />
      {loading ? <Skeleton className="h-40 rounded-xl" /> : !issues.length ? (
        <div className="flex items-center gap-3 rounded-xl border bg-card p-5">
          <CircleCheck className="size-6 text-success" />
          <div><p className="font-medium">Tudo certo</p><p className="text-sm text-muted-foreground">Nenhuma pendência travando vendas agora.</p></div>
        </div>
      ) : (
        <div className="space-y-3">
          {issues.map((i) => (
            <article key={i.id} className="rounded-xl border bg-card p-4">
              <Pill tone={SEV[i.severity].tone}>{SEV[i.severity].label}</Pill>
              <h2 className="mt-2 font-heading text-base font-semibold">{i.title}</h2>
              <p className="text-sm text-muted-foreground">{i.impact}</p>
              {!!i.items.length && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm">{i.items.map((x) => <li key={x}>{x}</li>)}</ul>}
              <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                <p className="max-w-2xl text-sm"><b>Como resolver:</b> {i.how}</p>
                <Button asChild size="sm"><Link to={i.to}>Resolver</Link></Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
