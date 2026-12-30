// Header bands: the bands a column list makes in display order, how a pinned side and a moved column split them, and
// the band rows and merges a sheet writes above its header row.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveRows } from '@flowact/data';
import { bandDepth, bandsOf, resolveColumn, type ColumnDef, type ColumnSetting } from '../src/columns.ts';
import { DEFAULT_MESSAGES } from '../src/messages.ts';
import { sheetOf, type SheetOptions } from '../src/sheet.ts';

interface Rec {
  readonly id: number;
  readonly v: string;
}

const col = (id: string, headerBands?: readonly string[]): ColumnDef<Rec> => ({ id, header: id.toUpperCase(), value: (r) => r.v, ...(headerBands && { headerBands }) });
/** Start, End, Start, End over Plan, Plan, Actual, Plan: the two Plan runs are apart, so they are two bands. */
const four = [col('s1', ['Plan']), col('e1', ['Plan']), col('s2', ['Actual']), col('e2', ['Plan'])];
const labels = (rows: ReturnType<typeof bandsOf>) => rows.map((r) => r.map((b) => `${b.label}:${b.from}-${b.to}`));

test('columns next to each other with the same name share a band, and a column between them splits it', () => {
  assert.equal(bandDepth(four), 1);
  assert.deepEqual(labels(bandsOf(four, 0, four.length)), [['Plan:0-2', 'Actual:2-3', 'Plan:3-4']]);
  // The same four columns reordered to Plan, Actual, Plan, Plan: the last two meet and become one band.
  assert.deepEqual(labels(bandsOf([four[0]!, four[2]!, four[1]!, four[3]!], 0, 4)), [['Plan:0-1', 'Actual:1-2', 'Plan:2-4']]);
});

test('a pinned side cuts a band, and a gap on that side keeps a nameless cell the middle leaves out', () => {
  // The first column pins left: its Plan no longer reaches the second, so the four columns make four bands.
  assert.deepEqual(labels(bandsOf(four, 1, 4)), [['Plan:0-1', 'Plan:1-2', 'Actual:2-3', 'Plan:3-4']]);
  // A column with no band pins left beside one that has none either: the pinned gap is one empty cell, the middle none.
  const mixed = [col('pick'), col('name'), col('s1', ['Plan']), col('e1', ['Plan'])];
  assert.deepEqual(labels(bandsOf(mixed, 2, 4)), [[':0-2', 'Plan:2-4']]);
  assert.deepEqual(labels(bandsOf(mixed, 0, 4)), [['Plan:2-4']]);
});

test('a level a column leaves out is blank above it, and deeper levels split under a shared outer band', () => {
  const nested = [col('s', ['Plan', 'Dates']), col('e', ['Plan', 'Dates']), col('c', ['Plan']), col('o', ['Actual', 'Dates'])];
  assert.equal(bandDepth(nested), 2);
  assert.deepEqual(labels(bandsOf(nested, 0, 4)), [
    ['Plan:0-3', 'Actual:3-4'],
    ['Dates:0-2', 'Dates:3-4'],
  ]);
  // Asking for more rows than the columns name leaves the extra rows empty, so the header keeps its height.
  assert.deepEqual(labels(bandsOf([col('a'), col('b')], 0, 2, 2)), [[], []]);
});

const records: Rec[] = [{ id: 0, v: 'x' }];
const source = { ids: () => records.map((r) => r.id), get: (id: string | number) => records[Number(id)] as Rec };
const setting = (id: string): ColumnSetting => ({ id, width: 140, pin: null, hidden: false });
const sheet = (cols: readonly ColumnDef<Rec>[], options?: SheetOptions<Rec>) =>
  sheetOf(
    {
      name: 'T',
      shown: cols.map((c) => c.id),
      column: (id) => {
        const def = cols.find((c) => c.id === id);
        return def ? ([resolveColumn(def, 'UTC'), setting(id)] as const) : undefined;
      },
      treeId: cols[0]?.id,
      derived: deriveRows(source, {}),
      get: source.get,
      groupBy: undefined,
      messages: DEFAULT_MESSAGES,
    },
    'xlsx',
    options,
  );

test('a sheet writes a band row above its header, merged over each band, and freezes both', () => {
  const s = sheet(four);
  assert.deepEqual(s.rows[0], { cells: [{ value: 'Plan', style: { bold: true } }, null, { value: 'Actual', style: { bold: true } }, { value: 'Plan', style: { bold: true } }] });
  assert.deepEqual(s.rows[1], [
    { value: 'S1', style: { bold: true } },
    { value: 'E1', style: { bold: true } },
    { value: 'S2', style: { bold: true } },
    { value: 'E2', style: { bold: true } },
  ]);
  assert.deepEqual(s.merges, [{ row: 0, col: 0, rows: 1, cols: 2 }]);
  assert.deepEqual(s.freeze, { rows: 2, cols: 0 });
});

test('bands false, and columns with no bands, write the sheet the grid always wrote', () => {
  const plain = sheet([col('s1'), col('e1'), col('s2'), col('e2')]);
  assert.deepEqual(sheet(four, { bands: false }), plain);
  assert.equal(plain.merges, undefined);
  assert.deepEqual(plain.freeze, { rows: 1, cols: 0 });
});
