import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WallTime } from '@flowact/recurrence';
import { epochDayOf, minuteFromCivil, WorkCalendar, type DayHours } from '@flowact/scheduling';
import { isoDate, isoDateTime, keyField } from '@flowact/time';
import { countsOf, durationsOf, type DurationData } from '../src/histogram.ts';

interface Item {
  readonly s?: string | null;
  readonly e?: string | null;
}
const ny = 'America/New_York';
const wall = (iso: string) => Date.parse(`${iso}Z`) as WallTime;
const instants = (records: readonly Item[], more: Partial<DurationData<Item>> = {}): DurationData<Item> => ({
  kind: 'durations',
  records,
  start: keyField<Item>('s', isoDateTime),
  end: keyField<Item>('e', isoDateTime),
  bin: 60,
  ...more,
});
const minutes = (d: DurationData<Item>, zone = ny) => durationsOf(d, zone).values.map((v) => v.minutes);

// New York: 2026-03-08 is 23 hours long and 2026-11-01 25 hours, with 01:00 to 02:00 twice.
const records: readonly Item[] = [
  { s: '2026-11-02T09:00:00-05:00', e: '2026-11-03T09:00:00-05:00' },
  { s: '2026-03-07T12:00:00-05:00', e: '2026-03-08T12:00:00-04:00' },
  { s: '2026-10-31T12:00:00-04:00', e: '2026-11-01T12:00:00-05:00' },
  { s: '2026-11-01T01:50:00-04:00', e: '2026-11-01T01:10:00-05:00' },
  { s: '2026-11-05T10:00:00-05:00', e: '2026-11-04T10:00:00-05:00' },
  { s: '2026-11-02T09:00:00-05:00', e: null },
  { s: 'nope', e: '2026-11-02T09:00:00-05:00' },
  { s: '2026-11-02T09:00:30-05:00', e: '2026-11-02T09:30:00-05:00' },
];

test('wall measures the wall clock difference in the zone, elapsed the instant difference, across both DST days', () => {
  assert.deepEqual(minutes(instants(records)), [1440, 1440, 1440, 29.5], 'by default the wall clock: a day across DST is 1440 minutes, and the repeated-hour pair reads -40 and is left out');
  assert.deepEqual(minutes(instants(records, { measure: 'elapsed' })), [1440, 1380, 1500, 20, 29.5], 'the 23 and 25 hour days, and 20 minutes from 01:50 EDT to 01:10 EST');
  assert.deepEqual(minutes(instants(records, { measure: 'elapsed' }), 'UTC'), [1440, 1380, 1500, 20, 29.5], 'elapsed does not depend on the zone');
  assert.deepEqual(minutes(instants(records), 'UTC'), [1440, 1380, 1500, 20, 29.5], 'the UTC wall clock is the instant');
  assert.deepEqual(
    durationsOf(instants(records), ny).values.map((v) => v.end),
    [wall('2026-11-03T09:00'), wall('2026-03-08T12:00'), wall('2026-11-01T12:00'), wall('2026-11-02T09:30')],
    'each end on the New York wall clock',
  );
});

test('a date-only value stands for its 00:00 in the zone', () => {
  const dates: DurationData<Item> = { kind: 'durations', records: [{ s: '2026-03-07', e: '2026-03-09' }], start: keyField<Item>('s', isoDate), end: keyField<Item>('e', isoDate), bin: 1440 };
  assert.deepEqual(minutes(dates), [2880], 'two wall clock days');
  assert.deepEqual(minutes({ ...dates, measure: 'elapsed' }), [2820], 'Mar 7 00:00 EST to Mar 9 00:00 EDT is 47 hours');
  assert.deepEqual(minutes({ ...dates, measure: 'elapsed' }, 'UTC'), [2880]);
});

test('bins are half-open from 0 through the bin of the longest duration; a pressed range counts the records that end in it', () => {
  const elapsed = durationsOf(instants(records, { measure: 'elapsed' }), ny);
  assert.equal(elapsed.bins, 26, 'hour bins through [1500, 1560)');
  const counts = countsOf(elapsed);
  assert.deepEqual(
    counts.flatMap((n, i) => (n > 0 ? [[i, n]] : [])),
    [
      [0, 2],
      [23, 1],
      [24, 1],
      [25, 1],
    ],
    '20 and 29.5 in [0, 60), 1380 in [1380, 1440), 1440 starts its bin, 1500 in [1500, 1560)',
  );
  const days = durationsOf(instants(records, { bin: 1440 }), ny);
  assert.deepEqual([days.bins, countsOf(days)], [2, [1, 3]]);
  assert.deepEqual(countsOf(days, { from: wall('2026-11-01T00:00'), to: wall('2026-11-02T00:00') }), [0, 1], 'only the record ending at 12:00 Nov 1; the bins stay');
  assert.deepEqual(countsOf(days, { from: wall('2026-11-02T09:30'), to: wall('2026-11-03T09:00') }), [1, 0], 'a range is half-open on the end');
  const none = durationsOf(instants([{ s: null, e: null }]), ny);
  assert.deepEqual([none.bins, countsOf(none)], [0, []]);
});

const office: DayHours = [
  [480, 720],
  [780, 1020],
];
const thanksgiving = epochDayOf(minuteFromCivil({ year: 2026, month: 11, day: 26 }));
const calendar = new WorkCalendar({ week: [[], office, office, office, office, office, []], exceptions: [[thanksgiving, []]] });
const night = new WorkCalendar({ week: Array<DayHours>(7).fill([[0, 360]]) });

test('a work calendar measures its working minutes between the two wall clock minutes', () => {
  const pairs: readonly Item[] = [
    { s: '2026-03-06T16:00:00-05:00', e: '2026-03-09T09:30:00-04:00' },
    { s: '2026-11-25T16:00:00-05:00', e: '2026-11-27T09:00:00-05:00' },
    { s: '2026-11-02T08:00:59-05:00', e: '2026-11-02T08:01:00-05:00' },
  ];
  assert.deepEqual(minutes(instants(pairs, { measure: calendar })), [150, 120, 1], 'Fri 16-17 and Mon 8-9:30 across the DST weekend; Wed 16-17 and Fri 8-9 around the Thanksgiving holiday; whole minutes 08:00 to 08:01');
  const shift = instants([{ s: '2026-03-08T00:00:00-05:00', e: '2026-03-08T06:00:00-04:00' }], { measure: night });
  assert.deepEqual([minutes(shift), minutes({ ...shift, measure: 'elapsed' })], [[360], [300]], 'working minutes follow the wall clock as scheduling does, so the skipped hour of a 00:00-06:00 shift counts');
});

/** The New York wall clock minute of an instant, read with Intl and not through the chart's code. */
const nyMinute = (instant: number) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: ny, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
      .formatToParts(instant)
      .map((p) => [p.type, Number(p.value)]),
  );
  return minuteFromCivil({ year: parts.year!, month: parts.month!, day: parts.day!, hour: parts.hour!, minute: parts.minute! });
};

test('the work calendar distribution equals scheduling workBetween over pairs across both DST weekends and a holiday', () => {
  const pairs: { s: string; e: string; work: number }[] = [];
  for (const from of [Date.parse('2026-03-01T00:00:00Z'), Date.parse('2026-10-25T00:00:00Z'), Date.parse('2026-11-20T00:00:00Z')]) {
    for (let t = from; t < from + 14 * 86_400_000; t += 7 * 3_600_000 + 37 * 60_000 + 13_000) {
      for (const span of [41 * 60_000, 19 * 3_600_000, 3 * 86_400_000 + 5 * 3_600_000]) {
        pairs.push({ s: new Date(t).toISOString(), e: new Date(t + span).toISOString(), work: calendar.workBetween(nyMinute(t), nyMinute(t + span)) });
      }
    }
  }
  const data = instants(pairs, { measure: calendar, bin: 480 });
  assert.deepEqual(minutes(data), pairs.map((p) => p.work), `${pairs.length} pairs`);
  const counts = countsOf(durationsOf(data, ny));
  for (const [i, n] of counts.entries()) assert.equal(n, pairs.filter((p) => Math.floor(p.work / 480) === i).length, `working day bin ${i}`);
});

test('a bin that is not a finite number above 0, too many bins, or an unknown measure throws', () => {
  for (const bin of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) assert.throws(() => durationsOf(instants(records, { bin }), ny), RangeError, `bin ${bin}`);
  assert.doesNotThrow(() => durationsOf(instants(records, { bin: 0.15 }), ny), '1440 / 0.15 is 9,600 bins');
  assert.throws(() => durationsOf(instants(records, { bin: 0.1 }), ny), RangeError, '14,401 bins');
  assert.throws(() => durationsOf(instants(records, { measure: 'calendar' as 'wall' }), ny), RangeError);
  assert.doesNotThrow(() => durationsOf(instants([], { bin: 1e-9 }), ny), 'no values, no bins');
});
