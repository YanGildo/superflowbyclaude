// Canal de cache: quantas mídias do fluxo já estão lá e importar o que falta (em lotes, até acabar).
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { tgAdmin } from "@/hooks/useTelegram";

export type CacheResult = { enviadas: number; ja_estavam: number; falhas: string[]; sem_permissao: string[]; total: number; faltam: number; robos: number };

export function useCacheStatus(flowId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["tg-cache", flowId],
    enabled,
    queryFn: () => tgAdmin<CacheResult>({ action: "cache_status", flow_id: flowId }),
    staleTime: 30_000,
  });
}

/** Importa tudo que falta: chama o servidor em lotes de 12 até não faltar nada (ou parar de andar). */
export function useImportCache(flowId: string) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const run = async () => {
    setBusy(true); setDone(0); setErrors([]);
    try {
      for (let i = 0; i < 40; i++) {
        const r = await tgAdmin<CacheResult>({ action: "cache_media", flow_id: flowId });
        setDone((d) => d + r.enviadas);
        if (r.falhas.length) setErrors((e) => [...new Set([...e, ...r.falhas])]);
        qc.setQueryData(["tg-cache", flowId], r);
        if (!r.faltam || !r.enviadas) break;
      }
    } finally {
      setBusy(false);
      await qc.invalidateQueries({ queryKey: ["tg-cache", flowId] });
    }
  };
  return { run, busy, done, errors };
}
