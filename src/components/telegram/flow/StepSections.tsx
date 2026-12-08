import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmojiInput } from "@/components/common/Emoji";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { OfferForm, type OfferInput } from "@/components/telegram/OfferForm";
import { useCrmMutations } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";
import { brl, saveOfferGroups, useGateways, useOffers, useVipGroups } from "@/hooks/useTelegram";
import { useFlowSteps } from "@/hooks/useTgPanel";
import type { TgFlow, TgFlowStep, TgOffer, TgStepKind } from "@/integrations/supabase/types";
import { Card, MediaList, MessageField } from "./Fields";

type Draft = Partial<TgFlowStep>;
const TEXT: Record<TgStepKind, { title: string; help: string; delay: string; vars: string[]; placeholder: string; max: number }> = {
  downsell: { title: "Downsell", help: "Para quem deu /start e não comprou: depois de X minutos o robô manda a mensagem com os planos com desconto. Cada sequência é um envio.",
    delay: "Enviar quantos minutos depois do /start", vars: ["nome", "saudacao"], placeholder: "Vi que você ainda não entrou 👀 Liberei {nome} um desconto especial:", max: 20 },
  upsell: { title: "Upsell", help: "Depois que a pessoa paga, o robô oferece um produto a mais. Se recusar, vai para a próxima sequência; se pagar, também.",
    delay: "Enviar quantos minutos depois da compra", vars: ["nome", "produto", "valor", "saudacao"], placeholder: "👑 Torne seu acesso vitalício: <b>{produto}</b> por apenas {valor}", max: 20 },
  bump: { title: "Order bump", help: "Logo depois de escolher o plano e antes de gerar o PIX, o robô pergunta se a pessoa quer adicionar um produto. Se aceitar, vem tudo num PIX só. Dá para ter um para cada etapa: planos, packs, upsell e downsell.",
    delay: "", vars: ["nome", "produto", "valor"], placeholder: "Antes de pagar: quer levar também <b>{produto}</b> por mais {valor}?", max: 4 },
  preview: { title: "Prévias que somem", help: "No /start aparece um botão de prévia (1 uso por pessoa). As mídias chegam protegidas (sem salvar/encaminhar), somem depois de alguns segundos e no lugar entram os planos.",
    delay: "", vars: ["nome"], placeholder: "A prévia acabou 👀 Quer ver tudo? Escolha seu plano:", max: 1 },
};

function ProductPicker({ flow, role, value, onChange }: { flow: TgFlow; role: TgOffer["role"]; value: string | null | undefined; onChange: (id: string) => void }) {
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flow.id && o.role === role);
  const groups = useVipGroups().data ?? [];
  const gateways = useGateways().data ?? [];
  const m = useCrmMutations("offers");
  const scope = useScope();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const save = async ({ row, groups: ids }: OfferInput) => {
    const id = await m.save.mutateAsync({ ...row, business_id: flow.business_id ?? scope.businessIdForNew });
    await saveOfferGroups(scope.wsId as string, id, ids).catch((e) => toast.error(`Grupos não salvos: ${(e as Error).message}`));
    await qc.invalidateQueries({ queryKey: ["crm", "offer_vip_groups"] });
    onChange(id);
  };
  return (
    <div className="space-y-1.5">
      <Label>Produto oferecido</Label>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Produto oferecido" value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="h-9 min-w-[220px] flex-1 rounded-md border bg-background px-2 text-sm">
          <option value="">Escolha o produto…</option>
          {offers.map((o) => <option key={o.id} value={o.id}>{o.name} · {brl(o.price)}</option>)}
        </select>
        {!open && <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}><Plus className="size-4" />Criar produto</Button>}
      </div>
      <p className="text-[11px] text-muted-foreground">O produto tem preço, prazo e os grupos que libera (igual a um plano, mas não aparece no /start).</p>
      <OfferForm open={open} onOpenChange={setOpen} offer={null} groupIds={[]} flowId={flow.id} role={role} gateways={gateways} groups={groups} onSave={save} pending={m.save.isPending} />
    </div>
  );
}

type FieldProps = { d: Draft; set: (p: Draft) => void; opt: (p: Partial<TgFlowStep["options"]>) => void };

function NumberField({ id, label, value, min, max, onChange, w = "w-24" }: { id: string; label: string; value: number; min: number; max: number; onChange: (n: number) => void; w?: string }) {
  return (
    <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" min={min} max={max} value={value} onChange={(e) => onChange(Math.min(max, Math.max(min, Number(e.target.value) || 0)))} className={`h-9 ${w}`} /></div>
  );
}

function TextField({ id, label, value, placeholder, onChange }: { id: string; label: string; value?: string; placeholder: string; onChange: (v: string) => void }) {
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label><EmojiInput id={id} value={value ?? ""} placeholder={placeholder} onValue={onChange} className="w-56" /></div>;
}

function PreviewFields({ d, opt }: FieldProps) {
  return (
    <>
      <NumberField id={`sec-${d.id}`} label="Some depois de (segundos)" value={d.options?.seconds ?? 15} min={3} max={60} onChange={(n) => opt({ seconds: n })} />
      <TextField id={`btn-${d.id}`} label="Texto do botão" value={d.options?.button_text} placeholder="👀 Ver prévia" onChange={(v) => opt({ button_text: v })} />
    </>
  );
}

function OfferButtons({ d, opt, upsell }: FieldProps & { upsell: boolean }) {
  return (
    <>
      <TextField id={`acc-${d.id}`} label="Botão aceitar" value={d.options?.accept_text} placeholder="✅ Quero" onChange={(v) => opt({ accept_text: v })} />
      <TextField id={`dec-${d.id}`} label="Botão recusar" value={d.options?.decline_text} placeholder="Não, obrigado" onChange={(v) => opt({ decline_text: v })} />
      {upsell && <label className="flex items-center gap-2 text-sm"><Switch checked={!!d.options?.hide_decline} onCheckedChange={(c) => opt({ hide_decline: c })} />Esconder o botão recusar</label>}
    </>
  );
}

function BumpFields({ d, opt }: FieldProps) {
  const stage = d.options?.stage ?? "inicial";
  return (
    <div className="flex flex-wrap items-center gap-4 text-sm">
      <label className="flex items-center gap-2">Aparece ao comprar
        <select value={stage} onChange={(e) => opt({ stage: e.target.value as NonNullable<TgFlowStep["options"]["stage"]> })} className="h-9 rounded-md border bg-background px-2">
          <option value="inicial">um plano</option><option value="pack">um pack</option><option value="upsell">o upsell (depois de aceitar)</option><option value="downsell">o downsell (depois de aceitar)</option>
        </select>
      </label>
      {stage === "inicial" && <label className="flex items-center gap-2"><Switch checked={!!d.options?.all_stages} onCheckedChange={(c) => opt({ all_stages: c })} />Usar este também nos packs, upsell e downsell que não tiverem um próprio</label>}
    </div>
  );
}

function SellFields({ kind, d, set, opt }: FieldProps & { kind: TgStepKind }) {
  return (
    <>
      <NumberField id={`delay-${d.id}`} label={d.options?.pix_seq ? "Enviar quantos minutos depois de gerar o PIX" : TEXT[kind].delay} value={d.delay_min ?? 0} min={0} max={10080} w="w-28" onChange={(n) => set({ delay_min: n })} />
      <NumberField id={`disc-${d.id}`} label="Desconto (%)" value={Number(d.discount ?? 0)} min={0} max={90} onChange={(n) => set({ discount: n })} />
      <NumberField id={`del-${d.id}`} label="Apagar a oferta do chat depois de (horas, 0 = não apaga)" value={Number(d.options?.delete_hours ?? 0)} min={0} max={47} onChange={(n) => opt({ delete_hours: n })} />
      {kind === "downsell" && !d.options?.pix_seq && <label className="flex items-center gap-2 text-sm"><Switch checked={!!d.options?.only_pix} onCheckedChange={(c) => opt({ only_pix: c })} />Só para quem gerou PIX e não pagou (contando desde o /start)</label>}
    </>
  );
}

function KindFields({ kind, d, set }: { kind: TgStepKind; d: Draft; set: (p: Draft) => void }) {
  const opt = (p: Partial<TgFlowStep["options"]>) => set({ options: { ...(d.options ?? {}), ...p } });
  const props = { d, set, opt };
  return (
    <div className="flex flex-col gap-4">
      {(kind === "downsell" || kind === "upsell") && <SellFields {...props} kind={kind} />}
      {kind === "bump" && <BumpFields {...props} />}
      {kind === "preview" && <PreviewFields {...props} />}
      {(kind === "upsell" || kind === "bump") && <OfferButtons {...props} upsell={kind === "upsell"} />}
    </div>
  );
}

const BUMP_STAGE: Record<string, string> = { inicial: "planos", pack: "packs", upsell: "upsell", downsell: "downsell" };
const titleOf = (kind: TgStepKind, d: Draft, index: number) =>
  kind === "bump" ? `Order bump · ${BUMP_STAGE[d.options?.stage ?? "inicial"]}` : TEXT[kind].max > 1 ? `Sequência ${index + 1}` : TEXT[kind].title;

function StepCard({ flow, step, kind, index, wsId }: { flow: TgFlow; step: TgFlowStep; kind: TgStepKind; index: number; wsId: string }) {
  const [d, setD] = useState<Draft>(step);
  const [dirty, setDirty] = useState(false);
  const m = useCrmMutations("flow_steps");
  useEffect(() => { setD(step); setDirty(false); }, [step]);
  const set = (p: Draft) => { setD((x) => ({ ...x, ...p })); setDirty(true); };
  const save = async () => {
    if ((kind === "upsell" || kind === "bump") && !d.offer_id) return toast.error("Escolha o produto oferecido.");
    const { id, workspace_id: _w, created_at: _c, ...values } = d;
    await m.patch.mutateAsync({ id: id as string, values });
    setDirty(false); toast.success("Salvo");
  };
  const title = titleOf(kind, d, index);
  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h3 className="font-heading text-base font-semibold">{title}</h3>
        <label className="flex items-center gap-2 text-sm"><Switch checked={d.enabled !== false} onCheckedChange={(c) => set({ enabled: c })} />{d.enabled !== false ? "Ligado" : "Desligado"}</label>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="ghost" aria-label="Apagar" onClick={() => m.remove.mutate(step.id)}><Trash2 className="size-4" /></Button>
          <Button size="sm" onClick={save} disabled={!dirty || m.patch.isPending}>{m.patch.isPending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{dirty ? "Salvar" : "Salvo"}</Button>
        </div>
      </div>
      <div className="space-y-4">
        {(kind === "upsell" || kind === "bump") && <ProductPicker flow={flow} role={kind} value={d.offer_id} onChange={(id) => set({ offer_id: id || null })} />}
        <KindFields kind={kind} d={d} set={set} />
        <MediaList wsId={wsId} value={d.media ?? []} onChange={(v) => set({ media: v })} />
        <MessageField id={`msg-${step.id}`} label={kind === "preview" ? "Mensagem depois que a prévia some" : "Mensagem"} value={d.message ?? ""} onChange={(v) => set({ message: v })}
          vars={TEXT[kind].vars} placeholder={TEXT[kind].placeholder} rows={5} />
      </div>
    </section>
  );
}

/** Seção de etapas (downsell, upsell, order bump, prévias) de um fluxo. pix = downsell da aba "PIX gerado". */
export function StepsSection({ flow, kind, wsId, pix }: { flow: TgFlow; kind: TgStepKind; wsId: string; pix?: boolean }) {
  const steps = (useFlowSteps().data ?? []).filter((s) => s.flow_id === flow.id && s.kind === kind && (kind !== "downsell" || !!s.options?.pix_seq === !!pix));
  const m = useCrmMutations("flow_steps");
  const add = () => m.save.mutateAsync({ flow_id: flow.id, kind, position: steps.length, delay_min: kind === "downsell" ? (pix ? 5 : 30) : 0, discount: kind === "downsell" ? (pix ? 15 : 20) : 0, media: [], options: kind === "preview" ? { seconds: 15 } : pix ? { pix_seq: true } : {} });
  const text = pix ? TEXT_PIX : TEXT[kind];
  return (
    <div className="space-y-4">
      <Card title={text.title} description={text.help}>
        {steps.length < text.max && (
          <Button type="button" size="sm" variant="outline" onClick={add} disabled={m.save.isPending}><Plus className="size-4" />{steps.length ? "Adicionar sequência" : kind === "bump" || kind === "preview" ? "Ativar" : "Criar a primeira sequência"}</Button>
        )}
      </Card>
      {steps.map((s, i) => <StepCard key={s.id} flow={flow} step={s} kind={kind} index={i} wsId={wsId} />)}
    </div>
  );
}

const TEXT_PIX = {
  title: "Downsell do PIX gerado", max: 20,
  help: "Para quem gerou o PIX e não pagou: o tempo conta a partir do PIX. Quando existe, substitui o downsell geral para essa pessoa (os envios gerais que ainda não saíram são cancelados). Pagou → para sozinho.",
};

/** Downsell com duas abas, igual à SharkBot: Geral (desde o /start) e PIX gerado (desde o PIX não pago). */
export function DownsellSection({ flow, wsId }: { flow: TgFlow; wsId: string }) {
  const [tab, setTab] = useState<"geral" | "pix">("geral");
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Tipo de downsell" className="flex gap-1">
        {([["geral", "Geral"], ["pix", "PIX gerado"]] as const).map(([id, label]) => (
          <Button key={id} type="button" role="tab" aria-selected={tab === id} size="sm" variant={tab === id ? "default" : "outline"} onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>
      <StepsSection key={tab} flow={flow} kind="downsell" wsId={wsId} pix={tab === "pix"} />
    </div>
  );
}
