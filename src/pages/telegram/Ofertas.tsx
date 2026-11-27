import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Tag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { Pill } from "@/components/telegram/Bits";
import { OfferDialog, type OfferInput } from "@/components/telegram/OfferDialog";
import { useCrmMutations } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";
import { accessLabel, brl, saveOfferGroups, useBots, useGateways, useOfferGroups, useOffers, useVipGroups } from "@/hooks/useTelegram";
import type { TgOffer } from "@/integrations/supabase/types";

/** Ofertas vendidas no bot: preço, prazo e grupos/canais liberados. */
export default function Ofertas() {
  const oq = useOffers();
  const bots = useBots().data ?? [];
  const gateways = useGateways().data ?? [];
  const groups = useVipGroups().data ?? [];
  const links = useOfferGroups().data ?? [];
  const m = useCrmMutations("offers");
  const scope = useScope();
  const qc = useQueryClient();
  const [edit, setEdit] = useState<TgOffer | null | "new">(null);
  const editing = edit === "new" ? null : edit;
  const groupsOf = (id: string) => links.filter((l) => l.offer_id === id).map((l) => l.vip_group_id);
  const save = async ({ row, groups: ids }: OfferInput) => {
    const id = await m.save.mutateAsync(editing ? { id: editing.id, ...row } : { ...row, business_id: scope.businessIdForNew });
    try { await saveOfferGroups(scope.wsId as string, id, ids); } catch (e) { toast.error(`Grupos não salvos: ${(e as Error).message}`); }
    await qc.invalidateQueries({ queryKey: ["crm", "offer_vip_groups"] });
  };
  const list = oq.data ?? [];
  return (
    <div>
      <PageHeader eyebrow="Vendas Telegram" title="Ofertas"
        description="Cada oferta vira um botão no /start do robô. Depois do PIX confirmado, a pessoa recebe um convite de uso único para cada grupo/canal da oferta."
        actions={<Button onClick={() => setEdit("new")} disabled={!bots.length}><Plus className="size-4" />Nova oferta</Button>} />
      {!bots.length && <p className="mb-4 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm">Cadastre um robô primeiro (menu Robôs).</p>}
      {oq.isLoading ? <Skeleton className="h-40 rounded-xl" /> : !list.length ? (
        <EmptyState icon={Tag} title="Nenhuma oferta" description="Ex.: VIP 30 dias por R$ 29,90, liberando o grupo e o canal." />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          {list.map((o) => {
            const gs = groupsOf(o.id).map((id) => groups.find((g) => g.id === id)?.title).filter(Boolean);
            const bot = bots.find((b) => b.id === o.bot_id);
            return (
              <div key={o.id} className="flex flex-wrap items-center gap-3 border-b px-4 py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{o.name} <span className="ml-1 font-heading">{brl(o.price)}</span></p>
                  <p className="text-xs text-muted-foreground">
                    {accessLabel(o.access_days)} · {bot ? `@${bot.username ?? bot.name}` : "sem robô"} · {gs.length ? gs.join(", ") : "nenhum grupo escolhido"}
                  </p>
                </div>
                {!gs.length && <Pill tone="warn">Sem grupo</Pill>}
                <Pill tone={o.active ? "good" : "muted"}>{o.active ? "À venda" : "Pausada"}</Pill>
                <Button size="sm" variant="ghost" onClick={() => setEdit(o)} aria-label={`Editar ${o.name}`}><Pencil className="size-4" /></Button>
              </div>
            );
          })}
        </div>
      )}
      <OfferDialog open={edit !== null} onOpenChange={(o) => !o && setEdit(null)} offer={editing} groupIds={editing ? groupsOf(editing.id) : []}
        bots={bots} gateways={gateways} groups={groups} onSave={save} pending={m.save.isPending}
        onDelete={editing ? () => m.remove.mutate(editing.id) : undefined} />
    </div>
  );
}
