import { useEffect, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { FormDialog } from "@/components/personal/FormDialog";
import type { TgBot, TgGateway, TgOffer, VipGroup } from "@/integrations/supabase/types";
import type { Field } from "@/lib/formFields";

const DURATIONS = [
  { value: "7", label: "7 dias" }, { value: "15", label: "15 dias" }, { value: "30", label: "30 dias" },
  { value: "60", label: "60 dias" }, { value: "90", label: "90 dias" }, { value: "180", label: "180 dias" },
  { value: "365", label: "1 ano" }, { value: "vitalicio", label: "Vitalício" },
];
const billingOf = (days: number | null) => (days == null ? "vitalicio" : days === 30 ? "mensal" : days === 365 ? "anual" : "unica");

export interface OfferInput { row: Record<string, unknown>; groups: string[] }

/** Cadastro da oferta: preço, prazo, robô, gateway e quais grupos/canais ela libera. */
export function OfferDialog({ open, onOpenChange, offer, groupIds, bots, gateways, groups, onSave, onDelete, pending }: {
  open: boolean; onOpenChange: (o: boolean) => void; offer: TgOffer | null; groupIds: string[];
  bots: TgBot[]; gateways: TgGateway[]; groups: VipGroup[]; onSave: (v: OfferInput) => Promise<unknown>; onDelete?: () => void; pending?: boolean;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (open) { setPicked(groupIds); setError(null); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const fields: Field[] = [
    { key: "name", label: "Nome da oferta", required: true, placeholder: "VIP 30 dias" },
    { key: "price", label: "Preço (R$)", type: "number", required: true, half: true },
    { key: "duration", label: "Acesso por", type: "select", options: DURATIONS, initial: "30", half: true },
    { key: "description", label: "Descrição (aparece no bot)", type: "textarea", rows: 2 },
    { key: "bot_id", label: "Robô", type: "ref", refs: bots.map((b) => ({ id: b.id, name: b.username ? `${b.name} (@${b.username})` : b.name })), placeholder: "Escolha o robô", half: true },
    { key: "gateway_id", label: "Gateway", type: "ref", refs: gateways.map((g) => ({ id: g.id, name: g.name })), placeholder: "Padrão do robô", half: true },
    { key: "active", label: "Situação", type: "select", options: [{ value: "true", label: "À venda" }, { value: "false", label: "Pausada" }], initial: "true" },
  ];
  const initial = offer ? { ...offer, duration: offer.access_days == null ? "vitalicio" : String(offer.access_days), active: String(offer.active) } : { bot_id: bots[0]?.id };
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={offer ? "Editar oferta" : "Nova oferta"} fields={fields} initial={initial} pending={pending}
      onSubmit={async (v) => {
        const price = Number(v.price ?? 0);
        if (!(price > 0)) { setError("O preço precisa ser maior que zero."); return false; }
        if (!v.bot_id) { setError("Escolha o robô que vai vender esta oferta."); return false; }
        const days = v.duration === "vitalicio" ? null : Number(v.duration ?? 30);
        const { duration: _d, ...rest } = v;
        setError(null);
        await onSave({ row: { ...rest, price, access_days: days, billing: billingOf(days), active: v.active !== "false" }, groups: picked });
      }}
      onDelete={onDelete}>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Libera o acesso a</legend>
        {groups.length === 0 ? (
          <p className="text-xs text-muted-foreground">Nenhum grupo ainda. Adicione o robô como administrador no grupo/canal VIP e ele aparece aqui sozinho.</p>
        ) : groups.map((g) => (
          <label key={g.id} className="flex items-center gap-2 text-sm">
            <Checkbox checked={picked.includes(g.id)} onCheckedChange={(c) => setPicked((p) => (c ? [...p, g.id] : p.filter((x) => x !== g.id)))} />
            <span>{g.title}</span><span className="text-xs text-muted-foreground">{g.kind === "canal" ? "canal" : "grupo"}{g.bot_is_admin ? "" : " · bot não é admin"}</span>
          </label>
        ))}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </fieldset>
    </FormDialog>
  );
}
