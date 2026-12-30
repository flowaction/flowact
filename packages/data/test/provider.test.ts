import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Instant } from '@flowact/recurrence';
import { connect, createStore, recordChanges, type Change, type ChangeRequest, type DataProvider, type FieldChange, type Id, type SaveResult, type Transaction } from '@flowact/data';

interface Task {
  readonly id: string;
  readonly start: number;
  readonly days: number;
  /** Server-computed. The client never derives it. */
  readonly end: number;
  /** Only the refusal tests use it: a field of the app's that points at another record. */
  readonly parent?: string;
}

interface Call {
  readonly changes: readonly Change<Task>[];
  resolve(result: SaveResult<Task>): void;
  reject(error: unknown): void;
}

function mockProvider(records: Task[]) {
  const calls: Call[] = [];
  let push: ((r: SaveResult<Task>) => void) | undefined;
  const provider: DataProvider<Task> = {
    load: async () => records,
    save: (changes) => new Promise((resolve, reject) => calls.push({ changes, resolve, reject })),
    subscribe(fn) {
      push = fn;
      return () => (push = undefined);
    },
  };
  return { provider, calls, push: (r: SaveResult<Task>) => push?.(r) };
}

const tick = () => new Promise((r) => setTimeout(r, 0));
const getId = (t: Task): string => t.id;
const seed: Task[] = [
  { id: 'a', start: 0, days: 2, end: 2 },
  { id: 'b', start: 5, days: 1, end: 6 },
];

test('load fills the store without undo history', async () => {
  const store = createStore<Task>({ getId });
  const c = connect(store, mockProvider(seed).provider, { getId });
  await c.ready;
  assert.deepEqual(store.ids(), ['a', 'b']);
  assert.equal(store.canUndo, false);
});

test('the server value replaces the edit and is not recomputed; undo returns to the user before', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  const c = connect(store, m.provider, { getId });
  await c.ready;
  store.transact((d) => d.update('a', { start: 3 }));
  assert.equal(store.get('a')!.start, 3, 'optimistic');
  assert.equal(store.get('a')!.end, 2, 'end waits for the server');
  m.calls[0]!.resolve({ records: [{ id: 'a', start: 3, days: 2, end: 9 }] });
  await c.idle();
  assert.deepEqual(store.get('a'), { id: 'a', start: 3, days: 2, end: 9 });
  store.undo();
  assert.deepEqual(store.get('a'), seed[0]);
  assert.deepEqual(m.calls[1]!.changes, [{ id: 'a', before: { id: 'a', start: 3, days: 2, end: 9 }, after: seed[0] }]);
});

test('saves go one at a time in commit order', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  const c = connect(store, m.provider, { getId });
  await c.ready;
  store.transact((d) => d.update('a', { days: 3 }));
  store.transact((d) => d.update('b', { days: 4 }));
  await tick();
  assert.equal(m.calls.length, 1);
  assert.equal(c.pending, 2);
  m.calls[0]!.resolve({});
  await tick();
  assert.equal(m.calls.length, 2);
  assert.equal(m.calls[1]!.changes[0]!.id, 'b');
  m.calls[1]!.resolve({});
  await c.idle();
  assert.equal(c.pending, 0);
});

test('a rejected save rolls back that edit and every edit queued after it, and drops them from history', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  let rejected: { error: unknown; reverted: readonly Transaction<Task>[] } | undefined;
  const c = connect(store, m.provider, { getId, onReject: (error, reverted) => (rejected = { error, reverted }) });
  await c.ready;
  const before = store.ids().map((id) => store.get(id));
  store.transact((d) => d.update('a', { start: 1 }));
  store.transact((d) => {
    d.remove('b');
    d.add({ id: 'c', start: 0, days: 1, end: 1 });
  });
  await tick();
  m.calls[0]!.reject(new Error('409'));
  await c.idle();
  assert.deepEqual(store.ids().map((id) => store.get(id)), before);
  assert.equal(rejected!.reverted.length, 2);
  assert.equal(store.canUndo, false);
  assert.equal(m.calls.length, 1, 'the queued edit is never sent');
});

// `SaveResult.refused`: the server took the save but not these records. The rules below were written against the
// old code, where a refusal had to throw and took the whole queue with it.
const trio: Task[] = [...seed, { id: 'c', start: 9, days: 1, end: 10 }];
/** What one `onReject` call was handed. */
interface Rejection {
  readonly error: unknown;
  readonly ids: readonly Id[];
}
const rejections = (calls: Rejection[]) => (error: unknown, reverted: readonly Transaction<Task>[]): void => {
  calls.push({ error, ids: reverted.flatMap((t) => t.changes.map((c) => c.id)) });
};

test('a refused record rolls back alone: the record it shared a transaction with keeps the server value, and the edit queued behind it is still saved', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(trio);
  const calls: Rejection[] = [];
  const c = connect(store, m.provider, { getId, onReject: rejections(calls) });
  await c.ready;
  store.transact((d) => {
    d.update('a', { start: 1 });
    d.update('b', { start: 1 });
  });
  store.transact((d) => d.update('c', { start: 1 }));
  await tick();
  const error = new Error('403');
  m.calls[0]!.resolve({ records: [{ id: 'a', start: 1, days: 2, end: 3 }], refused: [{ id: 'b', error }] });
  await tick();
  assert.equal(m.calls.length, 2, 'the edit of another record queued behind goes on');
  m.calls[1]!.resolve({ records: [{ id: 'c', start: 1, days: 1, end: 2 }] });
  await c.idle();
  assert.equal(store.get('a')!.end, 3, 'the record the server took holds the server value');
  assert.deepEqual(store.get('b'), trio[1], 'the refused record is back');
  assert.equal(store.get('c')!.end, 2, 'the edit behind it was saved');
  assert.deepEqual(calls, [{ error, ids: ['b'] }], 'onReject is handed the rolled-back part only');
  c.dispose();
  store.undo();
  assert.equal(store.get('c')!.start, 9);
  store.undo();
  assert.equal(store.get('a')!.start, 0, 'the step keeps the part that was saved');
  assert.deepEqual(store.get('b'), trio[1], 'and has lost the part that was rolled back');
});

test('one refused edit leaves the four unrelated edits queued behind it saved', async () => {
  const five: Task[] = ['1', '2', '3', '4', '5'].map((id) => ({ id, start: 0, days: 1, end: 1 }));
  const store = createStore<Task>({ getId });
  const m = mockProvider(five);
  let rejected = 0;
  const c = connect(store, m.provider, { getId, onReject: () => rejected++ });
  await c.ready;
  for (const id of ['1', '2', '3', '4', '5']) store.transact((d) => d.update(id, { start: 1 }));
  await tick();
  m.calls[0]!.resolve({ refused: [{ id: '1', error: new Error('403') }] });
  for (let i = 1; i < 5; i++) {
    for (let n = 0; n < 50 && m.calls.length <= i; n++) await tick();
    m.calls[i]!.resolve({ records: m.calls[i]!.changes.map((ch) => ch.after!) });
  }
  await c.idle();
  assert.deepEqual(store.ids().map((id) => store.get(id)!.start), [0, 1, 1, 1, 1]);
  assert.equal(rejected, 1);
  assert.equal(m.calls.length, 5, 'the four behind it were each sent once');
});

test('a refused insert takes the edits waiting on it; a record that points at it is the app to mend', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  const calls: Rejection[] = [];
  const c = connect(store, m.provider, { getId, onReject: rejections(calls) });
  await c.ready;
  store.transact((d) => d.add({ id: 'n1', start: 0, days: 1, end: 1 }));
  store.transact((d) => d.update('n1', { start: 4 }));
  store.transact((d) => d.add({ id: 'n2', start: 0, days: 1, end: 1, parent: 'n1' }));
  await tick();
  const error = new Error('403');
  m.calls[0]!.resolve({ refused: [{ id: 'n1', error }] });
  await tick();
  assert.equal(store.has('n1'), false, 'the insert is undone');
  assert.deepEqual(calls, [{ error, ids: ['n1', 'n1'] }], 'both the insert and the edit waiting on it');
  assert.equal(m.calls.length, 2, 'the edit of the refused record is never sent');
  assert.deepEqual(m.calls[1]!.changes.map((ch) => ch.id), ['n2']);
  m.calls[1]!.resolve({ records: [{ id: 'n2', start: 0, days: 1, end: 1, parent: 'n1' }] });
  await c.idle();
  assert.equal(store.get('n2')!.parent, 'n1', 'the connection does not know which fields name a record, so the child keeps its parent');
  assert.equal(store.canUndo, true, 'the step that added the child is still there');
});

test('a refused delete puts the record back where it was', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(trio);
  const c = connect(store, m.provider, { getId });
  await c.ready;
  store.transact((d) => d.remove('b'));
  assert.deepEqual(store.ids(), ['a', 'c']);
  await tick();
  m.calls[0]!.resolve({ refused: [{ id: 'b', error: new Error('403') }] });
  await c.idle();
  assert.deepEqual(store.ids(), ['a', 'b', 'c']);
  assert.deepEqual(store.get('b'), trio[1]);
  assert.equal(store.canUndo, false);
});

test('a refused record lands on what the same answer says about it', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  const c = connect(store, m.provider, { getId });
  await c.ready;
  store.transact((d) => d.update('b', { start: 1 }));
  await tick();
  const server: Task = { id: 'b', start: 77, days: 3, end: 80 };
  m.calls[0]!.resolve({ records: [server], refused: [{ id: 'b', error: new Error('409') }] });
  await c.idle();
  assert.deepEqual(store.get('b'), server, 'not the value the edit started from');
});

test('a refused record lands on a push that arrived while the save was in flight', async () => {
  for (const gone of [false, true]) {
    const store = createStore<Task>({ getId });
    const m = mockProvider(seed);
    const c = connect(store, m.provider, { getId });
    await c.ready;
    store.transact((d) => d.update('b', { start: 1 }));
    await tick();
    const pushed: Task = { id: 'b', start: 55, days: 1, end: 56 };
    m.push(gone ? { removed: ['b'] } : { records: [pushed] });
    assert.equal(store.get('b')!.start, 1, 'the edit on its way still shows');
    m.calls[0]!.resolve({ refused: [{ id: 'b', error: new Error('409') }] });
    await c.idle();
    if (gone) assert.equal(store.has('b'), false, 'the push said it was gone');
    else assert.deepEqual(store.get('b'), pushed);
  }
});

test('two waiting edits on the refused record are both withdrawn and their step leaves history', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(trio);
  const calls: Rejection[] = [];
  const c = connect(store, m.provider, { getId, onReject: rejections(calls) });
  await c.ready;
  store.transact((d) => d.update('a', { start: 1 }));
  store.transact((d) => d.update('a', { start: 2 }));
  store.transact((d) => d.update('c', { start: 3 }));
  await tick();
  const error = new Error('403');
  m.calls[0]!.resolve({ refused: [{ id: 'a', error }] });
  await tick();
  assert.deepEqual(store.get('a'), trio[0]);
  assert.deepEqual(calls, [{ error, ids: ['a', 'a'] }]);
  assert.equal(m.calls.length, 2, 'the save that held only the refused record is dropped');
  assert.deepEqual(m.calls[1]!.changes.map((ch) => ch.id), ['c']);
  m.calls[1]!.resolve({ records: [{ id: 'c', start: 3, days: 1, end: 4 }] });
  await c.idle();
  c.dispose();
  store.undo();
  assert.deepEqual(store.get('c'), trio[2]);
  assert.equal(store.canUndo, false, 'the two steps of the refused record are gone');
});

test('a queued transaction that holds the refused record too is sent without its part', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(trio);
  const c = connect(store, m.provider, { getId });
  await c.ready;
  store.transact((d) => d.update('a', { start: 1 }));
  store.transact((d) => {
    d.update('a', { start: 2 });
    d.update('b', { start: 2 });
  });
  await tick();
  m.calls[0]!.resolve({ refused: [{ id: 'a', error: new Error('403') }] });
  await tick();
  assert.deepEqual(m.calls[1]!.changes.map((ch) => ch.id), ['b'], 'the refused record left the queued save');
  m.calls[1]!.resolve({ records: [{ id: 'b', start: 2, days: 1, end: 3 }] });
  await c.idle();
  assert.deepEqual(store.ids().map((id) => store.get(id)!.start), [0, 2, 9]);
  assert.equal(store.canUndo, true, 'the shared step keeps the half that was saved');
  c.dispose();
  store.undo();
  assert.deepEqual(store.get('b'), trio[1]);
  assert.equal(store.canUndo, false, 'and the step that held only the refused record is gone');
});

test('one transaction over many records: only the refused one rolls back, so a cascade can be left half applied', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(trio);
  const c = connect(store, m.provider, { getId });
  await c.ready;
  store.transact((d) => {
    for (const id of ['a', 'b', 'c']) d.update(id, (t) => ({ ...t, start: t.start + 10 }));
  });
  await tick();
  m.calls[0]!.resolve({
    records: [{ id: 'a', start: 10, days: 2, end: 12 }, { id: 'c', start: 19, days: 1, end: 20 }],
    refused: [{ id: 'b', error: new Error('403') }],
  });
  await c.idle();
  assert.deepEqual(store.ids().map((id) => store.get(id)!.start), [10, 5, 19]);
  assert.equal(store.canUndo, true);
});

test('an id the save did not carry is ignored', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  let rejected = 0;
  const c = connect(store, m.provider, { getId, onReject: () => rejected++ });
  await c.ready;
  store.transact((d) => d.update('a', { start: 1 }));
  await tick();
  m.calls[0]!.resolve({ refused: [{ id: 'b', error: new Error('403') }] });
  await c.idle();
  assert.equal(store.get('a')!.start, 1, 'the save was taken');
  assert.deepEqual(store.get('b'), seed[1]);
  assert.equal(rejected, 0);
});

test('a push applies at once; undo after it never resurrects a record the server removed', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  const c = connect(store, m.provider, { getId });
  await c.ready;
  store.transact((d) => d.update('b', { days: 2 }));
  m.calls[0]!.resolve({});
  await c.idle();
  m.push({ removed: ['b'], records: [{ id: 'z', start: 1, days: 1, end: 2 }] });
  assert.deepEqual(store.ids(), ['a', 'z']);
  assert.equal(store.undo(), null);
  assert.deepEqual(store.ids(), ['a', 'z']);
});

test('a transaction that changed no record is not saved', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  const c = connect(store, m.provider, { getId });
  await c.ready;
  store.transact(() => {}, { meta: { calendar: 'short days' } });
  await tick();
  assert.deepEqual([m.calls.length, c.pending], [0, 0]);
  store.undo();
  await tick();
  assert.equal(m.calls.length, 0, 'its undo is not saved either');
});

test('dispose stops saving and ignores later answers', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  const c = connect(store, m.provider, { getId });
  await c.ready;
  store.transact((d) => d.update('a', { days: 9 }));
  c.dispose();
  m.calls[0]!.resolve({ records: [{ id: 'a', start: 0, days: 1, end: 1 }] });
  await tick();
  assert.equal(store.get('a')!.days, 9);
  store.transact((d) => d.update('a', { days: 8 }));
  assert.equal(m.calls.length, 1);
});

test('rolling back a remove and a re-add of the same record, or a move, puts it back where it was', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  const c = connect(store, m.provider, { getId });
  await c.ready;
  const before = store.ids().map((id) => store.get(id));
  store.transact((d) => d.remove('a'));
  store.transact((d) => d.add({ id: 'a', start: 9, days: 1, end: 10 }));
  assert.deepEqual(store.ids(), ['b', 'a']);
  await tick();
  m.calls[0]!.reject(new Error('409'));
  await c.idle();
  assert.deepEqual(store.ids().map((id) => store.get(id)), before);
  store.transact((d) => {
    d.remove('b');
    d.add(seed[1]!, 0);
  });
  assert.deepEqual(store.ids(), ['b', 'a']);
  await tick();
  m.calls[1]!.reject(new Error('409'));
  await c.idle();
  assert.deepEqual(store.ids().map((id) => store.get(id)), before);
});

test('dispose: pending drops to 0, idle resolves, and an answer that arrives later is ignored, a rejection included', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  let rejected = 0;
  const c = connect(store, m.provider, { getId, onReject: () => rejected++ });
  await c.ready;
  store.transact((d) => d.update('a', { days: 9 }));
  store.transact((d) => d.update('b', { days: 7 }));
  await tick();
  assert.equal(c.pending, 2);
  c.dispose();
  assert.equal(c.pending, 0);
  assert.equal(await Promise.race([c.idle().then(() => 'idle'), tick().then(() => 'waiting')]), 'idle', 'idle does not wait for the save in flight');
  m.calls[0]!.reject(new Error('409'));
  await c.idle();
  assert.equal(store.get('a')!.days, 9, 'the edit stays: no rollback after dispose');
  assert.equal(store.get('b')!.days, 7);
  assert.equal(rejected, 0, 'no onReject after dispose');
  assert.equal(store.canUndo, true, 'history keeps the edits');
  assert.equal(m.calls.length, 1, 'the queued edit is never sent');
});

/** A server that keeps its history with the recorder and answers `loadChanges` from it. */
function historyProvider(kind: 'full' | 'range') {
  const server = createStore<Task>({ getId, records: seed });
  let t = 1000;
  const recorder = recordChanges(server, { fields: { start: (r) => r.start, end: (r) => r.end }, now: () => t as Instant });
  const requests: ChangeRequest[] = [];
  const loadChanges = async (request: ChangeRequest): Promise<readonly FieldChange[]> => {
    requests.push(request);
    const { ids, fields, from, to } = request;
    return recorder.changes.filter((c) => (!ids || ids.includes(c.id)) && (!fields || fields.includes(c.field)) && (from === undefined || c.at >= from) && (to === undefined || c.at < to));
  };
  const save = async (changes: readonly Change<Task>[]): Promise<SaveResult<Task>> => {
    server.transact((d) => {
      for (const c of changes) if (c.after) d.update(c.id, () => ({ ...c.after!, end: c.after!.start + c.after!.days }));
    });
    return { records: changes.map((c) => server.get(c.id)!) };
  };
  const provider: DataProvider<Task> = kind === 'full' ? { load: async () => seed, save, loadChanges } : { save, loadChanges };
  return { provider, recorder, requests, clock: (at: number) => (t = at) };
}

for (const kind of ['full', 'range'] as const) {
  test(`loadChanges (${kind}): answers in the recorder's FieldChange shape; connect never calls it`, async () => {
    const h = historyProvider(kind);
    const store = createStore<Task>({ getId, records: kind === 'range' ? seed : [] });
    const c = connect(store, h.provider, { getId });
    await c.ready;
    h.clock(2000);
    store.transact((d) => d.update('a', { start: 3 }));
    await c.idle();
    h.clock(3000);
    store.transact((d) => d.update('b', { start: 7 }));
    await c.idle();
    assert.deepEqual(store.get('b'), { id: 'b', start: 7, days: 1, end: 8 });
    assert.equal(h.requests.length, 0, 'connect does not read history');

    const all = await h.provider.loadChanges!({ signal: new AbortController().signal });
    assert.deepEqual(all, h.recorder.changes);
    assert.deepEqual(all, [
      { id: 'a', field: 'start', at: 2000, before: 0, after: 3 },
      { id: 'a', field: 'end', at: 2000, before: 2, after: 5 },
      { id: 'b', field: 'start', at: 3000, before: 5, after: 7 },
      { id: 'b', field: 'end', at: 3000, before: 6, after: 8 },
    ]);
    const signal = new AbortController().signal;
    const early = await h.provider.loadChanges!({ fields: ['end'], from: 1000 as Instant, to: 3000 as Instant, signal });
    const late = await h.provider.loadChanges!({ fields: ['end'], from: 3000 as Instant, signal });
    assert.deepEqual([...early, ...late], all.filter((ch) => ch.field === 'end'), 'adjacent half-open periods join without overlap');
  });
}

// App code the connection calls back into must not be read as a failed save, `refused` must not reach past the
// save that was answered, and one drain at a time.

/** Captures what the connection hands the page when app code it called throws. Returns the captured errors. */
function caught(): { errors: unknown[]; restore: () => void } {
  const errors: unknown[] = [];
  const host = globalThis as { reportError?: (e: unknown) => void };
  const had = Object.hasOwn(globalThis, 'reportError');
  const before = host.reportError;
  host.reportError = (e) => void errors.push(e);
  return {
    errors,
    restore: () => {
      if (had && before) host.reportError = before;
      else delete host.reportError;
    },
  };
}

test('an onReject that throws leaves the rest of the queue saved and reaches the page', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(trio);
  const bug = new TypeError('consumer bug');
  const page = caught();
  const c = connect(store, m.provider, { getId, onReject: () => { throw bug; } });
  await c.ready;
  store.transact((d) => d.update('a', { start: 1 }));
  store.transact((d) => d.update('b', { start: 6 }));
  store.transact((d) => d.update('c', { start: 10 }));
  m.calls[0]!.resolve({ refused: [{ id: 'a', error: new Error('403') }] });
  await tick();
  assert.equal(m.calls.length, 2, 'the edit behind the refusal is still sent');
  m.calls[1]!.resolve({ records: [{ id: 'b', start: 6, days: 1, end: 7 }] });
  await tick();
  assert.equal(m.calls.length, 3, 'and the one behind that');
  m.calls[2]!.resolve({ records: [{ id: 'c', start: 10, days: 1, end: 11 }] });
  await c.idle();
  assert.deepEqual([store.get('b')!.end, store.get('c')!.end], [7, 11], 'both saved');
  assert.deepEqual(page.errors, [bug], 'the fault in the app reached the page');
  page.restore();
});

test('an onReject that throws on a rejected save still rolls that save back and reaches the page', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(trio);
  const bug = new TypeError('consumer bug');
  const page = caught();
  const c = connect(store, m.provider, { getId, onReject: () => { throw bug; } });
  await c.ready;
  store.transact((d) => d.update('a', { start: 1 }));
  m.calls[0]!.reject(new Error('offline'));
  await c.idle();
  assert.equal(store.get('a')!.start, 0, 'the edit is rolled back');
  assert.deepEqual(page.errors, [bug], 'the fault in the app reached the page');
  page.restore();
});

test('a refused id the answered save did not carry is ignored, even when a later edit holds it', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(trio);
  const rejects: Rejection[] = [];
  const c = connect(store, m.provider, { getId, onReject: rejections(rejects) });
  await c.ready;
  store.transact((d) => d.update('a', { start: 1 }));
  store.transact((d) => d.update('b', { start: 6 }));
  m.calls[0]!.resolve({ refused: [{ id: 'b', error: new Error('403') }] });
  await tick();
  assert.equal(m.calls.length, 2, 'the edit on b is still sent');
  assert.deepEqual(m.calls[1]!.changes.map((ch) => ch.id), ['b']);
  m.calls[1]!.resolve({ records: [{ id: 'b', start: 6, days: 1, end: 7 }] });
  await c.idle();
  assert.equal(store.get('b')!.end, 7, 'and saved');
  assert.deepEqual(rejects, [], 'nothing was refused');
});

test('a refused id no edit carried does not swallow the record the same answer sent', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(trio);
  const c = connect(store, m.provider, { getId });
  await c.ready;
  store.transact((d) => d.update('a', { start: 1 }));
  m.calls[0]!.resolve({ records: [{ id: 'c', start: 99, days: 1, end: 100 }], refused: [{ id: 'c', error: new Error('403') }] });
  await c.idle();
  assert.equal(store.get('c')!.start, 99, 'the record the server sent reached the store');
});

test('an edit made from onReject does not start a second drain that sends the same save twice', async () => {
  for (const how of ['refused', 'rejected'] as const) {
    const store = createStore<Task>({ getId });
    const m = mockProvider(trio);
    let again = true;
    const c = connect(store, m.provider, {
      getId,
      onReject: () => {
        if (!again) return;
        again = false;
        store.transact((d) => d.update('c', { start: 10 }));
      },
    });
    await c.ready;
    store.transact((d) => d.update('a', { start: 1 }));
    if (how === 'refused') m.calls[0]!.resolve({ refused: [{ id: 'a', error: new Error('403') }] });
    else m.calls[0]!.reject(new Error('offline'));
    await tick();
    assert.equal(m.calls.length, 2, `${how}: the edit from onReject is sent once`);
    m.calls[1]!.resolve({ records: [{ id: 'c', start: 10, days: 1, end: 11 }] });
    await c.idle();
    assert.equal(m.calls.length, 2, `${how}: and no save was sent twice`);
    assert.equal(store.get('c')!.end, 11, `${how}: idle waited for all of it`);
  }
});

test('an edit that lands while a drain is ending still goes out, whatever microtask it lands in', async () => {
  for (let wait = 0; wait < 8; wait++) {
    const store = createStore<Task>({ getId });
    const m = mockProvider(seed);
    const c = connect(store, m.provider, { getId });
    await c.ready;
    store.transact((d) => d.update('a', { start: 1 }));
    m.calls[0]!.resolve({});
    for (let i = 0; i < wait; i++) await Promise.resolve();
    store.transact((d) => d.update('b', { start: 7 }));
    await tick();
    assert.equal(m.calls.length, 2, `${wait} microtasks later: the edit started a drain of its own`);
    m.calls[1]!.resolve({});
    await c.idle();
    c.dispose();
  }
});

test('a hook that throws while a rejected save is rolled back does not stop every later edit', async () => {
  const store = createStore<Task>({ getId });
  const m = mockProvider(seed);
  const bug = new TypeError('consumer bug');
  const page = caught();
  let armed = false;
  // The app's own `beforeCommit`, which throws the one time it sees the rollback. A hook's throw leaves `transact`
  // synchronously, inside the connection's catch for a rejected save.
  const off = store.beforeCommit(() => {
    if (!armed) return;
    armed = false;
    throw bug;
  });
  const c = connect(store, m.provider, { getId });
  await c.ready;
  store.transact((d) => d.update('a', { start: 1 }));
  armed = true;
  m.calls[0]!.reject(new Error('offline'));
  await c.idle();
  store.transact((d) => d.update('b', { start: 7 }));
  await tick();
  assert.equal(m.calls.length, 2, 'the next edit still reaches the server');
  m.calls[1]!.resolve({ records: [{ id: 'b', start: 7, days: 1, end: 8 }] });
  await c.idle();
  assert.equal(store.get('b')!.end, 8, 'and idle settles on it');
  assert.deepEqual(page.errors, [bug], 'the fault reached the page');
  off();
  page.restore();
});
