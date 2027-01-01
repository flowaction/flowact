import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore, deriveRows, type QuerySupport, type Scalar } from '@flowact/data';
import { calculatedColumns, formulaText, gridCalculated, gridFirstView, gridPivot, parseFormula, queryOf, type CalculatedColumn, type ColumnDef, type Expression } from '../src/index.ts';
import type { Calculate } from '../src/calculated.ts';
import { resolveColumn } from '../src/columns.ts';
import { DEFAULT_MESSAGES } from '../src/messages.ts';
import { wordAt } from '../src/parts/formula.ts';
import { pivotPlan } from '../src/pivot.ts';

interface Row {
  readonly id: string;
  readonly a: number | null;
  readonly b: number | null;
  readonly t: string;
  readonly d: string | null;
  readonly e: string | null;
}
const columns: readonly ColumnDef<Row>[] = [
  { id: 'a', header: 'Price', type: 'number', value: (r) => r.a },
  { id: 'b', header: 'Order qty [pcs]', type: 'number', value: (r) => r.b },
  { id: 't', header: 'Name', value: (r) => r.t },
  { id: 'd', header: 'Date', type: 'date', value: (r) => r.d },
  { id: 'e', header: 'Date', type: 'date', value: (r) => r.e },
];
const row = (over: Partial<Row> = {}): Row => ({ id: 'x', a: 10, b: 4, t: 'Kit', d: '2026-01-30', e: '2026-02-02', ...over });
const storeOf = (records: readonly Row[]) => createStore<Row>({ getId: (r) => r.id, records });
const parsed = (text: string, pivot = false): Expression => {
  const made = parseFormula(text, columns, pivot ? { for: 'pivot' } : {});
  assert.ok('expression' in made, `${text}: ${JSON.stringify(made)}`);
  return made.expression;
};
const col = (id: string, text: string, total?: CalculatedColumn['total']): CalculatedColumn => ({ id, header: id, expression: parsed(text), ...(total && { total }) });
const defsOf = (...calculated: readonly CalculatedColumn[]) => calculatedColumns(columns, { calculated }, { zone: 'UTC' });
const defOf = (id: string, ...calculated: readonly CalculatedColumn[]) => resolveColumn(defsOf(...calculated).find((d) => d.id === id)!, 'UTC');
const value = (text: string, r = row()): Scalar | undefined => defOf('c', col('c', text)).value(r);
const calculation = (calculated: unknown, given = columns) => (gridCalculated() as unknown as Calculate)(given, calculated, { zone: 'UTC', msgs: DEFAULT_MESSAGES });

test('arithmetic, text, comparisons and functions give their values', () => {
  const cases: readonly (readonly [string, Scalar])[] = [
    ['[Price] * 2 + 1', 21],
    ['1 + 2 * 3 - 4 / 2', 5],
    ['-(2 + 3) * 2', -10],
    ['10 - 3 - 2', 5],
    ['0.1 + 0.2', 0.3],
    ['[Name] & " " & [Price]', 'Kit 10'],
    ['[name] = "KIT"', true],
    ['[Price] > 9', true],
    ['[Price] <> 10', false],
    ['if([Price] >= 10; "big"; "small")', 'big'],
    ['IF([Price] > 10, "big")', null],
    ['and([Price] > 1, [Name] = "kit")', true],
    ['or(false, not(true))', false],
    ['round(2.345, 2)', 2.35],
    ['round(-2.5)', -3],
    ['round(1234, -2)', 1200],
    ['abs(-3)', 3],
    ['min(3, [Price], empty)', 3],
    ['max("a", "b")', 'b'],
    ['days([Date], [Date (2)])', 3],
    ['addDays([Date], 2)', '2026-02-01'],
    ['isEmpty(empty)', true],
    ['.5 * 2', 1],
  ];
  for (const [text, want] of cases) assert.deepEqual(value(text), want, text);
});

test('an empty value and a division by zero give empty, and a wrong kind gives an error value', () => {
  assert.equal(value('[Price] + 1', row({ a: null })), null);
  assert.equal(value('[Price] / 0'), null);
  assert.equal(value('0 / 0'), null);
  assert.equal(value('ifEmpty([Price] / 0, 7)'), 7);
  assert.equal(value('[Price] < 5', row({ a: null })), false);
  assert.equal(value('[Name] & [Price]', row({ a: null })), 'Kit');
  assert.equal(value('[Name] + 1'), '#VALUE!');
  assert.equal(value('days([Name], [Date])'), '#VALUE!');
  // The branch not taken is not read.
  assert.equal(value('if(true, 1, [Name] + 1)'), 1);
  assert.equal(value('1e308 * 1e10'), null);
});

test('an error names its place', () => {
  const errors: readonly (readonly [string, string, number, number])[] = [
    ['', 'empty', 0, 0],
    ['[Price] +', 'syntax', 9, 9],
    ['[Price] $ 2', 'syntax', 8, 9],
    ['[Price', 'syntax', 0, 6],
    ['"open', 'syntax', 0, 5],
    ['(1 + 2', 'syntax', 6, 6],
    ['1 2', 'syntax', 2, 3],
    ['1 + [Cost]', 'column', 4, 10],
    ['1 + foo(2)', 'function', 4, 7],
    ['constructor', 'function', 0, 11],
    ['round()', 'arguments', 0, 7],
    ['1 + sum([Price])', 'total', 4, 7],
  ];
  for (const [text, kind, from, to] of errors) assert.deepEqual(parseFormula(text, columns), { error: { kind, from, to, text: text.slice(from, to) } }, text);
  const pivot = (text: string) => parseFormula(text, columns, { for: 'pivot' });
  assert.deepEqual(pivot('[Price] * 2'), { error: { kind: 'single', from: 0, to: 7, text: '[Price]' } });
  assert.deepEqual(pivot('sum([Price], 2)'), { error: { kind: 'arguments', from: 0, to: 15, text: 'sum([Price], 2)' } });
  assert.deepEqual(pivot('sum([Cost])'), { error: { kind: 'column', from: 4, to: 10, text: '[Cost]' } });
  assert.deepEqual(pivot('min([Cost])'), { error: { kind: 'column', from: 4, to: 10, text: '[Cost]' } });
  assert.equal('error' in parseFormula(`${'('.repeat(5000)}1`, columns), true);
  assert.equal('error' in parseFormula(Array(2000).fill('1').join('+'), columns), true);
  assert.equal('error' in parseFormula('-'.repeat(3000) + '1', columns), true);
});

test('text and tree go round with every kind of header', () => {
  for (const text of ['([Price] + 1) * 2', '10 - (3 - 2)', '-([Price] + 1)', '[Order qty [pcs]]] / [Price]', 'days([Date], [Date (2)])', '"say ""hi""" & [Name]', 'if([Price] > 1, empty, -2.5)', '1 = (2 = 3)', '1 - -2']) {
    const tree = parsed(text);
    assert.equal(formulaText(tree, columns), text);
    assert.deepEqual(parsed(formulaText(tree, columns)), tree, text);
  }
  const names = [{ id: 'x', header: 'N' }, { id: 'y', header: 'N' }, { id: 'z', header: 'N (2)' }, { id: 'w', header: '' }, { id: 'v', header: '3 + [a]' }];
  for (const { id } of names) {
    const text = formulaText({ kind: 'column', id }, names);
    assert.deepEqual(parseFormula(text, names), { expression: { kind: 'column', id } }, text);
  }
  assert.ok('error' in parseFormula(formulaText({ kind: 'column', id: 'N' }, names), names), 'a column that is gone never turns into another one');
  for (const text of ['sum([Price]) / sum([Order qty [pcs]]])', 'min([Price])', 'max(sum([Price]), 3)', 'sum([Price] * 2)']) assert.equal(formulaText(parsed(text, true), columns), text);
});

test('sort, filter, group, and totals read one value', () => {
  const rows = [row({ id: '1', a: 10, b: 4 }), row({ id: '2', a: 3, b: 0 }), row({ id: '3', a: 9, b: 3 }), row({ id: '4', a: 1, b: 1, t: 'Box' })];
  const all = defsOf(col('ratio', '[Price] / [Order qty [pcs]]]', 'totals'), { id: 'twice', header: 'Twice', expression: { kind: 'call', fn: 'multiply', args: [{ kind: 'column', id: 'ratio' }, { kind: 'value', value: 2 }] }, total: 'sum' });
  const ids = (state: object): readonly unknown[] => deriveRows(storeOf(rows), queryOf(all, { columns: [], sort: [], filters: {}, ...state }, {}, 'UTC')).rows.flatMap((r) => (r?.kind === 'record' ? [r.id] : []));
  assert.deepEqual(ids({ sort: [{ col: 'ratio', dir: 'asc' }] }), ['4', '1', '3', '2'], 'the empty ratio comes last');
  assert.deepEqual(ids({ filters: { twice: { kind: 'number', min: 5 } } }), ['1', '3']);
  const grouped = deriveRows(storeOf(rows), queryOf(all, { columns: [], sort: [], filters: {}, group: [{ col: 't' }] }, {}, 'UTC'));
  const kit = grouped.rows.find((r) => r?.kind === 'group' && r.value === 'Kit');
  assert.ok(kit?.kind === 'group');
  assert.equal(kit.aggregates.ratio, Number((22 / 7).toPrecision(15)), 'the ratio of the totals');
  assert.equal(kit.aggregates.twice, 11, 'the sum of the values, without the empty one');
});

test('a column made of a column that totals as a formula totals over it', () => {
  const ratio = col('ratio', '[Price] / [Order qty [pcs]]]', 'totals');
  const pct: CalculatedColumn = { id: 'pct', header: 'Percent', total: 'totals', expression: { kind: 'call', fn: 'multiply', args: [{ kind: 'column', id: 'ratio' }, { kind: 'value', value: 100 }] } };
  const aggregate = defOf('pct', ratio, pct).agg?.of;
  assert.ok(typeof aggregate === 'function');
  assert.equal(aggregate([row({ a: 1, b: 2 }), row({ a: 2, b: 2 })]), 75);
});

test('a missing column and a circle are values the screen explains', () => {
  const one: CalculatedColumn = { id: 'one', header: 'One', expression: { kind: 'column', id: 'two' } };
  const two: CalculatedColumn = { id: 'two', header: 'Two', expression: { kind: 'call', fn: 'add', args: [{ kind: 'column', id: 'one' }, { kind: 'value', value: 1 }] } };
  const gone: CalculatedColumn = { id: 'gone', header: 'Gone', expression: { kind: 'column', id: 'cost' } };
  const over: CalculatedColumn = { id: 'over', header: 'Over', expression: { kind: 'call', fn: 'ifEmpty', args: [{ kind: 'column', id: 'gone' }, { kind: 'value', value: 1 }] } };
  const shown = (id: string): readonly unknown[] => {
    const c = defOf(id, one, two, gone, over);
    const v = c.value(row()) as Scalar;
    return [v, c.screen!(v)];
  };
  assert.deepEqual(shown('one'), ['#REF!', 'Made of itself']);
  assert.deepEqual(shown('two'), ['#REF!', 'Made of itself']);
  assert.deepEqual(shown('gone'), ['#REF!', 'No column "cost"']);
  assert.deepEqual(shown('over'), ['#REF!', 'No column "cost"']);
  const bad = defOf('c', col('c', '[Name] * 2', 'totals'));
  assert.equal(bad.screen!('#VALUE!'), 'Wrong kind of value');
});

test('a chain of columns that each read the last one twice stays quick', () => {
  const chain = Array.from({ length: 50 }, (_, i): CalculatedColumn => ({ id: `c${i}`, header: `c${i}`, total: 'totals', expression: { kind: 'call', fn: 'add', args: [{ kind: 'column', id: i ? `c${i - 1}` : 'a' }, { kind: 'column', id: i ? `c${i - 1}` : 'a' }] } }));
  const last = defOf('c49', ...chain);
  assert.equal(last.value(row({ a: 1 })), tidyOf(2 ** 50));
  assert.equal(last.agg!.of!([row({ a: 1 })]), tidyOf(2 ** 50));
});
const tidyOf = (n: number): number => (Number.isInteger(n) ? n : Number(n.toPrecision(15)));

test('a column that reads more than its record is read again', () => {
  let add = 1;
  const given: readonly ColumnDef<Row>[] = [{ id: 'a', header: 'Price', type: 'number', value: (r) => (r.a ?? 0) + add }];
  const { value } = resolveColumn(calculation([col('c', '[Price] * 2')], given as never).defs.at(-1)! as ColumnDef<Row>, 'UTC');
  const one = row();
  assert.equal(value(one), 22);
  add = 2;
  assert.equal(value(one), 24);
});

test('a saved state is read as untrusted', () => {
  const good = col('ok', '[Price]');
  let deep: Expression = { kind: 'value', value: 1 };
  for (let i = 0; i < 5000; i++) deep = { kind: 'call', fn: 'negate', args: [deep] };
  const wide: Expression = { kind: 'call', fn: 'max', args: Array.from({ length: 5000 }, () => ({ kind: 'value', value: 1 })) };
  const bad: readonly unknown[] = [
    null, 7, [], { ...good, id: 'a' }, { ...good, id: '' }, { ...good, id: 'fs-select' }, { ...good, header: 1 }, { ...good, id: 'x1', expression: deep }, { ...good, id: 'x2', expression: wide },
    { ...good, id: 'x3', expression: { kind: 'call', fn: 'constructor', args: [] } }, { ...good, id: 'x4', expression: { kind: 'call', fn: 'round', args: [] } },
    { ...good, id: 'x5', expression: { kind: 'total', fn: 'sum', of: good.expression } }, { ...good, id: 'x6', expression: { kind: 'value', value: {} } }, { ...good, id: 'x7', expression: { kind: 'value', value: NaN } },
  ];
  assert.deepEqual(calculation([...bad, good, good]).columns, [good]);
  assert.deepEqual(calculation([{ ...good, total: 'drop table', more: 1 }]).columns, [good]);
  assert.equal(calculation(Array.from({ length: 200 }, (_, i) => ({ ...good, id: `n${i}` }))).columns.length, 50);
  for (const raw of [undefined, null, 'x', {}]) assert.equal(calculation(raw).defs, columns);
});

const support: QuerySupport = { maxSort: 1, sort: ['a', 'b'], filter: { a: ['number'] }, calculated: { functions: ['divide', 'multiply'], filter: ['number'] } };
test('a server gets the trees of the columns a query names, and is asked for none it does not take', () => {
  const ratio = col('ratio', '[Price] / [Order qty [pcs]]]');
  const more: CalculatedColumn = { id: 'more', header: 'More', expression: { kind: 'call', fn: 'multiply', args: [{ kind: 'column', id: 'ratio' }, { kind: 'value', value: 2 }] } };
  const sum = col('sum', '[Price] + 1');
  const text = col('text', '[Name]');
  const c = calculation([more, ratio, sum, text]);
  assert.deepEqual(c.support(support)!.sort, ['a', 'b', 'more', 'ratio'], 'a function or a column the server lacks leaves its column out');
  assert.deepEqual(c.support(support)!.filter, { a: ['number'], more: ['number'], ratio: ['number'] });
  const plain: QuerySupport = { maxSort: 1, sort: ['a', 'b'], filter: {} };
  assert.equal(c.support(plain), plain);
  const sent = (sort: string) => c.sent({ sort: [{ col: sort, dir: 'asc' }], filters: {} }, support);
  assert.deepEqual(sent('a'), []);
  assert.deepEqual(sent('more')!.map((f) => f.id), ['ratio', 'more'], 'each after those it is made of');
  assert.equal(sent('sum'), null);
  assert.deepEqual(c.sent({ sort: [], filters: {}, where: { kind: 'and', nodes: [{ kind: 'condition', key: 'ratio', filter: { kind: 'number', min: 1 } }] } as never }, support)!.map((f) => f.id), ['ratio']);
});

test('a pivot computes a value over the records of each cell', () => {
  const rows = [row({ id: '1', a: 10, b: 4 }), row({ id: '2', a: 2, b: 2 }), row({ id: '3', a: 9, b: 0, t: 'Box' })];
  const pivot = { rows: ['t'], columns: [], values: [{ column: 'a', fn: 'sum' as const }], calculated: [{ header: 'Per piece', expression: parsed('sum([Price]) / sum([Order qty [pcs]]])', true) }] };
  const c = calculation([]);
  const plan = pivotPlan(pivot, c.defs, { zone: 'UTC', msgs: DEFAULT_MESSAGES, text: {}, loc: undefined, calculation: c });
  const view = plan.view(rows, {});
  assert.ok(typeof view === 'object');
  assert.deepEqual([...view.lines, view.total!].map((l) => view.columns.map((d) => d.value(l))), [['Box', 9, null], ['Kit', 12, 2], ['Total', 21, 3.5]]);
  const request = plan.request({});
  assert.ok(typeof request === 'object' && request.kind === 'pivot');
  assert.deepEqual([request.aggregates.map((x) => x.key), request.formulas], [['0'], [{ key: '1', expression: pivot.calculated[0]!.expression }]], 'a server gets the formula beside the aggregates');
  assert.ok(c.takes(pivot.calculated[0]!.expression, support));
  assert.ok(!c.takes(parsed('sum([Price]) + 1', true), support));
  assert.throws(() => pivotPlan(pivot, columns, { zone: 'UTC', msgs: DEFAULT_MESSAGES, text: {}, loc: undefined }), /calculatedColumns/);
  assert.throws(() => pivotPlan({ ...pivot, calculated: [{ header: 'x', expression: { kind: 'total', fn: 'sum', of: { kind: 'column', id: 'nope' } } }] }, c.defs, { zone: 'UTC', msgs: DEFAULT_MESSAGES, text: {}, loc: undefined, calculation: c }), /no column "nope"/);
});

test('the first view shows calculated columns and values', () => {
  const rows = [row()];
  const at = { columns, source: storeOf(rows), zone: 'UTC', locale: 'en', calculatedColumns: gridCalculated() };
  const html = JSON.stringify(gridFirstView({ ...at, columnState: { columns: [], sort: [], filters: {}, calculated: [{ ...col('c', '[Price] * 1.5'), header: 'Half more' }] } } as never));
  assert.match(html, /Half more/);
  assert.match(html, /15/);
  const pivoted = JSON.stringify(gridFirstView({ ...at, pivotEngine: gridPivot, pivot: { rows: ['t'], columns: [], calculated: [{ header: 'Per piece', expression: parsed('sum([Price]) / sum([Order qty [pcs]]])', true) }] } } as never));
  assert.match(pivoted, /Per piece/);
  assert.match(pivoted, /2\.5/);
});

test('the word at the caret is a name, a bracket, or nothing inside quotes', () => {
  assert.deepEqual(wordAt('1 + ro', 6), { from: 4, column: false, word: 'ro' });
  assert.deepEqual(wordAt('1 + [Order q', 12), { from: 4, column: true, word: 'Order q' });
  assert.deepEqual(wordAt('[a]]b', 5), { from: 0, column: true, word: 'a]b' });
  assert.deepEqual(wordAt('[a] + ', 6), { from: 6, column: false, word: '' });
  assert.equal(wordAt('"[a', 3), null);
});
