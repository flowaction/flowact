import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, createStore, OwnerChangeError, type Change, type DataProvider, type Id, type SaveResult, type Transaction } from '@flowact/data';

/** A record of one source: `src` says which, so `owns` is a field read. */
interface Row {
  readonly id: string;
  readonly src: 'a' | 'b';
  readonly n: number;
}

const getId = (r: Row): Id => r.id;
const tick = () => new Promise((r) => setTimeout(r, 0));

function fakeSource(src: 'a' | 'b', rows: Row[]) {
  const saved: (readonly Change<Row>[])[] = [];
  let refuse: unknown;
  let held: Promise<void> | undefined;
  let release: (() => void) | undefined;
  let push: ((result: SaveResult<Row>) => void) | undefined;
  const provider: DataProvider<Row> = {
    load: async () => rows,
    save: async (changes): Promise<SaveResult<Row>> => {
      saved.push(changes);
      if (held) await held;
      if (refuse !== undefined) throw refuse;
      return { records: changes.filter((c) => c.after !== undefined).map((c) => c.after as Row) };
    },
    subscribe: (fn) => {
      push = fn;
      return () => void (push = undefined);
    },
  };
  return {
    provider,
    saved,
    /** Ids of each save, in order. */
    ids: () => saved.map((changes) => changes.map((c) => c.id)),
    refuseWith(error: unknown) {
      refuse = error;
    },
    /** Holds every save in flight until `answer`. */
    hold() {
      held = new Promise<void>((r) => (release = r));
    },
    answer() {
      held = undefined;
      release?.();
    },
    push: (result: SaveResult<Row>) => push?.(result),
  };
}

const two = () => {
  const a = fakeSource('a', [{ id: 'a1', src: 'a', n: 1 }, { id: 'a2', src: 'a', n: 1 }]);
  const b = fakeSource('b', [{ id: 'b1', src: 'b', n: 1 }]);
  const store = createStore<Row>({ getId });
  const owns = (src: 'a' | 'b') => (r: Row) => r.src === src;
  const ca = connect(store, a.provider, { getId, owns: owns('a') });
  const cb = connect(store, b.provider, { getId, owns: owns('b') });
  return { a, b, store, ca, cb };
};

test('a second source loads into the store without removing the first', async () => {
  const { store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  assert.deepEqual([...store.ids()], ['a1', 'a2', 'b1']);
});

test('an edit goes only to the source that owns the record', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  store.transact((d) => d.update('a1', { n: 2 }));
  store.transact((d) => d.update('b1', { n: 2 }));
  await Promise.all([ca.idle(), cb.idle()]);
  assert.deepEqual(a.ids(), [['a1']]);
  assert.deepEqual(b.ids(), [['b1']]);
});

test('one edit over two sources is saved by each in its own part', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  store.transact((d) => {
    d.update('a1', { n: 2 });
    d.update('b1', { n: 2 });
  });
  await Promise.all([ca.idle(), cb.idle()]);
  assert.deepEqual([a.ids(), b.ids()], [[['a1']], [['b1']]]);
});

test('a refusal rolls back only the refusing source, and the user keeps one undo step', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  b.refuseWith(new Error('no'));
  store.transact((d) => {
    d.update('a1', { n: 5 });
    d.update('b1', { n: 5 });
  });
  await Promise.all([ca.idle(), cb.idle()]);
  await tick();
  assert.equal(store.get('a1')!.n, 5, 'the source that took the edit keeps it');
  assert.equal(store.get('b1')!.n, 1, 'the source that refused is back where it was');
  assert.equal(store.canUndo, true, 'the edit is still one undo step');
  store.undo();
  await Promise.all([ca.idle(), cb.idle()]);
  assert.deepEqual([store.get('a1')!.n, store.get('b1')!.n], [1, 1], 'undo takes back what is left of the edit');
  assert.equal(store.canUndo, false, 'and the step was the only one');
  assert.deepEqual(a.ids(), [['a1'], ['a1']], 'the source that took the edit saves the undo');
  assert.deepEqual(b.ids(), [['b1']], 'the source that refused is asked for nothing again');
});

test('onReject names only the records the connection rolled back', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  cb.dispose();
  const reverted: Id[][] = [];
  const cb2 = connect(store, b.provider, { getId, owns: (r) => r.src === 'b', onReject: (_e, txs) => reverted.push(txs.flatMap((tx) => tx.changes.map((c) => c.id))) });
  b.refuseWith(new Error('no'));
  store.transact((d) => {
    d.update('a1', { n: 7 });
    d.update('b1', { n: 7 });
  });
  await Promise.all([ca.idle(), cb2.idle()]);
  assert.deepEqual(reverted, [['b1']]);
});

test('a new record goes to the source that owns it', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  store.transact((d) => d.add({ id: 'b2', src: 'b', n: 1 }));
  await Promise.all([ca.idle(), cb.idle()]);
  assert.deepEqual([a.ids(), b.ids()], [[], [['b2']]]);
});

test('a record cannot change source in place: the transaction is refused and nothing is written', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  const names = (e: unknown) => e instanceof OwnerChangeError && e.id === 'a2' && /add a copy/.test(e.message);
  assert.throws(() => store.transact((d) => d.update('a2', { src: 'b' })), names, 'the error names the record and the way to do it');
  assert.throws(
    () =>
      store.transact((d) => {
        d.remove('a2');
        d.add({ id: 'a2', src: 'b', n: 1 });
      }),
    names,
    'a remove and an add of the same id in one transaction is the same move',
  );
  await Promise.all([ca.idle(), cb.idle()]);
  assert.equal(store.get('a2')!.src, 'a', 'the store is as it was');
  assert.deepEqual([a.ids(), b.ids()], [[], []], 'neither source was asked to save');
  assert.equal(store.canUndo, false, 'and there is no step to undo');
});

test('the way the refusal names moves a record: add to the new source, wait, then remove the original', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  store.transact((d) => d.add({ id: 'b-a2', src: 'b', n: 1 }));
  await cb.idle();
  store.transact((d) => d.remove('a2'));
  await ca.idle();
  assert.deepEqual([...store.ids()], ['a1', 'b1', 'b-a2']);
  assert.deepEqual([a.ids(), b.ids()], [[['a2']], [['b-a2']]], 'each source saw only its own half');
});

test('when the new source refuses the copy, the original stays and the screen holds what the servers hold', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  b.refuseWith(new Error('no'));
  store.transact((d) => d.add({ id: 'b-a2', src: 'b', n: 1 }));
  await cb.idle();
  await tick();
  assert.deepEqual([...store.ids()], ['a1', 'a2', 'b1'], 'the copy is rolled back and the original is untouched');
  assert.equal(store.canUndo, false, 'the refused add left history');
  assert.deepEqual(a.ids(), [], 'the app stops here, so the old source is never asked');
});

test('when the old source refuses the remove, both copies stay and one undo takes the new one back', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  store.transact((d) => d.add({ id: 'b-a2', src: 'b', n: 1 }));
  await cb.idle();
  a.refuseWith(new Error('no'));
  store.transact((d) => d.remove('a2'));
  await ca.idle();
  await tick();
  assert.deepEqual([...store.ids()], ['a1', 'a2', 'b1', 'b-a2'], 'the screen shows what the two servers hold');
  assert.equal(store.canUndo, true, 'the accepted copy is still one undo step');
  store.undo();
  await Promise.all([ca.idle(), cb.idle()]);
  assert.deepEqual([...store.ids()], ['a1', 'a2', 'b1'], 'undo takes the copy back');
  assert.deepEqual([a.ids(), b.ids()], [[['a2']], [['b-a2'], ['b-a2']]], 'and only the new source saves the undo');
});

test('a beforeCommit hook over two connections writes into the right save, and its refusal stops both', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  const stop = store.beforeCommit((d, changes) => {
    for (const c of changes) if (c.after !== undefined && c.after.n > 9) throw new Error('too big');
    d.update('a1', (r) => ({ ...r, n: r.n + 100 }));
  });
  store.transact((d) => d.update('b1', { n: 2 }));
  await Promise.all([ca.idle(), cb.idle()]);
  assert.deepEqual([a.ids(), b.ids()], [[['a1']], [['b1']]], 'the value the hook derived goes to its own source, in the same transaction');
  assert.throws(() => store.transact((d) => d.update('b1', { n: 99 })), /too big/);
  await Promise.all([ca.idle(), cb.idle()]);
  assert.deepEqual([a.ids(), b.ids()], [[['a1']], [['b1']]], 'a refused transaction is saved by neither');
  assert.deepEqual([store.get('a1')!.n, store.get('b1')!.n], [101, 2], 'and the refusal left the store at the values of the first edit');
  stop();
});

test('a push from one source lands while the other waits for an answer', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  a.hold();
  store.transact((d) => d.update('a1', { n: 4 }));
  await tick();
  b.push({ records: [{ id: 'b2', src: 'b', n: 8 }] });
  await tick();
  assert.deepEqual([...store.ids()], ['a1', 'a2', 'b1', 'b2'], 'the push is in the store at once');
  assert.equal(store.get('a1')!.n, 4, 'and leaves the edit waiting for an answer alone');
  a.answer();
  await Promise.all([ca.idle(), cb.idle()]);
  assert.deepEqual([store.get('a1')!.n, store.get('b2')!.n], [4, 8]);
  assert.deepEqual([a.ids(), b.ids()], [[['a1']], []], 'a push is a load: no source saves it back');
});

test('one transaction that adds, updates and removes in both sources: a refusal rolls back one half, and undo and redo hold', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  b.refuseWith(new Error('no'));
  store.transact((d) => {
    d.add({ id: 'a3', src: 'a', n: 1 });
    d.update('a1', { n: 2 });
    d.remove('a2');
    d.add({ id: 'b2', src: 'b', n: 1 });
    d.update('b1', { n: 2 });
  });
  await Promise.all([ca.idle(), cb.idle()]);
  await tick();
  assert.deepEqual([...store.ids()], ['a1', 'b1', 'a3'], 'the refusing half is back, the other half stands');
  assert.deepEqual([store.get('a1')!.n, store.get('b1')!.n], [2, 1]);
  assert.deepEqual([a.ids(), b.ids()], [[['a3', 'a1', 'a2']], [['b2', 'b1']]], 'each source was sent its own three and two');
  assert.equal(store.canUndo, true, 'the edit is still one undo step');
  store.undo();
  await Promise.all([ca.idle(), cb.idle()]);
  assert.deepEqual([...store.ids()], ['a1', 'a2', 'b1'], 'undo takes back what is left of the edit');
  assert.deepEqual([store.get('a1')!.n, store.get('b1')!.n], [1, 1]);
  store.redo();
  await Promise.all([ca.idle(), cb.idle()]);
  assert.deepEqual([...store.ids()], ['a1', 'b1', 'a3'], 'and redo puts that much back');
  assert.deepEqual([store.get('a1')!.n, store.get('b1')!.n], [2, 1]);
  assert.deepEqual([a.ids().length, b.ids()], [3, [['b2', 'b1']]], 'the source that took the edit saved the undo and the redo; the one that refused was asked for nothing again');
});

test('a period load removes only the records of its own source', async () => {
  const store = createStore<Row>({ getId });
  const full = fakeSource('a', [{ id: 'a1', src: 'a', n: 1 }]);
  const ca = connect(store, full.provider, { getId, owns: (r) => r.src === 'a' });
  await ca.ready;
  const asked: unknown[] = [];
  const range: DataProvider<Row> = {
    loadPeriod: async (request) => {
      asked.push(request.period);
      return [{ id: 'b1', src: 'b', n: 1 }];
    },
    save: async () => ({}),
  };
  const cb = connect(store, range, { getId, owns: (r) => r.src === 'b' });
  await cb.period!({ from: 0, to: 10 } as never, 'UTC', () => true);
  assert.deepEqual([...store.ids()], ['a1', 'b1']);
  await cb.period!({ from: 20, to: 30 } as never, 'UTC', (r) => r.id === 'b1');
  assert.deepEqual([...store.ids()], ['a1', 'b1'], 'a1 is not the period source to remove');
});

test('one connection with no owns behaves as before: it loads, clears and saves everything', async () => {
  const store = createStore<Row>({ getId, records: [{ id: 'x', src: 'b', n: 0 }] });
  const a = fakeSource('a', [{ id: 'a1', src: 'a', n: 1 }]);
  const c = connect(store, a.provider, { getId });
  await c.ready;
  assert.deepEqual([...store.ids()], ['a1'], 'the load clears what it did not send');
  store.transact((d) => d.add({ id: 'b9', src: 'b', n: 1 }));
  await c.idle();
  assert.deepEqual(a.ids(), [['b9']], 'the only connection saves a record of any shape');
});

test('a rollback takes its changes out of the step, so a later undo does not bring back a record no server holds', async () => {
  const a = fakeSource('a', [{ id: 'a1', src: 'a', n: 1 }]);
  const b = fakeSource('b', [{ id: 'b1', src: 'b', n: 1 }]);
  const store = createStore<Row>({ getId });
  const ca = connect(store, a.provider, { getId, owns: (r) => r.src === 'a' });
  const cb = connect(store, b.provider, { getId, owns: (r) => r.src === 'b' });
  await Promise.all([ca.ready, cb.ready]);
  a.hold();
  store.transact((d) => d.update('a1', { n: 2 }));
  store.transact((d) => {
    d.add({ id: 'an1', src: 'a', n: 1 });
    d.update('b1', { n: 2 });
  });
  store.transact((d) => d.remove('an1'));
  a.refuseWith(new Error('no'));
  a.answer();
  await Promise.all([ca.idle(), cb.idle()]);
  await tick();
  assert.equal(store.get('an1'), undefined, 'the rollback took the new record back out');
  // The step that added `an1` is shared with b, so it stays in history. It must no longer claim the add: between the
  // add and the rollback the record was removed again, so the rollback's load has nothing to say about it.
  store.undo();
  await Promise.all([ca.idle(), cb.idle()]);
  await tick();
  assert.equal(store.get('an1'), undefined, 'and the undo of the step it was added in does not bring it back');
  assert.deepEqual(a.ids().flat().filter((id) => id === 'an1'), [], 'the source was never asked to save it');
});

test('when both sources refuse their half of one transaction, the step leaves history', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  a.hold();
  a.refuseWith(new Error('no'));
  b.refuseWith(new Error('no'));
  store.transact((d) => {
    d.update('a1', { n: 5 });
    d.update('b1', { n: 5 });
  });
  await cb.idle();
  await tick();
  a.answer();
  await Promise.all([ca.idle(), cb.idle()]);
  await tick();
  assert.deepEqual([store.get('a1')!.n, store.get('b1')!.n], [1, 1], 'both halves are back');
  assert.equal(store.canUndo, false, 'nothing of the edit is left to undo');
  assert.deepEqual([a.ids(), b.ids()], [[['a1']], [['b1']]], 'and neither source is asked again');
});

/** A seeded sequence, so a failing run is the same run every time. */
const random = (seed: number) => () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);

/**
 * Random edits, undo and redo over one or two sources that refuse saves at random, each run from a store the
 * sources loaded. With `echo` a server answers a save with the records it saved, as most do; with `push` it also
 * says on its own that a record changed or went away. However the answers fall, the screen must end at exactly
 * what the servers hold. Returns the runs where it did not, as `run k: screen ... server ...`.
 */
async function fuzz(sources: 1 | 2, seed: number, runs: number, told: { echo?: boolean; push?: boolean; partial?: boolean } = {}): Promise<string[]> {
  const rnd = random(seed);
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)] as T;
  const idle = () => new Promise((r) => setImmediate(r));
  const names: readonly ('a' | 'b')[] = sources === 1 ? ['a'] : ['a', 'b'];
  const bad: string[] = [];
  for (let k = 0; k < runs; k++) {
    const srv: Record<'a' | 'b', Map<Id, Row>> = { a: new Map(), b: new Map() };
    for (const s of ['a', 'b'] as const) for (let i = 0; i < 4; i++) srv[s].set(s + i, { id: s + i, src: s, n: 0 });
    const store = createStore<Row>({ getId });
    const tell: Partial<Record<'a' | 'b', (result: SaveResult<Row>) => void>> = {};
    const provider = (s: 'a' | 'b'): DataProvider<Row> => ({
      load: async () => (sources === 1 ? [...srv.a.values(), ...srv.b.values()] : [...srv[s].values()]),
      subscribe: (fn) => {
        tell[s] = fn;
        return () => void delete tell[s];
      },
      save: async (changes) => {
        const refuse = rnd() < 0.3;
        for (let i = Math.floor(rnd() * 4); i >= 0; i--) await idle();
        // With `partial` the server takes the save but not one record of it, and says what it holds for that one.
        const no = refuse && told.partial && changes.length ? pick(changes) : undefined;
        if (refuse && !no) throw new Error('no');
        const held = (c: Change<Row>) => srv[sources === 1 ? ((c.after ?? c.before) as Row).src : s];
        const taken = changes.filter((c) => c !== no);
        for (const c of taken) {
          if (c.after !== undefined) held(c).set(c.id, c.after);
          else held(c).delete(c.id);
        }
        if (!no && !told.echo) return {};
        const records = told.echo ? taken.filter((c) => c.after !== undefined).map((c) => c.after as Row) : [];
        const removed = told.echo ? taken.filter((c) => c.after === undefined).map((c) => c.id) : [];
        if (!no) return { records, removed };
        const mine = held(no).get(no.id);
        if (mine) records.push(mine);
        else removed.push(no.id);
        return { records, removed, refused: [{ id: no.id, error: new Error('no') }] };
      },
    });
    const cons = names.map((s) => connect(store, provider(s), { getId, ...(sources === 2 && { owns: (r: Row) => r.src === s }) }));
    await Promise.all(cons.map((c) => c.ready));
    let next = 0;
    for (let step = 0; step < 8; step++) {
      const q = rnd();
      try {
        if (q < 0.2 && store.canUndo) store.undo();
        else if (q < 0.3 && store.canRedo) store.redo();
        else if (q < 0.36 && sources === 2) {
          const ids = [...store.ids()];
          if (ids.length) {
            const id = pick(ids);
            store.transact((d) => d.update(id, (r) => ({ ...r, src: r.src === 'a' ? 'b' : 'a' })));
          }
        } else {
          store.transact((d) => {
            for (let j = 0; j < 1 + rnd() * 3; j++) {
              const ids = [...store.ids()].filter((id) => d.get(id));
              const w = rnd();
              if (w < 0.3) {
                const s = sources === 1 ? pick(['a', 'b'] as const) : pick(names);
                d.add({ id: `${s}n${next++}`, src: s, n: 0 });
              } else if (ids.length) {
                const id = pick(ids);
                if (w < 0.75) d.update(id, (r) => ({ ...r, n: r.n + 1 }));
                else d.remove(id);
              }
            }
          });
        }
      } catch (error) {
        if (!(error instanceof OwnerChangeError)) throw error;
      }
      // The server says a record of its own changed or went away, with no save of ours behind it.
      if (told.push && rnd() < 0.25) {
        const s = pick(names);
        const mine = [...srv[sources === 1 ? pick(['a', 'b'] as const) : s].values()];
        const say = tell[s];
        if (say && mine.length) {
          const r = pick(mine);
          if (rnd() < 0.5) {
            const next = { ...r, n: r.n + 10 };
            srv[r.src].set(r.id, next);
            say({ records: [next] });
          } else {
            srv[r.src].delete(r.id);
            say({ removed: [r.id] });
          }
        }
      }
      if (rnd() < 0.6) await idle();
    }
    for (let i = 0; i < 6; i++) {
      for (const c of cons) await c.idle();
      await idle();
    }
    const sort = (rows: Row[]) => JSON.stringify(rows.sort((x, y) => (x.id < y.id ? -1 : 1)));
    const screen = sort([...store.ids()].map((id) => store.get(id) as Row));
    const held = sort([...srv.a.values(), ...srv.b.values()]);
    if (screen !== held) bad.push(`run ${k}: screen ${screen} server ${held}`);
  }
  return bad;
}

test('random edits, undo and redo over two sources with random refusals end with the screen holding what the servers hold', async () => {
  assert.deepEqual(await fuzz(2, 4, 150), []);
});

test('the same random edits over one source end with the screen holding what the server holds', async () => {
  assert.deepEqual(await fuzz(1, 4, 150), []);
});

test('a server that answers each save with the records it saved does not undo an edit still waiting', async () => {
  assert.deepEqual(await fuzz(1, 11, 120, { echo: true }), []);
});

test('answers and pushes from two sources, with refusals, undo and redo, still end at what the servers hold', async () => {
  assert.deepEqual(await fuzz(2, 11, 120, { echo: true, push: true }), []);
});

test('a server that refuses one record of a save and takes the rest ends at what the server holds', async () => {
  assert.deepEqual(await fuzz(1, 11, 120, { echo: true, partial: true }), []);
});

test('record-level refusals over two sources, with pushes, undo and redo, end at what the servers hold', async () => {
  assert.deepEqual(await fuzz(2, 11, 120, { echo: true, push: true, partial: true }), []);
});

test('a rollback puts back what was on the screen, not what an older step remembered', async () => {
  const a = fakeSource('a', [{ id: 'a1', src: 'a', n: 0 }]);
  const store = createStore<Row>({ getId });
  const ca = connect(store, a.provider, { getId, owns: (r) => r.src === 'a' });
  await ca.ready;
  a.hold();
  store.transact((d) => d.update('a1', { n: 1 }));
  store.transact((d) => d.update('a1', { n: 2 }));
  a.answer();
  await ca.idle();
  // The undo and the redo cancel out, so the rollback leaves the record at 2 and takes both steps out of history.
  // The step that put it at 1 is left saying so, while the screen and the server are both at 2.
  a.hold();
  store.undo();
  store.redo();
  a.refuseWith(new Error('no'));
  a.answer();
  await ca.idle();
  await tick();
  assert.equal(store.get('a1')!.n, 2, 'the rollback left the value the server took');
  store.undo();
  await ca.idle();
  await tick();
  assert.equal(store.get('a1')!.n, 2, 'the refused undo put back what was on the screen, not the 1 the step remembered');
});

test('a transaction handed to subscribers does not change when a source rolls its part back', async () => {
  const { a, b, store, ca, cb } = two();
  await Promise.all([ca.ready, cb.ready]);
  const kept: Transaction<Row>[] = [];
  store.subscribe((tx) => void (tx.origin === 'user' && kept.push(tx)));
  b.refuseWith(new Error('no'));
  store.transact((d) => {
    d.update('a1', { n: 5 });
    d.update('b1', { n: 5 });
  });
  const copy = structuredClone(kept[0]) as Transaction<Row>;
  await Promise.all([ca.idle(), cb.idle()]);
  await tick();
  assert.equal(store.get('b1')!.n, 1, 'the refusing half is back');
  assert.deepEqual(kept[0], copy, 'the transaction a subscriber kept is the one it was given');
  assert.equal(store.canUndo, true, 'and history still has the half that stands');
});
