import { occurrences, parseRule, serializeRule, toInstant, toWall, type Frequency, type Instant, type NthWeekday, type Rule, type Until, type WallTime, type Weekday } from '@flowact/recurrence';

const DAY = 86_400_000;
const SECOND = 1000;
export const WEEKDAYS: readonly Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/**
 * A series' recurrence as the Scheduler's accessors and `EventWrite` carry it: the RRULE value text, null when the
 * record does not repeat, and the deleted instances' original starts (EXDATE) as wall clocks in the series zone.
 */
export interface RecurrenceValue {
  readonly rrule: string | null;
  readonly exdate: readonly WallTime[];
}

/**
 * The series start (DTSTART) as a wall clock in `zone`, the series zone, and its form, which decides how an UNTIL is
 * written (RFC 5545 3.3.10): a DATE for a date start, a local time for a floating one, UTC otherwise.
 */
export interface Series {
  readonly start: WallTime;
  readonly form: 'date' | 'floating' | 'zoned';
  readonly zone: string;
}

/**
 * How the rule ends; `until` is a day, inclusive, which the rule's UNTIL covers in the form of the series start. A
 * given UNTIL shows as the day of the last instance it lets the rule make.
 */
export type EndChoice =
  | { readonly kind: 'never' }
  | { readonly kind: 'count'; readonly count: number }
  | { readonly kind: 'until'; readonly date: WallTime };

/** Which weekday of the month: the first to the fourth, or the last. */
export type Nth = 1 | 2 | 3 | 4 | -1;
export const NTHS: readonly Nth[] = [1, 2, 3, 4, -1];
/** The most days each month has, February in a leap year. */
export const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** A MONTHLY or YEARLY rule's day in the month: a day of the month (BYMONTHDAY), or its nth or last weekday (BYDAY). */
export type MonthlyPattern =
  | { readonly kind: 'day'; readonly day: number }
  | { readonly kind: 'weekday'; readonly nth: Nth; readonly weekday: Weekday };

/**
 * The rule parts the editor shows. `weekdays` is a WEEKLY rule's BYDAY, `monthly` a MONTHLY or YEARLY rule's day in the
 * month and `month`, 1 to 12, a YEARLY rule's month; other frequencies do not read them.
 */
export interface Draft {
  readonly freq: Frequency;
  readonly interval: number;
  readonly weekdays: readonly Weekday[];
  readonly monthly: MonthlyPattern;
  readonly month: number;
  readonly end: EndChoice;
}

const dayOf = (wall: number) => (Math.floor(wall / DAY) * DAY) as WallTime;
const weekdayOf = (wall: WallTime): Weekday => WEEKDAYS[(new Date(wall).getUTCDay() + 6) % 7]!;
const sameSet = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The series start's day of the month, its month, and its weekday with which of the month it is, a fifth being the last. */
export function startOf(s: Series) {
  const date = new Date(s.start).getUTCDate();
  const nth = Math.ceil(date / 7);
  return { day: date, month: new Date(s.start).getUTCMonth() + 1, nth: (nth > 4 ? -1 : nth) as Nth, weekday: weekdayOf(s.start) };
}

const PATTERN = ['byMonth', 'byMonthDay', 'byDay', 'bySetPos'] as const;
type PatternParts = Partial<Record<(typeof PATTERN)[number], readonly (number | NthWeekday)[]>>;

/**
 * The day in the month and the month of a MONTHLY or YEARLY rule whose day parts name one day of one month: a
 * BYMONTHDAY, an nth or last weekday as an ordinal BYDAY or as one weekday with one BYSETPOS, or none, which takes the
 * start's day (RFC 5545 3.3.10); a YEARLY one with at most one BYMONTH, which a day part needs. Undefined for any other rule.
 */
function patternOf(rule: Rule, s: Series): { monthly: MonthlyPattern; month: number } | undefined {
  if (rule.freq !== 'MONTHLY' && rule.freq !== 'YEARLY') return undefined;
  const r: Rule & PatternParts & { byWeekNo?: unknown; byYearDay?: unknown } = rule;
  const { byMonthDay, byDay, bySetPos } = rule;
  const byMonth = r.byMonth;
  if (r.byWeekNo || r.byYearDay || r.byHour || r.byMinute || (byMonth && (rule.freq === 'MONTHLY' || byMonth.length > 1))) return undefined;
  const start = startOf(s);
  const month = byMonth?.[0] ?? start.month;
  if (!byMonthDay && !byDay) return bySetPos ? undefined : { monthly: { kind: 'day', day: start.day }, month };
  // A YEARLY day part without BYMONTH is in every month, an ordinal one in the year.
  if (rule.freq === 'YEARLY' && !byMonth) return undefined;
  if (byMonthDay) {
    const day = byMonthDay[0]!;
    const one = byMonthDay.length === 1 && !byDay && !bySetPos && day > 0 && (rule.freq === 'MONTHLY' || day <= MONTH_DAYS[month - 1]!);
    return one ? { monthly: { kind: 'day', day }, month } : undefined;
  }
  const e = byDay!.length === 1 ? byDay![0]! : undefined;
  const nth = e?.nth === undefined ? (bySetPos?.length === 1 ? bySetPos[0] : undefined) : bySetPos ? undefined : e.nth;
  return e && NTHS.includes(nth as Nth) ? { monthly: { kind: 'weekday', nth: nth as Nth, weekday: e.day }, month } : undefined;
}

const sameMonthly = (a: MonthlyPattern, b: MonthlyPattern) =>
  a.kind === 'day' ? b.kind === 'day' && a.day === b.day : b.kind === 'weekday' && a.nth === b.nth && a.weekday === b.weekday;

/** The day an UNTIL falls on in the series zone. */
const untilDay = (u: Until, s: Series) => dayOf(u.kind === 'utc' ? toWall(u.at, s.zone) : u.at);

/**
 * The day of the last instance `rule` makes by `until`. A Scheduler cut writes its UNTIL one second before the instance
 * it removes, on that instance's day, so the UNTIL's own day can hold no instance. The window before the UNTIL doubles
 * until it holds one; DTSTART always counts as one, so only an UNTIL before the start shows its own day.
 */
function lastDay(rule: Rule, until: Until, s: Series): WallTime {
  const day = untilDay(until, s);
  const to = (day + DAY) as WallTime;
  for (let span = 8 * DAY; ; span *= 2) {
    const from = Math.max(s.start, to - span) as WallTime;
    let last: WallTime | undefined;
    for (const w of occurrences({ start: s.start, rule }, { from, to }, s.zone)) last = w;
    if (last !== undefined) return dayOf(last);
    if (from === s.start) return day;
  }
}

/** UNTIL covering all of `date` in the form of the series start: through its last second, a UTC one in the series zone. */
function untilOf(date: WallTime, s: Series): Until {
  if (s.form === 'date') return { kind: 'date', at: date };
  const next = (date + DAY) as WallTime;
  return s.form === 'floating' ? { kind: 'local', at: (next - SECOND) as WallTime } : { kind: 'utc', at: (toInstant(next, s.zone) - SECOND) as Instant };
}

/** The WEEKLY BYDAY of `rule`, or undefined: other frequencies keep BYDAY as a part the editor does not show. */
const weeklyDays = (rule: Rule | undefined) => (rule?.freq === 'WEEKLY' ? rule.byDay : undefined);

/** The controls' starting state: `rule`'s shown parts, or a weekly rule with no end for a series that does not repeat. */
export function draftOf(rule: Rule | undefined, s: Series): Draft {
  const end = rule?.end;
  const start = startOf(s);
  const { monthly, month } = (rule && patternOf(rule, s)) ?? { monthly: { kind: 'day', day: start.day }, month: start.month };
  return {
    freq: rule?.freq ?? 'WEEKLY',
    interval: rule?.interval ?? 1,
    weekdays: weeklyDays(rule) ?? [weekdayOf(s.start)],
    monthly,
    month,
    end: !end ? { kind: 'never' } : 'count' in end ? { kind: 'count', count: end.count } : { kind: 'until', date: lastDay(rule, end.until, s) },
  };
}

/** `rule` without the parts the editor shows. FREQ stays: the kept parts mean something only with it. */
function keptOf(rule: Rule, s: Series): Rule {
  const kept: Record<string, unknown> = { ...rule, interval: 1, wkst: 'MO' };
  delete kept.end;
  for (const part of rule.freq === 'WEEKLY' ? ['byDay'] : patternOf(rule, s) ? PATTERN : []) delete kept[part];
  return kept as unknown as Rule;
}

/** The parts of `rule` the editor does not show, as RRULE text in canonical order; '' when it shows them all. WKST is not listed. */
export const keptParts = (rule: Rule, s: Series): string => serializeRule(keptOf(rule, s)).split(';').slice(1).join(';');

/**
 * The day parts of a MONTHLY or YEARLY `d`, with `same` the given rule when it has `d`'s frequency: the given ones while
 * the day and month are the given ones, none while they are the start's on a rule without them, else BYMONTHDAY or an
 * ordinal BYDAY, with BYMONTH for YEARLY. None when the given parts are not one day of one month: they stay kept.
 */
function patternParts(d: Draft, same: Rule | undefined, s: Series): PatternParts {
  if (d.freq !== 'MONTHLY' && d.freq !== 'YEARLY') return {};
  const was = patternOf(same ?? ({ freq: d.freq, interval: 1, wkst: 'MO' } as Rule), s);
  if (!was) return {};
  if (sameMonthly(d.monthly, was.monthly) && (d.freq === 'MONTHLY' || d.month === was.month)) {
    return same ? Object.fromEntries(PATTERN.flatMap((k) => ((same as PatternParts)[k] ? [[k, (same as PatternParts)[k]]] : []))) : {};
  }
  const m = d.monthly;
  return { ...(d.freq === 'YEARLY' && { byMonth: [d.month] }), ...(m.kind === 'day' ? { byMonthDay: [m.day] } : { byDay: [{ day: m.weekday, nth: m.nth }] }) };
}

/**
 * The rule `draft` makes from `given`: the parts the editor does not show and WKST as given. A shown part still equal to
 * the given one keeps its given form: an UNTIL whose shown day did not change while the rule makes no instance after that
 * day by it, a BYDAY with the same days in its order, and a WEEKLY rule on the start weekday alone keeps leaving BYDAY out; so do
 * a MONTHLY or YEARLY rule's day parts (`patternParts`).
 */
function ruleOf(d: Draft, given: Rule | undefined, s: Series): Rule {
  const same = given?.freq === d.freq ? given : undefined;
  const base = same ? keptOf(same, s) : { freq: d.freq };
  const was = weeklyDays(same);
  const byDay = d.freq !== 'WEEKLY' ? undefined : sameSet(d.weekdays, was ?? [weekdayOf(s.start)]) ? was : d.weekdays;
  const rule = { ...base, interval: d.interval, wkst: given?.wkst ?? 'MO', ...(byDay && { byDay }), ...patternParts(d, same, s) } as Rule;
  const g = given?.end;
  if (d.end.kind === 'count') return { ...rule, end: { count: d.end.count } };
  if (d.end.kind === 'never') return rule;
  const date = d.end.date;
  // A shown day before the given UNTIL's own day (a Scheduler cut) lets an added weekday fall between the two.
  const keep = given && g && 'until' in g && lastDay(given, g.until, s) === date && lastDay({ ...rule, end: g }, g.until, s) <= date;
  return { ...rule, end: { until: keep ? g.until : untilOf(date, s) } };
}

/**
 * The recurrence the editor reads: `draft`, null when the series does not repeat, and the exception list. A rule equal
 * to the given one in canonical form is the given text, so an unedited RRULE keeps its part order; an exception list
 * with the given dates is the given list, and a changed one is in date order. A series that stops repeating has no
 * exceptions, as EXDATE only removes instances of a rule (RFC 5545 3.8.5.1); one read without a rule reads as given.
 */
export function readRecurrence(draft: Draft | null, exdate: readonly WallTime[], given: RecurrenceValue, s: Series): RecurrenceValue {
  if (!draft) return given.rrule === null ? given : { rrule: null, exdate: [] };
  const was = given.rrule === null ? undefined : parseRule(given.rrule);
  const text = serializeRule(ruleOf(draft, was, s));
  return {
    rrule: was && serializeRule(was) === text ? given.rrule : text,
    exdate: sameSet(exdate, given.exdate) ? given.exdate : [...exdate].sort((a, b) => a - b),
  };
}

/** The exception for `date`: the instance starting that day at the series start's time of day. */
export const exceptionAt = (date: WallTime, s: Series): WallTime => (date + s.start - dayOf(s.start)) as WallTime;

/** Whether `date`, an UNTIL day, comes before the series start's day. */
export const beforeStart = (date: WallTime, s: Series): boolean => date < dayOf(s.start);
