// Financeiro › Assinaturas: contas a pagar recorrentes marcadas como assinatura (is_subscription).
// Pagar uma cobrança cria o lançamento e a próxima (gatilho payables_on_pay); "débito automático" paga sozinho no vencimento.
import type { BillRecurrence, Payable } from "@/integrations/supabase/types";
import { localISODate, moneyInput, parseMoney } from "@/lib/format";

export type SubCycle = Exclude<BillRecurrence, "none">;
export const CYCLE_LABEL: Record<SubCycle, string> = { monthly: "Mensal", yearly: "Anual", weekly: "Semanal" };
const PER_MONTH: Record<SubCycle, number> = { monthly: 1, yearly: 1 / 12, weekly: 52 / 12 };

/** Quanto a assinatura pesa por mês (anual ÷ 12, semanal × 52 ÷ 12). */
export const monthlyOf = (p: Pick<Payable, "amount" | "recurrence">) =>
  p.recurrence === "none" ? 0 : Number(p.amount) * PER_MONTH[p.recurrence as SubCycle];

export const isActive = (p: Payable) => p.status !== "cancelado" && p.recurrence !== "none";

/** Dias até a próxima cobrança (negativo = atrasada). */
export function daysUntil(date: string, today = localISODate()) {
  return Math.round((new Date(`${date}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86_400_000);
}

export function dueText(p: Payable, today = localISODate()) {
  const d = daysUntil(p.due_date, today);
  if (d < 0) return `Venceu há ${-d} dia${d === -1 ? "" : "s"}`;
  if (d === 0) return "Cobra hoje";
  if (d === 1) return "Cobra amanhã";
  return `Cobra em ${d} dias`;
}

/** Sugestões para cadastrar rápido (só o nome e o ciclo; o valor você confere na sua fatura). */
export const SUB_PRESETS: { title: string; cycle: SubCycle; link?: string }[] = [
  { title: "Claude", cycle: "monthly", link: "https://claude.ai" },
  { title: "ChatGPT", cycle: "monthly", link: "https://chatgpt.com" },
  { title: "ElevenLabs", cycle: "monthly", link: "https://elevenlabs.io" },
  { title: "Telegram Premium", cycle: "monthly" },
  { title: "Netflix", cycle: "monthly" },
  { title: "Spotify", cycle: "monthly" },
  { title: "YouTube Premium", cycle: "monthly" },
  { title: "Canva", cycle: "monthly" },
  { title: "Google One", cycle: "monthly" },
  { title: "Domínio do site", cycle: "yearly" },
];

export type SubForm = {
  title: string; amount: string; date: string; cycle: SubCycle; category_id: string | null; account_id: string | null;
  card_id: string | null; auto_pay: boolean; link: string; business_id: string | null; notes: string;
  /** Em dólar: valor em US$ e cotação (R$ por US$); o valor em reais é calculado. */
  currency: "BRL" | "USD"; usd: string; rate: string;
};

/** Valor em reais de uma assinatura em dólar (US$ × cotação). */
export function brlFromUsd(usd: string, rate: string) {
  const u = parseMoney(usd), r = parseMoney(rate);
  return u && r ? Math.round(u * r * 100) / 100 : null;
}

/** Cotação do dólar agora (AwesomeAPI, pública). Já inclua o IOF do cartão na cotação se quiser o valor exato da fatura. */
export async function usdRate(): Promise<number | null> {
  try {
    const r = await fetch("https://economia.awesomeapi.com.br/json/last/USD-BRL");
    const j = (await r.json()) as { USDBRL?: { ask?: string } };
    return j.USDBRL?.ask ? Number(j.USDBRL.ask) : null;
  } catch { return null; }
}

export function initialSubForm(p: Payable | null | undefined, ctx: { businessFilter: string; firstAccountId: string | null }): SubForm {
  if (p) return {
    title: p.title, amount: moneyInput(p.amount), date: p.due_date, cycle: (p.recurrence === "none" ? "monthly" : p.recurrence) as SubCycle,
    category_id: p.category_id, account_id: p.account_id, card_id: p.card_id, auto_pay: !!p.auto_pay, link: p.link ?? "",
    business_id: p.business_id, notes: p.notes ?? "",
    currency: p.currency ?? "BRL", usd: p.amount_foreign ? moneyInput(p.amount_foreign) : "", rate: p.fx_rate ? String(p.fx_rate).replace(".", ",") : "",
  };
  return { title: "", amount: "", date: localISODate(), cycle: "monthly", category_id: null, account_id: ctx.firstAccountId, card_id: null,
    auto_pay: true, link: "", business_id: ctx.businessFilter === "all" ? null : ctx.businessFilter, notes: "", currency: "BRL", usd: "", rate: "" };
}

export function validateSubForm(f: SubForm): string | null {
  if (!f.title.trim()) return "Qual é a assinatura? (ex.: Claude)";
  if (f.currency === "USD" && !brlFromUsd(f.usd, f.rate)) return "Informe o valor em dólar e a cotação.";
  const v = f.currency === "USD" ? brlFromUsd(f.usd, f.rate) : parseMoney(f.amount);
  if (v === null || v <= 0) return "Informe o valor de cada cobrança.";
  if (!f.date) return "Informe a data da próxima cobrança.";
  if (f.link && !/^https?:\/\//.test(f.link)) return "O link precisa começar com http:// ou https://";
  return null;
}

/** Registro a salvar em payables. Chame só depois de validateSubForm devolver null. */
export const subPayload = (f: SubForm, id?: string) => ({
  id, title: f.title.trim(), amount: (f.currency === "USD" ? brlFromUsd(f.usd, f.rate) : parseMoney(f.amount)) as number,
  currency: f.currency, amount_foreign: f.currency === "USD" ? parseMoney(f.usd) : null, fx_rate: f.currency === "USD" ? parseMoney(f.rate) : null, due_date: f.date, recurrence: f.cycle, category_id: f.category_id,
  account_id: f.card_id ? null : f.account_id, card_id: f.card_id, method: f.card_id ? "Cartão de crédito" : "Pix",
  business_id: f.business_id, notes: f.notes || null, link: f.link.trim() || null, auto_pay: f.auto_pay, is_subscription: true,
});
