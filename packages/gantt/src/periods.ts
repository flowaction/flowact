import type { Id, Store } from '@flowact/data';
import type { TimeSpan } from '@flowact/timeline';
import { indexIntervals, type IntervalIndex } from '@flowact/virtual';
import type { TaskSpan } from './tasks.ts';

/** Where the tasks of a period are read from. */
export interface PeriodSource<R> {
  readonly store: Store<R>;
  spans(): ReadonlyMap<Id, TaskSpan>;
  inactive(): ReadonlySet<Id>;
  /** The filters of the task table, undefined with none. */
  filter(): ((record: R) => boolean) | undefined;
}

export const same = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * The records of the tasks and milestones with a bar in a period, in store order: those the filters leave, or every one
 * with `all`. `now` is what the answers come from, by identity.
 */
export function periodRecords<R>(source: PeriodSource<R>, all: boolean): { now(): readonly unknown[]; in(range: TimeSpan): R[] } {
  const { store } = source;
  let index: { readonly of: readonly unknown[]; readonly ids: readonly Id[]; readonly at: IntervalIndex<number> } | undefined;
  const now = (): readonly unknown[] => [store.version, source.spans(), all ? undefined : source.filter()];
  return {
    now,
    in(range) {
      const of = now();
      if (!index || !same(index.of, of)) {
        const filter = of[2] as ((r: R) => boolean) | undefined;
        const inactive = source.inactive();
        const ids: Id[] = [];
        const spans: { id: number; lo: number; hi: number }[] = [];
        for (const [id, span] of source.spans()) {
          const r = store.get(id);
          if (r === undefined || span.kind === 'summary' || inactive.has(id) || (filter && !filter(r))) continue;
          // The index counts `hi` in, and the minute a task ends is not one of its own: the last is the one before it.
          // A moment, such as a milestone, is in the period it starts.
          for (const s of span.segments ?? [span]) spans.push({ id: ids.length, lo: s.start, hi: Math.max(s.end - 1, s.start) });
          ids.push(id);
        }
        index = { of, ids, at: indexIntervals(spans) };
      }
      const found = [...new Set(index.at.query(range))].sort((a, b) => a - b);
      return found.flatMap((k) => store.get(index!.ids[k]!) ?? []);
    },
  };
}
