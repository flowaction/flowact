/**
 * Graph scale pages; the page's `#root` `data-scale` picks the scale.
 *
 * S (graph-scale-s.html): 10,000 nodes and 20,000 edges without position values, so `createGraph` lays them out with
 * `layered` between `fs:render-start` and `fs:first-render`. The edges are the project-shaped fixture at 10,000
 * tasks (12,993 edges) topped up to 20,000 with seeded edges to one of the 60 tasks before. `window.expected()` lays
 * the same graph out again, the way the view does, so a test can check the drawn boxes and paths against it.
 *
 * L (graph-scale-l.html): 100,000 nodes on a 400 x 250 grid with position values, each waiting on its left and upper
 * neighbor (199,350 edges), so the view only indexes and virtualizes. The grid starts at (-48,000, -15,000), so a test
 * comparing drawn boxes with the store has to subtract the minimum. Records are frozen and `window.txs` lists every
 * store transaction, so a view that wrote a coordinate, in place or through the store, throws or shows there.
 */
import { createStore, type Relation } from '@flowact/data';
import { createGraph, layered, listEdges, readGraph } from '@flowact/graph';
import { fixture, rng } from './graph-layered-data.ts';

interface ScaleNode {
  readonly id: number;
  readonly title: string;
  readonly x?: number;
  readonly y?: number;
  readonly after: Relation[];
}

const root = document.getElementById('root') as HTMLElement;
const large = root.dataset['scale'] === 'L';

function small(): ScaleNode[] {
  const f = fixture({ seed: 1, n: 10_000 });
  const seen = new Set(f.edges.map(([a, b]) => a * f.n + b));
  const r = rng(2);
  while (f.edges.length < 20_000) {
    const b = 1 + Math.floor(r() * (f.n - 1));
    const a = b - 1 - Math.floor(r() * Math.min(b, 60));
    if (!seen.has(a * f.n + b)) {
      seen.add(a * f.n + b);
      f.edges.push([a, b]);
    }
  }
  const out: ScaleNode[] = Array.from({ length: f.n }, (_, i) => ({ id: i, title: `Task ${i}`, after: [] }));
  for (const [source, target] of f.edges) out[target]!.after.push({ source });
  return out;
}

const COLS = 400;
function big(): ScaleNode[] {
  return Array.from({ length: 100_000 }, (_, i) => {
    const col = i % COLS;
    const after: Relation[] = [];
    if (col > 0) after.push({ source: i - 1 });
    if (i >= COLS) after.push({ source: i - COLS, kind: 'up' });
    return Object.freeze({ id: i, title: `Node ${i}`, x: col * 240 - 48_000, y: Math.floor(i / COLS) * 120 - 15_000, after });
  });
}

const store = createStore<ScaleNode>({ getId: (n) => n.id, records: large ? big() : small() });
const txs: { origin: string; records: number }[] = [];
store.subscribe((tx) => txs.push({ origin: tx.origin, records: tx.changes.length }));
const fields = { id: (n: ScaleNode) => n.id, edges: listEdges(store, (n) => n.id, 'after'), ...(large && { position: { x: 'x', y: 'y' } as const }) };
const log = { created: 0, destroyed: 0 };

performance.mark('fs:render-start');
const graph = createGraph(root, {
  store,
  fields,
  label: large ? 'Task network, 100,000 nodes' : 'Task network, 10,000 nodes',
  node: (el) => {
    log.created++;
    return { update: (n) => void (el.textContent = n.title), destroy: () => void log.destroyed++ };
  },
});
void root.offsetHeight;
performance.mark('fs:first-render');

/** The layout the view drew at S: `layered` on the same nodes (default 160 x 48) and edges, in the same order. */
function expected() {
  const read = readGraph(store, fields);
  const layout = layered({ nodes: read.nodes.map((id) => ({ id, width: 160, height: 48 })), edges: read.edges });
  return { nodes: [...layout.nodes], edges: [...layout.edges].map(([id, p]) => [id, p.points]) };
}

Object.assign(window, { graph, store, log, txs, expected });
