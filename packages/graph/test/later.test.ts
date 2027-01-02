import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layered, type LayoutGraph } from '@flowact/graph';
import { stay } from '../src/view/later.ts';

const size = { width: 100, height: 40 };
const node = (id: string, more = {}) => ({ id, ...size, ...more });
const edge = (source: string, target: string) => ({ id: `${source}-${target}`, source, target });
const ends = (g: LayoutGraph) => new Map(g.edges.map((e) => [e.id, [e.source, e.target]] as const));

const chain: LayoutGraph = { nodes: ['a', 'b', 'c'].map((id) => node(id)), edges: [edge('a', 'b'), edge('b', 'c')] };
const base = layered(chain);

test('nodes and edges stay, and a new node stands between those it joins, under the only one, or under everything', () => {
  const next = { nodes: [...chain.nodes, node('x'), node('y'), node('z')], edges: [edge('a', 'x'), edge('x', 'b'), edge('b', 'c'), edge('c', 'y')] };
  const at = stay(next, base, ends(chain));
  for (const id of ['a', 'b', 'c']) assert.equal(at.nodes.get(id), base.nodes.get(id));
  const [a, b, c] = ['a', 'b', 'c'].map((id) => base.nodes.get(id)!) as [typeof size & { x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
  assert.deepEqual(at.nodes.get('x'), { ...size, x: a.x, y: (a.y + b.y) / 2 });
  assert.deepEqual(at.nodes.get('y'), { ...size, x: c.x, y: c.y + 64 });
  assert.deepEqual(at.nodes.get('z'), { ...size, x: 0, y: c.y + 64 });
  assert.deepEqual([...at.edges], [['b-c', base.edges.get('b-c')]]);
});

test('an edge whose id now joins others, or whose node has another size, loses its path', () => {
  const was = new Map([...ends(chain), ['b-c', ['a', 'c']] as const]);
  assert.deepEqual([...stay(chain, base, was).edges.keys()], ['a-b']);
  const grown = stay({ ...chain, nodes: [node('a'), node('b'), node('c', { height: 80 })] }, base, ends(chain));
  assert.deepEqual([[...grown.edges.keys()], grown.nodes.get('c')], [['a-b'], { ...base.nodes.get('c'), height: 80 }]);
});

test('a layout input and its result go through a worker', () => {
  const g: LayoutGraph = { nodes: [node('a', { ports: [{ id: 'out', side: 'right' }] }), node('b', { parent: 'a' })], edges: [edge('a', 'b')] };
  assert.deepEqual(structuredClone(layered(structuredClone(g))), layered(g));
});
