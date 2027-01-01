import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import {
  columnLetter,
  crc32,
  dateFromSerial,
  dateSerial,
  readXlsx,
  sheetNames,
  toXlsx,
  unzip,
  zip,
  type Cell,
  type CellValue,
  type MergeRange,
  type Row,
  type Sheet,
  type SheetImage,
} from '@flowact/export';
import { NO_PYTHON, NO_UNZIP, pick, python, pythonReadXlsx, rng, tempFile, unescapeOoxml, unzipTest, type ReadCell } from './oracle.ts';

test('columnLetter: equals a brute-force bijective base-26 counter for 1..20000', () => {
  const digits = [0];
  for (let n = 1; n <= 20_000; n++) {
    assert.equal(columnLetter(n - 1), digits.map((d) => String.fromCharCode(65 + d)).join(''), `column ${n}`);
    let i = digits.length - 1;
    while (i >= 0 && digits[i] === 25) digits[i--] = 0;
    if (i < 0) digits.unshift(0);
    else digits[i]!++;
  }
  assert.throws(() => columnLetter(-1), RangeError);
});

test('dateSerial: Excel 1900 system vectors, including the phantom 1900-02-29', () => {
  const cases: [number, number, number, number | null][] = [
    [1900, 1, 1, 1],
    [1900, 2, 28, 59],
    [1900, 3, 1, 61],
    [1970, 1, 1, 25569],
    [2024, 2, 29, 45351],
    [9999, 12, 31, 2958465],
    [1899, 12, 31, null],
    [10000, 1, 1, null],
  ];
  for (const [y, m, d, serial] of cases) assert.equal(dateSerial({ y, m, d }), serial, `${y}-${m}-${d}`);
  for (const bad of [{ y: 2023, m: 2, d: 29 }, { y: 2024, m: 13, d: 1 }, { y: 2024, m: 1, d: 0 }, { y: 2024.5, m: 1, d: 1 }]) {
    assert.throws(() => dateSerial(bad), RangeError);
  }
});

test('dateFromSerial: inverts dateSerial on every serial Excel can show', () => {
  for (let serial = 1; serial <= 2_958_465; serial++) {
    const date = dateFromSerial(serial);
    if (serial === 60) assert.equal(date, null, 'the phantom 1900-02-29');
    else assert.equal(dateSerial(date!), serial);
  }
  for (const bad of [0, -1, 60.5, 1.5, 2_958_466, NaN, Infinity]) assert.equal(dateFromSerial(bad), null, String(bad));
});

test('sheetNames: Excel rules on random names', () => {
  assert.deepEqual(sheetNames(['a/b', "'q'", '', 'Data', 'DATA', 'x'.repeat(40), 'x'.repeat(40), 'History']), [
    'a_b',
    'q',
    'Sheet3',
    'Data',
    'DATA (2)',
    'x'.repeat(31),
    `${'x'.repeat(27)} (2)`,
    'Sheet8',
  ]);
  const rand = rng(3);
  const atoms = ['a', 'B', "'", ':', '\\', '/', '?', '*', '[', ']', ' ', '\u0001', '\uD55C', '\u{1F600}', 'Sheet1'];
  for (let round = 0; round < 300; round++) {
    const raw = Array.from({ length: 1 + Math.floor(rand() * 6) }, () => Array.from({ length: Math.floor(rand() * 20) }, () => pick(rand, atoms)).join(''));
    const names = sheetNames(raw);
    assert.equal(new Set(names.map((n) => n.toLowerCase())).size, names.length, 'unique ignoring case');
    for (const n of names) {
      assert.ok(n.length >= 1 && n.length <= 31, n);
      assert.ok(!/[\\/?*:[\]\u0000-\u001f\uFFFE\uFFFF]/.test(n), n);
      assert.ok(!n.startsWith("'") && !n.endsWith("'"), n);
      assert.ok(!/[\ud800-\udbff]$/.test(n), 'no split surrogate pair');
    }
  }
});

/** What the reader should see for one written cell; null for no `<c>` element. */
function expected(value: CellValue): { t: string; v: string } | null {
  if (value === null) return null;
  if (typeof value === 'string') return { t: 's', v: value.length > 32767 ? value.slice(0, 32767) : value };
  if (typeof value === 'boolean') return { t: 'b', v: value ? '1' : '0' };
  if (typeof value === 'number') return Number.isFinite(value) ? { t: 'n', v: String(value) } : { t: 'e', v: '#NUM!' };
  return { t: 'n', v: String(dateSerial(value)) };
}

function sameCell(read: ReadCell | undefined, value: CellValue, at: string) {
  const want = expected(value);
  if (want === null) return assert.equal(read, undefined, at);
  assert.ok(read, `${at} missing`);
  assert.equal(read.t, want.t, at);
  if (want.t === 'n') assert.ok(Object.is(Number(read.v), Number(want.v)) || (Number(want.v) === 0 && Number(read.v) === 0), `${at}: ${read.v} vs ${want.v}`);
  else assert.equal(want.t === 's' ? unescapeOoxml(read.v ?? '') : read.v, want.v, at);
}

const STRING_ATOMS = [
  'a',
  ' ',
  '&',
  '<',
  '>',
  '"',
  "'",
  '\t',
  '\n',
  '\r',
  '\r\n',
  '_x0041_',
  '_x00',
  '_',
  '\uFFFE',
  '\uFFFF',
  '\uD55C\uAE00',
  '\u{1F600}',
  ']]>',
  ...Array.from({ length: 32 }, (_, i) => String.fromCharCode(i)),
];

function randomValue(rand: () => number): CellValue {
  const k = rand();
  if (k < 0.1) return null;
  if (k < 0.3) {
    const pool = [0, -0, 1, -1, 0.1, 1 / 3, Number.MAX_VALUE, -Number.MAX_VALUE, Number.MIN_VALUE, Number.EPSILON, 2 ** 53, 1e-300, 1e21, 123456789.125];
    return rand() < 0.5 ? pick(rand, pool) : (rand() - 0.5) * 10 ** Math.floor(rand() * 600 - 300);
  }
  if (k < 0.35) return rand() < 0.5;
  if (k < 0.4) return { y: 1900 + Math.floor(rand() * 8100), m: 1 + Math.floor(rand() * 12), d: 1 + Math.floor(rand() * 28) };
  return Array.from({ length: Math.floor(rand() * 8) }, () => pick(rand, STRING_ATOMS)).join('');
}

const valueOf = (cell: Cell): CellValue => (cell !== null && typeof cell === 'object' && 'value' in cell ? cell.value : cell);
const cellsOf = (row: Row) => ('cells' in row ? row.cells : row);

function assertReadsBack(sheets: readonly Sheet[], book: ReturnType<typeof pythonReadXlsx>) {
  assert.deepEqual(
    book.sheets.map((s) => unescapeOoxml(s.name)),
    sheetNames(sheets.map((s) => s.name)),
  );
  sheets.forEach((sheet, si) => {
    const byRow = new Map(book.sheets[si]!.rows.map((r) => [r.r, r.cells]));
    sheet.rows.forEach((row, r) => {
      const cells = cellsOf(row);
      const read = byRow.get(r + 1) ?? {};
      assert.equal(Object.keys(read).length, cells.filter((c) => valueOf(c) !== null || c !== valueOf(c)).length, `row ${r + 1} cell count`);
      cells.forEach((cell, c) => {
        const at = `${sheet.name}!${columnLetter(c)}${r + 1}`;
        if (cell === valueOf(cell) || valueOf(cell) !== null) sameCell(read[columnLetter(c) + (r + 1)], valueOf(cell), at);
        else assert.equal(read[columnLetter(c) + (r + 1)]?.v, null, `${at}: a styled empty cell is written without a value`);
      });
    });
  });
}

test('xlsx: random cells read back equal through an independent XML reader', { skip: NO_PYTHON || NO_UNZIP }, async () => {
  const rand = rng(4);
  for (let round = 0; round < 20; round++) {
    const sheets: Sheet[] = Array.from({ length: 1 + Math.floor(rand() * 3) }, (_, s) => ({
      name: `S${s} ${pick(rand, STRING_ATOMS)}`,
      rows: Array.from({ length: Math.floor(rand() * 30) }, () => Array.from({ length: Math.floor(rand() * 30) }, () => randomValue(rand))),
    }));
    const compression = round % 2 ? 'store' : 'deflate';
    const path = tempFile('r.xlsx', await toXlsx({ sheets }, { compression }));
    const z = unzipTest(path);
    assert.ok(z.ok, z.output);
    assertReadsBack(sheets, pythonReadXlsx(path));
  }
});

test('xlsx: xml:space="preserve" marks exactly the shared strings with edge whitespace', { skip: NO_PYTHON }, async () => {
  const rand = rng(7);
  const atoms = ['a', ' ', '\t', '\n', '\r', '\u00A0', '\u3000', 'b c', '&'];
  const values = Array.from({ length: 400 }, () => Array.from({ length: Math.floor(rand() * 5) }, () => pick(rand, atoms)).join(''));
  const path = tempFile('w.xlsx', await toXlsx({ sheets: [{ name: 'W', rows: values.map((v) => [v]) }] }));
  const xml = python('import sys, zipfile\nsys.stdout.write(zipfile.ZipFile(sys.argv[1]).read("xl/sharedStrings.xml").decode())', [path]);
  const items = [...xml.matchAll(/<si><t( xml:space="preserve")?>(.*?)<\/t><\/si>/gs)];
  assert.equal(items.length, new Set(values).size);
  for (const [, preserve, raw] of items) {
    const text = raw!.replaceAll('&#13;', '\r').replaceAll('&amp;', '&');
    assert.equal(preserve !== undefined, /^\s|\s$/.test(text), JSON.stringify(text));
  }
  assert.ok(items.some(([, p]) => p) && items.some(([, p]) => !p), 'both kinds occur');
});

test('xlsx: long text is kept up to the Excel cell limit of 32767 characters', { skip: NO_PYTHON }, async () => {
  const sheets: Sheet[] = [{ name: 'Long', rows: [['y'.repeat(32767), 'z'.repeat(100_000), 'a'.repeat(32766) + '\u{1F600}']] }];
  const book = pythonReadXlsx(tempFile('l.xlsx', await toXlsx({ sheets })));
  const cells = book.sheets[0]!.rows[0]!.cells;
  assert.equal(cells.A1!.v, 'y'.repeat(32767));
  assert.equal(cells.B1!.v, 'z'.repeat(32767));
  assert.equal(cells.C1!.v, 'a'.repeat(32766), 'a surrogate pair is never split');
});

test('xlsx: parts, styles, freeze, merges, column formats', { skip: NO_PYTHON || NO_UNZIP }, async () => {
  const sheet: Sheet = {
    name: 'Report',
    freeze: { rows: 1, cols: 2 },
    columns: [{ width: 30 }, { format: 'decimal' }, { format: 'percent', width: 8.5 }],
    merges: [{ row: 0, col: 0, rows: 1, cols: 2 }],
    rows: [
      [{ value: 'Title', style: { bold: true } }, { value: null, style: { bold: true } }, { value: 'Share', style: { bold: true } }],
      ['a', 1.5, 0.25, { y: 2024, m: 1, d: 2 }, { value: 3, style: { format: 'thousands' } }, { value: 'x', style: { bold: true, format: 'text' } }],
    ],
  };
  const path = tempFile('s.xlsx', await toXlsx({ sheets: [sheet] }));
  assert.ok(unzipTest(path).ok);
  const book = pythonReadXlsx(path);
  assert.deepEqual(book.parts, [
    '[Content_Types].xml',
    '_rels/.rels',
    'xl/_rels/workbook.xml.rels',
    'xl/sharedStrings.xml',
    'xl/styles.xml',
    'xl/workbook.xml',
    'xl/worksheets/sheet1.xml',
  ]);
  const read = book.sheets[0]!;
  const style = (ref: string) => {
    const c = read.rows.flatMap((r) => Object.entries(r.cells)).find(([k]) => k === ref)![1];
    return [c.numFmt, c.bold];
  };
  assert.deepEqual(style('A1'), [0, true]);
  assert.deepEqual(style('B1'), [2, true], 'a styled empty cell is written so the merged header keeps its style');
  assert.deepEqual(style('A2'), [0, false]);
  assert.deepEqual(style('B2'), [2, false]);
  assert.deepEqual(style('C2'), [9, false]);
  assert.deepEqual(style('D2'), [164, false], 'a date cell defaults to yyyy-mm-dd');
  assert.deepEqual(style('E2'), [3, false]);
  assert.deepEqual(style('F2'), [49, true]);
  assert.deepEqual(read.merges, ['A1:B1']);
  assert.deepEqual(read.pane, { xSplit: '2', ySplit: '1', topLeftCell: 'C2', activePane: 'bottomRight', state: 'frozen' });
  assertReadsBack([sheet], book);
});

/** Independent check of styles.xml: per cell, its font `color` rgb and its fill pattern type and `fgColor` rgb. */
const CELL_COLORS = String.raw`
import sys, json, zipfile, xml.etree.ElementTree as ET
z = zipfile.ZipFile(sys.argv[1])
S = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
st = ET.fromstring(z.read('xl/styles.xml'))
fonts = [f.find(S + 'color') for f in st.find(S + 'fonts')]
fills = [f.find(S + 'patternFill') for f in st.find(S + 'fills')]
xfs = list(st.find(S + 'cellXfs'))
out = {}
for c in ET.fromstring(z.read('xl/worksheets/sheet1.xml')).iter(S + 'c'):
    xf = xfs[int(c.get('s', '0'))]
    font, fill = fonts[int(xf.get('fontId'))], fills[int(xf.get('fillId'))]
    fg = fill.find(S + 'fgColor')
    out[c.get('r')] = [None if font is None else font.get('rgb'), fill.get('patternType'), None if fg is None else fg.get('rgb')]
print(json.dumps(out))
`;

test('fill and font colors write and read back', { skip: NO_PYTHON }, async () => {
  const rows: Row[] = [
    [
      { value: 'Late', style: { bold: true, fill: '#ffeb9c', color: '#9c5700' } },
      { value: 3, style: { fill: '#ffeb9c', format: 'integer' } },
      { value: { y: 2024, m: 5, d: 1 }, style: { color: '#006100' } },
      { value: null, style: { fill: '#c6efce' } },
      'plain',
    ],
    [{ value: 'same', style: { bold: true, fill: '#ffeb9c', color: '#9c5700' } }, { value: 1, style: { bold: true } }],
  ];
  const bytes = await toXlsx({ sheets: [{ name: 'Colors', rows }] });
  assert.deepEqual((await readXlsx(bytes)).sheets[0]!.rows, rows, 'readXlsx returns every colour with the other style fields');

  const upper = await readXlsx(await toXlsx({ sheets: [{ name: 'U', rows: [[{ value: 'x', style: { fill: '#ABCDEF', color: '#00FF7f' } }]] }] }));
  assert.deepEqual(upper.sheets[0]!.rows, [[{ value: 'x', style: { fill: '#abcdef', color: '#00ff7f' } }]], 'colours read back lower-case');

  const seen = JSON.parse(python(CELL_COLORS, [tempFile('colors.xlsx', bytes)])) as Record<string, [string | null, string, string | null]>;
  assert.deepEqual(
    seen,
    {
      A1: ['FF9C5700', 'solid', 'FFFFEB9C'],
      B1: [null, 'solid', 'FFFFEB9C'],
      C1: ['FF006100', 'none', null],
      D1: [null, 'solid', 'FFC6EFCE'],
      E1: [null, 'none', null],
      A2: ['FF9C5700', 'solid', 'FFFFEB9C'],
      B2: [null, 'none', null],
    },
    'an independent reader finds an ARGB font colour and a solid pattern fill whose fgColor is the colour',
  );

  const one = (style: object) => toXlsx({ sheets: [{ name: 's', rows: [[{ value: 1, style }]] }] });
  for (const color of ['#abc', '#abcdef00', '#gggggg', '#12345']) {
    await assert.rejects(one({ fill: color }), RangeError, `fill ${color}`);
    await assert.rejects(one({ color }), RangeError, `color ${color}`);
  }
  // @ts-expect-error a CSS colour name is outside the closed style table
  assert.ok({ value: 1, style: { fill: 'red' } } satisfies Cell);
});

test('duration format writes numFmt [h]:mm and reads back', async () => {
  // 1d 4h of work at 8 h a day is 12 work hours: 720 minutes, 0.5 of a 24-hour day, which [h]:mm shows as 12:00.
  const rows: Row[] = [[{ value: 720 / 1440, style: { format: 'duration' } }, { value: 2190 / 1440, style: { bold: true, format: 'duration' } }]];
  const bytes = await toXlsx({ sheets: [{ name: 'D', rows }] });
  const archive = unzip(bytes);
  const styles = new TextDecoder().decode(await archive.read('xl/styles.xml'));
  assert.match(styles, /<numFmt numFmtId="166" formatCode="\[h\]:mm"\/>/, 'the custom elapsed-hours code sits at id 166');
  const xfs = [...styles.matchAll(/<xf numFmtId="(\d+)" fontId="(\d+)"/g)].slice(1).map((m) => [Number(m[1]), Number(m[2])]);
  const sheet = new TextDecoder().decode(await archive.read('xl/worksheets/sheet1.xml'));
  const ids = [...sheet.matchAll(/<c r="[A-Z]+1" s="(\d+)"><v>([^<]*)<\/v>/g)].map((m) => [xfs[Number(m[1])], m[2]]);
  assert.deepEqual(ids, [[[166, 0], '0.5'], [[166, 1], String(2190 / 1440)]], 'cells point at id 166, the value a day fraction');
  assert.deepEqual((await readXlsx(bytes)).sheets[0]!.rows, rows, 'readXlsx returns the duration format');

  // Another writer may give [h]:mm any custom id and any case.
  const names = archive.names;
  const foreign = await zip(
    await Promise.all(
      names.map(async (name) => {
        const data = (await archive.read(name))!;
        return { name, data: name === 'xl/styles.xml' ? new TextEncoder().encode(styles.replaceAll('numFmtId="166"', 'numFmtId="190"').replace('[h]:mm', '[H]:MM')) : data };
      }),
    ),
  );
  assert.deepEqual((await readXlsx(foreign)).sheets[0]!.rows, rows, '[H]:MM under id 190 reads as duration');
});

test('xlsx: outline levels hide exactly the rows under a collapsed group', { skip: NO_PYTHON }, async () => {
  const rand = rng(5);
  for (let round = 0; round < 30; round++) {
    const rows = Array.from({ length: 40 }, (_, i) => ({ cells: [`r${i}`], level: Math.floor(rand() * 4), collapsed: rand() < 0.3 }));
    const hidden = rows.map((row, i) => {
      for (let j = i - 1; j >= 0; j--) {
        if (rows[j]!.level < row.level && rows.slice(j + 1, i).every((k) => k.level > rows[j]!.level) && rows[j]!.collapsed) return true;
      }
      return false;
    });
    const read = pythonReadXlsx(tempFile('o.xlsx', await toXlsx({ sheets: [{ name: 'T', rows }] }))).sheets[0]!;
    assert.deepEqual(
      read.rows.map((r) => [Number(r.outlineLevel ?? 0), r.hidden === '1', r.collapsed === '1']),
      rows.map((r, i) => [r.level, hidden[i], r.collapsed]),
    );
    assert.equal(read.outlineLevelRow, Math.max(...rows.map((r) => r.level)) ? String(Math.max(...rows.map((r) => r.level))) : null);
  }
});

test('xlsx: rejects input Excel cannot represent', async () => {
  const one = (sheet: Partial<Sheet>) => toXlsx({ sheets: [{ name: 's', rows: [], ...sheet }] });
  await assert.rejects(toXlsx({ sheets: [] }), RangeError);
  await assert.rejects(one({ rows: [{ cells: ['a'], level: 8 }] }), RangeError);
  await assert.rejects(one({ rows: [[{ y: 2023, m: 2, d: 29 }]] }), RangeError);
  await assert.rejects(one({ merges: [{ row: 0, col: 16_383, rows: 1, cols: 2 }] }), RangeError, 'a merge past the last column');
  await assert.rejects(one({ rows: [[{ value: 1, style: { format: 'currency' as never } }]] }), RangeError);
  await assert.rejects(one({ merges: [{ row: 0, col: 0, rows: 2, cols: 2 }, { row: 1, col: 1, rows: 1, cols: 3 }] }), RangeError);
  await assert.rejects(one({ merges: [{ row: 0, col: 0, rows: 1, cols: 1 }] }), RangeError);
  await assert.rejects(one({ freeze: { rows: -1 } }), RangeError);
  await one({ merges: [{ row: 0, col: 0, rows: 2, cols: 2 }, { row: 2, col: 0, rows: 1, cols: 3 }] });
});

const values = (row: Row) => cellsOf(row).map(valueOf);

test('a sheet wider than 16,384 columns splits into column bands that repeat the frozen columns', async () => {
  const width = 2 + 40_000;
  const wide: Sheet = {
    name: 'Wide',
    freeze: { rows: 1, cols: 2 },
    columns: Array.from({ length: width }, (_, c) => ({ width: 1 + (c % 50) })),
    rows: [
      Array.from({ length: width }, (_, c) => `h${c}`),
      { cells: Array.from({ length: width }, (_, c) => c), level: 1 },
      ['short', 'row'],
    ],
  };
  const long: Sheet = { name: 'L'.repeat(40), rows: [Array.from({ length: 16_385 }, (_, c) => c)] };
  const narrow: Sheet = { name: 'Wide 2', rows: [['other']] };
  const book = await readXlsx(await toXlsx({ sheets: [wide, narrow, long] }));

  assert.deepEqual(
    book.sheets.map((s) => s.name),
    ['Wide 1', 'Wide 2', 'Wide 3', 'Wide 2 (2)', `${'L'.repeat(29)} 1`, `${'L'.repeat(29)} 2`],
    'band numbers survive the 31-character cap and band names stay unique in the workbook',
  );
  const bands = [
    [2, 16_384],
    [16_384, 32_766],
    [32_766, width],
  ] as const;
  bands.forEach(([from, to], b) => {
    const sheet = book.sheets[b]!;
    const pick = <T>(list: readonly T[]) => [...list.slice(0, 2), ...list.slice(from, to)];
    assert.deepEqual(sheet.rows.map(values), [pick(values(wide.rows[0]!)), pick(values(wide.rows[1]!)), ['short', 'row']], `band ${b + 1} cells`);
    assert.equal('cells' in sheet.rows[1]! && sheet.rows[1].level, 1, `band ${b + 1} keeps the outline level`);
    assert.deepEqual(sheet.columns, pick(wide.columns!), `band ${b + 1} column widths`);
    assert.deepEqual(sheet.freeze, { rows: 1, cols: 2 }, `band ${b + 1} freezes the repeated columns`);
  });
  assert.deepEqual(book.sheets[3]!.rows.map(values), [['other']]);
  assert.deepEqual(book.sheets[4]!.rows.map(values), [Array.from({ length: 16_384 }, (_, c) => c)], 'no frozen columns: the first band is the first 16,384');
  assert.deepEqual(book.sheets[5]!.rows.map(values), [[16_384]]);
});

test('merges crossing a band edge are cut per band', { skip: NO_PYTHON }, async () => {
  const width = 1 + 16_383 + 10;
  const sheet: Sheet = {
    name: 'M',
    freeze: { cols: 1 },
    rows: [Array.from({ length: width }, (_, c) => c)],
    merges: [
      { row: 0, col: 16_380, rows: 1, cols: 10 },
      { row: 1, col: 0, rows: 2, cols: 1 },
      { row: 3, col: 0, rows: 1, cols: width },
      { row: 4, col: 16_383, rows: 2, cols: 2 },
      { row: 6, col: 16_383, rows: 1, cols: 2 },
    ],
  };
  const book = pythonReadXlsx(tempFile('m.xlsx', await toXlsx({ sheets: [sheet] })));
  const last = columnLetter(16_383);
  assert.deepEqual(
    book.sheets.map((s) => s.merges),
    [
      [`${columnLetter(16_380)}1:${last}1`, 'A2:A3', `A4:${last}4`, `${last}5:${last}6`],
      ['B1:G1', 'A2:A3', 'A4:K4', 'B5:B6'],
    ],
    'each band keeps its piece of a crossing merge and the frozen-column merges; a one-cell piece is no merge',
  );
});

test('frozen columns that leave almost no band width are refused before any band is written', async () => {
  const sheet = (cols: number, width: number): Sheet => ({ name: 'F', freeze: { cols }, rows: [Array.from({ length: width }, (_, c) => c)] });
  await assert.rejects(toXlsx({ sheets: [sheet(16_380, 20_000)] }), (e) => e instanceof RangeError && /freezes 16380 columns.*at most 8192/.test(e.message));
  await assert.rejects(toXlsx({ sheets: [sheet(8_193, 16_385)] }), RangeError, 'one past half of the band width');
  const book = await readXlsx(await toXlsx({ sheets: [sheet(8_192, 8_192 + 3 * 8_192)] }));
  assert.equal(book.sheets.length, 3, 'half the band width frozen: every band still adds as many columns as it repeats');
  assert.equal((await readXlsx(await toXlsx({ sheets: [sheet(16_383, 16_384)] }))).sheets.length, 1, 'a sheet that fits keeps any freeze');
});

test('wide sheets sharing their first 29 characters keep every band number', async () => {
  const wide = (name: string): Sheet => ({ name, rows: [Array.from({ length: 16_385 }, () => 1)] });
  const names = async (sheets: Sheet[]) => (await readXlsx(await toXlsx({ sheets }))).sheets.map((s) => s.name);
  const a = 'A'.repeat(29);
  assert.deepEqual(await names([wide('A'.repeat(31)), wide(`${'A'.repeat(30)}B`)]), [`${a} 1`, `${a} 2`, `${'A'.repeat(25)} (2) 1`, `${'A'.repeat(25)} (2) 2`]);
  assert.deepEqual(await names([{ name: 'Wide 1', rows: [] }, wide('Wide')]), ['Wide 1', 'Wide (2) 1', 'Wide (2) 2'], 'one suffix for every band of a sheet');
});

test('a band cut keeps the (n) suffix whole', async () => {
  const sheets: Sheet[] = [{ name: 'A'.repeat(31), rows: [] }, { name: `${'A'.repeat(31)}B`, rows: [Array.from({ length: 16_385 }, () => 1)] }];
  const book = await readXlsx(await toXlsx({ sheets }));
  assert.deepEqual(book.sheets.map((s) => s.name), ['A'.repeat(31), `${'A'.repeat(25)} (2) 1`, `${'A'.repeat(25)} (2) 2`]);
  const wide = [Array.from({ length: 16_385 }, () => 1)];
  const tail23 = ` (${'9'.repeat(23)})`;
  for (const sheets of [
    [{ name: ` (${'9'.repeat(28)})`, rows: wide }],
    [{ name: `x${tail23} 1`, rows: [] }, { name: `x${tail23}`, rows: wide }],
  ]) {
    const names = (await readXlsx(await toXlsx({ sheets }))).sheets.map((s) => s.name);
    assert.ok(names.every((name) => name.length <= 31), `a tail longer than the room is cut too: ${JSON.stringify(names)}`);
    assert.equal(new Set(names.map((name) => name.toLowerCase())).size, names.length, JSON.stringify(names));
  }
});

test('overlapping merges are still refused', async () => {
  const overlap = (a: MergeRange, b: MergeRange) => a.row < b.row + b.rows && b.row < a.row + a.rows && a.col < b.col + b.cols && b.col < a.col + a.cols;
  const rand = rng(8);
  let refused = 0;
  for (let round = 0; round < 400; round++) {
    const at = rand() < 0.5 ? 0 : 20_000;
    const merges = Array.from({ length: 1 + Math.floor(rand() * 6) }, () => ({
      row: Math.floor(rand() * 6),
      col: at + Math.floor(rand() * 6),
      rows: 1 + Math.floor(rand() * 3),
      cols: 2 + Math.floor(rand() * 3),
    }));
    const expected = merges.some((m, i) => merges.slice(0, i).some((o) => overlap(m, o)));
    const write = toXlsx({ sheets: [{ name: 'O', rows: [Array.from({ length: 20_010 }, () => 1)], merges }] });
    if (expected) {
      refused++;
      await assert.rejects(write, /merge ranges overlap/, JSON.stringify(merges));
    } else await write;
  }
  assert.ok(refused > 50 && refused < 350, `both outcomes occur: ${refused} refused`);
});

/** An RGB PNG of the given size: a horizontal gradient from `from` to `to`, so Excel shows which image is which. */
function png(width: number, height: number, from: readonly number[], to: readonly number[]): Uint8Array {
  const chunk = (type: string, data: Uint8Array) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    out.set(data, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const line = [0, ...Array.from({ length: width }, (_, x) => from.map((f, k) => Math.round(f + ((to[k]! - f) * x) / Math.max(1, width - 1)))).flat()];
  const raw = new Uint8Array(Array.from({ length: height }, () => line).flat());
  return new Uint8Array(
    Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array())]),
  );
}

/**
 * Independent check of the drawing parts with Python's zipfile and xml.etree: per sheet, the pictures its drawing
 * relationship leads to, each as its anchor cell, extent in EMU, alt text, image content type, and image bytes in hex.
 */
const DRAWINGS = String.raw`
import sys, json, posixpath, zipfile, xml.etree.ElementTree as ET
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
CT = '{http://schemas.openxmlformats.org/package/2006/content-types}'
REL = '{http://schemas.openxmlformats.org/package/2006/relationships}'
XDR = '{http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing}'
A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
S = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
types = ET.fromstring(z.read('[Content_Types].xml'))
defaults = {d.get('Extension'): d.get('ContentType') for d in types.iter(CT + 'Default')}
overrides = {o.get('PartName'): o.get('ContentType') for o in types.iter(CT + 'Override')}
def content_type(part):
    return overrides.get('/' + part) or defaults.get(part.rsplit('.', 1)[-1])
def rels(part):
    d, f = posixpath.split(part)
    name = posixpath.join(d, '_rels', f + '.rels')
    if name not in z.namelist(): return {}
    return {r.get('Id'): (r.get('Type').rsplit('/', 1)[-1], posixpath.normpath(posixpath.join(d, r.get('Target')))) for r in ET.fromstring(z.read(name)).iter(REL + 'Relationship')}
out = []
book = rels('xl/workbook.xml')
for sheet in ET.fromstring(z.read('xl/workbook.xml')).iter(S + 'sheet'):
    part = book[sheet.get(R + 'id')][1]
    ws = ET.fromstring(z.read(part))
    pics = []
    for d in ws.iter(S + 'drawing'):
        kind, drawing = rels(part)[d.get(R + 'id')]
        assert kind == 'drawing' and content_type(drawing) == 'application/vnd.openxmlformats-officedocument.drawing+xml', (kind, drawing)
        targets = rels(drawing)
        root = ET.fromstring(z.read(drawing))
        assert root.tag == XDR + 'wsDr'
        for anchor in root:
            assert anchor.tag == XDR + 'oneCellAnchor', anchor.tag
            assert [c.tag for c in anchor] == [XDR + 'from', XDR + 'ext', XDR + 'pic', XDR + 'clientData']
            f = anchor.find(XDR + 'from')
            assert [c.tag for c in f] == [XDR + n for n in ('col', 'colOff', 'row', 'rowOff')]
            pic = anchor.find(XDR + 'pic')
            assert [c.tag for c in pic] == [XDR + 'nvPicPr', XDR + 'blipFill', XDR + 'spPr']
            ext = anchor.find(XDR + 'ext')
            assert pic.find(XDR + 'spPr/' + A + 'xfrm/' + A + 'ext').attrib == ext.attrib
            kind, image = targets[pic.find(XDR + 'blipFill/' + A + 'blip').get(R + 'embed')]
            assert kind == 'image'
            pics.append({'row': int(f.find(XDR + 'row').text), 'col': int(f.find(XDR + 'col').text), 'cx': int(ext.get('cx')), 'cy': int(ext.get('cy')),
                         'alt': pic.find(XDR + 'nvPicPr/' + XDR + 'cNvPr').get('descr'), 'type': content_type(image), 'hex': z.read(image).hex()})
    out.append(pics)
print(json.dumps(out))
`;

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

test('a PNG image writes a drawing part and reads back', { skip: NO_PYTHON || NO_UNZIP }, async () => {
  const red = png(120, 60, [255, 0, 0], [255, 200, 200]);
  const blue = png(40, 40, [0, 0, 255], [0, 200, 255]);
  const images: SheetImage[] = [
    { png: red, row: 1, col: 3, width: 240, height: 120, alt: 'Sales <by> "month" & tab\there\nnext line \u0001 _x0041_' },
    { png: blue, row: 0, col: 0, width: 40, height: 40 },
  ];
  const sheets: Sheet[] = [
    { name: 'Chart', rows: [['Month', 'Sales'], ['Jan', 3]], images },
    { name: 'Plain', rows: [['no images']] },
    { name: 'Again', rows: [], images: [{ png: red, row: 5, col: 2, width: 60, height: 30, alt: 'second sheet' }] },
  ];
  const bytes = await toXlsx({ sheets });
  const path = tempFile('img.xlsx', bytes);
  assert.ok(unzipTest(path).ok);

  const read = await readXlsx(bytes);
  assert.deepEqual(
    read.sheets.map((s) => s.images),
    [images, undefined, sheets[2]!.images],
    'readXlsx returns each sheet its images with the same bytes, cell, size, and alt text',
  );
  assert.deepEqual(read.sheets[0]!.rows, sheets[0]!.rows);

  const drawn = JSON.parse(python(DRAWINGS, [path])) as { row: number; col: number; cx: number; cy: number; alt: string | null; type: string; hex: string }[][];
  const want = (list: readonly SheetImage[] = []) =>
    list.map((i) => ({ row: i.row, col: i.col, cx: i.width * 9525, cy: i.height * 9525, alt: i.alt ?? null, type: 'image/png', hex: hex(i.png) }));
  assert.deepEqual(
    drawn.map((pics) => pics.map((p) => ({ ...p, alt: p.alt === null ? null : unescapeOoxml(p.alt) }))),
    sheets.map((s) => want(s.images)),
    'an independent reader finds each picture through the sheet and drawing relationships with its PNG content type',
  );
});

test('images go to the column band that holds their anchor column', async () => {
  const width = 1 + 40_000;
  const image = (col: number): SheetImage => ({ png: png(2, 2, [0, 0, 0], [255, 255, 255]), row: 1, col, width: 20, height: 10, alt: `at ${col}` });
  const sheet: Sheet = {
    name: 'W',
    freeze: { cols: 1 },
    rows: [Array.from({ length: width }, (_, c) => c)],
    images: [image(0), image(5), image(16_383), image(16_384), image(40_000)],
  };
  const book = await readXlsx(await toXlsx({ sheets: [sheet] }));
  assert.deepEqual(
    book.sheets.map((s) => (s.images ?? []).map((i) => [i.alt, i.col])),
    [
      [
        ['at 0', 0],
        ['at 5', 5],
        ['at 16383', 16_383],
      ],
      [['at 16384', 1]],
      [['at 40000', 1 + 40_000 - 32_767]],
    ],
    'a frozen-column image stays in the first band only; others move with their column',
  );
});

test('images Excel cannot show are refused', async () => {
  const ok: SheetImage = { png: png(1, 1, [0, 0, 0], [0, 0, 0]), row: 0, col: 0, width: 1, height: 1 };
  const one = (image: Partial<SheetImage>) => toXlsx({ sheets: [{ name: 's', rows: [], images: [{ ...ok, ...image }] }] });
  await one({});
  await one({ col: 16_383, row: 1_048_575 });
  await assert.rejects(one({ png: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]) }), /PNG/, 'JPEG bytes');
  await assert.rejects(one({ width: 0 }), RangeError);
  await assert.rejects(one({ height: 1.5 }), RangeError);
  await assert.rejects(one({ col: 16_384 }), RangeError);
  await assert.rejects(one({ row: -1 }), RangeError);
});

test('xlsx: 100,000 rows x 20 columns', { skip: NO_UNZIP || NO_PYTHON, timeout: 120_000 }, async (t) => {
  const rand = rng(6);
  const words = Array.from({ length: 5000 }, (_, i) => `item ${i} ${'\uD55C\uAE00'.repeat(i % 3)}`);
  const rows: Row[] = Array.from({ length: 100_000 }, (_, r) =>
    r === 0
      ? Array.from({ length: 20 }, (_, c) => ({ value: `Column ${c}`, style: { bold: true } }))
      : { level: r % 10 === 1 ? 0 : 1, cells: Array.from({ length: 20 }, (_, c) => (c % 4 === 0 ? pick(rand, words) : c % 4 === 1 ? rand() * 1e6 : c % 4 === 2 ? { y: 2020, m: 1 + (r % 12), d: 1 + (c % 28) } : r % 2 === 0)) },
  );
  const start = performance.now();
  const data = await toXlsx({ sheets: [{ name: 'Big', rows, freeze: { rows: 1 } }] });
  const ms = performance.now() - start;
  t.diagnostic(`100000 x 20: ${ms.toFixed(0)} ms, ${(data.length / 1e6).toFixed(2)} MB`);
  const path = tempFile('big.xlsx', data);
  const z = unzipTest(path);
  assert.ok(z.ok, z.output);
  const book = pythonReadXlsx(path);
  assert.equal(book.sheets[0]!.rows.length, 100_000);
  const last = book.sheets[0]!.rows[99_999]!.cells;
  sameCell(last.A100000, valueOf(cellsOf(rows[99_999]!)[0]!), 'A100000');
  sameCell(last.T100000, valueOf(cellsOf(rows[99_999]!)[19]!), 'T100000');
});

test('xlsx: a text with a line break wraps, with or without colours, and other cells do not', async () => {
  const bytes = await toXlsx({ sheets: [{ name: 'S', rows: [['one\ntwo', 'one line', { value: 'a\r\nb', style: { bold: true, fill: '#ffeeaa' } }, 7]] }] });
  const archive = unzip(bytes);
  const part = async (name: string) => new TextDecoder().decode(await archive.read(name));
  const xfs = [...(await part('xl/styles.xml')).split('<cellXfs')[1]!.matchAll(/<xf [^>]*?(?:\/>|>.*?<\/xf>)/g)].map((m) => m[0]);
  const wraps = [...(await part('xl/worksheets/sheet1.xml')).matchAll(/<c r="\w+"(?: s="(\d+)")?/g)].map((m) => /<alignment[^>]* wrapText="1"/.test(xfs[Number(m[1] ?? 0)]!));
  assert.deepEqual(wraps, [true, false, true, false]);
});

test('a note writes a comment and its box, and reads back on its cell', async () => {
  const sheets: Sheet[] = [
    { name: 'Notes', images: [{ png: png(4, 4, [0, 0, 0], [0, 0, 0]), row: 0, col: 5, width: 4, height: 4 }], rows: [
      [{ value: 'a', note: { text: 'Two\nlines & <tags> _x0041_ ', author: 'Ana "A"' } }, 1],
      { cells: [null, { value: 2, style: { bold: true }, note: { text: 'bold' } }], level: 1 },
      [],
      [null, null, { value: null, note: { text: 'an empty cell', author: 'Ana "A"' } }],
    ] },
    { name: 'None', rows: [['x']] },
    { name: 'Many', rows: Array.from({ length: 1500 }, (_, i) => [{ value: i, note: { text: `n${i}` } }]) },
  ];
  const bytes = await toXlsx({ sheets });
  assert.deepEqual((await readXlsx(bytes)).sheets, sheets);
  const archive = unzip(bytes);
  assert.deepEqual(archive.names.filter((n) => /comments|vml/.test(n)).sort(), ['xl/comments1.xml', 'xl/comments3.xml', 'xl/drawings/vmlDrawing1.vml', 'xl/drawings/vmlDrawing3.vml']);
  const part = async (name: string) => new TextDecoder().decode((await archive.read(name))!);
  const ids = (await Promise.all([1, 3].map((i) => part(`xl/drawings/vmlDrawing${i}.vml`)))).flatMap((x) => [...x.matchAll(/<v:shape id="_x0000_s(\d+)"/g)].map((m) => Number(m[1])));
  assert.equal(new Set(ids).size, 1503, 'every box of the workbook has an id of its own');
  assert.match(await part('xl/drawings/vmlDrawing3.vml'), /idmap v:ext="edit" data="2,3"/);
  assert.match(await part('xl/worksheets/sheet1.xml'), /<drawing r:id="rId1"\/><legacyDrawing r:id="rId2"\/><\/worksheet>$/);
});

test('a comments part that names cells far outside the sheet stops at maxCells', async () => {
  const far = await toXlsx({ sheets: [{ name: 'S', rows: [[{ value: 1, note: { text: 'far' } }]] }] });
  const archive = unzip(far);
  const entries = await Promise.all(archive.names.map(async (name) => ({ name, data: (await archive.read(name))! })));
  const moved = entries.map((e) => (e.name === 'xl/comments1.xml' ? { ...e, data: new TextEncoder().encode(new TextDecoder().decode(e.data).replace('ref="A1"', 'ref="XFD900000"')) } : e));
  await assert.rejects(readXlsx(await zip(moved), { maxCells: 1000 }), (e) => (e as { code?: string }).code === 'max-cells');
});
