import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ImportError, parseCsv, toCsv, type CellValue, type Row } from '@flowact/export';
import { pick, rng } from './oracle.ts';

/** Reference RFC 4180 reader. Strict: every record ends in CRLF and quotes appear only as the spec allows. */
function strictParse(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let i = 0;
  while (i < text.length) {
    let field = '';
    if (text[i] === '"') {
      i++;
      for (;;) {
        const q = text.indexOf('"', i);
        assert.ok(q >= 0, 'unterminated quoted field');
        field += text.slice(i, q);
        i = q + 1;
        if (text[i] !== '"') break;
        field += '"';
        i++;
      }
    } else {
      while (i < text.length && text[i] !== delimiter && text[i] !== '\r' && text[i] !== '\n') field += text[i++];
      assert.ok(!field.includes('"'), `bare quote in unquoted field ${JSON.stringify(field)}`);
    }
    row.push(field);
    if (text[i] === delimiter) {
      i++;
      continue;
    }
    assert.equal(text.slice(i, i + 2), '\r\n', `record must end in CRLF at ${i}`);
    i += 2;
    rows.push(row);
    row = [];
  }
  return rows;
}

const ATOMS = ['a', 'b', ' ', ',', ';', '\t', '|', '"', '""', '\r', '\n', '\r\n', '=', '+', '-', '@', '＝', '＠', '=SUM(A1)', 'é', '\uD55C\uAE00', '\u{1F600}'];

function randomValue(rand: () => number): CellValue {
  const k = rand();
  if (k < 0.1) return null;
  if (k < 0.18) return (rand() - 0.5) * 10 ** Math.floor(rand() * 30 - 10);
  if (k < 0.2) return pick(rand, [NaN, Infinity, -Infinity]);
  if (k < 0.25) return rand() < 0.5;
  if (k < 0.3) return { y: 1900 + Math.floor(rand() * 200), m: 1 + Math.floor(rand() * 12), d: 1 + Math.floor(rand() * 28) };
  return Array.from({ length: Math.floor(rand() * 6) }, () => pick(rand, ATOMS)).join('');
}

const pad = (n: number, w: number) => String(n).padStart(w, '0');
const text = (v: CellValue, guard: boolean): string => {
  if (v === null || (typeof v === 'number' && !Number.isFinite(v))) return '';
  if (typeof v === 'object') return `${pad(v.y, 4)}-${pad(v.m, 2)}-${pad(v.d, 2)}`;
  if (typeof v === 'string') return guard && /^[=+\-@\t\r\n＝＋－＠]/.test(v) ? `'${v}` : v;
  return String(v);
};

for (const delimiter of [',', ';', '\t', '|']) {
  for (const guard of [false, true]) {
    test(`csv round trip: delimiter ${JSON.stringify(delimiter)}, escapeFormulas ${guard}`, () => {
      const rand = rng(delimiter.charCodeAt(0) * 2 + Number(guard));
      for (let round = 0; round < 200; round++) {
        const width = 1 + Math.floor(rand() * 6);
        const values = Array.from({ length: Math.floor(rand() * 8) }, () => Array.from({ length: width }, () => randomValue(rand)));
        const rows: Row[] = values.map((cells, i) => (i % 2 ? { cells: cells.map((value) => ({ value, style: { bold: true } })), level: 1 } : cells));
        const csv = toCsv(rows, { delimiter, escapeFormulas: guard });
        const want = values.map((cells) => cells.map((v) => text(v, guard)));
        assert.deepEqual(strictParse(csv, delimiter), want);
        const read = parseCsv(toCsv(rows, { delimiter, escapeFormulas: guard, bom: round % 2 === 1 }), { delimiter });
        assert.deepEqual(read.rows, want, 'parseCsv reads toCsv output back');
        assert.deepEqual(read.ragged, []);
      }
    });
  }
}

test('csv: formula guard is on by default, quotes the guarded field, and touches only text cells', () => {
  assert.equal(
    toCsv([['=1+1', '+1', '-x', '@a', '\tt', '＝1', 'a=b', -5, '']]),
    `"'=1+1","'+1","'-x","'@a","'\tt","'＝1",a=b,-5,\r\n`,
  );
  assert.equal(toCsv([['\rx', '\ny', '="a"']]), `"'\rx","'\ny","'=""a"""\r\n`);
});

test('csv: NaN and infinite numbers are empty fields', () => {
  assert.equal(toCsv([[NaN, Infinity, -Infinity, 0, -0, 1e21]]), ',,,0,0,1e+21\r\n');
});

test('csv: BOM, empty input, quoting', () => {
  assert.equal(toCsv([['a']], { bom: true }), '\uFEFFa\r\n');
  assert.equal(toCsv([]), '');
  assert.equal(toCsv([['a"b', 'c,d', 'e\nf', ' g ']]), '"a""b","c,d","e\nf", g \r\n');
});

test('csv: delimiter must be one character other than quote, CR, LF', () => {
  for (const delimiter of ['', ',,', '"', '\r', '\n']) {
    assert.throws(() => toCsv([['a']], { delimiter }), RangeError);
    assert.throws(() => parseCsv('a', { delimiter }), RangeError);
  }
});

const DELIMITERS = [',', ';', '\t', '|'];
const FIELD_ATOMS = ['a', 'bc', ' ', '"', ',', ';', '\t', '|', '\r', '\n', '\r\n', 'é', '\u{1F600}', ''];

/** An independent RFC 4180 writer with a chosen line ending, quoting only fields that need it. */
function writeCsv(rows: readonly string[][], delimiter: string, eol: string, finalEol: boolean): string {
  const field = (s: string) => (s.includes(delimiter) || /["\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
  return rows.map((r) => r.map(field).join(delimiter)).join(eol) + (finalEol ? eol : '');
}

function randomTable(rand: () => number, minWidth: number, minRows: number): string[][] {
  const width = minWidth + Math.floor(rand() * 5);
  return Array.from({ length: minRows + Math.floor(rand() * 20) }, () =>
    Array.from({ length: width }, () => Array.from({ length: Math.floor(rand() * 4) }, () => pick(rand, FIELD_ATOMS)).join('')),
  );
}

test('parseCsv: reads random tables back for every delimiter and line ending', () => {
  const rand = rng(11);
  for (let round = 0; round < 2000; round++) {
    const rows = randomTable(rand, 1, 1);
    const delimiter = pick(rand, DELIMITERS);
    const last = rows.at(-1)!;
    const finalEol = rand() < 0.5 || (last.length === 1 && last[0] === '');
    const text = (rand() < 0.3 ? '﻿' : '') + writeCsv(rows, delimiter, pick(rand, ['\r\n', '\n', '\r']), finalEol);
    assert.deepEqual(parseCsv(text, { delimiter }).rows, rows, JSON.stringify(text));
  }
});

test('parseCsv: sniffing picks the delimiter whenever only one splits the table evenly', (t) => {
  const rand = rng(12);
  let ambiguous = 0;
  const rounds = 2000;
  for (let round = 0; round < rounds; round++) {
    const rows = randomTable(rand, 2, 3);
    const delimiter = pick(rand, DELIMITERS);
    const text = writeCsv(rows, delimiter, '\r\n', true);
    const even = DELIMITERS.filter((d) => {
      try {
        const r = parseCsv(text, { delimiter: d }).rows;
        return r[0]!.length > 1 && r.every((row) => row.length === r[0]!.length);
      } catch {
        return false;
      }
    });
    assert.ok(even.includes(delimiter));
    if (even.length > 1) ambiguous++;
    else assert.equal(parseCsv(text).delimiter, delimiter, JSON.stringify(text));
  }
  t.diagnostic(`${ambiguous} of ${rounds} tables split evenly under two delimiters`);
  assert.ok(ambiguous < rounds * 0.02, `${ambiguous} ambiguous tables`);
});

test('parseCsv: sniffing on everyday files', () => {
  assert.equal(parseCsv('name;price\r\nA;1,5\r\nB;2,25\r\n').delimiter, ';', 'European decimal commas');
  assert.equal(parseCsv('a\tb\nc\td').delimiter, '\t');
  assert.equal(parseCsv('"x,y"|z\n"p,q"|r').delimiter, '|', 'commas inside quotes do not count');
  assert.equal(parseCsv('single column\nvalues').delimiter, ',', 'no candidate splits: comma');
  assert.deepEqual(parseCsv('').rows, []);
});

test('parseCsv: ragged records are reported with their spreadsheet row numbers', () => {
  const { rows, ragged } = parseCsv('a,b\r\n1\r\n1,2\r\n1,2,3\r\n\r\nx,y');
  assert.deepEqual(rows, [['a', 'b'], ['1'], ['1', '2'], ['1', '2', '3'], [''], ['x', 'y']]);
  assert.deepEqual(ragged, [
    { row: 2, cells: 1 },
    { row: 4, cells: 3 },
    { row: 5, cells: 1 },
  ]);
});

test('parseCsv: quotes are lenient where Excel is, and an unclosed quote is refused', () => {
  assert.deepEqual(parseCsv('a"b,"c"d,"e""f"\n', { delimiter: ',' }).rows, [['a"b', 'cd', 'e"f']]);
  assert.deepEqual(parseCsv(' "a",b', { delimiter: ',' }).rows, [[' "a"', 'b']], 'a space before the quote keeps it literal');
  assert.deepEqual(parseCsv('"a\r\nb",c\r\n', { delimiter: ',' }).rows, [['a\r\nb', 'c']]);
  assert.throws(
    () => parseCsv('a,b\n1,"2\n3,4\n', { delimiter: ',' }),
    (e) => e instanceof ImportError && e.code === 'unterminated-quote' && /record 2/.test(e.message),
  );
});

const code = (c: string) => (e: unknown) => e instanceof ImportError && e.code === c;

test('parseCsv: maxBytes counts UTF-8 bytes', () => {
  const rand = rng(14);
  for (let round = 0; round < 500; round++) {
    const text = Array.from({ length: Math.floor(rand() * 20) }, () => pick(rand, ['a', 'é', '\uD55C', '\u{1F600}', '\uD800', '\uDC00', ',', '\n'])).join('');
    const bytes = Buffer.byteLength(text);
    parseCsv(text, { maxBytes: bytes, delimiter: ',' });
    if (bytes > 0) assert.throws(() => parseCsv(text, { maxBytes: bytes - 1, delimiter: ',' }), code('max-bytes'), JSON.stringify(text));
  }
});

test('parseCsv: maxRows bounds the record count, and the default is the Excel row limit', () => {
  assert.equal(parseCsv('a\nb\nc', { maxRows: 3 }).rows.length, 3);
  assert.throws(() => parseCsv('a\nb\nc', { maxRows: 2 }), code('max-rows'));
  assert.equal(parseCsv('\n'.repeat(1_048_576)).rows.length, 1_048_576);
  assert.throws(() => parseCsv('\n'.repeat(1_048_577)), code('max-rows'));
});

test('parseCsv: a leading sep= line sets the delimiter and is not a record', () => {
  const rand = rng(15);
  for (let round = 0; round < 2000; round++) {
    const rows = randomTable(rand, 1, 1);
    const delimiter = pick(rand, DELIMITERS);
    const eol = pick(rand, ['\r\n', '\n', '\r']);
    const last = rows.at(-1)!;
    const body = writeCsv(rows, delimiter, eol, rand() < 0.5 || (last.length === 1 && last[0] === ''));
    const text = (rand() < 0.3 ? '﻿' : '') + `sep=${delimiter}${eol}` + body;
    const read = parseCsv(text);
    assert.equal(read.delimiter, delimiter, JSON.stringify(text));
    assert.deepEqual(read.rows, rows, JSON.stringify(text));
  }
});

test('parseCsv: sep= edge cases', () => {
  assert.deepEqual(parseCsv('sep=;').rows, [], 'a sep line alone is an empty file');
  assert.deepEqual(parseCsv('sep=;\na;b\n1\n'), { rows: [['a', 'b'], ['1']], delimiter: ';', ragged: [{ row: 2, cells: 1 }] }, 'record numbers start after the sep line');
  assert.deepEqual(parseCsv('sep=;\na,b;c', { delimiter: ',' }).rows, [['a', 'b;c']], 'an explicit delimiter wins, the line is still dropped');
  assert.deepEqual(parseCsv('sep=#\na#b').rows, [['a', 'b']], 'a character outside the sniffed set');
  for (const text of ['sep=;;\na;b', 'sep=\na;b', ' sep=;\na;b', 'SEP=;\na;b', 'x\nsep=;\na;b', 'sep="\na;b']) {
    assert.ok(parseCsv(text).rows.some((row) => /sep=/i.test(row.join('|'))), `${JSON.stringify(text)} keeps its first line as data`);
  }
});

test('parseCsv: default caps refuse input past 64 MiB or 2^21 fields with a typed error naming the option', () => {
  const message = (c: string, pattern: RegExp) => (e: unknown) => code(c)(e) && pattern.test((e as Error).message);
  assert.throws(() => parseCsv('a,b\n'.repeat(2 ** 24) + 'x'), message('max-bytes', /maxBytes \(67108864 bytes\)/));
  const cells = 'a,b,c,d\n'.repeat(2 ** 19);
  assert.equal(parseCsv(cells).rows.length, 2 ** 19, 'exactly 2^21 fields is accepted');
  assert.throws(() => parseCsv(cells + 'x'), message('max-cells', /maxCells \(2097152\).*record 524289/));
  assert.equal(parseCsv(cells + 'x', { maxCells: 2 ** 21 + 1 }).rows.length, 2 ** 19 + 1);
});

test('parseCsv: maxCells counts every field, empty ones included', () => {
  const rand = rng(16);
  for (let round = 0; round < 500; round++) {
    const text = writeCsv(randomTable(rand, 1, 1), ',', '\n', true);
    const fields = parseCsv(text, { delimiter: ',' }).rows.reduce((n, row) => n + row.length, 0);
    parseCsv(text, { delimiter: ',', maxCells: fields });
    assert.throws(() => parseCsv(text, { delimiter: ',', maxCells: fields - 1 }), code('max-cells'), JSON.stringify(text));
  }
});
