import { useEffect, useState, type FormEvent } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { MediaList, MessageField } from "@/components/telegram/flow/Fields";
import { AUDIENCES, useAudienceCount } from "@/hooks/useTgCampaigns";
import { CampaignTemplates } from "@/components/telegram/TemplatePicker";
import type { TgAudienceType, TgBot, TgCampaign } from "@/integrations/supabase/types";

export type CampaignDraft = Pick<TgCampaign, "name" | "bot_id" | "audience" | "message" | "scheduled_at"> & { when: "agora" | "agendar" | "rascunho" };

const empty = (bot?: string): CampaignDraft => ({
  name: "", bot_id: bot ?? "", audience: { type: "nao_pagaram", since_days: 0 }, message: { text: "", media: [], show_plans: true, discount: 0 },
  scheduled_at: null, when: "agora",
});
const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");

function AudienceFields({ d, set, bots }: { d: CampaignDraft; set: (p: Partial<CampaignDraft>) => void; bots: TgBot[] }) {
  const type = (d.audience.type ?? "nao_pagaram") as TgAudienceType;
  const count = useAudienceCount(d.bot_id || undefined, type, Number(d.audience.since_days ?? 0)).data;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5"><Label htmlFor="c-bot">Robô</Label>
        <select id="c-bot" value={d.bot_id} onChange={(e) => set({ bot_id: e.target.value })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
          <option value="">Escolha…</option>{bots.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select></div>
      <div className="space-y-1.5"><Label htmlFor="c-aud">Para quem</Label>
        <select id="c-aud" value={type} onChange={(e) => set({ audience: { ...d.audience, type: e.target.value as TgAudienceType } })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
          {AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </select></div>
      <div className="space-y-1.5"><Label htmlFor="c-since">Só quem chegou nos últimos (dias, 0 = todos)</Label>
        <Input id="c-since" type="number" min={0} value={d.audience.since_days ?? 0} onChange={(e) => set({ audience: { ...d.audience, since_days: Math.max(0, Number(e.target.value) || 0) } })} className="h-9" /></div>
      <div className="flex items-end"><p className="rounded-md bg-muted px-3 py-2 text-sm">{d.bot_id ? <><b>{count ?? "…"}</b> pessoas vão receber</> : "Escolha o robô"}</p></div>
    </div>
  );
}

function WhenFields({ d, set }: { d: CampaignDraft; set: (p: Partial<CampaignDraft>) => void }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-1.5"><Label htmlFor="c-when">Quando enviar</Label>
        <select id="c-when" value={d.when} onChange={(e) => set({ when: e.target.value as CampaignDraft["when"] })} className="h-9 rounded-md border bg-background px-2 text-sm">
          <option value="agora">Agora</option><option value="agendar">Agendar</option><option value="rascunho">Salvar como rascunho</option>
        </select></div>
      {d.when === "agendar" && (
        <div className="space-y-1.5"><Label htmlFor="c-at">Dia e hora</Label>
          <Input id="c-at" type="datetime-local" value={toLocal(d.scheduled_at)} onChange={(e) => set({ scheduled_at: e.target.value ? new Date(e.target.value).toISOString() : null })} className="h-9" /></div>
      )}
    </div>
  );
}

/** Criar/editar campanha de remarketing (aberto na própria página). */
export function CampaignForm({ open, onOpenChange, campaign, bots, wsId, onSave }: {
  open: boolean; onOpenChange: (o: boolean) => void; campaign: TgCampaign | null; bots: TgBot[]; wsId: string; onSave: (d: CampaignDraft) => Promise<unknown>;
}) {
  const [d, setD] = useState<CampaignDraft>(empty());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setError(null);
    setD(campaign ? { ...campaign, when: campaign.status === "rascunho" ? "rascunho" : campaign.scheduled_at ? "agendar" : "agora" } : empty(bots[0]?.id));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<CampaignDraft>) => setD((x) => ({ ...x, ...p }));
  const msg = (p: Partial<CampaignDraft["message"]>) => set({ message: { ...d.message, ...p } });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!d.name.trim() || !d.bot_id) return setError("Dê um nome e escolha o robô.");
    if (!d.message.text?.trim() && !d.message.media?.length) return setError("Escreva a mensagem.");
    if (d.when === "agendar" && !d.scheduled_at) return setError("Escolha o dia e a hora.");
    setBusy(true);
    try { await onSave(d); onOpenChange(false); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  if (!open) return null;
  return (
    <section className="mb-4 rounded-xl border-2 border-primary/30 bg-card p-4 sm:p-5" aria-label={campaign ? "Editar campanha" : "Nova campanha"}>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="flex-1 font-heading text-base font-semibold">{campaign ? `Editar ${campaign.name}` : "Nova campanha"}</h2>
        <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Fechar" onClick={() => onOpenChange(false)}><X className="size-4" /></Button>
      </div>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5"><Label htmlFor="c-name">Nome da campanha</Label>
            <Input id="c-name" value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Black Friday — quem não comprou" className="h-9" /></div>
          <AudienceFields d={d} set={set} bots={bots} />
          <CampaignTemplates audience={d.audience.type}
            onPick={(t) => set({ name: d.name || t.name, message: { ...d.message, text: t.text, discount: t.discount, show_plans: true } })} />
          <MediaList wsId={wsId} value={d.message.media ?? []} onChange={(v) => msg({ media: v })} />
          <MessageField id="c-msg" label="Mensagem" value={d.message.text ?? ""} onChange={(v) => msg({ text: v })} vars={["nome", "saudacao"]} placeholder="Oi {nome}! Só hoje: 30% off no VIP 👇" rows={5} />
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex items-center gap-2 text-sm"><Switch checked={d.message.show_plans !== false} onCheckedChange={(c) => msg({ show_plans: c })} />Mostrar os planos do fluxo com botão de compra</label>
            {d.message.show_plans !== false && (
              <div className="space-y-1.5"><Label htmlFor="c-disc">Desconto (%)</Label>
                <Input id="c-disc" type="number" min={0} max={90} value={d.message.discount ?? 0} onChange={(e) => msg({ discount: Math.min(90, Math.max(0, Number(e.target.value) || 0)) })} className="h-9 w-24" /></div>
            )}
          </div>
          <WhenFields d={d} set={set} />
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}{d.when === "agora" ? "Enviar agora" : d.when === "agendar" ? "Agendar" : "Salvar rascunho"}</Button>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          </div>
        </form>
    </section>
  );
}
