import { occurrences, parseRule, wallTime, type Recurrence, type WallRange, type WallTime } from '@flowact/recurrence';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

// Expansion cost over a short window in 2026: single rules by DTSTART, then a Scheduler-shaped view. Run: pnpm --filter @flowact/recurrence bench
// Each case runs until 7 timed runs or 10 s, at least 3 runs, after one warm-up. The count column must not
// change between commits; it is the work the timed region did.

const MONTH = { from: wallTime(2026, 3, 1), to: wallTime(2026, 4, 1), label: 'month' };
const WEEK = { from: wallTime(2026, 3, 2), to: wallTime(2026, 3, 9), label: 'week' };
const DAY_ = { from: wallTime(2026, 3, 2), to: wallTime(2026, 3, 3), label: 'day' };
const HOUR_ = { from: wallTime(2026, 3, 2, 9), to: wallTime(2026, 3, 2, 10), label: 'hour' };

const cases: [string, typeof MONTH][] = [
  ['FREQ=DAILY', MONTH],
  ['FREQ=DAILY;BYDAY=MO,WE,FR', MONTH],
  ['FREQ=DAILY;INTERVAL=3;BYHOUR=9,13;BYMINUTE=0,30', MONTH],
  ['FREQ=DAILY;UNTIL=20300101', MONTH],
  ['FREQ=WEEKLY;BYDAY=MO,WE,FR', MONTH],
  ['FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH;BYSETPOS=1', MONTH],
  ['FREQ=MONTHLY', MONTH],
  ['FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1', MONTH],
  ['FREQ=YEARLY;BYMONTH=3', MONTH],
  ['FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', MONTH],
  ['FREQ=YEARLY;BYWEEKNO=10,11;BYDAY=MO', MONTH],
  ['FREQ=HOURLY', DAY_],
  ['FREQ=HOURLY', WEEK],
  ['FREQ=HOURLY;INTERVAL=3;BYDAY=MO,TU,WE,TH,FR', WEEK],
  ['FREQ=MINUTELY', HOUR_],
  ['FREQ=MINUTELY', DAY_],
  ['FREQ=MINUTELY;INTERVAL=15;BYHOUR=9,10,11', WEEK],
  ['FREQ=DAILY;COUNT=30000', MONTH],
  ['FREQ=WEEKLY;COUNT=5000;BYDAY=MO,WE,FR', MONTH],
];

function measure(recurrences: readonly Recurrence[], window: WallRange) {
  const run = () => {
    let n = 0;
    for (const r of recurrences) for (const _ of occurrences(r, window)) n++;
    return n;
  };
  const count = run();
  const times: number[] = [];
  const t0 = performance.now();
  while (times.length < 7 && (times.length < 3 || performance.now() - t0 < 10_000)) {
    const t = performance.now();
    if (run() !== count) throw new Error('count changed between runs');
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  return { count, median: times[times.length >> 1]!, min: times[0]!, max: times.at(-1)!, runs: times.length };
}

const ms = (x: number) => (x < 10 ? x.toFixed(3) : x.toFixed(0));
const row = (label: string, from: string, window: { label: string } & WallRange, recurrences: readonly Recurrence[]) => {
  const r = measure(recurrences, window);
  console.log(`| ${label} | ${from} | ${window.label} | ${r.count} | ${ms(r.median)} | ${ms(r.min)} to ${ms(r.max)} | ${r.runs} |`);
};
console.log('| rule | DTSTART | window | count | median ms | range ms | runs |');
console.log('|---|---|---|---|---|---|---|');
for (const [text, window] of cases) {
  for (const year of [1970, 2025]) row(text, String(year), window, [{ start: wallTime(year, 1, 1, 9), rule: parseRule(text) }]);
}

// A Scheduler view: 2,000 events, every fifth one recurring, DTSTARTs 28 or 180 days before the view.
const SIX_WEEKS = { from: wallTime(2026, 2, 23), to: wallTime(2026, 4, 6), label: '6 weeks' };
const mix = [
  'FREQ=DAILY',
  'FREQ=WEEKLY;BYDAY=MO,WE,FR',
  'FREQ=WEEKLY;INTERVAL=2;BYDAY=TU',
  'FREQ=MONTHLY;BYMONTHDAY=15',
  'FREQ=MONTHLY;BYDAY=-1FR',
  'FREQ=DAILY;COUNT=300',
  'FREQ=WEEKLY;UNTIL=20261231;BYDAY=TH',
  'FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=5',
].map((text) => parseRule(text));
for (const window of [WEEK, SIX_WEEKS]) {
  const events = Array.from({ length: 2000 }, (_, i): Recurrence => {
    const hour = (8 + (i % 10)) * HOUR_MS;
    if (i % 5) return { start: (window.from + (i % 7) * DAY_MS + hour) as WallTime };
    const back = i % 10 ? 28 : 180;
    return { start: (window.from - back * DAY_MS + hour) as WallTime, rule: mix[(i / 5) % mix.length]! };
  });
  row('scheduler: 2,000 events, 400 recurring', '28 or 180 days back', window, events);
}
