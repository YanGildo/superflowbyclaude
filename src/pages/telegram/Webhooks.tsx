import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, Pencil, Plus, Send, Webhook } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { EditableGrid } from "@/components/common/EditableGrid";
import { InlineForm } from "@/components/common/InlineForm";
import { CopyText, Pill } from "@/components/telegram/Bits";
import { useCrmMutations } from "@/hooks/useCrm";
import { tgAdmin } from "@/hooks/useTelegram";
import { revealWebhookSecret, useWebhookDeliveries, useWebhooks, WEBHOOK_EVENTS } from "@/hooks/useTgGrowth";
import type { TgWebhook, TgWebhookDelivery } from "@/integrations/supabase/types";
import type { Field } from "@/lib/formFields";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
const label = (e: string) => WEBHOOK_EVENTS.find((x) => x.value === e)?.label ?? e;

function Secret({ id }: { id: string }) {
  const [secret, setSecret] = useState<string | null>(null);
  if (secret) return <div className="mt-2 w-full"><p className="mb-1 text-xs text-muted-foreground">Segredo para conferir a assinatura (cabeçalho X-Superflow-Signature):</p><CopyText value={secret} label="Copiar segredo" /></div>;
  return <Button size="sm" variant="ghost" onClick={() => revealWebhookSecret(id).then(setSecret, (e: Error) => toast.error(e.message))}><Eye className="size-4" />Ver segredo</Button>;
}

function StatusPill({ w }: { w: TgWebhook }) {
  if (!w.active) return <Pill tone={w.fail_count >= 5 ? "bad" : "muted"}>{w.fail_count >= 5 ? "Desligado por falhas" : "Desligado"}</Pill>;
  if (w.fail_count) return <Pill tone="warn">{w.fail_count} falha(s) seguidas</Pill>;
  return w.last_status ? <Pill tone="good">Funcionando</Pill> : <Pill tone="muted">Sem envios ainda</Pill>;
}

function HookCard({ w, onEdit }: { w: TgWebhook; onEdit: () => void }) {
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const test = async () => {
    setBusy(true);
    try {
      const r = await tgAdmin<{ ok: boolean; message: string }>({ action: "test_webhook", webhook_id: w.id });
      if (r.ok) toast.success(r.message); else toast.error(r.message);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); void qc.invalidateQueries({ queryKey: ["crm"] }); }
  };
  return (
    <article className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-heading text-base font-semibold">{w.name}</h3>
          <p className="truncate text-xs text-muted-foreground" title={w.url}>{w.url}</p>
        </div>
        <StatusPill w={w} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1">{w.events.map((e) => <span key={e} className="rounded bg-muted px-1.5 py-0.5 text-[11px]">{label(e)}</span>)}</div>
      {w.last_at && <p className="mt-2 text-xs text-muted-foreground">Último envio {when(w.last_at)} · resposta {w.last_status || "sem resposta"}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={test} disabled={busy}><Send className="size-4" />Testar</Button>
        <Button size="sm" variant="ghost" onClick={onEdit}><Pencil className="size-4" />Editar</Button>
        <Secret id={w.id} />
      </div>
    </article>
  );
}

const ST: Record<TgWebhookDelivery["status"], { t: string; tone: "good" | "warn" | "bad" | "muted" }> = {
  ok: { t: "Entregue", tone: "good" }, pendente: { t: "Vai tentar de novo", tone: "warn" }, enviando: { t: "Enviando", tone: "muted" }, falhou: { t: "Falhou", tone: "bad" },
};

function Deliveries({ hooks }: { hooks: TgWebhook[] }) {
  const list = useWebhookDeliveries().data ?? [];
  if (!list.length) return null;
  const name = Object.fromEntries(hooks.map((h) => [h.id, h.name]));
  return (
    <section className="mt-6">
      <h2 className="mb-2 font-heading text-sm font-semibold">Últimos avisos</h2>
      <ul className="divide-y rounded-xl border bg-card text-sm">
        {list.slice(0, 30).map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <Pill tone={ST[d.status].tone}>{ST[d.status].t}</Pill>
            <span className="font-medium">{label(d.event)}</span><span className="text-muted-foreground">→ {name[d.webhook_id] ?? "—"}</span>
            <span className="ml-auto text-xs text-muted-foreground">{d.response_code ? `HTTP ${d.response_code} · ` : ""}{d.attempts}× · {when(d.created_at)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EventsPicker({ value, set }: { value: string[]; set: (v: string[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Avisar quando</legend>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {WEBHOOK_EVENTS.map((e) => (
          <label key={e.value} className="flex items-center gap-2 text-sm">
            <Checkbox checked={value.includes(e.value)} onCheckedChange={(c) => set(c ? [...value, e.value] : value.filter((x) => x !== e.value))} />{e.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const FIELDS: Field[] = [
  { key: "name", label: "Nome", required: true, placeholder: "Ex.: n8n, planilha, CRM" },
  { key: "url", label: "Endereço (URL)", required: true, placeholder: "https://...", help: "Precisa começar com https://. Recebe um POST em JSON." },
];
const ACTIVE: Field = { key: "active", label: "Situação", type: "select", options: [{ value: "true", label: "Ligado" }, { value: "false", label: "Desligado" }] };

/** Webhooks de saída: avisam outro sistema quando algo acontece nas vendas do Telegram. */
export default function Webhooks() {
  const hooks = useWebhooks().data ?? [];
  const m = useCrmMutations("outgoing_webhooks");
  const [edit, setEdit] = useState<TgWebhook | null | "new">(null);
  const [events, setEvents] = useState<string[]>(["pagamento.aprovado"]);
  const editing = edit === "new" ? null : edit;
  const open = (w: TgWebhook | "new") => { setEvents(w === "new" ? ["pagamento.aprovado"] : w.events); setEdit(w); };
  const submit = async (v: Record<string, unknown>) => {
    const url = String(v.url ?? "").trim();
    if (!/^https:\/\/[^\s]+\.[^\s]+/.test(url)) { toast.error("O endereço precisa começar com https://"); return false; }
    if (!events.length) { toast.error("Escolha pelo menos um acontecimento."); return false; }
    const active = v.active != null ? v.active === "true" : true;
    const row = { name: v.name, url, events, active, ...(active ? { fail_count: 0 } : {}) };
    return await m.save.mutateAsync(editing ? { id: editing.id, ...row } : row).then(() => true, () => false);
  };
  const form = (
    <InlineForm key={editing?.id ?? "new"} open={edit !== null} onOpenChange={(o) => !o && setEdit(null)} title={editing ? `Editar ${editing.name}` : "Novo webhook"}
      fields={editing ? [...FIELDS, ACTIVE] : FIELDS} initial={editing && { ...editing, active: String(editing.active) }} pending={m.save.isPending}
      className="mb-4" onSubmit={submit} onDelete={editing ? () => m.remove.mutate(editing.id) : undefined}>
      <EventsPicker value={events} set={setEvents} />
    </InlineForm>
  );
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Webhooks"
        description="Mande os acontecimentos (pagamento aprovado, PIX gerado, lead novo...) para outro sistema, como n8n, Make, uma planilha ou seu CRM. Cada aviso vai assinado; se o endereço falhar, tentamos de novo."
        actions={edit === null && <Button onClick={() => open("new")}><Plus className="size-4" />Novo webhook</Button>} />
      {edit === "new" && form}
      <EditableGrid items={hooks} editingId={editing?.id} form={form} creating={edit !== null}
        empty={<EmptyState icon={Webhook} title="Nenhum webhook" description="Cole o endereço que o outro sistema te deu e escolha o que avisar." action={<Button onClick={() => open("new")}><Plus className="size-4" />Novo webhook</Button>} />}
        render={(w) => <HookCard w={w} onEdit={() => open(w)} />} />
      <Deliveries hooks={hooks} />
    </div>
  );
}
