import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Id } from '@flowact/data';
import { attachPorts, graphPorts, layered, listEdges, orthogonal, storeEdges, tree, type GraphEdge, type GraphLayout, type LayoutGraph, type NodeBox, type NodePort, type Point, type PortRelation } from '@flowact/graph';
import { endSide, portOf, portPoint, sideOf } from '../src/layout.ts';
import { sceneOf } from '../src/view/scene.ts';

const PORTS: readonly NodePort[] = [
  { id: 'in', side: 'top' },
  { id: 'yes', side: 'bottom', at: 0.25 },
  { id: 'no', side: 'bottom', at: 0.75 },
  { id: 'left', side: 'left' },
  { id: 'right', side: 'right', at: 0.3 },
];

/** A repeatable random number source. */
function random(seed: number) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

function sample(seed: number, n: number): LayoutGraph {
  const next = random(seed), pick = () => PORTS[Math.floor(next() * PORTS.length)]!.id;
  const edges = Array.from({ length: n + 4 }, (_, k) => {
    const i = k < n - 1 ? k + 1 : Math.floor(next() * n);
    return { id: `e${k}`, source: k < n - 1 ? Math.floor(next() * i) : Math.floor(next() * n), target: i, ...(next() < 0.8 && { sourcePort: pick() }), ...(next() < 0.8 && { targetPort: pick() }) };
  });
  // A loop from a port to itself has no length to draw.
  const real = edges.filter((e) => e.source !== e.target || e.sourcePort !== e.targetPort);
  return { nodes: Array.from({ length: n }, (_, id) => ({ id, width: 80 + Math.round(next() * 80), height: 40 + Math.round(next() * 30), ports: PORTS, ...(id && { parent: Math.floor((id - 1) / 2) }) })), edges: real };
}

const inside = (b: NodeBox, u: Point, v: Point) => Math.min(u.x, v.x) < b.x + b.width - 0.01 && Math.max(u.x, v.x) > b.x + 0.01 && Math.min(u.y, v.y) < b.y + b.height - 0.01 && Math.max(u.y, v.y) > b.y + 0.01;

/** Checks every end and turn, and returns how many paths pass through a box that is not one of their ends. */
function check(graph: LayoutGraph, layout: Pick<GraphLayout, 'nodes' | 'edges'>, what: string): number {
  let through = 0;
  for (const e of graph.edges) {
    const p = layout.edges.get(e.id)!.points, [a, b] = [layout.nodes.get(e.source)!, layout.nodes.get(e.target)!];
    const say = `${what} ${e.id} ${JSON.stringify({ ...e, p, a, b })}`;
    for (const [box, port, q, r] of [[a, e.sourcePort, p[0]!, p[1]!], [b, e.targetPort, p.at(-1)!, p.at(-2)!]] as const) {
      const at = portOf(PORTS, port);
      if (!at) continue;
      const want = portPoint(box, at);
      assert.ok(Math.abs(q.x - want.x) < 1 && Math.abs(q.y - want.y) < 1, `not at its port: ${say}`);
      assert.equal(endSide(box, q, r), sideOf(at), `leaves by another side: ${say}`);
    }
    for (let k = 1; k < p.length; k++) assert.ok(p[k]!.x === p[k - 1]!.x || p[k]!.y === p[k - 1]!.y, `not right-angled: ${say}`);
    const boxes = [...layout.nodes.values()];
    if (e.sourcePort && e.targetPort) for (const o of [a, b]) for (let k = 1; k < p.length; k++) assert.ok(!inside(o, p[k - 1]!, p[k]!), `through its own box: ${say}`);
    if (boxes.some((o) => o !== a && o !== b && p.some((q, k) => k && inside(o, p[k - 1]!, q)))) through++;
  }
  return through;
}

test('every layout starts and ends edges at their ports, turning only at right angles and never through its own box', () => {
  let [edges, through] = [0, 0];
  for (let seed = 1; seed <= 60; seed++) {
    const graph = sample(seed * 7919, 12);
    edges += graph.edges.length;
    for (const direction of ['down', 'right'] as const) through += check(graph, attachPorts(graph, layered(graph, { direction })), `layered ${direction} ${seed}`);
    check(graph, attachPorts(graph, tree(graph)), `tree ${seed}`);
    assert.equal(check(graph, orthogonal(graph, layered(graph)), `orthogonal ${seed}`), 0);
  }
  // Ports a layout did not place for can leave a line no free way in the gaps it has; `orthogonal` searches for one.
  assert.ok(through < edges * 2 * 0.1, `${through} of ${edges * 2} layered paths pass through a box`);
});

test('layered orders children as the ports of their parent, and an edge between facing ports turns once', () => {
  const ports: NodePort[] = [{ id: 'a', side: 'bottom', at: 0.2 }, { id: 'b', side: 'bottom', at: 0.8 }, { id: 'in', side: 'top' }];
  const node = (id: Id) => ({ id, width: 120, height: 40, ports });
  const graph: LayoutGraph = { nodes: ['top', 'x', 'y'].map(node), edges: [{ id: '1', source: 'top', target: 'x', sourcePort: 'b', targetPort: 'in' }, { id: '2', source: 'top', target: 'y', sourcePort: 'a', targetPort: 'in' }] };
  const out = layered(graph);
  assert.ok(out.nodes.get('y')!.x < out.nodes.get('x')!.x, 'the port on the left has its child on the left');
  assert.deepEqual(attachPorts(graph, out).edges, out.edges, 'the paths are at the ports already');
  // The same graph, and one whose port moved: the part is drawn anew.
  assert.deepEqual(layered(graph, { previous: out }).edges, out.edges);
  const moved = { ...graph, nodes: graph.nodes.map((n) => ({ ...n, ports: ports.map((p) => (p.id === 'a' ? { ...p, at: 0.3 } : p)) })) };
  assert.equal(layered(moved, { previous: out }).edges.get('2')!.points[0]!.x, out.nodes.get('top')!.x + 36);
});

test('without ports, and for a port a node does not have, every layout is as before', () => {
  const graph = sample(5, 12), bare = { nodes: graph.nodes.map(({ ports: _, ...n }) => n), edges: graph.edges.map(({ sourcePort: _, targetPort: __, ...e }) => e) };
  for (const lay of [layered, tree, (g: LayoutGraph) => orthogonal(g, layered(g))]) {
    const plain = lay(bare);
    assert.deepEqual(attachPorts(bare, plain).edges, plain.edges);
    const unknown = { nodes: graph.nodes, edges: bare.edges.map((e) => ({ ...e, sourcePort: 'gone' })) };
    assert.deepEqual([...attachPorts(unknown, lay(unknown)).nodes], [...plain.nodes]);
  }
});

test('the scene routes placed nodes by their ports, within its canvas, and keeps lines of two ports apart', () => {
  interface N { readonly id: string; readonly x: number; readonly y: number; readonly parent?: string; readonly after?: readonly PortRelation[] }
  const ports = graphPorts<N>(() => PORTS);
  const store = createStore<N>({
    getId: (n) => n.id,
    records: [
      { id: 'a', x: 0, y: 0 },
      { id: 'b', x: 0, y: 200, after: [{ source: 'a', sourcePort: 'left', targetPort: 'left' }, { source: 'a', sourcePort: 'yes', targetPort: 'right' }, { source: 'a', sourcePort: 'no', targetPort: 'in' }] },
    ],
  });
  const edges = listEdges(store, (n) => n.id, 'after');
  const scene = sceneOf(store, { id: (n) => n.id, edges, position: { x: 'x', y: 'y' } }, { width: 120, height: 48 }, null, new Set(), undefined, undefined, undefined, ports);
  check({ nodes: [], edges: edges.read() }, scene.layout, 'scene');
  for (const { points } of scene.layout.edges.values()) for (const p of points) assert.ok(p.x + scene.origin.x > 0 && p.x + scene.origin.x < scene.layout.width);
  const turns = [...scene.layout.edges.values()].map((p) => p.points.slice(1, -1).map((q) => q.y));
  assert.equal(new Set(turns[1]!.filter((y) => turns[2]!.includes(y))).size, 0, 'the lines of yes and no share no line across');
  // A collapsed group takes the edge at its border.
  const fields = { id: (n: N) => n.id, edges, parent: 'parent' as const, position: { x: 'x' as const, y: 'y' as const } };
  store.transact((d) => (d.add({ id: 'g', x: 300, y: 0 }), d.update('a', (r) => ({ ...r, parent: 'g' }))));
  const folded = sceneOf(store, fields, { width: 120, height: 48 }, null, new Set(['g']), undefined, undefined, undefined, ports);
  assert.deepEqual([...folded.edges.values()].map((e: GraphEdge) => [e.source, e.sourcePort, e.targetPort]), [['g', undefined, 'left']]);
});

test('accessors read and write ports, and two edges that differ only by port are two edges', () => {
  interface N { readonly id: string; readonly after?: readonly PortRelation[] }
  const store = createStore<N>({ getId: (n) => n.id, records: [{ id: 'a' }, { id: 'b' }] });
  const edges = listEdges(store, (n) => n.id, 'after');
  assert.equal(edges.connect('a', 'b', undefined, { sourcePort: 'yes', targetPort: 'in' }), null);
  assert.deepEqual(store.get('b'), { id: 'b', after: [{ source: 'a', sourcePort: 'yes', targetPort: 'in' }] });
  assert.equal(edges.connect('a', 'b', undefined, { sourcePort: 'no', targetPort: 'in' }), null);
  assert.deepEqual(edges.connect('a', 'b', undefined, { sourcePort: 'no', targetPort: 'in' }), { kind: 'duplicate' });
  assert.equal(edges.setKind('b:0', 'x'), null);
  assert.deepEqual(edges.read()[0], { id: 'b:0', source: 'a', target: 'b', kind: 'x', sourcePort: 'yes', targetPort: 'in' });
  interface E { readonly id: number; readonly from: string; readonly to: string; readonly out?: string; readonly in?: string }
  const links = createStore<E>({ getId: (e) => e.id, records: [] });
  const stored = storeEdges(links, { id: (e) => e.id, source: 'from', target: 'to', sourcePort: 'out', targetPort: 'in', create: (e) => ({ id: 1, from: e.source as string, to: e.target as string, ...(e.sourcePort !== undefined && { out: e.sourcePort }), ...(e.targetPort !== undefined && { in: e.targetPort }) }) });
  assert.equal(stored.connect('a', 'b', undefined, { sourcePort: 'yes' }), null);
  assert.deepEqual(stored.read(), [{ id: '1', source: 'a', target: 'b', sourcePort: 'yes' }]);
});
