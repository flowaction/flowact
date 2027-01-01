// Levels of a pivot that keep their largest or smallest members. Expected values are worked out by hand, and a pivot
// of random records is compared with one made by filtering and renaming the records first.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { derivePivot, deriveTopPivot, type PivotKeep, type PivotMember, type PivotResult, type PivotTopLevel, type Scalar } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';

interface Sale {
  readonly owner: Scalar;
  readonly team: string;
  readonly cost: number | null;
}
const SALES: readonly Sale[] = [
  { owner: 'ann', team: 'x', cost: 10 },
  { owner: 'ann', team: 'y', cost: 10 },
  { owner: 'bob', team: 'x', cost: 30 },
  { owner: 'cy', team: 'x', cost: 5 },
  { owner: 'cy', team: 'y', cost: 1 },
  { owner: 'cy', team: 'y', cost: 1 },
  { owner: 'dee', team: 'y', cost: null },
  { owner: null, team: 'x', cost: 2 },
];
const owner = (keep?: PivotKeep): PivotTopLevel<Sale> => ({ kind: 'value', value: (s) => s.owner, ...(keep && { keep }) });
const team = (keep?: PivotKeep): PivotTopLevel<Sale> => ({ kind: 'value', value: (s) => s.team, ...(keep && { keep }) });
const cost = { key: 'cost', fn: 'sum', value: (s: Sale) => s.cost } as const;
const named = (m: PivotMember): string => (m.kind === 'value' ? String(m.value) : m.kind);
const lines = (r: PivotResult, column = 0): string[] => r.rows.map((path, i) => `${path.map(named).join('/') || 'total'} ${r.cells[i]![column]!.count} ${r.cells[i]![column]!.aggregates.cost}`);
const top = (rows: readonly PivotTopLevel<Sale>[], columns: readonly PivotTopLevel<Sale>[] = [], records = SALES): PivotResult => deriveTopPivot(records, { rows, columns, values: [cost] });

test('the largest members stay in their own order, and the others are one member after them', () => {
  assert.deepEqual(lines(top([owner({ count: 2, by: 'cost' })])), ['total 8 59', 'ann 2 20', 'bob 1 30', 'others 5 9']);
  assert.deepEqual(top([owner({ count: 2, by: 'cost' })]).rows.at(-1), [{ kind: 'others' }]);
  assert.deepEqual(lines(top([owner({ count: 1 })])), ['total 8 59', 'cy 3 7', 'others 5 52'], 'by the record count without a value');
});

test('the smallest members: a member without a value ranks last either way, and equal ones go by their order', () => {
  assert.deepEqual(lines(top([owner({ count: 2, by: 'cost', pick: 'smallest' })])), ['total 8 59', 'dee 1 0', 'null 1 2', 'others 6 57'], 'an empty sum is 0');
  const max = { key: 'cost', fn: 'max', value: (s: Sale) => s.cost } as const;
  const by = (pick: 'largest' | 'smallest') => lines(deriveTopPivot(SALES, { rows: [owner({ count: 4, by: 'cost', pick })], columns: [], values: [max] })).slice(1, -1).map((l) => l.split(' ')[0]);
  assert.deepEqual([by('largest'), by('smallest')], [['ann', 'bob', 'cy', 'null'], ['ann', 'bob', 'cy', 'null']]);
  assert.deepEqual(lines(top([team({ count: 1 })])), ['total 8 59', 'x 4 47', 'others 4 12'], 'x and y have four records each');
});

test('the others can have no line and still count, or not count at all', () => {
  assert.deepEqual(lines(top([owner({ count: 2, by: 'cost', others: 'hide' })])), ['total 8 59', 'ann 2 20', 'bob 1 30']);
  assert.deepEqual(lines(top([owner({ count: 2, by: 'cost', others: 'drop' })])), ['total 3 50', 'ann 2 20', 'bob 1 30']);
  assert.deepEqual(lines(top([owner({ count: 9, others: 'drop' })])), lines(derivePivot(SALES, { rows: [owner()], columns: [], values: [cost] })), 'as many members as there are: nothing is left out');
});

test('an inner level ranks under each outer member, and under the others', () => {
  assert.deepEqual(lines(top([owner({ count: 1, by: 'cost' }), team({ count: 1, by: 'cost' })])), ['total 8 59', 'bob 1 30', 'bob/x 1 30', 'others 7 29', 'others/x 3 17', 'others/others 4 12']);
});

test('each axis ranks over every record, whatever the other leaves out', () => {
  const r = top([owner({ count: 1, by: 'cost', others: 'drop' })], [team({ count: 1, by: 'cost', others: 'drop' })]);
  assert.deepEqual([r.rows, r.columns].map((a) => a.map((p) => p.map(named).join())), [['', 'bob'], ['', 'x']]);
  const s = top([owner({ count: 1, by: 'cost', others: 'drop', pick: 'smallest' })], [team({ count: 1, by: 'cost' })]);
  assert.deepEqual([lines(s), s.columns], [['total 1 0', 'dee 1 0'], [[], [{ kind: 'others' }]]], 'x is the larger team over every record, and has none of this owner');
});

test('a level that keeps some has no line for a listed member or a range cell without records, and keeps the listed order', () => {
  const level: PivotTopLevel<Sale> = { kind: 'value', value: (s) => s.owner, order: ['zed', 'cy', 'bob'], keep: { count: 3, by: 'cost' } };
  assert.deepEqual(lines(top([level])), ['total 8 59', 'cy 3 7', 'bob 1 30', 'ann 2 20', 'others 2 2']);
  const day = (n: number) => (n * 86_400_000) as WallTime;
  const date: PivotTopLevel<number> = { kind: 'date', time: (n) => day(n), by: { unit: 'day', range: { from: day(0), to: day(9) } }, keep: { count: 1 } };
  assert.deepEqual(deriveTopPivot([2, 2, 4], { rows: [date], columns: [] }).rows, [[], [{ kind: 'bucket', from: day(2), to: day(3) }], [{ kind: 'others' }]]);
});

test('a keep that is no keep throws before any record is read', () => {
  const unread = { *[Symbol.iterator]() { assert.fail('read'); } };
  for (const keep of [{ count: 0 }, { count: 1.5 }, { count: NaN }, { count: 1, by: 'gone' }, { count: 1, pick: 'top' }, { count: 1, others: 'sum' }])
    assert.throws(() => deriveTopPivot(unread as Iterable<Sale>, { rows: [owner(keep as PivotKeep)], columns: [], values: [cost] }), RangeError, JSON.stringify(keep));
});

test('without a keep it is derivePivot', () => {
  const q = { rows: [owner()], columns: [team()], values: [cost] };
  assert.deepEqual(deriveTopPivot(SALES, q), derivePivot(SALES, q));
});

test('random pivots: the others are the sum of what derivePivot has for the members left out', () => {
  let seed = 7;
  const next = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 60; round++) {
    const records: Sale[] = Array.from({ length: 1 + next(60) }, () => ({ owner: [null, 'a', 'b', 'c', 'd', 'e'][next(6)]!, team: 'xyz'[next(3)]!, cost: next(20) - 5 }));
    const count = 1 + next(4);
    const full = derivePivot(records, { rows: [owner()], columns: [team()], values: [cost] });
    const sums = full.cells.slice(1).map((c, i) => ({ i: i + 1, n: c[0]!.aggregates.cost! }));
    const kept = new Set([...sums].sort((a, b) => b.n - a.n || a.i - b.i).slice(0, count).map((s) => s.i));
    const got = deriveTopPivot(records, { rows: [owner({ count, by: 'cost' })], columns: [team()], values: [cost] });
    const want = full.rows.flatMap((path, i) => (i === 0 || kept.has(i) ? [[path, full.cells[i]!] as const] : []));
    const rest = sums.filter((s) => !kept.has(s.i));
    assert.deepEqual(got.rows, [...want.map(([p]) => p), ...(rest.length ? [[{ kind: 'others' }]] : [])]);
    assert.deepEqual(got.cells.slice(0, want.length), want.map(([, c]) => c));
    if (rest.length) assert.deepEqual(got.cells.at(-1)!.map((c) => c.aggregates.cost), full.columns.map((_, j) => rest.reduce((sum, r) => sum + full.cells[r.i]![j]!.aggregates.cost!, 0)));
  }
});
