import { Fragment, type ReactNode } from "react";
import { Bot } from "lucide-react";
import type { TgMedia } from "@/integrations/supabase/types";

const TAGS: Record<string, string> = { b: "font-semibold", i: "italic", u: "underline", s: "line-through", code: "rounded bg-black/30 px-1 font-mono text-[12px]", "tg-spoiler": "rounded bg-white/25 text-transparent", a: "text-sky-400 underline" };

/** Mostra o texto com a formatação do Telegram (<b>, <i>, <u>, <s>, <code>, <tg-spoiler>) sem usar HTML cru. */
export function TgText({ text }: { text: string }) {
  const parts = text.split(/(<\/?(?:b|i|u|s|code|tg-spoiler)>|<a href="[^"]*">|<\/a>)/g);
  const stack: string[] = [];
  const out: ReactNode[] = [];
  parts.forEach((p, i) => {
    const m = /^<(\/?)(b|i|u|s|code|tg-spoiler|a)(?: href="[^"]*")?>$/.exec(p);
    if (m) { if (m[1]) stack.splice(stack.lastIndexOf(m[2]), 1); else stack.push(m[2]); return; }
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

export function Bubble({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-bl-md bg-[#182533] px-3 py-2 text-[13px] leading-snug text-white ${className}`}>{children}</div>;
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

export function Buttons({ rows }: { rows: string[] }) {
  if (!rows.length) return null;
  return (
    <div className="grid max-w-[88%] gap-1">
      {rows.map((b, i) => <div key={i} className="truncate rounded-lg bg-[#2b5278]/80 px-3 py-1.5 text-center text-[12px] font-medium text-white">{b}</div>)}
    </div>
  );
}

/** Moldura do celular com a conversa no Telegram (prévia ao vivo do que o lead vai ver). */
export function TelegramPreview({ title = "Prévia no Telegram", children }: { title?: string; children: ReactNode }) {
  return (
    <aside aria-label={title} className="xl:sticky xl:top-4 xl:self-start">
      <p className="mb-2 text-xs text-muted-foreground">{title}</p>
      <div className="overflow-hidden rounded-[28px] border-4 border-zinc-800 bg-[#0e1621] shadow-lg">
        <div className="flex items-center gap-2 bg-[#17212b] px-3 py-2.5 text-white">
          <span className="grid size-8 place-items-center rounded-full bg-primary"><Bot className="size-4" /></span>
          <div className="leading-tight"><p className="text-sm font-medium">Seu robô</p><p className="text-[11px] text-white/50">bot</p></div>
        </div>
        <div className="flex max-h-[560px] min-h-[380px] flex-col gap-1.5 overflow-y-auto px-3 py-3">{children}</div>
      </div>
    </aside>
  );
}
