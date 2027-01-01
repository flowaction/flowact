import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore, type ColumnFilter, type DataProvider, type RowRequest, type RowWindow, type ServerQuery, type SortItem } from '@flowact/data';
import type { WallRange } from '@flowact/recurrence';
import { fakeRange, paged, range, tick, until, type Call } from './fake.ts';

interface Item {
  readonly id: string;
  readonly n: number;
  readonly from: number;
  readonly to: number;
}

const getId = (r: Item): string => r.id;
const item = (i: number): Item => ({ id: `r${i}`, n: i, from: i, to: i + 1 });
const items = (count: number, first = 0): Item[] => Array.from({ length: count }, (_, i) => item(first + i));
const ids = (w: RowWindow) => Array.from({ length: w.length }, (_, i) => w.id(i));
const args = (call: Call<RowRequest, unknown> | undefined) => call && { start: call.request.start, count: call.request.count, cursor: call.request.cursor };
const query: ServerQuery = { sort: [], filters: {}, zone: 'UTC' };
const overlaps = (r: Item, p: WallRange): boolean => r.from < p.to && r.to > p.from;
const periodsOf = (calls: readonly Call<{ readonly period: WallRange }, unknown>[]) => calls.map((p) => p.request.period);

test('types: a provider has load or the range methods, never both', () => {
  const save = async () => ({});
  const both = { load: async () => [] as Item[], loadRows: async () => ({ records: [] as Item[], end: true }), save };
  // @ts-expect-error a full load provider cannot also load rows
  const mixed: DataProvider<Item> = both;
  const rows: DataProvider<Item> = { loadRows: async () => ({ records: [], end: true }), save };
  const saveOnly: DataProvider<Item> = { save };
  assert.ok(mixed && rows && saveOnly);
});

test('local: a full load provider is complete once ready; a range connection is ready at once, never complete, and asks nothing on its own', async () => {
  const full = connect(createStore<Item>({ getId }), { load: async () => [{ id: 'a', n: 0, from: 0, to: 1 }], save: async () => ({}) }, { getId });
  assert.equal(full.complete, false);
  await full.ready;
  assert.equal(full.complete, true);

  const f = fakeRange<Item>();
  const c = connect(createStore<Item>({ getId }), f.provider, { getId });
  await c.ready;
  assert.equal(c.complete, false);
  assert.equal(f.rows.length + f.periods.length, 0);
});

test('three page styles: page numbers, short pages with tokens, and expiring tokens all fill rows 0 to 999 in server order, each id once', async () => {
  const server = items(1000).reverse();
  for (const style of ['page', 'token', 'expiring'] as const) {
    const p = paged(server, style);
    const c = connect(createStore<Item>({ getId }), p.provider, { getId });
    const w = c.rows!(query);
    w.show(0, 1000);
    await until(() => w.end);
    assert.deepEqual(ids(w), server.map(getId), style);
    assert.equal(new Set(ids(w)).size, 1000, style);
    if (style === 'token') assert.equal(p.restarts, 0, 'each next block passes the previous token');
    if (style === 'expiring') assert.ok(p.restarts > 0, 'some tokens expired');
  }
});

test('request arguments: blocks of 100 from what shows, the previous cursor, the rest after a short page, and a direct jump with total', async () => {
  const f = fakeRange<Item>();
  const c = connect(createStore<Item>({ getId }), f.provider, { getId });
  const w = c.rows!(query);
  assert.equal(f.rows.length, 0, 'nothing asked before rows show');
  w.show(0, 30);
  assert.deepEqual(args(f.rows[0]), { start: 0, count: 100, cursor: undefined });
  assert.deepEqual(f.rows[0]!.request.query, query);
  assert.equal(w.length, 100, 'one block of empty rows');
  f.rows[0]!.resolve({ records: items(100), end: false, cursor: 'c100' });
  await tick();
  assert.equal(w.length, 200, 'received rows plus one block');
  w.show(10, 40);
  assert.equal(f.rows.length, 1, 'received rows are not asked again');

  w.show(150, 180);
  assert.deepEqual(args(f.rows[1]), { start: 100, count: 100, cursor: 'c100' });
  f.rows[1]!.resolve({ records: items(40, 100), end: false, cursor: 'c140' });
  await tick();
  assert.deepEqual(args(f.rows[2]), { start: 140, count: 60, cursor: 'c140' }, 'a short page: the rest of the block');
  f.rows[2]!.resolve({ records: items(30, 140), end: true });
  await tick();
  assert.equal(w.length, 170, 'the last page sets the row count');
  assert.equal(w.end, true);
  assert.deepEqual(ids(w), items(170).map(getId));
  assert.equal(f.rows.length, 3);

  const t = c.rows!({ ...query, sort: [{ col: 'n', dir: 'desc' }] });
  t.show(0, 30);
  assert.deepEqual(args(f.rows[3]), { start: 0, count: 100, cursor: undefined });
  f.rows[3]!.resolve({ records: items(100), end: false, cursor: 'x100', total: 1000 });
  await tick();
  assert.equal(t.length, 1000, 'total sets the row count');
  t.show(950, 980);
  assert.deepEqual(args(f.rows[4]), { start: 900, count: 100, cursor: undefined }, 'a far block is asked for directly');
});

test('delegation: a new sort or filter aborts the old request, ignores its answer, asks with the column state, and shows only the new rows', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  const c = connect(store, f.provider, { getId });
  const old = c.rows!(query);
  old.show(0, 30);
  f.rows[0]!.resolve({ records: items(100), end: false });
  await tick();
  old.show(100, 130);
  const late = f.rows[1]!;

  const sort: readonly SortItem[] = [{ col: 'n', dir: 'desc' }];
  const filters: Readonly<Record<string, ColumnFilter>> = { n: { kind: 'number', min: 10, max: 11 }, id: { kind: 'text', op: 'startsWith', value: 'r1' } };
  const state = { columns: [], sort, filters };
  old.dispose();
  const w = c.rows!({ sort: state.sort, filters: state.filters, zone: 'UTC' });
  w.show(0, 30);
  assert.equal(late.request.signal.aborted, true);
  const sent = f.rows[2]!.request.query;
  assert.deepEqual({ sort: sent.sort, filters: sent.filters }, { sort: state.sort, filters: state.filters });

  late.resolve({ records: items(100, 100), end: true });
  await tick();
  assert.equal(store.size, 100, 'the late answer changes nothing');
  f.rows[2]!.resolve({ records: [item(11), item(10)], end: true });
  await tick();
  assert.deepEqual(ids(w), ['r11', 'r10']);
  assert.equal(store.size, 100, 'rows the new query leaves out stay in the store');
});

test('a failed block shows its error on its empty rows and waits for retry', async () => {
  const f = fakeRange<Item>();
  const c = connect(createStore<Item>({ getId }), f.provider, { getId });
  const w = c.rows!(query);
  w.show(0, 30);
  f.rows[0]!.reject(new Error('503'));
  await tick();
  assert.equal(w.id(0), undefined);
  assert.equal((w.error(0) as Error).message, '503');
  w.show(0, 40);
  assert.equal(f.rows.length, 1, 'no new request before retry');
  w.retry();
  assert.deepEqual(args(f.rows[1]), { start: 0, count: 100, cursor: undefined });
  f.rows[1]!.resolve({ records: items(3), end: true });
  await tick();
  assert.equal(w.error(0), undefined);
  assert.deepEqual(ids(w), ['r0', 'r1', 'r2']);
});

test('rows keep their place: an inserted record shifts later rows and shows once, and a record the store removes leaves the window', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  const c = connect(store, f.provider, { getId });
  const w = c.rows!(query);
  let changes = 0;
  w.subscribe(() => changes++);
  w.show(0, 30);
  f.rows[0]!.resolve({ records: items(2), end: false });
  await tick();
  assert.deepEqual(args(f.rows[1]), { start: 2, count: 98, cursor: undefined });
  store.transact((d) => d.add(item(9)));
  w.insert(1, 'r9');
  assert.deepEqual(ids(w).slice(0, 3), ['r0', 'r9', 'r1']);
  f.rows[1]!.resolve({ records: [item(9), item(2)], end: true });
  await tick();
  assert.deepEqual(ids(w), ['r0', 'r9', 'r1', 'r2']);
  store.transact((d) => d.update('r0', { n: 50 }));
  assert.deepEqual(ids(w), ['r0', 'r9', 'r1', 'r2'], 'an edit does not move its row');
  store.transact((d) => d.remove('r1'));
  assert.deepEqual(ids(w), ['r0', 'r9', 'r2']);
  assert.ok(changes >= 4);
});

test('periods: an overlapping range asks only for the part neither received nor in flight', async () => {
  const f = fakeRange<Item>();
  const c = connect(createStore<Item>({ getId }), f.provider, { getId });
  const first = c.period!(range(0, 100), 'UTC', overlaps);
  const second = c.period!(range(50, 150), 'UTC', overlaps);
  assert.deepEqual(periodsOf(f.periods), [range(0, 100), range(100, 150)]);
  f.periods[0]!.resolve([item(10)]);
  f.periods[1]!.resolve([item(120)]);
  await Promise.all([first, second]);
  void c.period!(range(-50, 200), 'UTC', overlaps);
  assert.deepEqual(periodsOf(f.periods.slice(2)), [range(-50, 0), range(150, 200)]);
  void c.period!(range(0, 150), 'UTC', overlaps);
  assert.equal(f.periods.length, 4, 'a received range is not asked again');
});

test('periods: the period is wall time in the zone sent with it, and a new zone aborts and asks again', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  const c = connect(store, f.provider, { getId });
  const seoul = c.period!(range(0, 100), 'Asia/Seoul', overlaps);
  assert.deepEqual(f.periods[0]!.request.period, range(0, 100));
  assert.equal(f.periods[0]!.request.zone, 'Asia/Seoul');
  const york = c.period!(range(0, 100), 'America/New_York', overlaps);
  assert.equal(f.periods[0]!.request.signal.aborted, true);
  assert.equal(f.periods[1]!.request.zone, 'America/New_York');
  f.periods[0]!.resolve([item(5)]);
  f.periods[1]!.resolve([item(6)]);
  await Promise.all([seoul, york]);
  assert.deepEqual(store.ids(), ['r6'], 'the aborted answer changes nothing');
  void c.period!(range(0, 100), 'Asia/Seoul', overlaps);
  assert.equal(f.periods[2]!.request.zone, 'Asia/Seoul', 'back to the first zone asks again');
});

test('periods: a record the answer leaves out that overlaps the range is removed; records outside it stay, extra ones are added', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId, records: [item(1), item(2), item(50)] });
  const c = connect(store, f.provider, { getId });
  const p = c.period!(range(0, 10), 'UTC', overlaps);
  f.periods[0]!.resolve([{ ...item(1), n: 7 }, item(70)]);
  await p;
  assert.deepEqual(store.ids(), ['r1', 'r50', 'r70']);
  assert.equal(store.get('r1')!.n, 7);
  assert.equal(store.canUndo, false, 'a period answer is not an undo step');
});

test('periods: a rejected period leaves the store as it was, rejects period(), and is asked again when it shows again', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId, records: [item(1)] });
  const c = connect(store, f.provider, { getId });
  const p = c.period!(range(0, 10), 'UTC', overlaps);
  f.periods[0]!.reject(new Error('503'));
  await assert.rejects(p, /503/);
  assert.deepEqual(store.ids(), ['r1']);
  void c.period!(range(0, 10), 'UTC', overlaps);
  assert.deepEqual(periodsOf(f.periods), [range(0, 10), range(0, 10)]);
});

test('both methods: rows and periods share one store, and a record a period answer removes leaves the window', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  const c = connect(store, f.provider, { getId });
  const w = c.rows!(query);
  w.show(0, 30);
  f.rows[0]!.resolve({ records: [item(1), item(2), item(30)], end: true });
  await tick();
  const p = c.period!(range(0, 10), 'UTC', overlaps);
  f.periods[0]!.resolve([item(1)]);
  await p;
  assert.deepEqual(ids(w), ['r1', 'r30']);
  assert.deepEqual(store.ids(), ['r1', 'r30']);
});

test('merge: an answer never overwrites an edit waiting to save, nor a save answer that came after it was sent, and never removes such a record', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId, records: [item(1), item(2), item(3)] });
  const c = connect(store, f.provider, { getId });
  store.transact((d) => d.update('r1', { n: 100 }));
  const w = c.rows!(query);
  w.show(0, 30);
  const p = c.period!(range(0, 10), 'UTC', overlaps);
  f.rows[0]!.resolve({ records: [item(1), item(2)], end: true });
  f.periods[0]!.resolve([item(2), item(3)]);
  await p;
  assert.equal(store.get('r1')!.n, 100, 'the edit waiting to save stays');
  assert.deepEqual(ids(w), ['r1', 'r2'], 'a skipped record still takes its row');
  assert.ok(store.has('r1'), 'nor does the period answer remove it');
  f.saves[0]!.resolve({});
  await c.idle();

  const t = c.rows!({ ...query, sort: [{ col: 'n', dir: 'desc' }] });
  t.show(0, 30);
  store.transact((d) => d.update('r2', { n: 20 }));
  f.saves[1]!.resolve({ records: [{ ...item(2), n: 200 }, { ...item(3), n: 300 }] });
  await c.idle();
  f.rows[1]!.resolve({ records: [item(3), item(2)], end: true });
  await tick();
  assert.equal(store.get('r2')!.n, 200, 'the save answer is newer than the row answer');
  assert.equal(store.get('r3')!.n, 300, 'so is a record the server changed with it');
});

test('merge: undo after a range answer replaced an edited record returns to the user before', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId, records: [item(1)] });
  const c = connect(store, f.provider, { getId });
  store.transact((d) => d.update('r1', { n: 100 }));
  f.saves[0]!.resolve({ records: [{ ...item(1), n: 101 }] });
  await c.idle();
  const w = c.rows!(query);
  w.show(0, 30);
  f.rows[0]!.resolve({ records: [{ ...item(1), n: 150 }], end: true });
  await tick();
  assert.equal(store.get('r1')!.n, 150);
  store.undo();
  assert.deepEqual(store.get('r1'), item(1));
  assert.deepEqual(f.saves[1]!.request, [{ id: 'r1', before: { ...item(1), n: 150 }, after: item(1) }]);
});

test('push: a removed record leaves the window, a record outside it goes only to the store, and an id removed while a request is in flight never comes back', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  const c = connect(store, f.provider, { getId });
  const w = c.rows!(query);
  w.show(0, 30);
  f.rows[0]!.resolve({ records: items(3), end: true });
  await tick();
  f.push({ removed: ['r1'] });
  assert.deepEqual(ids(w), ['r0', 'r2']);
  assert.equal(w.length, 2);
  f.push({ records: [item(50)] });
  assert.ok(store.has('r50'));
  assert.deepEqual(ids(w), ['r0', 'r2']);

  const t = c.rows!({ ...query, sort: [{ col: 'n', dir: 'asc' }] });
  t.show(0, 30);
  const p = c.period!(range(0, 100), 'UTC', overlaps);
  f.push({ removed: ['r2', 'r50'], records: [{ ...item(0), n: 5 }] });
  f.rows[1]!.resolve({ records: [item(0), item(2)], end: true });
  f.periods[0]!.resolve([item(0), item(50)]);
  await p;
  assert.deepEqual(store.ids(), ['r0']);
  assert.equal(store.get('r0')!.n, 5, 'a pushed record is newer than answers sent before it');
  assert.deepEqual(ids(t), ['r0']);
  assert.deepEqual(ids(w), ['r0']);
});

test('both methods: a record a row answer added after a period request was sent survives that period answer', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  const c = connect(store, f.provider, { getId });
  const p = c.period!(range(0, 100), 'UTC', overlaps);
  const w = c.rows!(query);
  w.show(0, 30);
  f.rows[0]!.resolve({ records: [item(5)], end: true });
  await tick();
  f.periods[0]!.resolve([item(6)]);
  await p;
  assert.deepEqual(store.ids(), ['r5', 'r6']);
  assert.deepEqual(ids(w), ['r5']);
});

test('rollback: a rejected save rolls back as before, then asks again for the visible blocks holding reverted records and the visible period, once', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  let rejected = 0;
  const c = connect(store, f.provider, { getId, onReject: () => rejected++ });
  const w = c.rows!(query);
  w.show(0, 30);
  f.rows[0]!.resolve({ records: items(3), end: true });
  await tick();
  const first = c.period!(range(0, 10), 'UTC', overlaps);
  f.periods[0]!.resolve(items(3));
  await first;
  const loaded = store.ids().map((id) => store.get(id));

  store.transact((d) => d.update('r1', { n: 100 }));
  store.transact((d) => d.remove('r2'));
  assert.deepEqual(ids(w), ['r0', 'r1']);
  const wider = c.period!(range(0, 20), 'UTC', overlaps);
  assert.deepEqual(periodsOf(f.periods), [range(0, 10), range(10, 20)]);
  f.saves[0]!.reject(new Error('409'));
  await c.idle();
  assert.deepEqual(store.ids().map((id) => store.get(id)), loaded, 'rolled back');
  assert.equal(rejected, 1);
  assert.equal(store.canUndo, false);
  assert.equal(f.periods[1]!.request.signal.aborted, true, 'the period in flight is aborted');
  assert.deepEqual(periodsOf(f.periods.slice(2)), [range(0, 20)], 'the visible period is asked again, once');
  assert.deepEqual(args(f.rows[1]), { start: 0, count: 3, cursor: undefined }, 'the block that held r1 and r2');

  f.periods[1]!.resolve([item(15)]);
  await tick();
  assert.equal(store.has('r15'), false, 'the aborted answer changes nothing');
  f.rows[1]!.resolve({ records: [item(0), { ...item(1), n: 7 }, item(2)], end: true });
  await tick();
  assert.equal(store.get('r1')!.n, 7, 'the block answer after the rollback is in the store');
  assert.deepEqual(ids(w), ['r0', 'r1', 'r2'], 'the removed record is back in its row');
  f.periods[2]!.resolve([item(0), { ...item(1), n: 8 }, item(2)]);
  await wider;
  assert.equal(store.get('r1')!.n, 8, 'so is the period answer');
});

test('rollback: asking again for a block keeps its rows in place, inserted records included, and brings back a record removed before the block arrived', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId, records: [item(1)] });
  const c = connect(store, f.provider, { getId });
  const w = c.rows!(query);
  w.show(0, 30);
  store.transact((d) => d.remove('r1'));
  f.rows[0]!.resolve({ records: items(3), end: true });
  await tick();
  assert.deepEqual(ids(w), ['r0', 'r2']);
  f.saves[0]!.reject(new Error('409'));
  await c.idle();
  assert.deepEqual(args(f.rows[1]), { start: 0, count: 3, cursor: undefined });
  f.rows[1]!.resolve({ records: items(3), end: true });
  await tick();
  assert.deepEqual(ids(w), ['r0', 'r1', 'r2']);

  store.transact((d) => d.add(item(9)));
  w.insert(1, 'r9');
  f.saves[1]!.resolve({});
  await c.idle();
  store.transact((d) => d.update('r2', { n: -1 }));
  f.saves[2]!.reject(new Error('409'));
  await c.idle();
  f.rows[2]!.resolve({ records: [item(2), item(0), item(1)], end: true });
  await tick();
  assert.deepEqual(ids(w), ['r0', 'r9', 'r1', 'r2'], 'the server order shows on refresh or a new query');
});

test('rollback: a failed request for a block holding a reverted record shows its error on the block rows and is asked again on retry', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  const c = connect(store, f.provider, { getId });
  const w = c.rows!(query);
  w.show(0, 30);
  f.rows[0]!.resolve({ records: items(2), end: true });
  await tick();
  store.transact((d) => d.update('r1', { n: 100 }));
  f.saves[0]!.reject(new Error('409'));
  await c.idle();
  f.rows[1]!.reject(new Error('503'));
  await tick();
  assert.equal((w.error(1) as Error).message, '503');
  w.retry();
  assert.deepEqual(args(f.rows[2]), { start: 0, count: 2, cursor: undefined });
});

test('rollback: a period received before the rollback is asked again when it shows again', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  const c = connect(store, f.provider, { getId });
  const early = c.period!(range(0, 10), 'UTC', overlaps);
  f.periods[0]!.resolve(items(3));
  await early;
  const later = c.period!(range(20, 30), 'UTC', overlaps);
  f.periods[1]!.resolve([]);
  await later;
  store.transact((d) => d.update('r1', { n: 100 }));
  f.saves[0]!.reject(new Error('409'));
  await c.idle();
  assert.deepEqual(periodsOf(f.periods.slice(2)), [range(20, 30)], 'only the period on screen is asked at the rollback');
  void c.period!(range(0, 10), 'UTC', overlaps);
  assert.deepEqual(periodsOf(f.periods.slice(3)), [range(0, 10)]);
});

test('refused: the row block and the period that held the refused record are asked again, and the edit queued behind goes on', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  let rejected = 0;
  const c = connect(store, f.provider, { getId, onReject: () => rejected++ });
  const w = c.rows!(query);
  w.show(0, 30);
  f.rows[0]!.resolve({ records: items(3), end: true });
  await tick();
  const first = c.period!(range(0, 10), 'UTC', overlaps);
  f.periods[0]!.resolve(items(3));
  await first;

  store.transact((d) => d.update('r1', { n: 100 }));
  store.transact((d) => d.update('r2', { n: 200 }));
  f.saves[0]!.resolve({ refused: [{ id: 'r1', error: new Error('403') }] });
  await tick();
  assert.equal(store.get('r1')!.n, 1, 'the refused record is back');
  assert.equal(rejected, 1);
  assert.deepEqual(args(f.rows[1]), { start: 0, count: 3, cursor: undefined }, 'the block that held r1');
  assert.deepEqual(periodsOf(f.periods.slice(1)), [range(0, 10)], 'the period on screen is asked again');
  assert.equal(f.saves.length, 2, 'the edit of another record queued behind it goes on');
  f.saves[1]!.resolve({ records: [{ ...item(2), n: 200 }] });
  await c.idle();
  assert.equal(store.get('r2')!.n, 200);
  assert.deepEqual(ids(w), ['r0', 'r1', 'r2']);
});

test('rollback and refresh: a failed request for the period on screen rejects the period() call it replaced', async () => {
  const f = fakeRange<Item>();
  const c = connect(createStore<Item>({ getId }), f.provider, { getId });
  const p = c.period!(range(0, 10), 'UTC', overlaps);
  c.refresh();
  f.periods[1]!.reject(new Error('503'));
  await assert.rejects(p, /503/);
});

test('an empty page that is not the end is an error, not a request loop', async () => {
  const f = fakeRange<Item>();
  const c = connect(createStore<Item>({ getId }), f.provider, { getId });
  const w = c.rows!(query);
  w.show(0, 30);
  f.rows[0]!.resolve({ records: [], end: false });
  await tick();
  assert.equal(f.rows.length, 1);
  assert.ok(w.error(0) instanceof Error);
  w.retry();
  f.rows[1]!.resolve({ records: [], end: false, cursor: 'next' });
  await tick();
  assert.deepEqual(args(f.rows[2]), { start: 0, count: 100, cursor: 'next' }, 'a new cursor can still make progress');
});

test('refresh: aborts what is in flight, forgets received rows and periods, asks again for what shows, and keeps the store', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  const c = connect(store, f.provider, { getId });
  const w = c.rows!(query);
  w.show(0, 30);
  f.rows[0]!.resolve({ records: items(100), end: false, cursor: 'c100', total: 1000 });
  await tick();
  w.show(500, 530);
  const first = c.period!(range(0, 10), 'UTC', overlaps);
  f.periods[0]!.resolve(items(10));
  await first;
  void c.period!(range(0, 20), 'UTC', overlaps);

  c.refresh();
  assert.equal(f.rows[1]!.request.signal.aborted, true);
  assert.equal(f.periods[1]!.request.signal.aborted, true);
  assert.equal(w.id(0), undefined, 'received rows are forgotten');
  assert.equal(store.size, 100, 'the store keeps its records');
  assert.deepEqual(args(f.rows[2]), { start: 500, count: 100, cursor: undefined }, 'the rows on screen are asked again');
  assert.deepEqual(periodsOf(f.periods.slice(2)), [range(0, 20)], 'the period on screen is asked again');
});

test('dispose: aborts rows and periods in flight, ignores their late answers and rejections, and keeps the save invariants', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId, records: [item(1), item(2)] });
  let rejected = 0;
  const c = connect(store, f.provider, { getId, onReject: () => rejected++ });
  const w = c.rows!(query);
  w.show(0, 30);
  const v = c.rows!(query);
  v.show(0, 30);
  const p = c.period!(range(0, 10), 'UTC', overlaps);
  const q = c.period!(range(10, 20), 'UTC', overlaps);
  store.transact((d) => d.update('r1', { n: 9 }));
  store.transact((d) => d.update('r2', { n: 7 }));
  await tick();
  assert.equal(c.pending, 2);
  c.dispose();
  assert.ok([f.rows[0], f.rows[1], f.periods[0], f.periods[1]].every((call) => call!.request.signal.aborted));
  assert.equal(c.pending, 0);
  assert.equal(await Promise.race([c.idle().then(() => 'idle'), tick().then(() => 'waiting')]), 'idle', 'idle does not wait for the save in flight');
  f.rows[0]!.resolve({ records: [item(50)], end: true });
  f.rows[1]!.reject(new Error('503'));
  f.periods[0]!.resolve([item(60)]);
  f.periods[1]!.reject(new Error('503'));
  f.saves[0]!.reject(new Error('409'));
  await Promise.all([p, q]);
  await tick();
  assert.deepEqual(store.ids(), ['r1', 'r2'], 'late answers change nothing');
  assert.deepEqual([w.id(0), v.id(0), v.error(0)], [undefined, undefined, undefined]);
  assert.equal(store.get('r1')!.n, 9, 'the edit stays: no rollback after dispose');
  assert.equal(store.get('r2')!.n, 7);
  assert.equal(rejected, 0, 'no onReject after dispose');
  assert.equal(store.canUndo, true, 'history keeps the edits');
  assert.equal(f.saves.length, 1, 'the queued edit is never sent');

  const g = fakeRange<Item>();
  const other = createStore<Item>({ getId, records: [item(1)] });
  const d = connect(other, g.provider, { getId });
  other.transact((x) => x.update('r1', { n: 9 }));
  d.dispose();
  g.saves[0]!.resolve({ records: [{ ...item(1), n: 1 }] });
  await tick();
  assert.equal(other.get('r1')!.n, 9, 'a late save answer is ignored');
});

test('dispose: rows(), period() and refresh() ask the server nothing afterwards', async () => {
  const f = fakeRange<Item>();
  const c = connect(createStore<Item>({ getId }), f.provider, { getId });
  c.rows!(query).show(0, 30);
  const shown = c.period!(range(0, 10), 'UTC', overlaps);
  c.dispose();
  await shown;
  c.refresh();
  const after = c.period!(range(0, 20), 'UTC', overlaps);
  const w = c.rows!(query);
  w.show(0, 30);
  w.retry();
  await tick();
  assert.deepEqual([f.rows.length, f.periods.length], [1, 1]);
  assert.deepEqual([w.id(0), w.error(0)], [undefined, undefined], 'the window opened after dispose stays empty without an error');
  await after;
});

interface Task {
  readonly id: string;
  readonly start: string;
  readonly end: string;
  readonly duration: number;
}

const DAY = 86_400_000;
const wall = (s: string): number => Date.parse(s.length === 10 ? `${s}T00:00Z` : `${s}Z`);

test('server values: 1,000 tasks in five variants load through 100-row blocks and a period unchanged, and stay so after one edit is saved', async () => {
  const variants = [
    { start: '2026-01-05', end: '2026-01-10', duration: 5 },
    { start: '2026-01-06', end: '2026-01-11', duration: 7 },
    { start: '2026-01-07T09:30', end: '2026-01-09T17:15', duration: 2 },
    { start: '2026-01-10', end: '2026-01-12', duration: 2 },
    { start: '2026-01-09', end: '2026-01-11T12:00', duration: 2.5 },
  ];
  const sent: Task[] = Array.from({ length: 1000 }, (_, i) => ({ id: `t${i}`, ...(variants[Math.floor(i / 200)] as Omit<Task, 'id'>) }));
  const taskId = (t: Task): string => t.id;
  const store = createStore<Task>({ getId: taskId });
  const f = fakeRange<Task>();
  const c = connect(store, f.provider, { getId: taskId });
  const changed = () => sent.filter((t) => JSON.stringify(store.get(t.id)) !== JSON.stringify(t)).map(taskId);

  const w = c.rows!(query);
  w.show(0, 1000);
  for (let k = 0; k < 10; k++) {
    await until(() => f.rows.length > k);
    assert.equal(f.rows[k]!.request.count, 100);
    f.rows[k]!.resolve({ records: sent.slice(k * 100, k * 100 + 100), end: k === 9 });
  }
  await until(() => w.end);
  assert.equal(store.size, 1000);
  assert.deepEqual(changed(), []);

  const ends = (t: Task): number => wall(t.end) + (t.end.length === 10 ? DAY : 0);
  const p = c.period!(range(wall('2026-01-01'), wall('2026-02-01')), 'UTC', (t, r) => wall(t.start) < r.to && ends(t) > r.from);
  f.periods[0]!.resolve(sent);
  await p;
  assert.deepEqual(changed(), []);

  store.transact((d) => d.update('t0', { start: '2026-01-06' }));
  f.saves[0]!.resolve({ records: [{ id: 't0', start: '2026-01-06', end: '2026-01-12', duration: 5 }] });
  await c.idle();
  assert.deepEqual(changed(), ['t0']);
  assert.deepEqual(store.get('t0'), { id: 't0', start: '2026-01-06', end: '2026-01-12', duration: 5 }, 'the server value as sent');
});

test('refresh: a query that had no rows is asked again', async () => {
  const store = createStore<Task>({ getId: (t) => t.id });
  let answer: Task[] = [];
  const c = connect(store, { loadRows: async () => ({ records: answer, end: true }), save: async () => ({}) }, { getId: (t) => t.id });
  const w = c.rows!(query);
  w.show(0, 20);
  await until(() => w.end);
  assert.equal(w.length, 0);
  answer = [{ id: 't0', start: '2026-01-06', end: '2026-01-07', duration: 1 }];
  c.refresh();
  await until(() => w.end);
  assert.equal(w.length, 1);
});
