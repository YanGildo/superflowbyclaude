// Telegram › salvar plano/produto de um fluxo (usado no quadro, sem sair da tela).
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCrmMutations } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";
import { saveOfferGroups } from "@/hooks/useTelegram";
import type { TgFlow, TgOffer } from "@/integrations/supabase/types";

type OfferInput = { row: Record<string, unknown>; groups: string[] };

export function useSaveOffer(flow: TgFlow) {
  const m = useCrmMutations("offers");
  const scope = useScope();
  const qc = useQueryClient();
  const save = async (editing: TgOffer | null, { row, groups }: OfferInput) => {
    const id = await m.save.mutateAsync(editing ? { id: editing.id, ...row } : { ...row, business_id: flow.business_id ?? scope.businessIdForNew });
    await saveOfferGroups(scope.wsId as string, id, groups).catch((e: Error) => toast.error(`Grupos não salvos: ${e.message}`));
    await qc.invalidateQueries({ queryKey: ["crm", "offer_vip_groups"] });
    return id;
  };
  return { save, pending: m.save.isPending };
}
