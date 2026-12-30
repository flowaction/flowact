/**
 * How a component shows dates, shared by every formatter it builds. The keys match the component option keys, so a
 * component can pass its options object as it is.
 */
export interface DateTextOptions {
  /** A BCP 47 tag. Undefined is the runtime's default locale. */
  readonly locale?: string;
  /** Undefined is the locale's default. */
  readonly hourCycle?: 'h11' | 'h12' | 'h23' | 'h24';
  /** An `Intl` calendar id such as `persian` or `japanese`. Undefined is the locale's default. Changes text only. */
  readonly calendarSystem?: string;
  /**
   * The IANA zone an instant (epoch ms) is shown in. Undefined is `UTC`, the axis `WallTime` is on, so a wall time
   * shows as it is. Not the component's `zone` option: a component's values are wall times already in that zone.
   */
  readonly timeZone?: string;
}

/** Which parts to show and how; the zone, calendar and hour cycle come from `DateTextOptions`. */
export type DateFields = Omit<Intl.DateTimeFormatOptions, 'timeZone' | 'calendar' | 'hourCycle' | 'hour12'>;

// Limit: unbounded, one entry per distinct options and fields pair; components use a handful.
const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * The `Intl.DateTimeFormat` for `options` and `fields`, built once per distinct pair and reused. Throws RangeError
 * where `Intl.DateTimeFormat` does (a malformed locale or calendar id, a zone the runtime does not take).
 */
export function dateText(options: DateTextOptions, fields: DateFields): Intl.DateTimeFormat {
  const o: Intl.DateTimeFormatOptions = { ...fields, hour12: undefined, hourCycle: options.hourCycle, calendar: options.calendarSystem, timeZone: options.timeZone ?? 'UTC' };
  const set = Object.keys(o).filter((k) => o[k as keyof typeof o] !== undefined).sort();
  const key = JSON.stringify([options.locale ?? null, ...set.map((k) => [k, o[k as keyof typeof o]])]);
  let f = formatters.get(key);
  if (f === undefined) {
    f = new Intl.DateTimeFormat(options.locale, o);
    formatters.set(key, f);
  }
  return f;
}
