import type { TimeFormat, TimeValue } from '@flowact/time';
import type { WorkCalendar } from './calendar.ts';
import { asMinute, type Minute } from './time.ts';

/** A planned stretch of a task, as instants. `end` is exclusive. */
export interface Segment {
  readonly start: Minute;
  readonly end: Minute;
}

/** A segment as the engine takes it: work minutes from the task start to the segment start, and its work minutes. */
export interface WorkSegment {
  readonly offset: number;
  readonly duration: number;
}

/** A segment list read on a task calendar (`workSegments`). */
export interface SegmentSpan {
  readonly start: Minute;
  readonly end: Minute;
  /** Work minutes of the segments, not of the gaps. */
  readonly duration: number;
  /** The tidied list. */
  readonly kept: readonly Segment[];
  /** Only when two or more segments are kept. */
  readonly segments?: readonly WorkSegment[];
}

/** A segment as a record holds it. A date-only end is inclusive; `readBound` makes it exclusive. */
export interface SegmentValue {
  readonly start: TimeValue;
  readonly end: TimeValue;
}

/**
 * A task's segment list in a record, element by element, so that a write keeps every raw element it does not change.
 * `write` and `set` return copies.
 */
export interface SegmentField<R, E = any> {
  /** True when every element holds dates only; a new element uses it to pick the day rule. */
  readonly dateOnly?: boolean;
  /** The record's raw elements in order; null or undefined when it has no list. */
  elements(record: R): readonly E[] | null | undefined;
  /** An element's times in `zone`; null or undefined when either is empty or unreadable. */
  read(element: E, zone: string): SegmentValue | null | undefined;
  /**
   * A copy of `element`, or a new element for undefined, with the given times written in `zone`. The start follows the
   * notation of `element`'s start, the end that of `endFrom`'s end (default `element`).
   */
  write(element: E | undefined, value: Partial<SegmentValue>, zone: string, endFrom?: E): E;
  /** A copy of `record` holding `elements`. */
  set(record: R, elements: readonly E[]): R;
}

/** The list at `key`: elements `{ start, end }` whose raw times `format` reads and writes. Other keys of an element stay. */
export function keySegments<R>(key: keyof R, format: TimeFormat<any>): SegmentField<R, { readonly start?: unknown; readonly end?: unknown }> {
  type Element = { readonly start?: unknown; readonly end?: unknown };
  const parse = (raw: unknown, zone: string) => (raw === undefined || raw === null ? null : format.parse(raw, zone));
  return {
    ...(format.dateOnly && { dateOnly: true }),
    elements: (record) => record[key] as readonly Element[] | null | undefined,
    read(element, zone) {
      if (typeof element !== 'object' || element === null) return undefined;
      const start = parse(element.start, zone);
      const end = parse(element.end, zone);
      return start && end ? { start, end } : undefined;
    },
    write: (element, value, zone, endFrom = element) => ({
      ...element,
      ...(value.start && { start: format.format(value.start, zone, element?.start ?? undefined) }),
      ...(value.end && { end: format.format(value.end, zone, endFrom?.end ?? undefined) }),
    }),
    set: (record, elements) => ({ ...record, [key]: elements }),
  };
}

/** Where a tidied segment's ends came from: indexes in the list read. */
export interface Source {
  readonly start: number;
  readonly end: number;
}

/**
 * Segments to write. `from[i]` holds the indexes in the task's tidied read (`SegmentSpan.kept`) that `segments[i]`'s
 * start and end came from; without it, `segments[i]` came from `kept[i]`. An index past `kept` makes a new element.
 */
export interface SegmentWrite {
  readonly segments: readonly Segment[];
  readonly from?: readonly { readonly start: number; readonly end: number }[];
}

/** `list` as `workSegments` tidies it, with the indexes in `list` each kept segment's start and end came from. */
export function tidySegments(cal: WorkCalendar, list: readonly Segment[]): { kept: Segment[]; from: Source[] } {
  const kept: Segment[] = [];
  const from: Source[] = [];
  for (const i of list.map((_, i) => i).sort((a, b) => list[a]!.start - list[b]!.start)) {
    const s = list[i]!;
    if (cal.workBetween(s.start, s.end) <= 0) continue;
    const k = kept.length - 1;
    const last = kept[k];
    if (last && cal.workBetween(last.end, s.start) <= 0) {
      kept[k] = { start: last.start, end: asMinute(Math.max(last.end, s.end)) };
      if (s.end > last.end) from[k] = { start: from[k]!.start, end: i };
    } else {
      kept.push(s);
      from.push({ start: i, end: i });
    }
  }
  return { kept, from };
}

/**
 * Reads a segment list on the task's calendar: sorted by start, segments without work dropped, segments with no work
 * between them merged into one ending at the later end. `duration` is the work of the segments, not of the gaps.
 * Undefined when no segment is left; `segments` only when two or more are.
 */
export function workSegments(cal: WorkCalendar, list: readonly Segment[]): SegmentSpan | undefined {
  const { kept } = tidySegments(cal, list);
  if (kept.length === 0) return undefined;
  const start = kept[0]!.start;
  const segments = kept.map((s) => ({ offset: cal.workBetween(start, s.start), duration: cal.workBetween(s.start, s.end) }));
  const duration = segments.reduce((sum, s) => sum + s.duration, 0);
  return { start, end: kept.at(-1)!.end, duration, kept, ...(kept.length > 1 && { segments }) };
}

/** Segments of a task starting at `start`, snapped as the engine snaps a task: starts to the next working minute, ends to the last. */
export function placeSegments(cal: WorkCalendar, start: Minute, segments: readonly WorkSegment[]): Segment[] {
  return segments.map((s) => ({ start: cal.next(cal.add(start, s.offset)), end: cal.add(start, s.offset + s.duration) }));
}

// The edit functions below take a tidied list (`SegmentSpan.kept`) and measure in work positions from its first start,
// so a start snaps to the next working minute and an end to the last, as the engine places them.
const startAt = (cal: WorkCalendar, origin: Minute, p: number) => cal.next(cal.add(origin, p));
const endAt = (cal: WorkCalendar, origin: Minute, p: number) => cal.previous(cal.add(origin, p));

/** `list` tidied, its sources in the list before the edit: element `k` of `list` came from element `src[k]`. */
function written(cal: WorkCalendar, list: readonly Segment[], src: readonly number[]): SegmentWrite {
  const { kept, from } = tidySegments(cal, list);
  return { segments: kept, from: from.map((f) => ({ start: src[f.start]!, end: src[f.end]! })) };
}

const replaced = (list: readonly Segment[], index: number, s: Segment) => [...list.slice(0, index), s, ...list.slice(index + 1)];
const indexes = (list: readonly unknown[]) => list.map((_, i) => i);
const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);

function checked(list: readonly Segment[], index: number, last = list.length - 1): Segment {
  if (!Number.isInteger(index) || index < 0 || index > last) throw new RangeError(`no segment ${index} in a list of ${list.length}`);
  return list[index]!;
}

/** Work positions from `o` of the end before segment `index` and the start after it; unbounded where there is no neighbor. */
const neighbors = (cal: WorkCalendar, list: readonly Segment[], index: number, o: Minute) =>
  [index > 0 ? cal.workBetween(o, list[index - 1]!.end) : -Infinity, index < list.length - 1 ? cal.workBetween(o, list[index + 1]!.start) : Infinity] as const;

/** Every segment moved by `work` working minutes, the gaps kept in work. */
export function shiftSegments(cal: WorkCalendar, list: readonly Segment[], work: number): Segment[] {
  const o = list[0]?.start;
  if (o === undefined) return [];
  return list.map((s) => ({ start: startAt(cal, o, cal.workBetween(o, s.start) + work), end: endAt(cal, o, cal.workBetween(o, s.end) + work) }));
}

/**
 * Segment `index` moved to start at `start` with its work kept. It stops where it touches a neighbor, never jumping
 * over one, and merges with it there.
 */
export function moveSegment(cal: WorkCalendar, list: readonly Segment[], index: number, start: Minute): SegmentWrite {
  const s = checked(list, index);
  const o = list[0]!.start;
  const work = cal.workBetween(s.start, s.end);
  const [lo, hi] = neighbors(cal, list, index, o);
  const p = clamp(cal.workBetween(o, start), lo, hi - work);
  return written(cal, replaced(list, index, { start: startAt(cal, o, p), end: endAt(cal, o, p + work) }), indexes(list));
}

/**
 * Segment `index` with its start or end moved to `at`, the other end fixed. It keeps one working minute and stops at a
 * neighbor as `moveSegment` does. A caller that snaps to a unit clamps `at` to one unit first.
 */
export function resizeSegment(cal: WorkCalendar, list: readonly Segment[], index: number, side: 'start' | 'end', at: Minute): SegmentWrite {
  const s = checked(list, index);
  const o = list[0]!.start;
  const p = cal.workBetween(o, at);
  const [lo, hi] = neighbors(cal, list, index, o);
  const next = side === 'end' ? { start: s.start, end: endAt(cal, o, clamp(p, cal.workBetween(o, s.start) + 1, hi)) } : { start: startAt(cal, o, clamp(p, lo, cal.workBetween(o, s.end) - 1)), end: s.end };
  return written(cal, replaced(list, index, next), indexes(list));
}

/**
 * The segment holding `at` cut there, its rear piece and every later segment moved later together so the rear starts
 * at `rearStart`. Null when `at` leaves no work on one side, or `rearStart` makes no gap.
 */
export function splitSegment(cal: WorkCalendar, list: readonly Segment[], at: Minute, rearStart: Minute): SegmentWrite | null {
  const o = list[0]?.start;
  if (o === undefined) return null;
  const p = cal.workBetween(o, at);
  const gap = cal.workBetween(at, rearStart);
  const i = list.findIndex((s) => cal.workBetween(o, s.start) < p && p < cal.workBetween(o, s.end));
  if (i < 0 || gap <= 0) return null;
  const s = list[i]!;
  const rear = { start: startAt(cal, o, p + gap), end: endAt(cal, o, cal.workBetween(o, s.end) + gap) };
  const pieces = [...list.slice(0, i), { start: s.start, end: endAt(cal, o, p) }, rear, ...shiftSegments(cal, list.slice(i + 1), gap)];
  const src = indexes(list);
  return written(cal, pieces, [...src.slice(0, i + 1), i, ...src.slice(i + 1)]);
}

/** Gap `gap`, between segments `gap` and `gap + 1`, closed by moving every later segment earlier by its work: the inverse of `splitSegment`. */
export function joinSegments(cal: WorkCalendar, list: readonly Segment[], gap: number): SegmentWrite {
  const s = checked(list, gap, list.length - 2);
  const work = cal.workBetween(s.end, list[gap + 1]!.start);
  return written(cal, [...list.slice(0, gap + 1), ...shiftSegments(cal, list.slice(gap + 1), -work)], indexes(list));
}
