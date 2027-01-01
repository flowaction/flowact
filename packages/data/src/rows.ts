/**
 * Pure row model over any record source: filter, sort, multi-level grouping, tree, collapse,
 * and local aggregates, flattened to Row[] with an O(1) index. Grid, TreeGrid, the Gantt task
 * grid, and Kanban columns all read it.
 */
import type { BucketAggregate } from './bucket.ts';
import type { Id } from './store.ts';

export type Scalar = string | number | boolean | null;

export interface RowSource<R> {
  ids(): readonly Id[];
  get(id: Id): R | undefined;
}

export interface SortKey<R> {
  readonly value: (record: R) => Scalar;
  readonly dir: 'asc' | 'desc';
  /** Order of two values, ascending, in place of the built-in one. Never given an empty value: those sort last both ways. */
  readonly compare?: (a: Scalar, b: Scalar) => number;
}

export interface GroupLevel<R> {
  readonly value: (record: R) => Scalar;
  /** Fixed group order. Listed values show even when empty; unlisted values follow, sorted. */
  readonly order?: readonly Scalar[];
  /** Text of a group value where a group row shows it. `String(value)` when absent. */
  readonly label?: (value: Scalar) => string;
  /** Order of the values `order` does not list, as `SortKey.compare`. */
  readonly compare?: (a: Scalar, b: Scalar) => number;
}

export type AggregateFn = 'sum' | 'avg' | 'min' | 'max' | 'count';

export interface Aggregate<R> {
  readonly key: string;
  readonly fn: AggregateFn;
  /** Null values are skipped; `count` counts non-null values. */
  readonly value: (record: R) => number | null;
}

export interface RowQuery<R> {
  readonly filter?: (record: R) => boolean;
  readonly sort?: readonly SortKey<R>[];
  readonly groupBy?: readonly GroupLevel<R>[];
  /**
   * Tree mode. A record whose parent is missing or filtered out (and not kept as context) is a root, and so is each
   * record on a parent cycle (including its own parent), so rows, `count` and `totals` always cover the same records.
   */
  readonly parent?: (record: R) => Id | null | undefined;
  readonly collapsedGroups?: ReadonlySet<string>;
  readonly collapsed?: ReadonlySet<Id>;
  /** The only groups open, by key, in place of `collapsedGroups`: for groups that start closed. */
  readonly expandedGroups?: ReadonlySet<string>;
  /** The only records open, in place of `collapsed`. */
  readonly expanded?: ReadonlySet<Id>;
  /** `BucketAggregate`: `Aggregate`, a count of distinct values, or a function of a group's matching records. */
  readonly aggregates?: readonly BucketAggregate<R>[];
}

export type Aggregates = Readonly<Record<string, number | null>>;

export type Row =
  | {
      readonly kind: 'group';
      /** Stable key for collapse state: the JSON path of group values. */
      readonly key: string;
      readonly depth: number;
      readonly value: Scalar;
      /** Matching records in the group, descendants included, context ancestors not. */
      readonly count: number;
      readonly collapsed: boolean;
      readonly aggregates: Aggregates;
      /** The row after an open group that a grid with `groupTotals` adds, with the group's own `key`. Never set by `deriveRows`. */
      readonly footer?: true;
    }
  | {
      readonly kind: 'record';
      readonly id: Id;
      readonly group: string | null;
      /** Tree depth below the record's group, 0 at a root. Drives indentation and aria-level. */
      readonly level: number;
      readonly hasChildren: boolean;
      readonly expanded: boolean;
      /** Ancestor kept only so a matching descendant shows in place. */
      readonly context: boolean;
    };

export interface DerivedRows {
  readonly rows: readonly Row[];
  /** Records that pass the filter. */
  readonly count: number;
  readonly totals: Aggregates;
  /** Row index of a record, or -1 when filtered out or collapsed. O(1). */
  indexOf(id: Id): number;
}

const collator = new Intl.Collator(undefined, { numeric: true });

export function compareScalar(a: Scalar, b: Scalar): number {
  if (a === b) return 0;
  if (a === null) return 1; // empty last
  if (b === null) return -1;
  if (Number.isNaN(a)) return Number.isNaN(b) ? 0 : 1; // NaN after values, before empty
  if (Number.isNaN(b)) return -1;
  if (typeof a === 'string' && typeof b === 'string') return collator.compare(a, b);
  if (typeof a === typeof b) return a < b ? -1 : 1;
  return typeof a < typeof b ? -1 : 1;
}

/** `compare` for values that are not empty, else `compareScalar`. Not public: the pivot reads it. */
export const orderBy = (compare: ((a: Scalar, b: Scalar) => number) | undefined): typeof compareScalar =>
  compare ? (a, b) => (a === null || b === null ? compareScalar(a, b) : compare(a, b)) : compareScalar;

/** `emptySum` is a `sum` over no values: null for row groups, 0 for buckets so bucket sums add up to the total. */
export function aggregate<R>(defs: readonly BucketAggregate<R>[], records: Iterable<R>, emptySum: 0 | null = null): Aggregates {
  if (defs.length === 0) return {};
  const out: Record<string, number | null> = {};
  const all = [...records];
  for (const def of defs) {
    if (typeof def.fn === 'function') {
      out[def.key] = def.fn(all);
      continue;
    }
    if (def.fn === 'countUnique') {
      const seen = new Set<Scalar>();
      for (const r of all) {
        const v = def.value(r);
        if (v !== null) seen.add(v);
      }
      out[def.key] = seen.size;
      continue;
    }
    let n = 0;
    let acc: number | null = null;
    for (const r of all) {
      const v = def.value(r);
      if (v === null || !Number.isFinite(v)) continue;
      n++;
      acc = acc === null ? v : def.fn === 'min' ? Math.min(acc, v) : def.fn === 'max' ? Math.max(acc, v) : acc + v;
    }
    out[def.key] = def.fn === 'count' ? n : def.fn === 'avg' ? (n ? (acc as number) / n : null) : def.fn === 'sum' ? (acc ?? emptySum) : acc;
  }
  return out;
}

/**
 * O(n log n) in records. Ties sort by source order.
 * Limit: full rebuild per call; incremental patching if a 100k-row view measures too slow.
 */
export function deriveRows<R>(source: RowSource<R>, query: RowQuery<R> = {}): DerivedRows {
  const ids = source.ids();
  /** Whether the lists below can leave source order: by a key, or by an ancestor added after its match. */
  const sorts = !!query.sort?.length || !!query.filter;
  const order = new Map<Id, number>();
  const records = new Map<Id, R>();
  ids.forEach((id, i) => {
    const r = source.get(id);
    if (r !== undefined) {
      if (sorts) order.set(id, i);
      records.set(id, r);
    }
  });
  const rec = (id: Id): R => records.get(id) as R;

  // 1. filter; in tree mode keep ancestors of matches as context
  const matches = new Set<Id>();
  for (const [id, r] of records) if (!query.filter || query.filter(r)) matches.add(id);
  const parents = new Map<Id, Id>();
  if (query.parent) {
    for (const [id, r] of records) {
      const p = query.parent(r) ?? null;
      if (p !== null && records.has(p)) parents.set(id, p);
    }
    // Each record has one parent, so a walk ends at a root, at a record already walked, or back on its own path (a cycle).
    const walked = new Set<Id>();
    for (const id of records.keys()) {
      if (!parents.has(id)) continue; // a root ends every walk by itself
      const path: Id[] = [];
      let x: Id | undefined = id;
      while (x !== undefined && !walked.has(x)) {
        walked.add(x);
        path.push(x);
        x = parents.get(x);
      }
      const loop = x === undefined ? -1 : path.indexOf(x);
      if (loop >= 0) for (const c of path.slice(loop)) parents.delete(c);
    }
  }
  const parentOf = (id: Id): Id | null => parents.get(id) ?? null;
  const context = query.parent && query.filter;
  const kept = context ? new Set(matches) : matches;
  if (context) {
    for (const id of matches) for (let p = parentOf(id); p !== null && !kept.has(p); p = parentOf(p)) kept.add(p);
  }

  // 2. sort: keys, then source order
  const sort = query.sort ?? [];
  const keyCache = new Map<Id, Scalar[]>();
  const keysOf = (id: Id): Scalar[] => {
    let k = keyCache.get(id);
    if (!k) keyCache.set(id, (k = sort.map((s) => s.value(rec(id)))));
    return k;
  };
  const compare = (a: Id, b: Id): number => {
    if (sort.length) {
      const ka = keysOf(a);
      const kb = keysOf(b);
      for (let i = 0; i < sort.length; i++) {
        const x = ka[i] as Scalar;
        const y = kb[i] as Scalar;
        if (x === null || y === null) {
          if (x !== y) return x === null ? 1 : -1; // empty last in both directions
          continue;
        }
        const key = sort[i] as SortKey<R>;
        const c = (key.compare ?? compareScalar)(x, y);
        if (c) return key.dir === 'asc' ? c : -c;
      }
    }
    return (order.get(a) as number) - (order.get(b) as number);
  };

  // 3. children lists; a record whose parent is not kept is a root
  const children = new Map<Id | null, Id[]>();
  for (const id of kept) {
    const p = parentOf(id);
    const slot = p !== null && kept.has(p) ? p : null;
    const list = children.get(slot);
    if (list) list.push(id);
    else children.set(slot, [id]);
  }
  if (sorts) for (const list of children.values()) list.sort(compare);

  const matchedUnder = (roots: readonly Id[]): R[] => {
    const out: R[] = [];
    const walk = (id: Id): void => {
      if (matches.has(id)) out.push(rec(id));
      for (const k of children.get(id) ?? []) walk(k);
    };
    for (const id of roots) walk(id);
    return out;
  };

  // 4. emit groups and trees
  const aggs = query.aggregates ?? [];
  const collapsedGroups = query.collapsedGroups ?? new Set<string>();
  const collapsed = query.collapsed ?? new Set<Id>();
  const levels = query.groupBy ?? [];
  const rows: Row[] = [];
  const index = new Map<Id, number>();

  const emitTree = (id: Id, group: string | null, level: number): void => {
    const kids = children.get(id) ?? [];
    const expanded = query.expanded ? query.expanded.has(id) : !collapsed.has(id);
    index.set(id, rows.length);
    rows.push({ kind: 'record', id, group, level, hasChildren: kids.length > 0, expanded, context: !matches.has(id) });
    if (expanded) for (const k of kids) emitTree(k, group, level + 1);
  };

  const emitGroups = (roots: readonly Id[], depth: number, path: readonly Scalar[]): void => {
    if (depth === levels.length) {
      const group = path.length ? JSON.stringify(path) : null;
      for (const id of roots) emitTree(id, group, 0);
      return;
    }
    const level = levels[depth] as GroupLevel<R>;
    const buckets = new Map<Scalar, Id[]>((level.order ?? []).map((v) => [v, []]));
    for (const id of roots) {
      const v = level.value(rec(id));
      const b = buckets.get(v);
      if (b) b.push(id);
      else buckets.set(v, [id]);
    }
    const fixed = new Set(level.order ?? []);
    const values = [...(level.order ?? []), ...[...buckets.keys()].filter((v) => !fixed.has(v)).sort(orderBy(level.compare))];
    for (const value of values) {
      const members = buckets.get(value) as Id[];
      const keyPath = [...path, value];
      const key = JSON.stringify(keyPath);
      const matched = matchedUnder(members);
      const isCollapsed = query.expandedGroups ? !query.expandedGroups.has(key) : collapsedGroups.has(key);
      rows.push({ kind: 'group', key, depth, value, count: matched.length, collapsed: isCollapsed, aggregates: aggregate(aggs, matched) });
      if (!isCollapsed) emitGroups(members, depth + 1, keyPath);
    }
  };
  emitGroups(children.get(null) ?? [], 0, []);

  return {
    rows,
    count: matches.size,
    totals: aggs.length ? aggregate(aggs, [...matches].map(rec)) : {},
    indexOf: (id) => index.get(id) ?? -1,
  };
}
