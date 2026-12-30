import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import { createStore, deriveRows, type Id, type Row } from '@flowact/data';

interface Item {
  readonly id: string;
  readonly parent?: string;
  readonly name: string;
  readonly team: string | null;
  readonly kind?: string;
  readonly hours: number | null;
}

const store = (items: Item[]) => createStore<Item>({ getId: (r) => r.id, records: items });
const shape = (rows: readonly Row[]): string[] =>
  rows.map((r) => (r.kind === 'group' ? `${'#'.repeat(r.depth + 1)} ${String(r.value)} (${r.count})` : `${'  '.repeat(r.level)}${String(r.id)}${r.context ? '*' : ''}`));

const items: Item[] = [
  { id: 'a', name: 'b10', team: 'x', hours: 3 },
  { id: 'b', name: 'b2', team: 'y', hours: null },
  { id: 'c', name: 'a', team: null, hours: 5 },
  { id: 'd', name: 'b2', team: 'x', hours: 1 },
];

test('sort: keys in order, numeric-aware strings, empty last both ways, ties by source order', () => {
  const s = store(items);
  const name = deriveRows(s, { sort: [{ value: (r) => r.name, dir: 'asc' }] });
  assert.deepEqual(shape(name.rows), ['c', 'b', 'd', 'a']);
  const team = deriveRows(s, { sort: [{ value: (r) => r.team, dir: 'desc' }, { value: (r) => r.hours, dir: 'asc' }] });
  assert.deepEqual(shape(team.rows), ['b', 'd', 'a', 'c']);
});

test('filter keeps matching records and counts them', () => {
  const r = deriveRows(store(items), { filter: (i) => i.team === 'x' });
  assert.deepEqual(shape(r.rows), ['a', 'd']);
  assert.equal(r.count, 2);
});

const tree: Item[] = [
  { id: 'p', name: 'p', team: 'x', hours: 1 },
  { id: 'q', parent: 'p', name: 'q', team: 'y', hours: 2 },
  { id: 'r', parent: 'q', name: 'r', team: 'x', hours: 4 },
  { id: 's', name: 's', team: 'y', hours: 8 },
  { id: 'o', parent: 'missing', name: 'o', team: 'y', hours: 16 },
];
const parent = (i: Item): string | undefined => i.parent;

test('tree: levels, collapse hides descendants, a missing parent makes a root', () => {
  const s = store(tree);
  assert.deepEqual(shape(deriveRows(s, { parent }).rows), ['p', '  q', '    r', 's', 'o']);
  const folded = deriveRows(s, { parent, collapsed: new Set<Id>(['q']) });
  assert.deepEqual(shape(folded.rows), ['p', '  q', 's', 'o']);
  assert.equal(folded.indexOf('r'), -1);
  assert.equal(folded.indexOf('s'), 2);
});

test('tree with a filter keeps ancestors as context and does not count them', () => {
  const r = deriveRows(store(tree), { parent, filter: (i) => i.id === 'r', aggregates: [{ key: 'h', fn: 'sum', value: (i) => i.hours }] });
  assert.deepEqual(shape(r.rows), ['p*', '  q*', '    r']);
  assert.equal(r.count, 1);
  assert.deepEqual(r.totals, { h: 4 });
});

test('group and tree together: subtrees stay under their root group', () => {
  const r = deriveRows(store(tree), { parent, groupBy: [{ value: (i) => i.team }] });
  assert.deepEqual(shape(r.rows), ['# x (3)', 'p', '  q', '    r', '# y (2)', 's', 'o']);
});

test('multi-level groups: fixed order keeps empty groups, unknown values trail sorted, collapse hides inner rows', () => {
  const s = store([...items, { id: 'e', name: 'e', team: 'z', kind: 'bug', hours: 2 }]);
  const groupBy = [{ value: (i: Item) => i.team, order: ['y', 'w'] }, { value: (i: Item) => i.kind ?? null }];
  const r = deriveRows(s, { groupBy });
  assert.deepEqual(shape(r.rows), ['# y (1)', '## null (1)', 'b', '# w (0)', '# x (2)', '## null (2)', 'a', 'd', '# z (1)', '## bug (1)', 'e', '# null (1)', '## null (1)', 'c']);
  const folded = deriveRows(s, { groupBy, collapsedGroups: new Set([JSON.stringify(['x'])]) });
  assert.deepEqual(shape(folded.rows).slice(3, 6), ['# w (0)', '# x (2)', '# z (1)']);
});

test('NaN after every valued group and before null, in any record order; sort puts it there ascending, first descending', () => {
  const values = [Number.NaN, 2, 'a', null, true, 10, Number.NaN];
  for (let shift = 0; shift < values.length; shift++) {
    const rotated = [...values.slice(shift), ...values.slice(0, shift)];
    for (const order of [rotated, [...rotated].reverse()]) {
      const s = { ids: () => order.map((_, i) => i), get: (id: Id) => order[id as number] };
      const r = deriveRows(s, { groupBy: [{ value: (x) => x }] });
      assert.deepEqual(
        r.rows.flatMap((row) => (row.kind === 'group' ? [`${String(row.value)} (${row.count})`] : [])),
        ['true (1)', '2 (1)', '10 (1)', 'a (1)', 'NaN (2)', 'null (1)'],
        String(order),
      );
      const sorted = (dir: 'asc' | 'desc') => deriveRows(s, { sort: [{ value: (x) => x, dir }] }).rows.map((row) => String(order[(row as { id: number }).id]));
      assert.deepEqual(sorted('asc'), ['true', '2', '10', 'a', 'NaN', 'NaN', 'null'], String(order));
      assert.deepEqual(sorted('desc'), ['NaN', 'NaN', 'a', '10', '2', 'true', 'null'], String(order));
    }
  }
});

test('aggregates per group and in total; nulls skipped; avg of nothing is null', () => {
  const r = deriveRows(store(items), {
    groupBy: [{ value: (i) => i.team }],
    aggregates: [
      { key: 'sum', fn: 'sum', value: (i) => i.hours },
      { key: 'avg', fn: 'avg', value: (i) => i.hours },
      { key: 'n', fn: 'count', value: (i) => i.hours },
      { key: 'max', fn: 'max', value: (i) => i.hours },
    ],
  });
  const groups = r.rows.filter((x) => x.kind === 'group');
  assert.deepEqual(groups.map((g) => [g.value, g.aggregates]), [
    ['x', { sum: 4, avg: 2, n: 2, max: 3 }],
    ['y', { sum: null, avg: null, n: 0, max: null }],
    [null, { sum: 5, avg: 5, n: 1, max: 5 }],
  ]);
  assert.deepEqual(r.totals, { sum: 9, avg: 3, n: 3, max: 5 });
});

test('indexOf agrees with rows for every visible record', () => {
  const r = deriveRows(store(tree), { parent, groupBy: [{ value: (i) => i.team }] });
  r.rows.forEach((row, i) => {
    if (row.kind === 'record') assert.equal(r.indexOf(row.id), i);
  });
});

test('10,000 records, two group levels, tree depth 3, two sort keys: derivation time', () => {
  const big: Item[] = [];
  for (let i = 0; i < 10_000; i++) {
    const depth = i % 4;
    big.push({ id: `t${i}`, ...(depth > 0 && { parent: `t${i - 1}` }), name: `n${(i * 7919) % 10_000}`, team: `team${i % 5}`, kind: `k${i % 3}`, hours: i % 13 });
  }
  const s = store(big);
  const query = {
    parent,
    groupBy: [{ value: (i: Item) => i.team }, { value: (i: Item) => i.kind ?? null }],
    sort: [{ value: (i: Item) => i.name, dir: 'asc' as const }, { value: (i: Item) => i.hours, dir: 'desc' as const }],
    aggregates: [{ key: 'h', fn: 'sum' as const, value: (i: Item) => i.hours }],
  };
  deriveRows(s, query);
  const times: number[] = [];
  for (let k = 0; k < 5; k++) {
    const t0 = performance.now();
    const r = deriveRows(s, query);
    times.push(performance.now() - t0);
    assert.equal(r.count, 10_000);
  }
  const median = times.sort((a, b) => a - b)[2] as number;
  console.log(`deriveRows 10k median ${median.toFixed(1)} ms`);
  // About 15 ms idle. The bound catches only an order-of-magnitude regression under any load; bench/rows.ts measures.
  timing.ok(median < 1000, `median ${median} ms`);
});

test('tree: a record on a parent cycle is a root; records hanging off the cycle stay under their parent', () => {
  const looped: Item[] = [
    { id: 'x', parent: 'y', name: 'x', team: 't', hours: 1 },
    { id: 'y', parent: 'x', name: 'y', team: 't', hours: 2 },
    { id: 's', parent: 's', name: 's', team: 't', hours: 4 },
    { id: 'k', parent: 'x', name: 'k', team: 't', hours: 8 },
  ];
  const r = deriveRows(store(looped), { parent, aggregates: [{ key: 'h', fn: 'sum', value: (i) => i.hours }] });
  assert.deepEqual(shape(r.rows), ['x', '  k', 'y', 's']);
  assert.equal(r.count, 4);
  assert.deepEqual(r.totals, { h: 15 });
});

test('property: with any parent pointers, rows hold each kept record once and agree with count and totals', () => {
  let seed = 5;
  const rand = (n: number): number => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed % n;
  };
  for (let round = 0; round < 300; round++) {
    const n = 1 + rand(12);
    const list: Item[] = Array.from({ length: n }, (_, i) => ({
      id: `r${i}`,
      ...(rand(4) > 0 && { parent: `r${rand(n + 2)}` }),
      name: `r${i}`,
      team: rand(2) ? 'x' : 'y',
      hours: rand(10),
    }));
    const filter = rand(2) ? (i: Item) => i.team === 'x' : undefined;
    const r = deriveRows(store(list), { parent, ...(filter && { filter }), ...(rand(2) && { groupBy: [{ value: (i: Item) => i.hours! % 2 }] }), aggregates: [{ key: 'h', fn: 'sum', value: (i) => i.hours }] });
    const records = r.rows.filter((row) => row.kind === 'record');
    const ids = records.map((row) => row.id);
    assert.equal(new Set(ids).size, ids.length, `round ${round}: a record shows once`);
    const shown = records.filter((row) => !row.context);
    assert.equal(shown.length, r.count, `round ${round}: every matching record has a row`);
    const sum = shown.reduce((acc, row) => acc + list.find((i) => i.id === row.id)!.hours!, 0);
    assert.equal(r.count ? sum : null, r.totals.h, `round ${round}: totals cover the rows`);
  }
});
