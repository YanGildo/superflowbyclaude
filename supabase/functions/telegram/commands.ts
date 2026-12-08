// Menu de comandos do robô (o botão "☰ Menu" ao lado do campo de mensagem no Telegram).
// Padrão: /start (Iniciar), /suporte e /status. Editável no Quadro e no Fluxo (settings.commands).
import { cached, db, later, type Bot, type Flow } from "./db.ts";
import { esc, tg } from "./tg.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
export type Cmd = { command: string; description: string; action: "start" | "suporte" | "status" | "texto"; text?: string };

export const DEFAULT_COMMANDS: Cmd[] = [
  { command: "start", description: "🚀 Iniciar", action: "start" },
  { command: "suporte", description: "💬 Falar com o suporte", action: "suporte" },
  { command: "status", description: "🔎 Ver meus acessos", action: "status" },
];

export const commandsOf = (flow: Flow | null): Cmd[] =>
  ((flow?.settings as Any)?.commands as Cmd[] | undefined)?.filter((c) => /^[a-z0-9_]{1,32}$/.test(c.command) && c.description) ?? DEFAULT_COMMANDS;

/** Manda o menu para o Telegram (setMyCommands). Sem itens = tira o menu. */
export async function applyCommands(token: string, flow: Flow | null) {
  const cmds = commandsOf(flow);
  if (!cmds.length) return await tg(token, "deleteMyCommands", {});
  await tg(token, "setMyCommands", { commands: cmds.map((c) => ({ command: c.command, description: c.description.slice(0, 256) })) });
}

/** Confere o menu de vez em quando (1x a cada 6 h por robô e versão do menu), sem atrasar a resposta. */
export function ensureCommands(bot: Bot, token: string, flow: Flow | null) {
  const key = `cmds:${bot.id}:${JSON.stringify(commandsOf(flow)).length}`;
  later(cached(key, 6 * 3_600_000, async () => { await applyCommands(token, flow).catch((e) => console.error("menu", e.message)); return true; }));
}

const supportUrl = (flow: Flow | null) => {
  const s = (flow?.settings ?? {}) as Any;
  if (s.pix_help_url) return String(s.pix_help_url);
  const at = String(s.support ?? "").replace(/^@/, "");
  return at ? `https://t.me/${at}` : null;
};

async function sendSupport(token: string, chatId: number, flow: Flow | null) {
  const url = supportUrl(flow);
  if (!url) return await tg(token, "sendMessage", { chat_id: chatId, text: "O suporte ainda não foi configurado. Tente de novo mais tarde." });
  await tg(token, "sendMessage", { chat_id: chatId, text: "💬 Precisa de ajuda? Fale com o nosso suporte 👇", reply_markup: { inline_keyboard: [[{ text: "💬 Falar com o suporte", url }]] } });
}

const when = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null);

/** Acessos ativos da pessoa: cada grupo e até quando vale. */
async function sendStatus(bot: Bot, token: string, chatId: number, userId: number) {
  const { data: lead } = await db.from("bot_leads").select("id").eq("bot_id", bot.id).eq("telegram_user_id", userId).maybeSingle();
  const { data: subs } = lead ? await db.from("subscriptions").select("ends_at,vip_groups(title),offers(name)").eq("lead_id", lead.id).eq("status", "ativa").order("ends_at", { ascending: false, nullsFirst: true }) : { data: [] };
  if (!subs?.length) {
    return await tg(token, "sendMessage", { chat_id: chatId, text: "🔎 Você ainda não tem nenhum acesso ativo.\n\nToque em /start para ver os planos.", });
  }
  const lines = (subs as Any[]).map((s) => `✅ <b>${esc(s.vip_groups?.title ?? s.offers?.name ?? "Acesso")}</b> — ${s.ends_at ? `vale até ${when(s.ends_at)}` : "vitalício"}`);
  await tg(token, "sendMessage", { chat_id: chatId, text: `🔎 <b>Seus acessos</b>\n\n${lines.join("\n")}`, parse_mode: "HTML" });
}

/** Comando do menu (/suporte, /status ou um de texto). Devolve "start" se o comando for de iniciar, false se não for do menu. */
export async function onCommand(bot: Bot, token: string, msg: Any, flow: Flow | null): Promise<boolean | "start"> {
  const name = String(msg.text ?? "").split(/[\s@]/)[0].slice(1).toLowerCase();
  const cmd = commandsOf(flow).find((c) => c.command === name) ?? DEFAULT_COMMANDS.find((c) => c.command === name && c.action !== "start");
  if (!cmd) return false;
  if (cmd.action === "start") return "start";
  const chatId = msg.chat.id;
  if (cmd.action === "suporte") await sendSupport(token, chatId, flow);
  else if (cmd.action === "status") await sendStatus(bot, token, chatId, msg.from?.id);
  else await tg(token, "sendMessage", { chat_id: chatId, text: cmd.text || cmd.description, parse_mode: "HTML" });
  return true;
}
