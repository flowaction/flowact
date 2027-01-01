import { toInstant, toWall, wallFields, wallTime, type Instant, type WallTime } from '@flowact/recurrence';
import type { TimeFormat, TimeValue } from './value.ts';
import { givenName } from './zone.ts';

const MINUTE = 60_000;
/** 0001-01-01T00:00Z. The formats read a value, or with a zone its instant, before it as unreadable. */
const FIRST_INSTANT = -62_135_596_800_000;
/** 9999-12-31T23:59:59.999Z, the last instant the ISO formats write. */
const LAST_INSTANT = 253_402_300_799_999;
/** Whether `n`, a wall clock or an instant, falls from 0001-01-01T00:00Z to 9999-12-31T23:59:59.999Z. */
export const inRange = (n: number) => n >= FIRST_INSTANT && n <= LAST_INSTANT;
const pad = (n: number, width = 2) => String(Math.abs(n)).padStart(width, '0');
const empty = (raw: unknown) => raw === null || raw === undefined || raw === '';

/** A wall time for those fields, or undefined for a date or time the calendar does not have. */
function wallOf(y: number, mo: number, d: number, h = 0, mi = 0, s = 0): WallTime | undefined {
  try {
    return wallTime(y, mo, d, h, mi, s);
  } catch {
    return undefined;
  }
}

const dateText = (wall: WallTime) => {
  const f = wallFields(wall);
  return `${pad(f.year, 4)}-${pad(f.month)}-${pad(f.day)}`;
};

const DATE = /^(\d{4})-(\d\d)-(\d\d)$/;

/** `YYYY-MM-DD`. Reads as date-only; a timed value is written as its wall date. Ignores `recordZone`. */
export const isoDate: TimeFormat<string> = {
  dateOnly: true,
  recordZone: true,
  parse(raw) {
    if (empty(raw)) return null;
    const m = DATE.exec(raw);
    const wall = m && wallOf(+m[1]!, +m[2]!, +m[3]!);
    return wall === undefined || wall === null || wall < FIRST_INSTANT ? undefined : { wall, dateOnly: true };
  },
  format: (value) => dateText(value.wall),
};

const DATE_TIME = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(\.\d+)?)?(Z|[+-]\d\d:?\d\d)$/;

interface Notation {
  readonly seconds: boolean;
  /** The fraction as written, with its dot, or '' for none. */
  readonly fraction: string;
  /** 'Z', 'colon' (+hh:mm) or 'plain' (+hhmm). */
  readonly offset: 'Z' | 'colon' | 'plain';
}

const DEFAULT: Notation = { seconds: true, fraction: '', offset: 'colon' };

function notationOf(prev: string | undefined): Notation {
  const m = prev === undefined ? null : DATE_TIME.exec(prev);
  if (!m) return DEFAULT;
  const o = m[8]!;
  return { seconds: m[6] !== undefined, fraction: m[7] ?? '', offset: o === 'Z' ? 'Z' : o.includes(':') ? 'colon' : 'plain' };
}

/** The fraction for `ms` in as many digits as `prev`; past 3 digits, the prev's extra digits stay when its ms agree. */
function fractionText(ms: number, prev: string): string {
  if (prev === '') return '';
  const digits = prev.length - 1;
  const three = pad(ms, 3);
  if (digits <= 3) return `.${three.slice(0, digits)}`;
  return `.${three}${prev.slice(1, 4) === three ? prev.slice(4) : '0'.repeat(digits - 3)}`;
}

/** The instant an offset date-time names, or undefined when it is not one or is out of `inRange`. */
function instantOf(raw: string): Instant | undefined {
  const m = DATE_TIME.exec(raw);
  if (!m) return undefined;
  const base = wallOf(+m[1]!, +m[2]!, +m[3]!, +m[4]!, +m[5]!, m[6] === undefined ? 0 : +m[6]);
  if (base === undefined) return undefined;
  const ms = m[7] === undefined ? 0 : Math.floor(Number(`0${m[7]}`) * 1000 + 1e-6);
  const o = m[8]!;
  const offset = o === 'Z' ? 0 : (o[0] === '-' ? -1 : 1) * (Number(o.slice(1, 3)) * 60 + Number(o.slice(-2)));
  const at = base + ms - offset * MINUTE;
  return inRange(at) ? (at as Instant) : undefined;
}

/**
 * The instant `wall` names in `zone`. A wall time that occurs twice (fall back) names the first instant, or the second
 * when `before`, the instant being replaced, was the second of its own wall time.
 */
export function instantIn(wall: WallTime, zone: string, before: Instant | undefined): Instant {
  if (before !== undefined) {
    const shown = toWall(before, zone);
    const kept = (wall - (shown - before)) as Instant;
    if (toInstant(shown, zone) !== before && toWall(kept, zone) === wall) return kept;
  }
  return toInstant(wall, zone);
}

/**
 * ISO 8601 date-time with an offset (`Z`, `+hhmm`, `+hh:mm`), seconds and fraction optional. Reads into the zone's wall
 * clock. Writes the instant the wall time names in the zone (where it occurs twice, the second only when prev was the
 * second), with that zone's offset at the instant, in the notation of `prev`: the same offset style (`Z` writes UTC),
 * seconds and fraction digits. A date-only value is that day's 00:00. Reading ignores `recordZone`, as the offset names
 * the instant; writing uses its wall clock and offset in place of the zone's, unless the runtime does not take it.
 */
export const isoDateTime: TimeFormat<string> = {
  recordZone: true,
  parse(raw, zone) {
    if (empty(raw)) return null;
    const instant = instantOf(raw);
    return instant === undefined ? undefined : { wall: toWall(instant, zone), dateOnly: false };
  },
  format(value: TimeValue, zone, prev, recordZone) {
    const n = notationOf(prev);
    const instant = instantIn(value.wall, zone, prev === undefined || value.dateOnly ? undefined : instantOf(prev));
    const local = n.offset === 'Z' ? (instant as number as WallTime) : toWall(instant, (recordZone !== undefined && givenName(recordZone)) || zone);
    const f = wallFields(local);
    const ms = (((local % 1000) + 1000) % 1000);
    let text = `${dateText(local)}T${pad(f.hour)}:${pad(f.minute)}`;
    if (n.seconds) text += `:${pad(f.second)}${fractionText(ms, n.fraction)}`;
    if (n.offset === 'Z') return `${text}Z`;
    const off = Math.round((local - instant) / MINUTE);
    const sign = off < 0 ? '-' : '+';
    return `${text}${sign}${pad(Math.trunc(Math.abs(off) / 60))}${n.offset === 'colon' ? ':' : ''}${pad(Math.abs(off) % 60)}`;
  },
};
