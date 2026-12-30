import { wallFields, wallTime, type Instant, type WallTime } from './time.ts';

export type Weekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU';
export const WEEKDAYS: readonly Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** A BYDAY entry; `nth` (1..53 or -53..-1) picks the nth such weekday of the month or year. */
export interface NthWeekday {
  readonly day: Weekday;
  readonly nth?: number;
}

/** UNTIL, inclusive. `date` covers the whole local day; `utc` needs a zone at expansion. */
export type Until =
  | { readonly kind: 'date'; readonly at: WallTime }
  | { readonly kind: 'local'; readonly at: WallTime }
  | { readonly kind: 'utc'; readonly at: Instant };

export type End = { readonly count: number } | { readonly until: Until };

interface RuleBase {
  readonly interval: number;
  readonly end?: End;
  readonly byMonth?: readonly number[];
  readonly byHour?: readonly number[];
  readonly byMinute?: readonly number[];
  readonly bySetPos?: readonly number[];
  readonly wkst: Weekday;
}

/** BYDAY ordinals are relative to the year, or to the month when BYMONTH is set. They are not allowed with BYWEEKNO. */
export interface YearlyRule extends RuleBase {
  readonly freq: 'YEARLY';
  readonly byWeekNo?: readonly number[];
  readonly byYearDay?: readonly number[];
  readonly byMonthDay?: readonly number[];
  readonly byDay?: readonly NthWeekday[];
}
export interface MonthlyRule extends RuleBase {
  readonly freq: 'MONTHLY';
  readonly byMonthDay?: readonly number[];
  readonly byDay?: readonly NthWeekday[];
}
export interface WeeklyRule extends RuleBase {
  readonly freq: 'WEEKLY';
  readonly byDay?: readonly Weekday[];
}
export interface DailyRule extends RuleBase {
  readonly freq: 'DAILY';
  readonly byMonthDay?: readonly number[];
  readonly byDay?: readonly Weekday[];
}
export interface SubDailyRule extends RuleBase {
  readonly freq: 'HOURLY' | 'MINUTELY';
  readonly byYearDay?: readonly number[];
  readonly byMonthDay?: readonly number[];
  readonly byDay?: readonly Weekday[];
}

/** An RFC 5545 RRULE. Combinations the RFC marks N/A for a FREQ have no field on that variant. */
export type Rule = YearlyRule | MonthlyRule | WeeklyRule | DailyRule | SubDailyRule;
export type Frequency = Rule['freq'];

/** Every BYxxx field of any variant, for code that reads a rule without branching on FREQ. */
export interface RuleFields extends RuleBase {
  readonly freq: Frequency;
  readonly byWeekNo?: readonly number[];
  readonly byYearDay?: readonly number[];
  readonly byMonthDay?: readonly number[];
  readonly byDay?: readonly (Weekday | NthWeekday)[];
}

export class RRuleError extends Error {
  override name = 'RRuleError';
}

const FREQS: readonly Frequency[] = ['YEARLY', 'MONTHLY', 'WEEKLY', 'DAILY', 'HOURLY', 'MINUTELY'];

const LISTS = [
  ['BYMONTH', 'byMonth', 1, 12, false],
  ['BYWEEKNO', 'byWeekNo', 1, 53, true],
  ['BYYEARDAY', 'byYearDay', 1, 366, true],
  ['BYMONTHDAY', 'byMonthDay', 1, 31, true],
  ['BYHOUR', 'byHour', 0, 23, false],
  ['BYMINUTE', 'byMinute', 0, 59, false],
  ['BYSETPOS', 'bySetPos', 1, 366, true],
] as const;

/** Which FREQ values each BYxxx part is allowed with (RFC 5545 section 3.3.10 table; N/A cells are absent). */
const ALLOWED: Readonly<Record<string, readonly Frequency[]>> = {
  BYWEEKNO: ['YEARLY'],
  BYYEARDAY: ['YEARLY', 'HOURLY', 'MINUTELY'],
  BYMONTHDAY: ['YEARLY', 'MONTHLY', 'DAILY', 'HOURLY', 'MINUTELY'],
};

const fail = (message: string): never => {
  throw new RRuleError(message);
};

function integer(text: string, part: string, min: number, max: number, signed: boolean): number {
  if (!(signed ? /^[+-]?\d+$/ : /^\d+$/).test(text)) fail(`${part}: not an integer: ${text}`);
  const n = Number(text);
  if (Math.abs(n) < min || Math.abs(n) > max || (!signed && n < 0)) fail(`${part}: ${text} out of range`);
  return n;
}

function parseUntil(text: string): Until {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(text) ?? fail(`UNTIL: not a DATE or DATE-TIME: ${text}`);
  const [, y, mo, d, h, mi, s, z] = m;
  let at: WallTime;
  try {
    at = wallTime(Number(y), Number(mo), Number(d), Number(h ?? 0), Number(mi ?? 0), Number(s ?? 0));
  } catch {
    return fail(`UNTIL: not a calendar date: ${text}`);
  }
  if (h === undefined) return { kind: 'date', at };
  return z ? { kind: 'utc', at: at as number as Instant } : { kind: 'local', at };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** 9999-12-31T23:59:59, the last value UNTIL's 4-digit year holds. */
const LAST_UNTIL = Date.UTC(9999, 11, 31, 23, 59, 59);

// An UNTIL past year 9999 (a series moved or ended late in 9999 can reach one) is clamped to the last value of its form,
// which drops no instance a reader could see: the suite reads no time past 9999.
function formatUntil(u: Until): string {
  const f = wallFields(Math.min(u.at, LAST_UNTIL) as WallTime);
  const date = `${pad(f.year, 4)}${pad(f.month)}${pad(f.day)}`;
  return u.kind === 'date' ? date : `${date}T${pad(f.hour)}${pad(f.minute)}${pad(f.second)}${u.kind === 'utc' ? 'Z' : ''}`;
}

/**
 * Parses an RRULE value (an optional `RRULE:` prefix is accepted). Throws RRuleError for syntax errors,
 * repeated parts, COUNT with UNTIL, BYxxx parts the RFC marks N/A for the FREQ, BYDAY ordinals outside
 * MONTHLY and YEARLY (or with BYWEEKNO), BYSETPOS without another BYxxx part, and unsupported parts
 * (SECONDLY, BYSECOND).
 */
export function parseRule(text: string): Rule {
  const parts = new Map<string, string>();
  for (const part of text.trim().replace(/^RRULE:/i, '').split(';')) {
    const m = /^([A-Za-z][A-Za-z0-9-]*)=(.+)$/.exec(part) ?? fail(`malformed part: ${part}`);
    const name = m[1]!.toUpperCase();
    // RFC 5545 Appendix A.3 item 5 removed the x-name rule parts RFC 2445 allowed.
    if (name.startsWith('X-')) fail(`${name}: x-name parts are not allowed in RRULE (RFC 5545 A.3)`);
    if (parts.has(name)) fail(`${name} appears more than once`);
    parts.set(name, m[2]!.toUpperCase());
  }
  const take = (name: string) => {
    const v = parts.get(name);
    parts.delete(name);
    return v;
  };

  const freq = take('FREQ') ?? fail('FREQ is required');
  if (!FREQS.includes(freq as Frequency)) fail(`unsupported FREQ: ${freq}`);
  const out: Record<string, unknown> = { freq, interval: integer(take('INTERVAL') ?? '1', 'INTERVAL', 1, Infinity, false) };

  const count = take('COUNT');
  const until = take('UNTIL');
  if (count !== undefined && until !== undefined) fail('COUNT and UNTIL are mutually exclusive');
  if (count !== undefined) out.end = { count: integer(count, 'COUNT', 1, Infinity, false) };
  if (until !== undefined) out.end = { until: parseUntil(until) };

  for (const [part, key, min, max, signed] of LISTS) {
    const v = take(part);
    if (v === undefined) continue;
    if (ALLOWED[part] && !ALLOWED[part].includes(freq as Frequency)) fail(`${part} is not allowed with FREQ=${freq}`);
    out[key] = v.split(',').map((x) => integer(x, part, min, max, signed));
  }

  const byDay = take('BYDAY');
  if (byDay !== undefined) {
    const entries = byDay.split(',').map((x): NthWeekday => {
      const m = /^([+-]?\d{1,2})?(MO|TU|WE|TH|FR|SA|SU)$/.exec(x) ?? fail(`BYDAY: not a weekday: ${x}`);
      return m[1] === undefined ? { day: m[2] as Weekday } : { day: m[2] as Weekday, nth: integer(m[1], 'BYDAY', 1, 53, true) };
    });
    const ordinals = entries.some((e) => e.nth !== undefined);
    if (freq === 'YEARLY' || freq === 'MONTHLY') {
      if (ordinals && out.byWeekNo) fail('BYDAY ordinals are not allowed with BYWEEKNO');
      out.byDay = entries;
    } else {
      if (ordinals) fail(`BYDAY ordinals are not allowed with FREQ=${freq}`);
      out.byDay = entries.map((e) => e.day);
    }
  }

  const wkst = take('WKST') ?? 'MO';
  if (!WEEKDAYS.includes(wkst as Weekday)) fail(`WKST: not a weekday: ${wkst}`);
  out.wkst = wkst;

  if (parts.size) fail(`unsupported part: ${[...parts.keys()].join(', ')}`);
  if (out.bySetPos && !['byMonth', 'byWeekNo', 'byYearDay', 'byMonthDay', 'byDay', 'byHour', 'byMinute'].some((k) => k in out)) {
    fail('BYSETPOS needs another BYxxx part');
  }
  return out as unknown as Rule;
}

/** Canonical RRULE value: fixed part order, INTERVAL=1 and WKST=MO omitted, list order kept. */
export function serializeRule(rule: Rule): string {
  const r: RuleFields = rule;
  const out = [`FREQ=${r.freq}`];
  if (r.interval !== 1) out.push(`INTERVAL=${r.interval}`);
  if (r.end) out.push('count' in r.end ? `COUNT=${r.end.count}` : `UNTIL=${formatUntil(r.end.until)}`);
  const list = (part: string, v: readonly (number | string)[] | undefined) => v && out.push(`${part}=${v.join(',')}`);
  list('BYMONTH', r.byMonth);
  list('BYWEEKNO', r.byWeekNo);
  list('BYYEARDAY', r.byYearDay);
  list('BYMONTHDAY', r.byMonthDay);
  list('BYDAY', r.byDay?.map((e) => (typeof e === 'string' ? e : `${e.nth ?? ''}${e.day}`)));
  list('BYHOUR', r.byHour);
  list('BYMINUTE', r.byMinute);
  list('BYSETPOS', r.bySetPos);
  if (r.wkst !== 'MO') out.push(`WKST=${r.wkst}`);
  return out.join(';');
}
