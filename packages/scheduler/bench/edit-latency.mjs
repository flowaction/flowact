// Time of one series-wide editOccurrence call, the cost of checking the moved rule by expansion.
//   node bench/edit-latency.mjs
import { createStore } from '@flowact/data';
import { wallTime } from '@flowact/recurrence';
import { editOccurrence, eventOccurrences } from '@flowact/scheduler';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const fields = { start: (r) => r.start, end: (r) => r.end, rrule: (r) => r.rrule };
const writer = { newId: () => 'n', write: (r, f) => ({ ...r, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) }) };

const cases = [
  ['FREQ=WEEKLY;BYDAY=MO,WE', DAY],
  ['FREQ=WEEKLY;BYDAY=MO,WE', HOUR],
  ['FREQ=MONTHLY;BYDAY=2TU', 7 * DAY],
  ['FREQ=MONTHLY;BYDAY=2TU', HOUR],
  ['FREQ=MONTHLY;BYDAY=2TU', DAY],
  ['FREQ=MONTHLY;BYMONTHDAY=10,20', DAY],
  ['FREQ=YEARLY;BYMONTH=3,4;BYDAY=FR', HOUR],
  ['FREQ=DAILY;BYMONTHDAY=1,15', HOUR],
];
for (const [rrule, delta] of cases) {
  const start = wallTime(2026, 3, 10, 9);
  const records = createStore({ getId: (r) => r.id, records: [{ id: 's', start, end: start + HOUR, rrule }] });
  const src = { records, fields };
  const [first] = eventOccurrences(src, { from: start, to: start + DAY });
  const runs = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    const out = editOccurrence(src, writer, first, 'all', (r) => ({ ...r, start: r.start + delta, end: r.end + delta }));
    runs.push([performance.now() - t0, Array.isArray(out) ? 'applied' : out.refused]);
  }
  runs.sort((a, b) => a[0] - b[0]);
  const [ms, result] = runs[2];
  console.log(`${rrule} +${delta / HOUR}h: ${result}, median ${ms.toFixed(1)} ms`);
}
