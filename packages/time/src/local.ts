import { toInstant, toWall, wallFields, wallTime, type WallTime } from '@flowact/recurrence';
import { inRange, instantIn } from './iso.ts';
import type { TimeFormat, TimeValue } from './value.ts';
import { AmbiguousTimeError, givenName, zoneOrThrow } from './zone.ts';

const LOCAL = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d))?$/;
const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/**
 * A raw wall clock in `recordZone` as `zone` shows it: as is without one. Undefined for a zone the runtime does not
 * take, or for a wall clock, or with `recordZone` an instant, out of 0001-01-01T00:00Z to 9999-12-31T23:59:59.999Z.
 */
function shown(wall: WallTime, zone: string, recordZone: string | undefined): WallTime | undefined {
  if (!inRange(wall)) return undefined;
  if (recordZone === undefined) return wall;
  const rz = givenName(recordZone);
  const at = rz === undefined ? undefined : toInstant(wall, rz);
  return at === undefined || !inRange(at) ? undefined : toWall(at, zone);
}

/**
 * The wall clock to write for `value` (in `zone`): as is without `recordZone`, else the instant it names in `zone`
 * (where it occurs twice, the second only when `prev`, a raw wall clock in `recordZone`, was) as `recordZone` shows it.
 * Throws AmbiguousTimeError when that wall clock occurs twice and the instant is the second.
 */
function kept(value: TimeValue, zone: string, recordZone: string | undefined, prev: WallTime | undefined): WallTime {
  if (recordZone === undefined) return value.wall;
  const rz = zoneOrThrow(recordZone);
  const at = instantIn(value.wall, zone, prev === undefined || value.dateOnly ? undefined : toInstant(prev, rz));
  const wall = toWall(at, rz);
  if (toInstant(wall, rz) !== at) throw new AmbiguousTimeError(rz);
  return wall;
}

function parseLocal(raw: string): WallTime | undefined {
  const m = LOCAL.exec(raw);
  if (!m) return undefined;
  try {
    return wallTime(+m[1]!, +m[2]!, +m[3]!, +m[4]!, +m[5]!, m[6] === undefined ? 0 : +m[6]);
  } catch {
    return undefined;
  }
}

/**
 * ISO date-time without an offset (`YYYY-MM-DDTHH:mm[:ss]`): a floating wall time that no zone moves, or with
 * `recordZone` the wall clock in that zone. Seconds follow `prev`.
 */
export const isoLocalDateTime: TimeFormat<string> = {
  recordZone: true,
  floating: true,
  parse(raw, zone, recordZone) {
    if (raw === null || raw === undefined || raw === '') return null;
    const local = parseLocal(raw);
    const wall = local === undefined ? undefined : shown(local, zone, recordZone);
    return wall === undefined ? undefined : { wall, dateOnly: false };
  },
  format(value, zone, prev, recordZone) {
    const f = wallFields(kept(value, zone, recordZone, prev === undefined ? undefined : parseLocal(prev)));
    const text = `${pad(f.year, 4)}-${pad(f.month)}-${pad(f.day)}T${pad(f.hour)}:${pad(f.minute)}`;
    const seconds = prev === undefined || LOCAL.exec(prev)?.[6] !== undefined;
    return seconds ? `${text}:${pad(f.second)}` : text;
  },
};

/**
 * Whole wall-clock minutes since 1970-01-01T00:00, the `Minute` of `@flowact/scheduling`. Floating, or with
 * `recordZone` the wall clock in that zone.
 */
export const minutes: TimeFormat<number> = {
  recordZone: true,
  floating: true,
  parse(raw, zone, recordZone) {
    if (raw === null || raw === undefined) return null;
    const wall = Number.isSafeInteger(raw) ? shown((raw * 60_000) as WallTime, zone, recordZone) : undefined;
    return wall === undefined ? undefined : { wall, dateOnly: false };
  },
  format: (value, zone, prev, recordZone) =>
    Math.floor(kept(value, zone, recordZone, Number.isSafeInteger(prev) ? ((prev! * 60_000) as WallTime) : undefined) / 60_000),
};
