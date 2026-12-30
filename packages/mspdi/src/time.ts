import { instantIn, isoLocalDateTime, type TimeValue } from '@flowact/time';

export const LOCAL = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/;
/** 10000-01-01T00:00Z. `@flowact/time` refuses a wall clock past 9999 by its four-digit year, but not an instant. */
const PAST = 253_402_300_800_000;

/**
 * An MSPDI date-time (`YYYY-MM-DDTHH:MM:SS`, no offset) as `zone` shows it: floating, or a wall clock in `recordZone`.
 * Undefined when unreadable or outside 0001-01-01..9999-12-31, with `recordZone` for the instant as well.
 */
export function readTime(text: string, zone: string, recordZone?: string): TimeValue | undefined {
  const t = text.trim();
  const v = LOCAL.test(t) ? isoLocalDateTime.parse(t, zone, recordZone) : undefined;
  if (!v) return undefined;
  return recordZone === undefined || instantIn(isoLocalDateTime.parse(t, 'UTC')!.wall, recordZone, undefined) < PAST ? v : undefined;
}

/** The MSPDI date-time of `value`. Throws RangeError for one `readTime` would not read back. */
export function writeTime(value: TimeValue, zone: string, recordZone?: string): string {
  const text = isoLocalDateTime.format(value, zone, undefined, recordZone);
  if (readTime(text, zone, recordZone) === undefined) throw new RangeError(`MSPDI: ${text} is outside 0001-01-01..9999-12-31`);
  return text;
}
