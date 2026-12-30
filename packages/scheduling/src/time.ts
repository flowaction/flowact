declare const minuteBrand: unique symbol;

/** Wall-clock minutes since 1970-01-01T00:00, with no timezone. */
export type Minute = number & { readonly [minuteBrand]: true };

/** A wall-clock date and time. `month` is 1 to 12. */
export interface CivilTime {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour?: number;
  readonly minute?: number;
}

export const MINUTES_PER_DAY = 1440;

export function asMinute(value: number): Minute {
  if (!Number.isSafeInteger(value)) throw new RangeError(`not an integer minute: ${value}`);
  return value as Minute;
}

/** Days since 1970-01-01 in the proleptic Gregorian calendar (Howard Hinnant's days_from_civil). */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * ((month + 9) % 12) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(days: number): { year: number; month: number; day: number } {
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day: doy - Math.floor((153 * mp + 2) / 5) + 1 };
}

export function minuteFromCivil(c: CivilTime): Minute {
  const { year, month, day, hour = 0, minute = 0 } = c;
  const days = daysFromCivil(year, month, day);
  const back = civilFromDays(days);
  const ok =
    [year, month, day, hour, minute].every(Number.isSafeInteger) &&
    back.year === year && back.month === month && back.day === day &&
    hour >= 0 && hour < 24 && minute >= 0 && minute < 60;
  if (!ok) throw new RangeError(`invalid civil time: ${JSON.stringify(c)}`);
  return asMinute(days * MINUTES_PER_DAY + hour * 60 + minute);
}

export function civilFromMinute(t: Minute): Required<CivilTime> {
  const days = epochDayOf(t);
  const m = t - days * MINUTES_PER_DAY;
  return { ...civilFromDays(days), hour: Math.floor(m / 60), minute: m % 60 };
}

/** The day containing `t`, counted from 1970-01-01 (day 0). */
export function epochDayOf(t: Minute): number {
  return Math.floor(t / MINUTES_PER_DAY);
}

/** Midnight at the start of epoch day `day`. */
export function startOfEpochDay(day: number): Minute {
  return asMinute(day * MINUTES_PER_DAY);
}

/** 0 is Sunday, as in `Date.prototype.getDay`. */
export function weekdayOf(day: number): number {
  return (((day + 4) % 7) + 7) % 7;
}
