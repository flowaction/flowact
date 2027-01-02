// Column state model. A header click cycles the sort asc, desc, none; a modifier adds a key.
// Reorder and pinning invariants are checked on random edit sequences.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import { deriveRows, type ColumnFilter, type Scalar } from '@flowact/data';
import type { Instant } from '@flowact/recurrence';
import { aggText } from '../src/sheet.ts';
import { MAX_WIDTH, cycleSort, datedState, filterOf, flexed, filterTest, matchesFilter, moveBeside, moveStep, normalizeState, localText, optionText, queryOf, resolveColumn, setFilter, setHidden, setPin, setWidth, type ColumnDef, type ColumnState, type Pin } from '../src/columns.ts';

interface Rec {
  readonly id: number;
  readonly n: number | null;
  readonly s: string;
}
const col = (id: string, extra: Partial<ColumnDef<Rec>> = {}): ColumnDef<Rec> => ({ id, header: id.toUpperCase(), value: (r) => r.s, ...extra });
const defs = [col('a', { pin: 'start' }), col('b'), col('c', { pin: 'end', width: 90 }), col('d', { minWidth: 60, width: 10 }), col('e'), col('f', { pin: 'start' })];

/** Deterministic PRNG so a failing seed can be replayed. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const RANK = { start: 0, null: 1, end: 2 } as const;
function assertInvariants(s: ColumnState, why: string): void {
  assert.deepEqual(s.columns.map((c) => c.id).sort(), defs.map((d) => d.id).sort(), `${why}: a permutation of the columns`);
  const ranks = s.columns.map((c) => RANK[String(c.pin) as keyof typeof RANK]);
  assert.deepEqual(ranks, [...ranks].sort((x, y) => x - y), `${why}: start, unpinned, end`);
  assert.ok(s.columns.some((c) => !c.hidden), `${why}: one column stays visible`);
  for (const c of s.columns) assert.ok(c.width >= (defs.find((d) => d.id === c.id)?.minWidth ?? 40), `${why}: ${c.id} width honors minWidth`);
  assert.deepEqual(normalizeState(defs, JSON.parse(JSON.stringify(s)) as ColumnState), s, `${why}: survives JSON and normalization unchanged`);
}

test('normalizeState: definition defaults, side order, minWidth, and saved state restored', () => {
  const s = normalizeState(defs);
  assert.deepEqual(s.columns.map((c) => [c.id, c.pin, c.width]), [
    ['a', 'start', 120],
    ['f', 'start', 120],
    ['b', null, 120],
    ['d', null, 60],
    ['e', null, 120],
    ['c', 'end', 90],
  ]);
  const saved: ColumnState = { columns: [...s.columns].reverse(), sort: [{ col: 'b', dir: 'desc' }], filters: { e: { kind: 'text', op: 'contains', value: 'x' } } };
  const back = normalizeState(defs, saved);
  assert.deepEqual(back.columns.map((c) => c.id), ['f', 'a', 'e', 'd', 'b', 'c'], 'saved order within each side');
  assert.deepEqual(back.sort, saved.sort);
  assert.deepEqual(back.filters, saved.filters);
});

test('normalizeState reads the sides a state saved before 0.5 names; a column and setPin refuse them', () => {
  const now = setPin(normalizeState(defs), 'b', 'end');
  const old = JSON.parse(JSON.stringify(now).replaceAll('"start"', '"left"').replaceAll('"end"', '"right"')) as ColumnState;
  assert.ok(old.columns.some((c) => String(c.pin) === 'left') && old.columns.some((c) => String(c.pin) === 'right'));
  assert.deepEqual(normalizeState(defs, old), now);
  assert.throws(() => setPin(now, 'b', 'left' as never), RangeError);
  assert.throws(() => resolveColumn(col('x', { pin: 'right' as never }), 'UTC'), RangeError);
});

test('normalizeState: a timed time column starts 160 px wide, a date-only one 120, an explicit width wins', () => {
  const field = (dateOnly?: boolean) => ({ ...(dateOnly !== undefined && { dateOnly }), read: () => null, write: (r: object) => r });
  const cols: ColumnDef<object>[] = [
    { id: 't', header: 'T', time: field() },
    { id: 'd', header: 'D', time: field(true) },
    { id: 'w', header: 'W', time: field(false), width: 130 },
  ];
  assert.deepEqual(normalizeState(cols).columns.map((c) => [c.id, c.width]), [['t', 160], ['d', 120], ['w', 130]]);
});

test('normalizeState drops unknown, duplicate, and malformed entries from untrusted input', () => {
  const junk = {
    columns: [
      { id: 'zz', width: 50, pin: null, hidden: false },
      { id: 'b', width: Number.NaN, pin: 'top', hidden: 'yes' },
      { id: 'b', width: 300, pin: null, hidden: false },
      { id: 'd', width: 5, pin: null, hidden: true },
    ],
    sort: [{ col: 'zz', dir: 'asc' }, { col: 'b', dir: 'up' }, { col: 'e', dir: 'asc' }, { col: 'e', dir: 'desc' }],
    filters: { zz: { kind: 'text', op: 'contains', value: 'x' }, b: { kind: 'text', op: 'contains', value: '' }, e: { kind: 'number', min: 3 } },
  } as unknown as ColumnState;
  const s = normalizeState(defs, junk);
  assert.deepEqual(s.columns.find((c) => c.id === 'b'), { id: 'b', width: 120, pin: null, hidden: false });
  assert.deepEqual(s.columns.find((c) => c.id === 'd'), { id: 'd', width: 60, pin: null, hidden: true });
  assert.deepEqual(s.sort, [{ col: 'e', dir: 'asc' }]);
  assert.deepEqual(s.filters, { e: { kind: 'number', min: 3 } });
  const allHidden = normalizeState(defs, { ...s, columns: s.columns.map((c) => ({ ...c, hidden: true })) });
  assert.equal(allHidden.columns.filter((c) => !c.hidden).length, 1);
  assertInvariants(s, 'junk');
});

test('normalizeState never throws on corrupt saved state and keeps only well-formed parts', () => {
  const corrupt: unknown[] = [
    null,
    42,
    'x',
    [],
    { columns: 'a', sort: {}, filters: null },
    { columns: [null, 3, 'b', { id: 7 }, { id: 'b', width: Infinity }, { id: 'e', width: 1e9 }], sort: [null, 'b', { col: 'b' }], filters: [] },
    {
      columns: [],
      sort: [],
      filters: {
        a: null,
        b: { kind: 'set', values: 'North' },
        d: { kind: 'text', op: 'contains', value: 5 },
        e: { kind: 'number', min: '3', max: Number.NaN },
        f: { kind: 'date', from: 20260101, to: '2026-02-01' },
        c: { kind: 'set', values: ['x', { y: 1 }, null] },
      },
    },
  ];
  for (const raw of corrupt) {
    const s = normalizeState(defs, raw as ColumnState);
    assertInvariants(s, JSON.stringify(raw));
    for (const c of s.columns) assert.ok(c.width <= MAX_WIDTH, `${c.id} width ${c.width} capped`);
  }
  const last = normalizeState(defs, corrupt.at(-1) as ColumnState);
  assert.deepEqual(last.filters, { f: { kind: 'date', to: '2026-02-01' }, c: { kind: 'set', values: ['x', null] } });
  assert.equal(normalizeState(defs, corrupt[5] as ColumnState).columns.find((c) => c.id === 'e')?.width, MAX_WIDTH);
  assert.equal(setWidth(normalizeState(defs), defs[1] as ColumnDef<Rec>, 99_999).columns.find((c) => c.id === 'b')?.width, MAX_WIDTH, 'a drag is capped too');
});

test('filters keyed __proto__ or constructor stay own data and never touch the prototype', () => {
  const odd = [col('__proto__'), col('constructor'), col('x')];
  let s = normalizeState(odd, JSON.parse('{"columns":[],"sort":[],"filters":{"__proto__":{"kind":"text","op":"equals","value":"q"}}}') as ColumnState);
  assert.equal(Object.getPrototypeOf(s.filters), Object.prototype);
  assert.deepEqual(filterOf(s, '__proto__'), { kind: 'text', op: 'equals', value: 'q' });
  assert.equal(filterOf(s, 'constructor'), undefined, 'an inherited key is not a filter');
  assert.equal(setFilter(s, 'constructor', null), s, 'clearing an absent filter changes nothing');
  s = setFilter(s, 'x', { kind: 'text', op: 'contains', value: 'z' });
  s = setFilter(s, '__proto__', null);
  assert.deepEqual(Object.keys(s.filters), ['x']);
  assert.equal(Object.getPrototypeOf(s.filters), Object.prototype);
  assert.deepEqual(JSON.parse(JSON.stringify(normalizeState(odd, s))), JSON.parse(JSON.stringify(s)));
});

test('a set filter with 100,000 values tests 10,000 rows through a Set', () => {
  const values = Array.from({ length: 100_000 }, (_, i) => `v${i * 2}`);
  const rows = Array.from({ length: 10_000 }, (_, i) => `v${i}`);
  const t = filterTest({ kind: 'set', values });
  assert.equal(rows.filter(t).length, 5_000);
  // Best of five: one GC pause or busy core inside a single sub-millisecond run failed `pnpm check` at 53 ms.
  let ms = Infinity;
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    rows.filter(t);
    ms = Math.min(ms, performance.now() - start);
  }
  timing.ok(ms < 50, `${ms.toFixed(1)} ms; Array.includes took about 144 ms`);
});

test('cycleSort: a plain activation replaces the sort and cycles asc, desc, none; an added key cycles in place', () => {
  assert.deepEqual(cycleSort([], 'a', false), [{ col: 'a', dir: 'asc' }]);
  assert.deepEqual(cycleSort([{ col: 'a', dir: 'asc' }], 'a', false), [{ col: 'a', dir: 'desc' }]);
  assert.deepEqual(cycleSort([{ col: 'a', dir: 'desc' }], 'a', false), []);
  assert.deepEqual(cycleSort([{ col: 'a', dir: 'desc' }, { col: 'b', dir: 'asc' }], 'b', false), [{ col: 'b', dir: 'desc' }]);
  assert.deepEqual(cycleSort([{ col: 'a', dir: 'desc' }], 'b', false), [{ col: 'b', dir: 'asc' }]);
  const two = cycleSort([{ col: 'a', dir: 'desc' }], 'b', true);
  assert.deepEqual(two, [{ col: 'a', dir: 'desc' }, { col: 'b', dir: 'asc' }]);
  assert.deepEqual(cycleSort(two, 'a', true), [{ col: 'b', dir: 'asc' }], 'desc to none removes the key and promotes the next');
  assert.deepEqual(cycleSort(cycleSort(two, 'b', true), 'b', true), [{ col: 'a', dir: 'desc' }], 'asc, desc, none in place');
  assert.deepEqual(cycleSort(two, 'b', true), [{ col: 'a', dir: 'desc' }, { col: 'b', dir: 'desc' }]);
});

test('random pin, move, hide, and width edits keep the state a valid, side-ordered permutation', () => {
  const pins: (Pin | null)[] = ['start', 'end', null];
  for (let seed = 1; seed <= 200; seed++) {
    const r = rng(seed);
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;
    let s = normalizeState(defs);
    for (let step = 0; step < 30; step++) {
      const id = pick(defs).id;
      const before = s.columns.find((c) => c.id === id);
      const op = Math.floor(r() * 5);
      const why = `seed ${seed} step ${step} op ${op} ${id}`;
      if (op === 0) {
        const pin = pick(pins);
        s = setPin(s, id, pin);
        const i = s.columns.findIndex((c) => c.id === id);
        const same = s.columns.filter((c) => c.pin === pin);
        if (before?.pin !== pin && pin === 'start') assert.equal(same.at(-1)?.id, id, `${why}: lands at the end of the left block`);
        if (before?.pin !== pin && pin === 'end') assert.equal(same[0]?.id, id, `${why}: lands at the start of the right block`);
        assert.equal(s.columns[i]?.pin, pin, why);
      } else if (op === 1) {
        const step1 = r() < 0.5 ? -1 : 1;
        const next = moveStep(s, id, step1);
        assert.equal(next.columns.find((c) => c.id === id)?.pin, before?.pin, `${why}: never changes side`);
        if (next !== s) {
          const visible = (st: ColumnState) => st.columns.filter((c) => !c.hidden || c.id === id).map((c) => c.id);
          const a = visible(s).indexOf(id);
          const b = visible(next).indexOf(id);
          assert.equal(b - a, step1, `${why}: one visible place`);
        }
        s = next;
      } else if (op === 2) {
        const t = pick(defs).id;
        const next = moveBeside(s, id, t, r() < 0.5);
        if (s.columns.find((c) => c.id === t)?.pin !== before?.pin) assert.equal(next, s, `${why}: no move across sides`);
        s = next;
      } else if (op === 3) {
        s = setHidden(s, id, r() < 0.6);
      } else {
        const def = defs.find((d) => d.id === id) as ColumnDef<Rec>;
        s = setWidth(s, def, r() * 300 - 50);
      }
      assertInvariants(s, why);
    }
  }
});

test('matchesFilter: text ignores case, ranges are inclusive, empty values fail bounds, set matches members', () => {
  const cases: [Parameters<typeof matchesFilter>[0], Scalar, boolean][] = [
    [{ kind: 'text', op: 'contains', value: 'Te' }, 'item text', true],
    [{ kind: 'text', op: 'contains', value: 'x' }, null, false],
    [{ kind: 'text', op: 'equals', value: 'ABC' }, 'abc', true],
    [{ kind: 'text', op: 'equals', value: 'ab' }, 'abc', false],
    [{ kind: 'text', op: 'startsWith', value: 'it' }, 'Item', true],
    [{ kind: 'text', op: 'startsWith', value: 'tem' }, 'item', false],
    [{ kind: 'text', op: 'contains', value: '12' }, 412, true],
    [{ kind: 'text', op: 'endsWith', value: 'XT' }, 'item text', true],
    [{ kind: 'text', op: 'endsWith', value: 'item' }, 'item text', false],
    [{ kind: 'text', op: 'notContains', value: 'te' }, 'item', false],
    [{ kind: 'text', op: 'notContains', value: 'te' }, null, true],
    [{ kind: 'text', op: 'notEquals', value: 'ABC' }, 'abc', false],
    [{ kind: 'text', op: 'notEquals', value: 'ABC' }, '', true],
    [{ kind: 'compare', op: 'equals', value: 0 }, 0, true],
    [{ kind: 'compare', op: 'equals', value: 0 }, null, false],
    [{ kind: 'compare', op: 'equals', value: 0 }, '0', false],
    [{ kind: 'compare', op: 'notEquals', value: 0 }, 0, false],
    [{ kind: 'compare', op: 'notEquals', value: 0 }, null, true],
    [{ kind: 'compare', op: 'greaterThan', value: 2 }, 2, false],
    [{ kind: 'compare', op: 'greaterThan', value: 2 }, 2.1, true],
    [{ kind: 'compare', op: 'lessThan', value: 0 }, null, false],
    [{ kind: 'compare', op: 'lessThan', value: 0 }, -1, true],
    [{ kind: 'number', min: 1, max: 3 }, 1, true],
    [{ kind: 'number', min: 1, max: 3 }, 3, true],
    [{ kind: 'number', min: 1, max: 3 }, 3.5, false],
    [{ kind: 'number', min: 1 }, null, false],
    [{ kind: 'number', max: 1 }, '0', false],
    [{ kind: 'date', from: '2026-03-01', to: '2026-03-31' }, '2026-03-31T23:00:00Z', true],
    [{ kind: 'date', from: '2026-03-01' }, '2026-02-28', false],
    [{ kind: 'date', to: '2026-03-01' }, null, false],
    [{ kind: 'date', from: '2026-03-01' }, 'garbage', false],
    [{ kind: 'date', to: '2026-03-01' }, '', false],
    [{ kind: 'date', to: '2026-03-01' }, '2026-02', false],
    [{ kind: 'date', from: '2026-03-01' }, 20260302, false],
    [{ kind: 'set', values: ['a', null] }, null, true],
    [{ kind: 'set', values: ['a'] }, 'b', false],
    [{ kind: 'set', values: [] }, 'a', false],
  ];
  for (const [f, v, want] of cases) assert.equal(matchesFilter(f, v), want, `${JSON.stringify(f)} on ${JSON.stringify(v)}`);
});

test('blank filter keeps only null cells; column state round trip', () => {
  const nDefs: ColumnDef<Rec>[] = [col('n', { value: (r) => r.n }), col('s')];
  const records: Rec[] = Array.from({ length: 12 }, (_, i) => ({ id: i, n: i % 4 === 0 ? null : i, s: i % 3 ? 'x' : '' }));
  const source = { ids: () => records.map((r) => r.id), get: (id: string | number) => records[Number(id)] };
  const ids = (s: ColumnState): unknown[] => deriveRows(source, queryOf(nDefs, s, {})).rows.map((r) => (r.kind === 'record' ? r.id : null));
  const base = normalizeState(nDefs);
  assert.deepEqual(ids(setFilter(base, 'n', { kind: 'blank', blank: true })), [0, 4, 8]);
  assert.deepEqual(ids(setFilter(base, 'n', { kind: 'blank', blank: false })), [1, 2, 3, 5, 6, 7, 9, 10, 11]);
  assert.deepEqual(ids(setFilter(base, 's', { kind: 'blank', blank: true })), [0, 3, 6, 9], 'an empty string is blank');
  const set = setFilter(base, 'n', { kind: 'blank', blank: false });
  assert.deepEqual(normalizeState(nDefs, JSON.parse(JSON.stringify(set))).filters, { n: { kind: 'blank', blank: false } });
  const corrupt = { columns: [], sort: [], filters: { n: { kind: 'blank', blank: 'yes' }, s: { kind: 'blank' } } };
  assert.deepEqual(normalizeState(nDefs, corrupt as unknown as ColumnState).filters, {}, 'a blank filter without a boolean is dropped');
});

test('a range that moves is saved as such, and stands for the dates of the day it is read on', () => {
  const week = { kind: 'relative', unit: 'week', from: 0, to: 0 } as const;
  const due: ColumnDef<Rec>[] = [col('s', { type: 'date' })];
  const plain = normalizeState(due);
  const set = { ...setFilter(plain, 's', week), where: { kind: 'and', nodes: [{ kind: 'condition', key: 's', filter: { ...week, unit: 'month' } }] } } as const;
  const back = normalizeState(due, JSON.parse(JSON.stringify(set)) as ColumnState);
  assert.deepEqual(back, set, 'JSON and normalizing keep the range, in a column and in a tree');
  const on = (iso: string, zone = 'UTC') => datedState(back, { zone, now: Date.parse(iso) as Instant });
  assert.deepEqual(on('2026-07-05T23:59:59Z').filters, { s: { kind: 'date', from: '2026-06-29', to: '2026-07-05' } }, 'Sunday');
  assert.deepEqual(on('2026-07-06T00:00:00Z').filters, { s: { kind: 'date', from: '2026-07-06', to: '2026-07-12' } }, 'the next week starts at midnight');
  assert.deepEqual(on('2026-07-05T23:59:59Z', 'Asia/Seoul').filters, { s: { kind: 'date', from: '2026-07-06', to: '2026-07-12' } }, 'and earlier where it is Monday already');
  assert.deepEqual(on('2026-07-31T23:00:00Z').where, { kind: 'and', nodes: [{ kind: 'condition', key: 's', filter: { kind: 'date', from: '2026-07-01', to: '2026-07-31' } }] });
  assert.equal(datedState(plain, { zone: 'UTC' }), plain, 'a state with none is itself');

  const records: Rec[] = ['2026-07-05', '2026-07-06', '2026-07-12', '2026-07-13', ''].map((s, id) => ({ id, n: id, s }));
  const source = { ids: () => records.map((r) => r.id), get: (id: string | number) => records[Number(id)] };
  const q = queryOf(due, setFilter(plain, 's', week), {}, 'UTC', { now: Date.parse('2026-07-08T00:00:00Z') as Instant });
  assert.deepEqual(deriveRows(source, q).rows.map((r) => (r.kind === 'record' ? r.id : null)), [1, 2]);
});

test('a saved filter with an operator, unit or count it cannot read is dropped', () => {
  const odd = [
    { kind: 'text', op: 'like', value: 'x' },
    { kind: 'compare', op: 'around', value: 1 },
    { kind: 'compare', op: 'equals', value: '1' },
    { kind: 'compare', op: 'equals' },
    { kind: 'relative', unit: 'hour', from: 0, to: 0 },
    { kind: 'relative', unit: 'day', from: 1, to: 0 },
    { kind: 'relative', unit: 'day', from: -1.5, to: 0 },
    { kind: 'relative', unit: 'day', from: -1e9, to: 0 },
    { kind: 'relative', unit: 'day' },
  ];
  for (const f of odd) assert.deepEqual(normalizeState(defs, { columns: [], sort: [], filters: { b: f as unknown as ColumnFilter } }).filters, {}, JSON.stringify(f));
});

test('setFilter stores only active filters; queryOf ANDs column filters with the query filter and replaces its sort', () => {
  const numDefs: ColumnDef<Rec>[] = [...defs, col('n', { value: (r) => r.n })];
  let s = normalizeState(numDefs);
  assert.equal(setFilter(s, 'b', { kind: 'text', op: 'contains', value: '' }), s, 'an empty text filter is no filter');
  s = setFilter(s, 'b', { kind: 'text', op: 'contains', value: 'x' });
  s = setFilter(s, 'n', { kind: 'number', min: 2 });
  s = { ...s, sort: [{ col: 'n', dir: 'desc' }] };
  const records: Rec[] = Array.from({ length: 40 }, (_, i) => ({ id: i, n: i % 7 === 0 ? null : i % 5, s: i % 3 ? 'x' : 'y' }));
  const source = { ids: () => records.map((r) => r.id), get: (id: string | number) => records[Number(id)] };
  const own = (r: Rec): boolean => r.id % 2 === 0;
  const got = deriveRows(source, queryOf(numDefs, s, { filter: own, sort: [{ value: (r: Rec) => r.id, dir: 'desc' }] })).rows.map((r) => (r.kind === 'record' ? r.id : null));
  const want = records
    .filter((r) => own(r) && r.s.includes('x') && r.n !== null && r.n >= 2)
    .sort((x, y) => (y.n as number) - (x.n as number) || x.id - y.id)
    .map((r) => r.id);
  assert.deepEqual(got, want);
  assert.equal(setFilter(s, 'b', null).filters.b, undefined);
});

test('column aggregates reach deriveRows under the column id: numbers for sum, any non-empty value for count', () => {
  const records: Rec[] = [
    { id: 0, n: 2, s: 'x' },
    { id: 1, n: null, s: '' },
    { id: 2, n: 5, s: 'y' },
  ];
  const source = { ids: () => records.map((r) => r.id), get: (id: string | number) => records[Number(id)] };
  const aggDefs: ColumnDef<Rec>[] = [col('n', { value: (r) => r.n, aggregate: 'sum' }), col('s', { aggregate: 'count' }), col('m', { value: (r) => r.n, aggregate: 'avg' })];
  const own = { key: 'mine', fn: 'max' as const, value: (r: Rec) => r.id };
  const totals = deriveRows(source, queryOf(aggDefs, normalizeState(aggDefs), { aggregates: [own] })).totals;
  assert.deepEqual(totals, { mine: 2, n: 7, s: 2, m: 3.5 });
});

test('optionText labels a value without a record: a format that reads one or gives nothing falls back to the value', () => {
  const plain = col('p');
  assert.equal(optionText(plain, 'north'), 'north');
  assert.equal(optionText(plain, null), '');
  const named = col('n', { format: (v) => `#${String(v)}` });
  assert.equal(optionText(named, 7), '#7');
  const reads = col('r', { format: (v, record) => `${record.s}:${String(v)}` });
  assert.equal(optionText(reads, 'done'), 'done', 'a format that reads the record it was not given');
  assert.equal(optionText(reads, 'done', { id: 1, n: null, s: 'row' }), 'row:done', 'and the label it gives with one');
  assert.equal(optionText(col('e', { format: () => '' }), 'done'), 'done', 'a format that names nothing');
});

test('a total whose format needs the record it is not given is written as the type writes it', () => {
  const de = localText({ locale: 'de-DE' });
  const needsRecord = (v: Scalar, r: Rec): string => `${v} ${r.s}`;
  const cost = resolveColumn<Rec>({ id: 'n', header: 'N', type: 'number', aggregate: 'sum', value: (r) => r.n, format: needsRecord }, 'UTC', undefined, de);
  assert.deepEqual([cost.agg!.show(1470), cost.agg!.screen!(1470)], ['1470', '1.470']);
  const span = resolveColumn<Rec>({ id: 'd', header: 'D', aggregate: 'sum', duration: { basis: 'elapsed', read: (r) => r.n, write: (r) => r }, format: needsRecord }, 'UTC');
  assert.equal(span.agg!.show(3 * 1440), '72h', 'not the minutes the total is counted in');
  const dollars = resolveColumn<Rec>({ id: 'm', header: 'M', type: 'number', aggregate: 'sum', value: (r) => r.n, format: (v) => `$${v}` }, 'UTC', undefined, de);
  assert.deepEqual([dollars.agg!.show(1470), dollars.agg!.screen!(1470)], ['$1470', '$1470']);
});

test('compare orders a sort and the groups, empty values stay last both ways; an aggregate may be a function', () => {
  const RANKS = ['Low', 'Medium', 'High'];
  const compare = (a: Scalar, b: Scalar): number => {
    assert.ok(a !== null && b !== null, 'never given an empty value');
    return RANKS.indexOf(a as string) - RANKS.indexOf(b as string);
  };
  const values = ['High', null, 'Low', 'Medium', 'Low'];
  const recs = values.map((s, id) => ({ id, n: id, s }));
  const cols: ColumnDef<(typeof recs)[number]>[] = [
    { id: 's', header: 'S', value: (r) => r.s, compare },
    { id: 'n', header: 'N', value: (r) => r.n, type: 'number', aggregate: (rs) => rs.length * 10 },
  ];
  const source = { ids: () => recs.map((r) => r.id), get: (id: string | number) => recs[id as number] };
  const rows = (dir: 'asc' | 'desc') => deriveRows(source, queryOf(cols, { ...normalizeState(cols), sort: [{ col: 's', dir }] }, {}));
  assert.deepEqual(rows('asc').rows.map((r) => r.kind === 'record' && r.id), [2, 4, 3, 0, 1]);
  assert.deepEqual(rows('desc').rows.map((r) => r.kind === 'record' && r.id), [0, 3, 2, 4, 1]);
  assert.deepEqual(rows('asc').totals, { n: 50 });
  const grouped = deriveRows(source, { ...queryOf(cols, normalizeState(cols), {}), groupBy: [{ value: (r) => r.s, compare }] }).rows;
  assert.deepEqual(grouped.flatMap((r) => (r.kind === 'group' ? [[r.value, r.aggregates.n]] : [])), [['Low', 20], ['Medium', 10], ['High', 10], [null, 10]]);
  const n = resolveColumn(cols[1]!, 'UTC');
  assert.equal(aggText(n, 50, (fn) => fn), '50');
});

test('flex shares the free width in whole pixels, until a user sets a width', () => {
  const defs: ColumnDef<object>[] = [{ id: 'a', header: 'A', width: 100, flex: 2 }, { id: 'b', header: 'B', width: 100 }, { id: 'c', header: 'C', width: 100, flex: 1 }];
  assert.deepEqual(flexed(defs, [100, 100, 100], 400), [167, 100, 133]);
  assert.deepEqual(flexed(defs, [100, 100, 100], 250), [100, 100, 100]);
  // The initial width set by hand is a width set by hand.
  const s = setWidth(normalizeState(defs, undefined), defs[0]!, 100);
  assert.deepEqual(flexed(defs, s.columns.map((c) => c.width), 400), [101, 100, 199]);
});

test('the columns the grid adds stand where a new grid has them in a state that lacks some', () => {
  const tool = (id: string): ColumnDef<never> => ({ id, header: '', value: () => null, pin: 'start' });
  const defs = [tool('fs-number'), tool('fs-select'), tool('fs-detail'), { id: 'a', header: 'A', value: () => null }, { id: 'b', header: 'B', value: () => null }] as const;
  const ids = (columns: readonly { readonly id: string; readonly pin?: string | null }[]) => normalizeState(defs, { columns, sort: [], filters: {} } as unknown as ColumnState).columns.map((c) => c.id).join(' ');
  assert.equal(ids([{ id: 'b', pin: 'start' }, { id: 'a' }]), 'fs-number fs-select fs-detail b a');
  assert.equal(ids([{ id: 'fs-select', pin: 'start' }, { id: 'b', pin: 'start' }, { id: 'a' }]), 'fs-number fs-select fs-detail b a');
  assert.equal(ids([{ id: 'b', pin: 'start' }, { id: 'fs-select', pin: 'start' }]), 'fs-number b fs-select fs-detail a', 'one the user moved stays there');
});
