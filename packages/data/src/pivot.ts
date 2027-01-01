/**
 * Headless pivot: records grouped on a row axis and a column axis of value
 * and date levels, aggregated per cell. Totals and subtotals are the shorter paths of each axis, not separate fields.
 */
import type { WallRange, WallTime } from '@flowact/recurrence';
import { bucketEnd, bucketStart, rangeIndex, rangesOf, type BucketAggregate, type BucketBy, type BucketOptions, type BucketUnit } from './bucket.ts';
import { aggregate, orderBy, type Aggregates, type GroupLevel, type Scalar } from './rows.ts';

/** One level of a pivot axis. The first level of an axis is the outermost. */
export type PivotLevel<R> =
  | ({ readonly kind: 'value' } & Omit<GroupLevel<R>, 'label'>)
  | {
      readonly kind: 'date';
      /** Wall-clock ms grouped by. Null is an empty date, undefined an unreadable one. */
      readonly time: (record: R) => WallTime | null | undefined;
      /** `BucketBy`, or a calendar unit without `range`, which makes only the cells that hold a value. */
      readonly by: BucketBy | (BucketOptions & { readonly unit: BucketUnit });
    };

export interface PivotQuery<R> {
  readonly rows: readonly PivotLevel<R>[];
  readonly columns: readonly PivotLevel<R>[];
  /** Without it, or empty, a cell has only its record `count`. */
  readonly values?: readonly BucketAggregate<R>[];
  /** Cap on row lines times column lines. Default 1,000,000. */
  readonly maxCells?: number;
}

/**
 * A member of a level: a value, a date cell, or a date outside every cell, empty, or unreadable. `others` stands for the
 * members a level with `PivotKeep` leaves out, and comes last.
 */
export type PivotMember =
  | { readonly kind: 'value'; readonly value: Scalar }
  | ({ readonly kind: 'bucket' } & WallRange)
  | { readonly kind: 'outside' | 'empty' | 'unreadable' | 'others' };

export interface PivotCell {
  /** Records in the cell. */
  readonly count: number;
  /** By `values` key. */
  readonly aggregates: Aggregates;
}

export interface PivotResult {
  readonly kind: 'pivot';
  /** Row axis lines in preorder. The path [] is the total line, a path shorter than the axis a subtotal. */
  readonly rows: readonly (readonly PivotMember[])[];
  readonly columns: readonly (readonly PivotMember[])[];
  /** cells[i][j] holds the records in both rows[i] and columns[j]. Every cell without records is one shared object. */
  readonly cells: readonly (readonly PivotCell[])[];
}

/** The pivot has more cells than `query.maxCells`. `derivePivot` throws it before it makes any cell. */
export class PivotSizeError extends RangeError {
  readonly code = 'pivot-size';
  readonly maxCells: number;
  constructor(maxCells: number) {
    super(`pivot has more than ${maxCells} cells`);
    this.name = 'PivotSizeError';
    this.maxCells = maxCells;
  }
}

const DAY = 86_400_000;
/** After the date cells, in this order. */
const SPECIAL = ['outside', 'empty', 'unreadable'] as const;

/** The key of the member that stands for those left out. No value is equal to it. */
export const OTHERS = Symbol('others');
/** A member's key in its level: the value of a value level, the cell start or the special kind of a date level. */
export type Key = Scalar | typeof OTHERS;

export interface Level<R> {
  readonly key: (record: R) => Key;
  readonly member: (key: Key) => PivotMember;
  /** Members under every parent line, with records or not, in order. */
  readonly fixed: readonly Key[];
  readonly isFixed: (key: Key) => boolean;
  /** Order of the other members, after the fixed ones. */
  readonly compare: (a: Key, b: Key) => number;
}

export interface Axis<R> {
  readonly levels: readonly Level<R>[];
  /** tail[d]: lines in a subtree at depth d without records, capped at maxCells + 1. tail[0] is the axis's fixed lines. */
  readonly tail: readonly number[];
}

type Special = (typeof SPECIAL)[number];
const rank = (k: Key): number => SPECIAL.indexOf(k as Special);
const compareDate = (a: Key, b: Key): number => rank(a) - rank(b) || (a as number) - (b as number);

/** Throws RangeError for a bad setting. Range cells stop after `limit`. */
function levelOf<R>(level: PivotLevel<R>, limit: number): Level<R> {
  if (level.kind === 'value') {
    const fixed = level.order ?? [];
    const listed = new Set(fixed);
    if (listed.size < fixed.length) throw new RangeError('pivot level order lists a value twice');
    return { key: level.value, member: (value) => ({ kind: 'value', value: value as Scalar }), fixed, isFixed: (k) => listed.has(k as Scalar), compare: orderBy(level.compare) as Level<R>['compare'] };
  }
  const { time, by } = level;
  /** Number keys are cell starts; `endOf` gives the end. String keys are the special kinds. */
  const dated = (fixed: readonly Key[], isFixed: (k: Key) => boolean, cell: (t: number) => Key, endOf: (from: number) => number): Level<R> => ({
    key: (r) => {
      const t = time(r);
      return t === null ? 'empty' : t === undefined || !Number.isFinite(t) ? 'unreadable' : cell(t);
    },
    member: (k) => (typeof k === 'number' ? { kind: 'bucket', from: k as WallTime, to: endOf(k) as WallTime } : { kind: k as Special }),
    fixed,
    isFixed,
    compare: compareDate,
  });
  if ('unit' in by && 'ranges' in by) throw new RangeError('pivot date level takes unit or ranges, not both');
  // `range: undefined` type-checks against the unit-only member, so it means no range.
  if ('ranges' in by || ('range' in by && by.range !== undefined)) {
    const cells = rangesOf(by, limit);
    // The cell covering range.to must be in bucket range even when the list stops early.
    if ('range' in by && by.range.from < by.range.to) bucketEnd(by.unit, (by.range.to - 1) as WallTime, by);
    return dated(
      cells.map((c) => c.from),
      (k) => typeof k === 'number',
      (t) => {
        const i = rangeIndex(cells, t);
        return i < 0 ? 'outside' : cells[i]!.from;
      },
      (from) => cells[rangeIndex(cells, from)]!.to,
    );
  }
  const { unit } = by;
  bucketStart(unit, 0 as WallTime, by);
  const ends = new Map<number, number>();
  const startOf = (t: number): Key => {
    try {
      const from = bucketStart(unit, t as WallTime, by);
      if (!ends.has(from)) ends.set(from, bucketEnd(unit, from, by));
      return from;
    } catch (error) {
      if (error instanceof RangeError) return 'unreadable';
      throw error;
    }
  };
  // A cell start depends only on the day, so calendar systems call Intl once per distinct day.
  const byDay = new Map<number, Key>();
  return dated(
    [],
    () => false,
    (t) => {
      const day = Math.floor(t / DAY);
      let k = byDay.get(day);
      if (k === undefined) byDay.set(day, (k = startOf(t)));
      return k;
    },
    (from) => ends.get(from)!,
  );
}

function axisOf<L extends PivotLevel<R>, R>(levels: readonly L[], maxCells: number, as: (level: Level<R>, given: L) => Level<R>): Axis<R> {
  const ls = levels.map((l) => as(levelOf(l, maxCells + 1), l));
  const tail = [1];
  for (let d = ls.length - 1; d >= 0; d--) tail.unshift(Math.min(1 + ls[d]!.fixed.length * tail[0]!, maxCells + 1));
  return { levels: ls, tail };
}

/** Checks the query. `as` gives each level another form. Not public. */
export function compile<R, L extends PivotLevel<R> = PivotLevel<R>>(query: PivotQuery<R> & { readonly rows: readonly L[]; readonly columns: readonly L[] }, as: (level: Level<R>, given: L) => Level<R> = (level) => level) {
  const maxCells = query.maxCells ?? 1_000_000;
  // A safe integer keeps the cap maxCells + 1 exact.
  if (!Number.isSafeInteger(maxCells) || maxCells < 1) throw new RangeError(`maxCells must be a positive safe integer: ${maxCells}`);
  const values = query.values ?? [];
  if (new Set(values.map((v) => v.key)).size < values.length) throw new RangeError('pivot values repeat a key');
  const rows = axisOf(query.rows, maxCells, as);
  const columns = axisOf(query.columns, maxCells, as);
  return { maxCells, values, rows, columns, fixedCells: rows.tail[0]! * columns.tail[0]! };
}

/**
 * Cells the query makes with no records. Exact up to `maxCells`; above it, some number larger than `maxCells`.
 * Throws the RangeError `derivePivot` throws for a bad setting.
 */
export function pivotFixedCells<R>(query: PivotQuery<R>): number {
  return compile(query).fixedCells;
}

interface Node<R> {
  readonly children: Map<Key, Node<R>>;
  /** Row axis only: by column node, the records in both, in input order. */
  readonly cells: Map<Node<R>, R[]>;
}

const node = <R>(): Node<R> => ({ children: new Map(), cells: new Map() });

/** The record's node at each depth, the root first, by the given keys instead of the levels' own when there are some. */
function pathOf<R>(root: Node<R>, levels: readonly Level<R>[], record: R, keys: readonly Key[] | undefined): Node<R>[] {
  const out = [root];
  let n = root;
  for (let d = 0; d < (keys ?? levels).length; d++) {
    const k = keys ? keys[d]! : levels[d]!.key(record);
    let c = n.children.get(k);
    if (!c) n.children.set(k, (c = node()));
    out.push((n = c));
  }
  return out;
}

/**
 * Lines of the subtree at `n`, walking only members with records; each fixed member without records counts `tail`.
 * O(nodes), however many fixed members a level has. Every term is non-negative, so rounding above 2^53 never brings
 * a count over `maxCells` back under it.
 */
function lineCount<R>(n: Node<R>, axis: Axis<R>, depth: number): number {
  const level = axis.levels[depth];
  if (!level) return 1;
  let sum = 1;
  let fixedLeft = level.fixed.length;
  for (const [k, c] of n.children) {
    if (level.isFixed(k)) fixedLeft--;
    sum += lineCount(c, axis, depth + 1);
  }
  return sum + fixedLeft * axis.tail[depth + 1]!;
}

interface Line<R> {
  readonly path: readonly PivotMember[];
  /** Undefined under a fixed member without records. */
  readonly node: Node<R> | undefined;
}

function linesOf<R>(root: Node<R>, levels: readonly Level<R>[]): Line<R>[] {
  const out: Line<R>[] = [];
  const walk = (n: Node<R> | undefined, path: readonly PivotMember[]): void => {
    out.push({ path, node: n });
    const level = levels[path.length];
    if (!level) return;
    const keys = n ? [...level.fixed, ...[...n.children.keys()].filter((k) => !level.isFixed(k)).sort(level.compare)] : level.fixed;
    for (const k of keys) walk(n?.children.get(k), [...path, level.member(k)]);
  };
  walk(root, []);
  return out;
}

/**
 * Reads the records once. O(n(a+b)) to place n records on a row and b column levels, then one aggregate per cell
 * with records. Throws RangeError for a bad setting and PivotSizeError over `maxCells`, both before any cell is made.
 */
export function derivePivot<R>(records: Iterable<R>, query: PivotQuery<R>): PivotResult {
  return deriveCells(records, compile(query));
}

/** The keys of each record on an axis, in input order: fewer than the levels for one no member there holds, null for one left out of the pivot. */
export type Paths = readonly (readonly Key[] | null)[] | undefined;

/** The pivot of a compiled query. Not public. */
export function deriveCells<R>(records: Iterable<R>, { maxCells, values, rows, columns, fixedCells }: ReturnType<typeof compile<R>>, rowKeys?: Paths, colKeys?: Paths): PivotResult {
  if (fixedCells > maxCells) throw new PivotSizeError(maxCells);
  const rowRoot = node<R>();
  const colRoot = node<R>();
  let i = -1;
  for (const r of records) {
    i++;
    if (rowKeys?.[i] === null || colKeys?.[i] === null) continue;
    const rowPath = pathOf(rowRoot, rows.levels, r, rowKeys?.[i] ?? undefined);
    const colPath = pathOf(colRoot, columns.levels, r, colKeys?.[i] ?? undefined);
    for (const rn of rowPath) {
      for (const cn of colPath) {
        const list = rn.cells.get(cn);
        if (list) list.push(r);
        else rn.cells.set(cn, [r]);
      }
    }
  }
  if (lineCount(rowRoot, rows, 0) * lineCount(colRoot, columns, 0) > maxCells) throw new PivotSizeError(maxCells);
  const rowLines = linesOf(rowRoot, rows.levels);
  const colLines = linesOf(colRoot, columns.levels);
  let empty: PivotCell | undefined;
  return {
    kind: 'pivot',
    rows: rowLines.map((l) => l.path),
    columns: colLines.map((l) => l.path),
    cells: rowLines.map(({ node: rn }) =>
      colLines.map(({ node: cn }) => {
        const list = cn && rn?.cells.get(cn);
        return list ? { count: list.length, aggregates: aggregate(values, list, 0) } : (empty ??= { count: 0, aggregates: aggregate(values, [], 0) });
      }),
    ),
  };
}
