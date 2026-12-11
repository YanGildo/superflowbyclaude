// Segundo cérebro · agendador (a cada minuto pelo pg_cron, com a senha do cofre): lembretes e resumo diário.
import { brainToken, db, esc, sameText, spNow, tg, type Any, type Brain } from "./db.ts";
import { summaryView } from "./views.ts";

/** Lembretes vencidos (até 24 h atrás) que ainda não saíram. Marca antes de mandar: nunca sai duas vezes. */
async function reminders(b: Brain, token: string) {
  const now = new Date();
  const { data } = await db.from("tasks").select("id,title").eq("workspace_id", b.workspace_id).is("deleted_at", null)
    .neq("status", "concluida").is("reminder_sent_at", null).lte("reminder_at", now.toISOString())
    .gte("reminder_at", new Date(now.getTime() - 864e5).toISOString()).order("reminder_at").limit(20);
  let n = 0;
  for (const t of (data ?? []) as Any[]) {
    const { data: mark } = await db.from("tasks").update({ reminder_sent_at: now.toISOString() }).eq("id", t.id).is("reminder_sent_at", null).select("id");
    if (!mark?.length) continue;
    await tg(token, "sendMessage", {
      chat_id: b.chat_id, text: `⏰ Lembrete: <b>${esc(t.title)}</b>`, parse_mode: "HTML",
      reply_markup: { inline_keyboard: [[
        { text: "✅ Feito", callback_data: `done:${t.id}` },
        { text: "+1 h", callback_data: `snz:1h:${t.id}` },
        { text: "Amanhã 9h", callback_data: `snz:am9:${t.id}` },
      ]] },
    }).then(() => n++, (e) => console.error("lembrete", (e as Error).message));
  }
  return n;
}

/** Resumo diário na hora escolhida (uma vez por dia). */
async function summary(b: Brain, token: string) {
  const sp = spNow();
  if (!b.summary_on || sp.hour !== b.summary_hour || b.last_summary_on === sp.date) return 0;
  const { data: mark } = await db.from("brain_bots").update({ last_summary_on: sp.date }).eq("id", b.id)
    .or(`last_summary_on.is.null,last_summary_on.lt.${sp.date}`).select("id");
  if (!mark?.length) return 0;
  const v = await summaryView(b);
  await tg(token, "sendMessage", {
    chat_id: b.chat_id, text: v.text, parse_mode: "HTML", ...(v.buttons.length ? { reply_markup: { inline_keyboard: v.buttons } } : {}),
  });
  return 1;
}

export async function handleCron(req: Request): Promise<Response> {
  const { data: secret } = await db.rpc("tg_cron_secret");
  if (!secret || !sameText(req.headers.get("x-cron-secret") ?? "", String(secret))) return new Response("não autorizado", { status: 401 });
  const { data } = await db.from("brain_bots").select("*").not("chat_id", "is", null).not("token_secret_id", "is", null);
  const out = { lembretes: 0, resumos: 0, erros: 0 };
  for (const b of (data ?? []) as Brain[]) {
    try {
      const token = await brainToken(b);
      out.lembretes += await reminders(b, token);
      out.resumos += await summary(b, token);
    } catch (e) {
      out.erros += 1;
      await db.from("brain_bots").update({ last_error: (e as Error).message.slice(0, 300) }).eq("id", b.id);
    }
  }
  return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
}
