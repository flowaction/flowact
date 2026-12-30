// Where a DATE-TIME value's wall clock is (RFC 5545 3.3.5): an IANA zone the runtime takes, or for a TZID that is not
// one, the offsets its VTIMEZONE defines (3.6.5). Core only ever sees IANA names; a VTIMEZONE zone stays in here.
import { occurrences, parseRule, toInstant, toWall, wallTime, type Instant, type Recurrence, type WallTime } from '@flowact/recurrence';
import { properties, property, type IcsComponent } from './read.ts';

const DAY = 86_400_000;

/** A DATE or DATE-TIME value as written: its wall clock in the value's own zone. */
export interface Raw {
  readonly wall: WallTime;
  readonly date: boolean;
  readonly utc: boolean;
}

export function rawOf(text: string): Raw | undefined {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?$/.exec(text);
  if (!m) return undefined;
  try {
    const wall = wallTime(+m[1]!, +m[2]!, +m[3]!, +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
    return { wall, date: m[4] === undefined, utc: m[7] === 'Z' };
  } catch {
    return undefined;
  }
}

/**
 * One STANDARD or DAYLIGHT sub-component of a VTIMEZONE: at each onset the offset turns from `from` to `to`, in ms
 * ahead of UTC. The onsets are DTSTART, its RRULE and its RDATEs, as wall clocks in `from` (RFC 5545 3.6.5).
 */
export interface Observance {
  readonly onsets: Recurrence;
  readonly from: number;
  readonly to: number;
}

/** An IANA zone name, or the observances of a VTIMEZONE. */
export type Zone = string | readonly Observance[];

/** RFC 5545 3.3.14 UTC-OFFSET, in ms. */
function offsetOf(text: string | undefined): number | undefined {
  const m = text && /^([+-])(\d\d)(\d\d)(\d\d)?$/.exec(text);
  return m ? (m[1] === '-' ? -1 : 1) * ((+m[2]! * 60 + +m[3]!) * 60 + +(m[4] ?? 0)) * 1000 : undefined;
}

function observanceOf(c: IcsComponent): Observance | undefined {
  const start = rawOf(property(c, 'DTSTART')?.value ?? '');
  const from = offsetOf(property(c, 'TZOFFSETFROM')?.value);
  const to = offsetOf(property(c, 'TZOFFSETTO')?.value);
  if (!start || start.date || start.utc || from === undefined || to === undefined) return undefined;
  const rdate = properties(c, 'RDATE').flatMap((p) => p.value.split(',').map((t) => rawOf(t)?.wall ?? NaN));
  if (rdate.some(Number.isNaN)) return undefined;
  const text = property(c, 'RRULE')?.value;
  let rule = text === undefined ? undefined : parseRule(text);
  // A VTIMEZONE UNTIL is UTC; onsets are wall clocks in `from`, so it is one too.
  const end = rule?.end;
  if (rule && end && 'until' in end && end.until.kind === 'utc') rule = { ...rule, end: { until: { kind: 'local', at: (end.until.at + from) as WallTime } } };
  return { onsets: { start: start.wall, ...(rule && { rule }), rdate: rdate as WallTime[] }, from, to };
}

const parsed = new WeakMap<IcsComponent, readonly Observance[] | null>();

/** The observances of VTIMEZONE `c`, or null when it has none or one does not parse. */
export function zoneRules(c: IcsComponent): readonly Observance[] | null {
  let z = parsed.get(c);
  if (z === undefined) {
    try {
      const list = c.components.filter((s) => s.name === 'STANDARD' || s.name === 'DAYLIGHT').map(observanceOf);
      z = list.length && list.every((o) => o !== undefined) ? (list as Observance[]) : null;
    } catch {
      z = null;
    }
    parsed.set(c, z);
  }
  return z;
}

/** The instant of `o`'s last onset at or before `at`. */
function lastOnset(o: Observance, at: number): number | undefined {
  const to = (at + o.from + 1) as WallTime;
  // A yearly rule in force has an onset within the year before; one that ended, or RDATEs alone, need the whole walk.
  for (const from of [to - 400 * DAY, o.onsets.start]) {
    let last: number | undefined;
    for (const w of occurrences(o.onsets, { from: from as WallTime, to })) last = w;
    if (last !== undefined) return last - o.from;
  }
  return undefined;
}

/** The offset in force at `at`: that of the last onset, or before the first one, the offset that onset leaves. */
function offsetAt(rules: readonly Observance[], at: number): number {
  let days = byDay.get(rules);
  if (!days) byDay.set(rules, (days = new Map()));
  const day = Math.floor(at / DAY);
  let offset = days.get(day);
  if (offset === undefined) {
    offset = walk(rules, day * DAY);
    if (walk(rules, day * DAY + DAY) !== offset) offset = NaN;
    days.set(day, offset);
  }
  return Number.isNaN(offset) ? walk(rules, at) : offset;
}

// Limit: a day whose two ends have one offset is taken to have no onset inside, as `toWall` takes it for tzdb.
const byDay = new WeakMap<readonly Observance[], Map<number, number>>();

function walk(rules: readonly Observance[], at: number): number {
  let latest = -Infinity;
  let offset: number | undefined;
  for (const o of rules) {
    const t = lastOnset(o, at);
    if (t !== undefined && t > latest) [latest, offset] = [t, o.to];
  }
  if (offset !== undefined) return offset;
  const first = rules.reduce((a, b) => (b.onsets.start - b.from < a.onsets.start - a.from ? b : a));
  return first.from;
}

/** The wall clock `at` shows in `z`. */
export const wallOf = (at: Instant, z: Zone): WallTime => (typeof z === 'string' ? toWall(at, z) : ((at + offsetAt(z, at)) as WallTime));

/**
 * The instant wall clock `wall` names in `z`, by RFC 5545 3.3.5 as `toInstant` reads an IANA zone: a time that occurs
 * twice is the first, and a time in a gap takes the offset before the gap.
 */
export function instantOf(wall: WallTime, z: Zone): Instant {
  if (typeof z === 'string') return toInstant(wall, z);
  const before = offsetAt(z, wall - DAY);
  const fits = [before, offsetAt(z, wall + DAY)].map((o) => wall - o).filter((t) => t + offsetAt(z, t) === wall);
  return (fits.length ? Math.min(...fits) : wall - before) as Instant;
}
