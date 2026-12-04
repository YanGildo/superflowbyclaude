// Telegram › Meus robôs: o que some junto se o robô for removido.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const count = async (table: string, botId: string) => {
  const { count: n, error } = await supabase.from(table).select("id", { count: "exact", head: true }).eq("bot_id", botId);
  if (error) throw error;
  return n ?? 0;
};

/** Quantos clientes (leads) e grupos estão ligados ao robô. Só busca quando enabled. */
export function useBotUsage(botId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["crm", "bot-usage", botId],
    enabled,
    queryFn: async () => ({ leads: await count("bot_leads", botId), groups: await count("vip_groups", botId) }),
  });
}

export type ExternalStats = { leads: number; cliques: number; eventos: number; pix: number; pagos: number; receita: number };

/** Robô próprio: o que ele já mandou pela API (leads, cliques, vendas). */
export function useExternalStats(botId: string) {
  return useQuery({
    queryKey: ["crm", "bot-external", botId],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tg_external_stats" as never, { _bot: botId } as never);
      if (error) throw error;
      const r = ((data as unknown as ExternalStats[] | null) ?? [])[0];
      return r ? { ...r, receita: Number(r.receita) } : { leads: 0, cliques: 0, eventos: 0, pix: 0, pagos: 0, receita: 0 };
    },
  });
}
