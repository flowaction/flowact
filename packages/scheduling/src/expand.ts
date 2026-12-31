import { minutes } from '@flowact/time';
import { CalendarError, WorkCalendar, type CalendarSpec, type DayHours } from './calendar.ts';
import { epochDayOf, MINUTES_PER_DAY, startOfEpochDay, weekdayOf, type Minute } from './time.ts';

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
 * counts, and hours the target zone's clock goes over twice count once.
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
  const shown = (t: Minute): number => {
    const v = minutes.parse(t, to, zone);
    if (!v) throw new CalendarError('invalid-calendar', `minute ${t} of ${zone} has no time in ${to}`);
    return Math.floor(v.wall / 60_000);
  };
  const days = new Map<number, [number, number][]>();
  // Two days on each side: zones are up to 26 hours apart. Each interval is mapped on its own, so an overlap is a clock
  // that went back.
  for (const [a, b] of new WorkCalendar(calendar).workingIntervals(startOfEpochDay(first - 2), startOfEpochDay(last + 2))) {
    for (let s = shown(a), e = shown(b); s < e; ) {
      const day = Math.floor(s / MINUTES_PER_DAY);
      const stop = Math.min(e, (day + 1) * MINUTES_PER_DAY);
      const list = days.get(day) ?? [];
      if (!days.has(day)) days.set(day, list);
      const from = Math.max(s - day * MINUTES_PER_DAY, list.at(-1)?.[1] ?? 0);
      if (stop - day * MINUTES_PER_DAY > from) list.push([from, stop - day * MINUTES_PER_DAY]);
      s = stop;
    }
  }
  return (day) => days.get(day) ?? [];
}
