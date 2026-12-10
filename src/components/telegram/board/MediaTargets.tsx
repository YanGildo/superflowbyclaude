// "Para quem vai": dentro de cada mídia do bloco, um seletor compacto (Todas ou só algumas VIPs).
import { useReactFlow } from "@xyflow/react";
import { ChevronDown } from "lucide-react";
import type { TgMedia } from "@/integrations/supabase/types";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { TgBoardData } from "@/lib/tgBoard";
import { vipScreens } from "@/lib/tgBoardFlow";
import { cleanFor } from "@/lib/tgMediaFor";

type P = { m: TgMedia; data: TgBoardData; set: (p: Partial<TgBoardData>) => void };


function Item({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-muted">
      <input type="checkbox" checked={on} onChange={onClick} className="accent-primary" />{label}
    </label>
  );
}

export function MediaTarget({ m, data, set }: P) {
  const vips = vipScreens(useReactFlow().getNodes() as never);
  if (vips.length < 2) return null;
  const map = data.media_for ?? {};
  const cur = map[m.url] ?? [];
  const put = (ids: string[]) => set({ media_for: cleanFor({ ...map, [m.url]: ids }, data.media ?? []) });
  const names = vips.filter((v) => cur.includes(v.id)).map((v) => v.name);
  const label = names.length ? names.join(", ") : "Todas";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="flex h-7 max-w-[140px] items-center gap-1 rounded border bg-background px-1.5 text-xs" title={`Para: ${label}`}>
          <span className="truncate">Para: {label}</span><ChevronDown className="size-3 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-1">
        <Item on={!cur.length} label="Todas as VIPs" onClick={() => put([])} />
        {vips.map((v) => <Item key={v.id} on={cur.includes(v.id)} label={v.name} onClick={() => put(cur.includes(v.id) ? cur.filter((x) => x !== v.id) : [...cur, v.id])} />)}
      </PopoverContent>
    </Popover>
  );
}
