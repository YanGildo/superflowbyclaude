// Segundo cérebro · Agenda de hoje, Pendentes e o resumo diário (só leitura).
import { addDays, brl, db, ddmm, esc, hhmm, spAt, spNow, type Any, type Brain } from "./db.ts";

const OPEN_PAY = ["pendente", "atrasado", "parcial"];
type Btn = { text: string; callback_data: string };
export type View = { text: string; buttons: Btn[][] };

const cut = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

async function todayData(b: Brain) {
  const today = spNow().date;
  const start = spAt(today, 0), end = spAt(addDays(today, 1), 0);
  const ws = b.workspace_id;
  const [ap, rem, tasks, pay] = await Promise.all([
    db.from("appointments").select("id,title,starts_at,ends_at,location").eq("workspace_id", ws)
      .gte("starts_at", start).lt("starts_at", end).order("starts_at").limit(30),
    db.from("tasks").select("id,title,reminder_at").eq("workspace_id", ws).is("deleted_at", null).neq("status", "concluida")
      .gte("reminder_at", start).lt("reminder_at", end).order("reminder_at").limit(30),
    db.from("tasks").select("id,title,due_date,my_day_date,reminder_at").eq("workspace_id", ws).is("deleted_at", null).neq("status", "concluida")
      .or(`due_date.eq.${today},my_day_date.eq.${today}`).order("position").limit(30),
    db.from("payables").select("id,title,amount,paid_amount,due_date,status").eq("workspace_id", ws).in("status", OPEN_PAY)
      .lte("due_date", today).order("due_date").limit(20),
  ]);
  return { today, ap: (ap.data ?? []) as Any[], rem: (rem.data ?? []) as Any[], tasks: (tasks.data ?? []) as Any[], pay: (pay.data ?? []) as Any[] };
}

const open = (p: Any) => Math.max(0, Number(p.amount) - Number(p.paid_amount ?? 0)) || Number(p.amount);

/** 📅 Agenda de hoje: compromissos, lembretes, tarefas do dia e contas que vencem hoje. */
export async function agendaView(b: Brain): Promise<View> {
  const d = await todayData(b);
  const lines: string[] = [`📅 <b>Agenda de hoje · ${ddmm(d.today)}</b>`];
  if (d.ap.length) {
    lines.push("", "<b>Compromissos</b>");
    for (const a of d.ap) lines.push(`• ${hhmm(a.starts_at)} ${esc(cut(a.title))}${a.location ? ` · ${esc(cut(a.location, 30))}` : ""}`);
  }
  if (d.rem.length) {
    lines.push("", "<b>Lembretes</b>");
    for (const r of d.rem) lines.push(`• ${hhmm(r.reminder_at)} ${esc(cut(r.title))}`);
  }
  const remIds = new Set(d.rem.map((r) => r.id));
  const tasks = d.tasks.filter((t) => !remIds.has(t.id));
  if (tasks.length) {
    lines.push("", "<b>Tarefas do dia</b>");
    for (const t of tasks) lines.push(`• ${esc(cut(t.title))}`);
  }
  const dueToday = d.pay.filter((p) => p.due_date === d.today);
  if (dueToday.length) {
    lines.push("", "<b>Contas que vencem hoje</b>");
    for (const p of dueToday) lines.push(`• ${esc(cut(p.title, 40))} · ${brl(open(p))}`);
  }
  if (lines.length === 1) lines.push("", "Nada marcado para hoje. 🙌");
  return { text: lines.join("\n"), buttons: [] };
}

/** 📋 Pendentes: tarefas atrasadas, de hoje e sem prazo (até 15) e contas vencidas. Cada tarefa tem botão ✅. */
export async function pendingView(b: Brain): Promise<View> {
  const today = spNow().date;
  const ws = b.workspace_id;
  const [late, now, loose, pay] = await Promise.all([
    db.from("tasks").select("id,title,due_date").eq("workspace_id", ws).is("deleted_at", null).neq("status", "concluida")
      .lt("due_date", today).order("due_date").limit(15),
    db.from("tasks").select("id,title").eq("workspace_id", ws).is("deleted_at", null).neq("status", "concluida")
      .or(`due_date.eq.${today},my_day_date.eq.${today}`).order("position").limit(15),
    db.from("tasks").select("id,title").eq("workspace_id", ws).is("deleted_at", null).neq("status", "concluida")
      .is("due_date", null).or(`my_day_date.is.null,my_day_date.neq.${today}`).order("created_at", { ascending: false }).limit(15),
    db.from("payables").select("id,title,amount,paid_amount,due_date").eq("workspace_id", ws).in("status", OPEN_PAY)
      .lt("due_date", today).order("due_date").limit(10),
  ]);
  const seen = new Set<string>();
  const pick = (rows: Any[] | null) => (rows ?? []).filter((t) => !seen.has(t.id) && seen.add(t.id));
  const groups: [string, Any[]][] = [["Atrasadas", pick(late.data)], ["Hoje", pick(now.data)], ["Sem prazo", pick(loose.data)]];
  const lines = ["📋 <b>Pendentes</b>"];
  const buttons: Btn[][] = [];
  let n = 0;
  for (const [label, rows] of groups) {
    const list = rows.slice(0, Math.max(0, 15 - n));
    if (!list.length) continue;
    lines.push("", `<b>${label}</b>`);
    for (const t of list) {
      n += 1;
      lines.push(`${n}. ${esc(cut(t.title))}${t.due_date && label === "Atrasadas" ? ` <i>(${ddmm(t.due_date)})</i>` : ""}`);
      const row = buttons.at(-1);
      const btn = { text: `✅ ${n}`, callback_data: `done:${t.id}` };
      if (row && row.length < 5) row.push(btn); else buttons.push([btn]);
    }
  }
  const bills = (pay.data ?? []) as Any[];
  if (bills.length) {
    lines.push("", "<b>Contas vencidas</b>");
    for (const p of bills) lines.push(`• ${esc(cut(p.title, 40))} · ${brl(open(p))} <i>(${ddmm(p.due_date)})</i>`);
  }
  if (!n && !bills.length) lines.push("", "Nada pendente. 🎉");
  else if (n) lines.push("", "Toque no número para marcar como feita.");
  return { text: lines.join("\n"), buttons };
}

/** Resumo diário: agenda de hoje + quantos pendentes + gastos de ontem. */
export async function summaryView(b: Brain): Promise<View> {
  const today = spNow().date;
  const yesterday = addDays(today, -1);
  const [agenda, pend, spent] = await Promise.all([
    agendaView(b), pendingView(b),
    db.from("transactions").select("amount").eq("workspace_id", b.workspace_id).eq("type", "saida").is("deleted_at", null).eq("date", yesterday),
  ]);
  const total = ((spent.data ?? []) as Any[]).reduce((s, r) => s + Number(r.amount), 0);
  const weekday = new Date(`${today}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" });
  const lines = [`☀️ <b>Bom dia! Resumo de ${weekday}, ${ddmm(today)}</b>`, "", agenda.text.split("\n").slice(1).join("\n").trim()];
  const pendBody = pend.text.split("\n").slice(1).join("\n").replace("Toque no número para marcar como feita.", "").trim();
  lines.push("", "📋 <b>Pendentes</b>", pendBody);
  lines.push("", `💸 Gastos de ontem: <b>${brl(total)}</b>`);
  return { text: lines.join("\n").replace(/\n{3,}/g, "\n\n"), buttons: pend.buttons };
}
