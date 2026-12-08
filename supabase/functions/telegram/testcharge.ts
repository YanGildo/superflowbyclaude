// Cobrança de teste com PIX DE VERDADE: valor escolhido no painel (R$ 1 a R$ 50), mandada para a conta de teste do robô.
// Sem plano e sem entrega. Serve para ver o PIX real, a confirmação do gateway e o aviso de venda no grupo de notificações.
// É dinheiro de verdade: entra como venda paga (categoria "Cobrança de teste"), mas não dispara pixel/UTMify.
import { botToken, db, loadFlow, SUPABASE_URL, type Bot } from "./db.ts";
import { candidates, chargeWithFallback } from "./gateways.ts";
import { sendPix } from "./pix.ts";
import type { Payment } from "./deliver.ts";

export const TEST_CHARGE = "cobranca_teste";

export async function testCharge(bot: Bot, amount: unknown) {
  const value = Math.round(Number(amount) * 100) / 100;
  if (!(value >= 1 && value <= 50)) throw new Error("Escolha um valor entre R$ 1,00 e R$ 50,00.");
  const { data: lead } = await db.from("bot_leads").select("id,chat_id,first_name,last_name").eq("bot_id", bot.id).eq("is_test", true).eq("is_blocked", false)
    .order("last_seen_at", { ascending: false }).limit(1).maybeSingle();
  if (!lead) throw new Error("Nenhuma conta de teste neste robô. Mande /start com a sua conta e, em Clientes, ligue \"Conta de teste\" na sua ficha.");
  const list = await candidates(bot.workspace_id, [bot.gateway_id]);
  if (!list.length) throw new Error("Nenhum gateway ligado para gerar o PIX.");
  const id = crypto.randomUUID();
  const { gateway, charge, tried } = await chargeWithFallback(list, {
    amount: value, description: "Cobrança de teste", magicId: id,
    webhookFor: (g) => `${SUPABASE_URL}/functions/v1/telegram/pay/${g.id}`,
    payerName: [lead.first_name, lead.last_name].filter(Boolean).join(" ") || undefined,
  });
  const { data: p, error } = await db.from("payments").insert({
    id, workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: lead.id, offer_id: null, gateway_id: gateway.id, kind: TEST_CHARGE,
    external_id: charge.externalId, amount: value, pix_code: charge.code, qr_sent: !!charge.code,
    raw: tried.length ? { gateway: charge.raw, fallback_de: tried } : charge.raw,
  }).select("*").single();
  if (error) throw new Error(error.message);
  await sendPix(bot, await loadFlow(bot), await botToken(bot), lead.chat_id, p as Payment, "Cobrança de teste", lead.first_name ?? "");
  return { valor: value, gateway: gateway.name };
}
