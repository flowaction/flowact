// loadAllRows: every row of a range grid's query, page after page, past the store. What the provider is asked, the order
// of the rows, progress, a stop, a failure, the limit, rows that change meanwhile, groups and trees, and the sheet made of them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore, type Id, type RangeProvider, type RowGroup, type RowPage, type RowRequest, type ServerQuery } from '@flowact/data';
import { loadAllRows, RowLimitError, type LoadAllRowsOptions } from '../src/all-rows.ts';
import { resolveColumn, type ColumnDef } from '../src/columns.ts';
import type { Grid } from '../src/grid.ts';
import { DEFAULT_MESSAGES } from '../src/messages.ts';
import { gridSheet, type SheetView } from '../src/sheet.ts';
import { STATE, type GridState } from '../src/state.ts';

interface Job {
  readonly id: number;
  readonly team: string;
  readonly cost: number;
}
const jobs = (n: number): Job[] => Array.from({ length: n }, (_, id) => ({ id, team: id % 3 ? 'B' : 'A', cost: id }));
const defs: ColumnDef<Job>[] = [
  { id: 'id', header: 'Id', type: 'number', value: (r) => r.id },
  { id: 'team', header: 'Team', type: 'set', value: (r) => r.team, options: ['A', 'B'] },
  { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost, aggregate: 'sum' },
];
const cols = defs.map((d) => resolveColumn(d, 'UTC'));
const QUERY: ServerQuery = { sort: [{ col: 'id', dir: 'asc' }], filters: {}, zone: 'UTC' };

/** What `createGrid` registers for a grid in range mode, without its DOM. */
function gridOver(loadRows: (request: RowRequest) => Promise<RowPage<Job>>, query = QUERY, view: Partial<SheetView<Job>> = {}) {
  const asked: RowRequest[] = [];
  const store = createStore<Job>({ getId: (r) => r.id });
  const provider: RangeProvider<Job> = { save: async () => ({}), loadRows: async (request) => (asked.push(request), loadRows(request)) };
  const connection = connect(store, provider, { getId: (r) => r.id });
  const grid = {} as Grid<Job>;
  const now: SheetView<Job> = {
    name: 'Jobs', shown: cols.map((c) => c.id), treeId: undefined, derived: { rows: [], count: 0, totals: {}, indexOf: () => -1 }, get: () => assert.fail('the store is not read'), groupBy: undefined, messages: DEFAULT_MESSAGES,
    column: (id) => { const c = cols.find((x) => x.id === id); return c && [c, { id, width: 70, pin: null, hidden: false }]; },
    ...view,
  };
  const state: unknown[] = [];
  state[12] = 'en-US';
  state[17] = (_: string, all?: boolean) => (all ? now : assert.fail('range mode'));
  state[19] = { connection, query };
  STATE.set(grid, () => state as unknown as GridState<unknown>);
  return { grid, asked, store, connection };
}
const page = (all: readonly Job[], most = Infinity, extra: Partial<RowPage<Job>> = {}) => async ({ start, count }: RowRequest): Promise<RowPage<Job>> => {
  const records = all.slice(start, start + Math.min(count, most));
  return { records, end: start + records.length >= all.length, ...extra };
};
const ids = (rows: { readonly records: ReadonlyMap<Id, Job> }) => [...rows.records.keys()];

test('reads the grid\'s query to its end in order, and the store stays empty', async () => {
  const all = jobs(250);
  const seen: unknown[] = [];
  const { grid, asked, store } = gridOver(page(all, Infinity, { total: 250, totals: { cost: 7 } }));
  const rows = await loadAllRows(grid, { onProgress: (p) => seen.push(p) });
  assert.deepEqual(ids(rows), all.map((r) => r.id));
  assert.deepEqual(asked.map(({ start, count, query, parent }) => [start, count, query, parent]), [[0, 100, QUERY, undefined], [100, 100, QUERY, undefined], [200, 100, QUERY, undefined]]);
  assert.deepEqual(seen, [100, 200, 250].map((loaded) => ({ loaded, total: 250 })));
  assert.deepEqual([rows.changed, rows.totals, store.ids().length], [false, { cost: 7 }, 0]);
});

test('short pages go on with their cursor, and pageSize asks for more at a time', async () => {
  const all = jobs(90);
  const { grid, asked } = gridOver(async (r) => ({ ...(await page(all, 40)(r)), cursor: `after ${Math.min(90, r.start + 40)}` }));
  assert.deepEqual(ids(await loadAllRows(grid, { pageSize: 50 })), all.map((r) => r.id));
  assert.deepEqual(asked.map((r) => [r.start, r.count, r.cursor]), [[0, 50, undefined], [40, 10, 'after 40'], [50, 50, 'after 80']]);
});

test('a stop rejects at once with the reason, aborts the request, and asks for nothing more', async () => {
  const stop = new AbortController();
  const { grid, asked } = gridOver(async (r) => (r.start ? new Promise(() => {}) : page(jobs(300))(r)));
  const reading = loadAllRows(grid, { signal: stop.signal });
  while (asked.length < 2) await new Promise((done) => setTimeout(done, 1));
  stop.abort();
  await assert.rejects(reading, { name: 'AbortError' });
  assert.equal(asked[1]!.signal.aborted, true);
  await assert.rejects(loadAllRows(grid, { signal: stop.signal }), { name: 'AbortError' });
  assert.equal(asked.length, 2);
});

test('a page that fails rejects with the server\'s error, not with the rows so far', async () => {
  const down = new Error('down');
  const { grid, connection } = gridOver(async (r) => { if (r.start === 100) throw down; return page(jobs(300))(r); });
  await assert.rejects(loadAllRows(grid), (e) => e === down);
  connection.dispose();
  await assert.rejects(loadAllRows(grid), /disposed/);
});

test('more records than max reject: after one page with a total, and once passed without one', async () => {
  const run = async (options: LoadAllRowsOptions, extra = {}) => {
    const { grid, asked } = gridOver(page(jobs(300), Infinity, extra));
    const error = await loadAllRows(grid, options).then(() => null, (e: unknown) => e as RowLimitError);
    return [error instanceof RowLimitError && [error.max, error.total], asked.length];
  };
  assert.deepEqual(await run({ max: 150 }, { total: 300 }), [[150, 300], 1]);
  assert.deepEqual(await run({ max: 150 }), [[150, undefined], 2]);
  assert.deepEqual(await run({ max: 300 }, { total: 300 }), [false, 3]);
});

test('rows that change while they are read are told of', async () => {
  const before = jobs(200);
  const shifted = [{ id: 999, team: 'A', cost: 0 }, ...before];
  const added = await loadAllRows(gridOver((r) => page(r.start ? shifted : before)(r)).grid);
  assert.deepEqual([added.changed, ids(added).length, new Set(ids(added)).size], [true, 200, 200], 'the record the new one pushed on comes once');
  const removed = await loadAllRows(gridOver((r) => page(r.start ? before.slice(1) : before, Infinity, { total: r.start ? 199 : 200 })(r)).grid);
  assert.equal(removed.changed, true);
});

const groupedServer = async ({ parent, start, count, query }: RowRequest): Promise<RowPage<Job>> => {
  const all = jobs(250);
  if (query.group && parent!.length < query.group.length) return { records: [], groups: (['A', 'B'] as const).slice(start, start + count).map((value): RowGroup => ({ value, count: all.filter((r) => r.team === value).length, aggregates: { cost: value === 'A' ? 1 : 2 } })), end: true, totals: { cost: 3 } };
  return page(all.filter((r) => r.team === parent![0]))({ start, count } as RowRequest);
};

test('a grouped query is read group by group, and the sheet has the groups, the totals and the looks asked for', async () => {
  const query: ServerQuery = { ...QUERY, group: [{ col: 'team' }] };
  const seen: unknown[] = [];
  const view = { groupBy: [{ value: (r: Job) => r.team, label: (v: unknown) => `Team ${String(v)}` }] };
  const { grid, asked } = gridOver(groupedServer, query, view);
  const rows = await loadAllRows(grid, { onProgress: (p) => seen.push(p) });
  assert.deepEqual(asked.map((r) => [r.parent, r.start]), [[[], 0], [['A'], 0], [['B'], 0], [['B'], 100]]);
  assert.deepEqual(seen, [{ loaded: 0, total: 250 }, { loaded: 84, total: 250 }, { loaded: 184, total: 250 }, { loaded: 250, total: 250 }]);
  assert.equal(rows.changed, false);
  const sheet = gridSheet(grid, { rows, autoFilter: true, lists: true, currency: { cost: 'USD' } });
  const line = (i: number) => { const r = sheet.rows[i]!; return 'cells' in r ? [r.level, r.cells] : r; };
  const usd = { formatCode: '"$"#,##0.00' };
  assert.equal(sheet.rows.length, 1 + 2 + 250 + 1);
  assert.deepEqual(line(1), [0, [{ value: 'Team A (84)', style: { bold: true } }, null, { value: 1, style: { ...usd, bold: true } }]]);
  assert.deepEqual(line(2), [1, [0, 'A', { value: 0, style: usd }]]);
  assert.deepEqual(line(253), [...[null, null].map((value) => ({ value, style: { bold: true } })), { value: 3, style: { ...usd, bold: true } }]);
  assert.deepEqual(sheet.autoFilter, { row: 0, col: 0, rows: 253, cols: 3 });
  assert.deepEqual(sheet.validations, [{ row: 1, col: 1, rows: 252, cols: 1, list: ['A', 'B'] }]);
  const csv = gridSheet(grid, { format: 'csv', rows, autoFilter: true, lists: true, currency: { cost: 'USD' } });
  assert.deepEqual([csv.autoFilter, csv.validations, (csv.rows[2] as { cells: unknown }).cells], [undefined, undefined, [0, 'A', 0]]);

  const feet = await loadAllRows(gridOver(groupedServer, query, { ...view, groupTotals: 'footer' }).grid);
  assert.deepEqual(feet.rows.flatMap((r, i) => (r.kind === 'group' ? [[i, r.value, r.footer ?? false]] : [])), [[0, 'A', false], [85, 'A', true], [86, 'B', false], [253, 'B', true]]);
});

test('without the server\'s totals the sheet has no summary row', async () => {
  const { grid } = gridOver(page(jobs(3)));
  assert.equal(gridSheet(grid, { rows: await loadAllRows(grid) }).rows.length, 4);
});

test('a tree is read branch by branch, and one that never ends is refused', async () => {
  const query: ServerQuery = { ...QUERY, tree: true };
  const job = (id: number): Job => ({ id, team: 'A', cost: 0 });
  const kids: Record<string, readonly (readonly [number, number])[]> = { '[]': [[1, 2], [4, 0]], '[1]': [[2, 0], [3, 1]], '[1,3]': [[5, 0]] };
  const answer = (from: typeof kids) => async ({ parent }: RowRequest): Promise<RowPage<Job>> => ({ records: from[JSON.stringify(parent)]!.map(([id]) => job(id)), children: from[JSON.stringify(parent)]!.map(([, n]) => n), end: true });
  const { rows } = await loadAllRows(gridOver(answer(kids), query).grid);
  assert.deepEqual(rows.map((r) => r.kind === 'record' && [r.id, r.level]), [[1, 0], [2, 1], [3, 1], [5, 2], [4, 0]]);
  await assert.rejects(loadAllRows(gridOver(answer({ '[]': [[1, 1]], '[1]': [[1, 1]] }), query).grid), /below itself/);
});

test('a server that answers nothing, or records for groups, is an error and not an end', async () => {
  await assert.rejects(loadAllRows(gridOver(async () => ({ records: [], end: false })).grid), /no rows before the end/);
  await assert.rejects(loadAllRows(gridOver(async () => ({ records: [], end: true }), { ...QUERY, group: [{ col: 'team' }] }).grid), /no groups/);
  await assert.rejects(loadAllRows({} as Grid<Job>), /that createGrid made/);
});
