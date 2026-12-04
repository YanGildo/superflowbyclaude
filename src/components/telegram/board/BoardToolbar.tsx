import { useState, type ReactNode } from "react";
import { Check, FileInput, LayoutGrid, LayoutTemplate, Loader2, Moon, Redo2, Rocket, Sun, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { TgBlockStats } from "@/hooks/useTgBoard";
import type { TgFlow } from "@/integrations/supabase/types";
import type { BoardTheme } from "@/lib/tgBoardTheme";
import { StatsControls } from "./BoardStats";

export type StatsUi = { on: boolean; setOn: (v: boolean) => void; days: number | null; setDays: (d: number | null) => void; stats?: Record<string, TgBlockStats> };
export type HistoryUi = { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };

/** Botão que pede confirmação ali mesmo antes de trocar o quadro. */
function ConfirmButton({ icon, label, question, onYes }: { icon: ReactNode; label: string; question: string; onYes: () => void }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <Button size="sm" variant="outline" onClick={() => setAsk(true)}>{icon}{label}</Button>;
  return (
    <span className="flex items-center gap-2 rounded-md border border-warning/50 bg-warning/10 px-2 py-1 text-xs">
      {question}
      <Button size="sm" variant="ghost" onClick={() => setAsk(false)}>Não</Button>
      <Button size="sm" onClick={() => { setAsk(false); onYes(); }}>Sim</Button>
    </span>
  );
}

export function BoardToolbar({ flow, onOrganize, status, setEngine, statsUi, history, theme, setTheme, onTemplate, onImport }: {
  flow: TgFlow; onOrganize: () => void; status: string; setEngine: (on: boolean) => void; statsUi: StatsUi; history: HistoryUi;
  theme: BoardTheme; setTheme: (t: BoardTheme) => void; onTemplate: () => void; onImport: () => void;
}) {
  const on = (flow.settings as { engine?: string })?.engine === "quadro";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-card px-4 py-2">
      <label className="flex items-center gap-2 text-sm font-medium">
        <Switch checked={on} onCheckedChange={setEngine} aria-label="Usar o quadro no robô" />
        {on ? <span className="flex items-center gap-1 text-success"><Rocket className="size-4" />O robô segue este quadro</span> : "Robô usando o fluxo de formulário"}
      </label>
      <StatsControls {...statsUi} />
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <Button size="icon" variant="ghost" className="size-8" aria-label="Desfazer (Ctrl+Z)" title="Desfazer (Ctrl+Z)" disabled={!history.canUndo} onClick={history.undo}><Undo2 className="size-4" /></Button>
        <Button size="icon" variant="ghost" className="size-8" aria-label="Refazer (Ctrl+Y)" title="Refazer (Ctrl+Y)" disabled={!history.canRedo} onClick={history.redo}><Redo2 className="size-4" /></Button>
        <Button size="sm" variant="ghost" onClick={onOrganize} title="Organiza os blocos em colunas seguindo as setas"><LayoutGrid className="size-4" />Organizar</Button>
        <Button size="icon" variant="ghost" className="size-8" aria-label={theme === "escuro" ? "Quadro claro" : "Quadro escuro"} title={theme === "escuro" ? "Quadro claro" : "Quadro escuro"}
          onClick={() => setTheme(theme === "escuro" ? "claro" : "escuro")}>{theme === "escuro" ? <Sun className="size-4" /> : <Moon className="size-4" />}</Button>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">{status === "salvando" ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}{status === "salvando" ? "Salvando…" : "Tudo salvo"}</span>
        <ConfirmButton icon={<FileInput className="size-4" />} label="Montar do formulário" question="Troca o quadro pelo que está preenchido nas abas do fluxo. Continuar?" onYes={onImport} />
        <ConfirmButton icon={<LayoutTemplate className="size-4" />} label="Modelo pronto" question="Troca o quadro atual pelo modelo. Continuar?" onYes={onTemplate} />
      </div>
    </div>
  );
}
