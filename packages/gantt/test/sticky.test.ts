import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Row } from '@flowact/data';
import { branchesOver, branchSpans, stuckAt } from '../src/sticky.ts';

const rec = (id: string, level: number, open = false, group: string | null = null): Row => ({ kind: 'record', id, level, context: false, hasChildren: open, expanded: open, group }) as Row;
const group = (key: string, depth: number): Row => ({ kind: 'group', key, depth }) as unknown as Row;

test('an open parent stays over its branch, under its own parents, and the end of the branch pushes it', () => {
  // 0 S / 1 A / 2 T / 3 B / 4 C / 5 D / 6 U
  const at = branchSpans([rec('S', 0, true), rec('A', 1), rec('T', 1, true), rec('B', 2), rec('C', 2), rec('D', 1), rec('U', 0)]);
  const stuck = (y: number, most = 9) => stuckAt(at, y, 10, most).map((s) => [s.row, s.push]);
  assert.deepEqual(stuck(0), [], 'nothing is scrolled over');
  assert.deepEqual(stuck(5), [[0, 0]]);
  assert.deepEqual(stuck(15), [[0, 0], [2, 0]], 'T is under S, half over its own place');
  assert.deepEqual(stuck(33), [[0, 0], [2, -3]], 'T ends at 50, where D starts');
  assert.deepEqual(stuck(33, 1), [[0, 0]]);
  assert.deepEqual(stuck(55), [[0, -5]]);
  assert.deepEqual(stuck(60), []);
  assert.deepEqual(branchesOver(at.outer, at.end, 4), [0, 2]);
  assert.deepEqual(branchesOver(at.outer, at.end, 99), []);
});

test('groups stay over the parents in them, and a shut parent does not stay', () => {
  const { outer, end } = branchSpans([group('g', 0), group('h', 1), rec('S', 0, true, 'h'), rec('A', 1, false, 'h'), rec('B', 0, false, 'h'), group('i', 0), rec('C', 0, false, 'i')]);
  assert.deepEqual([...outer], [-1, 0, 1, 2, 1, -1, 5]);
  assert.deepEqual([...end], [5, 5, 4, 0, 0, 7, 0]);
});
