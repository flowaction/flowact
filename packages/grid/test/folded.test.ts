// Which columns leave a grid too narrow for them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Column } from '../src/columns.ts';
import { foldColumns } from '../src/parts/folded.ts';

const col = (id: string, priority?: number): Column<unknown> => ({ id, header: id, value: () => null, ...(priority !== undefined && { priority }) });
const cols = [col('open'), col('name'), col('a', 1), col('b', 2), col('c', 2)];
const set = (id: string, width: number, hidden = false) => ({ id, width, pin: null, hidden });
const settings = [set('open', 30), set('name', 200), set('a', 100), set('b', 100), set('c', 100)];
const gone = (view: number, tools: string | null = 'open', s = settings) => [...foldColumns(cols, s, view, 'name', tools)];

test('the highest number leaves first, of equal ones the last, until the rest fit with the button', () => {
  assert.deepEqual(gone(500), ['open'], 'all fit without the button');
  assert.deepEqual(gone(499), ['c']);
  assert.deepEqual(gone(429), ['c', 'b'], 'the button takes its room');
  assert.deepEqual(gone(100), ['c', 'b', 'a'], 'a column with no number stays');
  assert.deepEqual(gone(-1), ['open'], 'a grid with no width yet has every column');
});

test('a button that is always there counts, and a hidden column does not', () => {
  assert.deepEqual(gone(530, null), []);
  assert.deepEqual(gone(529, null), ['c']);
  assert.deepEqual(gone(400, 'open', settings.map((c) => (c.id === 'c' ? { ...c, hidden: true } : c))), ['open']);
  assert.deepEqual([...foldColumns([col('open'), col('a', 1)], settings, 10, 'a', null)], [], 'the tree column stays');
});
