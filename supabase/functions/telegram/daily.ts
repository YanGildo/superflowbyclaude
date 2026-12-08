// Resumo do dia no grupo de notificações: logo depois da meia-noite (Brasília), quantas pessoas compraram cada VIP
// no dia anterior e o faturamento somado. Uma vez por robô por dia (trava no banco: rate_ok).
import { botToken, db, type Bot } from "./db.ts";
import { notifyChat } from "./notify.ts";
import { brl, esc, tg } from "./tg.ts";

type Sale = { amount: number | string; kind: string | null; offer_id: string | null; extra_offer_ids: string[] | null };

/** Dia de ontem em Brasília: rótulo e intervalo [início, fim). */
export function yesterdaySP(now = new Date()) {
  const today = now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const end = new Date(`${today}T00:00:00-03:00`);
  const start = new Date(end.getTime() - 86_400_000);
  const label = start.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return { label, day: start.toISOString().slice(0, 10), start: start.toISOString(), end: end.toISOString() };
}

/** Quantas pessoas por VIP (plano + extras do combo/bump contam cada um) e o total recebido. */
export function summarize(sales: Sale[], names: Map<string, string>) {
  const per = new Map<string, number>();
  const add = (k: string) => per.set(k, (per.get(k) ?? 0) + 1);
  for (const s of sales) {
    if (s.kind === "cobranca_teste") { add("🧪 Cobrança de teste"); continue; }
    for (const id of [s.offer_id, ...(s.extra_offer_ids ?? [])]) if (id) add(names.get(id) ?? "Plano apagado");
  }
  const total = Math.round(sales.reduce((t, s) => t + Number(s.amount), 0) * 100) / 100;
  return { rows: [...per.entries()].sort((a, b) => b[1] - a[1]), total, n: sales.length };
}

export function summaryText(bot: Bot, label: string, r: ReturnType<typeof summarize>) {
  const lines = r.rows.map(([name, n]) => `${esc(name)}: <b>${n}</b> ${n === 1 ? "pessoa" : "pessoas"}`);
  return [
    `📊 <b>RESUMO DO DIA ${label}</b>`, `🤖 @${esc(bot.username ?? bot.name)}`, "",
    ...(lines.length ? lines : ["Nenhuma venda nesse dia."]), "",
    `🧾 <b>Vendas:</b> ${r.n}`, `💰 <b>Faturamento:</b> ${brl(r.total)}`,
  ].join("\n");
}

/** Roda pelo agendador; só faz algo entre 0h e 6h de Brasília, e só uma vez por robô por dia. */
export async function dailySummary(now = new Date()) {
  const hour = Number(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false })) % 24;
  if (hour >= 6) return 0;
  const y = yesterdaySP(now);
  const { data: bots } = await db.from("bots").select("*").eq("mode", "ativo").not("default_flow_id", "is", null);
  let sent = 0;
  for (const bot of (bots ?? []) as Bot[]) {
    try {
      const chat = await notifyChat(bot);
      if (!chat) continue;
      const { data: first } = await db.rpc("rate_ok", { _key: `resumo:${bot.id}:${y.day}`, _max: 1, _secs: 3 * 86400 });
      if (first === false) continue;
      const { data } = await db.from("payments").select("amount,kind,offer_id,extra_offer_ids").eq("bot_id", bot.id).eq("status", "pago").eq("is_test", false)
        .gte("paid_at", y.start).lt("paid_at", y.end).limit(5000);
      const sales = (data ?? []) as Sale[];
      const ids = [...new Set(sales.flatMap((s) => [s.offer_id, ...(s.extra_offer_ids ?? [])]).filter(Boolean))] as string[];
      const { data: offs } = ids.length ? await db.from("offers").select("id,name").in("id", ids) : { data: [] };
      const names = new Map(((offs ?? []) as { id: string; name: string }[]).map((o) => [o.id, o.name]));
      await tg(await botToken(bot), "sendMessage", { chat_id: chat, parse_mode: "HTML", text: summaryText(bot, y.label, summarize(sales, names)) });
      sent++;
    } catch (e) { console.error("resumo do dia", bot.id, (e as Error).message); }
  }
  return sent;
}
