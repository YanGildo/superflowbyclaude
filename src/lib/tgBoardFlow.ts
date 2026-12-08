// Configuração do fluxo disponível dentro dos blocos do quadro (ex.: textos do PIX).
import { createContext, useContext } from "react";
import type { TgFlowSettings } from "@/integrations/supabase/types";

export const BoardFlowContext = createContext<TgFlowSettings>({});
export const useBoardFlow = () => useContext(BoardFlowContext);

/** Olhinho do bloco: abre a prévia no celular daquele bloco (no painel da direita). */
export const BoardPreviewContext = createContext<(id: string) => void>(() => undefined);
export const useOpenPreview = () => useContext(BoardPreviewContext);

/** ▶ do bloco: manda o bloco (versão salva) para as contas de teste no Telegram. */
export const BoardRunContext = createContext<((id: string) => void) | null>(null);
export const useRunBlock = () => useContext(BoardRunContext);

/** Recolher/expandir o que vem depois do bloco. */
export const BoardCollapseContext = createContext<(id: string, collapsed: boolean) => void>(() => undefined);
export const useCollapse = () => useContext(BoardCollapseContext);

export const PIX_STEPS_DEFAULT = "✅ <b>Como realizar o pagamento:</b>\n\n1. Abra o aplicativo do seu banco.\n2. Selecione a opção \"Pagar\" ou \"PIX\".\n3. Escolha \"PIX Copia e Cola\".\n4. Cole o código abaixo e finalize o pagamento com segurança.";
export const PIX_PLAIN_DEFAULT = "💸 <b>{plano}</b> — {valor}\n\nCopie o código abaixo e pague no app do seu banco (PIX copia e cola):";

/** Botões que vão embaixo do PIX no passo a passo. */
export function pixStepButtons(s: TgFlowSettings) {
  const help = s.pix_help_text !== "-" && (s.support || s.pix_help_url);
  return [s.pix_check_text || "✅ Verificar status", s.pix_copy_text || "📋 Copiar código", ...(help ? [s.pix_help_text || "❓ Problemas com o PIX? Fale com o suporte"] : [])];
}

type VipNode = { id: string; type?: string; data: { offer_ids?: string[]; vip_name?: string; label?: string } };
/** Telas de VIP do quadro (blocos de planos com planos): é o que a pessoa "abre" e vira o {vip} dos downsells. */
export const vipScreens = (nodes: VipNode[]) =>
  nodes.filter((n) => n.type === "plans" && (n.data.offer_ids?.length ?? 0) > 0)
    .map((n) => ({ id: n.id, name: (n.data.vip_name || n.data.label || "VIP").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").trim().slice(0, 40), offers: n.data.offer_ids ?? [] }));

/** O vitalício (sem prazo) entre os planos; se não houver, o mais caro. */
export function lifetimeOf<T extends { access_days: number | null; price: number | string }>(offers: T[]): T | undefined {
  const life = offers.filter((o) => o.access_days == null);
  return [...(life.length ? life : offers)].sort((a, b) => Number(b.price) - Number(a.price))[0];
}
