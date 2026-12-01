import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Pill } from "@/components/telegram/Bits";
import { OfferForm, type OfferInput } from "@/components/telegram/OfferForm";
import { useCrmMutations } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";
import { accessLabel, brl, saveOfferGroups, useBots, useGateways, useOfferGroups, useOffers, usePayments, useVipGroups } from "@/hooks/useTelegram";
import type { TgFlow, TgOffer } from "@/integrations/supabase/types";
import { Card } from "./Fields";

/** Robôs que usam este fluxo (um robô usa um fluxo; um fluxo pode ter vários robôs). */
export function BotsSection({ flow }: { flow: TgFlow }) {
  const bots = useBots().data ?? [];
  const m = useCrmMutations("bots");
  return (
    <Card title="Robôs" description="Com vários robôs no mesmo fluxo, cada um recebe seus próprios leads e todos seguem as mesmas mensagens e planos.">
      {!bots.length && <p className="text-sm text-muted-foreground">Nenhum robô cadastrado. Crie em Meus robôs.</p>}
      {bots.map((b) => {
        const here = b.default_flow_id === flow.id;
        return (
          <label key={b.id} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
            <Switch checked={here} onCheckedChange={(c) => m.patch.mutate({ id: b.id, values: { default_flow_id: c ? flow.id : null } })} aria-label={`Usar ${b.name} neste fluxo`} />
            <span className="flex-1">{b.name}{b.username ? <span className="text-muted-foreground"> · @{b.username}</span> : null}</span>
            {!here && b.default_flow_id && <span className="text-xs text-muted-foreground">em outro fluxo</span>}
          </label>
        );
      })}
    </Card>
  );
}

const ROLE_TEXT: Record<TgOffer["role"], { title: string; description: string; add: string }> = {
  plano: { title: "Planos", description: "Cada plano vira um botão no /start. Depois do PIX confirmado, a pessoa recebe um convite de uso único para cada grupo/canal do plano.", add: "Adicionar plano" },
  pack: { title: "Packs avulsos", description: "Conteúdos vendidos à parte. Aparece o botão \"📦 Packs avulsos\" no /start. Entrega: o conteúdo escrito no pack e/ou grupos.", add: "Adicionar pack" },
  upsell: { title: "Produtos de upsell", description: "", add: "Criar produto" },
  bump: { title: "Produtos de order bump", description: "", add: "Criar produto" },
};

const useFlowOffers = (flowId: string, role: TgOffer["role"]) => (useOffers().data ?? []).filter((o) => o.flow_id === flowId && (o.role ?? "plano") === role);

const withOwner = (row: Record<string, unknown>, editing: TgOffer | null, business: string | null | undefined) =>
  (editing ? { id: editing.id, ...row } : { ...row, business_id: business });

function PlanRow({ o, role, groups: gs, onEdit }: { o: TgOffer; role: TgOffer["role"]; groups: string[]; onEdit: () => void }) {
  const noDelivery = !gs.length && !(role === "pack" && o.delivery?.text);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{o.name} <span className="ml-1 font-heading">{brl(o.price)}</span></p>
        <p className="text-xs text-muted-foreground">{accessLabel(o.access_days)} · {gs.length ? `${gs.length > 1 ? "combo: " : ""}${gs.join(" + ")}` : o.delivery?.text ? "entrega por mensagem" : "nenhum grupo escolhido"}</p>
      </div>
      {noDelivery && <Pill tone="warn">Sem entrega</Pill>}
      <Pill tone={o.active ? "good" : "muted"}>{o.active ? "À venda" : "Pausado"}</Pill>
      <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`Editar ${o.name}`}><Pencil className="size-4" /></Button>
    </div>
  );
}

/** Produtos do fluxo (planos ou packs): preço, prazo e o que liberam. */
export function PlansSection({ flow, role = "plano" }: { flow: TgFlow; role?: TgOffer["role"] }) {
  const offers = useFlowOffers(flow.id, role);
  const gateways = useGateways().data ?? [];
  const groups = useVipGroups().data ?? [];
  const links = useOfferGroups().data ?? [];
  const m = useCrmMutations("offers");
  const scope = useScope();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<TgOffer | null | "new">(null);
  const editing = edit === "new" ? null : edit;
  const groupsOf = (id?: string) => (id ? links.filter((l) => l.offer_id === id).map((l) => l.vip_group_id) : []);
  const save = async ({ row, groups: ids }: OfferInput) => {
    const id = await m.save.mutateAsync(withOwner(row, editing, flow.business_id ?? scope.businessIdForNew));
    await saveOfferGroups(scope.wsId as string, id, ids).catch((e: Error) => toast.error(`Grupos não salvos: ${e.message}`));
    await qc.invalidateQueries({ queryKey: ["crm", "offer_vip_groups"] });
  };
  const remove = editing ? () => m.remove.mutate(editing.id) : undefined;
  const form = (
    <OfferForm key={editing?.id ?? "new"} open={edit !== null} onOpenChange={(o) => !o && setEdit(null)} offer={editing} groupIds={groupsOf(editing?.id)}
      flowId={flow.id} role={role} gateways={gateways} groups={groups} onSave={save} pending={m.save.isPending} onDelete={remove} />
  );
  const titles = (id: string) => groupsOf(id).map((g) => groups.find((x) => x.id === g)?.title).filter(Boolean) as string[];
  return (
    <Card title={ROLE_TEXT[role].title} description={ROLE_TEXT[role].description}>
      {offers.map((o) => (editing?.id === o.id ? <div key={o.id}>{form}</div>
        : <PlanRow key={o.id} o={o} role={role} groups={titles(o.id)} onEdit={() => setEdit(o)} />))}
      {edit === "new" && form}
      {edit === null && <Button type="button" size="sm" variant="outline" onClick={() => setEdit("new")}><Plus className="size-4" />{ROLE_TEXT[role].add}</Button>}
    </Card>
  );
}

const KIND: Record<string, string> = { inicial: "Boas-vindas", renovacao: "Renovação", upsell: "Upsell", downsell: "Downsell", pack: "Packs", remarketing: "Remarketing" };

/** Conversão de cada etapa do fluxo (PIX gerados → pagos). */
export function ConversionsSection({ flow }: { flow: TgFlow }) {
  const ids = new Set((useOffers().data ?? []).filter((o) => o.flow_id === flow.id).map((o) => o.id));
  const pays = (usePayments(3650).data ?? []).filter((p) => p.offer_id && ids.has(p.offer_id));
  const kinds = [...new Set(pays.map((p) => p.kind ?? "inicial"))];
  return (
    <Card title="Conversões" description="Por etapa do fluxo, desde o começo.">
      {!kinds.length ? <p className="text-sm text-muted-foreground">Nenhum PIX gerado neste fluxo ainda.</p> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {kinds.map((k) => {
            const l = pays.filter((p) => (p.kind ?? "inicial") === k);
            const paid = l.filter((p) => p.status === "pago");
            return (
              <div key={k} className="rounded-lg border p-3">
                <p className="font-medium">{KIND[k] ?? k}</p>
                <p className="text-sm text-muted-foreground">{l.length} gerados · {paid.length} pagos · {brl(paid.reduce((s, p) => s + Number(p.amount), 0))}</p>
                <p className="font-heading text-lg">{l.length ? Math.round((1000 * paid.length) / l.length) / 10 : 0}%</p>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
