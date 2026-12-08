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
