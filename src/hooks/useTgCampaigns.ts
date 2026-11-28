// Telegram › remarketing e posts nos grupos.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { TgAudienceType, TgCampaign, TgCampaignStats, TgGroupPost } from "@/integrations/supabase/types";
import { useCrmList } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";

export const AUDIENCES: { value: TgAudienceType; label: string; help: string }[] = [
  { value: "nao_pagaram", label: "Quem não comprou", help: "Deu /start e nunca pagou." },
  { value: "pix_pendente", label: "Gerou PIX e não pagou", help: "Chegou a escolher um plano." },
  { value: "ex_clientes", label: "Ex-clientes", help: "Já compraram e não têm acesso ativo." },
  { value: "vips", label: "VIPs ativos", help: "Têm acesso ativo agora." },
  { value: "compradores", label: "Todos que já compraram", help: "" },
  { value: "todos", label: "Todos os leads", help: "Menos quem bloqueou o robô." },
];

export const useCampaigns = () => useCrmList<TgCampaign>("remarketing_campaigns", [], (q) => q.order("created_at", { ascending: false }));
export const useGroupPosts = () => useCrmList<TgGroupPost>("group_posts", [], (q) => q.order("scheduled_at", { ascending: false }).limit(200));

export function useCampaignStats() {
  const scope = useScope();
  return useQuery({
    queryKey: ["crm", "tg-campaign-stats", scope.wsId],
    enabled: scope.ready,
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tg_campaign_stats", { _ws: scope.wsId });
      if (error) throw error;
      return (data ?? {}) as Record<string, TgCampaignStats>;
    },
  });
}

/** Quantas pessoas o público atinge (sem quem bloqueou o robô). */
export function useAudienceCount(bot: string | undefined, type: TgAudienceType, sinceDays: number) {
  return useQuery({
    queryKey: ["crm", "tg-audience", bot, type, sinceDays],
    enabled: !!bot,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tg_audience_count", { _bot: bot as string, _audience: { type, since_days: sinceDays } });
      if (error) throw error;
      return Number(data ?? 0);
    },
  });
}
