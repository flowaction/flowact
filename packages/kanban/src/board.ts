/**
 * Kanban board model: a lane x column grid of ordered card ids derived from a record source,
 * WIP limits per column and per lane, and move plans that a store applies as one transaction.
 */
import type { FieldOf, Id, RecordField, RowSource, Scalar, SortKey, Store, Transaction } from '@flowact/data';
import { evenKeys, isOrderKey, keysBetween } from './key.ts';

/**
 * How a board orders rank values and makes new ones. The default is order keys (see `keyBetween`); a service whose
 * rank has another notation, such as a decimal string, supplies its own so moves write that notation back.
 */
export interface RankOrder {
  /** Whether a move can place new ranks next to this one. A move next to a card whose rank fails re-keys the cell. */
  valid(rank: string): boolean;
  /** Sort order over any two rank strings: negative, zero (a tie, kept in source order), or positive. */
  compare(a: string, b: string): number;
  /** `n` ascending valid ranks strictly between two valid ranks; null `a` is before everything, null `b` after. */
  between(a: string | null, b: string | null, n: number): string[];
  /** `n` ascending valid ranks, short and evenly spaced, for re-keying a cell. */
  even(n: number): string[];
}

/** A rank accessor that may carry its own `RankOrder`. */
export interface RankField<R> extends RecordField<R, string> {
  readonly order?: RankOrder;
}

const ORDER_KEYS: RankOrder = { valid: isOrderKey, compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0), between: keysBetween, even: evenKeys };

/** A field read, and turned into a patch: a key patches itself, an accessor the top-level keys its write changed. */
export interface Access<R, V> {
  read(record: R): V | undefined;
  patch(record: R, value: V): Partial<R>;
}

export function access<R, V>(field: FieldOf<R, V> | RecordField<R, V>): Access<R, V> {
  if (typeof field === 'object') {
    return {
      read: (r) => field.read(r),
      patch: (r, v) => {
        const next = field.write(r, v) as Record<PropertyKey, unknown>;
        const out: Record<PropertyKey, unknown> = {};
        for (const k of Reflect.ownKeys(next)) if (!Object.is(next[k], (r as Record<PropertyKey, unknown>)[k])) out[k] = next[k];
        return out as Partial<R>;
      },
    };
  }
  return { read: (r) => r[field] as V | undefined, patch: (_, v) => ({ [field]: v }) as Partial<R> };
}

export interface WipLimit {
  /** Cards allowed in the column across all lanes. */
  readonly max?: number;
  /** Cards allowed in one lane of the column, by lane id. */
  readonly perLane?: ReadonlyMap<Scalar, number>;
  /** `block` refuses a move that would exceed a limit. `warn` (default) plans it and reports the breach. */
  readonly policy?: 'warn' | 'block';
}

export interface ColumnDef {
  readonly id: Scalar;
  readonly label: string;
  readonly limit?: WipLimit;
}

export interface LaneDef {
  readonly id: Scalar;
  readonly label: string;
}

export interface BoardConfig<R> {
  /** Field holding the card's column id: a key, or an accessor that moves write through. */
  readonly column: FieldOf<R, Scalar> | RecordField<R, Scalar>;
  readonly columns: readonly ColumnDef[];
  /** Field holding the card's lane id. Without it the board has one lane with id null. */
  readonly lane?: FieldOf<R, Scalar> | RecordField<R, Scalar>;
  readonly lanes?: readonly LaneDef[];
  /** Field holding the card's rank: an order key (see `keyBetween`), or a value in the field's own `order`. */
  readonly rank: FieldOf<R, string> | RankField<R>;
  /** Cards that fail it are hidden from `ids` but still count toward WIP limits. */
  readonly filter?: (record: R) => boolean;
  /**
   * Orders each cell by these keys, as `deriveRows` sorts (empty values last in both directions), then by rank. While
   * a key is set, a move writes only the column and lane that change, never rank, and a move inside a cell writes nothing.
   */
  readonly sort?: readonly SortKey<R>[];
}

export type WipState = 'ok' | 'at' | 'over';

export interface BoardColumn {
  readonly id: Scalar;
  readonly label: string;
  /** False for a column made from a record value missing in `columns`. */
  readonly defined: boolean;
  /** Cards in the column, filtered ones included. */
  readonly count: number;
  readonly limit: number | null;
  readonly wip: WipState;
}

export interface BoardLane {
  readonly id: Scalar;
  readonly label: string;
  readonly defined: boolean;
  readonly count: number;
}

export interface BoardCell {
  readonly column: Scalar;
  readonly lane: Scalar;
  /** Visible cards in `sort` order, then rank order, ties in source order. */
  readonly ids: readonly Id[];
  /** Cards in the cell, filtered ones included. */
  readonly count: number;
  readonly limit: number | null;
  readonly wip: WipState;
}

export interface WipBreach {
  readonly scope: 'column' | 'cell';
  readonly column: Scalar;
  readonly lane: Scalar;
  readonly limit: number;
  /** Count after the move. */
  readonly count: number;
}

export type MoveRefusal =
  /** Only from `applyMove`: the store changed after the plan was made. */
  | { readonly reason: 'stale' }
  | { readonly reason: 'unknown-column'; readonly column: Scalar }
  | { readonly reason: 'unknown-lane'; readonly lane: Scalar }
  | { readonly reason: 'unknown-card'; readonly id: Id }
  | ({ readonly reason: 'wip' } & WipBreach)
  /** Only from the view: the app's `canDrop` refused that place. */
  | { readonly reason: 'not-allowed' };

export interface CardPatch<R> {
  readonly id: Id;
  /** Top-level keys to merge. A field given as an accessor patches the whole top-level value its write changed. */
  readonly patch: Partial<R>;
}

export type MovePlan<R> =
  | {
      readonly ok: true;
      /**
       * Empty when the moved cards already sit together, in this order, at the target index among the cell's visible
       * cards (hidden cards between them stay where they are), or, on a sorted board, all sit in the target cell.
       */
      readonly patches: readonly CardPatch<R>[];
      readonly warnings: readonly WipBreach[];
      /** The source's `version` when the board was derived, null when the source has none. */
      readonly version: number | null;
    }
  | { readonly ok: false; readonly refusal: Exclude<MoveRefusal, { reason: 'stale' }> };

export type ApplyResult<R> =
  | { readonly ok: true; readonly tx: Transaction<R> | null }
  | { readonly ok: false; readonly refusal: Extract<MoveRefusal, { reason: 'stale' }> };

/** A record source; a `version` that changes on every write (as `Store` has) lets `applyMove` detect stale plans. */
export type BoardSource<R> = RowSource<R> & { readonly version?: number };

export interface MoveTarget {
  readonly column: Scalar;
  /** Omit on a board without lanes. */
  readonly lane?: Scalar;
  /** Position of the first moved card among the cell's visible cards once the moved cards are taken out. Clamped. Ignored on a sorted board. */
  readonly index: number;
}

export interface Board<R> {
  /** Defined columns in order, then columns for unknown record values, sorted. */
  readonly columns: readonly BoardColumn[];
  readonly lanes: readonly BoardLane[];
  /** `cells[lane][column]`, indexed like `lanes` and `columns`. */
  readonly cells: readonly (readonly BoardCell[])[];
  cell(column: Scalar, lane?: Scalar): BoardCell | undefined;
  /**
   * Moves `ids` (in that order) to one cell. Keys come from the target neighbors; when they are
   * missing, malformed, or out of order, or the new keys would pass 64 characters, the whole
   * target cell is re-keyed in the same plan.
   */
  planMove(ids: readonly Id[], target: MoveTarget): MovePlan<R>;
  /** Re-keys one cell with short evenly spaced keys, keeping its order. */
  planRebalance(column: Scalar, lane?: Scalar): MovePlan<R>;
}

interface Entry {
  readonly id: Id;
  readonly rank: string | null;
  readonly order: number;
  readonly visible: boolean;
  /** Values of the `sort` keys. */
  readonly keys: readonly Scalar[];
}

/** Repeated inserts at one spot lengthen keys by about one digit per 5 inserts; past this the move re-keys its cell. */
const MAX_KEY_LENGTH = 64;

// NaN after every value and before null, as `@flowact/data` orders group members; NaN compares unequal to every number.
const typeRank = (v: Scalar): number => (v === null ? 4 : Number.isNaN(v) ? 3 : typeof v === 'boolean' ? 0 : typeof v === 'number' ? 1 : 2);
const compareScalar = (a: Scalar, b: Scalar): number =>
  typeRank(a) - typeRank(b) || ((a as string) < (b as string) ? -1 : (a as string) > (b as string) ? 1 : 0);

// Strings as `deriveRows` sorts them.
const collator = new Intl.Collator(undefined, { numeric: true });
const compareKey = (a: Scalar, b: Scalar): number => (typeof a === 'string' && typeof b === 'string' ? collator.compare(a, b) : compareScalar(a, b));

/** `sort` order as `deriveRows` has it: an empty value last in both directions. Zero when every key ties. */
const compareKeys = (sort: readonly Pick<SortKey<never>, 'dir'>[], x: Entry, y: Entry): number => {
  for (let i = 0; i < sort.length; i++) {
    const a = x.keys[i] as Scalar;
    const b = y.keys[i] as Scalar;
    if (a === null || b === null) {
      if (a !== b) return a === null ? 1 : -1;
      continue;
    }
    const c = compareKey(a, b);
    if (c !== 0) return sort[i]?.dir === 'asc' ? c : -c;
  }
  return 0;
};

/** Rank order with missing ranks last, ties in source order. */
const compareEntry = (rank: RankOrder['compare'], x: Entry, y: Entry): number => {
  if (x.rank !== y.rank) {
    if (x.rank === null) return 1;
    if (y.rank === null) return -1;
    const c = rank(x.rank, y.rank);
    if (c !== 0) return c;
  }
  return x.order - y.order;
};

const wipOf = (count: number, limit: number | null): WipState => (limit === null || count < limit ? 'ok' : count === limit ? 'at' : 'over');

export function deriveBoard<R>(source: BoardSource<R>, config: BoardConfig<R>): Board<R> {
  const version = source.version ?? null;
  const { filter } = config;
  const colField = access(config.column);
  const laneField = config.lane === undefined ? undefined : access(config.lane);
  const rankField = access(config.rank);
  const ranks = (typeof config.rank === 'object' && config.rank.order) || ORDER_KEYS;
  const sort = config.sort ?? [];
  const sorted = sort.length > 0;
  const ids = source.ids();
  const records = ids.map((id) => source.get(id) as R);
  const colValue = (r: R): Scalar => colField.read(r) ?? null;
  const laneValue = (r: R): Scalar => (laneField === undefined ? null : (laneField.read(r) ?? null));

  const laneDefs: readonly LaneDef[] = laneField === undefined ? [{ id: null, label: '' }] : (config.lanes ?? []);
  const withExtras = (defs: readonly LaneDef[], value: (r: R) => Scalar) => {
    const known = new Set(defs.map((d) => d.id));
    const extra = new Set<Scalar>();
    for (const r of records) {
      const v = value(r);
      if (!known.has(v)) extra.add(v);
    }
    const all: { def: LaneDef | ColumnDef | undefined; id: Scalar; label: string }[] = [
      ...defs.map((def) => ({ def, id: def.id, label: def.label })),
      ...[...extra].sort(compareScalar).map((id) => ({ def: undefined, id, label: String(id) })),
    ];
    return { all, index: new Map(all.map((x, i) => [x.id, i])) };
  };
  const cols = withExtras(config.columns, colValue);
  const lns = withExtras(laneDefs, laneValue);
  const C = cols.all.length;

  const grid: Entry[][] = Array.from({ length: C * lns.all.length }, () => []);
  const cellIndex = (r: R): number => (lns.index.get(laneValue(r)) as number) * C + (cols.index.get(colValue(r)) as number);
  records.forEach((r, order) => {
    const rank = rankField.read(r);
    (grid[cellIndex(r)] as Entry[]).push({ id: ids[order] as Id, rank: typeof rank === 'string' ? rank : null, order, visible: !filter || filter(r), keys: sort.map((k) => k.value(r)) });
  });
  for (const entries of grid) entries.sort((x, y) => compareKeys(sort, x, y) || compareEntry(ranks.compare, x, y));

  const colCount = new Array<number>(C).fill(0);
  const laneCount = new Array<number>(lns.all.length).fill(0);
  const cells = lns.all.map((lane, li) =>
    cols.all.map((col, ci): BoardCell => {
      const entries = grid[li * C + ci] as Entry[];
      colCount[ci] = (colCount[ci] as number) + entries.length;
      laneCount[li] = (laneCount[li] as number) + entries.length;
      const limit = (col.def as ColumnDef | undefined)?.limit?.perLane?.get(lane.id) ?? null;
      const visible: Id[] = [];
      for (const e of entries) if (e.visible) visible.push(e.id);
      return { column: col.id, lane: lane.id, ids: visible, count: entries.length, limit, wip: wipOf(entries.length, limit) };
    }),
  );
  const columns = cols.all.map((col, ci): BoardColumn => {
    const limit = (col.def as ColumnDef | undefined)?.limit?.max ?? null;
    const count = colCount[ci] as number;
    return { id: col.id, label: col.label, defined: col.def !== undefined, count, limit, wip: wipOf(count, limit) };
  });
  const lanes = lns.all.map((lane, li): BoardLane => ({ id: lane.id, label: lane.label, defined: lane.def !== undefined, count: laneCount[li] as number }));

  /** Index into `grid` of a cell, or -1. */
  const find = (column: Scalar, lane: Scalar | undefined): number => {
    const ci = cols.index.get(column);
    const li = lns.index.get(lane ?? null);
    return ci === undefined || li === undefined ? -1 : li * C + ci;
  };

  /** Rank patches that give `order` fresh even keys, skipping cards whose key already matches. */
  const rekey = (order: readonly Entry[], place: (id: Id, rank: string) => CardPatch<R> | null): CardPatch<R>[] => {
    const keys = ranks.even(order.length);
    const patches: CardPatch<R>[] = [];
    order.forEach((e, i) => {
      const rank = keys[i] as string;
      const p = place(e.id, rank) ?? (e.rank === rank ? null : { id: e.id, patch: rankField.patch(source.get(e.id) as R, rank) });
      if (p) patches.push(p);
    });
    return patches;
  };

  return {
    columns,
    lanes,
    cells,
    cell(column, lane) {
      const at = find(column, lane);
      return at < 0 ? undefined : cells[Math.floor(at / C)]?.[at % C];
    },
    planRebalance(column, lane) {
      const at = find(column, lane);
      if (at < 0) return { ok: false, refusal: cols.index.has(column) ? { reason: 'unknown-lane', lane: lane ?? null } : { reason: 'unknown-column', column } };
      return { ok: true, patches: rekey(grid[at] as Entry[], () => null), warnings: [], version };
    },
    planMove(moveIds, target) {
      const ci = cols.index.get(target.column);
      const col = ci === undefined ? undefined : cols.all[ci];
      if (ci === undefined || col?.def === undefined) return { ok: false, refusal: { reason: 'unknown-column', column: target.column } };
      const lane = target.lane ?? null;
      const li = lns.index.get(lane);
      if (li === undefined || lns.all[li]?.def === undefined) return { ok: false, refusal: { reason: 'unknown-lane', lane } };
      const at = li * C + ci;

      const moved = [...new Set(moveIds)];
      let cellIn = 0;
      let colIn = 0;
      for (const id of moved) {
        const r = source.get(id);
        if (r === undefined) return { ok: false, refusal: { reason: 'unknown-card', id } };
        const from = cellIndex(r);
        if (from !== at) cellIn++;
        if (from % C !== ci) colIn++;
      }

      /** The patch that puts a card in the target cell at `rank`; without one (a sorted board) only the fields that change. */
      const place = (id: Id, rank?: string): CardPatch<R> => {
        // Each write sees the ones before it, so two fields nested under one top-level key both land.
        let next = source.get(id) as R;
        const patch: Partial<R> = {};
        const put = <V>(field: Access<R, V>, value: V) => {
          if (rank === undefined && Object.is(field.read(next) ?? null, value)) return;
          const p = field.patch(next, value);
          next = { ...next, ...p };
          Object.assign(patch, p);
        };
        put(colField, target.column);
        if (laneField !== undefined) put(laneField, lane);
        if (rank !== undefined) put(rankField, rank);
        return { id, patch };
      };
      const limit = (col.def as ColumnDef).limit;
      const breaches: WipBreach[] = [];
      const check = (scope: WipBreach['scope'], incoming: number, count: number, max: number | undefined): void => {
        if (max !== undefined && incoming > 0 && count + incoming > max) breaches.push({ scope, column: target.column, lane, limit: max, count: count + incoming });
      };
      check('column', colIn, columns[ci]?.count as number, limit?.max);
      check('cell', cellIn, (grid[at] as Entry[]).length, limit?.perLane?.get(lane));
      if (breaches.length && limit?.policy === 'block') return { ok: false, refusal: { reason: 'wip', ...(breaches[0] as WipBreach) } };
      if (sorted) return { ok: true, patches: moved.filter((id) => cellIndex(source.get(id) as R) !== at).map((id) => place(id)), warnings: breaches, version };

      const movedSet = new Set(moved);
      const rest = (grid[at] as Entry[]).filter((e) => !movedSet.has(e.id));
      const shown = rest.filter((e) => e.visible);
      const index = Math.max(0, Math.min(Math.trunc(target.index) || 0, shown.length));
      const pos = index < shown.length ? rest.indexOf(shown[index] as Entry) : rest.length;
      const seen = (grid[at] as Entry[]).filter((e) => e.visible);
      if (cellIn === 0 && moved.every((id, i) => seen[index + i]?.id === id)) return { ok: true, patches: [], warnings: breaches, version };
      const left = rest[pos - 1];
      const right = rest[pos];
      const usable = (e: Entry | undefined) => e === undefined || (e.rank !== null && ranks.valid(e.rank));
      const fits = usable(left) && usable(right) && (!left || !right || ranks.compare(left.rank as string, right.rank as string) < 0);

      const keys = fits ? ranks.between(left?.rank ?? null, right?.rank ?? null, moved.length) : [];
      if (fits && keys.every((k) => k.length <= MAX_KEY_LENGTH)) return { ok: true, patches: moved.map((id, i) => place(id, keys[i] as string)), warnings: breaches, version };
      const order = [...rest.slice(0, pos), ...moved.map((id): Entry => ({ id, rank: null, order: -1, visible: true, keys: [] })), ...rest.slice(pos)];
      return { ok: true, patches: rekey(order, (id, rank) => (movedSet.has(id) ? place(id, rank) : null)), warnings: breaches, version };
    },
  };
}

/**
 * Applies a plan as one store transaction, so one undo step reverts the whole move. Refuses with
 * `stale` instead of writing when the store moved past the plan's version (another write could have
 * deleted a card, moved it, or taken the planned rank) or when a planned card is gone. Re-derive the
 * board and plan again.
 */
export function applyMove<R>(store: Store<R>, plan: Extract<MovePlan<R>, { ok: true }>): ApplyResult<R> {
  if ((plan.version !== null && plan.version !== store.version) || plan.patches.some((p) => !store.has(p.id))) return { ok: false, refusal: { reason: 'stale' } };
  return {
    ok: true,
    tx: store.transact((draft) => {
      for (const { id, patch } of plan.patches) draft.update(id, patch);
    }),
  };
}
