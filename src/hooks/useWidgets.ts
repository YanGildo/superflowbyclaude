// Widgets do iPhone: token pessoal do espaço atual + o mesmo resumo que o Scriptable recebe.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { WidgetData } from "@/integrations/supabase/types";

const KEY = ["widgets"];

export function useWidgets(wsId: string) {
  const qc = useQueryClient();
  const token = useQuery({
    queryKey: [...KEY, "token", wsId],
    enabled: Boolean(wsId),
    queryFn: async () => {
      const { data, error } = await supabase.from("widget_tokens").select("token").eq("workspace_id", wsId).maybeSingle();
      if (error) throw error;
      return (data?.token as string | undefined) ?? null;
    },
  });
  const data = useQuery({
    queryKey: [...KEY, "data", token.data],
    enabled: Boolean(token.data),
    queryFn: async () => {
      const { data: d, error } = await supabase.rpc("widget_data", { _token: token.data });
      if (error) throw error;
      return d as WidgetData;
    },
  });
  /** Gera (ou troca) o token. Trocar invalida os scripts já instalados no celular. */
  const generate = useMutation({
    mutationFn: async () => {
      const del = await supabase.from("widget_tokens").delete().eq("workspace_id", wsId);
      if (del.error) throw del.error;
      const { error } = await supabase.from("widget_tokens").insert({ workspace_id: wsId });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
    onError: (e: Error) => toast.error(e.message),
  });
  return { token, data, generate };
}
