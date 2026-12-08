// Organizar o quadro: três jeitos (colunas, linhas por tipo, de cima para baixo), seguindo as setas a partir do Início.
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

const W = (n: N) => n.measured?.width ?? n.width ?? 300;
const H = (n: N) => n.measured?.height ?? 220;

export type LayoutMode = "colunas" | "linhas" | "vertical";
export const LAYOUT_MODES: { id: LayoutMode; label: string }[] = [
  { id: "colunas", label: "Colunas (da esquerda para a direita)" },
  { id: "linhas", label: "Linhas por tipo (esperas, downsells, planos…)" },
  { id: "vertical", label: "De cima para baixo" },
];
export const nextLayout = (m: LayoutMode): LayoutMode => LAYOUT_MODES[(LAYOUT_MODES.findIndex((x) => x.id === m) + 1) % LAYOUT_MODES.length].id;

/** Linha de cada tipo de bloco no modo "linhas". */
const ROW_OF: Record<string, number> = { start: 0, message: 0, plans: 1, combo: 1, pix: 2, bump: 3, upsell: 3, delay: 4, downsell: 5 };

/** Onde começa cada coluna (para alinhar as linhas entre si). */
function columnStarts(nodes: N[], col: Map<string, number>) {
  const colX = new Map<number, number>();
  let acc = 0;
  for (const c of [...new Set(col.values())].sort((a, b) => a - b)) {
    colX.set(c, acc);
    acc += Math.max(...nodes.filter((n) => col.get(n.id) === c).map(W)) + GAP_X / 2;
  }
  return colX;
}

/** Cada tipo numa linha; dentro da linha, na ordem das setas (alinhado com as outras linhas quando dá). */
function byRows(nodes: N[], edges: E[]) {
  const col = columns(nodes, edges);
  const colX = columnStarts(nodes, col);
  const rows = new Map<number, N[]>();
  for (const n of nodes) { const r = ROW_OF[n.type ?? ""] ?? 0; rows.set(r, [...(rows.get(r) ?? []), n]); }
  const out = new Map<string, { x: number; y: number }>();
  let y = 0;
  for (const r of [...rows.keys()].sort((a, b) => a - b)) {
    const list = (rows.get(r) ?? []).sort((a, b) => (col.get(a.id) ?? 0) - (col.get(b.id) ?? 0) || a.position.x - b.position.x);
    let x = 0;
    for (const n of list) { x = Math.max(x, colX.get(col.get(n.id) ?? 0) ?? 0); out.set(n.id, { x, y }); x += W(n) + GAP_X / 2; }
    y += Math.max(...list.map(H)) + GAP_Y * 2;
  }
  return out;
}

/** Níveis de cima para baixo (cada nível lado a lado). */
function vertical(nodes: N[], edges: E[]) {
  const col = columns(nodes, edges);
  const out = new Map<string, { x: number; y: number }>();
  let y = 0;
  for (const c of [...new Set(col.values())].sort((a, b) => a - b)) {
    const list = nodes.filter((n) => col.get(n.id) === c).sort((a, b) => a.position.x - b.position.x);
    let x = 0;
    for (const n of list) { out.set(n.id, { x, y }); x += W(n) + GAP_Y; }
    y += Math.max(...list.map(H)) + GAP_X;
  }
  return out;
}

/** Devolve as posições novas (id → x, y) no modo escolhido. */
export function autoLayout(nodes: N[], edges: E[], mode: LayoutMode = "colunas") {
  if (mode === "linhas") return byRows(nodes, edges);
  if (mode === "vertical") return vertical(nodes, edges);
  return byColumns(nodes, edges);
}

/** Colunas: mantém a ordem vertical que já existia dentro de cada coluna. */
function byColumns(nodes: N[], edges: E[]) {
  const col = columns(nodes, edges);
  const byCol = new Map<number, N[]>();
  for (const n of nodes) { const c = col.get(n.id) ?? 0; byCol.set(c, [...(byCol.get(c) ?? []), n]); }
  const out = new Map<string, { x: number; y: number }>();
  let x = 0;
  for (const c of [...byCol.keys()].sort((a, b) => a - b)) {
    const list = (byCol.get(c) ?? []).sort((a, b) => a.position.y - b.position.y);
    const w = Math.max(...list.map(W));
    let y = 0;
    for (const n of list) { out.set(n.id, { x, y }); y += H(n) + GAP_Y; }
    x += w + GAP_X;
  }
  return out;
}
