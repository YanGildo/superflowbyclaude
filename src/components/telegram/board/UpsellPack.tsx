// Upsell: uma oferta só ou um pacote com vários grupos (pula o que a pessoa já tem; preço pela quantidade que sobrou).
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import type { TgFlow } from "@/integrations/supabase/types";
import { useOffers } from "@/hooks/useTelegram";
import { isPack, type TgBoardData } from "@/lib/tgBoard";
import { ComboRules } from "../ComboRules";
import { PlansPicker } from "./OfferPickers";

type P = { flow: TgFlow; data: TgBoardData; set: (p: Partial<TgBoardData>) => void };

/** Escolha entre "uma oferta" e "pacote de grupos". */
export function UpsellMode({ data, set }: Omit<P, "flow">) {
  const pack = isPack(data);
  return (
    <div role="radiogroup" aria-label="Tipo de upsell" className="grid grid-cols-2 gap-1">
      <Button type="button" size="sm" role="radio" aria-checked={!pack} variant={!pack ? "default" : "outline"} onClick={() => set({ offer_ids: undefined, price_mode: undefined, prices: undefined, tiers: undefined })}>Uma oferta</Button>
      <Button type="button" size="sm" role="radio" aria-checked={pack} variant={pack ? "default" : "outline"} onClick={() => set({ price_mode: data.price_mode ?? "fixed", offer_id: undefined })}>Pacote de grupos</Button>
    </div>
  );
}

/** Itens do pacote e o preço por quantidade. */
export function UpsellPackFields({ flow, data, set }: P) {
  const offers = useOffers().data ?? [];
  return (
    <>
      <PlansPicker flow={flow} data={data} set={set} />
      <label className="flex items-center gap-2 text-sm"><Switch checked={data.skip_owned !== false} onCheckedChange={(v) => set({ skip_owned: v })} />Não oferecer o que a pessoa já comprou</label>
      <ComboRules value={data} set={set} offers={offers} idPrefix="up" pack />
      <p className="text-[11px] text-muted-foreground">O preço segue a quantidade que sobrou para a pessoa. Ex.: 4 grupos = R$39,90; se ela já tem 1, os 3 restantes saem pelo valor de 3. Se já tem todos, o robô pula para a saída &quot;Recusou&quot;. No texto: {"{produtos}"} (lista), {"{quantidade}"}, {"{valor}"}, {"{de}"} (preço cheio).</p>
    </>
  );
}
