import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resourceTree } from '../src/resource-tree.ts';

const tree = (parents: Record<string, string | null>) => resourceTree(Object.keys(parents), (id) => parents[id]).map((n) => `${n.id}:${n.level}${n.children ? '+' : ''}`);

test('resourceTree puts children under their parent in the order given', () => {
  assert.deepEqual(tree({ a1: 'a', a: null, b: null, a2: 'a', a2x: 'a2' }), ['a:0+', 'a1:1', 'a2:1+', 'a2x:2', 'b:0']);
});

test('a missing parent and a loop leave every resource in the tree once', () => {
  assert.deepEqual(tree({ a: 'gone', b: 'b', c: 'd', d: 'c' }), ['a:0', 'b:0', 'c:0+', 'd:1']);
});

test('a chain deeper than the call stack allows', () => {
  const ids = Array.from({ length: 5000 }, (_, i) => i);
  assert.equal(resourceTree(ids, (i) => (i as number) - 1).at(-1)!.level, 4999);
});
