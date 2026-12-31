import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore, type Id, type Transaction } from '@flowact/data';
import { fakeRange } from './fake.ts';

interface Task {
  readonly id: Id;
  readonly n: number;
  readonly by?: string;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function held(ids: readonly Id[] = ['a', 'b', 'c']) {
  const store = createStore<Task>({ getId: (t) => t.id, records: ids.map((id) => ({ id, n: 0 })) });
  const server = fakeRange<Task>();
  const rejected: { error: unknown; reverted: readonly Transaction<Task>[] }[] = [];
  const connection = connect(store, server.provider, { getId: (t) => t.id, hold: true, onReject: (error, reverted) => rejected.push({ error, reverted }) });
  const set = (id: Id, n: number) => store.transact((d) => d.update(id, { n }));
  return { store, connection, set, rejected, ...server };
}

test('hold: edits wait for flush and go out as one save, one change a record', async () => {
  const h = held();
  h.set('a', 1);
  h.set('b', 1);
  h.set('a', 2);
  h.store.transact((d) => {
    d.add({ id: 'new', n: 1 }, 0);
    d.remove('c');
  });
  h.set('new', 5);
  await tick();
  assert.equal(h.saves.length, 0);
  assert.equal(h.connection.pending, 4);
  const done = h.connection.flush();
  await tick();
  assert.deepEqual(h.saves[0]!.request, [
    { id: 'a', before: { id: 'a', n: 0 }, after: { id: 'a', n: 2 } },
    { id: 'b', before: { id: 'b', n: 0 }, after: { id: 'b', n: 1 } },
    { id: 'new', after: { id: 'new', n: 5 }, index: 0 },
    { id: 'c', before: { id: 'c', n: 0 }, index: 2 },
  ]);
  h.set('b', 9); // held for the next save
  h.saves[0]!.resolve({ records: [{ id: 'a', n: 2, by: 'server' }, { id: 'b', n: 1, by: 'server' }] });
  await done;
  assert.equal(h.connection.pending, 1);
  assert.deepEqual([h.store.get('a'), h.store.get('b')], [{ id: 'a', n: 2, by: 'server' }, { id: 'b', n: 9 }]);
  void h.connection.flush();
  await tick();
  assert.deepEqual(h.saves[1]!.request.map((c) => [c.id, c.after?.n]), [['b', 9]]);
});

test('hold: an edit undone before the save is not sent, and what the server said meanwhile shows', async () => {
  const h = held();
  h.set('a', 1);
  h.push({ records: [{ id: 'a', n: 7 }] });
  assert.equal(h.store.get('a')!.n, 1);
  h.store.undo();
  assert.equal(h.connection.pending, 0);
  assert.equal(h.store.get('a')!.n, 7);
  h.store.transact((d) => d.remove('b'));
  h.store.undo();
  h.store.transact((d) => {
    d.remove('c');
    d.add({ id: 'c', n: 0 }, 0);
  });
  h.store.undo();
  h.store.transact((d) => d.add({ id: 'x', n: 0 }));
  h.store.undo();
  assert.equal(h.connection.pending, 0);
  assert.deepEqual(h.store.ids(), ['a', 'b', 'c']);
});

test('hold: edits survive pushes, pages and refresh, and discard shows what the server holds', async () => {
  const h = held([]);
  const win = h.connection.rows!({ sort: [], filters: {}, zone: 'UTC' });
  win.show(0, 3);
  h.rows[0]!.resolve({ records: [{ id: 'a', n: 0 }, { id: 'b', n: 0 }, { id: 'c', n: 0 }], end: true });
  await tick();
  h.set('a', 1);
  h.set('b', 1);
  h.store.transact((d) => d.remove('c'));
  h.connection.refresh();
  await tick();
  h.rows[1]!.resolve({ records: [{ id: 'a', n: 5 }, { id: 'b', n: 0 }, { id: 'c', n: 6 }], end: true });
  await tick();
  h.push({ records: [{ id: 'b', n: 8 }] });
  assert.deepEqual([h.store.get('a')!.n, h.store.get('b')!.n, h.store.has('c')], [1, 1, false]);
  h.connection.discard();
  assert.deepEqual(['a', 'b', 'c'].map((id) => h.store.get(id)!.n), [5, 8, 6]);
  assert.equal(h.connection.pending, 0);
  assert.equal(h.store.canUndo, false);
  assert.equal(h.saves.length, 0);
});

test('hold: a partial refusal rolls back its records alone; a refused save stays held to send again', async () => {
  const h = held();
  h.set('a', 1);
  h.set('b', 1);
  const first = h.connection.flush();
  await tick();
  h.set('a', 2);
  h.saves[0]!.resolve({ refused: [{ id: 'a', error: 'no' }] });
  await first;
  assert.deepEqual([h.store.get('a')!.n, h.store.get('b')!.n, h.connection.pending], [0, 1, 0]);
  assert.deepEqual(h.rejected.map((r) => [r.error, r.reverted.length]), [['no', 2]]);

  h.set('c', 1);
  const second = h.connection.flush();
  await tick();
  h.saves[1]!.reject(new Error('offline'));
  await assert.rejects(second, /offline/);
  assert.deepEqual([h.store.get('c')!.n, h.connection.pending, h.rejected.length], [1, 1, 1]);
  const third = h.connection.flush();
  await tick();
  h.saves[2]!.resolve({});
  await third;
  assert.deepEqual([h.store.get('c')!.n, h.connection.pending], [1, 0]);
});

test('hold: discard during a save takes back only the edits made since', async () => {
  const h = held();
  h.set('a', 1);
  const done = h.connection.flush();
  await tick();
  h.push({ records: [{ id: 'a', n: 4 }] });
  h.set('a', 2);
  h.set('b', 2);
  h.connection.discard();
  assert.deepEqual([h.store.get('a')!.n, h.store.get('b')!.n, h.connection.pending], [1, 0, 1]);
  h.saves[0]!.resolve({});
  await done;
  assert.deepEqual([h.store.get('a')!.n, h.connection.pending], [1, 0]);
});

test('hold: what the server said before it took a save is not what discard goes back to', async () => {
  const h = held();
  h.set('a', 1);
  h.push({ records: [{ id: 'a', n: 50 }] });
  const done = h.connection.flush();
  await tick();
  h.set('a', 2);
  h.saves[0]!.resolve({});
  await done;
  h.connection.discard();
  assert.equal(h.store.get('a')!.n, 1);
});
