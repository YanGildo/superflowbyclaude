// Upsell em pacote: oferece vários grupos de uma vez, pulando os que a pessoa já comprou.
// O preço segue a mesma regra do combo (combo.ts): valor fechado pela quantidade que sobrou ou % de desconto.
// Ex.: comprou o Acervo → "Leve os outros 4 VIPs por R$39,90". Se já tinha 1 deles → 3 VIPs pelo valor cadastrado para 3.
import { db } from "./db.ts";
import { comboOffers, comboPrice, type ComboCfg } from "./combo.ts";
import { esc, brl } from "./tg.ts";
import type { Offer } from "./plans.ts";

/** Ofertas que a pessoa já pagou (plano principal + extras de combo/bump). */
export async function ownedOffers(leadId: string): Promise<Set<string>> {
  const { data } = await db.from("payments").select("offer_id,extra_offer_ids").eq("lead_id", leadId).in("status", ["pago", "teste"]).limit(200);
  return new Set((data ?? []).flatMap((p: { offer_id: string | null; extra_offer_ids: string[] | null }) => [p.offer_id, ...(p.extra_offer_ids ?? [])]).filter(Boolean) as string[]);
}

/**
 * "Ainda não tem": nem o mesmo plano, nem outro com a mesma etiqueta (o upsell costuma usar cópias dos planos,
 * com outro código e outro preço, mas é o mesmo grupo: comprou o Acervo, não oferece o Acervo de novo).
 */
export async function notOwned(leadId: string): Promise<(o: Offer) => boolean> {
  const ids = await ownedOffers(leadId);
  if (!ids.size) return () => true;
  const { data } = await db.from("offers").select("tag").in("id", [...ids]);
  const tags = new Set((data ?? []).map((o: { tag: string | null }) => o.tag?.trim().toLowerCase()).filter(Boolean));
  return (o) => !ids.has(o.id) && !(o.tag && tags.has(o.tag.trim().toLowerCase()));
}

/** Itens do pacote que ainda faltam para a pessoa, e o preço deles. */
export async function packFor(cfg: ComboCfg & { skip_owned?: boolean }, all: Offer[], leadId: string) {
  const keep = cfg.skip_owned === false ? () => true : await notOwned(leadId);
  const items = comboOffers(cfg, all).filter(keep);
  const price = comboPrice(cfg, items);
  return { items, ...price };
}

/** Variáveis do texto: {produtos} (lista), {quantidade}, {valor}, {de} (soma sem desconto), {produto} (nomes numa linha). */
export const packVars = (items: Offer[], total: number, full: number) => ({
  produtos: items.map((o) => `• <b>${esc(o.name)}</b>`).join("\n"),
  produto: items.map((o) => esc(o.name)).join(", "),
  quantidade: String(items.length),
  valor: brl(total),
  de: brl(full),
});
