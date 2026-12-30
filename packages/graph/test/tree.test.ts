import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layered, tree, type GraphLayout, type LayoutGraph, type LayoutNode, type NodeBox, type Point, type TreeOptions } from '@flowact/graph';

/**
 * A seeded forest. Node `i`'s parent is `i - 1` three times in ten, another earlier node otherwise, none for node 0 and
 * about one in a thousand. The last three nodes' parents form a cycle. One edge per ten nodes joins two random nodes,
 * and node 0 has a self loop. Widths 30 to 79, heights 16 to 45. `apps/demo/src/graph-tree.ts` times the same generator.
 */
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


/** Pairs of boxes that share area, by a sweep over x. Fails on a non-finite box, which every comparison below would pass. */
function overlaps(layout: GraphLayout): number {
  for (const [id, b] of layout.nodes) assert.ok([b.x, b.y, b.width, b.height].every(Number.isFinite), `node ${String(id)} is finite: ${JSON.stringify(b)}`);
  assert.ok(Number.isFinite(layout.width) && Number.isFinite(layout.height), 'layout size is finite');
  const boxes = [...layout.nodes.values()].sort((a, b) => a.x - b.x);
  let count = 0;
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i]!;
    for (let j = i + 1; j < boxes.length && boxes[j]!.x < a.x + a.width; j++) {
      const b = boxes[j]!;
      if (a.x < b.x + b.width && a.y < b.y + b.height && b.y < a.y + a.height) count++;
    }
  }
  return count;
}

const nodes = (spec: string, size = { width: 40, height: 20 }): LayoutNode[] =>
  spec.split(' ').map((s) => {
    const [id, parent] = s.split('<') as [string, string?];
    return { id, ...size, ...(parent ? { parent } : {}) };
  });
const graph = (spec: string, size?: { width: number; height: number }): LayoutGraph => ({ nodes: nodes(spec, size), edges: [] });
const center = (b: NodeBox): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const onBorder = (b: NodeBox, p: Point) => {
  const near = (u: number, v: number) => Math.abs(u - v) < 1e-9;
  const inside = p.x >= b.x - 1e-9 && p.x <= b.x + b.width + 1e-9 && p.y >= b.y - 1e-9 && p.y <= b.y + b.height + 1e-9;
  return inside && (near(p.x, b.x) || near(p.x, b.x + b.width) || near(p.y, b.y) || near(p.y, b.y + b.height));
};

test('tree layout produces zero node overlaps', () => {
  const big = forest(10_000);
  const all: [string, TreeOptions][] = [
    ...Object.entries(cases),
    ['opposite and beside', { ...cases.opposite, ...cases.beside }],
    ['radial and beside', { ...cases.radial, ...cases.beside }],
  ];
  for (const [name, options] of all) {
    const layout = tree(big, options);
    assert.equal(overlaps(layout), 0, name);
    assert.equal(layout.nodes.size, 10_000, name);
    for (const node of big.nodes) {
      const b = layout.nodes.get(node.id)!;
      assert.ok(b.width === node.width && b.height === node.height && b.x >= 0 && b.y >= 0, `${name}: node ${node.id}`);
      assert.ok(b.x + b.width <= layout.width && b.y + b.height <= layout.height, `${name}: node ${node.id} within the size`);
    }
  }
});

test('same input yields the same layout', () => {
  const input = forest(2_000, 7);
  for (const [name, options] of Object.entries(cases)) assert.deepEqual(tree(input, options), tree(input, options), name);
});

test('children sit one layer below their parent, which is centered over its first and last child', () => {
  const layout = tree(graph('r a<r b<r c<r d<a'));
  const at = (id: string) => { const b = layout.nodes.get(id)!; return [b.x, b.y]; };
  assert.deepEqual([at('a'), at('b'), at('c'), at('d'), at('r')], [[0, 68], [64, 68], [128, 68], [0, 136], [64, 0]]);
  assert.deepEqual([layout.width, layout.height], [168, 156]);
  // A wide subtree pushes its right sibling's subtree past it at every shared depth, not only at the siblings' own depth.
  const wide = tree(graph('r a<r b<r a1<a a2<a a3<a b1<b'));
  const box = (id: string) => wide.nodes.get(id)!;
  assert.equal(box('b1').x, box('a3').x + 40 + 24, 'b1 clears a3 by the node gap');
  assert.ok(box('b').x > box('a').x + 40 + 24, 'b moves past its least distance from a');
  assert.equal(overlaps(wide), 0);
});

test('right direction lays out the down layout of the turned nodes with x and y swapped', () => {
  const spec = 'r a<r b<r c<a d<a e<b f<e';
  const sized = (turned: boolean): LayoutGraph => ({
    nodes: nodes(spec).map((n, i) => ({ ...n, width: turned ? 20 + i * 3 : 40 + i * 5, height: turned ? 40 + i * 5 : 20 + i * 3 })),
    edges: [],
  });
  const down = tree(sized(false)), right = tree(sized(true), { direction: 'right' });
  for (const [id, b] of down.nodes) assert.deepEqual(right.nodes.get(id), { x: b.y, y: b.x, width: b.height, height: b.width }, String(id));
  assert.deepEqual([right.width, right.height], [down.height, down.width]);
});

test('opposite branches grow on the other side of their root', () => {
  const layout = tree(graph('r a<r b<r c<r d<r a1<a b1<b'), { direction: 'right', opposite: (id) => id === 'b' || id === 'd' });
  const box = (id: string) => layout.nodes.get(id)!;
  const r = box('r');
  for (const id of ['a', 'c', 'a1']) assert.ok(box(id).x >= r.x + r.width + 48, `${id} right of the root`);
  for (const id of ['b', 'd', 'b1']) assert.ok(box(id).x + box(id).width <= r.x - 48, `${id} left of the root`);
  assert.equal(center(box('a')).x - center(r).x, center(r).x - center(box('b')).x, 'both sides mirror the layer spacing');
  assert.equal(overlaps(layout), 0);
  const radial = tree(graph('r a<r b<r'), { direction: 'radial', opposite: () => true });
  assert.deepEqual(radial, tree(graph('r a<r b<r'), { direction: 'radial' }), 'radial does not use opposite');
});

test('beside children sit one layer below the parent beside its stem, the other children one layer further', () => {
  const layout = tree(graph('r a<r s<r t<r b<r b1<b'), { beside: (id) => (id === 's' ? 'after' : id === 't' ? 'before' : undefined) });
  const box = (id: string) => layout.nodes.get(id)!;
  const stem = center(box('r')).x;
  assert.equal(stem, (center(box('a')).x + center(box('b')).x) / 2, 'the parent stays centered over its other children');
  assert.deepEqual([box('r').y, box('s').y, box('t').y, box('a').y, box('b').y, box('b1').y], [0, 68, 68, 136, 136, 204]);
  assert.equal(box('s').x, stem + 12, 'after: half a node gap right of the stem');
  assert.equal(box('t').x + box('t').width, stem - 12, 'before: half a node gap left of the stem');
  // A beside child's own subtree shares depths with the other children and is packed against them.
  const deep = tree(graph('r a<r b<r s<r s1<s s2<s s3<s'), { beside: (id) => (id === 's' ? 'after' : undefined) });
  assert.equal(overlaps(deep), 0);
  assert.ok(deep.nodes.get('s1')!.x >= deep.nodes.get('b')!.x + 40 + 24, 's1 packs right of b');
});

test('radial puts the root at the center and each depth on a ring around it', () => {
  const input = forest(500, 3);
  const one: LayoutGraph = { nodes: input.nodes.map((n, i) => (i && n.parent === undefined ? { ...n, parent: 0 } : n)).slice(0, -3), edges: [] };
  const layout = tree(one, { direction: 'radial' });
  const depth = new Map<number | string, number>([[0, 0]]);
  for (const n of one.nodes) if (n.parent !== undefined) depth.set(n.id, depth.get(n.parent)! + 1);
  const c = center(layout.nodes.get(0)!);
  const reach: { lo: number; hi: number }[] = [];
  for (const [id, b] of layout.nodes) {
    const d = depth.get(id)!, p = center(b), r = Math.hypot(p.x - c.x, p.y - c.y), half = Math.hypot(b.width, b.height) / 2;
    reach[d] = { lo: Math.min(reach[d]?.lo ?? Infinity, r - half), hi: Math.max(reach[d]?.hi ?? -Infinity, r + half) };
  }
  for (let d = 1; d < reach.length; d++) assert.ok(reach[d]!.lo >= reach[d - 1]!.hi + 48 - 1e-6, `ring ${d} clears ring ${d - 1}`);
  assert.equal(overlaps(layout), 0);
});

test('radial with no node gap places a tree of zero width without spoiling the others', () => {
  const input: LayoutGraph = { nodes: [{ id: 'a', width: 0, height: 0 }, { id: 'b', width: 40, height: 20 }], edges: [] };
  const layout = tree(input, { direction: 'radial', nodeGap: 0 });
  assert.equal(overlaps(layout), 0);
  assert.deepEqual([...layout.nodes.values()], [{ x: 0, y: 10, width: 0, height: 0 }, { x: 0, y: 0, width: 40, height: 20 }]);
  assert.deepEqual([layout.width, layout.height], [40, 20]);
});

test('the nodes on a parent cycle are roots, the nodes below them keep their parent, as readGraph reads them', () => {
  const layout = tree(graph('x<z y<x z<y w<y s<s'));
  assert.deepEqual([...layout.parents.keys()], ['w']);
  const box = (id: string) => layout.nodes.get(id)!;
  assert.deepEqual(['x', 'y', 'z', 'w', 's'].map((id) => box(id).y), [0, 0, 0, 68, 0]);
  assert.deepEqual(['x', 'y', 'z', 's'].map((id) => box(id).x), [0, 64, 128, 192], 'roots side by side in input order');
});

test('roots sit side by side in input order, a missing parent making a root', () => {
  const layout = tree(graph('p q<p r<nobody s<r'));
  const box = (id: string) => layout.nodes.get(id)!;
  assert.deepEqual([box('p').x, box('r').x], [0, 64]);
  assert.deepEqual([box('q').y, box('s').y], [68, 68]);
});

test('edges and parent lines turn at right angles between box borders', () => {
  const input: LayoutGraph = { nodes: nodes('r a<r b<r c<a'), edges: [{ id: 'ab', source: 'a', target: 'b' }, { id: 'cc', source: 'c', target: 'c' }] };
  const layout = tree(input);
  const ends = (path: { points: readonly Point[] }, a: string, b: string) => {
    assert.ok(path.points.length === 2 || path.points.length === 4, `${a} to ${b}: one segment or a turn halfway`);
    assert.ok(onBorder(layout.nodes.get(a)!, path.points[0]!) && onBorder(layout.nodes.get(b)!, path.points.at(-1)!), `${a} to ${b}`);
    for (let k = 1; k < path.points.length; k++) assert.ok(path.points[k - 1]!.x === path.points[k]!.x || path.points[k - 1]!.y === path.points[k]!.y, `${a} to ${b}: right angles`);
  };
  ends(layout.edges.get('ab')!, 'a', 'b');
  for (const [child, parent] of [['a', 'r'], ['b', 'r'], ['c', 'a']]) ends(layout.parents.get(child!)!, parent!, child!);
  // A parent line leaves the parent's bottom and enters the child's top, even where the boxes are farther apart across.
  const wide = tree({ nodes: [{ id: 'r', width: 40, height: 20 }, ...['a', 'b', 'c'].map((id) => ({ id, width: 200, height: 20, parent: 'r' }))], edges: [] }, { layerGap: 10 });
  for (const child of ['a', 'c']) {
    const [p, c] = [wide.nodes.get('r')!, wide.nodes.get(child)!], points = wide.parents.get(child)!.points;
    assert.deepEqual([points[0]!.y, points.at(-1)!.y], [p.y + p.height, c.y], `r to ${child}: bottom to top`);
  }
  assert.deepEqual(layout.edges.get('cc'), layered({ nodes: [{ id: 'c', width: 40, height: 20, fixed: layout.nodes.get('c')! }], edges: [{ id: 'cc', source: 'c', target: 'c' }] }).edges.get('cc'));
  assert.ok(![...layout.edges.values(), ...layout.parents.values()].some((p) => p.reversed));
});

test('fixed nodes keep their corner, their children become roots, and the tree moves past them', () => {
  const input: LayoutGraph = { nodes: nodes('r a<r f<r g<f').map((n) => (n.id === 'f' ? { ...n, fixed: { x: 10, y: 10 } } : n)), edges: [] };
  const layout = tree(input);
  assert.deepEqual(layout.nodes.get('f'), { x: 10, y: 10, width: 40, height: 20 });
  assert.equal(overlaps(layout), 0);
  assert.equal(layout.nodes.get('r')!.y, 10 + 20 + 48, 'laid out boxes start a layer gap past the fixed box');
  assert.equal(layout.nodes.get('g')!.y, layout.nodes.get('r')!.y, 'g, under a fixed parent, is a root');
  assert.ok(layout.parents.has('g') && layout.parents.has('f'), 'the hierarchy lines still reach the fixed node');
  const away = tree({ nodes: [{ id: 'f', width: 40, height: 20, fixed: { x: -100, y: 500 } }, ...nodes('r a<r')], edges: [] });
  assert.deepEqual([away.nodes.get('r')!.y, away.width, away.height], [0, 100 + 40, 520], 'no overlap, no move; the size reaches the negative corner');
});

test('tree refuses input it cannot place', () => {
  assert.throws(() => tree(graph('a a')), /duplicate node id a/);
  assert.throws(() => tree({ nodes: nodes('a'), edges: [{ id: 'x', source: 'a', target: 'b' }] }), /edge x has an end that is not a node/);
  assert.throws(() => tree(graph('a', { width: -1, height: 1 })), /node a size/);
  assert.throws(() => tree(graph('a'), { nodeGap: Number.NaN }), /nodeGap/);
  assert.throws(() => tree(graph('a'), { layerGap: Infinity }), /layerGap/);
  assert.deepEqual(tree({ nodes: [], edges: [] }), { nodes: new Map(), edges: new Map(), parents: new Map(), width: 0, height: 0 });
});

test('nodes of even size sit on whole px at any whole node gap, odd ones and a stem included, so lines from their middles are sharp', () => {
  const base = forest(300);
  const even = { ...base, nodes: base.nodes.map((v) => ({ ...v, width: 2 * Math.ceil(v.width / 2), height: 2 * Math.ceil(v.height / 2) })) };
  for (const [name, options] of Object.entries(cases)) {
    if (name === 'radial') continue;
    for (const nodeGap of [19, 31]) {
      const off = [...tree(even, { ...options, nodeGap, layerGap: 47 } as TreeOptions).nodes].filter(([, b]) => !Number.isInteger(b.x) || !Number.isInteger(b.y));
      assert.deepEqual(off, [], `${name} nodeGap ${nodeGap}`);
    }
  }
});
