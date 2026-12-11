import { ChevronUp, Lock, Maximize, Menu, Minimize, Plus, SlidersHorizontal, Check, FileInput, History, LayoutGrid, LayoutTemplate, Loader2, Moon, Redo2, Rocket, Save, Sun, Undo2 } from "lucide-react";
import { useMergeFlowSettings } from "@/hooks/useFlowSettings";
import { useState, type ReactNode } from "react";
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

/** Salvar: em destaque quando há alteração; Ctrl+S também salva. */
function SaveButton({ status, onSave }: { status: string; onSave: () => void }) {
  if (status === "salvo") return <span className="flex items-center gap-1 text-xs text-muted-foreground"><Check className="size-3.5" />Tudo salvo</span>;
  return (
    <span className="flex items-center gap-2">
      <span className="flex items-center gap-1 text-xs text-warning"><span className="size-1.5 rounded-full bg-warning" />Alterações não salvas</span>
      <Button size="sm" onClick={onSave} disabled={status === "salvando"} title="Salvar (Ctrl+S)">{status === "salvando" ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}Salvar</Button>
    </span>
  );
}

/** Proteger o fluxo todo: ninguém encaminha, salva ou copia o que o robô manda (menos o código do PIX). */
function ProtectAll({ flow }: { flow: TgFlow }) {
  const on = !!flow.settings?.protect_all;
  const m = useMergeFlowSettings(flow.id, on ? "Proteção desligada para o fluxo todo." : "Proteção ligada para o fluxo todo.");
  return (
    <label className="flex items-center gap-2 text-sm" title="Vale para todas as mensagens e mídias do quadro. O código do PIX continua copiável.">
      <Switch checked={on} disabled={m.isPending} onCheckedChange={(v) => m.mutate({ protect_all: v })} aria-label="Proteger o conteúdo do fluxo todo" />
      <Lock className="size-4" />Proteger tudo
    </label>
  );
}

type ToolbarP = {
  flow: TgFlow; onOrganize: () => void; status: string; setEngine: (on: boolean) => void; statsUi: StatsUi; history: HistoryUi;
  theme: BoardTheme; setTheme: (t: BoardTheme) => void; onTemplate: () => void; onImport: () => void; onSave: () => void; onVersions: () => void; onMenu: () => void;
  mobile: boolean; fullscreen: boolean; onFullscreen: () => void; onBlocks: () => void;
};

const OPEN_KEY = "superflow.quadro.barra";
const readOpen = () => { try { return localStorage.getItem(OPEN_KEY); } catch { return null; } };

/** Barra do quadro: a linha curta fica sempre (abrir/fechar, desfazer, salvar, blocos, tela cheia); o resto se recolhe. */
export function BoardToolbar(p: ToolbarP) {
  const [open, setOpenState] = useState(() => (readOpen() ?? (window.innerWidth < 768 ? "0" : "1")) === "1");
  const setOpen = (v: boolean) => { setOpenState(v); try { localStorage.setItem(OPEN_KEY, v ? "1" : "0"); } catch { /* sem armazenamento */ } };
  const on = (p.flow.settings as { engine?: string })?.engine === "quadro";
  return (
    <div className="border-b bg-card">
      <div className="flex items-center gap-1 px-2 py-1.5 md:px-4">
        <Button size="icon" variant="ghost" className="size-8" aria-expanded={open} aria-label={open ? "Recolher barra" : "Mostrar opções do quadro"} title={open ? "Recolher" : "Mais opções"} onClick={() => setOpen(!open)}>
          {open ? <ChevronUp className="size-4" /> : <SlidersHorizontal className="size-4" />}
        </Button>
        <span className={`size-2 shrink-0 rounded-full ${on ? "bg-success" : "bg-muted-foreground/40"}`} title={on ? "O robô segue este quadro" : "Robô usando o formulário"} />
        {p.mobile && <Button size="sm" variant="outline" className="h-8" onClick={p.onBlocks}><Plus className="size-4" />Bloco</Button>}
        <div className="ml-auto flex items-center gap-1">
          <Button size="icon" variant="ghost" className="size-8" aria-label="Desfazer (Ctrl+Z)" title="Desfazer (Ctrl+Z)" disabled={!p.history.canUndo} onClick={p.history.undo}><Undo2 className="size-4" /></Button>
          <Button size="icon" variant="ghost" className="size-8" aria-label="Refazer (Ctrl+Y)" title="Refazer (Ctrl+Y)" disabled={!p.history.canRedo} onClick={p.history.redo}><Redo2 className="size-4" /></Button>
          <SaveButton status={p.status} onSave={p.onSave} />
          <Button size="icon" variant="ghost" className="size-8" aria-label={p.fullscreen ? "Sair da tela cheia" : "Tela cheia"} title={p.fullscreen ? "Sair da tela cheia" : "Tela cheia (no celular, vire de lado)"} onClick={p.onFullscreen}>
            {p.fullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
          </Button>
        </div>
      </div>
      {open && <ToolbarMore {...p} on={on} />}
    </div>
  );
}

function ToolbarMore({ flow, onOrganize, setEngine, statsUi, theme, setTheme, onTemplate, onImport, onVersions, onMenu, on }: ToolbarP & { on: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t px-2 py-2 md:px-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <Switch checked={on} onCheckedChange={setEngine} aria-label="Usar o quadro no robô" />
        {on ? <span className="flex items-center gap-1 text-success"><Rocket className="size-4" />O robô segue este quadro</span> : "Robô usando o fluxo de formulário"}
      </label>
      <ProtectAll flow={flow} />
      <StatsControls {...statsUi} />
      <div className="flex flex-wrap items-center gap-2 md:ml-auto">
        <Button size="sm" variant="ghost" onClick={onOrganize} title="Organiza os blocos. Cada clique troca o jeito: colunas, linhas por tipo, de cima para baixo"><LayoutGrid className="size-4" />Organizar</Button>
        <Button size="icon" variant="ghost" className="size-8" aria-label={theme === "escuro" ? "Quadro claro" : "Quadro escuro"} title={theme === "escuro" ? "Quadro claro" : "Quadro escuro"}
          onClick={() => setTheme(theme === "escuro" ? "claro" : "escuro")}>{theme === "escuro" ? <Sun className="size-4" /> : <Moon className="size-4" />}</Button>
        <Button size="sm" variant="ghost" onClick={onMenu} title="Menu de comandos do robô (☰ no Telegram)"><Menu className="size-4" />Menu</Button>
        <Button size="sm" variant="ghost" onClick={onVersions} title="Histórico de versões"><History className="size-4" />Versões</Button>
        <ConfirmButton icon={<FileInput className="size-4" />} label="Montar do formulário" question="Troca o quadro pelo que está preenchido nas abas do fluxo. Continuar?" onYes={onImport} />
        <ConfirmButton icon={<LayoutTemplate className="size-4" />} label="Modelo pronto" question="Troca o quadro atual pelo modelo. Continuar?" onYes={onTemplate} />
      </div>
    </div>
  );
}
