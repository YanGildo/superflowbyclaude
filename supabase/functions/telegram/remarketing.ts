// Remarketing (campanhas para a base de leads) e posts nos grupos/canais. Rodam no agendador (a cada minuto).
import { botToken, db, fill, loadBot, loadFlow, logMessage } from "./db.ts";
import { clampPct, sendPlans } from "./plans.ts";
import { esc, sendMedia, tg } from "./tg.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const BATCH = 150; // por minuto, somando todas as campanhas (o Telegram aceita ~30 mensagens/s por robô)
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Campanhas agendadas que chegaram na hora: monta a lista de quem vai receber. */
async function startDue() {
  const { data } = await db.from("remarketing_campaigns").select("id").eq("status", "agendado").or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`).limit(20);
  for (const c of data ?? []) await db.rpc("tg_campaign_fill", { _campaign: c.id });
}

async function sendOne(c: Any, ctx: Any, lead: Any) {
  const m = c.message ?? {};
  if (m.media?.length) await sendMedia(ctx.token, lead.chat_id, m.media);
  const text = fill(m.text || "Oi {nome}! Tenho uma condição especial para você:", { nome: esc(lead.first_name ?? "") });
  if (m.show_plans !== false) {
    return await sendPlans(ctx.bot, ctx.flow, ctx.token, lead.chat_id, text, { pct: clampPct(m.discount), cb: (i: number) => `rmk:${c.id}:${i}` });
  }
  await tg(ctx.token, "sendMessage", { chat_id: lead.chat_id, text, parse_mode: "HTML" });
  return text;
}

/** Manda um lote das campanhas em andamento. */
export async function runCampaigns() {
  await startDue();
  const { data: camps } = await db.from("remarketing_campaigns").select("*").eq("status", "enviando").order("started_at").limit(10);
  let budget = BATCH, sent = 0;
  for (const c of camps ?? []) {
    if (budget <= 0) break;
    const bot = await loadBot(c.bot_id);
    const token = bot ? await botToken(bot).catch(() => "") : "";
    if (!bot || !token) { await db.from("remarketing_campaigns").update({ status: "pausado" }).eq("id", c.id); continue; }
    const ctx = { bot, token, flow: await loadFlow(bot) };
    const { data: rows } = await db.from("remarketing_sends").select("lead_id, bot_leads!inner(id,workspace_id,first_name,chat_id,is_blocked)")
      .eq("campaign_id", c.id).eq("status", "pendente").limit(budget);
    if (!rows?.length) {
      await db.from("remarketing_campaigns").update({ status: "concluido", finished_at: new Date().toISOString() }).eq("id", c.id);
      continue;
    }
    for (const r of rows as Any[]) {
      // Pausou no meio? Para na hora.
      const { data: now } = sent % 25 === 0 ? await db.from("remarketing_campaigns").select("status").eq("id", c.id).single() : { data: { status: "enviando" } };
      if (now?.status !== "enviando") break;
      const lead = r.bot_leads;
      let status = "enviado";
      try {
        if (lead.is_blocked) status = "bloqueado";
        else { const text = await sendOne(c, ctx, lead); await logMessage(lead.workspace_id, lead.id, "out", text, "remarketing"); sent++; }
      } catch (e) {
        const msg = (e as Error).message;
        status = /blocked|deactivated|chat not found/i.test(msg) ? "bloqueado" : "falhou";
        if (status === "bloqueado") await db.from("bot_leads").update({ is_blocked: true }).eq("id", lead.id);
      }
      await db.from("remarketing_sends").update({ status, sent_at: new Date().toISOString() }).eq("campaign_id", c.id).eq("lead_id", r.lead_id);
      budget--;
      await pause(40);
    }
    const { count } = await db.from("remarketing_sends").select("lead_id", { count: "exact", head: true }).eq("campaign_id", c.id).in("status", ["enviado", "convertido"]);
    await db.from("remarketing_campaigns").update({ sent_count: count ?? 0 }).eq("id", c.id);
  }
  return sent;
}

/** Posts agendados nos grupos/canais. */
export async function runGroupPosts() {
  const { data: due } = await db.from("group_posts").select("id").eq("status", "agendado").lte("scheduled_at", new Date().toISOString()).limit(30);
  if (!due?.length) return 0;
  const { data: posts } = await db.from("group_posts").update({ status: "enviando" }).in("id", due.map((d) => d.id)).eq("status", "agendado")
    .select("*, vip_groups!inner(chat_id,bot_id)");
  let sent = 0;
  for (const p of (posts ?? []) as Any[]) {
    try {
      const bot = await loadBot(p.vip_groups.bot_id);
      if (!bot) throw new Error("Robô não encontrado.");
      const token = await botToken(bot);
      const chat = p.vip_groups.chat_id;
      if (p.media?.length) await sendMedia(token, chat, p.media);
      const buttons = (p.buttons ?? []).filter((b: Any) => b?.text && /^https?:\/\//.test(b.url)).map((b: Any) => [{ text: b.text, url: b.url }]);
      let msgId: number | null = null;
      if (p.text) {
        const r = await tg<{ message_id: number }>(token, "sendMessage", { chat_id: chat, text: p.text, parse_mode: "HTML", ...(buttons.length ? { reply_markup: { inline_keyboard: buttons } } : {}) });
        msgId = r.message_id;
      }
      if (p.pin && msgId) await tg(token, "pinChatMessage", { chat_id: chat, message_id: msgId, disable_notification: true }).catch(() => {});
      await db.from("group_posts").update({ status: "enviado", sent_at: new Date().toISOString(), error: null }).eq("id", p.id);
      sent++;
    } catch (e) {
      await db.from("group_posts").update({ status: "erro", error: (e as Error).message.slice(0, 300) }).eq("id", p.id);
    }
  }
  return sent;
}
