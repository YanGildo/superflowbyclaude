// Configuração do fluxo disponível dentro dos blocos do quadro (ex.: textos do PIX).
import { createContext, useContext } from "react";
import type { TgFlowSettings } from "@/integrations/supabase/types";

export const BoardFlowContext = createContext<TgFlowSettings>({});
export const useBoardFlow = () => useContext(BoardFlowContext);

export const PIX_STEPS_DEFAULT = "✅ <b>Como realizar o pagamento:</b>\n\n1. Abra o aplicativo do seu banco.\n2. Selecione a opção \"Pagar\" ou \"PIX\".\n3. Escolha \"PIX Copia e Cola\".\n4. Cole o código abaixo e finalize o pagamento com segurança.";
export const PIX_PLAIN_DEFAULT = "💸 <b>{plano}</b> — {valor}\n\nCopie o código abaixo e pague no app do seu banco (PIX copia e cola):";

/** Botões que vão embaixo do PIX no passo a passo. */
export function pixStepButtons(s: TgFlowSettings) {
  const help = s.pix_help_text !== "-" && (s.support || s.pix_help_url);
  return [s.pix_check_text || "✅ Verificar status", s.pix_copy_text || "📋 Copiar código", ...(help ? [s.pix_help_text || "❓ Problemas com o PIX? Fale com o suporte"] : [])];
}
