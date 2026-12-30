import type { Instant } from '@flowact/recurrence';
import { sameValue } from './same-value.ts';
import type { Id, Store, Transaction } from './store.ts';

/**
 * One field of one record changing at one instant. `before` is absent when the record did not exist or the source
 * did not give the old value. `after` is undefined when the record went away. A field the record has without a
 * value is null.
 */
export interface FieldChange {
  readonly id: Id;
  readonly field: string;
  readonly at: Instant;
  readonly before?: unknown;
  readonly after: unknown;
}

export interface ChangeRecorderOptions<R> {
  /** Fields to record. The key becomes `FieldChange.field`; the function reads the value from a record. */
  readonly fields: Readonly<Record<string, (record: R) => unknown>>;
  /** Clock for `at` and `since`. Default `Date.now`. */
  readonly now?: () => Instant;
}

export interface ChangeRecorder {
  /** When recording started. `changes` covers [since, now). */
  readonly since: Instant;
  /** Every change recorded so far, oldest first. A new array after each transaction that added changes. */
  readonly changes: readonly FieldChange[];
  /** Called with the changes one transaction added, only when it added any. */
  subscribe(listener: (added: readonly FieldChange[]) => void): () => void;
  /** Stops listening to the store. `changes` stays. */
  dispose(): void;
}

/**
 * Appends a `FieldChange` per changed field of each store transaction. Undo and redo append the reverse changes.
 * A `load` records only replaced records, so a rejected save's rollback and server values show up, while records
 * entering or leaving a loaded window do not.
 */
export function recordChanges<R>(store: Store<R>, options: ChangeRecorderOptions<R>): ChangeRecorder {
  const now = options.now ?? (() => Date.now() as Instant);
  const fields = Object.entries(options.fields);
  const since = now();
  let last = since;
  let changes: readonly FieldChange[] = [];
  const listeners = new Set<(added: readonly FieldChange[]) => void>();

  const record = (tx: Transaction<R>): void => {
    const added: FieldChange[] = [];
    let at: Instant | undefined;
    for (const c of tx.changes) {
      if (tx.origin === 'load' && (c.before === undefined || c.after === undefined)) continue;
      for (const [field, read] of fields) {
        const before = c.before === undefined ? undefined : (read(c.before) ?? null);
        const after = c.after === undefined ? undefined : (read(c.after) ?? null);
        if (sameValue(before, after)) continue;
        at ??= Math.max(now(), last) as Instant;
        added.push({ id: c.id, field, at, ...(before !== undefined && { before }), after });
      }
    }
    if (at === undefined) return;
    last = at;
    changes = changes.concat(added);
    for (const l of [...listeners]) l(added);
  };

  const off = store.subscribe(record);
  return {
    since,
    get changes() {
      return changes;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose: off,
  };
}
