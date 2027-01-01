import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import type { Row } from '@flowact/data';
import { normalizeState, type ColumnDef } from '../src/columns.ts';
import { gridFirstView } from '../src/index.ts';
import { numbersOf } from '../src/parts/numbers.ts';

test('group rows have no number and the records after them count on; a row that has not arrived keeps its own', () => {
  const g = { kind: 'group' } as Row;
  const r = { kind: 'record' } as Row;
  const at = numbersOf([g, r, r, g, g, undefined, r]);
  assert.deepEqual([1, 2, 5, 6].map(at), [1, 2, 3, 4]);
});

test('the first HTML numbers the rows of its page over the pages before it', () => {
  const source = createStore({ getId: (r: { id: string }) => r.id, records: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id })) });
  const html = gridFirstView({ source, columns: [{ id: 'id', header: 'Id', value: (r) => r.id }], rowNumbers: true, page: { page: 2, size: 2 } });
  assert.deepEqual([...html.matchAll(/<span dir="auto">([^<]*)<\/span>/g)].map((m) => m[1]), ['3', 'c', '4', 'd']);
});

test('over a column state saved before it was turned on, the column stands first', () => {
  const column = (id: string): ColumnDef<unknown> => ({ id, header: id, value: () => null });
  const saved = normalizeState([{ ...column('fs-select'), pin: 'start' }, column('a'), column('b')], { columns: [{ id: 'fs-select', width: 40, pin: 'start', hidden: false }, { id: 'b', width: 90, pin: 'start', hidden: false }], sort: [], filters: {} });
  const state = normalizeState([{ ...column('fs-number'), pin: 'start' }, { ...column('fs-select'), pin: 'start' }, column('a'), column('b')], saved);
  assert.deepEqual(state.columns.map((c) => c.id), ['fs-number', 'fs-select', 'b', 'a']);
});
