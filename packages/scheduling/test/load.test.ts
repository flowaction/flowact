import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asMinute, assignmentSpan, loadItems, minuteFromCivil, overAllocated, resourceLoad, setPeriodWork, WorkCalendar, type Assignment, type DayHours, type LoadItem, type Minute, type Segment } from '@flowact/scheduling';
import { int, rng } from './rng.ts';

const DAY = 1440;
const at = (day: number, hour = 0) => minuteFromCivil({ year: 2026, month: 11, day, hour });
const officeHours: DayHours = [[480, 720], [780, 1020]];
const office = new WorkCalendar({ week: [[], officeHours, officeHours, officeHours, officeHours, officeHours, []] });
const allDay = new WorkCalendar({ week: Array(7).fill([[0, DAY]]) });
const mornings = new WorkCalendar({ week: [[], [[480, 720]], [[480, 720]], [[480, 720]], [[480, 720]], [[480, 720]], []] });

test('load and availability per day, and over-allocation as load above available', () => {
  // Monday 2026-11-09 to Sunday 11-15, one cell a day.
  const days = Array.from({ length: 7 }, (_, i) => ({ start: at(9 + i), end: at(10 + i) }));
  const items: LoadItem[] = [
    { units: 1, start: at(9, 8), end: at(11, 17), calendar: office },
    { units: 0.5, start: at(10, 13), end: at(10, 17), calendar: office },
    { units: 1, start: at(14, 9), end: at(14, 11), calendar: allDay },
    { units: 1, start: at(2, 8), end: at(3, 17), calendar: office },
    { units: 1, start: at(20, 8), end: at(21, 17), calendar: office },
  ];
  const load = resourceLoad(items, days, office);
  assert.deepEqual(load.map((d) => d.load), [480, 600, 480, 0, 0, 120, 0], 'items outside every cell add nothing');
  assert.deepEqual(load.map((d) => d.available), [480, 480, 480, 480, 480, 0, 0]);
  const over = (l: typeof load) => l.flatMap((d, i) => (d.load > d.available ? [i] : []));
  assert.deepEqual(over(load), [1, 5], 'Tuesday booked 1.25 days; Saturday work on a 24-hour task');
  assert.deepEqual(over(resourceLoad(items, days, office, 2)), [5]);
  assert.deepEqual(over(resourceLoad(items, days, allDay)), []);
  assert.deepEqual(over(resourceLoad(items, days, mornings)), [0, 1, 2, 5]);
  assert.deepEqual(resourceLoad(items, [], office), []);
});

test('over-allocation ignores the float error of summing fractional units', () => {
  const day = [{ start: at(9), end: at(10) }];
  const booked = (units: readonly number[]) => resourceLoad(units.map((u) => ({ units: u, start: at(9, 8), end: at(9, 17), calendar: office })), day, office)[0]!;
  const full = booked([0.01, 0.2, 0.79]);
  assert.equal(full.load, 480.00000000000006, 'a full 8-hour day adds up a hair over 480 minutes');
  assert.equal(overAllocated(full.load, full.available), false);
  const excess = booked([0.01, 0.2, 0.8]);
  assert.equal(overAllocated(excess.load, excess.available), true, '1.01 units books 484.8 minutes of a 480-minute day');
  assert.equal(overAllocated(480.01, 480), true, 'the slack is a millionth of a minute, not a rounding of the load');
  assert.equal(overAllocated(0, 0), false, 'a resource with no working time and no load is not over-allocated');
});

function randomHours(random: () => number): DayHours {
  const roll = random();
  if (roll < 0.1) return [[0, DAY]];
  if (roll < 0.3) return [];
  const a = int(random, 0, 22);
  const b = int(random, a + 1, 24);
  return random() < 0.5 || b > 22 ? [[a * 60, b * 60]] : [[a * 60, b * 60], [(b + 1) * 60, DAY]];
}

function randomCalendar(random: () => number, loDay: number): WorkCalendar {
  const exceptions = new Map(Array.from({ length: int(random, 0, 5) }, () => [loDay + int(random, 0, 20), randomHours(random)] as const));
  return new WorkCalendar({ week: Array.from({ length: 7 }, () => randomHours(random)), exceptions });
}

/** Working minutes of `cal` in `[a, b)`, one minute at a time. */
function bruteWork(cal: WorkCalendar, a: number, b: number): number {
  let n = 0;
  for (let t = a; t < b; t++) if (cal.isWorking(asMinute(t))) n++;
  return n;
}

test('oracle: resourceLoad matches minute stepping on random items, calendars and periods', (ctx) => {
  const seed = 20261120;
  const random = rng(seed);
  const verified = { periods: 0, overlapping: 0, outside: 0, inverted: 0 };
  for (let c = 0; c < 100; c++) {
    const label = `seed ${seed} resource ${c}`;
    const loDay = int(random, -20000, 30000);
    const calendars = Array.from({ length: 3 }, () => randomCalendar(random, loDay));
    const periods: { start: Minute; end: Minute }[] = [];
    let t = (loDay + int(random, 2, 4)) * DAY;
    for (let i = int(random, 1, 10); i > 0; i--) {
      if (random() < 0.3) t += int(random, 1, DAY);
      const len = [60, 240, DAY, 2 * DAY][int(random, 0, 3)]!;
      periods.push({ start: asMinute(t), end: asMinute(t + len) });
      t += len;
    }
    const first = periods[0]!.start;
    const last = periods.at(-1)!.end;
    const items = Array.from({ length: int(random, 0, 15) }, (): LoadItem => {
      const start = int(random, first - 2 * DAY, last + DAY);
      const end = random() < 0.15 ? start - int(random, 1, 600) : start + int(random, 0, 3 * DAY);
      return { units: [0, 0.25, 0.5, 1, 1.5, 2][int(random, 0, 5)]!, start: asMinute(start), end: asMinute(end), calendar: calendars[int(random, 0, 2)]! };
    });
    const resource = calendars[int(random, 0, 2)]!;
    const capacity = [undefined, 0.5, 1, 2][int(random, 0, 3)];
    const got = resourceLoad(items, periods, resource, capacity);
    const expected = periods.map((p) => ({
      load: items.reduce((sum, it) => sum + it.units * bruteWork(it.calendar, Math.max(p.start, it.start), Math.min(p.end, it.end)), 0),
      available: (capacity ?? 1) * bruteWork(resource, p.start, p.end),
    }));
    assert.deepEqual(got, expected, label);
    verified.periods += periods.length;
    for (const it of items) {
      // An inverted item reaches a period only when the period holds it whole, where its work is negative.
      const reached = periods.some((p) => p.start < it.end && it.start < p.end);
      if (it.end < it.start) verified.inverted += reached ? 1 : 0;
      else verified[reached ? 'overlapping' : 'outside']++;
    }
  }
  for (const key of ['overlapping', 'outside', 'inverted'] as const) assert.ok(verified[key] >= 20, `${key}: ${verified[key]} items`);
  ctx.diagnostic(`load cases verified: ${JSON.stringify(verified)}`);
});

const span = (s: { start: Minute; end: Minute }) => [s.start, s.end];

test('assignment spans with no working calendar, as the task moves', () => {
  const C = { start: at(2), end: at(7) };
  const delayed: Assignment = { resource: 'r3', units: 2, delay: DAY };
  const fixed: Assignment = { resource: 'r3', units: 3, start: at(5), end: at(7) };
  const length: Assignment = { resource: 'r3', units: 5, delay: 2 * DAY, duration: DAY };
  assert.deepEqual([delayed, length, fixed].map((a) => span(assignmentSpan(C, a, allDay))), [[at(3), at(7)], [at(4), at(5)], [at(5), at(7)]], 'delay, delay with a duration, fixed dates');
  const moved = { start: at(3), end: at(8) };
  assert.deepEqual([delayed, length, fixed].map((a) => span(assignmentSpan(moved, a, allDay))), [[at(4), at(8)], [at(5), at(6)], [at(5), at(7)]], 'the delayed ones move with the task, the fixed one stays');
  const C11 = { start: at(6), end: at(11) };
  const v11: Assignment[] = [{ resource: 'r3', delay: DAY }, { resource: 'r3', delay: 0, duration: 2 * DAY }, { resource: 'r3', delay: 2 * DAY, duration: DAY }];
  assert.deepEqual(v11.map((a) => span(assignmentSpan(C11, a, allDay))), [[at(7), at(11)], [at(6), at(8)], [at(8), at(9)]], 'one resource, three spans in one task');
});

test('delay and duration count task calendar work, and a delay ending before a day off starts there', () => {
  const weekdays = new WorkCalendar({ week: [[], [[0, DAY]], [[0, DAY]], [[0, DAY]], [[0, DAY]], [[0, DAY]], []] });
  const C = { start: at(6), end: weekdays.add(at(6), 5 * DAY) };
  assert.equal(C.end, at(13), 'Friday plus five working days');
  const v12: Assignment[] = [{ resource: 'r3', delay: DAY }, { resource: 'r3', duration: 2 * DAY }, { resource: 'r3', delay: 2 * DAY, duration: DAY }];
  assert.deepEqual(v12.map((a) => span(assignmentSpan(C, a, weekdays))), [[at(7), at(13)], [at(6), at(10)], [at(10), at(11)]]);
});

// Monday 2026-11-09 08:00 to Friday 11-13 17:00 on office hours; one cell a day to Monday 11-16.
const week = { start: at(9, 8), end: at(13, 17) };
const days8 = Array.from({ length: 8 }, (_, i) => ({ start: at(9 + i), end: at(10 + i) }));
const loadOf = (task: typeof week & { segments?: readonly Segment[] }, ...list: Assignment[]) =>
  resourceLoad(list.flatMap((a) => loadItems(task, a, office)), days8, office).map((d) => d.load);

test('resourceLoad buckets for each assignment shape, and for a plain assignment as before', () => {
  assert.deepEqual(loadOf(week, { resource: 'r' }), [480, 480, 480, 480, 480, 0, 0, 0], 'no interval: the whole task');
  assert.deepEqual(loadOf(week, { resource: 'r', delay: 960 }), [0, 0, 480, 480, 480, 0, 0, 0], 'from Tuesday 17:00 to the task end');
  assert.deepEqual(loadOf(week, { resource: 'r', units: 0.5, delay: 240, duration: 720 }), [120, 240, 0, 0, 0, 0, 0, 0], 'Monday 12:00 to Tuesday 17:00 at half time');
  assert.deepEqual(loadOf(week, { resource: 'r', units: 2, start: at(12, 13), end: at(16, 10) }), [0, 0, 0, 480, 960, 0, 0, 240], 'as stored, past the task end');
});

test('assignments of one resource with interval fields count apart; a plain one still counts the whole task', () => {
  const three: Assignment[] = [{ resource: 'r', delay: 960 }, { resource: 'r', units: 0.5, delay: 240, duration: 720 }, { resource: 'r', units: 2, start: at(12, 13), end: at(16, 10) }];
  assert.deepEqual(loadOf(week, ...three), [120, 240, 480, 960, 1440, 0, 0, 240]);
  assert.deepEqual(loadOf(week, { resource: 'r' }, { resource: 'r', units: 0.5, delay: 960 }), [480, 480, 720, 720, 720, 0, 0, 0], 'the plain units are not moved onto the delayed span');
  assert.deepEqual(loadOf(week, { resource: 'r', units: 0.5 }, { resource: 'r', units: 0.5 }), loadOf(week, { resource: 'r' }), 'two plain ones add up as one');
});

// Monday 2026-11-09 08:00 to Wednesday 11-11 17:00: three office days of 480 working minutes.
const three = { start: at(9, 8), end: at(11, 17) };
const dayCell = (n: number) => ({ start: at(9 + n), end: at(10 + n) });

test('phases give parts of an assignment their own units, and are cut at the assignment end', () => {
  const paused: Assignment = { resource: 'r', phases: [{ duration: 480, units: 0.5 }, { duration: 480, units: 0 }] };
  assert.deepEqual(loadOf(three, paused), [240, 0, 480, 0, 0, 0, 0, 0], 'half a day, a day off, then the assignment units');
  assert.deepEqual(loadOf(three, { resource: 'r', units: 2, phases: [{ duration: 5000, units: 0.5 }] }), [240, 240, 240, 0, 0, 0, 0, 0], 'a phase past the assignment end is cut there');
  assert.deepEqual(loadOf(three, { resource: 'r', phases: [] }), loadOf(three, { resource: 'r' }), 'an empty list is the whole assignment at its units');
  assert.deepEqual(loadOf(three, { resource: 'r', delay: 480, phases: [{ duration: 480, units: 0.5 }] }), [0, 240, 480, 0, 0, 0, 0, 0], 'the first phase starts where the delay ends');
  assert.deepEqual(loadOf(three, { resource: 'r', units: 0.5, start: at(10, 8), end: at(11, 17), phases: [{ duration: 480, units: 2 }] }), [0, 960, 240, 0, 0, 0, 0, 0], 'phases of a fixed-date assignment run from its start');
});

test('phases move with the task and stay as stored', () => {
  const half: Assignment = { resource: 'r', phases: [{ duration: 480, units: 0.5 }] };
  const stored = structuredClone(half);
  assert.deepEqual(loadOf(three, half), [240, 480, 480, 0, 0, 0, 0, 0]);
  assert.deepEqual(loadOf({ start: at(10, 8), end: at(12, 17) }, half), [0, 240, 480, 480, 0, 0, 0, 0], 'a day later, the phase a day later');
  assert.deepEqual(half, stored, 'reading the load writes nothing back');
});

test('a split task runs its phases through the gaps, as a delay does', () => {
  const split = { start: at(9, 8), end: at(13, 17), segments: [{ start: at(9, 8), end: at(9, 17) }, { start: at(11, 8), end: at(11, 17) }, { start: at(13, 8), end: at(13, 17) }] };
  const half: Assignment = { resource: 'r', phases: [{ duration: 480, units: 0.5 }] };
  assert.deepEqual(loadOf(split, half), [240, 0, 480, 0, 480, 0, 0, 0], 'the first phase covers the first segment');
  assert.deepEqual(loadOf(split, { resource: 'r', phases: [{ duration: 960, units: 0.5 }] }), [240, 0, 480, 0, 480, 0, 0, 0], 'a 960-minute phase ends inside the gap day, so the second segment is already past it');
  const cut = setPeriodWork(split, { resource: 'r' }, office, { start: at(11), end: at(12) }, 240);
  assert.deepEqual(cut, { resource: 'r', phases: [{ duration: 960, units: 1 }, { duration: 480, units: 0.5 }] }, 'the gap day counts toward the phase length, and the units spread over the minutes that book');
  assert.deepEqual(loadOf(split, cut), [480, 0, 240, 0, 480, 0, 0, 0]);
});

test('setPeriodWork sets the work of one period and writes the phases short', () => {
  const plain: Assignment = { resource: 'r' };
  const first = setPeriodWork(three, plain, office, dayCell(0), 240);
  assert.deepEqual(first, { resource: 'r', phases: [{ duration: 480, units: 0.5 }] });
  assert.deepEqual(loadOf(three, first), [240, 480, 480, 0, 0, 0, 0, 0]);
  assert.deepEqual(setPeriodWork(three, first, office, dayCell(0), 480), plain, 'back to a full day leaves no phases key');

  const middle = setPeriodWork(three, plain, office, dayCell(1), 120);
  assert.deepEqual(middle, { resource: 'r', phases: [{ duration: 480, units: 1 }, { duration: 480, units: 0.25 }] }, 'the last phase, equal to units, is dropped');
  assert.deepEqual(loadOf(three, middle), [480, 120, 480, 0, 0, 0, 0, 0]);
  const last = setPeriodWork(three, middle, office, dayCell(2), 120);
  assert.deepEqual(last, { resource: 'r', phases: [{ duration: 480, units: 1 }, { duration: 960, units: 0.25 }] }, 'neighbours with the same units join');
  assert.deepEqual(loadOf(three, last), [480, 120, 120, 0, 0, 0, 0, 0]);
  assert.deepEqual(setPeriodWork(three, { resource: 'r', units: 2 }, office, dayCell(1), 1440), { resource: 'r', units: 2, phases: [{ duration: 480, units: 2 }, { duration: 480, units: 3 }] }, 'more work than a full day raises the units above 1');

  assert.equal(setPeriodWork(three, plain, office, { start: at(9, 12), end: at(9, 13) }, 60), plain, 'a lunch break books nothing: the assignment comes back as given');
  assert.equal(setPeriodWork(three, plain, office, { start: at(14), end: at(15) }, 240), plain, 'a period outside the assignment comes back as given');
  assert.deepEqual(setPeriodWork(three, plain, office, dayCell(0), 0), { resource: 'r', phases: [{ duration: 480, units: 0 }] }, 'no work is a phase of 0 units, not a missing day');
});

test('a delay to or past the task end, a fixed end before its start, and a milestone carry no load', () => {
  for (const delay of [2400, 3000]) {
    assert.deepEqual(span(assignmentSpan(week, { resource: 'r', delay }, office)), [week.end, week.end], `delay ${delay}`);
    assert.deepEqual(loadItems(week, { resource: 'r', delay }, office), []);
  }
  assert.deepEqual(span(assignmentSpan(week, { resource: 'r', start: at(12), end: at(11) }, office)), [at(12), at(12)]);
  assert.deepEqual(loadItems(week, { resource: 'r', start: at(12), end: at(11) }, office), []);
  const milestone = { start: at(11, 8), end: at(11, 8) };
  for (const a of [{ resource: 'r' }, { resource: 'r', delay: 60 }]) assert.deepEqual(loadItems(milestone, a, office), [], JSON.stringify(a));
  assert.deepEqual(span(assignmentSpan(week, { resource: 'r', delay: -60, duration: -5 }, office)), [week.start, week.start], 'negative delay and duration read as 0');
});

test('a split task loads each segment the assignment span covers', () => {
  const split = { ...week, segments: [{ start: at(9, 8), end: at(9, 17) }, { start: at(11, 8), end: at(11, 17) }, { start: at(13, 8), end: at(13, 17) }] };
  assert.deepEqual(loadOf(split, { resource: 'r' }), [480, 0, 480, 0, 480, 0, 0, 0]);
  assert.deepEqual(loadOf(split, { resource: 'r', delay: 480 }), [0, 0, 480, 0, 480, 0, 0, 0], 'the delay counts the calendar, not the segments');
  assert.deepEqual(loadItems(split, { resource: 'r', start: at(10, 8), end: at(11, 12) }, office), [{ units: 1, start: at(11, 8), end: at(11, 12), calendar: office }]);
  assert.deepEqual(loadItems(split, { resource: 'r', start: at(10, 8), end: at(10, 17) }, office), [], 'fixed dates in a gap');
});

/** `t` plus `work` working minutes of `cal`, one minute at a time. */
function bruteAdd(cal: WorkCalendar, t: number, work: number): number {
  for (let n = 0; n < work; t++) if (cal.isWorking(asMinute(t))) n++;
  return t;
}

test('oracle: loadItems and resourceLoad match minute stepping on random tasks, assignment shapes and calendars', (ctx) => {
  const seed = 20261125;
  const random = rng(seed);
  const seen = { plain: 0, delay: 0, length: 0, dates: 0, split: 0, phased: 0, loaded: 0 };
  for (let c = 0; c < 150; c++) {
    const label = `seed ${seed} case ${c}`;
    const loDay = int(random, -2000, 3000);
    let cal = randomCalendar(random, loDay);
    while (cal.week.every((h) => h.length === 0)) cal = randomCalendar(random, loDay);
    const t0 = loDay * DAY + int(random, 0, 3 * DAY);
    const t1 = t0 + int(random, 0, 4 * DAY);
    const segments = random() < 0.3 ? [{ start: asMinute(t0), end: asMinute(t0 + int(random, 1, DAY)) }, { start: asMinute(t1 - int(random, 0, DAY)), end: asMinute(t1) }].filter((s) => s.start < s.end) : undefined;
    const task = { start: asMinute(t0), end: asMinute(t1), ...(segments && { segments }) };
    const units = [undefined, 0.5, 1, 2][int(random, 0, 3)];
    const shape = int(random, 0, 3);
    const delay = int(random, 0, 1200);
    const fixedStart = t0 + int(random, -DAY, 5 * DAY);
    const phases =
      random() < 0.45
        ? Array.from({ length: int(random, 1, 3) }, () => ({ duration: int(random, 0, 700), units: [0, 0.25, 0.5, 1, 1.5, 2][int(random, 0, 5)]! }))
        : undefined;
    const r = { resource: 'r', ...(units !== undefined && { units }), ...(phases && { phases }) };
    const a: Assignment =
      shape === 0 ? r : shape === 1 ? { ...r, delay } : shape === 2 ? { ...r, delay, duration: int(random, 0, 1500) } : { ...r, start: asMinute(fixedStart), end: asMinute(fixedStart + int(random, -300, 2 * DAY)) };
    const s = shape === 3 ? fixedStart : shape === 0 ? t0 : Math.min(bruteAdd(cal, t0, delay), shape === 1 ? t1 : Infinity);
    const e = shape === 3 ? a.end! : shape === 2 ? bruteAdd(cal, s, a.duration!) : t1;
    const periods = Array.from({ length: int(random, 1, 8) }, (_, i) => ({ start: asMinute(t0 - DAY + i * DAY), end: asMinute(t0 + i * DAY) }));
    const inTask = (t: number) => !segments || segments.some((g) => g.start <= t && t < g.end);
    // Units at each working minute of the assignment span: the phases in order by work minute, then the assignment units.
    const unitsAt = new Map<number, number>();
    for (let t = s, k = 0; t < e; t++) {
      if (!cal.isWorking(asMinute(t))) continue;
      let at = 0;
      let u = units ?? 1;
      for (const ph of phases ?? []) {
        if (k < at + ph.duration) {
          u = ph.units;
          break;
        }
        at += ph.duration;
      }
      unitsAt.set(t, u);
      k++;
    }
    const expected = periods.map((p) => {
      let n = 0;
      for (let t = p.start; t < p.end; t++) if (s <= t && t < e && inTask(t) && cal.isWorking(asMinute(t))) n += unitsAt.get(t)!;
      return n;
    });
    const got = resourceLoad(loadItems(task, a, cal), periods, allDay).map((p) => p.load);
    assert.deepEqual(got, expected, label);
    seen[(['plain', 'delay', 'length', 'dates'] as const)[shape]!]++;
    if (segments) seen.split++;
    if (phases) seen.phased++;
    if (expected.some((x) => x > 0)) seen.loaded++;
  }
  ctx.diagnostic(`assignment load cases: ${JSON.stringify(seen)}`);
  assert.ok(Object.values(seen).every((n) => n >= 20), JSON.stringify(seen));
});
