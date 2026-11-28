// Webhook do Telegram: /telegram/tg/<bot_id>
// /start → boas-vindas do fluxo + planos; "Comprar"/"Renovar" → gera o PIX; "Já paguei" → consulta o gateway (não libera sozinho);
// bot vira admin num grupo/canal → cadastra em Grupos VIP; lead bloqueia o bot → marca como bloqueado.
import {
  botToken, db, fill, loadBot, loadFlow, loadGateway, logMessage, sameText, SUPABASE_URL, webhookSecret,
  type Bot, type Flow,
} from "./db.ts";
import { confirmAndDeliver, gatewayConfig, type Payment } from "./deliver.ts";
import { createCharge, isPaid } from "./nxgate.ts";
import { brl, esc, sendMedia, sendQr, tg } from "./tg.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
type Offer = { id: string; name: string; description: string | null; price: number; access_days: number | null; gateway_id: string | null; business_id: string | null };

const DEFAULT_WELCOME = "Olá, {nome}! 👋\nEscolha uma opção abaixo para liberar seu acesso:";
const DEFAULT_PIX = "💸 <b>{plano}</b> — {valor}\n\nCopie o código abaixo e pague no app do seu banco (PIX copia e cola):";
const OFFER_COLS = "id,name,description,price,access_days,gateway_id,business_id";

async function upsertLead(bot: Bot, from: Any, chatId: number, startParam: string | null) {
  const base = {
    chat_id: chatId, first_name: from.first_name ?? null, last_name: from.last_name ?? null,
    username: from.username ?? null, language_code: from.language_code ?? null, last_seen_at: new Date().toISOString(), is_blocked: false,
  };
  const { data: found } = await db.from("bot_leads").select("id").eq("bot_id", bot.id).eq("telegram_user_id", from.id).maybeSingle();
  if (found) {
    await db.from("bot_leads").update(base).eq("id", found.id);
    return found.id as string;
  }
  const { data, error } = await db.from("bot_leads").insert({
    ...base, workspace_id: bot.workspace_id, bot_id: bot.id, telegram_user_id: from.id, start_param: startParam,
  }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

/** Planos do fluxo do robô (ou, para robôs antigos sem fluxo, os ligados direto ao robô). */
export async function offersOf(bot: Bot): Promise<Offer[]> {
  let q = db.from("offers").select(OFFER_COLS).eq("active", true);
  q = bot.default_flow_id ? q.eq("flow_id", bot.default_flow_id) : q.eq("bot_id", bot.id);
  const { data } = await q.order("position").order("price");
  return (data ?? []) as Offer[];
}

const period = (d: number | null) => (d == null ? "vitalício" : d === 1 ? "1 dia" : `${d} dias`);
const discounted = (price: number, pct: number) => Math.max(0.01, Math.round(price * (100 - pct)) / 100);

/** Lista de planos com botões. renew = oferta de renovação (com o desconto do fluxo). */
export async function sendPlans(bot: Bot, flow: Flow | null, token: string, chatId: number, intro: string, renew = false) {
  const offers = await offersOf(bot);
  if (!offers.length) {
    await tg(token, "sendMessage", { chat_id: chatId, text: `${intro}\n\n(Nenhum plano disponível no momento.)`, parse_mode: "HTML" });
    return intro;
  }
  const pct = renew ? Math.min(90, Math.max(0, Number(flow?.settings.renew_discount ?? 0))) : 0;
  const price = (o: Offer) => (pct ? discounted(Number(o.price), pct) : Number(o.price));
  const lines = offers.map((o) => `• <b>${esc(o.name)}</b> — ${brl(price(o))} (${period(o.access_days)})${o.description ? `\n  ${esc(o.description)}` : ""}`);
  const links = renew ? [] : (flow?.settings.welcome_links ?? []).filter((l) => l?.text && /^https?:\/\//.test(l.url)).slice(0, 3);
  const text = `${intro}\n\n${lines.join("\n")}`;
  await tg(token, "sendMessage", {
    chat_id: chatId, text, parse_mode: "HTML",
    reply_markup: { inline_keyboard: [
      ...offers.map((o) => [{ text: `${o.name} · ${brl(price(o))}`, callback_data: `${renew ? "renew" : "buy"}:${o.id}` }]),
      ...links.map((l) => [{ text: l.text, url: l.url }]),
    ] },
  });
  return text;
}

async function onStart(bot: Bot, token: string, msg: Any) {
  const param = String(msg.text ?? "").split(/\s+/)[1]?.slice(0, 64) ?? null;
  const leadId = await upsertLead(bot, msg.from, msg.chat.id, param);
  await logMessage(bot.workspace_id, leadId, "in", msg.text ?? "/start");
  await db.from("bot_events").insert({ workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: leadId, type: "start", meta: param ? { start: param } : {} });
  const flow = await loadFlow(bot);
  const raw = flow?.settings.welcome_text || bot.welcome_text || DEFAULT_WELCOME;
  const intro = fill(raw, { nome: esc(msg.from.first_name ?? ""), "bot.nome": esc(bot.name), "bot.username": bot.username ?? "" });
  if (flow?.settings.welcome_media?.length) {
    await sendMedia(token, msg.chat.id, flow.settings.welcome_media).catch((e) => console.error("mídia", e.message));
  }
  const sent = await sendPlans(bot, flow, token, msg.chat.id, intro);
  await logMessage(bot.workspace_id, leadId, "out", sent);
}

async function pickGateway(bot: Bot, offer: Offer) {
  const id = offer.gateway_id ?? bot.gateway_id;
  if (id) return await loadGateway(id);
  const { data } = await db.from("gateways").select("*").eq("workspace_id", bot.workspace_id).eq("active", true)
    .eq("provider", "nxgate").order("priority").limit(1).maybeSingle();
  return data;
}

async function sendPix(bot: Bot, flow: Flow | null, token: string, chatId: number, p: Payment & { lead_id: string | null }, offerName: string, firstName: string) {
  const buttons = { inline_keyboard: [[{ text: "✅ Já paguei", callback_data: `check:${p.id}` }]] };
  if (p.pix_code) {
    await sendQr(token, chatId, p.pix_code, `PIX de ${brl(p.amount)} — ${offerName}`).catch((e) => console.error("qr", e.message));
  }
  const head = fill(flow?.settings.pix_text || DEFAULT_PIX, { nome: esc(firstName), plano: esc(offerName), valor: brl(p.amount) });
  const text = p.pix_code
    ? `${head}\n\n<code>${esc(p.pix_code)}</code>\n\nAssim que o pagamento cair, eu libero seu acesso aqui. Se demorar, toque em <b>Já paguei</b>.`
    : `💸 Seu PIX de ${brl(p.amount)} está sendo gerado. Toque em <b>Já paguei</b> depois de pagar, ou em alguns segundos para ver o código.`;
  await tg(token, "sendMessage", { chat_id: chatId, parse_mode: "HTML", reply_markup: buttons, text });
  await logMessage(bot.workspace_id, p.lead_id, "out", text, "pix");
}

async function onBuy(bot: Bot, token: string, cq: Any, offerId: string, renew: boolean) {
  const chatId = cq.message?.chat?.id ?? cq.from.id;
  const leadId = await upsertLead(bot, cq.from, chatId, null);
  const flow = await loadFlow(bot);
  const offers = await offersOf(bot);
  const offer = offers.find((o) => o.id === offerId);
  if (!offer) return "Esse plano não está mais disponível.";
  const pct = renew ? Math.min(90, Math.max(0, Number(flow?.settings.renew_discount ?? 0))) : 0;
  const amount = pct ? discounted(Number(offer.price), pct) : Number(offer.price);
  const kind = renew ? "renovacao" : "inicial";
  // Clicou de novo em pouco tempo: reaproveita o mesmo PIX (não gera cobrança repetida).
  const since = new Date(Date.now() - 20 * 60_000).toISOString();
  const { data: recent } = await db.from("payments").select("*").eq("lead_id", leadId).eq("offer_id", offer.id).eq("kind", kind)
    .eq("status", "gerado").gte("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (recent) { await sendPix(bot, flow, token, chatId, recent as Payment, offer.name, cq.from.first_name ?? ""); return "Reenviei o seu PIX."; }

  const gw = await pickGateway(bot, offer);
  if (!gw) return "Pagamento indisponível no momento.";
  const id = crypto.randomUUID();
  const charge = await createCharge(await gatewayConfig(gw), {
    amount, description: `${offer.name}${renew ? " (renovação)" : ""}`.slice(0, 255), magicId: id,
    webhook: `${SUPABASE_URL}/functions/v1/telegram/pay/${gw.id}`,
    payerName: [cq.from.first_name, cq.from.last_name].filter(Boolean).join(" ") || undefined,
  });
  const { data: p, error } = await db.from("payments").insert({
    id, workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: leadId, offer_id: offer.id, gateway_id: gw.id, kind,
    external_id: charge.externalId, amount, pix_code: charge.code, raw: charge.raw, qr_sent: !!charge.code,
  }).select("*").single();
  if (error) throw new Error(error.message);
  // O evento "pix_gerado" é registrado pelo gatilho payments_on_create do banco.
  await sendPix(bot, flow, token, chatId, p as Payment, offer.name, cq.from.first_name ?? "");
  return "PIX gerado!";
}

async function onCheck(bot: Bot, token: string, cq: Any, paymentId: string) {
  const { data: p } = await db.from("payments").select("*, bot_leads!inner(telegram_user_id)").eq("id", paymentId).eq("bot_id", bot.id).maybeSingle();
  if (!p || Number(p.bot_leads.telegram_user_id) !== Number(cq.from.id)) return "Pedido não encontrado.";
  if (!p.pix_code && p.status === "gerado") {
    // Código ainda não tinha vindo: tenta mostrar agora.
    const gw = await loadGateway(p.gateway_id);
    const raw: Any = gw ? (await isPaid(await gatewayConfig(gw), p.external_id)).raw : null;
    const code = typeof raw?.payment_instruction === "string" ? raw.payment_instruction : raw?.payment_instruction?.pixCopyAndPaste;
    if (code) {
      await db.from("payments").update({ pix_code: code, qr_sent: true }).eq("id", p.id);
      await sendPix(bot, await loadFlow(bot), token, cq.message?.chat?.id ?? cq.from.id, { ...p, pix_code: code } as Payment, "Seu pedido", cq.from.first_name ?? "");
      return "Código do PIX enviado.";
    }
  }
  const r = await confirmAndDeliver(p as Payment, { resend: true });
  if (r === "aguardando") return "Ainda não recebemos a confirmação do banco. Aguarde alguns segundos e tente de novo.";
  return r === "liberado" ? "Pagamento confirmado!" : "Seu acesso já está liberado — reenviei os convites.";
}

async function onChatMember(bot: Bot, u: Any) {
  const chat = u.chat; const st = u.new_chat_member ?? {};
  if (chat?.type === "private") {
    // Lead bloqueou (kicked) ou desbloqueou (member) o robô.
    const blocked = st.status === "kicked";
    const { data: lead } = await db.from("bot_leads").update({ is_blocked: blocked }).eq("bot_id", bot.id).eq("telegram_user_id", chat.id).select("id").maybeSingle();
    if (lead && blocked) await db.from("bot_events").insert({ workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: lead.id, type: "bloqueou" });
    return;
  }
  if (!chat || !["group", "supergroup", "channel"].includes(chat.type)) return;
  const admin = st.status === "administrator";
  const row = {
    workspace_id: bot.workspace_id, bot_id: bot.id, chat_id: chat.id, title: chat.title ?? String(chat.id),
    kind: chat.type === "channel" ? "canal" : "grupo", bot_is_admin: admin,
    can_invite: admin && !!st.can_invite_users, can_ban: admin && !!st.can_restrict_members, updated_at: new Date().toISOString(),
  };
  if (admin) await db.from("vip_groups").upsert(row, { onConflict: "bot_id,chat_id" });
  else await db.from("vip_groups").update({ bot_is_admin: false, can_invite: false, can_ban: false, updated_at: row.updated_at }).eq("bot_id", bot.id).eq("chat_id", chat.id);
}

async function onCallback(bot: Bot, token: string, cq: Any) {
  const [kind, id] = String(cq.data ?? "").split(":");
  let answer = "";
  try {
    if ((kind === "buy" || kind === "renew") && id) answer = await onBuy(bot, token, cq, id, kind === "renew");
    else if (kind === "check" && id) answer = await onCheck(bot, token, cq, id);
  } catch (e) {
    console.error("callback", (e as Error).message);
    await db.from("bots").update({ last_error: (e as Error).message.slice(0, 300) }).eq("id", bot.id);
    answer = "Não consegui concluir agora. Tente de novo em instantes.";
  }
  await tg(token, "answerCallbackQuery", { callback_query_id: cq.id, text: answer.slice(0, 190), show_alert: kind === "check" }).catch(() => {});
}

/** Qualquer outra mensagem no privado: guarda na conversa (aparece em Clientes). */
async function onOtherMessage(bot: Bot, msg: Any) {
  const { data: lead } = await db.from("bot_leads").update({ last_seen_at: new Date().toISOString(), is_blocked: false })
    .eq("bot_id", bot.id).eq("telegram_user_id", msg.from?.id).select("id").maybeSingle();
  const kind = msg.photo ? "photo" : msg.video ? "video" : msg.voice ? "voice" : msg.document ? "document" : "text";
  await logMessage(bot.workspace_id, lead?.id, "in", msg.text ?? msg.caption ?? null, kind);
}

export async function handleTelegram(req: Request, botId: string): Promise<Response> {
  const bot = await loadBot(botId);
  if (!bot) return new Response("bot desconhecido", { status: 404 });
  const secret = await webhookSecret(bot.id);
  if (!sameText(req.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) return new Response("não autorizado", { status: 401 });
  const u: Any = await req.json().catch(() => ({}));
  const token = await botToken(bot);
  try {
    const m = u.message;
    if (m?.chat?.type === "private" && m.text?.startsWith("/start")) await onStart(bot, token, m);
    else if (m?.chat?.type === "private") await onOtherMessage(bot, m);
    else if (u.callback_query) await onCallback(bot, token, u.callback_query);
    else if (u.my_chat_member) await onChatMember(bot, u.my_chat_member);
  } catch (e) {
    console.error("telegram", (e as Error).message);
    await db.from("bots").update({ last_error: (e as Error).message.slice(0, 300) }).eq("id", bot.id);
  }
  return new Response("ok"); // 200 sempre, senão o Telegram fica reenviando
}
