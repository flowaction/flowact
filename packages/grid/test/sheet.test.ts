// sheetOf on a date column: wall times become ISO 8601 text for CSV and date or date-time cells for XLSX; text that
// is not a calendar date, or falls outside Excel's years, stays text. Name cells (headers, group rows, totals) of the
// grid and pivot sheets hold the text the grid shows, messages and locale included; value cells hold the value. Sheet
// options pick, rename, and format columns, hidden ones included, and a style callback colours record cells.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveRows } from '@flowact/data';
import { dateSerial, readXlsx, toXlsx } from '@flowact/export';
import { isoDate, keyField } from '@flowact/time';
import { localText, resolveColumn, type ColumnDef, type ColumnSetting } from '../src/columns.ts';
import { DEFAULT_MESSAGES, type GridMessages } from '../src/messages.ts';
import { pivotPlan, type PivotView } from '../src/pivot.ts';
import { withFooters } from '../src/rows.ts';
import { sheetOf, type SheetFormat } from '../src/sheet.ts';

interface Rec {
  readonly id: number;
  readonly at: string;
}

const records: Rec[] = [
  { id: 0, at: '2026-11-05T09:30:15' },
  { id: 1, at: '2026-11-05' },
  { id: 2, at: '2026-02-30' },
  { id: 3, at: '1899-12-31' },
  { id: 4, at: 'soon' },
];
const def: ColumnDef<Rec> = { id: 'at', header: 'At', value: (r) => r.at, type: 'date' };
const at = resolveColumn(def, 'UTC');
const column = (id: string) => (id === 'at' ? ([at, { id, width: 140, pin: null, hidden: false }] as const) : undefined);
const source = { ids: () => records.map((r) => r.id), get: (id: string | number) => records[Number(id)] as Rec };
const derived = deriveRows(source, {});
const cells = (format: SheetFormat) =>
  sheetOf({ name: 'T', shown: ['at'], column, treeId: 'at', derived, get: source.get, groupBy: undefined, messages: DEFAULT_MESSAGES }, format)
    .rows.slice(1)
    .map((r) => ('cells' in r ? r.cells[0] : r[0]));

test('a date column exports ISO text to CSV and date cells to XLSX; other text stays text', () => {
  assert.deepEqual(cells('csv'), ['2026-11-05T09:30:15', '2026-11-05', '2026-02-30', '1899-12-31', 'soon']);
  const day = dateSerial({ y: 2026, m: 11, d: 5 }) as number;
  assert.deepEqual(cells('xlsx'), [
    { value: day + (9 * 3600 + 30 * 60 + 15) / 86_400, style: { format: 'datetime' } },
    { y: 2026, m: 11, d: 5 },
    '2026-02-30',
    '1899-12-31',
    'soon',
  ]);
});

const pinned: Record<string, ColumnSetting> = {
  a: { id: 'a', width: 140, pin: 'start', hidden: false },
  b: { id: 'b', width: 140, pin: 'start', hidden: true },
  c: { id: 'c', width: 140, pin: 'start', hidden: false },
};
const pinView = { name: 'T', shown: ['a', 'c'], column: (id: string) => (pinned[id] ? ([at, pinned[id]] as const) : undefined), treeId: undefined, derived, get: source.get, groupBy: undefined, messages: DEFAULT_MESSAGES };

test('gridSheet refuses an empty column list', () => {
  assert.throws(() => sheetOf(pinView, 'xlsx', { columns: [] }), (e: unknown) => e instanceof RangeError && /no columns/.test(e.message));
  assert.equal(sheetOf(pinView, 'xlsx', { columns: [{ id: 'a' }] }).rows.length, 1 + records.length, 'one column still writes every row');
});

test('a hidden left-pinned column picked by options ends the freeze', () => {
  assert.deepEqual(sheetOf(pinView, 'xlsx').freeze, { rows: 1, cols: 2 }, 'the two visible left-pinned columns freeze');
  assert.deepEqual(sheetOf(pinView, 'xlsx', { columns: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }).freeze, { rows: 1, cols: 1 }, 'b is pinned left but hidden, so the freeze stops before it');
});

const valueOf = (c: unknown): unknown => (c !== null && typeof c === 'object' && 'value' in c ? c.value : c);
const sheetValues = (rows: readonly unknown[]): unknown[][] => rows.map((r) => ((r as { cells?: unknown[] }).cells ?? (r as unknown[])).map(valueOf));

test('group label comes from GroupLevel.label', () => {
  const groupBy = [{ value: (r: Rec) => r.at.slice(0, 4), order: ['2025'], label: (v: string | number | boolean | null) => `Year ${String(v)}` }];
  const grouped = deriveRows(source, { groupBy });
  const messages: Required<GridMessages> = { ...DEFAULT_MESSAGES, groupRow: (label, row) => `${label} [${String(row.value)}]` };
  const sheet = sheetOf({ name: 'T', shown: ['at'], column, treeId: 'at', derived: grouped, get: source.get, groupBy, messages }, 'csv');
  const groups = sheetValues(sheet.rows).filter((r) => String(r[0]).startsWith('Year'));
  assert.deepEqual(groups, [['Year 2025 (0) [2025]'], ['Year 1899 (1) [1899]'], ['Year 2026 (3) [2026]'], ['Year soon (1) [soon]']]);
});

test('a group row cell holds the messages.groupRow text the grid shows', () => {
  const groupBy = [{ value: (r: Rec) => r.at.slice(0, 4) }];
  const grouped = deriveRows(source, { groupBy });
  const messages: Required<GridMessages> = { ...DEFAULT_MESSAGES, groupRow: (label, row) => `Jahr ${String(row.value)}: ${label}` };
  const sheet = sheetOf({ name: 'T', shown: ['at'], column, treeId: 'at', derived: grouped, get: source.get, groupBy, messages }, 'csv');
  assert.deepEqual(sheetValues(sheet.rows), [
    ['At'],
    ['Jahr 1899: 1899 (1)'],
    ['1899-12-31'],
    ['Jahr 2026: 2026 (3)'],
    ['2026-11-05T09:30:15'],
    ['2026-11-05'],
    ['2026-02-30'],
    ['Jahr soon: soon (1)'],
    ['soon'],
  ]);
});

interface Job {
  readonly id: number;
  readonly region: string;
  readonly due: string;
  readonly cost: number;
}

test('pivot name cells are the screen text with messages and a locale; value cells stay values', () => {
  const jobs: Job[] = [
    { id: 0, region: 'North', due: '2026-01-10', cost: 10 },
    { id: 1, region: 'North', due: '2026-04-02', cost: 5 },
    { id: 2, region: '', due: '2026-02-20', cost: 7 },
  ];
  const defs: ColumnDef<Job>[] = [
    { id: 'region', header: 'Region', value: (r) => r.region || null },
    { id: 'due', header: 'Due', type: 'date', value: (r) => r.due },
    { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost },
  ];
  const text = { locale: 'de-DE' };
  const msgs: Required<GridMessages> = {
    ...DEFAULT_MESSAGES,
    total: 'Summe',
    empty: '(leer)',
    aggregate: (fn) => (fn === 'sum' ? 'Summe' : fn === 'min' ? 'frühestes' : fn),
    pivotQuarter: (q, year) => `${q}. Quartal ${year}`,
    pivotRowHeader: (headers) => `Zeilen: ${headers.join(' / ')}`,
  };
  const plan = pivotPlan({ rows: ['region'], columns: [{ column: 'due', unit: 'quarter' }], values: [{ column: 'cost', fn: 'sum' }, { column: 'due', fn: 'min' }] }, defs, { zone: 'UTC', msgs, text, loc: localText(text) });
  const v = plan.view(jobs, {}) as PivotView;
  const ids = v.columns.map((c) => c.id);
  const rows = v.lines.map((l) => ({ kind: 'record' as const, id: l.id, group: null, level: 0, hasChildren: false, expanded: false, context: false }));
  const shown = (l: (typeof v.lines)[number]) => v.columns.map((c) => (c.format ? c.format(c.value(l), l) : String(c.value(l))));
  const sheet = (format: SheetFormat) => sheetValues(v.sheet({ name: 'P', ids, widths: ids.map(() => 140), left: 1, bands: v.place((id) => ids.indexOf(id), 1, ids.length), rows }, format).rows);

  const [band, header, north, empty, total] = sheet('xlsx');
  const screenBand = ids.map(() => null as string | null);
  for (const b of v.bands[0]!) screenBand[b.from] = b.label;
  assert.deepEqual(band, screenBand, 'band cells are the band labels on screen');
  assert.deepEqual(band, ['Due', '1. Quartal 2026', null, '2. Quartal 2026', null, 'Summe', null]);
  assert.deepEqual(header, v.columns.map((c) => c.header), 'header cells are the headers on screen');
  assert.deepEqual(header, ['Zeilen: Region', 'Cost Summe', 'Due frühestes', 'Cost Summe', 'Due frühestes', 'Cost Summe', 'Due frühestes']);
  assert.deepEqual([north?.[0], empty?.[0], total?.[0]], [shown(v.lines[0]!)[0], shown(v.lines[1]!)[0], shown(v.total!)[0]], 'row header cells are the line labels on screen');
  assert.deepEqual([north?.[0], empty?.[0], total?.[0]], ['North', '(leer)', 'Summe']);

  assert.notEqual(shown(v.lines[0]!)[2], '2026-01-10', 'the screen shows the min in the locale');
  assert.deepEqual(north?.slice(1), [10, { y: 2026, m: 1, d: 10 }, 5, { y: 2026, m: 4, d: 2 }, 15, { y: 2026, m: 1, d: 10 }], 'XLSX value cells: numbers and date cells');
  assert.deepEqual(sheet('csv')[2]?.slice(1), [10, '2026-01-10', 5, '2026-04-02', 15, '2026-01-10'], 'CSV value cells: numbers and ISO dates');
});

interface Task {
  readonly id: number;
  readonly name: string;
  readonly cost: number;
  readonly due: string;
}

test('a style callback writes colors that read back', async () => {
  const tasks: Task[] = [
    { id: 0, name: 'Dig', cost: 1200, due: '2026-03-02T08:00' },
    { id: 1, name: 'Pour', cost: 80, due: '2026-03-09' },
  ];
  const defs: ColumnDef<Task>[] = [
    { id: 'name', header: 'Name', value: (r) => r.name },
    { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost, format: (v) => `$${String(v)}`, aggregate: 'sum' },
    { id: 'due', header: 'Due', type: 'date', value: (r) => r.due },
  ];
  const all = defs.map((d) => resolveColumn(d, 'UTC'));
  const settings: ColumnSetting[] = all.map((c) => ({ id: c.id, width: 140, pin: c.id === 'name' ? 'start' : null, hidden: c.id === 'cost' }));
  const src = { ids: () => tasks.map((t) => t.id), get: (id: string | number) => tasks[Number(id)] as Task };
  const view = {
    name: 'T',
    shown: ['name', 'due'],
    column: (id: string) => {
      const i = all.findIndex((c) => c.id === id);
      return i < 0 ? undefined : ([all[i]!, settings[i]!] as const);
    },
    treeId: 'name',
    derived: deriveRows(src, { aggregates: [{ key: 'cost', fn: 'sum', value: (r: Task) => r.cost }] }),
    get: src.get,
    groupBy: undefined,
    messages: DEFAULT_MESSAGES,
  };
  const late = { fill: '#ffc7ce', color: '#9c0006' } as const;
  const sheet = sheetOf(view, 'xlsx', {
    columns: [{ id: 'cost', header: 'Budget', format: 'thousands' }, { id: 'name', header: 'Task' }, { id: 'due', format: 'date' }],
    style: ({ record, column, value }) => (column === 'cost' && typeof value === 'number' && value > 1000 ? late : column === 'name' && record.id === 1 ? { color: '#006100' } : undefined),
  });
  const day = dateSerial({ y: 2026, m: 3, d: 2 }) as number;
  const expected = [
    [{ value: 'Budget', style: { bold: true } }, { value: 'Task', style: { bold: true } }, { value: 'Due', style: { bold: true } }],
    [{ value: 1200, style: { format: 'thousands', ...late } }, 'Dig', { value: day + 8 / 24, style: { format: 'date' } }],
    [{ value: 80, style: { format: 'thousands' } }, { value: 'Pour', style: { color: '#006100' } }, { value: { y: 2026, m: 3, d: 9 }, style: { format: 'date' } }],
    [{ value: 1280, style: { format: 'thousands', bold: true } }, { value: 'Total', style: { bold: true } }, { value: null, style: { bold: true } }],
  ];
  const cellsOf = (rows: readonly unknown[]) => rows.map((r) => (r as { cells?: unknown }).cells ?? r);
  assert.deepEqual(cellsOf(sheet.rows), expected, 'the hidden cost column comes first with its stored value, and the style lies over the column format');
  assert.deepEqual(sheet.freeze, { rows: 1, cols: 0 }, 'the freeze stops before the first column not pinned left');
  assert.deepEqual(sheet.columns, [{ width: 20 }, { width: 20 }, { width: 20 }]);
  const back = (await readXlsx(await toXlsx({ sheets: [sheet] }))).sheets[0]!;
  const [dig, pour] = expected.slice(1, 3) as unknown[][];
  assert.deepEqual(cellsOf(back.rows).slice(1, 3), [dig, [...pour!.slice(0, 2), { y: 2026, m: 3, d: 9 }]], 'fill, text colour, and format read back; a date cell reads back plain');
  assert.throws(() => sheetOf(view, 'xlsx', { columns: [{ id: 'nope' }] }), /no column "nope"/);
  const grouped = { ...view, derived: deriveRows(src, { groupBy: [{ value: (r: Task) => r.id % 2 }], aggregates: [{ key: 'cost', fn: 'sum', value: (r: Task) => r.cost }] }), picked: (id: string | number) => id === 1 };
  const chosen = sheetOf(grouped, 'csv', { columns: [{ id: 'name' }, { id: 'cost' }], rows: 'selected' });
  assert.deepEqual([sheetValues(chosen.rows), 'level' in chosen.rows[1]! && chosen.rows[1].level], [[['Name', 'Cost'], ['Pour', '$80']], 0], 'the selected record alone: no group row, no level, no summary row');
  const plain = sheetOf(view, 'xlsx');
  assert.deepEqual([sheetValues(plain.rows)[0], plain.freeze], [['Name', 'Due'], { rows: 1, cols: 1 }], 'no options: the visible columns, Name frozen');
});

test('a group row holds its name and each total in its own column, as the summary row does', async () => {
  const tasks: Task[] = [
    { id: 0, name: 'Dig', cost: 1200, due: '2026-03-02' },
    { id: 1, name: 'Pour', cost: 80, due: '2026-03-09' },
    { id: 2, name: 'Paint', cost: 0, due: '2026-04-01' },
  ];
  const defs: ColumnDef<Task>[] = [
    { id: 'name', header: 'Name', value: (r) => r.name, aggregate: 'count' },
    { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost, aggregate: 'sum' },
    { id: 'due', header: 'Due', time: keyField<Task>(['due'], isoDate), aggregate: 'max' },
    { id: 'plain', header: 'Plain', value: (r) => r.id },
  ];
  const all = defs.map((d) => resolveColumn(d, 'UTC'));
  const src = { ids: () => tasks.map((t) => t.id), get: (id: string | number) => tasks[Number(id)] as Task };
  const groupBy = [{ value: (r: Task) => r.due.slice(0, 7) }];
  const view = {
    name: 'T',
    shown: all.map((c) => c.id),
    column: (id: string) => {
      const c = all.find((x) => x.id === id);
      return c && ([c, { id, width: 140, pin: null, hidden: false }] as const);
    },
    treeId: undefined,
    derived: deriveRows(src, { groupBy, aggregates: all.filter((c) => c.agg).map((c) => ({ key: c.id, fn: c.agg!.fn!, value: c.agg!.value })) }),
    get: src.get,
    groupBy,
    messages: DEFAULT_MESSAGES,
  };
  const feet = { ...view, derived: withFooters(view.derived), groupTotals: 'footer' as const };
  assert.deepEqual(sheetValues(sheetOf(feet, 'csv').rows).slice(1, 5), [['2026-03 (2)', null, null, null], ['Dig', 1200, '2026-03-02', 0], ['Pour', 80, '2026-03-09', 1], ['2026-03 total · Name count 2', 1280, '2026-03-09', null]]);
  const groups = (rows: readonly unknown[]) => sheetValues(rows).filter((r) => String(r[0]).startsWith('2026'));
  assert.deepEqual(groups(sheetOf(view, 'csv').rows), [
    ['2026-03 (2) · Name count 2', 1280, '2026-03-09', null],
    ['2026-04 (1) · Name count 1', 0, '2026-04-01', null],
  ], "the first column's own total stays in the name's text; a zero is a zero");
  assert.deepEqual(groups(sheetOf(view, 'csv', { columns: [{ id: 'plain' }, { id: 'cost' }] }).rows), [['2026-03 (2)', 1280], ['2026-04 (1)', 0]], 'the chosen columns, in their order');
  const back = (await readXlsx(await toXlsx({ sheets: [sheetOf(view, 'xlsx')] }))).sheets[0]!;
  assert.deepEqual(groups(back.rows).map((r) => r.slice(1, 3)), [[1280, { y: 2026, m: 3, d: 9 }], [0, { y: 2026, m: 4, d: 1 }]], 'a workbook read back holds numbers and dates');
});

interface Job2 {
  readonly id: number;
  readonly work: number | null;
  readonly spent: number;
}

test('a duration column exports minutes/1440 with the duration format; CSV keeps 1d 4h', async () => {
  const jobs: Job2[] = [
    { id: 0, work: 720, spent: 90 },
    { id: 1, work: null, spent: 1590 },
  ];
  const field = (key: 'work' | 'spent', basis: 'work' | 'elapsed') => ({ basis, read: (r: Job2) => r[key], write: (r: Job2) => r });
  const defs: ColumnDef<Job2>[] = [
    { id: 'work', header: 'Work', duration: field('work', 'work'), workDay: { hoursPerDay: 8, daysPerWeek: 5 }, aggregate: 'sum' },
    { id: 'spent', header: 'Spent', duration: field('spent', 'elapsed'), aggregate: 'count' },
  ];
  const all = defs.map((d) => resolveColumn(d, 'UTC'));
  const src = { ids: () => jobs.map((j) => j.id), get: (id: string | number) => jobs[Number(id)] as Job2 };
  const view = {
    name: 'J',
    shown: ['work', 'spent'],
    column: (id: string) => {
      const c = all.find((x) => x.id === id);
      return c && ([c, { id, width: 140, pin: null, hidden: false }] as const);
    },
    treeId: undefined,
    derived: deriveRows(src, { aggregates: all.map((c) => ({ key: c.id, fn: c.agg!.fn!, value: c.agg!.value })) }),
    get: src.get,
    groupBy: undefined,
    messages: DEFAULT_MESSAGES,
  };
  const body = (format: SheetFormat, options?: Parameters<typeof sheetOf<Job2>>[2]) =>
    sheetOf(view, format, options)
      .rows.slice(1)
      .map((r) => ('cells' in r ? r.cells : r));
  const dur = (minutes: number, bold?: true) => ({ value: minutes / 1440, style: { format: 'duration', ...(bold && { bold }) } });
  // A work day is 8 hours, so 720 work minutes is 1d 4h on screen and 12:00 in Excel.
  assert.deepEqual(body('csv'), [
    ['1d 4h', '1h 30m'],
    [null, '26h 30m'],
    [{ value: '1d 4h', style: { bold: true } }, { value: 2, style: { bold: true } }],
  ], 'a sum shows as the screen does; a count stays a number');
  const xlsx = body('xlsx');
  assert.deepEqual(xlsx, [
    [dur(720), dur(90)],
    [null, dur(1590)],
    [dur(720, true), { value: 2, style: { bold: true } }],
  ], 'record cells and a sum are day fractions; a count stays a number');
  const sheet = sheetOf(view, 'xlsx');
  assert.deepEqual((await readXlsx(await toXlsx({ sheets: [sheet] }))).sheets[0]!.rows.slice(1), xlsx, 'XLSX reads back as written');
  assert.deepEqual(body('xlsx', { columns: [{ id: 'work', format: 'integer' }, { id: 'spent', format: 'duration' }] })[0], [{ value: 720, style: { format: 'integer' } }, dur(90)], 'a chosen number format keeps minutes; a chosen duration format keeps day fractions');
});

interface Plan {
  readonly jan: number | string;
  readonly feb: number;
  readonly mar: number;
  readonly total: number;
}
/** jan to mar and a total pinned at the end, over one record, as the grid shows them. */
function planSheet(spans: Partial<Record<keyof Plan, number>>, columns?: readonly string[], hidden: readonly string[] = []) {
  const ids = ['jan', 'feb', 'mar', 'total'] as const;
  const made = new Map(ids.map((id) => [id as string, [resolveColumn<Plan>({ id, header: id, value: (r) => r[id], ...(spans[id] && { colSpan: () => spans[id]! }) }, 'UTC'), { id, width: 100, pin: id === 'total' ? 'end' : null, hidden: hidden.includes(id) }] as const]));
  const shown = ids.filter((id) => !hidden.includes(id));
  const record: Plan = { jan: 1, feb: 2, mar: 3, total: 999 };
  const layout = { cols: shown.map((id) => made.get(id)![0]), left: 0, right: shown.length - 1, tree: -1 };
  const view = { name: 'T', shown, layout, column: (id: string) => made.get(id), treeId: undefined, derived: deriveRows({ ids: () => [1], get: () => record }, {}), get: () => record, groupBy: undefined, messages: DEFAULT_MESSAGES };
  const sheet = sheetOf(view, 'csv', columns && { columns: columns.map((id) => ({ id })) });
  return [(sheet.rows[1] as { cells: unknown[] }).cells, sheet.merges?.map((m) => [m.col, m.cols])];
}

test('a wide cell of the sheet covers what it covers on screen, and a value seen there is never left out', () => {
  assert.deepEqual(planSheet({ mar: 3 }), [[1, 2, 3, 999], undefined], 'it ends where its side does');
  assert.deepEqual(planSheet({ jan: 9 }), [[1, null, null, 999], [[0, 3]]]);
  assert.deepEqual(planSheet({ jan: 3 }, ['jan', 'total']), [[1, 999], undefined], 'the column beside it in the sheet alone');
  assert.deepEqual(planSheet({ jan: 3 }, ['jan', 'mar', 'total']), [[1, null, 999], [[0, 2]]]);
  assert.deepEqual(planSheet({ jan: 3 }, ['mar', 'jan']), [[null, 1], undefined], 'the covered column first');
  assert.deepEqual(planSheet({ jan: 3 }, ['feb', 'total']), [[2, 999], undefined], 'the cell over it is not in the sheet');
  assert.deepEqual(planSheet({ jan: 2 }, ['jan', 'feb', 'mar'], ['feb']), [[1, 2, null], undefined], 'a hidden column has its own cell');
});
