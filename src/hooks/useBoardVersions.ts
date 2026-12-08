// Telegram › Quadro: histórico de versões (cada "Salvar" guarda uma cópia) e abrir uma versão como fluxo novo.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useScope } from "@/hooks/useScope";
import type { TgBoard } from "@/lib/tgBoard";
import { offersIn, remapOffers } from "@/lib/tgBoardItems";

export type BoardVersion = { id: string; created_at: string; note: string | null; blocks: number };

const T = "tg_board_versions" as never;

export function useBoardVersions(flowId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["crm", "tg_board_versions", flowId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from(T).select("id,created_at,note,blocks").eq("flow_id", flowId).order("created_at", { ascending: false }).limit(60);
      if (error) throw error;
      return (data ?? []) as unknown as BoardVersion[];
    },
  });
}

/** Guarda uma versão do quadro (chamado a cada "Salvar"). */
export function useSaveVersion() {
  const scope = useScope();
  const qc = useQueryClient();
  return async (flowId: string, board: TgBoard, note?: string) => {
    await supabase.from(T).insert({ workspace_id: scope.wsId, flow_id: flowId, board, note: note?.slice(0, 120) || null, blocks: board.nodes.length } as never);
    await qc.invalidateQueries({ queryKey: ["crm", "tg_board_versions", flowId] });
  };
}

export async function versionBoard(id: string): Promise<TgBoard | null> {
  const { data, error } = await supabase.from(T).select("board").eq("id", id).maybeSingle();
  if (error) throw error;
  return ((data as { board?: TgBoard } | null)?.board) ?? null;
}

/** Cria um fluxo novo com este quadro. Os planos viram cópias próprias do fluxo novo (editar um não mexe no outro). */
export function useBoardAsNewFlow() {
  const scope = useScope();
  const qc = useQueryClient();
  return async (board: TgBoard, name: string) => {
    const { data: f, error } = await supabase.from("bot_flows").insert({ workspace_id: scope.wsId, name: name.slice(0, 60), settings: {} } as never).select("id").single();
    if (error) throw error;
    const flowId = (f as { id: string }).id;
    const map = await cloneOffersTo(flowId, board.nodes.flatMap((n) => offersIn(n.data)));
    const fresh: TgBoard = {
      nodes: board.nodes.map((n) => ({ ...n, data: remapOffers(n.data, map) })),
      edges: board.edges.map((e) => ({ ...e, sourceHandle: map.get(e.sourceHandle ?? "") ?? e.sourceHandle })),
    };
    await supabase.from("bot_flows").update({ settings: { board: fresh } } as never).eq("id", flowId);
    await qc.invalidateQueries({ queryKey: ["crm"] });
    return flowId;
  };
}

/** Mesmo que useCloneOffers, mas para um fluxo que acabou de ser criado (sem hook). */
async function cloneOffersTo(flowId: string, ids: string[]) {
  const out = new Map<string, string>();
  const uniq = [...new Set(ids)].filter(Boolean);
  if (!uniq.length) return out;
  const { data: rows } = await supabase.from("offers").select("*").in("id", uniq);
  const { data: links } = await supabase.from("offer_vip_groups").select("offer_id,vip_group_id,workspace_id").in("offer_id", uniq);
  for (const o of (rows ?? []) as Record<string, unknown>[]) {
    const { id, created_at: _c, updated_at: _u, ...rest } = o;
    const { data: fresh, error } = await supabase.from("offers").insert({ ...rest, flow_id: flowId } as never).select("id").single();
    if (error) throw error;
    const nid = (fresh as { id: string }).id;
    out.set(String(id), nid);
    const mine = (links ?? []).filter((l) => l.offer_id === id).map((l) => ({ ...l, offer_id: nid }));
    if (mine.length) await supabase.from("offer_vip_groups").insert(mine);
  }
  return out;
}
