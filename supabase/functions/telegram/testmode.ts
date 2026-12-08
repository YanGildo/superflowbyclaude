// Modo de teste: a conta marcada como "conta de teste" (Clientes › ficha do lead) percorre o funil quantas vezes quiser.
// PIX falso (aprova no "Verificar status"), entregáveis liberados, nada conta nas métricas (status 'teste', ver migração modo_teste)
// e dois comandos a mais no menu dela: /proxima (pula a espera da etapa) e /recomecar (zera o teste).
import { commandsOf } from "./commands.ts";
import { db, type Bot, type Flow } from "./db.ts";
import { tg } from "./tg.ts";
import { runBoardQueue } from "./board.ts";

// deno-lint-ignore no-explicit-any
type Any = any;

const TEST_COMMANDS = [
  { command: "proxima", description: "🧪 Teste: pular para a próxima etapa" },
  { command: "recomecar", description: "🧪 Teste: recomeçar do zero" },
];

/** Menu ☰ só no chat da conta de teste: os comandos do fluxo + os de teste. Desligar volta ao menu normal. */
export async function setTestMenu(token: string, chatId: number, flow: Flow | null, on: boolean) {
  const scope = { type: "chat", chat_id: chatId };
  if (!on) return await tg(token, "deleteMyCommands", { scope });
  const cmds = [...commandsOf(flow).map((c) => ({ command: c.command, description: c.description.slice(0, 256) })), ...TEST_COMMANDS];
  await tg(token, "setMyCommands", { scope, commands: cmds });
}

/** Adianta a próxima espera agendada (espera, downsell, recuperação do PIX) e roda agora. */
async function skipWait(leadId: string) {
  const { data: next } = await db.from("tg_board_runs").select("id").eq("lead_id", leadId).eq("status", "agendado").order("due_at").limit(1).maybeSingle();
  if (!next) return false;
  await db.from("tg_board_runs").update({ due_at: new Date().toISOString() }).eq("id", next.id);
  await runBoardQueue();
  return true;
}

/** Zera o teste: cancela esperas, esquece a VIP aberta e o carrinho, e "devolve" as compras de teste (o upsell volta a oferecer tudo). */
async function reset(leadId: string) {
  await db.from("tg_board_runs").update({ status: "cancelado" }).eq("lead_id", leadId).in("status", ["agendado", "aguardando"]);
  await db.from("tg_board_state").delete().eq("lead_id", leadId);
  await db.from("payments").update({ status: "cancelado" }).eq("lead_id", leadId).eq("is_test", true).in("status", ["teste", "gerado"]);
}

/** /proxima e /recomecar. Devolve true se tratou o comando (só vale para conta de teste). */
export async function onTestCommand(bot: Bot, token: string, msg: Any): Promise<boolean> {
  const name = String(msg.text ?? "").split(/[\s@]/)[0].slice(1).toLowerCase();
  if (name !== "proxima" && name !== "recomecar") return false;
  const { data: lead } = await db.from("bot_leads").select("id,is_test").eq("bot_id", bot.id).eq("telegram_user_id", msg.from?.id).maybeSingle();
  if (!lead?.is_test) return false;
  const chat_id = msg.chat.id;
  if (name === "recomecar") {
    await reset(lead.id);
    await tg(token, "sendMessage", { chat_id, text: "🧪 Teste zerado: esperas canceladas e compras de teste desfeitas. Toque em /start para começar de novo." });
    return true;
  }
  const ok = await skipWait(lead.id);
  if (!ok) await tg(token, "sendMessage", { chat_id, text: "🧪 Nada esperando agora: o funil está parado aguardando um toque seu." });
  return true;
}
