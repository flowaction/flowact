/**
 * The row order the user makes by moving rows: read from a field of the record, and written back as order keys, so a
 * move writes the moved records alone unless their new neighbors have no usable key.
 */
import type { FieldOf, Id, RecordField, RowSource } from '@flowact/data';
import type { DropQuery, RankField, RankOrder } from '@flowact/dom';
import { ORDER_KEYS, ranksBetween } from '@flowact/dom/internal';

export interface RowOrder<R> {
  /**
   * The field that holds a record's place: an order key, as `keyBetween` in `flowact/kanban` makes them, or a value in
   * the field's own `order`. Records without one come last, in source order, and the first move beside them gives their
   * whole list keys.
   */
  readonly field: FieldOf<R, string> | RankField<R>;
  /**
   * The field a move into another tree parent writes; null is the top level. Without it a row moves only among the
   * rows of its own parent. The tree itself is still read through `query.parent`.
   */
  readonly parent?: FieldOf<R, Id | null> | RecordField<R, Id | null>;
  /** False refuses a new tree parent for a record (`to.parent`, null for the top level). Not asked for a move among the rows of one parent. */
  readonly canDrop?: (drop: DropQuery<R>) => boolean;
}

export type RowPlace = 'before' | 'after' | 'into';

const field = <R, V>(f: FieldOf<R, V> | RecordField<R, V>): RecordField<R, V> =>
  typeof f === 'object' ? f : { read: (r) => r[f] as V | undefined, write: (r, v) => ({ ...r, [f]: v }) };

/** The fields and the rank notation of a `RowOrder`, ready to read. */
export interface Ranking<R> {
  readonly rank: (record: R) => string | null;
  readonly place: (record: R, rank: string | undefined, parent: Id | null | undefined) => R;
  readonly order: RankOrder;
}

export function rankingOf<R>(o: RowOrder<R>): Ranking<R> {
  const rank = field<R, string>(o.field);
  const parent = o.parent && field<R, Id | null>(o.parent);
  return {
    rank: (r) => {
      const v = rank.read(r);
      return typeof v === 'string' ? v : null;
    },
    place(r, key, to) {
      const next = parent && to !== undefined ? parent.write(r, to) : r;
      return key === undefined ? next : rank.write(next, key);
    },
    order: (typeof o.field === 'object' && o.field.order) || ORDER_KEYS,
  };
}

/** The source's ids in rank order, those without a rank last, ties in source order. */
export function rankedIds<R>(source: RowSource<R>, ranking: Ranking<R>): readonly Id[] {
  const ranks = new Map<Id, string | null>();
  for (const id of source.ids()) {
    const r = source.get(id);
    if (r !== undefined) ranks.set(id, ranking.rank(r));
  }
  return [...ranks.keys()].sort((x, y) => {
    const [a, b] = [ranks.get(x) as string | null, ranks.get(y) as string | null];
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
    return ranking.order.compare(a, b);
  });
}

export interface RowMove {
  readonly parent: Id | null;
  /** New ranks by record: the moved ones, or every row of the parent when their neighbors left no room. */
  readonly ranks: ReadonlyMap<Id, string>;
}

/**
 * Where `moved`, in that order, go beside `target` or first inside it. `ids` is every record in rank order, the
 * filtered ones too. Null when they stand there already.
 */
export function planRowMove(ids: readonly Id[], moved: readonly Id[], target: Id, place: RowPlace, parentOf: (id: Id) => Id | null, rankOf: (id: Id) => string | null, order: RankOrder): RowMove | null {
  const out = new Set(moved);
  const parent = place === 'into' ? target : parentOf(target);
  const siblings = ids.filter((id) => parentOf(id) === parent);
  const rest = siblings.filter((id) => !out.has(id));
  const at = place === 'into' ? 0 : rest.indexOf(target) + (place === 'after' ? 1 : 0);
  if (moved.every((id, i) => siblings[at + i] === id)) return null;
  const rank = (id: Id | undefined): string | null | undefined => (id === undefined ? undefined : rankOf(id));
  const keys = ranksBetween(order, rank(rest[at - 1]), rank(rest[at]), moved.length);
  if (keys) return { parent, ranks: new Map(moved.map((id, i) => [id, keys[i] as string])) };
  const all = [...rest.slice(0, at), ...moved, ...rest.slice(at)];
  const even = order.even(all.length);
  return { parent, ranks: new Map(all.flatMap((id, i) => (out.has(id) || rankOf(id) !== even[i] ? [[id, even[i] as string] as const] : []))) };
}
