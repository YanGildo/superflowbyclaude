// Menu de comandos do robô (☰ no Telegram): o padrão e as ações possíveis. Igual ao do servidor (functions/telegram/commands.ts).
import type { TgCommand } from "@/integrations/supabase/types";

export const DEFAULT_COMMANDS: TgCommand[] = [
  { command: "start", description: "🚀 Iniciar", action: "start" },
  { command: "suporte", description: "💬 Falar com o suporte", action: "suporte" },
  { command: "status", description: "🔎 Ver meus acessos", action: "status" },
];

export const COMMAND_ACTIONS: { id: TgCommand["action"]; label: string }[] = [
  { id: "start", label: "Iniciar (manda o /start)" },
  { id: "suporte", label: "Suporte (botão para o seu @)" },
  { id: "status", label: "Meus acessos (grupos e validade)" },
  { id: "texto", label: "Mensagem de texto" },
];

/** Só letras minúsculas, números e _ (regra do Telegram), até 32. */
export const cleanCommand = (v: string) => v.toLowerCase().replace(/^\//, "").replace(/[^a-z0-9_]/g, "").slice(0, 32);
