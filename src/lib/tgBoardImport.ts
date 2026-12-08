// Monta o quadro a partir do fluxo de formulário (boas-vindas, planos, order bump, upsell e downsell já preenchidos).
import type { TgFlowSettings, TgFlowStep, TgOffer } from "@/integrations/supabase/types";
import { newNode, type TgBoard, type TgBoardData, type TgBoardEdge, type TgBoardKind, type TgBoardNode } from "@/lib/tgBoard";

type Ctx = { nodes: TgBoardNode[]; edges: TgBoardEdge[] };

const add = (c: Ctx, id: string, type: TgBoardKind, [x, y, data]: [number, number, TgBoardData]) => {
  const n = newNode(type, { x, y });
  c.nodes.push({ ...n, id, position: { x: x * 1.15, y: y * 1.5 }, data: { ...n.data, ...data } });
  return id;
};
const link = (c: Ctx, source: string, handle: string, target: string) => c.edges.push({ id: `${source}-${handle}-${target}`, source, sourceHandle: handle, target });

/** Links das boas-vindas + botão de suporte (igual ao formulário). */
function welcomeButtons(s: TgFlowSettings) {
  const out = (s.welcome_links ?? []).map((l, i) => ({ id: `l${i}`, text: l.text, url: l.url }));
  const sup = (s.support ?? "").trim().replace(/^@/, "");
  if (/^[A-Za-z0-9_]{4,32}$/.test(sup)) out.push({ id: "sup", text: "💬 Suporte", url: `https://t.me/${sup}` });
  return out;
}

/** Planos → (order bump) → PIX. Devolve o id do PIX. */
function salePath(c: Ctx, plans: string[], bump: TgFlowStep | undefined) {
  const pix = add(c, "pix", "pix", [1300, 120, { label: "PIX", unpaid_min: 30 }]);
  if (bump?.offer_id) {
    add(c, "bump", "bump", [960, 120, { label: "Order bump", offer_id: bump.offer_id, text: bump.message || undefined, media: bump.media ?? [], yes_text: bump.options.accept_text, no_text: bump.options.decline_text }]);
    plans.forEach((p) => link(c, "planos", p, "bump"));
    link(c, "bump", "yes", pix); link(c, "bump", "no", pix);
  } else plans.forEach((p) => link(c, "planos", p, pix));
  return pix;
}

/** Order bump de uma etapa (upsell/downsell): aceitou a oferta → bump → PIX. Sem bump, vai direto ao PIX. */
function bumpBefore(c: Ctx, [id, x, y]: [string, number, number], bump: TgFlowStep | undefined, pix: string) {
  if (!bump?.offer_id) return pix;
  add(c, id, "bump", [x, y, { label: "Order bump", offer_id: bump.offer_id, text: bump.message || undefined, media: bump.media ?? [], yes_text: bump.options.accept_text, no_text: bump.options.decline_text }]);
  link(c, id, "yes", pix); link(c, id, "no", pix);
  return id;
}

/** Upsells em sequência: recusou → próximo upsell. */
function upsells(c: Ctx, pix: string, steps: TgFlowStep[], bump?: TgFlowStep) {
  let from = { id: pix, handle: "paid" };
  steps.forEach((s, i) => {
    const id = add(c, `up${i + 1}`, "upsell", [1640, 40 + i * 260, { label: `Upsell ${i + 1}`, offer_id: s.offer_id ?? undefined, discount: s.discount, text: s.message || undefined, media: s.media ?? [], yes_text: s.options.accept_text, no_text: s.options.decline_text }]);
    link(c, from.id, from.handle, id);
    const upPix = add(c, `pixup${i + 1}`, "pix", [2320, 40 + i * 260, { label: `PIX do upsell ${i + 1}` }]);
    link(c, id, "yes", bumpBefore(c, [`bumpup${i + 1}`, 1980, 40 + i * 260], bump, upPix));
    from = { id, handle: "no" };
  });
}

/** Downsells: esperas a partir do /start (a mesma conta do formulário: X min depois de entrar). */
function downsells(c: Ctx, [plans, pix]: [string[], string], steps: TgFlowStep[], bump?: TgFlowStep) {
  const target = bumpBefore(c, ["bumpdown", 280, 900], bump, pix);
  let prev = { id: "start", min: 0 };
  steps.forEach((s, i) => {
    const wait = add(c, `espera${i + 1}`, "delay", [280 + i * 340, 520, { label: `Espera ${i + 1}`, minutes: Math.max(0, s.delay_min - prev.min), only_if_not_bought: true }]);
    link(c, prev.id, "out", wait);
    const d = add(c, `down${i + 1}`, "downsell", [280 + i * 340, 700, { label: `Downsell ${i + 1}`, offer_ids: plans, discount: s.discount, text: s.message || undefined, media: s.media ?? [] }]);
    link(c, wait, "out", d);
    plans.forEach((p) => link(c, d, p, target));
    prev = { id: wait, min: s.delay_min };
  });
}

/** Combo do formulário → botão extra no bloco de planos ligado ao bloco "Monte seu combo" → PIX. */
function comboPath(c: Ctx, s: TgFlowSettings, pix: string) {
  const k = s.combo;
  if (!k?.enabled || !(k.offer_ids ?? []).length) return;
  const planos = c.nodes.find((n) => n.id === "planos");
  if (!planos) return;
  planos.data = { ...planos.data, buttons: [...(planos.data.buttons ?? []), { id: "combo", text: k.button_text || "🎁 Monte seu combo" }] };
  const { enabled: _on, button_text: _btn, text, ...rules } = k;
  add(c, "combo", "combo", [960, -140, { label: "Combo", ...rules, ...(text ? { text } : {}) }]);
  link(c, "planos", "combo", "combo");
  link(c, "combo", "ok", pix);
}

/** Menu de botões do formulário → Boas-vindas com um botão por item → tela de cada item (planos com preço + combo + voltar). */
function menuPath(c: Ctx, s: TgFlowSettings, buy: string) {
  const items = s.menu?.enabled ? (s.menu.items ?? []).filter((i) => i.text) : [];
  if (!items.length) return;
  const combo = c.nodes.some((n) => n.id === "combo");
  const comboBtn = { id: "combo", text: s.combo?.button_text || "🎁 Monte seu combo" };
  c.nodes = c.nodes.filter((n) => n.id !== "planos");
  c.edges = c.edges.filter((e) => e.source !== "planos" && e.target !== "planos");
  const boas = c.nodes.find((n) => n.id === "boas");
  if (boas) boas.data = { ...boas.data, buttons: [...items.map((it, i) => ({ id: `mi${i}`, text: it.text })), ...(combo ? [comboBtn] : []), ...(boas.data.buttons ?? [])] };
  if (combo) link(c, "boas", "combo", "combo");
  items.forEach((it, i) => {
    const y = 120 + (i - (items.length - 1) / 2) * 260;
    const ids = it.offer_ids ?? [];
    const withCombo = combo && it.combo !== false;
    const buttons = [...(withCombo ? [comboBtn] : []), { id: "voltar", text: "↩️ Voltar" }];
    const id = ids.length
      ? add(c, `tela${i}`, "plans", [620, y, { label: it.text, text: it.message || it.text, media: it.media ?? [], offer_ids: ids, buttons }])
      : add(c, `tela${i}`, "message", [620, y, { label: it.text, text: it.message || it.text, media: it.media ?? [], buttons }]);
    link(c, "boas", `mi${i}`, id);
    ids.forEach((o) => link(c, id, o, buy));
    if (withCombo) link(c, id, "combo", "combo");
    link(c, id, "voltar", "boas");
  });
}

export function boardFromForm(s: TgFlowSettings, offers: TgOffer[], steps: TgFlowStep[]): TgBoard {
  const c: Ctx = { nodes: [], edges: [] };
  const on = (k: string) => steps.filter((x) => x.kind === k && x.enabled).sort((a, b) => a.position - b.position);
  const plans = offers.filter((o) => (o.role ?? "plano") === "plano" && o.active).map((o) => o.id);
  add(c, "start", "start", [0, 200, {}]);
  add(c, "boas", "message", [280, 120, { label: "Boas-vindas", text: s.welcome_text ?? "", media: s.welcome_media ?? [], buttons: welcomeButtons(s) }]);
  add(c, "planos", "plans", [620, 120, { label: "Planos", offer_ids: plans, text: s.welcome_split_text || "Escolha seu plano:" }]);
  link(c, "start", "out", "boas"); link(c, "boas", "next", "planos");
  const bump = on("bump").find((b) => (b.options.stage ?? "inicial") === "inicial");
  const pix = salePath(c, plans, bump);
  comboPath(c, s, pix);
  menuPath(c, s, bump?.offer_id ? "bump" : pix);
  const stageBump = (st: string) => on("bump").find((b) => b.options.stage === st);
  upsells(c, pix, on("upsell"), stageBump("upsell"));
  downsells(c, [plans, pix], on("downsell"), stageBump("downsell"));
  return { nodes: c.nodes, edges: c.edges };
}
