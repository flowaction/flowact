// Server aggregates through a connection: as sent from the full load, a save
// answer, a push, and row pages; stale from a user edit until aggregates computed after every queued edit arrive.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { connect, createStore, type Change, type FullProvider, type SaveResult, type ServerAggregates, type ServerQuery } from '@flowact/data';
import { fakeRange, tick, until, type Call } from './fake.ts';

interface Item {
  readonly id: string;
  readonly column: string;
  readonly kind: string;
  readonly duration: number;
}

const fixture = JSON.parse(readFileSync(new URL('../../../fixtures/server-aggregates/project.json', import.meta.url), 'utf8')) as {
  readonly records: readonly Item[];
  readonly aggregates: Required<ServerAggregates>;
  readonly afterEdit: Required<ServerAggregates>;
};
const getId = (r: Item): string => r.id;
const query: ServerQuery = { sort: [], filters: {}, zone: 'UTC' };
const edit = (store: ReturnType<typeof createStore<Item>>, id: string, duration: number) => store.transact((d) => d.update(id, (r) => ({ ...r, duration })));

function fullServer(aggregates?: ServerAggregates) {
  const saves: Call<readonly Change<Item>[], SaveResult<Item>>[] = [];
  let push: ((result: SaveResult<Item>) => void) | undefined;
  const provider: FullProvider<Item> = {
    load: async () => (aggregates ? { records: fixture.records, aggregates } : fixture.records),
    save: (changes) => new Promise((resolve, reject) => saves.push({ request: changes, resolve, reject })),
    subscribe(fn) {
      push = fn;
      return () => (push = undefined);
    },
  };
  return { provider, saves, push: (result: SaveResult<Item>) => push?.(result) };
}

async function open(aggregates?: ServerAggregates) {
  const server = fullServer(aggregates);
  const store = createStore<Item>({ getId });
  const connection = connect(store, server.provider, { getId });
  let notified = 0;
  connection.subscribe(() => notified++);
  await connection.ready;
  return { server, store, connection, notified: () => notified };
}

test('a full load answered with aggregates puts the records in the store and keeps the aggregates as sent', async () => {
  const { store, connection } = await open(fixture.aggregates);
  assert.deepEqual(store.ids(), fixture.records.map(getId));
  assert.deepEqual(connection.aggregates, fixture.aggregates);
  assert.equal(connection.aggregatesStale, false);
});

test('a full load of bare records has no server aggregates', async () => {
  const { store, connection } = await open();
  assert.equal(store.ids().length, fixture.records.length);
  assert.equal(connection.aggregates, undefined);
});

test('an edit marks the aggregates stale without touching them; the save answer replaces them and clears it', async () => {
  const { server, store, connection, notified } = await open(fixture.aggregates);
  const before = notified();
  edit(store, 'r1', 10);
  assert.equal(connection.aggregatesStale, true);
  assert.deepEqual(connection.aggregates, fixture.aggregates, 'the sent values stay until the server answers');
  assert.equal(notified(), before, 'subscribers hear of aggregates only; the edit is a store transaction');
  await until(() => server.saves.length === 1);
  server.saves[0]!.resolve({ records: [store.get('r1')!], aggregates: fixture.afterEdit });
  await connection.idle();
  assert.deepEqual(connection.aggregates, fixture.afterEdit);
  assert.equal(connection.aggregatesStale, false);
  assert.equal(notified(), before + 1);
});

test('with two edits queued, the first save answer updates the values but they stay stale until the second', async () => {
  const { server, store, connection } = await open(fixture.aggregates);
  edit(store, 'r1', 10);
  edit(store, 'r2', 17);
  await until(() => server.saves.length === 1);
  server.saves[0]!.resolve({ aggregates: fixture.afterEdit });
  await until(() => server.saves.length === 2);
  assert.deepEqual(connection.aggregates, fixture.afterEdit);
  assert.equal(connection.aggregatesStale, true, 'r2 is not saved yet');
  const last = { totals: { duration: 135 } };
  server.saves[1]!.resolve({ aggregates: last });
  await connection.idle();
  assert.deepEqual(connection.aggregates, last, 'an answer replaces the aggregates whole: its missing groups are gone');
  assert.equal(connection.aggregatesStale, false);
});

test('a save answer without aggregates leaves them stale', async () => {
  const { server, store, connection } = await open(fixture.aggregates);
  edit(store, 'r1', 10);
  await until(() => server.saves.length === 1);
  server.saves[0]!.resolve({});
  await connection.idle();
  assert.deepEqual(connection.aggregates, fixture.aggregates);
  assert.equal(connection.aggregatesStale, true);
});

test('a push clears stale only when no edit is queued', async () => {
  const { server, store, connection } = await open(fixture.aggregates);
  edit(store, 'r1', 10);
  server.push({ aggregates: fixture.afterEdit });
  assert.deepEqual(connection.aggregates, fixture.afterEdit);
  assert.equal(connection.aggregatesStale, true, 'the push predates the queued edit');
  await until(() => server.saves.length === 1);
  server.saves[0]!.resolve({});
  await connection.idle();
  const pushed = { totals: { duration: 1 } };
  server.push({ aggregates: pushed });
  assert.deepEqual(connection.aggregates, pushed);
  assert.equal(connection.aggregatesStale, false);
});

test('undo is an edit: it marks the aggregates stale', async () => {
  const { server, store, connection } = await open(fixture.aggregates);
  edit(store, 'r1', 10);
  await until(() => server.saves.length === 1);
  server.saves[0]!.resolve({ aggregates: fixture.afterEdit });
  await connection.idle();
  assert.equal(connection.aggregatesStale, false);
  store.undo();
  assert.equal(connection.aggregatesStale, true);
});

test('a rejected save rolls the edit back and leaves the aggregates stale', async () => {
  const { server, store, connection } = await open(fixture.aggregates);
  edit(store, 'r1', 10);
  await until(() => server.saves.length === 1);
  server.saves[0]!.reject(new Error('refused'));
  await connection.idle();
  assert.equal(store.get('r1')!.duration, 8);
  assert.deepEqual(connection.aggregates, fixture.aggregates);
  assert.equal(connection.aggregatesStale, true);
});

test('dispose stops notifying', async () => {
  const { server, store, connection, notified } = await open(fixture.aggregates);
  connection.dispose();
  const before = notified();
  server.push({ aggregates: fixture.afterEdit });
  edit(store, 'r1', 10);
  assert.equal(notified(), before);
  assert.deepEqual(connection.aggregates, fixture.aggregates);
});

test('range mode: a window shows the totals of its query, a page without totals keeps them, and a new query starts without', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId });
  const connection = connect(store, f.provider, { getId });
  const w = connection.rows!(query);
  assert.equal(w.totals, undefined);
  w.show(0, 300);
  await until(() => f.rows.length === 1);
  f.rows[0]!.resolve({ records: fixture.records.slice(0, 3), end: false, totals: fixture.aggregates.totals });
  await until(() => f.rows.length === 2);
  assert.deepEqual(w.totals, fixture.aggregates.totals);
  f.rows[1]!.resolve({ records: fixture.records.slice(3), end: true });
  await until(() => w.end);
  assert.deepEqual(w.totals, fixture.aggregates.totals, 'a page without totals keeps the last ones');
  assert.equal(connection.aggregates, undefined, 'page totals belong to the window, not the connection');
  w.dispose();
  const next = connection.rows!({ ...query, sort: [{ col: 'duration', dir: 'desc' }] });
  assert.equal(next.totals, undefined, 'a new query does not show the old query totals');
  next.dispose();
});

test('range mode: window totals are stale from an edit until a page asked for after it was saved brings new ones', async () => {
  const f = fakeRange<Item>();
  const store = createStore<Item>({ getId, records: fixture.records });
  const connection = connect(store, f.provider, { getId });
  const w = connection.rows!(query);
  w.show(0, 10);
  await until(() => f.rows.length === 1);
  f.rows[0]!.resolve({ records: fixture.records, end: true, totals: fixture.aggregates.totals });
  await until(() => w.end);
  assert.equal(w.totalsStale, false);
  edit(store, 'r1', 10);
  assert.equal(w.totalsStale, true);
  connection.refresh();
  await until(() => f.rows.length === 2);
  f.rows[1]!.resolve({ records: fixture.records, end: true, totals: { duration: 133 } });
  await until(() => w.totals?.duration === 133);
  assert.equal(w.totalsStale, true, 'that page was asked for while the edit waited to be saved');
  await until(() => f.saves.length === 1);
  f.saves[0]!.resolve({ aggregates: fixture.afterEdit });
  await connection.idle();
  assert.equal(connection.aggregatesStale, false, 'the connection aggregates came after the save');
  assert.equal(w.totalsStale, true, 'a save answer does not know the query, so it leaves the window totals stale');
  assert.deepEqual(w.totals, { duration: 133 });
  connection.refresh();
  await until(() => f.rows.length === 3);
  f.rows[2]!.resolve({ records: fixture.records, end: true, totals: fixture.afterEdit.totals });
  await until(() => w.totals === fixture.afterEdit.totals);
  assert.equal(w.totalsStale, false);
});
