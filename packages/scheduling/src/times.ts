import type { Id, RecordField } from '@flowact/data';
import { minutes, readBound, writeBound, type DurationField, type TimeField, type TimeValue, type WallTime } from '@flowact/time';
import type { DateField, Predecessor, TaskFieldMap, TaskKind } from './auto-schedule.ts';
import type { WorkCalendar } from './calendar.ts';
import type { Actual } from './schedule.ts';
import { keySegments, tidySegments, workSegments, type Segment, type SegmentField, type SegmentSpan, type SegmentValue, type SegmentWrite, type Source } from './segments.ts';
import { asMinute, type Minute } from './time.ts';

/** A length the engine reads as working minutes. Elapsed lengths are not task lengths. */
export type WorkDuration<R> = DurationField<R> & { readonly basis: 'work' };

/**
 * Task times of one field map in one zone. Dates are `Minute`s in the zone's wall clock. A date-only start is that
 * day's 00:00; a date-only end is inclusive, read as the next day's 00:00 and written as the day of the minute before.
 * A task with a segment left (`segments`) reads its start, end and duration from its segments, whatever its fields hold.
 */
export interface TaskTimes<R> {
  start(r: R): Minute | undefined;
  end(r: R): Minute | undefined;
  /** Work minutes. */
  duration(r: R): number | undefined;
  /**
   * The task's segment list tidied on its calendar (`workSegments`). Undefined with no segment left, for a milestone or
   * a summary, and without `segments` mapped. Unreadable elements are left out.
   */
  segments(r: R): SegmentSpan | undefined;
  /** Another date field (a baseline). With `end`, a date-only value is read inclusive, like `end`. */
  minute(field: DateField<R> | TimeField<R> | undefined, r: R, end?: boolean): Minute | undefined;
  /**
   * `r` with each given time written where it differs from what `r` reads; `r` itself when nothing differs. A write
   * with `segments` writes the start, end and duration fields only where they hold a value.
   */
  write(r: R, at: TaskDates): R;
  /** Whether `write(r, at)` would return another record. Formats nothing. */
  differs(r: R, at: TaskDates): boolean;
  /** Whether the start, end or duration field or a readable segment reads differently. Date-only values compare by day. */
  changed(before: R, after: R): boolean;
  /** Whether a readable segment reads differently, as the list is written: before it is tidied on a calendar. */
  segmentsChanged(before: R, after: R): boolean;
  predecessors(r: R): readonly Predecessor[] | undefined;
  /**
   * Whether `fields.manual` reads true. Every engine input built from the field map, `autoSchedule`'s, the Gantt's and
   * PERT's, pins a dated manual task at its start (`ScheduleTask.fixedStart`).
   */
  manual(r: R): boolean;
  /**
   * False when `fields.active` reads false, or, with `get` to look records up by id, when it does on a summary above `r`
   * (`fields.parent`). Every engine input built from the field map leaves an inactive task out (`ScheduleTask.unscheduled`).
   */
  active(r: R, get?: (id: Id) => R | undefined): boolean;
  /**
   * What `fields.actualStart`, `actualEnd` and `remaining` read, or undefined when neither date has a value. Every
   * engine input built from the field map passes it (`ScheduleTask.actual`).
   */
  actual(r: R): Actual | undefined;
}

/** Times to write: dates as `Minute`s, duration in work minutes. */
export interface TaskDates {
  readonly start?: Minute;
  readonly end?: Minute;
  readonly duration?: number;
  readonly segments?: SegmentWrite;
}

const MS = 60_000;
const isField = <F extends object>(f: unknown): f is F => typeof f === 'object' && f !== null;
const floor = (v: TimeValue): TimeValue => ({ wall: (Math.floor(v.wall / MS) * MS) as WallTime, dateOnly: v.dateOnly });

interface Read {
  /** What the field reads, to the minute. */
  readonly value: TimeValue | undefined;
  /** `value` as a start, or as an exclusive end. */
  readonly minute: Minute | undefined;
}

/** A record's segment list as read. */
interface Segments {
  readonly elements: readonly unknown[];
  /** Each element's times to the minute, and as a `Segment`; undefined for an unreadable element. */
  readonly values: readonly ({ readonly value: SegmentValue; readonly minutes: Segment } | undefined)[];
  /** For each tidied segment, the elements its start and end came from. */
  readonly from: readonly Source[];
  /** Undefined with no segment left, and for a milestone or a summary. */
  readonly span: SegmentSpan | undefined;
}

/** An element to write: a copy of element `base`, or a new one, with `value` written, its end in `endFrom`'s notation. */
interface Fresh {
  readonly base?: number;
  readonly value: Partial<SegmentValue>;
  readonly endFrom?: number;
}

/**
 * `calendar` gives each record's calendar; it is needed with `segments` mapped, to tidy the list. A record whose
 * calendar changes, as an inherited one can with the record object unchanged, is read again.
 */
export function taskTimes<R>(fields: TaskFieldMap<R>, zone: string, calendar?: (r: R) => WorkCalendar): TaskTimes<R> {
  const sf = fields.segments;
  const list: SegmentField<R> | undefined = sf === undefined ? undefined : isField<SegmentField<R>>(sf) ? sf : keySegments<R>(sf, minutes);
  if (list && !calendar) throw new TypeError('taskTimes: a segments field needs a calendar');
  const raw = (f: DateField<R> | TimeField<R> | undefined, r: R, end: boolean): Read => {
    if (f === undefined) return { value: undefined, minute: undefined };
    if (!isField<TimeField<R>>(f)) {
      const m = r[f] as Minute | null | undefined;
      return { value: m == null ? undefined : { wall: (m * MS) as WallTime, dateOnly: false }, minute: m ?? undefined };
    }
    const v = f.read(r, zone);
    if (!v) return { value: undefined, minute: undefined };
    const value = floor(v);
    return { value, minute: (readBound(value, end) / MS) as Minute };
  };
  const durationOf = (r: R): number | undefined => {
    const f = fields.duration;
    if (f === undefined) return undefined;
    if (!isField<WorkDuration<R>>(f)) return (r[f] as number | null | undefined) ?? undefined;
    return f.read(r) ?? undefined;
  };
  const kindOf = (r: R): TaskKind => {
    const k = fields.kind;
    return (k === undefined ? undefined : isField<{ read(r: R): TaskKind | undefined }>(k) ? k.read(r) : (r[k] as TaskKind | undefined)) ?? 'task';
  };
  const segmentsOf = (r: R, cal: WorkCalendar | undefined): Segments | undefined => {
    if (!list || !cal) return undefined;
    const got = list.elements(r);
    const elements = Array.isArray(got) ? got : [];
    const values = elements.map((el) => {
      const v = list.read(el, zone);
      if (!v) return undefined;
      const value = { start: floor(v.start), end: floor(v.end) };
      return { value, minutes: { start: (readBound(value.start, false) / MS) as Minute, end: (readBound(value.end, true) / MS) as Minute } };
    });
    const readable = values.flatMap((v, k) => (v ? [k] : []));
    const tidy = tidySegments(cal, readable.map((k) => values[k]!.minutes));
    const from = tidy.from.map((s) => ({ start: readable[s.start]!, end: readable[s.end]! }));
    return { elements, values, from, span: kindOf(r) === 'task' ? workSegments(cal, tidy.kept) : undefined };
  };
  const parsed = list !== undefined || [fields.start, fields.end, fields.duration].some(isField);
  const cache = new WeakMap<object, { start: Read; end: Read; duration: number | undefined; segments: Segments | undefined; cal: WorkCalendar | undefined }>();
  const entry = (r: R) => {
    const cal = list ? calendar!(r) : undefined;
    let e = parsed ? cache.get(r as object) : undefined;
    if (!e || e.cal !== cal) {
      e = { start: raw(fields.start, r, false), end: raw(fields.end, r, true), duration: durationOf(r), segments: segmentsOf(r, cal), cal };
      if (parsed) cache.set(r as object, e);
    }
    return e;
  };
  /**
   * The value to write minute `m` to `f` as, or undefined when `now` already reads it. Formats nothing, so a preview can
   * ask without paying for strings.
   */
  const target = (f: DateField<R> | TimeField<R>, now: Read, m: Minute, end: boolean): TimeValue | undefined =>
    writeBound(now.value, m * MS, end, isField<TimeField<R>>(f) && f.dateOnly === true);
  function put(r: R, f: DateField<R> | TimeField<R>, now: Read, m: Minute, end: boolean): R {
    const v = target(f, now, m, end);
    if (v === undefined) return r;
    return isField<TimeField<R>>(f) ? f.write(r, v, zone) : { ...r, [f]: m };
  }
  /**
   * The elements `w` makes of `g`, in raw order: an index for an element kept as it is, a `Fresh` for one to write.
   * Undefined when that is the list as read. An element both of whose ends come from one raw element and read the same
   * stays that object. An unreadable element stays in place. A new element sits where its start came from, or at the end.
   */
  function plan(g: Segments, w: SegmentWrite): (number | Fresh)[] | undefined {
    const placed = new Map<number, (number | Fresh)[]>();
    const loose: Fresh[] = [];
    w.segments.forEach((seg, i) => {
      const src = w.from?.[i] ?? { start: i, end: i };
      const s = g.from[src.start]?.start;
      const e = g.from[src.end]?.end;
      const was = e === undefined ? undefined : g.values[e]!.value.end;
      const start = writeBound(s === undefined ? undefined : g.values[s]!.value.start, seg.start * MS, false, list!.dateOnly);
      // An end that reads the same but sits on another element than the start is copied over.
      const end = writeBound(was, seg.end * MS, true, list!.dateOnly) ?? (e === s ? undefined : was);
      if (s !== undefined && s === e && !start && !end) return void placed.set(s, [...(placed.get(s) ?? []), s]);
      const fresh: Fresh = { ...(s !== undefined && { base: s }), value: { ...(start && { start }), ...(end && { end }) }, ...(e !== undefined && { endFrom: e }) };
      if (s === undefined) loose.push(fresh);
      else placed.set(s, [...(placed.get(s) ?? []), fresh]);
    });
    const out = g.elements.flatMap((_, k): (number | Fresh)[] => (g.values[k] ? (placed.get(k) ?? []) : [k]));
    out.push(...loose);
    return out.length === g.elements.length && out.every((x, k) => x === k) ? undefined : out;
  }
  const readable = (g: Segments | undefined) => g?.values.flatMap((v) => (v ? [v.minutes] : [])) ?? [];
  const resegmented = (before: R, after: R) => {
    const x = readable(entry(before).segments);
    const y = readable(entry(after).segments);
    return x.length !== y.length || x.some((s, i) => s.start !== y[i]!.start || s.end !== y[i]!.end);
  };

  return {
    start: (r) => {
      const e = entry(r);
      return e.segments?.span?.start ?? e.start.minute;
    },
    end: (r) => {
      const e = entry(r);
      return e.segments?.span?.end ?? e.end.minute;
    },
    duration: (r) => {
      const e = entry(r);
      return e.segments?.span ? e.segments.span.duration : e.duration;
    },
    segments: (r) => entry(r).segments?.span,
    minute: (f, r, end) => raw(f, r, end === true).minute,
    write(r, at) {
      const e = entry(r);
      const w = at.segments;
      const g = e.segments;
      const items = w && g && plan(g, w);
      let out = items
        ? list!.set(
            r,
            items.map((x) => (typeof x === 'number' ? g.elements[x] : list!.write(x.base === undefined ? undefined : g.elements[x.base], x.value, zone, x.endFrom === undefined ? undefined : g.elements[x.endFrom]))),
          )
        : r;
      // Segments hold the task's dates, so a segment write fills no empty field.
      const valued = (v: unknown) => w === undefined || v !== undefined;
      if (at.start !== undefined && valued(e.start.value)) out = put(out, fields.start, e.start, at.start, false);
      if (at.end !== undefined && fields.end !== undefined && valued(e.end.value)) out = put(out, fields.end, e.end, at.end, true);
      const d = fields.duration;
      if (at.duration !== undefined && d !== undefined && valued(e.duration) && e.duration !== at.duration) out = isField<WorkDuration<R>>(d) ? d.write(out, at.duration) : { ...out, [d]: at.duration };
      return out;
    },
    differs(r, at) {
      const e = entry(r);
      const w = at.segments;
      const valued = (v: unknown) => w === undefined || v !== undefined;
      return (
        (w !== undefined && e.segments !== undefined && plan(e.segments, w) !== undefined) ||
        (at.start !== undefined && valued(e.start.value) && target(fields.start, e.start, at.start, false) !== undefined) ||
        (at.end !== undefined && fields.end !== undefined && valued(e.end.value) && target(fields.end, e.end, at.end, true) !== undefined) ||
        (at.duration !== undefined && fields.duration !== undefined && valued(e.duration) && e.duration !== at.duration)
      );
    },
    changed(before, after) {
      if (before === after) return false;
      const a = entry(before);
      const b = entry(after);
      return a.start.minute !== b.start.minute || a.end.minute !== b.end.minute || a.duration !== b.duration || resegmented(before, after);
    },
    segmentsChanged: resegmented,
    predecessors(r) {
      const p = fields.predecessors;
      if (p === undefined) return undefined;
      if (typeof p === 'function') return p(r);
      return isField<RecordField<R, readonly Predecessor[]>>(p) ? p.read(r) : (r[p] as readonly Predecessor[] | undefined);
    },
    manual(r) {
      const m = fields.manual;
      return (m === undefined ? undefined : typeof m === 'function' ? m(r) : r[m]) === true;
    },
    actual(r) {
      if (fields.actualStart === undefined && fields.actualEnd === undefined) return undefined;
      const cal = calendar?.(r);
      const at = (f: typeof fields.actualStart, end: boolean): Minute | undefined => {
        if (f === undefined) return undefined;
        if (typeof f === 'function') return f(r);
        const v = raw(f, r, end);
        if (v.minute === undefined || !v.value!.dateOnly || !cal) return v.minute;
        // A date alone is that day's working time, or the whole day when it has none.
        const [from, to] = end ? [v.minute - 1440, v.minute] : [v.minute, v.minute + 1440];
        const snapped = end ? cal.previous(v.minute) : cal.next(v.minute);
        return snapped >= from && snapped <= to && cal.workBetween(asMinute(from), asMinute(to)) > 0 ? snapped : v.minute;
      };
      const end = at(fields.actualEnd, true);
      let start = at(fields.actualStart, false);
      if (end !== undefined) {
        if (kindOf(r) === 'milestone') return { start: end, end };
        if (start === undefined) {
          const e = entry(r);
          const s = e.segments?.span?.start ?? e.start.minute;
          start = s !== undefined && s <= end ? s : e.duration && cal ? cal.add(end, -e.duration) : end;
        }
        return { start, end };
      }
      if (start === undefined) return undefined;
      if (kindOf(r) === 'milestone') return { start, end: start };
      const f = fields.remaining;
      const left = f === undefined ? undefined : typeof f === 'function' ? f(r) : isField<WorkDuration<R>>(f) ? f.read(r) : (r[f] as number | null | undefined);
      if (left == null) return { start };
      const work = Math.max(0, Math.round(left));
      // Nothing left and no actual end: finished where the record says it ends.
      const stop = work === 0 ? (entry(r).segments?.span?.end ?? entry(r).end.minute) : undefined;
      return stop !== undefined && stop >= start ? { start, end: stop } : { start, remaining: work };
    },
    active(r, get) {
      const a = fields.active;
      if (a === undefined) return true;
      const own = (x: R) => (typeof a === 'function' ? a(x) : x[a]) !== false;
      if (!own(r)) return false;
      const p = fields.parent;
      if (!get || p === undefined) return true;
      const seen = new Set<R>([r]);
      for (let x = r; ; ) {
        const id = isField<RecordField<R, Id | undefined>>(p) ? p.read(x) : (x[p] as Id | undefined);
        const up = id === undefined ? undefined : get(id);
        if (up === undefined || seen.has(up)) return true;
        if (!own(up)) return false;
        seen.add((x = up));
      }
    },
  };
}
