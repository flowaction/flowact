// A column whose record holds several values (labels, assignees). The set filter, the text filter, the search and a
// filter tree match the record when one of its values matches; a record with no value at all is blank. Sorting, copy
// and the cell's text stay with `value`, so only the filtering side reads `values`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveRows, type FilterNode, type Scalar } from '@flowact/data';
import { cellText, createFinder, normalizeState, queryOf, resolveColumn, searchWords, setFilter, type Column, type ColumnDef, type ColumnState } from '../src/columns.ts';

interface Item {
  readonly id: number;
  readonly labels: readonly string[];
}

/** The design's case: two labels in one field, one of them alone, a label the first one is a prefix of, and none. */
const items: Item[] = [
  { id: 0, labels: ['API', 'UI'] },
  { id: 1, labels: ['UI'] },
  { id: 2, labels: ['API v2'] },
  { id: 3, labels: [] },
];

const defs: ColumnDef<Item>[] = [{ id: 'labels', header: 'Labels', type: 'set', value: (r) => r.labels.join(', '), values: (r) => r.labels }];
const source = { ids: () => items.map((r) => r.id), get: (id: Scalar) => items[Number(id)] };
const base = (): ColumnState => normalizeState(defs);
const shown = (state: ColumnState): number[] => deriveRows(source, queryOf(defs, state, {})).rows.flatMap((r) => (r.kind === 'record' ? [Number(r.id)] : []));
const withWhere = (where: FilterNode): ColumnState => ({ ...base(), where });

test('the set filter matches one of the values, and two chosen values are a union', () => {
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'set', values: ['API'] })), [0], 'API finds the record labelled API and UI, and not API v2');
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'set', values: ['API', 'UI'] })), [0, 1]);
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'set', values: ['API v2'] })), [2]);
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'set', values: [] })), [], 'no value chosen keeps no record, as a one-value column does');
});

test('the text filter reads each value, so equals finds a record whose field holds more than it', () => {
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'text', op: 'equals', value: 'api' })), [0]);
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'text', op: 'startsWith', value: 'UI' })), [0, 1], 'UI starts a value of the first record although the cell starts with API');
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'text', op: 'contains', value: 'API' })), [0, 2], 'contains still contains: API v2 holds API');
});

test('a negated text operator keeps the records none of whose values match', () => {
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'text', op: 'notEquals', value: 'api' })), [1, 2, 3]);
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'text', op: 'notContains', value: 'UI' })), [2, 3]);
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'text', op: 'endsWith', value: 'v2' })), [2]);
});

test('a record with no value is blank, and one with a value is not', () => {
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'blank', blank: true })), [3]);
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'blank', blank: false })), [0, 1, 2]);
  const empty: ColumnDef<Item>[] = [{ id: 'labels', header: 'Labels', value: () => '', values: (r) => (r.id === 1 ? [''] : r.labels) }];
  const rows = deriveRows(source, queryOf(empty, setFilter(normalizeState(empty), 'labels', { kind: 'blank', blank: true }), {})).rows;
  assert.deepEqual(rows.flatMap((r) => (r.kind === 'record' ? [Number(r.id)] : [])), [1, 3], 'a single empty value is as blank as no value');
});

test('a record with no value is one empty value the set filter can ask for', () => {
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'set', values: [null] })), [3], 'the empty entry keeps the record with no label');
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'set', values: ['API', null] })), [0, 3], 'unticking a value does not take the unlabelled record away with it');
  assert.deepEqual(shown(setFilter(base(), 'labels', { kind: 'set', values: ['API'] })), [0], 'and the empty entry is not in every set');
});

test('a filter tree reads the values too, and `not` is the exact complement', () => {
  const api: FilterNode = { kind: 'condition', key: 'labels', filter: { kind: 'set', values: ['API'] } };
  assert.deepEqual(shown(withWhere(api)), [0]);
  assert.deepEqual(shown(withWhere({ ...api, not: true })), [1, 2, 3]);
  assert.deepEqual(shown(withWhere({ kind: 'or', nodes: [api, { kind: 'condition', key: 'labels', filter: { kind: 'text', op: 'equals', value: 'API v2' } }] })), [0, 2]);
});

test('the search finds a value the cell does not spell out', () => {
  const counted: ColumnDef<Item>[] = [{ id: 'labels', header: 'Labels', value: (r) => r.labels.length, type: 'number', values: (r) => r.labels }];
  const cols = counted.map((d) => resolveColumn(d, 'UTC')) as Column<Item>[];
  const find = createFinder(cellText(cols), searchWords('api'));
  assert.deepEqual(items.map((r) => find.match(r)), [true, false, true, false]);
  assert.deepEqual(find.found(items[0] as Item), [0], 'the cell showing the count is the one marked');
});

test('sorting and the cell text stay with `value`', () => {
  const state: ColumnState = { ...base(), sort: [{ col: 'labels', dir: 'desc' }] };
  assert.deepEqual(shown(state), [1, 0, 2, 3], 'UI, API, UI, API v2, then the empty cell: the joined text, not the values');
});
