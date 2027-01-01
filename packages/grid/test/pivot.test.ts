// The Grid pivot view: option checks, the column order and header
// bands, the labels and their calendar, the date filter's range, the size refusal, and the lines and columns the grid
// sorts, folds, and pins. Expected values are counted by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveRows, type SortItem } from '@flowact/data';
import { isoDate, keyField, type DateTextOptions } from '@flowact/time';
import { localText, normalizeState, queryOf, setPin, type ColumnDef, type ColumnState } from '../src/columns.ts';
import { DEFAULT_MESSAGES } from '../src/messages.ts';
import { PIVOT_ROWS, pivotPlan, type GridPivot, type PivotView } from '../src/pivot.ts';

interface Task {
  readonly id: string;
  readonly owner: string;
  readonly due: string | null;
  readonly cost: number | null;
  readonly when?: string | number | null;
}

const defs: ColumnDef<Task>[] = [
  { id: 'owner', header: 'Owner', value: (r) => r.owner },
  { id: 'due', header: 'Due', time: keyField('due', isoDate) },
  { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost },
  { id: 'when', header: 'When', type: 'date', value: (r) => r.when ?? null },
];
const EN: DateTextOptions = { locale: 'en-US' };
const planOf = (pivot: GridPivot, text: DateTextOptions = EN, loc = false) =>
  pivotPlan(pivot, defs, { zone: 'UTC', msgs: DEFAULT_MESSAGES, text, loc: loc ? localText(text) : undefined });
let n = 0;
const task = (owner: string, due: string | null, cost: number | null = 1, when?: Task['when']): Task => ({ id: `t${n++}`, owner, due, cost, ...(when !== undefined && { when }) });
const viewOf = (pivot: GridPivot, records: readonly Task[], filters = {}, text?: DateTextOptions): PivotView => {
  const v = planOf(pivot, text).view(records, filters);
  assert.notEqual(v, 'too-large');
  return v as PivotView;
};
/** The view as the grid shows it: the value headers, then each body row and the summary row as cell text. */
const table = (v: PivotView): string[][] => [
  v.columns.map((c) => c.header),
  ...[...v.lines, ...(v.total ? [v.total] : [])].map((l) => v.columns.map((c) => (c.format ? c.format(c.value(l), l) : String(c.value(l))))),
];
const bands = (v: PivotView): string[][] => v.bands.map((row) => row.map((b) => `${b.from}-${b.to} ${b.label}`));
const DAY = 86_400_000;
const day = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);

const TASKS = [task('Ann', '2026-01-10', 10), task('Ann', '2026-03-05', 5), task('Bob', '2026-01-20', 7), task('Bob', null, 1), task('Cy', 'soon', 2)];

test('column lines become value columns under a band row, with the specials after the date cells and the total last', () => {
  const v = viewOf({ rows: ['owner'], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'count' }] }, TASKS);
  assert.deepEqual(bands(v), [['0-1 Due', '1-3 Jan 2026', '3-5 Mar 2026', '5-7 (empty)', '7-9 (unreadable)', '9-11 Total']]);
  const s = 'Cost sum';
  const c = 'Cost count';
  assert.deepEqual(table(v), [
    ['Owner', s, c, s, c, s, c, s, c, s, c],
    ['Ann', '10', '1', '5', '1', '0', '0', '0', '0', '15', '2'],
    ['Bob', '7', '1', '0', '0', '1', '1', '0', '0', '8', '2'],
    ['Cy', '0', '0', '0', '0', '0', '0', '2', '1', '2', '1'],
    ['Total', '17', '2', '5', '1', '1', '1', '2', '1', '25', '5'],
  ]);
  assert.equal(v.total?.label, 'Total', 'the total line is the summary row');
});

test('a subtotal column follows its children, under a parent band over both, and the total column comes last', () => {
  const records = ['2025-12-01', '2026-01-10', '2026-01-20', '2026-03-05'].map((d) => task('Ann', d));
  const v = viewOf({ rows: [], columns: [{ column: 'due', unit: 'year' }, { column: 'due', unit: 'month' }] }, records);
  assert.deepEqual(bands(v), [
    ['0-1 Due', '1-3 2025', '3-6 2026', '6-7 Total'],
    ['0-1 Due', '1-2 Dec 2025', '2-3 Total', '3-4 Jan 2026', '4-5 Mar 2026', '5-6 Total'],
  ]);
  assert.deepEqual(table(v), [
    ['Total', 'count', 'count', 'count', 'count', 'count', 'count'],
    ['Total', '1', '1', '2', '1', '3', '4'],
  ]);
  assert.equal(v.total, null, 'without row levels the total line is the one body row');
});

test('a row subtotal line comes above its children, which name it as their parent', () => {
  const v = viewOf({ rows: ['owner', { column: 'due', unit: 'year' }], columns: [] }, TASKS);
  const labelOf = new Map(v.lines.map((l) => [l.id, l.label]));
  assert.deepEqual(
    v.lines.map((l) => [l.label, l.parent === null ? null : labelOf.get(l.parent)]),
    [['Ann', null], ['2026', 'Ann'], ['Bob', null], ['2026', 'Bob'], ['(empty)', 'Bob'], ['Cy', null], ['(unreadable)', 'Cy']],
  );
  assert.deepEqual(table(v).map((r) => r[1]), ['count', '2', '2', '2', '1', '1', '1', '1', '5']);
  assert.equal(v.columns[0]!.header, 'Owner / Due', 'the row header column joins the row levels\' headers');
  const msgs = { ...DEFAULT_MESSAGES, pivotRowHeader: (headers: readonly string[]) => headers.join(' > ') };
  const view = pivotPlan({ rows: ['owner', { column: 'due', unit: 'year' }], columns: [] }, defs, { zone: 'UTC', msgs, text: EN, loc: undefined }).view(TASKS, {});
  assert.equal(view !== 'too-large' && view.columns[0]!.header, 'Owner > Due', 'messages.pivotRowHeader names it');
});

test('date cells are named in the grid locale, weeks by their first day, quarters and ranges through messages', () => {
  const at = [task('Ann', '2026-11-26'), task('Ann', '2026-10-30')];
  const label = (level: GridPivot['columns'][number], records = at.slice(0, 1)) => viewOf({ rows: [], columns: [level] }, records).bands[0]!.slice(1).map((b) => b.label);
  assert.deepEqual(label({ column: 'due', unit: 'day' }), ['Nov 26, 2026', 'Total']);
  assert.deepEqual(label({ column: 'due', unit: 'week' }), ['Week of Nov 23, 2026', 'Total'], 'a Thursday in the week from Monday');
  assert.deepEqual(label({ column: 'due', unit: 'week', weekStart: 0 }), ['Week of Nov 22, 2026', 'Total']);
  assert.deepEqual(label({ column: 'due', unit: 'month' }), ['Nov 2026', 'Total']);
  assert.deepEqual(label({ column: 'due', unit: 'quarter' }), ['Q4 2026', 'Total']);
  assert.deepEqual(label({ column: 'due', unit: 'year' }), ['2026', 'Total']);
  const ranges = [{ from: day('2026-11-02'), to: day('2026-11-16') }, { from: day('2026-11-16'), to: day('2026-11-30') }] as never;
  assert.deepEqual(label({ column: 'due', ranges }, at), ['Nov 2, 2026 to Nov 15, 2026', 'Nov 16, 2026 to Nov 29, 2026', '(outside)', 'Total'], 'ranges are fixed cells');
  const de = viewOf({ rows: [], columns: [{ column: 'due', unit: 'month' }] }, at, {}, { locale: 'de-DE' });
  assert.deepEqual(de.bands[0]!.slice(1, 3).map((b) => b.label), ['Okt. 2026', 'Nov. 2026']);
});

test('locale fa: month cells run on the Persian calendar its labels show, the cells bucketStart gives', () => {
  const days: Task[] = [];
  for (let t = day('2026-11-01'); t <= day('2026-12-31'); t += DAY) days.push(task('Ann', new Date(t).toISOString().slice(0, 10)));
  const fa = new Intl.DateTimeFormat('fa', { timeZone: 'UTC', year: 'numeric', month: 'short' });
  assert.equal(fa.resolvedOptions().calendar, 'persian');
  const v = viewOf({ rows: [], columns: [{ column: 'due', unit: 'month' }] }, days, {}, { locale: 'fa' });
  // Aban 1405 ends 2026-11-21, Azar runs 2026-11-22 to 12-21, Dey starts 2026-12-22.
  const starts = ['2026-11-01', '2026-11-22', '2026-12-22'].map(day);
  assert.deepEqual(v.bands[0]!.slice(1).map((b) => b.label), [...starts.map((s) => fa.format(s)), DEFAULT_MESSAGES.total]);
  assert.deepEqual(table(v)[1], ['Total', '21', '30', '10', '61']);
  const en = viewOf({ rows: [], columns: [{ column: 'due', unit: 'quarter' }] }, [task('Ann', '2026-11-26')], {}, { locale: 'en-US', calendarSystem: 'persian' });
  assert.equal(en.bands[0]![1]!.label, 'Q3 1405 AP', 'Azar is the ninth month');
});

test('a bad option throws RangeError before any record is read', () => {
  const bad: [string, GridPivot, DateTextOptions?][] = [
    ['unknown column', { rows: ['nope'], columns: [] }],
    ['date level on a column without dates', { rows: [{ column: 'owner', unit: 'month' }], columns: [] }],
    ['unit and ranges', { rows: [{ column: 'due', unit: 'month', ranges: [] } as never], columns: [] }],
    ['value named twice', { rows: [], columns: [], values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'sum' }] }],
    ['sum of dates', { rows: [], columns: [], values: [{ column: 'due', fn: 'sum' }] }],
    ['avg of text', { rows: [], columns: [], values: [{ column: 'owner', fn: 'avg' }] }],
    ['quarter of a calendar without quarters', { rows: [{ column: 'due', unit: 'quarter' }], columns: [] }, { locale: 'en-US', calendarSystem: 'hebrew' }],
    ['unknown calendar', { rows: [], columns: [] }, { locale: 'en-US', calendarSystem: 'foo' }],
    ['range outside the bucket range', { rows: [{ column: 'due', ranges: [{ from: -1e15, to: 0 }] as never }], columns: [] }],
    ['overlapping ranges', { rows: [{ column: 'due', ranges: [{ from: 0, to: 2 * DAY }, { from: DAY, to: 3 * DAY }] as never }], columns: [] }],
    ['week start 7', { rows: [], columns: [{ column: 'due', unit: 'week', weekStart: 7 }] }],
  ];
  for (const [name, pivot, text] of bad) assert.throws(() => planOf(pivot, text), RangeError, name);
  assert.doesNotThrow(() => planOf({ rows: [{ column: 'due', unit: 'quarter' }], columns: [] }, { locale: 'en-US', calendarSystem: 'persian' }));
  assert.doesNotThrow(() => planOf({ rows: ['owner', 'due'], columns: [{ column: 'when', unit: 'day' }], values: [{ column: 'due', fn: 'countUnique' }, { column: 'owner', fn: 'count' }] }));
});

test('a date filter with both ends gives the level every cell of its days; otherwise the cells hold values only', () => {
  const pivot: GridPivot = { rows: [], columns: [{ column: 'due', unit: 'month' }] };
  const records = [task('Ann', '2026-01-20'), task('Ann', '2026-03-05')];
  const months = (filter: object) => viewOf(pivot, records, { due: { kind: 'date', ...filter } }).bands[0]!.slice(1, -1).map((b) => b.label);
  assert.deepEqual(months({ from: '2026-01-15', to: '2026-03-10' }), ['Jan 2026', 'Feb 2026', 'Mar 2026'], 'first and last cells not cut');
  assert.deepEqual(months({ from: '2026-01-15' }), ['Jan 2026', 'Mar 2026'], 'one end');
  assert.deepEqual(months({ from: '2026-01-15', to: '2026-02-30' }), ['Jan 2026', 'Mar 2026'], 'an end that is no date');
  assert.deepEqual(months({ from: '2026-03-10', to: '2026-01-15' }), ['Jan 2026', 'Mar 2026'], 'from after to');
  const days = (filter: object, past = [task('Ann', '2026-03-09')]) => viewOf({ rows: [], columns: [{ column: 'due', unit: 'day' }] }, past, { due: { kind: 'date', ...filter } }).bands[0]!.slice(1, -1).map((b) => b.label);
  assert.deepEqual(days({ from: '2026-03-08 12:00', to: '2026-03-10 15:00' }), ['Mar 8, 2026', 'Mar 9, 2026', 'Mar 10, 2026'], 'ends with a time of day still bound the filter days');
  assert.deepEqual(days({ from: '2026-03-10 18:00', to: '2026-03-10 09:00' }, []), ['Mar 10, 2026'], 'one day whatever the times');
  const wide = viewOf({ rows: [], columns: [{ column: 'due', unit: 'day' }] }, records, { due: { kind: 'date', from: '0100-01-01', to: '9999-12-31' } });
  assert.deepEqual(wide.bands[0]!.slice(1).map((b) => b.label), ['Jan 20, 2026', 'Mar 5, 2026', 'Total'], 'a range over the cap is left out, not refused');
});

test('over 1,000,000 cells the view is refused; at the cap it is laid out', () => {
  const daysFrom = (start: string, count: number) => Array.from({ length: count }, (_, i) => new Date(day(start) + i * DAY).toISOString().slice(0, 10));
  const pivot: GridPivot = { rows: ['owner'], columns: [{ column: 'due', unit: 'day' }] };
  const distinct = (count: number) => daysFrom('2026-01-01', count).map((d, i) => task(`o${i}`, d));
  assert.equal(planOf(pivot).view(distinct(999), {}) === 'too-large', false, '1,000 row lines by 1,000 column lines');
  assert.equal(planOf(pivot).view(distinct(1000), {}), 'too-large', '1,001 by 1,001');
  const ranges = daysFrom('2026-01-01', 1001).map((d) => ({ from: day(d), to: day(d) + DAY })) as never;
  assert.equal(planOf({ rows: [{ column: 'due', ranges }], columns: [{ column: 'due', ranges }] }).view([], {}), 'too-large', 'fixed cells over the cap, with no record');
});

test('values read as the grid: date min and max in date text, distinct wall times, the 5.4 reading of date columns', () => {
  const records = [
    task('Ann', '2026-01-10', 3, '2026-11-26 10:00'),
    task('Ann', '2026-03-05', null, '2026-11-26T10:00'),
    task('Ann', 'soon', 2, ' 2026-11-26'),
    task('Ann', null, 1, '2026-11-26junk'),
    task('Ann', null, 1, ''),
    task('Ann', null, 1, null),
    task('Ann', null, 1, 42),
  ];
  const values: GridPivot['values'] = [
    { column: 'due', fn: 'min' },
    { column: 'due', fn: 'max' },
    { column: 'due', fn: 'count' },
    { column: 'when', fn: 'countUnique' },
    { column: 'cost', fn: 'avg' },
    { column: 'cost', fn: 'count' },
  ];
  const v = viewOf({ rows: [], columns: [], values }, records);
  assert.deepEqual(table(v), [
    ['Total', 'Due min', 'Due max', 'Due count', 'When distinct', 'Cost avg', 'Cost count'],
    ['Total', '2026-01-10', '2026-03-05', '2', '2', '1.5', '6'],
  ]);
  const local = planOf({ rows: [], columns: [], values }, EN, true).view(records, {}) as PivotView;
  assert.deepEqual(table(local)[1], ['Total', '01/10/2026', '03/05/2026', '2', '2', '1.5', '6'], 'in the grid locale');
  const when = viewOf({ rows: [], columns: [{ column: 'when', unit: 'day' }] }, records);
  assert.deepEqual(bands(when)[0], ['0-1 When', '1-2 Nov 26, 2026', '2-3 (empty)', '3-4 (unreadable)', '4-5 Total']);
  assert.deepEqual(table(when)[1], ['Total', '3', '2', '2', '7']);
});

/** The body rows as the grid derives them from the view: `sort` by the view's column ids, each line under its parent. */
const rowsOf = (v: PivotView, sort: SortItem[] = [], collapsed: string[] = []): string[] => {
  const byId = new Map(v.lines.map((l) => [l.id, l]));
  const state: ColumnState = { columns: [], sort, filters: {} };
  const d = deriveRows({ ids: () => [...byId.keys()], get: (id) => byId.get(String(id)) }, { ...queryOf(v.columns, state, {}, 'UTC'), parent: (l) => l.parent, collapsed: new Set(collapsed) });
  return d.rows.map((r) => (r.kind === 'record' ? `${'  '.repeat(r.level)}${byId.get(String(r.id))!.label}` : ''));
};

test('sorting by the row header reverses the members under each parent and keeps the special members and empty values last', () => {
  const v = viewOf({ rows: ['owner', { column: 'due', unit: 'month' }], columns: [] }, [...TASKS, task(null as never, '2026-02-01')]);
  const asc = ['Ann', '  Jan 2026', '  Mar 2026', 'Bob', '  Jan 2026', '  (empty)', 'Cy', '  (unreadable)', '(empty)', '  Feb 2026'];
  assert.deepEqual(rowsOf(v), asc, 'unsorted: the result order');
  assert.deepEqual(rowsOf(v, [{ col: PIVOT_ROWS, dir: 'asc' }]), asc);
  assert.deepEqual(rowsOf(v, [{ col: PIVOT_ROWS, dir: 'desc' }]), ['Cy', '  (unreadable)', 'Bob', '  Jan 2026', '  (empty)', 'Ann', '  Mar 2026', '  Jan 2026', '(empty)', '  Feb 2026']);
});

test('sorting by a value column orders siblings by their cell, empty cells last both ways, and a folded line hides its children', () => {
  const values: GridPivot['values'] = [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'min' }];
  const v = viewOf({ rows: ['owner', { column: 'due', unit: 'month' }], columns: [], values }, [...TASKS, task('Dee', '2026-01-05', null)]);
  const [, sum, min] = v.columns.map((c) => c.id);
  assert.deepEqual(rowsOf(v, [{ col: sum!, dir: 'desc' }]), ['Ann', '  Jan 2026', '  Mar 2026', 'Bob', '  Jan 2026', '  (empty)', 'Cy', '  (unreadable)', 'Dee', '  Jan 2026']);
  assert.deepEqual(rowsOf(v, [{ col: sum!, dir: 'asc' }]), ['Dee', '  Jan 2026', 'Cy', '  (unreadable)', 'Bob', '  (empty)', '  Jan 2026', 'Ann', '  Mar 2026', '  Jan 2026']);
  assert.deepEqual(rowsOf(v, [{ col: min!, dir: 'asc' }]), ['Bob', '  (empty)', '  Jan 2026', 'Cy', '  (unreadable)', 'Ann', '  Mar 2026', '  Jan 2026', 'Dee', '  Jan 2026']);
  const bob = v.lines.find((l) => l.label === 'Bob')!.id;
  assert.deepEqual(rowsOf(v, [{ col: min!, dir: 'desc' }], [bob]), ['Ann', '  Jan 2026', '  Mar 2026', 'Cy', '  (unreadable)', 'Bob', 'Dee', '  Jan 2026']);
});

test('a level on a column with compare stands in that order on both axes, and sorting by the row header reverses it', () => {
  const ranks = ['Low', 'Medium', 'High'];
  const ranked = defs.map((d) => (d.id === 'owner' ? { ...d, compare: (a: unknown, b: unknown) => ranks.indexOf(String(a)) - ranks.indexOf(String(b)) } : d));
  const records = [task('High', '2026-01-10'), task('Low', '2026-01-10'), task('Medium', '2026-01-10')];
  const view = (d: readonly ColumnDef<Task>[], pivot: GridPivot) => pivotPlan(pivot, d, { zone: 'UTC', msgs: DEFAULT_MESSAGES, text: EN, loc: undefined }).view(records, {}) as PivotView;
  const rows = { rows: ['owner'], columns: [] };
  assert.deepEqual(view(ranked, rows).lines.map((l) => l.label), ranks);
  assert.deepEqual(view(ranked, { rows: [], columns: ['owner'] }).bands[0]!.map((b) => b.label), ['Owner', ...ranks, 'Total']);
  assert.deepEqual(view(defs, rows).lines.map((l) => l.label), ['High', 'Low', 'Medium'], 'without compare the order of 1.0');
  const v = view(ranked, rows);
  const sorted = deriveRows({ ids: () => v.lines.map((l) => l.id), get: (id) => v.lines.find((l) => l.id === id) }, queryOf(v.columns, { columns: [], sort: [{ col: PIVOT_ROWS, dir: 'desc' }], filters: {} }, {}));
  assert.deepEqual(sorted.rows.map((r) => (r.kind === 'record' ? v.lines.find((l) => l.id === r.id)?.label : null)), [...ranks].reverse());
});

test('null, NaN, and infinite values are distinct members with distinct line and column ids', () => {
  const records = [task('Ann', null, null), task('Ann', null, Number.NaN), task('Ann', null, Infinity), task('Ann', null, -Infinity), task('Ann', null, 1)];
  const v = viewOf({ rows: ['cost'], columns: ['cost'] }, records);
  assert.equal(new Set(v.lines.map((l) => l.id)).size, 5);
  assert.equal(new Set(v.columns.map((c) => c.id)).size, 7, 'the row header, five members, the total');
});

test('settle keeps the pins of the shown columns, the rest unpinned in view order, and the pin and sort of a column the view lacks', () => {
  const v = viewOf({ rows: ['owner'], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum' }] }, TASKS);
  const ids = v.columns.map((c) => c.id);
  assert.deepEqual(v.settle(undefined).columns.map((c) => [c.id, c.pin, c.width, c.hidden]), ids.map((id, i) => [id, i === 0 ? 'start' : null, 120, false]));
  const given = {
    columns: [
      { id: ids[3], width: 90, pin: null, hidden: true },
      { id: 'gone', width: 90, pin: 'start', hidden: true },
      { id: 'unpinned', width: 70, pin: null, hidden: false },
      { id: 5, pin: 'start' },
      { id: ids[5], width: 80, pin: 'end', hidden: false },
    ],
    sort: [{ col: 'gone', dir: 'asc' }, { col: 'bad', dir: 'up' }, { col: ids[2], dir: 'desc' }],
    filters: {},
  } as unknown as ColumnState;
  const s = v.settle(given);
  assert.deepEqual(s.columns.map((c) => [c.id, c.pin, c.width, c.hidden]), [
    ['gone', 'start', 90, false],
    [ids[0], 'start', 120, false],
    [ids[1], null, 120, false],
    [ids[2], null, 120, false],
    [ids[3], null, 90, false],
    [ids[4], null, 120, false],
    [ids[5], 'end', 80, false],
  ]);
  assert.deepEqual(s.sort, [{ col: 'gone', dir: 'asc' }, { col: ids[2], dir: 'desc' }]);
  assert.deepEqual(v.settle(s), s, 'settled again, the same');
});

test('bands over pinned columns: a band splits where a pin moves its columns, and a pinned side fills its gaps', () => {
  /** The view's bands over its columns as `pin` shows them. */
  const placed = (v: PivotView, id: string, pin: 'start' | 'end'): string[][] => {
    const s = v.settle(setPin(v.settle(undefined), id, pin));
    const at = new Map(s.columns.map((c, d) => [c.id, d]));
    const left = s.columns.filter((c) => c.pin === 'start').length;
    const right = s.columns.length - s.columns.filter((c) => c.pin === 'end').length;
    return v.place((c) => at.get(c)!, left, right).map((row) => row.map((b) => `${b.from}-${b.to} ${b.label}`));
  };
  const v = viewOf({ rows: ['owner'], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'count' }] }, TASKS);
  assert.deepEqual(placed(v, v.columns[2]!.id, 'end'), [['0-1 Due', '1-2 Jan 2026', '2-4 Mar 2026', '4-6 (empty)', '6-8 (unreadable)', '8-10 Total', '10-11 Jan 2026']]);
  const two = viewOf({ rows: [], columns: [{ column: 'due', unit: 'year' }, { column: 'due', unit: 'month' }] }, ['2025-12-01', '2026-01-10', '2026-03-05'].map((d) => task('Ann', d)));
  assert.deepEqual(placed(two, two.columns.at(-1)!.id, 'start'), [
    ['0-1 Due', '1-2 Total', '2-4 2025', '4-7 2026'],
    ['0-1 Due', '1-2 ', '2-3 Dec 2025', '3-4 Total', '4-5 Jan 2026', '5-6 Mar 2026', '6-7 Total'],
  ]);
});

/** The view the grid shows for `records` under `filters`: the records past them, through the grid's own filter. */
const filtered = (pivot: GridPivot, records: readonly Task[], filters: ColumnState['filters'] = {}, text?: DateTextOptions): PivotView => {
  const state = normalizeState(defs, { columns: [], sort: [], filters });
  const keep = queryOf(defs, state, {}, 'UTC').filter;
  return viewOf(pivot, keep ? records.filter(keep) : records, state.filters, text);
};
/** Each body line with records, and the total, as `label count`. */
const tallies = (v: PivotView): string[] => [...v.lines, ...(v.total ? [v.total] : [])].filter((l) => l.cells[0]!.count > 0).map((l) => `${l.label} ${l.cells[0]!.count}`);

test('date reading table: each value of a date column without a time field, with and without the date filter', () => {
  // [value, past the 2026-01-01 to 2026-12-31 filter, member without the filter]
  const table: [string | null, boolean, string][] = [
    ['2026-11-26', true, 'Nov 26, 2026'],
    ['2026-11-26 10:00', true, 'Nov 26, 2026'],
    ['2026-11-26T10:00:59', true, 'Nov 26, 2026'],
    [' 2026-11-26', false, 'Nov 26, 2026'],
    ['2026-11-26T10', true, '(unreadable)'],
    ['2026-11-26junk', true, '(unreadable)'],
    ['2026-11-26T10:00:00Z', true, '(unreadable)'],
    ['2026-11-26T10:00:00.123', true, '(unreadable)'],
    ['2026-02-30', true, '(unreadable)'],
    ['2026-13-01', false, '(unreadable)'],
    ['11/26/2026', false, '(unreadable)'],
    ['', false, '(empty)'],
    ['   ', false, '(empty)'],
    [null, false, '(empty)'],
    ['0000-03-01', false, '(unreadable)'],
    ['0050-06-15', false, 'Jun 15, 50'],
  ];
  const pivot: GridPivot = { rows: [{ column: 'when', unit: 'day' }], columns: [] };
  const year = { when: { kind: 'date', from: '2026-01-01', to: '2026-12-31' } } as const;
  for (const [value, passes, member] of table) {
    const one = [task('Ann', null, 1, value)];
    assert.deepEqual(tallies(filtered(pivot, one)), [`${member} 1`, 'Total 1'], `${JSON.stringify(value)} without a filter`);
    const v = filtered(pivot, one, year);
    assert.deepEqual(tallies(v), passes ? [`${member} 1`, 'Total 1'] : [], `${JSON.stringify(value)} under the filter`);
    assert.equal(v.lines.filter((l) => l.label.endsWith(', 2026')).length, 365, 'the filter days are every day cell, empty ones too');
    assert.equal(v.lines.some((l) => l.label === '(outside)'), false, 'a readable value past the filter is in its range');
  }
  const ancient = table.filter(([value]) => value?.startsWith('00')).map(([value]) => task('Ann', null, 1, value));
  assert.deepEqual(tallies(filtered(pivot, ancient, { when: { kind: 'date', from: '0000-01-01', to: '0099-12-31' } })), ['Jun 15, 50 1', '(unreadable) 1', 'Total 2'], 'years 0 to 99 pass, year 0 unread and no range from its 0000-01-01 end');
});

test('the date filter rules on either axis and off the axes: the totals count the records past every filter', () => {
  const records = [task('Ann', '2026-01-10', 3, '2026-02-01'), task('Ann', null, 4, '2026-02-02'), task('Bob', 'soon', 5, '2026-07-01'), task('Bob', '2026-03-05', 6, null), task('Cy', '2026-12-31', 7, '2026-02-03')];
  const byDue: GridPivot = { rows: ['owner'], columns: [{ column: 'due', unit: 'quarter' }] };
  const off = filtered(byDue, records, { when: { kind: 'date', from: '2026-02-01', to: '2026-02-28' } });
  assert.deepEqual(bands(off)[0], ['0-1 Due', '1-2 Q1 2026', '2-3 Q4 2026', '3-4 (empty)', '4-5 Total'], 'a filter off the axes leaves the empty date of the axis field');
  assert.deepEqual(table(off).slice(1), [
    ['Ann', '1', '0', '1', '2'],
    ['Cy', '0', '1', '0', '1'],
    ['Total', '1', '1', '1', '3'],
  ]);
  const on = filtered(byDue, records, { due: { kind: 'date', from: '2026-02-01', to: '2026-09-30' } });
  assert.deepEqual(bands(on)[0], ['0-1 Due', '1-2 Q1 2026', '2-3 Q2 2026', '3-4 Q3 2026', '4-5 Total'], 'on the column axis: every quarter of the filter days, no special member');
  assert.deepEqual(table(on).slice(1), [
    ['Bob', '1', '0', '0', '1'],
    ['Total', '1', '0', '0', '1'],
  ]);
  const both = filtered({ rows: [{ column: 'due', unit: 'month' }], columns: [{ column: 'when', unit: 'month' }] }, records, {
    due: { kind: 'date', from: '2026-01-01', to: '2026-02-28' },
    when: { kind: 'date', from: '2026-02-01', to: '2026-03-31' },
  });
  assert.deepEqual(table(both), [
    ['Due', 'count', 'count', 'count'],
    ['Jan 2026', '1', '0', '1'],
    ['Feb 2026', '0', '0', '0'],
    ['Total', '1', '0', '1'],
  ]);
  assert.deepEqual(bands(both)[0], ['0-1 When', '1-2 Feb 2026', '2-3 Mar 2026', '3-4 Total']);
});

test('auto range conditions 4 and 5: a range past the bucket range is left out, and all are left out when together they pass the cap', () => {
  const one = [task('Ann', '2026-03-05', 1, '2026-04-01')];
  const fa: DateTextOptions = { locale: 'en-US', calendarSystem: 'persian' };
  const persian = filtered({ rows: [{ column: 'due', unit: 'month' }], columns: [] }, one, { due: { kind: 'date', from: '2026-01-01', to: '9999-12-31' } }, fa);
  assert.equal(persian.lines.length, 1, 'the Persian month of 9999-12-31 ends past the bucket range: cells with values only');
  const gregorian = filtered({ rows: [{ column: 'due', unit: 'month' }], columns: [] }, one, { due: { kind: 'date', from: '9999-01-01', to: '9999-12-31' } });
  assert.equal(gregorian.lines.length, 12, 'the Gregorian months of 9999 end in it');
  const days: GridPivot = { rows: [{ column: 'due', unit: 'day' }], columns: [{ column: 'when', unit: 'day' }] };
  const three = { from: '2026-01-01', to: '2028-12-31' };
  assert.equal(filtered(days, one, { due: { kind: 'date', ...three } }).lines.length, 1096, 'one range: 1,096 day lines');
  const capped = filtered(days, one, { due: { kind: 'date', ...three }, when: { kind: 'date', ...three } });
  assert.deepEqual(tallies(capped), ['Mar 5, 2026 1', 'Total 1'], '1,097 by 1,097 lines pass the cap: neither range');
  assert.deepEqual(bands(capped)[0], ['0-1 When', '1-2 Apr 1, 2026', '2-3 Total']);
  const ranges = [{ from: day('2026-01-01'), to: day('2026-02-01') }, { from: day('2026-02-01'), to: day('2026-03-01') }] as never;
  const sprints = filtered({ rows: [{ column: 'due', ranges }], columns: [] }, [...one, task('Ann', '2026-01-10'), task('Ann', null)], { due: { kind: 'date', from: '2025-12-01', to: '2026-06-30' } });
  assert.deepEqual(tallies(sprints), ['Jan 1, 2026 to Jan 31, 2026 1', '(outside) 1', 'Total 2'], 'a ranges level keeps its ranges; a value past them is outside');
});

test('the view as a sheet: band rows merged over their columns, the header row, each line, and the total line', () => {
  const v = viewOf({ rows: ['owner'], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum' }, { column: 'due', fn: 'min' }] }, TASKS);
  const ids = v.columns.map((c) => c.id);
  const rows = v.lines.map((l) => ({ kind: 'record' as const, id: l.id, group: null, level: 0, hasChildren: false, expanded: false, context: false }));
  const sheetOf = (format: 'csv' | 'xlsx') => v.sheet({ name: 'P', ids, widths: ids.map(() => 140), left: 1, bands: v.place((id) => ids.indexOf(id), 1, ids.length), rows }, format);
  const values = (s: ReturnType<typeof sheetOf>) => s.rows.map((r) => ('cells' in r ? r.cells : r).map((c) => (c !== null && typeof c === 'object' && 'value' in c ? c.value : c)));
  const jan10 = { y: 2026, m: 1, d: 10 };
  const mar5 = { y: 2026, m: 3, d: 5 };
  const jan20 = { y: 2026, m: 1, d: 20 };
  const xlsx = sheetOf('xlsx');
  assert.deepEqual(values(xlsx), [
    ['Due', 'Jan 2026', null, 'Mar 2026', null, '(empty)', null, '(unreadable)', null, 'Total', null],
    ['Owner', 'Cost sum', 'Due min', 'Cost sum', 'Due min', 'Cost sum', 'Due min', 'Cost sum', 'Due min', 'Cost sum', 'Due min'],
    ['Ann', 10, jan10, 5, mar5, 0, null, 0, null, 15, jan10],
    ['Bob', 7, jan20, 0, null, 1, null, 0, null, 8, jan20],
    ['Cy', 0, null, 0, null, 0, null, 2, null, 2, null],
    ['Total', 17, jan10, 5, mar5, 1, null, 2, null, 25, jan10],
  ]);
  assert.deepEqual(xlsx.merges, [1, 3, 5, 7, 9].map((col) => ({ row: 0, col, rows: 1, cols: 2 })), 'each band merges over its value columns');
  assert.deepEqual(xlsx.freeze, { rows: 2, cols: 1 });
  assert.deepEqual(xlsx.columns?.[0], { width: 20 });
  const bold = xlsx.rows.map((r) => ('cells' in r ? r.cells : r).every((c) => c === null || (typeof c === 'object' && 'style' in c && c.style?.bold === true)));
  assert.deepEqual(bold, [true, true, false, false, false, true], 'band, header, and total rows are bold');
  assert.deepEqual(values(sheetOf('csv'))[2], ['Ann', 10, '2026-01-10', 5, '2026-03-05', 0, null, 0, null, 15, '2026-01-10'], 'a CSV date cell is ISO text');

  const pinned = [ids[0]!, ids.at(-2)!, ...ids.slice(1, -2), ids.at(-1)!];
  const moved = v.sheet({ name: 'P', ids: pinned, widths: pinned.map(() => 120), left: 2, bands: v.place((id) => pinned.indexOf(id), 2, pinned.length), rows: rows.slice(0, 1) }, 'csv');
  assert.deepEqual(values(moved).slice(0, 3), [
    ['Due', 'Total', 'Jan 2026', null, 'Mar 2026', null, '(empty)', null, '(unreadable)', null, 'Total'],
    ['Owner', 'Cost sum', 'Cost sum', 'Due min', 'Cost sum', 'Due min', 'Cost sum', 'Due min', 'Cost sum', 'Due min', 'Due min'],
    ['Ann', 15, 10, '2026-01-10', 5, '2026-03-05', 0, null, 0, null, '2026-01-10'],
  ], 'a pinned column leads in display order and its band splits by side');
  assert.deepEqual(moved.freeze, { rows: 2, cols: 2 });
  assert.deepEqual(moved.merges, [2, 4, 6, 8].map((col) => ({ row: 0, col, rows: 1, cols: 2 })));
});

test('a value member is named by its column format, in row lines, bands and the sheet; grouping and order stay by value', () => {
  const shift: ColumnDef<Task>[] = [
    { id: 'day', header: 'Day', value: (r) => r.cost, format: (v) => ['Mon', 'Tue', 'Tue', ''][Number(v)]! },
    { id: 'owner', header: 'Owner', value: (r) => r.owner, format: (v, r) => `${v} ${r.id}` },
  ];
  const view = (pivot: GridPivot): PivotView => pivotPlan(pivot, shift, { zone: 'UTC', msgs: DEFAULT_MESSAGES, text: EN, loc: undefined }).view([task('Ann', null, 2), task('Bob', null, 0), task('Ann', null, 1), task('Ann', null, 3), task('Bob', null, null)], {}) as PivotView;
  const across = view({ rows: ['owner'], columns: ['day'] });
  // 1 and 2 share a text and stay two; an empty text and a format that reads the record fall back to the value.
  assert.deepEqual(bands(across), [['0-1 Day', '1-2 Mon', '2-3 Tue', '3-4 Tue', '4-5 3', '5-6 (empty)', '6-7 Total']]);
  assert.deepEqual(across.lines.map((l) => l.label), ['Ann', 'Bob']);
  assert.deepEqual(view({ rows: ['day'], columns: [] }).lines.map((l) => l.label), ['Mon', 'Tue', 'Tue', '3', '(empty)']);
  const sheet = across.sheet({ name: 's', ids: across.columns.map((c) => c.id), widths: across.columns.map(() => 80), left: 0, bands: across.bands, rows: [] }, 'csv');
  assert.match(JSON.stringify(sheet), /Mon.*Tue.*Tue.*3/);
});

test('a value as a share of the total, its row, or its column, on screen, in a sheet, and in a series', () => {
  const shown = (show: 'percent-of-total' | 'percent-of-row' | 'percent-of-column') => viewOf({ rows: ['owner'], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum', show }] }, TASKS);
  assert.deepEqual(table(shown('percent-of-total')).map((r) => [r[0], r[1], r.at(-1)]), [['Owner', 'Cost sum % of total', 'Cost sum % of total'], ['Ann', '40%', '60%'], ['Bob', '28%', '32%'], ['Cy', '0%', '8%'], ['Total', '68%', '100%']]);
  assert.deepEqual(table(shown('percent-of-row')).map((r) => [r[1], r.at(-1)]).slice(1), [['66.7%', '100%'], ['87.5%', '100%'], ['0%', '100%'], ['68%', '100%']]);
  const v = shown('percent-of-column');
  assert.deepEqual(table(v).map((r) => [r[1], r[2]]).slice(1), [['58.8%', '100%'], ['41.2%', '0%'], ['0%', '0%'], ['100%', '100%']]);
  assert.equal(v.series().series[0]!.value(v.series().records[0]!), 10 / 17);
  const sheet = v.sheet({ name: 'p', ids: v.columns.map((c) => c.id), widths: v.columns.map(() => 100), left: 1, bands: [], rows: [{ kind: 'record', id: v.lines[0]!.id, group: null, level: 0, hasChildren: false, expanded: false, context: false }] }, 'xlsx');
  assert.deepEqual((sheet.rows[1] as { cells: unknown[] }).cells[1], { value: 10 / 17, style: { format: 'percent-decimal' } });
  // Of nothing there is no share, the plain sum and its share are two values, and a date is no share.
  assert.equal(table(viewOf({ rows: ['owner'], columns: [], values: [{ column: 'cost', fn: 'sum', show: 'percent-of-total' }] }, [task('Ann', null, 0)]))[1]![1], '');
  assert.equal(viewOf({ rows: ['owner'], columns: [], values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'sum', show: 'percent-of-row' }] }, TASKS).columns.length, 3);
  assert.throws(() => planOf({ rows: ['owner'], columns: [], values: [{ column: 'due', fn: 'max', show: 'percent-of-row' }] }), RangeError);
  assert.throws(() => planOf({ rows: ['owner'], columns: [], values: [{ column: 'cost', fn: 'sum', show: 'share' as never }] }), RangeError);
});

test('a running total adds up the cells above or before it under one parent, in the order of the members', () => {
  const months = [{ column: 'due', unit: 'month' }] as const;
  const tasks = [task('Ann', '2026-01-02', 1), task('Ann', '2026-02-02', 2), task('Bob', '2026-01-02', 10), task('Bob', '2026-02-02', 20), task('Cat', '2026-02-02', 0.1)];
  const of = (show: 'running-total-down' | 'running-total-across') => viewOf({ rows: ['owner'], columns: months, values: [{ column: 'cost', fn: 'sum', show }] }, tasks);
  const numbers = (v: PivotView) => [...v.lines, v.total!].map((l) => v.columns.slice(1).map((c) => c.value(l)));
  assert.deepEqual(numbers(of('running-total-down')), [[1, 2, 3], [11, 22, 33], [11, 22.1, 33.1], [11, 22.1, 33.1]]);
  assert.deepEqual(numbers(of('running-total-across')), [[1, 3, 3], [10, 30, 30], [0, 0.1, 0.1], [11, 33.1, 33.1]]);
  assert.equal(of('running-total-down').columns[1]!.header, 'Cost sum running total down');
  // Each owner starts anew under its year, and the years add up among themselves.
  const deep = viewOf({ rows: [{ column: 'due', unit: 'year' }, 'owner'], columns: [], values: [{ column: 'cost', fn: 'count', show: 'running-total-down' }] }, [...tasks, task('Ann', '2027-01-02', 5), task('Bob', '2027-01-02', null)]);
  assert.deepEqual(numbers(deep).flat(), [5, 2, 4, 5, 6, 1, 1, 6]);
  for (const fn of ['avg', 'min', 'max', 'countUnique'] as const) assert.throws(() => planOf({ rows: [], columns: [], values: [{ column: 'cost', fn, show: 'running-total-down' }] }), RangeError);
});

test("the column's own function aggregates each cell's records, and no server is asked for it", () => {
  const own: ColumnDef<Task>[] = defs.map((d) => (d.id === 'cost' ? { ...d, header: 'Spread', aggregate: (rs: readonly Task[]) => Math.max(...rs.map((r) => r.cost ?? 0)) - Math.min(...rs.map((r) => r.cost ?? 0)) } : d));
  const plan = (pivot: GridPivot) => pivotPlan(pivot, own, { zone: 'UTC', msgs: DEFAULT_MESSAGES, text: EN, loc: undefined });
  const pivot: GridPivot = { rows: ['owner'], columns: [], values: [{ column: 'cost', fn: 'own' }, { column: 'cost', fn: 'sum' }] };
  assert.equal(plan(JSON.parse(JSON.stringify(pivot))).local, true);
  assert.equal(planOf({ rows: ['owner'], columns: [], values: [{ column: 'cost', fn: 'sum' }] }).local, false);
  const view = plan(pivot).view([task('Ann', null, 1), task('Ann', null, 9), task('Bob', null, 4)], {}) as PivotView;
  assert.deepEqual([...view.lines, view.total!].map((l) => view.columns[1]!.value(l)), [8, 0, 8]);
  assert.equal(view.columns[1]!.header, 'Spread');
  // No record: the spread of nothing is not finite, so the cell is empty.
  const gaps = plan({ rows: ['owner'], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'own' }] }).view([task('Ann', '2026-01-02', 1), task('Bob', '2026-02-02', 2)], {}) as PivotView;
  assert.equal(gaps.columns[2]!.value(gaps.lines[0]!), null);
  assert.throws(() => planOf({ rows: [], columns: [], values: [{ column: 'cost', fn: 'own' }] }), RangeError);
});

test('settle keeps a width the user set on a column the view lacks for now, and no other unpinned one', () => {
  const pivot: GridPivot = { rows: ['owner'], columns: ['owner'], values: [{ column: 'cost', fn: 'sum' }] };
  const both = viewOf(pivot, [task('Ann', null), task('Bob', null)]);
  const first = both.settle(undefined);
  const set: ColumnState = { ...first, columns: first.columns.map((c) => (c.id === '["Bob"]0' ? { ...c, width: 222 } : c)) };
  const without = viewOf(pivot, [task('Ann', null)]).settle(set);
  assert.deepEqual(without.columns.map((c) => c.id), [PIVOT_ROWS, '["Ann"]0', '[]0', '["Bob"]0']);
  assert.equal(both.settle(JSON.parse(JSON.stringify(without))).columns.find((c) => c.id === '["Bob"]0')!.width, 222);
  const plain = viewOf(pivot, [task('Ann', null)]).settle(first);
  assert.deepEqual(plain.columns.map((c) => c.id), [PIVOT_ROWS, '["Ann"]0', '[]0']);
});

test('the columns of one view read the shares of the next, whose total is another', () => {
  const pivot: GridPivot = { rows: ['owner'], columns: [], values: [{ column: 'cost', fn: 'sum', show: 'percent-of-total' }] };
  const [was, now] = [viewOf(pivot, [task('Ann', null, 1), task('Bob', null, 1)]), viewOf(pivot, [task('Ann', null, 1), task('Bob', null, 3)])];
  assert.equal(was.key, now.key, 'the grid keeps the columns it has laid out');
  assert.deepEqual(now.lines.map((l) => was.columns[1]!.value(l)), [0.25, 0.75]);
});

test('the conditions behind every cell of random pivots pick the records the cell counts', () => {
  let seed = 7;
  const rand = (n: number): number => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) % n;
  const pick = <T>(list: readonly T[]): T => list[rand(list.length)]!;
  // No unreadable `due`: a `time` column's cell is empty for one, so a filter does not tell it from an empty date.
  const dates = [null, '2025-12-31', '2026-01-01', '2026-01-31', '2026-02-01', '2026-05-15', '2027-01-01'];
  const whens = [null, '', 'later', 5, '2026-01-31 23:59', '2026-02-01', '2026-02-01T00:00:01', '2025-12-28'];
  const ranges = [{ from: day('2026-01-01'), to: day('2026-02-01') }, { from: day('2026-05-01'), to: day('2026-06-01') }] as never;
  const level = (column: 'due' | 'when') => pick([{ column, unit: pick(['day', 'week', 'month', 'quarter', 'year'] as const) }, { column, unit: 'week' as const, weekStart: 0 }, { column, ranges }]);
  let cells = 0;
  const seen = new Set<string>();
  for (let round = 0; round < 60; round++) {
    const records = Array.from({ length: rand(40) }, () => task(pick(['Ann', 'Bob', '']), pick(dates), pick([null, 0, 1, 2]), pick(whens)));
    const axes = [level('due'), level('when'), 'owner', 'cost'].sort(() => rand(3) - 1);
    const cut = rand(5);
    const pivot: GridPivot = { rows: axes.slice(0, cut).slice(0, 2), columns: axes.slice(cut).slice(0, 2), values: [{ column: 'cost', fn: 'sum' }] };
    const view = viewOf(pivot, records);
    for (const l of [...view.lines, ...(view.total ? [view.total] : [])]) {
      view.columns.forEach((c, j) => {
        const cell = view.behind(l.id, c.id)!;
        const keep = queryOf(defs, { columns: [], sort: [], filters: {}, where: { kind: 'and', nodes: cell.nodes } }, {}, 'UTC').filter!;
        const behind = records.filter(keep);
        assert.equal(behind.length, cell.count, JSON.stringify([pivot, l.id, c.id]));
        if (j) assert.equal(c.value(l), behind.reduce((s, r) => s + (r.cost ?? 0), 0));
        for (const n of cell.nodes) if (n.kind === 'condition') seen.add(`${n.filter.kind}${n.not ? ' not' : ''}`);
        cells++;
      });
    }
  }
  assert.ok(cells > 2000, String(cells));
  assert.deepEqual([...seen].sort(), ['blank', 'date', 'date not', 'set']);
  const part = viewOf({ rows: [{ column: 'due', ranges: [{ from: day('2026-01-01') + 3_600_000, to: day('2026-02-01') }] as never }], columns: [] }, [task('Ann', '2026-01-10')]);
  assert.equal(part.behind(part.lines[0]!.id, part.columns[1]!.id), null, 'a range from within a day has no date filter');
  assert.equal(part.behind('["none"]', part.columns[1]!.id), null);
});

test('the header of a running total reads the default text where the app has words for the shares alone', () => {
  const pivotShare = ((show: string) => ({ 'percent-of-total': 'of all' })[show]) as never;
  const header = (show: 'percent-of-total' | 'running-total-down') =>
    (pivotPlan({ rows: ['owner'], columns: [], values: [{ column: 'cost', fn: 'sum', show }] }, defs, { zone: 'UTC', msgs: { ...DEFAULT_MESSAGES, pivotShare }, text: EN, loc: undefined }).view(TASKS, {}) as PivotView).columns[1]!.header;
  assert.deepEqual([header('percent-of-total'), header('running-total-down')], ['Cost sum of all', 'Cost sum running total down']);
});
