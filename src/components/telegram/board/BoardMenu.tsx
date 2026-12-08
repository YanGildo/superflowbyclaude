import { useEffect, type ReactNode } from "react";
import { ChevronsDownUp, ChevronsUpDown, ClipboardPaste, Copy, CopyPlus, LayoutGrid, Maximize, Moon, Pencil, Redo2, Sun, Trash2, Type, Undo2, Unlink } from "lucide-react";
import { BLOCK_SWATCHES, TG_BLOCKS, type TgBoardData, type TgBoardKind } from "@/lib/tgBoard";
import type { BoardTheme } from "@/lib/tgBoardTheme";

export type MenuState = { x: number; y: number; kind: "node" | "pane" | "edge"; id?: string; at?: { x: number; y: number } } | null;

export type MenuActions = {
  editText: (id: string) => void; configure: (id: string) => void; duplicate: (id: string) => void; remove: (id: string) => void;
  patch: (id: string, p: Partial<TgBoardData>) => void; add: (k: TgBoardKind, at?: { x: number; y: number }, data?: Partial<TgBoardData>) => void; removeEdge: (id: string) => void;
  undo: () => void; redo: () => void; fit: () => void; theme: BoardTheme; setTheme: (t: BoardTheme) => void;
  copy: (id: string) => void; paste: (at?: { x: number; y: number }) => void; organize: () => void;
};

function Item({ icon, children, onClick, danger }: { icon?: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent ${danger ? "text-destructive" : ""}`}>
      {icon}{children}
    </button>
  );
}

const Sep = () => <div className="my-1 h-px bg-border" />;
const TEXTY: TgBoardKind[] = ["message", "plans", "combo", "downsell", "bump", "upsell"];

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return <Item icon={<span className="w-4 text-center text-xs">{on ? "✓" : ""}</span>} onClick={() => set(!on)}>{label}</Item>;
}

/** Estilo da mensagem: texto acima/abaixo da mídia, álbum/soltas, spoiler, proteger, prévia de link. */
function StyleItems({ id, data, a }: { id: string; data: TgBoardData; a: MenuActions }) {
  const p = (x: Partial<TgBoardData>) => a.patch(id, x);
  return (
    <>
      <p className="px-2 pt-1 text-[11px] text-muted-foreground">Estilo da mensagem</p>
      <Toggle label="Texto em cima da mídia" on={data.text_pos === "acima"} set={(v) => p({ text_pos: v ? "acima" : "abaixo" })} />
      <Toggle label="Várias mídias soltas (não álbum)" on={data.media_mode === "soltas"} set={(v) => p({ media_mode: v ? "soltas" : "album" })} />
      <Toggle label="Mídia com spoiler (borrada)" on={!!data.media_spoiler} set={(v) => p({ media_spoiler: v })} />
      <Toggle label="Proteger (sem encaminhar/salvar)" on={!!data.protect} set={(v) => p({ protect: v })} />
      <Toggle label="Sem prévia de link" on={!!data.no_preview} set={(v) => p({ no_preview: v })} />
    </>
  );
}

function NodeItems({ id, kind, data, a }: { id: string; kind: TgBoardKind; data: TgBoardData; a: MenuActions }) {
  const texty = TEXTY.includes(kind);
  return (
    <>
      <Item icon={<Pencil className="size-4" />} onClick={() => a.configure(id)}>Configurar bloco</Item>
      {texty && <Item icon={<Type className="size-4" />} onClick={() => a.editText(id)}>Editar o texto aqui</Item>}
      {kind !== "start" && <Item icon={<CopyPlus className="size-4" />} onClick={() => a.duplicate(id)}>Duplicar <span className="ml-auto text-xs text-muted-foreground">Ctrl+D</span></Item>}
      {(kind !== "start" || data.collapsed) && <Item icon={<Copy className="size-4" />} onClick={() => a.copy(id)}>Copiar{data.collapsed ? " com o recolhido" : " (cola em qualquer fluxo)"} <span className="ml-auto text-xs text-muted-foreground">Ctrl+C</span></Item>}
      {data.collapsed
        ? <Item icon={<ChevronsUpDown className="size-4" />} onClick={() => a.patch(id, { collapsed: false })}>Expandir o que vem depois</Item>
        : <Item icon={<ChevronsDownUp className="size-4" />} onClick={() => a.patch(id, { collapsed: true })}>Recolher a partir daqui</Item>}
      <Sep />
      <p className="px-2 pt-1 text-[11px] text-muted-foreground">Cor do bloco</p>
      <div className="flex flex-wrap gap-1 px-2 py-1">
        {BLOCK_SWATCHES.map((c) => <button key={c} type="button" aria-label={`Cor ${c}`} onClick={() => a.patch(id, { color: c })} className="size-5 rounded-full border" style={{ background: c }} />)}
        <button type="button" onClick={() => a.patch(id, { color: undefined })} className="h-5 rounded border px-1 text-[10px]">padrão</button>
      </div>
      {texty && <><Sep /><StyleItems id={id} data={data} a={a} /></>}
      {kind !== "start" && <><Sep /><Item icon={<Trash2 className="size-4" />} danger onClick={() => a.remove(id)}>Apagar bloco</Item></>}
    </>
  );
}

function PaneItems({ at, a }: { at?: { x: number; y: number }; a: MenuActions }) {
  return (
    <>
      <p className="px-2 pt-1 text-[11px] text-muted-foreground">Adicionar aqui</p>
      {TG_BLOCKS.filter((b) => b.kind !== "start").map((b) => (
        <Item key={b.kind} icon={<span className="size-3 rounded-full" style={{ background: b.color }} />} onClick={() => a.add(b.kind, at)}>{b.label}</Item>
      ))}
      <Sep />
      <Item icon={<ClipboardPaste className="size-4" />} onClick={() => a.paste(at)}>Colar aqui <span className="ml-auto text-xs text-muted-foreground">Ctrl+V</span></Item>
      <Item icon={<LayoutGrid className="size-4" />} onClick={a.organize}>Organizar o quadro</Item>
      <Item icon={<Undo2 className="size-4" />} onClick={a.undo}>Desfazer <span className="ml-auto text-xs text-muted-foreground">Ctrl+Z</span></Item>
      <Item icon={<Redo2 className="size-4" />} onClick={a.redo}>Refazer <span className="ml-auto text-xs text-muted-foreground">Ctrl+Y</span></Item>
      <Item icon={<Maximize className="size-4" />} onClick={a.fit}>Ver o quadro inteiro</Item>
      <Item icon={a.theme === "escuro" ? <Sun className="size-4" /> : <Moon className="size-4" />} onClick={() => a.setTheme(a.theme === "escuro" ? "claro" : "escuro")}>
        {a.theme === "escuro" ? "Quadro claro" : "Quadro escuro"}
      </Item>
    </>
  );
}

/** Menu do botão direito do quadro (no lugar do menu do navegador). */
export function BoardMenu({ menu, close, a, node }: { menu: NonNullable<MenuState>; close: () => void; a: MenuActions; node?: { type: TgBoardKind; data: TgBoardData } }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);
  const run = (fn: () => void) => () => { fn(); close(); };
  const wrapped: MenuActions = {
    ...a, patch: (id, p) => run(() => a.patch(id, p))(), editText: (id) => run(() => a.editText(id))(), configure: (id) => run(() => a.configure(id))(), duplicate: (id) => run(() => a.duplicate(id))(),
    remove: (id) => run(() => a.remove(id))(), add: (k, at) => run(() => a.add(k, at))(), removeEdge: (id) => run(() => a.removeEdge(id))(),
    undo: run(a.undo), redo: run(a.redo), fit: run(a.fit), setTheme: (t) => run(() => a.setTheme(t))(),
    copy: (id) => run(() => a.copy(id))(), paste: (at) => run(() => a.paste(at))(), organize: run(a.organize),
  };
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={close} onContextMenu={(e) => { e.preventDefault(); close(); }} />
      <div role="menu" className="fixed z-50 max-h-[80vh] w-64 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg" style={{ left: Math.min(menu.x, window.innerWidth - 270), top: Math.min(menu.y, window.innerHeight - 40) }}>
        {menu.kind === "node" && menu.id && node && <NodeItems id={menu.id} kind={node.type} data={node.data} a={wrapped} />}
        {menu.kind === "pane" && <PaneItems at={menu.at} a={wrapped} />}
        {menu.kind === "edge" && menu.id && <Item icon={<Unlink className="size-4" />} danger onClick={() => wrapped.removeEdge(menu.id as string)}>Remover ligação</Item>}
      </div>
    </>
  );
}
