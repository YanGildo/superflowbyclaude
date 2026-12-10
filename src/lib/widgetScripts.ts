// Widgets do iPhone (app Scriptable). Cada widget é uma função que monta as linhas a partir do
// resumo da RPC widget_data. A mesma função desenha a prévia no Superflow e vai, como texto
// (fn.toString()), dentro do script que a pessoa cola no Scriptable. Por isso as funções abaixo
// NÃO podem usar nada de fora delas: só os parâmetros (d, max, h).
import type { WidgetBills, WidgetData } from "@/integrations/supabase/types";

export type Tone = "muted" | "red" | "green" | "accent";
export interface Row { t: string; c?: Tone; s?: number; b?: boolean }
interface Helpers {
  brl: (n: number) => string;
  day: (iso: string) => string;
  bills: (b: WidgetBills | undefined, max: number, h: Helpers, label: string) => Row[];
}
type Build = (d: WidgetData, max: number, h: Helpers) => Row[];

export interface WidgetDef { id: string; name: string; description: string; path: string; build: Build }

const brl = (n: number) => "R$ " + Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const bills = (b: WidgetBills | undefined, max: number, h: Helpers, label: string): Row[] => {
  if (!b) return [{ t: "Sem acesso ao financeiro neste espaço", c: "muted" }];
  const rows: Row[] = [{ t: h.brl(b.week + b.late) + " " + label, b: true, s: 15 }];
  if (b.late_n) rows.push({ t: b.late_n + " atrasada(s): " + h.brl(b.late), c: "red", s: 11 });
  b.items.slice(0, max).forEach((i) => rows.push({ t: h.day(i.date) + "  " + i.title + " · " + h.brl(i.amount), s: 11 }));
  if (!b.items.length) rows.push({ t: "Nada nos próximos 7 dias", c: "muted", s: 11 });
  return rows;
};
export const HELPERS: Helpers = { brl, day, bills };

export const WIDGETS: WidgetDef[] = [
  {
    id: "central", name: "Central do dia", path: "/hoje",
    description: "Tarefas de hoje (atrasadas em vermelho) e quanto vence nos próximos 7 dias.",
    build: (d, max, h) => {
      const tasks = d.tasks || [];
      const rows: Row[] = [{ t: tasks.length ? tasks.length + " tarefa(s) hoje" : "Nenhuma tarefa para hoje 🎉", b: true, s: 14 }];
      tasks.slice(0, max).forEach((x) => rows.push({ t: "• " + x.title, c: x.late ? "red" : undefined, s: 12 }));
      if (tasks.length > max) rows.push({ t: "+" + (tasks.length - max) + " outras", c: "muted", s: 11 });
      if (d.pagar) rows.push({ t: "Pagar 7d: " + h.brl(d.pagar.week + d.pagar.late), c: d.pagar.late_n ? "red" : "muted", s: 11 });
      if (!d.journal.done_today) rows.push({ t: "✍️ Diário de hoje pendente", c: "accent", s: 11 });
      return rows;
    },
  },
  {
    id: "pagar", name: "Contas a pagar", path: "/financeiro/contas?tipo=pagar",
    description: "Atrasadas e o que vence nos próximos 7 dias.",
    build: (d, max, h) => h.bills(d.pagar, max, h, "a pagar"),
  },
  {
    id: "receber", name: "Contas a receber", path: "/financeiro/contas?tipo=receber",
    description: "Atrasadas e o que entra nos próximos 7 dias.",
    build: (d, max, h) => h.bills(d.receber, max, h, "a receber"),
  },
  {
    id: "mes", name: "Resultado do mês", path: "/financeiro",
    description: "Entradas, saídas e saldo do mês (lançamentos pagos).",
    build: (d, _max, h) => {
      if (!d.month) return [{ t: "Sem acesso ao financeiro neste espaço", c: "muted" }];
      return [
        { t: h.brl(d.month.in - d.month.out), b: true, s: 18, c: d.month.in >= d.month.out ? "green" : "red" },
        { t: "Entradas " + h.brl(d.month.in), c: "green", s: 12 },
        { t: "Saídas " + h.brl(d.month.out), c: "red", s: 12 },
      ];
    },
  },
  {
    id: "vendas", name: "Vendas Telegram", path: "/telegram/financeiro",
    description: "Faturamento dos robôs hoje (vendas e ticket médio), ontem, no mês e as últimas vendas.",
    build: (d, max, h) => {
      const v = d.telegram;
      if (!v) return [{ t: "Sem acesso ao Telegram neste espaço", c: "muted" }];
      const rows: Row[] = [{ t: h.brl(v.today) + " hoje", b: true, s: 18, c: v.today > 0 ? "green" : undefined }];
      rows.push({ t: v.today_n + " venda(s)" + (v.today_n ? " · ticket " + h.brl(v.today / v.today_n) : "") + " · " + v.pix_today + " PIX", s: 11 });
      rows.push({ t: "Ontem " + h.brl(v.yesterday) + " · Mês " + h.brl(v.month), c: "muted", s: 11 });
      v.last.slice(0, Math.max(0, max - 2)).forEach((x) => rows.push({
        t: new Date(x.at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).replace(",", "") + "  " + h.brl(x.amount) + (x.offer ? " · " + x.offer : ""),
        c: "green", s: 11,
      }));
      return rows;
    },
  },
  {
    id: "assinaturas", name: "Assinaturas", path: "/financeiro/assinaturas",
    description: "Quanto as assinaturas custam por mês e as próximas cobranças (atrasadas em vermelho).",
    build: (d, max, h) => {
      const sb = d.subs;
      if (!sb) return [{ t: "Sem acesso ao financeiro neste espaço", c: "muted" }];
      const rows: Row[] = [{ t: h.brl(sb.month) + "/mês", b: true, s: 18 }];
      rows.push({ t: sb.n + " assinatura(s) ativa(s)", c: "muted", s: 11 });
      sb.items.slice(0, max).forEach((x) => rows.push({ t: h.day(x.date) + "  " + x.title + " · " + h.brl(x.amount), c: x.date < d.today ? "red" : undefined, s: 11 }));
      if (!sb.items.length) rows.push({ t: "Nada vence nos próximos 30 dias", c: "muted", s: 11 });
      return rows;
    },
  },
  {
    id: "diario", name: "Diário", path: "/diario",
    description: "Lembra de responder o diário e mostra suas notas dos últimos 7 dias.",
    build: (d) => {
      const j = d.journal;
      const rows: Row[] = [j.done_today ? { t: "✅ Diário de hoje feito", b: true, s: 14, c: "green" } : { t: "✍️ Responda o diário de hoje", b: true, s: 14, c: "accent" }];
      if (j.scores.length) {
        const avg = j.scores.reduce((a, x) => a + Number(x.score), 0) / j.scores.length;
        rows.push({ t: "Notas: " + j.scores.map((x) => x.score).join(" · "), s: 12 });
        rows.push({ t: "Média 7 dias: " + avg.toFixed(1), c: "muted", s: 11 });
      }
      return rows;
    },
  },
];

/* ------------------------------ Visual (mesmo no Scriptable e na prévia) ------------------------------ */

/** Cores da marca RG Marketing: noite, azul-noite, ciano da marca e tons de status. */
export const PALETTE = {
  top: "#0B1D36", bottom: "#050F1F", text: "#EAF2FB", muted: "#8AA0B8",
  accent: "#25C5DA", red: "#FF6B6B", green: "#34D399", logoText: "#050F1F",
} as const;

export type Family = "small" | "medium" | "large" | "accessoryRectangular";
/**
 * Medidas por tamanho de widget. rows = linhas da lista que cabem; hero = número/título principal;
 * row = texto das linhas; logo = quadradinho do S; brand/by = "Superflow" e "by RG Marketing".
 */
export const FAMILIES: Record<Family, { rows: number; hero: number; row: number; logo: number; brand: number; by: number; pad: number; gap: number; rowGap: number; name: boolean; footer: boolean; lock?: boolean }> = {
  small: { rows: 3, hero: 16, row: 11, logo: 0, brand: 0, by: 9, pad: 13, gap: 6, rowGap: 3, name: true, footer: false },
  medium: { rows: 4, hero: 19, row: 12, logo: 0, brand: 0, by: 9, pad: 14, gap: 6, rowGap: 3, name: true, footer: true },
  large: { rows: 10, hero: 22, row: 13, logo: 0, brand: 0, by: 10, pad: 16, gap: 10, rowGap: 5, name: true, footer: true },
  accessoryRectangular: { rows: 2, hero: 13, row: 11, logo: 0, brand: 11, by: 0, pad: 0, gap: 2, rowGap: 1, name: false, footer: false, lock: true },
};
/** Linhas que cabem por tamanho de widget do iPhone. */
export const MAX_ITEMS = { small: FAMILIES.small.rows, medium: FAMILIES.medium.rows, large: FAMILIES.large.rows } as const;

/** Título principal: valor curto fica grande; frase longa diminui para caber em até 2 linhas. */
export const heroSize = (t: string, hero: number) => (t.length <= 16 ? hero : t.length <= 26 ? Math.round(hero * 0.85) : Math.round(hero * 0.72));

/** Tira o marcador "• " do texto: o widget desenha uma bolinha colorida no lugar. */
export const cleanRow = (t: string) => t.replace(/^•\s*/, "");

export interface ScriptConfig { url: string; key: string; token: string; appUrl: string }

/** Código completo para colar no Scriptable. */
export function widgetScript(w: WidgetDef, c: ScriptConfig): string {
  return `// Superflow · ${w.name}
// Cole no app Scriptable. Na tela inicial: adicione um widget do Scriptable (pequeno, médio ou grande) > Script: este.
// O layout se ajusta sozinho ao tamanho escolhido. O token abaixo dá acesso só a este resumo; se vazar, troque na aba Widgets.
const URL = ${JSON.stringify(c.url)};
const KEY = ${JSON.stringify(c.key)};
const TOKEN = ${JSON.stringify(c.token)};
const NAME = ${JSON.stringify(w.name)};
const P = ${JSON.stringify(PALETTE)};
const FAMILIES = ${JSON.stringify(FAMILIES)};
const H = { brl: ${brl.toString()}, day: ${day.toString()}, bills: ${bills.toString()} };
const TONES = { muted: P.muted, red: P.red, green: P.green, accent: P.accent };
const clean = ${cleanRow.toString()};
const heroSize = ${heroSize.toString()};
const build = ${w.build.toString()};

const fam = FAMILIES[config.widgetFamily] || FAMILIES.medium;
const col = (h) => new Color(h);
const w = new ListWidget();
w.url = ${JSON.stringify(c.appUrl + w.path)};
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
if (!fam.lock) {
  const g = new LinearGradient();
  g.colors = [col(P.top), col(P.bottom)]; g.locations = [0, 1];
  w.backgroundGradient = g;
  w.setPadding(fam.pad, fam.pad, fam.pad - 2, fam.pad);
}

// Cabeçalho discreto: só o nome do widget, numa linha pequena.
if (!fam.lock) {
  const n = w.addText(NAME);
  n.font = Font.semiboldSystemFont(fam.by + 1);
  n.textColor = col(P.accent);
  n.lineLimit = 1;
}

function row(r, first) {
  const hero = r.b && first;
  if (hero || r.b) {
    const t = w.addText(clean(r.t));
    t.font = Font.boldRoundedSystemFont(hero ? heroSize(clean(r.t), fam.hero) : fam.row + 1);
    t.textColor = col(r.c ? TONES[r.c] : P.text);
    t.lineLimit = hero && !fam.lock ? 2 : 1;
    t.minimumScaleFactor = 0.6;
    return;
  }
  const st = w.addStack();
  st.centerAlignContent();
  if (!fam.lock) {
    const dot = st.addText("●");
    dot.font = Font.systemFont(Math.round(fam.row * 0.55));
    dot.textColor = col(r.c ? TONES[r.c] : P.accent);
    st.addSpacer(5);
  }
  const t = st.addText(clean(r.t));
  t.font = Font.systemFont(fam.row);
  t.textColor = col(r.c && r.c !== "accent" ? TONES[r.c] : fam.lock ? "#ffffff" : P.text);
  if (r.c === "muted") t.textColor = col(P.muted);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.75;
}

try {
  const r = new Request(URL + "/rest/v1/rpc/widget_data");
  r.method = "POST";
  r.headers = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
  r.body = JSON.stringify({ _token: TOKEN });
  const d = await r.loadJSON();
  if (d.message) throw new Error(d.message);
  const rows = build(d, fam.rows, H);
  const shown = rows.slice(0, fam.rows + 1);
  // Pouco conteúdo fica centralizado na altura do widget; muito conteúdo começa logo abaixo do cabeçalho.
  const centered = !fam.lock && shown.length <= Math.ceil((fam.rows + 1) / 2);
  w.addSpacer(centered ? null : fam.gap);
  shown.forEach((x, i) => { row(x, i === 0); if (i < shown.length - 1) w.addSpacer(i === 0 && x.b ? fam.rowGap + 2 : fam.rowGap); });
  if (rows.length > shown.length) { w.addSpacer(fam.rowGap); row({ t: "+" + (rows.length - shown.length) + " no Superflow", c: "muted" }, false); }
  w.addSpacer();
  if (fam.footer) {
    const f = w.addText("Atualizado às " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
    f.font = Font.systemFont(fam.by);
    f.textColor = col(P.muted);
  }
} catch (e) {
  w.addSpacer(fam.gap);
  const t = w.addText(String(e.message || e));
  t.font = Font.systemFont(fam.row); t.textColor = col(P.red); t.minimumScaleFactor = 0.7;
  w.addSpacer();
}
Script.setWidget(w);
if (config.runsInApp) await w.presentMedium();
Script.complete();
`;
}
