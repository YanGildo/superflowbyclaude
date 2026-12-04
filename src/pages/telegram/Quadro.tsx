import { Link, useSearchParams } from "react-router-dom";
import { Plus, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCrmMutations } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";
import { useFlows } from "@/hooks/useTgPanel";
import { BoardEditor } from "@/components/telegram/board/BoardEditor";

/** Quadro dos fluxos do Telegram: abas com os fluxos em cima, quadro aberto embaixo. */
export default function Quadro() {
  const scope = useScope();
  const flows = useFlows().data ?? [];
  const [params, setParams] = useSearchParams();
  const m = useCrmMutations("bot_flows");
  const open = flows.find((f) => f.id === params.get("f")) ?? flows[0];
  const create = async () => {
    const id = await m.save.mutateAsync({ values: { name: `Fluxo ${flows.length + 1}`, settings: { engine: "quadro" } } });
    if (id) setParams({ f: String(id) });
  };
  return (
    <div className="-m-4 flex h-[calc(100vh-3.5rem)] flex-col md:-m-6">
      <div className="flex items-center gap-1 overflow-x-auto border-b bg-background px-3 pt-2" role="tablist" aria-label="Fluxos">
        {flows.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={open?.id === f.id} onClick={() => setParams({ f: f.id })}
            className={cn("flex shrink-0 items-center gap-1.5 rounded-t-md border border-b-0 px-3 py-1.5 text-sm", open?.id === f.id ? "bg-card font-semibold" : "bg-muted/40 text-muted-foreground hover:bg-muted")}>
            <Workflow className="size-3.5" />{f.name}
            {(f.settings as { engine?: string })?.engine === "quadro" && <span className="size-1.5 rounded-full bg-success" title="Robô seguindo o quadro" />}
          </button>
        ))}
        <Button size="sm" variant="ghost" className="shrink-0" onClick={create}><Plus className="size-4" />Novo fluxo</Button>
        {open && <Link to={`/telegram/fluxos?f=${open.id}&tab=planos`} className="ml-auto shrink-0 pb-1 text-xs text-primary hover:underline">Planos, gateways e ajustes deste fluxo →</Link>}
      </div>
      <div className="min-h-0 flex-1">
        {open ? <BoardEditor flow={open} wsId={scope.wsId as string} /> : <p className="p-6 text-sm text-muted-foreground">Crie seu primeiro fluxo no botão acima.</p>}
      </div>
    </div>
  );
}
