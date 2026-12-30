import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeRuns, overlapOf, WorkCalendar, type DayHours, type LoadItem, type Minute } from '@flowact/scheduling';

type Run = { readonly start: Minute; readonly end: Minute };

const DAY = 1440;
/** 2026-03-02, a Monday. */
const MONDAY = (Date.UTC(2026, 2, 2) / 60_000) as Minute;
const week = (hours: DayHours, weekend: DayHours = []): WorkCalendar => new WorkCalendar({ week: [weekend, hours, hours, hours, hours, hours, weekend] });
const CALENDARS = [week([[0, DAY]], [[0, DAY]]), week([[540, 1020]]), week([[480, 720], [780, 1020]], [[600, 660]]), new WorkCalendar({ week: Array.from({ length: 7 }, () => [[540, 1020]] as const), exceptions: [[MONDAY / DAY + 2, []]] })];

/** A seeded generator, so a failure repeats. */
function random(seed: number): (n: number) => number {
  let s = seed;
  return (n) => {
    s = (s * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((s / 2_147_483_648) * n);
  };
}

/** The units `items` book at minute `t`: each one covering `t` on a minute its own calendar works. */
const bookedAt = (items: readonly LoadItem[], t: Minute): number => items.reduce((n, it) => n + (it.start <= t && t < it.end && it.calendar.isWorking(t) ? it.units : 0), 0);

/** The runs of minutes in `range` where `keep` holds, by walking every minute. */
function runsWhere(range: Run, keep: (t: Minute) => boolean): Run[] {
  const out: Run[] = [];
  for (let t = range.start; t < range.end; t++) {
    if (!keep(t as Minute)) continue;
    const last = out.at(-1);
    if (last?.end === t) out[out.length - 1] = { start: last.start, end: (t + 1) as Minute };
    else out.push({ start: t as Minute, end: (t + 1) as Minute });
  }
  return out;
}

function items(next: (n: number) => number, count: number): LoadItem[] {
  return Array.from({ length: count }, () => {
    const start = (MONDAY + next(5 * DAY) - DAY) as Minute;
    return { start, end: (start + 30 + next(2 * DAY)) as Minute, units: [0.5, 1, 1, 2][next(4)]!, calendar: CALENDARS[next(CALENDARS.length)]! };
  });
}

test('freeRuns equals a minute by minute walk: resource working, capacity less the units booked at that instant at least need', () => {
  const next = random(7);
  for (let trial = 0; trial < 60; trial++) {
    const booked = items(next, next(6));
    const calendar = CALENDARS[next(CALENDARS.length)]!;
    const capacity = [1, 1.5, 2][next(3)]!;
    const need = [0.5, 1][next(2)]!;
    const range = { start: (MONDAY + next(DAY)) as Minute, end: (MONDAY + 3 * DAY + next(DAY)) as Minute };
    const want = runsWhere(range, (t) => calendar.isWorking(t) && capacity - bookedAt(booked, t) >= need);
    assert.deepEqual(freeRuns(booked, calendar, capacity, need, range), want, `trial ${trial}`);
  }
});

test('overlapOf equals a minute by minute walk: the first run where the added items book the resource past capacity in its working time', () => {
  const next = random(11);
  let found = 0;
  for (let trial = 0; trial < 60; trial++) {
    const booked = items(next, next(5));
    const added = items(next, 1 + next(2));
    const calendar = CALENDARS[next(CALENDARS.length)]!;
    const capacity = [1, 2][next(2)]!;
    const range = { start: (MONDAY - 2 * DAY) as Minute, end: (MONDAY + 7 * DAY) as Minute };
    const want = runsWhere(range, (t) => calendar.isWorking(t) && bookedAt(added, t) > 0 && bookedAt([...booked, ...added], t) > capacity)[0];
    assert.deepEqual(overlapOf(booked, added, calendar, capacity), want, `trial ${trial}`);
    if (want) found++;
  }
  assert.ok(found > 15 && found < 50, `both outcomes are drawn: ${found} of 60 overlap`);
});

test('two 9 to 11 tasks the same day overlap though a day cell holds both; back to back they do not', () => {
  const office = CALENDARS[1]!;
  const at = (h: number): Minute => (MONDAY + h * 60) as Minute;
  const nine = { start: at(9), end: at(11), units: 1, calendar: office };
  assert.deepEqual(overlapOf([nine], [nine], office, 1), { start: at(9), end: at(11) });
  assert.equal(overlapOf([nine], [{ ...nine, start: at(11), end: at(13) }], office, 1), undefined);
  assert.equal(overlapOf([nine], [nine], office, 2), undefined, 'capacity 2 takes both');
  assert.equal(overlapOf([nine], [], office, 1), undefined);
  assert.deepEqual(freeRuns([nine], office, 1, 1, { start: MONDAY, end: (MONDAY + DAY) as Minute }), [{ start: at(11), end: at(17) }]);
});
