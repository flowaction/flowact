// The rows the grid lays out: pinned records at the two ends of the derived list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveRows } from '@flowact/data';
import { placeRows } from '../src/rows.ts';

const records = new Map(['a', 'b', 'c', 'd'].map((id, i) => [id, { id, n: i }]));
const source = { ids: () => [...records.keys()], get: (id: string | number) => records.get(String(id)) };
const exists = (id: string | number) => records.has(String(id));
const shown = (d: ReturnType<typeof placeRows>) => d.rows.rows.map((r) => (r.kind === 'record' ? r.id : r.key));

test('pinned records leave their place, a filtered one shows, and each shows once', () => {
  const d = deriveRows(source, { filter: (r) => r.n < 3 });
  const p = placeRows(d, { top: ['d', 'gone'], bottom: ['a', 'd'] }, exists);
  assert.deepEqual(shown(p), ['d', 'b', 'c', 'a']);
  assert.deepEqual([p.top, p.bottom, p.rows.count, p.rows.indexOf('a'), p.rows.indexOf('gone')], [1, 1, 3, 3, -1]);
});

test('with no pinned record the derived rows come back as they are', () => {
  const d = deriveRows(source, {});
  assert.equal(placeRows(d, { top: ['gone'] }, exists).rows, d);
});
