// Vendas pelo Telegram: listas do banco e ações do painel (que rodam no servidor, na função "telegram").
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase, supabaseUrl } from "@/integrations/supabase/client";
import type {
  OfferVipGroup, PaymentEvent, TgBot, TgGateway, TgOffer, TgPayment, TgSecretStatus, TgSubscription, VipGroup,
} from "@/integrations/supabase/types";
import { useCrmList } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";

export const useBots = () => useCrmList<TgBot>("bots", [], (q) => q.order("created_at"));
// O gateway "externo" é só o registro das vendas de robôs próprios (API): não aparece nas listas.
export const useGateways = () => useCrmList<TgGateway>("gateways", [], (q) => q.neq("provider", "externo").order("priority").order("created_at"));
export const useOffers = () => useCrmList<TgOffer>("offers", [], (q) => q.order("position").order("price"));
export const useVipGroups = () => useCrmList<VipGroup>("vip_groups", [], (q) => q.order("title"));
export const useOfferGroups = () => useCrmList<OfferVipGroup>("offer_vip_groups", [], (q) => q);
export const useActiveSubs = () =>
  useCrmList<TgSubscription>("subscriptions", ["ativas"], (q) => q.eq("status", "ativa").limit(5000));

/** Pagamentos dos últimos dias, com o nome de quem comprou. */
export function usePayments(days = 30) {
  const scope = useScope();
  return useQuery({
    queryKey: ["crm", "payments", scope.wsId, days],
    enabled: scope.ready,
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86400_000).toISOString();
      const { data, error } = await supabase.from("payments").select("id,workspace_id,bot_id,lead_id,offer_id,gateway_id,external_id,amount,fee,status,kind,paid_at,created_at,bot_leads(first_name,last_name,username)")
        .eq("workspace_id", scope.wsId).eq("is_test", false).gte("created_at", since).order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      return (data ?? []) as unknown as TgPayment[];
    },
  });
}

export const usePaymentEvents = () =>
  useCrmList<PaymentEvent>("payment_events", [], (q) => q.order("created_at", { ascending: false }).limit(30));

/** Só diz se cada chave está salva (nunca mostra a chave). */
export function useSecretStatus() {
  const scope = useScope();
  return useQuery({
    queryKey: ["crm", "tg-secrets", scope.wsId],
    enabled: scope.ready,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tg_secret_status", { _ws: scope.wsId });
      if (error) throw error;
      return (data ?? { bots: {}, gateways: {} }) as TgSecretStatus;
    },
  });
}

export type BotMode = "ativo" | "registro" | "externo";
export type AdminBody =
  | { action: "save_bot_token"; bot_id: string; token: string }
  | { action: "create_bot"; workspace_id: string; business_id?: string | null; token: string; name?: string; mode: "ativo" | "registro"; default_flow_id?: string | null; gateway_id?: string | null }
  | { action: "reset_webhook" | "bot_status" | "refresh_groups" | "delete_bot"; bot_id: string }
  | { action: "save_gateway_keys"; gateway_id: string; api_key?: string; hmac?: string; client_id?: string; client_secret?: string }
  | { action: "save_tracking_keys"; profile_id: string; meta_token?: string; tiktok_token?: string; utmify_token?: string }
  | { action: "test_webhook"; webhook_id: string }
  | { action: "cache_media" | "cache_status" | "set_commands"; flow_id: string }
  | { action: "set_mode"; bot_id: string; mode: "ativo" | "registro" }
  | { action: "test_gateway"; gateway_id: string }
  | { action: "send_message"; lead_id: string; text: string }
  | { action: "set_test_lead"; lead_id: string; on: boolean }
  | { action: "run_block"; flow_id: string; node_id: string }
  | { action: "test_charge"; bot_id: string; amount: number };

/** Endereço de aviso (webhook) do gateway no servidor. */
export const gatewayWebhookUrl = (id: string) => `${supabaseUrl}/functions/v1/telegram/pay/${id}`;

/** Endereço para onde o robô próprio manda os dados. */
export const ingestUrl = `${supabaseUrl}/functions/v1/bot-api/ingest`;

export type BotApiBody =
  | { action: "create_external"; workspace_id: string; business_id?: string | null; name: string; username?: string }
  | { action: "set_external" | "api_key" | "revoke_api_key"; bot_id: string };

/** Robô próprio (feito fora do Superflow): cadastro e chave de integração. */
export const botApi = <T = Record<string, unknown>>(body: BotApiBody) => callFn<T>("bot-api/admin", body as Record<string, unknown>);

/** Chama a parte do servidor que fala com o Telegram e com o gateway (as chaves ficam lá). */
export const tgAdmin = <T = Record<string, unknown>>(body: AdminBody) => callFn<T>("telegram/admin", body as Record<string, unknown>);

async function callFn<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) {
    // A função devolve { error: "mensagem" } com status 400: mostra a mensagem dela.
    const ctx = (error as { context?: Response }).context;
    const msg = ctx ? await ctx.json().then((j: { error?: string }) => j.error).catch(() => null) : null;
    throw new Error(msg ?? error.message);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

export function useTgAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: AdminBody) => tgAdmin(b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["crm"] }),
    onError: (e: Error) => toast.error(e.message),
  });
}

/** Grava quais grupos/canais uma oferta libera (troca a lista inteira). */
export async function saveOfferGroups(wsId: string, offerId: string, groupIds: string[]) {
  const { error: delErr } = await supabase.from("offer_vip_groups").delete().eq("offer_id", offerId);
  if (delErr) throw delErr;
  if (!groupIds.length) return;
  const { error } = await supabase.from("offer_vip_groups").insert(groupIds.map((g) => ({ offer_id: offerId, vip_group_id: g, workspace_id: wsId })));
  if (error) throw error;
}

export const brl = (n: number) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const accessLabel = (d: number | null) => (d == null ? "Vitalício" : d === 1 ? "1 dia" : `${d} dias`);
