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

/** Upsells em sequência: recusou → próximo upsell. */
function upsells(c: Ctx, pix: string, steps: TgFlowStep[]) {
  let from = { id: pix, handle: "paid" };
  steps.forEach((s, i) => {
    const id = add(c, `up${i + 1}`, "upsell", [1640, 40 + i * 260, { label: `Upsell ${i + 1}`, offer_id: s.offer_id ?? undefined, discount: s.discount, text: s.message || undefined, media: s.media ?? [], yes_text: s.options.accept_text, no_text: s.options.decline_text }]);
    link(c, from.id, from.handle, id);
    link(c, id, "yes", add(c, `pixup${i + 1}`, "pix", [1980, 40 + i * 260, { label: `PIX do upsell ${i + 1}` }]));
    from = { id, handle: "no" };
  });
}

/** Downsells: esperas a partir do /start (a mesma conta do formulário: X min depois de entrar). */
function downsells(c: Ctx, plans: string[], pix: string, steps: TgFlowStep[]) {
  let prev = { id: "start", min: 0 };
  steps.forEach((s, i) => {
    const wait = add(c, `espera${i + 1}`, "delay", [280 + i * 340, 520, { label: `Espera ${i + 1}`, minutes: Math.max(0, s.delay_min - prev.min), only_if_not_bought: true }]);
    link(c, prev.id, "out", wait);
    const d = add(c, `down${i + 1}`, "downsell", [280 + i * 340, 700, { label: `Downsell ${i + 1}`, offer_ids: plans, discount: s.discount, text: s.message || undefined, media: s.media ?? [] }]);
    link(c, wait, "out", d);
    plans.forEach((p) => link(c, d, p, pix));
    prev = { id: wait, min: s.delay_min };
  });
}

export function boardFromForm(s: TgFlowSettings, offers: TgOffer[], steps: TgFlowStep[]): TgBoard {
  const c: Ctx = { nodes: [], edges: [] };
  const on = (k: string) => steps.filter((x) => x.kind === k && x.enabled).sort((a, b) => a.position - b.position);
  const plans = offers.filter((o) => (o.role ?? "plano") === "plano" && o.active).map((o) => o.id);
  add(c, "start", "start", [0, 200, {}]);
  add(c, "boas", "message", [280, 120, { label: "Boas-vindas", text: s.welcome_text ?? "", media: s.welcome_media ?? [], buttons: (s.welcome_links ?? []).map((l, i) => ({ id: `l${i}`, text: l.text, url: l.url })) }]);
  add(c, "planos", "plans", [620, 120, { label: "Planos", offer_ids: plans, text: s.welcome_split_text || "Escolha seu plano:" }]);
  link(c, "start", "out", "boas"); link(c, "boas", "next", "planos");
  const bump = on("bump").find((b) => (b.options.stage ?? "inicial") === "inicial");
  const pix = salePath(c, plans, bump);
  upsells(c, pix, on("upsell"));
  downsells(c, plans, pix, on("downsell"));
  return { nodes: c.nodes, edges: c.edges };
}
