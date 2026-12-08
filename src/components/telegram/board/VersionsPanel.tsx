import { useState } from "react";
import { CopyPlus, History, Loader2, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useBoardAsNewFlow, useBoardVersions, versionBoard } from "@/hooks/useBoardVersions";
import type { TgFlow } from "@/integrations/supabase/types";
import type { TgBoard } from "@/lib/tgBoard";

const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Histórico do quadro: cada "Salvar" vira uma versão. Dá para voltar a uma versão ou abrir uma cópia dela como fluxo novo (nova aba). */
export function VersionsPanel({ flow, onRestore, onOpenFlow, onClose }: { flow: TgFlow; onRestore: (b: TgBoard) => void; onOpenFlow: (id: string) => void; onClose: () => void }) {
  const list = useBoardVersions(flow.id, true);
  const asNew = useBoardAsNewFlow();
  const [busy, setBusy] = useState<string | null>(null);
  const run = (id: string, fn: (b: TgBoard) => Promise<void> | void) => async () => {
    setBusy(id);
    try { const b = await versionBoard(id); if (b) await fn(b); } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };
  return (
    <aside className="flex w-80 shrink-0 flex-col border-l bg-card" aria-label="Versões do quadro">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <History className="size-4 text-primary" /><p className="flex-1 text-sm font-semibold">Versões salvas</p>
        <Button size="icon" variant="ghost" className="size-7" aria-label="Fechar" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <p className="px-3 py-2 text-xs text-muted-foreground">Cada vez que você salva, fica uma versão aqui (as 60 últimas). &quot;Voltar a esta&quot; carrega no quadro sem salvar: confira e clique em Salvar. &quot;Abrir como fluxo novo&quot; cria uma aba com a cópia, com planos próprios.</p>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
        {list.isLoading && <p className="text-xs text-muted-foreground">Carregando…</p>}
        {!list.isLoading && !list.data?.length && <p className="text-xs text-muted-foreground">Nenhuma versão ainda. Ela aparece quando você clicar em Salvar.</p>}
        {(list.data ?? []).map((v, i) => (
          <div key={v.id} className="rounded-md border p-2">
            <p className="text-sm font-medium">{when(v.created_at)}{i === 0 && <span className="ml-1.5 rounded bg-success/15 px-1 text-[10px] text-success">atual</span>}</p>
            <p className="text-xs text-muted-foreground">{v.note || "Salvo"} · {v.blocks} blocos</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <Button size="sm" variant="outline" className="h-7 text-xs" disabled={!!busy} onClick={run(v.id, onRestore)}>
                {busy === v.id ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}Voltar a esta
              </Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={!!busy} onClick={run(v.id, async (b) => { onOpenFlow(await asNew(b, `${flow.name} (cópia ${when(v.created_at)})`)); })}>
                <CopyPlus className="size-3.5" />Abrir como fluxo novo
              </Button>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
