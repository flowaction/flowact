import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WallTime } from '@flowact/recurrence';
import { isoDate, isoDateTime, keyField, type TimeValue } from '@flowact/time';
import { calendarOf, HEAT, heatScale, readDays, type Calendar } from '../src/calendar.ts';
import type { RecordData } from '../src/chart.ts';

interface Item {
  readonly d?: string | null;
  readonly i?: string;
  readonly h?: number;
}
const date = keyField<Item>('d', isoDate);
const instant = keyField<Item>('i', isoDateTime);
const time = { read: (r: Item, zone: string) => (r.i === undefined ? date.read(r, zone) : instant.read(r, zone)) };
const data = (records: readonly Item[], more: Partial<RecordData<Item>> = {}): RecordData<Item> => ({ kind: 'records', records, time, shape: 'calendar', ...more });
const hours = (r: Item) => r.h ?? 0;
const en = { weekStart: 1, calendarSystem: 'gregory' };
const DAY = 86_400_000;
const WEEK = 7 * DAY;
const wall = (iso: string) => Date.parse(`${iso.length === 10 ? `${iso}T00:00` : iso}Z`) as WallTime;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const calendar = (d: RecordData<Item>, zone = 'UTC', options = en, shown?: { from: WallTime; to: WallTime }) => calendarOf(readDays(d, zone), options, shown)!;
/** Each day with a value: `date column,row sum`. */
const filled = (c: Calendar) => c.days.filter((d) => d.value !== null).map((d) => `${iso(d.from)} ${d.column},${d.row} ${d.value}`);

test('a value lands in the day of its wall clock in the zone; a date-only value lands in its date in every zone; an unreadable or empty time is left out', () => {
  // 2026-03-08T01:30-05:00 is 06:30 UTC; 2026-03-07T22:00-05:00 is 03:00 UTC on the 8th. Weeks start on Monday 2 March.
  const records: Item[] = [{ d: '2026-03-04' }, { i: '2026-03-08T01:30:00-05:00' }, { i: '2026-03-07T22:00:00-05:00' }, { d: 'nope' }, { d: null }, {}];
  const zones = {
    'Pacific/Honolulu': ['2026-03-04 0,2 1', '2026-03-07 0,5 2'],
    UTC: ['2026-03-04 0,2 1', '2026-03-08 0,6 2'],
    'Pacific/Kiritimati': ['2026-03-04 0,2 1', '2026-03-08 0,6 2'],
    'America/New_York': ['2026-03-04 0,2 1', '2026-03-07 0,5 1', '2026-03-08 0,6 1'],
  };
  for (const [zone, cells] of Object.entries(zones)) {
    const c = calendar(data(records), zone);
    assert.deepEqual(filled(c), cells, zone);
    assert.equal(c.count, 3, `${zone}: the unreadable, null and missing times count nowhere`);
    assert.equal(iso(c.start), '2026-03-02', zone);
  }
  const repeated = calendar(data([{ i: '2026-11-01T01:30:00-04:00' }, { i: '2026-11-01T01:30:00-05:00' }]), 'America/New_York');
  assert.deepEqual(filled(repeated), ['2026-11-01 0,6 2'], 'both instants of the repeated DST hour have one wall clock, so one day');
  const skipped = calendar(data([{ i: '2026-03-08T01:59:00-05:00' }, { i: '2026-03-08T03:00:00-04:00' }]), 'America/New_York');
  assert.deepEqual(filled(skipped), ['2026-03-08 0,6 2'], 'the 23-hour day is one cell');
});

test('rows are the 7 days from weekStart, columns are weeks, and only the days from the first value through the last are drawn', () => {
  const records = [{ d: '2026-03-01' }, { d: '2026-03-02' }, { d: '2026-03-14' }];
  const monday = calendar(data(records));
  assert.deepEqual([iso(monday.start), monday.weeks], ['2026-02-23', 3]);
  assert.deepEqual(filled(monday), ['2026-03-01 0,6 1', '2026-03-02 1,0 1', '2026-03-14 2,5 1'], 'Sunday is the last row');
  assert.deepEqual([monday.days.length, iso(monday.days[0]!.from), iso(monday.days.at(-1)!.from)], [14, '2026-03-01', '2026-03-14'], 'Feb 23 to 28 and Mar 15 are not drawn');
  assert.deepEqual([iso(monday.from), iso(monday.to)], ['2026-03-01', '2026-03-15'], 'half-open whole days');
  assert.deepEqual(monday.days.map((d) => d.from), Array.from({ length: 14 }, (_, i) => wall('2026-03-01') + i * DAY), 'days in date order');

  const sunday = calendar(data(records), 'UTC', { ...en, weekStart: 0 });
  assert.deepEqual([iso(sunday.start), sunday.weeks], ['2026-03-01', 2]);
  assert.deepEqual(filled(sunday), ['2026-03-01 0,0 1', '2026-03-02 0,1 1', '2026-03-14 1,6 1'], 'Sunday is the first row');

  const saturday = calendar(data(records), 'UTC', { ...en, weekStart: 6 });
  assert.deepEqual([iso(saturday.start), saturday.weeks], ['2026-02-28', 3]);
  assert.deepEqual(filled(saturday), ['2026-03-01 0,1 1', '2026-03-02 0,2 1', '2026-03-14 2,0 1']);
});

test('a day with no value is null, apart from a day whose values sum to 0; the sum is of amount, a count without it', () => {
  const records = [{ d: '2026-03-02', h: 1.5 }, { d: '2026-03-02', h: 2 }, { d: '2026-03-03', h: 0 }, { d: '2026-03-05', h: 4 }];
  const sums = calendar(data(records, { amount: hours }));
  assert.deepEqual(sums.days.map((d) => d.value), [3.5, 0, null, 4], 'Mar 3 holds a value of 0; Mar 4 holds none');
  assert.equal(sums.peak, 4);
  const residue = calendar(data([{ d: '2026-03-02', h: 1 / 60 }, { d: '2026-03-02', h: 549 / 60 }, { d: '2026-03-02', h: 50 / 60 }, { d: '2026-03-03', h: -0 }], { amount: hours }));
  assert.deepEqual(residue.days.map((d) => d.value), [10, 0], 'float residue (10.000000000000002) does not lift a sum over a level edge');
  assert.ok(Object.is(residue.days[1]!.value, 0), 'an amount of -0 sums to 0, not -0');
  const counts = calendar(data(records));
  assert.deepEqual(counts.days.map((d) => d.value), [2, 1, null, 1]);
  assert.equal(counts.peak, 2);
  assert.equal(counts.count, 4);
});

test('amount is read once per record with a time and must be a finite number of at least 0', () => {
  const read: Item[] = [];
  readDays(data([{ d: '2026-03-02', h: 1 }, { d: 'nope', h: Number.NaN }, { d: '2026-03-03', h: 2 }], { amount: (r) => (read.push(r), hours(r)) }), 'UTC');
  assert.deepEqual(read.map((r) => r.h), [1, 2], 'a record without a time is not read, so its amount is not checked');
  for (const h of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => readDays(data([{ d: '2026-03-02', h }], { amount: hours }), 'UTC'), RangeError, String(h));
  }
  assert.throws(() => readDays(data([{ d: '2026-03-02', h: 1e308 }, { d: '2026-03-03', h: 1e308 }], { amount: hours }), 'UTC'), RangeError, 'amounts that overflow');
  assert.throws(() => readDays(data([{ d: '2026-03-02', h: 1e300 }], { amount: hours }), 'UTC'), RangeError, 'a sum the rounding cannot keep finite');
});

test('a pressed range draws the whole days it meets and counts the values on them', () => {
  const records = [{ d: '2026-03-02' }, { d: '2026-03-03' }, { i: '2026-03-05T23:00:00Z' }, { d: '2026-03-09' }];
  const c = calendar(data(records), 'UTC', en, { from: wall('2026-03-03T12:00'), to: wall('2026-03-05T06:00') });
  assert.deepEqual([iso(c.from), iso(c.to), c.days.length], ['2026-03-03', '2026-03-06', 3], 'Mar 3 to 5, whole');
  assert.deepEqual(filled(c), ['2026-03-03 0,1 1', '2026-03-05 0,3 1']);
  assert.deepEqual([c.count, c.first?.wall, c.last?.wall], [2, wall('2026-03-03'), wall('2026-03-05T23:00')], 'the 23:00 value is on a drawn day, though after the range');
  const ending = calendar(data(records), 'UTC', en, { from: wall('2026-03-09'), to: wall('2026-03-11') });
  assert.deepEqual([iso(ending.from), iso(ending.to)], ['2026-03-09', '2026-03-11'], 'a range that ends at 00:00 does not draw that day');

  const none = calendar(data(records), 'UTC', en, { from: wall('2026-04-01'), to: wall('2026-05-01') });
  assert.deepEqual([none.count, none.first, none.days.length, none.peak], [0, undefined, 30, 0], 'a range without values still draws its days');
  assert.ok(none.days.every((d) => d.value === null));

  const long = calendar(data(records), 'UTC', en, { from: wall('2000-01-01'), to: wall('2030-01-01') });
  assert.deepEqual([long.days.length, long.weeks, long.count], [0, 0, 4], 'over 10,000 days draws no cell but still counts');
  assert.equal(calendarOf([], en), undefined, 'no values and no range: nothing to draw');
});

test('month and year labels sit in the week column holding their first day, in the calendar system', () => {
  const g = calendar(data([{ d: '2026-01-20' }, { d: '2026-03-10' }]));
  assert.deepEqual(g.months.map((m) => `${iso(m.start)} ${m.column}`), ['2026-01-01 0', '2026-02-01 1', '2026-03-01 5'], 'January began before the first day drawn, so it takes column 0');
  assert.deepEqual(g.years.map((m) => `${iso(m.start)} ${m.column}`), ['2026-01-01 0']);
  const turn = calendar(data([{ d: '2025-12-20' }, { d: '2026-01-10' }]));
  assert.deepEqual(turn.years.map((m) => `${iso(m.start)} ${m.column}`), ['2025-01-01 0', '2026-01-01 2']);

  const persian = calendar(data([{ d: '2026-10-01' }, { d: '2026-12-31' }]), 'Asia/Tehran', { weekStart: 6, calendarSystem: 'persian' });
  const day = new Intl.DateTimeFormat('en-US', { calendar: 'persian', day: 'numeric', timeZone: 'UTC' });
  const firsts: number[] = [];
  for (let t: number = wall('2026-10-01'); t < wall('2027-01-01'); t += DAY) if (day.format(t) === '1') firsts.push(t);
  assert.deepEqual(firsts.map(iso), ['2026-10-23', '2026-11-22', '2026-12-22'], '1 Aban, 1 Azar, 1 Dey, read through Intl');
  assert.deepEqual(persian.months.map((m) => m.start), [wall('2026-09-23'), ...firsts], 'Mehr began on Sep 23');
  assert.deepEqual(persian.months.map((m) => m.column), [0, ...firsts.map((t) => Math.floor((t - persian.start) / WEEK))]);
  assert.deepEqual(persian.years.map((m) => iso(m.start)), ['2026-03-21'], 'the year began on 1 Farvardin');
});

test('the color scale steps by 1, 2, 5, 10 ... in at most 4 levels up to the largest sum, the top level always darkest', () => {
  const scale = (peak: number) => {
    const s = heatScale(peak);
    return { step: s.step, slots: s.slots };
  };
  assert.deepEqual(scale(40), { step: 10, slots: [1, 2, 3, 4] });
  assert.deepEqual(scale(7), { step: 2, slots: [1, 2, 3, 4] });
  assert.deepEqual(scale(5), { step: 2, slots: [2, 3, 4] });
  assert.deepEqual(scale(3), { step: 1, slots: [2, 3, 4] });
  assert.deepEqual(scale(100), { step: 50, slots: [2, 4] });
  for (const peak of [1, 0.4]) assert.deepEqual(scale(peak), { step: 1, slots: [4] }, `the smallest top is 1: ${peak}`);
  assert.deepEqual(scale(0), { step: 1, slots: [1] }, 'with every sum 0 the one level is the lightest, so zeros never read as the most');
  const forty = heatScale(40);
  assert.deepEqual([0, 0.5, 10, 10.5, 20, 39, 40].map((v) => forty.level(v)), [1, 1, 1, 2, 2, 4, 4], 'a level holds sums above its lower bound up to its upper bound, level 1 holds 0 too');
});

test('the default ramp darkens in steps a reader without color vision still tells apart', () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const l = HEAT.map(luminance);
  assert.equal(l.length, 4);
  for (let i = 1; i < l.length; i++) assert.ok(contrast(l[i]!, l[i - 1]!) >= 1.5, `slot ${i + 1} is darker than slot ${i} by 1.5:1 or more`);
  assert.ok(contrast(l.at(-1)!, 1) >= 4.5, 'the darkest slot is 4.5:1 or more on white');
});

test('a value outside years 1 to 9999, or values over more than 10,000 days, throw RangeError', () => {
  const at = (...walls: number[]) => ({ kind: 'records', records: walls, time: { read: (w: number): TimeValue => ({ wall: w as WallTime, dateOnly: true }) }, shape: 'calendar' }) as RecordData<number>;
  assert.throws(() => readDays(at(wall('9999-12-31'), wall('9999-12-31') + DAY), 'UTC'), RangeError, 'year 10000');
  assert.throws(() => readDays(at(wall('0001-01-01') - DAY), 'UTC'), RangeError, 'before year 1');
  assert.equal(readDays(at(wall('0001-01-01'), wall('0001-01-01') + DAY), 'UTC').length, 2, 'year 1');
  assert.equal(readDays(at(wall('2000-01-01'), wall('2000-01-01') + 9_999 * DAY), 'UTC').length, 2, '10,000 days');
  assert.throws(() => readDays(at(wall('2000-01-01'), wall('2000-01-01') + 10_000 * DAY), 'UTC'), RangeError, '10,001 days');
  const early = readDays(at(wall('0001-01-05')), 'UTC');
  assert.equal(calendarOf(early, en)!.days.length, 1, 'a Gregorian year-1 day has its cells');
  assert.throws(() => calendarOf(early, { weekStart: 1, calendarSystem: 'persian' }), RangeError, 'its persian year began before buckets reach, so making the cells throws; createChart makes them before it mounts');
});
