/** A pivot whose levels keep only their largest or smallest members. Apart from `derivePivot`, so a bundle without it holds none of this. */
import { compile, deriveCells, OTHERS, type Key, type Level, type Paths, type PivotLevel, type PivotQuery, type PivotResult } from './pivot.ts';
import { aggregate } from './rows.ts';
import type { BucketAggregate } from './bucket.ts';

/** Which members of a level each of its parent lines shows. */
export interface PivotKeep {
  /** How many, 1 or more. */
  readonly count: number;
  /** What they are ranked by: the key of one of the pivot's values, over all the records of the member. Default: how many records it has. */
  readonly by?: string;
  /** Default `'largest'`. Members without a value rank last either way, and the order of the members decides between equal ones. */
  readonly pick?: 'largest' | 'smallest';
  /**
   * What becomes of the other members. `'group'`, the default, is one more member for all of them, after the kept ones.
   * `'hide'` has no line for them, and the totals still count their records. `'drop'` leaves their records out of the
   * totals too.
   */
  readonly others?: 'group' | 'hide' | 'drop';
}

/** A level that may keep a part of its members. They then show only with records, and no empty line stands for a listed one. */
export type PivotTopLevel<R> = PivotLevel<R> & { readonly keep?: PivotKeep };

export interface PivotTopQuery<R> extends PivotQuery<R> {
  readonly rows: readonly PivotTopLevel<R>[];
  readonly columns: readonly PivotTopLevel<R>[];
}

const PICKS: readonly unknown[] = [undefined, 'largest', 'smallest'];
const REST: readonly unknown[] = [undefined, 'group', 'hide', 'drop'];

/** Throws RangeError for a `keep` that names no value, or is not of its type. */
export function checkKeep({ count, by, pick, others }: PivotKeep, keys: readonly string[]): void {
  if (!Number.isSafeInteger(count) || count < 1) throw new RangeError(`pivot keep.count must be a positive integer: ${count}`);
  if (by !== undefined && !keys.includes(by)) throw new RangeError(`pivot keep.by names no value "${by}"`);
  if (!PICKS.includes(pick)) throw new RangeError(`pivot keep.pick must be 'largest' or 'smallest': ${String(pick)}`);
  if (!REST.includes(others)) throw new RangeError(`pivot keep.others must be 'group', 'hide' or 'drop': ${String(others)}`);
}

/** The level with only the members that have records, in the same order, and the one for the others last. */
function keeping<R>(level: Level<R>): Level<R> {
  const at = new Map(level.fixed.map((k, i) => [k, i]));
  const place = (k: Key): number => (k === OTHERS ? Infinity : (at.get(k) ?? at.size));
  return {
    ...level,
    member: (k) => (k === OTHERS ? { kind: 'others' } : level.member(k)),
    fixed: [],
    isFixed: () => false,
    compare: (a, b) => (place(a) === place(b) ? level.compare(a, b) : place(a) - place(b)),
  };
}

/** Each record's keys on an axis, the outer level's members chosen before the inner one's under each of them. */
function pathsOf<R>(records: readonly R[], levels: readonly Level<R>[], keeps: readonly (PivotKeep | undefined)[], values: readonly BucketAggregate<R>[]): Paths {
  if (!keeps.some((k) => k)) return undefined;
  const out: (Key[] | null)[] = records.map(() => []);
  const split = (at: readonly number[], depth: number): void => {
    const level = levels[depth];
    if (!level) return;
    const members = new Map<Key, number[]>();
    for (const i of at) {
      const k = level.key(records[i]!);
      const list = members.get(k);
      if (list) list.push(i);
      else members.set(k, [i]);
    }
    const keep = keeps[depth];
    if (keep && members.size > keep.count) {
      const by = values.filter((v) => v.key === keep.by);
      const sign = keep.pick === 'smallest' ? 1 : -1;
      const ranked = [...members.keys()].sort(level.compare).map((k): { readonly k: Key; readonly n: number | null } => {
        const own = members.get(k)!;
        const n = by.length ? aggregate<R>(by, own.map((i) => records[i]!), 0)[keep.by!] : own.length;
        return { k, n: Number.isFinite(n) ? (n as number) : null };
      });
      ranked.sort((a, b) => (a.n === null || b.n === null ? Number(a.n === null) - Number(b.n === null) : sign * (a.n - b.n)));
      const rest = new Set(ranked.slice(keep.count).map((m) => m.k));
      const left = at.filter((i) => rest.has(level.key(records[i]!)));
      for (const k of rest) members.delete(k);
      if (keep.others === 'drop') for (const i of left) out[i] = null;
      else if (keep.others !== 'hide') members.set(OTHERS, left);
    }
    for (const [k, own] of members) {
      for (const i of own) out[i]!.push(k);
      split(own, depth + 1);
    }
  };
  split(records.map((_, i) => i), 0);
  return out;
}

/**
 * `derivePivot` with levels that keep their largest or smallest members (`PivotTopLevel.keep`). Each axis ranks its members over
 * all the records, whatever the other one leaves out, and an inner level ranks under each outer member, the one for
 * the others among them. An aggregate of the others is over their records, so an average is right too. Errors as `derivePivot`.
 */
export function deriveTopPivot<R>(records: Iterable<R>, query: PivotTopQuery<R>): PivotResult {
  const keys = (query.values ?? []).map((v) => v.key);
  for (const { keep } of [...query.rows, ...query.columns]) if (keep) checkKeep(keep, keys);
  const made = compile<R, PivotTopLevel<R>>(query, (level, given) => (given.keep ? keeping(level) : level));
  const all = [...records];
  const paths = (axis: typeof made.rows, given: readonly PivotTopLevel<R>[]): Paths => pathsOf(all, axis.levels, given.map((l) => l.keep), made.values);
  return deriveCells(all, made, paths(made.rows, query.rows), paths(made.columns, query.columns));
}
