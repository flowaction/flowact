// The table a server writes for a grid: the texts, order, and rows the grid shows, escaped, up to the limit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, type Connection } from '@flowact/data';
import { gridFirstView, gridPivot, type GridOptions } from '../src/index.ts';

interface Rec {
  readonly id: number;
  readonly name: string;
  readonly team: string;
  readonly cost: number;
  readonly parent?: number;
}
const records: readonly Rec[] = [
  { id: 1, name: 'Plan', team: 'A', cost: 1200 },
  { id: 2, name: `<img src=x onerror="a('b')">&`, team: 'B', cost: 30 },
  { id: 3, name: 'Build', team: 'A', cost: 5, parent: 1 },
];
const source = createStore<Rec>({ getId: (r) => r.id, records });
const options: GridOptions<Rec> = {
  source,
  locale: 'en-US',
  columns: [
    { id: 'name', header: 'Name', value: (r) => r.name, width: 200 },
    { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost, format: (v) => `$${v}`, align: 'end', aggregate: 'sum' },
  ],
};
const unescape = (s: string): string => s.replace(/&(lt|gt|quot|#39|amp);/g, (_, e: string) => ({ lt: '<', gt: '>', quot: '"', '#39': "'", amp: '&' })[e]!);
/** The text of every cell, by row. */
const rowsOf = (html: string): string[][] =>
  [...html.slice(html.indexOf('<table')).matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map((c) => unescape(c[1]!.replace(/<[^>]*>/g, ''))));

test('the header, the records in order, and the total read as in the grid', () => {
  const rows = rowsOf(gridFirstView(options));
  assert.deepEqual(rows.slice(0, 4), [['Name', 'Cost'], ['Plan', '$1200'], [records[1]!.name, '$30'], ['Build', '$5']]);
  assert.equal(rows[4]![0], 'Total');
  assert.match(rows[4]![1]!, /1235/);
});

test('every text is escaped, and the table has no id and no inline style', () => {
  const html = gridFirstView({ ...options, label: '"><script>', columns: [{ ...options.columns[0]!, header: '<b>' }] }, { nonce: '"n' });
  assert.ok(!/<img|<script|<b>| id=| style=/.test(html));
  assert.ok(html.includes('aria-label="&quot;&gt;&lt;script&gt;"') && html.includes('nonce="&quot;n"'));
});

test('sort, filters, search, hidden columns, and the page are applied', () => {
  const state = { columns: [{ id: 'name', width: 200, pin: null, hidden: false }, { id: 'cost', width: 90, pin: null, hidden: true }], sort: [{ col: 'cost', dir: 'asc' as const }], filters: {} };
  const html = gridFirstView({ ...options, columnState: state });
  assert.deepEqual(rowsOf(html).map((r) => r[0]), ['Name', 'Build', records[1]!.name, 'Plan']);
  assert.deepEqual(rowsOf(gridFirstView({ ...options, search: { text: 'pla' } })).slice(1, -1), [['Plan', '$1200']]);
  assert.deepEqual(rowsOf(gridFirstView({ ...options, page: { page: 2, size: 2 } })).slice(1, -1), [['Build', '$5']]);
});

test('groups and trees keep their headers and depth', () => {
  const grouped = gridFirstView({ ...options, query: { groupBy: [{ value: (r) => r.team }] } });
  assert.match(rowsOf(grouped)[1]![0]!, /^A/);
  assert.equal(grouped.match(/<td colspan="2" data-group/g)!.length, 2);
  const tree = gridFirstView({ ...options, query: { parent: (r) => r.parent ?? null } });
  assert.deepEqual(rowsOf(tree).slice(1, 4).map((r) => r[0]), ['Plan', 'Build', records[1]!.name]);
  assert.match(tree, /<td data-indent="24">/);
});

test('group totals stand under their columns, and after the group', () => {
  const html = gridFirstView({ ...options, groupTotals: 'footer', query: { groupBy: [{ value: (r) => r.team }], collapsedGroups: new Set(['["B"]']) } });
  assert.deepEqual(rowsOf(html).slice(1, -1), [['A (2)', ''], ['Plan', '$1200'], ['Build', '$5'], ['A total', 'sum $1205'], ['B (1)', 'sum $30']]);
});

test('rows past the limit are counted', () => {
  assert.deepEqual(rowsOf(gridFirstView(options, { rows: 1 })).slice(1, 3), [['Plan', '$1200'], ['+2']]);
});

test('a connection is not called, and a part of the records has no sums', () => {
  const called = (): never => assert.fail('the server render asked the server');
  const connection = { complete: false, ready: undefined, loadMore: called } as unknown as Connection<Rec>;
  const rows = rowsOf(gridFirstView({ ...options, connection }));
  assert.deepEqual(rows.map((r) => r[0]), ['Name', 'Plan', records[1]!.name, 'Build']);
  // In range mode the server owns the order too, so the records stay as they came.
  const sorted = { columns: [], sort: [{ col: 'cost', dir: 'asc' as const }], filters: {} };
  const ranged = rowsOf(gridFirstView({ ...options, columnState: sorted, connection: { ...connection, rows: called } as unknown as Connection<Rec> }));
  assert.deepEqual(ranged.slice(1).map((r) => r[0]), ['Plan', records[1]!.name, 'Build']);
});

test('a pivot shows its lines', () => {
  const html = gridFirstView({ ...options, columns: [...options.columns, { id: 'team', header: 'Team', value: (r) => r.team }], pivotEngine: gridPivot, pivot: { rows: ['team'], columns: [], values: [{ column: 'cost', fn: 'sum' }] } });
  assert.ok(rowsOf(html).some((r) => r[0] === 'A' && r[1]!.includes('1205')), JSON.stringify(rowsOf(html)));
});
