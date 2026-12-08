import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmojiInput } from "@/components/common/Emoji";
import type { TgOffer } from "@/integrations/supabase/types";
import { OfferTag } from "@/components/telegram/OfferTag";
import type { ComboRulesData } from "@/lib/tgBoard";

type Props = { value: ComboRulesData & { offer_ids?: string[] }; set: (p: Partial<ComboRulesData>) => void; offers: TgOffer[]; idPrefix: string; /** Pacote de upsell: só o preço (sem "só um destes" nem botão de finalizar). */ pack?: boolean };

const MODES: { id: "pct" | "fixed"; label: string; help: string }[] = [
  { id: "pct", label: "Desconto em %", help: "Ex.: 2 itens = 10% off, 3 itens = 15% off." },
  { id: "fixed", label: "Valor fechado", help: "Ex.: 2 grupos por R$29,90, 3 por R$39,90. Vale para a quantidade exata." },
];

function Exclusive({ value, set, offers }: Props) {
  const ids = value.offer_ids ?? [];
  const ex = value.exclusive ?? [];
  if (ids.length < 2) return null;
  return (
    <fieldset className="space-y-1 rounded-md border p-2">
      <legend className="px-1 text-xs font-medium">Só dá para marcar um destes</legend>
      <p className="text-[11px] text-muted-foreground">Ex.: Acervo mensal, trimestral e vitalício. Marcar um desmarca os outros.</p>
      {ids.map((id) => (
        <label key={id} className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={ex.includes(id)} onChange={() => set({ exclusive: ex.includes(id) ? ex.filter((x) => x !== id) : [...ex, id] })} />
          <OfferTag tag={offers.find((o) => o.id === id)?.tag} />{offers.find((o) => o.id === id)?.name ?? "plano"}
        </label>
      ))}
    </fieldset>
  );
}

function PctTiers({ value, set }: Props) {
  const tiers = value.tiers ?? [];
  const put = (i: number, t: { min: number; pct: number }) => set({ tiers: tiers.map((x, j) => (j === i ? t : x)) });
  return (
    <>
      {tiers.map((t, i) => (
        <div key={i} className="flex items-center gap-1.5 text-sm">
          <Input type="number" min={1} value={t.min} onChange={(e) => put(i, { ...t, min: Math.max(1, Number(e.target.value) || 1) })} className="h-8 w-16" aria-label="Itens" />
          <span>itens ou mais =</span>
          <Input type="number" min={0} max={90} value={t.pct} onChange={(e) => put(i, { ...t, pct: Math.min(90, Math.max(0, Number(e.target.value) || 0)) })} className="h-8 w-16" aria-label="Desconto" />
          <span>%</span>
          <Button type="button" size="icon" variant="ghost" className="size-7" aria-label="Remover faixa" onClick={() => set({ tiers: tiers.filter((_, j) => j !== i) })}><Trash2 className="size-3.5" /></Button>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => set({ tiers: [...tiers, { min: (tiers.at(-1)?.min ?? 1) + 1, pct: (tiers.at(-1)?.pct ?? 0) + 5 }] })}><Plus className="size-4" />Faixa</Button>
    </>
  );
}

function FixedPrices({ value, set }: Props) {
  const prices = value.prices ?? [];
  const put = (i: number, p: { qty: number; price: number }) => set({ prices: prices.map((x, j) => (j === i ? p : x)) });
  return (
    <>
      {prices.map((p, i) => (
        <div key={i} className="flex items-center gap-1.5 text-sm">
          <Input type="number" min={1} value={p.qty} onChange={(e) => put(i, { ...p, qty: Math.max(1, Number(e.target.value) || 1) })} className="h-8 w-16" aria-label="Quantidade" />
          <span>itens por R$</span>
          <Input type="number" min={0} step="0.01" value={p.price} onChange={(e) => put(i, { ...p, price: Math.max(0, Number(e.target.value) || 0) })} className="h-8 w-24" aria-label="Valor" />
          <Button type="button" size="icon" variant="ghost" className="size-7" aria-label="Remover valor" onClick={() => set({ prices: prices.filter((_, j) => j !== i) })}><Trash2 className="size-3.5" /></Button>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => set({ prices: [...prices, { qty: (prices.at(-1)?.qty ?? 1) + 1, price: 0 }] })}><Plus className="size-4" />Quantidade</Button>
      <p className="text-[11px] text-muted-foreground">Quantidade sem valor cadastrado sai pela soma normal dos itens.</p>
    </>
  );
}

/** Regras do combo (iguais no Quadro e na aba Planos): só um destes, % ou valor fechado e o botão de finalizar. */
export function ComboRules(p: Props) {
  const mode = p.value.price_mode ?? "pct";
  return (
    <div className="space-y-3">
      {!p.pack && <Exclusive {...p} />}
      <fieldset className="space-y-1.5 rounded-md border p-2">
        <legend className="px-1 text-xs font-medium">Preço por quantidade</legend>
        <div role="radiogroup" aria-label="Como cobrar o combo" className="flex flex-wrap gap-1">
          {MODES.map((m) => (
            <Button key={m.id} type="button" size="sm" role="radio" aria-checked={mode === m.id} variant={mode === m.id ? "default" : "outline"} onClick={() => p.set({ price_mode: m.id })}>{m.label}</Button>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground">{MODES.find((m) => m.id === mode)?.help}</p>
        {mode === "fixed" ? <FixedPrices {...p} /> : <PctTiers {...p} />}
      </fieldset>
      {!p.pack && (
        <div className="space-y-1">
          <Label htmlFor={`${p.idPrefix}-finish`}>Botão de finalizar</Label>
          <EmojiInput id={`${p.idPrefix}-finish`} value={p.value.finish_text ?? ""} onValue={(v) => p.set({ finish_text: v })} placeholder="💰 Finalizar" />
        </div>
      )}
    </div>
  );
}
