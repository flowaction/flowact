import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, deriveRows } from '@flowact/data';
import { isoDate, keyField } from '@flowact/time';
import { normalizeState, queryOf, setFilter, setHidden, type ColumnDef, type ColumnState } from '../src/columns.ts';
import type { CellRange } from '../src/selection.ts';
import { selectedSeries } from '../src/series.ts';
import { STATE, type GridState } from '../src/state.ts';

interface Item {
  readonly id: string;
  readonly day: string | null;
  readonly at: string | null;
  readonly cost: number | string | null;
  readonly hours: number | null;
  readonly note: string;
  readonly mins: number | null;
}
const items: Item[] = [
  { id: 'a', day: '2026-11-03', at: '2026-11-03T08:00:00', cost: 30, hours: 3, note: 'x', mins: 90 },
  { id: 'b', day: '2026-11-01', at: '2026-11-01T08:00:00', cost: 10, hours: null, note: 'y', mins: 30 },
  { id: 'c', day: null, at: null, cost: 'n/a', hours: 2, note: 'x', mins: null },
  { id: 'd', day: '2026-11-02', at: 'later', cost: -5, hours: 1, note: 'y', mins: 0 },
];
const columns: ColumnDef<Item>[] = [
  { id: 'day', header: 'Day', time: keyField<Item>('day', isoDate) },
  { id: 'at', header: 'At', value: (r) => r.at, type: 'date' },
  { id: 'cost', header: 'Cost', value: (r) => r.cost, type: 'number' },
  { id: 'hours', header: 'Hours', value: (r) => r.hours, type: 'number' },
  { id: 'note', header: 'Note', value: (r) => r.note },
  { id: 'mins', header: 'Minutes', duration: { basis: 'elapsed', read: (r) => r.mins, write: (r) => r } },
];
const source = createStore<Item>({ getId: (r) => r.id, records: items });
const zone = 'UTC';

/** A stand-in for a grid's reads: its rows under `state`'s sort and filter, its ranges, its column state. */
function grid(ranges: CellRange[], state: ColumnState = normalizeState(columns)) {
  return {
    getRows: () => deriveRows(source, queryOf(columns, state, {}, zone)),
    getSelection: () => ({ ids: [], anchor: null, ranges }),
    getColumnState: () => state,
  };
}
/** Each series' label and its value for each record, with each record's id and time. */
function read(g: ReturnType<typeof grid>, time = 'day') {
  const s = selectedSeries(g, { source, columns }, time);
  return {
    records: s.records.map((r) => [r.id, s.time.read(r, zone)?.wall ?? null]),
    series: s.series.map((l) => [l.label, ...s.records.map((r) => l.value(r))]),
  };
}
const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const sel = (rows: string[], cols: string[]): CellRange => ({ rows, cols });

test('each selected number column is a series of its selected cells, records in display order', () => {
  const got = read(grid([sel(['a', 'b', 'c', 'd'], ['day', 'cost', 'hours', 'note'])]));
  assert.deepEqual(got.records, [
    ['a', day('2026-11-03')],
    ['b', day('2026-11-01')],
    ['c', null],
    ['d', day('2026-11-02')],
  ]);
  assert.deepEqual(got.series, [
    ['Cost', 30, 10, null, -5],
    ['Hours', 3, null, 2, 1],
  ], 'the time column and the text column are no series; a text cell and an empty cell are null');
});

test('cells outside the ranges are null, ranges add up, and a duration column gives minutes', () => {
  const got = read(grid([sel(['b', 'a'], ['cost']), sel(['d'], ['hours', 'mins']), sel(['a'], ['mins'])]));
  assert.deepEqual(got.records.map(([id]) => id), ['a', 'b', 'd']);
  assert.deepEqual(got.series, [
    ['Cost', 30, 10, null],
    ['Hours', null, null, 1],
    ['Minutes', 90, null, 0],
  ]);
});

test('a filter leaves out the records it hides, and a column of no shown cell stays a series of no points; a sort keeps the cells', () => {
  const ranges = [sel(['a', 'b', 'd'], ['cost', 'hours'])];
  const filtered = setFilter(normalizeState(columns), 'note', { kind: 'text', op: 'contains', value: 'y' });
  assert.deepEqual(read(grid(ranges, filtered)).series, [
    ['Cost', 10, -5],
    ['Hours', null, 1],
  ]);
  const onlyA = [sel(['a'], ['cost']), sel(['b', 'd'], ['hours'])];
  assert.deepEqual(read(grid(onlyA, setFilter(normalizeState(columns), 'note', { kind: 'text', op: 'contains', value: 'x' }))).series, [['Cost', 30], ['Hours', null]], 'Hours has no shown selected cell but keeps its place, so later series keep their color slots');
  const sorted: ColumnState = { ...normalizeState(columns), sort: [{ col: 'cost', dir: 'asc' }] };
  const got = read(grid(ranges, sorted));
  assert.deepEqual(got.records.map(([id]) => id), ['d', 'b', 'a'], 'records follow the sorted display order');
  assert.deepEqual(got.series, [
    ['Cost', -5, 10, 30],
    ['Hours', 1, null, 3],
  ]);
});

test('a hidden column is no series, and series follow the display column order', () => {
  const state = normalizeState(columns, { ...normalizeState(columns), columns: [...normalizeState(columns).columns].reverse() });
  assert.deepEqual(read(grid([sel(['a'], ['cost', 'hours'])], state)).series.map(([l]) => l), ['Hours', 'Cost']);
  assert.deepEqual(read(grid([sel(['a'], ['cost', 'hours'])], setHidden(normalizeState(columns), 'cost', true))).series.map(([l]) => l), ['Hours']);
});

test('a date column of ISO text gives the time; an unreadable one gives none; a column without dates throws', () => {
  const got = read(grid([sel(['a', 'c', 'd'], ['cost'])]), 'at');
  assert.deepEqual(got.records, [
    ['a', Date.parse('2026-11-03T08:00:00Z')],
    ['c', null],
    ['d', null],
  ]);
  assert.throws(() => read(grid([]), 'cost'), RangeError);
  assert.throws(() => read(grid([]), 'missing'), RangeError);
});

test('a cell that a wider one covers gives no point', () => {
  const g = grid([sel(['a', 'b'], ['cost', 'hours'])]);
  const shown = [{ id: 'cost', colSpan: (r: Item) => (r.id === 'a' ? 2 : 1) }, { id: 'hours' }];
  const layout = { cols: shown, left: 0, right: 2, tree: -1, index: new Map(shown.map((c, d) => [c.id, d])) };
  STATE.set(g, () => [null, layout] as unknown as GridState<unknown>);
  assert.deepEqual(read(g).series, [['Cost', 30, 10], ['Hours', null, null]]);
  const only = grid([sel(['a', 'b'], ['hours'])]);
  STATE.set(only, () => [null, layout] as unknown as GridState<unknown>);
  assert.deepEqual(read(only).records.map(([id]) => id), ['b']);
});
