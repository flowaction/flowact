import type { WallTime } from '@flowact/recurrence';
import { readBound, writeBound, type TimeField, type TimeValue } from '@flowact/time';
import type { EventWrite, EventWriter } from './edit.ts';
import type { EventFields, EventSource, EventTime } from './events.ts';

const DAY = 86_400_000;

/** One record's times as the calendar draws them, in the source's zone. `end` is exclusive. */
export interface Times {
  readonly start: WallTime;
  readonly end: WallTime;
  readonly allDay: boolean;
  /**
   * Set when the record has only this time: it shows as one day from that date when all-day, or zero-length at that
   * time, and a write changes only this field.
   */
  readonly single?: 'start' | 'end';
}

interface Read extends Times {
  /** What the start and end fields read; a single time is both. */
  readonly from: TimeValue;
  readonly to: TimeValue;
}

export interface EventTimes<R> {
  /** Undefined when neither time reads a value; such a record is not on the calendar. */
  read(record: R): Times | undefined;
  /**
   * `record` with `w` applied. Times with a `TimeField` are written through it, and only where they differ from what
   * `record` reads; everything else goes to `writer` in one call. `record` itself when nothing differs.
   */
  write(record: R, w: EventWrite, writer: EventWriter<R>): R;
}

const isField = <R>(f: EventTime<R>): f is TimeField<R> => typeof f !== 'function';

function build<R>(f: EventFields<R>, zone: string): EventTimes<R> {
  const { start, end } = f;
  if (!isField(start) && !isField(end)) {
    return {
      read: (r) => ({ start: start(r), end: end(r), allDay: f.allDay?.(r) ?? false }),
      write: (r, w, writer) => writer.write(r, w),
    };
  }
  const inclusive = f.endInclusive !== false;
  const one = (field: EventTime<R>, r: R): TimeValue | undefined => (isField(field) ? (field.read(r, zone) ?? undefined) : { wall: field(r), dateOnly: false });
  // Store records are immutable, so one read per record object holds for this zone.
  const cache = new WeakMap<object, Read | null>();
  const entry = (r: R): Read | undefined => {
    let e = cache.get(r as object);
    if (e === undefined) {
      const s = one(start, r);
      const x = one(end, r);
      const allDay = isField(start) ? (s ?? x)?.dateOnly === true : (f.allDay?.(r) ?? false);
      const length = allDay ? DAY : 0;
      const endWall = x && readBound(x, inclusive);
      if (s && x && endWall !== undefined) e = { start: s.wall, end: endWall, allDay, from: s, to: x };
      else if (s) e = { start: s.wall, end: (s.wall + length) as WallTime, allDay, single: 'start', from: s, to: s };
      else if (x && endWall !== undefined) e = { start: (endWall - length) as WallTime, end: endWall, allDay, single: 'end', from: x, to: x };
      else e = null;
      cache.set(r as object, e);
    }
    return e ?? undefined;
  };
  return {
    read: entry,
    write(r, w, writer) {
      const e = entry(r);
      let out = r;
      const { start: s, end: x, ...rest } = w;
      const others: { -readonly [K in keyof EventWrite]: EventWrite[K] } = rest;
      if (s !== undefined && e?.single !== 'end') {
        if (isField(start)) {
          const v = writeBound(e?.from, s, false, start.dateOnly);
          if (v) out = start.write(out, v, zone);
        } else others.start = s;
      }
      if (x !== undefined && e?.single !== 'start') {
        if (isField(end)) {
          // Compared with the end as the record reads it after the start write: an end kept as the start plus a
          // length (iCalendar DURATION) has moved with it.
          const now = out === r ? e?.to : (end.read(out, zone) ?? undefined);
          const v = writeBound(now, x, inclusive, end.dateOnly);
          if (v) out = end.write(out, v, zone);
        } else others.end = x;
      }
      return Object.values(others).some((v) => v !== undefined) ? writer.write(out, others, zone) : out;
    },
  };
}

export const localZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * The original zone of `record`'s start (`TimeField.zone`), or undefined for none: a function start, a floating,
 * date-only or zone-free value, or a zone the runtime does not take. A series with one expands in that zone's wall clock.
 */
export function originalZone<R>(fields: EventFields<R>, record: R): string | undefined {
  return isField(fields.start) ? fields.start.zone?.(record) : undefined;
}

const built = new WeakMap<object, Map<string, EventTimes<any>>>();

/**
 * The times of `source`'s fields in `zone` (default: the source's zone, else the runtime's), kept per fields object and
 * zone so reads stay cached. A series reads and writes in its original zone (`originalZone`) where it has one.
 */
export function eventTimes<R>(source: EventSource<R>, zone: string = source.zone ?? localZone()): EventTimes<R> {
  let byZone = built.get(source.fields);
  if (!byZone) built.set(source.fields, (byZone = new Map()));
  let times = byZone.get(zone);
  if (!times) byZone.set(zone, (times = build(source.fields, zone)));
  return times;
}

/** A wall time as ISO 8601 text, the date alone when `allDay`; a year past 9999 keeps all its digits. */
export function isoText(t: WallTime, allDay: boolean): string {
  const at = new Date(t);
  const y = at.getUTCFullYear();
  return `${y < 0 ? '-' : ''}${String(Math.abs(y)).padStart(4, '0')}${at.toISOString().slice(-20, allDay ? -14 : -5)}`;
}

/**
 * A wall time read back from ISO 8601 text, with whether it names a date alone, which is what an all-day event is
 * written as. Seconds are read and may be left out, as a person writing one by hand does. Nothing when the text is
 * not one time: it comes from a clipboard, so every part is checked and a date no month has, such as 2026-02-31, is
 * refused rather than rolled over.
 */
export function isoWall(text: string): { readonly wall: WallTime; readonly allDay: boolean } | undefined {
  const m = /^(-?\d{4,6})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(text);
  if (!m) return undefined;
  const [y, mo, d, h, mi, sec] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] ?? '0'), Number(m[5] ?? '0'), Number(m[6] ?? '0')];
  if (h > 23 || mi > 59 || sec > 59) return undefined;
  const at = new Date(0);
  at.setUTCFullYear(y, mo - 1, d);
  at.setUTCHours(h, mi, sec, 0);
  const wall = at.getTime();
  // A month and day the calendar does not hold would roll into the next month, so the parts are read back.
  if (!Number.isFinite(wall) || at.getUTCMonth() !== mo - 1 || at.getUTCDate() !== d) return undefined;
  return { wall: wall as WallTime, allDay: m[4] === undefined };
}
