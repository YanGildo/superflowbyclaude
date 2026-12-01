// Telegram › rastreamento, webhooks de saída e bio link.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { BioPage, TgLinkStats, TgTrackingEvent, TgTrackingLink, TgTrackingProfile, TgWebhook, TgWebhookDelivery } from "@/integrations/supabase/types";
import { useCrmList } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";

export const useTrackingProfiles = () => useCrmList<TgTrackingProfile>("tracking_profiles", [], (q) => q.order("created_at"));
export const useTrackingLinks = () => useCrmList<TgTrackingLink>("tracking_links", [], (q) => q.order("created_at", { ascending: false }));
export const useBioPages = () => useCrmList<BioPage>("bio_pages", [], (q) => q.order("created_at"));

function useWsQuery<T>(key: string, run: (ws: string) => PromiseLike<{ data: unknown; error: unknown }>, refetch?: number) {
  const scope = useScope();
  return useQuery({
    queryKey: ["crm", key, scope.wsId],
    enabled: scope.ready,
    refetchInterval: refetch,
    queryFn: async () => {
      const { data, error } = await run(scope.wsId as string);
      if (error) throw error;
      return data as T;
    },
  });
}

export const useLinkStats = () =>
  useWsQuery<Record<string, TgLinkStats>>("tg-link-stats", (ws) => supabase.rpc("tg_link_stats", { _ws: ws }), 30_000);

export const useTrackingEvents = () =>
  useWsQuery<TgTrackingEvent[]>("tg-tracking-events", (ws) =>
    supabase.from("tracking_events").select("id,platform,event,status,response,created_at").eq("workspace_id", ws).order("created_at", { ascending: false }).limit(60), 30_000);

/** O segredo de assinatura não vem na lista (só pelo botão "Ver segredo"). */
export const useWebhooks = () =>
  useWsQuery<TgWebhook[]>("outgoing_webhooks", (ws) =>
    supabase.from("outgoing_webhooks").select("id,workspace_id,name,url,events,active,fail_count,last_status,last_at,created_at").eq("workspace_id", ws).order("created_at"), 30_000);

export const useWebhookDeliveries = () =>
  useWsQuery<TgWebhookDelivery[]>("tg-webhook-deliveries", (ws) =>
    supabase.from("webhook_deliveries").select("id,webhook_id,event,status,attempts,response_code,response_body,created_at").eq("workspace_id", ws).order("created_at", { ascending: false }).limit(50), 30_000);

export async function revealWebhookSecret(id: string) {
  const { data, error } = await supabase.rpc("tg_webhook_secret", { _id: id });
  if (error) throw error;
  if (!data) throw new Error("Só quem administra o espaço pode ver o segredo.");
  return data as string;
}

/** Página pública do link rastreado. */
export async function linkInfo(code: string) {
  const { data } = await supabase.rpc("tg_link_info", { _code: code });
  return data as { ok: boolean; meta: string | null; tiktok: string | null } | null;
}
export async function trackClick(code: string, params: Record<string, string>) {
  const { data } = await supabase.rpc("tg_track_click", { _code: code, _params: params });
  return data as { ok: boolean; url?: string } | null;
}

/** Página pública do bio link. */
export async function loadBio(slug: string) {
  const { data, error } = await supabase.rpc("bio_page", { _slug: slug });
  if (error) throw error;
  return data as { title: string; bio: string | null; avatar_url: string | null; theme: BioPage["theme"]; links: { i: number; label: string; url: string }[] } | null;
}
export function bioClick(slug: string, index: number) {
  // A consulta só sai quando alguém chama .then (o supabase-js é preguiçoso).
  supabase.rpc("bio_click", { _slug: slug, _index: index }).then(() => undefined, () => undefined);
}

export const WEBHOOK_EVENTS = [
  { value: "pagamento.aprovado", label: "Pagamento aprovado" },
  { value: "pix.gerado", label: "PIX gerado" },
  { value: "pix.expirado", label: "PIX expirado (não pago em 24 h)" },
  { value: "lead.novo", label: "Lead novo (deu /start)" },
  { value: "lead.bloqueou", label: "Lead bloqueou o robô" },
  { value: "assinatura.expirada", label: "Acesso venceu" },
];
