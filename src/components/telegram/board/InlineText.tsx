import { useContext, useRef, useState, type ReactNode } from "react";
import { useReactFlow } from "@xyflow/react";
import { Check } from "lucide-react";
import { InlineEditContext } from "@/lib/tgBoardTheme";
import { EmojiToggle } from "@/components/common/Emoji";

const TOOLS: { open: string; close: string; label: string; title: string; cls?: string }[] = [
  { open: "<b>", close: "</b>", label: "B", title: "Negrito", cls: "font-bold" },
  { open: "<i>", close: "</i>", label: "I", title: "Itálico", cls: "italic" },
  { open: "<u>", close: "</u>", label: "U", title: "Sublinhado", cls: "underline" },
  { open: "<s>", close: "</s>", label: "S", title: "Riscado", cls: "line-through" },
  { open: "<tg-spoiler>", close: "</tg-spoiler>", label: "▒", title: "Spoiler" },
  { open: "<code>", close: "</code>", label: "</>", title: "Código", cls: "font-mono" },
  { open: "<pre>", close: "</pre>", label: "{ }", title: "Bloco de código", cls: "font-mono" },
  { open: "<blockquote>", close: "</blockquote>", label: "❝", title: "Citação" },
  { open: "<blockquote expandable>", close: "</blockquote>", label: "❝+", title: "Citação recolhida" },
  { open: '<a href="https://">', close: "</a>", label: "🔗", title: "Link" },
];

/** Texto do bloco: dois cliques (ou o menu do botão direito) abre a edição ali mesmo, com a formatação do Telegram. */
export function InlineText({ id, text, children }: { id: string; text: string; children: ReactNode }) {
  const { updateNodeData } = useReactFlow();
  const ctx = useContext(InlineEditContext);
  const [local, setLocal] = useState(false);
  const [value, setValue] = useState(text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const open = local || ctx.editing === id;
  const start = () => { setValue(text); setLocal(true); };
  const done = () => { updateNodeData(id, { text: value.slice(0, 4000) }); setLocal(false); ctx.setEditing(null); };
  const wrap = (a: string, b: string) => {
    const el = ref.current;
    const s = el?.selectionStart ?? value.length, e = el?.selectionEnd ?? value.length;
    setValue(value.slice(0, s) + a + value.slice(s, e) + b + value.slice(e));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(s + a.length, e + a.length); });
  };
  if (!open) {
    return <div onDoubleClick={start} title="Clique duas vezes para editar o texto" className="min-h-[1.2em] cursor-text">{text ? children : <span className="opacity-50">Clique duas vezes para escrever…</span>}</div>;
  }
  return (
    <div className="nodrag nowheel space-y-1" onKeyDown={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap gap-0.5" role="toolbar" aria-label="Formatação">
        {TOOLS.map((t) => (
          <button key={t.title} type="button" title={t.title} aria-label={t.title} onMouseDown={(e) => e.preventDefault()} onClick={() => wrap(t.open, t.close)}
            className={`grid h-6 min-w-6 place-items-center rounded bg-black/20 px-1 text-[11px] hover:bg-black/40 ${t.cls ?? ""}`}>{t.label}</button>
        ))}
        <EmojiToggle className="rounded bg-black/20" onPick={(e) => wrap(e, "")} />
      </div>
      <textarea ref={ref} autoFocus value={value} onChange={(e) => setValue(e.target.value)} rows={Math.min(14, Math.max(3, value.split("\n").length + 1))}
        className="w-full resize-y rounded-md border border-white/20 bg-black/20 p-1.5 text-[12px] leading-snug outline-none focus:ring-2 focus:ring-sky-400" aria-label="Texto da mensagem" />
      <div className="flex items-center justify-between text-[10px] opacity-70">
        <span>{value.length}/4000 · variáveis: {"{nome}"} {"{saudacao}"}</span>
        <button type="button" onClick={done} className="flex items-center gap-1 rounded bg-sky-500 px-2 py-0.5 text-[11px] font-medium text-white opacity-100 hover:bg-sky-600"><Check className="size-3" />Pronto</button>
      </div>
    </div>
  );
}
