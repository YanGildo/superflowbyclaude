// "Para quem vai cada mídia": no bloco, cada mídia pode ir para todas as VIPs ou só para algumas (a VIP que a pessoa abriu).
import { useReactFlow } from "@xyflow/react";
import { Film, Music } from "lucide-react";
import type { TgMedia } from "@/integrations/supabase/types";
import type { TgBoardData } from "@/lib/tgBoard";
import { vipScreens } from "@/lib/tgBoardFlow";

type P = { data: TgBoardData; set: (p: Partial<TgBoardData>) => void };

function Thumb({ m }: { m: TgMedia }) {
  if (m.type === "photo") return <img src={m.url} alt="" className="size-10 shrink-0 rounded object-cover" />;
  return <span className="grid size-10 shrink-0 place-items-center rounded bg-muted">{m.type === "video" ? <Film className="size-4" /> : <Music className="size-4" />}</span>;
}

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-full border px-2 py-0.5 text-[11px] ${on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{label}</button>;
}

export function MediaTargets({ data, set }: P) {
  const vips = vipScreens(useReactFlow().getNodes() as never);
  const media = data.media ?? [];
  if (media.length === 0 || vips.length < 2) return null;
  const map = data.media_for ?? {};
  const put = (url: string, ids: string[]) => set({ media_for: Object.fromEntries(Object.entries({ ...map, [url]: ids }).filter(([u, v]) => v.length && media.some((m) => m.url === u))) });
  const toggle = (url: string, id: string) => { const cur = map[url] ?? []; put(url, cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]); };
  return (
    <fieldset className="space-y-2 rounded-md border p-2">
      <legend className="px-1 text-xs font-medium">Para quem vai cada mídia</legend>
      <p className="text-[11px] text-muted-foreground">&quot;Todas&quot; = sai sempre. Marcando VIPs, a mídia só sai para quem abriu aquela VIP (vale para os downsells que seguem a VIP).</p>
      {media.map((m) => (
        <div key={m.url} className="flex items-start gap-2">
          <Thumb m={m} />
          <div className="flex flex-wrap gap-1">
            <Chip on={!(map[m.url]?.length)} label="Todas" onClick={() => put(m.url, [])} />
            {vips.map((v) => <Chip key={v.id} on={!!map[m.url]?.includes(v.id)} label={v.name} onClick={() => toggle(m.url, v.id)} />)}
          </div>
        </div>
      ))}
    </fieldset>
  );
}
