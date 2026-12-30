import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wallFields, type WallTime, type Weekday } from '@flowact/recurrence';
import { monthGrid, startOfWeek, stepDate, viewRange, type SchedulerPeriod, type SchedulerView } from '@flowact/scheduler';
import { DAY, HOUR, at, fmt, int, pick, prng } from './helpers.ts';

const WEEKDAYS: Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

test('month range covers exactly the weeks monthGrid lays out, for every month of 1-100 and 1999-2101 and every week start', () => {
  for (const year of [...Array.from({ length: 100 }, (_, i) => 1 + i), ...Array.from({ length: 103 }, (_, i) => 1999 + i)]) {
    for (let month = 1; month <= 12; month++) {
      for (const weekStart of WEEKDAYS) {
        const weeks = monthGrid([], { year, month, weekStart });
        const r = viewRange('month', at(`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-15`), { weekStart });
        assert.equal(r.from, weeks[0]?.start, `${year}-${month} ${weekStart} from`);
        assert.equal(r.to, (weeks.at(-1)?.start ?? 0) + 7 * DAY, `${year}-${month} ${weekStart} to`);
      }
    }
  }
});

test('day, week, week agenda, day timeline, agenda, units, and resource ranges hold the date and have the view length', () => {
  const rand = prng(7);
  for (let i = 0; i < 2000; i++) {
    const date = (at('2026-01-01') + int(rand, -4000, 4000) * DAY + int(rand, 0, 23) * HOUR) as WallTime;
    const weekStart = pick(rand, WEEKDAYS);
    const agendaDays = int(rand, 1, 40);
    for (const [view, days] of [['day', 1], ['week', 7], ['week-agenda', 7], ['day-timeline', 7], ['agenda', agendaDays], ['resource-day', 1], ['resource-week', 7], ['units', 1]] as const) {
      const r = viewRange(view, date, { weekStart, agendaDays });
      assert.equal(r.to - r.from, days * DAY, `${view} length at ${fmt(date)}`);
      assert.ok(r.from <= date && date < r.to, `${view} holds ${fmt(date)}`);
      assert.equal(r.from % DAY, 0, `${view} starts at midnight`);
    }
    assert.equal(viewRange('week', date, { weekStart }).from, startOfWeek(date, weekStart));
    assert.equal(viewRange('resource-week', date, { weekStart }).from, startOfWeek(date, weekStart));
    assert.equal(viewRange('week-agenda', date, { weekStart }).from, startOfWeek(date, weekStart), 'the week agenda shows the week');
    assert.equal(viewRange('day-timeline', date, { weekStart }).from, startOfWeek(date, weekStart), 'the day timeline rows are the week');
  }
});

test('stepping a view forward then back returns the same range; month steps clamp the day', () => {
  const rand = prng(11);
  for (let i = 0; i < 2000; i++) {
    const date = (at('2026-01-01') + int(rand, -4000, 4000) * DAY + int(rand, 0, 23) * HOUR) as WallTime;
    for (const view of ['day', 'week', 'week-agenda', 'day-timeline', 'month', 'grid', 'agenda', 'resource-day', 'resource-week', 'units'] as const) {
      const fwd = stepDate(view, date, 1);
      assert.deepEqual(viewRange(view, stepDate(view, fwd, -1)), viewRange(view, date), `${view} ${fmt(date)}`);
      if (view === 'month') {
        const a = wallFields(date);
        const b = wallFields(fwd);
        assert.equal((b.year * 12 + b.month) - (a.year * 12 + a.month), 1, `next month of ${fmt(date)}`);
        assert.equal(b.day, Math.min(a.day, new Date(Date.UTC(b.year, b.month, 0)).getUTCDate()), `clamped day of ${fmt(date)}`);
        assert.equal(fwd % DAY, date % DAY, 'time of day kept');
      } else {
        assert.deepEqual(viewRange(view, fwd).from, viewRange(view, date).to, `${view} next starts where this ends`);
      }
    }
  }
  assert.equal(fmt(stepDate('month', at('2024-01-31'), 1)), '2024-02-29 00:00');
  assert.equal(fmt(stepDate('month', at('2025-03-31'), -1)), '2025-02-28 00:00');
});

test('the year view shows January 1 up to the next January 1 and steps by years, the day clamped', () => {
  const r = viewRange('year', at('2026-03-04 10:00'));
  assert.equal(`${fmt(r.from)} ~ ${fmt(r.to)}`, '2026-01-01 00:00 ~ 2027-01-01 00:00');
  assert.equal(fmt(stepDate('year', at('2026-03-04 10:00'), 1)), '2027-03-04 10:00');
  assert.equal(fmt(stepDate('year', at('2024-02-29 08:00'), -1)), '2023-02-28 08:00');
});

test('the grid view lists its calendar month as [first day, next first day) and steps by months', () => {
  const r = viewRange('grid', at('2026-12-31 22:00'));
  assert.equal(`${fmt(r.from)} ~ ${fmt(r.to)}`, '2026-12-01 00:00 ~ 2027-01-01 00:00');
  assert.equal(fmt(stepDate('grid', at('2026-12-31 22:00'), 1)), '2027-01-31 22:00');
  assert.equal(fmt(stepDate('grid', at('2024-03-31 08:00'), -1)), '2024-02-29 08:00');
});

test('Gregorian year steps keep the month and clamp the day, at every month of random dates', () => {
  const rand = prng(13);
  for (let i = 0; i < 2000; i++) {
    const date = (at('2026-01-01') + int(rand, -4000, 4000) * DAY + int(rand, 0, 23) * HOUR) as WallTime;
    for (const dir of [1, -1] as const) {
      const a = wallFields(date);
      const b = wallFields(stepDate('year', date, dir));
      assert.deepEqual([b.year, b.month, b.day], [a.year + dir, a.month, Math.min(a.day, new Date(Date.UTC(a.year + dir, a.month, 0)).getUTCDate())], `${fmt(date)} ${dir}`);
    }
  }
});

test('persian month, grid, and year views start and end where the Intl persian day and month parts turn to 1', () => {
  const parts = new Intl.DateTimeFormat('en-US', { calendar: 'persian', timeZone: 'UTC', numberingSystem: 'latn', year: 'numeric', month: 'numeric', day: 'numeric' });
  const part = (t: number) => Object.fromEntries(parts.formatToParts(t).map((p) => [p.type, Number(p.value)])) as Record<'year' | 'month' | 'day', number>;
  const o = { calendarSystem: 'persian', weekStart: 'SA' } as const;
  for (let t: number = at('2021-03-01'); t < at('2028-04-01'); t += DAY + 5 * HOUR) {
    const date = t as WallTime;
    const p = part(date);
    const grid = viewRange('grid', date, o);
    assert.deepEqual([part(grid.from).day, part(grid.from).month, part(grid.from).year], [1, p.month, p.year], `grid from ${fmt(date)}`);
    assert.deepEqual([part(grid.to).day, part(grid.to - DAY).month], [1, p.month], `grid to ${fmt(date)}`);
    const year = viewRange('year', date, o);
    assert.deepEqual([part(year.from).day, part(year.from).month, part(year.from).year, part(year.to).year, part(year.to).month], [1, 1, p.year, p.year + 1, 1], `year ${fmt(date)}`);
    const month = viewRange('month', date, o);
    assert.deepEqual([month.from, month.to], [startOfWeek(grid.from, 'SA'), startOfWeek((grid.to - DAY) as WallTime, 'SA') + 7 * DAY], `month ${fmt(date)}`);
    const weeks = monthGrid([], { date, ...o });
    assert.deepEqual([weeks[0]?.start, (weeks.at(-1)?.start ?? 0) + 7 * DAY], [month.from, month.to], `monthGrid ${fmt(date)}`);
    const nextDate = stepDate('month', date, 1, o);
    const nextGrid = viewRange('grid', nextDate, o);
    const next = part(nextDate);
    assert.deepEqual([next.month, next.day], [(p.month % 12) + 1, Math.min(p.day, (nextGrid.to - nextGrid.from) / DAY)], `next month of ${fmt(date)}`);
    const back = part(stepDate('year', date, -1, o));
    assert.deepEqual([back.year, back.month], [p.year - 1, p.month], `year before ${fmt(date)}`);
    assert.ok(back.day === p.day || (p.month === 12 && p.day === 30 && back.day === 29), `year before keeps the day of ${fmt(date)}`);
  }
});

test('an unknown calendarSystem throws RangeError', () => {
  assert.throws(() => viewRange('month', at('2026-03-04'), { calendarSystem: 'foo' }), RangeError);
});

test('a step that would leave the years 1 to 9999 keeps the date in every view; steps inside them still move', () => {
  // wallTime() maps years 0-99 to 1900-1999, so build the edge years with setUTCFullYear.
  const ymd = (y: number, m: number, d: number) => (new Date(0).setUTCFullYear(y, m - 1, d) + 10 * HOUR) as WallTime;
  const fourDays: SchedulerPeriod = (d) => ({ from: (Math.floor(d / DAY / 4) * 4 * DAY) as WallTime, to: ((Math.floor(d / DAY / 4) + 1) * 4 * DAY) as WallTime });
  const views: SchedulerView[] = ['day', 'week', 'week-agenda', 'day-timeline', 'month', 'grid', 'year', 'agenda', 'resource-day', 'resource-week', 'units', 'period'];
  const o = { period: fourDays };
  for (const view of views) {
    for (const [date, dir] of [[ymd(9999, 12, 31), 1], [ymd(1, 1, 1), -1]] as const) {
      assert.equal(fmt(stepDate(view, date, dir, o)), fmt(date), `${view} ${dir === 1 ? 'next' : 'previous'} at ${fmt(date)}`);
      assert.doesNotThrow(() => viewRange(view, stepDate(view, date, dir, o), o), `${view} range at ${fmt(date)}`);
    }
  }
  for (const view of ['month', 'grid', 'year'] as const) assert.equal(fmt(stepDate(view, ymd(9999, 12, 15), 1)), fmt(ymd(9999, 12, 15)), `${view} next in December 9999`);
  assert.equal(fmt(stepDate('month', ymd(9999, 12, 15), -1)), '9999-11-15 10:00');
  assert.equal(fmt(stepDate('year', ymd(9999, 12, 15), -1)), '9998-12-15 10:00');
  assert.equal(fmt(stepDate('month', ymd(1, 1, 15), 1)), '0001-02-15 10:00');
  assert.equal(fmt(stepDate('day', ymd(9999, 12, 30), 1)), '9999-12-31 10:00');
});

test('a step that would leave the contract range keeps the date in the persian, hebrew, and islamic-umalqura month, grid, and year views', () => {
  const ymd = (y: number, m: number, d: number) => (new Date(0).setUTCFullYear(y, m - 1, d) + 10 * HOUR) as WallTime;
  const renders = (view: SchedulerView, t: WallTime, o: { calendarSystem: string }): boolean => {
    try {
      viewRange(view, t, o);
      return true;
    } catch (e) {
      if (e instanceof RangeError) return false;
      throw e;
    }
  };
  for (const calendarSystem of ['persian', 'hebrew', 'islamic-umalqura']) {
    const o = { calendarSystem };
    for (const view of ['month', 'grid', 'year'] as const) {
      for (const [from, dir] of [[ymd(9999, 12, 31), 1], [ymd(1, 1, 1), -1]] as const) {
        // The last date toward this end whose view range lies in the contract range.
        let end = from;
        while (!renders(view, end, o)) end = (end - dir * DAY) as WallTime;
        const what = `${calendarSystem} ${view} ${dir === 1 ? 'next' : 'previous'}`;
        assert.equal(fmt(stepDate(view, end, dir, o)), fmt(end), `${what} at ${fmt(end)}`);
        for (let t = end; Math.abs(t - end) < 400 * DAY; t = (t - dir * DAY) as WallTime) {
          if (!renders(view, t, o)) continue;
          assert.ok(renders(view, stepDate(view, t, dir, o), o), `${what} at ${fmt(t)} shows`);
          const inward = stepDate(view, t, -dir as 1 | -1, o);
          assert.notEqual(fmt(inward), fmt(t), `${what}: the step away from the end at ${fmt(t)} moves`);
          assert.notDeepEqual(viewRange(view, inward, o), viewRange(view, t, o), `${what}: the step away from the end at ${fmt(t)} shows another range`);
        }
      }
    }
  }
});
