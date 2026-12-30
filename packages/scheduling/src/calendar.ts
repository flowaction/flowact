import { asMinute, epochDayOf, MINUTES_PER_DAY, weekdayOf, type Minute } from './time.ts';

/** Working intervals of one day as `[start, end)` minutes of the day, sorted and non-overlapping. */
export type DayHours = readonly (readonly [start: number, end: number])[];

export interface CalendarSpec {
  /** Seven entries, index 0 is Sunday. */
  readonly week: readonly DayHours[];
  /** Epoch day to that day's hours, replacing the weekly pattern and `weeks`. `[]` makes the day a day off. */
  readonly exceptions?: Iterable<readonly [day: number, hours: DayHours]>;
  /** What to call an exception day, such as a holiday's name. A name for a day with no exception is dropped. */
  readonly exceptionNames?: Iterable<readonly [day: number, name: string]>;
  /** Weekly patterns for epoch days `[from, to)`, replacing `week` there. Ranges must not overlap. */
  readonly weeks?: Iterable<{ readonly from: number; readonly to: number; readonly week: readonly DayHours[]; readonly name?: string }>;
}

export type CalendarErrorCode = 'invalid-calendar' | 'no-working-time';

export class CalendarError extends Error {
  readonly code: CalendarErrorCode;
  constructor(code: CalendarErrorCode, message: string) {
    super(message);
    this.name = 'CalendarError';
    this.code = code;
  }
}

function parseWeek(week: readonly DayHours[], where: string): readonly DayHours[] {
  if (!Array.isArray(week) || week.length !== 7) throw new CalendarError('invalid-calendar', `${where} must have 7 entries, Sunday first`);
  return Object.freeze(week.map((h, i) => parseHours(h, `${where}[${i}]`)));
}

function parseHours(hours: DayHours, where: string): DayHours {
  const out: [number, number][] = [];
  let prevEnd = 0;
  for (const [s, e] of hours) {
    if (!Number.isInteger(s) || !Number.isInteger(e) || s < prevEnd || e <= s || e > MINUTES_PER_DAY) {
      throw new CalendarError('invalid-calendar', `${where}: intervals must be integer [start, end) minutes, sorted, non-overlapping, within 0..1440`);
    }
    const last = out.at(-1);
    if (last && last[1] === s) last[1] = e;
    else out.push([s, e]);
    prevEnd = e;
  }
  return Object.freeze(out.map((iv) => Object.freeze(iv)));
}

const total = (hours: DayHours) => hours.reduce((sum, [s, e]) => sum + e - s, 0);

function workBefore(hours: DayHours, m: number): number {
  let sum = 0;
  for (const [s, e] of hours) if (s < m) sum += Math.min(e, m) - s;
  return sum;
}

/** Number of entries in sorted `xs` that are below `v`. */
function countBelow(xs: readonly number[], v: number): number {
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (xs[mid]! < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Package-internal access to work positions for the scheduler, which works in positions and would otherwise
 * pay for an origin lookup and a second snap on every conversion. Positions have no meaning across calendars.
 */
export let workPosition: (c: WorkCalendar, t: Minute) => number;
/** The earliest instant whose work position reaches `p`. */
export let locatePosition: (c: WorkCalendar, p: number) => Minute;

/**
 * A validated work calendar. Every query maps time to a work position, the count of working minutes
 * from a fixed origin, in O(log exceptions), and maps a work position back to time in the same cost.
 * A minute `t` is working when `[t, t + 1)` lies in a working interval.
 */
export class WorkCalendar {
  readonly week: readonly DayHours[];
  /**
   * What the calendar holds, in plain arrays and ascending day order: the spec it was made from, with its iterables
   * read and its ranges left as ranges. `new WorkCalendar(JSON.parse(JSON.stringify(c.spec)))` is `c` again, so this
   * is what an app saves and what the editor shows.
   */
  readonly spec: CalendarSpec;
  /** Days whose hours come from an exception or a ranged week, ascending. */
  readonly exceptionDays: readonly number[];
  readonly #exceptions = new Map<number, DayHours>();
  readonly #weekWork: number;
  /** Work in weekdays `0..k-1` at index `k`. */
  readonly #weekPrefix: number[] = [0];
  /** Sum over exceptions before index `i` of (exception work minus regular work for that day). */
  readonly #exceptionDelta: number[] = [0];
  /** Work position at midnight starting `exceptionDays[i]`. */
  readonly #exceptionStart: number[] = [];

  static {
    workPosition = (c, t) => c.#position(t);
    locatePosition = (c, p) => c.#locate(p);
  }

  constructor(spec: CalendarSpec) {
    this.week = parseWeek(spec.week, 'week');
    const exceptions: (readonly [number, DayHours])[] = [];
    const weeks: { from: number; to: number; week: readonly DayHours[]; name?: string }[] = [];
    for (const [day, hours] of spec.exceptions ?? []) {
      if (!Number.isSafeInteger(day) || this.#exceptions.has(day)) throw new CalendarError('invalid-calendar', `exception day ${day} is not a unique integer`);
      const parsed = parseHours(hours, `exception ${day}`);
      this.#exceptions.set(day, parsed);
      exceptions.push([day, parsed]);
    }
    exceptions.sort((a, b) => a[0] - b[0]);
    // Limit: ranged weeks become one exception per day, so memory grows with the days they span: about 21 KB per
    // year of range in V8 (Node 26). A range-aware prefix table is the upgrade if multi-year ranges get heavy.
    let prevTo = -Infinity;
    for (const { from, to, week, name } of [...(spec.weeks ?? [])].sort((a, b) => a.from - b.from)) {
      if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < prevTo || from >= to) {
        throw new CalendarError('invalid-calendar', `weeks ${from}..${to}: ranges must be integer days, from < to, not overlapping`);
      }
      prevTo = to;
      const hours = parseWeek(week, `weeks ${from}..${to}`);
      weeks.push({ from, to, week: hours, ...(name !== undefined && { name }) });
      for (let day = from; day < to; day++) if (!this.#exceptions.has(day)) this.#exceptions.set(day, hours[weekdayOf(day)]!);
    }
    const given = new Map(spec.exceptionNames);
    const names = exceptions.flatMap(([day]) => (given.has(day) ? [[day, given.get(day)!] as const] : []));
    this.spec = { week: this.week, ...(exceptions.length > 0 && { exceptions }), ...(names.length > 0 && { exceptionNames: names }), ...(weeks.length > 0 && { weeks }) };
    this.exceptionDays = Object.freeze([...this.#exceptions.keys()].sort((a, b) => a - b));
    for (const h of this.week) this.#weekPrefix.push(this.#weekPrefix.at(-1)! + total(h));
    this.#weekWork = this.#weekPrefix[7]!;
    this.exceptionDays.forEach((day, i) => {
      const delta = this.#exceptionDelta[i]!;
      this.#exceptionStart.push(this.#regular(day) + delta);
      this.#exceptionDelta.push(delta + total(this.#exceptions.get(day)!) - total(this.week[weekdayOf(day)]!));
    });
  }

  dayHours(day: number): DayHours {
    return this.#exceptions.get(day) ?? this.week[weekdayOf(day)]!;
  }

  isWorking(t: Minute): boolean {
    const day = epochDayOf(t);
    const m = t - day * MINUTES_PER_DAY;
    return this.dayHours(day).some(([s, e]) => s <= m && m < e);
  }

  /** First working minute at or after `t`. Snaps a start date. */
  next(t: Minute): Minute {
    return asMinute(this.#locate(this.#position(t) + 1) - 1);
  }

  /** Last instant at or before `t` that ends a working minute. Snaps an end date. */
  previous(t: Minute): Minute {
    return this.#locate(this.#position(t));
  }

  /**
   * Positive `work`: the earliest instant with `work` working minutes in `[t, result)`, an end date.
   * Negative `work`: the latest instant with `-work` working minutes in `[result, t)`, a start date.
   */
  add(t: Minute, work: number): Minute {
    if (!Number.isSafeInteger(work)) throw new RangeError(`work must be an integer number of minutes: ${work}`);
    if (work === 0) return t;
    const p = this.#position(t) + work;
    return work > 0 ? this.#locate(p) : asMinute(this.#locate(p + 1) - 1);
  }

  /** Working minutes in `[a, b)`, negative when `b < a`. */
  workBetween(a: Minute, b: Minute): number {
    return this.#position(b) - this.#position(a);
  }

  /** Working spans clipped to `[start, end)`, joined across midnight. */
  workingIntervals(start: Minute, end: Minute): readonly (readonly [start: Minute, end: Minute])[] {
    const out: [Minute, Minute][] = [];
    if (end <= start) return out;
    const lastDay = epochDayOf(asMinute(end - 1));
    for (let day = epochDayOf(start); day <= lastDay; day++) {
      const base = day * MINUTES_PER_DAY;
      for (const [s, e] of this.dayHours(day)) {
        const lo = Math.max(base + s, start);
        const hi = Math.min(base + e, end);
        if (lo >= hi) continue;
        const last = out.at(-1);
        if (last && last[1] === lo) last[1] = asMinute(hi);
        else out.push([asMinute(lo), asMinute(hi)]);
      }
    }
    return out;
  }

  /** Work position at the start of `day` under the weekly pattern alone. */
  #regular(day: number): number {
    return Math.floor((day + 4) / 7) * this.#weekWork + this.#weekPrefix[weekdayOf(day)]!;
  }

  #dayStart(day: number): number {
    return this.#regular(day) + this.#exceptionDelta[countBelow(this.exceptionDays, day)]!;
  }

  #position(t: Minute): number {
    const day = epochDayOf(t);
    return this.#dayStart(day) + workBefore(this.dayHours(day), t - day * MINUTES_PER_DAY);
  }

  /** The earliest instant whose work position reaches `p`. */
  #locate(p: number): Minute {
    const i = countBelow(this.#exceptionStart, p);
    const days = this.exceptionDays;
    const regularFrom = i > 0 ? days[i - 1]! + 1 : -Infinity;
    const regularTo = i < days.length ? days[i]! - 1 : Infinity;
    const base = this.#exceptionDelta[i]!;
    const week = this.#weekWork;
    // The last day starting below p: first among the regular days between exceptions i-1 and i,
    // else exception i-1 itself.
    let day: number | undefined;
    if (week > 0) {
      const u = p - base;
      const q = Math.floor((u - 1) / week);
      let k = 6;
      while (q * week + this.#weekPrefix[k]! >= u) k--;
      day = Math.min(7 * q + k - 4, regularTo);
    } else if (base < p) {
      day = regularTo;
    }
    if (day === undefined || day < regularFrom) day = days[i - 1];
    if (day === undefined || !Number.isFinite(day)) throw new CalendarError('no-working-time', 'the calendar has no working time in that direction');
    let rest = p - this.#dayStart(day);
    for (const [s, e] of this.dayHours(day)) {
      if (rest <= e - s) return asMinute(day * MINUTES_PER_DAY + s + rest);
      rest -= e - s;
    }
    throw new Error('unreachable: work position past the end of its day');
  }
}

/**
 * The calendar an elapsed length is measured on: every minute of every day is working time, so its working minutes
 * are clock minutes and every instant is a place a task can start or end. A task with `durationUnit: 'elapsed'`
 * schedules on this one in place of its own, and a view drawing such a task counts its time on this one too.
 */
export const elapsedCalendar = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, MINUTES_PER_DAY]] as const) });

function intersect(a: DayHours, b: DayHours): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const [as, ae] = a[i]!;
    const [bs, be] = b[j]!;
    const lo = Math.max(as, bs);
    const hi = Math.min(ae, be);
    if (lo < hi) out.push([lo, hi]);
    if (ae < be) i++;
    else j++;
  }
  return out;
}

/** Time that is working in every calendar, such as the shared working time of a task's resources. */
export function mergeCalendars(calendars: readonly WorkCalendar[]): WorkCalendar {
  const all = (hours: DayHours[]) => hours.reduce<DayHours>(intersect, [[0, MINUTES_PER_DAY]]);
  const days = new Set(calendars.flatMap((c) => c.exceptionDays));
  return new WorkCalendar({
    week: [0, 1, 2, 3, 4, 5, 6].map((w) => all(calendars.map((c) => c.week[w]!))),
    exceptions: [...days].map((d) => [d, all(calendars.map((c) => c.dayHours(d)))] as const),
  });
}

export type DurationUnit = 'minute' | 'hour' | 'day';

function unitMinutes(unit: DurationUnit, minutesPerDay: number): number {
  if (!(minutesPerDay > 0 && minutesPerDay <= MINUTES_PER_DAY)) throw new RangeError(`minutesPerDay must be in (0, 1440]: ${minutesPerDay}`);
  return unit === 'day' ? minutesPerDay : unit === 'hour' ? 60 : 1;
}

/** Work minutes for a duration, rounded to the minute. A day is `minutesPerDay` work minutes (default 8 hours). */
export function toWorkMinutes(amount: number, unit: DurationUnit, minutesPerDay = 480): number {
  return Math.round(amount * unitMinutes(unit, minutesPerDay));
}

/** A duration in `unit`, possibly fractional, for `minutes` work minutes. */
export function fromWorkMinutes(minutes: number, unit: DurationUnit, minutesPerDay = 480): number {
  return minutes / unitMinutes(unit, minutesPerDay);
}
