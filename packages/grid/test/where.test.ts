// Filter trees in the column state: what a saved tree may hold, and the rows it keeps. The tree is read as untrusted
// JSON, so anything malformed drops the whole of it rather than one branch, and random trees are checked against a
// naive evaluator written apart from the one the grid builds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveRows, type ColumnFilter, type FilterNode, type Scalar } from '@flowact/data';
import { COMPARE_OPS, normalizeState, queryOf, setFilter, TEXT_OPS, type ColumnDef, type ColumnState } from '../src/columns.ts';

interface Item {
  readonly id: number;
  readonly name: string;
  readonly cost: number | null;
  readonly due: string;
}

const defs: ColumnDef<Item>[] = [
  { id: 'name', header: 'Name', value: (r) => r.name },
  { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.cost },
  { id: 'due', header: 'Due', type: 'date', value: (r) => r.due },
  { id: 'note', header: 'Note', value: () => '', filterable: false },
];

/** The design's case: a cost of 10, an empty one, 50, and 5. */
const items: Item[] = [
  { id: 0, name: 'Kim', cost: 10, due: '2026-01-10' },
  { id: 1, name: 'Lee', cost: null, due: '' },
  { id: 2, name: 'Kim', cost: 50, due: '2026-03-01' },
  { id: 3, name: 'Park', cost: 5, due: '2026-02-01' },
];

const sourceOf = (records: readonly Item[]) => ({ ids: () => records.map((r) => r.id), get: (id: Scalar) => records[Number(id)] });
const base = (): ColumnState => normalizeState(defs);
const shown = (state: ColumnState, records: readonly Item[] = items): number[] =>
  deriveRows(sourceOf(records), queryOf(defs, state, {})).rows.flatMap((r) => (r.kind === 'record' ? [Number(r.id)] : []));
/** The state a saved tree restores to, read back through JSON as a stored one is. */
const saved = (where: unknown, state: ColumnState = base()): ColumnState => normalizeState(defs, JSON.parse(JSON.stringify({ ...state, where })) as ColumnState);

const min10: FilterNode = { kind: 'condition', key: 'cost', filter: { kind: 'number', min: 10 } };

test('a state without a tree keeps the keys and rows it always had', () => {
  const plain = setFilter(base(), 'name', { kind: 'text', op: 'contains', value: 'k' });
  assert.deepEqual(Object.keys(plain), ['columns', 'sort', 'filters']);
  const back = normalizeState(defs, JSON.parse(JSON.stringify(plain)) as ColumnState);
  assert.deepEqual(back, plain, 'a saved state without the new key reads back as it was');
  assert.equal('where' in back, false, 'and writes no key for it');
  assert.deepEqual(shown(back), [0, 2, 3]);
  assert.equal(queryOf(defs, base(), {}).filter, undefined, 'no filter and no tree leaves the query without one');
});

test('a condition keeps the rows that match and its not keeps exactly the rest, empty values included', () => {
  assert.deepEqual(shown(saved(min10)), [0, 2]);
  assert.deepEqual(shown(saved({ ...min10, not: true })), [1, 3], 'the empty cost falls on the not side');
  assert.deepEqual(shown(saved({ kind: 'or', nodes: [min10, { ...min10, not: true }] })), [0, 1, 2, 3], 'a condition and its not cover every row');
});

test('AND and OR nest, and the tree narrows the column filters rather than replacing them', () => {
  const tree: FilterNode = {
    kind: 'or',
    nodes: [
      { kind: 'condition', key: 'name', filter: { kind: 'text', op: 'equals', value: 'park' } },
      { kind: 'and', nodes: [min10, { kind: 'condition', key: 'due', filter: { kind: 'date', from: '2026-02-01' } }] },
    ],
  };
  assert.deepEqual(shown(saved(tree)), [2, 3], 'Park, or a cost of 10 and up due in February or later');
  const narrowed = saved(tree, setFilter(base(), 'name', { kind: 'text', op: 'startsWith', value: 'k' }));
  assert.deepEqual(shown(narrowed), [2], 'the column filter and the tree both apply');
  const sameColumn = saved({ kind: 'condition', key: 'cost', filter: { kind: 'number', max: 10 } }, setFilter(base(), 'cost', { kind: 'number', min: 10 }));
  assert.deepEqual(shown(sameColumn), [0], 'two conditions on one column are ANDed, not merged');
});

test('a tree with any malformed part is dropped whole, so every row stays visible', () => {
  const malformed: unknown[] = [
    { kind: 'condition', key: 'nope', filter: { kind: 'number', min: 10 } },
    { kind: 'condition', key: 'note', filter: { kind: 'text', op: 'contains', value: 'x' } },
    { kind: 'condition', key: 7, filter: { kind: 'number', min: 10 } },
    { kind: 'condition', key: 'cost', filter: { kind: 'range', min: 10 } },
    { kind: 'condition', key: 'cost', filter: null },
    { kind: 'condition', key: 'cost', filter: { kind: 'number', min: 10 }, not: 'yes' },
    { kind: 'where', nodes: [min10] },
    { kind: 'and', nodes: min10 },
    { kind: 'and', nodes: [min10, { kind: 'condition', key: 'nope', filter: { kind: 'number', min: 1 } }] },
    { kind: 'or', nodes: [min10, { kind: 'and', nodes: [{ kind: 'condition', key: 'cost', filter: { kind: 'blank' } }] }] },
    null,
    'cost',
    [min10],
  ];
  for (const where of malformed) {
    const state = saved(where);
    assert.equal(state.where, undefined, `dropped: ${JSON.stringify(where)}`);
    assert.equal('where' in state, false, `no key left: ${JSON.stringify(where)}`);
    assert.deepEqual(shown(state), [0, 1, 2, 3], `every row stays: ${JSON.stringify(where)}`);
  }
});

test('a condition that filters nothing and a group left empty are pruned, and the rest of the tree stands', () => {
  const empty = { kind: 'condition', key: 'name', filter: { kind: 'text', op: 'contains', value: '' } };
  assert.equal(saved(empty).where, undefined);
  assert.equal(saved({ kind: 'and', nodes: [] }).where, undefined);
  assert.equal(saved({ kind: 'or', nodes: [{ kind: 'and', nodes: [empty] }] }).where, undefined);
  assert.deepEqual(saved({ kind: 'and', nodes: [min10, empty] }).where, { kind: 'and', nodes: [min10] }, 'the active condition stays');
  assert.deepEqual(shown(saved({ kind: 'and', nodes: [min10, empty] })), [0, 2]);
});

test('a saved tree survives JSON unchanged, and one nested deeper than eight groups is dropped', () => {
  const nest = (depth: number): FilterNode => ({ kind: depth % 2 ? 'and' : 'or', nodes: [depth > 1 ? nest(depth - 1) : min10] });
  const eight = saved(nest(8));
  assert.deepEqual(eight.where, nest(8));
  assert.deepEqual(normalizeState(defs, eight), eight, 'normalizing twice changes nothing');
  assert.deepEqual(shown(eight), [0, 2]);
  assert.equal(saved(nest(9)).where, undefined);
  assert.deepEqual(shown(saved(nest(9))), [0, 1, 2, 3]);
});

/** Deterministic PRNG so a failing seed can be replayed. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** The naive reading of one filter, written apart from the grid's: no Set, no shared helper. */
function naive(f: ColumnFilter, v: Scalar): boolean {
  const text = v === null ? '' : String(v);
  switch (f.kind) {
    case 'text': {
      const a = text.toLowerCase();
      const b = f.value.toLowerCase();
      const at = a.indexOf(b);
      switch (f.op) {
        case 'equals': return a === b;
        case 'notEquals': return a !== b;
        case 'startsWith': return a.slice(0, b.length) === b;
        case 'endsWith': return a.length >= b.length && a.slice(a.length - b.length) === b;
        case 'contains': return at >= 0;
        case 'notContains': return at < 0;
      }
    }
    case 'compare':
      return f.op === 'notEquals' ? v !== f.value : typeof v === 'number' && (f.op === 'equals' ? v === f.value : f.op === 'greaterThan' ? v > f.value : v < f.value);
    case 'number':
      return typeof v === 'number' && (f.min === undefined || v >= f.min) && (f.max === undefined || v <= f.max);
    case 'date': {
      const d = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
      return d !== null && (f.from === undefined || d >= f.from) && (f.to === undefined || d <= f.to);
    }
    case 'set':
      return f.values.some((x) => x === v);
    case 'blank':
      return (v === null || v === '') === f.blank;
    case 'relative':
      throw new Error('tested against a clock in columns.test.ts');
  }
}

const read: Readonly<Record<string, (r: Item) => Scalar>> = { name: (r) => r.name, cost: (r) => r.cost, due: (r) => r.due };

/** The naive reading of a tree: one record at a time, straight down the nodes. */
function naiveTree(node: FilterNode, record: Item): boolean {
  if (node.kind === 'condition') {
    const hit = naive(node.filter, (read[node.key] as (r: Item) => Scalar)(record));
    return node.not === true ? !hit : hit;
  }
  const kids = node.nodes.map((n) => naiveTree(n, record));
  return node.kind === 'and' ? !kids.includes(false) : kids.includes(true);
}

test('random trees over random records keep the rows a naive evaluator keeps', () => {
  const DAYS = ['2026-01-10', '2026-02-01', '2026-03-01', '2026-03-31T09:00:00', '', 'soon'];
  for (let seed = 1; seed <= 120; seed++) {
    const r = rng(seed);
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;
    const records: Item[] = Array.from({ length: 40 }, (_, id) => ({
      id,
      name: pick(['Kim', 'Lee', 'Park', 'kim ho', '']),
      cost: r() < 0.2 ? null : Math.floor(r() * 60),
      due: pick(DAYS),
    }));
    const filterOf = (): ColumnFilter => {
      const kind = Math.floor(r() * 6);
      if (kind === 0) return { kind: 'text', op: pick(TEXT_OPS), value: pick(['k', 'Kim', 'ho', 'z']) };
      if (kind === 1) return r() < 0.5 ? { kind: 'number', min: Math.floor(r() * 40) } : { kind: 'number', min: 5, max: 5 + Math.floor(r() * 40) };
      if (kind === 2) return r() < 0.5 ? { kind: 'date', from: pick(['2026-01-01', '2026-02-15']) } : { kind: 'date', from: '2026-01-01', to: pick(['2026-02-01', '2026-03-31']) };
      if (kind === 3) return { kind: 'set', values: [pick(['Kim', 'Lee', null, 5, '']), pick(['Park', 12])] };
      if (kind === 4) return { kind: 'compare', op: pick(COMPARE_OPS), value: Math.floor(r() * 60) };
      return { kind: 'blank', blank: r() < 0.5 };
    };
    const node = (depth: number): FilterNode => {
      if (depth >= 3 || r() < 0.45) {
        const filter = filterOf();
        const key = filter.kind === 'number' || filter.kind === 'compare' ? 'cost' : filter.kind === 'date' ? 'due' : pick(['name', 'cost', 'due']);
        return { kind: 'condition', key, filter, ...(r() < 0.3 && { not: true }) };
      }
      const count = 1 + Math.floor(r() * 3);
      return { kind: r() < 0.5 ? 'and' : 'or', nodes: Array.from({ length: count }, () => node(depth + 1)) };
    };
    const where = node(0);
    const state = saved(where);
    assert.deepEqual(state.where, where, `seed ${seed}: the generated tree is active and survives normalizing`);
    const want = records.filter((rec) => naiveTree(where, rec)).map((rec) => rec.id);
    assert.deepEqual(shown(state, records), want, `seed ${seed}: ${JSON.stringify(where)}`);
  }
});
