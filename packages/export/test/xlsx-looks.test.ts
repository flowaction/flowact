// Borders, alignment, italic, wrap, number format codes, formulas, a filter, lists, print titles and page setup: what the
// writer puts in the parts, read by Python's XML parser, in the order of elements the schema demands, and what comes back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currencyFormat, readXlsx, toCsv, toXlsx, type Cell, type CellStyle, type Sheet } from '@flowact/export';
import { NO_PYTHON, pythonSchemaOrder, pythonLooks, tempFile } from './oracle.ts';

const all = { full: true };
const line = { style: 'thin', color: '#808080' } as const;
const print = { titles: { rows: 2, cols: 1 }, size: 'A4', orientation: 'landscape', fit: { width: 1 }, margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5 } } as const;
const sheet: Sheet = {
  name: "It's a plan",
  columns: [{ width: 20 }, { formatCode: '0.0" h"' }, {}, {}],
  freeze: { rows: 1, cols: 1 },
  merges: [{ row: 0, col: 2, rows: 1, cols: 2 }],
  rows: [
    [{ value: 'Name', style: { bold: true, italic: true, border: { bottom: { style: 'double' } } } }, 'Hours', { value: 'State', style: { align: 'center', verticalAlign: 'center' } }, null],
    { cells: ['A', 1.5, 'Open', { value: 1234.5, style: { formatCode: currencyFormat('EUR', 'de-DE') } }], level: 0 },
    { cells: [{ value: 'long text', style: { wrap: true, verticalAlign: 'top' } }, 2, 'Done', { value: 10, style: { format: 'thousands', border: { left: line, right: line, top: line, bottom: line } } }], level: 1 },
    [{ value: 'Sum', style: { align: 'right' } }, { value: 3.5, formula: 'SUM(B2:B3)', style: { bold: true } }, { value: null, formula: 'IF(B4>3,"a & b","c")' }, { value: { y: 2026, m: 3, d: 4 }, formula: 'DATE(2026,3,4)' }],
  ],
  images: [{ png: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), row: 5, col: 0, width: 10, height: 10 }],
  autoFilter: { row: 0, col: 0, rows: 3, cols: 4 },
  validations: [
    { row: 1, col: 2, rows: 2, cols: 1, list: ['Open', 'Done'] },
    { row: 1, col: 1, rows: 2, cols: 1, list: [1, 1.5, 2] },
    { row: 1, col: 0, rows: 2, cols: 1, list: ['A, B', 'x'.repeat(300), '=1', '7'] },
  ],
  print,
};

test('every look of a sheet stands in its part, in the order the schema demands', { skip: NO_PYTHON }, async () => {
  const noted: Sheet = { ...sheet, rows: [...sheet.rows, [{ value: null, note: { text: 'n' } }]] };
  const path = tempFile('looks.xlsx', await toXlsx({ sheets: [noted, { name: 'Plain', rows: [['x']], print: { orientation: 'portrait' } }] }));
  assert.deepEqual(pythonSchemaOrder(path), []);
  const { cells, names, sheets, calc } = pythonLooks(path);
  assert.deepEqual(cells.A1, { font: ['b', 'i', 'sz', 'name', 'family'], border: { bottom: ['double', null] }, align: null, code: null, f: null, v: '0', t: 's' });
  assert.equal(cells.B2!.code, '0.0" h"');
  assert.deepEqual(cells.C1!.align, { horizontal: 'center', vertical: 'center' });
  assert.equal(cells.D2!.code, '#,##0.00"\u00a0€"');
  assert.deepEqual(cells.A3!.align, { vertical: 'top', wrapText: '1' });
  assert.deepEqual(cells.D3!.border, Object.fromEntries(['left', 'right', 'top', 'bottom'].map((s) => [s, ['thin', 'FF808080']])));
  assert.deepEqual([cells.B4!.f, cells.B4!.v, cells.B4!.code], ['SUM(B2:B3)', '3.5', '0.0" h"']);
  assert.deepEqual([cells.C4!.f, cells.C4!.v, cells.C4!.t], ['IF(B4>3,"a & b","c")', null, 'n']);
  assert.deepEqual([cells.D4!.f, cells.D4!.v, cells.D4!.t], ['DATE(2026,3,4)', '46085', 'n']);
  assert.equal(calc, '1', 'a file with a formula is calculated when it is opened');
  assert.deepEqual(names, [
    ['_xlnm._FilterDatabase', '0', '1', "'It''s a plan'!$A$1:$D$3"],
    ['_xlnm.Print_Titles', '0', null, "'It''s a plan'!$A:$A,'It''s a plan'!$1:$2"],
  ]);
  assert.deepEqual(sheets.map((s) => [s.name, s.state]), [["It's a plan", null], ['Plain', null], ['flowact_lists', 'hidden']]);
  const [first, second] = sheets;
  assert.equal(first!.autoFilter, 'A1:D3');
  assert.deepEqual(first!.validations, [['C2:C3', '"Open,Done"'], ['B2:B3', '"1,1.5,2"'], ['A2:A3', 'flowact_lists!$A$1:$A$4']]);
  assert.deepEqual(first!.pageSetup, { paperSize: '9', fitToWidth: '1', fitToHeight: '0', orientation: 'landscape' });
  assert.deepEqual(first!.margins, { left: '0.25', right: '0.25', top: '0.5', bottom: '0.5', header: '0.3', footer: '0.3' });
  assert.equal(first!.fitToPage, '1');
  assert.deepEqual([second!.pageSetup, second!.fitToPage], [{ orientation: 'portrait' }, null]);
});

test('readXlsx: with full the sheet comes back as it was written, the sheet of long lists left out', async () => {
  const bytes = await toXlsx({ sheets: [sheet, { name: 'Plain', rows: [['a\nb', { value: 'c\nd', style: { italic: true } }]] }] });
  const [first, second, ...rest] = (await readXlsx(bytes, all)).sheets;
  assert.deepEqual(rest, []);
  const { rows, ...others } = sheet;
  const [head, , state] = rows[0] as readonly Cell[];
  // A column's code comes back on its cells, as its format does.
  assert.deepEqual(first!.rows, [
    [head!, { value: 'Hours', style: { formatCode: '0.0" h"' } }, state!],
    ['A', { value: 1.5, style: { formatCode: '0.0" h"' } }, 'Open', { value: 1234.5, style: { formatCode: '#,##0.00"\u00a0€"' } }],
    { cells: [{ value: 'long text', style: { wrap: true, verticalAlign: 'top' } }, { value: 2, style: { formatCode: '0.0" h"' } }, 'Done', { value: 10, style: { format: 'thousands', border: { left: line, right: line, top: line, bottom: line } } }], level: 1 },
    [{ value: 'Sum', style: { align: 'right' } }, { value: 3.5, formula: 'SUM(B2:B3)', style: { bold: true, formatCode: '0.0" h"' } }, { value: null, formula: 'IF(B4>3,"a & b","c")' }, { value: { y: 2026, m: 3, d: 4 }, formula: 'DATE(2026,3,4)' }],
  ]);
  assert.deepEqual({ ...first, rows: 0, columns: 0 }, { ...others, rows: 0, columns: 0 });
  assert.deepEqual(second!.rows, [['a\nb', { value: 'c\nd', style: { italic: true } }]], 'a line break wraps by itself');
  const again = await toXlsx({ sheets: (await readXlsx(bytes, all)).sheets });
  assert.deepEqual((await readXlsx(again, all)).sheets[0]!.validations, sheet.validations, 'and written again it has one sheet of lists');
});

test('readXlsx: without full a cell has what it had before', async () => {
  const [first] = (await readXlsx(await toXlsx({ sheets: [sheet] }))).sheets;
  const cells = first!.rows.map((r) => ('cells' in r ? r.cells : r));
  assert.deepEqual(cells[1], ['A', 1.5, 'Open', 1234.5]);
  assert.deepEqual(cells[3], ['Sum', { value: 3.5, style: { bold: true } }, null, { y: 2026, m: 3, d: 4 }]);
});

test('text that looks like a formula is text, and only `formula` is one', async () => {
  const texts = ['=1+1', '+49 30', '-x', '@SUM(A1)', '=cmd|\' /C calc\'!A0'];
  const bytes = await toXlsx({ sheets: [{ name: 'T', rows: [texts, [{ value: '=2', formula: '=1+1' }]] }] }, { compression: 'store' });
  const xml = new TextDecoder().decode(bytes);
  assert.equal(xml.match(/<f>/g)?.length, 1);
  assert.match(xml, /<f>1\+1<\/f><v>=2<\/v>/, 'a leading = is taken off, since a file holds none');
  assert.deepEqual((await readXlsx(bytes, all)).sheets[0]!.rows, [texts, [{ value: '=2', formula: '1+1' }]]);
  assert.equal(toCsv([[{ value: '=2', formula: '1+1' }, { value: 2, formula: '1+1' }]]), `"'=2",2\r\n`, 'CSV has the value');
});

test('what Excel would refuse is refused before the file is made', async () => {
  const bad = async (part: Partial<Sheet>, why: RegExp) => assert.rejects(toXlsx({ sheets: [{ name: 'S', rows: [['x']], ...part }] }), (e: unknown) => e instanceof RangeError && why.test(e.message));
  const styled = (style: object): Partial<Sheet> => ({ rows: [[{ value: 1, style: style as CellStyle }]] });
  await bad(styled({ border: { left: { style: 'wavy' } } }), /border style/);
  await bad(styled({ border: { left: { style: 'thin', color: 'red' } } }), /#rrggbb/);
  await bad(styled({ align: 'start' }), /align/);
  await bad(styled({ verticalAlign: 'middle' }), /verticalAlign/);
  for (const formatCode of ['', '0 "h', '[Red', '0;0;0;0;0', '0\n', '0'.repeat(256)]) await bad(styled({ formatCode }), /number format code/);
  await bad({ rows: [[{ value: 1, formula: '=' }]] }, /formula/);
  await bad({ rows: [[{ value: 1, formula: '1'.repeat(8193) }]] }, /formula/);
  await bad({ autoFilter: { row: 0, col: 0, rows: 0, cols: 1 } }, /autoFilter rows/);
  await bad({ validations: [{ row: 0, col: 0, rows: 1, cols: 1, list: [] }] }, /at least one value/);
  await bad({ print: { margins: { left: -1 } } }, /margin/);
  await bad({ print: { size: 'B9' as 'A4' } }, /paper size/);
  await bad({ print: { fit: { width: 1.5 } } }, /fit\.width/);
  await bad({ print: { titles: { rows: -1 } } }, /titles\.rows/);
  await bad({ rows: [[...Array<null>(16_384).fill(null), { value: 1, formula: 'A1' }]] }, /has a formula and more than/);
  for (const formatCode of ['[h]:mm;@', '#,##0.00\\ "kr"', '_-* #,##0.00_-;[Red]-#,##0', '[$-409]d mmm yyyy', '[>=1000]0,"k";0']) await toXlsx({ sheets: [{ name: 'S', rows: [], ...styled({ formatCode }) }] });
});

test('a filter and a list of a wide sheet are cut at the edges of its bands', async () => {
  const wide: Sheet = { name: 'W', rows: [Array.from({ length: 16_386 }, (_, c) => c)], freeze: { cols: 1 }, autoFilter: { row: 0, col: 0, rows: 1, cols: 16_385 }, validations: [{ row: 0, col: 16_385, rows: 1, cols: 1, list: ['a'] }] };
  const [a, b] = (await readXlsx(await toXlsx({ sheets: [wide] }))).sheets;
  assert.deepEqual([a!.autoFilter, a!.validations], [{ row: 0, col: 0, rows: 1, cols: 16_384 }, undefined]);
  assert.deepEqual([b!.autoFilter, b!.validations], [{ row: 0, col: 0, rows: 1, cols: 2 }, [{ row: 0, col: 2, rows: 1, cols: 1, list: ['a'] }]]);
});

test('currencyFormat: the sign, its place, the decimals and the minus are those of the locale', () => {
  assert.equal(currencyFormat('USD', 'en-US'), '"$"#,##0.00');
  assert.equal(currencyFormat('EUR', 'de-DE'), '#,##0.00"\u00a0€"');
  assert.equal(currencyFormat('EUR', 'nl-NL'), '"€\u00a0"#,##0.00;"€\u00a0-"#,##0.00');
  assert.equal(currencyFormat('KRW', 'ko-KR'), '"₩"#,##0');
  assert.match(currencyFormat('KWD', 'ar-KW'), /#,##0\.000/);
  assert.throws(() => currencyFormat('euro', 'de-DE'), RangeError);
});
