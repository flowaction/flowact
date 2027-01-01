import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WallTime, Weekday } from '@flowact/recurrence';
import { agenda, monthGrid, startOfWeek, timeGrid, type Occurrence } from '@flowact/scheduler';
import { DAY, HOUR, MINUTE, at, fmt, int, pick, prng } from './helpers.ts';

const occ = (id: string, start: number, end: number, allDay = false): Occurrence => ({ id, start: start as WallTime, end: end as WallTime, allDay });

/** Independent of the layout code: does the occurrence show on day number `d`? */
const covers = (o: Occurrence, d: number) => (o.start < (d + 1) * DAY && o.end > d * DAY) || Math.floor(o.start / DAY) === d;

function randomOccurrences(rand: () => number, base: number, spanDays: number, n: number): Occurrence[] {
  return Array.from({ length: n }, (_, i) => {
    const start = base + int(rand, -2 * 96, (spanDays + 1) * 96) * 15 * MINUTE;
    const kind = rand();
    if (kind < 0.15) {
      const day = Math.floor(start / DAY) * DAY;
      return occ(`a${i}`, day, day + int(rand, 1, 9) * DAY, true);
    }
    if (kind < 0.25) return occ(`m${i}`, start, start + int(rand, 24, 24 * 12) * HOUR);
    return occ(`t${i}`, start, start + pick(rand, [0, 15, 30, 45, 60, 90, 120, 240, 600]) * MINUTE);
  });
}

test('startOfWeek honors the week start', () => {
  assert.equal(fmt(startOfWeek(at('2026-03-05 15:00'))), '2026-03-02 00:00');
  assert.equal(fmt(startOfWeek(at('2026-03-05 15:00'), 0)), '2026-03-01 00:00');
  assert.equal(fmt(startOfWeek(at('2026-03-01 00:00'), 1)), '2026-02-23 00:00');
  assert.throws(() => startOfWeek(at('2026-03-05'), 'MO' as never), RangeError, 'a weekday is a number');
  assert.throws(() => monthGrid([], { year: 2026, month: 3, hiddenWeekdays: ['SA' as never] }), RangeError);
});

test('time grid example: side by side within a cluster, split at midnight, all-day lanes', () => {
  const g = timeGrid(
    [
      occ('a', at('2026-03-02 09:00'), at('2026-03-02 11:00')),
      occ('b', at('2026-03-02 10:00'), at('2026-03-02 12:00')),
      occ('c', at('2026-03-02 11:00'), at('2026-03-02 11:30')),
      occ('d', at('2026-03-02 13:00'), at('2026-03-02 14:00')),
      occ('night', at('2026-03-02 23:00'), at('2026-03-03 01:00')),
      occ('trip', at('2026-03-01 12:00'), at('2026-03-04 12:00')),
      occ('holiday', at('2026-03-03'), at('2026-03-04'), true),
    ],
    { start: at('2026-03-02'), days: 2 },
  );
  const col = (d: number) => g.columns[d]!.map((i) => `${String(i.occurrence.id)} ${fmt(i.start).slice(11)}-${fmt(i.end).slice(11)} ${i.column}/${i.columns}`);
  assert.deepEqual(col(0), ['a 09:00-11:00 0/2', 'b 10:00-12:00 1/2', 'c 11:00-11:30 0/2', 'd 13:00-14:00 0/1', 'night 23:00-00:00 0/1']);
  assert.deepEqual(col(1), ['night 00:00-01:00 0/1']);
  assert.deepEqual(
    g.allDay.map((s) => `${String(s.occurrence.id)} ${s.day}+${s.span} lane ${s.lane}${s.continuesBefore ? ' <' : ''}${s.continuesAfter ? ' >' : ''}`),
    ['trip 0+2 lane 0 < >', 'holiday 1+1 lane 1'],
  );
  assert.equal(g.allDayLanes, 2);
});

test('time grid oracle: same-column items never overlap, overlapping items share a cluster, column count is the cluster max overlap', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const rand = prng(seed);
    const start = at('2026-03-02');
    const days = int(rand, 1, 7);
    const minDuration = pick(rand, [0, 15 * MINUTE, 30 * MINUTE]);
    const occs = randomOccurrences(rand, start, days, int(rand, 0, 60));
    const g = timeGrid(occs, { start, days, minDuration });
    const firstDay = Math.floor(start / DAY);

    const timed = occs.filter((o) => !o.allDay && o.end - o.start < DAY);
    for (let d = 0; d < days; d++) {
      const items = g.columns[d]!;
      const day = firstDay + d;
      const want = timed.filter((o) => covers(o, day)).map((o) => `${String(o.id)} ${fmt(Math.max(o.start, day * DAY))}..${fmt(Math.min(o.end, (day + 1) * DAY))}`);
      assert.deepEqual(items.map((i) => `${String(i.occurrence.id)} ${fmt(i.start)}..${fmt(i.end)}`).sort(), want.sort(), `seed ${seed} day ${d} coverage`);

      const vis = items.map((i) => [i.start, Math.max(i.end, i.start + Math.max(minDuration, 1))] as const);
      const meet = (a: number, b: number) => vis[a]![0] < vis[b]![1] && vis[b]![0] < vis[a]![1];
      // Clusters by brute force: connected components of the overlap graph.
      const comp = items.map((_, i) => i);
      const find = (i: number): number => (comp[i] === i ? i : (comp[i] = find(comp[i]!)));
      for (let a = 0; a < items.length; a++) {
        for (let b = a + 1; b < items.length; b++) {
          if (!meet(a, b)) continue;
          assert.notEqual(items[a]!.column, items[b]!.column, `seed ${seed} day ${d}: overlapping items share a column`);
          comp[find(a)] = find(b);
        }
      }
      // Max overlap per component by a sweep over start and end points.
      const maxOverlap = new Map<number, number>();
      const points = vis.flatMap(([s, e], i) => [[s, 1, i], [e, -1, i]] as const).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      const live = new Map<number, number>();
      for (const [, delta, i] of points) {
        const c = find(i);
        live.set(c, (live.get(c) ?? 0) + delta);
        maxOverlap.set(c, Math.max(maxOverlap.get(c) ?? 0, live.get(c)!));
      }
      items.forEach((it, i) => {
        assert.equal(it.columns, maxOverlap.get(find(i)), `seed ${seed} day ${d}: ${String(it.occurrence.id)} column count`);
        assert.ok(it.column >= 0 && it.column < it.columns, `seed ${seed}: column in range`);
      });

      // Capped layout against the uncapped one: a cluster wider than `max` keeps its first max - 1 columns and
      // moves the rest into one "+K" box in column max - 1 that no shown item of that column meets.
      const max = int(rand, 1, 5);
      const cg = timeGrid(occs, { start, days, minDuration, maxColumns: max });
      const id = (i: { occurrence: Occurrence; start: number }) => `${String(i.occurrence.id)}@${i.start}`;
      const shown = new Map(cg.columns[d]!.map((i) => [id(i), i]));
      const boxes = cg.more[d]!;
      const hiddenIn = new Map(boxes.flatMap((b, k) => b.items.map((i) => [id(i), k] as const)));
      assert.equal(shown.size + hiddenIn.size, items.length, `seed ${seed} day ${d}: every item shown or hidden once`);
      const boxOf = new Map<number, number>();
      items.forEach((it, i) => {
        const n = it.columns;
        const s = shown.get(id(it));
        if (n <= max || it.column < max - 1) {
          assert.deepEqual(s && [s.column, s.columns], [it.column, Math.min(n, max)], `seed ${seed} day ${d}: ${id(it)} shown`);
          return;
        }
        const k = hiddenIn.get(id(it));
        assert.ok(k !== undefined, `seed ${seed} day ${d}: ${id(it)} hidden`);
        assert.equal(boxOf.get(find(i)) ?? k, k, `seed ${seed} day ${d}: one box per cluster`);
        boxOf.set(find(i), k);
      });
      assert.equal(boxOf.size, boxes.length, `seed ${seed} day ${d}: no box without a capped cluster`);
      for (const b of boxes) {
        assert.deepEqual([b.column, b.columns], [max - 1, max]);
        const ends = b.items.map((i) => Math.max(i.end, i.start + Math.max(minDuration, 1)));
        assert.deepEqual([b.start, b.end], [Math.min(...b.items.map((i) => i.start)), Math.max(...ends)], `seed ${seed} day ${d}: box span`);
        for (const s of shown.values()) {
          const e = Math.max(s.end, s.start + Math.max(minDuration, 1));
          if (s.column === max - 1) assert.ok(e <= b.start || s.start >= b.end, `seed ${seed} day ${d}: ${id(s)} under a box`);
        }
      }
    }

    const untimed = occs.filter((o) => !timed.includes(o));
    for (const o of untimed) {
      const want = Array.from({ length: days }, (_, d) => d).filter((d) => covers(o, firstDay + d));
      const got = g.allDay.filter((s) => s.occurrence === o).flatMap((s) => Array.from({ length: s.span }, (_, k) => s.day + k));
      assert.deepEqual(got, want, `seed ${seed}: all-day ${String(o.id)} days`);
    }
    for (const a of g.allDay) for (const b of g.allDay) if (a !== b && a.lane === b.lane) assert.ok(a.day + a.span <= b.day || b.day + b.span <= a.day, `seed ${seed}: all-day lane overlap`);
    assert.equal(g.allDayLanes, g.allDay.reduce((n, s) => Math.max(n, s.lane + 1), 0));
  }
});

test('month grid oracle: segments cover each occurrence days exactly, lanes never overlap, visible plus "+N more" equals the cell total', () => {
  const weekdays: Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  for (let seed = 1; seed <= 300; seed++) {
    const rand = prng(seed);
    const year = int(rand, 2024, 2028);
    const month = int(rand, 1, 12);
    const weekStart = pick(rand, weekdays);
    const maxLanes = int(rand, 1, 5);
    const occs = randomOccurrences(rand, Date.UTC(year, month - 1, 1), 31, int(rand, 0, 80));
    const weeks = monthGrid(occs, { year, month, weekStart, maxLanes });

    const first = Date.UTC(year, month - 1, 1) / DAY;
    const last = Date.UTC(year, month, 1) / DAY - 1;
    const gridFirst = weeks[0]!.start / DAY;
    const gridLast = gridFirst + 7 * weeks.length - 1;
    assert.equal(weekdays[(gridFirst + 3) % 7], weekStart, `seed ${seed}: grid starts on the week start`);
    assert.ok(gridFirst <= first && first - gridFirst < 7 && gridLast >= last && gridLast - last < 7, `seed ${seed}: whole weeks around the month`);
    weeks.forEach((w, i) => assert.equal(w.start / DAY, gridFirst + 7 * i));

    const cells = (s: { day: number; span: number }, w: number) => Array.from({ length: s.span }, (_, k) => gridFirst + 7 * w + s.day + k);
    for (const o of occs) {
      const want: number[] = [];
      for (let d = gridFirst; d <= gridLast; d++) if (covers(o, d)) want.push(d);
      const got = weeks.flatMap((w, i) => w.segments.filter((s) => s.occurrence === o).flatMap((s) => cells(s, i)));
      assert.deepEqual(got, want, `seed ${seed}: ${String(o.id)} ${fmt(o.start)}..${fmt(o.end)}`);
    }
    weeks.forEach((w, i) => {
      for (const a of w.segments) {
        assert.equal(a.continuesBefore, covers(a.occurrence, gridFirst + 7 * i + a.day - 1));
        assert.equal(a.continuesAfter, covers(a.occurrence, gridFirst + 7 * i + a.day + a.span));
        for (const b of w.segments) if (a !== b && a.lane === b.lane) assert.ok(a.day + a.span <= b.day || b.day + b.span <= a.day, `seed ${seed}: lane overlap`);
      }
      for (let c = 0; c < 7; c++) {
        const total = occs.filter((o) => covers(o, gridFirst + 7 * i + c)).length;
        const visible = w.segments.filter((s) => s.day <= c && c < s.day + s.span && s.lane < maxLanes).length;
        assert.equal(visible + w.more[c]!, total, `seed ${seed} week ${i} cell ${c}`);
        assert.ok(visible <= maxLanes);
      }
    });
  }
});

test('agenda: days in order, each listing what covers it in start order', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const rand = prng(seed);
    const from = at('2026-03-02') + int(rand, 0, 23) * HOUR;
    const range = { from: from as WallTime, to: (from + int(rand, 1, 20) * DAY) as WallTime };
    const occs = randomOccurrences(rand, from, 20, int(rand, 0, 40));
    const days = agenda(occs, range);
    const want = [];
    for (let d = Math.floor(range.from / DAY); d < Math.ceil(range.to / DAY); d++) {
      const list = occs.filter((o) => covers(o, d)).sort((a, b) => a.start - b.start || b.end - a.end);
      if (list.length) want.push({ day: d * DAY, occurrences: list });
    }
    assert.deepEqual(days, want, `seed ${seed}`);
  }
});

const pickSeg = (s: { day: number; span: number; continuesBefore: boolean; continuesAfter: boolean } | undefined) =>
  s && { day: s.day, span: s.span, continuesBefore: s.continuesBefore, continuesAfter: s.continuesAfter };

test('hidden weekdays: segments are cut to shown days, hidden days get no items', () => {
  const g = timeGrid(
    [
      occ('fri-sun', at('2026-03-06'), at('2026-03-09'), true),
      occ('sat', at('2026-03-07'), at('2026-03-08'), true),
      occ('sat-timed', at('2026-03-07 09:00'), at('2026-03-07 10:00')),
      occ('tue-thu', at('2026-03-03'), at('2026-03-06'), true),
    ],
    { start: at('2026-03-02'), days: 7, hiddenWeekdays: [3, 6, 0] },
  );
  const seg = (id: string) => g.allDay.find((s) => s.occurrence.id === id);
  assert.deepEqual(pickSeg(seg('fri-sun')), { day: 4, span: 1, continuesBefore: false, continuesAfter: true });
  assert.deepEqual(pickSeg(seg('tue-thu')), { day: 1, span: 3, continuesBefore: false, continuesAfter: false });
  assert.equal(seg('sat'), undefined);
  assert.deepEqual(g.columns[5], []);

  const weeks = monthGrid([occ('fri-tue', at('2026-03-06'), at('2026-03-11'), true), occ('sun', at('2026-03-08'), at('2026-03-09'), true)], {
    year: 2026,
    month: 3,
    maxLanes: 0,
    hiddenWeekdays: [6, 0],
  });
  const week = (start: string) => weeks.find((w) => fmt(w.start) === start);
  assert.deepEqual(week('2026-03-02 00:00')?.segments.map(pickSeg), [{ day: 4, span: 1, continuesBefore: false, continuesAfter: true }]);
  assert.deepEqual(week('2026-03-02 00:00')?.more, [0, 0, 0, 0, 1, 0, 0]);
  assert.deepEqual(week('2026-03-09 00:00')?.segments.map(pickSeg), [{ day: 0, span: 2, continuesBefore: true, continuesAfter: false }]);
});

test('hours: parts are cut to the shown hours; a part wholly outside stands at the nearer edge, so nothing is hidden', () => {
  const min = 30 * MINUTE;
  const g = timeGrid(
    [
      occ('early', at('2026-03-02 06:00'), at('2026-03-02 06:30')),
      occ('dawn', at('2026-03-02 05:00'), at('2026-03-02 05:30')),
      occ('across', at('2026-03-02 06:00'), at('2026-03-02 08:00')),
      occ('late', at('2026-03-02 19:00'), at('2026-03-02 21:00')),
      occ('night', at('2026-03-02 22:00'), at('2026-03-03 01:00')),
      occ('due', at('2026-03-02 20:00'), at('2026-03-02 20:00')),
    ],
    { start: at('2026-03-02'), days: 2, minDuration: min, hours: { from: 7, to: 20 } },
  );
  const span = (d: number) => Object.fromEntries((g.columns[d] ?? []).map((i) => [i.occurrence.id, `${fmt(i.start)}-${fmt(i.end).slice(11)} ${i.column}/${i.columns}`]));
  assert.deepEqual(span(0), {
    across: '2026-03-02 07:00-08:00 0/3',
    dawn: '2026-03-02 07:00-07:00 1/3',
    early: '2026-03-02 07:00-07:00 2/3',
    late: '2026-03-02 19:00-20:00 0/3',
    due: '2026-03-02 19:30-19:30 1/3',
    night: '2026-03-02 19:30-19:30 2/3',
  });
  assert.deepEqual(span(1), { night: '2026-03-03 07:00-07:00 0/1' });
  const whole = timeGrid([occ('night', at('2026-03-02 22:00'), at('2026-03-03 01:00'))], { start: at('2026-03-02'), days: 2 });
  assert.deepEqual(whole.columns.map((c) => c.map((i) => `${fmt(i.start)}-${fmt(i.end)}`)), [['2026-03-02 22:00-2026-03-03 00:00'], ['2026-03-03 00:00-2026-03-03 01:00']], 'the whole day by default');
  for (const hours of [{ from: 20, to: 7 }, { from: 7, to: 7 }, { from: -1, to: 7 }, { from: 0, to: 25 }, { from: 7.5, to: 20 }]) {
    assert.throws(() => timeGrid([], { start: at('2026-03-02'), days: 1, hours }), RangeError, `${hours.from}-${hours.to}`);
  }
});

test('all-day segments past maxAllDayLanes count in allDayMore per day', () => {
  const occs = [
    occ('week', at('2026-03-02'), at('2026-03-07'), true),
    occ('mon-tue', at('2026-03-02'), at('2026-03-04'), true),
    occ('tue', at('2026-03-03'), at('2026-03-04'), true),
    occ('tue-wed', at('2026-03-03'), at('2026-03-05'), true),
    occ('sat', at('2026-03-07'), at('2026-03-08'), true),
    occ('trip', at('2026-03-05 12:00'), at('2026-03-07 12:00')),
  ];
  const g = timeGrid(occs, { start: at('2026-03-02'), days: 7, maxAllDayLanes: 2, hiddenWeekdays: [6, 0] });
  assert.deepEqual(
    g.allDay.map((s) => `${String(s.occurrence.id)} ${s.day}+${s.span} lane ${s.lane}`),
    ['week 0+5 lane 0', 'mon-tue 0+2 lane 1', 'tue-wed 1+2 lane 2', 'tue 1+1 lane 3', 'trip 3+2 lane 1'],
    'segments keep their lanes, hidden ones included',
  );
  assert.equal(g.allDayLanes, 4);
  assert.deepEqual(g.allDayMore, [0, 2, 1, 0, 0, 0, 0]);
  const all = timeGrid(occs, { start: at('2026-03-02'), days: 7 });
  assert.deepEqual(all.allDayMore, [0, 0, 0, 0, 0, 0, 0], 'no cap by default');
  assert.deepEqual(timeGrid(occs, { start: at('2026-03-02'), days: 7, maxAllDayLanes: 0 }).allDayMore, [2, 4, 2, 2, 2, 2, 0]);
});
