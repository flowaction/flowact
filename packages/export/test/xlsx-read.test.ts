import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import { deflateRawSync } from 'node:zlib';
import {
  columnLetter,
  crc32,
  dateFromSerial,
  dateSerial,
  ImportError,
  readTable,
  readXlsx,
  sheetNames,
  toXlsx,
  unzip,
  type Cell,
  type CellValue,
  type Column,
  type DateParts,
  type ImportErrorCode,
  type MergeRange,
  type NumberFormat,
  type Row,
  type Sheet,
  type StyledCell,
  type Workbook,
} from '@flowact/export';
import { deflateBomb, NO_PYTHON, pick, pythonBytes, rawZip, rng, type RawEntry } from './oracle.ts';

const code = (c: ImportErrorCode) => (e: unknown) => e instanceof ImportError && e.code === c;
const FORMATS: NumberFormat[] = ['general', 'integer', 'decimal', 'thousands', 'thousands-decimal', 'percent', 'percent-decimal', 'date', 'datetime', 'time', 'duration', 'text'];
const STRING_ATOMS = ['a', ' ', '&', '<', '"', '\t', '\n', '\r', '\r\n', '_x0041_', '_', '\u0001', '￾', '\uD55C\uAE00', '\u{1F600}', '\uD800', ']]>'];

const isDate = (v: CellValue): v is DateParts => typeof v === 'object' && v !== null;

function randomValue(rand: () => number): CellValue {
  const k = rand();
  if (k < 0.15) return null;
  if (k < 0.35) {
    const pool = [0, -0, 1, -1, 0.5, 60, 61, 45000, 45000.25, 2958465, 2958466, 1e21, Number.MIN_VALUE, NaN, Infinity, -Infinity];
    return rand() < 0.5 ? pick(rand, pool) : (rand() - 0.5) * 10 ** Math.floor(rand() * 40 - 20);
  }
  if (k < 0.4) return rand() < 0.5;
  if (k < 0.5) return { y: pick(rand, [1, 1899, 1900, 1904, 2024, 9999]), m: 1 + Math.floor(rand() * 12), d: 1 + Math.floor(rand() * 28) };
  if (k < 0.51) return 'L'.repeat(32_760) + Array.from({ length: 10 }, () => pick(rand, ['x', '\u{1F600}'])).join('');
  return Array.from({ length: Math.floor(rand() * 6) }, () => pick(rand, STRING_ATOMS)).join('');
}

function randomCell(rand: () => number): Cell {
  const value = randomValue(rand);
  const k = rand();
  if (k < 0.5) return value;
  if (k < 0.55) return { value };
  return { value, style: { ...(rand() < 0.4 ? { bold: true } : {}), ...(rand() < 0.6 ? { format: pick(rand, FORMATS) } : {}) } };
}

function randomMerges(rand: () => number): MergeRange[] {
  const merges: MergeRange[] = [];
  for (let tries = Math.floor(rand() * 6); tries > 0; tries--) {
    const m = { row: Math.floor(rand() * 10), col: Math.floor(rand() * 6), rows: 1 + Math.floor(rand() * 3), cols: 1 + Math.floor(rand() * 3) };
    const overlaps = merges.some((o) => m.row < o.row + o.rows && o.row < m.row + m.rows && m.col < o.col + o.cols && o.col < m.col + m.cols);
    if (m.rows * m.cols > 1 && !overlaps) merges.push(m);
  }
  return merges;
}

function randomSheet(rand: () => number, s: number): Sheet {
  const columns: Column[] = Array.from({ length: Math.floor(rand() * 5) }, () => ({
    ...(rand() < 0.5 ? { width: pick(rand, [0, 8.5, 10, 30, 255]) } : {}),
    ...(rand() < 0.3 ? { format: pick(rand, FORMATS) } : {}),
  }));
  const rows: Row[] = Array.from({ length: Math.floor(rand() * 14) }, () => {
    const cells = Array.from({ length: Math.floor(rand() * 8) }, () => randomCell(rand));
    return rand() < 0.5 ? cells : { cells, level: Math.floor(rand() * 4), collapsed: rand() < 0.3 };
  });
  const freeze = rand() < 0.3 ? { rows: Math.floor(rand() * 3), cols: Math.floor(rand() * 3) } : undefined;
  return { name: `S${s}${pick(rand, ['', ' ', '/', 'x'.repeat(40), 'History', '\uD55C'])}`, rows, columns, merges: randomMerges(rand), ...(freeze ? { freeze } : {}) };
}

/** What readXlsx should return for one written cell, per the writer's documented behavior. */
function expectedCell(cell: Cell, column: NumberFormat | undefined): Cell {
  const styled = cell !== null && typeof cell === 'object' && 'value' in cell;
  const value = styled ? cell.value : cell;
  const style = styled ? cell.style : undefined;
  const bold = style?.bold ?? false;
  let format = style?.format ?? column ?? (isDate(value) ? 'date' : 'general');
  let read: CellValue;
  if (value === null) {
    if (!style) return null;
    read = null;
  } else if (typeof value === 'number') {
    if (!Number.isFinite(value)) read = '#NUM!';
    else read = format === 'date' ? (dateFromSerial(value + 0) ?? value + 0) : value + 0;
  } else if (typeof value === 'string') {
    const capped = value.length > 32_767 ? value.slice(0, /[\uD800-\uDBFF]/.test(value[32_766]!) ? 32_766 : 32_767) : value;
    read = Buffer.from(capped).toString();
  } else if (isDate(value)) {
    const serial = dateSerial(value);
    read = serial === null ? `${String(value.y).padStart(4, '0')}-${String(value.m).padStart(2, '0')}-${String(value.d).padStart(2, '0')}` : format === 'date' ? value : serial;
  } else read = value;
  if (format === 'date' && isDate(read)) format = 'general';
  if (!bold && format === 'general') return read;
  return { value: read, style: { ...(bold ? { bold } : {}), ...(format !== 'general' ? { format } : {}) } };
}

function expectedSheet(sheet: Sheet, name: string): Sheet {
  const formats = (sheet.columns ?? []).map((c) => c.format);
  const outlined = sheet.rows.some((r) => 'cells' in r && (r.level ?? 0) > 0);
  const rows: Row[] = sheet.rows.map((row) => {
    const cells = ('cells' in row ? row.cells : row).map((c, i) => expectedCell(c, formats[i]));
    while (cells.length && cells.at(-1) === null) cells.pop();
    const level = 'cells' in row ? (row.level ?? 0) : 0;
    const collapsed = outlined && 'cells' in row && row.collapsed === true;
    return level || collapsed ? { cells, ...(level ? { level } : {}), ...(collapsed ? { collapsed } : {}) } : cells;
  });
  while (rows.length && Array.isArray(rows.at(-1)) && (rows.at(-1) as Cell[]).length === 0) rows.pop();
  const columns = (sheet.columns ?? []).map((c) => (c.width === undefined ? {} : { width: c.width }));
  while (columns.length && columns.at(-1)!.width === undefined) columns.pop();
  const freeze = { ...(sheet.freeze?.rows ? { rows: sheet.freeze.rows } : {}), ...(sheet.freeze?.cols ? { cols: sheet.freeze.cols } : {}) };
  return {
    name,
    rows,
    ...(columns.length ? { columns } : {}),
    ...(freeze.rows || freeze.cols ? { freeze } : {}),
    ...(sheet.merges?.length ? { merges: sheet.merges } : {}),
  };
}

test('readXlsx: random workbooks written by toXlsx read back as written', async () => {
  const rand = rng(30);
  for (let round = 0; round < 400; round++) {
    const sheets = Array.from({ length: 1 + Math.floor(rand() * 3) }, (_, s) => randomSheet(rand, s));
    const names = sheetNames(sheets.map((s) => s.name));
    const bytes = await toXlsx({ sheets }, { compression: round % 2 ? 'store' : 'deflate' });
    const read = await readXlsx(bytes);
    assert.deepEqual(read, { sheets: sheets.map((s, i) => expectedSheet(s, names[i]!)) }, `round ${round}`);
    assert.deepEqual(await readXlsx(await toXlsx(read)), read, `round ${round}: reading is a fixed point of writing`);
  }
});

const PYTHON_BOOK = String.raw`
import sys, zipfile
z = zipfile.ZipFile(sys.stdout.buffer, 'w', zipfile.ZIP_DEFLATED)
NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
z.writestr('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')
z.writestr('_rels/.rels', f'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="x" Type="{REL}/officeDocument" Target="/book/wb.xml"/></Relationships>')
z.writestr('book/_rels/wb.xml.rels', f'''<?xml version="1.0"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="s1" Type="{REL}/worksheet" Target="../sheets/data.xml"/>
  <Relationship Id="s2" Type="{REL}/worksheet" Target="/sheets/gaps.xml"/>
  <Relationship Id="c1" Type="{REL}/chartsheet" Target="chart.xml"/>
  <Relationship Id="t" Type="{REL}/sharedStrings" Target="strings.xml"/>
  <Relationship Id="st" Type="{REL}/styles" Target="styles.xml"/>
  <Relationship Id="ext" Type="{REL}/hyperlink" Target="https://example.invalid/" TargetMode="External"/>
</Relationships>''')
z.writestr('book/wb.xml', f'''<?xml version="1.0" encoding="UTF-8"?>
<!-- a comment -->
<workbook {NS}>
  <workbookPr date1904="1"/>
  <sheets>
    <sheet name="Data &amp; more" sheetId="1" r:id="s1"/>
    <sheet name="Chart" sheetId="3" r:id="c1"/>
    <sheet name='Gaps' sheetId="2" r:id="s2" state="hidden"/>
  </sheets>
</workbook>''')
z.writestr('book/chart.xml', '<chartsheet/>')
z.writestr('book/strings.xml', '''<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="4" uniqueCount="4">
  <si><t>plain</t></si>
  <si>
    <r><rPr><b/><sz val="11"/></rPr><t>Bold</t></r>
    <r><t xml:space="preserve"> and plain</t></r>
  </si>
  <si><t>東京</t><rPh sb="0" eb="2"><t>トウキョウ</t></rPh><phoneticPr fontId="1"/></si>
  <si><t>a_x000D_b &amp; &lt;c&gt; &#x1F600; &#65;</t></si>
</sst>''')
z.writestr('book/styles.xml', '''<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="6">
    <numFmt numFmtId="164" formatCode="m/d/yyyy h:mm"/>
    <numFmt numFmtId="165" formatCode="[$-409]mmmm d, yyyy;@"/>
    <numFmt numFmtId="166" formatCode="&quot;Total &quot;0.0"/>
    <numFmt numFmtId="167" formatCode="[h]:mm:ss"/>
    <numFmt numFmtId="168" formatCode="0.00%"/>
    <numFmt numFmtId="169" formatCode="[Red]#,##0;[Blue]-#,##0"/>
  </numFmts>
  <fonts count="3">
    <font><sz val="11"/></font>
    <font><b/><sz val="11"/></font>
    <font><b val="0"/></font>
  </fonts>
  <cellStyleXfs count="1"><xf numFmtId="14" fontId="1"/></cellStyleXfs>
  <cellXfs count="12">
    <xf numFmtId="0" fontId="0"/>
    <xf numFmtId="14" fontId="0" applyNumberFormat="1"/>
    <xf numFmtId="164" fontId="1"/>
    <xf numFmtId="165" fontId="0"/>
    <xf numFmtId="166" fontId="0"/>
    <xf numFmtId="167" fontId="0"/>
    <xf numFmtId="168" fontId="0"/>
    <xf numFmtId="22" fontId="2"/>
    <xf numFmtId="49" fontId="0"/>
    <xf numFmtId="0" fontId="1"/>
    <xf numFmtId="20" fontId="0"/>
    <xf numFmtId="169" fontId="0"/>
  </cellXfs>
  <dxfs count="1"><dxf><font><b/></font></dxf></dxfs>
</styleSheet>''')
z.writestr('sheets/data.xml', '''<?xml version="1.0"?>
<x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <x:sheetViews><x:sheetView workbookViewId="0"><x:pane xSplit="1" ySplit="2" topLeftCell="B3" state="frozen"/></x:sheetView></x:sheetViews>
  <x:cols><x:col min="2" max="3" width="15.5" customWidth="1"/></x:cols>
  <x:sheetData>
    <x:row r="1">
      <x:c r="A1" t="s"><x:v>0</x:v></x:c>
      <x:c r="B1" t="s"><x:v>1</x:v></x:c>
      <x:c r="C1" t="inlineStr"><x:is><x:t>inline</x:t></x:is></x:c>
      <x:c r="D1" t="inlineStr"><x:is><x:r><x:t>in</x:t></x:r><x:r><x:t>line 2</x:t></x:r></x:is></x:c>
      <x:c r="E1" t="b"><x:v>1</x:v></x:c>
      <x:c r="F1" t="e"><x:f>1/0</x:f><x:v>#DIV/0!</x:v></x:c>
      <x:c r="G1" t="str"><x:f>A1&amp;"x"</x:f><x:v>plainx</x:v></x:c>
      <x:c r="H1"><x:f>1+1</x:f><x:v>2</x:v></x:c>
      <x:c r="I1" t="s"><x:v>2</x:v></x:c>
      <x:c r="J1" t="s"><x:v>3</x:v></x:c>
      <x:c r="K1" t="inlineStr"><x:is><x:t><![CDATA[<cdata> & stuff]]></x:t></x:is></x:c>
      <x:c r="L1"><x:f>NOW()</x:f></x:c>
    </x:row>
    <x:row r="2">
      <x:c r="A2" s="1"><x:v>0</x:v></x:c>
      <x:c r="B2" s="2"><x:v>0.5</x:v></x:c>
      <x:c r="C2" s="3"><x:v>1</x:v></x:c>
      <x:c r="D2" s="4"><x:v>3.14</x:v></x:c>
      <x:c r="E2" s="5"><x:v>1.25</x:v></x:c>
      <x:c r="F2" s="6"><x:v>0.25</x:v></x:c>
      <x:c r="G2" s="7"><x:v>45000</x:v></x:c>
      <x:c r="H2" s="8" t="s"><x:v>0</x:v></x:c>
      <x:c r="I2" s="9" t="s"><x:v>0</x:v></x:c>
      <x:c r="J2" s="10"><x:v>0.5</x:v></x:c>
      <x:c r="K2" t="d"><x:v>2024-03-05</x:v></x:c>
      <x:c r="L2" s="11"><x:v>-7</x:v></x:c>
      <x:c r="M2" s="1"><x:v>1.75</x:v></x:c>
      <x:c r="N2" s="9"/>
    </x:row>
  </x:sheetData>
  <x:mergeCells count="2"><x:mergeCell ref="A3:B4"/><x:mergeCell ref="C3"/></x:mergeCells>
</x:worksheet>''')
z.writestr('sheets/gaps.xml', '''<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><?pi ignored?><sheetData>
<row r="2"><c r="C2"><v>1</v></c><c><v>2</v></c><c r="F2"><v>3</v></c></row>
<row><c><v>4</v></c></row>
<row r="7" outlineLevel="1" collapsed="1"/>
</sheetData></worksheet>''', zipfile.ZIP_STORED)
z.close()
`;

test('readXlsx: a workbook from Python zipfile and hand-written XML', { skip: NO_PYTHON }, async () => {
  const book = await readXlsx(pythonBytes(PYTHON_BOOK));
  assert.deepEqual(
    book.sheets.map((s) => s.name),
    ['Data & more', 'Gaps'],
    'the chartsheet is skipped, the hidden sheet kept',
  );
  const [data, gaps] = book.sheets as [Sheet, Sheet];
  assert.deepEqual(data.rows[0], [
    'plain',
    'Bold and plain',
    'inline',
    'inline 2',
    true,
    '#DIV/0!',
    'plainx',
    2,
    '東京',
    'a\rb & <c> \u{1F600} A',
    '<cdata> & stuff',
  ]);
  assert.deepEqual(data.rows[1], [
    { y: 1904, m: 1, d: 1 },
    { value: 1462.5, style: { bold: true, format: 'datetime' } },
    { y: 1904, m: 1, d: 2 },
    3.14,
    { value: 1.25, style: { format: 'duration' } },
    { value: 0.25, style: { format: 'percent-decimal' } },
    { value: 46462, style: { format: 'datetime' } },
    { value: 'plain', style: { format: 'text' } },
    { value: 'plain', style: { bold: true } },
    // The built-in h:mm, like every other date or time format, comes back as a 1900-system serial: 0.5 plus 1462 days.
    { value: 1462.5, style: { format: 'time' } },
    { y: 2024, m: 3, d: 5 },
    -7,
    { value: 1463.75, style: { format: 'date' } },
    { value: null, style: { bold: true } },
  ]);
  assert.equal(dateSerial({ y: 1904, m: 1, d: 1 }), 1462, '1904 system serial 0 is 1904-01-01');
  assert.deepEqual(data.freeze, { rows: 2, cols: 1 });
  assert.deepEqual(data.columns, [{}, { width: 15.5 }, { width: 15.5 }]);
  assert.deepEqual(data.merges, [{ row: 2, col: 0, rows: 2, cols: 2 }], 'a one-cell merge is dropped');
  assert.deepEqual(gaps.rows, [[], [null, null, 1, 2, null, 3], [4], [], [], [], { cells: [], level: 1 }]);
});

const SHEET1 = 'xl/worksheets/sheet1.xml';
const stored = (name: string, data: string | Uint8Array): RawEntry => {
  const body = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return { name, body, method: 0, crc: crc32(body), size: body.length };
};

/** A workbook from toXlsx, one sheet by default, rebuilt entry by entry: `change` may swap an entry or drop it with null. */
async function rebuild(
  change: (entry: RawEntry) => RawEntry | null,
  extra: readonly RawEntry[] = [],
  workbook: Workbook = { sheets: [{ name: 'S', rows: [['a', 1]] }] },
): Promise<Uint8Array> {
  const archive = unzip(await toXlsx(workbook, { compression: 'store' }));
  const entries: RawEntry[] = [];
  for (const name of archive.names) {
    const entry = change(stored(name, (await archive.read(name))!));
    if (entry) entries.push(entry);
  }
  return rawZip([...entries, ...extra]);
}

const withPart = (part: string, xml: string) => rebuild((e) => (e.name === part ? stored(part, xml) : e));
const withSheetXml = (xml: string) => withPart(SHEET1, xml);

test('readXlsx: a 1 MB zip bomb in place of a worksheet is refused quickly', async () => {
  const bomb = deflateBomb(1024);
  for (const [size, expected] of [
    [2 ** 30, 'max-uncompressed'],
    [4096, 'corrupt-zip'],
  ] as const) {
    const file = await rebuild((e) => (e.name === SHEET1 ? { ...e, body: bomb, method: 8, crc: 0, size } : e));
    assert.ok(file.length < 1.1e6);
    const start = performance.now();
    await assert.rejects(readXlsx(file), code(expected));
    timing.ok(performance.now() - start < 1000, `declared ${size}: ${(performance.now() - start).toFixed(0)} ms`);
  }
});

test('readXlsx: DOCTYPE is refused and entities are never expanded', async () => {
  const laughs =
    '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">' +
    '<!ENTITY lol3 "&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;">]><worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>&lol3;</t></is></c></row></sheetData></worksheet>';
  const external = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><sst><si><t>&e;</t></si></sst>';
  await assert.rejects(readXlsx(await withSheetXml(laughs)), code('doctype'));
  await assert.rejects(readXlsx(await withPart('xl/sharedStrings.xml', external)), code('doctype'));
  await assert.rejects(readXlsx(await withPart('xl/workbook.xml', external)), code('doctype'));
  const undeclared = '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>&lol;</t></is></c></row></sheetData></worksheet>';
  await assert.rejects(readXlsx(await withSheetXml(undeclared)), code('bad-xml'));
});

test('readXlsx: typed errors for a broken central directory, a missing workbook, OLE files, and cell limits', async () => {
  const good = await toXlsx({ sheets: [{ name: 'S', rows: [['a']] }] }, { compression: 'store' });
  const brokenDirectory = good.slice();
  const directory = new DataView(brokenDirectory.buffer).getUint32(brokenDirectory.length - 6, true);
  brokenDirectory[directory] = 0;
  await assert.rejects(readXlsx(brokenDirectory), code('corrupt-zip'));
  const offsetPastEnd = good.slice();
  new DataView(offsetPastEnd.buffer).setUint32(offsetPastEnd.length - 6, offsetPastEnd.length, true);
  await assert.rejects(readXlsx(offsetPastEnd), code('corrupt-zip'));
  await assert.rejects(readXlsx(good.slice(0, good.length - 30)), code('corrupt-zip'));
  await assert.rejects(readXlsx(rawZip([{ name: 'a.txt', body: new Uint8Array(1), method: 0, crc: crc32(new Uint8Array(1)), size: 1 }])), code('not-xlsx'));

  const ole = new Uint8Array(4096);
  ole.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  await assert.rejects(readXlsx(ole), code('not-xlsx'));
  ole.set(Buffer.from('EncryptedPackage', 'utf16le'), 1024);
  await assert.rejects(readXlsx(ole), code('encrypted'));

  const wide = '<worksheet><sheetData><row r="1"><c r="ZZ1"><v>1</v></c></row></sheetData></worksheet>';
  assert.equal(((await readXlsx(await withSheetXml(wide))).sheets[0]!.rows[0] as Cell[]).length, 702);
  await assert.rejects(readXlsx(await withSheetXml(wide), { maxCells: 701 }), code('max-cells'));
  for (const bad of ['<c r="A1"><v>x</v></c>', '<c r="A0"><v>1</v></c>', '<c r="XFE1"><v>1</v></c>', '<c r="B1"/><c r="A1"/>', '<c r="A2"/>', '<c t="s"><v>9</v></c>', '<c s="99"><v>1</v></c>']) {
    await assert.rejects(readXlsx(await withSheetXml(`<worksheet><sheetData><row r="1">${bad}</row></sheetData></worksheet>`)), code('bad-xml'), bad);
  }
  await assert.rejects(readXlsx(await withSheetXml('<worksheet><sheetData><row r="2"/><row r="1"/></sheetData></worksheet>')), code('bad-xml'));
  await assert.rejects(readXlsx(await withSheetXml('<worksheet><sheetData>')), code('bad-xml'));
});

test('readXlsx: a merge range reads the same whichever pair of opposite corners it names first', async () => {
  const rand = rng(33);
  const refs: string[] = [];
  const want: MergeRange[] = [];
  for (let k = 0; k < 200; k++) {
    const [r0, r1] = [Math.floor(rand() * 30), Math.floor(rand() * 30)].sort((a, b) => a - b) as [number, number];
    const [c0, c1] = [Math.floor(rand() * 30), Math.floor(rand() * 30)].sort((a, b) => a - b) as [number, number];
    if (r0 === r1 && c0 === c1) continue;
    const at = (r: number, c: number) => `${columnLetter(c)}${r + 1}`;
    refs.push(pick(rand, [`${at(r0, c0)}:${at(r1, c1)}`, `${at(r1, c1)}:${at(r0, c0)}`, `${at(r0, c1)}:${at(r1, c0)}`, `${at(r1, c0)}:${at(r0, c1)}`]));
    want.push({ row: r0, col: c0, rows: r1 - r0 + 1, cols: c1 - c0 + 1 });
  }
  const merges = refs.map((ref) => `<mergeCell ref="${ref}"/>`).join('');
  const book = await readXlsx(await withSheetXml(`<worksheet><sheetData/><mergeCells>${merges}</mergeCells></worksheet>`));
  assert.deepEqual(book.sheets[0]!.merges, want);
  const reversed = await readXlsx(await withSheetXml('<worksheet><sheetData/><mergeCells><mergeCell ref="C3:A1"/></mergeCells></worksheet>'));
  assert.deepEqual(reversed.sheets[0]!.merges, [{ row: 0, col: 0, rows: 3, cols: 3 }]);
});

test('readXlsx: default caps are 2^21 cells and 128 MiB inflated, refused with a typed error naming the option', async () => {
  const rowsOfWidth = (rows: number) => `<worksheet><sheetData>${Array.from({ length: rows }, (_, r) => `<row r="${r + 1}"><c r="XFD${r + 1}"><v>1</v></c></row>`).join('')}</sheetData></worksheet>`;
  assert.equal((await readXlsx(await withSheetXml(rowsOfWidth(128)))).sheets[0]!.rows.length, 128, '128 x 16,384 is exactly 2^21 cells');
  const over = await withSheetXml(rowsOfWidth(129));
  await assert.rejects(readXlsx(over), (e) => code('max-cells')(e) && /maxCells \(2097152\).*row 129/.test((e as Error).message));
  assert.equal((await readXlsx(over, { maxCells: 129 * 16_384 })).sheets[0]!.rows.length, 129);
  const declared = await rebuild((e) => (e.name === SHEET1 ? { ...e, size: 2 ** 27 + 1 } : e));
  await assert.rejects(readXlsx(declared), (e) => code('max-uncompressed')(e) && /maxUncompressedBytes \(134217728 bytes\)/.test((e as Error).message));
  await assert.rejects(readXlsx(declared, { maxUncompressedBytes: 2 ** 28 }), code('corrupt-zip'), 'a larger cap lets the read reach the size check');
});

test('readXlsx: a sheet whose <dimension> passes maxCells is refused before its part is inflated', async () => {
  const xml = Buffer.from(`<worksheet><dimension ref="A1:T200000"/><sheetData>${' '.repeat(2 ** 20)}`);
  for (const [method, body] of [
    [0, xml],
    [8, deflateRawSync(xml)],
  ] as const) {
    // CRC 0 fails the check that follows a full inflate, so only a read that stops at the part's head gives max-cells.
    const file = await rebuild((e) => (e.name === SHEET1 ? { ...e, body, method, crc: 0, size: xml.length } : e));
    await assert.rejects(readXlsx(file), (e) => code('max-cells')(e) && /maxCells \(2097152\) in sheet "S" at row 104858;/.test((e as Error).message), `method ${method}`);
    await assert.rejects(readXlsx(file, { maxCells: 20 * 200_000 }), code('corrupt-zip'), `method ${method}: a larger cap lets the read reach the CRC check`);
  }
  const rows = (n: number, dimension: string) =>
    `<worksheet><dimension ref="${dimension}"/><sheetData>${Array.from({ length: n }, (_, r) => `<row r="${r + 1}"><c r="XFD${r + 1}"><v>1</v></c></row>`).join('')}</sheetData></worksheet>`;
  assert.equal((await readXlsx(await withSheetXml(rows(128, 'A1:XFD128')))).sheets[0]!.rows.length, 128, 'a dimension of exactly 2^21 cells passes');
  await assert.rejects(readXlsx(await withSheetXml(rows(129, 'A1'))), code('max-cells'), 'a dimension smaller than the data still meets the running cap');
});

test('readXlsx: corrupted XML parts give a workbook or an ImportError, never another error', async () => {
  const rand = rng(31);
  const archive = unzip(await toXlsx({ sheets: [randomSheet(rand, 0), randomSheet(rand, 1)] }, { compression: 'store' }));
  const parts = new Map<string, Uint8Array>();
  for (const name of archive.names) parts.set(name, (await archive.read(name))!);
  const MARKUP = [0x3c, 0x3e, 0x26, 0x22, 0x27, 0x2f, 0x3b, 0x23, 0x78, 0x3a, 0x30, 0x39, 0x41, 0x5a, 0x20, 0x21, 0x3f, 0x5b, 0x5f];
  let refused = 0;
  for (let round = 0; round < 3000; round++) {
    const target = pick(rand, [...parts.keys()]);
    const entries = [...parts].map(([name, original]) => {
      const body = original.slice();
      if (name === target) for (let k = 1 + Math.floor(rand() * 4); k > 0; k--) body[Math.floor(rand() * body.length)] = rand() < 0.8 ? pick(rand, MARKUP) : Math.floor(rand() * 256);
      return stored(name, body);
    });
    try {
      await readXlsx(rawZip(entries));
    } catch (error) {
      assert.ok(error instanceof ImportError, `round ${round}, ${target}: ${String(error)}`);
      refused++;
    }
  }
  assert.ok(refused > 300, `${refused} refused`);
});

test('readXlsx: a traversal entry name is never read, and a relationship cannot climb out of the package', async () => {
  const evil = stored('../evil.xml', '<worksheet><sheetData><row r="1"><c r="A1"><v>666</v></c></row></sheetData></worksheet>');
  const rels = (target: string) =>
    `<Relationships><Relationship Id="rId1" Type="x/worksheet" Target="${target}"/><Relationship Id="rId2" Type="x/styles" Target="styles.xml"/></Relationships>`;
  const relsPart = 'xl/_rels/workbook.xml.rels';
  const climbs = await rebuild((e) => (e.name === relsPart ? stored(relsPart, rels('../../evil.xml')) : e), [evil]);
  assert.deepEqual((await readXlsx(climbs)).sheets, [], 'a target above the package root resolves to nothing');
  const root = await rebuild((e) => (e.name === relsPart ? stored(relsPart, rels('../evil.xml')) : e), [evil]);
  await assert.rejects(readXlsx(root), code('not-xlsx'), 'evil.xml is not the ../evil.xml entry, which unzip leaves out');
  await assert.rejects(readXlsx(await rebuild((e) => (e.name === SHEET1 ? null : e))), code('not-xlsx'), 'a worksheet part that is missing');
});

test('readXlsx: a colour with a nonzero tint reads as no colour', async () => {
  const workbook: Workbook = { sheets: [{ name: 'S', rows: [[{ value: 'x', style: { fill: '#336699', color: '#993366' } }]] }] };
  const tinted = (tint: string) =>
    rebuild((e) => (e.name === 'xl/styles.xml' ? stored(e.name, new TextDecoder().decode(e.body).replace(/(<(?:color|fgColor) rgb="[^"]*")/g, `$1 tint="${tint}"`)) : e), [], workbook);
  const rows = async (tint: string) => (await readXlsx(await tinted(tint))).sheets[0]!.rows;
  assert.deepEqual(await rows('-0.25'), [['x']], 'Excel draws a tinted rgb lighter or darker, so it is not read as the rgb');
  assert.deepEqual(await rows('0'), workbook.sheets[0]!.rows, 'a zero tint keeps the colour');
});

// A form control or a drawing anchors itself in the sheet part with xdr:col and xdr:row, which name no sheet column
// or row. Eight files of the read sample are refused over them.
test('readXlsx: xdr:col and xdr:row of a control anchor are not the sheet columns and rows', async () => {
  const corner = (col: number, row: number) => `<xdr:col>${col}</xdr:col><xdr:colOff>57150</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>114300</xdr:rowOff>`;
  const xml =
    '<worksheet xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing">' +
    '<cols><col min="1" max="2" width="12"/></cols>' +
    '<sheetData><row r="1"><c r="A1"><v>7</v></c></row></sheetData>' +
    '<controls><control shapeId="1026" name="Check Box 2"><controlPr defaultSize="0">' +
    `<anchor moveWithCells="1"><from>${corner(2, 516)}</from><to>${corner(4, 516)}</to></anchor>` +
    '</controlPr></control></controls></worksheet>';
  const sheet = (await readXlsx(await withSheetXml(xml))).sheets[0]!;
  assert.deepEqual(sheet.rows, [[7]], 'the anchor adds no row');
  assert.deepEqual(sheet.columns, [{ width: 12 }, { width: 12 }], 'and no column');
});

test('readXlsx: an empty <v> is no value, and space around a number or a shared string index is ignored', async () => {
  const rows = async (cells: string) => (await readXlsx(await withSheetXml(`<worksheet><sheetData><row r="1">${cells}</row></sheetData></worksheet>`))).sheets[0]!.rows;
  assert.deepEqual(await rows('<c r="A1"><v></v></c><c r="B1" t="s"><v></v></c><c r="C1"><v>5</v></c>'), [[null, null, 5]]);
  assert.deepEqual(await rows('<c r="A1"><v> 5 </v></c><c r="B1" t="s"><v> 0 </v></c>'), [[5, 'a']], 'the first shared string of the default workbook is "a"');
  assert.deepEqual(await rows('<c r="A1" t="str"><v> kept </v></c>'), [[' kept ']], 'a formula string keeps its space');
});

test('readXlsx: a time-only format comes back as a time, not a bare number', async () => {
  const cells: StyledCell[] = [{ value: 0.5, style: { format: 'time' } }, { value: 45_000.25, style: { bold: true, format: 'time' } }];
  const rows: Row[] = [cells];
  const bytes = await toXlsx({ sheets: [{ name: 'T', rows }] }, { compression: 'store' });
  assert.deepEqual((await readXlsx(bytes)).sheets[0]!.rows, rows, 'the built-in h:mm id round trips');
  const foreign = await rebuild(
    (e) =>
      e.name === 'xl/styles.xml'
        ? stored(e.name, new TextDecoder().decode(e.body).replaceAll('numFmtId="20"', 'numFmtId="170"').replace(/(<numFmts[^>]*>)/, '$1<numFmt numFmtId="170" formatCode="hh:mm:ss"/>'))
        : e,
    [],
    { sheets: [{ name: 'T', rows }] },
  );
  assert.deepEqual((await readXlsx(foreign)).sheets[0]!.rows, rows, "another writer's own time code reads the same way");
  const elapsed = await rebuild((e) => (e.name === 'xl/styles.xml' ? stored(e.name, new TextDecoder().decode(e.body).replaceAll('numFmtId="20"', 'numFmtId="46"')) : e), [], { sheets: [{ name: 'T', rows }] });
  const asDuration = cells.map((c) => ({ ...c, style: { ...c.style, format: 'duration' } }));
  assert.deepEqual((await readXlsx(elapsed)).sheets[0]!.rows, [asDuration], 'the built-in id 46 is [h]:mm:ss, elapsed time, so a duration');
});

const png = (k: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, k]);
const DRAWING = 'xl/drawings/drawing1.xml';

/** Images read from a sheet whose drawing part holds `body`; its relationships rId1 and rId2 lead to png(1) and png(2). */
async function drawn(body: string): Promise<Sheet['images']> {
  const xml = `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${body}</xdr:wsDr>`;
  const images = [1, 2].map((k) => ({ png: png(k), row: 0, col: 0, width: 1, height: 1 }));
  const file = await rebuild((e) => (e.name === DRAWING ? stored(DRAWING, xml) : e), [], { sheets: [{ name: 'S', rows: [], images }] });
  return (await readXlsx(file)).sheets[0]!.images;
}

const pic = (rId: number, alt: string, width: number, height: number) =>
  `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="9" name="p" descr="${alt}"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${rId}"/></xdr:blipFill>` +
  `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${width * 9525}" cy="${height * 9525}"/></a:xfrm></xdr:spPr></xdr:pic>`;
const anchor = (row: number, col: number, content: string) =>
  `<xdr:twoCellAnchor><xdr:from><xdr:col>${col}</xdr:col><xdr:colOff>7</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>` +
  `<xdr:to><xdr:col>${col + 4}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row + 4}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>${content}<xdr:clientData/></xdr:twoCellAnchor>`;

test('readXlsx: every picture of a group anchor reads', async () => {
  const group = (ext: number, childExt: number, content: string) =>
    '<xdr:grpSp><xdr:nvGrpSpPr><xdr:cNvPr id="1" name="g" descr="group"/><xdr:cNvGrpSpPr/></xdr:nvGrpSpPr>' +
    `<xdr:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${ext}" cy="${ext}"/><a:chOff x="0" y="0"/><a:chExt cx="${childExt}" cy="${childExt}"/></a:xfrm></xdr:grpSpPr>${content}</xdr:grpSp>`;
  const images = await drawn(anchor(3, 2, group(200, 100, pic(1, 'left', 10, 20) + group(3, 2, pic(2, 'inner', 10, 20)) + pic(1, 'right', 4, 6))));
  assert.deepEqual(
    images,
    [
      { png: png(1), row: 3, col: 2, width: 20, height: 40, alt: 'left' },
      { png: png(2), row: 3, col: 2, width: 30, height: 60, alt: 'inner' },
      { png: png(1), row: 3, col: 2, width: 8, height: 12, alt: 'right' },
    ],
    'each picture at the anchor cell, sized by its extent times every enclosing group scale; the group name is no alt text',
  );
});

test('readXlsx: an AlternateContent picture reads once', async () => {
  const alternate = (choice: string, fallback: string) =>
    '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">' +
    `<mc:Choice xmlns:x1="urn:example:x1" Requires="x1">${choice}</mc:Choice><mc:Fallback>${fallback}</mc:Fallback></mc:AlternateContent>`;
  const images = await drawn(alternate(anchor(0, 0, pic(2, 'choice', 5, 5)), anchor(1, 1, pic(1, 'fallback', 6, 6))) + anchor(2, 2, alternate(pic(2, 'inner choice', 7, 7), pic(1, 'inner fallback', 8, 8))));
  assert.deepEqual(
    images,
    [
      { png: png(1), row: 1, col: 1, width: 6, height: 6, alt: 'fallback' },
      { png: png(1), row: 2, col: 2, width: 8, height: 8, alt: 'inner fallback' },
    ],
    'the Fallback, around a whole anchor or inside one',
  );
});

test('readXlsx: 100,000 rows x 20 columns', { timeout: 120_000 }, async (t) => {
  const rand = rng(32);
  const rows: Row[] = Array.from({ length: 100_000 }, (_, r) => ({
    level: r % 10 === 0 ? 0 : 1,
    cells: Array.from({ length: 20 }, (_, c) => (c % 4 === 0 ? `item ${Math.floor(rand() * 5000)}` : c % 4 === 1 ? rand() * 1e6 : c % 4 === 2 ? { y: 2020, m: 1 + (r % 12), d: 1 + (c % 28) } : r % 2 === 0)),
  }));
  const workbook: Workbook = { sheets: [{ name: 'Big', rows }] };
  const bytes = await toXlsx(workbook);
  const start = performance.now();
  const read = await readXlsx(bytes);
  t.diagnostic(`read 100000 x 20 (${(bytes.length / 1e6).toFixed(1)} MB deflated): ${(performance.now() - start).toFixed(0)} ms`);
  assert.deepEqual(read, { sheets: [expectedSheet(workbook.sheets[0]!, 'Big')] });
});

test('readTable: a hidden sheet is read only when it is asked for, or when no other has rows', async () => {
  const book = { sheets: [{ name: 'Codes', rows: [['Code'], ['x']] }, { name: 'Orders', rows: [['Order'], [7]] }] };
  const hide = (...names: string[]) =>
    rebuild((e) => (e.name === 'xl/workbook.xml' ? stored(e.name, names.reduce((xml, n) => xml.replace(`name="${n}"`, `name="${n}" state="${n === 'Codes' ? 'veryHidden' : 'hidden'}"`), new TextDecoder().decode(e.body))) : e), [], book);
  assert.deepEqual((await readTable(await hide('Codes'))).columns, ['Order']);
  assert.deepEqual((await readTable(await hide('Codes'))).sheets, ['Codes', 'Orders']);
  assert.deepEqual((await readTable(await hide('Codes'), { sheet: 'Codes' })).columns, ['Code']);
  assert.deepEqual((await readTable(await hide('Codes', 'Orders'))).columns, ['Code']);
});
