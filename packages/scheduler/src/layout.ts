import { bucketEnd, bucketStart, type Id } from '@flowact/data';
import type { WallRange, WallTime } from '@flowact/recurrence';
import type { Minute, WorkCalendar } from '@flowact/scheduling';
import { nonWorkingRuns, packLanes as packRow, timeScale, type TickCell, type UnitStep } from '@flowact/timeline';
import { byStart, heldSpan, type Occurrence } from './events.ts';
import type { Times } from './times.ts';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MINUTE = 60_000;
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** 0 Sunday to 6 Saturday. Day 0 (1970-01-01) was a Thursday. */
const weekday = (day: number) => mod(day + 4, 7);

/** `w`; RangeError unless it is a weekday, 0 Sunday to 6 Saturday. */
export function checkedWeekday(name: string, w: number): number {
  if (!Number.isInteger(w) || w < 0 || w > 6) throw new RangeError(`${name} must be 0..6: ${w}`);
  return w;
}

/** Whether day number `day` (days since 1970-01-01) is not one of `hidden`. */
export function shownDay(hidden: readonly number[] = []): (day: number) => boolean {
  const out = new Set(hidden.map((w) => checkedWeekday('hiddenWeekdays', w)));
  return (day) => !out.has(weekday(day));
}

/** Midnight of the first day of the week holding `t`. `weekStart` is 0 Sunday to 6 Saturday; other values throw RangeError. */
export function startOfWeek(t: WallTime, weekStart = 1): WallTime {
  const day = Math.floor(t / DAY);
  return ((day - mod(weekday(day) - checkedWeekday('weekStart', weekStart), 7)) * DAY) as WallTime;
}

/** The calendar month or year holding `t`, in `calendarSystem` (an `Intl` calendar id), Gregorian without one. */
export function calendarCell(unit: 'month' | 'year', t: WallTime, calendarSystem?: string): WallRange {
  const o = calendarSystem === undefined ? undefined : { calendarSystem };
  return { from: bucketStart(unit, t, o), to: bucketEnd(unit, t, o) };
}

/** `weeks`; RangeError unless it is a whole number from 1. */
export function checkedWeeks(weeks: number): number {
  if (!Number.isInteger(weeks) || weeks < 1) throw new RangeError(`the weeks of a month view must be a whole number from 1: ${weeks}`);
  return weeks;
}

/** `hours` as ms after midnight; RangeError unless whole hours with `0 <= from < to <= 24`. */
export function shownHours(hours: TimeGridOptions['hours'] = { from: 0, to: 24 }): readonly [number, number] {
  const { from, to } = hours;
  if (!(Number.isInteger(from) && Number.isInteger(to) && from >= 0 && from < to && to <= 24)) throw new RangeError(`hours must be whole hours with 0 <= from < to <= 24: ${from} to ${to}`);
  return [from * HOUR, to * HOUR];
}

/**
 * The `cell`s of `calendar` with no working minute in the shown `hours` of the day at midnight `day`, placed down a
 * time-grid column of `hh` px per hour from its top.
 */
export function columnShade(calendar: WorkCalendar, day: number, [from, to]: readonly [number, number], hh: number, cell: UnitStep): readonly TickCell[] {
  const axis = timeScale({ start: ((day + from) / MINUTE) as Minute, end: ((day + to) / MINUTE) as Minute, zoom: { name: 'column', rows: [cell], pxPerDay: 24 * hh } });
  return nonWorkingRuns(axis, calendar, 0, ((to - from) / HOUR) * hh, cell);
}

/** Whether the day at midnight `day` has no working minute on `calendar`. */
export const offDay = (calendar: WorkCalendar, day: number): boolean => calendar.workBetween((day / MINUTE) as Minute, ((day + DAY) / MINUTE) as Minute) === 0;

/** `[start, end]` cut to `[lo, hi]`. Wholly outside, it is a zero-long part at the nearer edge, with room for `min` above `hi`. */
export function cutTo(start: number, end: number, lo: number, hi: number, min: number): readonly [number, number] {
  if (start >= hi) {
    const at = Math.max(lo, hi - min);
    return [at, at];
  }
  const a = Math.max(start, lo);
  return [a, Math.max(a, Math.min(end, hi))];
}

/** Whether the shown hours cut the part of `o` in the day from `dayStart` above and below it; midnight does not count. */
export const cutSides = (o: Occurrence, dayStart: number, [lo, hi]: readonly [number, number]): readonly [boolean, boolean] => [
  lo > 0 && o.start < dayStart + lo,
  hi < DAY && (o.end > dayStart + hi || o.start >= dayStart + hi),
];

/** First and last day numbers `[start, end)` covers. An end at midnight does not reach into that day. */
function dayRange(start: number, end: number): [number, number] {
  const first = Math.floor(start / DAY);
  return [first, Math.max(first, Math.ceil(end / DAY) - 1)];
}

/** First and last day numbers an occurrence covers. An end at midnight does not reach into that day. */
const days = (o: Occurrence): [number, number] => dayRange(o.start, o.end);

/** `[a, b)` cut to `[lo, hi)`, or null when nothing is left. */
function clip(a: number, b: number, lo: number, hi: number): readonly [number, number] | null {
  const s = Math.max(a, lo);
  const e = Math.min(b, hi);
  return e > s ? [s, e] : null;
}

/** Events of a day or longer, and all-day events, go to the all-day row. */
const isTimed = (o: Occurrence) => !o.allDay && o.end - o.start < DAY;

/** First-fit lanes for day spans sorted by first day: each span gets the lowest lane free on all its days. */
function packLanes<T extends { readonly first: number; readonly last: number }>(spans: readonly T[]): (T & { lane: number })[] {
  const laneEnd: number[] = [];
  return spans.map((s) => {
    let lane = laneEnd.findIndex((end) => end < s.first);
    if (lane < 0) lane = laneEnd.length;
    laneEnd[lane] = s.last;
    return { ...s, lane };
  });
}

/** A run of days of one occurrence inside a row of days (the all-day row, or one month week). */
export interface DaySegment {
  readonly occurrence: Occurrence;
  /** Index of the first covered day in the row. */
  readonly day: number;
  /** Days from the first to the last shown covered day of the row, hidden days between them included. */
  readonly span: number;
  readonly lane: number;
  /** The occurrence started before the row or its first shown day in it, or continues after the last. */
  readonly continuesBefore: boolean;
  readonly continuesAfter: boolean;
}

/** Segments cut to the shown days: they start and end on shown days, and an occurrence on hidden days only has none. */
function segments(occs: readonly Occurrence[], rowFirst: number, rowDays: number, shown: (day: number) => boolean): DaySegment[] {
  const rowLast = rowFirst + rowDays - 1;
  const spans = [];
  for (const occurrence of occs) {
    const [a, b] = days(occurrence);
    let first = Math.max(a, rowFirst);
    let last = Math.min(b, rowLast);
    while (first <= last && !shown(first)) first++;
    while (last >= first && !shown(last)) last--;
    if (first > last) continue;
    spans.push({ occurrence, first, last, continuesBefore: a < first, continuesAfter: b > last });
  }
  spans.sort((x, y) => x.first - y.first || y.last - x.last || byStart(x.occurrence, y.occurrence));
  return packLanes(spans).map(({ occurrence, first, last, lane, continuesBefore, continuesAfter }) => ({ occurrence, day: first - rowFirst, span: last - first + 1, lane, continuesBefore, continuesAfter }));
}

/** A timed occurrence's part within one day column. */
export interface TimedItem {
  readonly occurrence: Occurrence;
  /** The part inside the day: the occurrence clipped to midnight on both sides, and to `TimeGridOptions.hours`. */
  readonly start: WallTime;
  readonly end: WallTime;
  /** Position among the side-by-side columns of its overlap cluster. */
  readonly column: number;
  readonly columns: number;
}

/**
 * One side of an occurrence's buffer within one day column, cut to the day and to `TimeGridOptions.hours`, in the
 * column of its event. A day that only the buffer reaches has a part here and no `TimedItem`.
 */
export interface TimedBuffer {
  readonly occurrence: Occurrence;
  readonly side: 'before' | 'after';
  readonly start: WallTime;
  readonly end: WallTime;
  readonly column: number;
  readonly columns: number;
}

export interface TimeGridOptions {
  /** Midnight of the first day. */
  readonly start: WallTime;
  readonly days: number;
  /**
   * Shortest height an item is drawn with, in ms of the time axis. Packing treats every item as at least
   * this long (and a zero-length one as 1 ms), so items drawn that tall do not cover each other.
   */
  readonly minDuration?: number;
  /**
   * Most side-by-side columns a cluster is drawn with. A cluster that needs more keeps its items in the
   * first `maxColumns - 1` columns and gathers the rest into one `TimedMore` in the last column. Default unlimited.
   */
  readonly maxColumns?: number;
  /** Days of these weekdays get no items: their lists stay empty and all-day segments are cut to the other days. */
  readonly hiddenWeekdays?: readonly number[];
  /**
   * Hours of each day the grid shows. Items are cut to them; an item wholly outside them is a zero-long item at the
   * nearer edge (drawn `minDuration` tall, inside the hours), so no event is hidden. Whole hours with
   * `0 <= from < to <= 24`, else RangeError. Default the whole day.
   */
  readonly hours?: { readonly from: number; readonly to: number };
  /** All-day lanes shown; segments in higher lanes count toward `TimeGrid.allDayMore` of each shown day they cover. Default unlimited. */
  readonly maxAllDayLanes?: number;
}

/** The items of one cluster hidden by `maxColumns`, drawn as a "+K" control in the last column. */
export interface TimedMore {
  /** From the first hidden start to the last hidden drawn end (each item at least `minDuration` long). */
  readonly start: WallTime;
  readonly end: WallTime;
  readonly column: number;
  readonly columns: number;
  /** In start order, each with its column and count before capping. */
  readonly items: readonly TimedItem[];
}

export interface TimeGrid {
  /** All-day events and events of a day or longer, packed into lanes across the days. */
  readonly allDay: readonly DaySegment[];
  /** Lanes the all-day segments need, `maxAllDayLanes` or not. */
  readonly allDayLanes: number;
  /** Per day, the all-day segments hidden by `maxAllDayLanes`. */
  readonly allDayMore: readonly number[];
  /** One list per day, in start order, without the items hidden by `maxColumns`. */
  readonly columns: readonly (readonly TimedItem[])[];
  /** One list per day of the clusters capped by `maxColumns`, in start order. */
  readonly more: readonly (readonly TimedMore[])[];
  /** One list per day of the buffer parts to draw, absent when no shown event has a buffer. */
  readonly buffers?: readonly (readonly TimedBuffer[])[];
}

/** An occurrence's share of one day column: its own part when it has one there, and each buffer part. */
interface DayPart {
  readonly occurrence: Occurrence;
  /** Null on a day that only a buffer reaches. */
  readonly item: { readonly start: number; readonly end: number; readonly visualEnd: number } | null;
  readonly before: readonly [number, number] | null;
  readonly after: readonly [number, number] | null;
  /** The held part of the day: what packing keeps clear, so a strip never sits under another event's box. */
  readonly from: number;
  readonly to: number;
}

/**
 * Day and week view layout. Timed events crossing midnight are split per day. Within a day, items that
 * overlap directly or through a chain form a cluster; each item takes the first column free at the start of
 * the span it holds (its buffers included), and every item of a cluster reports the cluster's column count,
 * or `maxColumns` when capped.
 */
export function timeGrid(occs: readonly Occurrence[], options: TimeGridOptions): TimeGrid {
  const firstDay = Math.floor(options.start / DAY);
  const min = Math.max(options.minDuration ?? 0, 1);
  const shown = shownDay(options.hiddenWeekdays);
  const [lo, hi] = shownHours(options.hours);
  const parts: DayPart[][] = Array.from({ length: options.days }, () => []);
  const untimed: Occurrence[] = [];
  let anyBuffer = false;
  for (const o of occs) {
    if (!isTimed(o)) {
      untimed.push(o);
      continue;
    }
    const [hs, he] = heldSpan(o);
    const [a, b] = dayRange(hs, he);
    const [oa, ob] = days(o);
    for (let d = Math.max(a, firstDay); d <= Math.min(b, firstDay + options.days - 1); d++) {
      if (!shown(d)) continue;
      const dayLo = d * DAY + lo;
      const dayHi = d * DAY + hi;
      const item = d >= oa && d <= ob ? ((): DayPart['item'] => {
        const [start, end] = cutTo(Math.max(o.start, d * DAY), Math.min(o.end, (d + 1) * DAY), dayLo, dayHi, min);
        return { start, end, visualEnd: Math.max(end, start + min) };
      })() : null;
      const before = o.heldFrom === undefined ? null : clip(o.heldFrom, o.start, dayLo, dayHi);
      const after = o.heldTo === undefined ? null : clip(o.end, o.heldTo, dayLo, dayHi);
      if (!item && !before && !after) continue;
      if (before || after) anyBuffer = true;
      const edges = [...(item ? [item.start, item.visualEnd] : []), ...(before ?? []), ...(after ?? [])];
      parts[d - firstDay]!.push({ occurrence: o, item, before, after, from: Math.min(...edges), to: Math.max(...edges) });
    }
  }
  const max = Math.max(1, options.maxColumns ?? Infinity);
  const more: TimedMore[][] = [];
  const buffers: TimedBuffer[][] = [];
  const columns = parts.map((day) => {
    day.sort((x, y) => x.from - y.from || y.to - x.to || byStart(x.occurrence, y.occurrence));
    const out: TimedItem[] = [];
    const capped: TimedMore[] = [];
    const strips: TimedBuffer[] = [];
    let cluster: (DayPart & { column: number })[] = [];
    let colEnd: number[] = [];
    let clusterEnd = -Infinity;
    const close = () => {
      const n = colEnd.length;
      const hidden: TimedItem[] = [];
      let start = Infinity;
      let end = -Infinity;
      for (const p of cluster) {
        const drawn = n <= max || p.column < max - 1;
        const columns = n <= max ? n : max;
        if (p.item) {
          const item = { occurrence: p.occurrence, start: p.item.start as WallTime, end: p.item.end as WallTime, column: p.column };
          if (drawn) out.push({ ...item, columns });
          else {
            hidden.push({ ...item, columns: n });
            start = Math.min(start, p.item.start);
            end = Math.max(end, p.item.visualEnd);
          }
        }
        // A "+K" stands for the events it hides, so their buffers are not drawn either.
        if (!drawn) continue;
        for (const [side, span] of [['before', p.before], ['after', p.after]] as const) {
          if (span) strips.push({ occurrence: p.occurrence, side, start: span[0] as WallTime, end: span[1] as WallTime, column: p.column, columns });
        }
      }
      if (hidden.length) capped.push({ start: start as WallTime, end: end as WallTime, column: max - 1, columns: max, items: hidden });
    };
    for (const p of day) {
      if (p.from >= clusterEnd) {
        close();
        cluster = [];
        colEnd = [];
        clusterEnd = -Infinity;
      }
      let column = colEnd.findIndex((end) => end <= p.from);
      if (column < 0) column = colEnd.length;
      colEnd[column] = p.to;
      clusterEnd = Math.max(clusterEnd, p.to);
      cluster.push({ ...p, column });
    }
    close();
    more.push(capped);
    buffers.push(strips);
    return out;
  });
  const allDay = segments(untimed, firstDay, options.days, shown);
  const maxAllDay = options.maxAllDayLanes ?? Infinity;
  const allDayMore = Array.from({ length: options.days }, () => 0);
  for (const s of allDay) if (s.lane >= maxAllDay) for (let d = s.day; d < s.day + s.span; d++) if (shown(firstDay + d)) allDayMore[d]!++;
  return { allDay, allDayLanes: allDay.reduce((n, s) => Math.max(n, s.lane + 1), 0), allDayMore, columns, more, ...(anyBuffer && { buffers }) };
}

/** The month as a Gregorian `year` and `month`, or as the `calendarSystem` month holding `date`. */
export type MonthGridOptions = {
  /** First day of a week, 0 Sunday to 6 Saturday. Default 1, Monday. */
  readonly weekStart?: number;
  /** Lanes shown per day cell; segments in higher lanes count toward that cell's "+N more". Default unlimited. */
  readonly maxLanes?: number;
  /** Segments are cut to the days of the other weekdays, and days of these weekdays count no "+N more". */
  readonly hiddenWeekdays?: readonly number[];
} & (
  | {
      readonly year: number;
      /** 1 to 12. */
      readonly month: number;
    }
  | {
      readonly date: WallTime;
      /** An `Intl` calendar id such as `persian`. Default Gregorian. */
      readonly calendarSystem?: string;
      /** This many weeks from the one holding `date`, in place of the weeks of its month. */
      readonly weeks?: number;
    }
);

export interface MonthWeek {
  /** Midnight of the week's first day. */
  readonly start: WallTime;
  /** Every segment of the week, including those in lanes past `maxLanes`. */
  readonly segments: readonly DaySegment[];
  /** Per day cell, the number of segments hidden by `maxLanes`. */
  readonly more: readonly number[];
}

/**
 * Month view layout: whole weeks from the one holding the month's first day to the one holding its last day, or `weeks` of them. Each
 * occurrence becomes one segment per week it touches, packed into lanes within the week.
 */
export function monthGrid(occs: readonly Occurrence[], options: MonthGridOptions): MonthWeek[] {
  const weeks = 'date' in options ? options.weeks : undefined;
  const m = 'date' in options ? calendarCell('month', options.date, options.calendarSystem) : { from: new Date(0).setUTCFullYear(options.year, options.month - 1, 1), to: new Date(0).setUTCFullYear(options.year, options.month, 1) };
  const first = weeks === undefined || !('date' in options) ? m.from : options.date;
  const last = m.to / DAY - 1;
  const gridStart = Math.floor(startOfWeek(first as WallTime, options.weekStart) / DAY);
  const count = weeks === undefined ? Math.ceil((last - gridStart + 1) / 7) : checkedWeeks(weeks);
  const byWeek: Occurrence[][] = Array.from({ length: count }, () => []);
  for (const o of occs) {
    const [a, b] = days(o);
    for (let w = Math.max(0, Math.floor((a - gridStart) / 7)); w <= Math.min(count - 1, Math.floor((b - gridStart) / 7)); w++) (byWeek[w] as Occurrence[]).push(o);
  }
  const maxLanes = options.maxLanes ?? Infinity;
  const shown = shownDay(options.hiddenWeekdays);
  return byWeek.map((list, w) => {
    const first = gridStart + 7 * w;
    const segs = segments(list, first, 7, shown);
    const more = [0, 0, 0, 0, 0, 0, 0];
    for (const s of segs) if (s.lane >= maxLanes) for (let d = s.day; d < s.day + s.span; d++) if (shown(first + d)) more[d] = (more[d] as number) + 1;
    return { start: ((gridStart + 7 * w) * DAY) as WallTime, segments: segs, more };
  });
}

export interface AgendaDay {
  /** Midnight of the day. */
  readonly day: WallTime;
  readonly occurrences: readonly Occurrence[];
}

/** Agenda view: days of `range` that have occurrences, in order. A multi-day occurrence is listed on each of its days. */
export function agenda(occs: readonly Occurrence[], range: WallRange): AgendaDay[] {
  const from = Math.floor(range.from / DAY);
  const to = Math.ceil(range.to / DAY) - 1;
  const byDay = new Map<number, Occurrence[]>();
  for (const o of [...occs].sort(byStart)) {
    const [a, b] = days(o);
    for (let d = Math.max(a, from); d <= Math.min(b, to); d++) {
      let list = byDay.get(d);
      if (!list) byDay.set(d, (list = []));
      list.push(o);
    }
  }
  return [...byDay].sort(([a], [b]) => a - b).map(([d, list]) => ({ day: (d * DAY) as WallTime, occurrences: list }));
}

/** An event drawn in a resource row: its lane and its span on the time axis, in px. */
export interface LaneItem {
  readonly occurrence: Occurrence;
  readonly lane: number;
  readonly x: number;
  readonly width: number;
}

/** A "+K" button for overlapping events of a row past `maxLanes`, over the span they cover, in px. */
export interface LaneMore {
  readonly x: number;
  readonly width: number;
  readonly items: readonly Occurrence[];
}

/** One side of a drawn event's buffer in a resource row, in the lane of its event, in px. */
export interface LaneBuffer {
  readonly occurrence: Occurrence;
  readonly side: 'before' | 'after';
  readonly lane: number;
  readonly x: number;
  readonly width: number;
}

export interface ResourceRow {
  /** Events in lanes below `maxLanes`, in drawn order. */
  readonly items: readonly LaneItem[];
  /** Lanes the row's events need; more than `maxLanes` when some are in `more`. */
  readonly lanes: number;
  readonly more: readonly LaneMore[];
  /** The buffer parts of the row's drawn events, absent when none has one. */
  readonly buffers?: readonly LaneBuffer[];
}

export interface ResourceRowsOptions {
  readonly rows: number;
  /** The rows an event is drawn in: one per resource it is assigned to. */
  rowsOf(o: Occurrence): readonly number[];
  /** px of a wall time on the time axis. */
  x(t: number): number;
  /** Axis width in px. Spans are clipped to it. */
  readonly width: number;
  /** Narrowest drawn span in px. Lanes pack the drawn spans, so drawn events never overlap. */
  readonly minWidth: number;
  readonly maxLanes: number;
  /** A wall time length, such as a day: each event is drawn and packed over every whole cell it touches, without strips. */
  readonly fill?: number;
}

/** The whole `cell`s a span touches: one that ends on a border does not touch the next, a point touches its own. */
export function filled(start: number, end: number, cell: number): readonly [number, number] {
  const from = Math.floor(start / cell) * cell;
  return [from, Math.max(Math.ceil(end / cell) * cell, from + cell)];
}

/**
 * Resource timeline: each row's events packed into lanes by `packLanes` over the span they hold (their buffers
 * included), the lanes past `maxLanes` merged into "+K" clusters.
 */
export function resourceRows(occs: readonly Occurrence[], options: ResourceRowsOptions): ResourceRow[] {
  const { width, minWidth, maxLanes, fill } = options;
  const byRow: { occurrence: Occurrence; x: number; width: number; from: number; to: number; strip: boolean; shown: boolean }[][] = Array.from({ length: options.rows }, () => []);
  const px = (t: number): number => Math.max(0, Math.min(width, options.x(t)));
  for (const occurrence of occs) {
    const rows = options.rowsOf(occurrence);
    if (!rows.length) continue;
    const box = fill === undefined ? [occurrence.start, occurrence.end] as const : filled(occurrence.start, occurrence.end, fill);
    const xs = options.x(box[0]);
    const xe = options.x(box[1]);
    // An event the window holds only through a buffer has no box of its own, as in the time grid; a point event at the
    // window's own start has one. Its clamped start still places its strips and packs it.
    const shown = xs < width && (xe > 0 || (xs === xe && xs >= 0));
    const left = Math.max(0, xs);
    const w = shown ? Math.min(width, Math.max(Math.min(width, xe) - left, minWidth)) : 0;
    const x = shown ? Math.min(left, width - w) : px(box[0]);
    const [hs, he] = fill === undefined ? heldSpan(occurrence) : box;
    // A buffer is held time, so it packs; only a timed event shorter than a day shows a strip for it.
    const span = { occurrence, x, width: w, from: Math.min(x, px(hs)), to: Math.max(x + w, px(he)), strip: isTimed(occurrence), shown };
    // An event the axis holds no part of, buffers included, takes no lane: it would grow the row for nothing.
    if (!shown && span.to <= span.from) continue;
    for (const r of rows) byRow[r]?.push(span);
  }
  return byRow.map((spans) => {
    spans.sort((a, b) => a.x - b.x || b.width - a.width);
    const { lane, count } = packRow(spans, (s) => s.from, (s) => s.to);
    const items: LaneItem[] = [];
    const more: { x: number; width: number; items: Occurrence[] }[] = [];
    const buffers: LaneBuffer[] = [];
    spans.forEach((s, i) => {
      const l = lane[i] as number;
      if (l >= maxLanes) {
        // A "+K" counts the events the row hides, and one the window holds only through a buffer is not one of them.
        if (!s.shown) return;
        const last = more.at(-1);
        if (last && s.x < last.x + last.width) {
          last.width = Math.max(last.width, s.x + s.width - last.x);
          last.items.push(s.occurrence);
        } else more.push({ x: s.x, width: s.width, items: [s.occurrence] });
        return;
      }
      if (s.shown) items.push({ occurrence: s.occurrence, x: s.x, width: s.width, lane: l });
      if (!s.strip) return;
      if (s.from < s.x) buffers.push({ occurrence: s.occurrence, side: 'before', lane: l, x: s.from, width: s.x - s.from });
      if (s.to > s.x + s.width) buffers.push({ occurrence: s.occurrence, side: 'after', lane: l, x: s.x + s.width, width: s.to - s.x - s.width });
    });
    return { items, lanes: count, more, ...(buffers.length && { buffers }) };
  });
}

const byId = (a: Id, b: Id): number => String(a).localeCompare(String(b), undefined, { numeric: true });

/** The grid view's unsorted row order: start, then end, then id. */
export function gridViewOrder(ids: Iterable<Id>, read: (id: Id) => Times | undefined): Id[] {
  const at = new Map([...ids].map((id) => [id, read(id)]));
  return [...at.keys()].sort((a, b) => {
    const x = at.get(a);
    const y = at.get(b);
    return (x && y ? x.start - y.start || x.end - y.end : 0) || byId(a, b);
  });
}
