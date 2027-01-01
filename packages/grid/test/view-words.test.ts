// A view from words without a page: what the schema offers by column and by server, what an answer becomes, what is left
// out of it and why, and a change in words.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { QuerySupport } from '@flowact/data';
import { gridCalculated } from '../src/calculated.ts';
import { normalizeState, type ColumnDef, type ColumnState } from '../src/columns.ts';
import { gridFormatRules } from '../src/format-rules.ts';
import { gridPivot } from '../src/pivot.ts';
import { describeView, readView, viewSchema, type ViewOptions } from '../src/view-words.ts';

interface Order { readonly id: string; readonly region: string; readonly state: string; readonly due: string; readonly cost: number; readonly note: string }
const columns: readonly ColumnDef<Order>[] = [
  { id: 'id', header: 'Order', value: (r) => r.id, sortable: false },
  { id: 'region', header: 'Region', value: (r) => r.region, type: 'set', groupable: true },
  { id: 'state', header: 'Status', value: (r) => r.state, type: 'set', options: ['open', 'late'], format: (v) => ({ open: 'Open', late: 'Late' })[String(v)] ?? '' },
  { id: 'due', header: 'Due', value: (r) => r.due, type: 'date', groupable: ['month', 'year'] },
  { id: 'cost', header: 'Cost', value: (r) => r.cost, type: 'number' },
  { id: 'note', header: 'Note', value: (r) => r.note, filterable: false },
];
const options: ViewOptions<Order> = { columns, formatRules: gridFormatRules(), zone: 'UTC' };
const start = normalizeState(columns);
const support: QuerySupport = { sort: ['cost', 'due'], maxSort: 1, filter: { region: ['set'], due: ['date'], cost: ['compare'], id: ['contains'] }, group: { keys: { region: ['value'], due: ['year'] }, depth: 1 }, where: { groups: ['and'], depth: 1 } };

type Json = { readonly [key: string]: Json } & { readonly enum?: readonly unknown[]; readonly anyOf?: readonly Json[]; readonly items: Json; readonly properties: Json; readonly required: readonly string[]; readonly $defs: Json };
const schemaOf = (given: ViewOptions<Order>, state?: ColumnState): Json => viewSchema(given, state) as unknown as Json;
/** Checks a value against the words of JSON Schema this module writes. */
function fits(root: Json, schema: Json, value: unknown): boolean {
  if (schema['$ref']) return fits(root, root.$defs[String(schema['$ref']).split('/').at(-1)!]!, value);
  if (schema.anyOf) return schema.anyOf.some((one) => fits(root, one, value));
  if (schema.enum) return schema.enum.includes(value);
  const types = ([] as unknown[]).concat(schema['type']);
  if (!types.includes(value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) && types.includes('integer') ? 'integer' : typeof value)) return false;
  if (Array.isArray(value)) return value.every((v) => fits(root, schema.items, v));
  if (typeof value !== 'object' || value === null) return true;
  return schema.required.every((k) => k in value) && Object.entries(value).every(([k, v]) => schema.properties[k] !== undefined && fits(root, schema.properties[k], v));
}
const NOTHING = { sort: null, filters: null, where: null, group: null, columns: null, formatRules: null };
const LATE = {
  ...NOTHING,
  sort: [{ col: 'cost', dir: 'desc' }],
  filters: [{ col: 'state', filter: { kind: 'set', values: ['late'] } }, { col: 'due', filter: { kind: 'relative', unit: 'month', from: -1, to: -1 } }],
  group: [{ col: 'region', unit: null }],
};

test('an answer the schema allows is applied whole, and said in words', () => {
  const schema = schemaOf(options);
  const answer = {
    ...LATE,
    where: { kind: 'or', nodes: [{ kind: 'condition', key: 'cost', filter: { kind: 'compare', op: 'greaterThan', value: 5 }, not: false }, { kind: 'and', nodes: [{ kind: 'condition', key: 'id', filter: { kind: 'text', op: 'contains', value: 'A' }, not: true }] }] },
    columns: [{ col: 'note', hidden: true }],
    formatRules: [{ col: 'cost', name: null, kind: 'rank', count: 3, pick: 'largest', color: 'danger' }, { col: 'cost', name: null, kind: 'bar', color: 'info' }],
  };
  assert.ok(fits(schema, schema, answer));
  const { state, refused } = readView(options, start, JSON.stringify(answer));
  assert.deepEqual(refused, []);
  const { formatRules, ...rest } = state;
  assert.deepEqual([normalizeState(columns, state), formatRules?.length], [rest, 2], 'the grid keeps all of it');
  assert.deepEqual(describeView(options, start, state), [
    'Status: Late', 'Due: Last month', 'Conditions: (Cost: Greater than 5 or not (Order: contains A))', 'Grouped by Region', 'Sorted by Cost descending', 'Hidden: Note',
    'Formatting rule: Cost, one of the 3 largest', 'Formatting rule: Cost, Length by value',
  ]);
  assert.deepEqual(describeView(options, state, start), [
    'Status: no filter', 'Due: no filter', 'No conditions', 'Not grouped', 'Not sorted', 'Shown: Note', 'Formatting rule deleted: Cost, one of the 3 largest', 'Formatting rule deleted: Cost, Length by value',
  ]);
  assert.deepEqual(describeView(options, state, state), []);
  assert.equal(readView(options, state, answer).state, state, 'the same again changes nothing');
});

test('what an answer does not name stays, and an empty list takes a part away', () => {
  const had = readView(options, start, LATE).state;
  assert.equal(readView(options, had, NOTHING).state, had);
  assert.equal(readView(options, had, {}).state, had);
  const one = readView(options, had, { filters: [{ col: 'due', filter: null }, { col: 'cost', filter: { kind: 'number', min: 1, max: null } }] }).state;
  assert.deepEqual(one.filters, { state: { kind: 'set', values: ['late'] }, cost: { kind: 'number', min: 1 } });
  assert.deepEqual(one.group, [{ col: 'region' }]);
  const none = readView(options, had, { sort: [], group: [], where: { kind: 'and', nodes: [] }, formatRules: [] });
  assert.deepEqual([none.state.sort, none.state.group, none.state.where, none.state.formatRules, none.refused], [[], undefined, undefined, undefined, []]);
});

test('an answer is untrusted data: what does not stand is left out and told, and the rest is applied', () => {
  const told = (answer: unknown, given = options) => readView(given, start, answer);
  const why = (answer: unknown, given = options): readonly string[] => told(answer, given).refused.map((r) => [r.part, r.col, r.why].filter((x) => x).join(' '));
  for (const answer of [null, undefined, 1, 'not JSON', '[1]', [], '"x"']) {
    const read = told(answer);
    assert.equal(read.state, start);
    assert.deepEqual(read.refused, [{ part: 'answer', why: 'shape', text: 'Not understood: the answer' }]);
  }
  assert.deepEqual(why({ sort: 'cost', filters: { cost: 1 }, where: 3, group: [1], columns: [{ col: 'note', hidden: 'yes' }], formatRules: [null] }), ['sort shape', 'filters shape', 'where shape', 'group shape', 'columns note shape', 'formatRules shape']);
  assert.deepEqual(why({ sort: [{ col: 'id', dir: 'asc' }, { col: 'cost', dir: 'up' }, { col: 'x', dir: 'asc' }, { col: 'cost', dir: 'asc' }, { col: 'cost', dir: 'desc' }] }), ['sort id cannot', 'sort cost shape', 'sort x column', 'sort cost many']);
  const filters = [
    { col: 'note', filter: { kind: 'text', op: 'contains', value: 'x' } }, { col: 'cost', filter: { kind: 'text', op: 'contains', value: 'x' } }, { col: 'cost', filter: { kind: 'number', min: 1, max: '9' } }, { col: 'cost', filter: { kind: 'number' } },
    { col: 'state', filter: { kind: 'set', values: ['Late'] } }, { col: 'state', filter: { kind: 'set', values: ['late', {}] } }, { col: 'state', filter: { kind: 'set', values: [] } }, { col: 'due', filter: { kind: 'relative', unit: 'month', from: 1, to: 0 } },
    { col: '__proto__', filter: { kind: 'blank', blank: true } }, { col: 'constructor', filter: null },
  ];
  assert.deepEqual(why({ filters }), ['filters note cannot', 'filters cost cannot', 'filters cost shape', 'filters cost shape', 'filters state value', 'filters state shape', 'filters state shape', 'filters due shape', 'filters __proto__ column', 'filters constructor column']);
  assert.equal(told({ filters }).state, start);
  assert.deepEqual(why({ group: [{ col: 'cost' }, { col: 'due', unit: 'week' }, { col: 'due' }, { col: 'region', unit: 'day' }] }), ['group cost cannot', 'group due cannot', 'group due cannot', 'group region cannot']);
  const branch = { kind: 'condition', key: 'cost', filter: { kind: 'compare', op: 'equals', value: 1 } };
  const half = told({ where: { kind: 'or', nodes: [branch, { ...branch, key: 'price' }] }, sort: [{ col: 'cost', dir: 'asc' }] });
  assert.equal(half.state.where, undefined, 'an or without a branch would find fewer rows');
  assert.deepEqual(half.state.sort, [{ col: 'cost', dir: 'asc' }]);
  assert.equal(half.refused[0]!.text, 'There is no column "price"');
  let deep: unknown = branch;
  for (let i = 0; i < 500; i++) deep = { kind: 'and', nodes: [deep] };
  assert.deepEqual(why({ where: deep }), ['where many']);
  assert.deepEqual(why({ columns: columns.map((c) => ({ col: c.id, hidden: true })) }), ['columns note cannot'], 'one column stays');
  assert.deepEqual(why({ formatRules: [{ col: 'note', kind: 'bar', color: 'info' }, { col: 'cost', kind: 'bar', color: 'url(x)' }, { col: 'state', kind: 'match', filter: { kind: 'set', values: ['x'] }, color: 'info' }] }), ['formatRules note cannot', 'formatRules cost shape', 'formatRules state value']);
  assert.deepEqual(why({ formatRules: Array(60).fill({ col: 'cost', kind: 'bar', color: 'info' }) }), ['formatRules cost many']);
  assert.ok(told({ sort: [{ col: 'x'.repeat(9999), dir: 'asc' }] }).refused[0]!.text.length < 200);
});

test('with a server only what it declares is offered and read', () => {
  const given = { ...options, support };
  const schema = schemaOf(given);
  const ids = (part: string): unknown => JSON.stringify(schema.properties[part]);
  assert.match(String(ids('sort')), /"cost","due"|"due","cost"/);
  assert.doesNotMatch(String(ids('sort')), /"region"/);
  assert.doesNotMatch(JSON.stringify(schema), /"rank"|"weeks?"\],"kind"/);
  assert.deepEqual(schema.properties['where']!.anyOf![0]!.properties['kind']!.enum, ['and']);
  assert.equal(schema.$defs['group'], undefined, 'one group is as deep as the server goes');
  const read = (answer: unknown) => readView(given, start, answer);
  assert.ok(!fits(schema, schema, { ...LATE }), 'the status is not one of its filters');
  const { state, refused } = read({ ...LATE, sort: [{ col: 'cost', dir: 'desc' }, { col: 'due', dir: 'asc' }], group: [{ col: 'region', unit: null }, { col: 'due', unit: 'year' }] });
  assert.deepEqual(refused.map((r) => r.text), ['Too many at once: sorting', 'The server cannot filter Status that way', 'Too many at once: grouping']);
  assert.deepEqual([state.sort, state.filters, state.group], [[{ col: 'cost', dir: 'desc' }], { due: { kind: 'relative', unit: 'month', from: -1, to: -1 } }, [{ col: 'region' }]]);
  const of = (key: string, filter: unknown, more = {}): unknown => ({ kind: 'condition', key, filter, ...more });
  const due = of('due', { kind: 'relative', unit: 'day', from: 0, to: 0 });
  assert.deepEqual(read({ where: { kind: 'and', nodes: [due] } }).refused, []);
  for (const where of [{ kind: 'or', nodes: [due] }, { kind: 'and', nodes: [of('due', { kind: 'date', from: '2027-01-01' }, { not: true })] }, { kind: 'and', nodes: [{ kind: 'and', nodes: [due] }] }]) assert.equal(read({ where }).refused[0]?.why, 'server', JSON.stringify(where));
  assert.deepEqual(read({ group: [{ col: 'due', unit: 'month' }] }).refused.map((r) => r.why), ['server']);
  const bare = schemaOf({ ...options, support: { sort: [], maxSort: 0, filter: {} } });
  assert.deepEqual(Object.keys(bare.properties), ['columns', 'formatRules']);
});

test('the schema names no value of a record unless the app gives it, and only the parts asked for', () => {
  assert.doesNotMatch(JSON.stringify(viewSchema(options)), /North/);
  const schema = schemaOf({ ...options, values: { region: ['North', 'South'] }, parts: ['filters'] });
  assert.deepEqual(Object.keys(schema.properties), ['filters']);
  assert.match(JSON.stringify(schema), /"enum":\["North","South"\]/);
  assert.match(JSON.stringify(schema), /\\"late\\" is Late/);
  assert.deepEqual(readView({ ...options, values: { region: ['North'] } }, start, { filters: [{ col: 'region', filter: { kind: 'set', values: ['East'] } }] }).refused.map((r) => r.text), ['Region has no such value']);
  assert.deepEqual(readView({ ...options, parts: ['filters'] }, start, { sort: [], columns: [{ col: 'note', hidden: true }] }).refused.map((r) => r.why), ['cannot', 'cannot']);
});

test('a pivot takes filters alone, calculated columns count, and a grid without rules has none', () => {
  assert.deepEqual(Object.keys(schemaOf({ ...options, pivotEngine: gridPivot, pivot: { rows: ['region'], columns: [], values: [] } } as ViewOptions<Order>).properties), ['filters', 'where']);
  const { formatRules: _, ...plain } = options;
  assert.ok(!('formatRules' in schemaOf(plain).properties));
  const state: ColumnState = { ...start, calculated: [{ id: 'double', header: 'Double', expression: { kind: 'call', fn: 'multiply', args: [{ kind: 'column', id: 'cost' }, { kind: 'value', value: 2 }] } }] };
  const given = { ...options, calculatedColumns: gridCalculated() };
  assert.match(JSON.stringify(viewSchema(given, state)), /double is Double/);
  const read = readView(given, state, { sort: [{ col: 'double', dir: 'asc' }] });
  assert.deepEqual(read.refused, []);
  assert.deepEqual(describeView(given, state, read.state), ['Sorted by Double ascending']);
  assert.deepEqual(describeView(given, state, start).at(-1), 'Calculated columns changed');
});

test('a state that names no columns keeps their order, and a moved column is told', () => {
  const { state } = readView(options, { columns: [], sort: [], filters: {} }, { columns: [{ col: 'cost', hidden: true }] });
  assert.deepEqual(state.columns.map((c) => c.id), columns.map((c) => c.id));
  assert.deepEqual(describeView(options, { columns: [], sort: [], filters: {} }, state), ['Hidden: Cost']);
  assert.deepEqual(describeView(options, start, { ...start, columns: [...start.columns].reverse() }), ['Columns moved, pinned, or resized']);
  assert.deepEqual(describeView({ ...options, locale: 'en-US', messages: { viewFilter: (c, f) => `${c}=${f}` } }, start, { ...start, filters: { due: { kind: 'date', from: '2027-01-02' }, cost: { kind: 'number', max: 1500 } } }), ['Due=from 01/02/2027', 'Cost=up to 1,500']);
});
