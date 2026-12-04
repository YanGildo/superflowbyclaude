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
