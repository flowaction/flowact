// A server's pivot: the request the grid sends, the answer laid out as sent with
// no accessor or aggregate run, and each check of the answer. The 1,000-record server-computed fixtures
// (fixtures/server-computed) stay as sent.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, derivePivot, type FilterNode, type PivotMember, type PivotResult } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import type { ColumnDef } from '../src/columns.ts';
import { DEFAULT_MESSAGES } from '../src/messages.ts';
import { pivotPlan, type GridPivot, type PivotView } from '../src/pivot.ts';
import { assertAsSent, either, getId, load, VARIANTS, ZONE, type Item } from '../../../fixtures/server-computed/harness.ts';

const DAY = 86_400_000;
const day = (iso: string): WallTime => Date.parse(`${iso}T00:00:00Z`) as WallTime;
const time = either(isoDate, isoDateTime);

/** Columns whose reads are counted: a pivot the server computed reads none. */
function counted() {
  let reads = 0;
  const field = keyField<Item>('start', time);
  const defs: ColumnDef<Item>[] = [
    { id: 'kind', header: 'Kind', value: (r) => (reads++, r.kind) },
    { id: 'start', header: 'Start', time: { ...field, read: (r, zone) => (reads++, field.read(r, zone)) } },
    { id: 'duration', header: 'Duration', type: 'number', value: (r) => (reads++, r.duration) },
  ];
  return { defs, reads: () => reads };
}
const PIVOT: GridPivot = { rows: ['kind'], columns: [{ column: 'start', unit: 'month' }], values: [{ column: 'duration', fn: 'sum' }, { column: 'duration', fn: 'count' }] };
const planOf = (defs: readonly ColumnDef<Item>[], pivot = PIVOT) => pivotPlan(pivot, defs, { zone: ZONE, msgs: DEFAULT_MESSAGES, text: { locale: 'en-US' }, loc: undefined });
const viewOf = (v: PivotView | 'too-large'): PivotView => {
  assert.notEqual(v, 'too-large');
  return v as PivotView;
};

/** The server: its own reading of the records by field key, as an adapter would compute them. */
function serverPivot(records: readonly Item[]): PivotResult {
  return derivePivot(records, {
    rows: [{ kind: 'value', value: (r) => r.kind }],
    columns: [{ kind: 'date', time: (r) => time.parse(r.start, ZONE)?.wall ?? undefined, by: { unit: 'month' } }],
    values: [
      { key: '0', fn: 'sum', value: (r) => r.duration },
      { key: '1', fn: 'count', value: (r) => r.duration },
    ],
  });
}

test('the request names column ids, the date unit with the filter range, the filters, and the aggregates', () => {
  const plan = planOf(counted().defs);
  const filters = { start: { kind: 'date', from: '2026-11-01', to: '2026-11-30' } } as const;
  assert.deepEqual(plan.request(filters), {
    kind: 'pivot',
    rows: [{ kind: 'value', field: 'kind' }],
    columns: [{ kind: 'date', field: 'start', by: { unit: 'month', range: { from: day('2026-11-01'), to: day('2026-12-01') } } }],
    zone: ZONE,
    query: { sort: [], filters, zone: ZONE },
    aggregates: [
      { key: '0', field: 'duration', fn: 'sum' },
      { key: '1', field: 'duration', fn: 'count' },
    ],
  });
  assert.deepEqual((plan.request({}) as Exclude<ReturnType<typeof plan.request>, 'too-large'>).columns, [{ kind: 'date', field: 'start', by: { unit: 'month' } }], 'no filter, no range');
  const asked = (where?: FilterNode) => (plan.request({}, where) as Exclude<ReturnType<typeof plan.request>, 'too-large'>).query!;
  assert.deepEqual(Object.keys(asked()), ['sort', 'filters', 'zone'], 'no tree, no key for one');
  const where: FilterNode = { kind: 'condition', key: 'kind', filter: { kind: 'text', op: 'equals', value: 'task' } };
  assert.deepEqual(asked(where), { sort: [], filters: {}, zone: ZONE, where }, 'a tree the caller passes rides in the query');
});

test('a request whose fixed cells pass the cap is not sent', () => {
  const ranges = (n: number) => Array.from({ length: n }, (_, i) => ({ from: (i * DAY) as WallTime, to: ((i + 1) * DAY) as WallTime }));
  const plan = planOf(counted().defs, { rows: [{ column: 'start', ranges: ranges(1001) }], columns: [{ column: 'start', ranges: ranges(1000) }] });
  assert.equal(plan.request({}), 'too-large', '1,002 x 1,001 fixed lines');
});

for (const variant of VARIANTS) {
  test(`${variant}: the server's pivot of 1,000 records shows as sent, with no read; the records stay as sent`, () => {
    const records = load(variant);
    const store = createStore<Item>({ getId, records });
    const version = store.version;
    const sent = serverPivot(records);
    const { defs, reads } = counted();
    const view = viewOf(planOf(defs).show(sent));
    assert.equal(reads(), 0, 'no column accessor ran');
    assert.ok(view.total!.cells === sent.cells[0] && view.lines.every((l, i) => l.cells === sent.cells[i + 1]), 'each line holds the sent cells, not copies');
    const total = view.columns.at(-1)!;
    assert.equal(total.value(view.total!), records.length, 'the count total is the sent one');
    assert.equal(store.version, version, 'nothing written');
    assertAsSent(records, store.get, 'after drawing the server pivot');
  });
}

const month: PivotMember = { kind: 'bucket', from: day('2026-11-01'), to: day('2026-12-01') };
const cell = (count: number, sum: number | null = count) => ({ count, aggregates: { '0': sum, '1': count } });
/** A small valid answer: one kind with one month, under the total line. */
const valid = (): PivotResult => ({
  kind: 'pivot',
  rows: [[], [{ kind: 'value', value: 'task' }]],
  columns: [[], [month]],
  cells: [
    [cell(7, 70), cell(7, 70)],
    [cell(7, 70), cell(7, 70)],
  ],
});

test('values no record could give still show as sent: the grid computes nothing', () => {
  const { defs, reads } = counted();
  const view = viewOf(planOf(defs).show(valid()));
  const [, sum, count] = view.columns;
  assert.deepEqual([sum!.format!(sum!.value(view.lines[0]!), view.lines[0]!), count!.value(view.lines[0]!)], ['70', 7]);
  assert.equal(reads(), 0);
});

const year: PivotMember = { kind: 'bucket', from: day('2026-01-01'), to: day('2027-01-01') };
const BY_YEAR: GridPivot = { ...PIVOT, columns: [{ column: 'start', unit: 'year' }, { column: 'start', unit: 'month' }] };
const broken: readonly [number, string, (r: PivotResult) => unknown, GridPivot?][] = [
  [1, 'a bucket result', (r) => ({ ...r, kind: 'bucket' })],
  [1, 'no result object', () => undefined],
  [2, 'a row of cells missing', (r) => ({ ...r, cells: r.cells.slice(1) })],
  [2, 'a cell missing in a row', (r) => ({ ...r, cells: [r.cells[0], r.cells[1]!.slice(1)] })],
  [3, 'no total line first', (r) => ({ ...r, rows: [r.rows[1], r.rows[0]] })],
  [3, 'a path longer than the axis', (r) => ({ ...r, rows: [[], [{ kind: 'value', value: 'task' }, { kind: 'value', value: 'x' }]] })],
  [4, 'a child before its parent', (r) => ({ ...r, columns: [[], [year, month]] }), BY_YEAR],
  [5, 'a member twice under one parent', (r) => ({ ...r, rows: [[], r.rows[1], r.rows[1]], cells: [...r.cells, r.cells[1]] })],
  [6, 'a value member on a date level', (r) => ({ ...r, columns: [[], [{ kind: 'value', value: 'Nov' }]] })],
  [6, 'a date cell on a value level', (r) => ({ ...r, rows: [[], [month]] })],
  [6, 'a date cell outside the bucket range', (r) => ({ ...r, columns: [[], [{ kind: 'bucket', from: 0, to: 9e15 }]] })],
  [6, 'an empty date cell', (r) => ({ ...r, columns: [[], [{ kind: 'bucket', from: month.from, to: month.from }]] })],
  [6, 'an object as a value', (r) => ({ ...r, rows: [[], [{ kind: 'value', value: {} }]] })],
  [7, 'a negative count', (r) => ({ ...r, cells: [r.cells[0], [cell(-1), cell(1)]] })],
  [7, 'a fractional count', (r) => ({ ...r, cells: [r.cells[0], [cell(1.5), cell(1)]] })],
  [7, 'an infinite aggregate', (r) => ({ ...r, cells: [r.cells[0], [cell(1, Infinity), cell(1)]] })],
  [7, 'a text aggregate', (r) => ({ ...r, cells: [r.cells[0], [{ count: 1, aggregates: { '0': '1' } }, cell(1)]] })],
];
for (const [check, what, make, pivot] of broken) {
  test(`check ${check}: ${what} is refused as an error, not drawn`, () => {
    const plan = planOf(counted().defs, pivot);
    assert.throws(() => plan.show(make(valid()) as PivotResult), { name: 'TypeError', message: new RegExp(`check ${check} `) });
  });
}

test('a missing aggregate key and the special date members are allowed', () => {
  const r = valid();
  const view = viewOf(planOf(counted().defs).show({ ...r, columns: [[], [{ kind: 'empty' }]], cells: [r.cells[0]!, [cell(1), { count: 1, aggregates: {} }]] }));
  assert.equal(view.columns[1]!.value(view.lines[0]!), null, 'the key the server left out is an empty cell');
});

test('an answer over 1,000,000 cells is refused as too large', () => {
  const many = (n: number, m: (i: number) => PivotMember) => [[], ...Array.from({ length: n }, (_, i) => [m(i)])];
  const rows = many(1000, (i) => ({ kind: 'value', value: i }));
  const columns = many(999, (i) => ({ kind: 'bucket', from: (i * DAY) as WallTime, to: ((i + 1) * DAY) as WallTime }));
  const shared = cell(0);
  const plan = planOf(counted().defs);
  assert.equal(plan.show({ kind: 'pivot', rows, columns, cells: rows.map(() => columns.map(() => shared)) }), 'too-large', '1,001 x 1,000 lines');
  assert.notEqual(plan.show({ kind: 'pivot', rows: rows.slice(0, 1000), columns, cells: rows.slice(0, 1000).map(() => columns.map(() => shared)) }), 'too-large', '1,000 x 1,000 lines');
});
