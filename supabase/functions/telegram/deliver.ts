// Confirmação + liberação. Regra de ouro: só libera depois que o gateway diz "pago" na consulta.
import { botToken, db, fill, loadBot, loadFlow, loadGateway, logMessage, type Flow } from "./db.ts";
import { check } from "./gateways.ts";
import { scheduleUpsell } from "./steps.ts";
import { track } from "./tracking.ts";
import { alert } from "./alerts.ts";
import { boardPaid } from "./board.ts";
import { notifySale } from "./notify.ts";
import { brl, esc, sendMedia, tg } from "./tg.ts";

export type Payment = {
  id: string; workspace_id: string; bot_id: string | null; lead_id: string | null; offer_id: string | null;
  gateway_id: string; external_id: string; amount: number; status: string; pix_code: string | null; created_at: string;
  kind?: string; step_id?: string | null; campaign_id?: string | null;
  /** PIX da conta de teste: aprova sem consultar o gateway e não conta como venda. */
  is_test?: boolean;
};

type Group = { subscription_id: string; chat_id: number; title: string; kind: string };
type Delivery = { text?: string; media?: { url: string; type: string }[] };
type Grant = { already: boolean; groups: Group[]; offer: string | null; chat_id: number | null; ends_at?: string | null; deliveries?: Delivery[] };

/** Conta de teste: plano sem grupo ligado ganha um link de mentira com o nome dele, só para ver como a entrega aparece. */
async function testLinks(p: Payment) {
  const { data: pay } = await db.from("payments").select("extra_offer_ids").eq("id", p.id).maybeSingle();
  const ids = [p.offer_id, ...((pay?.extra_offer_ids as string[] | null) ?? [])].filter(Boolean);
  const { data } = await db.from("offers").select("id,name,offer_vip_groups(vip_group_id)").in("id", ids);
  return ((data ?? []) as { id: string; name: string; offer_vip_groups: unknown[] | null }[])
    .filter((o) => !o.offer_vip_groups?.length)
    .map((o) => [{ text: `Entrar: ${o.name}`, url: `https://t.me/+TESTE-${o.id.slice(0, 8)}` }]);
}

/** Cria um convite de uso único (1 pessoa; depois de usado, expira) para cada grupo e manda para quem pagou. */
async function sendInvites(token: string, p: Payment, g: Grant, flow: Flow | null) {
  if (!g.chat_id) return;
  const buttons: { text: string; url: string }[][] = [];
  const failed: string[] = [];
  for (const grp of g.groups) {
    try {
      const link = await tg<{ invite_link: string }>(token, "createChatInviteLink", {
        chat_id: grp.chat_id, member_limit: 1,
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
  const fake = p.is_test ? await testLinks(p).catch(() => []) : [];
  buttons.push(...fake);
  const until = g.ends_at ? `\nAcesso válido até ${new Date(g.ends_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.` : "";
  const { data: lead } = await db.from("bot_leads").select("first_name").eq("id", p.lead_id).maybeSingle();
  const head = fill(flow?.settings.paid_text || "✅ <b>Pagamento confirmado!</b> {plano}", { plano: esc(g.offer ?? ""), valor: brl(p.amount), nome: esc(lead?.first_name ?? "") });
  const lines = [
    `${head}${until}`,
    buttons.length ? "👇 Toque para entrar:" : "",
    buttons.length ? "⚠️ <i>Cada link de acesso é único: depois que você entrar, ele expira. Se perder o link ou o acesso, será preciso fazer uma nova compra.</i>" : "",
    fake.length ? "🧪 Modo teste: os planos sem grupo ligado ganharam um link de mentira (não abre nada)." : "",
    failed.length ? `⚠️ Não consegui gerar o convite de: ${esc(failed.join(", "))}. A equipe já foi avisada e vai te mandar o acesso.` : "",
  ].filter(Boolean);
  await tg(token, "sendMessage", {
    chat_id: g.chat_id, text: lines.join("\n\n"), parse_mode: "HTML",
    ...(buttons.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });
  await logMessage(p.workspace_id, p.lead_id, "out", lines.join("\n\n"), "entrega");
  // Conteúdo dos packs (texto/link e mídias de entrega).
  for (const d of g.deliveries ?? []) {
    if (d.media?.length) await sendMedia(token, g.chat_id, d.media, { protect_content: true }).catch((e) => console.error("pack", e.message));
    if (d.text) { await tg(token, "sendMessage", { chat_id: g.chat_id, text: d.text, protect_content: true }).catch((e) => console.error("pack", e.message)); await logMessage(p.workspace_id, p.lead_id, "out", d.text, "pack"); }
  }
  // Entrega padrão do fluxo: quando o plano não libera grupo nem tem entrega própria.
  const def = flow?.settings.default_delivery;
  if (p.kind !== "cobranca_teste" && !g.groups.length && !(g.deliveries ?? []).length && (def?.text || def?.media?.length)) {
    if (def.media?.length) await sendMedia(token, g.chat_id, def.media, { protect_content: true }).catch((e) => console.error("entrega padrão", e.message));
    if (def.text) {
      const txt = fill(def.text, { plano: esc(g.offer ?? ""), nome: esc(lead?.first_name ?? "") });
      await tg(token, "sendMessage", { chat_id: g.chat_id, text: txt, parse_mode: "HTML", protect_content: true }).catch((e) => console.error("entrega padrão", e.message));
      await logMessage(p.workspace_id, p.lead_id, "out", txt, "entrega");
    }
  }
  if (failed.length && p.bot_id) {
    const b = await loadBot(p.bot_id);
    if (b) await alert(b, "Venda paga, mas não consegui gerar o convite (o robô precisa ser admin com permissão de convidar)", failed.join(", "));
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
  if (p.status !== "pago" && !p.is_test) {
    const gw = await loadGateway(p.gateway_id);
    if (!gw) throw new Error("Gateway do pagamento não existe mais.");
    const r = await check(gw, p.external_id);
    if (!r.paid) return "aguardando";
    opts.raw = { webhook: opts.raw ?? null, consulta: r.raw };
  }
  const { data, error } = await db.rpc("tg_grant_access", { _payment: p.id, _raw: opts.raw ?? null });
  if (error) throw new Error(error.message);
  const g = data as Grant;
  if (g.already && !opts.resend) return "ja_liberado";
  const bot = p.bot_id ? await loadBot(p.bot_id) : null;
  if (bot) await sendInvites(await botToken(bot), p, g, await loadFlow(bot));
  const board = (bot ? (await loadFlow(bot))?.settings as { engine?: string } | undefined : undefined)?.engine === "quadro";
  // Com o quadro, o upsell é o do quadro (saída "Pagou" do PIX); as etapas de upsell do formulário não saem.
  if (!g.already && !board) await scheduleUpsell(p).catch((e) => console.error("upsell", (e as Error).message));
  if (!g.already) await boardPaid(p).catch((e) => console.error("quadro pago", (e as Error).message));
  // Teste: sem pixel/UTMify, sem aviso de venda, sem contar conversão de remarketing.
  if (p.is_test) return g.already ? "ja_liberado" : "liberado";
  // Cobrança de teste: dinheiro de verdade e aviso no grupo, mas sem pixel/UTMify.
  if (!g.already && bot && p.kind !== "cobranca_teste") await track("paid", { bot, leadId: p.lead_id, payment: p });
  if (!g.already && bot) await notifySale(bot, p).catch((e) => console.error("aviso de venda", (e as Error).message));
  if (!g.already && p.campaign_id && p.lead_id) await db.from("remarketing_sends").update({ status: "convertido" }).eq("campaign_id", p.campaign_id).eq("lead_id", p.lead_id);
  return g.already ? "ja_liberado" : "liberado";
}
