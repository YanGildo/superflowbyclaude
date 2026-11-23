import { describe, expect, it } from "vitest";
import type { WidgetData } from "@/integrations/supabase/types";
import { HELPERS, WIDGETS, widgetScript } from "@/lib/widgetScripts";

const bills = { late: 100, late_n: 1, week: 50.5, week_n: 1, items: [{ title: "Aluguel", amount: 50.5, date: "2026-11-25" }] };
const data: WidgetData = {
  today: "2026-11-23", workspace: "Meu Superflow",
  tasks: [{ title: "Ligar cliente", due: "2026-11-20", late: true }],
  pagar: bills, receber: bills, month: { in: 1000, out: 400 },
  journal: { done_today: false, scores: [{ day: "2026-11-22", score: 8 }] },
};
const AsyncFn = Object.getPrototypeOf(async () => undefined).constructor as new (code: string) => unknown;

describe("widgets do Scriptable", () => {
  it.each(WIDGETS)("$id monta linhas e gera script válido", (w) => {
    const rows = w.build(data, 4, HELPERS);
    expect(rows.length).toBeGreaterThan(0);
    rows.forEach((r) => expect(typeof r.t).toBe("string"));
    const code = widgetScript(w, { url: "https://x.supabase.co", key: "k", token: "t", appUrl: "https://app" });
    expect(() => new AsyncFn(code)).not.toThrow(); // só compila, não executa
  });

  it("financeiro sem acesso avisa em vez de quebrar", () => {
    const rows = WIDGETS[1].build({ ...data, pagar: undefined }, 4, HELPERS);
    expect(rows[0].t).toContain("Sem acesso");
  });
});
