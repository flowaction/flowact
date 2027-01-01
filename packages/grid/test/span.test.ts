import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '@flowact/data';
import { gridFirstView } from '../src/index.ts';
import { endOf, headsOf } from '../src/span.ts';

test('a cell ends at its side, at the tree column, at a column of the grid, and at the last one', () => {
  const at = (ids: string, n: number, d: number, left = 0, right = 6, tree = -1) => headsOf([...ids].map((id, k) => ({ id: id === 't' ? 'fs-detail' : id, ...(k === d && { colSpan: () => n }) })), {}, left, right, tree);
  assert.equal(at('abcdef', 1, 1), null);
  assert.deepEqual(at('abcdef', 3, 1), [0, 1, 1, 1, 4, 5]);
  assert.deepEqual(at('abcdef', 99, 4), [0, 1, 2, 3, 4, 4]);
  assert.deepEqual(at('abcdef', 9, 0, 2), [0, 0, 2, 3, 4, 5]);
  assert.deepEqual(at('abcdef', 9, 2, 2, 5), [0, 1, 2, 2, 2, 5]);
  assert.deepEqual(at('abcdef', 9, 1, 0, 6, 3), [0, 1, 1, 3, 4, 5]);
  assert.deepEqual(at('abtdef', 9, 0), [0, 0, 2, 3, 4, 5]);
  assert.equal(at('abcdef', Number.NaN, 1), null);
  assert.equal(endOf([0, 1, 1, 1, 4], 1), 3);
  assert.equal(endOf(null, 2), 2);
});

test('the first HTML has one cell over the columns', () => {
  const source = createStore({ getId: (r: { id: string }) => r.id, records: [{ id: 'a' }, { id: 'b' }] });
  const html = gridFirstView({ source, columns: [{ id: 'id', header: 'Id', value: (r) => r.id, colSpan: (r) => (r.id === 'b' ? 2 : 1) }, { id: 'x', header: 'X', value: (r) => `x${r.id}` }] });
  assert.match(html, /<td colspan="2"><span dir="auto">b<\/span><\/td><\/tr>/);
  assert.match(html, /<td><span dir="auto">a<\/span><\/td><td><span dir="auto">xa<\/span><\/td>/);
});

test('the search of the first HTML finds nothing under a wide cell', () => {
  const source = createStore({ getId: (r: { id: string }) => r.id, records: [{ id: 'a' }, { id: 'b' }] });
  const html = gridFirstView({ source, columns: [{ id: 'id', header: 'Id', value: (r) => r.id, colSpan: (r) => (r.id === 'b' ? 2 : 1) }, { id: 'x', header: 'X', value: () => 'word' }], search: { text: 'word' } });
  assert.deepEqual([...html.matchAll(/<span dir="auto">([^<]*)<\/span>/g)].map((m) => m[1]), ['a', 'word']);
});
