// Conditional formats: the rules in the sheet part, their looks in styles.xml, and the bars of the extension list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conditionalFormats, readXlsx, toXlsx, unzip, type ConditionalFormat, type Sheet } from '@flowact/export';
import { NO_PYTHON, pythonSchemaOrder, tempFile } from './oracle.ts';

const ranges = [{ row: 1, col: 1, rows: 3, cols: 1 }, { row: 5, col: 1, rows: 1, cols: 2 }];
const style = { fill: '#ffcccc', bold: true } as const;
const formats: readonly ConditionalFormat[] = [
  { kind: 'compare', op: 'between', value: 1, to: 2.5, ranges, style },
  { kind: 'compare', op: 'equals', value: 'a "b" & c', ranges, style: { color: '#112233', italic: true } },
  { kind: 'text', op: 'contains', text: '5*', ranges, style },
  { kind: 'text', op: 'startsWith', text: 'ab', ranges, style },
  { kind: 'formula', formula: 'LEN(B2)=0', ranges, style },
  { kind: 'rank', count: 3, pick: 'smallest', ranges, style },
  { kind: 'average', side: 'under', ranges, style },
  { kind: 'scale', colors: ['#ffffff', '#ffff00', '#ff0000'], ranges },
  { kind: 'bar', color: '#0000ff', ranges },
];
const note = { value: 1, note: { text: 'n' } };
const sheet: Sheet = { name: 'S', rows: [['a', 'b'], ['x', note]], validations: [{ row: 1, col: 0, rows: 1, cols: 1, list: ['x'] }], merges: [{ row: 7, col: 0, rows: 1, cols: 2 }], conditionalFormats: conditionalFormats(formats) };
const parts = async (s: Sheet) => {
  const zip = await unzip(await toXlsx({ sheets: [s] }));
  const read = async (name: string) => new TextDecoder().decode(await zip.read(name));
  return [await read('xl/worksheets/sheet1.xml'), await read('xl/styles.xml')] as const;
};

test('each rule is written for its ranges, in the order of the list', async () => {
  const [xml, styles] = await parts(sheet);
  const rules = [...xml.matchAll(/<conditionalFormatting sqref="([^"]*)"><cfRule ([^>]*)>(.*?)<\/cfRule>/g)];
  assert.equal(rules.length, formats.length);
  assert.ok(rules.every((m) => m[1] === 'B2:B4 B6:C6'));
  assert.deepEqual(rules.map((m) => m[2]), [
    'type="cellIs" dxfId="0" priority="1" operator="between"',
    'type="cellIs" dxfId="1" priority="2" operator="equal"',
    'type="containsText" dxfId="0" priority="3" operator="containsText" text="5*"',
    'type="beginsWith" dxfId="0" priority="4" operator="beginsWith" text="ab"',
    'type="expression" dxfId="0" priority="5"',
    'type="top10" dxfId="0" priority="6" bottom="1" rank="3"',
    'type="aboveAverage" dxfId="0" priority="7" aboveAverage="0"',
    'type="colorScale" priority="8"',
    'type="dataBar" priority="9"',
  ]);
  assert.equal(rules[0]![3], '<formula>1</formula><formula>2.5</formula>');
  assert.equal(rules[1]![3], '<formula>&quot;a &quot;&quot;b&quot;&quot; &amp; c&quot;</formula>');
  assert.equal(rules[2]![3], '<formula>NOT(ISERROR(SEARCH(&quot;5~*&quot;,B2)))</formula>', 'a star in the text is a star');
  assert.equal(rules[3]![3], '<formula>LEFT(B2,2)=&quot;ab&quot;</formula>');
  assert.match(rules[7]![3]!, /^<colorScale><cfvo type="min"\/><cfvo type="percent" val="50"\/><cfvo type="max"\/>(<color rgb="FF[0-9A-F]{6}"\/>){3}<\/colorScale>$/);
  const id = /<x14:id>([^<]+)</.exec(rules[8]![3]!)![1];
  assert.ok(xml.includes(`<x14:cfRule type="dataBar" id="${id}">`) && xml.includes('<xm:sqref>B2:B4 B6:C6</xm:sqref>'), 'the bar has its axis in the extension list');
  assert.match(styles, /<\/cellStyles><dxfs count="2"><dxf><font><b\/><\/font><fill>.*FFFFCCCC.*<\/dxfs><\/styleSheet>$/);
});

test('the parts stand in the order the schema demands', { skip: NO_PYTHON }, async () => {
  assert.deepEqual(pythonSchemaOrder(tempFile('conditional.xlsx', await toXlsx({ sheets: [sheet] }))), []);
});

test('a sheet without them is byte for byte what it was, and a file with them is read without them', async () => {
  const { conditionalFormats: _, ...plain } = sheet;
  const bytes = await toXlsx({ sheets: [plain] });
  assert.deepEqual(await toXlsx({ sheets: [{ ...plain, conditionalFormats: conditionalFormats([]) }] }), bytes);
  assert.ok(!(await parts(plain)).join('').match(/conditional|dxf|extLst/));
  assert.deepEqual((await readXlsx(await toXlsx({ sheets: [sheet] }), { full: true })).sheets, (await readXlsx(bytes, { full: true })).sheets);
});

test('a rule that would make a file that does not open is refused', async () => {
  const bad = (f: ConditionalFormat, why: RegExp) => assert.rejects(toXlsx({ sheets: [{ ...sheet, conditionalFormats: conditionalFormats([f]) }] }), why);
  await bad({ kind: 'bar', color: '#0000ff', ranges: [] }, /needs a range/);
  await bad({ kind: 'bar', color: '#00f', ranges }, /#rrggbb/);
  await bad({ kind: 'compare', op: 'equals', value: NaN, ranges, style }, /finite number/);
  await bad({ kind: 'compare', op: 'between', value: 1, ranges, style }, /finite number/);
  await bad({ kind: 'compare', op: 'like' as 'equals', value: 1, ranges, style }, /op must be/);
  await bad({ kind: 'rank', count: 0, ranges, style }, /count must be/);
});
