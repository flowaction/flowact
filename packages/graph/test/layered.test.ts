import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layered, type GraphLayout, type LayoutGraph, type NodeBox, type Point } from '@flowact/graph';
import { relaxShifts } from '../src/layered.ts';

// The seed-fixed 1,000-task fixture the crossing bounds below hold for, and a counter that reads the drawn edge paths.
const probe: {
  fixture(options: { seed: number; cyclic?: boolean }): { n: number; edges: [number, number][] };
  pathCrossings(paths: readonly (readonly Point[])[]): number;
} = await import(new URL('../../../tools/pert-layout-probe.mjs', import.meta.url).href);
const drawnCrossings = (graph: LayoutGraph, layout: GraphLayout) => probe.pathCrossings(graph.edges.map((e) => layout.edges.get(e.id)!.points));

/** The probe fixture as layout input, node sizes varied so the layout has to place more than unit boxes. */
function pert(cyclic: boolean): LayoutGraph {
  const f = probe.fixture({ seed: 1, cyclic });
  return {
    nodes: Array.from({ length: f.n }, (_, i) => ({ id: i, width: 30 + (i % 5) * 10, height: 20 + (i % 3) * 10 })),
    edges: f.edges.map(([source, target], i) => ({ id: `e${i}`, source, target })),
  };
}

const small = (ends: string, size = { width: 40, height: 20 }): LayoutGraph => {
  const pairs = ends.split(' ').map((p) => p.split('-') as [string, string]);
  const ids = [...new Set(pairs.flat())];
  return { nodes: ids.map((id) => ({ id, ...size })), edges: pairs.map(([source, target]) => ({ id: `${source}-${target}`, source, target })) };
};

const mid = (b: NodeBox, side: 'top' | 'bottom'): Point => ({ x: b.x + b.width / 2, y: side === 'top' ? b.y : b.y + b.height });

/** Weakly connected parts, each with its nodes and edges in input order. */
function parts(graph: LayoutGraph): LayoutGraph[] {
  const root = new Map(graph.nodes.map((v) => [v.id, v.id]));
  const find = (v: string | number): string | number => (root.get(v) === v ? v : find(root.get(v)!));
  for (const e of graph.edges) root.set(find(e.source), find(e.target));
  const ids = [...new Set(graph.nodes.map((v) => find(v.id)))];
  return ids.map((r) => ({ nodes: graph.nodes.filter((v) => find(v.id) === r), edges: graph.edges.filter((e) => find(e.source) === r) }));
}

/** Points 2k of a `layered` path: one per layer it runs along, at the x of that run. */
const runs = (points: readonly Point[]) => points.filter((_, i) => i % 2 === 0);

/**
 * Crossings of a layered drawing with layers stacked down, read from the result only: within one weakly connected part
 * a node's layer is its center y, an edge path runs along each layer it passes (`runs`), and two edges between the
 * same two layers cross when their x order flips. Parts sit side by side, so they do not cross each other. Also checks
 * each path has two points per layer it passes, plus two.
 */
function crossings(graph: LayoutGraph, layout: GraphLayout): number {
  return parts(graph).reduce((sum, part) => sum + partCrossings(part, layout), 0);
}

function partCrossings(graph: LayoutGraph, layout: GraphLayout): number {
  const center = (id: string | number) => { const b = layout.nodes.get(id)!; return b.y + b.height / 2; };
  const layers = [...new Set(graph.nodes.map((v) => center(v.id)))].sort((a, b) => a - b);
  const gaps = new Map<number, [number, number][]>();
  for (const e of graph.edges) {
    const from = layers.indexOf(center(e.source)), to = layers.indexOf(center(e.target)), step = Math.sign(to - from);
    assert.equal(layout.edges.get(e.id)!.points.length, 2 * Math.abs(to - from) + 2, `edge ${e.id} has two points per layer gap, plus two`);
    const points = runs(layout.edges.get(e.id)!.points);
    for (let k = 0; k + 1 < points.length; k++) {
      const [p, q] = step > 0 ? [points[k]!, points[k + 1]!] : [points[k + 1]!, points[k]!];
      const gap = Math.min(from + k * step, from + (k + 1) * step);
      gaps.set(gap, [...(gaps.get(gap) ?? []), [p.x, q.x]]);
    }
  }
  let total = 0;
  for (const segments of gaps.values()) {
    for (let i = 0; i < segments.length; i++) for (let j = i + 1; j < segments.length; j++) {
      const [a, b] = [segments[i]!, segments[j]!];
      if ((a[0] - b[0]) * (a[1] - b[1]) < 0) total++;
    }
  }
  return total;
}

/** Nodes of one layer keep the node gap between their boxes, and every box and point lies in width x height. */
function assertDrawing(graph: LayoutGraph, layout: GraphLayout, gap = 24) {
  const rows = new Map<number, NodeBox[]>();
  for (const b of layout.nodes.values()) {
    const key = b.y + b.height / 2;
    rows.set(key, [...(rows.get(key) ?? []), b]);
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= layout.width && b.y + b.height <= layout.height, 'box inside');
  }
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) assert.ok(row[i]!.x - (row[i - 1]!.x + row[i - 1]!.width) >= gap - 1e-9, 'gap between neighbors');
  }
  for (const e of graph.edges) {
    const { points, reversed } = layout.edges.get(e.id)!;
    const [s, t] = [layout.nodes.get(e.source)!, layout.nodes.get(e.target)!];
    // Points run source to target; a reversed edge leaves its source upward.
    assert.ok(onSide(s, reversed ? 'top' : 'bottom', points[0]!), `edge ${e.id} starts on its source border`);
    assert.ok(onSide(t, reversed ? 'bottom' : 'top', points.at(-1)!), `edge ${e.id} ends on its target border`);
    for (const p of points) assert.ok(p.x >= 0 && p.y >= 0 && p.x <= layout.width && p.y <= layout.height, 'point inside');
    assertCrossesNoBox(layout, e.id);
  }
  assertEndsApart(graph, layout);
}

const onSide = (b: NodeBox, side: 'top' | 'bottom', p: Point) => p.y === (side === 'top' ? b.y : b.y + b.height) && p.x >= b.x && p.x <= b.x + b.width;

/**
 * Ends of two kinds (into the node or out of it, and the edge's look) are 12 px apart or more; ends of one
 * kind on a side share one point.
 */
function assertEndsApart(graph: LayoutGraph, layout: GraphLayout) {
  const at = new Map<unknown, { kind: string; p: Point; id: string | number }[]>();
  for (const e of graph.edges) {
    const p = layout.edges.get(e.id)!.points;
    for (const [node, kind, q] of [[e.source, `out ${e.look ?? ''}`, p[0]!], [e.target, `in ${e.look ?? ''}`, p.at(-1)!]] as const) at.set(node, [...(at.get(node) ?? []), { kind, p: q, id: e.id }]);
  }
  for (const [node, ends] of at) for (const a of ends) for (const b of ends) {
    if (a.kind === b.kind) continue;
    const d = Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y);
    assert.ok(d >= 12 - 1e-9, `node ${String(node)}: the ${a.kind} end of ${a.id} and the ${b.kind} end of ${b.id} are ${d} px apart`);
  }
}

/** Every segment of edge `id` is horizontal or vertical and passes through no node box (its ends may touch). */
function assertCrossesNoBox(layout: GraphLayout, id: string | number) {
  const points = layout.edges.get(id as string)!.points;
  for (let k = 1; k < points.length; k++) {
    const [p, q] = [points[k - 1]!, points[k]!];
    assert.ok(p.x === q.x || p.y === q.y, `edge ${id} turns at right angles only`);
    const [x0, x1, y0, y1] = [Math.min(p.x, q.x), Math.max(p.x, q.x), Math.min(p.y, q.y), Math.max(p.y, q.y)];
    for (const [v, b] of layout.nodes) assert.ok(!(x1 > b.x && x0 < b.x + b.width && y1 > b.y && y0 < b.y + b.height), `edge ${id} passes through node ${v}`);
  }
}

test('layout terminates on cyclic input and marks reversed edges', () => {
  const cycle = small('a-b b-c c-a');
  const layout = layered(cycle);
  assert.deepEqual([...layout.edges].map(([id, p]) => [id, p.reversed]), [['a-b', false], ['b-c', false], ['c-a', true]]);
  assert.deepEqual([...layout.nodes.values()].map((b) => b.y), [0, 68, 136]);
  assertDrawing(cycle, layout);

  const graph = pert(true);
  const big = layered(graph);
  assert.equal([...big.edges.values()].filter((p) => p.reversed).length, 1, 'the one cycle of the fixture is broken once');
  assertDrawing(graph, big);
  assert.ok([...layered(pert(false)).edges.values()].every((p) => !p.reversed), 'an acyclic graph reverses nothing');
});

test('a self loop and a two-node cycle lay out without reversing a layering', () => {
  const graph = small('a-a a-b b-a');
  const layout = layered(graph);
  const box = layout.nodes.get('a')!;
  const loop = layout.edges.get('a-a')!;
  assert.equal(loop.reversed, false);
  // The thirds of a 20 px side would be under 12 px apart: the loop's ends sit a quarter of the side in.
  assert.deepEqual(loop.points[0], { x: box.x + box.width, y: box.y + box.height / 4 });
  assert.deepEqual(loop.points.at(-1), { x: box.x + box.width, y: box.y + (3 * box.height) / 4 });
  assert.deepEqual([layout.edges.get('a-b')!.reversed, layout.edges.get('b-a')!.reversed], [false, true]);
  assert.ok(Math.max(...loop.points.map((p) => p.x)) <= layout.width);
});

test('same input yields the same layout', () => {
  const graph = pert(true);
  assert.deepEqual(layered(graph), layered(pert(true)));
  assert.deepEqual(layered(small('a-b a-c b-d c-d')), layered(small('a-b a-c b-d c-d')));
});

test('1,000-node fixture: the drawn crossings stay within their bounds', () => {
  // The bounds are the network simplex layers drawn with right-angled edges, the reversed edge's ends apart from the
  // others and lines into one node sharing a track.
  for (const [cyclic, bound] of [[false, 2860], [true, 2750]] as const) {
    const graph = pert(cyclic);
    const layout = layered(graph);
    const count = drawnCrossings(graph, layout);
    assert.ok(count <= bound, `${cyclic ? 'cyclic' : 'acyclic'}: ${count} crossings, bound ${bound}`);
    assertDrawing(graph, layout);
  }
});

/** Edge spans summed: a path has two points per layer gap it passes, plus two (`partCrossings` checks it), a self loop none. */
const totalSpan = (graph: LayoutGraph, layout: GraphLayout) =>
  graph.edges.reduce((sum, e) => sum + (e.source === e.target ? 0 : (layout.edges.get(e.id)!.points.length - 2) / 2), 0);

test('layers give the least total edge span, every edge at least one layer long', () => {
  // x waits only on d, so it sits one layer above d (span 4; layers from the sources would give x layer 0 and 6). w
  // has one edge in and two out, so it sits as low as d allows (span 9 at w on layer 2; 10 on layer 1).
  for (const [ends, least] of [['a-b b-c c-d x-d', 4], ['a-b b-c c-d d-e a-w w-d w-e', 9]] as const) {
    const graph = small(ends);
    const layout = layered(graph);
    assert.equal(totalSpan(graph, layout), least, ends);
    assert.equal(crossings(graph, layout), 0, ends);
    assertDrawing(graph, layout);
  }
});

test('a node with as many edges in as out takes the layer with fewer nodes', () => {
  // x may sit on b's layer, with p and q, or on c's layer alone: the total span is 8 either way.
  const graph = small('a-b b-c c-d a-x x-d a-p a-q');
  const layout = layered(graph);
  const center = (id: string) => { const b = layout.nodes.get(id)!; return b.y + b.height / 2; };
  assert.equal(totalSpan(graph, layout), 8);
  assert.equal(center('x'), center('c'));
  assert.deepEqual(['b', 'p', 'q'].map(center), Array(3).fill(center('b')));
});

test('crossing reduction untangles a crossed pair', () => {
  // Input order puts c under b and d under a, so the first order crosses; the sweeps must uncross it.
  const graph = small('a-d b-c');
  const layout = layered({ nodes: ['a', 'b', 'c', 'd'].map((id) => ({ id, width: 40, height: 20 })), edges: graph.edges });
  assert.equal(crossings(graph, layout), 0);
});

test('right direction lays out the down layout of the turned nodes with x and y swapped', () => {
  const graph: LayoutGraph = { nodes: ['a', 'b', 'c', 'd'].map((id, i) => ({ id, width: 40 + 10 * i, height: 20 + 4 * i })), edges: small('a-b a-c b-d c-d d-a').edges };
  const turned: LayoutGraph = { nodes: graph.nodes.map((v) => ({ ...v, width: v.height, height: v.width })), edges: graph.edges };
  const right = layered(graph, { direction: 'right' }), down = layered(turned);
  const swap = (p: Point) => ({ x: p.y, y: p.x });
  for (const [id, b] of down.nodes) assert.deepEqual(right.nodes.get(id), { ...swap(b), width: b.height, height: b.width });
  for (const [id, p] of down.edges) assert.deepEqual(right.edges.get(id), { points: p.points.map(swap), reversed: p.reversed });
  assert.deepEqual([right.width, right.height], [down.height, down.width]);
});

test('gaps set the space between neighbors and between layers', () => {
  const layout = layered(small('a-b a-c'), { nodeGap: 10, layerGap: 5 });
  const [a, b, c] = ['a', 'b', 'c'].map((id) => layout.nodes.get(id)!);
  assert.equal(b!.y - (a!.y + a!.height), 5);
  assert.equal(c!.x - (b!.x + b!.width), 10);
  assert.deepEqual(layered({ nodes: [], edges: [] }), { nodes: new Map(), edges: new Map(), parents: new Map(), width: 0, height: 0 });
});

test('layered refuses input it cannot place', () => {
  assert.throws(() => layered({ nodes: [{ id: 'a', width: 1, height: 1 }], edges: [{ id: 'x', source: 'a', target: 'z' }] }), RangeError);
  assert.throws(() => layered({ nodes: [{ id: 'a', width: 1, height: 1 }, { id: 'a', width: 1, height: 1 }], edges: [] }), RangeError);
  assert.throws(() => layered({ nodes: [{ id: 'a', width: Number.NaN, height: 1 }], edges: [] }), RangeError);
  assert.throws(() => layered(small('a-b'), { nodeGap: -1 }), RangeError);
});

const overlaps = (a: NodeBox, b: NodeBox) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('nodes with a position field keep their coordinates', () => {
  // Every 7th node of the 1,000-node fixture is fixed, scattered over the area the free nodes would take.
  const base = pert(false);
  const graph: LayoutGraph = { nodes: base.nodes.map((v, i) => (i % 7 ? v : { ...v, fixed: { x: (i * 37) % 900, y: (i * 53) % 600 } })), edges: base.edges };
  const layout = layered(graph);
  const pinned = graph.nodes.filter((v) => v.fixed), free = graph.nodes.filter((v) => !v.fixed);
  for (const v of pinned) assert.deepEqual(layout.nodes.get(v.id), { ...v.fixed, width: v.width, height: v.height }, `node ${v.id} keeps its corner`);

  // Only the free nodes are laid out: the layered layout of the free part alone, each weakly connected part of it that
  // overlaps a fixed box moved along the layers to start one layer gap past the farthest fixed box, the others in place.
  const isFree = new Set(free.map((v) => v.id));
  const loose: LayoutGraph = { nodes: free, edges: graph.edges.filter((e) => isFree.has(e.source) && isFree.has(e.target)) };
  const alone = layered(loose);
  const start = Math.max(...pinned.map((v) => v.fixed!.y + v.height)) + 48;
  let moved = 0, kept = 0;
  for (const part of parts(loose)) {
    const hit = part.nodes.some((v) => pinned.some((p) => overlaps(alone.nodes.get(v.id)!, layout.nodes.get(p.id)!)));
    const top = Math.min(...part.nodes.map((v) => alone.nodes.get(v.id)!.y));
    const shift = hit ? start - top : 0;
    for (const v of part.nodes) { const b = alone.nodes.get(v.id)!; assert.deepEqual(layout.nodes.get(v.id), { ...b, y: b.y + shift }, `node ${v.id}`); }
    if (hit) moved++; else kept++;
  }
  assert.ok(moved > 0 && kept > 0, `${moved} parts moved past the fixed boxes, ${kept} stayed`);
  for (const v of free) for (const p of pinned) assert.ok(!overlaps(layout.nodes.get(v.id)!, layout.nodes.get(p.id)!), `free ${v.id} clear of fixed ${p.id}`);

  // An edge with a fixed end runs between the facing sides in source to target order, turning across halfway down,
  // and each kind of end on a side has its own point.
  for (const e of graph.edges) {
    if (isFree.has(e.source) && isFree.has(e.target)) continue;
    const [s, t] = [layout.nodes.get(e.source)!, layout.nodes.get(e.target)!];
    const forward = s.y + s.height / 2 <= t.y + t.height / 2;
    const { points, reversed } = layout.edges.get(e.id)!;
    assert.ok(!reversed && onSide(s, forward ? 'bottom' : 'top', points[0]!) && onSide(t, forward ? 'top' : 'bottom', points.at(-1)!), `edge ${e.id} runs between the facing sides`);
    for (let k = 1; k < points.length; k++) assert.ok(points[k - 1]!.x === points[k]!.x || points[k - 1]!.y === points[k]!.y, `edge ${e.id} turns at right angles`);
  }
  assertEndsApart(graph, layout);
  assert.equal(layout.edges.size, graph.edges.length);
  for (const b of layout.nodes.values()) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= layout.width && b.y + b.height <= layout.height, 'box inside');
});

test('lines into one node share a track and part at a T, 16 px or more before the arrowhead', () => {
  const layout = layered(small('a-d b-d c-d a-e'));
  const turn = (id: string) => layout.edges.get(id)!.points.filter((p, k, all) => k > 0 && k < all.length - 1).map((p) => p.y);
  const d = layout.nodes.get('d')!;
  const bent = ['a-d', 'b-d', 'c-d'].filter((id) => new Set(layout.edges.get(id)!.points.map((p) => p.x)).size > 1);
  // Lines from the left and from the right of d run opposite ways, so at most one track each way.
  assert.ok(new Set(bent.flatMap(turn)).size <= 2, `tracks into d: ${[...new Set(bent.flatMap(turn))].join(', ')}`);
  for (const id of bent) assert.ok(d.y - turn(id).at(-1)! >= 16, `${id}: ${d.y - turn(id).at(-1)!} px after its last turn`);
});

test('a fixed node away from the laid out part leaves it in place', () => {
  const graph: LayoutGraph = { nodes: ['a', 'b', 'c', 'd'].map((id) => ({ id, width: 40, height: 20, ...(id === 'b' && { fixed: { x: -100, y: -50 } }) })), edges: small('a-b b-c c-d b-b').edges };
  const layout = layered(graph);
  const isolated = layered({ nodes: [{ id: 'a', width: 40, height: 20 }, ...small('c-d').nodes], edges: small('c-d').edges });
  for (const id of ['a', 'c', 'd']) assert.deepEqual(layout.nodes.get(id), isolated.nodes.get(id));
  assert.deepEqual(layout.edges.get('c-d'), isolated.edges.get('c-d'));
  assert.deepEqual(layout.nodes.get('b'), { x: -100, y: -50, width: 40, height: 20 });
  // b's bottom holds the end of a-b and the start of b-c, 12 px apart around its middle.
  assert.deepEqual(layout.edges.get('a-b')!.points, [{ x: 20, y: 0 }, { x: 20, y: -12 }, { x: -86, y: -12 }, { x: -86, y: -30 }], 'a leaves upward to the fixed node above it');
  assert.notEqual(layout.edges.get('b-c')!.points[1]!.y, layout.edges.get('a-b')!.points[1]!.y, 'b-c, which goes the other way, turns on a line of its own');
  assert.deepEqual(layout.edges.get('b-c')!.points[0], { x: -74, y: -30 }, 'b-c leaves b beside it');
  assert.equal(layout.edges.get('b-b')!.points[0]!.x, -60, 'a self loop on a fixed node starts on its far side');
  // The extent reaches back to the fixed node at negative coordinates.
  assert.deepEqual([layout.width, layout.height], [isolated.width + 100, isolated.height + 50]);
});

test('a fixed value that is not two finite numbers lays the node out', () => {
  const plain = small('a-b b-c');
  const broken: LayoutGraph = { nodes: plain.nodes.map((v) => ({ ...v, fixed: { x: Number.NaN, y: v.id === 'b' ? 0 : Infinity } })), edges: plain.edges };
  assert.deepEqual(layered(broken), layered(plain));
});

test('right direction moves the laid out part along x past fixed boxes', () => {
  const graph: LayoutGraph = { nodes: ['a', 'b', 'c'].map((id) => ({ id, width: 40, height: 20, ...(id === 'c' && { fixed: { x: 0, y: 0 } }) })), edges: small('a-b').edges };
  const layout = layered(graph, { direction: 'right', layerGap: 10 });
  assert.deepEqual(layout.nodes.get('a'), { x: 50, y: 0, width: 40, height: 20 });
  assert.deepEqual(layout.nodes.get('b'), { x: 100, y: 0, width: 40, height: 20 });
  assert.deepEqual(layout.nodes.get('c'), { x: 0, y: 0, width: 40, height: 20 });
});

test('class shift relaxation stops with an error when the constraints never settle', () => {
  // shift[0] <= shift[1] - 1 and shift[1] <= shift[0] - 1: a constraint cycle a proper layering never makes.
  assert.throws(() => relaxShifts([0, 1, -1, 1, 0, -1], 2, 2), /did not settle in 3 passes/);
  // A chain settles: shift[0] <= shift[1] - 2, shift[1] <= shift[2] - 3, class 2 unshifted.
  assert.deepEqual([...relaxShifts([0, 1, -2, 1, 2, -3], 3, 3)], [-5, -3, Infinity]);
});

test('adding one edge leaves unconnected node coordinates unchanged', () => {
  // Unconnected: outside the weakly connected part that holds the new edge's ends once it is added.
  const graph = pert(false);
  const before = layered(graph);
  const [giant, ...rest] = parts(graph).sort((a, b) => b.nodes.length - a.nodes.length);
  assert.equal(giant!.nodes.length, 970, 'the fixture has one 970-node part and 23 small ones');
  const pair = rest.filter((p) => p.nodes.length === 1).slice(0, 2).map((p) => p.nodes[0]!.id);
  const edits: [string, LayoutGraph, (id: string | number) => boolean][] = [
    ['inside the large part', { nodes: graph.nodes, edges: [...graph.edges, { id: 'new', source: 100, target: 900 }] }, (id) => giant!.nodes.some((v) => v.id === id)],
    ['joining two lone nodes', { nodes: graph.nodes, edges: [...graph.edges, { id: 'new', source: pair[0]!, target: pair[1]! }] }, (id) => pair.includes(id)],
  ];
  for (const [what, edited, touched] of edits) {
    const after = layered(edited, { previous: before });
    const still = graph.nodes.filter((v) => !touched(v.id));
    assert.ok(still.length >= 30, what);
    for (const v of still) assert.deepEqual(after.nodes.get(v.id), before.nodes.get(v.id), `${what}: node ${v.id} keeps its box`);
    for (const e of graph.edges) if (!touched(e.source)) assert.deepEqual(after.edges.get(e.id), before.edges.get(e.id), `${what}: edge ${e.id} keeps its path`);
    assertDrawing(edited, after);
  }
  assert.deepEqual(layered(graph, { previous: before }), before, 'no edit keeps the whole drawing');
});

test('with fixed nodes and previous, adding one edge leaves unconnected node coordinates unchanged', () => {
  // Every 7th node of the 1,000-node fixture is fixed just past the far side of the free drawing, where a part sent to
  // the row end lands on fixed boxes.
  const base = pert(false);
  const isFree = (id: string | number) => Number(id) % 7 !== 0;
  const loose: LayoutGraph = { nodes: base.nodes.filter((v) => isFree(v.id)), edges: base.edges.filter((e) => isFree(e.source) && isFree(e.target)) };
  const edge = layered(loose).width + 24;
  const graph: LayoutGraph = { nodes: base.nodes.map((v, i) => (isFree(i) ? v : { ...v, fixed: { x: edge + ((i * 37) % 900), y: (i * 53) % 600 } })), edges: base.edges };
  const before = layered(graph);
  const ps = parts(loose).sort((a, b) => a.nodes.length - b.nodes.length);
  const giant = ps.at(-1)!, lone = ps.find((p) => p.nodes.length === 1)!.nodes[0]!.id, pair = ps.find((p) => p.nodes.length === 2)!;
  const head = pair.nodes.find((v) => !pair.edges.some((e) => e.target === v.id))!.id;
  const edits: [string, LayoutGraph['edges'][number], (id: string | number) => boolean][] = [
    // The part grows upward, so it does not fit at its earlier corner and goes to the row end.
    ['sending a part to the row end', { id: 'new', source: lone, target: head }, (id) => id === lone || pair.nodes.some((v) => v.id === id)],
    ['inside the large part', { id: 'new', source: 100, target: 900 }, (id) => giant.nodes.some((v) => v.id === id)],
  ];
  const pinned = graph.nodes.filter((v) => v.fixed);
  for (const [what, added, touched] of edits) {
    const after = layered({ nodes: graph.nodes, edges: [...graph.edges, added] }, { previous: before });
    const still = loose.nodes.filter((v) => !touched(v.id));
    assert.ok(still.length >= 30, what);
    for (const v of still) assert.deepEqual(after.nodes.get(v.id), before.nodes.get(v.id), `${what}: node ${v.id} keeps its box`);
    for (const v of pinned) assert.deepEqual(after.nodes.get(v.id), before.nodes.get(v.id), `${what}: fixed ${v.id} keeps its corner`);
    for (const v of loose.nodes) for (const p of pinned) assert.ok(!overlaps(after.nodes.get(v.id)!, after.nodes.get(p.id)!), `${what}: free ${v.id} clear of fixed ${p.id}`);
  }
});

test('with previous, a resized node keeps its part in its place in the row', () => {
  // The graph view's ?layered page: 30 chains of ten 160 x 48 nodes. Node 2 grows to 170 x 58, so its chain is wider
  // than the gap to the next chain allows.
  const graph: LayoutGraph = {
    nodes: Array.from({ length: 300 }, (_, i) => ({ id: i, width: 160, height: 48 })),
    edges: Array.from({ length: 300 }, (_, i) => i).filter((i) => i % 10).map((i) => ({ id: `${i}:0`, source: i - 1, target: i })),
  };
  for (const direction of ['down', 'right'] as const) {
    const before = layered(graph, { direction });
    const resized: LayoutGraph = { nodes: graph.nodes.map((v) => (v.id === 2 ? { ...v, width: 170, height: 58 } : v)), edges: graph.edges };
    const after = layered(resized, { direction, previous: before });
    const across = (l: GraphLayout, id: number) => { const b = l.nodes.get(id)!; return direction === 'down' ? b.x : b.y; };
    const start = (l: GraphLayout, chain: number) => Math.min(...Array.from({ length: 10 }, (_, i) => across(l, chain * 10 + i)));
    assert.equal(start(after, 0), start(before, 0), `${direction}: the resized chain keeps its earlier start`);
    const order = (l: GraphLayout) => Array.from({ length: 30 }, (_, c) => c).sort((a, b) => start(l, a) - start(l, b));
    assert.deepEqual(order(after), order(before), `${direction}: the chains keep their order in the row`);
    // The chains past it move across by one amount, so they keep their drawing.
    const d = across(after, 10) - across(before, 10);
    assert.ok(d > 0, `${direction}: the next chain makes room`);
    for (let v = 10; v < 300; v++) {
      const [b, a] = [before.nodes.get(v)!, after.nodes.get(v)!];
      assert.deepEqual(a, direction === 'down' ? { ...b, x: b.x + d } : { ...b, y: b.y + d }, `${direction}: node ${v}`);
    }
    if (direction === 'down') assertDrawing(resized, after);
  }
});

/** Pairs of nodes of `graph` whose boxes in `layout` overlap, two fixed nodes left out. */
function overlapping(graph: LayoutGraph, layout: GraphLayout): [string | number, string | number][] {
  const out: [string | number, string | number][] = [];
  for (let i = 0; i < graph.nodes.length; i++) {
    for (let j = i + 1; j < graph.nodes.length; j++) {
      const [a, b] = [graph.nodes[i]!, graph.nodes[j]!];
      if (!(a.fixed && b.fixed) && overlaps(layout.nodes.get(a.id)!, layout.nodes.get(b.id)!)) out.push([a.id, b.id]);
    }
  }
  return out;
}

test('with previous, two resized chains in one call keep their places in the row without overlap', () => {
  // The ?layered page's 30 chains. Node 2 grows to 600 and node 22 to 300 across the layers: the first push moves
  // chain 2's earlier place, and the second push has to start from there.
  const graph: LayoutGraph = {
    nodes: Array.from({ length: 300 }, (_, i) => ({ id: i, width: 160, height: 48 })),
    edges: Array.from({ length: 300 }, (_, i) => i).filter((i) => i % 10).map((i) => ({ id: `${i}:0`, source: i - 1, target: i })),
  };
  for (const direction of ['down', 'right'] as const) {
    const before = layered(graph, { direction });
    const wide = (id: string | number) => (id === 2 ? 600 : id === 22 ? 300 : undefined);
    const resized: LayoutGraph = {
      nodes: graph.nodes.map((v) => { const w = wide(v.id); return w === undefined ? v : direction === 'down' ? { ...v, width: w } : { ...v, height: w }; }),
      edges: graph.edges,
    };
    const after = layered(resized, { direction, previous: before });
    assert.deepEqual(overlapping(resized, after), [], `${direction}: no two nodes overlap`);
    const across = (l: GraphLayout, id: number) => { const b = l.nodes.get(id)!; return direction === 'down' ? b.x : b.y; };
    const start = (l: GraphLayout, chain: number) => Math.min(...Array.from({ length: 10 }, (_, i) => across(l, chain * 10 + i)));
    const order = (l: GraphLayout) => Array.from({ length: 30 }, (_, c) => c).sort((a, b) => start(l, a) - start(l, b));
    assert.deepEqual(order(after), order(before), `${direction}: the chains keep their order in the row`);
    if (direction === 'down') assertDrawing(resized, after);
  }
});

test('with previous, random edits that resize one to four nodes leave no two nodes overlapping', () => {
  let s = 11;
  const rand = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), int = (n: number) => Math.floor(rand() * n);
  for (let t = 0; t < 400; t++) {
    const n = 20 + int(60), direction = t % 2 ? 'down' : 'right';
    let nodes: LayoutGraph['nodes'] = Array.from({ length: n }, (_, i) => ({ id: i, width: 20 + int(5) * 10, height: 20 + int(3) * 10 }));
    const edges = Array.from({ length: Math.ceil(n * 0.7) }, (_, i) => ({ id: `e${i}`, source: int(n), target: int(n) })).filter((e) => e.source !== e.target);
    // Half the graphs have fixed nodes: the free nodes are laid out with `previous` on their own, then placed around them.
    if (t % 4 < 2) { const pre = layered({ nodes, edges }, { direction }); nodes = nodes.map((v) => (rand() < 0.1 ? { ...v, fixed: { x: int(pre.width + 50), y: int(pre.height + 50) } } : v)); }
    const before = layered({ nodes, edges }, { direction });
    const pick = new Set(Array.from({ length: 1 + int(4) }, () => int(n))), big = rand() < 0.5;
    const resized: LayoutGraph = {
      nodes: nodes.map((v) => (pick.has(v.id as number) ? { ...v, width: Math.max(5, v.width + (big ? 50 + int(400) : int(60) - 30)), height: Math.max(5, v.height + int(40) - 10) } : v)),
      edges: rand() < 0.3 ? [...edges, { id: 'new', source: int(n), target: int(n) }] : edges,
    };
    const after = layered(resized, { direction, previous: before });
    assert.deepEqual(overlapping(resized, after), [], `graph ${t}, ${direction}, nodes ${[...pick].join(' ')} resized: no two nodes overlap`);
  }
});

test('with previous, old nodes of the edited part keep their order within a row', () => {
  // Pairs of old nodes that share a row before and after the edit; the earlier across order seeds the new one.
  const graph = pert(false);
  const before = layered(graph);
  for (const [source, target] of [[100, 900], [5, 600], [300, 301]] as const) {
    const edited = { nodes: graph.nodes, edges: [...graph.edges, { id: 'new', source, target }] };
    const after = layered(edited, { previous: before });
    const rows = new Map<string, NodeBox[][]>();
    for (const v of graph.nodes) {
      const [b, a] = [before.nodes.get(v.id)!, after.nodes.get(v.id)!];
      const key = `${b.y + b.height / 2} ${a.y + a.height / 2}`;
      rows.set(key, [...(rows.get(key) ?? []), [b, a]]);
    }
    let flips = 0;
    for (const row of rows.values()) for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) {
      if ((row[i]![0]!.x - row[j]![0]!.x) * (row[i]![1]!.x - row[j]![1]!.x) < 0) flips++;
    }
    assert.equal(flips, 0, `edge ${source}->${target}: order flips among old same-row pairs`);
    assertDrawing(edited, after);
  }
});

test('with previous, a part laid out again with the same edges keeps its crossings', () => {
  // Resizing one node lays the 970-node part out again from the earlier order, dummies where their earlier runs were;
  // the sweeps replace that order only by one with fewer crossings.
  const graph = pert(false);
  const before = layered(graph);
  const resized: LayoutGraph = { nodes: graph.nodes.map((v) => (v.id === 500 ? { ...v, width: v.width + 1 } : v)), edges: graph.edges };
  const after = layered(resized, { previous: before });
  assert.notDeepEqual(after.nodes.get(500), before.nodes.get(500));
  assert.ok(crossings(resized, after) <= crossings(graph, before));
});

test('with previous, an edit that grows a part upward keeps the drawing inside', () => {
  const graph = small('a-b');
  const edited = small('r-a a-b');
  const after = layered(edited, { previous: layered(graph) });
  assertDrawing(edited, after);
  assert.deepEqual(after, layered(edited), 'the part does not fit at its earlier corner, so it is placed as new');
});

test('with previous, a retargeted edge or a resized node is laid out again', () => {
  const graph = small('a-b a-c');
  const before = layered(graph);
  const retargeted: LayoutGraph = { nodes: graph.nodes, edges: [graph.edges[0]!, { ...graph.edges[1]!, target: 'b' }] };
  const after = layered(retargeted, { previous: before });
  assertDrawing(retargeted, after);
  assert.notDeepEqual(after.edges.get('a-c'), before.edges.get('a-c'), 'same edge id, new end: the old path is not reused');

  const resized: LayoutGraph = { nodes: graph.nodes.map((v) => (v.id === 'b' ? { ...v, width: 80 } : v)), edges: graph.edges };
  const grown = layered(resized, { previous: before });
  assert.equal(grown.nodes.get('b')!.width, 80, 'a resized node does not keep its old box');
  assertDrawing(resized, grown);
});

test('the dummies of a long edge share one x', () => {
  const graph = small('a-b b-c c-d a-d');
  const points = runs(layered(graph).edges.get('a-d')!.points).slice(1, -1);
  assert.equal(points.length, 2);
  assert.equal(points[0]!.x, points[1]!.x);
  // On the fixture every edge with two or more dummies is one straight vertical run between its end segments.
  for (const cyclic of [false, true]) {
    const long = [...layered(pert(cyclic)).edges.values()].map((p) => runs(p.points).slice(1, -1)).filter((d) => d.length >= 2);
    assert.equal(long.length, cyclic ? 151 : 150);
    assert.ok(long.every((d) => d.every((q) => q.x === d[0]!.x)), `${cyclic ? 'cyclic' : 'acyclic'}: dummies of a long edge share one x`);
  }
});

test('on a node side only ends alike share a point; ends of two kinds keep 12 px apart', () => {
  // Into c: two plain edges, one with the look `critical`; out of c to e, and e back to c, which the cycle break turns
  // so its end lands on c's bottom beside the start of c-e.
  const graph: LayoutGraph = {
    nodes: ['a', 'b', 'd', 'c', 'e'].map((id) => ({ id, width: 120, height: 40 })),
    edges: [
      { id: 'a-c', source: 'a', target: 'c', look: 'critical' },
      { id: 'b-c', source: 'b', target: 'c' },
      { id: 'd-c', source: 'd', target: 'c' },
      { id: 'c-e', source: 'c', target: 'e' },
      { id: 'e-c', source: 'e', target: 'c' },
    ],
  };
  for (const direction of ['down', 'right'] as const) {
    const layout = layered(graph, { direction });
    const end = (id: string) => layout.edges.get(id)!.points.at(-1)!;
    assert.deepEqual(end('b-c'), end('d-c'), `${direction}: plain ends into c share one point`);
    assert.ok(Math.hypot(end('a-c').x - end('b-c').x, end('a-c').y - end('b-c').y) >= 12, `${direction}: the critical end has its own point`);
    assertEndsApart(graph, layout);
    for (const e of graph.edges) assertCrossesNoBox(layout, e.id);
  }
  // Containers, fixed nodes and lanes move the ends their paths bring apart too.
  const boxed: LayoutGraph = { nodes: [...graph.nodes.map((v) => (v.id === 'a' ? v : { ...v, parent: 'g' })), { id: 'g', width: 120, height: 20 }], edges: graph.edges };
  assertEndsApart(boxed, layered(boxed, { container: (id) => (id === 'g' ? 'group' : undefined) }));
  const pinned: LayoutGraph = { nodes: graph.nodes.map((v) => (v.id === 'a' ? { ...v, fixed: { x: 400, y: 0 } } : v)), edges: graph.edges };
  assertEndsApart(pinned, layered(pinned));
});

test('with previous, an edge whose look changed is laid out again, so its end leaves the others', () => {
  const graph: LayoutGraph = { nodes: ['a', 'b', 'c'].map((id) => ({ id, width: 120, height: 40 })), edges: [{ id: 'a-c', source: 'a', target: 'c' }, { id: 'b-c', source: 'b', target: 'c' }] };
  const before = layered(graph);
  assert.deepEqual(before.edges.get('a-c')!.points.at(-1), before.edges.get('b-c')!.points.at(-1));
  const marked: LayoutGraph = { nodes: graph.nodes, edges: [{ ...graph.edges[0]!, look: 'critical' }, graph.edges[1]!] };
  const after = layered(marked, { previous: before });
  assert.notDeepEqual(after.edges.get('a-c')!.points.at(-1), after.edges.get('b-c')!.points.at(-1));
  assertEndsApart(marked, after);
});
