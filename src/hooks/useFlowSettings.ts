// Muda só algumas chaves da configuração do fluxo (o quadro e o resto ficam como estão).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { TgFlowSettings } from "@/integrations/supabase/types";

export function useMergeFlowSettings(flowId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<TgFlowSettings>) => {
      const clean = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? null : v]));
      const { error } = await supabase.rpc("tg_flow_merge_settings" as never, { _flow: flowId, _patch: clean } as never);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Textos do PIX salvos."); qc.invalidateQueries({ queryKey: ["crm"] }); },
    onError: () => toast.error("Não deu para salvar os textos do PIX. Tente de novo."),
  });
}

/** Quadro como está salvo agora no servidor (para não salvar por cima de mudança feita em outra aba). */
export async function fetchSavedBoard(flowId: string): Promise<unknown> {
  const { data, error } = await supabase.from("bot_flows").select("settings").eq("id", flowId).maybeSingle();
  if (error) throw error;
  return ((data as { settings?: { board?: unknown } } | null)?.settings?.board) ?? null;
}

/** JSON com as chaves em ordem (o banco reordena as chaves; assim dá para comparar). */
export const canonJson = (v: unknown) =>
  JSON.stringify(v, (_k, x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, (x as Record<string, unknown>)[k]])) : x));
