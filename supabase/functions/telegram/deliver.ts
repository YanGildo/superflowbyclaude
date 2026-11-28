// Confirmação + liberação. Regra de ouro: só libera depois que o gateway diz "pago" na consulta.
import { botToken, db, fill, loadBot, loadFlow, loadGateway, logMessage, readSecret, type Flow, type Gateway } from "./db.ts";
import { isPaid, type NxConfig } from "./nxgate.ts";
import { scheduleUpsell } from "./steps.ts";
import { brl, esc, sendMedia, tg } from "./tg.ts";

export type Payment = {
  id: string; workspace_id: string; bot_id: string | null; lead_id: string | null; offer_id: string | null;
  gateway_id: string; external_id: string; amount: number; status: string; pix_code: string | null; created_at: string;
  kind?: string; step_id?: string | null; campaign_id?: string | null;
};

export async function gatewayConfig(g: Gateway): Promise<NxConfig> {
  if (g.provider !== "nxgate") throw new Error(`Gateway ${g.provider} ainda não suportado.`);
  const apiKey = await readSecret(g.secret_id);
  if (!apiKey) throw new Error("Gateway sem chave de API salva.");
  return { apiKey, sandbox: g.sandbox };
}

type Group = { subscription_id: string; chat_id: number; title: string; kind: string };
type Delivery = { text?: string; media?: { url: string; type: string }[] };
type Grant = { already: boolean; groups: Group[]; offer: string | null; chat_id: number | null; ends_at?: string | null; deliveries?: Delivery[] };

/** Cria um convite de uso único (1 pessoa, vale 24 h) para cada grupo e manda para quem pagou. */
async function sendInvites(token: string, p: Payment, g: Grant, flow: Flow | null) {
  if (!g.chat_id) return;
  const buttons: { text: string; url: string }[][] = [];
  const failed: string[] = [];
  for (const grp of g.groups) {
    try {
      const link = await tg<{ invite_link: string }>(token, "createChatInviteLink", {
        chat_id: grp.chat_id, member_limit: 1, expire_date: Math.floor(Date.now() / 1000) + 86400,
        name: `Pedido ${p.id.slice(0, 8)}`,
      });
      await db.from("subscriptions").update({ invite_link: link.invite_link }).eq("id", grp.subscription_id);
      buttons.push([{ text: `Entrar: ${grp.title}`, url: link.invite_link }]);
    } catch (e) {
      failed.push(grp.title);
      await db.from("vip_groups").update({ bot_is_admin: false, updated_at: new Date().toISOString() }).eq("chat_id", grp.chat_id).eq("bot_id", p.bot_id);
      console.error("convite falhou", grp.chat_id, (e as Error).message);
    }
  }
  const until = g.ends_at ? `\nAcesso válido até ${new Date(g.ends_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.` : "";
  const { data: lead } = await db.from("bot_leads").select("first_name").eq("id", p.lead_id).maybeSingle();
  const head = fill(flow?.settings.paid_text || "✅ <b>Pagamento confirmado!</b> {plano}", { plano: esc(g.offer ?? ""), valor: brl(p.amount), nome: esc(lead?.first_name ?? "") });
  const lines = [
    `${head}${until}`,
    buttons.length ? "Toque para entrar (cada link funciona uma vez e vale por 24 h):" : "",
    failed.length ? `⚠️ Não consegui gerar o convite de: ${esc(failed.join(", "))}. A equipe já foi avisada e vai te mandar o acesso.` : "",
  ].filter(Boolean);
  await tg(token, "sendMessage", {
    chat_id: g.chat_id, text: lines.join("\n\n"), parse_mode: "HTML",
    ...(buttons.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });
  await logMessage(p.workspace_id, p.lead_id, "out", lines.join("\n\n"), "entrega");
  // Conteúdo dos packs (texto/link e mídias de entrega).
  for (const d of g.deliveries ?? []) {
    if (d.media?.length) await sendMedia(token, g.chat_id, d.media).catch((e) => console.error("pack", e.message));
    if (d.text) { await tg(token, "sendMessage", { chat_id: g.chat_id, text: d.text, protect_content: true }).catch((e) => console.error("pack", e.message)); await logMessage(p.workspace_id, p.lead_id, "out", d.text, "pack"); }
  }
  if (failed.length && p.bot_id) {
    await db.from("bots").update({ last_error: `Convite não gerado para: ${failed.join(", ")} (o bot precisa ser admin com permissão de convidar)` }).eq("id", p.bot_id);
  }
  if (buttons.length && p.bot_id) {
    await db.from("bot_events").insert({ workspace_id: p.workspace_id, bot_id: p.bot_id, lead_id: p.lead_id, type: "entregue", offer_id: p.offer_id, payment_id: p.id, amount: p.amount });
  }
}

/**
 * Consulta o gateway; se "pago", libera (uma vez só) e manda os convites.
 * resend = true (botão "Já paguei"): se já estava liberado, reenvia os convites para quem pagou.
 */
export async function confirmAndDeliver(p: Payment, opts: { resend: boolean; raw?: unknown }): Promise<"liberado" | "ja_liberado" | "aguardando"> {
  if (p.status !== "pago") {
    const gw = await loadGateway(p.gateway_id);
    if (!gw) throw new Error("Gateway do pagamento não existe mais.");
    const check = await isPaid(await gatewayConfig(gw), p.external_id);
    if (!check.paid) return "aguardando";
    opts.raw = { webhook: opts.raw ?? null, consulta: check.raw };
  }
  const { data, error } = await db.rpc("tg_grant_access", { _payment: p.id, _raw: opts.raw ?? null });
  if (error) throw new Error(error.message);
  const g = data as Grant;
  if (g.already && !opts.resend) return "ja_liberado";
  const bot = p.bot_id ? await loadBot(p.bot_id) : null;
  if (bot) await sendInvites(await botToken(bot), p, g, await loadFlow(bot));
  if (!g.already) await scheduleUpsell(p).catch((e) => console.error("upsell", (e as Error).message));
  if (!g.already && p.campaign_id && p.lead_id) await db.from("remarketing_sends").update({ status: "convertido" }).eq("campaign_id", p.campaign_id).eq("lead_id", p.lead_id);
  return g.already ? "ja_liberado" : "liberado";
}
