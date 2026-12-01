import { useState } from "react";
import { Megaphone, Pause, Pencil, Play, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/common/PageHeader";
import { Pill } from "@/components/telegram/Bits";
import { CampaignForm, type CampaignDraft } from "@/components/telegram/CampaignForm";
import { useCrmMutations } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";
import { brl, useBots } from "@/hooks/useTelegram";
import { AUDIENCES, useCampaigns, useCampaignStats } from "@/hooks/useTgCampaigns";
import type { TgCampaign, TgCampaignStats } from "@/integrations/supabase/types";

const STATUS: Record<TgCampaign["status"], { label: string; tone: "good" | "warn" | "bad" | "muted" }> = {
  rascunho: { label: "Rascunho", tone: "muted" }, agendado: { label: "Agendada", tone: "warn" }, enviando: { label: "Enviando", tone: "good" },
  concluido: { label: "Finalizada", tone: "muted" }, pausado: { label: "Pausada", tone: "bad" },
};
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");

function Numbers({ c, s }: { c: TgCampaign; s?: TgCampaignStats }) {
  const cells = [["Público", c.total_count || "—"], ["Enviadas", s?.enviados ?? 0], ["Já bloquearam", s?.bloqueados ?? 0], ["Falhas", s?.falhas ?? 0], ["Vendas", s?.vendas ?? 0], ["Receita", brl(Number(s?.receita ?? 0))]];
  return (
    <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm sm:grid-cols-6">
      {cells.map(([k, v]) => <div key={k} className="rounded-md bg-muted/50 p-2"><dt className="text-[11px] text-muted-foreground">{k}</dt><dd className="font-heading">{v}</dd></div>)}
    </dl>
  );
}

function Actions({ c, set, onEdit, onDelete }: { c: TgCampaign; set: (v: Record<string, unknown>) => void; onEdit: () => void; onDelete: () => void }) {
  const st = c.status;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {st === "rascunho" && <Button size="sm" onClick={() => set({ status: "agendado", scheduled_at: new Date().toISOString() })}><Send className="size-4" />Enviar agora</Button>}
      {st === "enviando" && <Button size="sm" variant="outline" onClick={() => set({ status: "pausado" })}><Pause className="size-4" />Pausar</Button>}
      {st === "pausado" && <Button size="sm" variant="outline" onClick={() => set({ status: c.total_count ? "enviando" : "agendado" })}><Play className="size-4" />Retomar</Button>}
      {(st === "rascunho" || st === "agendado") && <Button size="sm" variant="ghost" onClick={onEdit}><Pencil className="size-4" />Editar</Button>}
      {st !== "enviando" && <Button size="sm" variant="ghost" aria-label={`Apagar ${c.name}`} onClick={onDelete}><Trash2 className="size-4" /></Button>}
    </div>
  );
}

function CampaignCard({ c, s, bot, onEdit }: { c: TgCampaign; s?: TgCampaignStats; bot?: string; onEdit: () => void }) {
  const m = useCrmMutations("remarketing_campaigns");
  const set = (values: Record<string, unknown>) => m.patch.mutate({ id: c.id, values });
  const aud = AUDIENCES.find((a) => a.value === (c.audience.type ?? "nao_pagaram"))?.label;
  return (
    <article className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-base font-semibold">{c.name}</h2>
          <p className="text-xs text-muted-foreground">{bot ?? "—"} · {aud}{c.message.discount ? ` · ${c.message.discount}% off` : ""}{c.status === "agendado" && c.scheduled_at ? ` · ${when(c.scheduled_at)}` : ""}</p>
        </div>
        <Pill tone={STATUS[c.status].tone}>{STATUS[c.status].label}{c.status === "enviando" && s ? ` · faltam ${s.pendentes}` : ""}</Pill>
      </div>
      <Numbers c={c} s={s} />
      <Actions c={c} set={set} onEdit={onEdit} onDelete={() => m.remove.mutate(c.id)} />
    </article>
  );
}

/** Remarketing: campanhas para a base de leads do robô. */
export default function Remarketing() {
  const cq = useCampaigns();
  const stats = useCampaignStats().data ?? {};
  const bots = useBots().data ?? [];
  const m = useCrmMutations("remarketing_campaigns");
  const scope = useScope();
  const [edit, setEdit] = useState<TgCampaign | null | "new">(null);
  const editing = edit === "new" ? null : edit;
  const save = async (d: CampaignDraft) => {
    const status = d.when === "rascunho" ? "rascunho" : "agendado";
    const row = { name: d.name.trim(), bot_id: d.bot_id, audience: d.audience, message: d.message, trigger_type: d.when === "agendar" ? "agendado" : "manual",
      scheduled_at: d.when === "agendar" ? d.scheduled_at : d.when === "agora" ? new Date().toISOString() : null, status };
    await m.save.mutateAsync(editing ? { id: editing.id, ...row } : row);
  };
  const list = cq.data ?? [];
  return (
    <div>
      <PageHeader eyebrow="Telegram" title="Remarketing" description="Mande uma mensagem (com os planos e desconto) para uma parte da sua base. O envio vai aos poucos, sem travar o robô, e quem bloqueou não recebe."
        actions={edit === null && <Button onClick={() => setEdit("new")} disabled={!bots.length}><Plus className="size-4" />Nova campanha</Button>} />
      <CampaignForm key={editing?.id ?? "new"} open={edit !== null} onOpenChange={(o) => !o && setEdit(null)} campaign={editing} bots={bots} wsId={scope.wsId as string} onSave={save} />
      {cq.isLoading ? <Skeleton className="h-40 rounded-xl" /> : !list.length ? (
        edit === null && <EmptyState icon={Megaphone} title="Nenhuma campanha" description="Ex.: 30% off para quem gerou PIX e não pagou, ou uma oferta para ex-clientes." />
      ) : <div className="space-y-3">{list.filter((c) => c.id !== editing?.id).map((c) => <CampaignCard key={c.id} c={c} s={stats[c.id]} bot={bots.find((b) => b.id === c.bot_id)?.name} onEdit={() => setEdit(c)} />)}</div>}
    </div>
  );
}
