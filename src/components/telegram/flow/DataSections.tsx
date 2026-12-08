import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/telegram/Bits";
import { OfferForm, type OfferInput } from "@/components/telegram/OfferForm";
import { OfferTag } from "@/components/telegram/OfferTag";
import { useCrmMutations } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";
import { useFlowStats } from "@/hooks/useTgPanel";
import { accessLabel, brl, saveOfferGroups, useBots, useGateways, useOfferGroups, useOffers, useVipGroups } from "@/hooks/useTelegram";
import type { TgFlow, TgOffer } from "@/integrations/supabase/types";
import { Card } from "./Fields";

/** Robôs vinculados ao fluxo (um robô usa um fluxo; um fluxo pode ter vários robôs). */
export function BotsSection({ flow }: { flow: TgFlow }) {
  const bots = useBots().data ?? [];
  const m = useCrmMutations("bots");
  const [adding, setAdding] = useState(false);
  const linked = bots.filter((b) => b.default_flow_id === flow.id);
  const others = bots.filter((b) => b.default_flow_id !== flow.id);
  const link = (id: string, on: boolean) => m.patch.mutate({ id, values: { default_flow_id: on ? flow.id : null } });
  return (
    <Card title="Bots vinculados" description="Múltiplos bots: distribua o atendimento entre eles. Cada robô recebe os próprios leads e todos seguem o mesmo fluxo (mensagens, quadro e planos).">
      {!linked.length && <p className="text-sm text-muted-foreground">Nenhum robô neste fluxo ainda.</p>}
      {linked.map((b) => (
        <div key={b.id} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
          <span className="flex-1">{b.name}{b.username ? <span className="text-muted-foreground"> · @{b.username}</span> : null}</span>
          <Pill tone={b.mode === "ativo" ? "good" : "muted"}>{b.mode === "ativo" ? "Vendendo" : "Só registro"}</Pill>
          <Button type="button" size="sm" variant="ghost" onClick={() => link(b.id, false)}>Desvincular</Button>
        </div>
      ))}
      {adding ? (
        <div className="space-y-1 rounded-md border border-dashed p-2">
          {!others.length && <p className="text-xs text-muted-foreground">Todos os seus robôs já estão neste fluxo. Crie outro em Meus robôs.</p>}
          {others.map((b) => (
            <button key={b.id} type="button" onClick={() => { link(b.id, true); setAdding(false); }} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent">
              <Plus className="size-4" />{b.name}{b.username ? <span className="text-muted-foreground">@{b.username}</span> : null}
              {b.default_flow_id && <span className="ml-auto text-xs text-muted-foreground">sai do outro fluxo</span>}
            </button>
          ))}
          <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancelar</Button>
        </div>
      ) : <Button type="button" size="sm" variant="outline" onClick={() => setAdding(true)}><Plus className="size-4" />Adicionar robô</Button>}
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

function Sold({ s }: { s?: { vendas: number; receita: number } }) {
  if (!s?.vendas) return null;
  return <span className="text-xs text-muted-foreground"><b className="text-success">{s.vendas}</b> vendas · <b className="text-success">{brl(Number(s.receita))}</b></span>;
}

const useSold = (flowId: string) => useFlowStats().data?.[flowId]?.por_plano ?? {};

function PlanRow({ o, role, groups: gs, sold, onEdit }: { o: TgOffer; role: TgOffer["role"]; groups: string[]; sold?: { vendas: number; receita: number }; onEdit: () => void }) {
  const noDelivery = !gs.length && !(role === "pack" && o.delivery?.text);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1.5 font-medium"><OfferTag tag={o.tag} />{o.name} <span className="font-heading">{brl(o.price)}</span></p>
        <p className="text-xs text-muted-foreground">{accessLabel(o.access_days)} · {gs.length ? `${gs.length > 1 ? "combo: " : ""}${gs.join(" + ")}` : o.delivery?.text ? "entrega por mensagem" : "nenhum grupo escolhido"}</p>
      </div>
      <Sold s={sold} />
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
  const sold = useSold(flow.id);
  const titles = (id: string) => groupsOf(id).map((g) => groups.find((x) => x.id === g)?.title).filter(Boolean) as string[];
  return (
    <Card title={ROLE_TEXT[role].title} description={ROLE_TEXT[role].description}>
      {offers.map((o) => (editing?.id === o.id ? <div key={o.id}>{form}</div>
        : <PlanRow key={o.id} o={o} role={role} groups={titles(o.id)} sold={sold[o.id]} onEdit={() => setEdit(o)} />))}
      {edit === "new" && form}
      {edit === null && <Button type="button" size="sm" variant="outline" onClick={() => setEdit("new")}><Plus className="size-4" />{ROLE_TEXT[role].add}</Button>}
    </Card>
  );
}
