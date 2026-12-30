import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layered, orthogonal, tree, type GraphLayout, type LayoutGraph, type LayoutNode, type NodeBox, type OrthogonalOptions, type Point, type TreeOptions } from '@flowact/graph';

const probe: { fixture(options: { seed: number; cyclic?: boolean }): { n: number; edges: [number, number][] } } =
  await import(new URL('../../../tools/pert-layout-probe.mjs', import.meta.url).href);

/** The layout probe's seed 1 1,000-task fixture with the node sizes `layered.test.ts` gives it. */
function pert(cyclic: boolean): LayoutGraph {
  const f = probe.fixture({ seed: 1, cyclic });
  return {
    nodes: Array.from({ length: f.n }, (_, i) => ({ id: i, width: 30 + (i % 5) * 10, height: 20 + (i % 3) * 10 })),
    edges: f.edges.map(([source, target], i) => ({ id: `e${i}`, source, target })),
  };
}

const random = (seed: number) => {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
};

/** The seeded forest of `tree.test.ts`: chains, a parent cycle, one random edge per ten nodes and a self loop on node 0. */
function forest(n: number, seed = 1): LayoutGraph {
  const rand = random(seed);
  const nodes: LayoutNode[] = [];
  for (let i = 0; i < n; i++) {
    const r = rand();
    const parent = i === 0 || r < 0.001 ? undefined : r < 0.3 ? i - 1 : Math.floor(rand() * i);
    nodes.push({ id: i, width: 30 + Math.floor(rand() * 50), height: 16 + Math.floor(rand() * 30), ...(parent === undefined ? {} : { parent }) });
  }
  for (const [v, p] of [[n - 3, n - 1], [n - 2, n - 3], [n - 1, n - 2]] as const) nodes[v] = { ...nodes[v]!, parent: p };
  const edges = Array.from({ length: Math.floor(n / 10) }, (_, i) => ({ id: `e${i}`, source: Math.floor(rand() * n), target: Math.floor(rand() * n) }));
  edges.push({ id: 'loop', source: 0, target: 0 });
  return { nodes, edges };
}

/**
 * Boxes that do not share area, placed by rejection on a canvas, and random edges with a few self loops. With `snap`
 * corners and sizes are multiples of 20, so many boxes touch and some gaps are narrower than a margin. Sizes may be 0.
 */
function boxes(seed: number, snap: boolean): { graph: LayoutGraph; layout: GraphLayout } {
  const rand = random(seed);
  const step = (v: number) => (snap ? Math.round(v / 20) * 20 : Math.round(v));
  const placed: NodeBox[] = [];
  for (let tries = 0; placed.length < 60 && tries < 5000; tries++) {
    const b = { x: step(rand() * 900), y: step(rand() * 700), width: step(rand() * 90), height: step(rand() * 60) };
    if (placed.every((q) => !(b.x < q.x + q.width && q.x < b.x + b.width && b.y < q.y + q.height && q.y < b.y + b.height))) placed.push(b);
  }
  const ids = placed.map((_, i) => `n${i}`);
  const edges = Array.from({ length: 80 }, (_, i) => {
    const source = ids[Math.floor(rand() * ids.length)]!;
    return { id: `e${i}`, source, target: i % 10 === 0 ? source : ids[Math.floor(rand() * ids.length)]! };
  });
  return {
    graph: { nodes: placed.map((b, i) => ({ id: ids[i]!, width: b.width, height: b.height, fixed: { x: b.x, y: b.y } })), edges },
    layout: { nodes: new Map(placed.map((b, i) => [ids[i]!, b])), edges: new Map(), parents: new Map(), width: 1000, height: 800 },
  };
}

/** True when the closed segment `p`-`q` meets the open inside of `b`. A box of zero width or height has no inside. */
const pierces = (p: Point, q: Point, b: NodeBox) => b.width > 0 && b.height > 0
  && Math.min(p.x, q.x) < b.x + b.width && Math.max(p.x, q.x) > b.x && Math.min(p.y, q.y) < b.y + b.height && Math.max(p.y, q.y) > b.y;

const onBorder = (b: NodeBox, p: Point) => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height
  && (p.x === b.x || p.x === b.x + b.width || p.y === b.y || p.y === b.y + b.height);

/**
 * Checks every routed path of `routed` against every box: each segment horizontal or vertical, the path from the
 * source box border to the target box border, and no segment meeting the inside of any box, its own ends included.
 * Returns the number of segment and box pairs checked.
 */
function check(name: string, graph: LayoutGraph, routed: GraphLayout): number {
  const all = [...routed.nodes.values()];
  const parentOf = new Map(graph.nodes.map((v) => [v.id, v.parent]));
  const paths = [
    ...graph.edges.map((e) => [e.id, e.source, e.target] as const),
    ...[...routed.parents.keys()].map((child) => [`parent of ${String(child)}`, parentOf.get(child)!, child] as const),
  ];
  let pairs = 0;
  for (const [id, source, target] of paths) {
    const points = (typeof id === 'string' && id.startsWith('parent of ') ? routed.parents.get(target) : routed.edges.get(id))!.points;
    assert.ok(points.length >= 2, `${name}: ${id} has two points`);
    assert.ok(onBorder(routed.nodes.get(source)!, points[0]!), `${name}: ${id} starts on its source border`);
    assert.ok(onBorder(routed.nodes.get(target)!, points.at(-1)!), `${name}: ${id} ends on its target border`);
    for (let k = 1; k < points.length; k++) {
      const p = points[k - 1]!, q = points[k]!;
      assert.ok(p.x === q.x || p.y === q.y, `${name}: ${id} segment ${k} is horizontal or vertical`);
      for (const b of all) {
        pairs++;
        if (pierces(p, q, b)) assert.fail(`${name}: ${id} segment ${k} (${p.x},${p.y})-(${q.x},${q.y}) passes through box ${JSON.stringify(b)}`);
      }
    }
  }
  return pairs;
}

test('orthogonal edges never pass through a node box', () => {
  const runs: [string, LayoutGraph, GraphLayout, OrthogonalOptions][] = [];
  for (let seed = 1; seed <= 12; seed++) {
    const { graph, layout } = boxes(seed, seed % 2 === 0);
    const options: OrthogonalOptions[] = [{}, { sides: 'top-bottom' }, { sides: 'left-right' }, { margin: 0 }, { margin: 30 }];
    for (const o of options) runs.push([`random ${seed} ${JSON.stringify(o)}`, graph, layout, o]);
  }
  for (const cyclic of [false, true]) {
    const graph = pert(cyclic);
    runs.push([`layered 1,000 cyclic ${cyclic}`, graph, layered(graph), {}]);
  }
  // Facing side midpoints exactly twice the margin apart share one stub end; a small box sits on the line between them.
  const facing: NodeBox[] = [{ x: 0, y: 0, width: 40, height: 20 }, { x: 64, y: 0, width: 40, height: 20 }, { x: 45, y: 9, width: 2, height: 2 }];
  runs.push(['a box between facing ports', { nodes: facing.map((b, i) => ({ id: i, width: b.width, height: b.height })), edges: [{ id: 'ac', source: 0, target: 1 }] },
    { nodes: new Map(facing.map((b, i) => [i, b])), edges: new Map(), parents: new Map(), width: 104, height: 20 }, {}]);
  const small = pert(false);
  runs.push(['layered 1,000 top-bottom, nodeGap 8', small, layered(small, { nodeGap: 8 }), { sides: 'top-bottom' }]);
  const cases: [string, TreeOptions, OrthogonalOptions][] = [
    ['down', {}, { sides: 'top-bottom' }],
    ['right', { direction: 'right' }, { sides: 'left-right' }],
    ['opposite', { direction: 'right', opposite: (id) => Number(id) % 2 === 0 }, {}],
    ['beside', { beside: (id) => (Number(id) % 10 === 3 ? 'after' : Number(id) % 10 === 7 ? 'before' : undefined) }, {}],
    ['radial', { direction: 'radial' }, {}],
  ];
  const trees = forest(1000);
  for (const [name, t, o] of cases) runs.push([`tree 1,000 ${name}`, trees, tree(trees, t), o]);

  let pairs = 0;
  for (const [name, graph, layout, options] of runs) {
    const routed = orthogonal(graph, layout, options);
    assert.equal(routed.edges.size, graph.edges.length, name);
    assert.equal(routed.parents.size, layout.parents.size, name);
    pairs += check(name, graph, routed);
  }
  assert.ok(pairs > 1e7, `checked ${pairs} segment and box pairs`);
});

test('an edge layered draws through a fixed box goes around it', () => {
  // A small fixed box in the layer gap under `a`: it overlaps no laid out box, so layered keeps its straight edge.
  const graph: LayoutGraph = {
    nodes: [{ id: 'a', width: 40, height: 20 }, { id: 'b', width: 40, height: 20 }, { id: 'p', width: 10, height: 10, fixed: { x: 15, y: 40 } }],
    edges: [{ id: 'ab', source: 'a', target: 'b' }],
  };
  const laid = layered(graph);
  const [p, q] = laid.edges.get('ab')!.points as [Point, Point];
  assert.ok(pierces(p, q, laid.nodes.get('p')!), 'layered draws the edge through the fixed box');
  const routed = orthogonal(graph, laid);
  check('fixed box', graph, routed);
  assert.deepEqual(routed.edges.get('ab')!.points, [{ x: 40, y: 10 }, { x: 56, y: 10 }, { x: 56, y: 78 }, { x: 40, y: 78 }], 'right side, 16 px out for the arrowhead, down, back in');
});

test('same input yields the same routes', () => {
  const graph = pert(true), layout = layered(graph);
  assert.deepEqual(orthogonal(graph, layout), orthogonal(graph, layout));
  const { graph: g, layout: l } = boxes(3, true);
  assert.deepEqual(orthogonal(g, l, { margin: 0 }), orthogonal(g, l, { margin: 0 }));
});

test('ends leave and enter by side midpoints on the allowed sides, with as few bends as the way allows', () => {
  const two = (b: Partial<NodeBox>): { graph: LayoutGraph; layout: GraphLayout } => {
    const a = { x: 0, y: 0, width: 40, height: 20 }, t = { x: 0, y: 100, width: 40, height: 20, ...b };
    return {
      graph: { nodes: [{ id: 'a', width: 40, height: 20 }, { id: 'b', width: t.width, height: t.height }], edges: [{ id: 'ab', source: 'a', target: 'b' }] },
      layout: { nodes: new Map([['a', a], ['b', t]]), edges: new Map(), parents: new Map(), width: 0, height: 0 },
    };
  };
  const route = (b: Partial<NodeBox>, o?: OrthogonalOptions) => { const { graph, layout } = two(b); return orthogonal(graph, layout, o).edges.get('ab')!.points; };
  assert.deepEqual(route({}), [{ x: 20, y: 20 }, { x: 20, y: 100 }], 'stacked: one straight segment');
  assert.deepEqual(route({ x: 200 }), [{ x: 40, y: 10 }, { x: 220, y: 10 }, { x: 220, y: 100 }], 'apart: right side to top, one bend');
  assert.deepEqual(route({ x: 200 }, { sides: 'top-bottom' }), [{ x: 20, y: 20 }, { x: 20, y: 32 }, { x: 220, y: 32 }, { x: 220, y: 100 }],
    'top-bottom: bottom to top, turning a margin below the source');
  assert.deepEqual(route({}, { sides: 'left-right' }), [{ x: 40, y: 10 }, { x: 56, y: 10 }, { x: 56, y: 110 }, { x: 40, y: 110 }],
    'left-right, stacked: out of the right side, 16 px for the arrowhead, down, back in');
  assert.deepEqual(route({}, { margin: 30, sides: 'left-right' })[1], { x: 70, y: 10 }, 'margin sets how far out the route turns');
});

test('a self loop leaves its box and comes back, never flat, even when its neighbors touch it', () => {
  // nodeGap 0: the layered neighbors of `a` touch its left and right sides, and layered's own loop is flat.
  const graph: LayoutGraph = {
    nodes: ['r', 'l', 'a', 'z'].map((id) => ({ id, width: 60, height: 30 })),
    edges: [{ id: 'rl', source: 'r', target: 'l' }, { id: 'ra', source: 'r', target: 'a' }, { id: 'rz', source: 'r', target: 'z' }, { id: 'aa', source: 'a', target: 'a' }],
  };
  const laid = layered(graph, { nodeGap: 0 });
  assert.equal(new Set(laid.edges.get('aa')!.points.map((p) => p.x)).size, 1, 'layered loop at nodeGap 0 is flat');
  const routed = orthogonal(graph, laid);
  check('loop', graph, routed);
  const loop = routed.edges.get('aa')!.points, a = laid.nodes.get('a')!;
  const xs = loop.map((p) => p.x), ys = loop.map((p) => p.y);
  assert.ok(Math.max(...xs) > Math.min(...xs) && Math.max(...ys) > Math.min(...ys), 'the loop encloses area');
  assert.ok(loop.some((p) => !onBorder(a, p)), 'the loop leaves the box border');
  assert.notDeepEqual(loop[0], loop.at(-1), 'it comes back at another point');
  assert.ok(ys.every((y) => y >= a.y + a.height) || ys.every((y) => y <= a.y), 'it goes off the free top or bottom side');
});

test('reversed comes from the layout, parent lines are routed, and the size takes in every point', () => {
  const graph = pert(true), laid = layered(graph), routed = orthogonal(graph, laid);
  for (const e of graph.edges) assert.equal(routed.edges.get(e.id)!.reversed, laid.edges.get(e.id)!.reversed);
  assert.equal(routed.nodes, laid.nodes);
  const t = forest(200), tl = tree(t), tr = orthogonal(t, tl);
  assert.deepEqual([...tr.parents.keys()], [...tl.parents.keys()]);
  for (const p of [...tr.edges.values(), ...tr.parents.values()]) {
    for (const q of p.points) assert.ok(q.x >= 0 && q.y >= 0 && q.x <= tr.width && q.y <= tr.height, 'point within the size');
  }
});

test('orthogonal refuses input it cannot route, and the layouts refuse a duplicate edge id', () => {
  const graph: LayoutGraph = { nodes: [{ id: 'a', width: 10, height: 10 }, { id: 'b', width: 10, height: 10 }], edges: [{ id: 'x', source: 'a', target: 'b' }] };
  const laid = layered(graph);
  assert.throws(() => orthogonal({ ...graph, edges: [...graph.edges, { id: 'x', source: 'b', target: 'a' }] }, laid), RangeError);
  assert.throws(() => orthogonal({ ...graph, edges: [{ id: 'y', source: 'a', target: 'z' }] }, laid), RangeError);
  for (const margin of [-1, Number.NaN, Infinity]) assert.throws(() => orthogonal(graph, laid, { margin }), RangeError);
  const twice = { ...graph, edges: [...graph.edges, { id: 'x', source: 'b', target: 'a' }] };
  assert.throws(() => layered(twice), /duplicate edge id x/);
  assert.throws(() => tree(twice), /duplicate edge id x/);
});

test('ends share no point: edges into one side spread along it in the order of their sources, a trunk stays merged in the middle', () => {
  // Three boxes above `t`, each with an edge into it: its top is the near side, so at least two share it.
  const above: NodeBox[] = [0, 100, 200].map((x) => ({ x, y: 0, width: 60, height: 30 }));
  const t = { x: 100, y: 120, width: 60, height: 30 };
  const nodes: LayoutNode[] = [...above.map((b, i) => ({ id: `s${i}`, width: b.width, height: b.height })), { id: 't', width: 60, height: 30 }];
  const graph: LayoutGraph = { nodes, edges: [2, 0, 1].map((i) => ({ id: `e${i}`, source: `s${i}`, target: 't' })) };
  const layout: GraphLayout = { nodes: new Map<string, NodeBox>([...above.map((b, i) => [`s${i}`, b] as const), ['t', t]]), edges: new Map(), parents: new Map(), width: 260, height: 150 };
  const routed = orthogonal(graph, layout, { sides: 'top-bottom' });
  check('spread', graph, routed);
  const ends = [0, 1, 2].map((i) => routed.edges.get(`e${i}`)!.points.at(-1)!);
  assert.equal(new Set(ends.map((p) => `${p.x},${p.y}`)).size, 3, 'three edges, three end points');
  const top = ends.filter((p) => p.y === t.y);
  assert.ok(top.length >= 2, 'at least two share the top side');
  for (let k = 1; k < top.length; k++) assert.ok(top[k - 1]!.x < top[k]!.x, 'on one side, left to right as their sources are');

  // A parent with three children, and a cross link between two children: the parent's lines leave by one point, the
  // cross link's ends lie on no line from the parent.
  const tree3: LayoutGraph = {
    nodes: [{ id: 'p', width: 60, height: 30 }, ...['a', 'b', 'c'].map((id) => ({ id, width: 60, height: 30, parent: 'p' }))],
    edges: [...['a', 'b', 'c'].map((id) => ({ id: `line:${id}`, source: 'p', target: id })), { id: 'x', source: 'a', target: 'c' }],
  };
  const boxes3 = new Map<string, NodeBox>([['p', { x: 100, y: 0, width: 60, height: 30 }], ['a', { x: 0, y: 100, width: 60, height: 30 }], ['b', { x: 100, y: 100, width: 60, height: 30 }], ['c', { x: 200, y: 100, width: 60, height: 30 }]]);
  const r3 = orthogonal(tree3, { nodes: boxes3, edges: new Map(), parents: new Map(), width: 260, height: 130 }, { sides: 'top-bottom' });
  check('trunk', tree3, r3);
  const starts = ['a', 'b', 'c'].map((id) => r3.edges.get(`line:${id}`)!.points[0]!);
  assert.ok(starts.every((p) => p.x === 130 && p.y === 30), 'the trunk leaves the middle of the parent bottom');
  const lineEnds = new Set(['a', 'b', 'c'].flatMap((id) => [r3.edges.get(`line:${id}`)!.points[0]!, r3.edges.get(`line:${id}`)!.points.at(-1)!]).map((p) => `${p.x},${p.y}`));
  for (const p of [r3.edges.get('x')!.points[0]!, r3.edges.get('x')!.points.at(-1)!]) assert.ok(!lineEnds.has(`${p.x},${p.y}`), `the cross link end ${p.x},${p.y} is its own`);
});

test('a container box is not an obstacle: an edge between two boxes it holds goes around the box between them', () => {
  const graph: LayoutGraph = {
    nodes: [{ id: 'lane', width: 300, height: 200 }, ...['a', 'm', 'b'].map((id) => ({ id, width: 60, height: 30, parent: 'lane' }))],
    edges: [{ id: 'ab', source: 'a', target: 'b' }],
  };
  const nodes = new Map<string, NodeBox>([['lane', { x: 0, y: 0, width: 300, height: 200 }], ['a', { x: 20, y: 80, width: 60, height: 30 }], ['m', { x: 120, y: 80, width: 60, height: 30 }], ['b', { x: 220, y: 80, width: 60, height: 30 }]]);
  const routed = orthogonal(graph, { nodes, edges: new Map(), parents: new Map(), width: 300, height: 200 });
  const points = routed.edges.get('ab')!.points;
  for (let k = 1; k < points.length; k++) {
    assert.ok(points[k - 1]!.x === points[k]!.x || points[k - 1]!.y === points[k]!.y, 'orthogonal');
    assert.ok(!pierces(points[k - 1]!, points[k]!, nodes.get('m')!), 'clear of the box between');
  }
  assert.ok(points.every((p) => p.x >= 0 && p.x <= 300 && p.y >= 0 && p.y <= 200), 'inside the container');
});

test('a parent\'s lines turn on one bus halfway across the gap to its children, on either side and either axis', () => {
  for (const direction of ['right', 'down'] as const) {
    const graph: LayoutGraph = {
      nodes: [{ id: 'p', width: 60, height: 30 }, ...['a', 'b', 'c'].map((id) => ({ id, width: 60, height: 30, parent: 'p' }))],
      edges: [],
    };
    const laid = tree(graph, { direction, layerGap: 48 });
    const routed = orthogonal(graph, laid, { sides: direction === 'right' ? 'left-right' : 'top-bottom' });
    const p = routed.nodes.get('p')!, a = routed.nodes.get('a')!;
    const [near, far] = direction === 'right' ? [p.x + p.width, a.x] : [p.y + p.height, a.y];
    for (const id of ['a', 'c']) {
      const pts = routed.parents.get(id)!.points;
      assert.equal(pts.length, 4, `${direction}: ${id} is a Z`);
      assert.equal(direction === 'right' ? pts[1]!.x : pts[1]!.y, (near + far) / 2, `${direction}: the bus to ${id} is as far from the parent as from the child`);
    }
  }
});

test('a cross link between two leaves of one column turns a bracket 16 px out of the boxes\' hull, crossing no branch', () => {
  const graph: LayoutGraph = {
    nodes: [{ id: 'p', width: 60, height: 30 }, ...['a', 'b', 'c'].map((id) => ({ id, width: 60, height: 30, parent: 'p' }))],
    edges: [{ id: 'x', source: 'a', target: 'c' }],
  };
  const routed = orthogonal(graph, tree(graph, { direction: 'right' }), { sides: 'left-right' });
  const right = Math.max(...[...routed.nodes.values()].map((b) => b.x + b.width));
  const a = routed.nodes.get('a')!, c = routed.nodes.get('c')!;
  assert.deepEqual(routed.edges.get('x')!.points, [{ x: right, y: a.y + 15 }, { x: right + 16, y: a.y + 15 }, { x: right + 16, y: c.y + 15 }, { x: right, y: c.y + 15 }]);
  check('cross link', graph, routed);
});

test('lanes one node wide draw their nodes on one center line, and routes keep a margin off the lane borders they run along', async () => {
  const { default: chart } = await import(new URL('../../../fixtures/graph/flowchart.json', import.meta.url).href, { with: { type: 'json' } });
  type F = { id: string; lane?: string; w?: number; h?: number };
  const nodes: LayoutNode[] = (chart.nodes as F[]).map((n) => ({ id: n.id, width: n.w ?? 160, height: n.h ?? 64, ...(n.lane ? { parent: n.lane } : {}) }));
  const ids = new Set(nodes.map((n) => n.id));
  const edges = (chart.edges as { id: string; from?: string; to?: string }[]).filter((e) => ids.has(e.from!) && ids.has(e.to!)).map((e) => ({ id: e.id, source: e.from!, target: e.to! }));
  const graph: LayoutGraph = { nodes, edges };
  const lane = (id: unknown) => (String(id).startsWith('lane') ? ('lane' as const) : undefined);
  for (const direction of ['down', 'right'] as const) {
    const laid = layered(graph, { container: lane, nodeGap: 48, direction });
    const center = (id: string) => { const b = laid.nodes.get(id)!; return direction === 'down' ? b.x + b.width / 2 : b.y + b.height / 2; };
    for (const group of [['n1', 'n2', 'n3', 'n7'], ['n4', 'n5', 'n6']]) assert.equal(new Set(group.map(center)).size, 1, `${direction}: ${group} share a center line`);
    const routed = orthogonal(graph, laid);
    const sides = ['lane-a', 'lane-b'].flatMap((id) => { const b = routed.nodes.get(id)!; return [{ v: true, at: b.x, lo: b.y, hi: b.y + b.height }, { v: true, at: b.x + b.width, lo: b.y, hi: b.y + b.height }, { v: false, at: b.y, lo: b.x, hi: b.x + b.width }, { v: false, at: b.y + b.height, lo: b.x, hi: b.x + b.width }]; });
    for (const [id, path] of routed.edges) {
      for (let k = 1; k < path.points.length; k++) {
        const p = path.points[k - 1]!, q = path.points[k]!, v = p.x === q.x;
        const [at, lo, hi] = v ? [p.x, Math.min(p.y, q.y), Math.max(p.y, q.y)] : [p.y, Math.min(p.x, q.x), Math.max(p.x, q.x)];
        for (const s of sides) if (s.v === v && Math.abs(s.at - at) < 12 && Math.min(hi, s.hi) > Math.max(lo, s.lo)) assert.fail(`${direction}: ${id} runs ${Math.abs(s.at - at)} px along a lane border`);
      }
    }
  }
});

test('a line off the hierarchy that crosses a parent line moves to a free channel in its gap', async () => {
  // The org chart recipe at density 1, its unresolved people left out: parent lines as edges, then Casey's dotted line
  // to Gray, which ran under Casey's bus, across the line to Finley.
  const { default: people } = await import(new URL('../../../fixtures/graph/org-chart.json', import.meta.url).href, { with: { type: 'json' } });
  const chart: { id: number; reportsTo?: number }[] = people.filter((p: { id: number }) => p.id <= 8);
  const graph: LayoutGraph = {
    nodes: chart.map((p) => ({ id: p.id, width: 160, height: 48, ...(p.reportsTo !== undefined && { parent: p.reportsTo }) })),
    edges: [...chart.filter((p) => p.reportsTo !== undefined).map((p) => ({ id: `line:${p.id}`, source: p.reportsTo!, target: p.id })), { id: 'dotted', source: 3, target: 7 }],
  };
  const routed = orthogonal(graph, tree(graph, { beside: (id) => (id === 2 ? 'after' : undefined) }), { sides: 'top-bottom' });
  const segs = (pts: readonly Point[]) => pts.slice(1).map((q, k) => [pts[k]!, q] as const);
  const lines = [...routed.edges].filter(([id]) => id.startsWith('line:')).flatMap(([, p]) => segs(p.points));
  const crosses = ([a, b]: readonly [Point, Point], [c, d]: readonly [Point, Point]) => a.x === b.x && c.y === d.y && Math.min(c.x, d.x) < a.x && a.x < Math.max(c.x, d.x) && Math.min(a.y, b.y) < c.y && c.y < Math.max(a.y, b.y);
  const dotted = routed.edges.get('dotted')!.points;
  assert.deepEqual(segs(dotted).flatMap((s) => lines.filter((t) => crosses(s, t) || crosses(t, s))), [], `crosses no parent line: ${JSON.stringify(dotted)}`);
  const casey = routed.nodes.get(3)!;
  assert.equal(dotted[1]!.y, casey.y + casey.height + 12, 'it turns a margin under Casey, above the bus');
});
