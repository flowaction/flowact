// Headless pivot. Expected values are worked out by hand from the design.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import type { WallTime } from '@flowact/recurrence';
import {
  derivePivot,
  deriveBuckets,
  deriveRows,
  pivotFixedCells,
  PivotSizeError,
  type BucketAggregate,
  type BucketRequest,
  type ComputeRequest,
  type ComputeResult,
  type FullProvider,
  type PivotCell,
  type PivotLevel,
  type PivotMember,
  type PivotQuery,
  type PivotRequest,
  type PivotResult,
  type Scalar,
} from '@flowact/data';

/** Wall ms of a Gregorian date-time; years 0..99 stay literal. */
function w(year: number, month: number, day: number, hour = 0, minute = 0): WallTime {
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day);
  d.setUTCHours(hour, minute);
  return d.getTime() as WallTime;
}
const v = (value: Scalar): PivotMember => ({ kind: 'value', value });
const b = (from: WallTime, to: WallTime): PivotMember => ({ kind: 'bucket', from, to });
const OUTSIDE: PivotMember = { kind: 'outside' };
const EMPTY: PivotMember = { kind: 'empty' };
const UNREADABLE: PivotMember = { kind: 'unreadable' };

interface Task {
  readonly id: string;
  readonly owner: Scalar;
  readonly due: number | null | undefined;
  readonly cost: number | null;
}
const tasks: readonly Task[] = [
  { id: 'a', owner: 'kim', due: w(2026, 11, 3), cost: 3 },
  { id: 'b', owner: 'lee', due: w(2026, 11, 20, 15), cost: 5 },
  { id: 'c', owner: 'kim', due: w(2026, 12, 1), cost: 7 },
  { id: 'd', owner: null, due: null, cost: 2 },
  { id: 'e', owner: 'lee', due: undefined, cost: null },
];
const owner: PivotLevel<Task> = { kind: 'value', value: (t) => t.owner };
// A value level takes no label: the pivot would not show it.
// @ts-expect-error label is not a value level part
export const labelled: PivotLevel<Task> = { kind: 'value', value: (t) => t.owner, label: String };
const due = (by: Extract<PivotLevel<Task>, { kind: 'date' }>['by']): PivotLevel<Task> => ({ kind: 'date', time: (t) => t.due as WallTime | null | undefined, by });
const cost: BucketAggregate<Task> = { key: 'cost', fn: 'sum', value: (t) => t.cost };
const top: BucketAggregate<Task> = { key: 'top', fn: 'max', value: (t) => t.cost };
const counts = (r: PivotResult, column = 0): number[] => r.cells.map((row) => row[column]!.count);
/** Records that throw when read. */
const unread: Iterable<Task> = {
  [Symbol.iterator]() {
    throw new Error('records were read');
  },
};
const task = (id: string, owner: Scalar, due: number | null | undefined, cost: number | null = 1): Task => ({ id, owner, due, cost });

test('owner by due month: lines in preorder, totals as the [] lines, sum 0 and max null over no values', () => {
  const r = derivePivot(tasks, { rows: [owner], columns: [due({ unit: 'month' })], values: [cost, top] });
  const c = (count: number, sum: number, max: number | null): PivotCell => ({ count, aggregates: { cost: sum, top: max } });
  assert.deepEqual(r, {
    kind: 'pivot',
    rows: [[], [v('kim')], [v('lee')], [v(null)]],
    columns: [[], [b(w(2026, 11, 1), w(2026, 12, 1))], [b(w(2026, 12, 1), w(2027, 1, 1))], [EMPTY], [UNREADABLE]],
    cells: [
      [c(5, 17, 7), c(2, 8, 5), c(1, 7, 7), c(1, 2, 2), c(1, 0, null)],
      [c(2, 10, 7), c(1, 3, 3), c(1, 7, 7), c(0, 0, null), c(0, 0, null)],
      [c(2, 5, 5), c(1, 5, 5), c(0, 0, null), c(0, 0, null), c(1, 0, null)],
      [c(1, 2, 2), c(0, 0, null), c(0, 0, null), c(1, 2, 2), c(0, 0, null)],
    ],
  });
});

test('every cell without records is one shared object; a custom aggregate sees [] once and cell records in input order', () => {
  const seen: string[] = [];
  const ids: BucketAggregate<Task> = { key: 'ids', fn: (rs) => (seen.push(rs.map((t) => t.id).join('')), rs.length) };
  const r = derivePivot([...tasks].reverse(), { rows: [owner], columns: [due({ unit: 'month' })], values: [ids] });
  const empties = r.cells.flat().filter((cell) => cell.count === 0);
  assert.equal(empties.length, 7);
  for (const cell of empties) assert.equal(cell, empties[0]);
  assert.deepEqual(empties[0], { count: 0, aggregates: { ids: 0 } });
  assert.equal(seen.filter((s) => s === '').length, 1, 'custom runs once for the shared empty cell');
  assert.equal(r.cells[0]![0]!.aggregates.ids, 5);
  assert.ok(seen.includes('edcba'), 'the total cell gets every record in input order');
  assert.ok(seen.includes('ca'), 'kim: c before a, as given');
  assert.equal(new Set(r.cells.flat().filter((cell) => cell.count > 0)).size, 13, 'cells with records are their own objects');
});

test('value level order: listed values first and shown when empty, null where listed, the rest sorted with null last', () => {
  const lines = (order: readonly Scalar[]) => derivePivot(tasks, { rows: [{ ...owner, order }], columns: [] });
  const listed = lines(['lee', null, 'park']);
  assert.deepEqual(listed.rows, [[], [v('lee')], [v(null)], [v('park')], [v('kim')]]);
  assert.deepEqual(counts(listed), [5, 2, 1, 0, 2]);
  assert.deepEqual(lines(['park']).rows, [[], [v('park')], [v('kim')], [v('lee')], [v(null)]]);
});

test('unlisted values sort as deriveRows groups: by type name, strings numeric, null last', () => {
  const values: Scalar[] = ['b', 10, null, 'a10', true, 2, 'a9', 'b'];
  const items = values.map((x, i) => ({ id: i, x }));
  const r = derivePivot(items, { rows: [{ kind: 'value', value: (i) => i.x }], columns: [] });
  assert.deepEqual(r.rows, [[], ...[true, 2, 10, 'a9', 'a10', 'b', null].map((x) => [v(x)])]);
  const groups = deriveRows({ ids: () => items.map((i) => i.id), get: (id) => items[id as number] }, { groupBy: [{ value: (i) => i.x }] });
  assert.deepEqual(
    groups.rows.flatMap((row) => (row.kind === 'group' ? [v(row.value)] : [])),
    r.rows.slice(1).map((path) => path[0]),
  );
});

test('compare orders the members of a level on both axes, never sees null, and leaves the values of order first', () => {
  const RANKS = ['low', 'medium', 'high', 'urgent'];
  const compare = (a: Scalar, b: Scalar): number => {
    assert.ok(a !== null && b !== null, 'an empty value is not compared');
    return RANKS.indexOf(String(a)) - RANKS.indexOf(String(b));
  };
  const records: Scalar[] = ['high', null, 'urgent', 'low', 'medium'];
  const order = (level: PivotLevel<Scalar>, axis: 'rows' | 'columns'): (Scalar | undefined)[] => {
    const lines = derivePivot(records, { rows: [], columns: [], [axis]: [level] })[axis];
    return lines.slice(1).map(([m]) => (m?.kind === 'value' ? m.value : undefined));
  };
  const level = { kind: 'value', value: (r: Scalar) => r } as const;
  for (const axis of ['rows', 'columns'] as const) {
    assert.deepEqual(order({ ...level, compare }, axis), ['low', 'medium', 'high', 'urgent', null], axis);
    assert.deepEqual(order(level, axis), ['high', 'low', 'medium', 'urgent', null], `${axis} without compare: the order of the text`);
    assert.deepEqual(order({ ...level, compare, order: ['urgent'] }, axis), ['urgent', 'low', 'medium', 'high', null], `${axis} with order`);
  }
});

test('NaN members follow every valued member and precede null on both axes, in any record order', () => {
  const values: Scalar[] = [Number.NaN, 2, 'a', null, true, 10, Number.NaN];
  const want = [[], ...[true, 2, 10, 'a', Number.NaN, null].map((x) => [v(x)])];
  for (let shift = 0; shift < values.length; shift++) {
    const rotated = [...values.slice(shift), ...values.slice(0, shift)];
    for (const order of [rotated, [...rotated].reverse()]) {
      const level: PivotLevel<{ x: Scalar }> = { kind: 'value', value: (i) => i.x };
      const r = derivePivot(order.map((x) => ({ x })), { rows: [level], columns: [level] });
      assert.deepEqual(r.rows, want, `rows of ${String(order)}`);
      assert.deepEqual(r.columns, want, `columns of ${String(order)}`);
    }
  }
});

test('fixed members repeat under every parent line; specials follow the cells only where they have records', () => {
  const nov = b(w(2026, 11, 1), w(2026, 12, 1));
  const dec = b(w(2026, 12, 1), w(2027, 1, 1));
  const query: PivotQuery<Task> = {
    rows: [{ ...owner, order: ['kim', 'lee'] }, due({ unit: 'month', range: { from: w(2026, 11, 10), to: w(2026, 12, 5) } })],
    columns: [],
  };
  const r = derivePivot([...tasks, task('f', 'park', w(2027, 2, 1))], query);
  assert.deepEqual(r.rows, [
    [],
    [v('kim')],
    [v('kim'), nov],
    [v('kim'), dec],
    [v('lee')],
    [v('lee'), nov],
    [v('lee'), dec],
    [v('lee'), UNREADABLE],
    [v('park')],
    [v('park'), nov],
    [v('park'), dec],
    [v('park'), OUTSIDE],
    [v(null)],
    [v(null), nov],
    [v(null), dec],
    [v(null), EMPTY],
  ]);
  assert.deepEqual(counts(r), [6, 2, 1, 1, 2, 1, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1]);
  assert.equal(pivotFixedCells(query), 7, '1 + 2 + 2 x 2 row lines, 1 column line');
  assert.deepEqual(derivePivot([], query).rows, [[], [v('kim')], [v('kim'), nov], [v('kim'), dec], [v('lee')], [v('lee'), nov], [v('lee'), dec]]);
});

test('calendar level without range: null is empty; undefined, non-finite and out-of-bucket-range values are unreadable', () => {
  const dues = [w(10000, 1, 3), w(0, 12, 24), -1e15, 1e20, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, undefined, null, w(2026, 5, 5), w(9999, 12, 31, 23)];
  const r = derivePivot(
    dues.map((d, i) => task(String(i), null, d)),
    { rows: [], columns: [due({ unit: 'year' })] },
  );
  assert.deepEqual(r.columns, [[], [b(w(2026, 1, 1), w(2027, 1, 1))], [b(w(9999, 1, 1), w(10000, 1, 1))], [EMPTY], [UNREADABLE]]);
  assert.deepEqual(r.cells[0]!.map((cell) => cell.count), [11, 1, 1, 1, 8]);
});

test('range level: a finite value in no cell is outside, even far out of bucket range; cells are whole and half-open', () => {
  const dues = [-1e15, w(2026, 10, 31, 23), w(2026, 11, 3), w(2026, 11, 2, 23, 59), Number.NaN, Number.POSITIVE_INFINITY, null];
  const r = derivePivot(
    dues.map((d, i) => task(String(i), null, d)),
    { rows: [], columns: [due({ unit: 'day', range: { from: w(2026, 11, 1), to: w(2026, 11, 3) } })] },
  );
  assert.deepEqual(r.columns, [[], [b(w(2026, 11, 1), w(2026, 11, 2))], [b(w(2026, 11, 2), w(2026, 11, 3))], [OUTSIDE], [EMPTY], [UNREADABLE]]);
  assert.deepEqual(r.cells[0]!.map((cell) => cell.count), [7, 0, 1, 3, 1, 2]);
  const months = derivePivot([task('x', null, w(2026, 12, 20))], { rows: [], columns: [due({ unit: 'month', range: { from: w(2026, 11, 10), to: w(2026, 12, 5) } })] });
  assert.deepEqual(months.columns.slice(1), [[b(w(2026, 11, 1), w(2026, 12, 1))], [b(w(2026, 12, 1), w(2027, 1, 1))]], 'first and last cells are not cut');
  assert.deepEqual(months.cells[0]!.map((cell) => cell.count), [1, 0, 1]);
});

test('ranges level: one cell per range, values in a gap or past the end are outside', () => {
  const ranges = [
    { from: w(2026, 11, 1), to: w(2026, 11, 15) },
    { from: w(2026, 11, 20), to: w(2026, 12, 1) },
  ];
  const r = derivePivot(
    [w(2026, 11, 17), w(2026, 11, 1), w(2026, 11, 30, 23), w(2026, 12, 1)].map((d, i) => task(String(i), null, d)),
    { rows: [], columns: [due({ ranges })] },
  );
  assert.deepEqual(r.columns, [[], [b(ranges[0]!.from, ranges[0]!.to)], [b(ranges[1]!.from, ranges[1]!.to)], [OUTSIDE]]);
  assert.deepEqual(r.cells[0]!.map((cell) => cell.count), [4, 1, 1, 2]);
});

test('the date level passes weekStart and calendarSystem to the bucket functions', () => {
  const thu = [task('x', null, w(2026, 11, 26, 9))];
  assert.deepEqual(derivePivot(thu, { rows: [], columns: [due({ unit: 'week', weekStart: 0 })] }).columns[1], [b(w(2026, 11, 22), w(2026, 11, 29))]);
  assert.deepEqual(derivePivot(thu, { rows: [], columns: [due({ unit: 'month', calendarSystem: 'persian' })] }).columns[1], [b(w(2026, 11, 22), w(2026, 12, 22))], 'Azar 1405');
});

test('bad settings throw the same RangeError with or without records, before any record is read', () => {
  const day = { from: w(2026, 1, 1), to: w(2026, 1, 2) };
  const cases: [string, PivotQuery<Task>][] = [
    ['weekStart 7', { rows: [], columns: [due({ unit: 'week', weekStart: 7 })] }],
    ['unknown calendarSystem', { rows: [], columns: [due({ unit: 'month', calendarSystem: 'foo' })] }],
    ['quarter of hebrew', { rows: [], columns: [due({ unit: 'quarter', calendarSystem: 'hebrew' })] }],
    ['quarter of hebrew on an empty range', { rows: [], columns: [due({ unit: 'quarter', calendarSystem: 'hebrew', range: { from: day.from, to: day.from } })] }],
    ['range.from after range.to', { rows: [], columns: [due({ unit: 'day', range: { from: day.to, to: day.from } })] }],
    ['range.from out of bucket range', { rows: [], columns: [due({ unit: 'day', range: { from: w(0, 1, 1), to: day.to } })] }],
    ['the cell covering range.to ends out of bucket range', { rows: [], columns: [due({ unit: 'year', range: { from: w(9000, 1, 1), to: w(10000, 1, 5) } })], maxCells: 5 }],
    ['ranges with from >= to', { rows: [], columns: [due({ ranges: [{ from: day.to, to: day.from }] })] }],
    ['overlapping ranges', { rows: [], columns: [due({ ranges: [day, { from: w(2026, 1, 1, 12), to: w(2026, 1, 3) }] })] }],
    ['unit with ranges', { rows: [], columns: [due({ unit: 'day', ranges: [day] })] }],
    ['an order value twice', { rows: [{ ...owner, order: ['kim', 'lee', 'kim'] }], columns: [] }],
    ['a values key twice', { rows: [], columns: [], values: [cost, { ...top, key: 'cost' }] }],
    ...[0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53].map((maxCells): [string, PivotQuery<Task>] => [`maxCells ${maxCells}`, { rows: [], columns: [], maxCells }]),
  ];
  const errorOf = (f: () => unknown): unknown => {
    try {
      f();
    } catch (error) {
      return error;
    }
    return assert.fail('no error');
  };
  for (const [name, query] of cases) {
    const [none, some, unreadErr, fixed] = [() => derivePivot([], query), () => derivePivot(tasks, query), () => derivePivot(unread, query), () => pivotFixedCells(query)].map(errorOf);
    assert.ok(none instanceof RangeError && !(none instanceof PivotSizeError), name);
    for (const other of [some, unreadErr, fixed]) assert.deepEqual([(other as Error).constructor, (other as Error).message], [RangeError, none.message], name);
  }
});

test('range: undefined is a calendar level without range', () => {
  const r = derivePivot(tasks, { rows: [], columns: [due({ unit: 'month', range: undefined })] });
  assert.deepEqual(r, derivePivot(tasks, { rows: [], columns: [due({ unit: 'month' })] }));
});

test('maxCells up to 2^53 - 1 keeps the cap exact: 2^54 - 1 fixed lines are refused before reading', () => {
  const query: PivotQuery<Task> = { rows: Array.from({ length: 53 }, () => ({ ...owner, order: ['a', 'b'] })), columns: [], maxCells: Number.MAX_SAFE_INTEGER };
  assert.ok(pivotFixedCells(query) > Number.MAX_SAFE_INTEGER);
  assert.throws(() => derivePivot(unread, query), PivotSizeError);
});

test('fixed cells over maxCells: PivotSizeError before any record is read', () => {
  const query = (maxCells: number): PivotQuery<Task> => ({
    rows: [{ ...owner, order: ['a', 'b', 'c'] }],
    columns: [due({ unit: 'day', range: { from: w(2026, 1, 1), to: w(2026, 1, 5) } })],
    maxCells,
  });
  assert.equal(pivotFixedCells(query(19)), 20, '(1 + 3) x (1 + 4)');
  assert.throws(
    () => derivePivot(unread, query(19)),
    (e) => e instanceof PivotSizeError && e instanceof RangeError && e.code === 'pivot-size' && e.maxCells === 19 && e.name === 'PivotSizeError',
  );
  const fits = derivePivot([], query(20));
  assert.equal(fits.cells.flat().length, 20);
  assert.equal(new Set(fits.cells.flat()).size, 1);
});

test('default maxCells 1,000,000: a day range over years 1 to 9999 is refused after at most 1,000,001 cells', () => {
  let reads = 0;
  // The bucket functions read weekStart once per call, so the reads count the cells made.
  const by = {
    unit: 'day' as const,
    range: { from: w(1, 1, 1), to: w(9999, 12, 31) },
    get weekStart() {
      reads++;
      return 1;
    },
  };
  const query: PivotQuery<Task> = { rows: [], columns: [due(by)] };
  assert.ok(pivotFixedCells(query) > 1_000_000);
  assert.ok(reads < 1_000_100, `${reads} reads for about 3,650,000 cells in range`);
  assert.throws(() => derivePivot(unread, query), (e) => e instanceof PivotSizeError && e.maxCells === 1_000_000);
});

test('cells over maxCells after reading records: PivotSizeError with zero aggregate calls', () => {
  let calls = 0;
  const values: BucketAggregate<Task>[] = [
    { key: 'cost', fn: 'sum', value: (t) => (calls++, t.cost) },
    { key: 'n', fn: (rs) => (calls++, rs.length) },
  ];
  const items = ['p', 'q', 'r', 's'].flatMap((o) => [task(`${o}1`, o, 1), task(`${o}2`, o, 2)]);
  const query = (maxCells: number): PivotQuery<Task> => ({ rows: [owner], columns: [{ kind: 'value', value: (t) => t.due ?? null }], values, maxCells });
  assert.throws(() => derivePivot(items, query(14)), (e) => e instanceof PivotSizeError && e.maxCells === 14, '5 row lines x 3 column lines');
  assert.equal(calls, 0);
  assert.equal(derivePivot(items, query(15)).cells.flat().length, 15);
  const nested: PivotQuery<Task> = { rows: [owner, due({ unit: 'day', range: { from: w(2026, 1, 1), to: w(2026, 1, 5) } })], columns: [], maxCells: 10 };
  const two = [task('x', 'p', w(2026, 1, 1)), task('y', 'q', w(2026, 1, 2))];
  assert.throws(() => derivePivot(two, nested), PivotSizeError, '1 + 2 x (1 + 4) = 11 lines; empty fixed cells count');
  assert.equal(derivePivot(two, { ...nested, maxCells: 11 }).rows.length, 11);
});

test('counting lines walks members with records, not every fixed member under every parent', () => {
  const days = due({ unit: 'day', range: { from: w(2000, 1, 1), to: (w(2000, 1, 1) + 500_000 * 86_400_000) as WallTime } });
  const owners = Array.from({ length: 5_000 }, (_, i) => task(String(i), `o${i}`, w(2000, 1, 1)));
  assert.equal(pivotFixedCells({ rows: [owner, days], columns: [] }), 1, 'the owner level has no fixed members');
  const t0 = performance.now();
  assert.throws(() => derivePivot(owners, { rows: [owner, days], columns: [] }), PivotSizeError, '1 + 5,000 x 500,001 lines');
  // About 0.1 s here; walking 500,000 fixed members under each of 5,000 owners took 47 s.
  timing.ok(performance.now() - t0 < 5_000, 'refused without a 2.5e9-step walk');
});

test('invariants: the total cell counts every record; sibling lines add up to their parent in count and sum', () => {
  let seed = 7;
  const next = (n: number) => ((seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648), seed % n);
  const dates = [w(2025, 12, 31, 23), w(2026, 1, 15), w(2026, 2, 28), w(2026, 7, 1), w(2026, 12, 31), null, undefined, Number.NaN, w(2027, 3, 1)];
  const items = Array.from({ length: 600 }, (_, i) => task(String(i), [null, 'kim', 'lee', 'park'][next(4)]!, dates[next(dates.length)], next(5) === 0 ? null : next(100)));
  const team: PivotLevel<Task> = { kind: 'value', value: (t) => Number(t.id) % 3, order: [2, 0, 5] };
  const r = derivePivot(items, {
    rows: [owner, team],
    columns: [due({ unit: 'quarter', range: { from: w(2026, 1, 1), to: w(2027, 1, 1) } }), due({ unit: 'month' })],
    values: [cost],
  });
  assert.equal(r.cells[0]![0]!.count, 600);
  const sum = (cell: PivotCell) => cell.aggregates.cost!;
  assert.equal(sum(r.cells[0]![0]!), items.reduce((s, t) => s + (t.cost ?? 0), 0));
  const childrenOf = (lines: PivotResult['rows'], i: number) => {
    const parent = lines[i]!;
    return lines.flatMap((path, j) => (path.length === parent.length + 1 && JSON.stringify(path.slice(0, -1)) === JSON.stringify(parent) ? [j] : []));
  };
  let checked = 0;
  r.rows.forEach((path, i) => {
    const kids = childrenOf(r.rows, i);
    if (path.length === 2) return assert.equal(kids.length, 0);
    r.columns.forEach((_, j) => {
      assert.equal(kids.reduce((s, k) => s + r.cells[k]![j]!.count, 0), r.cells[i]![j]!.count);
      assert.equal(kids.reduce((s, k) => s + sum(r.cells[k]![j]!), 0), sum(r.cells[i]![j]!));
      checked++;
    });
  });
  r.columns.forEach((path, j) => {
    const kids = childrenOf(r.columns, j);
    if (path.length === 2) return assert.equal(kids.length, 0);
    r.rows.forEach((_, i) => {
      assert.equal(kids.reduce((s, k) => s + r.cells[i]![k]!.count, 0), r.cells[i]![j]!.count);
      assert.equal(kids.reduce((s, k) => s + sum(r.cells[i]![k]!), 0), sum(r.cells[i]![j]!));
      checked++;
    });
  });
  assert.ok(checked > 100, `${checked} parent cells checked`);
});

test('date cells equal the deriveBuckets buckets of the same records and unit', () => {
  const by = { unit: 'month', range: { from: w(2026, 10, 1), to: w(2027, 1, 1) } } as const;
  const values: BucketAggregate<Task>[] = [cost, top, { key: 'owners', fn: 'countUnique', value: (t) => t.owner }, { key: 'n', fn: (rs) => rs.length }];
  const r = derivePivot(tasks, { rows: [], columns: [due(by)], values });
  const { buckets } = deriveBuckets(tasks, { time: (t) => t.due as WallTime | null | undefined, by, aggregates: values });
  assert.equal(buckets.length, 3);
  assert.deepEqual(
    r.columns.slice(1, 4),
    buckets.map(({ from, to }) => [b(from, to)]),
  );
  assert.deepEqual(
    r.cells[0]!.slice(1, 4),
    buckets.map(({ count, aggregates }) => ({ count, aggregates })),
  );
});

test('lines and cells do not depend on record order; no levels is the single total cell', () => {
  const query: PivotQuery<Task> = { rows: [owner], columns: [due({ unit: 'day' })], values: [cost, top] };
  assert.deepEqual(derivePivot([...tasks].reverse(), query), derivePivot(tasks, query));
  assert.deepEqual(derivePivot(tasks, { rows: [], columns: [] }), { kind: 'pivot', rows: [[]], columns: [[]], cells: [[{ count: 5, aggregates: {} }]] });
  assert.deepEqual(derivePivot([], { rows: [], columns: [], values: [] }).cells, [[{ count: 0, aggregates: {} }]]);
});

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const members: [Equal<Extract<ComputeRequest, { kind: 'pivot' }>, PivotRequest>, Equal<Exclude<ComputeRequest, PivotRequest>, BucketRequest>, Equal<Extract<ComputeResult, { kind: 'pivot' }>, PivotResult>] = [true, true, true];
void members;

test('a pivot request reaches loadComputed through ComputeRequest, and its PivotResult comes back as sent', async () => {
  const sent = derivePivot(tasks, { rows: [owner], columns: [due({ unit: 'month' })], values: [cost] });
  const asked: ComputeRequest[] = [];
  const provider: FullProvider<Task> = {
    load: async () => tasks,
    save: async () => ({}),
    loadComputed: async (request) => (asked.push(request), request.kind === 'pivot' ? sent : null),
  };
  const request: ComputeRequest = {
    kind: 'pivot',
    rows: [{ kind: 'value', field: 'owner', order: ['kim'] }],
    columns: [{ kind: 'date', field: 'due', by: { unit: 'month', calendarSystem: 'persian' } }],
    zone: 'Asia/Seoul',
    aggregates: [{ key: 'cost', field: 'cost', fn: 'sum' }],
    signal: new AbortController().signal,
  };
  const got = await provider.loadComputed!(request);
  assert.deepEqual(asked, [request]);
  assert.equal(got, sent);
  assert.equal(got?.kind, 'pivot');
});

test('a special member on either axis: its cell is where its row and column lines meet, and every total counts its records', () => {
  const starts: Record<string, number | null | undefined> = { a: w(2026, 1, 1), b: null, c: w(2026, 5, 5), d: Number.NaN, e: null, g: w(2030, 1, 1) };
  const items = [task('a', null, w(2026, 11, 3)), task('b', null, null), task('c', null, undefined), task('d', null, null), task('e', null, w(2026, 12, 1)), task('g', null, w(2026, 11, 20))];
  const start: PivotLevel<Task> = { kind: 'date', time: (t) => starts[t.id] as WallTime | null | undefined, by: { unit: 'year', range: { from: w(2026, 1, 1), to: w(2027, 1, 1) } } };
  const r = derivePivot(items, { rows: [due({ unit: 'month' })], columns: [start] });
  assert.deepEqual(r.rows, [[], [b(w(2026, 11, 1), w(2026, 12, 1))], [b(w(2026, 12, 1), w(2027, 1, 1))], [EMPTY], [UNREADABLE]], 'rows: date cells, then empty, unreadable');
  assert.deepEqual(r.columns, [[], [b(w(2026, 1, 1), w(2027, 1, 1))], [OUTSIDE], [EMPTY], [UNREADABLE]], 'columns: date cells, then outside, empty, unreadable');
  assert.deepEqual(
    r.cells.map((row) => row.map((cell) => cell.count)),
    [
      [6, 2, 1, 2, 1],
      [2, 1, 1, 0, 0],
      [1, 0, 0, 1, 0],
      [2, 0, 0, 1, 1],
      [1, 1, 0, 0, 0],
    ],
  );
  const inner = (n: number) => Array.from({ length: n - 1 }, (_, i) => i + 1);
  for (const i of inner(r.rows.length)) assert.equal(inner(r.columns.length).reduce((s, j) => s + r.cells[i]![j]!.count, 0), r.cells[i]![0]!.count, `row ${i} total`);
  for (const j of inner(r.columns.length)) assert.equal(inner(r.rows.length).reduce((s, i) => s + r.cells[i]![j]!.count, 0), r.cells[0]![j]!.count, `column ${j} total`);
  assert.equal(r.cells[0]![0]!.count, items.length);
});
