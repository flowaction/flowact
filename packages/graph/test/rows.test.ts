import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LayoutEdge, NodeBox } from '@flowact/graph';
import { rowPaths } from '../src/rows.ts';

test('rowPaths: ends alike into a row share its point; another look and the row\'s own start get their own', () => {
  // Rows a, b, c one under another, d to the right under them: a, b and c all wait on d's row being free.
  const rows = new Map<string, NodeBox>([
    ['a', { x: 0, y: 0, width: 100, height: 40 }],
    ['b', { x: 0, y: 60, width: 100, height: 40 }],
    ['c', { x: 0, y: 120, width: 100, height: 40 }],
    ['d', { x: 300, y: 180, width: 100, height: 40 }],
    ['e', { x: 500, y: 240, width: 100, height: 40 }],
  ]);
  const edges: LayoutEdge[] = [
    { id: 'a-d', source: 'a', target: 'd' },
    { id: 'b-d', source: 'b', target: 'd' },
    { id: 'c-d', source: 'c', target: 'd', look: 'critical' },
    { id: 'd-e', source: 'd', target: 'e' },
  ];
  const paths = rowPaths(rows, edges, 12);
  const end = (id: string) => paths.get(id)!.points.at(-1)!;
  assert.deepEqual(end('a-d'), end('b-d'));
  assert.ok(Math.abs(end('c-d').y - end('a-d').y) >= 12, 'the critical end has its own point on d\'s left side');
  for (const [id, p] of paths) {
    assert.ok(p.points.every((q, k) => !k || q.x === p.points[k - 1]!.x || q.y === p.points[k - 1]!.y), `${id} turns at right angles`);
  }
});
