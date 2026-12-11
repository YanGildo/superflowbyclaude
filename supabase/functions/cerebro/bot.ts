// Segundo cérebro · webhook do Telegram. Só responde ao dono (conta ligada pelo código do painel); o resto é ignorado.
import { brainToken, brl, db, esc, hhmm, ddmm, loadBrain, MENU, sameText, setState, tg, webhookSecret, type Any, type Brain } from "./db.ts";
import { parseExpense, parseWhen, quickWhen } from "./parse.ts";
import { completeTask, saveExpense, saveNote, saveProposal, saveReminder, saveTask, snooze, topCategories, undo } from "./save.ts";
import { aiBlocked, askClaude, describe, type Proposal } from "./ai.ts";
import { agendaView, pendingView, type View } from "./views.ts";

type Btn = { text: string; callback_data: string };
const ok = () => new Response("ok");
const kb = (rows: Btn[][]) => ({ inline_keyboard: rows });
const undoBtn = (kind: string, id: string) => kb([[{ text: "↩️ Desfazer", callback_data: `undo:${kind}:${id}` }]]);
const WHEN_BTNS: Btn[][] = [
  [{ text: "Em 30 min", callback_data: "w:30m" }, { text: "Em 1 h", callback_data: "w:1h" }, { text: "Em 3 h", callback_data: "w:3h" }],
  [{ text: "Hoje 18h", callback_data: "w:18h" }, { text: "Amanhã 9h", callback_data: "w:am9" }],
];
const whenLabel = (at: string) => `${ddmm(at)} às ${hhmm(at)}`;

export async function handleTelegram(req: Request, id: string): Promise<Response> {
  const b = await loadBrain(id);
  if (!b) return new Response("robô não encontrado", { status: 404 });
  const secret = await webhookSecret(b.id);
  if (!sameText(req.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) return new Response("não autorizado", { status: 401 });
  const u: Any = await req.json().catch(() => null);
  if (!u?.update_id) return ok();
  // Idempotência: o mesmo update (reenvio do Telegram) só é tratado uma vez.
  const { data: fresh } = await db.from("brain_bots").update({ last_update_id: u.update_id }).eq("id", b.id).lt("last_update_id", u.update_id).select("id");
  if (!fresh?.length) return ok();
  const token = await brainToken(b);
  try {
    if (u.message) await onMessage(b, token, u.message);
    else if (u.callback_query) await onButton(b, token, u.callback_query);
  } catch (e) {
    const chat = u.message?.chat?.id ?? u.callback_query?.message?.chat?.id;
    if (chat && chat === b.chat_id) await tg(token, "sendMessage", { chat_id: chat, text: `⚠️ Não deu certo: ${esc((e as Error).message)}`, parse_mode: "HTML" }).catch(() => {});
    console.error("cerebro", (e as Error).message);
  }
  return ok();
}

const send = (token: string, chat: number, text: string, markup?: unknown) =>
  tg(token, "sendMessage", { chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true, ...(markup ? { reply_markup: markup } : {}) });
const sendView = (token: string, chat: number, v: View) => send(token, chat, v.text, v.buttons.length ? kb(v.buttons) : MENU);

/** /start CÓDIGO liga a conta; depois disso só essa conta é atendida. */
async function link(b: Brain, token: string, msg: Any): Promise<boolean> {
  const code = String(msg.text ?? "").replace(/^\/start\s*/i, "").trim().toUpperCase();
  const valid = b.link_code && code && sameText(code, b.link_code) && b.link_expires_at && Date.parse(b.link_expires_at) > Date.now();
  if (!valid || msg.chat?.type !== "private") return false;
  await db.from("brain_bots").update({ tg_user_id: msg.from.id, chat_id: msg.chat.id, link_code: null, link_expires_at: null, state: {}, last_error: null })
    .eq("id", b.id);
  await send(token, msg.chat.id, "🧠 <b>Pronto! Este robô agora é só seu.</b>\n\nUse os botões abaixo para anotar, criar tarefas, lembretes e gastos, ou ver a agenda e os pendentes.", MENU);
  return true;
}

async function onMessage(b: Brain, token: string, msg: Any) {
  const text = String(msg.text ?? "").trim();
  if (!b.tg_user_id) { if (text.startsWith("/start")) await link(b, token, msg); return; }
  if (msg.from?.id !== b.tg_user_id || msg.chat?.id !== b.chat_id) return; // não é o dono: silêncio
  const chat = b.chat_id!;
  if (!text) return void send(token, chat, "Por enquanto eu entendo texto e os botões (áudio ainda não).", MENU);

  const cmd = text.toLowerCase();
  if (cmd.startsWith("/start") || cmd === "/menu") { await setState(b.id, {}); return void send(token, chat, "🧠 O que vamos guardar?", MENU); }
  if (cmd === "/cancelar") { await setState(b.id, {}); return void send(token, chat, "Cancelado.", MENU); }
  if (cmd === "/agenda" || text === "📅 Agenda de hoje") { await setState(b.id, {}); return void sendView(token, chat, await agendaView(b)); }
  if (cmd === "/pendentes" || text === "📋 Pendentes") { await setState(b.id, {}); return void sendView(token, chat, await pendingView(b)); }
  const ask: Record<string, [NonNullable<Brain["state"]["wait"]>, string]> = {
    "📝 Anotação": ["nota", "📝 Manda a anotação:"],
    "✅ Tarefa": ["tarefa", "✅ Qual é a tarefa?"],
    "⏰ Lembrete": ["lembrete", "⏰ Do que eu te lembro?"],
    "💸 Gasto": ["gasto", "💸 Quanto e com o quê?\nEx.: <code>35,90 almoço</code>"],
  };
  if (ask[text]) { await setState(b.id, { wait: ask[text][0] }); return void send(token, chat, ask[text][1], { force_reply: true, input_field_placeholder: "Escreva aqui…" }); }

  const st = b.state ?? {};
  if (st.wait === "nota") {
    const id = await saveNote(b, text);
    await setState(b.id, {});
    return void send(token, chat, "📝 Anotado. Fica em Notas rápidas no Superflow.", undoBtn("n", id));
  }
  if (st.wait === "tarefa") {
    await setState(b.id, { wait: "tarefa", draft: { title: text } });
    return void send(token, chat, `✅ <b>${esc(text)}</b>\nPara quando?`, kb([[{ text: "Hoje", callback_data: "t:hoje" }, { text: "Amanhã", callback_data: "t:amanha" }, { text: "Sem data", callback_data: "t:sem" }]]));
  }
  if (st.wait === "lembrete") {
    await setState(b.id, { wait: "quando", draft: { title: text } });
    return void send(token, chat, `⏰ <b>${esc(text)}</b>\nQuando? Toque num botão ou escreva (ex.: <code>14:30</code>, <code>amanhã 10h</code>, <code>sexta 9h</code>, <code>25/12 9h</code>, <code>em 20 min</code>).`, kb(WHEN_BTNS));
  }
  if (st.wait === "quando" && st.draft?.title) {
    const at = parseWhen(text);
    if (!at) return void send(token, chat, "Não entendi a hora. Tente <code>18:30</code>, <code>amanhã 9h</code> ou <code>em 2 h</code>.", kb(WHEN_BTNS));
    return void finishReminder(b, token, chat, String(st.draft.title), at);
  }
  if (st.wait === "gasto") {
    const p = parseExpense(text);
    if (!p) return void send(token, chat, "Faltou o valor. Ex.: <code>35,90 almoço</code>");
    const cats = await topCategories(b);
    await setState(b.id, { wait: "gasto", draft: p });
    const rows: Btn[][] = [];
    for (let i = 0; i < cats.length; i += 2) rows.push(cats.slice(i, i + 2).map((c) => ({ text: c.name, callback_data: `c:${c.id}` })));
    rows.push([{ text: "Sem categoria", callback_data: "c:none" }]);
    return void send(token, chat, `💸 <b>${brl(p.amount)}</b>${p.description ? ` · ${esc(p.description)}` : ""}\nQual categoria?`, kb(rows));
  }
  await askAI(b, token, chat, text);
}

const BLOCKED: Record<string, string> = {
  sem_chave: "Escolha um botão abaixo 👇\n<i>Para escrever do seu jeito, cole a chave da API do Claude no Superflow (Segundo cérebro).</i>",
  desligada: "Escolha um botão abaixo 👇\n<i>O texto livre está desligado no Superflow (Segundo cérebro).</i>",
  teto: "Escolha um botão abaixo 👇",
};

/** Texto livre → Claude. Consultas respondem na hora; o que for gravar pede ✅ Salvar. */
async function askAI(b: Brain, token: string, chat: number, text: string) {
  const blocked = aiBlocked(b);
  if (blocked === "teto" && b.ai_cap_warned !== b.ai_month) {
    await db.from("brain_bots").update({ ai_cap_warned: b.ai_month }).eq("id", b.id);
    return void send(token, chat, `⚠️ O gasto com a IA chegou ao teto do mês (${brl(Number(b.ai_cap_brl))}). Até o mês virar, use os botões. Dá para subir o teto no Superflow.`, MENU);
  }
  if (blocked) return void send(token, chat, BLOCKED[blocked], MENU);
  await tg(token, "sendChatAction", { chat_id: chat, action: "typing" }).catch(() => {});
  const { reply, proposals } = await askClaude(b, text);
  if (!proposals.length) { await setState(b.id, {}); return void send(token, chat, esc(reply || "Não entendi. Pode explicar de outro jeito?"), MENU); }
  await setState(b.id, { wait: "ia", draft: { items: proposals } });
  const lines = proposals.map((p) => esc(describe(p))).join("\n");
  await send(token, chat, `${reply ? `${esc(reply)}\n\n` : ""}${lines}\n\n<b>Salvar?</b>`,
    kb([[{ text: "✅ Salvar", callback_data: "ia:ok" }, { text: "❌ Cancelar", callback_data: "ia:no" }]]));
}

async function finishReminder(b: Brain, token: string, chat: number, title: string, at: string) {
  const id = await saveReminder(b, title, at);
  await setState(b.id, {});
  await send(token, chat, `⏰ Combinado: <b>${esc(title)}</b>\nVou te lembrar ${whenLabel(at)}.`, undoBtn("t", id));
}

async function onButton(b: Brain, token: string, q: Any) {
  if (!b.tg_user_id || q.from?.id !== b.tg_user_id) return;
  const chat = b.chat_id!;
  const data = String(q.data ?? "");
  const [kind, a, c] = data.split(":");
  const answer = (text?: string) => tg(token, "answerCallbackQuery", { callback_query_id: q.id, ...(text ? { text } : {}) }).catch(() => {});
  const done = (text: string) => tg(token, "editMessageText", { chat_id: chat, message_id: q.message.message_id, text, parse_mode: "HTML" }).catch(() => {});
  const st = b.state ?? {};

  if (kind === "t" && st.wait === "tarefa" && st.draft?.title) {
    const id = await saveTask(b, String(st.draft.title), a);
    await setState(b.id, {});
    await done(`✅ Tarefa criada: <b>${esc(String(st.draft.title))}</b> (${a === "hoje" ? "hoje" : a === "amanha" ? "amanhã" : "sem data"})`);
    await tg(token, "editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id, reply_markup: undoBtn("t", id) }).catch(() => {});
    return answer();
  }
  if (kind === "w" && st.wait === "quando" && st.draft?.title) {
    const at = quickWhen(a);
    if (at) { await done(`⏰ <b>${esc(String(st.draft.title))}</b>`); await finishReminder(b, token, chat, String(st.draft.title), at); }
    return answer();
  }
  if (kind === "c" && st.wait === "gasto" && st.draft?.amount) {
    const cat = a === "none" ? null : a;
    const id = await saveExpense(b, Number(st.draft.amount), String(st.draft.description ?? ""), cat);
    await setState(b.id, {});
    const name = cat ? (q.message?.reply_markup?.inline_keyboard ?? []).flat().find((x: Btn) => x.callback_data === data)?.text : null;
    await done(`💸 Gasto salvo: <b>${brl(Number(st.draft.amount))}</b>${st.draft.description ? ` · ${esc(String(st.draft.description))}` : ""}${name ? ` · ${esc(name)}` : ""}`);
    await tg(token, "editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id, reply_markup: undoBtn("x", id) }).catch(() => {});
    return answer("Salvo");
  }
  if (kind === "ia") {
    const items = (st.wait === "ia" ? st.draft?.items : null) as Proposal[] | null;
    if (!items?.length) return answer("Esse botão já expirou.");
    await setState(b.id, {});
    if (a !== "ok") { await done("Cancelado. Nada foi salvo."); return answer(); }
    const saved: [string, string][] = [];
    for (const p of items) saved.push(await saveProposal(b, p));
    await done(`Salvo ✅\n${items.map((p) => esc(describe(p))).join("\n")}`);
    const rows = saved.map(([k, id], i) => [{ text: `↩️ Desfazer ${saved.length > 1 ? i + 1 : ""}`.trim(), callback_data: `undo:${k}:${id}` }]);
    await tg(token, "editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id, reply_markup: kb(rows) }).catch(() => {});
    return answer("Salvo");
  }
  if (kind === "done") {
    const title = await completeTask(b, a);
    await answer(title ? `Feito: ${title}`.slice(0, 190) : "Não achei essa tarefa.");
    if (q.message?.text?.startsWith("⏰ Lembrete")) return done(`✅ Feito: <b>${esc(title ?? "")}</b>`);
    if (!q.message?.text?.startsWith("📋 Pendentes")) return;
    const v = await pendingView(b);
    return tg(token, "editMessageText", { chat_id: chat, message_id: q.message.message_id, text: v.text, parse_mode: "HTML", reply_markup: kb(v.buttons) }).catch(() => {});
  }
  if (kind === "snz" && c) {
    const at = quickWhen(a);
    if (at) { await snooze(b, c, at); await done(`⏰ Adiado para ${whenLabel(at)}.`); }
    return answer();
  }
  if (kind === "undo" && c) {
    await undo(b, a, c);
    await done("↩️ Desfeito.");
    return answer("Desfeito");
  }
  return answer("Esse botão já expirou.");
}
