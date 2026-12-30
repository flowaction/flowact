/**
 * Tree layout page: the seeded 10,000-node forest below laid out by `tree`. The input is built before
 * `fs:render-start` and `fs:first-render` follows the layout, so the measured time is the layout alone.
 * `?case=` picks one of the five arrangements (`down` by default, `right`, `opposite` for a
 * mind map, `beside` for org chart assistants, `radial`). After the mark it draws one SVG rect per node and one line
 * per parent.
 */
import { tree, type LayoutGraph, type LayoutNode, type TreeOptions } from '@flowact/graph';

// A copy of the generator and option sets in packages/graph/test/tree.test.ts, whose zero-overlap test lays out
// forest(10_000) too. check-deps bars importing one package's file from another by relative path.
function forest(n: number, seed = 1): LayoutGraph {
  let s = seed >>> 0;
  const rand = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const nodes: LayoutNode[] = [];
  for (let i = 0; i < n; i++) {
    const r = rand();
    const parent = i === 0 || r < 0.001 ? undefined : r < 0.3 ? i - 1 : Math.floor(rand() * i);
    nodes.push({ id: i, width: 30 + Math.floor(rand() * 50), height: 16 + Math.floor(rand() * 30), ...(parent === undefined ? {} : { parent }) });
  }
  if (n >= 3) for (const [v, p] of [[n - 3, n - 1], [n - 2, n - 3], [n - 1, n - 2]] as const) nodes[v] = { ...nodes[v]!, parent: p };
  const edges = Array.from({ length: Math.floor(n / 10) }, (_, i) => ({ id: `e${i}`, source: Math.floor(rand() * n), target: Math.floor(rand() * n) }));
  if (n) edges.push({ id: 'loop', source: 0, target: 0 });
  return { nodes, edges };
}

/** The five arrangements. Ids are numbers here, so the side choices read them as numbers. */
const cases = {
  down: {},
  right: { direction: 'right' },
  opposite: { direction: 'right', opposite: (id) => Number(id) % 2 === 0 },
  beside: { beside: (id) => (Number(id) % 10 === 3 ? 'after' : Number(id) % 10 === 7 ? 'before' : undefined) },
  radial: { direction: 'radial' },
} satisfies Record<string, TreeOptions>;

const name = new URLSearchParams(location.search).get('case') ?? 'down';
const options = cases[name as keyof typeof cases] ?? cases.down;
const graph = forest(10_000);

performance.mark('fs:render-start');
const layout = tree(graph, options);
performance.mark('fs:first-render');

const SVG = 'http://www.w3.org/2000/svg';
const svg = document.createElementNS(SVG, 'svg');
svg.setAttribute('width', String(layout.width));
svg.setAttribute('height', String(layout.height));
svg.setAttribute('role', 'img');
svg.setAttribute('aria-label', `Tree layout of ${graph.nodes.length} nodes, ${name}`);
const draw = (tag: string, attributes: Record<string, string>) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
  svg.append(el);
};
for (const { points } of layout.parents.values()) draw('polyline', { points: points.map((p) => `${p.x},${p.y}`).join(' '), fill: 'none', stroke: '#6b7280' });
for (const [id, box] of layout.nodes) draw('rect', { 'data-node': String(id), x: String(box.x), y: String(box.y), width: String(box.width), height: String(box.height), fill: '#dbeafe', stroke: '#1d4ed8' });
document.getElementById('root')!.append(svg);
Object.assign(window, { layout });
