// Telegram › salvar plano/produto de um fluxo (usado no quadro, sem sair da tela).
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCrmMutations } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";
import { saveOfferGroups } from "@/hooks/useTelegram";
import { supabase } from "@/integrations/supabase/client";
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

/**
 * Cópia independente de um plano (mesmo nome, preço, etiqueta, entrega e grupos) no fluxo indicado.
 * Usada ao copiar/duplicar um botão de plano no Quadro: editar a cópia não mexe no original.
 */
export function useCloneOffers(flowId: string) {
  const qc = useQueryClient();
  return async (ids: string[]): Promise<Map<string, string>> => {
    const out = new Map<string, string>();
    const uniq = [...new Set(ids)].filter(Boolean);
    if (!uniq.length) return out;
    const { data: rows, error } = await supabase.from("offers").select("*").in("id", uniq);
    if (error) throw error;
    const { data: links } = await supabase.from("offer_vip_groups").select("offer_id,vip_group_id,workspace_id").in("offer_id", uniq);
    for (const o of (rows ?? []) as (TgOffer & Record<string, unknown>)[]) {
      const { id, created_at: _c, updated_at: _u, ...rest } = o;
      const { data: fresh, error: e2 } = await supabase.from("offers").insert({ ...rest, flow_id: flowId, position: Number(o.position ?? 0) + 1 }).select("id").single();
      if (e2) throw e2;
      out.set(id, fresh.id as string);
      const mine = (links ?? []).filter((l) => l.offer_id === id).map((l) => ({ ...l, offer_id: fresh.id as string }));
      if (mine.length) await supabase.from("offer_vip_groups").insert(mine);
    }
    await qc.invalidateQueries({ queryKey: ["crm"] });
    return out;
  };
}
