// Telegram › painel: resumo, atividade ao vivo, fluxos, clientes e conversa.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { TgEvent, TgFlow, TgFlowStats, TgFlowStep, TgLead, TgLeadCounts, TgMessage, TgSummary } from "@/integrations/supabase/types";
import { useCrmList } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";

export type Period = "hoje" | "ontem" | "7" | "30" | "tudo";
export const PERIODS: { id: Period; label: string }[] = [
  { id: "hoje", label: "Hoje" }, { id: "ontem", label: "Ontem" }, { id: "7", label: "7 dias" }, { id: "30", label: "30 dias" }, { id: "tudo", label: "Total" },
];

/** Início do período no horário de Brasília. */
export function sinceOf(p: Period): Date {
  const now = new Date();
  const sp = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  const midnight = new Date(now.getTime() - (sp.getHours() * 3600 + sp.getMinutes() * 60 + sp.getSeconds()) * 1000);
  if (p === "hoje") return midnight;
  if (p === "ontem") return new Date(midnight.getTime() - 86400_000);
  if (p === "tudo") return new Date("2000-01-01T00:00:00Z");
  return new Date(midnight.getTime() - (Number(p) - 1) * 86400_000);
}

export function useSummary(p: Period) {
  const scope = useScope();
  return useQuery({
    queryKey: ["crm", "tg-summary", scope.wsId, p],
    enabled: scope.ready,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tg_summary", { _ws: scope.wsId, _since: sinceOf(p).toISOString() });
      if (error) throw error;
      return data as TgSummary;
    },
  });
}

export function useLeadCounts() {
  const scope = useScope();
  return useQuery({
    queryKey: ["crm", "tg-lead-counts", scope.wsId],
    enabled: scope.ready,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tg_lead_counts", { _ws: scope.wsId });
      if (error) throw error;
      return data as TgLeadCounts;
    },
  });
}

/** Atividade ao vivo (atualiza a cada 15 s). */
export function useActivity(limit = 25) {
  const scope = useScope();
  return useQuery({
    queryKey: ["crm", "bot_events", "feed", scope.wsId, limit],
    enabled: scope.ready,
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("bot_events").select("id,bot_id,lead_id,type,offer_id,amount,at,bot_leads(first_name,last_name,username)")
        .eq("workspace_id", scope.wsId).in("type", ["start", "pix_gerado", "pix_pago", "entregue", "vip_removido", "bloqueou"])
        .order("at", { ascending: false }).limit(limit);
      if (error) throw error;
      return (data ?? []) as unknown as TgEvent[];
    },
  });
}

export const useFlowSteps = () => useCrmList<TgFlowStep>("flow_steps", [], (q) => q.order("position").order("created_at"));
export const useFlows = () => useCrmList<TgFlow>("bot_flows", [], (q) => q.order("created_at"));
export const useLeads = () => useCrmList<TgLead>("bot_leads", [], (q) => q.order("last_seen_at", { ascending: false }).limit(2000));

export function useLeadMessages(leadId: string | null) {
  return useQuery({
    queryKey: ["crm", "bot_messages", leadId],
    enabled: !!leadId,
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("bot_messages").select("id,lead_id,direction,kind,text,at").eq("lead_id", leadId as string).order("at").limit(500);
      if (error) throw error;
      return (data ?? []) as TgMessage[];
    },
  });
}

export const leadName = (l?: { first_name: string | null; last_name: string | null; username: string | null } | null) =>
  !l ? "—" : [l.first_name, l.last_name].filter(Boolean).join(" ") || (l.username ? `@${l.username}` : "Sem nome");

export interface LeadHistory {
  payments: { id: string; amount: number; status: string; kind: string; created_at: string; offers: { name: string } | null }[];
  subs: { id: string; status: string; ends_at: string | null; vip_groups: { title: string } | null }[];
}
export function useLeadHistory(leadId: string | null) {
  return useQuery({
    queryKey: ["crm", "lead-history", leadId],
    enabled: !!leadId,
    queryFn: async (): Promise<LeadHistory> => {
      const [p, s] = await Promise.all([
        supabase.from("payments").select("id,amount,status,kind,created_at,offers(name)").eq("lead_id", leadId as string).order("created_at", { ascending: false }).limit(50),
        supabase.from("subscriptions").select("id,status,ends_at,vip_groups(title)").eq("lead_id", leadId as string).order("starts_at", { ascending: false }).limit(50),
      ]);
      return { payments: (p.data ?? []) as unknown as LeadHistory["payments"], subs: (s.data ?? []) as unknown as LeadHistory["subs"] };
    },
  });
}

/** Envia uma mídia para a pasta pública do Telegram (o Telegram baixa por link). Devolve o link. */
export async function uploadTgMedia(wsId: string, f: File): Promise<string> {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "bin";
  const path = `${wsId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("telegram-media").upload(path, f, { contentType: f.type });
  if (error) throw error;
  return supabase.storage.from("telegram-media").getPublicUrl(path).data.publicUrl;
}

/** Números de cada fluxo (leads, VIPs, receita, /start, PIX por etapa, vendas por plano). since = início do período. */
export function useFlowStats(since?: string) {
  const scope = useScope();
  return useQuery({
    queryKey: ["crm", "tg-flow-stats", scope.wsId, since ?? "tudo"],
    enabled: scope.ready,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tg_flow_stats", { _ws: scope.wsId, ...(since ? { _since: since } : {}) });
      if (error) throw error;
      return (data ?? {}) as Record<string, TgFlowStats>;
    },
  });
}

/** Toques em planos/ofertas (mesmo sem gerar PIX), por produto. since = início do período. */
export function useOfferClicks(since?: string) {
  const scope = useScope();
  return useQuery({
    queryKey: ["crm", "tg-clicks", scope.wsId, since ?? "tudo"],
    enabled: scope.ready,
    refetchInterval: 60_000,
    queryFn: async () => {
      let q = supabase.from("bot_events").select("offer_id").eq("workspace_id", scope.wsId).eq("type", "clique");
      if (since) q = q.gte("at", since);
      const { data, error } = await q.limit(20000);
      if (error) throw error;
      const out: Record<string, number> = {};
      for (const r of (data ?? []) as { offer_id: string | null }[]) if (r.offer_id) out[r.offer_id] = (out[r.offer_id] ?? 0) + 1;
      return out;
    },
  });
}

/** Quem mais gastou nos robôs do fluxo. */
export function useTopBuyers(botIds: string[]) {
  const scope = useScope();
  return useQuery({
    queryKey: ["crm", "tg-top", scope.wsId, botIds.join(",")],
    enabled: scope.ready && botIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("bot_leads").select("id,first_name,last_name,username,total_spent,first_seen_at,last_seen_at,is_blocked")
        .in("bot_id", botIds).gt("total_spent", 0).order("total_spent", { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []) as Pick<TgLead, "id" | "first_name" | "last_name" | "username" | "total_spent" | "first_seen_at" | "last_seen_at" | "is_blocked">[];
    },
  });
}
