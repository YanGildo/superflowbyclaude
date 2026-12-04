// Organizar o quadro: colunas da esquerda para a direita, seguindo as setas a partir do Início.
type N = { id: string; type?: string; position: { x: number; y: number }; width?: number; measured?: { width?: number; height?: number } };
type E = { source: string; target: string };

const GAP_X = 120, GAP_Y = 50;

/** Coluna de cada bloco = maior distância (em setas) desde o início, sem entrar em laço. */
function columns(nodes: N[], edges: E[]) {
  const col = new Map<string, number>();
  const roots = nodes.filter((n) => n.type === "start" || !edges.some((e) => e.target === n.id));
  const queue = roots.map((r) => ({ id: r.id, c: 0, path: new Set([r.id]) }));
  let guard = 0;
  while (queue.length && guard++ < 5000) {
    const item = queue.shift();
    if (!item) break;
    const { id, c, path } = item;
    if ((col.get(id) ?? -1) >= c) continue;
    col.set(id, c);
    for (const e of edges.filter((x) => x.source === id && !path.has(x.target))) queue.push({ id: e.target, c: c + 1, path: new Set([...path, e.target]) });
  }
  for (const n of nodes) if (!col.has(n.id)) col.set(n.id, 0);
  return col;
}

/** Devolve as posições novas (id → x, y). Mantém a ordem vertical que já existia dentro de cada coluna. */
export function autoLayout(nodes: N[], edges: E[]) {
  const col = columns(nodes, edges);
  const byCol = new Map<number, N[]>();
  for (const n of nodes) { const c = col.get(n.id) ?? 0; byCol.set(c, [...(byCol.get(c) ?? []), n]); }
  const out = new Map<string, { x: number; y: number }>();
  let x = 0;
  for (const c of [...byCol.keys()].sort((a, b) => a - b)) {
    const list = (byCol.get(c) ?? []).sort((a, b) => a.position.y - b.position.y);
    const w = Math.max(...list.map((n) => n.measured?.width ?? n.width ?? 300));
    let y = 0;
    for (const n of list) { out.set(n.id, { x, y }); y += (n.measured?.height ?? 220) + GAP_Y; }
    x += w + GAP_X;
  }
  return out;
}
