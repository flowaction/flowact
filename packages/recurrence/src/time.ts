/** Timezone-free date-time: milliseconds on a naive calendar axis (1970-01-01T00:00 = 0). */
export type WallTime = number & { readonly __brand: 'WallTime' };
/** UTC instant in epoch milliseconds. */
export type Instant = number & { readonly __brand: 'Instant' };

export interface WallFields {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** `Date.UTC` without its reading of years 0-99 as 1900-1999. */
const utc = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number =>
  (year >= 100 ? Date.UTC(year, month, day) : new Date(0).setUTCFullYear(year, month, day)) +
  hour * HOUR +
  minute * MINUTE +
  second * 1000;

export const dayNumber = (year: number, month: number, day: number): number => utc(year, month - 1, day) / DAY;

/** Builds a wall time; throws RangeError for a date or time that does not exist on the calendar (2007-02-30). */
export function wallTime(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): WallTime {
  const t = utc(year, month - 1, day, hour, minute, second);
  const f = wallFields(t as WallTime);
  if (f.year !== year || f.month !== month || f.day !== day || f.hour !== hour || f.minute !== minute || f.second !== second) {
    throw new RangeError(`not a calendar date-time: ${year}-${month}-${day} ${hour}:${minute}:${second}`);
  }
  return t as WallTime;
}

export function wallFields(t: WallTime): WallFields {
  const d = new Date(t);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() };
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatWall(instant: number, zone: string): number {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', era: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    formatters.set(zone, f);
  }
  const p: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  let bc = false;
  for (const part of f.formatToParts(instant)) {
    if (part.type === 'era') bc = part.value === 'BC';
    else p[part.type] = Number(part.value);
  }
  const ms = ((instant % 1000) + 1000) % 1000;
  return utc(bc ? 1 - p.year! : p.year!, p.month! - 1, p.day!, p.hour, p.minute, p.second) + ms;
}

/**
 * Per zone, UTC day number to the offset (wall minus instant, ms) the zone keeps from that day's 00:00Z through the
 * next day's, or NaN when the offsets at those two ends differ. A day is filled from its span of `SPAN` days when the
 * span's two ends have one offset, else measured alone. Equal ends mean no change in between because no zone changes
 * its offset twice within `SPAN` days: in tzdata 2026e offset changes are at least 167 hours apart
 * (America/Boa_Vista 2000, all zones, years 1000 to 9999). Reading a long run of days so takes about one Intl lookup
 * per `SPAN` days instead of two per day.
 * Whole-ms instants in years 1000 to 9999 only: outside them `formatWall` returns NaN near the Date limit and puts a
 * negative fraction (-1000.5) a second off.
 * Limit: one entry per zone and day read, never evicted; bound it (LRU) if a long session reads millions of days.
 */
const dayOffsets = new Map<string, Map<number, number>>();
/** Per zone, span number to the offset at the 00:00Z that starts it. */
const spanStarts = new Map<string, Map<number, number>>();
/** Days in a span: 144 hours, under the 167 between two offset changes. */
const SPAN = 6;
const FIRST_DAY = Date.UTC(1000, 0, 1) / DAY;
const LAST_DAY = Date.UTC(9999, 11, 31) / DAY;

const offsetAt = (t: number, zone: string): number => formatWall(t, zone) - t;

/** The wall time an instant shows in an IANA zone. */
export function toWall(instant: Instant, zone: string): WallTime {
  const day = Math.floor(instant / DAY);
  if (!(Number.isInteger(instant) && day >= FIRST_DAY && day < LAST_DAY)) return formatWall(instant, zone) as WallTime;
  let days = dayOffsets.get(zone);
  if (!days) dayOffsets.set(zone, (days = new Map()));
  let offset = days.get(day);
  if (offset === undefined) {
    let starts = spanStarts.get(zone);
    if (!starts) spanStarts.set(zone, (starts = new Map()));
    const start = (k: number): number => {
      let o = starts.get(k);
      if (o === undefined) starts.set(k, (o = offsetAt(k * SPAN * DAY, zone)));
      return o;
    };
    const span = Math.floor(day / SPAN);
    if (start(span) === start(span + 1)) {
      for (let d = span * SPAN; d < (span + 1) * SPAN; d++) days.set(d, start(span));
    } else {
      const o = offsetAt(day * DAY, zone);
      days.set(day, o === offsetAt((day + 1) * DAY, zone) ? o : NaN);
    }
    offset = days.get(day)!;
  }
  return (Number.isNaN(offset) ? formatWall(instant, zone) : instant + offset) as WallTime;
}

/**
 * The instant a wall time names in an IANA zone, per RFC 5545 section 3.3.5: a time that occurs twice
 * (fall back) is the first occurrence; a time skipped by a gap (spring forward) uses the offset in force
 * before the gap, so it lands that many minutes past the gap (02:30 in a 02:00-03:00 gap becomes 03:30).
 */
export function toInstant(wall: WallTime, zone: string): Instant {
  // Limit: offsets are sampled a day either side, so a zone with two transitions within two days is misread.
  const before = toWall((wall - DAY) as Instant, zone) - (wall - DAY);
  const after = toWall((wall + DAY) as Instant, zone) - (wall + DAY);
  let best = Infinity;
  for (const offset of [before, after]) {
    const t = wall - offset;
    if (t < best && toWall(t as Instant, zone) === wall) best = t;
  }
  return (best === Infinity ? wall - before : best) as Instant;
}
