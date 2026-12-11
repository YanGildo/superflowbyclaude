// Segundo cérebro: o robô de Telegram só seu (anotações, tarefas, lembretes, gastos, agenda e resumo diário).
// O token vai direto para o servidor (cofre) e nunca volta para a tela.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { BrainBot } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/auth";

const KEY = ["brain-bot"];
const COLS = "id,user_id,workspace_id,business_id,username,telegram_bot_id,token_secret_id,tg_user_id,chat_id,link_expires_at,summary_on,summary_hour,last_summary_on,webhook_set_at,last_error,ai_key_secret_id,ai_on,ai_cap_brl,ai_month,ai_cost_brl,ai_calls";

export type BrainAdminBody =
  | { action: "save_token"; token: string }
  | { action: "save_ai_key"; key: string }
  | { action: "link" | "status" | "test_summary" | "reset_webhook" };

/** Chama a função "cerebro" (fala com o Telegram; o token fica lá). */
export async function brainAdmin<T = Record<string, unknown>>(body: BrainAdminBody): Promise<T> {
  const { data, error } = await supabase.functions.invoke("cerebro/admin", { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const msg = ctx ? await ctx.json().then((j: { error?: string }) => j.error).catch(() => null) : null;
    throw new Error(msg ?? error.message);
  }
  return data as T;
}

export function useBrain() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const bot = useQuery({
    queryKey: [...KEY, user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("brain_bots").select(COLS).maybeSingle();
      if (error) throw error;
      return (data as BrainBot | null) ?? null;
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });
  const fail = (e: Error) => toast.error(e.message);

  const setup = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("brain_setup");
      if (error) throw error;
    },
    onSuccess: refresh, onError: fail,
  });
  const settings = useMutation({
    mutationFn: async (v: { summary_on: boolean; summary_hour: number; business_id: string | null }) => {
      const { error } = await supabase.rpc("brain_settings", { _summary_on: v.summary_on, _summary_hour: v.summary_hour, _business: v.business_id });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Salvo"); void refresh(); }, onError: fail,
  });
  const unlink = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("brain_unlink");
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Conta do Telegram desligada"); void refresh(); }, onError: fail,
  });
  const aiSettings = useMutation({
    mutationFn: async (v: { on: boolean; cap: number }) => {
      const { error } = await supabase.rpc("brain_ai_settings", { _on: v.on, _cap: v.cap });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Salvo"); void refresh(); }, onError: fail,
  });
  return { bot, setup, settings, aiSettings, unlink, refresh };
}
