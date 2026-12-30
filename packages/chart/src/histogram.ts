import { toInstant, type WallRange, type WallTime } from '@flowact/recurrence';
import type { Minute, WorkCalendar } from '@flowact/scheduling';
import type { TimeField, TimeValue } from '@flowact/time';

/** Records drawn as a histogram of how long each took from one time to another. */
export interface DurationData<R> {
  readonly kind: 'durations';
  /** In any order. */
  readonly records: readonly R[];
  /**
   * Each record's first and last time. Only `read` is called. A record whose time is empty or unreadable, or whose
   * duration is below 0, is left out.
   */
  readonly start: Pick<TimeField<R>, 'read'>;
  readonly end: Pick<TimeField<R>, 'read'>;
  /** Bin width in minutes, a finite number above 0. Bins are [k * bin, (k + 1) * bin) from 0. */
  readonly bin: number;
  /**
   * How a duration is measured, in minutes. `'wall'`: the difference of the two wall clocks in the chart's `zone`, so a
   * day across a DST change is 1440 minutes. `'elapsed'`: the difference of the two instants, 1380 or 1500 minutes for
   * that day. A work calendar (`WorkCalendar` of `@flowact/scheduling`): its `workBetween` of the two wall clock
   * minutes in `zone`. A date-only value stands for its 00:00 in `zone`. Default `'wall'`.
   */
  readonly measure?: 'wall' | 'elapsed' | Pick<WorkCalendar, 'workBetween'>;
}

/** The durations a histogram draws. */
export interface Durations {
  readonly bin: number;
  /** Each counted record's duration in minutes and its end on the wall clock in the zone, in record order. */
  readonly values: readonly { readonly minutes: number; readonly end: WallTime }[];
  /** How many bins there are: from 0 through the bin of the longest duration, 0 without values. */
  readonly bins: number;
}

const MINUTE = 60_000;
/** Each bin is one rect; past this a histogram is a data mistake (minute bins over years), not a picture. */
const MAX_BINS = 10_000;

/**
 * The durations of `data` in `zone`. Throws RangeError for a `bin` that is not a finite number above 0, a `measure` that
 * is none of the three, or more than 10,000 bins.
 */
export function durationsOf<R>(data: DurationData<R>, zone: string): Durations {
  const { bin, measure = 'wall' } = data;
  if (!(Number.isFinite(bin) && bin > 0)) throw new RangeError(`bin must be a finite number of minutes above 0: ${bin}`);
  if (measure !== 'wall' && measure !== 'elapsed' && typeof (measure as Partial<WorkCalendar> | null)?.workBetween !== 'function') {
    throw new RangeError(`measure must be 'wall', 'elapsed' or a work calendar: ${String(measure)}`);
  }
  /** A UTC wall clock is the instant; a date-only value has none, so it stands for its 00:00 in `zone`. */
  const instant = (field: Pick<TimeField<R>, 'read'>, r: R, v: TimeValue): number => (v.dateOnly ? toInstant(v.wall, zone) : field.read(r, 'UTC')!.wall);
  const minute = (wall: WallTime) => Math.floor(wall / MINUTE) as Minute;
  const values: { minutes: number; end: WallTime }[] = [];
  let longest = 0;
  for (const r of data.records) {
    const s = data.start.read(r, zone);
    const e = data.end.read(r, zone);
    if (!s || !e) continue;
    const minutes =
      measure === 'wall'
        ? (e.wall - s.wall) / MINUTE
        : measure === 'elapsed'
          ? (instant(data.end, r, e) - instant(data.start, r, s)) / MINUTE
          : measure.workBetween(minute(s.wall), minute(e.wall));
    if (!(minutes >= 0)) continue;
    values.push({ minutes, end: e.wall });
    longest = Math.max(longest, minutes);
  }
  const bins = values.length === 0 ? 0 : Math.floor(longest / bin) + 1;
  if (bins > MAX_BINS) throw new RangeError(`bin ${bin} gives ${bins} bins up to ${longest} minutes, more than ${MAX_BINS}`);
  return { bin, values, bins };
}

/** How many values fall in each bin, of those that end in `shown` when it is given. */
export function countsOf(d: Durations, shown?: WallRange): number[] {
  const counts = Array<number>(d.bins).fill(0);
  for (const v of d.values) if (!shown || (shown.from <= v.end && v.end < shown.to)) counts[Math.floor(v.minutes / d.bin)]!++;
  return counts;
}
