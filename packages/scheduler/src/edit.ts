import { sameValue, type Draft, type Id } from '@flowact/data';
import { occurrences as expand, parseRule, serializeRule, toInstant, toWall, type End, type Instant, type NthWeekday, type Rule, type WallTime, type Weekday } from '@flowact/recurrence';
import { isFloating } from '@flowact/time';
import { seriesEnd, seriesLength, type EventSource, type Occurrence, type RecurrenceId } from './events.ts';
import { eventTimes, localZone, originalZone, type EventTimes } from './times.ts';

const SECOND = 1000;
const DAY = 86_400_000;

/** Event fields an edit writes. `null` clears an optional field. */
export interface EventWrite {
  readonly id?: Id;
  readonly start?: WallTime;
  readonly end?: WallTime;
  /** `null` makes the record not repeat, so it drops the record's RDATE too (`EventFields.rdate`). */
  readonly rrule?: string | null;
  readonly exdate?: readonly WallTime[] | null;
  /**
   * The series' RDATE starts after an `all` move, each moved by the same amount, in the order `EventFields.rdate`
   * returned them: a writer that keeps more per value, such as an iCalendar PERIOD's length, pairs them by position.
   */
  readonly rdate?: readonly WallTime[];
  readonly recurrenceId?: RecurrenceId | null;
  /** From the event editor: the text the `title` option reads. */
  readonly title?: string;
  /** From the event editor's all-day switch, which shows only when `start` is a function and `allDay` is read. */
  readonly allDay?: boolean;
  /**
   * Minutes held before the event, from the event editor's buffer field, which shows only when
   * `EventFields.bufferBefore` is read. `null` clears it, as an entered 0 does.
   */
  readonly bufferBefore?: number | null;
  /** Minutes held after the event, as `bufferBefore`. */
  readonly bufferAfter?: number | null;
}

/** How to write event fields back into the user's record type, and where new ids come from. */
export interface EventWriter<R> {
  /**
   * A copy of `record` with `fields` applied; must not mutate `record`. A time with a `TimeField` is written through it
   * and never reaches `write`. `zone` is the record's series zone, which the `exdate` and `recurrenceId` wall clocks
   * are in (see `EventFields.exdate`).
   */
  write(record: R, fields: EventWrite, zone?: string): R;
  newId(): Id;
}

/** Scope of an edit to a recurring occurrence, as the "this event / this and following / all events" choice. */
export type EditScope = 'this' | 'following' | 'all';

/** One store write. `update` replaces the whole record. Apply with `applyPatch` inside `store.transact`. */
export type PatchOp<R> = { readonly op: 'add'; readonly record: R } | { readonly op: 'update'; readonly id: Id; readonly record: R } | { readonly op: 'remove'; readonly id: Id };

export function applyPatch<R>(draft: Draft<R>, ops: readonly PatchOp<R>[]): void {
  for (const o of ops) {
    if (o.op === 'add') draft.add(o.record);
    else if (o.op === 'update') draft.update(o.id, () => o.record);
    else draft.remove(o.id);
  }
}

/** The series an instance belongs to, read once per edit. Its times are wall clocks in `zone`. */
interface Series<R> {
  readonly id: Id;
  readonly record: R;
  /** The series zone: the start's original zone, else the display zone. */
  readonly zone: string;
  /** The start's original zone, or undefined for a series that expands in the display zone. */
  readonly original: string | undefined;
  /** Its instances are whole days, so its UNTIL is a date (RFC 5545 3.3.10). */
  readonly allDay: boolean;
  /** The fields read and written in `zone`. */
  readonly times: EventTimes<R>;
  readonly start: WallTime;
  /** As `seriesLength` measures it. */
  readonly duration: number;
  /** Undefined for a series made only of RDATEs. */
  readonly rule: Rule | undefined;
  readonly exdate: readonly WallTime[];
  readonly rdate: readonly WallTime[];
  /** Exception records of this series with their RECURRENCE-ID start. */
  readonly exceptions: readonly (readonly [Id, WallTime])[];
}

function seriesOf<R>(source: EventSource<R>, id: Id): Series<R> | undefined {
  const { records, fields: f } = source;
  const record = records.get(id);
  if (record === undefined) return undefined;
  const text = f.rrule?.(record);
  const display = source.zone ?? localZone();
  const found = originalZone(f, record);
  const read = eventTimes(source, found ?? display).read(record);
  if (!read) return undefined;
  // An all-day series has no original zone, as `eventOccurrences` expands it.
  const original = read.allDay ? undefined : found;
  const zone = original ?? display;
  const rdate = f.rdate?.(record, zone) ?? [];
  if (!text && !rdate.length) return undefined;
  const times = eventTimes(source, zone);
  const t = original === found ? read : times.read(record)!;
  const exceptions: [Id, WallTime][] = [];
  for (const x of records.ids()) {
    const r = records.get(x) as R;
    const own = originalZone(f, r) ?? display;
    const rid = f.recurrenceId?.(r, own);
    if (rid && rid.series === id) exceptions.push([x, read.allDay || own === zone ? rid.start : toWall(toInstant(rid.start, own), zone)]);
  }
  return { id, record, zone, original, allDay: read.allDay, times, start: t.start, duration: seriesLength(t, original), rule: text ? parseRule(text) : undefined, exdate: f.exdate?.(record, zone) ?? [], rdate, exceptions };
}

/** The end of `s`'s instance at `start`, both series zone wall clocks: its own end on `record` (`EventFields.instanceEnd`), else the series length after it. */
const instanceEnd = <R>(source: EventSource<R>, s: Series<R>, start: WallTime, record = s.record): WallTime =>
  source.fields.instanceEnd?.(record, start, s.zone) ?? seriesEnd(start, s.duration, s.original);

const nonEmpty = (xs: readonly WallTime[]) => (xs.length ? xs : null);

/** Moves an RRULE end by `delta` so each instance keeps passing or failing it after the instances move by `delta`. */
function shiftEnd(end: End | undefined, delta: number): End | undefined {
  if (!end || 'count' in end || delta === 0) return end;
  const u = end.until;
  if (u.kind === 'date' && delta % DAY === 0) return { until: { kind: 'date', at: (u.at + delta) as WallTime } };
  // A DATE UNTIL admits instances before the next midnight; instances sit on whole seconds of DTSTART.
  const at = u.kind === 'date' ? u.at + DAY - SECOND + delta : u.at + delta;
  return { until: u.kind === 'utc' ? { kind: 'utc', at: at as Instant } : { kind: 'local', at: at as WallTime } };
}

const withEnd = (rule: Rule, end: End | undefined): Rule => {
  const { end: _, ...rest } = rule;
  return (end ? { ...rest, end } : rest) as Rule;
};

/**
 * Series `s` cut before original start `at` (> s.start): it keeps the instances before `at`. Returns the
 * cut series' update and the end that the instances of `next` (default: its rule) from `at` on keep: a COUNT
 * less the instances `next` makes from `s.start` before `at`.
 */
function cut<R>(source: EventSource<R>, writer: EventWriter<R>, s: Series<R>, at: WallTime, next: Rule | undefined = s.rule): { op: PatchOp<R>; rest: End | undefined } {
  const end = next?.end;
  let rest = end;
  if (next && end && 'count' in end) {
    let before = 0;
    for (const _ of expand({ start: s.start, rule: next }, { from: s.start, to: at }, s.zone)) before++;
    rest = { count: end.count - before };
  }
  // RFC 5545 3.3.10: a DTSTART with a zone, named or not (an offset, a VTIMEZONE-only TZID), takes a UTC UNTIL. The
  // second comes off the instant, as a wall clock just before a gap's end would read past the instance it must exclude.
  const start = source.fields.start;
  const floating = s.original === undefined && (typeof start === 'function' || isFloating(start, s.record));
  const until: End = s.allDay ? { until: { kind: 'date', at: (at - DAY) as WallTime } } : floating ? { until: { kind: 'local', at: (at - SECOND) as WallTime } } : { until: { kind: 'utc', at: (toInstant(at, s.zone) - SECOND) as Instant } };
  // A cut is refused for a series with RDATE, and one without has a rule.
  const rule = withEnd(s.rule!, until);
  const record = writer.write(s.record, { rrule: serializeRule(rule), exdate: nonEmpty(s.exdate.filter((x) => x < at)) }, s.zone);
  return { op: { op: 'update', id: s.id, record }, rest };
}

/**
 * A series built from `record` with `rule` and `rdate` (already moved) whose instances are `s`'s from original start
 * `from` on, each moved by `delta`, lasting `duration`, or each its own length as in `s` when undefined. Without
 * `rule` or `rdate`, one event at the first of them.
 */
function rebuild<R>(source: EventSource<R>, writer: EventWriter<R>, s: Series<R>, record: R, id: Id, from: WallTime, rule: Rule | undefined, rdate: readonly WallTime[], delta: number, duration: number | undefined): R {
  const start = (from + delta) as WallTime;
  const repeats = !!rule || rdate.length > 0;
  // Read on the series moved to `start`, so an instance end is the series' own and not an RDATE PERIOD that lands there.
  const end = duration === undefined ? instanceEnd(source, s, start, s.times.write(s.record, { start }, writer)) : seriesEnd(start, duration, s.original);
  const fields = {
    id,
    start,
    end,
    ...(rule ? { rrule: serializeRule(rule) } : !repeats && { rrule: null }),
    exdate: repeats ? nonEmpty(s.exdate.filter((x) => x >= from).map((x) => (x + delta) as WallTime)) : null,
    ...(rdate.length > 0 && { rdate }),
    recurrenceId: null,
  };
  return s.times.write(record, fields, writer);
}

const removeExceptions = <R>(s: Series<R>, from: number): PatchOp<R>[] => s.exceptions.filter(([, at]) => at >= from).map(([id]) => ({ op: 'remove', id }));

/** `to` with each top-level field an edit changed from `was` to `now`, except where `to` has a value other than `base`'s. */
function carry<R>(to: R, base: R, was: R, now: R): R {
  const [t, b, w, n] = [to, base, was, now] as [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>, Record<string, unknown>];
  const keys = Object.keys({ ...w, ...n }).filter((k) => !sameValue(w[k], n[k]) && sameValue(t[k], b[k]));
  if (!keys.length) return to;
  const out = { ...t };
  for (const k of keys) {
    if (k in n) out[k] = n[k];
    else delete out[k];
  }
  return out as R;
}

/**
 * Why an edit helper wrote nothing. `unshiftable-rule`: no RRULE of the series' form yields its instances moved by the
 * edit. `rdate`: the series has RDATE (`EventFields.rdate`), which the helpers move only with the whole series, so a
 * cut would keep the RDATEs after it and a split would leave them behind or copy them.
 */
export interface SchedulerRefusal {
  readonly kind: 'unshiftable-rule' | 'rdate';
}

const MINUTE = 60_000;
const HOUR = 3_600_000;
const WEEK = 7 * DAY;
/** The Gregorian calendar repeats every 400 years: 146097 days, also a whole number of weeks. */
const CYCLE = 146_097 * DAY;
/** Largest time a JS Date represents; expansion past it never terminates. */
const MAX_TIME = 8.64e15;
const WEEKDAYS: readonly Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** The BYxxx parts of any Rule variant, read without branching on FREQ. */
interface Parts {
  readonly byDay?: readonly (Weekday | NthWeekday)[];
  readonly byMonthDay?: readonly number[];
  readonly byYearDay?: readonly number[];
  readonly byMonth?: readonly number[];
  readonly byWeekNo?: readonly number[];
  readonly byHour?: readonly number[];
  readonly byMinute?: readonly number[];
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const sortedUnique = (xs: readonly number[]) => [...new Set(xs)].sort((a, b) => a - b);

/** A signed BYxxx value moved by `by`, or NaN when it would change sign or leave 1..max. */
function moveSigned(v: number, by: number, max: number): number {
  const x = v + by;
  return Math.sign(x) === Math.sign(v) && Math.abs(x) <= max ? x : NaN;
}

/**
 * Candidate for `rule` with DTSTART `from` moved by `delta`: weekdays, month days, and year days move by
 * the whole days DTSTART moves, an ordinal weekday moves by whole weeks, and BYHOUR, BYMINUTE take the
 * rule's times of day moved by `delta`. Undefined when a value leaves its range (BYMONTHDAY=31 plus a day).
 */
function candidate(rule: Rule, from: WallTime, delta: number): Rule | undefined {
  const r: Parts = rule;
  const days = Math.floor((from + delta) / DAY) - Math.floor(from / DAY);
  const out: Record<string, unknown> = { ...rule };
  const weekday = (d: Weekday) => WEEKDAYS[mod(WEEKDAYS.indexOf(d) + days, 7)] as Weekday;
  if (r.byDay) {
    out.byDay = r.byDay.map((e) => {
      if (typeof e === 'string') return weekday(e);
      if (e.nth === undefined) return { day: weekday(e.day) };
      return { day: weekday(e.day), nth: days % 7 ? e.nth : moveSigned(e.nth, days / 7, 53) };
    });
  }
  if (r.byMonthDay) out.byMonthDay = r.byMonthDay.map((v) => moveSigned(v, days, 31));
  if (r.byYearDay) out.byYearDay = r.byYearDay.map((v) => moveSigned(v, days, 366));
  if (r.byHour || r.byMinute) {
    const sub = mod(from, MINUTE);
    const at = mod(from, DAY) - sub;
    const times = (r.byHour ?? [Math.floor(at / HOUR)]).flatMap((h) => (r.byMinute ?? [mod(at / MINUTE, 60)]).map((m) => mod(h * HOUR + m * MINUTE + sub + delta, DAY)));
    if (r.byHour) out.byHour = sortedUnique(times.map((t) => Math.floor(t / HOUR)));
    if (r.byMinute) out.byMinute = sortedUnique(times.map((t) => mod(Math.floor(t / MINUTE), 60)));
  }
  const shifted = out as Parts;
  const values = [...(shifted.byMonthDay ?? []), ...(shifted.byYearDay ?? []), ...(shifted.byDay ?? []).map((e) => (typeof e === 'string' ? 0 : (e.nth ?? 0)))];
  return values.some(Number.isNaN) ? undefined : (out as unknown as Rule);
}

/**
 * Length of time over which equal expansions of two rules of `rule`'s FREQ and INTERVAL prove them equal
 * forever. Instances of a period depend only on the weekday and time of its days, or also on the month
 * and year when FREQ or a BYxxx part reads them. So the pattern repeats after INTERVAL-sized periods
 * that cover whole weeks, or whole 400-year Gregorian cycles. Past the first period both expansions
 * repeat with that span, so one span after the first period decides the rest. Undefined for sub-daily
 * rules that read the calendar, whose span would take millions of periods.
 */
function decidingSpan(rule: Rule): number | undefined {
  const r: Parts = rule;
  const n = rule.interval;
  const calendar = rule.freq === 'YEARLY' || rule.freq === 'MONTHLY' || !!(r.byMonth || r.byMonthDay || r.byYearDay || r.byWeekNo);
  const units: Record<Rule['freq'], readonly [perCycle: number, unit: number]> = {
    YEARLY: [400, 366 * DAY],
    MONTHLY: [4800, 31 * DAY],
    WEEKLY: [calendar ? 20_871 : 1, WEEK],
    DAILY: [calendar ? 146_097 : 7, DAY],
    HOURLY: [calendar ? NaN : 168, HOUR],
    MINUTELY: [calendar ? NaN : 10_080, MINUTE],
  };
  const [perCycle, unit] = units[rule.freq];
  // Limit: sub-daily rules with month or year parts are refused; verify day and time patterns separately if one is needed.
  if (Number.isNaN(perCycle)) return undefined;
  return (n / gcd(n, perCycle)) * (calendar ? CYCLE : WEEK) + n * unit;
}

function* moved(it: Iterable<number>, delta: number): Generator<number> {
  for (const w of it) yield w + delta;
}

function sameSequence(a: Iterator<number>, b: Iterator<number>): boolean {
  for (;;) {
    const x = a.next();
    const y = b.next();
    if (x.done || y.done) return !!x.done && !!y.done;
    if (x.value !== y.value) return false;
  }
}

/**
 * The rule for a series whose instances are `s`'s from original start `from` on (ending by `end`), each
 * moved by `delta`, with DTSTART `from + delta`. Undefined when no rule of the same form yields exactly
 * those instances: the candidate is accepted only when its expansion equals the moved instances over
 * `decidingSpan`, or over the whole series when it ends sooner. A UTC UNTIL moves by `delta` in UTC, which
 * a DST change can make cut one instance differently, so such a series is compared to its end.
 */
function shiftedRule<R>(source: EventSource<R>, s: Series<R> & { readonly rule: Rule }, from: WallTime, end: End | undefined, delta: number): Rule | undefined {
  const r: Parts = s.rule;
  const utcUntil = end !== undefined && 'until' in end && end.until.kind === 'utc';
  // With one time a day, a rule's days depend on DTSTART's date only, so a same-day move of the whole series moves every instance by `delta`.
  const sameDays = from === s.start && Math.floor(from / DAY) === Math.floor((from + delta) / DAY) && !r.byHour && !r.byMinute && s.rule.freq !== 'HOURLY' && s.rule.freq !== 'MINUTELY' && !utcUntil;
  const rule = sameDays ? s.rule : candidate(s.rule, from, delta);
  if (!rule) return undefined;
  const next = withEnd(rule, shiftEnd(end, delta));
  if (rule === s.rule) return next;
  const span = decidingSpan(next);
  const start = (from + delta) as WallTime;
  const to = utcUntil ? Infinity : start + (span ?? Infinity);
  if (span === undefined || (!utcUntil && Math.max(Math.abs(to), Math.abs(to - delta)) >= MAX_TIME)) return undefined;
  const original = moved(expand({ start: s.start, rule: s.rule }, { from, to: (to - delta) as WallTime }, s.zone), delta);
  return sameSequence(original, expand({ start, rule: next }, { from: start, to: to as WallTime }, s.zone)) ? next : undefined;
}

/**
 * Store writes for editing `occurrence` (from `eventOccurrences`) with `change`, which receives the record as
 * that occurrence shows it (start and end set to the occurrence) and returns the edited record.
 *
 * - Not recurring: the record is updated; `scope` is ignored.
 * - `this`: an exception record replaces the instance (RFC 5545 RECURRENCE-ID), or the existing one is updated.
 * - `all`: every instance of the series moves by the edited start minus the instance's original start;
 *   the series takes the new duration and the other fields `change` changed. EXDATEs, RDATEs, UNTIL, and the
 *   RRULE's weekday, month day, year day, hour, and minute parts move with it. An edit that keeps the instance's
 *   length keeps every instance's own (`EventFields.instanceEnd`).
 * - `following`: the series ends just before the instance by UNTIL, and a new series holds the instances
 *   from the instance on, moved as in `all`, keeping the old UNTIL or the remaining COUNT. Exceptions from
 *   the instance on go to the new series as in `all`.
 *
 * Under `all` and `following` an exception keeps its instance: its RECURRENCE-ID start moves with the series. One still
 * at its original start moves along too, one at a time of its own stays there. A changed top-level field of the record
 * is written to each exception that had the series' value of it. Only an exception whose instance `repeat` leaves out
 * is removed. An exception edited with its times unchanged leaves the series' times as they are.
 *
 * `repeat` replaces the series' RRULE and EXDATE (series zone wall clocks) as of its start, as the event editor
 * reads them; a null `rrule` stops it repeating. `all` and `following` then apply as above to the series with that
 * rule: `following` keeps the old rule before the instance, and a COUNT counts from the series start. Without
 * a rule, the instances from the first one the scope covers become one event at its edited times. `this` cannot
 * take `repeat` and throws RangeError. On an event that does not repeat, `repeat` is written with `change`.
 *
 * Returns `{ kind: 'unshiftable-rule' }` and writes nothing when no RRULE of the series' form yields the
 * moved instances exactly, such as BYDAY=2TU or BYMONTHDAY=31 moved by one day, or when a `following` COUNT
 * leaves no instance. Returns `{ kind: 'rdate' }` for `following` after the start of a series with RDATE.
 */
export function editOccurrence<R>(source: EventSource<R>, writer: EventWriter<R>, occurrence: Occurrence, scope: EditScope, change: (record: R) => R, repeat?: { readonly rrule: string | null; readonly exdate: readonly WallTime[] }): PatchOp<R>[] | SchedulerRefusal {
  const own = source.records.get(occurrence.id);
  const inst = occurrence.instance;
  const s = inst && seriesOf(source, inst.series);
  if (!inst || !s) {
    if (own === undefined) return [];
    const edited = change(own);
    const zone = originalZone(source.fields, edited) ?? source.zone ?? localZone();
    return [{ op: 'update', id: occurrence.id, record: repeat ? writer.write(edited, { rrule: repeat.rrule, exdate: repeat.rrule ? nonEmpty(repeat.exdate) : null }, zone) : edited }];
  }
  if (repeat && scope === 'this') throw new RangeError("a new rule applies to 'following' or 'all', not 'this'");
  const isException = occurrence.id !== s.id;
  // `change` writes the display zone's times; reading `edited` in the series zone moves them there once.
  const end = instanceEnd(source, s, inst.start);
  const view = isException ? (own as R) : s.times.write(s.record, { start: inst.start, end }, writer);
  const edited = change(view);
  if (scope === 'this') {
    if (isException) return [{ op: 'update', id: occurrence.id, record: edited }];
    return [{ op: 'add', record: writer.write(edited, { id: writer.newId(), rrule: null, exdate: null, recurrenceId: inst }, s.zone) }];
  }
  const whole = scope === 'all' || inst.start <= s.start;
  if (!whole && s.rdate.length) return { kind: 'rdate' };
  const t = s.times.read(edited);
  if (!t) return [];
  const was = (isException && s.times.read(view)) || { start: inst.start, end, allDay: s.allDay };
  const delta = t.start === was.start ? 0 : t.start - inst.start;
  const duration = t.end - t.start === was.end - was.start ? undefined : seriesLength(t, s.original);
  const allDay = t.allDay === was.allDay ? undefined : t.allDay;
  const from = whole ? s.start : inst.start;
  const given = repeat ? (repeat.rrule === null ? undefined : parseRule(repeat.rrule)) : s.rule;
  const next: Series<R> = { ...s, rule: given, exdate: repeat ? repeat.exdate : s.exdate };
  const rdate = repeat?.rrule === null ? [] : s.rdate.map((x) => (x + delta) as WallTime);
  const split = whole ? undefined : cut(source, writer, s, inst.start, given);
  const rule = given && shiftedRule(source, { ...next, rule: given }, from, split ? split.rest : given.end, delta);
  if (given && !rule) return { kind: 'unshiftable-rule' };
  const id = split ? writer.newId() : s.id;
  const scoped = whole ? s.exceptions : s.exceptions.filter(([, at]) => at >= from);
  // `edited` at the times it had, so its other fields can be told from its times.
  const fieldsOnly = scoped.length ? s.times.write(edited, { start: was.start, end: was.end, ...(allDay !== undefined && { allDay: was.allDay }) }, writer) : edited;
  let record = edited;
  if (isException) {
    record = carry(s.record, s.record, view, fieldsOnly);
    if (allDay !== undefined) record = s.times.write(record, { allDay }, writer);
  }

  /** The instances of the edited series that exceptions stand for, when a new rule may have left some out. */
  let left: Set<number> | undefined;
  if (repeat && scoped.length) {
    left = new Set();
    if (rule || rdate.length) {
      const at = scoped.map(([, x]) => x + delta);
      // An EXDATE the series had beside an exception did not remove that exception, so only new ones count.
      const exdate = next.exdate.filter((x) => !s.exdate.includes(x)).map((x) => (x + delta) as WallTime);
      const range = { from: Math.min(...at) as WallTime, to: (Math.max(...at) + 1) as WallTime };
      for (const x of expand({ start: (from + delta) as WallTime, ...(rule && { rule }), rdate, exdate }, range, s.zone)) left.add(x);
    }
  }
  const exceptions = scoped.flatMap(([x, at]): PatchOp<R>[] => {
    const start = (at + delta) as WallTime;
    if (left && !left.has(start)) return [{ op: 'remove', id: x }];
    const old = source.records.get(x) as R;
    let now = x === occurrence.id ? edited : carry(old, s.record, view, fieldsOnly);
    const own = s.times.read(old);
    if (x !== occurrence.id && own && own.allDay === s.allDay && own.start === at && (delta !== 0 || duration !== undefined || allDay !== undefined)) {
      const follows = duration !== undefined && (allDay !== undefined || own.end === instanceEnd(source, s, at));
      now = s.times.write(now, { start, end: seriesEnd(start, follows ? duration : seriesLength(own, s.original), s.original), ...(allDay !== undefined && { allDay }) }, writer);
    }
    if (!split && delta === 0) return now === old ? [] : [{ op: 'update', id: x, record: now }];
    // Not an update: a record's id may hold its RECURRENCE-ID, as iCalendar records' ids do.
    const zone = originalZone(source.fields, now) ?? source.zone ?? localZone();
    const rid = { series: id, start: s.allDay || zone === s.zone ? start : toWall(toInstant(start, s.zone), zone) };
    return [{ op: 'remove', id: x }, { op: 'add', record: writer.write(now, { recurrenceId: rid }, zone) }];
  });
  const series = rebuild(source, writer, next, record, id, from, rule, rdate, delta, duration);
  return split ? [...exceptions, split.op, { op: 'add', record: series }] : [...exceptions, { op: 'update', id, record: series }];
}

/**
 * Store writes for deleting `occurrence`. `this` adds an EXDATE (and removes the instance's exception
 * record), `following` ends the series before the instance, `all` removes the series and its exceptions.
 * `following` after the series start returns `{ kind: 'rdate' }` on a series with RDATE.
 */
export function deleteOccurrence<R>(source: EventSource<R>, writer: EventWriter<R>, occurrence: Occurrence, scope: 'this' | 'all'): PatchOp<R>[];
export function deleteOccurrence<R>(source: EventSource<R>, writer: EventWriter<R>, occurrence: Occurrence, scope: EditScope): PatchOp<R>[] | SchedulerRefusal;
export function deleteOccurrence<R>(source: EventSource<R>, writer: EventWriter<R>, occurrence: Occurrence, scope: EditScope): PatchOp<R>[] | SchedulerRefusal {
  const inst = occurrence.instance;
  const s = inst && seriesOf(source, inst.series);
  if (!inst || !s) return source.records.get(occurrence.id) === undefined ? [] : [{ op: 'remove', id: occurrence.id }];
  if (scope === 'this') {
    const exdate = [...s.exdate.filter((x) => x !== inst.start), inst.start];
    return [...s.exceptions.filter(([, at]) => at === inst.start).map(([id]): PatchOp<R> => ({ op: 'remove', id })), { op: 'update', id: s.id, record: writer.write(s.record, { exdate }, s.zone) }];
  }
  if (scope === 'all' || inst.start <= s.start) return [...removeExceptions(s, -Infinity), { op: 'remove', id: s.id }];
  if (s.rdate.length) return { kind: 'rdate' };
  return [...removeExceptions(s, inst.start), cut(source, writer, s, inst.start).op];
}
