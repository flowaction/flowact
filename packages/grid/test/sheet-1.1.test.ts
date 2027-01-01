// A sheet made without the options of 1.2 gives the bytes of version 1.1, which the hash was taken from: grouped rows, a
// column with `options` and a format, a number column with a currency text, a date, a style, and the grid's locale.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { deriveRows } from '@flowact/data';
import { toXlsx } from '@flowact/export';
import { resolveColumn, type Column, type ColumnDef } from '../src/columns.ts';
import { DEFAULT_MESSAGES } from '../src/messages.ts';
import { sheetOf, type SheetFormat, type SheetOptions } from '../src/sheet.ts';

interface Job {
  readonly id: number;
  readonly state: string;
  readonly cost: number;
  readonly due: string;
}
const jobs: Job[] = Array.from({ length: 9 }, (_, id) => ({ id, state: ['open', 'done', '=x'][id % 3]!, cost: id * 12.5, due: `2026-03-0${id + 1}` }));
const defs: ColumnDef<Job>[] = [
  { id: 'state', header: 'State', type: 'set', value: (r) => r.state, options: ['open', 'done'], format: (v) => String(v).toUpperCase() },
  { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost, format: (v) => `$${String(v)}`, aggregate: 'sum' },
  { id: 'due', header: 'Due', type: 'date', value: (r) => r.due },
];
const cols = defs.map((d) => resolveColumn(d, 'UTC'));
const groupBy = [{ value: (r: Job) => r.state }];
const source = { ids: () => jobs.map((r) => r.id), get: (id: string | number) => jobs[Number(id)]! };
const derived = deriveRows(source, { groupBy, aggregates: [{ key: 'cost', fn: 'sum', value: (r) => r.cost }] });
const sheet = (format: SheetFormat, options: SheetOptions<Job> = {}) =>
  sheetOf({ name: 'Jobs', shown: cols.map((c) => c.id), column: (id) => { const c = cols.find((x) => x.id === id) as Column<Job> | undefined; return c && [c, { id, width: 120, pin: null, hidden: false }]; }, treeId: undefined, derived, get: source.get, groupBy, messages: DEFAULT_MESSAGES }, format, options);

test('gridSheet: a sheet without the options of 1.2 is the file of 1.1', async () => {
  const styled = sheet('xlsx', { columns: [{ id: 'cost', format: 'decimal' }, { id: 'state' }], style: ({ value }) => (value === 50 ? { fill: '#ffeeee' } : undefined) });
  const bytes = await toXlsx({ sheets: [sheet('xlsx'), sheet('csv'), styled] }, { compression: 'store' });
  assert.equal(createHash('sha256').update(bytes).digest('hex'), 'c4d955cbce3e2f67142c6c99c2e49edaac667ed2d31260f12863d758541317db');
  for (const s of [sheet('xlsx'), styled]) assert.deepEqual(Object.keys(s), ['name', 'rows', 'columns', 'freeze']);
});

test('gridSheet: a list names what the cells hold, and a currency gives the number in the locale of the grid', () => {
  const plain = sheet('xlsx', { autoFilter: true, lists: true, currency: { cost: 'EUR' } });
  // Groups start at the row after the header; the summary row is no row of the filter or the list.
  assert.deepEqual(plain.validations, [{ row: 1, col: 0, rows: 12, cols: 1, list: ['OPEN', 'DONE'] }]);
  assert.deepEqual(plain.autoFilter, { row: 0, col: 0, rows: 13, cols: 3 });
  const cells = plain.rows.map((r) => ('cells' in r ? r.cells : r));
  assert.ok(cells.some((r) => JSON.stringify(r[1])?.startsWith('{"value":12.5,"style":{"formatCode"')), 'the number, not the text of the column');
  const stored = sheet('xlsx', { columns: [{ id: 'state', format: 'general' }, { id: 'due' }, { id: 'cost', formatCode: '0.0' }], lists: true, currency: { cost: 'EUR' } });
  assert.deepEqual(stored.validations!.map((v) => v.list), [['open', 'done']], 'the stored value where the cells have it');
  assert.ok(JSON.stringify(stored.rows).includes('"formatCode":"0.0"') && !JSON.stringify(stored.rows).includes('€'), 'the code of the column goes first');
  assert.throws(() => sheet('xlsx', { currency: { cost: 'money' } }), RangeError);
});
