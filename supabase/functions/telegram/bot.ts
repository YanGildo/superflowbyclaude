// Webhook do Telegram: /telegram/tg/<bot_id>
// /start → boas-vindas do fluxo + planos (+ prévia e packs); compra → order bump → PIX; "Já paguei" → consulta o gateway;
// upsell/downsell → aceitar gera o PIX; bot vira admin num grupo/canal → cadastra; lead bloqueia o bot → marca.
import { ensureCommands, onCommand } from "./commands.ts";
import { onTestCommand } from "./testmode.ts";
import { botToken, cached, colorOf, db, fill, later, loadBot, loadFlow, loadGateway, logMessage, paint, sameText, webhookSecret, type Bot, type Flow } from "./db.ts";
import { confirmAndDeliver, type Payment } from "./deliver.ts";
import { check } from "./gateways.ts";
import { createPix, sendPix } from "./pix.ts";
import { comboKeyboard, comboOffers, comboPrice, comboRules, toggle } from "./combo.ts";
import { menuItems, menuRows, sendMenuItem } from "./menu.ts";
import { clampPct, discounted, offerById, offersOf, sendPlans } from "./plans.ts";
import { bumpOf, markAnswer, runPreview, scheduleDownsells, scheduleUpsell, stepById, stepsOf } from "./steps.ts";
import { brl, esc, sendMedia, tg } from "./tg.ts";
import { attachOrigin, track } from "./tracking.ts";
import { alert } from "./alerts.ts";
import { intlButton, intlOn, sendIntl } from "./intl.ts";
import { boardOf, onBoardClick, startBoard } from "./board.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const DEFAULT_WELCOME = "Olá, {nome}! 👋\nEscolha uma opção abaixo para liberar seu acesso:";

async function upsertLead(bot: Bot, from: Any, chatId: number, startParam: string | null) {
  const base = {
    chat_id: chatId, first_name: from.first_name ?? null, last_name: from.last_name ?? null,
    username: from.username ?? null, language_code: from.language_code ?? null, is_premium: !!from.is_premium, last_seen_at: new Date().toISOString(), is_blocked: false,
  };
  // Lead que já existe: o id vem da memória/consulta e a atualização (nome, visto por último) roda depois de responder.
  const known = await cached(`lead:${bot.id}:${from.id}`, 600_000, async () => {
    const { data } = await db.from("bot_leads").select("id").eq("bot_id", bot.id).eq("telegram_user_id", from.id).maybeSingle();
    return (data?.id as string | undefined) ?? null;
  });
  if (known) {
    later((async () => { await db.from("bot_leads").update(base).eq("id", known); })());
    return { id: known, isNew: false };
  }
  const { data, error } = await db.from("bot_leads").insert({
    ...base, workspace_id: bot.workspace_id, bot_id: bot.id, telegram_user_id: from.id, start_param: startParam,
  }).select("id").single();
  if (error) throw new Error(error.message);
  return { id: data.id as string, isNew: true };
}

/** Botões extras do /start: links do fluxo, prévia que some e packs. */
async function welcomeExtras(bot: Bot, flow: Flow | null) {
  const rows: { text: string; url?: string; callback_data?: string }[][] = [];
  const preview = (await stepsOf(flow?.id, "preview"))[0];
  if (preview) rows.push([{ text: preview.options.button_text || "👀 Ver prévia", callback_data: `prev:${preview.id}` }]);
  if ((await offersOf(bot, ["pack"])).length) rows.push([{ text: "📦 Packs avulsos", callback_data: "packs" }]);
  const cmb = flow?.settings.combo;
  if (cmb?.enabled && (cmb.offer_ids ?? []).length) rows.unshift([paint({ text: (cmb.button_text || "🎁 Monte seu combo").slice(0, 64), callback_data: "cmb:open" }, colorOf(flow, "plans"))]);
  const lc = colorOf(flow, "links");
  for (const l of (flow?.settings.welcome_links ?? []).filter((x) => x?.text && /^https?:\/\//.test(x.url)).slice(0, 3)) rows.push([paint({ text: l.text, url: l.url }, lc)]);
  const support = (flow?.settings.support ?? "").trim().replace(/^@/, "");
  if (/^[A-Za-z0-9_]{4,32}$/.test(support)) rows.push([paint({ text: "💬 Suporte", url: `https://t.me/${support}` }, lc)]);
  if (intlOn(flow)) rows.push([intlButton(flow)]);
  return rows;
}

/** Boas-vindas: normal (texto + planos), com botão de chamada (CTA) ou com os planos numa 2ª mensagem. */
async function sendWelcome(bot: Bot, flow: Flow | null, token: string, chatId: number, intro: string, keep: (id: number) => void) {
  const s = flow?.settings ?? {};
  const extra = await welcomeExtras(bot, flow);
  const cta = (s.welcome_cta?.text ?? "").trim();
  if (cta) {
    const url = /^https:\/\//.test(s.welcome_cta?.url ?? "") ? s.welcome_cta?.url : undefined;
    const btn = paint(url ? { text: cta.slice(0, 60), url } : { text: cta.slice(0, 60), callback_data: "plans" }, colorOf(flow, "cta"));
    const r = await tg<Any>(token, "sendMessage", { chat_id: chatId, text: intro, parse_mode: "HTML", reply_markup: { inline_keyboard: [[btn], ...extra] } });
    keep(r.message_id);
    return intro;
  }
  if (s.welcome_split) {
    const r = await tg<Any>(token, "sendMessage", { chat_id: chatId, text: intro, parse_mode: "HTML" });
    keep(r.message_id);
    const second = fill(s.welcome_split_text || "👇 Escolha seu plano:", {});
    return `${intro}\n\n${await sendPlans(bot, flow, token, chatId, second, { extra, sent: keep })}`;
  }
  if (menuItems(flow).length) {
    // Menu de botões: só os nomes no /start; o preço aparece na tela de cada um.
    const r = await tg<Any>(token, "sendMessage", { chat_id: chatId, text: intro, parse_mode: "HTML", reply_markup: { inline_keyboard: [...menuRows(flow), ...extra] } });
    keep(r.message_id);
    return intro;
  }
  return await sendPlans(bot, flow, token, chatId, intro, { extra, sent: keep });
}

async function onStart(bot: Bot, token: string, msg: Any) {
  const t0 = Date.now();
  const param = String(msg.text ?? "").split(/\s+/)[1]?.slice(0, 64) ?? null;
  // Lead e fluxo ao mesmo tempo; a resposta sai antes de qualquer registro.
  const [lead, flow] = await Promise.all([upsertLead(bot, msg.from, msg.chat.id, param), loadFlow(bot)]);
  const board = boardOf(flow);
  ensureCommands(bot, token, flow);
  let sent = "";
  const ids: number[] = [];
  if (board && flow) {
    // Fluxo em modo QUADRO: o robô segue os blocos e setas desenhados no Superflow.
    await startBoard({ bot, flow, board, token, chatId: msg.chat.id, leadId: lead.id, from: msg.from ?? {} });
  } else {
    const raw = flow?.settings.welcome_text || bot.welcome_text || DEFAULT_WELCOME;
    const intro = fill(raw, { nome: esc(msg.from.first_name ?? ""), "bot.nome": esc(bot.name), "bot.username": bot.username ?? "" });
    if (flow?.settings.welcome_media?.length) {
      ids.push(...await sendMedia(token, msg.chat.id, flow.settings.welcome_media).catch((e) => { console.error("mídia", e.message); return [] as number[]; }));
    }
    sent = await sendWelcome(bot, flow, token, msg.chat.id, intro, (id) => ids.push(id));
  }
  const ms = Date.now() - t0;
  // Tudo daqui para baixo roda depois que a pessoa já recebeu as boas-vindas.
  later((async () => {
    await logMessage(bot.workspace_id, lead.id, "in", msg.text ?? "/start");
    await attachOrigin(bot.workspace_id, lead.id, param).catch((e) => console.error("origem", (e as Error).message));
    if (lead.isNew) await track("start", { bot, leadId: lead.id });
    await db.from("bot_events").insert({ workspace_id: bot.workspace_id, bot_id: bot.id, lead_id: lead.id, type: "start", meta: { ...(param ? { start: param } : {}), ms } });
    if (board) return;
    await logMessage(bot.workspace_id, lead.id, "out", sent);
    // Apagar as boas-vindas depois de um tempo (máx. 48 h: o Telegram não deixa apagar depois disso).
    const hours = Math.min(47.9, Math.max(0, Number(flow?.settings.welcome_delete_hours ?? 0)));
    if (hours > 0 && ids.length) {
      await db.from("tg_scheduled_deletes").insert({ bot_id: bot.id, chat_id: msg.chat.id, message_ids: ids, due_at: new Date(Date.now() + hours * 3_600_000).toISOString() });
    }
    // Telegram em outro idioma + oferta internacional automática: manda logo depois das boas-vindas.
    const lang = String(msg.from?.language_code ?? "");
    if (flow?.settings.intl?.auto && lang && !lang.startsWith("pt")) await sendIntl(bot, flow, token, msg.chat.id, lead.id).catch((e) => console.error("intl", e.message));
    await scheduleDownsells(bot, lead.id);
  })());
}

type Ctx = { bot: Bot; token: string; cq: Any; chatId: number; leadId: string; flow: Flow | null };

/** Registra o toque num plano/oferta (mesmo que a pessoa desista antes do PIX). */
async function click(c: Ctx, offerId: string, etapa: string) {
  later((async () => { await db.from("bot_events").insert({ workspace_id: c.bot.workspace_id, bot_id: c.bot.id, lead_id: c.leadId, type: "clique", offer_id: offerId, meta: { etapa } }); })());
}

/** "Confirmar o plano antes do PIX" (opção em Pagamentos). */
async function askConfirm(c: Ctx, offer: { id: string; name: string; price: number }) {
  const text = `Você escolheu <b>${esc(offer.name)}</b> por ${brl(offer.price)}. Posso gerar o PIX?`;
  await tg(c.token, "sendMessage", { chat_id: c.chatId, text, parse_mode: "HTML", reply_markup: { inline_keyboard: [
    [paint({ text: "✅ Sim, gerar o PIX", callback_data: `buy:${offer.id}:ok` }, colorOf(c.flow, "confirm"))], [{ text: "↩️ Ver outros planos", callback_data: "plans" }],
  ] } });
  return "";
}

type Bump = NonNullable<Awaited<ReturnType<typeof bumpOf>>>;

/** Pergunta do order bump antes do PIX ("quer levar também X?"). yes/no = callbacks de cada resposta. */
async function askBump(c: Ctx, bump: Bump, yes: string, no: string) {
  if (bump.step.media?.length) await sendMedia(c.token, c.chatId, bump.step.media).catch(() => {});
  const text = fill(bump.step.message || "Antes de pagar: quer levar também <b>{produto}</b> por mais {valor}?", { nome: esc(c.cq.from.first_name ?? ""), produto: esc(bump.offer.name), valor: brl(bump.offer.price) });
  await tg(c.token, "sendMessage", { chat_id: c.chatId, text, parse_mode: "HTML", reply_markup: { inline_keyboard: [
    [paint({ text: bump.step.options.accept_text || `✅ Sim, quero adicionar (+${brl(bump.offer.price)})`, callback_data: yes }, colorOf(c.flow, "accept"))],
    [paint({ text: bump.step.options.decline_text || "Não, obrigado", callback_data: no }, colorOf(c.flow, "decline"))],
  ] } });
  await logMessage(c.bot.workspace_id, c.leadId, "out", text, "bump");
  return "";
}

/** Escolheu um plano ou pack. Com order bump da etapa → pergunta o bump antes de gerar o PIX. */
async function onBuy(c: Ctx, offerId: string, confirmed: boolean) {
  const offer = (await offersOf(c.bot, ["plano", "pack"])).find((o) => o.id === offerId);
  if (!offer) return "Esse plano não está mais disponível.";
  const stage = offer.role === "pack" ? "pack" : "inicial";
  if (!confirmed) await click(c, offer.id, stage);
  if (!confirmed && c.flow?.settings.pix_confirm) return await askConfirm(c, offer);
  const bump = await bumpOf(c.flow?.id, stage);
  if (bump) return await askBump(c, bump, `bmp:${offer.id}:y`, `bmp:${offer.id}:n`);
  return await createPix(c.bot, c.flow, c.token, c.chatId, c.leadId, c.cq.from, { offer, amount: Number(offer.price), kind: stage });
}

async function onBump(c: Ctx, offerId: string, yes: boolean) {
  const offer = (await offersOf(c.bot, ["plano", "pack"])).find((o) => o.id === offerId);
  if (!offer) return "Esse plano não está mais disponível.";
  const stage = offer.role === "pack" ? "pack" : "inicial";
  const bump = yes ? await bumpOf(c.flow?.id, stage) : null;
  return await createPix(c.bot, c.flow, c.token, c.chatId, c.leadId, c.cq.from, { offer, amount: Number(offer.price), kind: stage, extras: bump ? [bump.offer] : [] });
}

async function onRenew(c: Ctx, offerId: string) {
  const offer = (await offersOf(c.bot)).find((o) => o.id === offerId);
  if (!offer) return "Esse plano não está mais disponível.";
  await click(c, offer.id, "renovacao");
  return await createPix(c.bot, c.flow, c.token, c.chatId, c.leadId, c.cq.from, { offer, amount: discounted(offer.price, clampPct(c.flow?.settings.renew_discount)), kind: "renovacao" });
}

/** Combo do formulário (Planos › Combo): abre, marca/desmarca e finaliza no PIX. Mesma regra do bloco do Quadro. */
async function onFormCombo(c: Ctx, action: string, offerId: string) {
  const cfg = c.flow?.settings.combo;
  if (!c.flow || !cfg?.enabled) return "Essa opção não está mais disponível.";
  const offers = comboOffers(cfg, await offersOf(c.bot, ["plano", "pack"]));
  const key = { lead_id: c.leadId, flow_id: c.flow.id };
  const { data } = await db.from("tg_board_state").select("ctx").match(key).maybeSingle();
  const picked: string[] = action === "open" ? [] : ((data?.ctx as Any)?.combo ?? []);
  const kb = (p: string[]) => comboKeyboard(cfg, offers, p, (id) => `cmb:t:${id}`, "cmb:ok", paint as never);
  const save = (p: string[]) => db.from("tg_board_state").upsert({ ...key, ctx: { ...((data?.ctx as Any) ?? {}), combo: p }, updated_at: new Date().toISOString() });
  if (action === "open") {
    await save([]);
    const rules = comboRules(cfg);
    const text = `${fill(cfg.text || "Monte seu combo 👇", { nome: esc(c.cq.from.first_name ?? "") })}${rules ? `\n\n${rules}` : ""}`;
    await tg(c.token, "sendMessage", { chat_id: c.chatId, text, parse_mode: "HTML", reply_markup: { inline_keyboard: kb([]) } });
    await logMessage(c.bot.workspace_id, c.leadId, "out", text, "combo");
    return "";
  }
  if (action === "t" && offerId) {
    const next = toggle(cfg, picked, offerId);
    await save(next);
    const mid = c.cq.message?.message_id;
    if (mid) await tg(c.token, "editMessageReplyMarkup", { chat_id: c.chatId, message_id: mid, reply_markup: { inline_keyboard: kb(next) } }).catch(() => {});
    return "";
  }
  const sel = offers.filter((o) => picked.includes(o.id));
  if (!sel.length) return "Marque pelo menos um item.";
  await save([]);
  await click(c, sel[0].id, "combo");
  const { total } = comboPrice(cfg, sel);
  return await createPix(c.bot, c.flow, c.token, c.chatId, c.leadId, c.cq.from, { offer: sel[0], amount: Number(sel[0].price), kind: "inicial", extras: sel.slice(1), total });
}

/** Aceitou o downsell. answer = resposta do order bump ("y"/"n"); vazio = ainda não perguntou. */
async function onDownsell(c: Ctx, stepId: string, idx: number, answer = "") {
  const s = await stepById(stepId);
  const offer = (await offersOf(c.bot))[idx];
  if (!s || !offer) return "Essa oferta não está mais disponível.";
  if (!answer) {
    await markAnswer(stepId, c.leadId, "aceito");
    await click(c, offer.id, "downsell");
    const bump = await bumpOf(c.flow?.id, "downsell");
    if (bump) return await askBump(c, bump, `bd:${stepId}:${idx}:y`, `bd:${stepId}:${idx}:n`);
  }
  const bump = answer === "y" ? await bumpOf(c.flow?.id, "downsell") : null;
  return await createPix(c.bot, c.flow, c.token, c.chatId, c.leadId, c.cq.from, { offer, amount: discounted(offer.price, clampPct(s.discount)), kind: "downsell", stepId, extras: bump ? [bump.offer] : [] });
}

async function onUpsell(c: Ctx, stepId: string, yes: boolean) {
  const s = await stepById(stepId);
  if (!s) return "Essa oferta não está mais disponível.";
  const prev = await markAnswer(stepId, c.leadId, yes ? "aceito" : "recusado");
  if (!yes) {
    // Recusou: manda o próximo upsell da sequência (se houver).
    await scheduleUpsell({ id: prev?.payment_id ?? "", workspace_id: c.bot.workspace_id, bot_id: c.bot.id, lead_id: c.leadId, kind: "upsell", step_id: stepId });
    return "Tudo bem!";
  }
  const offer = await offerById(s.offer_id);
  if (!offer) return "Essa oferta não está mais disponível.";
  await click(c, offer.id, "upsell");
  const bump = await bumpOf(c.flow?.id, "upsell");
  if (bump) return await askBump(c, bump, `bu:${stepId}:y`, `bu:${stepId}:n`);
  return await createPix(c.bot, c.flow, c.token, c.chatId, c.leadId, c.cq.from, { offer, amount: discounted(offer.price, clampPct(s.discount)), kind: "upsell", stepId });
}

/** Respondeu o order bump depois de aceitar o upsell. */
async function onUpsellBump(c: Ctx, stepId: string, yes: boolean) {
  const s = await stepById(stepId);
  const offer = s ? await offerById(s.offer_id) : null;
  if (!s || !offer) return "Essa oferta não está mais disponível.";
  const bump = yes ? await bumpOf(c.flow?.id, "upsell") : null;
  return await createPix(c.bot, c.flow, c.token, c.chatId, c.leadId, c.cq.from, { offer, amount: discounted(offer.price, clampPct(s.discount)), kind: "upsell", stepId, extras: bump ? [bump.offer] : [] });
}

/** Botão de plano de uma campanha de remarketing (com o desconto da campanha). */
async function onRemarketing(c: Ctx, campaignId: string, idx: number) {
  const { data: camp } = await db.from("remarketing_campaigns").select("id,message,bot_id").eq("id", campaignId).maybeSingle();
  const offer = (await offersOf(c.bot))[idx];
  if (!camp || camp.bot_id !== c.bot.id || !offer) return "Essa oferta não está mais disponível.";
  await click(c, offer.id, "remarketing");
  return await createPix(c.bot, c.flow, c.token, c.chatId, c.leadId, c.cq.from, { offer, amount: discounted(offer.price, clampPct(camp.message?.discount)), kind: "remarketing", campaignId });
}

async function onPacks(c: Ctx) {
  const packs = await offersOf(c.bot, ["pack"]);
  if (!packs.length) return "Nenhum pack disponível agora.";
  await sendPlans(c.bot, c.flow, c.token, c.chatId, "📦 <b>Packs avulsos</b> — escolha o que quer levar:", { offers: packs });
  return "";
}

async function onCheck(c: Ctx, paymentId: string) {
  const { data: p } = await db.from("payments").select("*, bot_leads!inner(telegram_user_id)").eq("id", paymentId).eq("bot_id", c.bot.id).maybeSingle();
  if (!p || Number(p.bot_leads.telegram_user_id) !== Number(c.cq.from.id)) return "Pedido não encontrado.";
  if (!p.pix_code && p.status === "gerado") {
    // Código ainda não tinha vindo: tenta mostrar agora.
    const gw = await loadGateway(p.gateway_id);
    const code = gw ? (await check(gw, p.external_id)).code : null;
    if (code) {
      await db.from("payments").update({ pix_code: code, qr_sent: true }).eq("id", p.id);
      await sendPix(c.bot, c.flow, c.token, c.chatId, { ...p, pix_code: code } as Payment, "Seu pedido", c.cq.from.first_name ?? "");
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
    // Pode postar: em grupo, todo admin posta; em canal, precisa da permissão "publicar mensagens".
    can_post: admin && (chat.type !== "channel" || !!st.can_post_messages),
  };
  if (admin) await db.from("vip_groups").upsert(row, { onConflict: "bot_id,chat_id" });
  else await db.from("vip_groups").update({ bot_is_admin: false, can_invite: false, can_ban: false, can_post: false, updated_at: row.updated_at }).eq("bot_id", bot.id).eq("chat_id", chat.id);
}

async function route(c: Ctx, kind: string, a: string, b: string, d = "") {
  if (kind === "g" && a) {
    const board = boardOf(c.flow);
    const handle = d ? `${b}:${d}` : b ?? "";
    return board && c.flow ? await onBoardClick({ bot: c.bot, flow: c.flow, board, token: c.token, chatId: c.chatId, leadId: c.leadId, from: c.cq.from ?? {}, messageId: c.cq.message?.message_id }, a, handle) : "Essa opção não está mais disponível.";
  }
  if (kind === "cmb") return await onFormCombo(c, a, b);
  if (kind === "bd" && a) return await onDownsell(c, a, Number(b), d || "n");
  if (kind === "bu" && a) return await onUpsellBump(c, a, b === "y");
  if (kind === "intl") return await sendIntl(c.bot, c.flow, c.token, c.chatId, c.leadId);
  if (kind === "buy" && a) return await onBuy(c, a, b === "ok");
  if (kind === "bmp" && a) return await onBump(c, a, b === "y");
  if (kind === "renew" && a) return await onRenew(c, a);
  if (kind === "dwn" && a) return await onDownsell(c, a, Number(b));
  if (kind === "up" && a) return await onUpsell(c, a, b === "y");
  if (kind === "packs") return await onPacks(c);
  if (kind === "mn" && a) return (await sendMenuItem(c.bot, c.flow, c.token, c.chatId, a, c.cq.from?.first_name ?? "").then((t) => { if (t) void logMessage(c.bot.workspace_id, c.leadId, "out", t, "menu"); return t; })) == null ? "Essa opção não está mais disponível." : "";
  if (kind === "plans" && menuItems(c.flow).length) {
    const intro = fill(c.flow?.settings.welcome_split_text || "👇 Escolha uma opção:", { nome: esc(c.cq.from?.first_name ?? "") });
    await tg(c.token, "sendMessage", { chat_id: c.chatId, text: intro, parse_mode: "HTML", reply_markup: { inline_keyboard: [...menuRows(c.flow), ...await welcomeExtras(c.bot, c.flow)] } });
    return "";
  }
  if (kind === "plans") { await sendPlans(c.bot, c.flow, c.token, c.chatId, fill(c.flow?.settings.welcome_split_text || "👇 Escolha seu plano:", {}), { extra: await welcomeExtras(c.bot, c.flow) }); return ""; }
  if (kind === "rmk" && a) return await onRemarketing(c, a, Number(b));
  if (kind === "check" && a) return await onCheck(c, a);
  if (kind === "prev" && a) {
    const s = await stepById(a);
    return s ? await runPreview(c.bot, c.flow, c.token, c.chatId, c.leadId, c.cq.from.first_name ?? "", s) : "Prévia indisponível.";
  }
  return "";
}

async function onCallback(bot: Bot, token: string, cq: Any) {
  const [kind, a, b, d] = String(cq.data ?? "").split(":");
  let answer = "";
  try {
    const chatId = cq.message?.chat?.id ?? cq.from.id;
    const lead = await upsertLead(bot, cq.from, chatId, null);
    answer = await route({ bot, token, cq, chatId, leadId: lead.id, flow: await loadFlow(bot) }, kind, a, b, d);
  } catch (e) {
    console.error("callback", (e as Error).message);
    await alert(bot, kind === "check" ? "Falha ao conferir um pagamento" : "Falha ao atender um clique (o lead viu \"Não consegui concluir\")", (e as Error).message);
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

/** Alguém entrou num grupo VIP: manda a boas-vindas do grupo (se tiver). */
async function onMemberJoined(bot: Bot, token: string, u: Any) {
  const was = u.old_chat_member?.status, now = u.new_chat_member?.status;
  if (!["member", "restricted"].includes(now) || ["member", "administrator", "creator", "restricted"].includes(was)) return;
  const { data: g } = await db.from("vip_groups").select("welcome_text").eq("bot_id", bot.id).eq("chat_id", u.chat?.id).maybeSingle();
  if (!g?.welcome_text) return;
  const user = u.new_chat_member?.user ?? {};
  await tg(token, "sendMessage", { chat_id: u.chat.id, text: fill(g.welcome_text, { nome: esc(user.first_name ?? "") }), parse_mode: "HTML" });
}

export async function handleTelegram(req: Request, botId: string): Promise<Response> {
  const bot = await cached(`bot:${botId}`, 10_000, () => loadBot(botId));
  if (!bot) return new Response("bot desconhecido", { status: 404 });
  // Robô "só registro" ou "robô próprio": não responde nada (segurança extra caso o webhook ainda aponte para cá).
  if (bot.mode !== "ativo") return new Response("ok");
  const [secret, u, token] = await Promise.all([
    cached(`hook:${bot.id}`, 300_000, () => webhookSecret(bot.id)),
    req.json().catch(() => ({})) as Promise<Any>,
    botToken(bot),
  ]);
  if (!sameText(req.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) return new Response("não autorizado", { status: 401 });
  try {
    const m = u.message;
    if (m?.chat?.type === "private" && m.text?.startsWith("/start")) await onStart(bot, token, m);
    else if (m?.chat?.type === "private" && m.text?.startsWith("/")) {
      // Menu de comandos (/suporte, /status…; /proxima e /recomecar só na conta de teste). Comando desconhecido vira mensagem normal.
      const r = (await onTestCommand(bot, token, m)) || await onCommand(bot, token, m, await loadFlow(bot));
      if (r === "start") await onStart(bot, token, m);
      await onOtherMessage(bot, m);
    }
    else if (m?.chat?.type === "private") await onOtherMessage(bot, m);
    else if (u.callback_query) await onCallback(bot, token, u.callback_query);
    else if (u.my_chat_member) await onChatMember(bot, u.my_chat_member);
    else if (u.chat_member) await onMemberJoined(bot, token, u.chat_member);
  } catch (e) {
    console.error("telegram", (e as Error).message);
    await alert(bot, "Erro ao responder no robô", (e as Error).message);
    await db.from("bots").update({ last_error: (e as Error).message.slice(0, 300) }).eq("id", bot.id);
  }
  return new Response("ok"); // 200 sempre, senão o Telegram fica reenviando
}
