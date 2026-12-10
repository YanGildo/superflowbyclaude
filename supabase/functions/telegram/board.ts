// Motor do QUADRO: o robô segue os blocos e setas desenhados no Superflow (Fluxos › Quadro).
// Blocos: start · mensagem · planos · downsell · bump · pix · upsell · espera.
// Cada botão vira "g:<bloco>:<saída>". O que a pessoa escolheu (plano, desconto, bump) fica em tg_board_state.
// Tempo (espera, "não pagou em X min") fica na fila tg_board_runs, que o agendador roda a cada minuto.
import { colorOf, db, fill, later, loadBot, loadFlow, logMessage, paint, type Bot, type Flow, type Media } from "./db.ts";
import type { Payment } from "./deliver.ts";
import { createPix } from "./pix.ts";
import { videoExtra } from "./vdims.ts";
import { discounted, offersOf, type Offer } from "./plans.ts";
import { botToken } from "./db.ts";
import { brl, cachedIds, esc, fileIdOf, remember, tg } from "./tg.ts";
import { bumpPrice, comboKeyboard, comboOffers, comboPrice, comboRules, isUpgrade, toggle, upgradeNote, type ComboCfg } from "./combo.ts";
import { notOwned, packFor, packVars } from "./pack.ts";
import { cleanLabel, focusVars, getFocus, lifetimeOf, mediaForFocus, setFocus } from "./focus.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
type Btn = { id: string; text: string; url?: string; color?: "primary" | "success" | "danger" };
export type BNode = { id: string; type: string; data: Any };
type BEdge = { source: string; sourceHandle?: string | null; target: string };
export type Board = { nodes: BNode[]; edges: BEdge[] };
type State = { offer?: string; pct?: number; extras?: string[]; stage?: string; combo?: string[]; total?: number };
export type BCtx = { bot: Bot; flow: Flow; board: Board; token: string; chatId: number; leadId: string; from: { first_name?: string; last_name?: string }; depth?: number; messageId?: number; /** Texto do botão que a pessoa tocou (vira o {vip} do downsell). */ tap?: string };

/** O fluxo usa o quadro? */
export function boardOf(flow: Flow | null): Board | null {
  const b = (flow?.settings as Any)?.board as Board | undefined;
  return (flow?.settings as Any)?.engine === "quadro" && b?.nodes?.length ? b : null;
}

const nodeOf = (c: BCtx, id: string) => c.board.nodes.find((n) => n.id === id) ?? null;
const targets = (c: BCtx, id: string, handle: string) =>
  c.board.edges.filter((e) => e.source === id && (e.sourceHandle ?? "out") === handle).map((e) => e.target);

async function getState(c: BCtx): Promise<State> {
  const { data } = await db.from("tg_board_state").select("ctx").eq("lead_id", c.leadId).eq("flow_id", c.flow.id).maybeSingle();
  return (data?.ctx as State) ?? {};
}
async function setState(c: BCtx, s: State) {
  await db.from("tg_board_state").upsert({ lead_id: c.leadId, flow_id: c.flow.id, ctx: s, updated_at: new Date().toISOString() });
}

/** Segue todas as setas que saem de (bloco, saída). */
export async function follow(c: BCtx, id: string, handle: string) {
  for (const t of targets(c, id, handle)) await run(c, t);
}

type Kb = Record<string, unknown>[][];
const kind = (m: Media) => (m.type === "video" ? "video" : "photo");

/** Manda o bloco do jeito que foi desenhado: 1 mídia + texto curto numa mensagem só (com botões);
 *  várias mídias em álbum ou soltas; texto em cima ou embaixo; spoiler, proteger e sem prévia de link. */
async function sendRich(c: BCtx, d: Any, text: string, kb: Kb) {
  const media = (await mediaForFocus(((d.media ?? []) as Media[]).filter((m) => m?.url), d.media_for, c.leadId, c.flow.id)).slice(0, 10);
  const vis = media.filter((m) => m.type !== "audio");
  // Proteger: no bloco ou no fluxo todo (Quadro › 🔒). O PIX não usa isto, para o código continuar copiável.
  const base = { chat_id: c.chatId, ...(d.protect || (c.flow.settings as Any)?.protect_all ? { protect_content: true } : {}) };
  const markup = kb.length ? { reply_markup: { inline_keyboard: kb } } : {};
  const key = c.token.split(":")[0];
  const ids = await cachedIds(key, media.map((m) => m.url)).catch(() => new Map<string, string>());
  const src = (m: Media) => ids.get(m.url) ?? m.url;
  const keep = async (m: Media, msg: Any) => { if (!ids.has(m.url)) await remember(key, m.url, fileIdOf(msg, m.type === "audio" ? "audio" : kind(m))); };
  const spoiler = d.media_spoiler ? { has_spoiler: true } : {};
  const audios = async () => { for (const a of media.filter((m) => m.type === "audio")) await keep(a, await tg<Any>(c.token, "sendAudio", { ...base, audio: src(a) })); };
  const textMsg = async () => {
    if (!text && !kb.length) return;
    await tg(c.token, "sendMessage", { ...base, text: text || "👇", parse_mode: "HTML", ...markup, ...(d.no_preview ? { link_preview_options: { is_disabled: true } } : {}) });
  };
  const groups = [...new Set(vis.map((m) => m.g ?? ""))];
  if (groups.length > 1) return await sendGroups(c, d, groups.map((g) => vis.filter((m) => (m.g ?? "") === g)), { base, src, keep, spoiler, audios, textMsg });
  if (vis.length === 1 && text.length <= 1024) {
    const m = vis[0];
    const msg = await tg<Any>(c.token, m.type === "video" ? "sendVideo" : "sendPhoto", {
      ...base, [kind(m)]: src(m), ...(await videoExtra(m)), ...spoiler, ...markup, ...(text ? { caption: text, parse_mode: "HTML" } : {}), ...(d.text_pos === "acima" ? { show_caption_above_media: true } : {}),
    });
    await keep(m, msg);
    return await audios();
  }
  const above = d.text_pos === "acima";
  if (above) await textMsg();
  if (vis.length > 1 && (d.group_mode?.[groups[0]] ?? d.media_mode) !== "soltas") {
    const r = await tg<Any[]>(c.token, "sendMediaGroup", { ...base, media: await Promise.all(vis.map(async (m) => ({ type: kind(m), media: src(m), ...(await videoExtra(m)), ...spoiler }))) });
    for (const [i, msg] of (r ?? []).entries()) await keep(vis[i], msg);
  } else {
    for (const m of vis) await keep(m, await tg<Any>(c.token, m.type === "video" ? "sendVideo" : "sendPhoto", { ...base, [kind(m)]: src(m), ...(await videoExtra(m)), ...spoiler }));
  }
  await audios();
  if (!above) await textMsg();
}

type GroupKit = { base: Any; src: (m: Media) => string; keep: (m: Media, msg: Any) => Promise<void>; spoiler: Any; audios: () => Promise<void>; textMsg: () => Promise<void> };
/** Vários envios ("Junto" no quadro): cada envio sai como álbum ou uma de cada vez; o texto vai antes ou depois de tudo. */
async function sendGroups(c: BCtx, d: Any, groups: Media[][], k: GroupKit) {
  const above = d.text_pos === "acima";
  if (above) await k.textMsg();
  for (const list of groups) {
    const g = list[0].g ?? "";
    const mode = d.group_mode?.[g] ?? d.media_mode ?? "album";
    if (list.length > 1 && mode !== "soltas") {
      const r = await tg<Any[]>(c.token, "sendMediaGroup", { ...k.base, media: await Promise.all(list.map(async (m) => ({ type: kind(m), media: k.src(m), ...(await videoExtra(m)), ...k.spoiler }))) });
      for (const [i, msg] of (r ?? []).entries()) await k.keep(list[i], msg);
    } else {
      for (const m of list) await k.keep(m, await tg<Any>(c.token, m.type === "video" ? "sendVideo" : "sendPhoto", { ...k.base, [kind(m)]: k.src(m), ...(await videoExtra(m)), ...k.spoiler }));
    }
  }
  await k.audios();
  if (!above) await k.textMsg();
}

const vars = (c: BCtx) => ({ nome: esc(c.from.first_name ?? ""), "bot.nome": esc(c.bot.name), "bot.username": c.bot.username ?? "" });

/** Mensagem: mídias + texto + botões. Botão com link abre o link; sem link, segue a seta dele. */
async function runMessage(c: BCtx, n: BNode) {
  const d = n.data ?? {};
  // Mensagem com planos dentro (copiados/arrastados de outro bloco): mostra igual à vitrine e segue o "em seguida".
  if (((d.offer_ids ?? []) as string[]).length) {
    await runPlans(c, n);
    await follow(c, n.id, "next");
    return;
  }
  const btns = ((d.buttons ?? []) as Btn[]).filter((b) => b.text);
  const text = d.text ? fill(d.text, vars(c)) : "";
  const kb = btns.map((b) => [paint(/^https?:\/\//.test(b.url ?? "") ? { text: b.text.slice(0, 64), url: b.url } : { text: b.text.slice(0, 64), callback_data: `g:${n.id}:${b.id}` }, b.color ?? null)]);
  await sendRich(c, d, text, kb).catch(async (e) => { console.error("quadro mensagem", e.message); if (text || kb.length) await tg(c.token, "sendMessage", { chat_id: c.chatId, text: text || "👇", parse_mode: "HTML", ...(kb.length ? { reply_markup: { inline_keyboard: kb } } : {}) }); });
  if (text) await logMessage(c.bot.workspace_id, c.leadId, "out", text, "quadro");
  await follow(c, n.id, "next");
}

/** Downsell que segue a VIP escolhida: o plano vitalício da tela que a pessoa abriu por último. */
async function focusOffer(c: BCtx, all: Offer[]) {
  const f = await getFocus(c.leadId, c.flow.id);
  const offer = lifetimeOf((f?.offers ?? []).map((id) => all.find((o) => o.id === id)).filter(Boolean) as Offer[]);
  return { f, offer };
}

/** Downsell "segue a VIP": um botão só (saída "buy") com o vitalício da VIP que a pessoa abriu. */
async function runDynamicDownsell(c: BCtx, n: BNode) {
  const d = n.data ?? {};
  const { f, offer } = await focusOffer(c, await offersOf(c.bot, ["plano", "pack"]));
  if (!offer) return;
  const pct = Math.min(90, Math.max(0, Number(d.discount ?? 0)));
  const price = discounted(offer.price, pct);
  const v = { ...vars(c), ...focusVars(f), produto: esc(offer.name), valor: brl(price), de: brl(offer.price) };
  const text = fill(d.text || "Ainda dá tempo! Liberei um desconto no <b>{vip}</b>:", v);
  const btn = fill(d.buy_text || "{produto} · {valor}", v).replace(/<[^>]+>/g, "").slice(0, 64);
  await sendRich(c, d, text, [[paint({ text: btn, callback_data: `g:${n.id}:buy` }, colorOf(c.flow, "plans"))]]);
  await logMessage(c.bot.workspace_id, c.leadId, "out", text, "downsell");
}

/** Planos (ou downsell com desconto): um botão por plano; cada plano tem sua seta. */
async function runPlans(c: BCtx, n: BNode) {
  const d = n.data ?? {};
  if (n.type === "downsell" && d.dynamic) return await runDynamicDownsell(c, n);
  const all = await offersOf(c.bot, ["plano", "pack"]);
  const offers = ((d.offer_ids ?? []) as string[]).map((id) => all.find((o) => o.id === id)).filter(Boolean) as Offer[];
  // Guarda qual VIP a pessoa abriu (para o downsell que segue a VIP escolhida).
  if (n.type !== "downsell" && offers.length) later(setFocus(c.leadId, c.flow.id, { node: n.id, offers: offers.map((o) => o.id), label: cleanLabel(d.vip_name || c.tap || d.label || offers[0].name) }));
  const pct = Math.min(90, Math.max(0, Number(d.discount ?? 0)));
  const lines = offers.map((o) => `• <b>${esc(o.name)}</b> — ${pct ? `<s>${brl(o.price)}</s> ` : ""}${brl(discounted(o.price, pct))}`);
  const head = fill(d.text || (n.type === "downsell" ? "Ainda dá tempo! Liberei um desconto para você:" : "Escolha seu plano:"), vars(c));
  const text = !offers.length ? `${head}\n\n(Nenhum plano disponível no momento.)` : d.list_plans === true ? `${head}\n\n${lines.join("\n")}` : head;
  const color = colorOf(c.flow, "plans");
  const custom = (d.plan_buttons ?? {}) as Record<string, { text?: string; color?: Btn["color"] }>;
  const kb: Kb = offers.map((o) => [paint({ text: (custom[o.id]?.text || `${o.name} · ${brl(discounted(o.price, pct))}`).slice(0, 64), callback_data: `g:${n.id}:${o.id}` }, custom[o.id]?.color ?? c.flow.settings.button_colors?.plan?.[o.id] ?? color)]);
  // Botões extras do bloco de planos (ex.: "🎁 Monte seu combo"): cada um tem sua própria seta.
  for (const b of ((d.buttons ?? []) as Btn[]).filter((x) => x.text)) kb.push([paint(b.url ? { text: b.text.slice(0, 64), url: b.url } : { text: b.text.slice(0, 64), callback_data: `g:${n.id}:${b.id}` }, b.color ?? color)]);
  await sendRich(c, d, text, kb);
  await logMessage(c.bot.workspace_id, c.leadId, "out", text, n.type);
}

/** Combo: mesma regra do formulário (combo.ts): % por quantidade ou valor fechado. */
const comboKb = (n: BNode, offers: Offer[], picked: string[]): Kb =>
  withEyes(n, comboKeyboard(n.data ?? {}, offers, picked, (id) => `g:${n.id}:t:${id}`, `g:${n.id}:ok`, paint as never));

/** Opção preview_eye: um botão "👁" no fim; ele abre a escolha de qual grupo ver (números, 3 por linha + voltar). */
function withEyes(n: BNode, rows: Kb): Kb {
  if (!n.data?.preview_eye) return rows;
  return [...rows, [{ text: n.data?.preview_btn || "👁 Toque aqui para ver a prévia", callback_data: `g:${n.id}:pvm` }]];
}

const NUMS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"];

async function eyeMenu(c: BCtx, n: BNode) {
  const s = n.data?.as_bump ? await getState(c) : null;
  const items = (await comboItems(c, (n.data ?? {}) as Any)).filter((o) => o.id !== s?.offer).slice(0, 10);
  const keys = [...items.map((o, i) => ({ text: NUMS[i], callback_data: `g:${n.id}:pv:${o.id}` })), { text: n.data?.preview_back || "↩️ Voltar", callback_data: `g:${n.id}:pvx` }];
  const rows: Kb = [];
  for (let i = 0; i < keys.length; i += 3) rows.push(keys.slice(i, i + 3));
  const list = items.map((o, i) => `${NUMS[i]} ${o.name}`).join("\n");
  await tg(c.token, "sendMessage", { chat_id: c.chatId, text: `${n.data?.preview_ask || "Qual prévia você quer ver?"}\n\n${list}`, reply_markup: { inline_keyboard: rows } });
  return "";
}

async function onComboPreview(c: BCtx, n: BNode, handle: string) {
  if (handle === "pvm") return await eyeMenu(c, n);
  if (handle === "pvx") {
    if (c.messageId) await tg(c.token, "deleteMessage", { chat_id: c.chatId, message_id: c.messageId }).catch(() => {});
    return "";
  }
  const id = handle.slice(3);
  const tela = c.board.nodes.find((x) => x.type === "plans" && ((x.data?.offer_ids ?? []) as string[]).includes(id));
  if (!tela) return "Prévia indisponível.";
  const d = tela.data ?? {};
  const text = fill(d.text || "", vars(c));
  await sendRich(c, { ...d, protect: d.protect || n.data?.protect }, text, [[{ text: n.data?.preview_back || "↩️ Voltar ao combo", callback_data: `g:${n.id}:pvx` }]]);
  return "";
}

/** Itens do combo. Combo "depois da compra" (as_upsell) e order bump (as_bump) escondem o que a pessoa já tem. */
async function comboItems(c: BCtx, d: ComboCfg & { as_upsell?: boolean }) {
  const offers = comboOffers(d, await offersOf(c.bot, ["plano", "pack", "upsell"]));
  if (!d.as_upsell && !(d as Any).as_bump) return offers;
  return offers.filter(await notOwned(c.leadId));
}

/** Order bump em forma de combo: o plano que a pessoa acabou de escolher entra no preço, mas não aparece na lista. */
type BumpBase = { base: Offer; s: State };
async function bumpBase(c: BCtx): Promise<BumpBase | null> {
  const s = await getState(c);
  const base = await offerById(c, s.offer);
  return base ? { base: { ...base, price: discounted(base.price, s.pct ?? 0) }, s } : null;
}

function bumpKb(n: BNode, offers: Offer[], picked: string[], base: Offer): Kb {
  const d = (n.data ?? {}) as Any;
  const custom = (d.plan_buttons ?? {}) as Record<string, { text?: string; color?: Btn["color"] }>;
  const label = (o: Offer) => isUpgrade(base, o)
    ? `⬆️ Upgrade: ${o.name} · +${brl(Math.max(0, Number(o.price) - Number(base.price)))}`
    : `${o.name} · ${brl(Number(o.price))}`;
  const rows: Kb = offers.map((o) => [paint({ text: `${picked.includes(o.id) ? "✅" : "⬜"} ${custom[o.id]?.text ? custom[o.id].text!.replace(/\{valor\}/g, brl(Number(o.price))) : label(o)}`.slice(0, 64), callback_data: `g:${n.id}:t:${o.id}` }, custom[o.id]?.color ?? null)]);
  const sel = offers.filter((o) => picked.includes(o.id));
  const p = bumpPrice(d, base, sel);
  rows.push([sel.length
    ? paint({ text: `${d.finish_text || "💰 Finalizar"} · ${brl(p.total)}${p.label}`.slice(0, 64), callback_data: `g:${n.id}:ok` }, "success")
    : paint({ text: `${d.skip_text || "➡️ Não, quero só o meu plano"} · ${brl(base.price)}`.slice(0, 64), callback_data: `g:${n.id}:ok` }, null)]);
  return withEyes(n, rows);
}

async function runCombo(c: BCtx, n: BNode) {
  const d = (n.data ?? {}) as ComboCfg & { as_bump?: boolean };
  const bb = d.as_bump ? await bumpBase(c) : null;
  if (d.as_bump && !bb) return await follow(c, n.id, "ok");
  const offers = (await comboItems(c, d)).filter((o) => o.id !== bb?.base.id);
  if (!offers.length) {
    if (bb) await setState(c, { ...bb.s, combo: [] });
    return await follow(c, n.id, "ok");
  }
  await setState(c, { ...(bb?.s ?? await getState(c)), combo: [] });
  const rules = [comboRules(d), bb ? upgradeNote(bb.base, offers) : ""].filter(Boolean).join("\n\n");
  const v = { ...vars(c), produto: esc(bb?.base.name ?? ""), valor: brl(bb?.base.price ?? 0) };
  const text = `${fill(d.text || (bb ? "Antes de pagar: quer levar mais grupos com desconto? 👇" : "Monte seu combo 👇"), v)}${rules ? `\n\n${rules}` : ""}`;
  await sendRich(c, d, text, bb ? bumpKb(n, offers, [], bb.base) : comboKb(n, offers, []));
  await logMessage(c.bot.workspace_id, c.leadId, "out", text, bb ? "bump" : "combo");
}

/** Fim do order bump: o plano escolhido + os marcados (com o desconto do combo), ou só o plano. */
async function finishBump(c: BCtx, n: BNode, offers: Offer[], bb: BumpBase) {
  const sel = offers.filter((o) => (bb.s.combo ?? []).includes(o.id));
  const { total, b } = bumpPrice(n.data ?? {}, bb.base, sel);
  // Upgrade: o plano passa a ser o marcado (ex.: vitalício no lugar do mensal), cobrado uma vez só.
  const up = b.main.id !== bb.base.id ? { offer: b.main.id, pct: 0 } : {};
  await setState(c, { ...bb.s, ...up, extras: b.extras.map((o) => o.id), ...(sel.length ? { total } : {}), combo: [] });
  if (targets(c, n.id, "ok").length) await follow(c, n.id, "ok"); else await runPix(c, { id: n.id, type: "pix", data: {} });
  return "";
}

/** Toque no combo: marca/desmarca (atualiza os botões da mesma mensagem) ou finaliza. */
async function onCombo(c: BCtx, n: BNode, handle: string) {
  if (handle.startsWith("pv")) return await onComboPreview(c, n, handle);
  const d = (n.data ?? {}) as ComboCfg;
  const bb = (d as Any).as_bump ? await bumpBase(c) : null;
  if ((d as Any).as_bump && !bb) return "Escolha um plano primeiro.";
  const s = bb?.s ?? await getState(c);
  const offers = (await comboItems(c, d)).filter((o) => o.id !== bb?.base.id);
  if (handle.startsWith("t:")) {
    const id = handle.slice(2);
    let picked = toggle(d, s.combo ?? [], id);
    // Só um upgrade por vez (trimestral × vitalício).
    const isUp = (x: string) => { const o = offers.find((y) => y.id === x); return !!bb && !!o && isUpgrade(bb.base, o); };
    if (picked.includes(id) && isUp(id)) picked = picked.filter((x) => x === id || !isUp(x));
    await setState(c, { ...s, combo: picked });
    const kb = bb ? bumpKb(n, offers, picked, bb.base) : comboKb(n, offers, picked);
    if (c.messageId) await tg(c.token, "editMessageReplyMarkup", { chat_id: c.chatId, message_id: c.messageId, reply_markup: { inline_keyboard: kb } }).catch(() => {});
    return "";
  }
  if (bb) return await finishBump(c, n, offers, bb);
  const sel = offers.filter((o) => (s.combo ?? []).includes(o.id));
  if (!sel.length) return "Marque pelo menos um item.";
  const { total } = comboPrice(d, sel);
  await setState(c, { offer: sel[0].id, extras: sel.slice(1).map((o) => o.id), pct: 0, total, stage: (d as Any).as_upsell ? "upsell" : "inicial", combo: [] });
  if (targets(c, n.id, "ok").length) await follow(c, n.id, "ok"); else await runPix(c, { id: n.id, type: "pix", data: {} });
  return "";
}

/** Pergunta de sim/não (order bump e upsell). */
async function runYesNo(c: BCtx, n: BNode, offer: Offer | undefined, fallback: string) {
  const d = n.data ?? {};
  if (!offer) return;
  const price = discounted(offer.price, Number(d.discount ?? 0));
  const text = fill(d.text || fallback, { ...vars(c), produto: esc(offer.name), valor: brl(price) });
  await sendRich(c, d, text, [
    [paint({ text: (d.yes_text || `✅ Sim, quero (${brl(price)})`).slice(0, 64), callback_data: `g:${n.id}:yes` }, colorOf(c.flow, "accept"))],
    [paint({ text: (d.no_text || "Não, obrigado").slice(0, 64), callback_data: `g:${n.id}:no` }, colorOf(c.flow, "decline"))],
  ]);
  await logMessage(c.bot.workspace_id, c.leadId, "out", text, n.type);
}

/** Upsell em pacote: vários grupos de uma vez (pula os que a pessoa já tem). Se já tem todos, segue "Recusou". */
async function runUpsellPack(c: BCtx, n: BNode) {
  const d = n.data ?? {};
  const { items, total, full } = await packFor(d, await offersOf(c.bot, ["plano", "pack", "upsell"]), c.leadId);
  if (!items.length) return await follow(c, n.id, "no");
  const v = { ...vars(c), ...packVars(items, total, full) };
  const text = fill(d.text || "🎁 <b>Oferta só para quem acabou de entrar!</b>\n\nLeve também:\n{produtos}\n\nDe <s>{de}</s> por apenas <b>{valor}</b>", v);
  await sendRich(c, d, text, [
    [paint({ text: fill(d.yes_text || "✅ Quero os {quantidade} por {valor}", v).slice(0, 64), callback_data: `g:${n.id}:yes` }, colorOf(c.flow, "accept"))],
    [paint({ text: (d.no_text || "Não, obrigado").slice(0, 64), callback_data: `g:${n.id}:no` }, colorOf(c.flow, "decline"))],
  ]);
  await logMessage(c.bot.workspace_id, c.leadId, "out", text, "upsell");
}

/** "Sim" no upsell: guarda o que vai no PIX (pacote ou uma oferta só). Devolve false se não sobrou nada para vender. */
async function acceptUpsell(c: BCtx, n: BNode) {
  const d = n.data ?? {};
  if (!d.offer_ids?.length) return await setState(c, { offer: d.offer_id, pct: Number(d.discount ?? 0), extras: [], stage: "upsell" }).then(() => true);
  const { items, total } = await packFor(d, await offersOf(c.bot, ["plano", "pack", "upsell"]), c.leadId);
  if (!items.length) return false;
  await setState(c, { offer: items[0].id, extras: items.slice(1).map((o) => o.id), pct: 0, total, stage: "upsell" });
  return true;
}

async function offerById(c: BCtx, id?: string) {
  if (!id) return undefined;
  return (await offersOf(c.bot, ["plano", "pack", "upsell", "bump"])).find((o) => o.id === id);
}

/** Gera o PIX do que a pessoa escolheu. Saídas: "paid" (pagou) e "unpaid" (não pagou em X min). */
async function runPix(c: BCtx, n: BNode) {
  const s = await getState(c);
  const offer = await offerById(c, s.offer);
  if (!offer) {
    await tg(c.token, "sendMessage", { chat_id: c.chatId, text: "Escolha um plano primeiro 👇" }).catch(() => {});
    return;
  }
  const extras = (await Promise.all((s.extras ?? []).map((id) => offerById(c, id)))).filter(Boolean) as Offer[];
  const minutes = Math.max(1, Math.min(1440, Number(n.data?.unpaid_min ?? 30)));
  await createPix(c.bot, c.flow, c.token, c.chatId, c.leadId, c.from, {
    offer, amount: discounted(offer.price, s.pct ?? 0), kind: s.stage ?? "inicial", extras, total: s.total,
    onCreated: async (p: Payment) => {
      const base = { workspace_id: c.bot.workspace_id, bot_id: c.bot.id, lead_id: c.leadId, flow_id: c.flow.id, node_id: n.id, payment_id: p.id, ctx: s };
      await db.from("tg_board_runs").insert([
        { ...base, handle: "paid", status: "aguardando", due_at: null },
        { ...base, handle: "unpaid", status: "agendado", due_at: new Date(Date.now() + minutes * 60_000).toISOString() },
      ]);
    },
  });
}

/** Espera X minutos (0 = na hora). Pode parar se a pessoa comprar nesse meio-tempo. */
async function runDelay(c: BCtx, n: BNode) {
  const min = Math.max(0, Math.min(43200, Number(n.data?.minutes ?? 0)));
  // "Recomeçar a sequência": cancela as esperas que já estavam agendadas para esta pessoa neste quadro (ex.: abriu outra VIP).
  if (n.data?.restart) await db.from("tg_board_runs").update({ status: "cancelado" }).eq("lead_id", c.leadId).eq("flow_id", c.flow.id).eq("handle", "out").eq("status", "agendado");
  if (!min) return await follow(c, n.id, "out");
  await db.from("tg_board_runs").insert({
    workspace_id: c.bot.workspace_id, bot_id: c.bot.id, lead_id: c.leadId, flow_id: c.flow.id, node_id: n.id, handle: "out",
    status: "agendado", due_at: new Date(Date.now() + min * 60_000).toISOString(), cancel_if_paid: n.data?.only_if_not_bought !== false,
  });
}

/** Números do quadro: "visto" quando o bloco roda, "toque" quando a pessoa aperta um botão dele. Nunca atrapalha o fluxo. */
async function mark(c: BCtx, node: string, acao: "visto" | "toque", saida?: string) {
  later((async () => { await db.from("bot_events").insert({ workspace_id: c.bot.workspace_id, bot_id: c.bot.id, lead_id: c.leadId, type: "quadro", meta: { quadro: node, acao, ...(saida ? { saida } : {}) } }); })());
}

/** Executa um bloco. */
export async function run(c: BCtx, id: string) {
  const depth = (c.depth ?? 0) + 1;
  if (depth > 30) return console.error("quadro: muitas setas seguidas (laço?)", id);
  const n = nodeOf(c, id);
  if (!n) return;
  const cc = { ...c, depth };
  if (n.type !== "start") await mark(cc, n.id, "visto");
  if (n.type === "message") return await runMessage(cc, n);
  if (n.type === "plans" || n.type === "downsell") return await runPlans(cc, n);
  if (n.type === "combo") return await runCombo(cc, n);
  if (n.type === "bump") return await runYesNo(cc, n, await offerById(cc, n.data?.offer_id), "Antes de pagar: quer levar também <b>{produto}</b> por mais {valor}?");
  if (n.type === "upsell" && n.data?.offer_ids?.length) return await runUpsellPack(cc, n);
  if (n.type === "upsell") return await runYesNo(cc, n, await offerById(cc, n.data?.offer_id), "Quer turbinar seu acesso? <b>{produto}</b> por apenas {valor}:");
  if (n.type === "pix") return await runPix(cc, n);
  if (n.type === "delay") return await runDelay(cc, n);
  if (n.type === "start") return await follow(cc, n.id, "out");
}

/** /start de um fluxo em modo quadro. */
export async function startBoard(c: BCtx) {
  const start = c.board.nodes.find((n) => n.type === "start");
  if (start) await follow(c, start.id, "out");
}

/** Toque num botão do quadro (callback "g:<bloco>:<saída>"). Devolve o texto do aviso rápido. */
export async function onBoardClick(c: BCtx, id: string, handle: string): Promise<string> {
  const n = nodeOf(c, id);
  if (!n) return "Essa opção não está mais disponível.";
  await mark(c, n.id, "toque", handle);
  const has = (h: string) => targets(c, n.id, h).length > 0;
  if (n.type === "combo") return await onCombo(c, n, handle);
  const btn = ((n.data?.buttons ?? []) as Btn[]).find((b) => b.id === handle);
  if (btn) {
    await follow({ ...c, tap: btn.text }, n.id, handle);
    return "";
  }
  if (n.type === "downsell" && n.data?.dynamic && handle === "buy") return await onDynamicBuy(c, n, has("buy"));
  // Qualquer bloco pode ter planos (vitrine, downsell ou mensagem): tocar no plano escolhe e segue a seta dele (ou gera o PIX).
  if (((n.data?.offer_ids ?? []) as string[]).includes(handle) && ["plans", "downsell", "message"].includes(n.type)) {
    const s: State = { offer: handle, pct: Number(n.data?.discount ?? 0), extras: [], stage: n.type === "downsell" ? "downsell" : "inicial" };
    await setState(c, s);
    await db.from("bot_events").insert({ workspace_id: c.bot.workspace_id, bot_id: c.bot.id, lead_id: c.leadId, type: "clique", offer_id: handle, meta: { etapa: s.stage, quadro: n.id } }).then(() => undefined, () => undefined);
    if (has(handle)) await follow(c, n.id, handle); else await runPix(c, { id: n.id, type: "pix", data: {} });
    return "";
  }
  if (n.type === "bump") {
    const s = await getState(c);
    if (handle === "yes" && n.data?.offer_id) {
      const add = s.total != null ? Number((await offerById(c, n.data.offer_id))?.price ?? 0) : 0;
      await setState(c, { ...s, extras: [...new Set([...(s.extras ?? []), n.data.offer_id])], ...(s.total != null ? { total: Math.round((s.total + add) * 100) / 100 } : {}) });
    }
    if (has(handle)) await follow(c, n.id, handle); else await runPix(c, { id: n.id, type: "pix", data: {} });
    return "";
  }
  if (n.type === "upsell") {
    if (handle === "yes") {
      if (!(await acceptUpsell(c, n))) return "Você já tem tudo deste pacote 🙂";
      if (has("yes")) await follow(c, n.id, "yes"); else await runPix(c, { id: n.id, type: "pix", data: {} });
      return "";
    }
    await follow(c, n.id, "no");
    return "Tudo bem!";
  }
  await follow(c, n.id, handle);
  return "";
}

/** Toque no downsell que segue a VIP: escolhe o vitalício dela com o desconto do bloco e segue "buy" (ou gera o PIX). */
async function onDynamicBuy(c: BCtx, n: BNode, linked: boolean) {
  const { offer } = await focusOffer(c, await offersOf(c.bot, ["plano", "pack"]));
  if (!offer) return "Essa oferta não está mais disponível.";
  await setState(c, { offer: offer.id, pct: Number(n.data?.discount ?? 0), extras: [], stage: "downsell" });
  await db.from("bot_events").insert({ workspace_id: c.bot.workspace_id, bot_id: c.bot.id, lead_id: c.leadId, type: "clique", offer_id: offer.id, meta: { etapa: "downsell", quadro: n.id } }).then(() => undefined, () => undefined);
  if (linked) await follow(c, n.id, "buy"); else await runPix(c, { id: n.id, type: "pix", data: {} });
  return "";
}

/** Monta o contexto a partir do robô e do lead (para o agendador e para o pagamento aprovado). */
export async function ctxFor(botId: string, leadId: string): Promise<BCtx | null> {
  const bot = await loadBot(botId);
  const flow = bot ? await loadFlow(bot) : null;
  const board = boardOf(flow);
  if (!bot || !flow || !board) return null;
  const { data: lead } = await db.from("bot_leads").select("chat_id,first_name,last_name,is_blocked").eq("id", leadId).maybeSingle();
  if (!lead || lead.is_blocked) return null;
  return { bot, flow, board, token: await botToken(bot), chatId: lead.chat_id, leadId, from: { first_name: lead.first_name ?? undefined, last_name: lead.last_name ?? undefined } };
}

/** Pagamento aprovado: segue a saída "pago" do bloco PIX e cancela a recuperação daquele PIX. */
export async function boardPaid(p: Payment) {
  const { data: rows } = await db.from("tg_board_runs").select("*").eq("payment_id", p.id).in("status", ["aguardando", "agendado"]);
  if (!rows?.length || !p.bot_id || !p.lead_id) return;
  await db.from("tg_board_runs").update({ status: "cancelado" }).eq("payment_id", p.id).eq("handle", "unpaid").eq("status", "agendado");
  const paid = rows.find((r: Any) => r.handle === "paid" && r.status === "aguardando");
  if (!paid) return;
  const { data: claimed } = await db.from("tg_board_runs").update({ status: "feito" }).eq("id", paid.id).eq("status", "aguardando").select("id");
  if (!claimed?.length) return;
  const c = await ctxFor(p.bot_id, p.lead_id);
  if (c) await follow(c, paid.node_id, "paid");
}

/** Comprou desde que entrou na fila? (espera com "só se não comprou") */
async function boughtSince(leadId: string, since: string) {
  const { count } = await db.from("payments").select("id", { count: "exact", head: true }).eq("lead_id", leadId).in("status", ["pago", "teste"]).gte("paid_at", since);
  return (count ?? 0) > 0;
}

/** Agendador: roda as esperas e as recuperações que venceram. */
export async function runBoardQueue() {
  const { data: due } = await db.from("tg_board_runs").select("id").eq("status", "agendado").lte("due_at", new Date().toISOString()).order("due_at").limit(100);
  if (!due?.length) return 0;
  const { data: rows } = await db.from("tg_board_runs").update({ status: "rodando" }).in("id", due.map((d: Any) => d.id)).eq("status", "agendado").select("*");
  let n = 0;
  for (const r of (rows ?? []) as Any[]) {
    let status = "feito";
    try {
      const paidNow = r.payment_id ? ["pago", "teste"].includes((await db.from("payments").select("status").eq("id", r.payment_id).maybeSingle()).data?.status) : false;
      if ((r.handle === "unpaid" && paidNow) || (r.cancel_if_paid && await boughtSince(r.lead_id, r.created_at))) status = "cancelado";
      else {
        const c = await ctxFor(r.bot_id, r.lead_id);
        if (!c) status = "cancelado";
        else {
          // Recuperação do PIX: volta o "carrinho" daquele PIX, para o botão "gerar novo código" sair no mesmo valor.
          if (r.handle === "unpaid" && r.ctx) await setState(c, r.ctx as State);
          await follow(c, r.node_id, r.handle); n++;
        }
      }
    } catch (e) {
      status = "erro"; console.error("quadro", (e as Error).message);
    }
    await db.from("tg_board_runs").update({ status }).eq("id", r.id);
  }
  return n;
}
