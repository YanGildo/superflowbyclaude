// Mídias do bloco em "envios": cada caixa é um envio (as mídias de dentro saem juntas).
// Em cada caixa: para quem vai, "Junto" (põe mais uma mídia no mesmo envio) e álbum ou uma de cada vez.
import { useRef, useState } from "react";
import { toast } from "sonner";
import { CopyPlus, ImagePlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TgMedia } from "@/integrations/supabase/types";
import { uploadTgMedia } from "@/hooks/useTgPanel";
import type { TgBoardData } from "@/lib/tgBoard";
import { cleanFor, groupsOf, newGroup } from "@/lib/tgMediaFor";
import { MediaTile } from "../flow/Fields";
import { MediaTarget } from "./MediaTargets";

type P = { wsId: string; data: TgBoardData; set: (p: Partial<TgBoardData>) => void };
const MAX = 30;
const typeOf = (f: File): TgMedia["type"] => (f.type.startsWith("video") ? "video" : f.type.startsWith("audio") ? "audio" : "photo");

function ModeSwitch({ on, set }: { on: "album" | "soltas"; set: (v: "album" | "soltas") => void }) {
  const b = (v: "album" | "soltas", t: string) => <button type="button" aria-pressed={on === v} onClick={() => set(v)} className={`px-2 py-1 text-xs ${on === v ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{t}</button>;
  return <div className="flex overflow-hidden rounded border">{b("album", "Álbum")}{b("soltas", "Uma de cada vez")}</div>;
}

function Group({ g, items, p, onWith }: { g: string; items: { m: TgMedia; i: number }[]; p: P; onWith: () => void }) {
  const { data, set } = p;
  const media = data.media ?? [];
  const put = (list: TgMedia[]) => set({ media: list, media_for: cleanFor(data.media_for ?? {}, list) });
  const visual = items.filter((x) => x.m.type !== "audio").length;
  const mode = data.group_mode?.[g] ?? data.media_mode ?? "album";
  return (
    <div className="space-y-2 rounded-lg border bg-muted/20 p-2">
      <div className="grid grid-cols-2 gap-2 2xl:grid-cols-3">
        {items.map(({ m, i }) => (
          <MediaTile key={m.url + i} m={m} onType={(t) => put(media.map((x, j) => (j === i ? { ...x, type: t } : x)))} onRemove={() => put(media.filter((_, j) => j !== i))} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <MediaTarget urls={items.map((x) => x.m.url)} data={data} set={set} />
        {media.length < MAX && <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={onWith}><CopyPlus className="size-3.5" />Junto</Button>}
        {visual > 1 && <ModeSwitch on={mode} set={(v) => set({ group_mode: { ...(data.group_mode ?? {}), [g]: v } })} />}
      </div>
    </div>
  );
}

export function MediaGroups(p: P) {
  const { wsId, data, set } = p;
  const media = data.media ?? [];
  const [busy, setBusy] = useState(false);
  const target = useRef<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const pick = (g: string | null) => { target.current = g; file.current?.click(); };
  const upload = async (f: File) => {
    if (f.size > 50 * 1024 * 1024) return toast.error("Arquivo acima de 50 MB.");
    setBusy(true);
    try {
      const g = target.current;
      const added: TgMedia = { url: await uploadTgMedia(wsId, f), type: typeOf(f), g: g ?? newGroup() };
      if (!g) return set({ media: [...media, added] });
      const last = media.reduce((a, m, i) => ((m.g ?? "") === g ? i : a), media.length - 1);
      const from = media[last];
      const map = data.media_for ?? {};
      set({ media: [...media.slice(0, last + 1), added, ...media.slice(last + 1)], media_for: map[from?.url]?.length ? { ...map, [added.url]: map[from.url] } : map });
    } catch (e) { toast.error(`Não consegui enviar: ${(e as Error).message}`); } finally { setBusy(false); target.current = null; }
  };
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Mídias ({media.length}/{MAX})</p>
      <p className="text-[11px] text-muted-foreground">Cada caixa é um envio: as mídias de dentro saem juntas. &quot;Junto&quot; põe mais uma na mesma caixa. Até 10 por envio (limite do Telegram).</p>
      {groupsOf(media).map(([g, items]) => <Group key={g} g={g} items={items} p={p} onWith={() => pick(g)} />)}
      <input ref={file} type="file" accept="image/*,video/*,audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
      {media.length < MAX && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => pick(null)}>{busy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}Novo envio (mídia)</Button>}
    </div>
  );
}
