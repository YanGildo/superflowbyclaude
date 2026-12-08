import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { EmojiInput } from "@/components/common/Emoji";
import { useOffers } from "@/hooks/useTelegram";
import type { TgComboSettings, TgFlow } from "@/integrations/supabase/types";
import { comboTotal } from "@/lib/tgBoard";
import { brl } from "@/lib/format";
import { ComboRules } from "../ComboRules";
import { Card, MessageField } from "./Fields";
import { OfferTag } from "@/components/telegram/OfferTag";
import type { SectionProps } from "./SettingsSections";

/** Exemplo do total para 2, 3, 4 e 5 itens (com os primeiros itens do combo). */
function Examples({ c, prices }: { c: TgComboSettings; prices: number[] }) {
  const counts = [2, 3, 4, 5].filter((n) => n <= prices.length);
  if (!counts.length) return null;
  return (
    <ul className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
      {counts.map((n) => {
        const p = comboTotal(c, prices.slice(0, n));
        return <li key={n}>{n} itens: <b className="text-foreground">{brl(p.total)}</b>{p.total < p.full ? <> (de {brl(p.full)})</> : null}</li>;
      })}
    </ul>
  );
}

/** Combo "monte o seu" no formulário: o mesmo do bloco do Quadro. Aparece como botão embaixo dos planos. */
export function ComboCard({ s, set, flow }: SectionProps & { flow: TgFlow }) {
  const offers = (useOffers().data ?? []).filter((o) => o.flow_id === flow.id && ["plano", "pack"].includes(o.role ?? "plano") && o.active);
  const c = s.combo ?? {};
  const put = (p: Partial<TgComboSettings>) => set({ combo: { ...c, ...p } });
  const ids = c.offer_ids ?? [];
  const chosen = ids.map((id) => offers.find((o) => o.id === id)).filter(Boolean).map((o) => Number(o?.price ?? 0));
  return (
    <Card title="Combo: monte o seu" description="Um botão embaixo dos planos abre a lista: a pessoa marca os grupos que quer e o preço muda pela quantidade. O mesmo do bloco &quot;Monte seu combo&quot; do Quadro.">
      <label className="flex items-center gap-2 text-sm"><Switch checked={!!c.enabled} onCheckedChange={(v) => put({ enabled: v })} />Mostrar o botão de combo</label>
      {c.enabled && (
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="cmb-btn">Texto do botão</Label>
            <EmojiInput id="cmb-btn" value={c.button_text ?? ""} onValue={(v) => put({ button_text: v })} placeholder="🎁 Monte seu combo" />
          </div>
          <fieldset className="space-y-1 rounded-md border p-2">
            <legend className="px-1 text-xs font-medium">Itens que a pessoa pode marcar</legend>
            {offers.map((o) => (
              <label key={o.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-primary" checked={ids.includes(o.id)} onChange={() => put({ offer_ids: ids.includes(o.id) ? ids.filter((x) => x !== o.id) : [...ids, o.id] })} />
                <OfferTag tag={o.tag} />{o.name} · {brl(Number(o.price))}
              </label>
            ))}
            {!offers.length && <p className="text-xs text-muted-foreground">Crie os planos acima primeiro.</p>}
          </fieldset>
          <ComboRules value={c} set={put} offers={offers} idPrefix="cmb" />
          <Examples c={c} prices={chosen} />
          <MessageField id="cmb-text" label="Texto da lista" value={c.text ?? ""} onChange={(v) => put({ text: v })} vars={["nome", "saudacao"]}
            placeholder="Monte seu combo 👇 Marque os grupos que quiser:" rows={3} />
        </div>
      )}
    </Card>
  );
}
