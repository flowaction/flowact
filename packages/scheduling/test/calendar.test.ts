import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import {
  asMinute,
  CalendarError,
  fromWorkMinutes,
  mergeCalendars,
  minuteFromCivil,
  toWorkMinutes,
  WorkCalendar,
  type CalendarSpec,
  type DayHours,
  type Minute,
} from '@flowact/scheduling';
import { int, rng } from './rng.ts';

const DAY = 1440;
const at = (year: number, month: number, day: number, hour = 0, minute = 0) => minuteFromCivil({ year, month, day, hour, minute });
const epochDay = (year: number, month: number, day: number) => at(year, month, day) / DAY;
const isCode = (code: string) => (e: unknown) => e instanceof CalendarError && e.code === code;

// Office working time: Monday to Friday, 8:00-12:00 and 13:00-17:00.
const officeHours: DayHours = [[480, 720], [780, 1020]];
const office = new WorkCalendar({ week: [[], officeHours, officeHours, officeHours, officeHours, officeHours, []] });

test('default office calendar: snapping and adding across a weekend', () => {
  const fri16 = at(2026, 11, 6, 16);
  assert.equal(office.add(fri16, 120), at(2026, 11, 9, 9));
  assert.equal(office.add(at(2026, 11, 9, 9), -120), fri16);
  assert.equal(office.add(at(2026, 11, 9, 8), -60), fri16, 'backward from a start lands on a start');
  assert.equal(office.next(at(2026, 11, 7, 10)), at(2026, 11, 9, 8));
  assert.equal(office.previous(at(2026, 11, 9, 8)), at(2026, 11, 6, 17), 'previous snaps to the end of the last working stretch');
  assert.equal(office.next(at(2026, 11, 9, 12, 30)), at(2026, 11, 9, 13));
  assert.equal(office.previous(at(2026, 11, 9, 12, 30)), at(2026, 11, 9, 12));
  assert.equal(office.workBetween(at(2026, 11, 2), at(2026, 11, 9)), 5 * 480);
  assert.equal(office.workBetween(at(2026, 11, 9), at(2026, 11, 2)), -5 * 480);
  assert.equal(office.add(at(2026, 11, 2, 8), toWorkMinutes(1.5, 'day')), at(2026, 11, 3, 12));
  assert.equal(office.isWorking(at(2026, 11, 9, 11, 59)), true);
  assert.equal(office.isWorking(at(2026, 11, 9, 12)), false);
  assert.deepEqual(office.workingIntervals(at(2026, 11, 6, 10), at(2026, 11, 9, 9)), [
    [at(2026, 11, 6, 10), at(2026, 11, 6, 12)],
    [at(2026, 11, 6, 13), at(2026, 11, 6, 17)],
    [at(2026, 11, 9, 8), at(2026, 11, 9, 9)],
  ]);
});

test('exceptions replace the weekly pattern for one date; an empty list is a day off', () => {
  const holiday = epochDay(2026, 12, 25);
  const saturdayShift = epochDay(2026, 12, 26);
  const cal = new WorkCalendar({ week: office.week, exceptions: [[holiday, []], [saturdayShift, [[600, 660]]]] });
  assert.equal(cal.add(at(2026, 12, 24, 16), 120), at(2026, 12, 26, 11));
  assert.equal(cal.workBetween(at(2026, 12, 21), at(2026, 12, 28)), 4 * 480 + 60);
  assert.deepEqual(cal.exceptionDays, [holiday, saturdayShift]);
});

test('a ranged week replaces weekday hours inside its range only; an exception still wins; workBetween across the boundary', () => {
  // Monday 2026-12-07 to Monday 2026-12-21, half open: a summer-hours style week of 9:00-15:00, Saturday 10:00-12:00.
  const short: DayHours = [[540, 900]];
  const from = epochDay(2026, 12, 7);
  const to = epochDay(2026, 12, 21);
  const holiday = epochDay(2026, 12, 9);
  const cal = new WorkCalendar({
    week: office.week,
    weeks: [{ from, to, week: [[], short, short, short, short, short, [[600, 720]]] }],
    exceptions: [[holiday, []]],
  });
  assert.deepEqual(cal.dayHours(from - 1), [], 'Sunday before the range keeps the base week');
  assert.deepEqual(cal.dayHours(from), short);
  assert.deepEqual(cal.dayHours(epochDay(2026, 12, 12)), [[600, 720]]);
  assert.deepEqual(cal.dayHours(holiday), [], 'an exception inside the range wins');
  assert.deepEqual(cal.dayHours(to), officeHours, 'the end day is outside the range');
  // Week of 11-30: 5 office days. Week of 12-07: 4 short days (Wednesday holiday) + Saturday. Week of 12-14: 5 short + Saturday.
  assert.equal(cal.workBetween(at(2026, 11, 30), at(2026, 12, 21, 10)), 5 * 480 + 4 * 360 + 120 + 5 * 360 + 120 + 120);
  assert.equal(cal.add(at(2026, 12, 4, 16), 120), at(2026, 12, 7, 10), 'Friday office hour, then Monday from 9:00');
  assert.equal(cal.add(at(2026, 12, 19, 11), 120), at(2026, 12, 21, 9), 'Saturday hour, then Monday back on office hours');
  assert.equal(mergeCalendars([cal]).workBetween(at(2026, 11, 30), at(2026, 12, 28)), cal.workBetween(at(2026, 11, 30), at(2026, 12, 28)));
  const week = office.week;
  for (const weeks of [
    [{ from: 10, to: 20, week }, { from: 19, to: 30, week }],
    [{ from: 10, to: 10, week }],
    [{ from: 10.5, to: 20, week }],
    [{ from: 10, to: 20, week: week.slice(0, 6) }],
  ]) assert.throws(() => new WorkCalendar({ week, weeks }), isCode('invalid-calendar'), JSON.stringify(weeks));
  assert.doesNotThrow(() => new WorkCalendar({ week, weeks: [{ from: 10, to: 20, week }, { from: 20, to: 30, week }] }), 'touching ranges do not overlap');
});

test('spec holds the calendar in plain arrays: JSON round-trips it, and a Map or an iterator gives the same spec', () => {
  const short: DayHours = [[540, 900]];
  const from = epochDay(2026, 12, 7);
  const holiday = epochDay(2026, 12, 25);
  const bridge = epochDay(2026, 12, 26);
  const shortWeek: DayHours[] = [[], short, short, short, short, short, []];
  const entries: (readonly [number, DayHours])[] = [[bridge, [[600, 660]]], [holiday, []]];
  const names: (readonly [number, string])[] = [[holiday, 'Christmas'], [holiday - 1, 'Christmas Eve']];
  const ranges = [{ from, to: from + 14, week: shortWeek, name: 'Short days' }];
  const cal = new WorkCalendar({ week: office.week, exceptions: entries, exceptionNames: names, weeks: ranges });
  assert.deepEqual(
    cal.spec,
    { week: office.week, exceptions: [[holiday, []], [bridge, [[600, 660]]]], exceptionNames: [[holiday, 'Christmas']], weeks: ranges },
    'days ascending, the range kept as a range, and no name for a day with no exception',
  );

  const days = (c: WorkCalendar) => Array.from({ length: 730 }, (_, i) => c.dayHours(from - 180 + i));
  const json = new WorkCalendar(JSON.parse(JSON.stringify(cal.spec)) as CalendarSpec);
  assert.deepEqual([json.spec, days(json)], [cal.spec, days(cal)], 'the same calendar after a round trip through JSON');

  const iterate = function* <T>(xs: readonly T[]) {
    yield* xs;
  };
  const built = new WorkCalendar({ week: office.week, exceptions: new Map(entries), exceptionNames: new Map(names), weeks: iterate(ranges) });
  assert.deepEqual([built.spec, days(built)], [cal.spec, days(cal)], 'a Map and an iterator give the same spec');
  assert.deepEqual(new WorkCalendar({ week: office.week }).spec, { week: office.week }, 'no exceptions, names or ranges: the week alone');
});

test('duration units: a working day is a configurable number of work minutes', () => {
  assert.equal(toWorkMinutes(1, 'day'), 480);
  assert.equal(toWorkMinutes(1, 'day', 450), 450);
  assert.equal(toWorkMinutes(0.5, 'hour'), 30);
  assert.equal(toWorkMinutes(2.25, 'hour'), 135);
  assert.equal(toWorkMinutes(7, 'minute'), 7);
  assert.equal(fromWorkMinutes(720, 'day'), 1.5);
  assert.equal(fromWorkMinutes(90, 'hour'), 1.5);
  assert.throws(() => toWorkMinutes(1, 'day', 0), RangeError);
  assert.throws(() => office.add(at(2026, 11, 2), 1.5), RangeError);
});

test('construction rejects malformed calendars and normalizes adjacent intervals', () => {
  const week = (h: DayHours): DayHours[] => [h, h, h, h, h, h, h];
  const bad: CalendarSpec[] = [
    { week: week([[600, 500]]) },
    { week: week([[0, 600], [500, 700]]) },
    { week: week([[600, 700], [0, 100]]) },
    { week: week([[-10, 100]]) },
    { week: week([[0, 1441]]) },
    { week: week([[0, 10.5]]) },
    { week: week([[100, 100]]) },
    { week: week([]).slice(0, 6) },
    { week: week([]), exceptions: [[3, []], [3, [[0, 10]]]] },
    { week: week([]), exceptions: [[3.5, []]] },
  ];
  for (const spec of bad) assert.throws(() => new WorkCalendar(spec), isCode('invalid-calendar'), JSON.stringify(spec));
  const joined = new WorkCalendar({ week: week([[0, 600], [600, 700], [800, 1440]]) });
  assert.deepEqual(joined.week[0], [[0, 700], [800, 1440]]);
  assert.deepEqual(joined.workingIntervals(asMinute(0), asMinute(2 * DAY)), [[0, 700], [800, DAY + 700], [DAY + 800, 2 * DAY]]);
  assert.equal(Object.isFrozen(joined.week[0]), true);
});

test('a calendar without working time throws a typed error instead of looping', () => {
  const never = new WorkCalendar({ week: [[], [], [], [], [], [], []] });
  const t = at(2026, 11, 5);
  assert.equal(never.isWorking(t), false);
  assert.equal(never.workBetween(t, asMinute(t + 100 * DAY)), 0);
  assert.equal(never.add(t, 0), t);
  assert.deepEqual(never.workingIntervals(t, asMinute(t + 100 * DAY)), []);
  for (const run of [() => never.next(t), () => never.previous(t), () => never.add(t, 1), () => never.add(t, -1)]) {
    assert.throws(run, isCode('no-working-time'));
  }
  const once = new WorkCalendar({ week: never.week, exceptions: [[epochDay(2026, 11, 5), [[600, 660]]]] });
  assert.equal(once.add(asMinute(t - 1000 * DAY), 60), t + 660);
  assert.throws(() => once.add(asMinute(t - 1000 * DAY), 61), isCode('no-working-time'));
  assert.throws(() => once.next(asMinute(t + 661)), isCode('no-working-time'));
  assert.equal(once.previous(asMinute(t + 1000 * DAY)), t + 660);
});

test('merge keeps only time that is working in every calendar', () => {
  const a = new WorkCalendar({ week: Array(7).fill([[540, 900]]) });
  const b = new WorkCalendar({ week: Array(7).fill([[720, 1020]]), exceptions: [[10, []]] });
  const m = mergeCalendars([a, b]);
  assert.deepEqual(m.week[3], [[720, 900]]);
  assert.deepEqual(m.dayHours(10), []);
  assert.deepEqual(m.dayHours(11), [[720, 900]]);
  assert.deepEqual(mergeCalendars([]).week[0], [[0, DAY]]);
});

interface Oracle {
  lo: number;
  hi: number;
  work: Uint8Array;
  /** No working minute outside [lo, hi), so running out of the window means no working time at all. */
  closed: boolean;
}

function specWorks(specs: readonly CalendarSpec[], t: number): boolean {
  const day = Math.floor(t / DAY);
  const weekday = new Date(day * 86400000).getUTCDay();
  const m = t - day * DAY;
  return specs.every((spec) => {
    const hours = new Map(spec.exceptions ?? []).get(day) ?? spec.week[weekday]!;
    return hours.some(([s, e]) => s <= m && m < e);
  });
}

function oracle(specs: readonly CalendarSpec[], loDay: number, days: number): Oracle {
  const lo = loDay * DAY;
  const hi = lo + days * DAY;
  const work = new Uint8Array(hi - lo);
  for (let t = lo; t < hi; t++) work[t - lo] = specWorks(specs, t) ? 1 : 0;
  let closed = true;
  for (let t = hi; t < hi + 7 * DAY && closed; t += 1) closed = !specWorks(specs, t);
  return { lo, hi, work, closed };
}

type Expect = number | 'throw' | undefined;
const w = (o: Oracle, t: number) => o.work[t - o.lo] === 1;
const outOfWindow = (o: Oracle): Expect => (o.closed ? 'throw' : undefined);

function bruteNext(o: Oracle, t: number): Expect {
  for (let x = t; x < o.hi; x++) if (w(o, x)) return x;
  return outOfWindow(o);
}
function brutePrevious(o: Oracle, t: number): Expect {
  for (let x = t; x > o.lo; x--) if (w(o, x - 1)) return x;
  return outOfWindow(o);
}
function bruteAdd(o: Oracle, t: number, n: number): Expect {
  if (n === 0) return t;
  let count = 0;
  if (n > 0) {
    for (let x = t; x < o.hi; x++) if (w(o, x) && ++count === n) return x + 1;
  } else {
    for (let x = t - 1; x >= o.lo; x--) if (w(o, x) && ++count === -n) return x;
  }
  return outOfWindow(o);
}
function bruteBetween(o: Oracle, a: number, b: number): number {
  let count = 0;
  for (let x = Math.min(a, b); x < Math.max(a, b); x++) count += o.work[x - o.lo]!;
  return a <= b ? count : 0 - count;
}
function bruteIntervals(o: Oracle, a: number, b: number): [number, number][] {
  const out: [number, number][] = [];
  for (let x = a; x < b; x++) {
    if (!w(o, x)) continue;
    const last = out.at(-1);
    if (last && last[1] === x) last[1] = x + 1;
    else out.push([x, x + 1]);
  }
  return out;
}

function randomHours(random: () => number): DayHours {
  const roll = random();
  if (roll < 0.08) return [[0, DAY]];
  if (roll < 0.2) return [];
  const grain = [1, 5, 15, 60, 240][int(random, 0, 4)]!;
  const points = new Set<number>();
  const pairs = int(random, 1, 3);
  while (points.size < 2 * pairs) points.add(int(random, 0, DAY / grain) * grain);
  const sorted = [...points].sort((a, b) => a - b);
  const hours: [number, number][] = [];
  for (let i = 0; i < sorted.length; i += 2) hours.push([sorted[i]!, sorted[i + 1]!]);
  if (random() < 0.15 && hours.length > 1) hours[1]![0] = hours[0]![1];
  return hours;
}

function randomSpec(random: () => number, loDay: number, days: number): CalendarSpec {
  const empty = random() < 0.15;
  const week = Array.from({ length: 7 }, () => (empty ? [] : randomHours(random)));
  const exceptions = new Map<number, DayHours>();
  const count = int(random, 0, 10);
  for (let i = 0; i < count; i++) exceptions.set(loDay + int(random, 0, days - 1), randomHours(random));
  return { week, exceptions };
}

function check(label: string, actual: () => number, expected: Expect): boolean {
  if (expected === undefined) return false;
  if (expected === 'throw') assert.throws(actual, isCode('no-working-time'), label);
  else assert.equal(actual(), expected, label);
  return true;
}

test('oracle: add, workBetween, next, previous, workingIntervals match minute stepping on random calendars', (ctx) => {
  const seed = 20261105;
  const random = rng(seed);
  const verified = { addPos: 0, addNeg: 0, between: 0, next: 0, previous: 0, intervals: 0, throws: 0 };
  const days = 21;
  for (let c = 0; c < 400; c++) {
    const loDay = int(random, -30000, 40000);
    const specs = random() < 0.2 ? [randomSpec(random, loDay, days), randomSpec(random, loDay, days)] : [randomSpec(random, loDay, days)];
    const cal = specs.length === 1 ? new WorkCalendar(specs[0]!) : mergeCalendars(specs.map((s) => new WorkCalendar(s)));
    const o = oracle(specs, loDay, days);
    const windowWork = bruteBetween(o, o.lo, o.hi);
    const point = () => asMinute(int(random, o.lo, o.hi));
    for (let k = 0; k < 15; k++) {
      const label = `seed ${seed} calendar ${c} case ${k}`;
      const t = point();
      const n = random() < 0.05 ? 0 : int(random, 1, Math.max(1, Math.ceil(windowWork / 2) + 3));
      const thrown = (e: Expect) => (e === 'throw' ? 1 : 0);
      const ePos = bruteAdd(o, t, n);
      if (check(`${label} add(${t}, ${n})`, () => cal.add(t, n), ePos)) verified.addPos++, (verified.throws += thrown(ePos));
      const eNeg = bruteAdd(o, t, -n);
      if (check(`${label} add(${t}, ${-n})`, () => cal.add(t, -n), eNeg)) verified.addNeg++, (verified.throws += thrown(eNeg));
      const eNext = bruteNext(o, t);
      if (check(`${label} next(${t})`, () => cal.next(t), eNext)) verified.next++, (verified.throws += thrown(eNext));
      const ePrev = brutePrevious(o, t);
      if (check(`${label} previous(${t})`, () => cal.previous(t), ePrev)) verified.previous++, (verified.throws += thrown(ePrev));
      const b = point();
      assert.equal(cal.workBetween(t, b), bruteBetween(o, t, b), `${label} workBetween(${t}, ${b})`);
      verified.between++;
      assert.equal(cal.isWorking(t), t < o.hi ? w(o, t) : specWorks(specs, t), `${label} isWorking(${t})`);
      if (k < 3) {
        const [a, z] = t <= b ? [t, b] : [b, t];
        assert.deepEqual(cal.workingIntervals(a, z), bruteIntervals(o, a, z), `${label} workingIntervals(${a}, ${z})`);
        verified.intervals++;
      }
    }
  }
  for (const key of ['addPos', 'addNeg', 'between', 'next', 'previous'] as const) assert.ok(verified[key] >= 3000, `${key}: ${verified[key]} verified cases`);
  assert.ok(verified.throws >= 100, `throws: ${verified.throws}`);
  ctx.diagnostic(`oracle cases verified: ${JSON.stringify(verified)}`);
});

test('invariants: add composes and workBetween inverts add over spans of years', () => {
  const random = rng(7);
  for (let c = 0; c < 200; c++) {
    const loDay = int(random, -20000, 30000);
    const spec = randomSpec(random, loDay, 3 * 365);
    if (spec.week.every((h) => h.length === 0)) continue;
    const extra = new Map(spec.exceptions);
    for (let i = 0; i < 150; i++) extra.set(loDay + int(random, 0, 3 * 365), randomHours(random));
    const cal = new WorkCalendar({ week: spec.week, exceptions: extra });
    for (let k = 0; k < 30; k++) {
      const label = `seed 7 calendar ${c} case ${k}`;
      const t = asMinute(loDay * DAY + int(random, -30 * DAY, 3 * 365 * DAY));
      const start = cal.next(t);
      const a = int(random, 0, 200000);
      const b = int(random, 0, 200000);
      assert.equal(cal.add(start, a + b), cal.add(cal.add(start, a), b), `${label} add(${start}, ${a} + ${b})`);
      const n = int(random, -300000, 300000);
      assert.equal(cal.workBetween(t, cal.add(t, n)), n, `${label} workBetween(t, add(t, ${n}))`);
      assert.equal(cal.next(cal.next(t)), cal.next(t), `${label} next is idempotent`);
      assert.equal(cal.previous(cal.previous(t)), cal.previous(t), `${label} previous is idempotent`);
      assert.equal(cal.workBetween(cal.previous(t), cal.next(t)), 0, `${label} no work between the snaps`);
    }
  }
});

test('performance: adding 10,000 working days on a 5x8 calendar with 50 holidays a year', (t) => {
  const random = rng(42);
  const nineToFive: DayHours = [[540, 1020]];
  const holidays = new Map<number, DayHours>();
  const first = epochDay(1990, 1, 1);
  for (let year = 0; year < 80; year++) {
    let added = 0;
    while (added < 50) {
      const day = first + year * 365 + int(random, 0, 364);
      const weekday = new Date(day * 86400000).getUTCDay();
      if (weekday !== 0 && weekday !== 6 && !holidays.has(day)) holidays.set(day, []), added++;
    }
  }
  const cal = new WorkCalendar({ week: [[], nineToFive, nineToFive, nineToFive, nineToFive, nineToFive, []], exceptions: holidays });
  const work = toWorkMinutes(10000, 'day');
  const starts: Minute[] = Array.from({ length: 1000 }, () => asMinute((first + int(random, 0, 365 * 20)) * DAY + int(random, 0, DAY - 1)));
  let sink = 0;
  for (const s of starts) sink += cal.add(s, work);
  const calls = 100000;
  const t0 = performance.now();
  for (let i = 0; i < calls; i++) sink += cal.add(starts[i % starts.length]!, work);
  const perCall = (performance.now() - t0) / calls;
  assert.equal(cal.workBetween(starts[0]!, cal.add(starts[0]!, work)), work);
  assert.ok(sink > 0);
  t.diagnostic(`add(t, 10000 days) mean ${(perCall * 1000).toFixed(2)} us over ${calls} calls, ${holidays.size} holidays`);
  timing.ok(perCall < 0.1, `mean ${perCall} ms per call`);
});
