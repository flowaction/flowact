// A pivot view's cells over time for a chart (Grid `getPivotSeries`): the time axis, the lines and their names, empty
// date cells, nested levels, and a server's result read as sent. Expected values are counted by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PivotResult } from '@flowact/data';
import type { WallTime } from '@flowact/recurrence';
import { isoDate, keyField } from '@flowact/time';
import type { ColumnDef } from '../src/columns.ts';
import { DEFAULT_MESSAGES } from '../src/messages.ts';
import { pivotPlan, type GridPivot, type PivotSeries, type PivotView } from '../src/pivot.ts';

interface Task {
  readonly id: string;
  readonly owner: string;
  readonly due: string | null;
  readonly cost: number;
}

const defs: ColumnDef<Task>[] = [
  { id: 'owner', header: 'Owner', value: (r) => r.owner },
  { id: 'due', header: 'Due', time: keyField('due', isoDate) },
  { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost },
];
const planOf = (pivot: GridPivot) => pivotPlan(pivot, defs, { zone: 'UTC', msgs: DEFAULT_MESSAGES, text: { locale: 'en-US' }, loc: undefined });
const viewOf = (pivot: GridPivot, records: readonly Task[], filters = {}): PivotView => {
  const v = planOf(pivot).view(records, filters);
  assert.notEqual(v, 'too-large');
  return v as PivotView;
};
let n = 0;
const task = (owner: string, due: string | null, cost: number): Task => ({ id: `t${n++}`, owner, due, cost });
const TASKS = [task('Ann', '2026-01-10', 10), task('Ann', '2026-03-05', 5), task('Bob', '2026-01-20', 7), task('Bob', null, 1), task('Cy', 'soon', 2)];

/** The line names, then each point as its date (with `dateOnly`) and its value on each line. */
const read = (s: PivotSeries) => ({
  labels: s.series.map((l) => l.label),
  points: s.records.map((p) => {
    const t = s.time.read(p, 'UTC');
    return [`${new Date(t!.wall).toISOString().slice(0, 10)}${t!.dateOnly ? '' : ' with time'}`, ...s.series.map((l) => l.value(p))];
  }),
});

const BY_MONTH = {
  labels: ['Ann Cost sum', 'Ann Cost avg', 'Bob Cost sum', 'Bob Cost avg', 'Cy Cost sum', 'Cy Cost avg', 'Total Cost sum', 'Total Cost avg'],
  points: [
    ['2026-01-01', 10, 10, 7, 7, 0, null, 17, 8.5],
    ['2026-03-01', 5, 5, 0, null, 0, null, 5, 5],
  ],
};

test('month rows are the points and each owner column then the total a line per value; empty and unreadable dates are no points', () => {
  const v = viewOf({ rows: [{ column: 'due', unit: 'month' }], columns: ['owner'], values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'avg' }] }, TASKS);
  assert.deepEqual(read(v.series()), BY_MONTH);
});

test('with the months on the column axis, the owner rows give the same lines and points', () => {
  const v = viewOf({ rows: ['owner'], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'avg' }] }, TASKS);
  assert.deepEqual(read(v.series()), BY_MONTH);
});

test("a date filter's empty months are points: sum 0, min none", () => {
  const passed = TASKS.filter((t) => t.due !== null && t.due !== 'soon');
  const filters = { due: { kind: 'date', from: '2026-01-01', to: '2026-04-30' } } as const;
  const v = viewOf({ rows: [{ column: 'due', unit: 'month' }], columns: [], values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'min' }] }, passed, filters);
  assert.deepEqual(read(v.series()), {
    labels: ['Total Cost sum', 'Total Cost min'],
    points: [
      ['2026-01-01', 17, 7],
      ['2026-02-01', 0, null],
      ['2026-03-01', 5, 5],
      ['2026-04-01', 0, null],
    ],
  });
});

test("outer levels only: a year's subtotal line, each owner column's subtotal, and no line for a date's max", () => {
  const v = viewOf(
    { rows: [{ column: 'due', unit: 'year' }, 'owner'], columns: ['owner', { column: 'due', unit: 'month' }], values: [{ column: 'due', fn: 'max' }, { column: 'cost', fn: 'sum' }] },
    [...TASKS, task('Cy', '2025-12-31', 4)],
  );
  assert.deepEqual(read(v.series()), {
    labels: ['Ann Cost sum', 'Bob Cost sum', 'Cy Cost sum', 'Total Cost sum'],
    points: [
      ['2025-01-01', 0, 0, 4, 4],
      ['2026-01-01', 15, 7, 0, 22],
    ],
  });
});

test('no date level outermost on either axis, no points; without values a line counts records', () => {
  const none = viewOf({ rows: ['owner', { column: 'due', unit: 'month' }], columns: [] }, TASKS).series();
  assert.deepEqual(read(none), { labels: [], points: [] });
  const counted = viewOf({ rows: [], columns: [{ column: 'due', unit: 'year' }] }, TASKS).series();
  assert.deepEqual(read(counted), { labels: ['Total count'], points: [['2026-01-01', 3]] });
});

test("a server's result gives its values as sent, values no record could give", () => {
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) as WallTime;
  const sent: PivotResult = {
    kind: 'pivot',
    rows: [[], [{ kind: 'bucket', from: day('2026-01-01'), to: day('2026-02-01') }], [{ kind: 'bucket', from: day('2026-02-01'), to: day('2026-03-01') }], [{ kind: 'empty' }]],
    columns: [[]],
    cells: [[{ count: 9, aggregates: { 0: 1000 } }], [{ count: 4, aggregates: { 0: 600 } }], [{ count: 5, aggregates: { 0: 400.5 } }], [{ count: 0, aggregates: {} }]],
  };
  const v = planOf({ rows: [{ column: 'due', unit: 'month' }], columns: [], values: [{ column: 'cost', fn: 'sum' }] }).show(sent);
  assert.notEqual(v, 'too-large');
  assert.deepEqual(read((v as PivotView).series()), {
    labels: ['Total Cost sum'],
    points: [
      ['2026-01-01', 600],
      ['2026-02-01', 400.5],
    ],
  });
});

test('with dates outermost on both axes, the row dates are the points and the column dates the lines', () => {
  const v = viewOf({ rows: [{ column: 'due', unit: 'year' }], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum' }] }, TASKS);
  assert.deepEqual(read(v.series()), {
    labels: ['Jan 2026 Cost sum', 'Mar 2026 Cost sum', '(empty) Cost sum', '(unreadable) Cost sum', 'Total Cost sum'],
    points: [['2026-01-01', 17, 5, 0, 0, 22]],
  });
});

test('a ranges cell that starts at a time of day is a point with that time; one from midnight is date-only', () => {
  const at = (iso: string) => Date.parse(`${iso}Z`) as WallTime;
  const ranges = [
    { from: at('2026-01-09T12:00:00'), to: at('2026-01-20T00:00:00') },
    { from: at('2026-01-20T00:00:00'), to: at('2026-03-06T00:00:00') },
  ];
  const v = viewOf({ rows: [{ column: 'due', ranges }], columns: [], values: [{ column: 'cost', fn: 'sum' }] }, TASKS);
  const s = v.series();
  assert.deepEqual(
    s.records.map((p) => s.time.read(p, 'UTC')),
    [
      { wall: ranges[0]!.from, dateOnly: false },
      { wall: ranges[1]!.from, dateOnly: true },
    ],
  );
  assert.deepEqual(s.records.map((p) => p.values), [[10], [12]]);
});
