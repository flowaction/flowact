import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timing } from '../../../tools/timing-gate.mjs';
import type { WallTime } from '@flowact/recurrence';
import { monthGrid, eventOccurrences, startOfWeek, timeGrid } from '@flowact/scheduler';
import { DAY, MINUTE, at, int, pick, prng, source, store, type Ev } from './helpers.ts';

const RULES = ['FREQ=DAILY', 'FREQ=WEEKLY;BYDAY=MO,WE,FR', 'FREQ=WEEKLY;INTERVAL=2', 'FREQ=MONTHLY;BYMONTHDAY=1,15', 'FREQ=MONTHLY;BYDAY=2TU', 'FREQ=DAILY;COUNT=30', 'FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261231T000000'];

/** 2,000 events, 20% recurring with DTSTART up to `back` days before the views, the rest within two months of them. */
function events(back: number): Ev[] {
  const rand = prng(42);
  const center = at('2026-03-15');
  return Array.from({ length: 2000 }, (_, i): Ev => {
    const recurring = i % 5 === 0;
    const day = center + (recurring ? -int(rand, 0, back) : int(rand, -60, 60)) * DAY;
    const start = (day + int(rand, 28, 80) * 15 * MINUTE) as WallTime;
    const allDay = !recurring && rand() < 0.1;
    if (allDay) return { id: `e${i}`, start: day as WallTime, end: (day + int(rand, 1, 4) * DAY) as WallTime, allDay };
    const end = (start + int(rand, 1, 8) * 15 * MINUTE) as WallTime;
    if (!recurring) return { id: `e${i}`, start, end };
    const exdate = [(start + 7 * DAY) as WallTime];
    return { id: `e${i}`, start, end, rrule: pick(rand, RULES), exdate };
  });
}

function median(run: () => number): { ms: number; count: number } {
  let count = run();
  const times: number[] = [];
  for (let k = 0; k < 15; k++) {
    const t0 = performance.now();
    count = run();
    times.push(performance.now() - t0);
  }
  return { ms: times.sort((a, b) => a - b)[7] as number, count };
}

for (const back of [28, 180]) {
  test(`2,000 events (20% recurring, DTSTART up to ${back} days back): occurrences plus week layout, and plus month layout`, () => {
    const src = source(store(events(back)));
    const week = startOfWeek(at('2026-03-18'));
    const w = median(() => {
      const occs = eventOccurrences(src, { from: week, to: (week + 7 * DAY) as WallTime });
      timeGrid(occs, { start: week, days: 7, minDuration: 15 * MINUTE });
      return occs.length;
    });
    const m = median(() => {
      const first = startOfWeek(at('2026-03-01'));
      const occs = eventOccurrences(src, { from: first, to: (first + 6 * 7 * DAY) as WallTime });
      monthGrid(occs, { year: 2026, month: 3, maxLanes: 3 });
      return occs.length;
    });
    console.log(`DTSTART <= ${back} days back. week: ${w.count} occurrences, median ${w.ms.toFixed(2)} ms; month: ${m.count} occurrences, median ${m.ms.toFixed(2)} ms`);
    assert.ok(w.count > 500 && m.count > 2000, 'windows hold enough occurrences to measure');
    // The budget is 10 ms each and an idle run takes about 4. Load alone has stretched it past 12x inside pnpm check,
    // so the bound only catches an order-of-magnitude regression; the printed medians are the measurement.
    // Expansion time grows with the days between DTSTART and the window (no skip-ahead in @flowact/recurrence).
    timing.ok(w.ms < 200 && m.ms < 200, `week ${w.ms} ms, month ${m.ms} ms`);
  });
}
