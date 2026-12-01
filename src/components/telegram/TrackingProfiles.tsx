import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, Pencil, Plus, Radar } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/common/PageHeader";
import { EditableGrid } from "@/components/common/EditableGrid";
import { InlineForm } from "@/components/common/InlineForm";
import { Pill, SecretPanel, Steps } from "@/components/telegram/Bits";
import { useCrmMutations } from "@/hooks/useCrm";
import { tgAdmin, useSecretStatus } from "@/hooks/useTelegram";
import { useFlows } from "@/hooks/useTgPanel";
import { useTrackingEvents, useTrackingProfiles } from "@/hooks/useTgGrowth";
import type { TgTrackingProfile } from "@/integrations/supabase/types";
import type { Field } from "@/lib/formFields";

type Keys = { meta: boolean; tiktok: boolean; utmify: boolean } | undefined;
const YES = [{ value: "true", label: "Mandar" }, { value: "false", label: "Não mandar" }];
const FIELDS: Field[] = [
  { key: "name", label: "Nome", required: true, initial: "Anúncios" },
  { key: "meta_pixel_id", label: "ID do pixel da Meta", placeholder: "só números", half: true },
  { key: "meta_test_code", label: "Código de teste da Meta", placeholder: "TEST123 (opcional)", half: true, help: "Use só enquanto testa no Gerenciador de Eventos; depois apague." },
  { key: "tiktok_pixel_id", label: "ID do pixel do TikTok", placeholder: "C1ABC...", half: true },
  { key: "ev_start", label: "Entrou no robô (Lead / Contact)", type: "select", options: YES, initial: "true", half: true },
  { key: "ev_pix", label: "Gerou PIX (InitiateCheckout)", type: "select", options: YES, initial: "true", half: true },
  { key: "ev_paid", label: "Pagou (Purchase / CompletePayment)", type: "select", options: YES, initial: "true", half: true },
];
const ACTIVE: Field = { key: "active", label: "Situação", type: "select", options: [{ value: "true", label: "Ligado" }, { value: "false", label: "Desligado" }] };

function KeysPanel({ p, keys, open, setOpen }: { p: TgTrackingProfile; keys: Keys; open: boolean; setOpen: (o: boolean) => void }) {
  const qc = useQueryClient();
  const keep = "(salvo — cole só para trocar)";
  return (
    <SecretPanel open={open} onOpenChange={setOpen} title={`Tokens de ${p.name}`}
      description={<Steps items={[
        <><b>Meta:</b> Gerenciador de Eventos → seu pixel → Configurações → <b>API de Conversões</b> → Gerar token de acesso.</>,
        <><b>TikTok:</b> Gerenciador de Eventos → seu pixel → Configurações → <b>Events API</b> → Gerar token.</>,
        <><b>UTMify:</b> Integrações → Webhooks → <b>Credenciais de API</b> → criar e copiar o token.</>,
        "Cole só o que você usa. Os tokens vão para o cofre do banco e não aparecem mais.",
      ]} />}
      fields={[
        { key: "meta_token", label: "Token da API de Conversões (Meta)", placeholder: keys?.meta ? keep : "EAA..." },
        { key: "tiktok_token", label: "Token da Events API (TikTok)", placeholder: keys?.tiktok ? keep : "" },
        { key: "utmify_token", label: "Token de API da UTMify", placeholder: keys?.utmify ? keep : "" },
      ]}
      onSubmit={async (v) => {
        await tgAdmin({ action: "save_tracking_keys", profile_id: p.id, meta_token: v.meta_token?.trim() || undefined, tiktok_token: v.tiktok_token?.trim() || undefined, utmify_token: v.utmify_token?.trim() || undefined });
        toast.success("Tokens guardados no cofre");
        await qc.invalidateQueries({ queryKey: ["crm", "tg-secrets"] });
      }} />
  );
}

function platformPill(label: string, pixel: boolean, token: boolean) {
  if (!pixel && !token) return null;
  return <Pill key={label} tone={pixel && token ? "good" : "warn"}>{label}{pixel && token ? "" : token ? " · falta o pixel" : " · falta o token"}</Pill>;
}

function FlowPicker({ p }: { p: TgTrackingProfile }) {
  const flows = useFlows().data ?? [];
  const m = useCrmMutations("bot_flows");
  if (!flows.length) return <p className="mt-3 text-xs text-muted-foreground">Crie um fluxo para ligar o rastreamento.</p>;
  return (
    <fieldset className="mt-3">
      <legend className="mb-1 text-xs text-muted-foreground">Usar nos fluxos:</legend>
      <div className="flex flex-wrap gap-3">
        {flows.map((f) => (
          <label key={f.id} className="flex items-center gap-1.5 text-sm">
            <Checkbox checked={f.tracking_profile_id === p.id} onCheckedChange={(c) => m.patch.mutate({ id: f.id, values: { tracking_profile_id: c ? p.id : null } })} />
            {f.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ProfileCard({ p, keys, onEdit }: { p: TgTrackingProfile; keys: Keys; onEdit: () => void }) {
  const [open, setOpen] = useState(false);
  const pills = [platformPill("Meta", !!p.meta_pixel_id, !!keys?.meta), platformPill("TikTok", !!p.tiktok_pixel_id, !!keys?.tiktok), keys?.utmify ? <Pill key="u" tone="good">UTMify</Pill> : null].filter(Boolean);
  return (
    <article className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-heading text-base font-semibold">{p.name}</h3>
        <div className="flex flex-wrap gap-1">{!p.active && <Pill tone="muted">Desligado</Pill>}{pills.length ? pills : <Pill tone="warn">Nada configurado</Pill>}</div>
      </div>
      <FlowPicker p={p} />
      <div className="mt-3 flex flex-wrap gap-2">
        {!open && <Button size="sm" variant="outline" onClick={() => setOpen(true)}><KeyRound className="size-4" />Colar tokens</Button>}
        <Button size="sm" variant="ghost" onClick={onEdit}><Pencil className="size-4" />Editar</Button>
      </div>
      <KeysPanel p={p} keys={keys} open={open} setOpen={setOpen} />
    </article>
  );
}

const EV: Record<string, string> = { start: "Entrou", pix: "Gerou PIX", paid: "Pagou" };
const PL: Record<string, string> = { meta: "Meta", tiktok: "TikTok", utmify: "UTMify" };

function RecentEvents() {
  const list = useTrackingEvents().data ?? [];
  if (!list.length) return null;
  return (
    <section className="mt-6">
      <h3 className="mb-2 font-heading text-sm font-semibold">Últimos envios</h3>
      <ul className="divide-y rounded-xl border bg-card text-sm">
        {list.slice(0, 25).map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <Pill tone={e.status === "ok" ? "good" : e.status === "erro" ? "bad" : "muted"}>{e.status === "ok" ? "Aceito" : e.status === "erro" ? "Recusado" : "Enviando"}</Pill>
            <span className="font-medium">{PL[e.platform]}</span><span className="text-muted-foreground">{EV[e.event]}</span>
            <span className="ml-auto text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
            {e.status === "erro" && e.response && <p className="w-full truncate text-xs text-destructive" title={e.response}>{e.response}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

const initialOf = (p: TgTrackingProfile | null) => (p ? { ...p, active: String(p.active), ev_start: String(p.events.start !== false), ev_pix: String(p.events.pix !== false), ev_paid: String(p.events.paid !== false) } : null);
const rowOf = (v: Record<string, unknown>) => {
  const clean = (x: unknown) => String(x ?? "").trim() || null;
  return { name: v.name, meta_pixel_id: clean(v.meta_pixel_id), meta_test_code: clean(v.meta_test_code), tiktok_pixel_id: clean(v.tiktok_pixel_id),
    events: { start: v.ev_start !== "false", pix: v.ev_pix !== "false", paid: v.ev_paid !== "false" }, ...(v.active != null ? { active: v.active === "true" } : {}) };
};

function ProfileForm({ editing, onClose }: { editing: TgTrackingProfile | null; onClose: () => void }) {
  const m = useCrmMutations("tracking_profiles");
  return (
    <InlineForm open onOpenChange={(o) => !o && onClose()} title={editing ? `Editar ${editing.name}` : "Novo perfil de rastreamento"}
      fields={editing ? [...FIELDS, ACTIVE] : FIELDS} initial={initialOf(editing)} pending={m.save.isPending} className="mb-4"
      onSubmit={async (v) => { await m.save.mutateAsync(editing ? { id: editing.id, ...rowOf(v) } : rowOf(v)); }}
      onDelete={editing ? () => m.remove.mutate(editing.id) : undefined} />
  );
}

/** Perfis de rastreamento: pixels e tokens (Meta, TikTok, UTMify) ligados aos fluxos. */
export function TrackingProfiles() {
  const list = useTrackingProfiles().data ?? [];
  const keys = useSecretStatus().data?.tracking ?? {};
  const [edit, setEdit] = useState<TgTrackingProfile | null | "new">(null);
  const editing = edit === "new" ? null : edit;
  const form = edit !== null && <ProfileForm key={editing?.id ?? "new"} editing={editing} onClose={() => setEdit(null)} />;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-muted-foreground">O servidor manda as conversões direto para as plataformas (sem depender do navegador do cliente). Cada evento vai uma vez só.</p>
        {edit === null && <Button onClick={() => setEdit("new")}><Plus className="size-4" />Novo perfil</Button>}
      </div>
      {edit === "new" && form}
      <EditableGrid items={list} editingId={editing?.id} form={form} creating={edit !== null}
        empty={<EmptyState icon={Radar} title="Nenhum pixel configurado" description="Cadastre o pixel da Meta e/ou do TikTok, cole os tokens e escolha em quais fluxos usar." />}
        render={(p) => <ProfileCard p={p} keys={keys[p.id]} onEdit={() => setEdit(p)} />} />
      <RecentEvents />
    </div>
  );
}
