import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { connect, createStore, historyKey, recordChanges, ReentrantTransactError, type Store, type Transaction } from '@flowact/data';
import type { Instant } from '@flowact/recurrence';

interface Row {
  readonly id: number;
  readonly v: number;
}

const make = (n: number, historyLimit?: number): Store<Row> =>
  createStore<Row>({ getId: (r) => r.id, records: Array.from({ length: n }, (_, id) => ({ id, v: 0 })), ...(historyLimit !== undefined && { historyLimit }) });

const state = (s: Store<Row>): unknown => s.ids().map((id) => s.get(id));

test('a transaction notifies each subscriber once and bumps the version once', () => {
  const s = make(3);
  const seen: Transaction<Row>[] = [];
  s.subscribe((tx) => seen.push(tx));
  s.transact((d) => {
    d.update(0, { v: 1 });
    d.update(1, { v: 2 });
    d.add({ id: 9, v: 9 });
  });
  assert.equal(seen.length, 1);
  assert.equal(s.version, 1);
  assert.equal(seen[0]!.changes.length, 3);
});

test('changes coalesce per record; a net no-op commits nothing', () => {
  const s = make(2);
  const tx = s.transact((d) => {
    d.add({ id: 5, v: 1 });
    d.update(5, { v: 2 });
    d.update(0, { v: 3 });
    d.remove(0);
  });
  assert.deepEqual(tx!.changes, [
    { id: 5, after: { id: 5, v: 2 }, index: 1 },
    { id: 0, before: { id: 0, v: 0 }, index: 0 },
  ]);
  const ids = s.ids();
  assert.equal(s.transact((d) => {
    d.add({ id: 7, v: 0 });
    d.remove(7);
  }), null);
  assert.equal(s.version, 1);
  assert.equal(s.ids(), ids, 'ids() keeps its identity when nothing changed');
});

test('a throw inside the write leaves the store untouched', () => {
  const s = make(3);
  const before = state(s);
  assert.throws(() => s.transact((d) => {
    d.update(0, { v: 5 });
    d.remove(1);
    d.update(42, { v: 1 });
  }), /unknown id 42/);
  assert.deepEqual(state(s), before);
  assert.equal(s.version, 0);
  assert.throws(() => s.transact((d) => d.add({ id: 1, v: 0 })), /duplicate id 1/);
  assert.throws(() => s.transact((d) => d.update(1, { id: 2 })), /may not change id/);
});

test('undo puts a removed record back at its old index; redo removes it again', () => {
  const s = make(5);
  s.transact((d) => {
    d.remove(1);
    d.remove(3);
  });
  assert.deepEqual(s.ids(), [0, 2, 4]);
  s.undo();
  assert.deepEqual(s.ids(), [0, 1, 2, 3, 4]);
  s.redo();
  assert.deepEqual(s.ids(), [0, 2, 4]);
});

test('undo and redo of an insert at an index restore the same order', () => {
  const s = make(3);
  s.transact((d) => d.add({ id: 9, v: 0 }, 1));
  assert.deepEqual(s.ids(), [0, 9, 1, 2]);
  s.undo();
  assert.deepEqual(s.ids(), [0, 1, 2]);
  s.redo();
  assert.deepEqual(s.ids(), [0, 9, 1, 2]);
});

test('property: random transactions, moves included, undo back to the start and redo to the end', () => {
  let seed = 11;
  const rand = (n: number): number => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  for (let round = 0; round < 30; round++) {
    const s = make(8, 1000);
    const start = state(s);
    let next = 100;
    const steps = 1 + rand(15);
    for (let i = 0; i < steps; i++) {
      s.transact((d) => {
        for (let k = 0; k < 1 + rand(4); k++) {
          const ids = s.ids().filter((id) => d.get(id) !== undefined);
          const op = rand(4);
          if (op === 0 || ids.length === 0) d.add({ id: next++, v: rand(9) }, rand(ids.length + 2));
          else if (op === 1) d.update(ids[rand(ids.length)]!, { v: rand(9) });
          else if (op === 2) d.remove(ids[rand(ids.length)]!);
          else {
            const id = ids[rand(ids.length)] as number;
            d.remove(id);
            d.add({ id, v: rand(9) }, rand(ids.length + 1));
          }
        }
      });
    }
    const end = state(s);
    while (s.undo());
    assert.deepEqual(state(s), start, `round ${round} undo`);
    while (s.redo());
    assert.deepEqual(state(s), end, `round ${round} redo`);
  }
});

test('load transactions skip history; a new user transaction clears redo; history is capped', () => {
  const s = make(1, 2);
  s.transact((d) => d.add({ id: 1, v: 0 }), { origin: 'load' });
  assert.equal(s.canUndo, false);
  s.transact((d) => d.update(0, { v: 1 }));
  s.undo();
  assert.equal(s.canRedo, true);
  s.transact((d) => d.update(0, { v: 2 }));
  assert.equal(s.canRedo, false);
  s.transact((d) => d.update(0, { v: 3 }));
  s.transact((d) => d.update(0, { v: 4 }));
  assert.ok(s.undo() && s.undo());
  assert.equal(s.undo(), null);
  assert.equal(s.get(0)!.v, 2);
});

test('undo and redo notify with their own origin', () => {
  const s = make(1);
  const origins: string[] = [];
  s.subscribe((tx) => origins.push(tx.origin));
  s.transact((d) => d.update(0, { v: 1 }));
  s.undo();
  s.redo();
  assert.deepEqual(origins, ['user', 'undo', 'redo']);
});

test('meta rides on the transaction and on its undo and redo; one with meta alone commits and takes an undo step', () => {
  const s = make(1);
  const meta = { from: 'before', to: 'after' };
  const seen: Transaction<Row>[] = [];
  s.subscribe((tx) => seen.push(tx));
  assert.equal(s.transact(() => {}), null, 'nothing changed and no meta: no transaction, as before');
  const tx = s.transact(() => {}, { meta })!;
  assert.deepEqual([tx.changes, tx.meta, s.version], [[], meta, 1], 'meta alone commits an empty transaction');
  const undone = s.undo()!;
  assert.deepEqual([undone.origin, undone.meta, s.canUndo], ['undo', meta, false]);
  const redone = s.redo()!;
  assert.deepEqual([redone.origin, redone.meta, s.canUndo], ['redo', meta, true]);
  s.transact((d) => d.update(0, { v: 1 }), { meta });
  assert.equal(s.undo()!.meta, meta, 'an edit with meta carries the same object to its undo');
  assert.equal(seen.every((t) => t.meta === meta), true, 'every transaction here carries it');
});

test('a transaction given no meta has none', () => {
  const s = make(1);
  const tx = s.transact((d) => d.update(0, { v: 1 }))!;
  assert.deepEqual([Object.hasOwn(tx, 'meta'), tx.meta], [false, undefined]);
  assert.equal(s.undo()!.meta, undefined);
});

test('a load that empties an edit keeps its undo step while the edit carries meta', () => {
  const s = make(1);
  s.transact((d) => d.update(0, { v: 1 }), { meta: 'calendar' });
  s.transact((d) => d.remove(0), { origin: 'load' });
  assert.equal(s.canUndo, true);
  assert.deepEqual([s.undo()!.meta, s.get(0)], ['calendar', undefined], 'undo gives the calendar back, not the record the server removed');
});

test('beforeCommit: derived writes join the edit in one transaction and one undo step', () => {
  const s = make(3);
  const seen: { changes: number[]; origin: string }[] = [];
  const stop = s.beforeCommit((d, changes, origin) => {
    seen.push({ changes: changes.map((c) => c.id as number), origin });
    const edited = changes.find((c) => c.id === 0);
    if (edited?.after) d.update(1, { v: edited.after.v * 10 });
  });
  const txs: Transaction<Row>[] = [];
  s.subscribe((tx) => txs.push(tx));
  s.transact((d) => d.update(0, { v: 2 }));
  assert.deepEqual(state(s), [{ id: 0, v: 2 }, { id: 1, v: 20 }, { id: 2, v: 0 }]);
  assert.equal(txs.length, 1, 'subscribers see one transaction');
  assert.deepEqual(txs[0]!.changes.map((c) => c.id), [0, 1]);
  assert.equal(s.version, 1);
  s.undo();
  assert.deepEqual(state(s), [{ id: 0, v: 0 }, { id: 1, v: 0 }, { id: 2, v: 0 }], 'one undo reverts the edit and what it derived');
  s.redo();
  assert.deepEqual(state(s), [{ id: 0, v: 2 }, { id: 1, v: 20 }, { id: 2, v: 0 }]);
  assert.equal(seen.length, 1, 'undo and redo do not run the hook');
  s.transact((d) => d.update(2, { v: 1 }), { origin: 'load' });
  assert.deepEqual(seen.at(-1), { changes: [2], origin: 'load' });
  assert.equal(s.transact(() => {}), null);
  assert.equal(seen.length, 2, 'a transaction that changed nothing does not run the hook');
  stop();
  s.transact((d) => d.update(0, { v: 3 }));
  assert.equal(s.get(1)!.v, 20, 'a removed hook no longer runs');
});

test('beforeCommit: a throw from the hook aborts the transaction', () => {
  const s = make(3);
  s.transact((d) => d.update(2, { v: 1 }));
  s.beforeCommit((d, changes) => {
    d.update(1, { v: 99 });
    if (changes.some((c) => c.after?.v === 7)) throw new Error('refused');
  });
  const before = state(s);
  let notified = 0;
  s.subscribe(() => notified++);
  assert.throws(() => s.transact((d) => {
    d.update(0, { v: 7 });
    d.remove(2);
  }), /refused/);
  assert.deepEqual(state(s), before);
  assert.equal(s.version, 1);
  assert.equal(notified, 0);
  s.undo();
  assert.deepEqual(state(s), [{ id: 0, v: 0 }, { id: 1, v: 0 }, { id: 2, v: 0 }], 'history still ends at the last committed edit');
});

test('a throwing subscriber: the commit keeps its undo step, every subscriber runs, and the error reaches onListenerError', () => {
  const errors: unknown[] = [];
  const s = createStore<Row>({ getId: (r) => r.id, records: [{ id: 0, v: 0 }], onListenerError: (error) => errors.push(error) });
  const boom = new Error('boom');
  const seen: string[] = [];
  s.subscribe(() => {
    seen.push('first');
    throw boom;
  });
  s.subscribe((tx) => seen.push(`second ${tx.origin}`));
  const tx = s.transact((d) => d.update(0, { v: 1 }));
  assert.ok(tx, 'transact returns the committed transaction');
  assert.equal(s.get(0)!.v, 1);
  assert.equal(s.canUndo, true);
  assert.deepEqual(seen, ['first', 'second user']);
  assert.deepEqual(errors, [boom]);
  s.undo();
  assert.equal(s.get(0)!.v, 0);
  assert.equal(s.canRedo, true, 'undo records its redo step before notifying');
  assert.deepEqual(seen.slice(2), ['first', 'second undo']);
  assert.equal(errors.length, 2);
});

test('without onListenerError a subscriber error is rethrown outside transact, as an unhandled rejection', () => {
  const script = `
    import { createStore } from '@flowact/data';
    const s = createStore({ getId: (r) => r.id, records: [{ id: 0, v: 0 }] });
    s.subscribe(() => { throw new Error('boom'); });
    const tx = s.transact((d) => d.update(0, { v: 1 }));
    console.log(JSON.stringify({ committed: tx !== null, canUndo: s.canUndo }));
  `;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: new URL('..', import.meta.url), encoding: 'utf8', timeout: 60_000, killSignal: 'SIGKILL' });
  assert.deepEqual(JSON.parse(run.stdout), { committed: true, canUndo: true });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /Error: boom/);
});

test('transact, undo or redo from inside a write or a beforeCommit hook throws ReentrantTransactError and changes nothing', () => {
  const nested: [string, (s: Store<Row>) => unknown][] = [
    ['transact', (s) => s.transact((d) => d.add({ id: 9, v: 9 }))],
    ['undo', (s) => s.undo()],
    ['redo', (s) => s.redo()],
  ];
  for (const [name, call] of nested) {
    for (const where of ['write', 'hook'] as const) {
      const s = make(3);
      s.transact((d) => d.update(0, { v: 1 }));
      s.transact((d) => d.update(1, { v: 1 }));
      s.undo();
      const before = state(s);
      const version = s.version;
      if (where === 'hook') s.beforeCommit(() => void call(s));
      assert.throws(
        () => s.transact((d) => {
          d.add({ id: 9, v: 0 });
          if (where === 'write') call(s);
        }),
        (e: unknown) => e instanceof ReentrantTransactError && e.code === 'reentrant',
        `${name} inside a ${where}`,
      );
      assert.deepEqual(state(s), before, `${name} inside a ${where} leaves the store as it was`);
      assert.equal(new Set(s.ids()).size, s.ids().length, 'no duplicate ids');
      assert.equal(s.version, version);
    }
  }
});

test('a subscriber may transact: the store is committed when it runs', () => {
  const s = make(2);
  s.subscribe((tx) => {
    if (tx.changes.some((c) => c.id === 0)) s.transact((d) => d.update(1, { v: 5 }));
  });
  s.transact((d) => d.update(0, { v: 1 }));
  assert.deepEqual(state(s), [{ id: 0, v: 1 }, { id: 1, v: 5 }]);
});

test('remove then add of an existing id in one transaction moves it to the requested index; undo and redo restore both orders', () => {
  const s = make(4);
  const tx = s.transact((d) => {
    d.remove(3);
    d.add({ id: 3, v: 7 }, 1);
  });
  assert.deepEqual(s.ids(), [0, 3, 1, 2]);
  assert.deepEqual(tx!.changes, [{ id: 3, before: { id: 3, v: 0 }, after: { id: 3, v: 7 }, index: 1, from: 3 }]);
  s.undo();
  assert.deepEqual(state(s), [{ id: 0, v: 0 }, { id: 1, v: 0 }, { id: 2, v: 0 }, { id: 3, v: 0 }]);
  s.redo();
  assert.deepEqual(s.ids(), [0, 3, 1, 2]);
  const zero = s.get(0)!;
  s.transact((d) => {
    d.remove(0);
    d.add(zero);
  });
  assert.deepEqual(s.ids(), [3, 1, 2, 0], 'a re-add without an index appends, as for a new id');
  const same = s.get(2)!;
  assert.equal(s.transact((d) => {
    d.remove(2);
    d.add(same, 2);
  }), null, 'the same record at the same index is no change');
});

test('property: single-record writes, re-adds included, match an array model; undo and redo walk the history', () => {
  let seed = 3;
  const rand = (n: number): number => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  for (let round = 0; round < 40; round++) {
    const s = make(6, 1000);
    let model: Row[] = s.ids().map((id) => s.get(id)!);
    const history: Row[][] = [model];
    let next = 100;
    for (let step = 0; step < 25; step++) {
      const op = rand(4);
      const at = rand(model.length + 2);
      const pick = model.length ? model[rand(model.length)]! : undefined;
      if (op === 0 || !pick) {
        const r = { id: next++, v: rand(9) };
        s.transact((d) => d.add(r, at));
        model = [...model.slice(0, at), r, ...model.slice(at)];
      } else if (op === 1) {
        s.transact((d) => d.remove(pick.id));
        model = model.filter((r) => r.id !== pick.id);
      } else {
        const r = { id: pick.id, v: rand(9) };
        s.transact((d) => {
          d.remove(pick.id);
          if (op === 2) d.add(r, at);
          else d.add(r);
        });
        const rest = model.filter((x) => x.id !== pick.id);
        const to = op === 2 ? Math.min(at, rest.length) : rest.length;
        model = [...rest.slice(0, to), r, ...rest.slice(to)];
      }
      assert.deepEqual(state(s), model, `round ${round} step ${step}`);
      if (s.version > history.length - 1) history.push(model);
    }
    for (let i = history.length - 2; i >= 0; i--) {
      s.undo();
      assert.deepEqual(state(s), history[i], `round ${round} undo to ${i}`);
    }
    while (s.redo());
    assert.deepEqual(state(s), history.at(-1), `round ${round} redo`);
  }
});

test('historyKey: Ctrl or Cmd with Z undoes, with Shift+Z or Y redoes; other keys and Alt are not history keys', () => {
  const key = (key: string, mods: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean }) =>
    historyKey({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });
  assert.equal(key('z', { ctrlKey: true }), 'undo');
  assert.equal(key('z', { metaKey: true }), 'undo');
  assert.equal(key('Z', { ctrlKey: true, shiftKey: true }), 'redo');
  assert.equal(key('Z', { metaKey: true, shiftKey: true }), 'redo');
  assert.equal(key('y', { ctrlKey: true }), 'redo');
  assert.equal(key('z', {}), null);
  assert.equal(key('z', { ctrlKey: true, altKey: true }), null);
  assert.equal(key('x', { ctrlKey: true }), null);
});

interface Task {
  readonly id: number;
  readonly name: string;
  readonly done?: boolean;
  readonly note?: string;
}

function recorded() {
  const s = createStore<Task>({ getId: (t) => t.id, records: [{ id: 1, name: 'a' }, { id: 2, name: 'b', done: false }] });
  let t = 1000;
  const rec = recordChanges(s, { fields: { name: (r) => r.name, done: (r) => r.done }, now: () => t as Instant });
  return { s, rec, clock: (at: number) => (t = at) };
}

test('recordChanges: one transaction appends a change per changed recorded field, all at one instant', () => {
  const { s, rec, clock } = recorded();
  assert.equal(rec.since, 1000);
  clock(2000);
  s.transact((d) => {
    d.update(1, { name: 'a2', done: true });
    d.update(2, { note: 'x' });
    d.add({ id: 3, name: 'c' });
  });
  assert.deepEqual(rec.changes, [
    { id: 1, field: 'name', at: 2000, before: 'a', after: 'a2' },
    { id: 1, field: 'done', at: 2000, before: null, after: true },
    { id: 3, field: 'name', at: 2000, after: 'c' },
    { id: 3, field: 'done', at: 2000, after: null },
  ]);
});

test('recordChanges: a change to an unrecorded field adds nothing and notifies nobody', () => {
  const { s, rec } = recorded();
  let calls = 0;
  rec.subscribe(() => calls++);
  const before = rec.changes;
  s.transact((d) => d.update(2, { note: 'x' }));
  assert.equal(rec.changes, before);
  assert.equal(calls, 0);
});

test('recordChanges: undo and redo append the reverse changes and keep the earlier ones; at never goes back', () => {
  const { s, rec, clock } = recorded();
  clock(2000);
  s.transact((d) => {
    d.update(1, { name: 'z' });
    d.remove(2);
  });
  const edit = [
    { id: 1, field: 'name', at: 2000, before: 'a', after: 'z' },
    { id: 2, field: 'name', at: 2000, before: 'b', after: undefined },
    { id: 2, field: 'done', at: 2000, before: false, after: undefined },
  ];
  assert.deepEqual(rec.changes, edit);
  clock(3000);
  s.undo();
  const undo = [
    { id: 1, field: 'name', at: 3000, before: 'z', after: 'a' },
    { id: 2, field: 'name', at: 3000, after: 'b' },
    { id: 2, field: 'done', at: 3000, after: false },
  ];
  assert.deepEqual(rec.changes, [...edit, ...undo]);
  clock(500);
  s.redo();
  assert.deepEqual(rec.changes, [...edit, ...undo, ...edit.map((c) => ({ ...c, at: 3000 }))]);
});

test('recordChanges: a rejected save appends its rollback as reverse changes', async () => {
  const { s, rec, clock } = recorded();
  const c = connect(s, { save: () => Promise.reject(new Error('409')) }, { getId: (t) => t.id, onReject: () => {} });
  clock(2000);
  s.transact((d) => d.update(1, { name: 'z' }));
  clock(3000);
  await c.idle();
  assert.equal(s.get(1)?.name, 'a');
  assert.deepEqual(rec.changes, [
    { id: 1, field: 'name', at: 2000, before: 'a', after: 'z' },
    { id: 1, field: 'name', at: 3000, before: 'z', after: 'a' },
  ]);
});

test('recordChanges: a load records replaced records only; dispose stops recording and keeps the list', () => {
  const { s, rec } = recorded();
  const seen: unknown[] = [];
  rec.subscribe((added) => seen.push(added));
  s.transact((d) => {
    d.add({ id: 9, name: 'n' });
    d.remove(2);
    d.update(1, { name: 'server' });
  }, { origin: 'load' });
  const list = rec.changes;
  assert.deepEqual(list, [{ id: 1, field: 'name', at: 1000, before: 'a', after: 'server' }]);
  assert.deepEqual(seen, [list]);
  rec.dispose();
  s.transact((d) => d.update(1, { name: 'later' }));
  assert.equal(rec.changes, list);
  assert.equal(seen.length, 1);
});

test('undo leaves out a change for a record the store no longer has, and one that would write the value already there', () => {
  const s = make(1);
  s.transact((d) => d.update(0, { v: 1 }));
  s.transact((d) => d.update(0, { v: 2 }));
  // A load removes the record. Only the newest step that names it is rebased, so the older one still says it set v to 1.
  s.transact((d) => d.remove(0), { origin: 'load' });
  assert.equal(s.undo(), null, 'nothing is left of that step to take back');
  assert.deepEqual(state(s), [], 'and the record the load removed stays gone');
  const t = make(1);
  t.transact((d) => d.update(0, { v: 1 }));
  const same = t.get(0) as Row;
  t.transact((d) => d.update(0, () => same), { origin: 'load' });
  assert.equal(t.undo()?.changes.length, 1, 'a load that writes the same value leaves the step to undo');
  assert.deepEqual(state(t), [{ id: 0, v: 0 }]);
});

test('forget takes only the named records out of a step, and the step goes when nothing is left', () => {
  const s = make(3);
  const tx = s.transact((d) => {
    d.update(0, { v: 1 });
    d.update(1, { v: 1 });
  }) as Transaction<Row>;
  s.forget(tx, [0]);
  assert.deepEqual(tx.changes.map((c) => c.id), [0, 1], 'the committed transaction is left as it was');
  assert.equal(s.canUndo, true, 'and the step keeps the rest');
  s.forget(tx, [1]);
  assert.equal(s.canUndo, false, 'a step with nothing left goes');
  const u = make(2);
  const half = u.transact((d) => {
    d.update(0, { v: 1 });
    d.update(1, { v: 1 });
  }) as Transaction<Row>;
  u.forget(half, [0]);
  u.undo();
  assert.deepEqual(state(u), [{ id: 0, v: 1 }, { id: 1, v: 0 }], 'undo takes back only what is left of the step');
});

test('a transaction handed to subscribers does not change when a load rebases history', () => {
  const s = make(2);
  const kept: Transaction<Row>[] = [];
  s.subscribe((tx) => void (tx.origin === 'user' && kept.push(tx)));
  s.transact((d) => {
    d.update(0, { v: 1 });
    d.update(1, { v: 1 });
  });
  const copy = structuredClone(kept[0]) as Transaction<Row>;
  s.transact((d) => d.remove(1), { origin: 'load' });
  assert.deepEqual(kept[0], copy, 'the transaction a subscriber kept is the one it was given');
  s.undo();
  assert.deepEqual(state(s), [{ id: 0, v: 0 }], 'while history itself took the removed record out of the step');
});
