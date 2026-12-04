import { Link } from "react-router-dom";
import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { brl, useOffers } from "@/hooks/useTelegram";
import { shortId, tgBlock, type TgBoardButton, type TgBoardData, type TgBoardKind } from "@/lib/tgBoard";
import { MediaList, MessageField } from "../flow/Fields";

type Props = { flowId: string; wsId: string; type: TgBoardKind; data: TgBoardData; set: (p: Partial<TgBoardData>) => void };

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
        <Input value={b.text} onChange={(e) => onChange({ ...b, text: e.target.value })} placeholder="Texto do botão" aria-label="Texto do botão" className="h-8" />
        <Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" aria-label="Remover botão" onClick={onRemove}><Trash2 className="size-4" /></Button>
      </div>
      <Input value={b.url ?? ""} onChange={(e) => onChange({ ...b, url: e.target.value.trim() || undefined })} placeholder="Link (opcional) — vazio = segue a seta" aria-label="Link do botão" className="h-8 text-xs" />
      <select value={b.color ?? ""} onChange={(e) => onChange({ ...b, color: (e.target.value || undefined) as TgBoardButton["color"] })} aria-label="Cor do botão" className="h-8 w-full rounded-md border bg-background px-2 text-xs">
        {COLORS.map((c) => <option key={c.id} value={c.id}>Cor: {c.label}</option>)}
      </select>
    </div>
  );
}

function MessageEditor({ data, set, wsId }: Props) {
  const btns = data.buttons ?? [];
  return (
    <>
      <MediaList wsId={wsId} value={data.media ?? []} onChange={(v) => set({ media: v })} />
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

function PlansEditor({ flowId, type, data, set, wsId }: Props) {
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flowId && ["plano", "pack", null, undefined].includes(o.role));
  const ids = data.offer_ids ?? [];
  const toggle = (id: string) => set({ offer_ids: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id] });
  return (
    <>
      <div className="space-y-1.5">
        <Label>Planos que aparecem</Label>
        {offers.map((o) => (
          <label key={o.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ids.includes(o.id)} onChange={() => toggle(o.id)} className="size-4 accent-primary" />{o.name} <span className="ml-auto text-xs text-muted-foreground">{brl(Number(o.price))}</span></label>
        ))}
        {!offers.length && <p className="text-xs text-muted-foreground">Nenhum plano neste fluxo ainda.</p>}
        <Link to={`/telegram/fluxos?f=${flowId}&tab=planos`} className="text-xs text-primary hover:underline">Criar ou editar planos e combos (preço, dias, grupos) →</Link>
      </div>
      {type === "downsell" && <Num id="bd-disc" label="Desconto (%)" value={Number(data.discount ?? 0)} max={90} onChange={(n) => set({ discount: n })} />}
      <MediaList wsId={wsId} value={data.media ?? []} onChange={(v) => set({ media: v })} />
      <MessageField id="bd-text" label="Texto acima dos planos" value={data.text ?? ""} onChange={(v) => set({ text: v })} vars={VARS} rows={3} />
    </>
  );
}

function OfferEditor({ flowId, type, data, set, wsId }: Props) {
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flowId);
  return (
    <>
      <div className="space-y-1">
        <Label htmlFor="bd-offer">Produto oferecido</Label>
        <select id="bd-offer" value={data.offer_id ?? ""} onChange={(e) => set({ offer_id: e.target.value || undefined })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
          <option value="">Escolha…</option>
          {offers.map((o) => <option key={o.id} value={o.id}>{o.name} · {brl(Number(o.price))}</option>)}
        </select>
        <Link to={`/telegram/fluxos?f=${flowId}&tab=${type === "bump" ? "bump" : "upsell"}`} className="text-xs text-primary hover:underline">Criar produto novo →</Link>
      </div>
      {type === "upsell" && <Num id="bd-disc" label="Desconto (%)" value={Number(data.discount ?? 0)} max={90} onChange={(n) => set({ discount: n })} />}
      <MediaList wsId={wsId} value={data.media ?? []} onChange={(v) => set({ media: v })} />
      <MessageField id="bd-text" label="Mensagem" value={data.text ?? ""} onChange={(v) => set({ text: v })} vars={[...VARS, "produto", "valor"]} rows={3} />
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1"><Label htmlFor="bd-yes">Botão sim</Label><Input id="bd-yes" value={data.yes_text ?? ""} onChange={(e) => set({ yes_text: e.target.value })} placeholder="✅ Sim, quero" className="h-9" /></div>
        <div className="space-y-1"><Label htmlFor="bd-no">Botão não</Label><Input id="bd-no" value={data.no_text ?? ""} onChange={(e) => set({ no_text: e.target.value })} placeholder="Não, obrigado" className="h-9" /></div>
      </div>
    </>
  );
}

function Editor(p: Props) {
  if (p.type === "message") return <MessageEditor {...p} />;
  if (p.type === "plans" || p.type === "downsell") return <PlansEditor {...p} />;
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
    <aside className="w-[340px] shrink-0 space-y-4 overflow-y-auto border-l bg-card p-4" aria-label="Configurar bloco">
      <div className="flex items-center gap-2">
        <span className="size-3 rounded-full" style={{ background: def.color }} />
        <p className="font-heading font-semibold">{def.label}</p>
        <Button type="button" size="icon" variant="ghost" className="ml-auto size-8" aria-label="Fechar" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <p className="text-xs text-muted-foreground">{def.hint}</p>
      <div className="space-y-1"><Label htmlFor="bd-label">Nome no quadro</Label><Input id="bd-label" value={p.data.label ?? ""} onChange={(e) => p.set({ label: e.target.value })} placeholder={def.label} className="h-9" /></div>
      <Editor {...p} />
      {p.type !== "start" && <Button type="button" variant="outline" className="w-full text-destructive" onClick={onDelete}><Trash2 className="size-4" />Apagar bloco</Button>}
    </aside>
  );
}
