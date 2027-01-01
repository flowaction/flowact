/**
 * Record store shared by every component. Records are the user's own objects, keyed by
 * `getId`. All writes go through `transact`, which applies atomically, notifies each
 * subscriber once, and records one undo step.
 */

export type Id = string | number;

/**
 * One record's net change in a transaction. `before` is absent for an add, `after` for a remove. A remove and an add
 * of the same id in one transaction is a move: both are present, and so is `from`.
 */
export interface Change<R> {
  readonly id: Id;
  readonly before?: R;
  readonly after?: R;
  /** Position in `ids()` before a remove, or after an add or a move. */
  readonly index?: number;
  /** Position in `ids()` before a move. */
  readonly from?: number;
}

export type Origin = 'user' | 'undo' | 'redo' | 'load';

export interface Transaction<R> {
  readonly changes: readonly Change<R>[];
  readonly origin: Origin;
  /** What `TransactOptions.meta` carried, on the undo and redo of this transaction too. Absent without one. */
  readonly meta?: unknown;
}

export interface Draft<R> {
  get(id: Id): R | undefined;
  /**
   * Appends, or inserts at `index` in `ids()` order. Throws on a duplicate id. Adding an id removed earlier in the same
   * transaction moves that record to `index`, or to the end without one. Returns the record's id.
   */
  add(record: R, index?: number): Id;
  /** Throws on an unknown id. The patch must not change the id. */
  update(id: Id, patch: Partial<R> | ((record: R) => R)): void;
  /** Throws on an unknown id. */
  remove(id: Id): void;
}

export interface TransactOptions {
  /** `load` transactions skip undo history. Default `user`. */
  readonly origin?: 'user' | 'load';
  /**
   * Rides along on the transaction and on its undo and redo, for what the edit did outside the records, such as the
   * work calendar `setCalendars` wrote. A transaction with one commits even when it changed no record, so a change
   * that is only `meta` takes an undo step of its own; `connect` leaves such a transaction unsaved.
   */
  readonly meta?: unknown;
}

export interface Store<R> {
  get(id: Id): R | undefined;
  has(id: Id): boolean;
  /** Ids in insertion order. A new array after each committed transaction, the same one otherwise. */
  ids(): readonly Id[];
  readonly size: number;
  /** Increments once per committed transaction. */
  readonly version: number;
  /** Returns the committed transaction, or null when it changed nothing and carried no `meta`. Throws `ReentrantTransactError` when called from a write or hook. */
  transact(write: (draft: Draft<R>) => void, options?: TransactOptions): Transaction<R> | null;
  /**
   * Listeners run after the transaction is applied and in history. A throw does not stop later listeners or undo the
   * commit; it goes to `StoreOptions.onListenerError`.
   */
  subscribe(listener: (tx: Transaction<R>) => void): () => void;
  /**
   * Runs inside every `transact` that changed something, after `write` and before anything applies, with the net
   * changes so far. Writes through `draft` join the same transaction and undo step, for values derived from the
   * edit. A throw aborts the transaction and leaves the store unchanged. Undo and redo replay committed changes
   * and skip it. Returns a function that removes the hook.
   */
  beforeCommit(hook: (draft: Draft<R>, changes: readonly Change<R>[], origin: 'user' | 'load') => void): () => void;
  /**
   * Replays the newest step backwards. A change the step still carries for a record that is no longer there to take
   * it, or one that would write the value the record already has, is left out, so undo never brings back a record
   * the server removed and never asks a source to save what it did not change. Returns null when nothing was left.
   */
  undo(): Transaction<R> | null;
  redo(): Transaction<R> | null;
  /**
   * Drops a committed transaction from undo and redo history, for a save the server rejected. With `ids`, drops only
   * the changes for those records and keeps the rest, for a source that rolled back its own part of a transaction it
   * shared with another source; the step goes when nothing is left in it. History keeps what a step still has to
   * take back apart from `tx`, so a transaction handed to subscribers never changes and a step a load has rebased
   * is still found by the transaction it was committed as.
   */
  forget(tx: Transaction<R>, ids?: Iterable<Id>): void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/** The keyboard event fields `historyKey` reads. */
export interface HistoryKeyEvent {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

/** The shortcut components share: Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z and Ctrl/Cmd+Y redo. Null for any other key or with Alt held. */
export function historyKey(e: HistoryKeyEvent): 'undo' | 'redo' | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const k = e.key.toLowerCase();
  return k === 'y' || (k === 'z' && e.shiftKey) ? 'redo' : k === 'z' ? 'undo' : null;
}

/** Thrown by `transact`, `undo` or `redo` called from inside a `transact` write or a `beforeCommit` hook. */
export class ReentrantTransactError extends Error {
  readonly code = 'reentrant';
  constructor(call: 'transact' | 'undo' | 'redo') {
    super(`${call} called inside a transact write or a beforeCommit hook; write through the draft instead`);
    this.name = 'ReentrantTransactError';
  }
}

export interface StoreOptions<R> {
  readonly getId: (record: R) => Id;
  readonly records?: Iterable<R>;
  /** Undo steps kept. Default 100. */
  readonly historyLimit?: number;
  /**
   * Receives each error a subscriber throws. `transact`, `undo` and `redo` never throw for a subscriber, because the
   * transaction has already committed. Default: an unhandled promise rejection with the error, so it surfaces like
   * an uncaught error without interrupting the commit.
   */
  readonly onListenerError?: (error: unknown, tx: Transaction<R>) => void;
}

/**
 * One step of history. `tx` is the transaction as it was committed and handed to subscribers, which never changes;
 * `changes` is what the step still has to take back, which a load or a rolled-back save can shrink. `forget` and
 * `undo` work on `changes`, and `tx` stays the object the connection queued, so it is still found here.
 */
interface Step<R> {
  readonly tx: Transaction<R>;
  changes: readonly Change<R>[];
}

interface Pending<R> {
  before: R | undefined;
  after: R | undefined;
  /** Index before the transaction for a record that existed, else undefined. */
  from: number | undefined;
  /** Requested insert index for a record added in this transaction. */
  at: number | undefined;
  /** Removed and added again in this transaction: a move. */
  moved: boolean;
}

export function createStore<R>(options: StoreOptions<R>): Store<R> {
  const { getId } = options;
  const historyLimit = options.historyLimit ?? 100;
  const onListenerError = options.onListenerError ?? ((error: unknown) => void Promise.reject(error));
  const byId = new Map<Id, R>();
  let order: Id[] = [];
  for (const r of options.records ?? []) {
    const id = getId(r);
    if (byId.has(id)) throw new Error(`duplicate id ${String(id)}`);
    byId.set(id, r);
    order.push(id);
  }
  let version = 0;
  const listeners = new Set<(tx: Transaction<R>) => void>();
  const hooks = new Set<(draft: Draft<R>, changes: readonly Change<R>[], origin: 'user' | 'load') => void>();
  const undoStack: Step<R>[] = [];
  /** A write or hook is running against a draft built from the current state, so nothing else may apply. */
  let drafting = false;
  const redoStack: Step<R>[] = [];

  /** Applies changes to byId and order without notifying. Used for commits, rollback, undo, and redo. */
  function apply(changes: readonly Change<R>[]): void {
    const removed = new Set<Id>();
    const added: { id: Id; index: number | undefined }[] = [];
    for (const c of changes) {
      if (c.after === undefined) {
        byId.delete(c.id);
        removed.add(c.id);
      } else {
        if (c.before === undefined || c.from !== undefined) added.push({ id: c.id, index: c.index });
        if (c.from !== undefined) removed.add(c.id);
        byId.set(c.id, c.after);
      }
    }
    if (removed.size === 0 && added.length === 0) return;
    // Limit: O(n) order rebuild per transaction with adds or removes; an order tree if large-list churn shows up in profiles.
    const next = removed.size ? order.filter((id) => !removed.has(id)) : order.slice();
    // Ascending index order, appends last: removed records come back to their old positions.
    added.sort((x, y) => (x.index ?? Infinity) - (y.index ?? Infinity));
    for (const { id, index } of added) {
      if (index === undefined || index >= next.length) next.push(id);
      else next.splice(Math.max(0, index), 0, id);
    }
    order = next;
  }

  function commit(changes: Change<R>[], origin: Origin, meta: unknown): Transaction<R> | null {
    if (changes.length === 0 && meta === undefined) return null;
    version++;
    return { changes, origin, ...(meta !== undefined && { meta }) };
  }

  function notify(tx: Transaction<R>): void {
    for (const l of [...listeners]) {
      try {
        l(tx);
      } catch (error) {
        onListenerError(error, tx);
      }
    }
  }

  /**
   * The changes that take a step back. A step can outlive what it says it did: a source that rolled back its own
   * part of it took those changes out, and an older step that a newer one shadowed was never rebased. A record
   * that is not in the state the step left it in is left out, and so is a change that would write the value
   * already there. `before` is read from the store, not from the step, so a rollback of this transaction puts back
   * what was there.
   */
  function invert(step: readonly Change<R>[]): Change<R>[] {
    const out: Change<R>[] = [];
    for (const c of step) {
      const live = byId.get(c.id);
      if ((live !== undefined) !== (c.after !== undefined)) continue;
      if (c.before === live && c.from === undefined) continue;
      out.push({
        id: c.id,
        ...(live !== undefined && { before: live }),
        ...(c.before !== undefined && { after: c.before }),
        ...(c.from !== undefined ? { index: c.from, from: c.index as number } : c.index !== undefined && { index: c.index }),
      });
    }
    return out;
  }

  function transact(write: (draft: Draft<R>) => void, opts: TransactOptions = {}): Transaction<R> | null {
    if (drafting) throw new ReentrantTransactError('transact');
    const pending = new Map<Id, Pending<R>>();
    const indexOf = new Map<Id, number>();
    const index = (id: Id): number => {
      if (indexOf.size === 0) order.forEach((x, i) => indexOf.set(x, i));
      return indexOf.get(id) ?? -1;
    };
    const current = (id: Id): R | undefined => (pending.has(id) ? pending.get(id)!.after : byId.get(id));
    const touch = (id: Id): Pending<R> => {
      let p = pending.get(id);
      if (!p) {
        const before = byId.get(id);
        p = { before, after: before, from: before === undefined ? undefined : index(id), at: undefined, moved: false };
        pending.set(id, p);
      }
      return p;
    };
    const draft: Draft<R> = {
      get: current,
      add(record, at) {
        const id = getId(record);
        if (current(id) !== undefined) throw new Error(`duplicate id ${String(id)}`);
        const p = touch(id);
        p.after = record;
        p.at = at;
        p.moved = p.before !== undefined;
        return id;
      },
      update(id, patch) {
        const old = current(id);
        if (old === undefined) throw new Error(`unknown id ${String(id)}`);
        const next = typeof patch === 'function' ? patch(old) : { ...old, ...patch };
        if (getId(next) !== id) throw new Error(`update may not change id ${String(id)}`);
        touch(id).after = next;
      },
      remove(id) {
        if (current(id) === undefined) throw new Error(`unknown id ${String(id)}`);
        touch(id).after = undefined;
      },
    };
    const collect = (): Change<R>[] => {
      const out: Change<R>[] = [];
      for (const [id, p] of pending) {
        if (p.before === undefined) {
          if (p.after !== undefined) out.push({ id, after: p.after, ...(p.at !== undefined && { index: p.at }) });
        } else if (p.after === undefined) out.push({ id, before: p.before, index: p.from as number });
        else if (p.moved) out.push({ id, before: p.before, after: p.after, from: p.from as number, ...(p.at !== undefined && { index: p.at }) });
        else if (p.before !== p.after) out.push({ id, before: p.before, after: p.after });
      }
      return out;
    };
    const origin = opts.origin ?? 'user';
    // A throw from the write or a hook leaves the store untouched: nothing was applied yet.
    drafting = true;
    let changes: Change<R>[];
    try {
      write(draft);
      changes = collect();
      if (changes.length > 0 && hooks.size > 0) {
        for (const hook of [...hooks]) hook(draft, collect(), origin);
        changes = collect();
      }
    } finally {
      drafting = false;
    }
    const prev = order;
    apply(changes);
    // Moves of the same records back to the same places change nothing.
    if (changes.every((c) => c.from !== undefined && c.before === c.after) && order.every((id, i) => id === prev[i])) {
      order = prev;
      changes = [];
    }
    // Record where adds and moves landed so undo and redo restore the same order.
    if (changes.some((c) => c.before === undefined || c.from !== undefined)) {
      const at = new Map(order.map((x, i) => [x, i]));
      for (let i = 0; i < changes.length; i++) {
        const c = changes[i] as Change<R>;
        if (c.before === undefined || c.from !== undefined) changes[i] = { ...c, index: at.get(c.id) as number };
      }
    }
    const tx = commit(changes, origin, opts.meta);
    if (tx && origin === 'user') {
      undoStack.push({ tx, changes: tx.changes });
      if (undoStack.length > historyLimit) undoStack.shift();
      redoStack.length = 0;
    }
    if (tx && origin === 'load') rebase(tx);
    if (tx) notify(tx);
    return tx;
  }

  /**
   * A load (server result or push) moved records under the history. The newest undo step that touched each record
   * now ends at the loaded value, so undo goes from what is on screen back to the user's `before`. A record the
   * load removed leaves the step, so undo never resurrects it, and a step with nothing left to take back goes.
   * Redo steps built on old values are dropped. This writes the step's own `changes`, never the transaction the
   * subscribers were given.
   */
  function rebase(load: Transaction<R>): void {
    const touched = new Map(load.changes.map((c) => [c.id, c] as const));
    const seen = new Set<Id>();
    for (let i = undoStack.length - 1; i >= 0; i--) {
      const step = undoStack[i] as Step<R>;
      if (!step.changes.some((c) => touched.has(c.id) && !seen.has(c.id))) continue;
      const changes = step.changes
        .map((c): Change<R> => {
          const l = touched.get(c.id);
          if (!l || seen.has(c.id)) return c;
          seen.add(c.id);
          if (l.after === undefined) return { id: c.id };
          return { ...c, after: l.after };
        })
        .filter((c) => c.before !== undefined || c.after !== undefined);
      if (changes.length || step.tx.meta !== undefined) step.changes = changes;
      else undoStack.splice(i, 1);
    }
    for (let i = redoStack.length - 1; i >= 0; i--) if ((redoStack[i] as Step<R>).changes.some((c) => touched.has(c.id))) redoStack.splice(i, 1);
  }

  function replay(from: Step<R>[], to: Step<R>[], origin: 'undo' | 'redo'): Transaction<R> | null {
    if (drafting) throw new ReentrantTransactError(origin);
    const last = from.pop();
    if (!last) return null;
    const changes = invert(last.changes);
    apply(changes);
    const tx = commit(changes, origin, last.tx.meta);
    if (tx) {
      to.push({ tx, changes: tx.changes });
      notify(tx);
    }
    return tx;
  }

  return {
    get: (id) => byId.get(id),
    has: (id) => byId.has(id),
    ids: () => order,
    get size() {
      return byId.size;
    },
    get version() {
      return version;
    },
    transact,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    beforeCommit(hook) {
      hooks.add(hook);
      return () => hooks.delete(hook);
    },
    undo: () => replay(undoStack, redoStack, 'undo'),
    forget(tx, ids) {
      const mine = ids && new Set(ids);
      for (const stack of [undoStack, redoStack]) {
        const i = stack.findIndex((s) => s.tx === tx);
        if (i < 0) continue;
        const step = stack[i] as Step<R>;
        const left = mine ? step.changes.filter((c) => !mine.has(c.id)) : null;
        // Without `ids` the step goes whole. With them it stays while it still carries a change or a `meta` edit.
        if (left === null || (left.length === 0 && step.tx.meta === undefined)) stack.splice(i, 1);
        else step.changes = left;
      }
    },
    redo: () => replay(redoStack, undoStack, 'redo'),
    get canUndo() {
      return undoStack.length > 0;
    },
    get canRedo() {
      return redoStack.length > 0;
    },
  };
}
