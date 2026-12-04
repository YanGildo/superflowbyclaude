import { BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";
import { brl } from "@/hooks/useTelegram";
import type { TgBlockStats } from "@/hooks/useTgBoard";
import { Switch } from "@/components/ui/switch";
import type { TgBoardKind } from "@/lib/tgBoard";

const pct = (a: number, b: number) => (b > 0 ? ` (${Math.round((a / b) * 100)}%)` : "");
const ASKS: TgBoardKind[] = ["message", "plans", "combo", "downsell", "bump", "upsell"];

function PixLine({ s }: { s: TgBlockStats }) {
  if (!s.pix) return null;
  return (
    <p>
      <b>{s.pix}</b> PIX · <b className="text-success">{s.pagos ?? 0}</b> pagos{pct(s.pagos ?? 0, s.pix)}
      {!!s.receita && <> · <b>{brl(s.receita)}</b></>}
    </p>
  );
}

/** Faixa de números embaixo do título do bloco. */
export function StatsBar({ type, s }: { type: TgBoardKind; s: TgBlockStats }) {
  if (type === "start") return null;
  const asks = ASKS.includes(type) && s.vistos > 0 && (type !== "message" || s.toques > 0);
  return (
    <div className="space-y-0.5 border-b bg-muted/50 px-3 py-1.5 text-[11px] text-muted-foreground">
      <p>
        <b className="text-foreground">{s.pessoas}</b> {s.pessoas === 1 ? "pessoa" : "pessoas"}
        {asks && <> · <b className="text-foreground">{s.toques}</b> toques{pct(s.toques, s.vistos)}</>}
      </p>
      <PixLine s={s} />
    </div>
  );
}

/** Número de toques de uma saída (aparece ao lado do botão/plano). */
export function OutCount({ n }: { n?: number }) {
  return <span className={cn("mr-auto rounded px-1 text-[10px] tabular-nums", n ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground/60")}>{n ?? 0}</span>;
}

const PERIODS: { label: string; days: number | null }[] = [
  { label: "Hoje", days: 1 }, { label: "7 dias", days: 7 }, { label: "30 dias", days: 30 }, { label: "Tudo", days: null },
];

/** Liga/desliga os números no quadro e escolhe o período. Mostra o total vendido pelo quadro. */
export function StatsControls({ on, setOn, days, setDays, stats }: {
  on: boolean; setOn: (v: boolean) => void; days: number | null; setDays: (d: number | null) => void; stats?: Record<string, TgBlockStats>;
}) {
  const all = Object.values(stats ?? {});
  const paid = all.reduce((t, s) => t + (s.pagos ?? 0), 0);
  const money = all.reduce((t, s) => t + (s.receita ?? 0), 0);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <label className="flex items-center gap-1.5 font-medium">
        <Switch checked={on} onCheckedChange={setOn} aria-label="Mostrar números nos blocos" />
        <BarChart3 className="size-3.5" />Números
      </label>
      {on && (
        <>
          <div className="flex rounded-md border p-0.5" role="group" aria-label="Período">
            {PERIODS.map((p) => (
              <button key={p.label} type="button" onClick={() => setDays(p.days)} aria-pressed={days === p.days}
                className={cn("rounded px-2 py-0.5", days === p.days ? "bg-primary text-primary-foreground" : "hover:bg-accent")}>{p.label}</button>
            ))}
          </div>
          <span className="text-muted-foreground"><b className="text-foreground">{paid}</b> vendas · <b className="text-foreground">{brl(money)}</b></span>
        </>
      )}
    </div>
  );
}
