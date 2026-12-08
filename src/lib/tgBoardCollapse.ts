// Recolher etapas do Quadro: um bloco "recolhido" (data.collapsed) esconde o que vem depois dele.
// Só some o que não dá para alcançar por outro caminho visível: o PIX que outra VIP também usa, ou o menu
// para onde um "Voltar" aponta, continuam aparecendo. Só visual: o robô ignora a marca.
type N = { id: string; data: { collapsed?: boolean } };
type E = { source: string; target: string };

function walk(from: string[], next: Map<string, string[]>, stop: (id: string) => boolean) {
  const seen = new Set<string>();
  const queue = [...from];
  while (queue.length) {
    const id = queue.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    if (!stop(id)) queue.push(...(next.get(id) ?? []));
  }
  return seen;
}

const nextOf = (edges: E[]) => {
  const next = new Map<string, string[]>();
  for (const e of edges) next.set(e.source, [...(next.get(e.source) ?? []), e.target]);
  return next;
};

/** Blocos escondidos e, para cada bloco recolhido, quantos blocos ele esconde. */
export function collapsedView(nodes: N[], edges: E[]) {
  const roots = nodes.filter((n) => n.data.collapsed).map((n) => n.id);
  const hidden = new Set<string>();
  const counts = new Map<string, number>();
  if (!roots.length) return { hidden, counts };
  const next = nextOf(edges);
  const rootSet = new Set(roots);
  const hasIn = new Set(edges.map((e) => e.target));
  // Visível: o que se alcança a partir das entradas (Início e blocos soltos) sem passar por dentro de um recolhido.
  const visible = walk(nodes.filter((n) => !hasIn.has(n.id)).map((n) => n.id), next, (id) => rootSet.has(id));
  for (const r of roots) {
    const under = [...walk(next.get(r) ?? [], next, () => false)].filter((id) => id !== r && !visible.has(id));
    under.forEach((id) => hidden.add(id));
    counts.set(r, under.length);
  }
  return { hidden, counts };
}

/** Os blocos escolhidos + o que os recolhidos entre eles escondem (para copiar levando tudo junto). */
export function withCollapsed(ids: string[], nodes: N[], edges: E[]) {
  const { hidden } = collapsedView(nodes, edges);
  if (!hidden.size) return ids;
  const next = nextOf(edges);
  const roots = ids.filter((id) => nodes.find((n) => n.id === id)?.data.collapsed);
  const under = walk(roots.flatMap((r) => next.get(r) ?? []), next, (id) => !hidden.has(id));
  return [...new Set([...ids, ...[...under].filter((id) => hidden.has(id))])];
}
