// Segundo cérebro: o robô pessoal do dono (linha em brain_bots) e as ações da função "cerebro" no Supabase.
// O token do bot nunca passa por aqui depois de salvo: vai direto para o cofre do banco.
import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { BrainBot } from "@/integrations/supabase/types";

const KEY = ["cerebro"];

/** O robô do dono (o banco só devolve a linha da própria pessoa). null = ainda não configurou. */
export function useBrainBot() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from("brain_bots")
        .select("id,user_id,workspace_id,business_id,username,telegram_bot_id,token_secret_id,tg_user_id,chat_id,link_expires_at,summary_on,summary_hour,last_summary_on,webhook_set_at,last_error")
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data as BrainBot | null) ?? null;
    },
  });
}

/** Negócios do espaço privado do robô (para onde vão as tarefas e os gastos). */
export function useBrainBusinesses(workspaceId: string | null | undefined) {
  return useQuery({
    queryKey: [...KEY, "negocios", workspaceId],
    enabled: !!workspaceId,
    queryFn: async () => {
      const { data, error } = await supabase.from("businesses").select("id,name").eq("workspace_id", workspaceId as string)
        .is("archived_at", null).order("position");
      if (error) throw new Error(error.message);
      return (data ?? []) as { id: string; name: string }[];
    },
  });
}

export type BrainStatus = { ok: boolean; reason?: string; pending?: number; last_error?: string | null };

type Body =
  | { action: "save_token"; token: string }
  | { action: "link" }
  | { action: "status" }
  | { action: "test_summary" }
  | { action: "reset_webhook" };

/** Chama /cerebro/admin (só a pessoa logada, sobre o próprio robô). Mostra a mensagem de erro da função. */
export async function brainAdmin<T = Record<string, unknown>>(body: Body): Promise<T> {
  const { data, error } = await supabase.functions.invoke("cerebro/admin", { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const msg = ctx ? await ctx.json().then((j: { error?: string }) => j.error).catch(() => null) : null;
    throw new Error(msg ?? error.message);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

export async function saveBrainSettings(v: { summary_on: boolean; summary_hour: number; business_id: string | null }) {
  const { error } = await supabase.rpc("brain_settings", { _summary_on: v.summary_on, _summary_hour: v.summary_hour, _business: v.business_id });
  if (error) throw new Error(error.message);
}

export async function unlinkBrain() {
  const { error } = await supabase.rpc("brain_unlink");
  if (error) throw new Error(error.message);
}

export function useRefreshBrain() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: KEY }), [qc]);
}
