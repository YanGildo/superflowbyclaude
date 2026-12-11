// Segundo cérebro · gravar no Superflow (anotação, tarefa, lembrete, gasto) e desfazer.
import { addDays, db, spNow, type Any, type Brain } from "./db.ts";
import type { Proposal } from "./ai.ts";

const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export async function saveNote(b: Brain, body: string) {
  const { data, error } = await db.from("user_notes").insert({ user_id: b.user_id, body, page: "telegram" }).select("id").single();
  fail(error);
  return String(data!.id);
}

/** Tarefa: when = "hoje" | "amanha" | "sem". */
export async function saveTask(b: Brain, title: string, when: string) {
  const today = spNow().date;
  const day = when === "hoje" ? today : when === "amanha" ? addDays(today, 1) : null;
  const { data, error } = await db.from("tasks").insert({
    workspace_id: b.workspace_id, business_id: b.business_id, title, created_by: b.user_id,
    due_date: day, my_day_date: when === "hoje" ? today : null,
  }).select("id").single();
  fail(error);
  return String(data!.id);
}

/** Lembrete = tarefa com hora de lembrar (aparece também em Tarefas e na Central do dia). */
export async function saveReminder(b: Brain, title: string, at: string) {
  const day = spNow(new Date(at)).date;
  const { data, error } = await db.from("tasks").insert({
    workspace_id: b.workspace_id, business_id: b.business_id, title, created_by: b.user_id,
    reminder_at: at, due_date: day, tags: ["lembrete"],
  }).select("id").single();
  fail(error);
  return String(data!.id);
}

export async function saveExpense(b: Brain, amount: number, description: string, categoryId: string | null) {
  let use = "pessoal";
  if (b.business_id) {
    const { data: biz } = await db.from("businesses").select("kind").eq("id", b.business_id).maybeSingle();
    if (biz && biz.kind !== "pessoal") use = "negocio";
  }
  const { data, error } = await db.from("transactions").insert({
    workspace_id: b.workspace_id, business_id: b.business_id, type: "saida", amount, date: spNow().date,
    description: description || "Gasto", category_id: categoryId, status: "pago", use_type: use,
    source_type: "manual", notes: "Lançado pelo Segundo cérebro (Telegram)",
  }).select("id").single();
  fail(error);
  return String(data!.id);
}

/** Categorias de saída mais usadas primeiro (até 8). */
export async function topCategories(b: Brain): Promise<{ id: string; name: string }[]> {
  const [cats, used] = await Promise.all([
    db.from("fin_categories").select("id,name").eq("workspace_id", b.workspace_id).in("kind", ["saida", "ambos"]).order("name"),
    db.from("transactions").select("category_id").eq("workspace_id", b.workspace_id).eq("type", "saida").not("category_id", "is", null)
      .order("date", { ascending: false }).limit(300),
  ]);
  const count = new Map<string, number>();
  for (const r of (used.data ?? []) as Any[]) count.set(r.category_id, (count.get(r.category_id) ?? 0) + 1);
  return ((cats.data ?? []) as Any[]).sort((a, z) => (count.get(z.id) ?? 0) - (count.get(a.id) ?? 0)).slice(0, 8);
}

/** Só mexe em itens do espaço do robô. */
export async function completeTask(b: Brain, id: string) {
  const { data, error } = await db.from("tasks").update({ status: "concluida" }).eq("id", id).eq("workspace_id", b.workspace_id)
    .select("title").maybeSingle();
  fail(error);
  return (data?.title as string | undefined) ?? null;
}

export async function snooze(b: Brain, id: string, at: string) {
  const { error } = await db.from("tasks").update({ reminder_at: at, reminder_sent_at: null, due_date: spNow(new Date(at)).date })
    .eq("id", id).eq("workspace_id", b.workspace_id);
  fail(error);
}

export async function undo(b: Brain, kind: string, id: string) {
  const now = new Date().toISOString();
  if (kind === "n") return fail((await db.from("user_notes").delete().eq("id", id).eq("user_id", b.user_id)).error);
  const table = kind === "x" ? "transactions" : "tasks";
  fail((await db.from(table).update({ deleted_at: now }).eq("id", id).eq("workspace_id", b.workspace_id)).error);
}

/** Grava um item confirmado pelo ✅ Salvar da IA. Devolve [tipo do desfazer, id]. */
export async function saveProposal(b: Brain, p: Proposal): Promise<[string, string]> {
  if (p.kind === "nota") return ["n", await saveNote(b, p.texto)];
  if (p.kind === "tarefa") return ["t", await saveTask(b, p.titulo, p.quando)];
  if (p.kind === "lembrete") return ["t", await saveReminder(b, p.titulo, p.at)];
  return ["x", await saveExpense(b, p.valor, p.descricao, p.categoria_id)];
}
