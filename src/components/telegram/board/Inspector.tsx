import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { TgFlow } from "@/integrations/supabase/types";
import { useOffers } from "@/hooks/useTelegram";
import { shortId, tgBlock, type TgBoardButton, type TgBoardData, type TgBoardKind } from "@/lib/tgBoard";
import { MediaList, MessageField } from "../flow/Fields";
import { EmojiInput } from "@/components/common/Emoji";
import { OfferPicker, PlansPicker } from "./OfferPickers";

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

/** Mídias (até 10) e como a mensagem aparece no Telegram. */
function MediaAndStyle({ data, set, wsId }: Pick<Props, "data" | "set" | "wsId">) {
  const n = (data.media ?? []).filter((m) => m.type !== "audio").length;
  return (
    <>
      <MediaList wsId={wsId} max={10} value={data.media ?? []} onChange={(v) => set({ media: v })} />
      <fieldset className="space-y-2 rounded-md border p-2">
        <legend className="px-1 text-xs font-medium">Como aparece no Telegram</legend>
        <Flag label="Texto em cima da mídia" on={data.text_pos === "acima"} set={(v) => set({ text_pos: v ? "acima" : "abaixo" })} />
        {n > 1 && <Flag label="Mídias soltas (uma por mensagem, em vez de álbum)" on={data.media_mode === "soltas"} set={(v) => set({ media_mode: v ? "soltas" : "album" })} />}
        <Flag label="Mídia com spoiler (borrada até tocar)" on={!!data.media_spoiler} set={(v) => set({ media_spoiler: v })} />
        <Flag label="Proteger (não deixa encaminhar nem salvar)" on={!!data.protect} set={(v) => set({ protect: v })} />
        <Flag label="Sem prévia do link no texto" on={!!data.no_preview} set={(v) => set({ no_preview: v })} />
        <p className="text-[11px] text-muted-foreground">Uma mídia com texto de até 1024 letras vai na mesma mensagem (com os botões). Álbum ou texto maior: o texto e os botões vão numa mensagem logo {data.text_pos === "acima" ? "antes" : "depois"}.</p>
      </fieldset>
    </>
  );
}

function MessageEditor({ data, set, wsId }: Props) {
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
    </>
  );
}

function PlansEditor({ flow, type, data, set, wsId }: Props) {
  return (
    <>
      <PlansPicker flow={flow} data={data} set={set} />
      {type === "downsell" && <Num id="bd-disc" label="Desconto (%)" value={Number(data.discount ?? 0)} max={90} onChange={(n) => set({ discount: n })} />}
      <MessageField id="bd-text" label="Texto acima dos planos" value={data.text ?? ""} onChange={(v) => set({ text: v })} vars={VARS} rows={3} />
      <MediaAndStyle data={data} set={set} wsId={wsId} />
    </>
  );
}

function OfferEditor({ flow, type, data, set, wsId }: Props) {
  return (
    <>
      <OfferPicker flow={flow} role={type === "bump" ? "bump" : "upsell"} data={data} set={set} />
      {type === "upsell" && <Num id="bd-disc" label="Desconto (%)" value={Number(data.discount ?? 0)} max={90} onChange={(n) => set({ discount: n })} />}
      <MessageField id="bd-text" label="Mensagem" value={data.text ?? ""} onChange={(v) => set({ text: v })} vars={[...VARS, "produto", "valor"]} rows={3} />
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1"><Label htmlFor="bd-yes">Botão sim</Label><EmojiInput id="bd-yes" value={data.yes_text ?? ""} onValue={(v) => set({ yes_text: v })} placeholder="✅ Sim, quero" /></div>
        <div className="space-y-1"><Label htmlFor="bd-no">Botão não</Label><EmojiInput id="bd-no" value={data.no_text ?? ""} onValue={(v) => set({ no_text: v })} placeholder="Não, obrigado" /></div>
      </div>
      <MediaAndStyle data={data} set={set} wsId={wsId} />
    </>
  );
}

/** Combo: itens, "só um destes", faixas de desconto e texto do botão de finalizar. */
function ComboEditor({ flow, data, set, wsId }: Props) {
  const offers = useOffers().data ?? [];
  const ids = data.offer_ids ?? [];
  const ex = data.exclusive ?? [];
  const tiers = data.tiers ?? [];
  const setTier = (i: number, t: { min: number; pct: number }) => set({ tiers: tiers.map((x, j) => (j === i ? t : x)) });
  return (
    <>
      <PlansPicker flow={flow} data={data} set={set} />
      {ids.length > 1 && (
        <fieldset className="space-y-1 rounded-md border p-2">
          <legend className="px-1 text-xs font-medium">Só dá para marcar um destes</legend>
          <p className="text-[11px] text-muted-foreground">Ex.: Acervo mensal, trimestral e vitalício. Marcar um desmarca os outros.</p>
          {ids.map((id) => (
            <label key={id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={ex.includes(id)} onChange={() => set({ exclusive: ex.includes(id) ? ex.filter((x) => x !== id) : [...ex, id] })} />
              {offers.find((o) => o.id === id)?.name ?? "plano"}
            </label>
          ))}
        </fieldset>
      )}
      <fieldset className="space-y-1.5 rounded-md border p-2">
        <legend className="px-1 text-xs font-medium">Desconto por quantidade</legend>
        {tiers.map((t, i) => (
          <div key={i} className="flex items-center gap-1.5 text-sm">
            <Input type="number" min={1} value={t.min} onChange={(e) => setTier(i, { ...t, min: Math.max(1, Number(e.target.value) || 1) })} className="h-8 w-16" aria-label="Itens" />
            <span>itens ou mais =</span>
            <Input type="number" min={0} max={90} value={t.pct} onChange={(e) => setTier(i, { ...t, pct: Math.min(90, Math.max(0, Number(e.target.value) || 0)) })} className="h-8 w-16" aria-label="Desconto" />
            <span>%</span>
            <Button type="button" size="icon" variant="ghost" className="size-7" aria-label="Remover faixa" onClick={() => set({ tiers: tiers.filter((_, j) => j !== i) })}><Trash2 className="size-3.5" /></Button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => set({ tiers: [...tiers, { min: (tiers.at(-1)?.min ?? 1) + 1, pct: (tiers.at(-1)?.pct ?? 0) + 5 }] })}><Plus className="size-4" />Faixa</Button>
      </fieldset>
      <div className="space-y-1"><Label htmlFor="bd-finish">Botão de finalizar</Label><EmojiInput id="bd-finish" value={data.finish_text ?? ""} onValue={(v) => set({ finish_text: v })} placeholder="💰 Finalizar" /></div>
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
  if (p.type === "pix") return <Num id="bd-unpaid" label="Saída &quot;não pagou&quot; depois de (minutos)" value={Number(p.data.unpaid_min ?? 30)} onChange={(n) => p.set({ unpaid_min: Math.max(1, n) })} help="Se pagar antes, a recuperação não é enviada." />;
  if (p.type === "delay") {
    return (
      <>
        <Num id="bd-min" label="Esperar (minutos)" value={Number(p.data.minutes ?? 0)} max={43200} onChange={(n) => p.set({ minutes: n })} help="0 = na hora. 60 = 1 hora. 1440 = 1 dia." />
        <label className="flex items-center gap-2 text-sm"><Switch checked={p.data.only_if_not_bought !== false} onCheckedChange={(c) => p.set({ only_if_not_bought: c })} />Só continua se a pessoa ainda não comprou</label>
      </>
    );
  }
  return <p className="text-sm text-muted-foreground">Ligue a bolinha deste bloco em tudo que deve acontecer quando a pessoa manda /start. Pode ligar em mais de um.</p>;
}

/** Painel lateral: configura o bloco selecionado (nada de pop-up). */
export function Inspector({ onClose, onDelete, ...p }: Props & { onClose: () => void; onDelete: () => void }) {
  const def = tgBlock(p.type);
  return (
    <aside className="w-[360px] shrink-0 space-y-4 overflow-y-auto border-l bg-card p-4" aria-label="Configurar bloco">
      <div className="flex items-center gap-2">
        <span className="size-3 rounded-full" style={{ background: def.color }} />
        <p className="font-heading font-semibold">{def.label}</p>
        <Button type="button" size="icon" variant="ghost" className="ml-auto size-8" aria-label="Fechar" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <p className="text-xs text-muted-foreground">{def.hint}</p>
      <div className="space-y-1"><Label htmlFor="bd-label">Nome no quadro</Label><EmojiInput id="bd-label" value={p.data.label ?? ""} onValue={(v) => p.set({ label: v })} placeholder={def.label} /></div>
      <Editor {...p} />
      {p.type !== "start" && <Button type="button" variant="outline" className="w-full text-destructive" onClick={onDelete}><Trash2 className="size-4" />Apagar bloco</Button>}
    </aside>
  );
}
