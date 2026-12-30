import { WEEKDAYS, type Rule, type RuleFields, type Until } from './rule.ts';
import { DAY, HOUR, MINUTE, dayNumber, toInstant, toWall, wallFields, type WallTime } from './time.ts';

/** A recurrence set (RFC 5545 section 3.8.5): DTSTART, an optional RRULE, and RDATE and EXDATE lists. */
export interface Recurrence {
  readonly start: WallTime;
  readonly rule?: Rule;
  readonly rdate?: readonly WallTime[];
  readonly exdate?: readonly WallTime[];
}

/** Half-open wall-time range [from, to). */
export interface WallRange {
  readonly from: WallTime;
  readonly to: WallTime;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const weekday = (day: number) => mod(day + 3, 7);
const sortedUnique = (xs: readonly number[]) => [...new Set(xs)].sort((a, b) => a - b);
const matchesSigned = (values: readonly number[], index: number, length: number) =>
  values.some((v) => (v > 0 ? v : length + 1 + v) === index);

function weekOneStart(year: number, wkst: number): number {
  const jan4 = dayNumber(year, 1, 4);
  return jan4 - mod(weekday(jan4) - wkst, 7);
}

/** A rule with DTSTART's defaults filled in, as one predicate over days plus the time lists. */
function plan(rule: Rule, start: WallTime) {
  const r: RuleFields = rule;
  const s = wallFields(start);
  const wkst = WEEKDAYS.indexOf(r.wkst);
  let months = r.byMonth && new Set(r.byMonth);
  let monthDays = r.byMonthDay;
  let byDay = r.byDay?.map((e) => (typeof e === 'string' ? { wd: WEEKDAYS.indexOf(e) } : { wd: WEEKDAYS.indexOf(e.day), nth: e.nth }));
  if (!r.byWeekNo && !r.byYearDay && !r.byMonthDay && !r.byDay) {
    if (r.freq === 'YEARLY' || r.freq === 'MONTHLY') monthDays = [s.day];
    if (r.freq === 'YEARLY' && !months) months = new Set([s.month]);
    if (r.freq === 'WEEKLY') byDay = [{ wd: weekday(Math.floor(start / DAY)) }];
  }
  const nthInYear = r.freq === 'YEARLY' && !r.byMonth;

  // Days are tested in ascending runs, so the calendar fields of the last month seen are reused.
  let year = 0, month = 0, monthStart = 0, monthEnd = 0, jan1 = 0, yearLength = 0;
  const weekOnes = new Map<number, number>();
  const weekOne = (y: number) => weekOnes.get(y) ?? (weekOnes.set(y, weekOneStart(y, wkst)), weekOnes.get(y)!);

  const matchesDay = (day: number): boolean => {
    if (day < monthStart || day >= monthEnd) {
      const d = new Date(day * DAY);
      year = d.getUTCFullYear();
      month = d.getUTCMonth() + 1;
      monthStart = day - d.getUTCDate() + 1;
      monthEnd = dayNumber(year, month + 1, 1);
      jan1 = dayNumber(year, 1, 1);
      yearLength = dayNumber(year + 1, 1, 1) - jan1;
    }
    if (months && !months.has(month)) return false;
    const date = day - monthStart + 1;
    const monthLength = monthEnd - monthStart;
    const yearDay = day - jan1 + 1;
    if (r.byWeekNo) {
      let wy = year;
      if (day >= weekOne(year + 1)) wy = year + 1;
      else if (day < weekOne(year)) wy = year - 1;
      const w1 = weekOne(wy);
      if (!matchesSigned(r.byWeekNo, Math.floor((day - w1) / 7) + 1, (weekOne(wy + 1) - w1) / 7)) return false;
    }
    if (r.byYearDay && !matchesSigned(r.byYearDay, yearDay, yearLength)) return false;
    if (monthDays && !matchesSigned(monthDays, date, monthLength)) return false;
    if (byDay) {
      const wd = weekday(day);
      const [index, length] = nthInYear ? [yearDay, yearLength] : [date, monthLength];
      const nth = Math.floor((index - 1) / 7) + 1;
      const nthFromEnd = -(Math.floor((length - index) / 7) + 1);
      if (!byDay.some((e) => e.wd === wd && (e.nth === undefined || e.nth === nth || e.nth === nthFromEnd))) return false;
    }
    return true;
  };

  return {
    wkst,
    matchesDay,
    hours: sortedUnique(r.byHour ?? [s.hour]),
    minutes: sortedUnique(r.byMinute ?? [s.minute]),
    hourOk: (h: number) => !r.byHour || r.byHour.includes(h),
    minuteOk: (m: number) => !r.byMinute || r.byMinute.includes(m),
  };
}

/**
 * `period(k)`: the first wall time of period k and its candidate occurrences, sorted. `firstReaching(t)`:
 * a period index no later than the first period with a candidate at or after `t`.
 */
function periods(rule: Rule, start: WallTime) {
  const p = plan(rule, start);
  const s = wallFields(start);
  const d0 = Math.floor(start / DAY);
  const sub = mod(start, MINUTE);
  const n = rule.interval;
  /** Candidates on days [a, b). */
  const candidates = (a: number, b: number, hours: readonly number[], minutes: readonly number[]) => {
    const out: number[] = [];
    for (let day = a; day < b; day++) {
      if (!p.matchesDay(day)) continue;
      for (const h of hours) for (const m of minutes) out.push(day * DAY + h * HOUR + m * MINUTE + sub);
    }
    return out;
  };
  const subDaily = (unit: number, k: number): [number, number[]] => {
    const t = (Math.floor(start / unit) + n * k) * unit;
    const day = Math.floor(t / DAY);
    const h = mod(Math.floor(t / HOUR), 24);
    const minutes = unit === MINUTE ? [mod(Math.floor(t / MINUTE), 60)].filter(p.minuteOk) : p.minutes;
    return [t, p.hourOk(h) ? candidates(day, day + 1, [h], minutes) : []];
  };

  /** Index of the FREQ unit (year, month, week, day, hour, minute) that holds wall time `t`. */
  const unit = (t: number): number => {
    const f = wallFields(t as WallTime);
    switch (rule.freq) {
      case 'YEARLY': return f.year;
      case 'MONTHLY': return f.year * 12 + f.month - 1;
      case 'WEEKLY': {
        const day = Math.floor(t / DAY);
        return Math.floor((day - mod(weekday(day) - p.wkst, 7)) / 7);
      }
      case 'DAILY': return Math.floor(t / DAY);
      case 'HOURLY': return Math.floor(t / HOUR);
      case 'MINUTELY': return Math.floor(t / MINUTE);
    }
  };
  const u0 = unit(start);
  // A BYWEEKNO year runs up to three days into the next calendar year, so it needs one period of slack.
  const slack = rule.freq === 'YEARLY' && rule.byWeekNo ? 1 : 0;
  const firstReaching = (t: number) => Math.max(0, Math.ceil((unit(t) - slack - u0) / n));

  const period = (k: number): [number, number[]] => {
    switch (rule.freq) {
      case 'YEARLY': {
        const y = s.year + n * k;
        const [a, b] = rule.byWeekNo ? [weekOneStart(y, p.wkst), weekOneStart(y + 1, p.wkst)] : [dayNumber(y, 1, 1), dayNumber(y + 1, 1, 1)];
        return [a * DAY, candidates(a, b, p.hours, p.minutes)];
      }
      case 'MONTHLY': {
        const m = s.year * 12 + s.month - 1 + n * k;
        const first = dayNumber(Math.floor(m / 12), mod(m, 12) + 1, 1);
        return [first * DAY, candidates(first, dayNumber(Math.floor(m / 12), mod(m, 12) + 2, 1), p.hours, p.minutes)];
      }
      case 'WEEKLY': {
        const first = d0 - mod(weekday(d0) - p.wkst, 7) + 7 * n * k;
        return [first * DAY, candidates(first, first + 7, p.hours, p.minutes)];
      }
      case 'DAILY': {
        const day = d0 + n * k;
        return [day * DAY, candidates(day, day + 1, p.hours, p.minutes)];
      }
      case 'HOURLY':
        return subDaily(HOUR, k);
      case 'MINUTELY':
        return subDaily(MINUTE, k);
    }
  };
  return { period, firstReaching };
}

function bySetPos(cands: number[], positions: readonly number[] | undefined): number[] {
  if (!positions) return cands;
  const picked = positions.map((p) => cands[p > 0 ? p - 1 : cands.length + p]).filter((t) => t !== undefined);
  return sortedUnique(picked);
}

/** `ok` tests a wall time against UNTIL; no occurrence after `last` can pass. */
function untilTest(until: Until | undefined, zone: string | undefined): { ok: (w: number) => boolean; last: number } {
  if (!until) return { ok: () => true, last: Infinity };
  if (until.kind === 'date') return { ok: (w) => w < until.at + DAY, last: until.at + DAY };
  if (until.kind === 'local') return { ok: (w) => w <= until.at, last: until.at };
  if (zone === undefined) throw new RangeError('a UTC UNTIL needs a zone to compare wall times with');
  const wall = toWall(until.at, zone);
  // Near the bound a DST shift can reorder wall and UTC time, so compare exactly there.
  return { ok: (w) => (Math.abs(w - wall) > DAY ? w < wall : toInstant(w as WallTime, zone) <= until.at), last: wall + DAY };
}

/**
 * DTSTART first, then the rule's instances after it in order, up to COUNT, UNTIL, or `to`. Without COUNT
 * the walk starts at the first period that reaches `from`, so its cost follows the window. With COUNT an
 * instance's index decides whether it exists, so the walk starts at DTSTART and COUNT bounds it.
 */
function* ruleInstances(start: WallTime, rule: Rule | undefined, from: number, to: number, zone: string | undefined): Generator<number> {
  yield start;
  if (!rule) return;
  const end = rule.end;
  const max = end && 'count' in end ? end.count : Infinity;
  const until = untilTest(end && 'until' in end ? end.until : undefined, zone);
  const { period, firstReaching } = periods(rule, start);
  let count = 1;
  for (let k = max === Infinity ? firstReaching(from) : 0; count < max; k++) {
    const [first, cands] = period(k);
    if (first >= to || first > until.last) return;
    for (const w of bySetPos(cands, rule.bySetPos)) {
      if (w <= start || !until.ok(w)) continue;
      yield w;
      if (++count >= max) return;
    }
  }
}

/**
 * Occurrences of a recurrence set inside [range.from, range.to), ascending and lazily. DTSTART always
 * counts as the first instance (RFC 5545 section 3.8.5.3: "DTSTART ... always counts as the first
 * occurrence"); COUNT counts RRULE instances before EXDATE removes any. The walk stops at `range.to`,
 * so a rule without COUNT or UNTIL still terminates. `zone` is needed only for a UTC UNTIL.
 */
export function* occurrences(recurrence: Recurrence, range: WallRange, zone?: string): Generator<WallTime> {
  const excluded = new Set<number>(recurrence.exdate);
  const extra = sortedUnique(recurrence.rdate ?? []);
  const rule = ruleInstances(recurrence.start, recurrence.rule, range.from, range.to, zone);
  let next = rule.next();
  let i = 0;
  let last = -Infinity;
  for (;;) {
    const r = next.done ? Infinity : next.value;
    const w = Math.min(r, extra[i] ?? Infinity);
    if (w >= range.to) return;
    if (w === r) next = rule.next();
    else i++;
    if (w === last || w < range.from || excluded.has(w)) continue;
    last = w;
    yield w as WallTime;
  }
}
