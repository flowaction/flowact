// The parts of `gridPivotWith`: levels that show their largest or smallest members, and column groups that fold.
// Names, totals, sort and the conditions behind a cell, what a server is asked and refused for, and untrusted states.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveRows, deriveTopPivot, type PivotResult, type SortItem } from '@flowact/data';
import { isoDate, keyField } from '@flowact/time';
import { queryOf, type ColumnDef, type ColumnState } from '../src/columns.ts';
import { DEFAULT_MESSAGES } from '../src/messages.ts';
import { gridPivotFolds } from '../src/parts/pivot-folds.ts';
import { gridPivotTop } from '../src/parts/pivot-top.ts';
import { gridPivot, gridPivotWith, type GridPivot, type pivotPlan, type PivotView } from '../src/pivot.ts';

interface Task {
  readonly id: string;
  readonly owner: string | null;
  readonly team: string;
  readonly due: string | null;
  readonly cost: number | null;
}
const defs: ColumnDef<Task>[] = [
  { id: 'owner', header: 'Owner', value: (r) => r.owner },
  { id: 'team', header: 'Team', value: (r) => r.team },
  { id: 'due', header: 'Due', time: keyField('due', isoDate) },
  { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost },
];
const context = { zone: 'UTC', msgs: DEFAULT_MESSAGES, text: { locale: 'en-US' }, loc: undefined };
const engine = gridPivotWith(gridPivotTop, gridPivotFolds) as unknown as typeof pivotPlan;
const planOf = (pivot: GridPivot, by = engine) => by(pivot, defs, context);
const viewOf = (pivot: GridPivot, records: readonly Task[]): PivotView => {
  const v = planOf(pivot).view(records, {});
  assert.notEqual(v, 'too-large');
  return v as PivotView;
};
let n = 0;
const task = (owner: string | null, team: string, due: string | null, cost: number | null): Task => ({ id: `t${n++}`, owner, team, due, cost });
const TASKS = [task('Ann', 'x', '2026-01-10', 10), task('Ann', 'y', '2026-03-05', 5), task('Bob', 'x', '2026-01-20', 7), task('Cy', 'x', null, 1), task('Dee', 'y', '2027-02-01', 2), task('others', 'y', '2027-02-02', 1)];
const SUM = [{ column: 'cost', fn: 'sum' }] as const;
const bands = (v: PivotView): string[][] => v.bands.map((row) => row.map((b) => `${b.from}-${b.to} ${b.label}`));
const named = (v: PivotView): string[] => [...v.lines, ...(v.total ? [v.total] : [])].map((l) => `${l.label} ${v.columns.at(-1)!.value(l)}`);
const order = (v: PivotView, sort: SortItem[]): string[] => {
  const byId = new Map(v.lines.map((l) => [l.id, l]));
  return deriveRows({ ids: () => [...byId.keys()], get: (id) => byId.get(id as string) }, { ...queryOf(v.columns, { columns: [], sort, filters: {} }, {}, 'UTC'), parent: (l) => l.parent }).rows.map((r) => byId.get((r as { id: string }).id)!.label);
};

test('the header says what shows, and the total whether it counts the rest', () => {
  const keep = (others?: 'group' | 'hide' | 'drop') => viewOf({ rows: [{ column: 'owner', keep: { count: 2, ...(others && { others }) } }], columns: [], values: SUM }, TASKS);
  assert.equal(keep().columns[0]!.header, 'Owner (2 largest by Cost sum)');
  assert.deepEqual(named(keep()), ['Ann 15', 'Bob 7', 'Others 4', 'Total 26']);
  assert.deepEqual(named(keep('hide')), ['Ann 15', 'Bob 7', 'Total (others included) 26']);
  assert.deepEqual(named(keep('drop')), ['Ann 15', 'Bob 7', 'Total (others left out) 22']);
  const counts = viewOf({ rows: [{ column: 'owner', keep: { count: 1, pick: 'smallest' } }], columns: [] }, TASKS);
  assert.equal(counts.columns[0]!.header, 'Owner (1 smallest by count)');
  const columns = viewOf({ rows: [], columns: [{ column: 'owner', keep: { count: 1, others: 'hide' } }, { column: 'team', keep: { count: 1, others: 'drop' } }], values: SUM }, TASKS);
  assert.deepEqual(bands(columns), [
    ['0-1 Owner (1 largest by Cost sum)', '1-3 Ann', '3-4 Total (some others left out)'],
    ['0-1 Team (1 largest by Cost sum)', '1-2 x', '2-3 Total (others left out)'],
  ]);
});

test('the others stand last in any sort, and a member with their name is another line', () => {
  const v = viewOf({ rows: [{ column: 'owner', keep: { count: 4, pick: 'smallest' } }], columns: [], values: SUM }, TASKS);
  assert.deepEqual(v.lines.map((l) => l.id), ['["Bob"]', '["Cy"]', '["Dee"]', '["others"]', '[["others"]]']);
  const col = v.columns[1]!.id;
  for (const sort of [[{ col, dir: 'desc' }], [{ col, dir: 'asc' }], [{ col: 'fs-pivot-rows', dir: 'desc' }]] as SortItem[][]) assert.equal(order(v, sort).at(-1), 'Others');
});

test('a value by its index, and a share ranks by what it is made of', () => {
  const two: GridPivot = { rows: [{ column: 'owner', keep: { count: 1, by: 1 } }], columns: [], values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'max', show: 'percent-of-total' }] };
  assert.deepEqual([viewOf(two, TASKS).columns[0]!.header, viewOf(two, TASKS).lines[0]!.label], ['Owner (1 largest by Cost max)', 'Ann']);
});

test('a keep without the part, or by no value, throws', () => {
  const pivot = (keep: object): GridPivot => ({ rows: [{ column: 'owner', keep: keep as never }], columns: [], values: SUM });
  assert.throws(() => planOf(pivot({ count: 2 }), gridPivot as unknown as typeof pivotPlan), /gridPivotTop/);
  for (const keep of [{ count: 2, by: 1 }, { count: 2, by: -1 }, { count: 2, by: '0x' }, { count: 0 }, { count: 2, others: 'x' }]) assert.throws(() => planOf(pivot(keep)).view([], {}), RangeError, JSON.stringify(keep));
  assert.equal(planOf({ rows: [{ column: 'owner' }], columns: [] }, gridPivot as unknown as typeof pivotPlan).kept, false, 'an object without a keep is the column');
});

test('the conditions behind every cell of random pivots pick the records the cell counts', () => {
  let seed = 11;
  const rand = (k: number): number => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) % k;
  const pick = <T>(list: readonly T[]): T => list[rand(list.length)]!;
  let cells = 0;
  let refused = 0;
  for (let round = 0; round < 200; round++) {
    const records = Array.from({ length: 1 + rand(40) }, () => task(pick(['Ann', 'Bob', 'Cy', 'others', null]), pick(['x', 'y', 'z']), pick([null, '2026-01-31', '2026-02-01', '2027-05-15']), pick([null, 0, 1, 2])));
    const keep = () => (rand(4) ? { keep: { count: 1 + rand(3), pick: pick(['largest', 'smallest'] as const), others: pick(['group', 'hide', 'drop'] as const) } } : {});
    const axes = [{ column: 'owner', ...keep() }, { column: 'team', ...keep() }, { column: 'due', unit: 'month' as const, ...keep() }].sort(() => rand(3) - 1);
    const cut = rand(4);
    const view = viewOf({ rows: axes.slice(0, cut), columns: axes.slice(cut), values: SUM }, records);
    for (const l of [...view.lines, ...(view.total ? [view.total] : [])])
      for (const c of view.columns) {
        const cell = view.behind(l.id, c.id);
        if (!cell) {
          refused++;
          continue;
        }
        const pass = queryOf(defs, { columns: [], sort: [], filters: {}, where: { kind: 'and', nodes: cell.nodes } }, {}, 'UTC').filter!;
        assert.equal(records.filter(pass).length, cell.count, JSON.stringify([axes, cut, l.id, c.id]));
        cells++;
      }
  }
  assert.ok(cells > 5 * refused && cells > 3000, `${cells} cells, ${refused} refused`);
});

const KEPT: GridPivot = { rows: [{ column: 'owner', keep: { count: 2, others: 'hide' } }], columns: [{ column: 'due', unit: 'year', keep: { count: 1 } }], values: SUM };
const answer = (): PivotResult =>
  deriveTopPivot(TASKS, {
    rows: [{ kind: 'value', value: (r) => r.owner, keep: { count: 2, by: '0', others: 'hide' } }],
    columns: [{ kind: 'value', value: (r) => r.team, keep: { count: 1 } }],
    values: [{ key: '0', fn: 'sum', value: (r) => r.cost }],
  });

test('a server is asked for the members a level keeps, and its answer may have no more', () => {
  const request = planOf(KEPT).request({}) as Exclude<ReturnType<ReturnType<typeof planOf>['request']>, 'too-large'>;
  assert.deepEqual(request.rows, [{ kind: 'value', field: 'owner', keep: { count: 2, pick: 'largest', by: '0', others: 'hide' } }]);
  assert.deepEqual(request.columns, [{ kind: 'date', field: 'due', by: { unit: 'year' }, keep: { count: 1, pick: 'largest', by: '0' } }]);
  assert.equal(JSON.stringify(request), JSON.stringify(JSON.parse(JSON.stringify(request))));
  const plan = planOf({ ...KEPT, columns: [{ column: 'team', keep: { count: 1 } }] });
  const view = plan.show(answer()) as PivotView;
  assert.deepEqual(named(view), ['Ann 15', 'Bob 7', 'Total (others included) 26']);
  const broken = (change: (r: PivotResult) => object, check: number): void => assert.throws(() => plan.show({ ...answer(), ...change(answer()) } as PivotResult), { name: 'TypeError', message: new RegExp(`check ${check} `) });
  broken((r) => ({ rows: [...r.rows, [{ kind: 'value', value: 'Cy' }]], cells: [...r.cells, r.cells[0]!] }), 8);
  broken((r) => ({ rows: [...r.rows, [{ kind: 'others' }]], cells: [...r.cells, r.cells[0]!] }), 6);
});

const YEARS: GridPivot = { rows: ['owner'], columns: [{ column: 'due', unit: 'year' }, { column: 'due', unit: 'month' }], values: SUM };
const empty: ColumnState = { columns: [], sort: [], filters: {} };
const lay = (v: PivotView, state: ColumnState): { readonly ids: readonly string[]; readonly bands: string[][] } => {
  const ids = v.shown(state).filter((c) => !c.hidden).map((c) => c.id);
  return { ids, bands: v.place((id) => ids.indexOf(id), 1, ids.length).map((row) => row.map((b) => `${b.from}-${b.to} ${b.label}`)) };
};

test('a folded column group shows the column of its total, and the state calls no column hidden', () => {
  const v = viewOf(YEARS, TASKS);
  const id = v.bands[0]!.find((b) => b.label === '2026')!.id!;
  assert.equal(id, `[${Date.UTC(2026, 0, 1)}]`);
  const open = lay(v, v.settle(empty));
  assert.deepEqual(open.bands, [['0-1 Due', '1-4 2026', '4-6 2027', '6-8 (empty)', '8-9 Total'], ['0-1 Due', '1-2 Jan 2026', '2-3 Mar 2026', '3-4 Total', '4-5 Feb 2027', '5-6 Total', '6-7 (empty)', '7-8 Total']]);
  const state = v.settle({ ...empty, collapsedColumns: [id] });
  assert.ok(state.columns.every((c) => !c.hidden));
  assert.deepEqual(state.collapsedColumns, [id]);
  assert.deepEqual(lay(v, state).bands, [['0-1 Due', '1-2 2026', '2-4 2027', '4-6 (empty)', '6-7 Total'], ['0-1 Due', '1-2 Total', '2-3 Feb 2027', '3-4 Total', '4-5 (empty)', '5-6 Total']]);
  assert.deepEqual(v.settle(state), state, 'settled once');
});

test('a fold of a line that is not here now stays, and anything else in a saved state goes', () => {
  const v = viewOf(YEARS, TASKS);
  const given = ['["gone"]', '["gone"]', 5, null, '[', '[]', '{}', 'x'] as never;
  assert.deepEqual(v.settle({ ...empty, collapsedColumns: given }).collapsedColumns, ['["gone"]']);
  assert.equal('collapsedColumns' in v.settle({ ...empty, collapsedColumns: 'x' as never }), false);
  const without = planOf(YEARS, gridPivot as unknown as typeof pivotPlan).view(TASKS, {}) as PivotView;
  assert.equal('collapsedColumns' in without.settle({ ...empty, collapsedColumns: ['["gone"]'] }), false, 'without the part the state has no folds');
});
