import { describe, expect, it } from "vitest";
import { collapsedView, withCollapsed } from "./tgBoardCollapse";

// start → menu → vipA → pix ; menu → vipB → pix ; vipA → voltar(menu)
const nodes = (collapsed: string[]) => ["start", "menu", "vipA", "vipB", "pix"].map((id) => ({ id, data: { collapsed: collapsed.includes(id) } }));
const edges = [
  { source: "start", target: "menu" }, { source: "menu", target: "vipA" }, { source: "menu", target: "vipB" },
  { source: "vipA", target: "pix" }, { source: "vipB", target: "pix" }, { source: "vipA", target: "menu" },
];

describe("recolher etapas", () => {
  it("esconde só o que não tem outro caminho visível (PIX compartilhado e o Voltar continuam)", () => {
    const v = collapsedView(nodes(["vipA"]), edges);
    expect([...v.hidden]).toEqual([]);
    expect(v.counts.get("vipA")).toBe(0);
  });
  it("recolher a partir do Início esconde tudo o que vem depois", () => {
    const v = collapsedView(nodes(["start"]), edges);
    expect([...v.hidden].sort()).toEqual(["menu", "pix", "vipA", "vipB"]);
    expect(v.counts.get("start")).toBe(4);
  });
  it("copiar o recolhido leva o que ele esconde", () => {
    expect(withCollapsed(["start"], nodes(["start"]), edges).sort()).toEqual(["menu", "pix", "start", "vipA", "vipB"]);
    expect(withCollapsed(["vipB"], nodes([]), edges)).toEqual(["vipB"]);
  });
});
