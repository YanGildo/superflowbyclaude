import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmojiInput } from "@/components/common/Emoji";
import { Label } from "@/components/ui/label";
import { OfferForm } from "@/components/telegram/OfferForm";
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

function PlanLine({ o, on, data, set, onEdit }: { o: TgOffer; on: boolean; data: TgBoardData; set: (p: Partial<TgBoardData>) => void; onEdit: () => void }) {
  const ids = data.offer_ids ?? [];
  const btn = data.plan_buttons?.[o.id] ?? {};
  const setBtn = (b: { text?: string; color?: TgBoardButton["color"] }) => set({ plan_buttons: { ...(data.plan_buttons ?? {}), [o.id]: { ...btn, ...b } } });
  return (
    <div className="rounded-md border p-2">
      <div className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={on} onChange={() => set({ offer_ids: on ? ids.filter((x) => x !== o.id) : [...ids, o.id] })} className="size-4 accent-primary" aria-label={`Mostrar ${o.name}`} />
        <span className="min-w-0 flex-1 truncate">{o.name}</span>
        <span className="text-xs text-muted-foreground">{brl(priceOf(o, Number(data.discount ?? 0)))}{o.access_days ? ` · ${o.access_days}d` : " · vitalício"}</span>
        <Button type="button" size="icon" variant="ghost" className="size-7" aria-label={`Editar ${o.name}`} onClick={onEdit}><Pencil className="size-3.5" /></Button>
      </div>
      {on && (
        <div className="mt-1.5 flex gap-1.5">
          <EmojiInput value={btn.text ?? ""} onValue={(v) => setBtn({ text: v || undefined })} placeholder={`Botão: ${o.name} · ${brl(priceOf(o, Number(data.discount ?? 0)))}`} aria-label={`Texto do botão de ${o.name}`} className="flex-1 text-xs" />
          <select value={btn.color ?? ""} onChange={(e) => setBtn({ color: (e.target.value || undefined) as TgBoardButton["color"] })} aria-label={`Cor do botão de ${o.name}`} className="h-8 rounded-md border bg-background px-1 text-xs">
            {BUTTON_COLORS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

/** Planos do bloco: escolher os que aparecem, o texto/cor de cada botão, criar e editar plano sem sair do quadro. */
export function PlansPicker({ flow, data, set }: { flow: TgFlow; data: TgBoardData; set: (p: Partial<TgBoardData>) => void }) {
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flow.id && ["plano", "pack"].includes(o.role ?? "plano"));
  const [edit, setEdit] = useState<TgOffer | "new" | null>(null);
  const ids = data.offer_ids ?? [];
  const done = (id?: string) => { if (id && edit === "new") set({ offer_ids: [...ids, id] }); setEdit(null); };
  return (
    <div className="space-y-1.5">
      <Label>Planos (cada um vira um botão com sua própria seta)</Label>
      {offers.map((o) => (edit !== "new" && edit?.id === o.id
        ? <OfferEditBox key={o.id} flow={flow} role={o.role ?? "plano"} offer={o} onDone={done} />
        : <PlanLine key={o.id} o={o} on={ids.includes(o.id)} data={data} set={set} onEdit={() => setEdit(o)} />))}
      {!offers.length && edit !== "new" && <p className="text-xs text-muted-foreground">Nenhum plano neste fluxo ainda. Crie o primeiro aqui embaixo.</p>}
      {edit === "new" ? <OfferEditBox flow={flow} role="plano" offer={null} onDone={done} />
        : <Button type="button" size="sm" variant="outline" onClick={() => setEdit("new")}><Plus className="size-4" />Novo plano</Button>}
      <p className="text-xs text-muted-foreground">O plano define preço, quantos dias de acesso e quais grupos/canais libera. O robô cuida sozinho de convite, aviso de renovação e de tirar do grupo quando vence.</p>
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
        {offers.map((o) => <option key={o.id} value={o.id}>{o.name} · {brl(Number(o.price))}</option>)}
      </select>
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setEdit("new")}><Plus className="size-4" />Novo produto</Button>
        {current && <Button type="button" size="sm" variant="ghost" onClick={() => setEdit(current)}><Pencil className="size-4" />Editar {current.name}</Button>}
      </div>
    </div>
  );
}
