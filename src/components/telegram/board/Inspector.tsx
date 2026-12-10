import { Eye, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { TgFlow } from "@/integrations/supabase/types";
import { useOffers } from "@/hooks/useTelegram";
import { isPack, shortId, tgBlock, type TgBoardButton, type TgBoardData, type TgBoardKind } from "@/lib/tgBoard";
import { MediaList, MessageField } from "../flow/Fields";
import { EmojiInput } from "@/components/common/Emoji";
import { OfferPicker, PlansPicker } from "./OfferPickers";
import { ComboRules } from "../ComboRules";
import { PixBlockSettings } from "./PixBlock";
import { UpsellMode, UpsellPackFields } from "./UpsellPack";
import { MediaTarget } from "./MediaTargets";
import { cleanFor } from "@/lib/tgMediaFor";
import { ComboButtons } from "./ComboButtons";
import { useBoardFlow } from "@/lib/tgBoardFlow";
import { BlockPreview } from "./BlockPreview";

type Props = { flow: TgFlow; wsId: string; type: TgBoardKind; data: TgBoardData; set: (p: Partial<TgBoardData>) => void };

const VARS = ["nome", "saudacao", "bot.nome"];
const COLORS = [{ id: "", label: "Normal" }, { id: "primary", label: "Azul" }, { id: "success", label: "Verde" }, { id: "danger", label: "Vermelho" }];

function Num({ id, label, value, onChange, max = 1440, help }: { id: string; label: string; value: number; onChange: (n: number) => void; max?: number; help?: string }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" min={0} max={max} value={value} onChange={(e) => onChange(Math.min(max, Math.max(0, Number(e.target.value) || 0)))} className="h-9 w-28" />
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}

function ButtonRow({ b, onChange, onRemove }: { b: TgBoardButton; onChange: (b: TgBoardButton) => void; onRemove: () => void }) {
  return (
    <div className="space-y-1.5 rounded-md border p-2">
      <div className="flex gap-1.5">
        <EmojiInput value={b.text} onValue={(v) => onChange({ ...b, text: v })} placeholder="Texto do botão" aria-label="Texto do botão" className="flex-1" />
        <Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" aria-label="Remover botão" onClick={onRemove}><Trash2 className="size-4" /></Button>
      </div>
      <Input value={b.url ?? ""} onChange={(e) => onChange({ ...b, url: e.target.value.trim() || undefined })} placeholder="Link (opcional) — vazio = segue a seta" aria-label="Link do botão" className="h-8 text-xs" />
      <select value={b.color ?? ""} onChange={(e) => onChange({ ...b, color: (e.target.value || undefined) as TgBoardButton["color"] })} aria-label="Cor do botão" className="h-8 w-full rounded-md border bg-background px-2 text-xs">
        {COLORS.map((c) => <option key={c.id} value={c.id}>Cor: {c.label}</option>)}
      </select>
    </div>
  );
}

function Flag({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return <label className="flex items-center gap-2 text-sm"><Switch checked={on} onCheckedChange={set} />{label}</label>;
}

/** Mídias (até 30; até 10 por envio) e como a mensagem aparece no Telegram. */
function MediaAndStyle({ data, set, wsId }: Pick<Props, "data" | "set" | "wsId">) {
  const protectAll = !!useBoardFlow().protect_all;
  const n = (data.media ?? []).filter((m) => m.type !== "audio").length;
  return (
    <>
      <MediaList wsId={wsId} max={30} value={data.media ?? []} onChange={(v) => set({ media: v, media_for: cleanFor(data.media_for ?? {}, v) })}
        hint="Cada pessoa recebe as mídias marcadas para a VIP dela (até 10 por envio, limite do Telegram). Use &quot;Junto&quot; para pôr outra mídia no mesmo envio."
        tileExtra={(m) => <MediaTarget m={m} data={data} set={set} />}
        onAddWith={(list, from, added) => set({ media: list, media_for: { ...(data.media_for ?? {}), ...(data.media_for?.[from.url]?.length ? { [added.url]: data.media_for[from.url] } : {}) } })} />
      <fieldset className="space-y-2 rounded-md border p-2">
        <legend className="px-1 text-xs font-medium">Como aparece no Telegram</legend>
        <Flag label="Texto em cima da mídia" on={data.text_pos === "acima"} set={(v) => set({ text_pos: v ? "acima" : "abaixo" })} />
        {n > 1 && <Flag label="Mídias juntas uma embaixo da outra (em vez de álbum lado a lado)" on={data.media_mode === "soltas"} set={(v) => set({ media_mode: v ? "soltas" : "album" })} />}
        <Flag label="Mídia com spoiler (borrada até tocar)" on={!!data.media_spoiler} set={(v) => set({ media_spoiler: v })} />
        {protectAll ? <p className="text-xs text-success">🔒 Proteção ligada para o fluxo todo (botão &quot;Proteger tudo&quot; no topo do quadro).</p> : <Flag label="Proteger (não deixa encaminhar, salvar nem copiar)" on={!!data.protect} set={(v) => set({ protect: v })} />}
        <Flag label="Sem prévia do link no texto" on={!!data.no_preview} set={(v) => set({ no_preview: v })} />
        <p className="text-[11px] text-muted-foreground">Uma mídia com texto de até 1024 letras vai na mesma mensagem (com os botões). Álbum ou texto maior: o texto e os botões vão numa mensagem logo {data.text_pos === "acima" ? "antes" : "depois"}.</p>
      </fieldset>
    </>
  );
}

function MessageEditor({ flow, data, set, wsId }: Props) {
  const btns = data.buttons ?? [];
  return (
    <>
      <MediaAndStyle data={data} set={set} wsId={wsId} />
      <MessageField id="bd-text" label="Texto" value={data.text ?? ""} onChange={(v) => set({ text: v })} vars={VARS} rows={5} />
      <div className="space-y-2">
        <Label>Botões</Label>
        {btns.map((b, i) => <ButtonRow key={b.id} b={b} onChange={(nb) => set({ buttons: btns.map((x, j) => (j === i ? nb : x)) })} onRemove={() => set({ buttons: btns.filter((_, j) => j !== i) })} />)}
        <Button type="button" size="sm" variant="outline" onClick={() => set({ buttons: [...btns, { id: shortId(), text: "" }] })}><Plus className="size-4" />Adicionar botão</Button>
        <p className="text-xs text-muted-foreground">Botão sem link ganha uma bolinha no bloco: puxe a seta dela até o próximo passo. A saída &quot;em seguida&quot; manda o próximo bloco logo depois, sem clique.</p>
      </div>
      <details className="rounded-md border p-2 text-sm" open={!!data.offer_ids?.length}>
        <summary className="cursor-pointer font-medium">Planos neste bloco (opcional)</summary>
        <p className="my-1 text-xs text-muted-foreground">Botão de plano mostra o preço e gera o PIX. Dá para misturar planos e botões no mesmo bloco.</p>
        <PlansPicker flow={flow} data={data} set={set} />
      </details>
    </>
  );
}

/** Botões a mais no bloco de planos (ex.: "🎁 Monte seu combo"): cada um ganha sua bolinha para ligar em outro bloco. */
function ExtraButtons({ data, set }: Pick<Props, "data" | "set">) {
  const btns = data.buttons ?? [];
  return (
    <div className="space-y-2">
      <Label>Botões extras (ex.: combos)</Label>
      {btns.map((b, i) => <ButtonRow key={b.id} b={b} onChange={(nb) => set({ buttons: btns.map((x, j) => (j === i ? nb : x)) })} onRemove={() => set({ buttons: btns.filter((_, j) => j !== i) })} />)}
      <Button type="button" size="sm" variant="outline" onClick={() => set({ buttons: [...btns, { id: shortId(), text: "🎁 Monte seu combo" }] })}><Plus className="size-4" />Adicionar botão</Button>
      <p className="text-xs text-muted-foreground">Ligue a bolinha do botão no bloco &quot;Monte seu combo&quot; (ou em qualquer outro passo).</p>
    </div>
  );
}

/** Downsell que segue a VIP escolhida (um texto para todas as VIPs). */
function DynamicToggle({ data, set }: Pick<Props, "data" | "set">) {
  return (
    <fieldset className="space-y-2 rounded-md border p-2">
      <label className="flex items-center gap-2 text-sm"><Switch checked={!!data.dynamic} onCheckedChange={(v) => set({ dynamic: v })} />Seguir a VIP que a pessoa abriu</label>
      <p className="text-[11px] text-muted-foreground">Um downsell só para todas as VIPs: oferece o plano vitalício da última tela de planos que a pessoa abriu, com o desconto abaixo. No texto use {"{vip}"} (ou {"{VIP}"} em maiúsculas), {"{produto}"}, {"{valor}"} e {"{de}"}. Ligue a bolinha do botão no PIX.</p>
      {data.dynamic && <div className="space-y-1"><Label htmlFor="bd-buy">Texto do botão</Label><EmojiInput id="bd-buy" value={data.buy_text ?? ""} onValue={(v) => set({ buy_text: v })} placeholder="{produto} · {valor}" /></div>}
    </fieldset>
  );
}

const DYN_VARS = [...VARS, "vip", "VIP", "produto", "valor", "de"];

function PlansEditor({ flow, type, data, set, wsId }: Props) {
  const dyn = type === "downsell" && !!data.dynamic;
  return (
    <>
      {type === "downsell" && <DynamicToggle data={data} set={set} />}
      {!dyn && <PlansPicker flow={flow} data={data} set={set} />}
      {type === "plans" && <div className="space-y-1"><Label htmlFor="bd-vip">Nome da VIP (vai no {"{vip}"} dos downsells)</Label><Input id="bd-vip" value={data.vip_name ?? ""} onChange={(e) => set({ vip_name: e.target.value || undefined })} placeholder="Vazio = texto do botão que a pessoa tocou" className="h-9" /></div>}
      {type === "downsell" && <Num id="bd-disc" label="Desconto (%)" value={Number(data.discount ?? 0)} max={90} onChange={(n) => set({ discount: n })} />}
      <MessageField id="bd-text" label="Texto acima dos planos" value={data.text ?? ""} onChange={(v) => set({ text: v })} vars={dyn ? DYN_VARS : VARS} rows={3} />
      {!dyn && <label className="flex items-center gap-2 text-sm"><Switch checked={data.list_plans === true} onCheckedChange={(v) => set({ list_plans: v })} />Listar os planos também no texto (desligado = só nos botões)</label>}
      {type === "plans" && <ExtraButtons data={data} set={set} />}
      <MediaAndStyle data={data} set={set} wsId={wsId} />
    </>
  );
}

const YES_PH: Record<string, string> = { true: "✅ Quero os {quantidade} por {valor}", false: "✅ Sim, quero" };
const ROLE_OF: Partial<Record<TgBoardKind, "bump" | "upsell">> = { bump: "bump" };
const PACK_VARS = [...VARS, "produtos", "quantidade", "valor", "de"];
const ONE_VARS = [...VARS, "produto", "valor"];

function YesNo({ data, set, pack }: Pick<Props, "data" | "set"> & { pack: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="space-y-1"><Label htmlFor="bd-yes">Botão sim</Label><EmojiInput id="bd-yes" value={data.yes_text ?? ""} onValue={(v) => set({ yes_text: v })} placeholder={YES_PH[String(pack)]} /></div>
      <div className="space-y-1"><Label htmlFor="bd-no">Botão não</Label><EmojiInput id="bd-no" value={data.no_text ?? ""} onValue={(v) => set({ no_text: v })} placeholder="Não, obrigado" /></div>
    </div>
  );
}

function OfferEditor({ flow, type, data, set, wsId }: Props) {
  const pack = type === "upsell" && isPack(data);
  const one = type === "upsell" && !pack;
  return (
    <>
      {type === "upsell" && <UpsellMode data={data} set={set} />}
      {pack ? <UpsellPackFields flow={flow} data={data} set={set} /> : <OfferPicker flow={flow} role={ROLE_OF[type] ?? "upsell"} data={data} set={set} />}
      {one && <Num id="bd-disc" label="Desconto (%)" value={Number(data.discount ?? 0)} max={90} onChange={(n) => set({ discount: n })} />}
      <MessageField id="bd-text" label="Mensagem" value={data.text ?? ""} onChange={(v) => set({ text: v })} vars={pack ? PACK_VARS : ONE_VARS} rows={pack ? 6 : 3} />
      <YesNo data={data} set={set} pack={pack} />
      <MediaAndStyle data={data} set={set} wsId={wsId} />
    </>
  );
}

/** Combo como order bump (entre o plano escolhido e o PIX). */
function BumpMode({ data, set }: Pick<Props, "data" | "set">) {
  return (
    <fieldset className="space-y-2 rounded-md border p-2">
      <label className="flex items-center gap-2 text-sm"><Switch checked={!!data.as_bump} onCheckedChange={(v) => set({ as_bump: v, ...(v ? { as_upsell: false } : {}) })} />Usar como order bump</label>
      <p className="text-[11px] text-muted-foreground">Ligue o botão do plano neste bloco e a saída &quot;Finalizou&quot; no PIX. O plano escolhido entra no preço e no desconto, mas não aparece na lista; o que a pessoa já tem também não. A quantidade das faixas conta o plano dela (2 = ela + 1 grupo). No texto, {"{produto}"} é o plano escolhido.</p>
      {data.as_bump && <label className="flex items-center gap-2 text-sm"><Switch checked={!!data.extras_only} onCheckedChange={(v) => set({ extras_only: v })} />Desconto só nos grupos novos (o plano escolhido mantém o preço dele; use depois de downsell)</label>}
      {data.as_bump && <div className="space-y-1"><Label htmlFor="bd-skip">Botão de seguir só com o plano</Label><EmojiInput id="bd-skip" value={data.skip_text ?? ""} onValue={(v) => set({ skip_text: v })} placeholder="➡️ Não, quero só o meu plano" /></div>}
    </fieldset>
  );
}

/** Combo: itens, "só um destes", faixas de desconto e texto do botão de finalizar. */
function ComboEditor({ flow, data, set, wsId }: Props) {
  const offers = useOffers().data ?? [];
  return (
    <>
      <PlansPicker flow={flow} data={data} set={set} />
      <ComboRules value={data} set={set} offers={offers} idPrefix="bd" />
      <label className="flex items-center gap-2 text-sm"><Switch checked={!!data.as_upsell} onCheckedChange={(v) => set({ as_upsell: v, ...(v ? { as_bump: false } : {}) })} />Oferta depois da compra (esconde o que a pessoa já tem e conta como upsell)</label>
      <BumpMode data={data} set={set} />
      <label className="flex items-center gap-2 text-sm"><Switch checked={!!data.preview_eye} onCheckedChange={(v) => set({ preview_eye: v })} />👁 Prévia ao lado de cada item (abre a tela da VIP com &quot;Voltar ao combo&quot;)</label>
      <ComboButtons data={data} set={set} />
      {data.preview_eye && <p className="text-[11px] text-muted-foreground">Um botão 👁 no fim abre a escolha do grupo (1️⃣ 2️⃣ 3️⃣…, 3 por linha + voltar). Cada número mostra o texto e as mídias da tela daquele grupo.</p>}
      <MessageField id="bd-text" label="Texto" value={data.text ?? ""} onChange={(v) => set({ text: v })} vars={VARS} rows={3} />
      <MediaAndStyle data={data} set={set} wsId={wsId} />
    </>
  );
}

function Editor(p: Props) {
  if (p.type === "message") return <MessageEditor {...p} />;
  if (p.type === "plans" || p.type === "downsell") return <PlansEditor {...p} />;
  if (p.type === "combo") return <ComboEditor {...p} />;
  if (p.type === "bump" || p.type === "upsell") return <OfferEditor {...p} />;
  if (p.type === "pix") return (<>
    <Num id="bd-unpaid" label="Saída &quot;não pagou&quot; depois de (minutos)" value={Number(p.data.unpaid_min ?? 30)} onChange={(n) => p.set({ unpaid_min: Math.max(1, n) })} help="Se pagar antes, a recuperação não é enviada." />
    <PixBlockSettings flow={p.flow} wsId={p.wsId} />
  </>);
  if (p.type === "delay") {
    return (
      <>
        <Num id="bd-min" label="Esperar (minutos)" value={Number(p.data.minutes ?? 0)} max={43200} onChange={(n) => p.set({ minutes: n })} help="0 = na hora. 60 = 1 hora. 1440 = 1 dia." />
        <label className="flex items-center gap-2 text-sm"><Switch checked={p.data.only_if_not_bought !== false} onCheckedChange={(c) => p.set({ only_if_not_bought: c })} />Só continua se a pessoa ainda não comprou</label>
        <label className="flex items-center gap-2 text-sm"><Switch checked={!!p.data.restart} onCheckedChange={(c) => p.set({ restart: c })} />Recomeçar a sequência (cancela as outras esperas desta pessoa; use na primeira espera)</label>
      </>
    );
  }
  return <p className="text-sm text-muted-foreground">Ligue a bolinha deste bloco em tudo que deve acontecer quando a pessoa manda /start. Pode ligar em mais de um.</p>;
}

/** Painel lateral: configura o bloco selecionado (nada de pop-up). */
/** Editar ou ver a prévia no celular. */
function ModeTabs({ preview, setPreview }: { preview: boolean; setPreview: (v: boolean) => void }) {
  return (
    <div role="tablist" aria-label="Modo do painel" className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
      <button type="button" role="tab" aria-selected={!preview} onClick={() => setPreview(false)} className={`flex items-center justify-center gap-1.5 rounded px-2 py-1 text-sm ${!preview ? "bg-background shadow-sm" : ""}`}><Pencil className="size-3.5" />Editar</button>
      <button type="button" role="tab" aria-selected={preview} onClick={() => setPreview(true)} className={`flex items-center justify-center gap-1.5 rounded px-2 py-1 text-sm ${preview ? "bg-background shadow-sm" : ""}`}><Eye className="size-3.5" />Prévia no celular</button>
    </div>
  );
}

export function Inspector({ onClose, onDelete, preview, setPreview, ...p }: Props & { onClose: () => void; onDelete: () => void; preview: boolean; setPreview: (v: boolean) => void }) {
  const def = tgBlock(p.type);
  if (preview) return (
    <aside className="w-[360px] shrink-0 space-y-4 overflow-y-auto border-l bg-card p-4" aria-label="Prévia do bloco">
      <div className="flex items-center gap-2">
        <span className="size-3 rounded-full" style={{ background: def.color }} />
        <p className="font-heading font-semibold">{p.data.label || def.label}</p>
        <Button type="button" size="icon" variant="ghost" className="ml-auto size-8" aria-label="Fechar" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <ModeTabs preview={preview} setPreview={setPreview} />
      <BlockPreview flow={p.flow} wsId={p.wsId} type={p.type} data={p.data} />
    </aside>
  );
  return (
    <aside className="w-[360px] shrink-0 space-y-4 overflow-y-auto border-l bg-card p-4" aria-label="Configurar bloco">
      <div className="flex items-center gap-2">
        <span className="size-3 rounded-full" style={{ background: def.color }} />
        <p className="font-heading font-semibold">{def.label}</p>
        <Button type="button" size="icon" variant="ghost" className="ml-auto size-8" aria-label="Fechar" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <ModeTabs preview={preview} setPreview={setPreview} />
      <p className="text-xs text-muted-foreground">{def.hint}</p>
      <div className="space-y-1"><Label htmlFor="bd-label">Nome no quadro</Label><EmojiInput id="bd-label" value={p.data.label ?? ""} onValue={(v) => p.set({ label: v })} placeholder={def.label} /></div>
      <Editor {...p} />
      {p.type !== "start" && <Button type="button" variant="outline" className="w-full text-destructive" onClick={onDelete}><Trash2 className="size-4" />Apagar bloco</Button>}
    </aside>
  );
}
