// Quadro do Telegram: tipos, blocos disponíveis e o modelo pronto. O robô segue exatamente este desenho.
import { Clock, Gift, Image, Layers, Link2, LifeBuoy, ListTree, MessageSquare, PlayCircle, QrCode, RefreshCw, Rocket, ShoppingBag, TrendingDown, Undo2, type LucideIcon } from "lucide-react";
import type { TgMedia } from "@/integrations/supabase/types";

export type TgBoardKind = "start" | "message" | "plans" | "combo" | "downsell" | "bump" | "pix" | "upsell" | "delay";
export interface TgBoardButton { id: string; text: string; url?: string; color?: "primary" | "success" | "danger" }
export type TgBoardData = {
  label?: string;
  text?: string;
  media?: TgMedia[];
  buttons?: TgBoardButton[];
  offer_ids?: string[];
  offer_id?: string;
  discount?: number;
  yes_text?: string;
  no_text?: string;
  unpaid_min?: number;
  minutes?: number;
  only_if_not_bought?: boolean;
  /** Várias mídias: "album" (juntas, como no Telegram) ou "soltas" (uma mensagem cada). */
  media_mode?: "album" | "soltas";
  /** Modo de cada envio (grupo de mídias "Junto"): álbum ou uma de cada vez. */
  group_mode?: Record<string, "album" | "soltas">;
  /** Texto embaixo da mídia (padrão do Telegram) ou em cima. */
  text_pos?: "abaixo" | "acima";
  /** Mídia borrada até tocar (spoiler). */
  media_spoiler?: boolean;
  /** Proteger: a pessoa não consegue encaminhar nem salvar. */
  protect?: boolean;
  /** Não mostrar a prévia do link no texto. */
  no_preview?: boolean;
  /** Planos: texto e cor de cada botão (id do plano → botão). Em branco = "Nome · preço". */
  plan_buttons?: Record<string, { text?: string; color?: TgBoardButton["color"] }>;
  /** Combo: faixas de desconto por quantidade marcada (ex.: 2 itens = 10%). */
  tiers?: { min: number; pct: number }[];
  /** Combo: itens em que só dá para marcar um (ex.: Acervo mensal / trimestral / vitalício). */
  exclusive?: string[];
  /** Combo: texto do botão de finalizar. */
  finish_text?: string;
  /** Combo: "pct" = desconto por faixa; "fixed" = valor fechado por quantidade. */
  /** Planos/downsell: listar os planos também no texto (padrão: só nos botões). */
  list_plans?: boolean;
  price_mode?: "pct" | "fixed";
  /** Combo com valor fechado: quantidade marcada → preço (ex.: 2 itens = R$34,90). */
  prices?: { qty: number; price: number }[];
  /** Cor do cabeçalho do bloco no quadro (só visual). */
  color?: string;
  /** Upsell em pacote: pula os grupos que a pessoa já comprou (padrão: sim). */
  skip_owned?: boolean;
  /** Combo depois da compra: esconde o que a pessoa já tem e o PIX conta como upsell. */
  as_upsell?: boolean;
  /** Combo como order bump: o plano que a pessoa escolheu entra no preço (e não aparece na lista); "pular" leva só ele. */
  as_bump?: boolean;
  /** Combo/bump: botão 👁 ao lado de cada item, abre a prévia da VIP (texto e mídias da tela dela) com "Voltar ao combo". */
  preview_eye?: boolean;
  /** Texto do botão de voltar da prévia. */
  preview_back?: string;
  preview_btn?: string;
  preview_ask?: string;
  /** Order bump: desconto só nos grupos novos; o plano escolhido mantém o preço dele (ex.: veio de um downsell). */
  extras_only?: boolean;
  /** Order bump em combo: texto do botão de seguir só com o plano escolhido. */
  skip_text?: string;
  /** Downsell que segue a VIP escolhida: oferece o vitalício da última tela de planos que a pessoa abriu (saída "buy"). */
  dynamic?: boolean;
  /** Downsell que segue a VIP: texto do botão de comprar ({produto}, {valor}, {vip}). */
  buy_text?: string;
  /** Tela de planos: nome da VIP que vai no {vip} do downsell. */
  vip_name?: string;
  /** Mídia só para algumas VIPs: link da mídia → blocos (telas de planos) da VIP. Vazio = vai para todas. */
  media_for?: Record<string, string[]>;
  /** Espera: recomeça a sequência (cancela as outras esperas agendadas desta pessoa neste quadro). */
  restart?: boolean;
  /** Só no painel: o que vem depois deste bloco fica recolhido (tgBoardCollapse.ts). O robô ignora. */
  collapsed?: boolean;
};
export interface TgBoardNode { id: string; type: TgBoardKind; position: { x: number; y: number }; data: TgBoardData; width?: number; height?: number }
export interface TgBoardEdge { id: string; source: string; sourceHandle?: string | null; target: string }
export interface TgBoard { nodes: TgBoardNode[]; edges: TgBoardEdge[] }

export interface TgBlockDef { kind: TgBoardKind; label: string; hint: string; color: string; icon: LucideIcon; group: string }

export const TG_BLOCKS: TgBlockDef[] = [
  { kind: "start", label: "Início (/start)", hint: "Onde tudo começa. Pode ligar em várias coisas ao mesmo tempo.", color: "#0f766e", icon: PlayCircle, group: "Começo" },
  { kind: "message", label: "Mensagem", hint: "Texto, imagens/vídeos e botões. Cada botão tem sua seta.", color: "#2563eb", icon: MessageSquare, group: "Conversa" },
  { kind: "delay", label: "Esperar", hint: "Espera X minutos (0 = na hora). Pode parar se a pessoa comprar.", color: "#64748b", icon: Clock, group: "Conversa" },
  { kind: "plans", label: "Planos", hint: "Vitrine com os planos/combos. Cada plano tem sua seta.", color: "#7c3aed", icon: ShoppingBag, group: "Vendas" },
  { kind: "combo", label: "Monte seu combo", hint: "A pessoa marca vários grupos/planos de uma vez; quanto mais marcar, maior o desconto.", color: "#9333ea", icon: Layers, group: "Vendas" },
  { kind: "bump", label: "Order bump", hint: "\"Quer levar também X?\" — Sim / Não.", color: "#db2777", icon: Gift, group: "Vendas" },
  { kind: "pix", label: "Gerar PIX", hint: "Gera o PIX do que foi escolhido. Saídas: pagou / não pagou em X min.", color: "#16a34a", icon: QrCode, group: "Vendas" },
  { kind: "upsell", label: "Upsell", hint: "Oferta depois da compra — Aceitou / Recusou.", color: "#ea580c", icon: Rocket, group: "Vendas" },
  { kind: "downsell", label: "Downsell", hint: "Planos com desconto para quem não comprou.", color: "#dc2626", icon: TrendingDown, group: "Vendas" },
];
export const tgBlock = (k: TgBoardKind) => TG_BLOCKS.find((b) => b.kind === k) ?? TG_BLOCKS[1];

/** Cores do Telegram para os botões coloridos. */
export const TG_BTN_COLORS: Record<NonNullable<TgBoardButton["color"]>, string> = { primary: "#3390ec", success: "#31b545", danger: "#e53935" };

/** Cores para o cabeçalho dos blocos (menu do botão direito). */
export const BLOCK_SWATCHES = ["#2563eb", "#7c3aed", "#db2777", "#dc2626", "#ea580c", "#ca8a04", "#16a34a", "#0f766e", "#0891b2", "#64748b", "#111827"];

/** Desconto do combo para a quantidade marcada (a maior faixa que vale). */
export const comboPct = (tiers: TgBoardData["tiers"], count: number) => Math.max(0, ...(tiers ?? []).filter((t) => count >= t.min).map((t) => t.pct));

/** Regras de preço do combo (iguais às do robô): % por faixa ou valor fechado para a quantidade exata. */
/** Upsell em pacote (vários grupos) em vez de uma oferta só. */
export const isPack = (d: TgBoardData) => (d.offer_ids?.length ?? 0) > 0 || d.price_mode != null;

export type ComboRulesData = Pick<TgBoardData, "price_mode" | "tiers" | "prices" | "exclusive" | "finish_text">;
export function comboTotal(d: ComboRulesData, prices: number[]) {
  const full = Math.round(prices.reduce((a, b) => a + b, 0) * 100) / 100;
  if (d.price_mode === "fixed") {
    const f = (d.prices ?? []).find((p) => p.qty === prices.length && p.price > 0);
    const total = f ? Math.min(full, f.price) : full;
    return { total, full, label: f && total < full ? "valor fechado" : "" };
  }
  const pct = Math.min(90, comboPct(d.tiers, prices.length));
  return { total: pct ? Math.max(0.01, Math.round(full * (100 - pct)) / 100) : full, full, label: pct ? `-${pct}%` : "" };
}

export const shortId = () => Math.random().toString(36).slice(2, 8);

const DEFAULTS: Record<TgBoardKind, TgBoardData> = {
  start: {},
  message: { text: "", media: [], buttons: [] },
  plans: { text: "Escolha seu plano:", offer_ids: [] },
  combo: { text: "Monte seu combo 👇\nMarque os grupos que quiser — quanto mais marcar, maior o desconto:", offer_ids: [], exclusive: [], tiers: [{ min: 2, pct: 10 }, { min: 3, pct: 15 }, { min: 4, pct: 20 }, { min: 5, pct: 25 }], finish_text: "💰 Finalizar" },
  downsell: { text: "Ainda dá tempo, {nome}! Liberei um desconto para você:", offer_ids: [], discount: 20 },
  bump: { text: "Antes de pagar: quer levar também <b>{produto}</b> por mais {valor}?" },
  pix: { unpaid_min: 30 },
  upsell: { text: "Quer turbinar seu acesso? <b>{produto}</b> por apenas {valor}:", discount: 0 },
  delay: { minutes: 45, only_if_not_bought: true },
};
export const newNode = (kind: TgBoardKind, position: { x: number; y: number }, data?: Partial<TgBoardData>): TgBoardNode =>
  ({ id: shortId(), type: kind, position, data: { ...structuredClone(DEFAULTS[kind]), ...(data ?? {}) } });

/** Blocos prontos da lateral: um tipo de bloco já com texto e botões de exemplo. */
export interface TgPreset { key: string; kind: TgBoardKind; label: string; hint: string; color: string; icon: LucideIcon; group: string; data?: () => Partial<TgBoardData> }
const btn = (text: string, url?: string): TgBoardButton => ({ id: shortId(), text, ...(url ? { url } : {}) });
/** Texto padrão da recuperação do PIX (gerou e não pagou). */
export const PIX_RECOVERY_TEXT = "Oi {nome}, vi que seu PIX ainda não foi concluído 😕\n\nTeve algum problema com o banco ou o código expirou? Acontece!\n\nToque no botão abaixo que eu gero um <b>código novo, no mesmo valor</b>, na hora. 👇";

export const TG_PRESETS: TgPreset[] = [
  { key: "p:menu", kind: "message", label: "Menu de botões", group: "Conversa", color: "#0ea5e9", icon: ListTree,
    hint: "Botões sem preço que só levam para outra tela (ex.: \"💎 Acervo VIP\", \"🔥 VIP2\"). Cada botão tem sua seta.",
    data: () => ({ label: "Menu", text: "Escolha uma opção 👇", buttons: [btn("💎 Opção 1"), btn("🔥 Opção 2"), btn("🎁 Combos")] }) },
  { key: "p:media", kind: "message", label: "Foto ou vídeo", group: "Conversa", color: "#0891b2", icon: Image,
    hint: "Criativo com legenda (até 10 mídias). Ex.: a tela de apresentação de um VIP.",
    data: () => ({ label: "Criativo", text: "Copy do VIP aqui ✍️", media: [], media_mode: "album" }) },
  { key: "p:support", kind: "message", label: "Botão de suporte", group: "Conversa", color: "#0d9488", icon: LifeBuoy,
    hint: "Mensagem com o botão 💬 Suporte (abre o seu @ no Telegram).",
    data: () => ({ label: "Suporte", text: "Precisa de ajuda? Fale com a gente 👇", buttons: [btn("💬 Suporte", "https://t.me/seu_suporte")] }) },
  { key: "p:link", kind: "message", label: "Link / canal", group: "Conversa", color: "#4f46e5", icon: Link2,
    hint: "Botão que abre um link: canal, grupo grátis, site, prévias.",
    data: () => ({ label: "Link", text: "Conheça também 👇", buttons: [btn("📢 Nosso canal", "https://t.me/")] }) },
  { key: "p:back", kind: "message", label: "Voltar ao menu", group: "Conversa", color: "#475569", icon: Undo2,
    hint: "Um botão \"↩️ Voltar\": ligue a seta dele no bloco do menu.",
    data: () => ({ label: "Voltar", text: "Quer ver as outras opções?", buttons: [btn("↩️ Voltar ao menu")] }) },
  { key: "p:bumpcombo", kind: "combo", label: "Order bump em combo", group: "Vendas", color: "#be185d", icon: Gift,
    hint: "Entre o plano escolhido e o PIX: a pessoa marca outros grupos com desconto (o plano dela entra no preço e não aparece). Ligue o plano nele e a saída \"Finalizou\" no PIX.",
    data: () => ({ label: "Order bump · leve mais grupos", as_bump: true, price_mode: "pct", tiers: [{ min: 2, pct: 15 }, { min: 3, pct: 20 }, { min: 4, pct: 25 }, { min: 5, pct: 30 }], text: "🔥 <b>Antes de pagar:</b> quer levar mais grupos com desconto?\n\nMarque os que você quer (o seu {produto} já está incluído) 👇", finish_text: "💰 Finalizar", skip_text: "➡️ Não, quero só o meu plano" }) },
  { key: "p:pixrec", kind: "message", label: "Recuperação do PIX", group: "Vendas", color: "#15803d", icon: RefreshCw,
    hint: "Para quem gerou o PIX e não pagou: pergunta se deu problema e oferece um código novo no mesmo valor. Ligue na saída \"Não pagou\" e a seta do botão de volta no mesmo PIX.",
    data: () => ({ label: "Recuperação do PIX", text: PIX_RECOVERY_TEXT, buttons: [btn("🔄 Gerar novo código PIX"), btn("💬 Falar com o suporte", "https://t.me/seu_suporte")] }) },
  { key: "p:pixdown", kind: "downsell", label: "Downsell do PIX gerado", group: "Vendas", color: "#b91c1c", icon: TrendingDown,
    hint: "Para quem gerou o PIX e não pagou: ligue na saída \"Não pagou\" do bloco Gerar PIX.",
    data: () => ({ label: "PIX não pago", text: "Não conseguiu pagar? Liberei um desconto para você 👇", discount: 15 }) },
];

/** Itens da lateral: os blocos básicos e os prontos, na mesma lista. */
export const PALETTE: TgPreset[] = [
  ...TG_BLOCKS.filter((b) => b.kind !== "start").map((b) => ({ ...b, key: b.kind })),
  ...TG_PRESETS,
];

type Out = { id: string; label: string };
const OUTPUTS: Record<TgBoardKind, (d: TgBoardData, name: (id: string) => string) => Out[]> = {
  start: () => [{ id: "out", label: "depois" }],
  delay: () => [{ id: "out", label: "depois" }],
  message: (d) => [...(d.buttons ?? []).filter((b) => !b.url).map((b) => ({ id: b.id, label: b.text || "botão" })), { id: "next", label: "em seguida" }],
  plans: (d, name) => [...(d.offer_ids ?? []).map((id) => ({ id, label: name(id) })), ...(d.buttons ?? []).filter((b) => !b.url).map((b) => ({ id: b.id, label: b.text || "botão" }))],
  downsell: (d, name) => (d.dynamic ? [{ id: "buy", label: "Comprou (VIP aberta)" }] : (d.offer_ids ?? []).map((id) => ({ id, label: name(id) }))),
  combo: () => [{ id: "ok", label: "Finalizou" }],
  bump: () => [{ id: "yes", label: "Sim" }, { id: "no", label: "Não" }],
  upsell: () => [{ id: "yes", label: "Aceitou" }, { id: "no", label: "Recusou" }],
  pix: (d) => [{ id: "paid", label: "Pagou (depois da entrega)" }, { id: "unpaid", label: `Não pagou em ${d.unpaid_min ?? 30} min` }],
};
/** Saídas de cada bloco (bolinhas à direita). */
export const outputsOf = (n: Pick<TgBoardNode, "type" | "data">, offerName: (id: string) => string): Out[] => OUTPUTS[n.type]?.(n.data, offerName) ?? [];

const e = (source: string, sourceHandle: string, target: string): TgBoardEdge => ({ id: `${source}-${sourceHandle}-${target}`, source, sourceHandle, target });

/**
 * Modelo pronto: imagem + texto + planos → order bump → PIX → upsell.
 * PIX não pago em 30 min → "teve algum problema?". /start sem compra → downsells a cada 45 min.
 */
export function saleTemplate(offerIds: string[], bumpOffer?: string, upsellOffer?: string): TgBoard {
  const plans = offerIds.slice(0, 3);
  const N = (id: string, type: TgBoardKind, [x, y]: [number, number], data: TgBoardData): TgBoardNode => ({ id, type, position: { x: x * 1.15, y: y * 1.7 }, data: { ...structuredClone(DEFAULTS[type]), ...data } });
  const nodes: TgBoardNode[] = [
    N("start", "start", [0, 260], {}),
    N("boas", "message", [260, 160], { label: "Boas-vindas", text: "{saudacao}, {nome}! 👋\nAqui você encontra o melhor conteúdo. Veja os planos abaixo 👇", media: [] }),
    N("planos", "plans", [600, 160], { label: "Planos", offer_ids: plans }),
    N("bump", "bump", [940, 120], { label: "Order bump", offer_id: bumpOffer }),
    N("pix", "pix", [1260, 160], { label: "PIX", unpaid_min: 30 }),
    N("up", "upsell", [1580, 40], { label: "Upsell", offer_id: upsellOffer, discount: 0 }),
    N("pixup", "pix", [1900, 0], { label: "PIX do upsell", unpaid_min: 30 }),
    N("problema", "message", [1580, 300], {
      label: "Recuperação", text: "Oi {nome}, vi que o seu PIX ainda não foi pago. Teve algum problema?",
      buttons: [{ id: "b1", text: "😕 Sim, tive problema" }, { id: "b2", text: "🔁 Gerar outro PIX" }, { id: "b3", text: "💬 Falar com o suporte", url: "https://t.me/seu_suporte" }, { id: "b4", text: "Desisti" }],
    }),
    N("ajuda", "message", [1900, 260], { label: "Ajuda", text: "Sem problema! Me conta aqui o que aconteceu que eu te ajudo 🙏", buttons: [{ id: "c1", text: "💬 Suporte", url: "https://t.me/seu_suporte" }] }),
    N("espera1", "delay", [260, 480], { label: "45 min sem comprar", minutes: 45, only_if_not_bought: true }),
    N("down1", "downsell", [600, 480], { label: "Downsell 1 (20%)", offer_ids: plans, discount: 20 }),
    N("espera2", "delay", [940, 560], { label: "Mais 45 min", minutes: 45, only_if_not_bought: true }),
    N("down2", "downsell", [1260, 560], { label: "Downsell 2 (30%)", offer_ids: plans, discount: 30, text: "Última chance, {nome}! 30% de desconto só agora:" }),
  ];
  const edges: TgBoardEdge[] = [
    e("start", "out", "boas"), e("boas", "next", "planos"),
    ...plans.map((id) => e("planos", id, "bump")),
    e("bump", "yes", "pix"), e("bump", "no", "pix"),
    e("pix", "paid", "up"), e("up", "yes", "pixup"),
    e("pix", "unpaid", "problema"), e("problema", "b1", "ajuda"), e("problema", "b2", "pix"), e("problema", "b4", "down1"),
    e("start", "out", "espera1"), e("espera1", "out", "down1"),
    ...plans.map((id) => e("down1", id, "pix")),
    e("espera1", "out", "espera2"), e("espera2", "out", "down2"),
    ...plans.map((id) => e("down2", id, "pix")),
  ];
  return { nodes, edges };
}
