import { useEffect, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { InlineForm } from "@/components/common/InlineForm";
import type { TgGateway, TgOffer, VipGroup } from "@/integrations/supabase/types";
import type { Field } from "@/lib/formFields";

const DURATIONS = [
  { value: "7", label: "7 dias" }, { value: "15", label: "15 dias" }, { value: "30", label: "30 dias" },
  { value: "60", label: "60 dias" }, { value: "90", label: "90 dias" }, { value: "180", label: "180 dias" },
  { value: "365", label: "1 ano" }, { value: "vitalicio", label: "Vitalício" },
];
const billingOf = (days: number | null) => (days == null ? "vitalicio" : days === 30 ? "mensal" : days === 365 ? "anual" : "unica");

export interface OfferInput { row: Record<string, unknown>; groups: string[] }

const ROLE_TITLE: Record<TgOffer["role"], string> = { plano: "plano", upsell: "produto de upsell", bump: "produto do order bump", pack: "pack" };

/** Cadastro da oferta (aberto na página): preço, prazo, gateway e quais grupos/canais ela libera. */
export function OfferForm({ open, onOpenChange, offer, groupIds, flowId, gateways, groups, onSave, onDelete, pending, role = "plano" }: {
  open: boolean; onOpenChange: (o: boolean) => void; offer: TgOffer | null; groupIds: string[]; flowId: string; role?: TgOffer["role"];
  gateways: TgGateway[]; groups: VipGroup[]; onSave: (v: OfferInput) => Promise<unknown>; onDelete?: () => void; pending?: boolean;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (open) { setPicked(groupIds); setError(null); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const fields: Field[] = [
    { key: "name", label: "Nome do plano (aparece no botão)", required: true, placeholder: "🔥 VIP mensal" },
    { key: "tag", label: "Etiqueta (só para você)", placeholder: "Ex.: VIP2, Grupo SP", help: "Não aparece no Telegram. Serve para diferenciar planos com o mesmo nome (ex.: vários \"Acesso único vitalício\")." },
    { key: "price", label: "Preço (R$)", type: "number", required: true, half: true },
    { key: "duration", label: "Acesso por", type: "select", options: DURATIONS, initial: "30", half: true },
    { key: "description", label: "Descrição (aparece no bot)", type: "textarea", rows: 2 },
    { key: "gateway_id", label: "Gateway", type: "ref", refs: gateways.map((g) => ({ id: g.id, name: g.name })), placeholder: "Padrão do robô", half: true },
    { key: "active", label: "Situação", type: "select", options: [{ value: "true", label: "À venda" }, { value: "false", label: "Pausada" }], initial: "true" },
    role === "pack"
      ? { key: "delivery_text", label: "Conteúdo entregue depois do pagamento", type: "textarea" as const, rows: 3, placeholder: "Link do drive, do canal ou o texto do pack", help: "Vai protegido (não dá para encaminhar). Os grupos abaixo são opcionais." }
      : { key: "delivery_text", label: "Entrega deste plano (opcional)", type: "textarea" as const, rows: 2, placeholder: "Ex.: link do drive ou uma mensagem extra", help: "Vai junto com os convites, protegida. Sem grupo e sem texto aqui, vale a Entrega padrão do fluxo." },
  ];
  const initial = offer ? { ...offer, duration: offer.access_days == null ? "vitalicio" : String(offer.access_days), active: String(offer.active), delivery_text: offer.delivery?.text ?? "" } : {};
  return (
    <InlineForm open={open} onOpenChange={onOpenChange} title={`${offer ? `Editar ${offer.name}` : `Novo ${ROLE_TITLE[role]}`}`} fields={fields} initial={initial} pending={pending}
      onSubmit={async (v) => {
        const price = Number(v.price ?? 0);
        if (!(price > 0)) { setError("O preço precisa ser maior que zero."); return false; }
        const days = v.duration === "vitalicio" ? null : Number(v.duration ?? 30);
        const { duration: _d, delivery_text: dt, ...rest } = v;
        setError(null);
        await onSave({ row: { ...rest, tag: String(v.tag ?? "").trim().slice(0, 40) || null, flow_id: flowId, role, delivery: dt ? { ...(offer?.delivery ?? {}), text: String(dt) } : {}, price, access_days: days, billing: billingOf(days), active: v.active !== "false" }, groups: picked });
      }}
      onDelete={onDelete}>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Libera o acesso a</legend>
        {groups.length === 0 ? (
          <p className="text-xs text-muted-foreground">Nenhum grupo ainda. Coloque o robô como administrador no grupo/canal VIP e ele aparece aqui sozinho.</p>
        ) : groups.map((g) => (
          <label key={g.id} className="flex items-center gap-2 text-sm">
            <Checkbox checked={picked.includes(g.id)} onCheckedChange={(c) => setPicked((p) => (c ? [...p, g.id] : p.filter((x) => x !== g.id)))} />
            <span>{g.title}</span><span className="text-xs text-muted-foreground">{g.kind === "canal" ? "canal" : "grupo"}{g.bot_is_admin ? "" : " · bot não é admin"}</span>
          </label>
        ))}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </fieldset>
    </InlineForm>
  );
}
