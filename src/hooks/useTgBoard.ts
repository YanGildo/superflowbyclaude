// Telegram › Quadro de fluxos: números de cada bloco.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type TgBlockStats = {
  /** Pessoas diferentes que chegaram no bloco. */
  pessoas: number;
  /** Quantas vezes o bloco rodou. */
  vistos: number;
  /** Toques nos botões do bloco. */
  toques: number;
  /** Toques por saída (botão, plano, sim/não). */
  saidas?: Record<string, number>;
  /** Bloco PIX: gerados, pagos e quanto entrou. */
  pix?: number; pagos?: number; receita?: number;
};

/** days = últimos N dias (null = desde o começo). Atualiza a cada 30 s. */
export function useBoardStats(flowId: string | null | undefined, days: number | null, enabled = true) {
  return useQuery({
    queryKey: ["crm", "tg-board-stats", flowId, days],
    enabled: !!flowId && enabled,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tg_board_stats", { _flow: flowId, _days: days });
      if (error) throw error;
      return (data ?? {}) as Record<string, TgBlockStats>;
    },
  });
}
