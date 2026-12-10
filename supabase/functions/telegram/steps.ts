// Etapas de conversão: downsell (X min após o /start, para quem não comprou), upsell (depois da compra),
// order bump (adicional antes do PIX), prévias que somem.
import { videoExtra } from "./vdims.ts";
import { botToken, cached, colorOf, db, fill, loadBot, loadFlow, logMessage, paint, type Bot, type Flow, type Media } from "./db.ts";
import { clampPct, discounted, offerById, offersOf, sendPlans } from "./plans.ts";
import { brl, esc, sendMedia, tg } from "./tg.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
export type Step = {
  id: string; workspace_id: string; flow_id: string; kind: string; position: number; enabled: boolean; delay_min: number;
  message: string | null; media: Media[]; offer_id: string | null; discount: number; options: Record<string, Any>;
};

export async function stepsOf(flowId: string | null | undefined, kind: string): Promise<Step[]> {
  if (!flowId) return [];
  return await cached(`steps:${flowId}:${kind}`, 15_000, async () => {
    const { data } = await db.from("flow_steps").select("*").eq("flow_id", flowId).eq("kind", kind).eq("enabled", true).order("position").order("created_at");
    return (data ?? []) as Step[];
  });
}
export async function stepById(id: string): Promise<Step | null> {
  const { data } = await db.from("flow_steps").select("*").eq("id", id).maybeSingle();
  return (data as Step | null) ?? null;
}
const later = (min: number) => new Date(Date.now() + min * 60_000).toISOString();

async function enqueue(rows: Record<string, unknown>[]) {
  // Um por vez: o índice único impede repetir a mesma etapa para o mesmo lead/compra.
  for (const r of rows) await db.from("step_sends").insert(r);
}

/** Na chegada do lead: agenda as sequências de downsell. */
export async function scheduleDownsells(bot: Bot, leadId: string) {
  // Só o downsell geral; a sequência "PIX gerado" começa quando a pessoa gera um PIX e não paga.
  const steps = (await stepsOf(bot.default_flow_id, "downsell")).filter((s) => !s.options.pix_seq);
  await enqueue(steps.map((s) => ({ workspace_id: bot.workspace_id, step_id: s.id, lead_id: leadId, bot_id: bot.id, due_at: later(s.delay_min) })));
}

/** Depois de uma compra liberada: agenda o próximo upsell (o primeiro, ou o seguinte ao upsell que acabou de pagar). */
export async function scheduleUpsell(p: { id: string; workspace_id: string; bot_id: string | null; lead_id: string | null; kind?: string; step_id?: string | null }, afterStep?: string | null) {
  if (!p.bot_id || !p.lead_id || !["inicial", "downsell", "upsell"].includes(p.kind ?? "inicial")) return;
  const bot = await loadBot(p.bot_id);
  const steps = await stepsOf(bot?.default_flow_id, "upsell");
  const ref = afterStep ?? (p.kind === "upsell" ? p.step_id : null);
  const idx = ref ? steps.findIndex((s) => s.id === ref) + 1 : 0;
  const next = steps[idx];
  if (!next || (ref && idx === 0)) return;
  await enqueue([{ workspace_id: p.workspace_id, step_id: next.id, lead_id: p.lead_id, bot_id: p.bot_id, payment_id: p.id || null, due_at: later(next.delay_min) }]);
}

async function leadOf(id: string) {
  const { data } = await db.from("bot_leads").select("id,workspace_id,first_name,chat_id,is_blocked,total_spent").eq("id", id).maybeSingle();
  return data as Any;
}

/** "Apagar depois de um tempo" da etapa (máx. 47 h: o Telegram não deixa apagar depois de 48 h). */
async function deleteLater(botId: string, chatId: number, ids: number[], s: Step) {
  const h = Math.min(47.9, Math.max(0, Number(s.options?.delete_hours ?? 0)));
  if (h > 0 && ids.length) await db.from("tg_scheduled_deletes").insert({ bot_id: botId, chat_id: chatId, message_ids: ids, due_at: new Date(Date.now() + h * 3_600_000).toISOString() });
}

/** Downsell: planos do fluxo com o desconto da etapa. */
async function sendDownsell(bot: Bot, flow: Flow | null, token: string, lead: Any, s: Step) {
  const ids: number[] = [];
  if (s.media?.length) ids.push(...await sendMedia(token, lead.chat_id, s.media).catch((e) => { console.error("mídia", e.message); return [] as number[]; }));
  const intro = fill(s.message || "Ainda dá tempo! Liberei um desconto especial para você:", { nome: esc(lead.first_name ?? "") });
  const text = await sendPlans(bot, flow, token, lead.chat_id, intro, { pct: clampPct(s.discount), cb: (i) => `dwn:${s.id}:${i}`, sent: (id) => ids.push(id) });
  await deleteLater(bot.id, lead.chat_id, ids, s);
  return text;
}

/** Upsell: oferta única com aceitar/recusar. */
async function sendUpsell(botId: string, flow: Flow | null, token: string, lead: Any, s: Step) {
  const offer = await offerById(s.offer_id);
  if (!offer) return null;
  const ids: number[] = [];
  if (s.media?.length) ids.push(...await sendMedia(token, lead.chat_id, s.media).catch((e) => { console.error("mídia", e.message); return [] as number[]; }));
  const price = discounted(offer.price, clampPct(s.discount));
  const text = fill(s.message || "Quer turbinar seu acesso? <b>{produto}</b> por apenas {valor}:", { nome: esc(lead.first_name ?? ""), produto: esc(offer.name), valor: brl(price) });
  const kb: Record<string, unknown>[][] = [[paint({ text: s.options.accept_text || `✅ Quero (${brl(price)})`, callback_data: `up:${s.id}:y` }, flow ? colorOf(flow, "accept") : null)]];
  if (!s.options.hide_decline) kb.push([paint({ text: s.options.decline_text || "Não, obrigado", callback_data: `up:${s.id}:n` }, flow ? colorOf(flow, "decline") : null)]);
  const r = await tg<{ message_id: number }>(token, "sendMessage", { chat_id: lead.chat_id, text, parse_mode: "HTML", reply_markup: { inline_keyboard: kb } });
  await deleteLater(botId, lead.chat_id, [...ids, r.message_id], s);
  return text;
}

/** Quem já comprou depois de entrar no fluxo não recebe mais downsell. */
async function boughtSince(leadId: string, since: string) {
  const { count } = await db.from("payments").select("id", { count: "exact", head: true }).eq("lead_id", leadId).in("status", ["pago", "teste"]).gte("created_at", since);
  return (count ?? 0) > 0;
}
async function hasPix(leadId: string) {
  const { count } = await db.from("payments").select("id", { count: "exact", head: true }).eq("lead_id", leadId);
  return (count ?? 0) > 0;
}

/** Processa a fila (chamado pelo agendador a cada minuto). */
export async function runQueue() {
  const { data: due } = await db.from("step_sends").select("id").eq("status", "agendado").lte("due_at", new Date().toISOString()).order("due_at").limit(100);
  if (!due?.length) return 0;
  // Pega os itens (só os que ainda estão "agendado"), para duas execuções nunca mandarem a mesma coisa.
  const { data } = await db.from("step_sends").update({ status: "enviando" }).in("id", due.map((d) => d.id)).eq("status", "agendado").select("*");
  let sent = 0;
  for (const row of data ?? []) {
    let status = "enviado";
    try {
      const [s, lead, bot] = await Promise.all([stepById(row.step_id), leadOf(row.lead_id), loadBot(row.bot_id)]);
      const flow = bot ? await loadFlow(bot) : null;
      // Robô seguindo o quadro: o quadro manda as mensagens; as etapas do formulário não saem.
      if (!s || !lead || !bot || lead.is_blocked || (flow?.settings as { engine?: string } | undefined)?.engine === "quadro") status = "pulado";
      else if (s.kind === "downsell" && (await boughtSince(lead.id, row.created_at) || (s.options.only_pix && !(await hasPix(lead.id))))) status = "pulado";
      else {
        const token = await botToken(bot);
        const text = s.kind === "downsell" ? await sendDownsell(bot, flow, token, lead, s) : await sendUpsell(bot.id, flow, token, lead, s);
        if (text) { await logMessage(lead.workspace_id, lead.id, "out", text, s.kind); sent++; } else status = "pulado";
      }
    } catch (e) {
      status = "erro"; console.error("fila", (e as Error).message);
      if (/blocked|deactivated/i.test((e as Error).message)) await db.from("bot_leads").update({ is_blocked: true }).eq("id", row.lead_id);
    }
    await db.from("step_sends").update({ status, sent_at: new Date().toISOString() }).eq("id", row.id);
  }
  return sent;
}

/** Marca a resposta do lead a uma etapa (aceito/recusado). */
export async function markAnswer(stepId: string, leadId: string, status: "aceito" | "recusado") {
  const { data } = await db.from("step_sends").select("id,payment_id").eq("step_id", stepId).eq("lead_id", leadId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (data) await db.from("step_sends").update({ status }).eq("id", data.id);
  return data as { id: number; payment_id: string | null } | null;
}

/** Order bump da etapa (inicial ou pack). Sem bump próprio, o de packs pode reaproveitar o inicial ("vale para packs"). */
export async function bumpOf(flowId: string | null | undefined, stage = "inicial") {
  const all = (await stepsOf(flowId, "bump")).filter((x) => x.offer_id);
  const stageOf = (x: Step) => (x.options?.stage as string) || "inicial";
  const s = all.find((x) => stageOf(x) === stage) ?? (stage !== "inicial" ? all.find((x) => stageOf(x) === "inicial" && x.options?.all_stages) : undefined);
  if (!s) return null;
  const offer = await offerById(s.offer_id);
  return offer ? { step: s, offer } : null;
}

/** Prévia que some: mídias protegidas, apagadas depois de X segundos; no lugar entra a oferta. Uma vez por lead. */
export async function runPreview(bot: Bot, flow: Flow | null, token: string, chatId: number, leadId: string, firstName: string, s: Step): Promise<string> {
  const { error } = await db.from("step_sends").insert({ workspace_id: bot.workspace_id, step_id: s.id, lead_id: leadId, bot_id: bot.id, status: "enviado", sent_at: new Date().toISOString() });
  if (error) return "Você já viu a prévia 😉";
  const ids: number[] = [];
  for (const m of (s.media ?? []).slice(0, 4)) {
    const method = m.type === "video" ? "sendVideo" : m.type === "audio" ? "sendAudio" : "sendPhoto";
    const field = m.type === "video" ? "video" : m.type === "audio" ? "audio" : "photo";
    const r = await tg<{ message_id: number }>(token, method, { chat_id: chatId, [field]: m.url, ...(await videoExtra(m)), protect_content: true }).catch(() => null);
    if (r) ids.push(r.message_id);
  }
  const secs = Math.min(60, Math.max(3, Number(s.options.seconds ?? 15)));
  const finish = (async () => {
    await new Promise((r) => setTimeout(r, secs * 1000));
    for (const id of ids) await tg(token, "deleteMessage", { chat_id: chatId, message_id: id }).catch(() => {});
    const intro = fill(s.message || "A prévia acabou 👀 Quer ver tudo? Escolha seu plano:", { nome: esc(firstName) });
    const text = await sendPlans(bot, flow, token, chatId, intro);
    await logMessage(bot.workspace_id, leadId, "out", text, "previa");
  })();
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(finish); else await finish;
  return `A prévia some em ${secs} segundos`;
}

export { offersOf };

/**
 * Downsell "PIX gerado" (igual à SharkBot): gerou PIX e não pagou → esta sequência, contada a partir do PIX.
 * Quando existe, substitui o downsell geral dessa pessoa (os envios gerais que ainda não saíram são cancelados).
 * Pagou qualquer coisa depois → os envios param sozinhos (runQueue confere).
 */
export async function schedulePixSeq(bot: Bot, leadId: string) {
  const all = await stepsOf(bot.default_flow_id, "downsell");
  const seq = all.filter((s) => s.options.pix_seq);
  if (!seq.length) return;
  const ids = seq.map((s) => s.id);
  const { count } = await db.from("step_sends").select("id", { count: "exact", head: true }).eq("lead_id", leadId).in("step_id", ids).eq("status", "agendado");
  if ((count ?? 0) > 0) return; // já está seguindo a sequência de um PIX anterior
  const general = all.filter((s) => !s.options.pix_seq).map((s) => s.id);
  if (general.length) await db.from("step_sends").update({ status: "pulado" }).eq("lead_id", leadId).in("step_id", general).eq("status", "agendado");
  await enqueue(seq.map((s) => ({ workspace_id: bot.workspace_id, step_id: s.id, lead_id: leadId, bot_id: bot.id, due_at: later(s.delay_min) })));
}
