import type { WallTime } from '@flowact/recurrence';

/**
 * A time as components show and compute it. `wall` is the wall clock in the component's zone, in ms on a
 * timezone-free axis (1970-01-01T00:00 = 0). A date-only value has `wall` at that day's 00:00 and is never
 * moved between zones.
 */
export interface TimeValue {
  readonly wall: WallTime;
  readonly dateOnly: boolean;
}

/**
 * How one raw value is written. `parse` never throws: `null` is an empty value, `undefined` one it cannot read.
 * `format` follows the notation of `prev` (the raw value being replaced) where the format has a choice.
 *
 * `recordZone` is the IANA zone the raw value's wall clock is in, where the record keeps one. A wall-clock notation
 * reads its raw wall clock in `recordZone` and writes the value's instant as `recordZone`'s wall clock; an instant
 * notation reads the instant as it is and writes `recordZone`'s offset; a date-only value ignores it. Where the runtime
 * does not take `recordZone`, a wall-clock `parse` gives `undefined` and a wall-clock `format` throws RangeError.
 */
export interface TimeFormat<Raw> {
  /** True when every value it reads and writes is date-only; an empty field uses it to pick the day rule. */
  readonly dateOnly?: boolean;
  /** True when `parse` and `format` handle `recordZone`. A `keyField` with a `zone` option needs it. */
  readonly recordZone?: true;
  /** True when a raw value is a wall clock no zone moves unless a `recordZone` is given: a floating notation. */
  readonly floating?: true;
  /** The returned `wall` is always in `zone`. */
  parse(raw: Raw, zone: string, recordZone?: string): TimeValue | null | undefined;
  /** `value.wall` is in `zone`. */
  format(value: TimeValue, zone: string, prev: Raw | undefined, recordZone?: string): Raw;
}

/** Reads one time out of a record and writes it back as a copy; `write` never mutates `record`. */
export interface TimeField<R> {
  /** Copied from the format: true when the field holds only dates. */
  readonly dateOnly?: boolean;
  read(record: R, zone: string): TimeValue | null | undefined;
  write(record: R, value: TimeValue | null, zone: string): R;
  /**
   * The canonical IANA zone the value is kept in for this record, or undefined for none (a floating, date-only or
   * zone-free instant value) or a zone name the runtime does not take.
   */
  zone?(record: R): string | undefined;
  /**
   * Whether this record's time is floating, a wall clock no zone moves, answered for an empty value too. Without it,
   * `isFloating` tells from the value.
   */
  floating?(record: R): boolean;
}
