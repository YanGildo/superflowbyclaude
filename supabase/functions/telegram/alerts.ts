// Avisos de erro do robô num grupo/canal seu (escolhido no fluxo). O mesmo erro só repete a cada 15 min.
import { botToken, db, loadFlow, type Bot } from "./db.ts";
import { esc, tg } from "./tg.ts";

export async function alert(bot: Bot, what: string, detail = "") {
  try {
    const flow = await loadFlow(bot);
    const gid = flow?.settings.alert_group_id;
    if (!gid) return;
    const { data: ok } = await db.rpc("rate_ok", { _key: `alert:${bot.id}:${what}:${detail.slice(0, 80)}`, _max: 1, _secs: 900 });
    if (ok === false) return;
    const { data: grp } = await db.from("vip_groups").select("chat_id").eq("id", gid).maybeSingle();
    if (!grp) return;
    const text = `⚠️ <b>Alerta · @${esc(bot.username ?? bot.name)}</b>\n${esc(what)}${detail ? `\n<code>${esc(detail.slice(0, 500))}</code>` : ""}`;
    await tg(await botToken(bot), "sendMessage", { chat_id: grp.chat_id, text, parse_mode: "HTML" });
  } catch (e) {
    console.error("alerta", (e as Error).message);
  }
}
