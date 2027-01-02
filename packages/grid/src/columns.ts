/**
 * Column state: order, widths, pinned side, visibility, sort model, and filter model as one
 * serializable value. Every edit returns a new state and replaces only the part it touched, so the
 * grid can tell a layout change from a row change by identity.
 */
import { relativeDates, type ColumnFilter, type FilterNode, type RelativeDatesOptions, type SortItem } from '@flowact/data';
import { numberReader } from '@flowact/export';
import type { FormatRule } from './format-rules.ts';
import type { AggregateFn, BucketAggregate, BucketUnit, Expression, Id, RowQuery, Scalar, SortKey } from '@flowact/data';
import { dateText, isFloating, isoDate, isoLocalDateTime, toDateOnly, type DateTextOptions, type DurationField, type TimeField, type TimeValue } from '@flowact/time';
import { changedValue, formatDuration, parseDuration, type DurationBasis, type DurationUnits } from '@flowact/time-editor';
import type { CalculatedColumn } from './calculated.ts';
import { groupLevels } from './group.ts';
import { DEFAULT_MESSAGES, type GridMessages } from './messages.ts';

/** The side a pinned column stays on: `start` is left on screen, right in a right-to-left page. */
export type Pin = 'start' | 'end';

/** `pin`; RangeError unless it is a side or none. `left` and `right` are read from a saved state only. */
function checkedPin<P extends Pin | null | undefined>(id: string, pin: P): P {
  if (pin != null && pin !== 'start' && pin !== 'end') throw new RangeError(`column "${id}": pin must be 'start' or 'end': ${String(pin)}`);
  return pin;
}

/** Picks the header filter editor: text operators, number or date range, or a checkbox list of distinct values. */
export type ColumnType = 'text' | 'number' | 'date' | 'set';

export interface ColumnDef<R> {
  readonly id: string;
  readonly header: string;
  /** Required unless `time` or `duration` is given. Date columns return ISO 8601 strings (`YYYY-MM-DD...`). */
  readonly value?: (record: R) => Scalar;
  /**
   * The values of a record that holds several in this column (labels, assignees). Only the filtering side reads it:
   * the header filters, the filter tree and the search keep a record when one of its values matches, and the filter
   * lists offer each value on its own. A record with no value, or only empty ones, is blank. `value` still gives the
   * cell its text, its sort key, and what copy, paste and an export write, so one record stays one row everywhere
   * else. Grouping, the pivot and Kanban read `value` too: a record goes to the one group its whole cell names.
   */
  readonly values?: (record: R) => readonly Scalar[];
  /**
   * Reads and writes the column's time through a field, in place of `value` and `set`. The cell value is the wall time in
   * the grid's `zone`: `YYYY-MM-DD` for a date-only value, `YYYY-MM-DDTHH:mm:ss` for a timed one, so the date filter
   * compares the zone's date and sorting follows time. Edits use the `@flowact/time-editor` editor, a date input for
   * date-only values and a date and time input otherwise, and write in the record's notation only when the value
   * changed. Defaults `type` to 'date'.
   */
  readonly time?: TimeField<R>;
  /**
   * Reads and writes the column's length through a field, in place of `value` and `set`. The cell value is the length in
   * minutes, shown in the field basis's units: work units (`1d 4h`) with `workDay`, or clock hours and minutes
   * (`12h 30m`). Edits and pastes take the same text and write in the record's notation only when the length changed.
   * Defaults `type` to 'number', so sorting and the filter go by minutes.
   */
  readonly duration?: DurationField<R>;
  /**
   * The screen text of a `time` or `type: 'date'` column's values and min and max, as `Intl.DateTimeFormat` parts, in
   * place of the numeric date and the time to the second. Follows the grid's `locale`, `hourCycle` and
   * `calendarSystem`, or the runtime locale without them. A date-only value leaves the time parts out. Copy, paste,
   * export, the editor and the stored value keep the ISO text. A `format` wins.
   */
  readonly dateFormat?: Pick<Intl.DateTimeFormatOptions, 'era' | 'year' | 'month' | 'day' | 'weekday' | 'hour' | 'minute' | 'second' | 'dateStyle' | 'timeStyle'>;
  /** Required for a `duration` field of the 'work' basis: the work day and week its format (`workUnits`) counts with. */
  readonly workDay?: { readonly hoursPerDay: number; readonly daysPerWeek: number };
  /** px, default 120, or 160 for a `time` column that is not date-only. The initial width; the column state owns it afterwards. */
  readonly width?: number;
  /** px, default 40. */
  readonly minWidth?: number;
  /**
   * This column's share of the width the visible columns leave free: with 1 and 2 the second takes twice as much. It is
   * added to `width`, follows the grid's size, and ends when a user sets the column's width. No part of the column state.
   */
  readonly flex?: number;
  /**
   * Lets the column leave a grid too narrow for its columns: the highest number first, and of equal ones the last. Its
   * values then stand in the row's detail, under a button the grid adds, where they read and edit as in a cell. A column
   * without a number stays. No part of the column state: an export and a wider grid have the column as before.
   */
  readonly priority?: number;
  /** The initial side; the column state owns it afterwards. */
  readonly pin?: Pin;
  readonly align?: 'start' | 'center' | 'end';
  /** Default 'text'. */
  readonly type?: ColumnType;
  /** Default true. */
  readonly sortable?: boolean;
  /**
   * Orders two values of the column, ascending, where their own order says nothing, such as Low, Medium, High. Sorting,
   * grouping and the members of a pivot level on the column use it. Never given an empty value: those come last both
   * ways. A server cannot be sent a function, so in range mode the column does not sort and says why, and a pivot the
   * server computed keeps the server's order.
   */
  readonly compare?: (a: Scalar, b: Scalar) => number;
  /**
   * Adds "Group by this column" and "Ungroup" to the column menu. A date column groups by month, or by each of the
   * listed units, one menu item a unit. Default: no menu item, and only the app groups by the column, through
   * `ColumnState.group`. False keeps the state from grouping by it too.
   */
  readonly groupable?: boolean | readonly BucketUnit[];
  /** Default true. */
  readonly filterable?: boolean;
  /** Default true. False keeps the column's text out of the grid's search, which reads the other visible columns. */
  readonly searchable?: boolean;
  /**
   * Names of the header bands over the column, the outermost first, one header row each. Columns next to each other in
   * display order, on the same pinned side, and with the same names down to a level share that level's band; moving a
   * column out from between them splits it. A level the column leaves out is blank above it.
   */
  readonly headerBands?: readonly string[];
  /**
   * When the column shows in a grid whose bands collapse (`GridOptions.bands`): `'expanded'`, the default, while every
   * band over it is open, `'collapsed'` while one of them is collapsed, or `'always'`. A collapsed band keeps its own
   * columns of the last two kinds, without any those of the bands inside it, and without these its first column.
   */
  readonly bandShow?: 'expanded' | 'collapsed' | 'always';
  /**
   * Lets the column's record cells break their content over several lines. Without `GridOptions.rowHeights` the lines
   * still have only the row's height and what does not fit is cut; with it, a measured row is as tall as the tallest
   * of its wrapping cells. A `render` or `mount` column wraps too: its content goes in the same box.
   */
  readonly wrap?: boolean;
  /** Writes the content into `el`. Cells are recycled, so write every time. Without it (and without `mount`) the value shows as text. */
  readonly render?: (el: HTMLElement, value: Scalar, record: R) => void;
  /**
   * Mounts content into `el` when a cell element starts showing a record, in place of `render`. The grid
   * calls it once per element and record, sends later values of that record to `update`, and calls
   * `unmount` exactly once when the element stops showing the record: scrolled out and recycled, row
   * or column removed, columns rebuilt, or the grid destroyed.
   */
  readonly mount?: (el: HTMLElement, cell: CellContext<R>) => CellView<R>;
  /**
   * The cell's display text, shown when there is no `render` and always used for copy. Default: the value as text. A
   * pivot names a member of the column with it and passes no record.
   */
  readonly format?: (value: Scalar, record: R) => string;
  /**
   * Classes of the column's record cells, several separated by spaces, read on every draw. A class colours the cell
   * with `--fs-grid-cell-bg` and `--fs-grid-cell-fg`; its own `background` would be hidden behind a pinned cell's.
   * Not read for the checkbox column, a cell holding the editor, a group row, or an export.
   */
  readonly cellClass?: (value: Scalar, record: R) => string | undefined;
  /** Makes the column writable by paste and fill: returns the record with `value` in this column. */
  readonly set?: (record: R, value: Scalar) => R;
  /**
   * False keeps this column's cell of the record as it is: no editor, and paste, fill, and clearing pass it by. Read
   * on every draw. `GridSource.editable` does the same for a whole record.
   */
  readonly editable?: (record: R) => boolean;
  /**
   * Shows equal values in rows next to each other as one cell, with the text once. A group row, an open detail, and a
   * pinned row end a run, and empty cells do not join. Only the drawing changes: every record keeps its own cell to
   * select, edit, paste, and copy, and an export writes each value. The branch column of a tree does not merge.
   */
  readonly merge?: boolean;
  /**
   * How many of the shown columns a record's cell covers, itself first: 1, the default, covers no other. The covered
   * cells of the record are not there: nothing focuses, edits, pastes into, or reads them, and a copy and an export
   * write them empty. A cell covers columns of its own side only (pinned at the start, unpinned, pinned at the end) and
   * none the grid adds, nor the branch column of a tree. Not in a pivot and not in `createPlainGrid`.
   */
  readonly colSpan?: (record: R) => number;
  /**
   * Converts pasted or typed text to a value; return an Error to reject the cell. Default: one of the column's
   * `options` by label or value, else by `type` a number, a YYYY-MM-DD date, or the text itself, a number and a date
   * also in the form the grid's `locale` writes.
   */
  readonly parse?: (text: string, record: R) => Scalar | Error;
  /** Name of the cell editor in the grid's editor registry. Default by `type`: text, number, date, or select for set. */
  readonly editor?: string;
  /**
   * The values the column holds: the choices of the select editor, the labels the filters list, and the only values a
   * paste or fill may write, which take the text of a `format` label first and the value's own text after it. The
   * filters have no record to label a choice with, so a `format` on a column with `options` is called with the value
   * alone and must not read the record.
   */
  readonly options?: readonly Scalar[];
  /**
   * Checks a value before it is written: an error message keeps the editor open, and refuses a pasted or filled cell,
   * which keeps its value and is reported. A promise shows a pending state until it settles; a paste or fill waits for
   * every answer and then writes what passed as one step.
   */
  readonly validate?: (value: Scalar, record: R) => string | null | PromiseLike<string | null>;
  /**
   * Shows this aggregate of the column in each group row and in a summary row pinned under the body, over the records
   * that pass the filters. deriveRows computes it under the column id. 'sum', 'avg', 'min' and 'max' take the number
   * values; 'count' counts non-empty values of any type. A `time` column takes 'min', 'max' or 'count' of its times.
   * A function gets the records of the group, in source order, and its number shows with no function name, as a value of
   * the column: minutes in a `duration` column, wall-clock ms in a `time` column. Null shows nothing. It is never sent to
   * a server, whose own totals show in its place.
   */
  readonly aggregate?: AggregateFn | ((records: readonly R[]) => number | null);
}

/** A column's aggregate as the grid derives and shows it. */
export interface ColumnAggregate<R> {
  /** Absent for a function of the app's. */
  readonly fn?: AggregateFn;
  /** The app's function, in place of `fn` over `value`. */
  readonly of?: (records: readonly R[]) => number | null;
  readonly value: (record: R) => number | null;
  /** The aggregate as cell text. */
  readonly show: (n: number) => string;
  /** The aggregate as screen text when the grid has a locale. */
  readonly screen?: (n: number) => string;
}

/** A column with its `value` and its aggregate, as the grid uses it once `time`, `duration` and `aggregate` are resolved. */
export type Column<R> = Omit<ColumnDef<R>, 'time' | 'duration' | 'workDay' | 'aggregate'> & {
  readonly value: (record: R) => Scalar;
  readonly agg?: ColumnAggregate<R>;
  /** A `time` column: whether the record's time is floating, a wall clock no zone moves (`isFloating`). */
  readonly floating?: (record: R) => boolean;
  /** A `time` column: the record's original zone (`TimeField.zone`), or undefined for none. */
  readonly recordZone?: (record: R) => string | undefined;
  /** A `duration` column: the units its cells show and its editor and paste take. */
  readonly basis?: DurationBasis;
  /** What sorting compares in place of `value`: a `time` column sorts by instant. */
  readonly sortValue?: (record: R) => Scalar;
  /** Range mode: the server cannot sort, or filter, by this column although its definition allows it. */
  readonly unserved?: { readonly sort: boolean; readonly filter: boolean };
  /** The value as screen text when the grid has a locale. Copy, paste, and export keep `format`, the text paste reads. */
  readonly screen?: (v: Scalar) => string;
  /** What the screen shows in place of an error value of a calculated column; undefined for any other value. */
  readonly fault?: (v: Scalar) => string | undefined;
  /** The description of the header: the formula of a calculated column. */
  readonly about?: string;
  /** What a calculated column is made of. */
  readonly expression?: Expression;
};

/** Screen text in the grid's locale: times through `dateText`, numbers through `Intl.NumberFormat`. */
export interface LocalText {
  time(v: TimeValue): string;
  number(n: number): string;
  readonly options: DateTextOptions;
}

/**
 * Reading text a person wrote: a number or a day as the grid shows it. Only that form: text shaped any other way, or
 * one that can be read in two ways, is left for the caller to refuse rather than guessed at.
 */
export interface LocalRead {
  /**
   * The number in `text` for a column, which says what a unit in it means: `12 %` is 0.12 where the column writes 1 as
   * `100 %`, and `5 €` is none where it writes dollars. With `pasted`, a text the column itself would write for a
   * number is that number, whatever its locale. Undefined for text that is no number here.
   */
  number(text: string, column?: Pick<ColumnDef<never>, 'format'>, record?: unknown, pasted?: boolean): number | undefined;
  /** What an editor starts with and a copy takes: every digit, no groups, and the decimal sign the cells show. `number` reads it back. */
  write(n: number): string;
  /** `12/25/2026` in `en-US` as `2026-12-25`. Undefined for text not shaped that way, or a locale whose days this does not read. The caller still checks it is a real day. */
  day(text: string): string | undefined;
}

type DateFormat = NonNullable<ColumnDef<unknown>['dateFormat']>;
const DAY = { year: 'numeric', month: '2-digit', day: '2-digit' } as const;
const TIME_PARTS = new Set(['hour', 'minute', 'second', 'timeStyle']);
const quoted = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Sign, digits with at most one point, exponent: a number as a program writes it. `Number` alone also takes 0x10, 0b1, and 0o7. */
const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
/** The number in a plain text, in whatever locale. */
export const plainNumber = (s: string): number | undefined => (DECIMAL.test(s) ? numberReader('en-US').read(s)?.value : undefined);
const SIGN = /^\p{Sc}$/u;
/** True when the cells follow a locale. Without one they show plain numbers, `1234.5`. */
const shown = (o: DateTextOptions): boolean => o.locale !== undefined || o.hourCycle !== undefined || o.calendarSystem !== undefined;

/**
 * The grid's readers for `o`, the counterpart of `localText`. Days only in the Gregorian calendar and in Latin digits:
 * a locale that writes them another way reads nothing here, and the ISO day stands on its own as it always does.
 */
export function localRead(o: DateTextOptions): LocalRead {
  const reader = numberReader(o.locale);
  const point = shown(o) ? undefined : numberReader('en-US');
  const write = (n: number): string => (point ?? reader).write(n);
  const number: LocalRead['number'] = (text, column, record, pasted) => {
    const s = text.trim();
    const found = reader.read(s);
    if (!found) return undefined;
    const { unit } = found;
    const of = (n: number): string => (column?.format ? optionText(column as ColumnDef<unknown>, n, record) : write(n)).trim();
    const one = unit === '' || !column?.format ? undefined : reader.read(of(1));
    const own = one?.unit ?? '';
    // What the column writes for 1 says how much one of its unit is. Any other scale, such as thousands, is not read.
    const scale = unit === '' || (own === '' && SIGN.test(unit)) ? 1 : unit !== own ? undefined : one!.ways.includes(1) ? 1 : unit === '%' && one!.ways.includes(100) ? 100 : undefined;
    // 7.1 / 100 is 0.071 and not 0.07099999999999999.
    const scaled = (n: number): number => (scale === 100 ? Number((n / 100).toPrecision(15)) : n);
    if (scale === undefined) return undefined;
    if (pasted && column?.format) {
      const same = found.ways.map(scaled).find((n) => of(n) === s);
      if (same !== undefined) return same;
    }
    const local = found.value === undefined ? undefined : scaled(found.value);
    if (!point || !DECIMAL.test(s)) return local;
    // The cells show plain numbers, so a plain one is what it says. A paste that the locale of the page reads as another number is not guessed at, unless the column writes its numbers plain too.
    const n = point.read(s)?.value;
    return pasted && column?.format && local !== undefined && local !== n ? undefined : n;
  };
  // The parts of a sample day give the locale's field order and separators; a field is read in the digits it is written in, the day and month also unpadded as a spreadsheet writes them.
  const f = dateText(o, DAY);
  const { calendar, numberingSystem } = f.resolvedOptions();
  const fields: ('year' | 'month' | 'day')[] = [];
  let source = '^';
  for (const p of f.formatToParts(Date.UTC(2026, 11, 25))) {
    if (p.type === 'year' || p.type === 'month' || p.type === 'day') {
      fields.push(p.type);
      source += p.type === 'year' ? `(\\d{${[...p.value].length}})` : '(\\d{1,2})';
    } else source += quoted(p.value);
  }
  const gregorian = fields.length === 3 && numberingSystem === 'latn' && (calendar === 'gregory' || calendar === 'iso8601');
  const shape = new RegExp(`${source}$`);
  return {
    number,
    write,
    day(text) {
      const m = gregorian ? shape.exec(text) : null;
      if (!m) return undefined;
      const at = (field: string): string => m[fields.indexOf(field as 'year') + 1] as string;
      return `${at('year').padStart(4, '0')}-${at('month').padStart(2, '0')}-${at('day').padStart(2, '0')}`;
    },
  };
}

/**
 * The grid's formatters, built once: a date-only value shows its date, a timed one its date and time to the second, or
 * both in `format`, whose time parts a date-only value leaves out.
 */
export function localText(o: DateTextOptions, format?: DateFormat): LocalText {
  const date = Object.fromEntries(Object.entries(format ?? DAY).filter(([k]) => !TIME_PARTS.has(k)));
  const day = dateText(o, Object.keys(date).length ? date : DAY);
  const at = dateText(o, format ?? { ...DAY, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const n = new Intl.NumberFormat(o.locale);
  return { time: (v) => (v.dateOnly ? day : at).format(v.wall), number: (x) => n.format(x), options: o };
}

/** The cell value of a time: ISO text in wall time, whose order is time order. */
export const timeText = (v: TimeValue | null | undefined): string | null => (v ? (v.dateOnly ? isoDate : isoLocalDateTime).format(v, '', undefined) : null);
/** Cell or pasted text as a time: a date, or a date and time with `T` or a space between. */
export const timeOf = (text: string): TimeValue | null | undefined => {
  const s = text.trim().replace(' ', 'T');
  return isoDate.parse(s, '') ?? isoLocalDateTime.parse(s, '');
};
/** Shows a time with a space for the `T`, seconds always, so every cell of a column has one precision. */
const showTime = (v: Scalar): string => (v === null ? '' : String(v).replace('T', ' '));

/** An average shows two decimals at most. */
const rounded = (fn: AggregateFn | undefined) => (fn === 'avg' ? (n: number) => Math.round(n * 100) / 100 : (n: number) => n);
const plain = (v: Scalar): string => (v === null ? '' : String(v));
/** An ISO date or date-time value in the locale; other text as it is. */
const timeScreen = (loc: LocalText) => (v: Scalar): string => {
  const t = typeof v === 'string' ? timeOf(v) : undefined;
  return t ? loc.time(t) : plain(v);
};
const numberScreen = (loc: LocalText) => (v: Scalar): string => (typeof v === 'number' ? loc.number(v) : plain(v));

/**
 * How a column's total is written: by the column's own `format`, as its cells are, else by `plain`. The `format` gets
 * no record, as for a pivot member and a filter choice, so one that names nothing or reads the record it was not
 * given leaves the total to `plain`. A count counts records and holds no value of the column, so it never asks.
 */
const totalText =
  <R>(def: ColumnDef<R> | Column<R>, fn: AggregateFn | undefined, value: (n: number) => Scalar) =>
  (plain: (n: number) => string): ((n: number) => string) => {
    const format = def.format;
    if (!format || fn === 'count') return plain;
    return (n) => {
      try {
        return format(value(n), undefined as R) || plain(n);
      } catch {
        return plain(n);
      }
    };
  };

/**
 * The column as the grid uses it: a `time` or `duration` column gets `value`, `set`, `parse`, `format` and its editor
 * from the field, and `aggregate` becomes `agg`. A resolved column resolves to itself. `units`, the grid's
 * `timeEditorMessages.units`, gives a `duration` column screen text in those letters, and its paste reads them too.
 */
export function resolveColumn<R>(def: ColumnDef<R> | Column<R>, zone: string, msgs: Pick<GridMessages, 'notDateTime' | 'notDuration'> = DEFAULT_MESSAGES, loc?: LocalText, units?: DurationUnits): Column<R> {
  const { time: field, duration, workDay, aggregate, ...rest } = def as ColumnDef<R> & Column<R>;
  checkedPin(def.id, def.pin);
  const fn = typeof aggregate === 'function' ? undefined : aggregate;
  const name = typeof aggregate === 'function' ? { of: aggregate } : { ...(fn && { fn }) };
  const dates = def.dateFormat ? localText(loc?.options ?? {}, def.dateFormat) : loc;
  if (duration) {
    if (duration.basis === 'work' && !workDay) throw new Error(`Column "${def.id}" holds work durations: it needs workDay`);
    const basis: DurationBasis = duration.basis === 'work' ? { basis: 'work', ...workDay! } : { basis: 'elapsed' };
    const value = (r: R): number | null => duration.read(r) ?? null;
    const show = (n: number): string => formatDuration(n, basis);
    // `units` letters are screen text only, as a locale's dates are: copy and export keep the English letters, paste reads both.
    const screen = units && !def.format ? (n: number): string => formatDuration(n, basis, units) : undefined;
    const total = totalText(def, fn, (n) => n);
    return {
      ...(aggregate && { agg: { ...name, value: fn === 'count' ? (r: R) => (value(r) === null ? null : 0) : value, show: fn === 'count' ? String : total(show), ...(screen && fn !== 'count' && { screen }) } }),
      type: 'number',
      editor: 'duration',
      format: (v) => (typeof v === 'number' ? show(v) : ''),
      parse: (text) => {
        const m = parseDuration(text, basis, units);
        return m === undefined ? new Error(msgs.notDuration(text)) : m;
      },
      ...(screen && { screen: (v: Scalar) => (typeof v === 'number' ? screen(v) : '') }),
      ...rest,
      value,
      basis,
      set(r, v) {
        if (v !== null && typeof v !== 'number') return r;
        const next = changedValue(v, value(r));
        return next === undefined ? r : duration.write(r, next);
      },
    };
  }
  if (!field) {
    const read = def.value;
    if (!read) throw new Error(`Column "${def.id}" needs value, time or duration`);
    const { fault } = def as Column<R>;
    const local = def.format ? undefined : def.type === 'number' ? loc && numberScreen(loc) : def.type === 'date' ? dates && timeScreen(dates) : undefined;
    const screen = fault ? (v: Scalar) => fault(v) ?? (local ?? plain)(v) : local;
    if (!aggregate) return (screen ? { ...def, screen } : def) as Column<R>;
    const value = (r: R): number | null => {
      const v = read(r);
      return fn === 'count' ? (v === null || v === '' ? null : 0) : typeof v === 'number' ? v : null;
    };
    const round = rounded(fn);
    const total = totalText(def, fn, round);
    return { ...rest, value: read, ...(screen && { screen }), agg: { ...name, value, show: total((n) => String(round(n))), ...(loc && { screen: total((n) => loc.number(round(n))) }) } };
  }
  if (fn === 'sum' || fn === 'avg') throw new Error(`Column "${def.id}" holds times: its aggregate is min, max or count`);
  // Store records are immutable, so a record object reads the same until it is replaced.
  const cache = new WeakMap<object, { readonly time: TimeValue | null; readonly text: string | null }>();
  const read = (r: R) => {
    let t = cache.get(r as object);
    if (t === undefined) {
      const time = field.read(r, zone) ?? null;
      cache.set(r as object, (t = { time, text: timeText(time) }));
    }
    return t;
  };
  const value = (r: R): string | null => read(r).text;
  // Read in UTC, an offset time's wall is its instant; a floating or date-only one reads the same in every zone.
  const instants = new WeakMap<object, number | null>();
  const sortValue = (r: R): number | null => {
    let v = instants.get(r as object);
    if (v === undefined) instants.set(r as object, (v = field.read(r, 'UTC')?.wall ?? null));
    return v;
  };
  const dateOnly = field.dateOnly === true;
  const aggScreen = fn === 'count' ? loc?.number : dates && ((n: number) => dates.time({ wall: n as TimeValue['wall'], dateOnly }));
  // The aggregate of a time column is a wall time; its cells hold the ISO text, which is what its `format` takes.
  const total = totalText(def, fn, (n) => timeText({ wall: n as TimeValue['wall'], dateOnly }));
  return {
    ...(aggregate && { agg: { ...name, value: (r: R) => read(r).time?.wall ?? null, show: fn === 'count' ? String : total((n) => showTime(timeText({ wall: n as TimeValue['wall'], dateOnly }))), ...(aggScreen && { screen: total(aggScreen) }) } }),
    ...(dates && !def.format && { screen: timeScreen(dates) }),
    type: 'date',
    editor: field.dateOnly ? 'date' : 'datetime',
    format: showTime,
    parse: (text) => {
      const v = timeOf(text);
      return v === undefined ? new Error(msgs.notDateTime(text)) : timeText(v);
    },
    ...rest,
    value,
    sortValue,
    floating: (r) => isFloating(field, r),
    recordZone: (r) => field.zone?.(r),
    set(r, v) {
      let next = v === null ? null : timeOf(String(v));
      if (next === undefined) return r;
      const prev = read(r).time;
      // The cell shows whole seconds, so an edit keeps the fraction it cannot show.
      if (next && !next.dateOnly && prev && !prev.dateOnly) next = { wall: (next.wall + (((prev.wall % 1000) + 1000) % 1000)) as TimeValue['wall'], dateOnly: false };
      if (next && field.dateOnly) next = toDateOnly(next);
      return changedValue(next, prev) === undefined ? r : field.write(r, next, zone);
    },
  };
}

export interface CellContext<R> {
  readonly id: Id;
  readonly value: Scalar;
  readonly record: R;
}

/** What a column's `mount` returns for one cell element and record. */
export interface CellView<R> {
  /** The record or its value changed, for example after a store write. */
  update(cell: CellContext<R>): void;
  unmount(): void;
}

export interface ColumnSetting {
  readonly id: string;
  readonly width: number;
  readonly pin: Pin | null;
  readonly hidden: boolean;
}

/** One level rows are grouped by: a column's value, or with `unit` the calendar cell of a date column's date. */
export interface ColumnGroup {
  readonly col: string;
  readonly unit?: BucketUnit;
}

export interface ColumnState {
  /** Every column, hidden ones included. Start-pinned first, then unpinned, then end-pinned; display order within each side. */
  readonly columns: readonly ColumnSetting[];
  /** Sort keys by priority. */
  readonly sort: readonly SortItem[];
  /** Active filters by column id, combined with AND. */
  readonly filters: Readonly<Record<string, ColumnFilter>>;
  /**
   * Conditions on column ids combined with AND and OR, applied on top of `filters` by AND. Absent when there is none.
   * A tree that names a column the grid does not have, or one it cannot filter, is dropped whole.
   */
  readonly where?: FilterNode;
  /**
   * Group levels, the outermost first, in place of `RowQuery.groupBy`. Absent when the user groups by nothing. Which
   * groups are folded is part of the query, and `Grid.getView` holds both. A pivot keeps it and does not group.
   */
  readonly group?: readonly ColumnGroup[];
  /** The columns a user made out of others, which a grid with `calculatedColumns` shows. Absent when there is none. */
  readonly calculated?: readonly CalculatedColumn[];
  /**
   * The collapsed header bands of a grid with `bands`, each by its names, the outermost first, as in `headerBands`.
   * Absent when all are open. A column such a band hides is not `hidden`, so an open band shows what the user left in it.
   */
  readonly collapsedBands?: readonly (readonly string[])[];
  /**
   * The folded column groups of a pivot with `gridPivotFolds`, each by the JSON array of its member keys, as the ids of
   * folded rows are. Absent when all are open. A column under one is not `hidden`.
   */
  readonly collapsedColumns?: readonly string[];
  /** The looks cells get by their value, in a grid with `formatRules`. Where two rules of a column fill one cell, the first does. Absent when there is none. */
  readonly formatRules?: readonly FormatRule[];
}

const UNITS: ReadonlySet<unknown> = new Set<BucketUnit>(['day', 'week', 'month', 'quarter', 'year']);
const isDateColumn = <R>(def: ColumnDef<R>): boolean => def.time !== undefined || def.type === 'date';
/** What the column menu offers to group the column by: whole values (undefined), or calendar units. */
export const groupings = <R>(def: ColumnDef<R>): readonly (BucketUnit | undefined)[] =>
  !def.groupable ? [] : !isDateColumn(def) ? [undefined] : def.groupable === true ? ['month'] : def.groupable;

/** The columns the grid adds (`TOOLS` in grid.ts). */
/** The columns the grid adds itself. */
export const TOOL_IDS: ReadonlySet<string> = new Set(['fs-number', 'fs-move', 'fs-select', 'fs-detail']);
const SIDE: Readonly<Record<string, number>> = { start: 0, null: 1, end: 2 };
/** The sides a saved state names. Before 0.5 they were `left` and `right`. */
const PINS: ReadonlyMap<unknown, Pin> = new Map([['start', 'start'], ['end', 'end'], ['left', 'start'], ['right', 'end']]);
const sideOf = (c: ColumnSetting): number => SIDE[String(c.pin)] as number;
const minWidthOf = <R>(def: ColumnDef<R>): number => def.minWidth ?? 40;
/** px. Caps widths from drags and from saved state alike. */
export const MAX_WIDTH = 4000;
const clampWidth = <R>(def: ColumnDef<R>, w: number): number => Math.min(Math.max(w, minWidthOf(def)), Math.max(MAX_WIDTH, minWidthOf(def)));

/** False for a filter that lets every record through, which the state never stores. */
export function isActive(f: ColumnFilter): boolean {
  switch (f.kind) {
    case 'text': return f.value !== '';
    case 'number': return f.min !== undefined || f.max !== undefined;
    case 'date': return f.from !== undefined || f.to !== undefined;
    default: return true;
  }
}

const isScalar = (v: unknown): v is Scalar => v === null || typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v));
const finite = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const isoDay = (v: unknown): string | undefined => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
/** In the order the operator choice offers them. Not public. */
export const TEXT_OPS = ['contains', 'notContains', 'equals', 'notEquals', 'startsWith', 'endsWith'] as const;
export const COMPARE_OPS = ['equals', 'notEquals', 'greaterThan', 'lessThan'] as const;
const isOneOf = <T>(all: readonly T[], v: unknown): v is T => all.includes(v as T);
/** How far a moving range may reach, in cells of its unit: what stays inside the years a date filter holds. */
const MAX_OFFSET = 1000;
const offset = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) <= MAX_OFFSET;
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
const entry = (v: unknown): Readonly<Record<string, unknown>> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});

/** Rebuilds a filter from untrusted input with only its well-formed fields. Null for a kind, an operator or a range it does not know. */
export function parseFilter(input: unknown): ColumnFilter | null {
  const o = entry(input);
  if (o.kind === 'text' && isOneOf(TEXT_OPS, o.op) && typeof o.value === 'string') return { kind: 'text', op: o.op, value: o.value };
  if (o.kind === 'compare' && isOneOf(COMPARE_OPS, o.op) && finite(o.value) !== undefined) return { kind: 'compare', op: o.op, value: o.value as number };
  if (o.kind === 'relative' && UNITS.has(o.unit) && offset(o.from) && offset(o.to) && o.from <= o.to) return { kind: 'relative', unit: o.unit as BucketUnit, from: o.from, to: o.to };
  if (o.kind === 'number') {
    const min = finite(o.min);
    const max = finite(o.max);
    return { kind: 'number', ...(min !== undefined && { min }), ...(max !== undefined && { max }) };
  }
  if (o.kind === 'date') {
    const from = isoDay(o.from);
    const to = isoDay(o.to);
    return { kind: 'date', ...(from !== undefined && { from }), ...(to !== undefined && { to }) };
  }
  if (o.kind === 'set' && Array.isArray(o.values)) return { kind: 'set', values: o.values.filter(isScalar) };
  if (o.kind === 'blank' && typeof o.blank === 'boolean') return { kind: 'blank', blank: o.blank };
  return null;
}

/** Groups a saved tree may nest. Deeper than this is malformed, so the tree goes. Not public: the panel reads it. */
export const MAX_WHERE_DEPTH = 8;

/**
 * Rebuilds a filter tree from untrusted input. A condition that filters nothing, and a group left with no nodes, are
 * dropped (undefined). Anything malformed refuses the whole tree (null): dropping one branch of an OR would narrow
 * the rows shown without saying so.
 */
function parseWhere(input: unknown, filterable: (key: string) => boolean, depth: number): FilterNode | null | undefined {
  const o = entry(input);
  if (o.kind === 'and' || o.kind === 'or') {
    if (depth > MAX_WHERE_DEPTH || !Array.isArray(o.nodes)) return null;
    const nodes: FilterNode[] = [];
    for (const item of o.nodes) {
      const node = parseWhere(item, filterable, depth + 1);
      if (node === null) return null;
      if (node) nodes.push(node);
    }
    return nodes.length ? { kind: o.kind, nodes } : undefined;
  }
  if (o.kind !== 'condition' || typeof o.key !== 'string' || !filterable(o.key)) return null;
  if (o.not !== undefined && typeof o.not !== 'boolean') return null;
  const filter = parseFilter(o.filter);
  if (!filter) return null;
  return isActive(filter) ? { kind: 'condition', key: o.key, filter, ...(o.not === true && { not: true }) } : undefined;
}

const filterableIn = <R>(defs: readonly ColumnDef<R>[]): ((key: string) => boolean) => {
  const byId = new Map(defs.map((d) => [d.id, d]));
  return (id) => byId.has(id) && byId.get(id)?.filterable !== false;
};

/**
 * Why `normalizeState` kept no `where` for this state: 'refused' when a part of the tree was malformed, too deeply
 * nested, or named a column that cannot be filtered, and 'empty' when it was well formed but no condition held a
 * value. Null when the tree stands, or when the state carries none. Not public: the grid tells the user which it was.
 */
export function whereRefusal<R>(defs: readonly ColumnDef<R>[], state?: ColumnState): 'refused' | 'empty' | null {
  const raw = entry(state).where;
  if (raw === undefined) return null;
  const node = parseWhere(raw, filterableIn(defs), 1);
  return node === null ? 'refused' : node === undefined ? 'empty' : null;
}

/** A column's width before any state: a timed `time` column shows a date and a time, so it starts wider. */
const initialWidth = (def: { readonly width?: number; readonly time?: { readonly dateOnly?: boolean } }): number => def.width ?? (def.time && def.time.dateOnly !== true ? 160 : 120);

/** A header cell over the display columns [from, to). An empty label is a gap, which only a pinned side keeps. */
export interface HeaderBand {
  readonly from: number;
  readonly to: number;
  readonly label: string;
}

/** How many header band rows the columns ask for: the longest `headerBands`. */
export const bandDepth = <R>(cols: readonly ColumnDef<R>[]): number => cols.reduce((n, c) => Math.max(n, c.headerBands?.length ?? 0), 0);

/**
 * The header bands over `cols` in display order, one list per band row from the outermost, `depth` rows. Columns share
 * a band while their names down to that level match and they stay on one side: [0, left) pins left, [right, length)
 * pins right. A run with no name is a band only on a pinned side, where the row's cells sit in line and a gap needs
 * one; in the middle, where cells are placed by offset, it is left out.
 */
export function bandsOf<R>(cols: readonly ColumnDef<R>[], left: number, right: number, depth = bandDepth(cols)): readonly (readonly HeaderBand[])[] {
  const side = (d: number): number => (d < left ? 0 : d < right ? 1 : 2);
  const name = (d: number, k: number): string => cols[d]?.headerBands?.[k] ?? '';
  /** The two columns carry the same names down to level `k`. */
  const alike = (a: number, b: number, k: number): boolean => {
    for (let j = 0; j <= k; j++) if (name(a, j) !== name(b, j)) return false;
    return true;
  };
  return Array.from({ length: depth }, (_, k) => {
    const row: HeaderBand[] = [];
    for (let d = 0; d < cols.length; ) {
      let e = d + 1;
      while (e < cols.length && side(e) === side(d) && alike(e, d, k)) e++;
      const label = name(d, k);
      if (label || side(d) !== 1) row.push({ from: d, to: e, label });
      d = e;
    }
    return row;
  });
}

/**
 * Keeps only state for known columns, adds missing columns with their definition defaults, clamps
 * widths, and restores side order. `state` may be untrusted parsed JSON: anything malformed is
 * dropped, never thrown on.
 */
export function normalizeState<R>(defs: readonly ColumnDef<R>[], state?: ColumnState): ColumnState {
  const byId = new Map(defs.map((d) => [d.id, d]));
  const raw = entry(state);
  const seen = new Set<string>();
  const columns: ColumnSetting[] = [];
  for (const item of list(raw.columns)) {
    const c = entry(item);
    const id = typeof c.id === 'string' ? c.id : '';
    const def = byId.get(id);
    if (!def || seen.has(id)) continue;
    seen.add(id);
    columns.push({ id, width: clampWidth(def, finite(c.width) ?? initialWidth(def)), pin: PINS.get(c.pin) ?? null, hidden: c.hidden === true });
  }
  // The grid's own columns, such as the checkboxes, come first in `defs`. One a state lacks goes where a new grid has it,
  // before the columns pinned at the start.
  let front = 0;
  for (const def of defs) {
    const tool = TOOL_IDS.has(def.id);
    if (seen.has(def.id)) {
      if (tool) front = columns.findIndex((c) => c.id === def.id) + 1;
      continue;
    }
    columns.splice(tool ? front++ : columns.length, 0, { id: def.id, width: clampWidth(def, initialWidth(def)), pin: def.pin ?? null, hidden: false });
  }
  columns.sort((a, b) => sideOf(a) - sideOf(b));
  if (columns.length && columns.every((c) => c.hidden)) columns[0] = { ...(columns[0] as ColumnSetting), hidden: false };
  const sorted = new Set<string>();
  const sort: SortItem[] = [];
  for (const item of list(raw.sort)) {
    const s = entry(item);
    const col = typeof s.col === 'string' ? s.col : '';
    if (!byId.has(col) || byId.get(col)?.sortable === false || (s.dir !== 'asc' && s.dir !== 'desc') || sorted.has(col)) continue;
    sorted.add(col);
    sort.push({ col, dir: s.dir });
  }
  const filterable = filterableIn(defs);
  const filters: [string, ColumnFilter][] = [];
  for (const [id, f] of Object.entries(entry(raw.filters))) {
    const parsed = filterable(id) ? parseFilter(f) : null;
    if (parsed && isActive(parsed)) filters.push([id, parsed]);
  }
  const where = raw.where === undefined ? undefined : parseWhere(raw.where, filterable, 1);
  const group: ColumnGroup[] = [];
  for (const item of list(raw.group)) {
    const { col, unit } = entry(item);
    const def = typeof col === 'string' ? byId.get(col) : undefined;
    if (!def || def.groupable === false || group.some((g) => g.col === col)) continue;
    if (unit !== undefined && !(UNITS.has(unit) && isDateColumn(def))) continue;
    group.push({ col: def.id, ...(unit !== undefined && { unit: unit as BucketUnit }) });
  }
  // fromEntries defines own properties, so a column id such as `__proto__` never reaches the prototype.
  return { columns, sort, filters: Object.fromEntries(filters), ...(where && { where }), ...(group.length && { group }) };
}

/** The column's filter, read from own keys only, so a column id such as `constructor` has none. */
export function filterOf(state: ColumnState, id: string): ColumnFilter | undefined {
  return Object.hasOwn(state.filters, id) ? state.filters[id] : undefined;
}

/**
 * Header activation. Without `add` the column becomes the only key and its direction cycles
 * asc, desc, none; with `add` it cycles in place and other keys stay.
 */
export function cycleSort(sort: readonly SortItem[], col: string, add: boolean): readonly SortItem[] {
  const at = sort.findIndex((s) => s.col === col);
  const dir = at < 0 ? 'asc' : sort[at]?.dir === 'asc' ? 'desc' : null;
  if (!add) return dir ? [{ col, dir }] : [];
  if (at < 0) return [...sort, { col, dir: 'asc' }];
  return dir ? sort.map((s, i) => (i === at ? { col, dir } : s)) : sort.filter((_, i) => i !== at);
}

const replace = (state: ColumnState, id: string, patch: Partial<ColumnSetting>): ColumnState => ({
  ...state,
  columns: state.columns.map((c) => (c.id === id ? { ...c, ...patch } : c)),
});

/** Whether a column at `width` still shares spare width: nobody has set another one. */
const flexes = <R>(def: ColumnDef<R>, width: number): boolean => (def.flex ?? 0) > 0 && width === clampWidth(def, initialWidth(def));

/** The user's width. One pixel off the initial one on a `flex` column, which would else take its share again. */
export function setWidth<R>(state: ColumnState, def: ColumnDef<R>, width: number): ColumnState {
  const w = clampWidth(def, Math.round(width));
  return putWidth(state, def.id, flexes(def, w) ? w + 1 : w);
}

export function putWidth(state: ColumnState, id: string, width: number): ColumnState {
  return state.columns.find((c) => c.id === id)?.width === width ? state : replace(state, id, { width });
}

/** The shown columns' widths, with what they leave free of `view` px shared out by `flex` in whole pixels. */
export function flexed<R>(cols: readonly ColumnDef<R>[], widths: readonly number[], view: number): readonly number[] {
  let spare = view - widths.reduce((a, b) => a + b, 0);
  const share = cols.map((c, d) => (flexes(c, widths[d] as number) ? (c.flex as number) : 0));
  let left = share.reduce((a, b) => a + b, 0);
  if (spare <= 0 || !left) return widths;
  return widths.map((w, d) => {
    const s = share[d] as number;
    if (!s) return w;
    const add = Math.round((spare * s) / left);
    spare -= add;
    left -= s;
    return w + add;
  });
}

export function setHidden(state: ColumnState, id: string, hidden: boolean): ColumnState {
  const c = state.columns.find((x) => x.id === id);
  if (!c || c.hidden === hidden) return state;
  if (hidden && state.columns.every((x) => x.id === id || x.hidden)) return state;
  return replace(state, id, { hidden });
}

/**
 * Moves the column to a new side. Pinning lands it at the inner edge of that side (the end of the
 * left block, the start of the right block); unpinning lands it next to the side it left.
 */
export function setPin(state: ColumnState, id: string, pin: Pin | null): ColumnState {
  const c = state.columns.find((x) => x.id === id);
  if (!c || c.pin === checkedPin(id, pin)) return state;
  const rest = state.columns.filter((x) => x.id !== id);
  const lefts = rest.filter((x) => x.pin === 'start').length;
  const rights = rest.filter((x) => x.pin === 'end').length;
  const at = pin === 'start' || (pin === null && c.pin === 'start') ? lefts : rest.length - rights;
  return { ...state, columns: [...rest.slice(0, at), { ...c, pin }, ...rest.slice(at)] };
}

/** Moves `id` next to `target` on the same side. Columns never cross sides by moving. */
export function moveBeside(state: ColumnState, id: string, target: string, after: boolean): ColumnState {
  const c = state.columns.find((x) => x.id === id);
  const t = state.columns.find((x) => x.id === target);
  if (!c || !t || c === t || c.pin !== t.pin) return state;
  const rest = state.columns.filter((x) => x !== c);
  const at = rest.indexOf(t) + (after ? 1 : 0);
  const columns = [...rest.slice(0, at), c, ...rest.slice(at)];
  return columns.every((x, i) => x === state.columns[i]) ? state : { ...state, columns };
}

/** Moves the column one visible place left (-1) or right (+1) within its side. */
export function moveStep(state: ColumnState, id: string, step: -1 | 1): ColumnState {
  const i = state.columns.findIndex((x) => x.id === id);
  const c = state.columns[i];
  if (!c) return state;
  for (let j = i + step; j >= 0 && j < state.columns.length; j += step) {
    const t = state.columns[j] as ColumnSetting;
    if (t.pin !== c.pin) break;
    if (!t.hidden) return moveBeside(state, id, t.id, step > 0);
  }
  return state;
}

export function setFilter(state: ColumnState, id: string, filter: ColumnFilter | null): ColumnState {
  const on = filter !== null && isActive(filter);
  if (!on && !Object.hasOwn(state.filters, id)) return state;
  const rest = Object.entries(state.filters).filter(([k]) => k !== id);
  return { ...state, filters: Object.fromEntries(on ? [...rest, [id, filter]] : rest) };
}

/**
 * The state with each moving range (`relative`) as the dates it covers now, for a query, a server and a pivot. The same
 * object when there is none.
 */
export function datedState(state: ColumnState, at: RelativeDatesOptions): ColumnState {
  const dated = (f: ColumnFilter): ColumnFilter => (f.kind === 'relative' ? relativeDates(f, at) : f);
  const tree = (n: FilterNode): FilterNode => {
    if (n.kind !== 'condition') {
      const nodes = n.nodes.map(tree);
      return nodes.every((c, i) => c === n.nodes[i]) ? n : { ...n, nodes };
    }
    const filter = dated(n.filter);
    return filter === n.filter ? n : { ...n, filter };
  };
  const filters = Object.values(state.filters).some((f) => f.kind === 'relative') ? Object.fromEntries(Object.entries(state.filters).map(([id, f]) => [id, dated(f)])) : state.filters;
  const where = state.where && tree(state.where);
  return filters === state.filters && where === state.where ? state : { ...state, filters, ...(where && { where }) };
}

/** The `YYYY-MM-DD` part of an ISO date or date-time value; anything else is no day, so a date filter drops it. */
const day = (v: Scalar): string | undefined => {
  const d = typeof v === 'string' ? v.slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined;
};

const isEmpty = (v: Scalar): boolean => v === null || v === '';

/** What a negated operator is the complement of, or null for any other filter. */
const positive = (f: ColumnFilter): ColumnFilter | null =>
  (f.kind === 'text' || f.kind === 'compare') && f.op === 'notEquals' ? { ...f, op: 'equals' } : f.kind === 'text' && f.op === 'notContains' ? { ...f, op: 'contains' } : null;

/**
 * The filter as a predicate, built once per query: text matching ignores case, and a set filter looks values up in a
 * Set. A moving range is read in the runtime's zone here; `datedState` has turned a grid's own into dates before.
 */
export function filterTest(f: ColumnFilter): (v: Scalar) => boolean {
  const is = positive(f);
  if (is) {
    const test = filterTest(is);
    return (v) => !test(v);
  }
  switch (f.kind) {
    case 'text': {
      const q = f.value.toLowerCase();
      return (v) => {
        const s = v === null ? '' : String(v).toLowerCase();
        return f.op === 'equals' ? s === q : f.op === 'startsWith' ? s.startsWith(q) : f.op === 'endsWith' ? s.endsWith(q) : s.includes(q);
      };
    }
    case 'compare':
      return (v) => typeof v === 'number' && (f.op === 'equals' ? v === f.value : f.op === 'greaterThan' ? v > f.value : v < f.value);
    case 'relative':
      return filterTest(relativeDates(f, { zone: Intl.DateTimeFormat().resolvedOptions().timeZone }));
    case 'number':
      return (v) => typeof v === 'number' && (f.min === undefined || v >= f.min) && (f.max === undefined || v <= f.max);
    case 'date':
      return (v) => {
        const d = day(v);
        return d !== undefined && (f.from === undefined || d >= f.from) && (f.to === undefined || d <= f.to);
      };
    case 'set': {
      const values = new Set(f.values);
      return (v) => values.has(v);
    }
    case 'blank':
      return (v) => isEmpty(v) === f.blank;
  }
}

export function matchesFilter(f: ColumnFilter, v: Scalar): boolean {
  return filterTest(f)(v);
}

/** No value at all is one empty value, so a record without a label is blank and a set filter can still ask for it. */
const valuesOf = <R>(many: (record: R) => readonly Scalar[], record: R): readonly Scalar[] => {
  const vs = many(record);
  return vs.length ? vs : NO_VALUE;
};
const NO_VALUE: readonly Scalar[] = [null];

/**
 * The filter over a record's cell, built once per column and filter. A `values` column passes when one of its values
 * passes, so a record labelled `API, UI` is found by `API` and not by `API v`, and it is blank while every value it
 * holds is empty, the record with no value at all included. A negated operator passes when none of the values is it.
 */
export function cellTest<R>(col: Pick<Column<R>, 'value' | 'values'>, f: ColumnFilter): (record: R) => boolean {
  const is = positive(f);
  if (is) {
    const test = cellTest(col, is);
    return (r) => !test(r);
  }
  const test = filterTest(f);
  const many = col.values;
  if (!many) return (r) => test(col.value(r));
  if (f.kind === 'blank') return (r) => valuesOf(many, r).every(isEmpty) === f.blank;
  return (r) => valuesOf(many, r).some(test);
}

/** A cell as the grid draws it: the locale's text where the column has one, else its `format`, else the value as text. */
export const screenText = <R>(col: Column<R>, v: Scalar, record: R): string => (col.screen ? col.screen(v) : col.format ? col.format(v, record) : plain(v));

/**
 * The label of one of a column's `options`, as the editor shows it and the filters list it. The filters and the pivot
 * have no record to give `format`, so a `format` that names nothing or reads the record it was not given falls back to
 * the value's own text rather than throwing.
 */
export const optionText = <R>(col: Pick<ColumnDef<R>, 'format'>, v: Scalar, record?: R): string => {
  try {
    return (col.format ? col.format(v, record as R) : '') || plain(v);
  } catch {
    return plain(v);
  }
};

/** The words of a search text, lowercased and in the order typed. Empty when the text holds none. */
export const searchWords = (text: string): readonly string[] => text.toLowerCase().split(/\s+/).filter((w) => w !== '');

/** Screen text of a record's searched cells, by display column, lowercased. Not public: the grid builds one per layout. */
export interface CellText<R> {
  of(record: R): readonly string[];
}

/**
 * The text the search reads, made once per record and kept while the searched columns stand: formatting 100,000 rows
 * by 12 columns costs about 300 ms and reading the text again 25 ms, so only the first keystroke pays. `cols` are the
 * grid's visible columns in display order, so a hit answers in display columns; one with `searchable: false` reads as
 * empty. A record the store replaces is formatted again, since the text is kept against the record object.
 */
export function cellText<R>(cols: readonly Column<R>[]): CellText<R> {
  const made = new WeakMap<object, readonly string[]>();
  // A `values` column may show its values shortened or counted, so each of them is searched beside the cell's own text.
  const cell = (c: Column<R>, record: R): string => {
    const text = screenText(c, c.value(record), record);
    return c.values ? [text, ...c.values(record).map((v) => optionText(c, v, record))].join(' ') : text;
  };
  const make = (record: R): readonly string[] => cols.map((c) => (c.searchable === false ? '' : cell(c, record).toLowerCase()));
  return {
    of(record) {
      if (record === null || typeof record !== 'object') return make(record);
      let t = made.get(record);
      if (!t) made.set(record, (t = make(record)));
      return t;
    },
  };
}

/** The search as the grid applies it. Not public. */
export interface Finder<R> {
  /** Every word is in some searched cell of the record, so the row matches. */
  match(record: R): boolean;
  /** Display columns of the cells that hold a word, ascending. Empty for a record that is no match. */
  found(record: R): readonly number[];
}

/**
 * The words over the cell text. A row matches when each word is in some cell, so two words may sit in different columns.
 * `heads` gives the column whose cell stands in each one (`headsOf`), and a cell under another holds no word.
 */
export function createFinder<R>(text: CellText<R>, words: readonly string[], heads?: (record: R) => readonly number[] | null): Finder<R> {
  const seen = (record: R): readonly string[] => {
    const cells = text.of(record);
    const at = heads?.(record);
    return at ? cells.map((c, d) => ((at[d] ?? d) === d ? c : '')) : cells;
  };
  const match = (cells: readonly string[]): boolean => words.every((w) => cells.some((c) => c.includes(w)));
  return {
    match: (record) => match(seen(record)),
    found(record) {
      const cells = seen(record);
      if (!match(cells)) return [];
      const out: number[] = [];
      cells.forEach((c, d) => {
        if (words.some((w) => c.includes(w))) out.push(d);
      });
      return out;
    },
  };
}

/**
 * The tree as a predicate, built once per query. `not` is the plain complement, so a record with an empty value
 * passes exactly one of a condition and its `not`. Null when a condition names a column that is not here: the tree
 * then applies nowhere, as a malformed saved one does, rather than narrowing the rows by the branches that do resolve.
 */
function whereTest<R>(node: FilterNode, column: (key: string) => Column<R> | undefined): ((record: R) => boolean) | null {
  if (node.kind === 'condition') {
    const def = column(node.key);
    if (!def) return null;
    const test = cellTest(def, node.filter);
    return node.not ? (r) => !test(r) : test;
  }
  const tests: ((record: R) => boolean)[] = [];
  for (const child of node.nodes) {
    const test = whereTest(child, column);
    if (!test) return null;
    tests.push(test);
  }
  // normalizeState drops an empty group, so only a hand-built tree reaches one: an empty AND then keeps every record and an empty OR none.
  return node.kind === 'and' ? (r) => tests.every((t) => t(r)) : (r) => tests.some((t) => t(r));
}

/**
 * The query the grid derives rows with: column filters AND the state's `where` AND the query's own filter; a non-empty
 * sort model replaces the query's sort, and `state.group` its `groupBy`, with weeks from Monday and Gregorian months.
 * `zone` is the grid's: `time` columns read in it. Default: the runtime's zone. A filter that moves with the day is read
 * once, here: its today is that of `zone` at `dates.now` (default: the clock), its weeks and months those of `dates`.
 */
export function queryOf<R>(defs: readonly ColumnDef<R>[], given: ColumnState, query: RowQuery<R>, zone = Intl.DateTimeFormat().resolvedOptions().timeZone, dates?: Omit<RelativeDatesOptions, 'zone'>): RowQuery<R> {
  const state = datedState(given, { ...dates, zone });
  const byId = new Map(defs.map((d) => [d.id, resolveColumn(d, zone)]));
  const tests = Object.entries(state.filters).flatMap(([id, f]) => {
    const def = byId.get(id);
    return def ? [cellTest(def, f)] : [];
  });
  const where = state.where && whereTest(state.where, (key) => byId.get(key));
  if (where) tests.push(where);
  const sort = state.sort.flatMap((s): SortKey<R>[] => {
    const def = byId.get(s.col);
    if (!def) return [];
    return [def.compare ? { value: def.value, dir: s.dir, compare: def.compare } : { value: def.sortValue ?? def.value, dir: s.dir }];
  });
  const own = query.filter;
  const aggregates = [...byId.values()].flatMap((c): BucketAggregate<R>[] => (c.agg?.of ? [{ key: c.id, fn: c.agg.of }] : c.agg?.fn ? [{ key: c.id, fn: c.agg.fn, value: c.agg.value }] : []));
  return {
    ...query,
    ...(aggregates.length ? { aggregates: [...(query.aggregates ?? []), ...aggregates] } : {}),
    ...(sort.length ? { sort } : {}),
    ...(state.group?.length ? { groupBy: groupLevels([...byId.values()], state.group, { msgs: DEFAULT_MESSAGES, text: {} }) } : {}),
    ...(tests.length ? { filter: (r: R) => (own ? own(r) : true) && tests.every((t) => t(r)) } : {}),
  };
}
