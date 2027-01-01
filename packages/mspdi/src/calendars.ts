import { WorkCalendar, type CalendarSpec, type Capacity, type CapacityInterval, type DayHours, type Minute, type ResourceSource } from '@flowact/scheduling';
import { put } from './fields.ts';
import { slot } from './order.ts';
import { integer, mspdiText, truthy, type MspdiElement, type MspdiFile, type MspdiRecord } from './read.ts';
import { readTime } from './time.ts';
import { mspdiName } from './write.ts';

/** The work calendars of a file, ready for the Gantt `calendar` and `calendars` options and `autoSchedule`. */
export interface MspdiCalendars {
  /** The project `CalendarUID` calendar, else the first base calendar, else the first; all day every day without one. */
  readonly calendar: WorkCalendar;
  /** Every `Calendar` by id, each with what it inherits from its base calendar. */
  readonly calendars: ReadonlyMap<string, WorkCalendar>;
  /**
   * A resource's `CalendarUID` when `calendars` holds it, and its units (1 is 100%): the intervals of its
   * `AvailabilityPeriods` when they change over time, else its `MaxUnits`.
   */
  readonly resources: Required<Pick<ResourceSource<MspdiRecord>, 'calendar' | 'capacity'>>;
}

const DAY_MS = 86_400_000;
const pairs = <T,>(it: Iterable<T> | undefined): T[] => [...(it ?? [])];
/** 9999-12-31 as an epoch day; no date past it reads. */
const LAST_DAY = Date.UTC(9999, 11, 31) / DAY_MS;
const ALL_DAY: DayHours = [[0, 1440]];

const childrenNamed = (e: MspdiElement | undefined, name: string) => e?.children?.filter((c) => c.name === name) ?? [];
const child = (e: MspdiElement | undefined, name: string) => e?.children?.find((c) => c.name === name);
const number = (e: MspdiElement, name: string) => Number(integer(mspdiText(e, name)) ?? NaN);
const date = (day: number) => new Date(day * DAY_MS);
/** The epoch day of `day` of `month` of `year`, months past December rolling into later years. */
const dayAt = (year: number, month: number, day: number) => new Date(0).setUTCFullYear(year, month, day) / DAY_MS;
/** 0 Sunday to 6 Saturday; epoch day 0 was a Thursday. */
const weekday = (day: number) => ((day % 7) + 11) % 7;

/** The last epoch day a rule from `from` reaches: 100 years on, and no later than 9999-12-31. */
function horizonOf(from: number): number {
  const start = date(from);
  return Math.min(dayAt(start.getUTCFullYear() + 100, start.getUTCMonth(), start.getUTCDate()) - 1, LAST_DAY);
}

/** The epoch day of an MSPDI date-time; its time of day does not count. */
function dayOf(e: MspdiElement | undefined, name: string): number | undefined {
  const text = e && mspdiText(e, name);
  const v = text === undefined ? undefined : readTime(text, 'UTC');
  return v && Math.floor(v.wall / DAY_MS);
}

/** `HH:MM:SS` as minutes of the day; 00:00:00 is 0 here and 1440 as an end. */
function minuteOf(text: string | undefined): number | undefined {
  const m = /^(\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?$/.exec(text?.trim() ?? '');
  const minute = m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  return Number(m?.[2]) < 60 && minute <= 1440 ? minute : undefined;
}

/** The hours of a `WeekDay` or `Exception`: none unless `DayWorking` is true; readable `WorkingTime`s sorted and merged. */
function hoursOf(e: MspdiElement): DayHours {
  if (!truthy(mspdiText(e, 'DayWorking'))) return [];
  const spans = childrenNamed(child(e, 'WorkingTimes'), 'WorkingTime').flatMap((w) => {
    const from = minuteOf(mspdiText(w, 'FromTime'));
    const to = minuteOf(mspdiText(w, 'ToTime'));
    const end = to === 0 ? 1440 : to;
    return from !== undefined && end !== undefined && from < end ? [[from, end] as [number, number]] : [];
  });
  const out: [number, number][] = [];
  for (const [s, e] of spans.sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

/** Day `monthDay` of `month` of `year`, or undefined when that month lacks it. */
function onDate(year: number, month: number, monthDay: number): number | undefined {
  const first = dayAt(year, month, 1);
  return monthDay >= 1 && monthDay <= dayAt(year, month + 1, 1) - first ? first + monthDay - 1 : undefined;
}

/**
 * The `position` (0 the first, 1 the second and so on, 4 the last) day of `month` of `year` among the days of `item`
 * (0 any day, 1 a weekday, 2 a weekend day, 3 to 9 Sunday to Saturday), or undefined when there is none.
 */
function atPosition(year: number, month: number, position: number, item: number): number | undefined {
  const first = dayAt(year, month, 1);
  const next = dayAt(year, month + 1, 1);
  const isItem = (d: number) => {
    const w = weekday(d);
    return item === 0 || (item === 1 ? w % 6 !== 0 : item === 2 ? w % 6 === 0 : w === item - 3);
  };
  if (position === 4) {
    for (let d = next - 1; d >= first; d--) if (isItem(d)) return d;
    return undefined;
  }
  let n = position;
  for (let d = first; d < next; d++) if (isItem(d) && n-- === 0) return d;
  return undefined;
}

/**
 * The days an `Exception` rule names, ascending, from the period of `from` up to `to`; some may fall before `from` or
 * after `to`, and undefined marks a period without one. `Type` 1 to 6 repeat daily, yearly on a date, yearly at a
 * position, monthly on a date, monthly at a position and weekly; any other steps daily like `Type` 1, which is what
 * `Type` 7 does in the Project-written files that carry it.
 */
function* occurrences(e: MspdiElement, from: number, to: number): Generator<number | undefined> {
  const type = number(e, 'Type');
  const every = Math.max(1, number(e, 'Period') || 1);
  const start = date(from);
  const year = start.getUTCFullYear();
  const month = type === 2 || type === 3 ? number(e, 'Month') : start.getUTCMonth();
  const at = (m: number) =>
    type === 2 || type === 4 ? onDate(year, m, number(e, 'MonthDay')) : atPosition(year, m, number(e, 'MonthPosition'), number(e, 'MonthItem'));
  if (type === 2 || type === 3) {
    if (month >= 0 && month <= 11) for (let m = month; dayAt(year, m - month, 1) <= to; m += 12) yield at(m);
  } else if (type === 4 || type === 5) {
    for (let m = month; dayAt(year, m, 1) <= to; m += every) yield at(m);
  } else if (type === 6) {
    const mask = number(e, 'DaysOfWeek');
    // The cycle of weeks runs from the Sunday on or before FromDate, whatever the project WeekStartDay says.
    for (let week = from - weekday(from); week <= to; week += 7 * every)
      for (let d = week; d < week + 7; d++) if (mask & (1 << weekday(d))) yield d;
  } else for (let d = from; d <= to; d += every) yield d;
}

/**
 * The days an `Exception`, or a `WeekDay` of `DayType` 0, covers: from its `TimePeriod` `FromDate` day to its `ToDate`
 * day, both kept, and at most `Occurrences` of them when `EnteredByOccurrences` is true. No rule reaches 100 years past
 * `FromDate` or past 9999-12-31; an `Occurrences` without `ToDate` counts up to there.
 */
function exceptionDays(e: MspdiElement): number[] {
  const period = child(e, 'TimePeriod');
  const from = dayOf(period, 'FromDate');
  if (from === undefined) return [];
  const count = truthy(mspdiText(e, 'EnteredByOccurrences')) ? number(e, 'Occurrences') : NaN;
  const horizon = horizonOf(from);
  const to = Math.min(dayOf(period, 'ToDate') ?? (count >= 0 ? horizon : from), horizon);
  const out: number[] = [];
  for (const day of occurrences(e, from, to)) {
    if (out.length >= count) break;
    if (day === undefined || day < from) continue;
    if (day > to) break;
    out.push(day);
  }
  return out;
}

type Week = readonly (DayHours | undefined)[];
/** Epoch days `[from, to)` on `week`; a day it leaves undefined keeps the calendar's week day. */
interface Range {
  readonly from: number;
  readonly to: number;
  readonly week: Week;
  readonly name?: string;
}

interface Own {
  readonly week: Week;
  readonly days: ReadonlyMap<number, DayHours>;
  /** The `Name` of the element that gave a day its hours; a day whose element has none is not held. */
  readonly names: ReadonlyMap<number, string>;
  readonly weeks: readonly Range[];
}

/** `ranges` in priority order, each cut to the days no earlier one holds. */
function claim<R extends Range>(ranges: readonly R[]): R[] {
  const out: R[] = [];
  for (const r of ranges) {
    let pieces: R[] = [r];
    for (const o of out) {
      pieces = pieces.flatMap((p) =>
        o.to <= p.from || o.from >= p.to ? [p] : [{ ...p, to: o.from }, { ...p, from: o.to }].filter((q) => q.from < q.to),
      );
    }
    out.push(...pieces);
  }
  return out;
}

/**
 * A `WorkWeek`: its `TimePeriod` `FromDate` day to its `ToDate` day, both kept and at most 100 years, and the hours of
 * the `WeekDay`s it lists, directly or inside `WeekDays`. A working day without `WorkingTimes` keeps the week day, as
 * Project shows a work week whose working times were not saved. Undefined without both dates in order.
 */
function workWeek(w: MspdiElement): Range | undefined {
  const period = child(w, 'TimePeriod');
  const from = dayOf(period, 'FromDate');
  const to = dayOf(period, 'ToDate');
  if (from === undefined || to === undefined || to < from) return undefined;
  const week: (DayHours | undefined)[] = Array(7).fill(undefined);
  for (const d of [...childrenNamed(w, 'WeekDay'), ...childrenNamed(child(w, 'WeekDays'), 'WeekDay')]) {
    const type = number(d, 'DayType');
    if (type >= 1 && type <= 7) week[type - 1] = truthy(mspdiText(d, 'DayWorking')) && !child(d, 'WorkingTimes') ? undefined : hoursOf(d);
  }
  const name = mspdiText(w, 'Name');
  return { from, to: Math.min(to, horizonOf(from)) + 1, week, ...(name !== undefined && { name }) };
}

/** The dated elements of a calendar, `DayType` 0 week days first, so a later one wins the days it shares. */
function dated(c: MspdiRecord): { element: MspdiElement; group: 'WeekDays' | 'Exceptions' }[] {
  return [
    ...childrenNamed(child(c, 'WeekDays'), 'WeekDay').flatMap((e) => (number(e, 'DayType') === 0 ? [{ element: e, group: 'WeekDays' as const }] : [])),
    ...childrenNamed(child(c, 'Exceptions'), 'Exception').map((e) => ({ element: e, group: 'Exceptions' as const })),
  ];
}

/**
 * A calendar's own `WeekDay`s by `DayType`, its dated exceptions with their `Name`s, later ones replacing earlier ones
 * on a day, and its `WorkWeeks`, later ones first.
 */
function own(c: MspdiRecord): Own {
  const week: (DayHours | undefined)[] = Array(7).fill(undefined);
  for (const w of childrenNamed(child(c, 'WeekDays'), 'WeekDay')) {
    const type = number(w, 'DayType');
    if (type >= 1 && type <= 7) week[type - 1] = hoursOf(w);
  }
  const days = new Map<number, DayHours>();
  const names = new Map<number, string>();
  for (const { element } of dated(c)) {
    const hours = hoursOf(element);
    const name = mspdiText(element, 'Name');
    for (const d of exceptionDays(element)) {
      days.set(d, hours);
      if (name === undefined) names.delete(d);
      else names.set(d, name);
    }
  }
  const weeks = childrenNamed(child(c, 'WorkWeeks'), 'WorkWeek').flatMap((w) => workWeek(w) ?? []).reverse();
  return { week, days, names, weeks };
}

/** `mine` over `from`: its own week days, exception days and ranges win, as a calendar wins over its base. */
function inherit(from: Own | undefined, mine: Own): Own {
  return {
    week: mine.week.map((h, i) => h ?? from?.week[i]),
    days: from && mine.days.size ? new Map([...from.days, ...mine.days]) : (from?.days ?? mine.days),
    names: from && mine.days.size ? named(from.names, mine) : (from?.names ?? mine.names),
    weeks: claim([...mine.weeks, ...(from?.weeks ?? [])]),
  };
}

/** What `o` holds, as a spec: every week day given, and every range's open days filled in from the week. */
function specOf(o: Own): CalendarSpec {
  const full = o.week.map((h) => h ?? []);
  return { week: full, exceptions: o.days, exceptionNames: o.names, weeks: o.weeks.map((r) => ({ ...r, week: r.week.map((h, i) => h ?? full[i]!) })) };
}

/** The names of `from` with those of `mine`: a day `mine` gives hours takes its name, and loses one it has none. */
function named(from: ReadonlyMap<number, string>, mine: Own): ReadonlyMap<number, string> {
  const out = new Map(from);
  for (const day of mine.days.keys()) {
    const name = mine.names.get(day);
    if (name === undefined) out.delete(day);
    else out.set(day, name);
  }
  return out;
}

/** Each calendar's `BaseCalendarUID`: undefined when the file has no such calendar or the chain comes back here. */
function baseIds(records: ReadonlyMap<string, MspdiRecord>): Map<string, string | undefined> {
  const direct = (id: string) => {
    const base = integer(mspdiText(records.get(id)!, 'BaseCalendarUID'));
    return base !== undefined && records.has(base) ? base : undefined;
  };
  const cyclic = (id: string) => {
    let b = direct(id);
    for (let i = 0; b !== undefined && i < records.size; i++, b = direct(b)) if (b === id) return true;
    return false;
  };
  return new Map([...records.keys()].map((id) => [id, cyclic(id) ? undefined : direct(id)] as const));
}

/**
 * The work calendars of `file`. A calendar with a `BaseCalendarUID` inherits that calendar's week days and exceptions,
 * its own `WeekDay`s and exception days replacing them; a missing base or one in a cycle is no base. A week day no
 * calendar in the chain defines is a day off. `WorkWeeks` replace the week days inside their periods, a later one or a
 * calendar's own winning over an earlier or inherited one on a day; exceptions win over both. Calendars are wall-clock
 * minutes, so the zone of `mspdiFields` does not change them.
 */
export function mspdiCalendars(file: MspdiFile): MspdiCalendars {
  const records = new Map(file.calendars.map((c) => [c.id, c]));
  const bases = baseIds(records);
  const resolved = new Map<string, Own>();
  const resolve = (id: string): Own => {
    let r = resolved.get(id);
    if (r) return r;
    const base = bases.get(id);
    r = inherit(base === undefined ? undefined : resolve(base), own(records.get(id)!));
    resolved.set(id, r);
    return r;
  };
  const calendars = new Map([...records.keys()].map((id) => [id, new WorkCalendar(specOf(resolve(id)))] as const));
  const projectId = integer(mspdiText(file.project, 'CalendarUID'));
  const main = calendars.get(projectId ?? '') ?? calendars.get(file.calendars.find((c) => truthy(mspdiText(c, 'IsBaseCalendar')))?.id ?? '') ?? calendars.values().next().value;
  return {
    calendar: main ?? new WorkCalendar({ week: Array(7).fill(ALL_DAY) }),
    calendars,
    resources: {
      calendar(r) {
        const id = integer(mspdiText(r, 'CalendarUID'));
        return id !== undefined && calendars.has(id) ? id : undefined;
      },
      capacity(r) {
        const periods = availability(r);
        if (periods.length > 1 || periods.some((p) => p.start !== undefined || p.end !== undefined)) return periods;
        const text = mspdiText(r, 'MaxUnits')?.trim();
        const n = text ? Number(text) : NaN;
        return Number.isFinite(n) && n >= 0 ? n : periods[0]?.units;
      },
    },
  };
}

/** An `AvailableFrom` up to the first of these and an `AvailableTo` from the second on are open sides. */
const OPEN = ['1984-01-01T00:00:00', '2049-12-31T23:59:00'] as const;

/** The `AvailabilityPeriods` of `r` with units and dates in order. An `AvailableTo` of 23:59 is the end of that day. */
function availability(r: MspdiRecord): CapacityInterval[] {
  const at = (e: MspdiElement, name: string) => {
    const text = mspdiText(e, name)?.trim();
    const v = text === undefined ? undefined : readTime(text, 'UTC');
    return v && { text: text!, minute: Math.floor(v.wall / 60_000) };
  };
  return childrenNamed(child(r, 'AvailabilityPeriods'), 'AvailabilityPeriod').flatMap((p) => {
    const from = at(p, 'AvailableFrom');
    const to = at(p, 'AvailableTo');
    const units = Number(mspdiText(p, 'AvailableUnits')?.trim() || NaN);
    if (!Number.isFinite(units) || units < 0) return [];
    const start = from && from.text > OPEN[0] ? (from.minute as Minute) : undefined;
    const end = to && to.text < OPEN[1] ? ((to.minute + (to.text.slice(11, 16) === '23:59' ? 1 : 0)) as Minute) : undefined;
    if (start !== undefined && end !== undefined && end <= start) return [];
    return [{ ...(start !== undefined && { start }), ...(end !== undefined && { end }), units }];
  });
}

/**
 * The resource record `r` with the units of `capacity`, for a store edit that `writeMspdi` writes: a number as its
 * `MaxUnits`, intervals as `AvailabilityPeriods` with their most units as `MaxUnits`. RangeError when units are not a
 * number from 0 up, an interval ends before it starts, or two intervals overlap, which the file cannot hold.
 */
export function setMspdiCapacity(r: MspdiRecord, capacity: Capacity): MspdiRecord {
  const list = typeof capacity === 'number' ? [{ units: capacity }] : [...capacity].sort((a, b) => (a.start ?? -Infinity) - (b.start ?? -Infinity));
  if (list.some((c) => !(c.units >= 0 && Number.isFinite(c.units)))) throw new RangeError('MSPDI: capacity units must be a number from 0 up');
  if (list.some((c, i) => (c.end ?? Infinity) <= (c.start ?? -Infinity) || (i > 0 && (list[i - 1]!.end ?? Infinity) > (c.start ?? -Infinity)))) throw new RangeError('MSPDI: capacity intervals must end after they start and not overlap');
  const most = put(r as Parent & MspdiRecord, 'MaxUnits', String(Math.max(0, ...list.map((c) => c.units))));
  if (typeof capacity === 'number') return putChild(most as Parent & MspdiRecord, 'AvailabilityPeriods', undefined);
  // An end at midnight is written as the last minute of the day before, as the format holds a day's end.
  const text = (t: number) => `${isoDay(Math.floor(t / 1440))}T${clockText(((t % 1440) + 1440) % 1440)}`;
  const periods = list.map((c) => ({
    name: 'AvailabilityPeriod',
    children: [textElement('AvailableFrom', c.start === undefined ? OPEN[0] : text(c.start)), textElement('AvailableTo', c.end === undefined ? OPEN[1] : text(c.end % 1440 === 0 ? c.end - 1 : c.end)), textElement('AvailableUnits', String(c.units))],
  }));
  return putChild(most as Parent & MspdiRecord, 'AvailabilityPeriods', { name: 'AvailabilityPeriods', children: periods });
}

// Writing. An edit is a diff against what the reader found here, so every element it does not speak for keeps its
// source text, and a day the reader could not reach on its own is overridden by a one-day `Exception`, never dropped.

type Parent = MspdiElement & { readonly children: readonly MspdiElement[] };
/** A `CalendarSpec` range, its week days all given, as `WorkCalendar.spec` holds them. */
interface SpecRange {
  readonly from: number;
  readonly to: number;
  readonly week: readonly DayHours[];
  readonly name?: string;
}

/** 0001-01-01 as an epoch day; no date before it writes. */
const FIRST_DAY = dayAt(1, 0, 1);
const sameHours = (a: DayHours, b: DayHours) => a.length === b.length && a.every(([s, e], i) => s === b[i]![0] && e === b[i]![1]);
const sameWeek = (a: readonly DayHours[], b: readonly DayHours[]) => a.every((h, i) => sameHours(h, b[i] ?? []));
const sameRanges = (a: readonly SpecRange[], b: readonly SpecRange[]) =>
  a.length === b.length && a.every((r, i) => r.from === b[i]!.from && r.to === b[i]!.to && r.name === b[i]!.name && sameWeek(r.week, b[i]!.week));

/** Two specs hold the same calendar: `WorkCalendar.spec` sorts and merges, so this compares what a file would say. */
function sameSpec(a: CalendarSpec, b: CalendarSpec): boolean {
  const same = <V,>(x: [number, V][], y: [number, V][], eq: (p: V, q: V) => boolean) =>
    x.length === y.length && x.every(([day, v], i) => day === y[i]![0] && eq(v, y[i]![1]));
  return (
    sameWeek(a.week, b.week) &&
    same(pairs(a.exceptions) as [number, DayHours][], pairs(b.exceptions) as [number, DayHours][], sameHours) &&
    same(pairs(a.exceptionNames) as [number, string][], pairs(b.exceptionNames) as [number, string][], (p, q) => p === q) &&
    sameRanges(pairs(a.weeks), pairs(b.weeks))
  );
}

const clockText = (minute: number) => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00`;

/** The `FromTime` and `ToTime` of a day's working ranges; an end at 24:00 is written 00:00:00. */
export function workingTimes(hours: DayHours): [string, string][] {
  if (hours.length > 5) throw new RangeError(`MSPDI: a calendar day has ${hours.length} working ranges, more than the 5 a day holds`);
  return hours.map(([from, to]) => [clockText(from), clockText(to)]);
}

/** `day` as `YYYY-MM-DD`. Throws for a day outside the dates MSPDI holds. */
function isoDay(day: number): string {
  if (!(day >= FIRST_DAY && day <= LAST_DAY)) throw new RangeError(`MSPDI: epoch day ${day} is outside 0001-01-01 to 9999-12-31`);
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

const textElement = (name: string, text: string): MspdiElement => ({ name, text });
/** `FromDate` the start of `from` to `ToDate` the end of `to`, both days kept, as the schema pages write a period. */
const timePeriod = (from: number, to: number): MspdiElement => ({
  name: 'TimePeriod',
  children: [textElement('FromDate', `${isoDay(from)}T00:00:00`), textElement('ToDate', `${isoDay(to)}T23:59:00`)],
});

/** `e` with its first `name` child replaced by `value`, added at its schema place, or taken away. */
function putChild<E extends Parent>(e: E, name: string, value: MspdiElement | undefined): E {
  const i = e.children.findIndex((c) => c.name === name);
  if (i < 0) return value === undefined ? e : { ...e, children: e.children.toSpliced(slot(e.name, e.children, name), 0, value) };
  return { ...e, children: value === undefined ? e.children.toSpliced(i, 1) : e.children.with(i, value) };
}

/** `group` holding `children`; one read without child elements is written anew, as `<X/>` has no end tag to keep. */
const withChildren = (group: MspdiElement | undefined, name: string, children: readonly MspdiElement[]): MspdiElement =>
  group?.children ? { ...group, children } : { name, children };

/** `e` with the `DayWorking` and `WorkingTimes` of `hours`, its other children left alone. */
function setHours<E extends Parent>(e: E, hours: DayHours): E {
  const times = workingTimes(hours);
  const working = put(e, 'DayWorking', times.length ? '1' : '0');
  const inner = times.map(([from, to]) => ({ name: 'WorkingTime', children: [textElement('FromTime', from), textElement('ToTime', to)] }));
  return putChild(working, 'WorkingTimes', times.length ? withChildren(child(working, 'WorkingTimes'), 'WorkingTimes', inner) : undefined);
}

/** A one-day `Exception`, written after the ones a file holds so that it wins the day. */
const dayException = (day: number, hours: DayHours, name: string | undefined): MspdiElement =>
  setHours(
    {
      name: 'Exception',
      children: [timePeriod(day, day), textElement('Occurrences', '1'), ...(name === undefined ? [] : [textElement('Name', mspdiName(name))]), textElement('Type', '1')],
    },
    hours,
  );

const weekDayElement = (type: number, hours: DayHours): MspdiElement => setHours({ name: 'WeekDay', children: [textElement('DayType', String(type))] }, hours);

/** A `WorkWeek` over `[from, to)` with every week day written out, so no day of it reads the calendar's week. */
const workWeekElement = (r: SpecRange): MspdiElement => ({
  name: 'WorkWeek',
  children: [timePeriod(r.from, r.to - 1), ...(r.name === undefined ? [] : [textElement('Name', mspdiName(r.name))]), ...r.week.map((h, i) => weekDayElement(i + 1, h))],
});

/** Week days run `DayType` 1 to 7 and the old-form dated ones (`DayType` 0) last, as Project writes them. */
const weekDaySlot = (siblings: readonly MspdiElement[], type: number) => {
  const order = (t: number) => (t === 0 ? 8 : t);
  const i = siblings.findIndex((w) => w.name === 'WeekDay' && order(number(w, 'DayType')) > order(type));
  return i < 0 ? siblings.length : i;
};

/**
 * `children` with the `Exception`s that have a readable `FromDate` put in that order, each other element keeping its
 * slot, so that comments and elements without a period stay where they were. Project ignores exceptions that are not
 * in date order (MPXJ's `MSPDIWriter`). A rule that covers a day starts no later than it, so the one-day exception
 * that overrides the day still lands after the rule, which is how the override keeps winning.
 */
function inDateOrder(children: readonly MspdiElement[]): MspdiElement[] {
  const out = [...children];
  const slots: number[] = [];
  const dated: { day: number; element: MspdiElement }[] = [];
  out.forEach((e, i) => {
    const day = e.name === 'Exception' ? dayOf(child(e, 'TimePeriod'), 'FromDate') : undefined;
    if (day === undefined) return;
    slots.push(i);
    dated.push({ day, element: e });
  });
  // Stable, so two exceptions that start on one day keep their file order and the later one goes on winning.
  dated.sort((a, b) => a.day - b.day);
  slots.forEach((i, k) => (out[i] = dated[k]!.element));
  return out;
}

/**
 * `c` holding `want` instead of `had`, which is what `mspdiCalendars` read from it, with `from` the spec of its base
 * calendar. Only `WeekDays`, `Exceptions` and `WorkWeeks` change, and inside them only what the two specs differ about.
 */
function patchCalendar(c: MspdiRecord, want: WorkCalendar, had: CalendarSpec, from: CalendarSpec | undefined): MspdiRecord {
  const spec = want.spec;
  const weekChanged = spec.week.map((h, i) => !sameHours(h, had.week[i] ?? []));
  const mine = dated(c).map((d) => ({ ...d, days: exceptionDays(d.element) }));
  const winner = new Map<number, (typeof mine)[number]>();
  const covers = new Map<number, number>();
  for (const e of mine) {
    for (const day of e.days) {
      winner.set(day, e);
      covers.set(day, (covers.get(day) ?? 0) + 1);
    }
  }
  const inherited = new Map(pairs(from?.exceptions));
  const hadDays = new Map(pairs(had.exceptions));
  const hadNames = new Map(pairs(had.exceptionNames));
  const wantDays = new Map(pairs(spec.exceptions));
  const wantNames = new Map(pairs(spec.exceptionNames));
  const replaced = new Map<MspdiElement, MspdiElement | undefined>();
  const added: MspdiElement[] = [];
  for (const day of [...new Set([...hadDays.keys(), ...wantDays.keys()])].sort((a, b) => a - b)) {
    const hours = wantDays.get(day);
    const was = hadDays.get(day);
    const name = wantNames.get(day);
    if (hours !== undefined && was !== undefined && sameHours(hours, was) && name === hadNames.get(day)) continue;
    // A day the edit drops that the file already reads with the hours it wants, and no name, needs nothing written.
    if (hours === undefined && was !== undefined && hadNames.get(day) === undefined && sameHours(was, want.dayHours(day))) continue;
    const at = winner.get(day);
    // Only an element of this calendar that holds this one day can take the edit; every other day it holds must stay.
    const alone = at !== undefined && at.days.length === 1 && !replaced.has(at.element) && (at.group === 'Exceptions' || name === undefined);
    if (hours === undefined && alone && covers.get(day) === 1 && !inherited.has(day)) replaced.set(at.element, undefined);
    else if (alone) replaced.set(at.element, put(setHours(at.element as Parent, hours ?? want.dayHours(day)), 'Name', hours === undefined || name === undefined ? undefined : mspdiName(name)));
    else added.push(dayException(day, hours ?? want.dayHours(day), hours === undefined ? undefined : name));
  }

  const rebuild = (group: MspdiElement | undefined, extra: readonly MspdiElement[]) => [
    ...(group?.children ?? []).flatMap((e) => (replaced.has(e) ? (replaced.get(e) ?? []) : e)),
    ...extra,
  ];
  const weekDays = rebuild(child(c, 'WeekDays'), []);
  for (let i = 0; i < 7; i++) {
    if (!weekChanged[i]) continue;
    const at = weekDays.findIndex((w) => w.name === 'WeekDay' && number(w, 'DayType') === i + 1);
    if (at < 0) weekDays.splice(weekDaySlot(weekDays, i + 1), 0, weekDayElement(i + 1, spec.week[i]!));
    else weekDays[at] = setHours(weekDays[at] as Parent, spec.week[i]!);
  }
  // An emptied group element stays: taking it away would take the comments and unknown elements inside it too.
  const putGroup = (r: MspdiRecord, name: string, children: readonly MspdiElement[]) => {
    const group = child(r, name);
    return group === undefined && !children.length ? r : putChild(r, name, withChildren(group, name, children));
  };
  let out = putGroup(putGroup(c, 'WeekDays', weekDays), 'Exceptions', inDateOrder(rebuild(child(c, 'Exceptions'), added)));

  // A ranged week is written out whole when the spec's ranges differ, and when a week day it leaves open has changed.
  const hadWeeks = pairs(had.weeks);
  const wantWeeks = pairs(spec.weeks);
  if (!sameRanges(wantWeeks, hadWeeks) || (hadWeeks.length > 0 && weekChanged.some(Boolean))) {
    const ranges = claim([...wantWeeks.map((r) => ({ ...r, own: true })), ...pairs(from?.weeks).map((r) => ({ ...r, own: false }))]);
    // A range this calendar no longer has but its base still does is written over with the calendar's own week days.
    out = putGroup(out, 'WorkWeeks', ranges.map((r) => workWeekElement(r.own ? r : { from: r.from, to: r.to, week: spec.week })));
  }
  return out;
}

/**
 * The `Calendar` records of `file` that `calendars` changes, by id, each the read element with its `WeekDays`,
 * `Exceptions` and `WorkWeeks` holding that spec. Every calendar of the map reads back as its spec, whichever other
 * calendars are in the map, in whatever order and at whatever depth of inheritance: a calendar whose base the same
 * call changes writes down what the change would otherwise take from it. A calendar the map leaves out writes nothing
 * of its own and goes on following its base, so it moves with a base this call changes. Every other element of a
 * calendar stays as read, and no calendar is added or taken away here. A spec that says what the calendar would read
 * anyway changes nothing. A day the edit changes is written in the element that holds that day alone, else as a one-day
 * `Exception` after the file's own, which wins the day; that is how a day stops being a holiday it inherits from a
 * base calendar, and how one day of a repeating exception changes without the rule being unrolled. Throws RangeError
 * for an id the file has no calendar for, a day outside 0001-01-01 to 9999-12-31, or a day of more than five working
 * ranges, and CalendarError for a spec `WorkCalendar` refuses.
 */
export function editCalendars(file: MspdiFile, calendars: ReadonlyMap<string, CalendarSpec>): ReadonlyMap<string, MspdiRecord> {
  const out = new Map<string, MspdiRecord>();
  if (!calendars.size) return out;
  const records = new Map(file.calendars.map((c) => [c.id, c]));
  for (const id of calendars.keys()) if (!records.has(id)) throw new RangeError(`MSPDI: the file has no calendar ${id}, and writing adds none`);
  const bases = baseIds(records);
  const wants = new Map([...calendars].map(([id, spec]) => [id, new WorkCalendar(spec)] as const));
  const settled = new Map<string, Own>();
  /**
   * What a calendar reads once this write is done, its base settled first: its own elements over that base, and the
   * edit written into them where the two differ. The answer is read back out of the elements written, not taken from
   * the spec asked for, because a day the writer can only override leaves an exception that a calendar below inherits.
   */
  const settle = (id: string): Own => {
    const done = settled.get(id);
    if (done) return done;
    const base = bases.get(id);
    const from = base === undefined ? undefined : settle(base);
    const want = wants.get(id);
    let now = inherit(from, own(records.get(id)!));
    if (want) {
      const had = new WorkCalendar(specOf(now)).spec;
      if (!sameSpec(want.spec, had)) {
        const patched = patchCalendar(records.get(id)!, want, had, from && specOf(from));
        out.set(id, patched);
        now = inherit(from, own(patched));
      }
    }
    settled.set(id, now);
    return now;
  };
  for (const id of wants.keys()) settle(id);
  return out;
}
