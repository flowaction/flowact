/**
 * The Grid's pivot view: the `pivot` option checked against the
 * columns once, then each `derivePivot` result laid out as grid columns, body rows, a total row, and header bands.
 * DOM-free: the grid draws the view.
 */
import {
  bucketEnd,
  bucketStart,
  derivePivot,
  pivotFixedCells,
  PivotSizeError,
  type AggregateFn,
  type BucketAggregate,
  type BucketOptions,
  type BucketUnit,
  type ColumnFilter,
  type ComputeResult,
  type Expression,
  type FieldAggregate,
  type FilterNode,
  type PivotCell,
  type PivotFieldLevel,
  type PivotKeep,
  type PivotMember,
  type PivotRequest,
  type PivotResult,
  type PivotTopLevel,
  type PivotTopQuery,
  type Row,
  type Scalar,
} from '@flowact/data';
import type { Cell, MergeRange, Sheet, SheetRow } from '@flowact/export';
import type { WallRange, WallTime } from '@flowact/recurrence';
import { type DateTextOptions, type TimeField, type TimeValue } from '@flowact/time';
import type { DurationUnits } from '@flowact/time-editor';
import type { CalculatedValue, Calculation } from './calculated.ts';
import { normalizeState, optionText, resolveColumn, timeOf, timeText, type Column, type ColumnDef, type ColumnSetting, type ColumnState, type LocalText } from './columns.ts';
import { pivotCalendar, unitText } from './group.ts';
import { DEFAULT_MESSAGES, type GridMessages } from './messages.ts';
import type { PivotFoldEngine } from './parts/pivot-folds.ts';
import type { PivotTopEngine } from './parts/pivot-top.ts';
import { pivotRows } from './parts/pivot.ts';
import { bold, dateCell, MAX_LEVEL, PX_PER_CHAR, text, type SheetFormat } from './sheet.ts';

export interface GridPivot {
  /** Row axis levels, the outermost first. */
  readonly rows: readonly GridPivotLevel[];
  /** Column axis levels, the outermost first. */
  readonly columns: readonly GridPivotLevel[];
  /** Each cell's aggregates, one grid column each under every column line. Without it, or empty, a cell shows its record count. */
  readonly values?: readonly GridPivotValue[];
  /** Values made out of aggregates, as in `sum([Revenue]) / sum([Hours])`, after `values`. The grid needs `calculatedColumns`. */
  readonly calculated?: readonly CalculatedValue[];
}

/**
 * A column id groups by the column's value, and so does an object with the column alone. Another object groups the dates
 * of a `time` or `type: 'date'` column by a calendar unit (`weekStart` 0 is Sunday, default 1), or by the given ranges.
 * `keep` shows a part of the members, with `gridPivotTop`.
 */
export type GridPivotLevel =
  | string
  | { readonly column: string; readonly keep?: GridPivotKeep }
  | { readonly column: string; readonly unit: BucketUnit; readonly weekStart?: number; readonly keep?: GridPivotKeep }
  | { readonly column: string; readonly ranges: readonly WallRange[]; readonly keep?: GridPivotKeep };

/** The members of a level that show under each of its parents: the largest or the smallest by one of the pivot's values. */
export interface GridPivotKeep extends Omit<PivotKeep, 'by'> {
  /**
   * What they are ranked by: an index in `values`, and after those in `calculated`. Default 0, and the record count in a
   * pivot without values. A value with a `show` ranks by its aggregate, which the share is made of.
   */
  readonly by?: number;
}

export interface GridPivotValue {
  readonly column: string;
  /** `'own'` is the column's own `aggregate` function over a cell's records. The grid computes it: a server is not asked for a pivot that has one. */
  readonly fn: AggregateFn | 'countUnique' | 'own';
  /**
   * Shows the aggregate as a share of the pivot's total, of its row's total, or of its column's total, in place of
   * itself: a cell of 0.25 reads `25%`. Empty where that total is empty or 0. Or as a running total, for `sum` and
   * `count`: the cell with those above it (`down`) or before it (`across`) under the same parent, in the order of the
   * members. Neither for a date column's `min` and `max`.
   */
  readonly show?: PivotShow;
}

/** What a pivot value is a share of, or the way its running total goes. */
export type PivotShow = 'percent-of-total' | 'percent-of-row' | 'percent-of-column' | 'running-total-down' | 'running-total-across';
/** What an aggregate can show as: a date is no share of anything, and only sums and counts add up. */
export const showsOf = (date: boolean, fn: GridPivotValue['fn']): readonly PivotShow[] =>
  date && fn !== 'count' && fn !== 'countUnique'
    ? []
    : ['percent-of-total', 'percent-of-row', 'percent-of-column', ...(fn === 'sum' || fn === 'count' ? (['running-total-down', 'running-total-across'] as const) : [])];

declare const engineBrand: unique symbol;
/** The `pivotEngine` option's type, a function whose shape is internal: `gridPivot` is its one value. */
export type GridPivotEngine = ((internal: never) => unknown) & { readonly [engineBrand]: true };
/**
 * The `pivotEngine` option, which `pivot` needs: the pivot code and `@flowact/data`'s `derivePivot`
 * reach a bundle only through this import.
 */
export const gridPivot = pivotPlan as unknown as GridPivotEngine;

declare const partBrand: unique symbol;
/** What `gridPivotWith` adds to the engine, whose shape is internal: `gridPivotTop` and `gridPivotFolds` are two. */
export type GridPivotPart = { readonly [partBrand]: true };

/**
 * `gridPivot` with parts, each of which reaches a bundle only through its import: `gridPivotTop` for
 * `GridPivotLevel` `keep`, and `gridPivotFolds` for column groups that fold. Make it once, outside the render of a
 * component: another engine makes another grid.
 */
export const gridPivotWith = (...parts: readonly GridPivotPart[]): GridPivotEngine =>
  ((pivot: GridPivot, defs: readonly ColumnDef<unknown>[], context: PlanContext) => pivotPlan(pivot, defs, Object.assign({}, context, ...(parts as readonly object[])) as PlanContext)) as unknown as GridPivotEngine;

/** A date cell of a pivot's time axis: its start, and its value on each line of `PivotSeries.series`. */
export interface PivotPoint {
  readonly time: TimeValue;
  /** Null where the cell has no value: an empty cell's min, max, or avg. */
  readonly values: readonly (number | null)[];
}

/**
 * A pivot's cells over time, as plain data for a chart: `@flowact/chart` draws it as
 * `{ kind: 'values', ...grid.getPivotSeries() }`. The time axis is the outermost row level when it groups dates, else the
 * outermost column level when it does; without either it has no points.
 */
export interface PivotSeries {
  /** A point per date cell of the time axis, in time order. Lines with an empty, unreadable, or outside date have none. */
  readonly records: readonly PivotPoint[];
  /** A point's date cell start, date-only unless a `ranges` cell starts at a time of day. */
  readonly time: Pick<TimeField<PivotPoint>, 'read'>;
  /**
   * A line per member of the other axis's outermost level, then one for its total, each times each value that is not a
   * date column's min or max. Named by the member or `messages.total`, then the value header, as the grid heads them.
   */
  readonly series: readonly { readonly label: string; value(point: PivotPoint): number | null }[];
}

/** No pivot shown, or no time axis. */
export const NO_SERIES: PivotSeries = { records: [], time: { read: () => null }, series: [] };

/** Column id of the pivot's row header column. */
export const PIVOT_ROWS = 'fs-pivot-rows';
/** The cap on row lines times column lines: `derivePivot`'s default. */
export const MAX_CELLS = 1_000_000;

/** A row line of a pivot result: the record a pivot row shows. */
export interface PivotLine {
  /** The JSON array of the path's member keys: a value, a date cell's start, or a special member's kind. */
  readonly id: string;
  /** The subtotal line above it, null on the outermost row level and for the total line. */
  readonly parent: string | null;
  /** Its place in the result, what the row header sorts by. Null for a special member or an empty value, which sort last both ways. */
  readonly order: number | null;
  readonly label: string;
  /** By column line of the result. */
  readonly cells: readonly PivotCell[];
  /** Value `k` in column line `j`. On the line, since the grid keeps the columns of one view over the lines of the next. */
  readonly read: (j: number, k: number) => number | null;
  /** The line for the members a level leaves out, which sorts last by any column. */
  readonly rest?: true;
}

/** A header cell over grid columns [from, to). */
export interface PivotBand {
  readonly from: number;
  readonly to: number;
  readonly label: string;
  /** Of a pivot with `gridPivotFolds`: the id of a column line that can have lines under it, and whether it shows with any. */
  readonly id?: string;
  readonly filled?: boolean;
}

export interface PivotView {
  /** The row header column, then each column line's value columns: a line's children before it, the total last. */
  readonly columns: readonly Column<PivotLine>[];
  /** Identity of `columns` and `bands`: views with the same key lay out the same headers. */
  readonly key: string;
  /** Body rows, a subtotal line above its children. */
  readonly lines: readonly PivotLine[];
  /** The total line as the summary row, when the row axis has levels. Without, the total line is the one body row. */
  readonly total: PivotLine | null;
  /** Header rows above the value headers, one per column level, each band in column order. */
  readonly bands: readonly (readonly PivotBand[])[];
  /**
   * The column state for these columns: `next`'s sort and settings of the columns shown, pinned ones in its order and
   * unpinned ones in view order, none hidden; its filters for the grid's columns. The pins and sort `next` gives columns
   * this view lacks stay in it, in their places, and so do the widths a user gave them, for the view that shows them again.
   */
  settle(next: ColumnState | undefined): ColumnState;
  /** `state.columns`, with those under a folded column line as hidden ones. */
  shown(state: ColumnState): readonly ColumnSetting[];
  /**
   * `bands` over the columns as shown, by display index from `at`: each band split into runs of adjacent columns on one
   * side, and on a pinned side an empty band over each gap, since pinned bands sit in line.
   */
  place(at: (id: string) => number, left: number, right: number): readonly (readonly PivotBand[])[];
  /**
   * The view as the grid shows it, for `gridSheet`: a row per band row, `shown.bands` merged over their columns, the bold
   * header row, the body rows in `shown.rows` order with their tree level, and the bold total line. A row header cell
   * holds the line's label; a value cell holds the aggregate as a value, a date column's min or max as a date cell.
   */
  sheet(shown: PivotShown, format: SheetFormat): Sheet;
  /** The cells over time, read from the result as laid out: a server's values as sent. */
  series(): PivotSeries;
  /**
   * The conditions of a cell's members, to be ANDed with the view's own filters, and its record count, by line and
   * column id; the row header column stands for the whole line. Null when there is no such cell, or a member that no
   * column filter tells apart: a range that starts or ends within a day, and a number that is not finite.
   */
  behind(line: string, column: string): { readonly nodes: readonly FilterNode[]; readonly count: number } | null;
}

/** What `sheet` takes from the grid. */
export interface PivotShown {
  readonly name: string;
  /** Column ids in display order. */
  readonly ids: readonly string[];
  readonly widths: readonly number[];
  /** Start-pinned columns, frozen with the header rows. */
  readonly left: number;
  /** The bands as `place` gave them. */
  readonly bands: readonly (readonly PivotBand[])[];
  /** The body rows in display order. */
  readonly rows: readonly Row[];
}

export interface PivotPlan<R> {
  /** What the grid does for a pivot, reached through the plan so that only a grid with one holds the code. */
  readonly part: typeof pivotRows<R>;
  /** Header band rows: one per column level. */
  readonly bands: number;
  /** Has an aggregate of the app's own, which no server can compute. */
  readonly local: boolean;
  /** Has a level that shows a part of its members. */
  readonly kept: boolean;
  readonly folds: PivotFoldEngine | undefined;
  /** The view of `records`, those past the filters, or 'too-large' when it has more than `MAX_CELLS` cells. */
  view(records: readonly R[], filters: Readonly<Record<string, ColumnFilter>>): PivotView | 'too-large';
  /**
   * The same pivot for the server, its fields and aggregate fields the column ids, or 'too-large' when its
   * fixed cells alone pass `MAX_CELLS`. Without the signal. `where` rides along in the request's query; the caller
   * sends one only when the server declared it.
   */
  request(filters: Readonly<Record<string, ColumnFilter>>, where?: FilterNode): Omit<PivotRequest, 'signal'> | 'too-large';
  /** The columns the pivot reads, and its calculated values. */
  readonly columns: readonly string[];
  readonly expressions: readonly Expression[];
  /**
   * A server's result laid out as sent: no accessor or aggregate runs. 'too-large' when it has more than `MAX_CELLS`
   * cells. Throws TypeError when it fails a check of the server result, which shows it could not have come from the request.
   */
  show(result: ComputeResult): PivotView | 'too-large';
}

export interface PlanContext {
  readonly zone: string;
  readonly msgs: Required<GridMessages>;
  /** The grid's locale, hour cycle, and calendar system: the labels' text and the calendar of the date cells. */
  readonly text: DateTextOptions;
  readonly loc: LocalText | undefined;
  /** The grid's `timeEditorMessages.units`: the letters of `duration` values on screen. */
  readonly units?: DurationUnits | undefined;
  /** The px a header cell needs to show `label` whole: a value column is widened to it from 120 px. */
  readonly header?: ((label: string) => number) | undefined;
  /** What computes `GridPivot.calculated`. */
  readonly calculation?: Pick<Calculation<never>, 'values'> | undefined;
  /** The parts of `gridPivotWith`. */
  readonly top?: PivotTopEngine;
  readonly folds?: PivotFoldEngine;
}

export interface Axis<R> {
  /** The column id: the field key of the server request. */
  readonly column: string;
  readonly date: boolean;
  readonly header: string;
  readonly width: number;
  /** The level for `derivePivot`, with the date filter's range when it applies. */
  readonly level: (range: WallRange | undefined) => PivotTopLevel<R>;
  /** A calendar unit date level: the column whose date filter gives its range, and the unit's options. */
  readonly auto?: { readonly column: string; readonly by: BucketOptions & { readonly unit: BucketUnit } };
  readonly label: (m: PivotMember) => string;
  /** The conditions that a record of the member passes, or null when no filter tells its records apart. */
  readonly where: (m: PivotMember) => readonly FilterNode[] | null;
  /** Of a level that shows a part of its members. */
  readonly keep?: GridPivotKeep;
}

interface Value<R> {
  readonly aggregate: BucketAggregate<R>;
  /** Absent for the app's own aggregate. */
  readonly field?: FieldAggregate;
  /** Of a calculated value. */
  readonly expression?: Expression;
  readonly header: string;
  /** The header without the words for a share. */
  readonly name?: string;
  readonly show: (n: number) => string;
  /** The aggregate as a sheet cell, when not the number itself. */
  readonly cell?: (n: number, format: SheetFormat) => Cell;
  readonly of?: PivotShow;
}

const DAY = 86_400_000;
const dayStart = (t: number): WallTime => (Math.floor(t / DAY) * DAY) as WallTime;
/** The days of a cell as a date filter, whose ends are whole days of the years 0 to 9999; null for a part of a day. */
const daysOf = (from: number, to: number): ColumnFilter | null => {
  if (from % DAY || to % DAY) return null;
  const last = new Date(to - DAY).toISOString();
  return { kind: 'date', from: new Date(from).toISOString().slice(0, 10), ...(/^\d{4}-/.test(last) && { to: last.slice(0, 10) }) };
};
const ANY_DAY: ColumnFilter = { kind: 'date', from: '0000-01-01', to: '9999-12-31' };
const VALUE_WIDTH = 120;
const INDENT_PX = 16;
/** The aggregates a column's type takes, the default first. */
export const FNS: Readonly<Record<'number' | 'date' | 'other', readonly Exclude<GridPivotValue['fn'], 'own'>[]>> = {
  number: ['sum', 'avg', 'min', 'max', 'count', 'countUnique'],
  date: ['count', 'min', 'max', 'countUnique'],
  other: ['count', 'countUnique'],
};
/** A member's key under its parent: the value, the date cell's start, or the special kind. */
const keyOf = (m: PivotMember): Scalar | readonly [string] => {
  const k = m.kind === 'value' ? m.value : m.kind === 'bucket' ? m.from : m.kind;
  // JSON writes NaN and the infinities as null: in an array they stay apart from null and from text, as do the others.
  if (k === 'others' && m.kind === k) return [k];
  return typeof k === 'number' && !Number.isFinite(k) ? [String(k)] : k;
};
export const idOf = (path: readonly PivotMember[]): string => JSON.stringify(path.map(keyOf));

/** Rejects a server pivot result that breaks check `check`, a short statement of what it must hold. */
const fail = (check: number, what: string): never => {
  throw new TypeError(`the server's pivot result fails check ${check} (${what})`);
};
/** Inside the bucket range, out of which a date label's formatter throws. */
const inBuckets = (t: unknown): boolean => {
  try {
    bucketStart('day', t as WallTime);
    return true;
  } catch {
    return false;
  }
};
const SCALARS = new Set(['string', 'number', 'boolean']);
/** Check 6: a value level holds values, a date level date cells and the special members. */
const memberFits = (m: PivotMember | undefined, { date, keep }: Axis<never>): boolean =>
  m?.kind === 'others'
    ? keep !== undefined && (keep.others ?? 'group') === 'group'
    : date
    ? m?.kind === 'bucket'
      ? inBuckets(m.from) && inBuckets(m.to) && m.from < m.to
      : m?.kind === 'outside' || m?.kind === 'empty' || m?.kind === 'unreadable'
    : m?.kind === 'value' && (m.value === null || SCALARS.has(typeof m.value));
/** Check 7: a count of records and finite or empty aggregates. */
const cellFits = (c: PivotCell | undefined): boolean =>
  Number.isInteger(c?.count) && c!.count >= 0 && typeof c!.aggregates === 'object' && c!.aggregates !== null && Object.values(c!.aggregates).every((v) => v === null || Number.isFinite(v));
/**
 * Checks 3 to 6 on an axis's lines: the total line first and only first, then paths no longer than the axis, in
 * preorder under a parent already listed, none twice, each member of its level's kind.
 */
function checkAxis(lines: readonly (readonly PivotMember[])[], axes: readonly Axis<never>[]): void {
  if (!lines.length) fail(3, 'each axis starts with the total line [] and no line is longer than its levels');
  const ids = new Set<string>();
  /** By path length: the id of the latest line that long under the current parents. */
  const idAtLength: string[] = [];
  lines.forEach((path, i) => {
    if (!Array.isArray(path) || (i === 0) !== (path.length === 0) || path.length > axes.length) fail(3, 'each axis starts with the total line [] and no line is longer than its levels');
    if (!path.every((m, d) => memberFits(m, axes[d]!))) fail(6, 'each member fits the kind of its level');
    const n = path.length;
    if (n > idAtLength.length || (n > 0 && idOf(path.slice(0, -1)) !== idAtLength[n - 1])) fail(4, 'lines are in preorder, each under its parent path');
    const id = idOf(path);
    if (ids.has(id)) fail(5, 'no member repeats under one parent');
    ids.add(id);
    idAtLength.length = n;
    idAtLength.push(id);
  });
}

/**
 * Checks `pivot` against the columns and the text options. Throws RangeError for a column it does not name, a date
 * level on a column without dates, a level with both `unit` and `ranges`, a value the column's type does not take or
 * named twice, a date shown as a share, a running total of anything but a sum or a count, a function of its own that the column does not have, a quarter in a calendar without quarters, a range outside the bucket range, and the other settings
 * `derivePivot` refuses, all before any record is read.
 */
export function pivotPlan<R>(pivot: GridPivot, defs: readonly ColumnDef<R>[], { zone, msgs, text: textOptions, loc, units, header: fit, calculation, top, folds }: PlanContext): PivotPlan<R> {
  if (textOptions.calendarSystem !== undefined) bucketStart('month', 0 as WallTime, { calendarSystem: textOptions.calendarSystem });
  const calendarSystem = pivotCalendar(textOptions);
  const UNIT = unitText(textOptions, msgs);
  const { day } = UNIT;
  const special = { outside: msgs.pivotOutside, empty: msgs.empty, unreadable: msgs.pivotUnreadable } as const;
  const count = loc ? loc.number : String;

  const byId = new Map(defs.map((d) => [d.id, d]));
  const columnOf = (id: string): { readonly def: ColumnDef<R>; readonly col: Column<R>; readonly date: boolean } => {
    const def = byId.get(id);
    if (!def) throw new RangeError(`pivot names no column "${id}"`);
    const col = resolveColumn(def, zone, msgs, loc, units);
    return { def, col, date: def.time !== undefined || col.type === 'date' };
  };
  /** A `time` field's null is an empty date and undefined an unreadable one; other date columns read their value as the cells do. */
  const dateOf = (def: ColumnDef<R>, col: Column<R>): ((r: R) => WallTime | null | undefined) => {
    const field = def.time;
    if (field) {
      return (r) => {
        const t = field.read(r, zone);
        return t ? t.wall : t;
      };
    }
    return (r) => {
      const v = col.value(r);
      const t = typeof v === 'string' ? timeOf(v) : v === null ? null : undefined;
      return t ? t.wall : t;
    };
  };

  const whereOf =
    (key: string, ranges: readonly WallRange[] = []) =>
    (m: PivotMember): readonly FilterNode[] | null => {
      const is = (filter: ColumnFilter, not?: true): FilterNode => ({ kind: 'condition', key, filter, ...(not && { not }) });
      switch (m.kind) {
        case 'value':
          return typeof m.value === 'number' && !Number.isFinite(m.value) ? null : [is({ kind: 'set', values: [m.value] })];
        case 'bucket': {
          const days = daysOf(m.from, m.to);
          return days && [is(days)];
        }
        case 'empty':
          return [is({ kind: 'blank', blank: true })];
        case 'unreadable':
          return [is({ kind: 'blank', blank: false }), is(ANY_DAY, true)];
        case 'outside': {
          const days = ranges.map((r) => daysOf(r.from, r.to));
          return days.includes(null) ? null : [is(ANY_DAY), ...days.map((f) => is(f!, true))];
        }
        case 'others':
          return null;
      }
    };

  const axisOf = (given: GridPivotLevel): Axis<R> => {
    const l = typeof given === 'string' || 'unit' in given || 'ranges' in given ? given : given.column;
    if (typeof l === 'string') {
      const { def, col } = columnOf(l);
      const level: PivotTopLevel<R> = { kind: 'value', value: col.value, ...(def.compare && { compare: def.compare }) };
      return { column: l, date: false, header: col.header, width: def.width ?? VALUE_WIDTH, level: () => level, label: (m) => (m.kind === 'value' && m.value !== null ? optionText(def, m.value) : msgs.empty), where: whereOf(l) };
    }
    const { def, col, date } = columnOf(l.column);
    if (!date) throw new RangeError(`pivot column "${l.column}" holds no dates`);
    if ('unit' in l && 'ranges' in l) throw new RangeError(`pivot column "${l.column}" takes unit or ranges, not both`);
    const time = dateOf(def, col);
    const width = def.width ?? VALUE_WIDTH;
    const named = (cell: (from: number, to: number) => string) => (m: PivotMember): string =>
      m.kind === 'bucket' ? cell(m.from, m.to) : m.kind === 'value' ? text(m.value) : special[m.kind as keyof typeof special];
    if ('ranges' in l) {
      // The label formatter takes only ranges in the bucket range, outside which `bucketStart` throws.
      for (const r of l.ranges) {
        bucketStart('day', r.from);
        bucketStart('day', r.to);
      }
      const level: PivotTopLevel<R> = { kind: 'date', time, by: { ranges: l.ranges } };
      return { column: l.column, date, header: col.header, width, level: () => level, label: named((from, to) => msgs.pivotRange(day(from), day(to - 1), { from: from as WallTime, to: to as WallTime })), where: whereOf(l.column, l.ranges) };
    }
    const by = { unit: l.unit, ...(l.weekStart !== undefined && { weekStart: l.weekStart }), ...(calendarSystem && { calendarSystem }) };
    const plain: PivotTopLevel<R> = { kind: 'date', time, by };
    return { column: l.column, date, header: col.header, width, auto: { column: l.column, by }, level: (range) => (range ? { kind: 'date', time, by: { ...by, range } } : plain), label: named(UNIT[l.unit]), where: whereOf(l.column) };
  };

  let percent: Intl.NumberFormat | undefined;
  /** An app's text may know the shares alone, and answers nothing for a running total. */
  const shareText = (show: PivotShow): string => msgs.pivotShare(show) ?? DEFAULT_MESSAGES.pivotShare(show);
  /** The value as a share, when it is one. The number stays the aggregate the share is made of. */
  const shareOf = (v: GridPivotValue, whole: Value<R>): Value<R> => {
    if (v.show === undefined) return whole;
    if (!showsOf(columnOf(v.column).date, v.fn).includes(v.show)) throw new RangeError(`pivot value ${v.fn} of column "${v.column}" does not show as "${v.show}"`);
    if (v.show.startsWith('running')) return { ...whole, of: v.show, name: whole.header, header: `${whole.header} ${shareText(v.show)}` };
    const f = (percent ??= new Intl.NumberFormat(loc ? textOptions.locale : 'en-US', { style: 'percent', maximumFractionDigits: 1 }));
    return { ...whole, of: v.show, name: whole.header, header: `${whole.header} ${shareText(v.show)}`, show: (n) => f.format(n), cell: (n, format) => (format === 'xlsx' ? { value: n, style: { format: 'percent-decimal' } } : n) };
  };
  const valueOf = (v: GridPivotValue, k: number): Value<R> => {
    const { def, col, date } = columnOf(v.column);
    if (v.fn === 'own') {
      const { aggregate } = def;
      if (typeof aggregate !== 'function') throw new RangeError(`pivot column "${v.column}" has no aggregate function of its own`);
      const { show, screen } = col.agg!;
      const own = (records: readonly R[]): number | null => {
        const n = aggregate(records);
        return Number.isFinite(n) ? n : null;
      };
      return { header: col.header, show: screen ?? show, ...(date && { cell: show }), aggregate: { key: String(k), fn: own } };
    }
    if (!FNS[date ? 'date' : col.type === 'number' ? 'number' : 'other'].includes(v.fn)) throw new RangeError(`pivot value ${v.fn} does not apply to column "${v.column}"`);
    const key = String(k);
    const field = { key, field: v.column, fn: v.fn };
    const header = `${col.header} ${v.fn === 'countUnique' ? msgs.pivotCountUnique : msgs.aggregate(v.fn)}`;
    if (date) {
      const time = dateOf(def, col);
      const wall = (r: R): number | null => time(r) ?? null;
      // Limit: a column without a `time` field has no date-only flag, so a midnight min or max shows as a date.
      const dateOnly = def.time ? (): boolean => def.time?.dateOnly === true : (n: number): boolean => n % DAY === 0;
      const iso = (n: number): string => timeText({ wall: n as WallTime, dateOnly: dateOnly(n) }) ?? '';
      const when = (n: number): string => (loc ? loc.time({ wall: n as WallTime, dateOnly: dateOnly(n) }) : iso(n).replace('T', ' '));
      if (v.fn === 'countUnique' || v.fn === 'count') return { header, field, show: count, aggregate: { key, fn: v.fn, value: wall } };
      return { header, field, show: when, cell: (n, f) => dateCell(iso(n), f), aggregate: { key, fn: v.fn, value: wall } };
    }
    if (v.fn === 'countUnique') return { header, field, show: count, aggregate: { key, fn: 'countUnique', value: col.value } };
    // The grid's own aggregate of the column: number values, non-empty count, its rounding and its text.
    const agg = resolveColumn({ ...def, aggregate: v.fn }, zone, msgs, loc, units).agg!;
    return { header, field, show: agg.screen ?? agg.show, aggregate: { key, fn: v.fn, value: agg.value } };
  };

  const plain = (pivot.values ?? []).map((v, k) => shareOf(v, valueOf(v, k)));
  // A pivot comes from a saved view too, so its expressions are read as untrusted.
  const made = (calculation as Pick<Calculation<R>, 'values'> | undefined)?.values(pivot.calculated) ?? [];
  if (pivot.calculated?.length && !calculation) throw new RangeError('pivot.calculated needs calculatedColumns: pass gridCalculated() from @flowact/grid');
  const values: readonly Value<R>[] = [
    ...plain,
    ...made.map(({ header, expression, compute }, k): Value<R> => ({ header, expression, show: count, aggregate: { key: String(plain.length + k), fn: compute } })),
  ];
  if (new Set((pivot.values ?? []).map((v) => JSON.stringify([v.column, v.fn, v.show]))).size < plain.length) throw new RangeError('pivot values name a column and aggregate twice');
  const axesOf = (levels: readonly GridPivotLevel[]): readonly Axis<R>[] =>
    levels.map((l) => {
      const axis = axisOf(l);
      if (typeof l === 'string' || l.keep === undefined) return axis;
      if (!top) throw new RangeError('pivot keep needs gridPivotTop: pass pivotEngine: gridPivotWith(gridPivotTop) from @flowact/grid');
      return top.axis(axis, l.keep, values.map((v) => v.name ?? v.header), msgs, fit);
    });
  const rows = axesOf(pivot.rows);
  const cols = axesOf(pivot.columns);
  const derive = top?.derive ?? derivePivot;
  /** The name of a total on a line of `depth` members: whether it counts the members left out under it. */
  const totalOf = (axes: readonly Axis<R>[], depth = 0): string => top?.total(axes.slice(depth), msgs) ?? msgs.total;
  const query = (ranges: ReadonlyMap<Axis<R>, WallRange>): PivotTopQuery<R> => ({
    rows: rows.map((a) => a.level(ranges.get(a))),
    columns: cols.map((a) => a.level(ranges.get(a))),
    values: values.map((v) => v.aggregate),
    maxCells: MAX_CELLS,
  });
  const base = query(new Map());
  pivotFixedCells(base);

  /** The date filter's days as a calendar level's range, when every condition holds. */
  const autoRanges = (filters: Readonly<Record<string, ColumnFilter>>): Map<Axis<R>, WallRange> => {
    const out = new Map<Axis<R>, WallRange>();
    for (const a of [...rows, ...cols]) {
      const f = a.auto && Object.hasOwn(filters, a.auto.column) ? filters[a.auto.column] : undefined;
      if (!a.auto || f?.kind !== 'date' || f.from === undefined || f.to === undefined) continue;
      const from = timeOf(f.from);
      const to = timeOf(f.to);
      if (!from || !to) continue;
      // The filter compares days, so an end's time of day does not move the range off the day bounds.
      const range = { from: dayStart(from.wall), to: (dayStart(to.wall) + DAY) as WallTime };
      if (range.from >= range.to) continue;
      const { by } = a.auto;
      try {
        bucketStart(by.unit, range.from, by);
        bucketEnd(by.unit, (range.to - 1) as WallTime, by);
      } catch (e) {
        if (e instanceof RangeError) continue;
        throw e;
      }
      out.set(a, range);
    }
    return out;
  };

  const shows = values.length ? values.map((v) => v.show) : [count];
  /** The values a chart line can take: not a date column's min or max, whose numbers are instants. */
  const plotted = shows.flatMap((_, k) => (values[k]?.cell && !values[k].of ? [] : [k]));
  const sheetCells = values.map((v) => v.cell);
  const headers = values.length ? values.map((v) => v.header) : [msgs.aggregate('count')];
  const nv = shows.length;
  const valueWidths = headers.map((h) => Math.max(VALUE_WIDTH, Math.min(320, fit?.(h) ?? 0)));
  /** What a view's headers take from the option rather than the result: a new plan may rename them under the same ids. */
  const headerKey = JSON.stringify([headers, rows.map((a) => a.header), cols.map((a) => a.header)]);
  const rowHeader: Column<PivotLine> = {
    id: PIVOT_ROWS,
    header: msgs.pivotRowHeader(rows.map((a) => a.header)) || totalOf(rows),
    value: (l) => l.label,
    width: Math.max(VALUE_WIDTH, ...rows.map((a) => a.width)) + INDENT_PX * Math.max(rows.length - 1, 0),
    pin: 'start',
    sortValue: (l) => l.order,
    filterable: false,
  };
  const at = (cell: PivotCell, k: number): number | null => (values.length ? (cell.aggregates[String(k)] ?? null) : cell.count);

  const layout = (result: PivotResult): PivotView => {
    /** By line of an axis: the one before it under the same parent, or -1. */
    const before = (paths: PivotResult['rows']): readonly number[] => {
      const last: number[] = [];
      return paths.map((p, i) => {
        last.length = Math.min(last.length, p.length + 1);
        const was = last[p.length] ?? -1;
        last[p.length] = i;
        return was;
      });
    };
    const runs: Map<readonly PivotCell[], readonly (number | null)[]>[] = [];
    /** Value `k` of every cell with those before it, made when the first is read. */
    const runOf = (k: number, across: boolean): (typeof runs)[number] => {
      const [up, back] = [before(result.rows), before(result.columns)];
      const made: (number | null)[][] = [];
      result.cells.forEach((cells, i) => {
        const line: (number | null)[] = (made[i] = []);
        cells.forEach((cell, j) => {
          const n = at(cell, k);
          const was = (across ? line[back[j]!] : made[up[i]!]?.[j]) ?? null;
          line.push(n === null || was === null ? (n ?? was) : Number((n + was).toPrecision(15)));
        });
      });
      return new Map(result.cells.map((cells, i) => [cells, made[i]!]));
    };
    /** Value `k` in column line `j` of a row line: the aggregate, its share of a total, whose lines are the first, or its running total. */
    const read = (cells: readonly PivotCell[], j: number, k: number): number | null => {
      const n = at(cells[j]!, k);
      const of = values[k]?.of;
      if (of?.startsWith('running')) return (runs[k] ??= runOf(k, of === 'running-total-across')).get(cells)![j]!;
      if (!of || n === null) return n;
      const whole = at((of === 'percent-of-row' ? cells : result.cells[0]!)[of === 'percent-of-column' ? j : 0]!, k);
      return whole ? n / whole : null;
    };
    // Each column line after its children (postorder), so a line's columns and its descendants' are one run.
    const order: number[] = [];
    const first: number[] = [];
    const stack: number[] = [];
    result.columns.forEach((path, j) => {
      while (stack.length && result.columns[stack.at(-1)!]!.length >= path.length) order.push(stack.pop()!);
      first[j] = order.length;
      stack.push(j);
    });
    while (stack.length) order.push(stack.pop()!);
    const columns: Column<PivotLine>[] = [rowHeader];
    /** By column: its column line, the total's for the row header column. */
    const lineOf = [0];
    /** By column: the line's cell in a sheet. */
    const cellsOf: ((l: PivotLine, format: SheetFormat) => Cell)[] = [(l) => l.label || null];
    const bands: PivotBand[][] = cols.map((a) => [{ from: 0, to: 1, label: a.header }]);
    order.forEach((j, p) => {
      const path = result.columns[j]!;
      const n = path.length;
      const start = 1 + p * nv;
      const key = idOf(path);
      if (n > 0) bands[n - 1]!.push({ from: 1 + first[j]! * nv, to: start + nv, label: cols[n - 1]!.label(path[n - 1]!), ...(folds && n < cols.length && { id: key, filled: first[j]! < p }) });
      if (n < cols.length) bands[n]!.push({ from: start, to: start + nv, label: totalOf(cols, n) });
      for (let k = 0; k < nv; k++) {
        const show = shows[k]!;
        lineOf.push(j);
        columns.push({
          id: `${key}${k}`,
          header: headers[k]!,
          value: (l) => l.read(j, k),
          ...(top && { sortValue: (l: PivotLine) => (l.rest ? null : l.read(j, k)) }),
          format: (v) => (typeof v === 'number' ? show(v) : ''),
          align: 'end',
          type: 'number',
          width: valueWidths[k]!,
          filterable: false,
        });
        const cell = sheetCells[k];
        cellsOf.push((l, f) => {
          const n = l.read(j, k);
          return n === null ? null : cell ? cell(n, f) : n;
        });
      }
    });
    const lines = result.rows.map((path, i): PivotLine => {
      const m = path.at(-1);
      return {
        id: idOf(path),
        parent: path.length > 1 ? idOf(path.slice(0, -1)) : null,
        order: m?.kind === 'bucket' || (m?.kind === 'value' && m.value !== null) ? i : null,
        label: m ? rows[path.length - 1]!.label(m) : totalOf(rows),
        ...(m?.kind === 'others' && { rest: true }),
        cells: result.cells[i]!,
        read: (j, k) => read(result.cells[i]!, j, k),
      };
    });
    const index = new Map(columns.map((c, j) => [c.id, j]));
    return {
      columns,
      key: [headerKey, ...columns.map((c) => c.id)].join('\n'),
      lines: rows.length ? lines.slice(1) : lines,
      total: rows.length ? lines[0]! : null,
      bands,
      behind(line, column) {
        const i = lines.findIndex((l) => l.id === line);
        const j = lineOf[index.get(column) ?? -1];
        if (i < 0 || j === undefined) return null;
        const at = (axes: readonly Axis<R>[], paths: PivotResult['rows'], line: number) => top?.nodes(axes, paths, line) ?? paths[line]!.map((m, d) => axes[d]!.where(m));
        const parts = [...at(rows, result.rows, i), ...at(cols, result.columns, j)];
        return parts.includes(null) ? null : { nodes: parts.flatMap((p) => p!), count: result.cells[i]![j]!.count };
      },
      settle(next) {
        const named = (v: unknown, key: string): unknown[] => (Array.isArray(v) ? v.map((x: unknown) => (x as Record<string, unknown> | null)?.[key]) : []);
        const away = new Set([...named(next?.columns, 'id'), ...named(next?.sort, 'col')].filter((id): id is string => typeof id === 'string' && !index.has(id)));
        const s = normalizeState([...columns, ...[...away].map((id): ColumnDef<PivotLine> => ({ id, header: id, value: () => null }))], next);
        const side = (pin: ColumnSetting['pin']) => s.columns.flatMap((c) => (c.pin === pin ? [{ ...c, hidden: false }] : []));
        const middle = side(null)
          .filter((c) => index.has(c.id))
          .sort((a, b) => index.get(a.id)! - index.get(b.id)!);
        const own = normalizeState(defs, next);
        // A column the view lacks for now keeps the width the user gave it: an id ends in the index of its value.
        const given = (c: ColumnSetting): number => valueWidths[Number(c.id.slice(c.id.lastIndexOf(']') + 1))] ?? c.width;
        const wide = side(null).filter((c) => !index.has(c.id) && c.width !== given(c));
        return { columns: [...side('start'), ...middle, ...wide, ...side('end')], sort: s.sort, filters: own.filters, ...(own.where && { where: own.where }), ...(own.group && { group: own.group }), ...folds?.settle(next?.collapsedColumns) };
      },
      shown: (state) => folds?.shown(state) ?? state.columns,
      place(at, left, right) {
        const sideOf = (d: number): number => (d < left ? 0 : d < right ? 1 : 2);
        return bands.map((row) => {
          const owner: number[] = [];
          row.forEach((b, i) => {
            for (let j = b.from; j < b.to; j++) {
              const d = at(columns[j]!.id);
              if (d >= 0) owner[d] = i;
            }
          });
          const out: PivotBand[] = [];
          for (let d = 0; d < owner.length; ) {
            const i = owner[d]!;
            let e = d + 1;
            while (e < owner.length && owner[e] === i && sideOf(e) === sideOf(d)) e++;
            if (i >= 0 || sideOf(d) !== 1) out.push({ ...row[i], from: d, to: e, label: i >= 0 ? row[i]!.label : '' });
            d = e;
          }
          return out;
        });
      },
      series() {
        const byRows = rows[0]?.date === true;
        if (!byRows && !cols[0]?.date) return NO_SERIES;
        const [times, others, other] = byRows ? [result.rows, result.columns, cols] : [result.columns, result.rows, rows];
        const valueAt = (t: number, o: number, k: number): number | null => (byRows ? read(result.cells[t]!, o, k) : read(result.cells[o]!, t, k));
        // The total line is first in the result; the chart takes it last, where the grid shows it.
        const outer = [...others.flatMap((p, o) => (p.length === 1 ? [o] : [])), 0];
        const lines = outer.flatMap((o) => plotted.map((k) => ({ o, k, label: `${o ? other[0]!.label(others[o]![0]!) : totalOf(other)} ${headers[k]}` })));
        const records = times.flatMap((path, t): PivotPoint[] => {
          const m = path[0];
          return path.length === 1 && m?.kind === 'bucket' ? [{ time: { wall: m.from, dateOnly: m.from % DAY === 0 }, values: lines.map(({ o, k }) => valueAt(t, o, k)) }] : [];
        });
        return { records, time: { read: (p) => p.time }, series: lines.map(({ label }, s) => ({ label, value: (p) => p.values[s] ?? null })) };
      },
      sheet(shown, format) {
        const js = shown.ids.map((id) => index.get(id)!);
        const cellsAt = (l: PivotLine): Cell[] => js.map((j) => cellsOf[j]!(l, format));
        const merges: MergeRange[] = [];
        const out: SheetRow[] = shown.bands.map((row, r) => {
          const cells: Cell[] = js.map(() => null);
          for (const b of row) {
            if (!b.label) continue;
            cells[b.from] = bold(b.label);
            if (b.to - b.from > 1) merges.push({ row: r, col: b.from, rows: 1, cols: b.to - b.from });
          }
          return { cells };
        });
        out.push({ cells: js.map((j) => bold(columns[j]!.header)) });
        const byId = new Map(lines.map((l) => [l.id, l]));
        for (const row of shown.rows) if (row.kind === 'record') out.push({ cells: cellsAt(byId.get(row.id as string)!), level: Math.min(row.level, MAX_LEVEL) });
        if (rows.length) out.push({ cells: cellsAt(lines[0]!).map(bold) });
        return {
          name: shown.name,
          rows: out,
          columns: shown.widths.map((w) => ({ width: Math.round(w / PX_PER_CHAR) })),
          freeze: { rows: shown.bands.length + 1, cols: shown.left },
          ...(merges.length && { merges }),
        };
      },
    };
  };

  /** The query with the date filters' ranges, or with none when together they pass the cap. */
  const ranged = (filters: Readonly<Record<string, ColumnFilter>>): PivotTopQuery<R> => {
    const auto = autoRanges(filters);
    const q = auto.size ? query(auto) : base;
    return q === base || pivotFixedCells(q) <= MAX_CELLS ? q : base;
  };
  const fieldsOf =
    (axes: readonly Axis<R>[]) =>
    (l: PivotTopLevel<R>, i: number): PivotFieldLevel => ({ ...(l.kind === 'value' ? { kind: 'value', field: axes[i]!.column } : { kind: 'date', field: axes[i]!.column, by: l.by }), ...(l.keep && { keep: l.keep }) });

  return {
    part: pivotRows,
    local: values.some((v) => !v.field && !v.expression),
    kept: [...rows, ...cols].some((a) => a.keep),
    folds,
    columns: [...[...rows, ...cols].map((a) => a.column), ...plain.flatMap((v) => v.field?.field ?? []), ...made.flatMap((v) => v.reads)],
    expressions: made.map((v) => v.expression),
    bands: cols.length,
    view(records, filters) {
      let result: PivotResult;
      try {
        result = derive(records, ranged(filters));
      } catch (e) {
        if (e instanceof PivotSizeError) return 'too-large';
        throw e;
      }
      return layout(result);
    },
    request(filters, where) {
      const q = ranged(filters);
      if (pivotFixedCells(q) > MAX_CELLS) return 'too-large';
      return { kind: 'pivot', rows: q.rows.map(fieldsOf(rows)), columns: q.columns.map(fieldsOf(cols)), zone, query: { sort: [], filters, zone, ...(where && { where }) }, aggregates: values.flatMap((v) => v.field ?? []), ...(made.length && { formulas: values.flatMap((v) => (v.expression ? [{ key: v.aggregate.key, expression: v.expression }] : [])) }) };
    },
    show(sent) {
      if (sent?.kind !== 'pivot') fail(1, "kind is 'pivot'");
      const result = sent as PivotResult;
      const { cells } = result;
      if (!Array.isArray(result.rows) || !Array.isArray(result.columns) || !Array.isArray(cells) || cells.length !== result.rows.length || !cells.every((c) => Array.isArray(c) && c.length === result.columns.length)) fail(2, 'cells has a row per row line and a cell per column line');
      checkAxis(result.rows, rows);
      checkAxis(result.columns, cols);
      if (top?.tooMany(rows, result.rows) || top?.tooMany(cols, result.columns)) fail(8, 'no line has more members than its level keeps');
      if (result.rows.length * result.columns.length > MAX_CELLS) return 'too-large';
      if (!cells.every((row) => row.every(cellFits))) fail(7, 'each cell has a whole count and finite or null aggregates');
      return layout(result);
    },
  };
}
