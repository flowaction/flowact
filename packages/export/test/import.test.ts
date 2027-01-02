import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkRow, checkRows, ImportError, importQuestions, importRefusal, matchColumns, readTable, toXlsx,
  type ImportField, type ImportPlan, type ImportRow, type ImportValue,
} from '../src/index.ts';

const bytes = (text: string) => new TextEncoder().encode(text);
const rowsOf = (...cells: ImportValue[]): ImportRow[] => cells.map((cell, i) => ({ row: i + 2, cells: [cell] }));
const one = (field: Omit<ImportField, 'key' | 'label'>, cell: ImportValue, readings?: ImportPlan['readings']) =>
  checkRow({ row: 2, cells: [cell] }, { fields: [{ key: 'v', label: 'V', ...field }], match: { v: 0 }, ...(readings && { readings }) });
const value = (...args: Parameters<typeof one>) => {
  const { values, problems } = one(...args);
  return problems.length ? problems.map((p) => p.code).join() : values.v;
};

test('a CSV file gives its names, and its rows keep the numbers of the file', async () => {
  const table = await readTable(bytes('\r\nName;;Sum\r\nAda;x;1\r\n;;\r\n"Bo\nB";y;2;z\r\n'));
  assert.deepEqual(table.columns, ['Name', 'B', 'Sum', 'D']);
  assert.deepEqual(table.rows, [{ row: 3, cells: ['Ada', 'x', '1'] }, { row: 5, cells: ['Bo\nB', 'y', '2', 'z'] }]);
  assert.deepEqual([table.encoding, table.sheets], ['utf-8', []]);
});

test('text that is not UTF-8 is read as the fallback, and says so', async () => {
  const table = await readTable(Uint8Array.of(0x4e, 0x0a, 0xe9));
  assert.deepEqual([table.rows[0]?.cells, table.encoding], [['é'], 'windows-1252']);
  const wide = Uint8Array.of(0xff, 0xfe, 0x4e, 0, 0x0a, 0, 0x41, 0);
  assert.deepEqual([(await readTable(wide)).rows[0]?.cells, (await readTable(wide)).encoding], [['A'], 'utf-16le']);
});

test('a workbook gives what a user sees: dates as ISO text, and a formula as its result, never run', async () => {
  const file = await toXlsx({
    sheets: [
      { name: 'Empty', rows: [] },
      { name: 'Plan', rows: [['Day', 'At', 'Sum', 'Done'], [{ y: 2026, m: 3, d: 4 }, { value: 46085.5625, style: { format: 'datetime' } }, { value: 3, formula: '1+2' }, true], [null, null, { value: null, formula: 'NOW()' }]] },
    ],
  });
  const table = await readTable(file);
  assert.deepEqual(table.sheets, ['Empty', 'Plan']);
  assert.deepEqual(table.rows[0], { row: 2, cells: ['2026-03-04', '2026-03-04T13:30:00', 3, true] });
  assert.deepEqual(table.rows[1]?.cells.at(-1), '=NOW()');
  await assert.rejects(readTable(file, { sheet: 'Empty' }), { code: 'no-rows' });
  await assert.rejects(readTable(file, { sheet: 'None' }), RangeError);
});

test('a file past a limit, or that is no table, is refused with a reason in words', async () => {
  const refused = async (file: Uint8Array, options = {}) => {
    try {
      await readTable(file, options);
    } catch (error) {
      return [(error as ImportError).code, importRefusal(error)];
    }
    return null;
  };
  const text = bytes('a,b\n1,2\n3,4');
  assert.deepEqual(await refused(text, { maxBytes: 5 }), ['max-bytes', 'This file is too large to import.']);
  assert.equal((await refused(text, { maxRows: 1 }))?.[0], 'max-rows');
  assert.equal((await refused(text, { maxColumns: 1 }))?.[0], 'max-columns');
  assert.equal(await refused(text, { maxRows: 2, maxColumns: 2 }), null);
  assert.deepEqual(await refused(Uint8Array.of(0x89, 0x50, 0, 0)), ['not-table', 'This is not an Excel (.xlsx) or CSV file.']);
  assert.deepEqual(await refused(bytes('\n , \n')), ['no-rows', 'This file has no rows.']);
  assert.match((await refused(Uint8Array.of(0x50, 0x4b, 1, 2)))?.[1] ?? '', /damaged|not an Excel/);
  assert.throws(() => importRefusal(new TypeError('a bug')), TypeError);
});

test('columns go to fields by name, whatever the case, spaces, and signs', () => {
  const fields: ImportField[] = [
    { key: 'name', label: 'Customer', names: ['Client', 'Sum'] },
    { key: 'mail', label: 'E-mail address' },
    { key: 'sum', label: 'Sum' },
    { key: 'note', label: 'Note' },
  ];
  assert.deepEqual(matchColumns(['SUM', ' e mail_Address', 'client', 'Other'], fields), { name: 2, mail: 1, sum: 0 });
  assert.deepEqual(matchColumns(['', '--'], [{ key: 'x', label: '?' }]), {}, 'names without a letter match nothing');
});

test('dates are read where there is one way, and asked about where there are more', () => {
  const date = { type: 'date' } as const;
  for (const [text, read] of [
    ['2026-03-04', '2026-03-04'], ['2026/3/4', '2026-03-04'], ['31.12.2026', '2026-12-31'], ['12/31/2026', '2026-12-31'],
    ['03/03/2026', '2026-03-03'], ['03/04/2026', 'reading'], ['26-03-04', 'reading'], ['31/12/26', 'reading'],
    ['2026-02-30', 'date'], ['soon', 'date'], ['31/12/2026 1:05 pm', '2026-12-31T13:05:00'], ['2026-03-04 25:00', 'date'],
    ['2026-03-04T10:00:00Z', '2026-03-04T10:00:00Z'], ['2026-03-04T10:00:00.5+02:00', '2026-03-04T10:00:00+02:00'],
  ] as const) assert.equal(value(date, text), read, text);
  assert.equal(value(date, 46085), 'date', 'a number is not taken for a day');
  assert.equal(value(date, '03/04/2026', { v: 'dmy' }), '2026-04-03');
  assert.equal(value(date, '03/04/2026', { v: 'mdy' }), '2026-03-04');
  assert.equal(value(date, '31/12/2026', { v: 'mdy' }), 'date', 'the answer holds for the whole column');
  assert.equal(value(date, '03/04/49', { v: 'dmy' }), '2049-04-03');
  assert.equal(value(date, '03/04/50', { v: 'dmy' }), '1950-04-03');
});

test('numbers are read where there is one way, and asked about where there are more', () => {
  const number = { type: 'number' } as const;
  for (const [text, read] of [
    ['12', 12], ['-1.5', -1.5], ['1,5', 1.5], ['1,234.50', 1234.5], ['1.234,50', 1234.5], ['1,234,567', 1234567], ['1 234,5', 1234.5],
    ["1'234.5", 1234.5], ['€ 1.234,50', 1234.5], ['-$5', -5], ['12 kr', 'number'], ['0.123', 0.123], ['1.234', 'reading'], ['1,234', 'reading'],
    ['10%', 'number'], ['1e5', 'number'], ['', null], ['4111111111111111', 'number'], ['0x10', 'number'], ['1.2.3', 'number'],
  ] as const) assert.equal(value(number, text), read, text);
  assert.equal(value(number, '1.234', { v: 'point' }), 1.234);
  assert.equal(value(number, '1.234', { v: 'comma' }), 1234);
  assert.equal(value(number, '1.5', { v: 'comma' }), 'number');
  assert.equal(value(number, true), 'number');
});

test('a column is asked about once, with what each answer gives', () => {
  const fields: ImportField[] = [{ key: 'v', label: 'V', type: 'date' }];
  const ask = (...cells: ImportValue[]) => importQuestions(rowsOf(...cells), fields, { v: 0 });
  assert.deepEqual(ask('2026-03-04', '31/12/2026', null), [], 'nothing to ask');
  assert.deepEqual(ask('2026-01-01', '03/04/2026', '05/06/2026'), [
    { key: 'v', column: 0, type: 'date', text: '03/04/2026', row: 3, choices: [{ reading: 'dmy', value: '2026-04-03', problems: 0 }, { reading: 'mdy', value: '2026-03-04', problems: 0 }] },
  ]);
  const [known] = ask('03/04/2026', '31/12/2026');
  assert.equal(known?.suggested, 'dmy', 'one answer reads all');
  assert.deepEqual(known?.choices.map((c) => c.problems), [0, 1]);
  const [number] = importQuestions(rowsOf('1.234', '1.5'), [{ key: 'v', label: 'V', type: 'number' }], { v: 0 });
  assert.deepEqual([number?.suggested, number?.choices.map((c) => c.value)], ['point', [1.234, 1234]]);
  assert.deepEqual(importQuestions(rowsOf('1.234'), [{ key: 'v', label: 'V', type: 'number' }], {}), [], 'a field with no column');
});

test('sets, yes and no, needed cells, errors of the file, and the rule of the app', () => {
  const set = { type: 'set', options: ['Open', { value: 'sent', label: 'On its way' }] } as const;
  assert.deepEqual([value(set, 'open'), value(set, 'ON ITS WAY '), value(set, 'sent'), value(set, 'x')], ['Open', 'sent', 'sent', 'option']);
  assert.equal(one(set, 'x').problems[0]?.message, '"x" is not one of Open, On its way');
  const flag = { type: 'boolean', yes: ['ja'] } as const;
  assert.deepEqual([value(flag, true), value(flag, 'Ja'), value(flag, 0), value(flag, 'no'), value(flag, 'perhaps')], [true, true, false, false, 'boolean']);
  assert.deepEqual([value({ required: true }, ' '), value({}, ' '), value({}, '#REF!'), value({}, '<b>x</b>')], ['required', null, 'cell', '<b>x</b>']);
  const rule: ImportField = { key: 'end', label: 'End', type: 'date', validate: (end, all) => (all.start && end < all.start ? 'Ends before it starts' : null) };
  const checked = checkRow({ row: 9, cells: ['2026-03-04', '2026-03-01'] }, { fields: [{ key: 'start', label: 'Start', type: 'date' }, rule], match: { start: 0, end: 1 } });
  assert.deepEqual(checked, { row: 9, values: { start: '2026-03-04', end: null }, problems: [{ row: 9, column: 1, key: 'end', code: 'invalid', message: 'Ends before it starts' }] });
});

test('the problems of a row are in the order of the fields', () => {
  const fields: ImportField[] = [{ key: 'a', label: 'A', validate: () => 'no' }, { key: 'b', label: 'B', type: 'number' }];
  assert.deepEqual(checkRow({ row: 2, cells: ['x', 'x'] }, { fields, match: { a: 0, b: 1 } }).problems.map((p) => p.code), ['invalid', 'number']);
});

test('a needed field without a column is a problem of every row, and names of fields are only names', () => {
  const fields: ImportField[] = [{ key: '__proto__', label: 'P' }, { key: 'toString', label: 'T', required: true }];
  const { values, problems } = checkRow({ row: 2, cells: ['x'] }, { fields, match: matchColumns(['p'], fields) });
  assert.deepEqual(Object.entries(values), [['__proto__', 'x'], ['toString', null]]);
  assert.deepEqual(problems, [{ row: 2, key: 'toString', code: 'required', message: 'A value is needed' }]);
});

test('many rows are checked in slices, with progress, and can be stopped', async () => {
  const plan: ImportPlan = { fields: [{ key: 'v', label: 'V', type: 'number' }], match: { v: 0 } };
  const rows = rowsOf(...Array.from({ length: 50_000 }, (_, i) => (i % 1000 ? `${i}` : 'x')));
  const seen: number[] = [];
  const done = await checkRows(rows, plan, { onProgress: (n) => seen.push(n) });
  assert.deepEqual([done.length, done.filter((r) => r.problems.length).length, seen.at(-1)], [50_000, 50, 50_000]);
  const stop = new AbortController();
  await assert.rejects(checkRows(rows, { ...plan, fields: [{ key: 'v', label: 'V', validate: () => { const until = performance.now() + 0.1; while (performance.now() < until); return null; } }] }, { signal: stop.signal, onProgress: () => stop.abort() }), { name: 'AbortError' });
});

test('a cell keeps the time its date format hides, and an elapsed time reads as the user sees it', async () => {
  const file = await toXlsx({
    sheets: [{ name: 'Plan', rows: [['Day', 'Hours', 'Under'], [{ value: 45000.5, style: { format: 'date' } }, { value: 1.5, style: { format: 'duration' } }, { value: -0.25, style: { format: 'duration' } }]] }],
  });
  const [row] = (await readTable(file)).rows;
  assert.deepEqual(row?.cells, ['2023-03-15T12:00:00', '36:00:00', '-06:00:00']);
  assert.equal(value({ type: 'number' }, row!.cells[1]!), 'number');
});

test('fractions a program writes are numbers, and a number that would change is none', () => {
  const same = (...texts: string[]) => texts.forEach((text) => assert.equal(value({ type: 'number' }, text), Number(text), text));
  same('0.30000000000000004', '0.6666666666666666', '51.50735091234567', '-51.507350912345670', '1e-7', '1.5E-07', '123456789012345');
  for (const text of ['4111111111111111', '0.123456789012345678901', '1234567890123.456789', '1.23E+11']) assert.equal(value({ type: 'number' }, text), 'number', text);
  assert.equal(value({ type: 'number' }, '0,6666666666666666', { v: 'comma' }), 0.6666666666666666);
});

test('a cell of many spaces takes no time, and more cells than the limit can be allowed', async () => {
  const from = performance.now();
  for (const type of ['number', 'date'] as const) for (const text of [`1${' '.repeat(200_000)}x`, `2024-01-01${' '.repeat(200_000)}\nx\ny`]) assert.equal(value({ type }, text), type);
  assert.ok(performance.now() - from < 1000);
  const file = bytes('a,b\n1,2\n3,4\n');
  await assert.rejects(readTable(file, { maxCells: 5 }), (e) => e instanceof ImportError && e.code === 'max-cells');
  assert.equal((await readTable(file, { maxCells: 6 })).rows.length, 2);
});
