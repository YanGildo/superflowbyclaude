import { useState } from "react";
import { Pencil, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmojiInput } from "@/components/common/Emoji";
import { Label } from "@/components/ui/label";
import { OfferForm } from "@/components/telegram/OfferForm";
import { OfferTag } from "@/components/telegram/OfferTag";
import { brl, useGateways, useOfferGroups, useOffers, useVipGroups } from "@/hooks/useTelegram";
import { useSaveOffer } from "@/hooks/useTgOffers";
import type { TgFlow, TgOffer } from "@/integrations/supabase/types";
import type { TgBoardButton, TgBoardData } from "@/lib/tgBoard";

const BUTTON_COLORS = [{ id: "", label: "Normal" }, { id: "primary", label: "Azul" }, { id: "success", label: "Verde" }, { id: "danger", label: "Vermelho" }];

/** Formulário de plano/produto aberto ali mesmo no painel (sem sair do quadro). */
function OfferEditBox({ flow, role, offer, onDone }: { flow: TgFlow; role: TgOffer["role"]; offer: TgOffer | null; onDone: (id?: string) => void }) {
  const gateways = useGateways().data ?? [];
  const groups = useVipGroups().data ?? [];
  const links = useOfferGroups().data ?? [];
  const s = useSaveOffer(flow);
  const groupIds = offer ? links.filter((l) => l.offer_id === offer.id).map((l) => l.vip_group_id) : [];
  return (
    <OfferForm open onOpenChange={(o) => !o && onDone()} offer={offer} groupIds={groupIds} flowId={flow.id} role={role} gateways={gateways} groups={groups} pending={s.pending}
      onSave={async (v) => onDone(await s.save(offer, v))} />
  );
}

const priceOf = (o: TgOffer, pct: number) => (pct ? Math.max(0.01, Math.round(Number(o.price) * (100 - pct)) / 100) : Number(o.price));

/** Grupos/canais que cada plano libera (o "integrável"), para saber de bater o olho. */
function useGroupNames() {
  const groups = useVipGroups().data ?? [];
  const links = useOfferGroups().data ?? [];
  return (offerId: string) => links.filter((l) => l.offer_id === offerId).map((l) => groups.find((g) => g.id === l.vip_group_id)?.title).filter(Boolean).join(" + ");
}

function PlanLine({ o, data, set, onEdit, groups }: { o: TgOffer; data: TgBoardData; set: (p: Partial<TgBoardData>) => void; onEdit: () => void; groups: string }) {
  const ids = data.offer_ids ?? [];
  const btn = data.plan_buttons?.[o.id] ?? {};
  const setBtn = (b: { text?: string; color?: TgBoardButton["color"] }) => set({ plan_buttons: { ...(data.plan_buttons ?? {}), [o.id]: { ...btn, ...b } } });
  return (
    <div className="rounded-md border p-2">
      <div className="flex items-center gap-2 text-sm">
        <OfferTag tag={o.tag} />
        <span className="min-w-0 flex-1 truncate">{o.name}</span>
        <span className="text-xs text-muted-foreground">{brl(priceOf(o, Number(data.discount ?? 0)))}{o.access_days ? ` · ${o.access_days}d` : " · vitalício"}</span>
        <Button type="button" size="icon" variant="ghost" className="size-7" aria-label={`Editar ${o.name}`} onClick={onEdit}><Pencil className="size-3.5" /></Button>
        <Button type="button" size="icon" variant="ghost" className="size-7" aria-label={`Tirar ${o.name} deste bloco`} title="Tirar deste bloco (o plano continua existindo)" onClick={() => set({ offer_ids: ids.filter((x) => x !== o.id) })}><X className="size-3.5" /></Button>
      </div>
      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">Libera: {groups || <span className="text-warning">nenhum grupo escolhido</span>}</p>
      <div className="mt-1.5 flex gap-1.5">
        <EmojiInput value={btn.text ?? ""} onValue={(v) => setBtn({ text: v || undefined })} placeholder={`Botão: ${o.name} · ${brl(priceOf(o, Number(data.discount ?? 0)))}`} aria-label={`Texto do botão de ${o.name}`} className="flex-1 text-xs" />
        <select value={btn.color ?? ""} onChange={(e) => setBtn({ color: (e.target.value || undefined) as TgBoardButton["color"] })} aria-label={`Cor do botão de ${o.name}`} className="h-8 rounded-md border bg-background px-1 text-xs">
          {BUTTON_COLORS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </div>
    </div>
  );
}

/** Rótulo de um plano na lista de escolher: [etiqueta] nome · preço · o que libera. */
const optionLabel = (o: TgOffer, groups: string) => `${o.tag ? `[${o.tag}] ` : ""}${o.name} · ${brl(Number(o.price))}${groups ? ` · ${groups}` : ""}`;

/** Planos do bloco: só os que estão neste bloco; dá para adicionar um plano que já existe ou criar um novo ali mesmo. */
export function PlansPicker({ flow, data, set }: { flow: TgFlow; data: TgBoardData; set: (p: Partial<TgBoardData>) => void }) {
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flow.id && ["plano", "pack"].includes(o.role ?? "plano"));
  const groupsOf = useGroupNames();
  const [edit, setEdit] = useState<TgOffer | "new" | null>(null);
  const ids = data.offer_ids ?? [];
  const inBlock = ids.map((id) => offers.find((o) => o.id === id)).filter(Boolean) as TgOffer[];
  const others = offers.filter((o) => !ids.includes(o.id));
  const done = (id?: string) => { if (id && edit === "new") set({ offer_ids: [...ids, id] }); setEdit(null); };
  return (
    <div className="space-y-1.5">
      <Label>Planos deste bloco (cada um vira um botão com sua própria seta)</Label>
      {inBlock.map((o) => (edit !== "new" && edit?.id === o.id
        ? <OfferEditBox key={o.id} flow={flow} role={o.role ?? "plano"} offer={o} onDone={done} />
        : <PlanLine key={o.id} o={o} data={data} set={set} onEdit={() => setEdit(o)} groups={groupsOf(o.id)} />))}
      {!inBlock.length && edit !== "new" && <p className="text-xs text-muted-foreground">Nenhum plano neste bloco. Crie um novo ou adicione um que já existe.</p>}
      {edit === "new" ? <OfferEditBox flow={flow} role="plano" offer={null} onDone={done} /> : (
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="outline" onClick={() => setEdit("new")}><Plus className="size-4" />Novo plano</Button>
          {others.length > 0 && (
            <select aria-label="Adicionar plano que já existe" value="" onChange={(e) => e.target.value && set({ offer_ids: [...ids, e.target.value] })} className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs">
              <option value="">+ Adicionar plano que já existe…</option>
              {others.map((o) => <option key={o.id} value={o.id}>{optionLabel(o, groupsOf(o.id))}</option>)}
            </select>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">Tirar o plano daqui (X) não apaga o plano: ele continua nos outros blocos. A etiqueta (ex.: VIP2) é só para você e não aparece no Telegram.</p>
    </div>
  );
}

/** Produto do order bump/upsell: escolher ou criar ali mesmo. */
export function OfferPicker({ flow, role, data, set }: { flow: TgFlow; role: "bump" | "upsell"; data: TgBoardData; set: (p: Partial<TgBoardData>) => void }) {
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flow.id);
  const [edit, setEdit] = useState<TgOffer | "new" | null>(null);
  const current = offers.find((o) => o.id === data.offer_id) ?? null;
  if (edit) return <OfferEditBox flow={flow} role={edit === "new" ? role : edit.role} offer={edit === "new" ? null : edit} onDone={(id) => { if (id) set({ offer_id: id }); setEdit(null); }} />;
  return (
    <div className="space-y-1">
      <Label htmlFor="bd-offer">Produto oferecido</Label>
      <select id="bd-offer" value={data.offer_id ?? ""} onChange={(e) => set({ offer_id: e.target.value || undefined })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
        <option value="">Escolha…</option>
        {offers.map((o) => <option key={o.id} value={o.id}>{o.tag ? `[${o.tag}] ` : ""}{o.name} · {brl(Number(o.price))}</option>)}
      </select>
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setEdit("new")}><Plus className="size-4" />Novo produto</Button>
        {current && <Button type="button" size="sm" variant="ghost" onClick={() => setEdit(current)}><Pencil className="size-4" />Editar {current.name}</Button>}
      </div>
    </div>
  );
}
