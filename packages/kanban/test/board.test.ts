import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import { createStore, deriveRows, type Id, type RecordField, type Scalar, type Store } from '@flowact/data';
import { applyMove, createKanban, deriveBoard, evenKeys, isOrderKey, type Board, type BoardConfig, type MovePlan, type MoveRefusal, type RankOrder } from '@flowact/kanban';
import { keyDuration, workUnits } from '@flowact/time';

interface Card {
  readonly id: string;
  readonly status: string | null;
  readonly team?: string | null;
  readonly order?: string;
  readonly tag?: string;
  readonly due?: string;
}

const store = (cards: Card[], historyLimit = 100) => createStore<Card>({ getId: (c) => c.id, records: cards, historyLimit });
const ok = <R>(plan: MovePlan<R>) => {
  assert.ok(plan.ok, `refused: ${JSON.stringify(!plan.ok && plan.refusal)}`);
  return plan;
};
const refusal = <R>(plan: MovePlan<R>): MoveRefusal => {
  assert.ok(!plan.ok, 'expected a refusal');
  return plan.refusal;
};
/** `lane/column: ids` per non-empty cell. */
const shape = (b: Board<Card>): string[] => b.cells.flat().filter((c) => c.count).map((c) => `${String(c.lane)}/${String(c.column)}: ${c.ids.join(' ')}`);

const config: BoardConfig<Card> = {
  column: 'status',
  columns: [
    { id: 'todo', label: 'To do' },
    { id: 'doing', label: 'Doing', limit: { max: 3, perLane: new Map([['x', 1]]), policy: 'block' } },
    { id: 'done', label: 'Done', limit: { max: 2 } },
  ],
  lane: 'team',
  lanes: [
    { id: 'x', label: 'X' },
    { id: 'y', label: 'Y' },
  ],
  rank: 'order',
};

const cards: Card[] = [
  { id: 'a', status: 'todo', team: 'x', order: 'a2' },
  { id: 'b', status: 'todo', team: 'x', order: 'a1' },
  { id: 'c', status: 'todo', team: 'x' },
  { id: 'd', status: 'todo', team: 'x', order: 'a1' },
  { id: 'e', status: 'doing', team: 'x', order: 'a0' },
  { id: 'f', status: 'doing', team: 'y', order: 'a0' },
  { id: 'g', status: 'done', team: 'y', order: 'a0' },
  { id: 'h', status: 'done', team: 'y', order: 'a1' },
  { id: 'i', status: 'archived', team: 'y', order: 'a0' },
  { id: 'j', status: null, team: 'x', order: 'a0' },
  { id: 'k', status: 'todo', team: null, order: 'a0' },
  { id: 'l', status: 'todo', team: 'z', order: 'a0' },
];

test('cells order by rank, ties by source order, unranked last; unknown values get their own columns and lanes', () => {
  const b = deriveBoard(store(cards), config);
  assert.deepEqual(
    b.columns.map((c) => [c.id, c.defined, c.count]),
    [['todo', true, 6], ['doing', true, 2], ['done', true, 2], ['archived', false, 1], [null, false, 1]],
  );
  assert.deepEqual(b.lanes.map((l) => [l.id, l.defined, l.count]), [['x', true, 6], ['y', true, 4], ['z', false, 1], [null, false, 1]]);
  assert.deepEqual(shape(b), ['x/todo: b d a c', 'x/doing: e', 'x/null: j', 'y/doing: f', 'y/done: g h', 'y/archived: i', 'z/todo: l', 'null/todo: k']);
  assert.equal(b.cells.flat().reduce((n, c) => n + c.count, 0), cards.length, 'every card lands in a cell');
});

const DUE: Readonly<Record<string, string>> = { a: '2026-03-01', c: '2026-03-02', d: '2026-03-02', g: '2026-04-01', h: '2026-03-01' };
const dated = () => store(cards.map((c) => (c.id in DUE ? { ...c, due: DUE[c.id] as string } : c)));
const byDue = (dir: 'asc' | 'desc'): BoardConfig<Card> => ({ ...config, sort: [{ value: (c) => c.due ?? null, dir }] });

test('sort by due orders each cell and ignores rank; null restores rank order', () => {
  const s = dated();
  // x/todo in rank order is b d a c (b, d 'a1', a 'a2', c unranked); c and d share a due date, b has none.
  assert.deepEqual(shape(deriveBoard(s, byDue('asc'))), ['x/todo: a d c b', 'x/doing: e', 'x/null: j', 'y/doing: f', 'y/done: h g', 'y/archived: i', 'z/todo: l', 'null/todo: k']);
  const desc = deriveBoard(s, byDue('desc'));
  assert.deepEqual([desc.cell('todo', 'x')!.ids, desc.cell('done', 'y')!.ids], [['d', 'c', 'a', 'b'], ['g', 'h']], 'equal keys keep rank order and an empty key stays last');
  assert.deepEqual(shape(deriveBoard(s, { ...config, sort: [] })), shape(deriveBoard(s, config)));
  assert.deepEqual(shape(deriveBoard(s, config)), shape(deriveBoard(store(cards), config)), 'without keys the cells are in rank order again');
  const hidden = deriveBoard(s, { ...byDue('asc'), filter: (c) => c.id !== 'd' }).cell('todo', 'x')!;
  assert.deepEqual([hidden.ids, hidden.count], [['a', 'c', 'b'], 4]);
});

test('a sorted cell orders random scalars as deriveRows does, in both directions', () => {
  // Kanban keeps its own copy of the data package's scalar order; this holds the two together.
  let seed = 7;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)] as T;
  const scalar = (): Scalar =>
    pick<() => Scalar>([
      () => null,
      () => Number.NaN,
      () => next() < 0.5,
      () => Math.floor(next() * 20) - 10,
      () => next() * 4 - 2,
      () => pick([0, -0]),
      () => pick(['a', 'A', 'b', 'a2', 'a10', 'A10', '2', '10', '', 'é', 'e', 'Z', 'z']),
    ])();
  for (let round = 0; round < 50; round++) {
    type Rec = { readonly id: string; readonly status: string; readonly v: Scalar; readonly order?: string };
    const records: Rec[] = Array.from({ length: 40 }, (_, i) => ({ id: `r${i}`, status: 'todo', v: scalar() }));
    const s = createStore<Rec>({ getId: (r) => r.id, records });
    for (const dir of ['asc', 'desc'] as const) {
      const sort = [{ value: (r: Rec) => r.v, dir }];
      // No card has a rank, so ties keep source order, as deriveRows keeps them.
      const board = deriveBoard(s, { column: 'status', columns: [{ id: 'todo', label: 'To do' }], rank: 'order', sort }).cell('todo')!.ids;
      const rows = deriveRows(s, { sort }).rows.map((r) => (r.kind === 'record' ? r.id : null));
      assert.deepEqual(board, rows, `round ${round} ${dir}: ${JSON.stringify(records.map((r) => String(r.v)))}`);
    }
  }
});

test('a sorted board moves a card by writing only the column or lane that changes, never rank; a move inside its cell writes nothing', () => {
  const s = dated();
  const b = deriveBoard(s, byDue('asc'));
  assert.deepEqual(ok(b.planMove(['a'], { column: 'todo', lane: 'x', index: 3 })).patches, [], 'no reorder inside a cell');
  assert.deepEqual(ok(b.planMove(['h'], { column: 'todo', lane: 'y', index: 0 })).patches, [{ id: 'h', patch: { status: 'todo' } }]);
  assert.deepEqual(ok(b.planMove(['g'], { column: 'done', lane: 'x', index: 0 })).patches, [{ id: 'g', patch: { team: 'x' } }]);
  assert.equal(refusal(b.planMove(['a', 'b'], { column: 'doing', lane: 'x', index: 0 })).reason, 'wip', 'WIP limits still hold');
  const plan = ok(b.planMove(['a', 'h'], { column: 'todo', lane: 'x', index: 0 }));
  assert.deepEqual(plan.patches, [{ id: 'h', patch: { status: 'todo', team: 'x' } }], 'a moved card already in the cell is not written');
  applyMove(s, plan);
  assert.deepEqual(deriveBoard(s, byDue('asc')).cell('todo', 'x')!.ids, ['h', 'a', 'd', 'c', 'b'], 'the card lands where the sort puts it, ties by its old rank');
  assert.equal(s.get('h')!.order, 'a1');
});

test('unknown column and lane values order booleans, numbers, strings, NaN, then null, in any record order', () => {
  interface Item { readonly id: string; readonly v: Scalar }
  const values: Scalar[] = [true, 10, NaN, 'a', 2, null];
  const want = [true, 2, 10, 'a', NaN, null];
  for (const start of values.keys()) {
    for (const order of [[...values.slice(start), ...values.slice(0, start)], [...values.slice(start), ...values.slice(0, start)].reverse()]) {
      const items = order.map((v, i) => ({ id: `r${i}`, v }));
      const b = deriveBoard(createStore<Item>({ getId: (r) => r.id, records: items }), { column: 'v', columns: [], lane: 'v', rank: 'id' });
      assert.deepEqual(b.columns.map((c) => c.id), want, `columns from ${order.map(String).join(' ')}`);
      assert.deepEqual(b.lanes.map((l) => l.id), want, `lanes from ${order.map(String).join(' ')}`);
    }
  }
});

test('WIP state per column and per lane cell; the filter hides cards but they still count', () => {
  const b = deriveBoard(store(cards), { ...config, filter: (c) => c.id !== 'h' });
  assert.deepEqual(b.columns.slice(0, 3).map((c) => [c.limit, c.wip]), [[null, 'ok'], [3, 'ok'], [2, 'at']]);
  const xDoing = b.cell('doing', 'x')!;
  assert.deepEqual([xDoing.limit, xDoing.count, xDoing.wip], [1, 1, 'at']);
  const yDone = b.cell('done', 'y')!;
  assert.deepEqual([yDone.ids, yDone.count], [['g'], 2]);
  assert.equal(b.cell('nope', 'x'), undefined);

  const over = deriveBoard(store([...cards, { id: 'm', status: 'done', team: 'x', order: 'a0' }]), config);
  assert.equal(over.columns[2]!.wip, 'over');
});

test('refusals: unknown column, column made from an unknown value, unknown lane, unknown card, blocked WIP', () => {
  const b = deriveBoard(store(cards), config);
  assert.deepEqual(refusal(b.planMove(['a'], { column: 'nope', lane: 'x', index: 0 })), { reason: 'unknown-column', column: 'nope' });
  assert.deepEqual(refusal(b.planMove(['a'], { column: 'archived', lane: 'y', index: 0 })), { reason: 'unknown-column', column: 'archived' });
  assert.deepEqual(refusal(b.planMove(['a'], { column: 'todo', lane: 'z', index: 0 })), { reason: 'unknown-lane', lane: 'z' });
  assert.deepEqual(refusal(b.planMove(['a', 'zz'], { column: 'todo', lane: 'x', index: 0 })), { reason: 'unknown-card', id: 'zz' });
  assert.deepEqual(refusal(b.planMove(['a'], { column: 'doing', lane: 'x', index: 0 })), { reason: 'wip', scope: 'cell', column: 'doing', lane: 'x', limit: 1, count: 2 });
  assert.deepEqual(refusal(b.planMove(['a', 'b'], { column: 'doing', lane: 'y', index: 0 })), { reason: 'wip', scope: 'column', column: 'doing', lane: 'y', limit: 3, count: 4 });
  ok(b.planMove(['a'], { column: 'doing', lane: 'y', index: 0 }));
  ok(b.planMove(['f'], { column: 'doing', lane: 'y', index: 1 }));
});

test('a warn limit plans the move and reports the breach', () => {
  const b = deriveBoard(store(cards), config);
  const plan = ok(b.planMove(['a'], { column: 'done', lane: 'x', index: 0 }));
  assert.deepEqual(plan.warnings, [{ scope: 'column', column: 'done', lane: 'x', limit: 2, count: 3 }]);
  assert.deepEqual(ok(b.planMove(['g'], { column: 'done', lane: 'y', index: 2 })).warnings, [], 'reordering inside a full column breaches nothing');
});

test('a move to where the cards already sit, in that order, plans no patches and writes nothing', () => {
  const s = store(cards);
  const b = deriveBoard(s, config);
  const at = (index: number) => ({ column: 'todo', lane: 'x', index });
  // x/todo is b d a c: b and d tie on rank and c has none, so any planned move there re-keys the cell.
  assert.deepEqual(ok(b.planMove(['d'], at(1))).patches, []);
  assert.deepEqual(ok(b.planMove(['c'], at(3))).patches, [], 'the unranked last card');
  assert.deepEqual(ok(b.planMove(['d', 'a'], at(1))).patches, [], 'two cards in their order');
  assert.notDeepEqual(ok(b.planMove(['a', 'd'], at(1))).patches, [], 'two cards swapped');
  assert.notDeepEqual(ok(b.planMove(['d'], at(2))).patches, [], 'one slot down');
  assert.notDeepEqual(ok(b.planMove(['d'], { column: 'todo', lane: 'y', index: 0 })).patches, [], 'another lane');
  assert.deepEqual(applyMove(s, ok(b.planMove(['d'], at(1)))), { ok: true, tx: null });
  assert.equal(s.version, 0);
  assert.equal(s.canUndo, false);
});

test('with a filter, a move to where the cards already sit among the shown cards writes nothing', () => {
  const s = store([
    { id: 'a', status: 'todo', team: 'x', order: 'a0' },
    { id: 'h', status: 'todo', team: 'x', order: 'a1', tag: 'hide' },
    { id: 'b', status: 'todo', team: 'x', order: 'a2' },
    { id: 'c', status: 'todo', team: 'x', order: 'a3' },
  ]);
  const cfg = { ...config, filter: (c: Card) => c.tag !== 'hide' };
  const b = deriveBoard(s, cfg);
  const at = (index: number) => ({ column: 'todo', lane: 'x', index });
  assert.deepEqual(b.cell('todo', 'x')!.ids, ['a', 'b', 'c']);
  assert.deepEqual(ok(b.planMove(['a'], at(0))).patches, [], 'hidden card after the moved card');
  assert.deepEqual(ok(b.planMove(['b'], at(1))).patches, [], 'hidden card before the moved card');
  assert.deepEqual(ok(b.planMove(['a', 'b'], at(0))).patches, [], 'hidden card between two moved cards');
  assert.deepEqual(ok(b.planMove(['b', 'c'], at(1))).patches, [], 'hidden card before two moved cards');
  assert.notDeepEqual(ok(b.planMove(['b', 'a'], at(0))).patches, [], 'two cards swapped');
  assert.deepEqual(applyMove(s, ok(b.planMove(['a'], at(0)))), { ok: true, tx: null });
  assert.equal(s.version, 0);
  const step = ok(b.planMove(['a'], at(1)));
  assert.notDeepEqual(step.patches, [], 'one shown slot down');
  applyMove(s, step);
  assert.deepEqual(deriveBoard(s, cfg).cell('todo', 'x')!.ids, ['b', 'a', 'c']);
});

test('a move patches column, lane, and rank, and applies as one undo step', () => {
  const s = store(cards);
  const before = s.ids().map((id) => s.get(id));
  const plan = ok(deriveBoard(s, config).planMove(['h', 'f'], { column: 'todo', lane: 'x', index: 1 }));
  for (const p of plan.patches) {
    const moved = p.id === 'h' || p.id === 'f';
    assert.deepEqual(Object.keys(p.patch).sort(), moved ? ['order', 'status', 'team'] : ['order'], String(p.id));
    assert.ok(isOrderKey(p.patch.order));
    if (moved) assert.deepEqual([p.patch.status, p.patch.team], ['todo', 'x']);
  }
  applyMove(s, plan);
  assert.equal(s.version, 1);
  // x/todo had b d a c, with b and d both 'a1' and c unranked: keys between b and d cannot exist, so the cell is re-keyed.
  assert.deepEqual(deriveBoard(s, config).cell('todo', 'x')!.ids, ['b', 'h', 'f', 'd', 'a', 'c']);
  s.undo();
  assert.deepEqual(s.ids().map((id) => s.get(id)), before);
});

/** A service-shaped card: status and rank nested under `fields`, as Jira has them, and the lane in a `group` object. */
interface Issue {
  readonly id: string;
  readonly fields: { readonly summary: string; readonly status: { readonly id: string; readonly name: string | null }; readonly rank?: string };
  readonly group: { readonly id: string | null | undefined; readonly title: string };
}
/** The value at `keys`, written as a copy of only the objects along them. */
const at = <V extends Scalar>(...keys: string[]): RecordField<Issue, V> => {
  const put = (o: any, i: number, v: V): any => (i === keys.length ? v : { ...o, [keys[i]!]: put(o?.[keys[i]!], i + 1, v) });
  return { read: (r) => keys.reduce<any>((o, k) => o?.[k], r), write: (r, v) => put(r, 0, v) };
};
const issues: Issue[] = cards.map((c) => ({
  id: c.id,
  fields: { summary: c.id.toUpperCase(), status: { id: `s-${c.status}`, name: c.status }, ...(c.order !== undefined && { rank: c.order }) },
  group: { id: c.team, title: `team ${c.team}` },
}));
const nested: BoardConfig<Issue> = { columns: config.columns, lanes: config.lanes!, column: at('fields', 'status', 'name'), lane: at('group', 'id'), rank: at('fields', 'rank') };
const issueStore = () => createStore<Issue>({ getId: (c) => c.id, records: issues });
/** Dotted paths where `a` and `b` differ. */
const diff = (a: any, b: any, path = ''): string[] =>
  Object.is(a, b) ? [] : a && b && typeof a === 'object' && typeof b === 'object'
    ? [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => diff(a[k], b[k], path ? `${path}.${k}` : k))
    : [path];
const cellsOf = <R>(b: Board<R>) => b.cells.flat().map((c) => [c.lane, c.column, c.ids, c.count, c.wip]);

test('accessor fields read nested values into the same board as the flat keys', () => {
  assert.deepEqual(cellsOf(deriveBoard(issueStore(), nested)), cellsOf(deriveBoard(store(cards), config)));
});

test('a move writes through accessors: saved records change only at the column, lane, and rank paths, as the flat move does', () => {
  const s = issueStore();
  const before = new Map(s.ids().map((id) => [id, s.get(id)!]));
  // To x/todo, where b and d tie: the cell is re-keyed, so other cards get rank-only patches too.
  const target = { column: 'todo', lane: 'x', index: 1 };
  applyMove(s, ok(deriveBoard(s, nested).planMove(['h', 'f'], target)));
  for (const [id, old] of before) {
    const moved = id === 'h' || id === 'f';
    const paths = diff(old, s.get(id));
    assert.deepEqual(paths.filter((p) => p !== 'fields.rank'), moved ? ['fields.status.name', 'group.id'] : [], String(id));
  }
  const flat = store(cards);
  applyMove(flat, ok(deriveBoard(flat, config).planMove(['h', 'f'], target)));
  assert.deepEqual(cellsOf(deriveBoard(s, nested)), cellsOf(deriveBoard(flat, config)));
  assert.deepEqual(s.ids().map((id) => s.get(id)!.fields.rank), flat.ids().map((id) => flat.get(id)!.order));

  s.undo();
  assert.deepEqual(s.ids().map((id) => s.get(id)), [...before.values()]);
  // Reordering inside a cell: the column write keeps its value, so only the rank path changes.
  applyMove(s, ok(deriveBoard(s, nested).planMove(['h'], { column: 'done', lane: 'y', index: 0 })));
  assert.deepEqual(diff(before.get('h'), s.get('h')), ['fields.rank']);
});

test('a move between well-ordered neighbors touches only the moved cards', () => {
  const s = store(cards);
  const plan = ok(deriveBoard(s, config).planMove(['h'], { column: 'done', lane: 'y', index: 0 }));
  assert.deepEqual(plan.patches.map((p) => p.id), ['h']);
  applyMove(s, plan);
  assert.deepEqual(deriveBoard(s, config).cell('done', 'y')!.ids, ['h', 'g']);
});

test('applyMove refuses a stale plan instead of throwing or overwriting, and a fresh plan applies', () => {
  const stale = (change: (s: Store<Card>) => void, why: string) => {
    const s = store(cards);
    const plan = ok(deriveBoard(s, config).planMove(['a'], { column: 'done', lane: 'y', index: 1 }));
    change(s);
    const after = s.ids().map((id) => s.get(id));
    assert.deepEqual(applyMove(s, plan), { ok: false, refusal: { reason: 'stale' } }, why);
    assert.deepEqual(s.ids().map((id) => s.get(id)), after, `${why}: store untouched`);
    const again = deriveBoard(s, config).planMove(['a'], { column: 'done', lane: 'y', index: 1 });
    return { s, again };
  };
  const deleted = stale((s) => s.transact((d) => d.remove('a')), 'planned card deleted');
  assert.deepEqual(refusal(deleted.again), { reason: 'unknown-card', id: 'a' });

  const moved = stale((s) => s.transact((d) => d.update('a', { status: 'doing', team: 'y' })), 'planned card moved by someone else');
  assert.ok(applyMove(moved.s, ok(moved.again)).ok);
  assert.deepEqual(deriveBoard(moved.s, config).cell('done', 'y')!.ids, ['g', 'a', 'h']);

  // Another user puts m between g and h with the key the plan chose for a.
  const inserted = stale((s) => s.transact((d) => d.add({ id: 'm', status: 'done', team: 'y', order: 'a0V' })), 'card inserted between the same neighbors');
  assert.ok(applyMove(inserted.s, ok(inserted.again)).ok);
  const ranks = deriveBoard(inserted.s, config).cell('done', 'y')!.ids.map((id) => inserted.s.get(id)!.order);
  assert.equal(new Set(ranks).size, ranks.length, `no rank ties: ${ranks.join(' ')}`);

  const plain = { ids: () => cards.map((c) => c.id), get: (id: Id) => cards.find((c) => c.id === id) };
  const fromPlain = ok(deriveBoard(plain, config).planMove(['h'], { column: 'done', lane: 'y', index: 0 }));
  assert.equal(fromPlain.version, null);
  const s = store(cards.filter((c) => c.id !== 'h'));
  assert.deepEqual(applyMove(s, fromPlain), { ok: false, refusal: { reason: 'stale' } }, 'a source without a version still refuses a missing card');
});

test('planRebalance gives a cell short even keys in the same order', () => {
  const s = store(cards);
  const plan = ok(deriveBoard(s, config).planRebalance('todo', 'x'));
  applyMove(s, plan);
  const b = deriveBoard(s, config);
  assert.deepEqual(b.cell('todo', 'x')!.ids, ['b', 'd', 'a', 'c']);
  assert.deepEqual(b.cell('todo', 'x')!.ids.map((id) => s.get(id)!.order), evenKeys(4));
  assert.deepEqual(refusal(b.planRebalance('todo', 'q')), { reason: 'unknown-lane', lane: 'q' });
});

/** Whole-number ranks in base 10, ordered by value: "9" before "10". */
const wholeNumbers: RankOrder = {
  valid: (r) => /^\d+$/.test(r),
  compare: (a, b) => (/^\d+$/.test(a) ? Number(a) : Infinity) - (/^\d+$/.test(b) ? Number(b) : Infinity),
  between: (a, b, n) => {
    const lo = a === null ? 0 : Number(a);
    const hi = b === null ? lo + 100 * (n + 1) : Number(b);
    return Array.from({ length: n }, (_, i) => String(Math.round(lo + ((hi - lo) * (i + 1)) / (n + 1))));
  },
  even: (n) => Array.from({ length: n }, (_, i) => String((i + 1) * 100)),
};

test("a rank field's own order sorts the cells, makes a move's rank between the neighbors, and re-keys", () => {
  const ranked: BoardConfig<Card> = {
    column: 'status',
    columns: [{ id: 'todo', label: 'To do' }],
    rank: { read: (c) => c.order, write: (c, order) => ({ ...c, order }), order: wholeNumbers },
  };
  const s = store([
    { id: 'p', status: 'todo', order: '100' },
    { id: 'q', status: 'todo', order: '9' },
    { id: 'r', status: 'todo', order: '1000' },
    { id: 't', status: 'todo', order: '10' },
  ]);
  assert.deepEqual(deriveBoard(s, ranked).cell('todo')!.ids, ['q', 't', 'p', 'r'], 'by value, not by characters');

  const between = ok(deriveBoard(s, ranked).planMove(['q'], { column: 'todo', index: 2 }));
  assert.deepEqual(between.patches, [{ id: 'q', patch: { status: 'todo', order: '550' } }]);
  applyMove(s, between);
  assert.deepEqual(deriveBoard(s, ranked).cell('todo')!.ids, ['t', 'p', 'q', 'r']);
  applyMove(s, ok(deriveBoard(s, ranked).planMove(['r'], { column: 'todo', index: 0 })));
  applyMove(s, ok(deriveBoard(s, ranked).planMove(['t'], { column: 'todo', index: 3 })));
  assert.deepEqual(deriveBoard(s, ranked).cell('todo')!.ids, ['r', 'p', 'q', 't']);
  assert.deepEqual(['r', 't'].map((id) => s.get(id)!.order), ['5', '650'], 'top is between nothing and the first, bottom after the last');

  s.transact((d) => d.update('p', { order: 'x' }));
  const rekeyed = ok(deriveBoard(s, ranked).planMove(['q'], { column: 'todo', index: 2 }));
  applyMove(s, rekeyed);
  assert.deepEqual(deriveBoard(s, ranked).cell('todo')!.ids, ['r', 't', 'q', 'p'], 'next to a rank the order rejects, the cell is re-keyed');
  assert.deepEqual(['r', 't', 'q', 'p'].map((id) => s.get(id)!.order), wholeNumbers.even(4));
});

test('keys stay bounded under repeated inserts at one spot', () => {
  const s = store(evenKeys(3).map((order, i) => ({ id: `s${i}`, status: 'todo', order })));
  const flat: BoardConfig<Card> = { column: 'status', columns: [{ id: 'todo', label: 'To do' }], rank: 'order' };
  for (let i = 0; i < 1000; i++) {
    s.transact((d) => d.add({ id: `n${i}`, status: 'todo', order: 'a0' }));
    applyMove(s, ok(deriveBoard(s, flat).planMove([`n${i}`], { column: 'todo', index: 1 })));
    const ids = deriveBoard(s, flat).cell('todo')!.ids;
    assert.equal(ids[1], `n${i}`);
  }
  const longest = Math.max(...s.ids().map((id) => s.get(id)!.order!.length));
  assert.ok(longest <= 64, `longest key ${longest}`);
});

function rng(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const COLUMNS = ['c0', 'c1', 'c2', 'c3'];
const LANES = ['L0', 'L1', 'L2'];
const blockConfig: BoardConfig<Card> = {
  column: 'status',
  columns: [
    { id: 'c0', label: 'c0' },
    { id: 'c1', label: 'c1', limit: { max: 12, policy: 'block' } },
    { id: 'c2', label: 'c2', limit: { perLane: new Map([['L0', 3], ['L1', 4]]), policy: 'block' } },
    { id: 'c3', label: 'c3', limit: { max: 5 } },
  ],
  lane: 'team',
  lanes: LANES.map((id) => ({ id, label: id })),
  rank: 'order',
};

/** Cards spread at random, ranks a mix of keys, duplicates, missing, and junk, within the block limits. */
function randomCards(rand: () => number): Card[] {
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)] as T;
  const keys = evenKeys(8);
  const out: Card[] = [];
  const count = new Map<string, number>();
  const bump = (k: string) => count.set(k, (count.get(k) ?? 0) + 1);
  for (let i = 0; i < 45; i++) {
    let status: string | null = pick([...COLUMNS, 'zz', null]);
    const team = pick([...LANES, LANES[0] as string, null]);
    if ((status === 'c1' && (count.get('c1') ?? 0) >= 12) || (status === 'c2' && (team === 'L0' || team === 'L1') && (count.get(`c2/${team}`) ?? 0) >= (team === 'L0' ? 3 : 4))) status = 'c0';
    bump(String(status));
    bump(`${String(status)}/${String(team)}`);
    const r = rand();
    out.push({ id: `k${i}`, status, team, ...(r < 0.7 ? { order: pick(keys) } : r < 0.85 ? { order: 'junk!' } : {}), tag: pick(['p', 'q']) });
  }
  return out;
}

/** `lane|column` of each card, read from an unfiltered board's output. */
const where = (all: Board<Card>): Map<Id, string> => {
  const m = new Map<Id, string>();
  all.cells.flat().forEach((c) => c.ids.forEach((id) => m.set(id, `${String(c.lane)}|${String(c.column)}`)));
  return m;
};

for (const filtered of [false, true]) {
  test(`property: random moves keep every card in one cell, the requested order, block limits, and undo${filtered ? ' (with a filter)' : ''}`, () => {
    const hits = { wip: 0, rekey: 0 };
    for (let seed = 1; seed <= 30; seed++) {
      const rand = rng(seed);
      const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)] as T;
      const s: Store<Card> = store(randomCards(rand), 1000);
      const cfg = filtered ? { ...blockConfig, filter: (c: Card) => c.tag === 'p' } : blockConfig;
      const original = s.ids().map((id) => s.get(id));
      const originalShape = shape(deriveBoard(s, blockConfig));
      let applied = 0;
      for (let step = 0; step < 60; step++) {
        const board = deriveBoard(s, cfg);
        const all = deriveBoard(s, blockConfig);
        const ids = s.ids();
        const moved = [...new Set(Array.from({ length: 1 + Math.floor(rand() * 3) }, () => pick(ids)))];
        const column: Scalar = pick([...COLUMNS, 'zz', 'nope']);
        const lane: Scalar = pick([...LANES, 'L9']);
        const target = board.cell(column, lane);
        const index = Math.floor(rand() * ((target?.ids.length ?? 0) + 3)) - 1;
        const plan = board.planMove(moved, { column, lane, index });

        const at = where(all);
        const key = `${lane}|${column}`;
        const cellIn = moved.filter((id) => at.get(id) !== key).length;
        const colIn = moved.filter((id) => !at.get(id)!.endsWith(`|${column}`)).length;
        const colCount = all.columns.find((c) => c.id === column)?.count ?? 0;
        const cellCount = all.cell(column, lane)?.count ?? 0;
        const limit = blockConfig.columns.find((c) => c.id === column)?.limit;
        const breach = (colIn > 0 && limit?.max !== undefined && colCount + colIn > limit.max) || (cellIn > 0 && limit?.perLane?.get(lane) !== undefined && cellCount + cellIn > limit.perLane.get(lane)!);

        if (!COLUMNS.includes(column)) {
          assert.equal(refusal(plan).reason, 'unknown-column');
          continue;
        }
        if (!LANES.includes(lane)) {
          assert.equal(refusal(plan).reason, 'unknown-lane');
          continue;
        }
        if (breach && limit?.policy === 'block') {
          assert.equal(refusal(plan).reason, 'wip', `seed ${seed} step ${step}`);
          hits.wip++;
          continue;
        }
        const movedSet = new Set(moved);
        const p = ok(plan);
        assert.equal(p.warnings.length > 0, breach, 'warn breaches are reported');
        if (p.patches.some((x) => !movedSet.has(x.id))) hits.rekey++;
        const result = applyMove(s, p);
        assert.equal(result.ok && result.tx === null, p.patches.length === 0, 'a plan writes exactly when it has patches');
        if (p.patches.length) applied++;

        const next = deriveBoard(s, cfg);
        const nextAll = deriveBoard(s, blockConfig);
        const seen = nextAll.cells.flat().flatMap((c) => c.ids);
        assert.equal(seen.length, s.size, 'every card in exactly one cell');
        assert.equal(new Set(seen).size, s.size, 'no card in two cells');

        const visibleMoved = moved.filter((id) => !filtered || s.get(id)!.tag === 'p');
        const rest = target!.ids.filter((id) => !movedSet.has(id));
        const i = Math.max(0, Math.min(index, rest.length));
        assert.deepEqual(next.cell(column, lane)!.ids, [...rest.slice(0, i), ...visibleMoved, ...rest.slice(i)], `requested order, seed ${seed} step ${step}`);
        for (const c of board.cells.flat()) {
          if (c.column === column && c.lane === lane) continue;
          assert.deepEqual(next.cell(c.column, c.lane)?.ids ?? [], c.ids.filter((id) => !movedSet.has(id)), 'other cells keep their order');
        }
        for (const c of nextAll.columns) if (c.id === 'c1') assert.ok(c.count <= 12, 'column block limit');
        for (const l of ['L0', 'L1']) assert.ok(nextAll.cell('c2', l)!.count <= (l === 'L0' ? 3 : 4), 'lane block limit');
      }
      assert.ok(applied > 10, `seed ${seed} applied ${applied}`);
      let undone = 0;
      while (s.canUndo) {
        s.undo();
        undone++;
      }
      assert.equal(undone, applied, 'one undo step per move that changed something');
      assert.deepEqual(s.ids().map((id) => s.get(id)), original);
      assert.deepEqual(shape(deriveBoard(s, blockConfig)), originalShape);
    }
    console.log(`property${filtered ? ' (filtered)' : ''}: ${JSON.stringify(hits)} over 30 seeds x 60 moves`);
    assert.ok(hits.wip > 0 && hits.rekey > 0, 'the run reached blocked moves and re-keyed cells');
  });
}

test('derivation time for 10,000 cards, 8 columns, 5 lanes', () => {
  const keys = evenKeys(10_000);
  const big: Card[] = [];
  for (let i = 0; i < 10_000; i++) big.push({ id: `t${i}`, status: `c${(i * 7) % 8}`, team: `l${(i * 3) % 5}`, order: keys[(i * 7919) % 10_000] as string });
  const s = store(big);
  const cfg: BoardConfig<Card> = {
    column: 'status',
    columns: Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, label: `c${i}`, limit: { max: 2000, perLane: new Map([[`l0`, 300]]) } })),
    lane: 'team',
    lanes: Array.from({ length: 5 }, (_, i) => ({ id: `l${i}`, label: `l${i}` })),
    rank: 'order',
  };
  for (let k = 0; k < 3; k++) deriveBoard(s, cfg);
  const times: number[] = [];
  for (let k = 0; k < 11; k++) {
    const t0 = performance.now();
    const b = deriveBoard(s, cfg);
    times.push(performance.now() - t0);
    assert.equal(b.cells.flat().reduce((n, c) => n + c.ids.length, 0), 10_000);
  }
  times.sort((a, b) => a - b);
  console.log(`deriveBoard 10k cards 8x5 median ${times[5]!.toFixed(2)} ms (min ${times[0]!.toFixed(2)}, max ${times[10]!.toFixed(2)}, 11 runs)`);
  // About 2 ms idle. The bound catches only an order-of-magnitude regression under any load; bench/derive.ts measures.
  timing.ok(times[5]! < 100, `median ${times[5]} ms`);
});

test('createKanban refuses a field of work durations without workDay', () => {
  // The check runs before the board touches the document, so a container that only names its window is enough.
  const container = { ownerDocument: { defaultView: {} } } as unknown as HTMLElement;
  const duration = keyDuration<Card>('tag', workUnits({ hoursPerDay: 8, daysPerWeek: 5 }), 'work');
  assert.throws(() => createKanban(container, { store: store([]), column: 'status', columns: [], rank: 'order', cardHeight: 40, card: () => ({ update() {}, destroy() {} }), fields: [{ key: 'tag', label: 'Tag', duration }] }), {
    message: 'Field "tag" holds work durations: it needs workDay',
  });
});

test('a weekStart outside 0 to 6 throws RangeError as the board is made', () => {
  const container = { ownerDocument: { defaultView: {} } } as unknown as HTMLElement;
  for (const weekStart of [7, -1, 1.5]) {
    assert.throws(() => createKanban(container, { store: store([]), column: 'status', columns: [], rank: 'order', cardHeight: 40, card: () => ({ update() {}, destroy() {} }), weekStart }), RangeError);
  }
});
