// Selection model. Ranges hold record and column ids, so after a sort, filter, or column move they
// must still name the same cells; positions only decide drawing and copy order. Multi-range copy
// follows Excel's rule that a multiple selection copies only when it forms one block
// (https://support.microsoft.com/en-us/office/copy-and-paste-a-multiple-selection-9fbc8ab0-1bc6-4b0c-9fe8-e4d3b4d1a1e8).
// Fill series follow Excel's linear trend for AutoFill.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Id, Row } from '@flowact/data';
import type { GridQuerySelection } from '../src/selection.ts';
import {
  EMPTY_SELECTION,
  clipSelection,
  flipExcept,
  copyBlock,
  deselectCell,
  extendRows,
  fillValues,
  parseByType,
  parseTsv,
  rangeBetween,
  recordsBetween,
  rectOf,
  selectOnly,
  selectionOf,
  setRows,
  toHtml,
  toTsv,
  toggleRow,
  type CellRange,
  type Positions,
} from '../src/selection.ts';
import { localRead } from '../src/columns.ts';
import { DEFAULT_MESSAGES } from '../src/messages.ts';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const shuffle = <T>(xs: readonly T[], r: () => number): T[] => {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
};
const record = (id: Id): Row => ({ kind: 'record', id, group: null, level: 0, hasChildren: false, expanded: false, context: false });
const group = (key: string): Row => ({ kind: 'group', key, depth: 0, value: key, count: 0, collapsed: false, aggregates: {} });
/** Display positions of a row order and a visible column order. */
const positions = (rows: readonly Id[], cols: readonly string[]): Positions => {
  const r = new Map(rows.map((id, i) => [id, i]));
  const c = new Map(cols.map((id, i) => [id, i]));
  return { row: (id) => r.get(id) ?? -1, col: (id) => c.get(id) ?? -1 };
};

test('rangeBetween walks from the anchor to the far corner, skipping group rows and the skipped column', () => {
  const rows = [record(1), group('g'), record(2), record(3)];
  assert.deepEqual(recordsBetween(rows, 3, 0), [3, 2, 1]);
  assert.deepEqual(rangeBetween(rows, ['sel', 'a', 'b', 'c'], { row: 3, col: 3 }, { row: 0, col: 0 }, new Set(['sel'])), { rows: [3, 2, 1], cols: ['c', 'b', 'a'] });
  assert.equal(rangeBetween(rows, ['sel', 'a'], { row: 1, col: 0 }, { row: 1, col: 1 }), null, 'a group row alone is no range');
  assert.equal(rangeBetween(rows, ['sel', 'a'], { row: 0, col: 0 }, { row: 2, col: 0 }, new Set(['sel'])), null, 'the checkbox column alone is no range');
});

test('a range made in one order names the same records and columns after random sorts, filters, and column moves', () => {
  const ids = Array.from({ length: 40 }, (_, i) => i);
  const colIds = Array.from({ length: 8 }, (_, i) => `c${i}`);
  for (let seed = 1; seed <= 300; seed++) {
    const r = rng(seed);
    const pick = (n: number): number => Math.floor(r() * n);
    const order = shuffle(ids, r);
    const cols = shuffle(colIds, r);
    const from = { row: pick(40), col: pick(8) };
    const to = { row: pick(40), col: pick(8) };
    const range = rangeBetween(order.map(record), cols, from, to) as CellRange;
    const cells = new Set(range.rows.flatMap((row) => range.cols.map((c) => `${row}|${c}`)));
    const lo = Math.min(from.row, to.row);
    const hi = Math.max(from.row, to.row);
    assert.deepEqual(new Set(range.rows), new Set(order.slice(lo, hi + 1)), `seed ${seed}: the rows between`);
    const order2 = shuffle(ids, r).filter(() => r() < 0.7);
    const cols2 = shuffle(colIds, r).filter(() => r() < 0.8);
    const at = positions(order2, cols2);
    const block = copyBlock([range], at);
    const wantRows = order2.filter((id) => range.rows.includes(id));
    const wantCols = cols2.filter((c) => range.cols.includes(c));
    if (!wantRows.length || !wantCols.length) {
      assert.equal(block, null, `seed ${seed}: nothing shown`);
      assert.equal(rectOf(range, at), null);
      continue;
    }
    assert.deepEqual(block, { rows: wantRows, cols: wantCols }, `seed ${seed}: shown cells in the new display order`);
    for (const row of block.rows) for (const c of block.cols) assert.ok(cells.has(`${row}|${c}`), `seed ${seed}: ${row}|${c} was in the range`);
    const rect = rectOf(range, at);
    const rowsAt = wantRows.map((id) => order2.indexOf(id));
    const colsAt = wantCols.map((c) => cols2.indexOf(c));
    assert.deepEqual([rect?.top, rect?.bottom, rect?.left, rect?.right], [Math.min(...rowsAt), Math.max(...rowsAt), Math.min(...colsAt), Math.max(...colsAt)]);
    const contiguous = (xs: number[]) => Math.max(...xs) - Math.min(...xs) + 1 === xs.length;
    assert.equal(rect?.solid, contiguous(rowsAt) && contiguous(colsAt), `seed ${seed}: solid iff the shown cells fill the box`);
  }
});

test('clipSelection drops deleted records and removed columns, keeps the rest, and drops emptied ranges', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = rng(seed);
    const ids = Array.from({ length: 12 }, (_, i) => i);
    const cols = ['a', 'b', 'c', 'd'];
    const sel = {
      ids: ids.filter(() => r() < 0.5),
      anchor: Math.floor(r() * 12),
      ranges: Array.from({ length: 3 }, () => ({ rows: ids.filter(() => r() < 0.3), cols: cols.filter(() => r() < 0.5) })).filter((x) => x.rows.length && x.cols.length),
    };
    const goneRows = new Set(ids.filter(() => r() < 0.3));
    const goneCols = new Set(cols.filter(() => r() < 0.3));
    const out = clipSelection(sel, (id) => !goneRows.has(id as number), (c) => !goneCols.has(c));
    if (!goneRows.size && !goneCols.size) assert.equal(out, sel, `seed ${seed}: unchanged selection is the same object`);
    assert.deepEqual(out.ids, sel.ids.filter((id) => !goneRows.has(id)));
    assert.equal(out.anchor, goneRows.has(sel.anchor) ? null : sel.anchor);
    const want = sel.ranges
      .map((x) => ({ rows: x.rows.filter((id) => !goneRows.has(id)), cols: x.cols.filter((c) => !goneCols.has(c)) }))
      .filter((x) => x.rows.length && x.cols.length);
    assert.deepEqual(out.ranges, want, `seed ${seed}`);
  }
});

test('copyBlock copies several ranges only when they form one block (Excel), checked against counting the selected cells', () => {
  const ids = [0, 1, 2, 3, 4];
  const cols = ['a', 'b', 'c', 'd', 'e'];
  const at = positions(ids, cols);
  for (let seed = 1; seed <= 500; seed++) {
    const r = rng(seed);
    const pick = (n: number): number => Math.floor(r() * n);
    const ranges = Array.from({ length: 2 + pick(2) }, () => rangeBetween(ids.map(record), cols, { row: pick(5), col: pick(5) }, { row: pick(5), col: pick(5) }) as CellRange);
    const cells = new Set(ranges.flatMap((x) => x.rows.flatMap((row) => x.cols.map((c) => `${row}|${c}`))));
    const rowSet = new Set([...cells].map((k) => k.split('|')[0]));
    const colSet = new Set([...cells].map((k) => k.split('|')[1]));
    const isBlock = cells.size === rowSet.size * colSet.size;
    const block = copyBlock(ranges, at);
    assert.equal(block !== null, isBlock, `seed ${seed}`);
    if (block) {
      assert.deepEqual(block.rows, ids.filter((id) => rowSet.has(String(id))), 'rows in display order');
      assert.deepEqual(block.cols, cols.filter((c) => colSet.has(c)), 'columns in display order');
    }
  }
  const side = [{ rows: [0, 1], cols: ['a'] }, { rows: [0, 1], cols: ['d'] }];
  assert.deepEqual(copyBlock(side, at), { rows: [0, 1], cols: ['a', 'd'] }, 'same rows: columns side by side, gap closed');
  assert.equal(copyBlock([{ rows: [0], cols: ['a'] }, { rows: [1], cols: ['b'] }], at), null, 'a diagonal pair is not a block');
});

test('row selection: select only, toggle, Shift range replaces or adds, header checkbox adds or clears its ids', () => {
  let s = selectOnly(EMPTY_SELECTION, 3);
  assert.deepEqual(s, { ids: [3], anchor: 3, ranges: [] });
  assert.equal(selectOnly(s, 3), s);
  s = toggleRow(s, 5);
  assert.deepEqual([s.ids, s.anchor], [[3, 5], 5]);
  s = toggleRow(s, 3);
  assert.deepEqual([s.ids, s.anchor], [[5], 3]);
  assert.deepEqual(extendRows(s, [3, 4], false).ids, [3, 4]);
  assert.deepEqual(extendRows(s, [3, 4], true).ids, [5, 3, 4]);
  assert.deepEqual(setRows(s, [1, 2, 5], true).ids, [5, 1, 2]);
  assert.deepEqual(setRows({ ...s, ids: [1, 5, 9] }, [1, 5], false).ids, [9]);
  assert.equal(setRows(s, [7], false), s);
});

test('TSV: spreadsheet text parses into rows; toTsv output parses back to the same cells', () => {
  assert.deepEqual(parseTsv('a\tb\r\nc\td\r\n'), [['a', 'b'], ['c', 'd']], 'CRLF and the trailing line break');
  assert.deepEqual(parseTsv('"x\ty"\t"say ""hi"""\n"two\nlines"\t'), [['x\ty', 'say "hi"'], ['two\nlines', '']]);
  assert.deepEqual(parseTsv('7'), [['7']]);
  const alphabet = ['a', 'b', ' ', '\t', '\n', '"', '1', ''];
  for (let seed = 1; seed <= 300; seed++) {
    const r = rng(seed);
    const w = 1 + Math.floor(r() * 4);
    const h = 1 + Math.floor(r() * 4);
    const cells = Array.from({ length: h }, () => Array.from({ length: w }, () => Array.from({ length: Math.floor(r() * 4) }, () => alphabet[Math.floor(r() * alphabet.length)]).join('')));
    // A trailing one-cell empty row is indistinguishable from the trailing line break spreadsheets add.
    if (w === 1 && h > 1 && cells.at(-1)?.[0] === '') continue;
    assert.deepEqual(parseTsv(toTsv(cells)), cells, `seed ${seed}: ${JSON.stringify(cells)}`);
  }
  assert.equal(toHtml([['<a>', 'b&c']]), '<table><tr><td>&lt;a&gt;</td><td>b&amp;c</td></tr></table>');
});

test('parseByType: numbers and real calendar dates parse, other text is an error, empty clears', () => {
  assert.equal(parseByType('number', ' 12.5 '), 12.5);
  assert.equal(parseByType('number', ''), null);
  assert.ok(parseByType('number', 'abc') instanceof Error);
  assert.equal(parseByType('date', '2026-02-28'), '2026-02-28');
  assert.ok(parseByType('date', '2026-02-30') instanceof Error, 'not a calendar day');
  assert.ok(parseByType('date', '02/03/2026') instanceof Error);
  assert.equal(parseByType('text', ' x '), ' x ', 'text keeps its spaces');
});

test('parseByType with a locale reader also takes the text that locale writes, and nothing else', () => {
  const en = localRead({ locale: 'en-US' });
  const de = localRead({ locale: 'de-DE' });
  assert.equal(parseByType('number', '1,234', DEFAULT_MESSAGES, en), 1234, 'the grouped text of our own cell');
  assert.equal(parseByType('number', '1,234.50', DEFAULT_MESSAGES, en), 1234.5, "a spreadsheet's trailing zero");
  assert.equal(parseByType('number', '1.234,5', DEFAULT_MESSAGES, de), 1234.5);
  assert.equal(parseByType('number', '1,5', DEFAULT_MESSAGES, de), 1.5);
  assert.equal(parseByType('number', '1.234', DEFAULT_MESSAGES, de), 1234, 'the locale says what the point is');
  for (const s of ['1.5', '1,234.50', '1.23', '10.00']) assert.ok(parseByType('number', s, DEFAULT_MESSAGES, de) instanceof Error, `de-DE ${s}`);
  for (const s of ['1,5', '1,23', '12,3456', '1,234,56']) assert.ok(parseByType('number', s, DEFAULT_MESSAGES, en) instanceof Error, `en-US ${s}`);
  assert.equal(parseByType('date', '12/25/2026', DEFAULT_MESSAGES, en), '2026-12-25');
  assert.equal(parseByType('date', '3/5/2026', DEFAULT_MESSAGES, en), '2026-03-05', 'a spreadsheet drops the padding');
  assert.equal(parseByType('date', '25.12.2026', DEFAULT_MESSAGES, de), '2026-12-25');
  for (const s of ['25/12/2026', '12/25/26', '2/30/2026', '12-25-2026']) assert.ok(parseByType('date', s, DEFAULT_MESSAGES, en) instanceof Error, `en-US ${s}`);
  assert.equal(parseByType('date', '2026-12-25', DEFAULT_MESSAGES, de), '2026-12-25', 'ISO text still reads in every locale');
  const fa = localRead({ locale: 'fa-IR', calendarSystem: 'persian' });
  assert.equal(fa.number('۱٬۲۳۴'), 1234, 'the digits the cells show');
  assert.equal(fa.day('۱۴۰۵/۱۰/۰۴'), undefined, 'a calendar this does not read');
});

test('a number reads back as its column writes it, and a unit the column does not write is refused', () => {
  const de = localRead({ locale: 'de-DE' });
  const euro = { format: (v: unknown) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(v as number) };
  const percent = { format: (v: unknown) => new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 1 }).format(v as number) };
  const points = { format: (v: unknown) => `${v} %` };
  const thousands = { format: (v: unknown) => `${(v as number) / 1000}k` };
  const dollar = { format: (v: unknown) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v as number) };
  for (const [text, column, n] of [
    ['2.001,00 €', euro, 2001], ['2.001,00\u00a0€', euro, 2001], ['€ 2001', euro, 2001], ['-5 €', euro, -5], ['−5 €', euro, -5], ['(1.234,56 €)', euro, -1234.56], ['1.234', euro, 1234],
    ['81,7 %', percent, 0.817], ['7,1%', percent, 0.071], ['0,5', percent, 0.5], ['12 %', points, 12], ['5 €', {}, 5],
  ] as const) assert.equal(de.number(text, column), n, text);
  for (const [text, column] of [['$5', euro], ['5 %', euro], ['12 %', {}], ['5k', thousands], ['5 kg', {}], ['1.5 €', euro], ['(-5)', {}], ['5-', {}], ['1.2.2026', {}], ['12345678901234567', {}]] as const) assert.equal(de.number(text, column), undefined, text);
  assert.equal(de.number('$1,234.50', dollar), undefined, 'typed in a grid of another locale');
  assert.equal(de.number('$1,234.50', dollar, undefined, true), 1234.5, 'pasted, it is what the column writes');
  const fr = localRead({ locale: 'fr-FR' });
  assert.equal(fr.number('1\u202f234,5'), 1234.5);
  assert.equal(fr.number('1.234'), undefined, 'the point is no sign of this locale, so it may be either');
  for (const read of [de, fr, localRead({}), localRead({ locale: 'ar-EG' })]) for (const n of [1.234, -1234.5, 1e-7, 1.5e21, 0.1]) assert.equal(read.number(read.write(n), undefined, undefined, true), n);
  const plain = localRead({});
  assert.equal(plain.number('1.234', undefined, undefined, true), 1.234, 'without a locale the cells show plain numbers');
});

test('parseByType: numbers are plain decimals only, never hex, binary, octal, or Infinity', () => {
  for (const s of ['0x10', '0b1', '0o7', 'Infinity', '-Infinity', '1_000', '1e', '.', '+', '-', '1.2.3', 'e5', '1e999', '0x']) {
    assert.ok(parseByType('number', s) instanceof Error, s);
  }
  for (const [s, n] of [['-1.5', -1.5], ['+2', 2], ['.5', 0.5], ['5.', 5], ['1e3', 1000], ['1E-3', 0.001], ['007', 7], ['-0', -0]] as const) {
    assert.equal(parseByType('number', s), n, s);
  }
  const r = rng(7);
  for (let k = 0; k < 2000; k++) {
    const n = (r() - 0.5) * 10 ** Math.floor(r() * 40 - 20);
    assert.equal(parseByType('number', String(n)), n, `${n} round-trips through its own text`);
  }
});

test('fillValues: numbers and dates extend their linear trend; one value or text repeats', () => {
  assert.deepEqual(fillValues([1, 2], 3), [3, 4, 5]);
  assert.deepEqual(fillValues([10, 8], 2), [6, 4]);
  assert.deepEqual(fillValues([0.1, 0.2], 2), [0.3, 0.4], 'no binary noise');
  assert.deepEqual(fillValues([1, 3, 4], 2).map((v) => Number((v as number).toFixed(4))), [5.6667, 7.1667], 'Excel trend of 1, 3, 4');
  assert.deepEqual(fillValues([5], 3), [5, 5, 5]);
  assert.deepEqual(fillValues(['2026-01-30', '2026-01-31'], 2), ['2026-02-01', '2026-02-02']);
  assert.deepEqual(fillValues(['2026-01-01', '2026-01-08'], 1), ['2026-01-15'], 'weekly');
  assert.deepEqual(fillValues(['a', 'b'], 5), ['a', 'b', 'a', 'b', 'a']);
  assert.deepEqual(fillValues([1, 'x'], 3), [1, 'x', 1], 'mixed values repeat');
  assert.deepEqual(fillValues([null], 2), [null, null]);
});

test('property: deselecting a cell removes exactly that cell, from every range, and keeps each piece a product', () => {
  const r = rng(11);
  const cells = (ranges: readonly CellRange[]): Set<string> => new Set(ranges.flatMap((g) => g.rows.flatMap((row) => g.cols.map((c) => `${row}/${c}`))));
  for (let run = 0; run < 300; run++) {
    const ranges = Array.from({ length: 1 + Math.floor(r() * 3) }, (): CellRange => ({
      rows: shuffle([0, 1, 2, 3, 4, 5], r).slice(0, 1 + Math.floor(r() * 5)),
      cols: shuffle(['a', 'b', 'c', 'd'], r).slice(0, 1 + Math.floor(r() * 3)),
    }));
    const sel = { ...EMPTY_SELECTION, ranges };
    const row = Math.floor(r() * 6);
    const col = ['a', 'b', 'c', 'd'][Math.floor(r() * 4)] as string;
    const want = cells(ranges);
    want.delete(`${row}/${col}`);
    const next = deselectCell(sel, row, col);
    assert.deepEqual(cells(next.ranges), want);
    for (const g of next.ranges) assert.ok(g.rows.length > 0 && g.cols.length > 0, 'no empty piece');
  }
});

test('a query selection takes a record out and puts it back, and holds no row ids', () => {
  const query = { sort: [], filters: {}, zone: 'UTC' };
  const all: GridQuerySelection = { all: { query, except: [] }, anchor: null, ranges: [] };
  assert.equal(all.ids, undefined, 'no ids to mistake for an empty selection');
  const one = flipExcept(all, 'b');
  assert.deepEqual(one.all.except, ['b']);
  assert.equal(one.anchor, 'b', 'the record taken out is the anchor of the next Shift range');
  const two = flipExcept(one, 'd');
  assert.deepEqual(two.all.except, ['b', 'd']);
  assert.deepEqual(flipExcept(two, 'b').all.except, ['d'], 'again puts it back');
  assert.deepEqual(two.all.query, query, 'the query is kept as it was given');
  assert.deepEqual(one.all.except, ['b'], 'the selection it came from is unchanged');
});

test('a plain id list selects rows, and a selection saved before 0.5 reads its ids from rows', () => {
  assert.deepEqual(selectionOf([1, 2]), { ids: [1, 2], anchor: 2, ranges: [] });
  assert.deepEqual(selectionOf({ rows: [1], anchor: 1, ranges: [] } as never), { ids: [1], anchor: 1, ranges: [] });
  const now = { ids: [3], anchor: null, ranges: [] };
  assert.equal(selectionOf(now), now);
});
