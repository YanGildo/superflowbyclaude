import { Fragment, type ReactNode } from "react";
import { Bot } from "lucide-react";
import type { TgMedia } from "@/integrations/supabase/types";

const TAGS: Record<string, string> = {
  b: "font-semibold", strong: "font-semibold", i: "italic", em: "italic", u: "underline", ins: "underline", s: "line-through", del: "line-through", strike: "line-through",
  code: "rounded bg-black/30 px-1 font-mono text-[12px]", pre: "my-0.5 block rounded bg-black/30 px-2 py-1 font-mono text-[12px]",
  "tg-spoiler": "rounded bg-white/25 text-transparent", a: "text-sky-400 underline",
  blockquote: "my-0.5 block border-l-[3px] border-sky-400 bg-sky-400/10 py-0.5 pl-2 pr-1 rounded-r",
  expandable: "my-0.5 block max-h-[3.9em] overflow-hidden border-l-[3px] border-sky-400 bg-sky-400/10 py-0.5 pl-2 pr-1 rounded-r",
};
const NAMES = "b|strong|i|em|u|ins|s|del|strike|code|pre|tg-spoiler|blockquote|a";
const SPLIT = new RegExp(`(</?(?:${NAMES})(?: [^>]*)?>)`, "g");
const TAG = new RegExp(`^<(/?)(${NAMES})((?: [^>]*)?)>$`);

/** Mostra o texto com a formatação do Telegram (negrito, itálico, sublinhado, riscado, código, bloco de código, spoiler, citação, link) sem usar HTML cru. */
export function TgText({ text }: { text: string }) {
  const parts = text.split(SPLIT);
  const stack: string[] = [];
  const out: ReactNode[] = [];
  parts.forEach((p, i) => {
    const m = TAG.exec(p);
    if (m) {
      const name = m[2] === "blockquote" && /expandable/.test(m[3]) ? "expandable" : m[2];
      if (m[1]) { const at = m[2] === "blockquote" ? Math.max(stack.lastIndexOf("blockquote"), stack.lastIndexOf("expandable")) : stack.lastIndexOf(m[2]); if (at >= 0) stack.splice(at, 1); } else stack.push(name);
      return;
    }
    if (!p) return;
    const cls = stack.map((t) => TAGS[t]).join(" ");
    out.push(cls ? <span key={i} className={cls}>{p}</span> : <Fragment key={i}>{p}</Fragment>);
  });
  return <>{out}</>;
}

function Thumb({ m }: { m: TgMedia }) {
  if (m.type === "video") return <video src={m.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />;
  if (m.type === "audio") return <div className="grid h-full place-items-center bg-black/20 text-xs">🎵 áudio</div>;
  return <img src={m.url} alt="" className="h-full w-full object-cover" />;
}

const hhmm = (d = new Date()) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
/** Fundo do chat do Telegram (tema escuro com a trama de pontinhos). */
export const TG_BG = "bg-[#0e1621] bg-[radial-gradient(rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[length:16px_16px]";

/** Balão como no Telegram: do robô à esquerda (cinza-azulado), de quem escreve à direita (azul), com rabinho, hora e ✓✓. */
export function Bubble({ children, className = "", out = false, time }: { children: ReactNode; className?: string; out?: boolean; time?: string }) {
  const color = out ? "bg-[#2b5278]" : "bg-[#182533]";
  return (
    <div className={`relative max-w-[88%] whitespace-pre-wrap break-words px-3 pb-1.5 pt-1.5 text-[13px] leading-snug text-white ${color} w-fit ${out ? "self-end rounded-2xl rounded-br-none" : "self-start rounded-2xl rounded-bl-none"} ${className}`}>
      {children}
      <span className="float-right ml-2 mt-1.5 select-none font-sans text-[10px] leading-none text-white/45">{time ?? hhmm()}{out && <span className="ml-0.5 text-sky-300">✓✓</span>}</span>
      <span aria-hidden className={`absolute bottom-0 size-2.5 ${color} ${out ? "-right-2 [clip-path:polygon(0_0,0_100%,100%_100%)]" : "-left-2 [clip-path:polygon(100%_0,100%_100%,0_100%)]"}`} />
    </div>
  );
}

export function MediaBubble({ media }: { media: TgMedia[] }) {
  const vis = media.filter((m) => m.type !== "audio").slice(0, 3);
  if (!vis.length) return null;
  return (
    <div className={`grid max-w-[88%] gap-0.5 overflow-hidden rounded-2xl rounded-bl-md ${vis.length > 1 ? "grid-cols-2" : ""}`}>
      {vis.map((m, i) => <div key={m.url + i} className={`aspect-square bg-black/40 ${vis.length === 3 && i === 0 ? "col-span-2 aspect-video" : ""}`}><Thumb m={m} /></div>)}
    </div>
  );
}

/** Cada linha é um botão; "\t" separa botões na mesma linha (o Telegram divide igual). */
export function Buttons({ rows }: { rows: string[] }) {
  if (!rows.length) return null;
  return (
    <div className="grid max-w-[88%] gap-1">
      {rows.map((row, i) => (
        <div key={i} className="flex gap-1">
          {row.split("\t").map((b, j) => <div key={j} className="min-w-0 flex-1 truncate rounded-lg bg-white/10 px-3 py-1.5 text-center text-[12px] font-medium text-white backdrop-blur-sm">{b}</div>)}
        </div>
      ))}
    </div>
  );
}

/** Moldura do celular com a conversa no Telegram (prévia ao vivo do que o lead vai ver). */
export function TelegramPreview({ title = "Prévia no Telegram", name = "Seu robô", children }: { title?: string; name?: string; children: ReactNode }) {
  return (
    <aside aria-label={title} className="xl:sticky xl:top-4 xl:self-start">
      <p className="mb-2 text-xs text-muted-foreground">{title}</p>
      <div className="overflow-hidden rounded-[28px] border-4 border-zinc-800 shadow-lg">
        <div className="flex items-center gap-2 bg-[#17212b] px-3 py-2.5 text-white">
          <span className="text-lg leading-none text-white/60">‹</span>
          <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600"><Bot className="size-4" /></span>
          <div className="leading-tight"><p className="text-sm font-medium">{name}</p><p className="text-[11px] text-sky-300/80">bot</p></div>
        </div>
        <div className={`flex max-h-[560px] min-h-[380px] flex-col gap-1.5 overflow-y-auto px-3 py-3 ${TG_BG}`}>{children}</div>
        <div className="flex items-center gap-2 bg-[#17212b] px-3 py-2 text-[13px] text-white/35">
          <span aria-hidden>📎</span><span className="flex-1">Mensagem</span><span aria-hidden>🎤</span>
        </div>
      </div>
    </aside>
  );
}
