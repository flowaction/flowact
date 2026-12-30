import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import { createStore, type Id, type Relation } from '@flowact/data';
import { layered, listEdges, orthogonal, storeEdges, tree, type GraphLayout, type LayoutGraph } from '@flowact/graph';
import { selfLoop } from '../src/layered.ts';
import { edgesIn, nodesIn, sceneOf } from '../src/view/scene.ts';

interface N {
  readonly id: Id;
  readonly x?: number;
  readonly y?: number;
  readonly w?: number;
  readonly after?: readonly Relation[];
}

const SIZE = { width: 100, height: 40 };

function graph(records: N[]) {
  const store = createStore<N>({ getId: (n) => n.id, records });
  return sceneOf(store, { id: (n) => n.id, edges: listEdges(store, (n) => n.id, 'after'), position: { x: 'x', y: 'y' }, size: { width: 'w', height: 'w' } }, SIZE);
}

test('a node with a position value is drawn there; a size value replaces the default size', () => {
  const s = graph([{ id: 'a', x: 10, y: 20 }, { id: 'b', x: 300, y: 0, w: 60 }]);
  assert.deepEqual(s.layout.nodes.get('a'), { x: 10, y: 20, width: 100, height: 40 });
  assert.deepEqual(s.layout.nodes.get('b'), { x: 300, y: 0, width: 60, height: 60 });
  assert.deepEqual([s.layout.width, s.layout.height, s.origin], [360, 60, { x: 0, y: 0 }]);
});

test('without position values every box and edge path is the layered layout of the same graph', () => {
  const s = graph([{ id: 'a' }, { id: 'b', after: [{ source: 'a' }] }, { id: 'c', after: [{ source: 'a' }, { source: 'b' }] }]);
  const want = layered({ nodes: ['a', 'b', 'c'].map((id) => ({ id, ...SIZE })), edges: [{ id: 'b:0', source: 'a', target: 'b' }, { id: 'c:0', source: 'a', target: 'c' }, { id: 'c:1', source: 'b', target: 'c' }] });
  assert.deepEqual([...s.layout.nodes], [...want.nodes]);
  assert.deepEqual([...s.layout.edges], [...want.edges]);
});

test('with some position values, positioned nodes stay put and the rest come from layered', () => {
  const s = graph([{ id: 'p', x: 900, y: 900 }, { id: 'a' }, { id: 'b', after: [{ source: 'a' }] }]);
  const want = layered({ nodes: [{ id: 'p', ...SIZE, fixed: { x: 900, y: 900 } }, { id: 'a', ...SIZE }, { id: 'b', ...SIZE }], edges: [{ id: 'b:0', source: 'a', target: 'b' }] });
  assert.deepEqual(s.layout.nodes.get('p'), { x: 900, y: 900, ...SIZE });
  assert.deepEqual([s.layout.nodes.get('a'), s.layout.nodes.get('b')], [want.nodes.get('a'), want.nodes.get('b')]);
});

test('a negative position moves the origin so the whole graph is on the canvas', () => {
  const s = graph([{ id: 'a', x: -50, y: -30 }, { id: 'b', x: 0, y: 0 }]);
  assert.deepEqual(s.origin, { x: 50, y: 30 });
  assert.deepEqual([s.layout.width, s.layout.height], [150, 70]);
});

test('an edge between positioned nodes turns at right angles from the source border to the target border', () => {
  const s = graph([
    { id: 'a', x: 0, y: 0 },
    { id: 'b', x: 300, y: 0, after: [{ source: 'a' }] },
    { id: 'c', x: 0, y: 200, after: [{ source: 'a', kind: 'SS' }] },
    { id: 'd', x: 300, y: 200, after: [{ source: 'a' }] },
    { id: 'e', x: 60, y: 120, after: [{ source: 'a' }] },
  ]);
  assert.deepEqual(s.layout.edges.get('b:0')!.points, [{ x: 100, y: 20 }, { x: 300, y: 20 }]);
  assert.deepEqual(s.layout.edges.get('c:0')!.points, [{ x: 50, y: 40 }, { x: 50, y: 200 }]);
  assert.equal(s.edges.get('c:0')!.kind, 'SS');
  // Between the facing sides of the wider gap, 200 across against 160 down, turning halfway.
  assert.deepEqual(s.layout.edges.get('d:0')!.points, [{ x: 100, y: 20 }, { x: 200, y: 20 }, { x: 200, y: 220 }, { x: 300, y: 220 }]);
  // Boxes that overlap across: down from a's bottom to e's top.
  assert.deepEqual(s.layout.edges.get('e:0')!.points, [{ x: 50, y: 40 }, { x: 50, y: 80 }, { x: 110, y: 80 }, { x: 110, y: 120 }]);
});

test('nodesIn and edgesIn return only what meets the area', () => {
  const records: N[] = [];
  for (let i = 0; i < 100; i++) records.push({ id: i, x: (i % 10) * 200, y: Math.floor(i / 10) * 100, ...(i % 10 ? { after: [{ source: i - 1 }] } : {}) });
  const s = graph(records);
  assert.deepEqual(nodesIn(s, { x: 0, y: 0, width: 250, height: 150 }), [0, 1, 10, 11]);
  assert.deepEqual(nodesIn(s, { x: 1000, y: 500, width: 1, height: 1 }), [55]);
  assert.deepEqual(edgesIn(s, { x: 0, y: 0, width: 350, height: 30 }).sort(), ['1:0', '2:0']);
  assert.deepEqual(edgesIn(s, { x: 5000, y: 0, width: 100, height: 100 }), []);
});

test('after an edge edit the scene keeps the parts the edit did not touch where they were (previous)', () => {
  // Ten chains of five; the edit joins chains 0 and 1, so chains 2 to 9 must keep their boxes and paths.
  const records: N[] = [];
  for (let i = 0; i < 50; i++) records.push(i % 5 ? { id: i, after: [{ source: i - 1 }] } : { id: i });
  const store = createStore<N>({ getId: (n) => n.id, records });
  const fields = { id: (n: N) => n.id, edges: listEdges(store, (n) => n.id, 'after') };
  const before = sceneOf(store, fields, SIZE);
  fields.edges.connect(4, 5);
  const after = sceneOf(store, fields, SIZE, before.laid);
  const kept = (id: Id) => Math.floor(Number(id) / 5) >= 2;
  const moved = [...before.layout.nodes].filter(([id, b]) => kept(id) && JSON.stringify(after.layout.nodes.get(id)) !== JSON.stringify(b)).length;
  assert.equal(moved, 0, 'no node outside the joined chains moves');
  for (const [id, p] of before.layout.edges) if (kept(id.split(':')[0]!)) assert.deepEqual(after.layout.edges.get(id), p, `edge ${id} keeps its path`);
  assert.equal(sceneOf(store, fields, SIZE).layout.nodes.size, 50);
});

test('a self loop on a positioned node is layered\'s loop off its right side, not a zero-length line', () => {
  const s = graph([{ id: 'a', x: 0, y: 0, after: [{ source: 'a' }] }]);
  assert.deepEqual(s.layout.edges.get('a:0'), { points: selfLoop({ x: 0, y: 0, ...SIZE }, false, 24), reversed: false });
  assert.deepEqual(s.layout.edges.get('a:0')!.points.map((p) => p.x), [100, 112, 112, 100]);
});

interface G {
  readonly id: Id;
  readonly parent?: Id;
  readonly after?: readonly Relation[];
}

function grouped(records: G[], collapsed: readonly Id[]) {
  const store = createStore<G>({ getId: (n) => n.id, records });
  return sceneOf(store, { id: (n) => n.id, edges: listEdges(store, (n) => n.id, 'after'), parent: 'parent' }, SIZE, null, new Set(collapsed));
}

const onBorder = (p: { x: number; y: number }, b: { x: number; y: number; width: number; height: number }): boolean =>
  p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height && (p.x === b.x || p.x === b.x + b.width || p.y === b.y || p.y === b.y + b.height);

test('collapsed group gathers its edges at the group border', () => {
  const records: G[] = [
    { id: 'x' },
    { id: 'g' },
    { id: 'm1', parent: 'g', after: [{ source: 'x' }] },
    { id: 'm2', parent: 'g', after: [{ source: 'x' }, { source: 'm1' }] },
    { id: 'y', after: [{ source: 'm2' }, { source: 'g' }] },
  ];
  const open = grouped(records, []);
  assert.deepEqual([...open.groups], [['g', 0]]);
  assert.deepEqual([...open.layout.nodes.keys()], ['x', 'g', 'm1', 'm2', 'y']);
  assert.equal(open.edges.size, 5);

  const s = grouped(records, ['g']);
  assert.deepEqual([...s.groups], [['g', 2]]);
  assert.deepEqual([...s.layout.nodes.keys()], ['x', 'g', 'y']);
  // x->m1 and x->m2 become one x->g; m1->m2 is inside g; m2->y is parallel to the stored g->y.
  assert.deepEqual([...s.edges.values()].map((e) => [e.id, e.source, e.target]), [['m1:0', 'x', 'g'], ['y:1', 'g', 'y']]);
  const g = s.layout.nodes.get('g')!;
  const into = s.layout.edges.get('m1:0')!.points;
  const out = s.layout.edges.get('y:1')!.points;
  assert.ok(onBorder(into.at(-1)!, g), `x->g ends on g's border: ${JSON.stringify([into.at(-1), g])}`);
  assert.ok(onBorder(out[0]!, g), `g->y starts on g's border: ${JSON.stringify([out[0], g])}`);
  assert.deepEqual([...s.order.keys()], ['x', 'g', 'y']);
  assert.deepEqual([...s.merged], [['m1:0', 2], ['y:1', 2]], 'each drawn edge counts the stored edges it stands for');
  assert.deepEqual([...open.merged], [], 'expanded, every stored edge is drawn');
});

test('a layout option replaces layered: it gets the drawn nodes with their parents and the last result, and its boxes and paths are drawn', () => {
  const records: G[] = [{ id: 'r' }, { id: 'a', parent: 'r' }, { id: 'b', parent: 'r', after: [{ source: 'a' }] }, { id: 'c', parent: 'b' }, { id: 'd', parent: 'b', after: [{ source: 'a' }] }];
  const store = createStore<G>({ getId: (n) => n.id, records });
  const calls: { graph: LayoutGraph; previous: GraphLayout | null }[] = [];
  const layout = (graph: LayoutGraph, previous: GraphLayout | null): GraphLayout => {
    calls.push({ graph, previous });
    return orthogonal(graph, tree(graph));
  };
  const fields = { id: (n: G) => n.id, edges: listEdges(store, (n) => n.id, 'after'), parent: 'parent' as const };
  const first = sceneOf(store, fields, SIZE, null, new Set(), undefined, layout);
  const g = { nodes: [{ id: 'r', ...SIZE }, { id: 'a', ...SIZE, parent: 'r' }, { id: 'b', ...SIZE, parent: 'r' }, { id: 'c', ...SIZE, parent: 'b' }, { id: 'd', ...SIZE, parent: 'b' }], edges: [{ id: 'b:0', source: 'a', target: 'b' }, { id: 'd:0', source: 'a', target: 'd' }] };
  const want = orthogonal(g, tree(g));
  assert.deepEqual(calls.map((c) => [c.graph.nodes, c.graph.edges.map(({ id, source, target }) => ({ id, source, target })), c.previous]), [[g.nodes, g.edges, null]]);
  assert.deepEqual([...first.layout.nodes], [...want.nodes]);
  // The paths the layout returns in `parents` are drawn as edges of their own, after the stored ones.
  assert.deepEqual([...first.layout.edges], [...want.edges, ...[...want.parents].map(([child, path]) => [`line:${child}`, path] as const)]);
  assert.deepEqual([...first.lines], ['line:a', 'line:b', 'line:c', 'line:d']);

  const collapsed = sceneOf(store, fields, SIZE, first.laid, new Set(['b']), undefined, layout);
  assert.deepEqual(calls[1]!.graph.nodes.map((n) => n.id), ['r', 'a', 'b'], 'a collapse hides its nodes from the layout too, so it leaves no gap');
  assert.equal(calls[1]!.previous, first.laid, 'the last result is the next previous');
  assert.deepEqual([...collapsed.layout.nodes], [...tree({ nodes: g.nodes.slice(0, 3), edges: [] }).nodes]);

  const positioned = createStore<N>({ getId: (n) => n.id, records: [{ id: 'p', x: 5, y: 7 }] });
  const all = sceneOf(positioned, { id: (n) => n.id, position: { x: 'x', y: 'y' } }, SIZE, null, new Set(), undefined, (graph) => ({ ...tree(graph), nodes: new Map([['p', { x: 0, y: 0, ...SIZE }]]) }));
  assert.deepEqual(all.layout.nodes.get('p'), { x: 5, y: 7, ...SIZE }, 'called with every node positioned, a position value still wins');
  assert.throws(() => sceneOf(store, fields, SIZE, null, new Set(), undefined, () => ({ ...tree({ nodes: [], edges: [] }) })), /layout: no box for node r/);
});

test('the flowchart fixture draws its lanes, chosen by kind, as bands holding their nodes', async () => {
  const { default: chart } = await import(new URL('../../../fixtures/graph/flowchart.json', import.meta.url).href, { with: { type: 'json' } });
  type F = { id: string; shape: string; lane?: string; x?: number; y?: number; w?: number; h?: number };
  type E = { id: string; from?: string; to?: string; label?: string };
  const store = createStore<F>({ getId: (n) => n.id, records: chart.nodes as F[] });
  const edgeStore = createStore<E>({ getId: (e) => e.id, records: chart.edges as E[] });
  const fields = {
    id: (n: F) => n.id,
    kind: 'shape' as const,
    parent: 'lane' as const,
    position: { x: 'x' as const, y: 'y' as const },
    size: { width: 'w' as const, height: 'h' as const },
    edges: storeEdges(edgeStore, { id: (e) => e.id, source: 'from', target: 'to', kind: 'label' }),
  };
  const s = sceneOf(store, fields, SIZE, null, new Set(), (id) => (store.get(id)?.shape === 'lane' ? 'lane' : undefined));
  assert.deepEqual([...s.containers], [['lane-a', { lane: true, z: -1 }], ['lane-b', { lane: true, z: -1 }]]);
  const box = (id: string) => s.layout.nodes.get(id)!;
  const within = (id: string, lane: string) => {
    const [b, l] = [box(id), box(lane)];
    return b.x >= l.x && b.y >= l.y && b.x + b.width <= l.x + l.width && b.y + b.height <= l.y + l.height;
  };
  for (const id of ['n2', 'n3']) assert.ok(within(id, 'lane-a'), `${id} in lane-a`);
  for (const id of ['n4', 'n5', 'n6']) assert.ok(within(id, 'lane-b'), `${id} in lane-b`);
  assert.ok(box('lane-a').x + box('lane-a').width <= box('lane-b').x, 'the lanes do not overlap');
  assert.deepEqual([box('n1').x, box('n1').y, box('n7').y], [40, 40, 520], 'positioned members stay where their values put them');
  const plain = sceneOf(store, fields, SIZE);
  assert.deepEqual([...plain.containers], [], 'without the option no node is a container');
  assert.deepEqual(box('n4').width, 180);
});

test('an edge to a node outside the store moves to the collapsed group as drawn edges do', () => {
  const s = grouped([{ id: 'g' }, { id: 'm1', parent: 'g', after: [{ source: 'u' }] }, { id: 'm2', parent: 'g', after: [{ source: 'u' }] }], ['g']);
  assert.deepEqual(s.outside.map((e) => [e.id, e.source, e.target]), [['m1:0', 'u', 'g']]);
  assert.deepEqual(grouped([{ id: 'g' }, { id: 'm1', parent: 'g', after: [{ source: 'u' }] }], []).outside.map((e) => e.target), ['m1']);
});

test('merged parallel edges to a node outside the store take the first stored edge\'s kind, as drawn edges do', () => {
  const s = grouped([{ id: 'g' }, { id: 'm1', parent: 'g', after: [{ source: 'u', kind: 'SS' }] }, { id: 'm2', parent: 'g', after: [{ source: 'u', kind: 'FF' }] }], ['g']);
  assert.deepEqual(s.outside.map((e) => [e.id, e.source, e.target, e.kind]), [['m1:0', 'u', 'g', 'SS']]);
  assert.deepEqual([...s.merged], [['m1:0', 2]], 'the drawn edge counts both stored edges');
});

test('nested groups collapse into the outermost collapsed one', () => {
  const records: G[] = [{ id: 'g' }, { id: 'h', parent: 'g' }, { id: 'm', parent: 'h', after: [{ source: 'z' }] }, { id: 'z' }];
  assert.deepEqual([...grouped(records, ['h']).groups], [['g', 0], ['h', 1]]);
  const both = grouped(records, ['g', 'h']);
  assert.deepEqual([...both.groups], [['g', 2]]);
  assert.deepEqual([...both.edges.values()].map((e) => [e.source, e.target]), [['z', 'g']]);
});

test('a parent cycle hides no node on it: its nodes are roots, as readGraph reads them', () => {
  const s = grouped([{ id: 'a', parent: 'b' }, { id: 'b', parent: 'a' }, { id: 'c', parent: 'a' }], ['a', 'b']);
  assert.deepEqual([...s.groups], [['a', 1]]);
  assert.deepEqual([...s.layout.nodes.keys()], ['a', 'b']);
});

test('positioned nodes: an end in and an end out on one side, or two looks, get points 12 px apart', () => {
  // a's right side holds the start of a-b and the end of c-a; d's top the ends of a-d, marked, and e-d, not.
  const records: N[] = [
    { id: 'a', x: 0, y: 0 },
    { id: 'b', x: 300, y: 0, after: [{ source: 'a' }] },
    { id: 'c', x: 300, y: 200 },
    { id: 'd', x: 0, y: 300, after: [{ source: 'a' }, { source: 'e' }] },
    { id: 'e', x: -150, y: 150 },
  ];
  records[0] = { ...records[0]!, after: [{ source: 'c' }] };
  const store = createStore<N>({ getId: (n) => n.id, records });
  const s = sceneOf(store, { id: (n) => n.id, edges: listEdges(store, (n) => n.id, 'after'), position: { x: 'x', y: 'y' } }, SIZE, null, new Set(), undefined, undefined, (e) => (e.id === 'd:0' ? 'critical' : undefined));
  const [out, into] = [s.layout.edges.get('b:0')!.points[0]!, s.layout.edges.get('a:0')!.points.at(-1)!];
  assert.equal(out.x, 100);
  assert.equal(into.x, 100);
  assert.equal(Math.abs(out.y - into.y), 12, 'a\'s right side: the start out and the end in');
  const [marked, plain] = [s.layout.edges.get('d:0')!.points.at(-1)!, s.layout.edges.get('d:1')!.points.at(-1)!];
  assert.equal(Math.hypot(marked.x - plain.x, marked.y - plain.y), 12, 'd\'s top: the marked end and the plain one');
  for (const p of s.layout.edges.values()) assert.ok(p.points.every((q, k) => !k || q.x === p.points[k - 1]!.x || q.y === p.points[k - 1]!.y), 'right angles');
});

test('positioned nodes: an edge whose straight path crosses another box goes around it', () => {
  const s = graph([
    { id: 'a', x: 0, y: 0 },
    { id: 'm', x: 200, y: 0 },
    { id: 'b', x: 400, y: 0, after: [{ source: 'a' }] },
    { id: 'c', x: 0, y: 200 },
    { id: 'd', x: 200, y: 200, after: [{ source: 'c' }] },
  ]);
  const m = s.layout.nodes.get('m')!, path = s.layout.edges.get('b:0')!.points;
  for (let k = 1; k < path.length; k++) {
    const [p, q] = [path[k - 1]!, path[k]!];
    assert.ok(p.x === q.x || p.y === q.y, 'right angles');
    const [x0, x1, y0, y1] = [Math.min(p.x, q.x), Math.max(p.x, q.x), Math.min(p.y, q.y), Math.max(p.y, q.y)];
    assert.ok(x1 <= m.x - 8 || x0 >= m.x + m.width + 8 || y1 <= m.y - 8 || y0 >= m.y + m.height + 8, `segment ${k} keeps 8 px off m`);
  }
  const [p, q] = path.slice(-2) as [{ x: number; y: number }, { x: number; y: number }];
  assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 16, 'the last turn is clear of the arrowhead');
  assert.deepEqual(s.layout.edges.get('d:0')!.points, [{ x: 100, y: 220 }, { x: 200, y: 220 }], 'a free way stays straight');
});

test('positioned nodes: crowded lines and boxes far apart or very large keep the routing bounded', () => {
  const n = 2000, start = performance.now();
  // Every line needs a place of its own in one gap: 12 s when each place is tried against each line.
  graph(Array.from({ length: 2 * n }, (_, i): N => ({ id: i, x: i < n ? 0 : 400, y: (i % n) * 60, after: i < n ? [] : [{ source: (i * 7919) % n }] })));
  for (const far of [1e13, 1e19, 1e300]) {
    const s = graph([{ id: 'a', x: 0, y: 0 }, { id: 'b', x: far, y: 100, after: [{ source: 'a' }] }, { id: 'c', x: 0, y: 200, w: 1e6 }]);
    assert.deepEqual([s.layout.edges.get('b:0')!.points[0], s.layout.edges.get('b:0')!.points.at(-1)], [{ x: 100, y: 20 }, { x: far, y: 120 }]);
  }
  timing.ok(performance.now() - start < 4000, `${performance.now() - start} ms`);
});

test('some nodes positioned: lines routed here and lines layered drew do not share a track unless alike', () => {
  const s = graph([{ id: 0, x: 30, y: 30 }, { id: 1, x: 140, y: 210, after: [{ source: 0 }] }, { id: 2, after: [{ source: 0 }] }, { id: 3, after: [{ source: 2 }, { source: 1 }] }, { id: 4, after: [{ source: 3 }, { source: 2 }] }]);
  const flat = (id: string) => { const p = s.layout.edges.get(id)!.points; return p.slice(1).flatMap((q, k) => (p[k]!.y === q.y ? [{ y: q.y, a: Math.min(q.x, p[k]!.x), b: Math.max(q.x, p[k]!.x) }] : [])); };
  for (const p of flat('4:0')) for (const q of flat('3:1')) assert.ok(p.y !== q.y || p.b <= q.a || q.b <= p.a, JSON.stringify([p, q]));
});

test('some nodes positioned, containers: a line routed again keeps out of a container header', () => {
  const up = [undefined, undefined, 0, 1, 0, 1, 0, 1, 0, 1, 0], from = [[12], [], [9], [5], [6], [4], [9], [4], [10], [12], [7, 2], [12, 3], [7]];
  const at = new Map([[6, [480, 120]], [10, [300, 260]], [11, [310, 210]]]);
  const records = from.map((after, id) => ({ id, up: up[id], x: at.get(id)?.[0], y: at.get(id)?.[1], after: after.map((source) => ({ source })) }));
  const store = createStore({ getId: (n: (typeof records)[number]) => n.id as Id, records });
  const s = sceneOf(store, { id: (n) => n.id, edges: listEdges(store, (n) => n.id, 'after'), position: { x: 'x', y: 'y' }, parent: 'up' }, SIZE, null, new Set(), (id) => (id === 0 || id === 1 ? 'group' : undefined));
  const box = s.layout.nodes.get(1)!, p = s.layout.edges.get('2:0')!.points;
  for (let k = 1; k < p.length; k++) {
    const [u, v] = [p[k - 1]!, p[k]!];
    assert.ok(u.y !== v.y || u.y <= box.y || u.y >= box.y + SIZE.height || Math.max(u.x, v.x) <= box.x || Math.min(u.x, v.x) >= box.x + box.width, JSON.stringify(p));
  }
});

test('long lines far apart keep the routing bounded too', () => {
  const start = performance.now();
  graph(Array.from({ length: 20_000 }, (_, i): N => ({ id: i, x: i * 300, y: i * 300, after: i < 10_000 ? [] : [{ source: i - 10_000 }] })));
  timing.ok(performance.now() - start < 2000, `${performance.now() - start} ms`);
});
