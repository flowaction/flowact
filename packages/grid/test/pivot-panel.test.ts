// The pivot panel's move rule: what one drag or settings action does to the
// `pivot` option. Fields to an area adds, between Rows and Columns moves the level, to Fields removes, and a field
// sits once across Rows and Columns. Expected pivots are written by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isoDate, keyField } from '@flowact/time';
import type { ColumnDef } from '../src/columns.ts';
import type { GridPivot } from '../src/pivot.ts';
import { movePivot } from '../src/pivot-panel.ts';

interface Task {
  readonly owner: string;
  readonly due: string | null;
  readonly cost: number;
}

const defs: ColumnDef<Task>[] = [
  { id: 'owner', header: 'Owner', value: (r) => r.owner },
  { id: 'due', header: 'Due', time: keyField('due', isoDate) },
  { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost },
  { id: 'spent', header: 'Spent', duration: { basis: 'elapsed', read: (r) => r.cost, write: (r) => r } },
];
const BASE: GridPivot = { rows: ['owner'], columns: [{ column: 'due', unit: 'quarter', weekStart: 0 }], values: [{ column: 'cost', fn: 'sum' }] };
const FIELD = { owner: 0, due: 1, cost: 2, spent: 3 } as const;
const fields = (id: keyof typeof FIELD) => ({ zone: 'fields', index: FIELD[id] }) as const;

test('a field added to Rows or Columns lands before the index: a date column as a month level, another column by value', () => {
  const empty: GridPivot = { rows: [], columns: [] };
  assert.deepEqual(movePivot(empty, defs, fields('due'), 'rows', 0), { pivot: { rows: [{ column: 'due', unit: 'month' }], columns: [], values: [] }, index: 0 });
  assert.deepEqual(movePivot(BASE, defs, fields('cost'), 'columns', 0), {
    pivot: { rows: ['owner'], columns: ['cost', { column: 'due', unit: 'quarter', weekStart: 0 }], values: [{ column: 'cost', fn: 'sum' }] },
    index: 0,
  });
  assert.equal(movePivot(BASE, defs, fields('cost'), 'rows', 99)?.index, 1, 'an index past the end is the end');
});

test('a value keeps what it is a share of when it moves, and its field can be added again plain', () => {
  const share = { column: 'cost', fn: 'sum', show: 'percent-of-row' } as const;
  const pivot: GridPivot = { rows: [], columns: [], values: [share, { column: 'owner', fn: 'count' }] };
  assert.deepEqual(movePivot(pivot, defs, { zone: 'values', index: 0 }, 'values', 2)?.pivot.values, [{ column: 'owner', fn: 'count' }, share]);
  assert.deepEqual(movePivot(pivot, defs, fields('cost'), 'values', 0)?.pivot.values?.[0], { column: 'cost', fn: 'sum' });
});

test('a field sits once across Rows and Columns: adding it again to either is refused', () => {
  assert.equal(movePivot(BASE, defs, fields('owner'), 'rows', 0), null);
  assert.equal(movePivot(BASE, defs, fields('owner'), 'columns', 0), null);
  assert.equal(movePivot(BASE, defs, fields('due'), 'rows', 1), null);
  assert.equal(movePivot(BASE, defs, { zone: 'values', index: 0 }, 'rows', 0)?.pivot.rows.length, 2, 'Cost is on no axis, so its value may move to Rows');
});

test('Values takes the first aggregate of the column type not yet there, and refuses once all are', () => {
  const add = (p: GridPivot, id: keyof typeof FIELD) => movePivot(p, defs, fields(id), 'values', 99)?.pivot ?? null;
  assert.deepEqual(add(BASE, 'cost')?.values, [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'avg' }]);
  assert.deepEqual(add(BASE, 'due')?.values?.at(-1), { column: 'due', fn: 'count' });
  assert.deepEqual(add(BASE, 'owner')?.values?.at(-1), { column: 'owner', fn: 'count' });
  assert.deepEqual(add({ rows: [], columns: [] }, 'spent')?.values, [{ column: 'spent', fn: 'sum' }], 'a duration column is a number column');
  let p: GridPivot | null = { rows: [], columns: [] };
  for (const fn of ['count', 'countUnique']) {
    p = add(p, 'owner');
    assert.equal(p?.values?.at(-1)?.fn, fn);
  }
  assert.equal(add(p!, 'owner'), null, 'count and countUnique are all a text column takes');
});

test('a level moved between Rows and Columns keeps its unit and week start; a value moved to an axis becomes its level', () => {
  assert.deepEqual(movePivot(BASE, defs, { zone: 'columns', index: 0 }, 'rows', 0), {
    pivot: { rows: [{ column: 'due', unit: 'quarter', weekStart: 0 }, 'owner'], columns: [], values: [{ column: 'cost', fn: 'sum' }] },
    index: 0,
  });
  assert.deepEqual(movePivot(BASE, defs, { zone: 'values', index: 0 }, 'columns', 1)?.pivot, {
    rows: ['owner'],
    columns: [{ column: 'due', unit: 'quarter', weekStart: 0 }, 'cost'],
    values: [],
  });
  assert.deepEqual(movePivot(BASE, defs, { zone: 'rows', index: 0 }, 'values', 0)?.pivot.values, [{ column: 'owner', fn: 'count' }, { column: 'cost', fn: 'sum' }]);
});

test('within an area the index counts the items as shown, before the move; a move onto its own place changes nothing', () => {
  const three: GridPivot = { rows: ['owner', 'cost', { column: 'due', unit: 'year' }], columns: [] };
  const rowsAfter = (from: number, at: number) => movePivot(three, defs, { zone: 'rows', index: from }, 'rows', at);
  assert.deepEqual(rowsAfter(0, 3)?.pivot.rows, ['cost', { column: 'due', unit: 'year' }, 'owner']);
  assert.equal(rowsAfter(0, 3)?.index, 2);
  assert.deepEqual(rowsAfter(2, 0)?.pivot.rows, [{ column: 'due', unit: 'year' }, 'owner', 'cost']);
  assert.equal(rowsAfter(1, 1), null);
  assert.equal(rowsAfter(1, 2), null, 'before the next item is its own place');
});

test('to Fields removes the item; Fields to Fields changes nothing', () => {
  assert.deepEqual(movePivot(BASE, defs, { zone: 'rows', index: 0 }, 'fields', 0)?.pivot.rows, []);
  assert.deepEqual(movePivot(BASE, defs, { zone: 'values', index: 0 }, 'fields', 0)?.pivot.values, []);
  assert.equal(movePivot(BASE, defs, fields('owner'), 'fields', 3), null);
  assert.equal(movePivot(BASE, defs, { zone: 'rows', index: 5 }, 'columns', 0), null, 'no item at the index');
});

test('a value reordered in Values keeps its aggregate; a move into a full Values or onto an axis the field is on is refused', () => {
  const two: GridPivot = { rows: ['owner'], columns: [], values: [{ column: 'cost', fn: 'sum' }, { column: 'owner', fn: 'countUnique' }] };
  assert.deepEqual(movePivot(two, defs, { zone: 'values', index: 0 }, 'values', 2)?.pivot.values, [{ column: 'owner', fn: 'countUnique' }, { column: 'cost', fn: 'sum' }]);
  const full: GridPivot = { rows: ['owner'], columns: [], values: [{ column: 'owner', fn: 'count' }, { column: 'owner', fn: 'countUnique' }] };
  assert.equal(movePivot(full, defs, { zone: 'rows', index: 0 }, 'values', 0), null, 'Owner already has both aggregates a text column takes');
  assert.equal(movePivot(two, defs, { zone: 'values', index: 1 }, 'columns', 0), null, 'Owner is on Rows');
  assert.equal(movePivot(two, defs, { zone: 'rows', index: -1 }, 'columns', 0), null, 'no item at a negative index');
});

test('the input pivot is not changed', () => {
  const before = JSON.stringify(BASE);
  movePivot(BASE, defs, { zone: 'columns', index: 0 }, 'rows', 0);
  movePivot(BASE, defs, fields('cost'), 'values', 0);
  assert.equal(JSON.stringify(BASE), before);
});

test('a column takes its own function among the values only when that is offered', () => {
  const own = defs.map((d) => (d.id === 'owner' ? { ...d, aggregate: () => 1 } : d));
  const full: GridPivot = { rows: [], columns: [], values: [{ column: 'owner', fn: 'count' }, { column: 'owner', fn: 'countUnique' }] };
  assert.equal(movePivot(full, own, fields('owner'), 'values', 99), null);
  assert.deepEqual(movePivot(full, own, fields('owner'), 'values', 99, true)?.pivot.values?.at(-1), { column: 'owner', fn: 'own' });
});
