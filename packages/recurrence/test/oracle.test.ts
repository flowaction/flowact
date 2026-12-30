import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import { occurrences, parseRule, serializeRule, toInstant, type Rule, type WallTime, type Weekday } from '@flowact/recurrence';
import { fmt, local, prng } from './helpers.ts';

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const WD: readonly Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const FREQS = ['YEARLY', 'MONTHLY', 'WEEKLY', 'DAILY', 'HOURLY', 'MINUTELY'] as const;
const SPAN = { YEARLY: 1500, MONTHLY: 400, WEEKLY: 120, DAILY: 60, HOURLY: 6, MINUTELY: 2 };
const RULES = 3000;
const WINDOW_DAYS = { YEARLY: 400, MONTHLY: 90, WEEKLY: 45, DAILY: 20, HOURLY: 3, MINUTELY: 3 };

interface Fields {
  freq: (typeof FREQS)[number];
  interval: number;
  end?: { count: number } | { until: { kind: string; at: number } };
  byMonth?: number[];
  byWeekNo?: number[];
  byYearDay?: number[];
  byMonthDay?: number[];
  byDay?: (Weekday | { day: Weekday; nth?: number })[];
  byHour?: number[];
  byMinute?: number[];
  bySetPos?: number[];
  wkst: Weekday;
}

const ymd = (day: number) => {
  const d = new Date(day * DAY);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), wd: (d.getUTCDay() + 6) % 7 };
};
const dayOf = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / DAY;
const signed = (vs: readonly number[], i: number, len: number) => vs.some((v) => (v > 0 ? v === i : len + 1 + v === i));

/** First day of week 1 of year y: the earliest week starting on wkst with at least four days in y. */
function week1(y: number, wkst: number): number {
  for (let s = dayOf(y, 1, 1) - 6; ; s++) {
    if (ymd(s).wd !== wkst) continue;
    let inYear = 0;
    for (let i = 0; i < 7; i++) if (ymd(s + i).y === y) inYear++;
    if (inYear >= 4) return s;
  }
}

/**
 * Brute force: walk every day (every hour and minute for sub-daily rules) around the window, keep the
 * candidates that pass the BYxxx filters and sit in a period whose index is a multiple of INTERVAL, then
 * apply BYSETPOS per period, prepend DTSTART, and cut by COUNT and UNTIL.
 */
function oracle(f: Fields, start: number, from: number, to: number, rdate: number[], exdate: number[]): number[] {
  const s = ymd(Math.floor(start / DAY));
  const sh = new Date(start).getUTCHours();
  const smin = new Date(start).getUTCMinutes();
  const sub = start % MIN;
  const wkst = WD.indexOf(f.wkst);
  const coarse = f.freq !== 'HOURLY' && f.freq !== 'MINUTELY';
  let { byMonth, byMonthDay, byDay } = f;
  if (!f.byWeekNo && !f.byYearDay && !byMonthDay && !byDay) {
    if (f.freq === 'YEARLY' || f.freq === 'MONTHLY') byMonthDay = [s.d];
    if (f.freq === 'YEARLY' && !byMonth) byMonth = [s.m];
    if (f.freq === 'WEEKLY') byDay = [WD[s.wd]!];
  }
  const w1 = new Map<number, number>();
  const weekOne = (y: number) => w1.get(y) ?? (w1.set(y, week1(y, wkst)), w1.get(y)!);
  const weekYear = (day: number) => {
    const y = ymd(day).y;
    return day >= weekOne(y + 1) ? y + 1 : day < weekOne(y) ? y - 1 : y;
  };

  const dayOk = (day: number) => {
    const c = ymd(day);
    if (byMonth && !byMonth.includes(c.m)) return false;
    const yday = day - dayOf(c.y, 1, 1) + 1;
    const ylen = dayOf(c.y + 1, 1, 1) - dayOf(c.y, 1, 1);
    const mlen = dayOf(c.y, c.m + 1, 1) - dayOf(c.y, c.m, 1);
    if (f.byWeekNo) {
      const wy = weekYear(day);
      if (!signed(f.byWeekNo, Math.floor((day - weekOne(wy)) / 7) + 1, (weekOne(wy + 1) - weekOne(wy)) / 7)) return false;
    }
    if (f.byYearDay && !signed(f.byYearDay, yday, ylen)) return false;
    if (byMonthDay && !signed(byMonthDay, c.d, mlen)) return false;
    if (byDay) {
      const inYear = f.freq === 'YEARLY' && !f.byMonth;
      const [i, len] = inYear ? [yday, ylen] : [c.d, mlen];
      const ok = byDay.some((e) => {
        const { day: name, nth } = typeof e === 'string' ? { day: e, nth: undefined } : e;
        if (WD.indexOf(name) !== c.wd) return false;
        return nth === undefined || nth === Math.ceil(i / 7) || nth === -Math.ceil((len - i + 1) / 7);
      });
      if (!ok) return false;
    }
    return true;
  };
  const key = (t: number) => {
    const day = Math.floor(t / DAY);
    const c = ymd(day);
    switch (f.freq) {
      case 'YEARLY': return f.byWeekNo ? weekYear(day) : c.y;
      case 'MONTHLY': return c.y * 12 + c.m;
      case 'WEEKLY': return Math.floor((day - ((c.wd - wkst + 7) % 7)) / 7);
      case 'DAILY': return day;
      case 'HOURLY': return Math.floor(t / HOUR);
      case 'MINUTELY': return Math.floor(t / MIN);
    }
  };
  const margin = { YEARLY: 372, MONTHLY: 32, WEEKLY: 7, DAILY: 1, HOURLY: 1, MINUTELY: 1 }[f.freq];
  const k0 = key(start);
  const groups = new Map<number, number[]>();
  for (let day = Math.floor(start / DAY) - margin; day <= Math.floor(to / DAY) + margin; day++) {
    if (!dayOk(day)) continue;
    for (let h = 0; h < 24; h++) {
      if (f.byHour ? !f.byHour.includes(h) : coarse && h !== sh) continue;
      const minutes = f.freq === 'MINUTELY' ? Array.from({ length: 60 }, (_, i) => i) : (f.byMinute ?? [smin]);
      for (const mi of [...new Set(minutes)].sort((a, b) => a - b)) {
        if (f.byMinute && !f.byMinute.includes(mi)) continue;
        const t = day * DAY + h * HOUR + mi * MIN + sub;
        const k = key(t) - k0;
        if (k < 0 || k % f.interval) continue;
        const g = groups.get(k) ?? [];
        g.push(t);
        groups.set(k, g);
      }
    }
  }
  const instances = [...groups.values()].flatMap((g) => {
    if (!f.bySetPos) return g;
    return [...new Set(f.bySetPos.map((p) => g.at(p > 0 ? p - 1 : p)).filter((t) => t !== undefined))].sort((a, b) => a - b);
  });
  let set = [start, ...instances.filter((t) => t > start)];
  if (f.end && 'count' in f.end) set = set.slice(0, f.end.count);
  if (f.end && 'until' in f.end) {
    const u = f.end.until;
    set = set.filter((t, i) => i === 0 || (u.kind === 'date' ? t < u.at + DAY : t <= u.at));
  }
  const ex = new Set(exdate);
  return [...new Set([...set, ...rdate])].sort((a, b) => a - b).filter((t) => t >= from && t < to && !ex.has(t));
}

function randomRule(rand: () => number, start: number): Fields {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const some = (n: () => number) => [...new Set(Array.from({ length: int(1, 3) }, n))];
  const sgn = (max: number) => () => (rand() < 0.5 ? -1 : 1) * int(1, max);
  const freq = pick(FREQS);
  const spanDays = SPAN[freq];
  const f: Fields = {
    freq,
    interval: pick(freq === 'MINUTELY' ? [1, 7, 15, 45] : freq === 'HOURLY' ? [1, 2, 5] : [1, 1, 2, 3]),
    wkst: rand() < 0.3 ? pick(WD) : 'MO',
  };
  if (freq === 'YEARLY' && rand() < 0.35) f.byWeekNo = some(sgn(53));
  if ((freq === 'YEARLY' || freq === 'HOURLY' || freq === 'MINUTELY') && rand() < 0.3) f.byYearDay = some(sgn(366));
  if (rand() < (f.byWeekNo || f.byYearDay ? 0.1 : 0.3)) f.byMonth = some(() => int(1, 12));
  if (freq !== 'WEEKLY' && rand() < (f.byWeekNo || f.byYearDay ? 0.1 : 0.3)) f.byMonthDay = some(sgn(31));
  if (rand() < 0.4) {
    const ordinals = (freq === 'YEARLY' || freq === 'MONTHLY') && !f.byWeekNo && rand() < 0.5;
    const days = [...new Set(Array.from({ length: int(1, 4) }, () => pick(WD)))];
    f.byDay = freq === 'YEARLY' || freq === 'MONTHLY'
      ? days.map((day) => (ordinals && rand() < 0.7 ? { day, nth: sgn(freq === 'YEARLY' && !f.byMonth ? 53 : 5)() } : { day }))
      : days;
  }
  if (rand() < 0.25) f.byHour = some(() => int(0, 23));
  if (rand() < 0.25) f.byMinute = some(() => int(0, 59));
  if (Object.keys(f).some((k) => k.startsWith('by')) && rand() < 0.3) f.bySetPos = some(sgn(rand() < 0.8 ? 4 : 40));
  const e = rand();
  if (e < 0.3) f.end = { count: int(1, 40) };
  else if (e < 0.6) {
    const at = start + Math.floor(rand() * spanDays) * DAY + (rand() < 0.5 ? 0 : int(0, 1439) * MIN);
    f.end = { until: rand() < 0.3 ? { kind: 'date', at: at - (at % DAY) } : { kind: 'local', at } };
  }
  return f;
}

test(`brute-force oracle agrees with the expander on ${RULES} seeded random rules`, (t) => {
  const rand = prng(5545);
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  let compared = 0;
  const live = new Map<string, number>();
  for (let i = 0; i < RULES; i++) {
    const start = local('19950101') + int(0, 365 * 35) * DAY + int(0, 23) * HOUR + [0, 15, 30, 45][int(0, 3)]! * MIN + (rand() < 0.1 ? int(1, 59) * 1000 : 0);
    const f = randomRule(rand, start);
    const span = SPAN[f.freq];
    const rule = parseRule(serializeRule(f as Rule));
    const from = start + (rand() < 0.5 ? 0 : int(-1, span) * DAY);
    const to = from + int(1, span) * DAY;
    const rdate = Array.from({ length: int(0, 2) }, () => start + int(0, span) * DAY);
    const exdate = rand() < 0.5 ? [start] : [];
    const expected = oracle(f, start, from, to, rdate, exdate);
    const got = [...occurrences({ start: start as WallTime, rule, rdate: rdate as WallTime[], exdate: exdate as WallTime[] }, { from: from as WallTime, to: to as WallTime })];
    if (got.length !== expected.length || got.some((x, j) => x !== expected[j])) {
      assert.deepEqual(got.map(fmt), expected.map(fmt), `rule ${i}: ${serializeRule(rule)} from DTSTART ${fmt(start)} in [${fmt(from)}, ${fmt(to)})`);
    }
    compared += expected.length;
    if (expected.some((w) => w !== start && !rdate.includes(w))) {
      const ordinal = f.byDay?.some((e) => typeof e !== 'string' && e.nth !== undefined);
      for (const k of [f.freq, ...Object.keys(f).filter((k) => k.startsWith('by') || k === 'end'), ...(ordinal ? ['ordinal'] : [])]) live.set(k, (live.get(k) ?? 0) + 1);
    }
  }
  t.diagnostic(`${RULES} rules, ${compared} occurrences compared`);
  t.diagnostic(`rules with rule-generated occurrences in the window, by part: ${[...live].map(([k, n]) => `${k} ${n}`).join(', ')}`);
});

test('a short window decades after DTSTART expands like a full walk from DTSTART', (t) => {
  const rand = prng(1970);
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const zone = 'America/New_York';
  const live = new Map<string, number>();
  const rules = 600;
  for (let i = 0; i < rules; i++) {
    const f = randomRule(rand, 0);
    delete f.end;
    // BYWEEKNO weeks near the year boundary, in a window across it: week 1 can start in late December.
    if (f.byWeekNo) f.byWeekNo = [...new Set(Array.from({ length: int(1, 3) }, () => [1, 2, -1, -2, 52, 53][int(0, 5)]!))];
    const jan1 = local(`${int(2020, 2030)}0101`);
    const from = (f.byWeekNo || rand() < 0.3 ? jan1 + int(-10, 10) * DAY : jan1 + int(0, 364) * DAY) + int(0, 1439) * MIN;
    const gapDays = f.freq === 'MINUTELY' ? int(3, 30) : f.freq === 'HOURLY' ? int(60, 730) : int(15 * 365, 40 * 365);
    const start = from - gapDays * DAY - int(0, 1439) * MIN + (rand() < 0.1 ? int(1, 59) * 1000 : 0);
    const to = from + int(60, WINDOW_DAYS[f.freq] * 1440) * MIN;

    // A window that begins at DTSTART makes the expander walk every period: the path the brute-force oracle checks.
    const walk = (rule: Rule, rdate: number[] = [], exdate: number[] = []) =>
      [...occurrences({ start: start as WallTime, rule, rdate: rdate as WallTime[], exdate: exdate as WallTime[] }, { from: start as WallTime, to: to as WallTime }, zone)];
    const unbounded = walk(parseRule(serializeRule(f as Rule)));
    const firstInWindow = unbounded.findIndex((w) => w >= from);
    const e = rand();
    if (e < 0.35) f.end = { count: Math.max(1, (firstInWindow < 0 ? unbounded.length : firstInWindow) + int(-3, 6)) };
    else if (e < 0.7) {
      const at = from + Math.floor(rand() * (to - from + 2 * DAY)) - DAY;
      const kind = (['date', 'local', 'utc'] as const)[int(0, 2)]!;
      f.end = { until: { kind, at: kind === 'date' ? at - (at % DAY) : kind === 'utc' ? toInstant(at as WallTime, zone) : at } };
    }
    const rule = parseRule(serializeRule(f as Rule));
    const rdate = rand() < 0.3 ? [from + int(0, Math.floor((to - from) / MIN)) * MIN] : [];
    const exdate = rand() < 0.3 && firstInWindow >= 0 ? [unbounded[firstInWindow]!] : [];

    const expected = walk(rule, rdate, exdate).filter((w) => w >= from);
    const got = [...occurrences({ start: start as WallTime, rule, rdate: rdate as WallTime[], exdate: exdate as WallTime[] }, { from: from as WallTime, to: to as WallTime }, zone)];
    if (got.length !== expected.length || got.some((x, j) => x !== expected[j])) {
      assert.deepEqual(got.map(fmt), expected.map(fmt), `rule ${i}: ${serializeRule(rule)} from DTSTART ${fmt(start)} in [${fmt(from)}, ${fmt(to)})`);
    }
    if (expected.some((w) => !rdate.includes(w))) {
      const parts = [f.freq, ...Object.keys(f).filter((k) => k.startsWith('by')), ...(f.interval > 1 ? ['interval'] : [])];
      if (f.end) parts.push('count' in f.end ? 'count' : `until-${f.end.until.kind}`);
      for (const k of parts) live.set(k, (live.get(k) ?? 0) + 1);
    }
  }
  t.diagnostic(`rules with rule-generated occurrences in the window, by part: ${[...live].map(([k, n]) => `${k} ${n}`).join(', ')}`);
  for (const k of [...FREQS, 'byWeekNo', 'bySetPos', 'interval', 'count', 'until-date', 'until-local', 'until-utc']) {
    assert.ok((live.get(k) ?? 0) >= 3, `${k}: only ${live.get(k) ?? 0} rules produced occurrences in the window`);
  }
});

test('the last BYWEEKNO week of 2020 runs into January 2021 and is found from a January window', () => {
  const rule = parseRule('FREQ=YEARLY;BYWEEKNO=-1');
  const got = [...occurrences({ start: local('19900101T090000'), rule }, { from: local('20210101'), to: local('20210105') })];
  assert.deepEqual(got.map(fmt), ['2021-01-01 09:00', '2021-01-02 09:00', '2021-01-03 09:00']);
});

test('parse(serialize(rule)) returns the same rule for seeded random rules', () => {
  const rand = prng(3);
  for (let i = 0; i < 2000; i++) {
    const start = local('20200101');
    const f = randomRule(rand, start);
    const text = serializeRule(f as Rule);
    assert.deepEqual(parseRule(text), f, text);
    assert.equal(serializeRule(parseRule(text)), text);
  }
});

test('an unbounded daily rule over one year expands in well under 10 ms', (t) => {
  const rule = parseRule('FREQ=DAILY');
  const run = () => [...occurrences({ start: local('20260101T090000'), rule }, { from: local('20260101'), to: local('20270101') })].length;
  for (let i = 0; i < 5; i++) run();
  const times: number[] = [];
  for (let i = 0; i < 21; i++) {
    const t0 = performance.now();
    assert.equal(run(), 365);
    times.push(performance.now() - t0);
  }
  const median = times.sort((a, b) => a - b)[10]!;
  t.diagnostic(`median ${median.toFixed(3)} ms over 21 runs`);
  timing.ok(median < 10, `median ${median} ms`);
});

test('an unbounded rule whose filters never match still terminates at the window end', () => {
  const rule = parseRule('FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30');
  assert.deepEqual([...occurrences({ start: local('20260101'), rule }, { from: local('20260102'), to: local('22000101') })], []);
});
