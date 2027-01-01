// The rows the grid lays out: pinned records at the two ends of the derived list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveRows } from '@flowact/data';
import { groupSpans, placeRows, topRows, withFooters } from '../src/rows.ts';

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

test('each row knows its innermost group, and each group where it ends', () => {
  const d = deriveRows(source, { groupBy: [{ value: (r) => r.n < 3 }, { value: (r) => r.n % 2 }] });
  const { rows } = placeRows(d, { top: ['d'] }, exists);
  const { own, end } = groupSpans(rows.rows);
  rows.rows.forEach((r, i) => {
    if (r.kind === 'group') assert.equal(own[i], i);
    else assert.equal(own[i] === -1 ? null : (rows.rows[own[i] as number] as { key: string }).key, r.group);
  });
  const ends = rows.rows.flatMap((r, i) => (r.kind === 'group' ? [[r.depth, i, end[i] as number]] : []));
  for (const [depth, i, to] of ends as [number, number, number][]) {
    const next = rows.rows.findIndex((r, k) => k > i && r.kind === 'group' && r.depth <= depth);
    assert.equal(to, next === -1 ? rows.rows.length : next);
  }
});

test('a page counts outermost rows, wherever their children stand', () => {
  const d = deriveRows(source, { parent: (r) => (r.id === 'b' ? 'a' : null) });
  const tops = topRows(d.rows, 0, d.rows.length);
  assert.deepEqual([tops.total, tops.at(0), tops.at(1), tops.at(9)], [3, 0, 2, 4]);
  assert.deepEqual([0, 1, 2, 3].map(tops.of), [0, 0, 1, 2]);
});

test('a footer row stands after the last row of each open group that has records', () => {
  const groupBy = [{ value: (r: { n: number }) => r.n < 3, order: [true, false, null] }, { value: (r: { n: number }) => r.n % 2 }];
  const closed = '[false,1]';
  const d = withFooters(deriveRows(source, { groupBy, collapsedGroups: new Set([closed]) }));
  const name = (r: (typeof d.rows)[number]) => (r.kind === 'record' ? r.id : `${r.footer ? '/' : ''}${r.key}`);
  assert.deepEqual(d.rows.map(name), ['[true]', '[true,0]', 'a', 'c', '/[true,0]', '[true,1]', 'b', '/[true,1]', '/[true]', '[false]', closed, '/[false]', '[null]']);
  assert.deepEqual([d.indexOf('c'), d.rows[d.indexOf('b')]], [3, { kind: 'record', id: 'b', group: '[true,1]', level: 0, hasChildren: false, expanded: true, context: false }]);
  const { own, end } = groupSpans(d.rows);
  assert.deepEqual([...own], [0, 1, 1, 1, 1, 5, 5, 5, 0, 9, 10, 9, 12]);
  assert.deepEqual([0, 1, 5, 9, 10, 12].map((i) => end[i]), [9, 5, 8, 12, 11, 13], 'a group ends after its footer');
  const tops = topRows(d.rows, 0, d.rows.length);
  assert.deepEqual([tops.total, tops.at(1), tops.of(8)], [3, 9, 0]);
});
