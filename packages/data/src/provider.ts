/**
 * Connects a store to a server through a DataProvider. User edits (and their undo and redo) apply
 * at once and are saved in commit order, one save in flight. The server's answer is the truth:
 * records it returns replace the local ones as a `load`, so values the server computes (dates,
 * rollups) are taken as sent and never recomputed here. A rejected save rolls back that edit and
 * every edit queued after it, and drops them from undo history. A save that answers with `refused`
 * rolls back only the records it names and the edits queued for them; the rest of the queue is saved.
 */
import type { CalculatedField, CalculatedSupport, Expression } from './expression.ts';
import type { Instant, WallRange } from '@flowact/recurrence';
import type { FieldChange } from './changes.ts';
import type { AggregateFn, Aggregates, Scalar } from './rows.ts';
import type { BucketBy, BucketOptions, BucketResult, BucketUnit } from './bucket.ts';
import type { PivotResult } from './pivot.ts';
import type { PivotKeep } from './pivot-top.ts';
import { abortable } from './abort.ts';
import type { Change, Draft, Id, Store, Transaction } from './store.ts';
import { openWindow, type OpenWindow } from './window.ts';

/** Records the server now holds, and ids it removed. Either may be empty. */
export interface SaveResult<R> {
  readonly records?: readonly R[];
  readonly removed?: readonly Id[];
  /** Replaces the connection's `aggregates`. */
  readonly aggregates?: ServerAggregates;
  /**
   * Records of this save the server took none of, while it took the rest. Each one is rolled back on its own, with
   * the edits still queued for it, and `onReject` is called once per entry with its `error`. An id this save did not
   * carry is ignored. Read from a save answer only; a push carrying it changes nothing.
   */
  readonly refused?: readonly SaveRefusal[];
}

/** One record of a save the server would not take, and the error to hand the app. */
export interface SaveRefusal {
  readonly id: Id;
  readonly error: unknown;
}

/** What `load` may answer in place of the bare records: the records with the aggregates the server computed over them. */
export interface LoadResult<R> {
  readonly records: readonly R[];
  readonly aggregates?: ServerAggregates;
}

/** Aggregates the server computed, keyed and valued as `deriveRows` keys and values its own. A component shows them as sent. */
export interface ServerAggregates {
  /** Over every record that passes the filter: the summary row. */
  readonly totals?: Aggregates;
  /** By group key (`Row.key`: the JSON array of group values from the top level down): the group rows. */
  readonly groups?: Readonly<Record<string, Aggregates>>;
}

export type DataProvider<R> = FullProvider<R> | RangeProvider<R>;

export interface Saving<R> {
  /** Resolves with the server's records after the change, or rejects to refuse it. */
  save(changes: readonly Change<R>[]): Promise<SaveResult<R>>;
  /** Server pushes. Returns an unsubscribe function. */
  subscribe?(push: (result: SaveResult<R>) => void): () => void;
}

export interface FullProvider<R> extends Saving<R> {
  load(): Promise<readonly R[] | LoadResult<R>>;
  loadRows?: never;
  loadPeriod?: never;
  /** The changes the request covers, oldest first. `connect` never calls it. */
  loadChanges?(request: ChangeRequest): Promise<readonly FieldChange[]>;
  /** Null: the server does not compute this request, and the caller applies its local rule. `connect` never calls it. */
  loadComputed?(request: ComputeRequest): Promise<ComputeResult | null>;
}

/** With neither method it only saves and receives pushes, for a store the consumer fills. */
export interface RangeProvider<R> extends Saving<R> {
  load?: never;
  loadRows?(request: RowRequest): Promise<RowPage<R>>;
  /** Every record that overlaps the period. More is allowed. */
  loadPeriod?(request: PeriodRequest): Promise<readonly R[]>;
  /** The sort and filter `loadRows` applies on the server. Without it, none. */
  readonly support?: QuerySupport;
  /** The changes the request covers, oldest first. `connect` never calls it. */
  loadChanges?(request: ChangeRequest): Promise<readonly FieldChange[]>;
  /** Null: the server does not compute this request, and the caller applies its local rule. `connect` never calls it. */
  loadComputed?(request: ComputeRequest): Promise<ComputeResult | null>;
}

/**
 * Asks for every change in the request's ids, fields, and half-open [from, to), and nothing else. The answer covers
 * [from, to ?? the time it was made); a field the server keeps no history for has no changes. Asking again replaces the
 * previous answer.
 */
export interface ChangeRequest {
  /** Without it, every record the provider serves. */
  readonly ids?: readonly Id[];
  /** Without it, every field the provider can read. */
  readonly fields?: readonly string[];
  /** Without it, from the first change. */
  readonly from?: Instant;
  /** Without it, up to now. */
  readonly to?: Instant;
  readonly signal: AbortSignal;
}

/** One aggregate for the server to compute. A custom function cannot be sent. */
export interface FieldAggregate {
  /** The key in the result's `aggregates`. */
  readonly key: string;
  /** The field key to aggregate, agreed with the adapter. */
  readonly field: string;
  readonly fn: AggregateFn | 'countUnique';
}

/** `deriveBuckets` on the server. Null for the whole request when the server cannot do any part of it. */
export interface BucketRequest {
  readonly kind: 'bucket';
  /** The time field key to group by. */
  readonly time: string;
  /** In wall-clock ms of `zone`. */
  readonly by: BucketBy;
  readonly zone: string;
  /** Records that pass its filters; its sort is unused. Without it, every record the provider serves. */
  readonly query?: ServerQuery;
  readonly aggregates: readonly FieldAggregate[];
  readonly signal: AbortSignal;
}

/**
 * A pivot axis level for the server: the field key, agreed with the adapter, in place of the accessor. `keep` shows a
 * part of its members, as `deriveTopPivot` does, `by` a key of `aggregates` or `formulas`. Present only when `QuerySupport.pivot` takes it.
 */
export type PivotFieldLevel =
  | { readonly kind: 'value'; readonly field: string; readonly order?: readonly Scalar[]; readonly keep?: PivotKeep }
  | { readonly kind: 'date'; readonly field: string; readonly by: BucketBy | (BucketOptions & { readonly unit: BucketUnit }); readonly keep?: PivotKeep };

/** `derivePivot` on the server. Null for the whole request when the server cannot do any part of it. */
export interface PivotRequest {
  readonly kind: 'pivot';
  readonly rows: readonly PivotFieldLevel[];
  readonly columns: readonly PivotFieldLevel[];
  /** Date levels are in wall-clock ms of `zone`. */
  readonly zone: string;
  /** Records that pass its filters; its sort is unused. Without it, every record the provider serves. */
  readonly query?: ServerQuery;
  readonly aggregates: readonly FieldAggregate[];
  /** Calculated values: an expression over aggregates of a cell's records, under `key` in the result's `aggregates`. Present only when `QuerySupport.calculated` takes them. */
  readonly formulas?: readonly { readonly key: string; readonly expression: Expression }[];
  /**
   * The column lines that show collapsed: the lines below one may be left out of the answer, and the line itself may
   * not. Each is its members from the outermost: a value as it is, a date cell by its start, a special date member by
   * its `kind`, and the others of a level with `keep` as `['others']`. The server is asked again when one opens that it
   * was told of. Present only when `QuerySupport.pivot` takes it.
   */
  readonly collapsedColumns?: readonly (readonly (Scalar | readonly [string])[])[];
  readonly signal: AbortSignal;
}

/** What `loadComputed` asks for, told apart by `kind`. */
export type ComputeRequest = BucketRequest | PivotRequest;

/** What `loadComputed` answers, with the request's `kind`. Used as sent, never recomputed. */
export type ComputeResult = BucketResult | PivotResult;

export interface SortItem {
  /** The key to sort by: a Grid column id, or a key agreed with the adapter. */
  readonly col: string;
  readonly dir: 'asc' | 'desc';
}

/**
 * Range bounds are inclusive; a record whose value is empty (null or '') fails any bound. `blank`: true keeps only empty
 * values, false only the rest. `notContains` and `notEquals` are the exact complement of `contains` and `equals`, so they
 * keep empty values too. `greaterThan` and `lessThan` leave the value itself out and keep no empty value.
 */
export type ColumnFilter =
  | { readonly kind: 'text'; readonly op: 'contains' | 'equals' | 'startsWith' | 'endsWith' | 'notContains' | 'notEquals'; readonly value: string }
  | { readonly kind: 'number'; readonly min?: number; readonly max?: number }
  | { readonly kind: 'compare'; readonly op: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan'; readonly value: number }
  | { readonly kind: 'date'; readonly from?: string; readonly to?: string }
  | RelativeFilter
  | { readonly kind: 'set'; readonly values: readonly Scalar[] }
  | { readonly kind: 'blank'; readonly blank: boolean };

/**
 * Dates that move with the day: the calendar cells of `unit` from `from` to `to`, both included, counted from the cell
 * that holds today, 0. This week is `week` 0 to 0, last month `month` -1 to -1, the last 30 days with today `day` -29 to
 * 0. A view keeps it as it is and asks a server for the two dates it stands for now (`relativeDates`), so a request
 * never holds one.
 */
export interface RelativeFilter {
  readonly kind: 'relative';
  readonly unit: BucketUnit;
  /** Whole numbers from -1000 to 1000, `from` not after `to`. */
  readonly from: number;
  readonly to: number;
}

/** One column condition of a filter tree. */
export interface FilterCondition {
  readonly kind: 'condition';
  /** A key of `ServerQuery.filters`: Grid sends a column id. */
  readonly key: string;
  readonly filter: ColumnFilter;
  /**
   * The exact complement of `filter`: every record it rejects, empty values included. A record passes either the
   * condition or its `not`, never both and never neither. In SQL, `NOT (...)` alone drops the null rows, so an adapter
   * takes them in as well.
   */
  readonly not?: boolean;
}

/** Conditions and nested groups, combined with AND or with OR. */
export interface FilterGroup {
  readonly kind: 'and' | 'or';
  readonly nodes: readonly FilterNode[];
}

export type FilterNode = FilterCondition | FilterGroup;

/** One level the server groups rows by: the whole value of a key, or with `unit` the calendar cell its date falls in, by `weekStart` and `calendarSystem` as `bucketStart` reads them. */
export interface GroupItem extends BucketOptions {
  readonly col: string;
  readonly unit?: BucketUnit;
}

/** The sort and filter for the server to apply. Keys are strings the consumer and the adapter agree on; Grid uses column ids. */
export interface ServerQuery {
  /** By priority. */
  readonly sort: readonly SortItem[];
  /** By key, combined with AND. */
  readonly filters: Readonly<Record<string, ColumnFilter>>;
  /** The zone whose dates a date filter compares. */
  readonly zone: string;
  /** A filter tree, combined with `filters` by AND. Present only when `QuerySupport.where` takes the whole tree. */
  readonly where?: FilterNode;
  /**
   * Text to find across the record, combined with the filters by AND: every whitespace-separated word of it must be
   * somewhere in the record, case ignored. Present only when `QuerySupport.search` is true.
   */
  readonly search?: string;
  /** Group levels, the outermost first. Present only when `QuerySupport.group` takes every one of them. */
  readonly group?: readonly GroupItem[];
  /** Records are asked for as a tree, a branch at a time. Present only when `QuerySupport.tree` is true. */
  readonly tree?: true;
  /**
   * The calculated columns the rest of the query names, each after those it is made of. Present only when
   * `QuerySupport.calculated` takes every one of them.
   */
  readonly calculated?: readonly CalculatedField[];
}

/** One group of a server's answer: a row that opens into the rows below it. */
export interface RowGroup {
  /** The value its records share; for a level with a `unit`, the first day of the calendar cell as `YYYY-MM-DD`. Null for records without one. */
  readonly value: Scalar;
  /** Records in the group that pass the filter, at every depth below it. */
  readonly count: number;
  /** How many groups of the next level are in it, when the server knows. Not read on the last level, where `count` says it. */
  readonly rows?: number;
  /** The group's totals, keyed and valued as `RowPage.totals`. Shown as sent. */
  readonly aggregates?: Aggregates;
}

/** The part of a grouped or tree query one window holds: the rows directly below `parent`. */
export interface RowBranch {
  /** `RowRequest.parent`. */
  readonly parent: readonly Scalar[];
  /** How many rows it holds, when the row above it said so. */
  readonly count?: number;
}

export interface RowRequest {
  readonly query: ServerQuery;
  /**
   * Present with `query.group` or `query.tree`: the path to the rows asked for, empty at the top. The first values are
   * those of `query.group`, one a level, and any after them are record ids of a tree, each the parent of the next.
   * `start` and `count` count the rows directly below the path. While it is shorter than `query.group` the answer is
   * `RowPage.groups` of the next level; from there on it is records.
   */
  readonly parent?: readonly Scalar[];
  /** Row index in the server's order for `query`, from 0. */
  readonly start: number;
  readonly count: number;
  /** The token of the previous page when that page ended exactly at `start`. Only the provider reads it. */
  readonly cursor?: unknown;
  readonly signal: AbortSignal;
}

export interface RowPage<R> {
  /** Rows from `start` in server order. May be fewer than `count`; the rest is asked for again. Empty when the answer is `groups`. */
  readonly records: readonly R[];
  /** The groups below `RowRequest.parent`, in server order, in place of `records`, while that path is shorter than `query.group`. */
  readonly groups?: readonly RowGroup[];
  /** With `query.tree`, how many children each of `records` has, in their order. A record without a number has none. */
  readonly children?: readonly number[];
  /** No rows follow. */
  readonly end: boolean;
  /** Continues from `start + records.length`. */
  readonly cursor?: unknown;
  /** Rows that pass the filter, only when the server knows the exact number. */
  readonly total?: number;
  /** The summary over every row that passes the filter, when the server computes it. */
  readonly totals?: Aggregates;
}

export interface PeriodRequest {
  /** Half-open, in wall-clock ms of `zone`. */
  readonly period: WallRange;
  readonly zone: string;
  readonly signal: AbortSignal;
}

export interface QuerySupport {
  /** Keys the server sorts by. */
  readonly sort: readonly string[];
  /** Most sort keys in one request. */
  readonly maxSort: number;
  /** Filters the server applies, by key. */
  readonly filter: Readonly<Record<string, readonly FilterSupport[]>>;
  /** What the server does with `ServerQuery.where`. Without it the server gets no tree at all. */
  readonly where?: WhereSupport;
  /**
   * The server applies `ServerQuery.search`. Without it the server gets no search text at all: an adapter written
   * before the key would ignore it and answer with rows that passed only the filters.
   */
  readonly search?: boolean;
  /** What the server groups by. Without it the server gets no `ServerQuery.group` and no `RowRequest.parent`, so an adapter written before them is asked what it always was. */
  readonly group?: GroupSupport;
  /** The server answers records a branch at a time (`ServerQuery.tree`). */
  readonly tree?: boolean;
  /** What the server does with `ServerQuery.calculated`. Without it nothing is sorted, filtered or grouped by a calculated column. */
  readonly calculated?: CalculatedSupport;
  /** What the server does with the later parts of a `PivotRequest`. Without it none of them is sent. */
  readonly pivot?: PivotSupport;
}

/** The parts of a pivot a server computes beside levels, aggregates, and filters. */
export interface PivotSupport {
  /** `PivotFieldLevel.keep`. Without it a pivot with a `keep` is not asked for. */
  readonly keep?: boolean;
  /** `PivotRequest.collapsedColumns`. Without it the server sends every line, and the component hides some. */
  readonly collapsedColumns?: boolean;
}

/** What a server groups rows by. */
export interface GroupSupport {
  /** By key, whether the server groups by the whole value (`'value'`) and by which calendar units. */
  readonly keys: Readonly<Record<string, readonly ('value' | BucketUnit)[]>>;
  /** Most levels in one request. */
  readonly depth: number;
}

/** The part of a filter tree a server applies. A condition's operators are its key's `QuerySupport.filter` list. */
export interface WhereSupport {
  readonly groups: readonly ('and' | 'or')[];
  /** Groups that may nest: 1 for a single group, 2 for a group inside a group. */
  readonly depth: number;
  /** The server applies `FilterCondition.not`. */
  readonly not?: boolean;
}

/** Why a server cannot apply a filter tree: the part it refuses, and the condition's key when one is to blame. */
export interface WhereRefusal {
  readonly kind: 'where' | 'key' | 'filter' | 'not' | 'group' | 'depth';
  readonly key?: string;
}

/**
 * The first part of `where` the server cannot apply, or null when it takes the whole tree. Without `support.where` the
 * tree is refused whole: an adapter written before it would ignore the key and answer with rows that passed only the
 * other filters.
 */
export function refuseWhere(where: FilterNode, support: QuerySupport | undefined): WhereRefusal | null {
  const w = support?.where;
  if (!w) return { kind: 'where' };
  const groups = new Set(w.groups);
  const walk = (node: FilterNode, depth: number): WhereRefusal | null => {
    if (node.kind === 'condition') {
      if (node.not && w.not !== true) return { kind: 'not', key: node.key };
      const ops = Object.hasOwn(support!.filter, node.key) ? support!.filter[node.key] : undefined;
      if (!ops?.length) return { kind: 'key', key: node.key };
      if (!ops.includes((node.filter.kind === 'text' ? node.filter.op : node.filter.kind) as FilterSupport)) return { kind: 'filter', key: node.key };
      return null;
    }
    if (!groups.has(node.kind)) return { kind: 'group' };
    if (depth > w.depth) return { kind: 'depth' };
    for (const child of node.nodes) {
      const refusal = walk(child, depth + 1);
      if (refusal) return refusal;
    }
    return null;
  };
  return walk(where, 1);
}

/** A text filter operator, or another filter kind. `relative` is not one: a server gets its dates as a `date` filter. */
export type FilterSupport = Extract<ColumnFilter, { kind: 'text' }>['op'] | Exclude<ColumnFilter['kind'], 'text' | 'relative'>;

export interface Connection<R> {
  /** Resolves after the first load is in the store, or at once for a range provider. */
  readonly ready: Promise<void>;
  /** The full load is in the store. Until then a computation across records (scheduling, totals, group counts) would be wrong. */
  readonly complete: boolean;
  /** The aggregates the server last sent with the full load, a save answer, or a push. Undefined until it sent some. */
  readonly aggregates: ServerAggregates | undefined;
  /**
   * A user edit (undo and redo too) came after the server computed `aggregates`: they arrived with an edit still
   * queued, or an edit followed. It turns true with the edit's store transaction and false with aggregates that arrive
   * when no edit is queued. A rejected save leaves it true.
   */
  readonly aggregatesStale: boolean;
  /** Called after the server sent aggregates. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Saves not yet answered. With `ConnectOptions.hold`, the records whose edits the server has not answered yet, held ones included. */
  readonly pending: number;
  /** Resolves when every queued save has been answered, or at once after `dispose`. With `hold` it waits for the save `flush` sent, not for edits still held. */
  idle(): Promise<void>;
  /**
   * With `hold`, sends every edit held so far as one `save`, one change a record, and resolves once the server has
   * answered. An edit made meanwhile is held for the next one. Rejects with the server's error when it refused the
   * whole save, and the edits stay held, so the app can send them again or `discard` them; `onReject` is called for
   * the records of a partial refusal only. Without `hold`, the same as `idle`.
   */
  flush(): Promise<void>;
  /**
   * Takes back every edit not sent yet, as one load, and drops it from undo history: each record shows what the server
   * last said about it, else its value from before the edits. A save in flight goes on, and its edits stay.
   */
  discard(): void;
  /**
   * Stops syncing. Queued saves are dropped (`pending` is 0) and never sent. The answer to a save already in flight is
   * ignored: a result is not loaded, and a rejection rolls nothing back and does not call `onReject`, so the store
   * keeps its optimistic edits and their undo history. Later loads and pushes are ignored too. Row and period requests
   * in flight are aborted, and their answers change nothing. Rows and periods asked for later ask the server nothing:
   * a row window stays empty, and `period` resolves.
   */
  dispose(): void;
  /** Aborts row and period requests in flight, forgets the rows and periods received, and asks again for what shows. The store keeps its records. */
  refresh(): void;
  /**
   * With `loadRows`: the rows of one query in server order. A new sort or filter is a new window; dispose the old one.
   * With `query.group` or `query.tree` a window holds the rows directly below one `branch`, the top one without it, so
   * a group that opens is a window of its own that asks for nothing but what shows of it.
   */
  rows?(query: ServerQuery, branch?: RowBranch): RowWindow;
  /**
   * With `loadRows`: one page as the server answers it. The store, the rows on screen and what is known of them stay as
   * they are, so an export can read past them. Rejects with the server's error, and after `dispose`.
   */
  loadRows?(request: RowRequest): Promise<RowPage<R>>;
  /** `ConnectOptions.getId`. */
  readonly getId?: (record: R) => Id;
  /**
   * With `loadPeriod`: `range` (half-open wall time of `zone`) shows. Asks only for the parts neither received nor in
   * flight; a new zone aborts and forgets them. A store record that overlaps an asked part but is missing from its
   * answer is removed: `overlaps` is the component's rule for picking the records a range shows, bound to its zone.
   * Resolves when the range has arrived, or its requests were aborted. Rejects when a part failed, which is asked for
   * again the next time it shows.
   */
  period?(range: WallRange, zone: string, overlaps: (record: R, range: WallRange) => boolean): Promise<void>;
}

/**
 * The rows of one server query, asked for in blocks of 100 as they show, one request at a time. Rows stay where they
 * landed: an edit never moves its row, a record the store removes leaves it, and a record shows on one row only.
 */
export interface RowWindow {
  /**
   * The server's `total` when it sent one; otherwise the received rows, plus one block of empty rows until the last
   * page. Records the store removed are not counted, and inserted ones are.
   */
  readonly length: number;
  /** `length` is the server's own count, not a guess that grows as pages arrive. */
  readonly counted: boolean;
  /** The last page arrived. */
  readonly end: boolean;
  /** The `totals` of this query's latest page that sent them. */
  readonly totals: Aggregates | undefined;
  /** `totals`, or a group row's count and aggregates, came from a page asked for while an edit was queued, or an edit followed. Changes with the edit's store transaction. */
  readonly totalsStale: boolean;
  /** The row's id, or undefined while the row has not arrived or is a group. */
  id(index: number): Id | undefined;
  /** The row's group, or undefined while the row has not arrived or is a record. */
  group(index: number): RowGroup | undefined;
  /** Children of the row's record, as `RowPage.children` said. 0 for any other row. */
  children(index: number): number;
  /** Where a record is, by id, or a group, by the JSON text of its path (`Row.key`). -1 when it has not arrived here. */
  indexOf(key: Id): number;
  /**
   * Why the request for the row's block failed: on its empty rows, or on every row of a block a rejected save marked
   * to be asked for again. Undefined otherwise.
   */
  error(index: number): unknown;
  /** Rows [start, end) are on screen: asks for the ones that have not arrived. */
  show(start: number, end: number): void;
  /** Asks again for failed rows on screen. */
  retry(): void;
  /** Shows a record a component added at `index`; later rows move down one. */
  insert(index: number, id: Id): void;
  /** Called after the rows change. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Aborts the request in flight and ignores its answer. */
  dispose(): void;
}

export interface ConnectOptions<R> {
  readonly getId: (record: R) => Id;
  /**
   * Which records this connection owns, for a store several sources load into. It saves an edit of its own records
   * only, and a load or a period of its own removes its own records only. Without it the connection owns every
   * record, which is one source on its own. Give every connection on a store one, together naming each record once:
   * a record two of them own is saved twice, and a record none owns is saved by none. Ids are the store's key, so
   * two sources that use the same id for different records need the app to tell them apart before they are stored.
   *
   * A record keeps the source it is in. A user transaction that would hand one to another source is refused with
   * `OwnerChangeError` before it commits, because the two servers cannot answer as one. The check reads the changes
   * as they stand when this connection's hook runs, so a `beforeCommit` hook the app adds after `connect` can still
   * write one. A load or a push is the server's own word and is never refused.
   */
  readonly owns?: (record: R) => boolean;
  /**
   * Keeps the user's edits until the app calls `flush` or `discard`, for a screen with a Save button. Undo and redo work
   * on held edits as on any other, and an edit undone before it was sent is never sent. Pushes, pages and `refresh` leave
   * a record with a held edit as the user sees it. Default false: each edit is saved as it is made.
   */
  readonly hold?: boolean;
  /** Called after a rejected save was rolled back, with the edits that were undone, as this connection saved them. */
  readonly onReject?: (error: unknown, reverted: readonly Transaction<R>[]) => void;
}

/**
 * Refuses a user transaction that would move a record from one source to another. Two servers cannot commit one
 * transaction together: whichever of them answers first, and whichever refuses, the record is left in one place
 * only by luck. The recipe in the message does it in two saves the app can see through.
 */
export class OwnerChangeError extends Error {
  readonly code = 'owner-change';
  readonly id: Id;
  constructor(id: Id) {
    super(`record ${String(id)} would change source in place, which two servers cannot commit together; add a copy to the new source, wait for that save, then remove the original`);
    this.name = 'OwnerChangeError';
    this.id = id;
  }
}

/** A user transaction and the part of it this connection saves. */
interface Queued<R> {
  readonly tx: Transaction<R>;
  readonly changes: readonly Change<R>[];
}

/** What two changes of one record in a row come to, or null when the second takes the first back. */
function join<R>(a: Change<R>, b: Change<R>): Change<R> | null {
  const { id, before } = a;
  const { after } = b;
  /** Where the record stood before `a`, when `a` or `b` moved it, and where it stands after `b`. */
  const from = a.from ?? (a.after === undefined ? a.index : b.from);
  const index = b.index ?? a.index;
  if (before === undefined) return after === undefined ? null : { id, after, ...(index !== undefined && { index }) };
  if (after === undefined) return { id, before, index: from ?? (b.index as number) };
  const moved = from !== undefined && from !== index;
  if (!moved && before === after) return null;
  return { id, before, after, ...(moved && { from, ...(index !== undefined && { index }) }) };
}

export function connect<R>(store: Store<R>, provider: DataProvider<R>, options: ConnectOptions<R>): Connection<R> {
  const { getId } = options;
  const owns = options.owns ?? (() => true);
  /** The part of `changes` this connection saves. A record keeps its source, so either end of a change answers. */
  const slice = (changes: readonly Change<R>[]): readonly Change<R>[] =>
    options.owns ? changes.filter((c) => owns((c.after ?? c.before) as R)) : changes;
  const unhook = options.owns
    ? store.beforeCommit((_draft, changes, origin) => {
        if (origin !== 'user') return;
        for (const c of changes) if (c.before !== undefined && c.after !== undefined && owns(c.before) !== owns(c.after)) throw new OwnerChangeError(c.id);
      })
    : undefined;
  const queue: Queued<R>[] = [];
  /** How many of `queue`, from its start, the save in flight carries. */
  let sent = 0;
  let flushing: Promise<void> = Promise.resolve();
  /** Whether a drain is running. One at a time: see `start`. */
  let draining = false;
  let disposed = false;
  const windows = new Set<OpenWindow>();
  /** User edits so far. Aggregates the server computed after the first `n` edits were saved are stale once `edits` passes `n`. */
  let edits = 0;
  /** The `n` the server's answer would reflect if asked now; -1 while an edit waits to be saved. */
  const seen = (): number => (queue.length ? -1 : edits);
  let aggregates: ServerAggregates | undefined;
  let aggregatesSeen = 0;
  const listeners = new Set<() => void>();
  const receive = (next: ServerAggregates | undefined, at: number): void => {
    if (disposed || !next) return;
    aggregates = next;
    aggregatesSeen = at;
    for (const l of [...listeners]) l();
  };

  const put = (d: Draft<R>, r: R): void => {
    const id = getId(r);
    if (d.get(id) === undefined) d.add(r);
    else d.update(id, () => r);
  };

  /** `answered`: records a save or a push spoke about while the request was away, whose values in its answer may be older. */
  const flights = new Set<{ readonly noWrite: Set<Id>; readonly noRemove: Set<Id>; readonly answered: Set<Id> }>();
  const touched = (ids: readonly Id[], set: 'noWrite' | 'noRemove' | 'answered'): void => {
    for (const f of flights) for (const id of ids) f[set].add(id);
  };

  /**
   * The server's last word on a record that still has an edit waiting to be saved, `undefined` when the server says
   * it is gone. An answer for such a record does not go on the screen, because the edit on its way is newer, and a
   * rollback puts this back instead of the value the edit started from, so a refused save lands on what the server
   * holds now. An entry goes as soon as the record has nothing queued.
   */
  const confirmed = new Map<Id, R | undefined>();
  /** `confirmed` as it was when the save in flight went out: once the server takes that save, those values are old. */
  let heard: ReadonlyMap<Id, R | undefined> = confirmed;
  const waiting = (): Set<Id> => new Set(queue.flatMap((q) => q.changes.map((c) => c.id)));
  /** Drops what the server said about records that have no edit waiting any more: the saves since are the truth. */
  const settle = (): void => {
    if (confirmed.size === 0) return;
    const queued = waiting();
    for (const id of confirmed.keys()) if (!queued.has(id)) confirmed.delete(id);
  };

  /** `refused`: ids about to be rolled back, remembered like a queued one so the rollback lands on the server's word. */
  const applyResult = (result: SaveResult<R>, refused?: ReadonlySet<Id>): void => {
    if (disposed) return;
    receive(result.aggregates, seen());
    const queued = waiting();
    const remember = (id: Id): boolean => queued.has(id) || refused?.has(id) === true;
    store.transact(
      (d) => {
        for (const r of result.records ?? []) {
          const id = getId(r);
          if (remember(id)) confirmed.set(id, r);
          else put(d, r);
        }
        for (const id of result.removed ?? []) {
          if (remember(id)) confirmed.set(id, undefined);
          else if (d.get(id) !== undefined) d.remove(id);
        }
      },
      { origin: 'load' },
    );
    const ids = [...(result.records ?? []).map(getId), ...(result.removed ?? [])];
    touched(ids, 'noWrite');
    touched(ids, 'answered');
  };

  const request = async <T>(signal: AbortSignal, call: () => Promise<T>, records: (answer: T) => readonly R[], removeIfAbsent?: (record: R) => boolean): Promise<T | null> => {
    if (disposed) return null;
    const flight = { noWrite: new Set(queue.flatMap((q) => q.changes.map((c) => c.id))), noRemove: new Set<Id>(), answered: new Set<Id>() };
    flights.add(flight);
    let answer: T;
    try {
      answer = await call();
    } catch (error) {
      if (signal.aborted) return null;
      throw error;
    } finally {
      flights.delete(flight);
    }
    if (signal.aborted || disposed) return null;
    const written: Id[] = [];
    const queued = waiting();
    store.transact((d) => {
      const sent = new Set<Id>();
      for (const r of records(answer)) {
        const id = getId(r);
        sent.add(id);
        if (queued.has(id) && !flight.answered.has(id)) confirmed.set(id, r);
        if (flight.noWrite.has(id)) continue;
        put(d, r);
        written.push(id);
      }
      if (!removeIfAbsent) return;
      for (const id of store.ids()) if (!sent.has(id) && !flight.noWrite.has(id) && !flight.noRemove.has(id) && owns(d.get(id) as R) && removeIfAbsent(d.get(id) as R)) d.remove(id);
    }, { origin: 'load' });
    touched(written, 'noRemove');
    return answer;
  };

  const loadRows = provider.loadRows?.bind(provider);
  const rows = (query: ServerQuery, branch?: RowBranch): RowWindow => {
    const parent = query.group || query.tree ? (branch?.parent ?? []) : undefined;
    const opened = openWindow<R>(
      {
        store,
        getId,
        seen,
        edits: () => edits,
        ...(parent && parent.length < (query.group?.length ?? 0) && { groupsBelow: parent }),
        ...(branch?.count !== undefined && { count: branch.count }),
        loadIntoStore: (start, count, cursor, signal) => request(signal, () => loadRows!({ query, ...(parent && { parent }), start, count, cursor, signal }), (page) => page.records),
      },
      () => windows.delete(opened),
    );
    windows.add(opened);
    return opened.window;
  };

  const loadPeriod = provider.loadPeriod?.bind(provider);
  let zone: string | undefined;
  const received: WallRange[] = [];
  let periods: { readonly range: WallRange; readonly done: Promise<void>; stop(replacement?: Promise<void>): void }[] = [];
  let shown: Parameters<typeof period> | undefined;

  const resetPeriods = (ask?: Parameters<typeof period>): void => {
    const stopped = periods;
    periods = [];
    received.length = 0;
    const replacement = ask && period(...ask);
    replacement?.catch(() => {});
    for (const p of stopped) p.stop(replacement);
  };

  function period(range: WallRange, z: string, overlaps: (record: R, range: WallRange) => boolean): Promise<void> {
    shown = [range, z, overlaps];
    if (z !== zone) {
      resetPeriods();
      zone = z;
    }
    for (const gap of gaps(range, [...received, ...periods.map((p) => p.range)])) {
      const controller = abortable();
      let stopped = false;
      let settle!: (replacement?: PromiseLike<void>) => void;
      let fail!: (error: unknown) => void;
      const done = new Promise<void>((resolve, reject) => {
        settle = resolve;
        fail = reject;
      });
      done.catch(() => {});
      const flight = {
        range: gap,
        done,
        stop(replacement?: Promise<void>) {
          stopped = true;
          controller.abort();
          settle(replacement);
        },
      };
      periods.push(flight);
      request(controller.signal, () => loadPeriod!({ period: gap, zone: z, signal: controller.signal }), (records) => records, (r) => overlaps(r, gap))
        .then(
          (answer) => {
            if (stopped) return;
            if (answer !== null) received.push(gap);
            settle();
          },
          (error) => {
            if (!stopped) fail(error);
          },
        )
        .finally(() => {
          periods = periods.filter((p) => p !== flight);
        });
    }
    return Promise.all(periods.filter((p) => p.range.from < range.to && p.range.to > range.from).map((p) => p.done)).then(() => {});
  }

  const reaskRolledBack = (reverted: readonly Queued<R>[]): void => {
    const ids = reverted.flatMap((q) => q.changes.map((c) => c.id));
    for (const w of windows) w.reask(ids);
    resetPeriods(shown);
  };

  /**
   * Rolls back this connection's part of each transaction, newest first, as one load. History loses exactly the
   * changes that were withdrawn: a transaction this connection saved whole leaves it, and one it shared with
   * another source stays with the other source's part, so the user's edit is still the one undo step it was and
   * undo takes back what the other source kept.
   */
  const revert = (items: readonly Queued<R>[]): void => {
    /** Records the save in flight still carries: they go back to what was sent. */
    const kept = waiting();
    for (const q of items) store.forget(q.tx, q.changes.map((c) => c.id));
    store.transact(
      (d) => {
        for (const q of [...items].reverse()) {
          for (const c of [...q.changes].reverse()) {
            // What the server last said about the record, else where the edit found it.
            const back = confirmed.has(c.id) && !kept.has(c.id) ? confirmed.get(c.id) : c.before;
            const exists = d.get(c.id) !== undefined;
            if (back === undefined) {
              if (exists) d.remove(c.id);
            } else if (exists && c.from === undefined) d.update(c.id, () => back);
            else {
              if (exists) d.remove(c.id);
              d.add(back, c.from ?? c.index);
            }
          }
        }
      },
      { origin: 'load' },
    );
  };

  /**
   * Sends an error thrown by code the app wrote to the page, the way an uncaught error gets there, so the app's
   * reporter sees it. The connection has no view of its own, and swallowing it would leave only silence.
   */
  const page = (err: unknown): void => {
    const host = globalThis as { reportError?: (e: unknown) => void; queueMicrotask?: (fn: () => void) => void };
    if (typeof host.reportError === 'function') host.reportError(err);
    else host.queueMicrotask?.(() => { throw err; });
  };

  /** Tells the app a save was refused. A throw from its handler is the app's fault, not a failed save. */
  const told = (error: unknown, reverted: readonly Transaction<R>[]): void => {
    try {
      options.onReject?.(error, reverted);
    } catch (err) {
      page(err);
    }
  };

  /**
   * Takes back the records a save named as refused: their part of that save, and the edits still queued for them,
   * which leave the queue unsent. Every other queued edit goes on. Each refusal reaches `onReject` with its own
   * record's part only. A record another record names (a parent, a dependency) is not followed: the connection
   * cannot know which fields hold an id, so a server that must undo more than the record it names throws instead.
   */
  const refuse = (answered: readonly Queued<R>[], refused: readonly SaveRefusal[]): void => {
    const ids = new Set(refused.map((r) => r.id));
    const part = (q: Queued<R>): Queued<R> | undefined => {
      const changes = q.changes.filter((c) => ids.has(c.id));
      return changes.length ? { tx: q.tx, changes } : undefined;
    };
    const items = [...answered, ...queue].map(part).filter((q): q is Queued<R> => q !== undefined);
    if (items.length === 0) return;
    const rest = queue.map((q) => ({ tx: q.tx, changes: q.changes.filter((c) => !ids.has(c.id)) })).filter((q) => q.changes.length > 0);
    queue.length = 0;
    queue.push(...rest);
    revert(items);
    reaskRolledBack(items);
    for (const r of refused) {
      const mine = items.map((q) => ({ ...q.tx, changes: q.changes.filter((c) => c.id === r.id) })).filter((tx) => tx.changes.length > 0);
      if (mine.length) told(r.error, mine);
    }
  };

  /** Takes in the answer to the save that carried `items`, the first ones of the queue. */
  const accept = (items: readonly Queued<R>[], result: SaveResult<R>): void => {
    queue.splice(0, items.length);
    sent = 0;
    if (disposed) return;
    const carried = new Set(items.flatMap((q) => q.changes.map((c) => c.id)));
    touched([...carried], 'answered');
    try {
      // A refusal speaks for the save it answers: an id this save did not carry is not one of its records.
      const refused = (result.refused ?? []).filter((r) => carried.has(r.id));
      for (const id of carried) if (heard.has(id) && confirmed.get(id) === heard.get(id) && !refused.some((r) => r.id === id)) confirmed.delete(id);
      applyResult(result, refused.length ? new Set(refused.map((r) => r.id)) : undefined);
      if (refused.length) refuse(items, refused);
      settle();
    } catch (err) {
      page(err);
    }
  };

  /**
   * Only a `save` that rejects is a failed save. Everything after it is the connection's own work and the app's
   * handlers: a throw there reaches the page, and the queue goes on, because the server has already answered.
   */
  const drain = async (): Promise<void> => {
    for (;;) {
      // Looked at and cleared in one synchronous step, so an edit that arrives after this look always finds
      // `draining` false and starts a drain of its own. Clearing it any later, from a `finally` or a `.finally`
      // on the promise, leaves a gap of microtasks in which an edit starts nothing and waits for ever.
      if (!queue.length || disposed) {
        draining = false;
        return;
      }
      const next = queue[0] as Queued<R>;
      let result: SaveResult<R>;
      sent = 1;
      heard = new Map(confirmed);
      try {
        result = await provider.save(next.changes);
      } catch (error) {
        const reverted = queue.splice(0);
        sent = 0;
        if (disposed) {
          draining = false;
          return;
        }
        // Guarded like the answer path: a throw from the app's own code, a hook on the rollback included, must not
        // leave the drain rejected with `draining` still set and no one to start the next one.
        try {
          revert(reverted);
          settle();
          reaskRolledBack(reverted);
        } catch (err) {
          page(err);
        }
        told(error, reverted.map((q) => ({ ...q.tx, changes: q.changes })));
        continue;
      }
      accept([next], result);
    }
  };

  /** By record, what the queued edits `items` come to. Null for a record they leave as it was. */
  const net = (items: readonly Queued<R>[], only?: ReadonlySet<Id>): Map<Id, Change<R> | null> => {
    const out = new Map<Id, Change<R> | null>();
    for (const q of items) {
      for (const c of q.changes) {
        if (only && !only.has(c.id)) continue;
        const was = out.get(c.id);
        out.set(c.id, was ? join(was, c) : c);
      }
    }
    return out;
  };

  /**
   * Drops the held edits of records that are back where they started, such as an edit and its undo: the server has
   * nothing to save for them. What it said about such a record meanwhile shows at once, since nothing is newer now.
   */
  const prune = (ids: ReadonlySet<Id>): void => {
    const held = queue.splice(sent);
    const gone = new Set([...net(held, ids)].flatMap(([id, c]) => (c === null ? [id] : [])));
    queue.push(...(gone.size ? held.map((q) => ({ tx: q.tx, changes: q.changes.filter((c) => !gone.has(c.id)) })).filter((q) => q.changes.length > 0) : held));
    const queued = waiting();
    const said = [...gone].filter((id) => confirmed.has(id) && !queued.has(id)).map((id) => [id, confirmed.get(id)] as const);
    settle();
    if (!said.length) return;
    store.transact(
      (d) => {
        for (const [id, r] of said) {
          if (r !== undefined) put(d, r);
          else if (d.get(id) !== undefined) d.remove(id);
        }
      },
      { origin: 'load' },
    );
  };

  /** Sends the held edits as one save. A rejection leaves them held, with those made since. */
  const sendHeld = async (): Promise<void> => {
    if (disposed || !queue.length) return;
    const items = [...queue];
    sent = items.length;
    heard = new Map(confirmed);
    let result: SaveResult<R>;
    try {
      result = await provider.save([...net(items).values()].filter((c) => c !== null));
    } catch (error) {
      sent = 0;
      if (disposed) return;
      prune(waiting());
      throw error;
    }
    accept(items, result);
  };

  /**
   * One drain at a time. An edit the app makes from `onReject`, or from a subscriber answering a `load`, arrives
   * while the queue is empty; without this it would start a second drain beside the running one and both would send
   * the same save. `flushing` stays the one promise that covers all of it, so `idle()` waits for the whole run.
   */
  const start = (): void => {
    if (options.hold || draining || !queue.length || disposed) return;
    draining = true;
    flushing = drain();
  };

  const unsubscribeStore = store.subscribe((tx) => {
    // A transaction that only carries `meta` changed no record: there is nothing to save, and an empty `save` would
    // count as a pending edit the server never answers.
    if (tx.origin === 'load' || disposed || tx.changes.length === 0) return;
    const changes = slice(tx.changes);
    if (changes.length === 0) return;
    touched(changes.map((c) => c.id), 'noWrite');
    queue.push({ tx, changes });
    edits++;
    if (options.hold) prune(new Set(changes.map((c) => c.id)));
    start();
  });
  const unsubscribePush = provider.subscribe?.(applyResult);

  let complete = false;
  const ready = !provider.load ? Promise.resolve() : provider.load().then((loaded) => {
    if (disposed) return;
    const records = 'records' in loaded ? loaded.records : loaded;
    // Asked for before any edit, so it reflects none.
    if ('records' in loaded) receive(loaded.aggregates, 0);
    const keep = new Set(records.map(getId));
    /** Records edited before the load arrived keep the edit, which is still on its way. */
    const queued = waiting();
    store.transact(
      (d) => {
        for (const id of store.ids()) if (!keep.has(id) && !queued.has(id) && owns(d.get(id) as R)) d.remove(id);
        for (const r of records) {
          if (queued.has(getId(r))) confirmed.set(getId(r), r);
          else put(d, r);
        }
      },
      { origin: 'load' },
    );
    complete = true;
  });

  const idle = async (): Promise<void> => {
    // A drain that ends can be followed at once by another, for an edit the app made from `onReject`. Wait until
    // awaiting the current one leaves no newer one behind.
    for (let seen = flushing; !disposed; seen = flushing) {
      await seen;
      if (flushing === seen) return;
    }
  };

  return {
    ready,
    get complete() {
      return complete;
    },
    get pending() {
      return options.hold ? waiting().size : queue.length;
    },
    get aggregates() {
      return aggregates;
    },
    get aggregatesStale() {
      return aggregatesSeen !== edits;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    idle,
    flush() {
      if (!options.hold) return idle();
      const run = flushing.then(sendHeld);
      flushing = run.catch(() => {});
      return run;
    },
    discard() {
      const items = queue.splice(sent);
      if (!items.length) return;
      revert(items);
      settle();
      reaskRolledBack(items);
    },
    dispose() {
      disposed = true;
      queue.length = 0;
      unsubscribeStore();
      unhook?.();
      unsubscribePush?.();
      listeners.clear();
      for (const w of [...windows]) w.window.dispose();
      resetPeriods();
    },
    refresh() {
      for (const w of windows) w.reset();
      resetPeriods(shown);
    },
    ...(loadRows && { rows, getId, loadRows: async (request: RowRequest) => {
      if (disposed) throw new Error('the connection is disposed');
      return loadRows(request);
    } }),
    ...(loadPeriod && { period }),
  };
}

function gaps(range: WallRange, covered: readonly WallRange[]): WallRange[] {
  const out: WallRange[] = [];
  let from = range.from;
  for (const c of [...covered].sort((a, b) => a.from - b.from)) {
    if (c.to <= from || c.from >= range.to) continue;
    if (c.from > from) out.push({ from, to: c.from });
    from = c.to;
  }
  if (from < range.to) out.push({ from, to: range.to });
  return out;
}
