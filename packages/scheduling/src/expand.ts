import { minutes } from '@flowact/time';
import { CalendarError, WorkCalendar, type CalendarSpec, type DayHours } from './calendar.ts';
import { asMinute, epochDayOf, MINUTES_PER_DAY, startOfEpochDay, weekdayOf, type Minute } from './time.ts';

/** Working time one week cannot hold: a cycle of any number of days, or the hours of people in another time zone. */
export type CalendarRule =
  | {
      /** The hours of each day of the cycle, which repeats. */
      readonly cycle: readonly DayHours[];
      /** A minute of a day that is the first of the cycle. */
      readonly start: Minute;
    }
  | {
      /** The hours as people in `zone` keep them, exceptions included. */
      readonly calendar: CalendarSpec;
      /** The IANA zone `calendar` is written in. */
      readonly zone: string;
      /** The IANA zone of the schedule, which the spec comes out in. */
      readonly to: string;
    };

/**
 * `rule` written out as a `CalendarSpec` for the days of `period`: a week for each that differs from the first one, so
 * days off go on top as `exceptions`. A spec is finite, so outside `period` the calendar repeats that first week and no
 * longer follows the rule; pass the whole time the plan can reach. With a time zone, each side's own daylight saving
 * counts by the real time it works: an hour a clock skips is no work, an hour the source clock goes over twice is worked
 * twice, and hours the target zone's clock goes over twice count once, as a spec holds each only once.
 */
export function expandCalendar(rule: CalendarRule, period: { readonly start: Minute; readonly end: Minute }): CalendarSpec {
  const first = epochDayOf(period.start);
  const end = Math.ceil(period.end / MINUTES_PER_DAY);
  if (!(end > first)) throw new CalendarError('invalid-calendar', 'the period to expand must end after it starts');
  const last = Math.max(end, first + 7);
  const hours = 'cycle' in rule ? cycleHours(rule.cycle, epochDayOf(rule.start)) : zoneHours(rule, first, last);
  const weekAt = (from: number): readonly DayHours[] => {
    const week: DayHours[] = Array(7);
    for (let d = from; d < from + 7; d++) week[weekdayOf(d)] = d < last ? hours(d) : [];
    return week;
  };
  const week = weekAt(first);
  const weeks: { from: number; to: number; week: readonly DayHours[] }[] = [];
  for (let from = first + 7; from < end; from += 7) {
    const own = weekAt(from);
    const to = Math.min(from + 7, end);
    const same = (other: readonly DayHours[]): boolean => {
      for (let d = from; d < to; d++) if (JSON.stringify(own[weekdayOf(d)]) !== JSON.stringify(other[weekdayOf(d)])) return false;
      return true;
    };
    const before = weeks.at(-1);
    if (same(week)) continue;
    if (before?.to === from && same(before.week)) before.to = to;
    else weeks.push({ from, to, week: own });
  }
  return { week, ...(weeks.length > 0 && { weeks }) };
}

function cycleHours(cycle: readonly DayHours[], start: number): (day: number) => DayHours {
  if (cycle.length === 0) throw new CalendarError('invalid-calendar', 'a cycle needs one day or more');
  return (day) => cycle[(((day - start) % cycle.length) + cycle.length) % cycle.length]!;
}

/** The hours of each day from `first` to before `last` on the clock of `to`. */
function zoneHours({ calendar, zone, to }: Extract<CalendarRule, { zone: string }>, first: number, last: number): (day: number) => DayHours {
  const work = new WorkCalendar(calendar);
  /** How far the clock of `name` is ahead of UTC at minute `t` of UTC. */
  const ahead = (t: number, name: string): number => {
    const v = minutes.parse(t, name, 'UTC');
    if (!v) throw new CalendarError('invalid-calendar', `minute ${t} of UTC has no time in ${name}`);
    return Math.floor(v.wall / 60_000) - t;
  };
  const spans: [Minute, Minute][] = [];
  /**
   * Adds the work from `a` to before `b` of UTC. Between two clock changes both clocks stay a fixed way apart, so the
   * work moves over as it is; a stretch with a change in it is halved until the change is at an edge.
   */
  const add = (a: number, b: number): void => {
    const [from, by] = [ahead(a, zone), ahead(a, to)];
    if (b - a > 1 && (ahead(b, zone) !== from || ahead(b, to) !== by)) {
      const mid = Math.floor((a + b) / 2);
      add(a, mid);
      add(mid, b);
      return;
    }
    for (const [s, e] of work.workingIntervals(asMinute(a + from), asMinute(b + from))) spans.push([asMinute(s - from + by), asMinute(e - from + by)]);
  };
  // A day on each side: a clock is up to 14 hours from UTC.
  for (let d = first - 1; d <= last; d++) add(startOfEpochDay(d), startOfEpochDay(d + 1));
  const days = new Map<number, [number, number][]>();
  // In order, so what a clock that went back shows twice overlaps the span before it.
  for (const [start, end] of spans.sort((x, y) => x[0] - y[0])) {
    for (let s: number = start; s < end; ) {
      const day = Math.floor(s / MINUTES_PER_DAY);
      const base = day * MINUTES_PER_DAY;
      const stop = Math.min(end, base + MINUTES_PER_DAY);
      const list = days.get(day) ?? [];
      if (!days.has(day)) days.set(day, list);
      const before = list.at(-1);
      if (before && s - base <= before[1]) before[1] = Math.max(before[1], stop - base);
      else list.push([s - base, stop - base]);
      s = stop;
    }
  }
  return (day) => days.get(day) ?? [];
}
