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

/** Linhas que cabem por tamanho de widget do iPhone. */
export const MAX_ITEMS = { small: 3, medium: 4, large: 10 } as const;

export interface ScriptConfig { url: string; key: string; token: string; appUrl: string }

/** Código completo para colar no Scriptable. */
export function widgetScript(w: WidgetDef, c: ScriptConfig): string {
  return `// Superflow · ${w.name}
// Cole no app Scriptable. Na tela inicial: adicione um widget do Scriptable > Script: este.
// O token abaixo dá acesso só a este resumo. Se vazar, troque o token na aba Widgets.
const URL = ${JSON.stringify(c.url)};
const KEY = ${JSON.stringify(c.key)};
const TOKEN = ${JSON.stringify(c.token)};
const COLORS = { muted: "#9aa3b2", red: "#f87171", green: "#4ade80", accent: "#a78bfa" };
const H = { brl: ${brl.toString()}, day: ${day.toString()}, bills: ${bills.toString()} };
const build = ${w.build.toString()};

const w = new ListWidget();
w.backgroundColor = new Color("#0f1115");
w.url = ${JSON.stringify(c.appUrl + w.path)};
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
const head = w.addText(${JSON.stringify(w.name.toUpperCase())});
head.font = Font.boldSystemFont(10); head.textColor = new Color(COLORS.accent);
w.addSpacer(6);
try {
  const r = new Request(URL + "/rest/v1/rpc/widget_data");
  r.method = "POST";
  r.headers = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
  r.body = JSON.stringify({ _token: TOKEN });
  const d = await r.loadJSON();
  if (d.message) throw new Error(d.message);
  const max = (${JSON.stringify(MAX_ITEMS)})[config.widgetFamily] || 4;
  for (const row of build(d, max, H)) {
    const t = w.addText(row.t);
    t.font = row.b ? Font.boldSystemFont(row.s || 12) : Font.systemFont(row.s || 12);
    t.textColor = new Color(COLORS[row.c] || "#f5f5f7");
    t.lineLimit = 1;
    w.addSpacer(2);
  }
} catch (e) {
  const t = w.addText(String(e.message || e));
  t.font = Font.systemFont(11); t.textColor = new Color(COLORS.red);
}
w.addSpacer();
Script.setWidget(w);
if (config.runsInApp) await w.presentMedium();
Script.complete();
`;
}
