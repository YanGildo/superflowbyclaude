import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Pencil, Plus, Workflow, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCrmMutations } from "@/hooks/useCrm";
import { useScope } from "@/hooks/useScope";
import { useFlows } from "@/hooks/useTgPanel";
import type { TgFlow } from "@/integrations/supabase/types";
import { clearBoardDraft } from "@/lib/boardDraft";
import { BoardEditor } from "@/components/telegram/board/BoardEditor";

const TABS_KEY = (ws: string) => `superflow.quadro.abas.${ws}`;
/** null = nunca abriu o Quadro neste navegador (abre o primeiro fluxo). */
const readTabs = (ws: string): string[] | null => { try { return JSON.parse(localStorage.getItem(TABS_KEY(ws)) ?? "null") as string[] | null; } catch { return null; } };
const writeTabs = (ws: string, ids: string[]) => { try { localStorage.setItem(TABS_KEY(ws), JSON.stringify(ids)); } catch { /* sem armazenamento */ } };

type TabProps = { f: TgFlow; active: boolean; dirty: boolean; onOpen: () => void; onRename: (name: string) => void; onClose: () => void; onDrop: (fromId: string) => void };

/** Aba de um fluxo: clique abre; dois cliques renomeia; X fecha (o fluxo continua salvo); arraste para mudar a ordem. */
function FlowTab({ f, active, dirty, onOpen, onRename, onClose, onDrop }: TabProps) {
  const [editing, setEditing] = useState(false);
  const [over, setOver] = useState(false);
  const done = (v: string) => { setEditing(false); if (v.trim() && v.trim() !== f.name) onRename(v.trim().slice(0, 60)); };
  if (editing) {
    return (
      <input autoFocus defaultValue={f.name} aria-label="Nome do fluxo" onBlur={(e) => done(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") done(e.currentTarget.value); if (e.key === "Escape") setEditing(false); }}
        className="h-8 w-48 shrink-0 rounded-t-md border border-b-0 bg-card px-2 text-sm font-semibold outline-none ring-2 ring-ring" />
    );
  }
  return (
    <div role="tab" aria-selected={active} tabIndex={0} draggable title="Dois cliques para renomear · arraste para mudar a ordem"
      onClick={onOpen} onKeyDown={(e) => e.key === "Enter" && onOpen()} onDoubleClick={() => setEditing(true)}
      onDragStart={(e) => e.dataTransfer.setData("text/sf-tab", f.id)} onDragOver={(e) => { if (e.dataTransfer.types.includes("text/sf-tab")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)} onDrop={(e) => { setOver(false); const id = e.dataTransfer.getData("text/sf-tab"); if (id && id !== f.id) onDrop(id); }}
      className={cn("group flex shrink-0 cursor-pointer items-center gap-1.5 rounded-t-md border border-b-0 px-3 py-1.5 text-sm", active ? "bg-card font-semibold" : "bg-muted/40 text-muted-foreground hover:bg-muted", over && "border-l-4 border-l-primary")}>
      <Workflow className="size-3.5" />{f.name}
      {dirty && <span className="size-1.5 rounded-full bg-warning" title="Alterações não salvas" />}
      {(f.settings as { engine?: string })?.engine === "quadro" && <span className="size-1.5 rounded-full bg-success" title="Robô seguindo o quadro" />}
      {active && <Pencil className="size-3 opacity-0 transition-opacity group-hover:opacity-60" aria-label="Renomear" onClick={(e) => { e.stopPropagation(); setEditing(true); }} />}
      <button type="button" aria-label={`Fechar ${f.name}`} title="Fechar aba (o fluxo continua salvo)" className="rounded p-0.5 opacity-50 hover:bg-accent hover:opacity-100" onClick={(e) => { e.stopPropagation(); onClose(); }}><X className="size-3" /></button>
    </div>
  );
}

/** "+": abre um fluxo que já existe (fechado) ou cria um novo. */
function AddTab({ closed, onOpen, onCreate }: { closed: TgFlow[]; onOpen: (id: string) => void; onCreate: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", out);
    return () => window.removeEventListener("mousedown", out);
  }, [open]);
  return (
    <div ref={box} className="relative shrink-0">
      <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen((v) => !v)}><Plus className="size-4" />Abrir</Button>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 w-72 rounded-md border bg-popover p-1 text-sm shadow-lg" role="menu">
          <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left font-medium hover:bg-accent" onClick={() => { setOpen(false); onCreate(); }}><Plus className="size-4" />Novo fluxo em branco</button>
          {closed.length > 0 && <p className="px-2 pb-1 pt-2 text-[11px] text-muted-foreground">Abrir um fluxo que já existe</p>}
          <div className="max-h-72 overflow-y-auto">
            {closed.map((f) => (
              <button key={f.id} type="button" role="menuitem" className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-accent" onClick={() => { setOpen(false); onOpen(f.id); }}>
                <Workflow className="size-3.5 shrink-0" /><span className="truncate">{f.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Aviso ali mesmo quando tenta trocar/fechar a aba com alteração não salva. */
function UnsavedBar({ name, onSave, onDiscard, onCancel }: { name: string; onSave: () => void; onDiscard: () => void; onCancel: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-warning/40 bg-warning/10 px-4 py-2 text-sm">
      <span className="flex-1">&quot;{name}&quot; tem alterações não salvas.</span>
      <Button size="sm" variant="ghost" onClick={onCancel}>Continuar editando</Button>
      <Button size="sm" variant="outline" onClick={onDiscard}>Descartar</Button>
      <Button size="sm" onClick={onSave}>Salvar e continuar</Button>
    </div>
  );
}

/** Abas abertas (ordem e quais estão abertas ficam guardadas neste navegador). */
function useOpenTabs(ws: string, flows: TgFlow[], current: string | null) {
  const [ids, setIds] = useState<string[] | null>(() => readTabs(ws));
  const valid = ids ? ids.filter((id) => flows.some((f) => f.id === id)) : flows.slice(0, 1).map((f) => f.id);
  const list = current && !valid.includes(current) && flows.some((f) => f.id === current) ? [...valid, current] : valid;
  useEffect(() => { if (flows.length) writeTabs(ws, list); }, [ws, list.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (next: string[]) => setIds(next);
  return {
    tabs: list.map((id) => flows.find((f) => f.id === id)).filter(Boolean) as TgFlow[],
    add: (id: string) => set(list.includes(id) ? list : [...list, id]),
    close: (id: string) => set(list.filter((x) => x !== id)),
    move: (from: string, before: string) => { const rest = list.filter((x) => x !== from); const i = rest.indexOf(before); rest.splice(i < 0 ? rest.length : i, 0, from); set(rest); },
  };
}

/** Quadro dos fluxos do Telegram: abas com os fluxos abertos em cima, quadro embaixo. Salva só quando você clica em Salvar. */
export default function Quadro() {
  const scope = useScope();
  const flows = useFlows().data ?? [];
  const [params, setParams] = useSearchParams();
  const m = useCrmMutations("bot_flows");
  const t = useOpenTabs(scope.wsId as string, flows, params.get("f"));
  const open = t.tabs.find((f) => f.id === params.get("f")) ?? t.tabs[0];
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<null | (() => void)>(null);
  const saver = useRef<(() => Promise<void>) | null>(null);
  const go = (id: string | null) => { setDirty(false); setParams(id ? { f: id } : {}); };
  /** Troca de aba: com alteração não salva, pergunta antes. */
  const guard = (action: () => void) => (dirty ? setPending(() => action) : action());
  const openFlow = (id: string) => guard(() => { t.add(id); go(id); });
  const closeTab = (id: string) => {
    const doClose = () => { t.close(id); if (open?.id === id) go(t.tabs.find((f) => f.id !== id)?.id ?? null); };
    if (open?.id === id) guard(doClose); else doClose();
  };
  const create = async () => {
    const id = await m.save.mutateAsync({ name: `Fluxo ${flows.length + 1}`, settings: { engine: "quadro" } });
    if (id) openFlow(String(id));
  };
  const closed = flows.filter((f) => !t.tabs.some((x) => x.id === f.id));
  return (
    <div className="-m-4 flex h-[calc(100dvh-3.5rem)] flex-col md:-m-6">
      <div className="flex items-center gap-1 border-b bg-background px-3 pt-2">
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto" role="tablist" aria-label="Fluxos abertos">
          {t.tabs.map((f) => (
            <FlowTab key={f.id} f={f} active={open?.id === f.id} dirty={open?.id === f.id && dirty} onOpen={() => open?.id !== f.id && openFlow(f.id)}
              onRename={(name) => m.patch.mutate({ id: f.id, values: { name } })} onClose={() => closeTab(f.id)} onDrop={(from) => t.move(from, f.id)} />
          ))}
        </div>
        <AddTab closed={closed} onOpen={openFlow} onCreate={() => guard(() => void create())} />
        {open && <Link to={`/telegram/fluxos?f=${open.id}&tab=planos`} className="ml-auto hidden shrink-0 pb-1 text-xs text-primary hover:underline sm:inline">Planos, gateways e ajustes deste fluxo →</Link>}
      </div>
      {pending && open && (
        <UnsavedBar name={open.name} onCancel={() => setPending(null)}
          onDiscard={() => { const a = pending; setPending(null); setDirty(false); clearBoardDraft(open.id); a(); }}
          onSave={async () => { const a = pending; setPending(null); await saver.current?.(); setDirty(false); a(); }} />
      )}
      <div className="min-h-0 flex-1">
        {open
          ? <BoardEditor flow={open} wsId={scope.wsId as string} onDirty={setDirty} register={(s) => { saver.current = s; }} onOpenFlow={openFlow} />
          : <p className="p-6 text-sm text-muted-foreground">Nenhuma aba aberta. Clique em &quot;Abrir&quot; para abrir um fluxo que já existe ou criar um novo.</p>}
      </div>
    </div>
  );
}
