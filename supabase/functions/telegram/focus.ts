// "Foco": a VIP/tela que a pessoa abriu por último no quadro (ex.: tocou em "🔥 BBC" e viu os planos dela).
// O downsell "segue a VIP escolhida" usa isso: mesmo texto para todas, com {vip} e o preço do vitalício daquela VIP.
// Fica na coluna tg_board_state.focus, separada do carrinho (ctx), para não sumir quando o carrinho muda.
import { db } from "./db.ts";
import type { Offer } from "./plans.ts";

export type Focus = { offers: string[]; label: string; /** Bloco (tela de planos) que a pessoa abriu. */ node?: string };

export async function getFocus(leadId: string, flowId: string): Promise<Focus | null> {
  const { data } = await db.from("tg_board_state").select("focus").eq("lead_id", leadId).eq("flow_id", flowId).maybeSingle();
  return (data?.focus as Focus | null) ?? null;
}

export async function setFocus(leadId: string, flowId: string, focus: Focus) {
  await db.from("tg_board_state").upsert({ lead_id: leadId, flow_id: flowId, focus });
}

/** Tira emoji/símbolos do começo e do fim: "🔥 BBC e Interracial 🔥" → "BBC e Interracial". */
export const cleanLabel = (t: string) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);

/** O plano vitalício da VIP (sem prazo); se não tiver, o mais caro. */
export function lifetimeOf(offers: Offer[]): Offer | undefined {
  const life = offers.filter((o) => o.access_days == null);
  return [...(life.length ? life : offers)].sort((a, b) => Number(b.price) - Number(a.price))[0];
}

/** Variáveis {vip} (como está no botão, sem o emoji) e {VIP} (em maiúsculas). */
export const focusVars = (f: Focus | null) => ({ vip: f?.label ?? "VIP", VIP: (f?.label ?? "VIP").toLocaleUpperCase("pt-BR") });

/** Mídias do bloco para esta pessoa: as marcadas "só para tal VIP" saem apenas para quem abriu aquela VIP. */
export async function mediaForFocus<T extends { url: string }>(media: T[], only: Record<string, string[]> | undefined, leadId: string, flowId: string): Promise<T[]> {
  if (!only || !Object.values(only).some((v) => v?.length)) return media;
  const node = (await getFocus(leadId, flowId))?.node;
  return media.filter((m) => !only[m.url]?.length || (!!node && only[m.url].includes(node)));
}
