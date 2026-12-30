// Period buckets.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toWall, type Instant, type WallRange, type WallTime } from '@flowact/recurrence';
import { bucketEnd, bucketStart, deriveBuckets, deriveRows, type BucketUnit } from '@flowact/data';

const DAY = 86_400_000;
const UNITS: readonly BucketUnit[] = ['day', 'week', 'month', 'quarter', 'year'];

/** Wall ms of a Gregorian date-time; years 0..99 stay literal. */
function w(year: number, month: number, day: number, hour = 0, minute = 0): WallTime {
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day);
  d.setUTCHours(hour, minute);
  return d.getTime() as WallTime;
}
const iso = (t: number): string => new Date(t).toISOString().replace(/:00\.000Z$/, '');
const at = (text: string): Instant => Date.parse(text) as Instant;

test('Gregorian cells of a leap day afternoon', () => {
  const t = w(2024, 2, 29, 15, 30); // a Thursday
  const cells = Object.fromEntries(UNITS.map((u) => [u, [iso(bucketStart(u, t)), iso(bucketEnd(u, t))]]));
  assert.deepEqual(cells, {
    day: ['2024-02-29T00:00', '2024-03-01T00:00'],
    week: ['2024-02-26T00:00', '2024-03-04T00:00'],
    month: ['2024-02-01T00:00', '2024-03-01T00:00'],
    quarter: ['2024-01-01T00:00', '2024-04-01T00:00'],
    year: ['2024-01-01T00:00', '2025-01-01T00:00'],
  });
});

test('weekStart picks the first weekday, 1 by default', () => {
  const t = w(2026, 11, 26, 12); // a Thursday
  assert.equal(iso(bucketStart('week', t)), '2026-11-23T00:00');
  assert.equal(iso(bucketStart('week', t, { weekStart: 0 })), '2026-11-22T00:00');
  assert.equal(iso(bucketStart('week', t, { weekStart: 4 })), '2026-11-26T00:00');
  assert.equal(iso(bucketEnd('week', t, { weekStart: 5 })), '2026-11-27T00:00');
  assert.equal(iso(bucketStart('week', w(1969, 12, 31), { weekStart: 6 })), '1969-12-27T00:00');
  for (const weekStart of [-1, 7, 1.5, Number.NaN]) assert.throws(() => bucketStart('day', t, { weekStart }), RangeError);
});

test('every unit and weekStart works for years 1 through 9999; the extreme edges are the range ends', () => {
  for (const unit of UNITS) {
    for (let weekStart = 0; weekStart < 7; weekStart++) {
      for (const t of [w(1, 1, 1), w(9999, 12, 31, 23, 59)]) {
        bucketStart(unit, t, { weekStart });
        bucketEnd(unit, t, { weekStart });
      }
    }
  }
  assert.equal(iso(bucketStart('week', w(1, 1, 1), { weekStart: 2 })), '0000-12-26T00:00');
  assert.equal(iso(bucketEnd('week', w(9999, 12, 31), { weekStart: 5 })), '+010000-01-07T00:00');
  assert.equal(iso(bucketEnd('year', w(9999, 6, 1))), '+010000-01-01T00:00');
  assert.throws(() => bucketStart('week', (w(0, 12, 26) - 1) as WallTime, { weekStart: 2 }), RangeError, 'previous cell of the earliest week');
  assert.throws(() => bucketEnd('year', w(10000, 1, 1)), RangeError);
  for (const t of [w(0, 12, 24, 23, 59), w(10000, 1, 8), Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => bucketStart('day', t as WallTime), RangeError);
  }
});

test('a calendar range covers whole cells; the last bucket of year 9999 ends at 10000-01-01', () => {
  const { kind, buckets } = deriveBuckets([], { time: () => null, by: { unit: 'month', range: { from: w(9999, 10, 15), to: w(9999, 12, 2) } } });
  assert.equal(kind, 'bucket');
  assert.deepEqual(
    buckets.map((b) => [iso(b.from), iso(b.to)]),
    [
      ['9999-10-01T00:00', '9999-11-01T00:00'],
      ['9999-11-01T00:00', '9999-12-01T00:00'],
      ['9999-12-01T00:00', '+010000-01-01T00:00'],
    ],
  );
  assert.deepEqual(deriveBuckets([], { time: () => null, by: { unit: 'day', range: { from: w(2026, 1, 1), to: w(2026, 1, 1) } } }).buckets, []);
  assert.throws(() => deriveBuckets([], { time: () => null, by: { unit: 'day', range: { from: w(2026, 1, 2), to: w(2026, 1, 1) } } }), RangeError);
});

test('DST transition days are one wall-clock day: 23 and 25 hours of instants all land in it', () => {
  const zone = 'America/New_York';
  for (const [date, hours] of [['2026-03-08', 23], ['2026-11-01', 25]] as const) {
    const startUtc = Date.parse(`${date}T00:00:00-05:00`) - (date === '2026-11-01' ? 3_600_000 : 0);
    const instants = Array.from({ length: hours }, (_, h) => (startUtc + h * 3_600_000 + 1_800_000) as Instant);
    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    const { buckets } = deriveBuckets(instants, {
      time: (i) => toWall(i, zone),
      by: { unit: 'day', range: { from: w(y, m, d - 1), to: w(y, m, d + 2) } },
    });
    assert.deepEqual(buckets.map((b) => b.count), [0, hours, 0], date);
    assert.equal(buckets[1]!.to - buckets[1]!.from, DAY);
  }
});

test('a date-only value lands in the same bucket in every zone; an instant follows the zone', () => {
  interface Item {
    readonly date?: string;
    readonly at?: Instant;
  }
  const dateOnly: Item = { date: '2026-03-08' };
  const instant: Item = { at: at('2026-03-08T23:30:00Z') };
  const day = (zone: string) =>
    deriveBuckets([dateOnly, instant], {
      time: (r) => (r.date ? (Date.parse(r.date) as WallTime) : r.at === undefined ? null : toWall(r.at, zone)),
      by: { unit: 'day', range: { from: w(2026, 3, 8), to: w(2026, 3, 10) } },
      aggregates: [{ key: 'dated', fn: 'count', value: (r) => (r.date ? 1 : null) }],
    }).buckets.map((b) => [b.count, b.aggregates.dated]);
  assert.deepEqual(day('UTC'), [[2, 1], [0, 0]]);
  assert.deepEqual(day('America/Los_Angeles'), [[2, 1], [0, 0]]);
  assert.deepEqual(day('Asia/Tokyo'), [[1, 1], [1, 0]]);
});

test('a floating value is grouped by its own wall clock', () => {
  const floating = ['2026-03-08T23:30', '2026-03-09T00:00'].map((s) => Date.parse(`${s}Z`) as WallTime);
  const { buckets } = deriveBuckets(floating, { time: (t) => t, by: { unit: 'day', range: { from: w(2026, 3, 8), to: w(2026, 3, 10) } } });
  assert.deepEqual(buckets.map((b) => b.count), [1, 1]);
});

interface Task {
  readonly at: WallTime | null;
  readonly cost: number | null;
  readonly owner: string | number | null;
}

test('aggregates per bucket; empty buckets stay with count and sum 0, min, max, avg null', () => {
  const tasks: Task[] = [
    { at: w(2026, 1, 5), cost: 4, owner: 'a' },
    { at: w(2026, 1, 20), cost: null, owner: 'a' },
    { at: w(2026, 1, 31, 23, 59), cost: 2, owner: 1 },
    { at: w(2026, 3, 1), cost: null, owner: '1' },
    { at: null, cost: 100, owner: 'z' },
  ];
  const seen: (readonly Task[])[] = [];
  const { buckets } = deriveBuckets(tasks, {
    time: (t) => t.at,
    by: { unit: 'month', range: { from: w(2026, 1, 1), to: w(2026, 4, 1) } },
    aggregates: [
      { key: 'sum', fn: 'sum', value: (t) => t.cost },
      { key: 'count', fn: 'count', value: (t) => t.cost },
      { key: 'min', fn: 'min', value: (t) => t.cost },
      { key: 'max', fn: 'max', value: (t) => t.cost },
      { key: 'avg', fn: 'avg', value: (t) => t.cost },
      { key: 'owners', fn: 'countUnique', value: (t) => t.owner },
      {
        key: 'custom',
        fn: (records) => {
          seen.push(records);
          return records.length ? records.length * 10 : null;
        },
      },
    ],
  });
  assert.deepEqual(
    buckets.map((b) => [b.count, b.aggregates]),
    [
      [3, { sum: 6, count: 2, min: 2, max: 4, avg: 3, owners: 2, custom: 30 }],
      [0, { sum: 0, count: 0, min: null, max: null, avg: null, owners: 0, custom: null }],
      [1, { sum: 0, count: 0, min: null, max: null, avg: null, owners: 1, custom: 10 }],
    ],
  );
  assert.deepEqual(seen, [tasks.slice(0, 3), [], [tasks[3]]], 'custom gets the bucket records in input order');
});

test('row group sums over no values stay null', () => {
  const record: { readonly cost: number | null } = { cost: null };
  const rows = deriveRows({ ids: () => ['x'], get: () => record }, { aggregates: [{ key: 'cost', fn: 'sum', value: (r) => r.cost }] });
  assert.deepEqual(rows.totals, { cost: null });
});

/** Deterministic PRNG so a failing range reproduces. */
function random(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648);
}

test('calendar buckets over random ranges: no overlap, no gap, each value in exactly one bucket', () => {
  const next = random(276);
  const span = w(9999, 12, 31) - w(1, 1, 1);
  for (let i = 0; i < 400; i++) {
    const unit = UNITS[i % UNITS.length]!;
    const weekStart = Math.floor(next() * 7);
    const from = (w(1, 1, 1) + Math.floor(next() * span)) as WallTime;
    const to = (from + Math.floor(next() * 400 * DAY)) as WallTime;
    const values = Array.from({ length: 20 }, () => (from - 40 * DAY + Math.floor(next() * (to - from + 80 * DAY))) as WallTime);
    const { buckets } = deriveBuckets(values, { time: (t) => t, by: { unit, weekStart, range: { from, to } } });
    const label = `${unit} ${weekStart} ${iso(from)}..${iso(to)}`;
    if (from === to) {
      assert.deepEqual(buckets, [], label);
      continue;
    }
    assert.ok(buckets[0]!.from <= from && buckets.at(-1)!.to >= to, label);
    buckets.forEach((b, j) => {
      assert.equal(bucketStart(unit, b.from, { weekStart }), b.from, label);
      assert.equal(bucketStart(unit, (b.to - 1) as WallTime, { weekStart }), b.from, label);
      if (j > 0) assert.equal(buckets[j - 1]!.to, b.from, label);
    });
    const covered = values.filter((t) => t >= buckets[0]!.from && t < buckets.at(-1)!.to).length;
    assert.equal(buckets.reduce((n, b) => n + b.count, 0), covered, label);
  }
});

test('consumer ranges become buckets as given; overlapping, unordered, or empty ranges throw', () => {
  const next = random(627);
  for (let i = 0; i < 200; i++) {
    const ranges: WallRange[] = [];
    let t = w(2026, 1, 1) + Math.floor(next() * 1000) * DAY;
    for (let k = 0; k < 1 + Math.floor(next() * 6); k++) {
      const from = (t + Math.floor(next() * 3) * DAY) as WallTime;
      const to = (from + (1 + Math.floor(next() * 14)) * DAY) as WallTime;
      ranges.push({ from, to });
      t = to;
    }
    const values = Array.from({ length: 30 }, () => (ranges[0]!.from - 2 * DAY + Math.floor(next() * (t - ranges[0]!.from + 4 * DAY))) as WallTime);
    const { buckets } = deriveBuckets(values, { time: (v) => v, by: { ranges } });
    assert.deepEqual(buckets.map(({ from, to }) => ({ from, to })), ranges);
    for (let j = 1; j < buckets.length; j++) assert.ok(buckets[j - 1]!.to <= buckets[j]!.from, 'no overlap');
    const inside = values.filter((v) => ranges.some((r) => r.from <= v && v < r.to)).length;
    assert.equal(buckets.reduce((n, b) => n + b.count, 0), inside, 'each value in at most one bucket, gaps in none');
  }
  const a = { from: w(2026, 1, 1), to: w(2026, 1, 8) };
  const b = { from: w(2026, 1, 5), to: w(2026, 1, 12) };
  const edges = deriveBuckets([a.from, a.to, (a.to - 1) as WallTime], { time: (v) => v, by: { ranges: [a] } });
  assert.equal(edges.buckets[0]!.count, 2, 'from is inside, to is outside');
  for (const ranges of [[a, b], [b, a], [{ from: a.from, to: a.from }]]) {
    assert.throws(() => deriveBuckets([], { time: () => null, by: { ranges } }), RangeError);
  }
});

/** Intl date parts of a wall time, read as the design (5.5) fixes them: en-US, UTC, Latin digits. */
function partsIn(calendar: string): (t: number) => Record<string, string> {
  const f = new Intl.DateTimeFormat('en-US', { calendar, timeZone: 'UTC', numberingSystem: 'latn', year: 'numeric', month: 'numeric', day: 'numeric' });
  return (t) => Object.fromEntries(f.formatToParts(t).map((p) => [p.type, p.value]));
}
const MIN = w(0, 12, 25);
const MAX = w(10000, 1, 8);

test('persian month cells match Intl parts across years 1 through 9999 (oracle: day by day walk)', () => {
  const parts = partsIn('persian');
  const o = { calendarSystem: 'persian' };
  const sameMonth = (a: number, b: number): boolean => parts(a).month === parts(b).month && parts(a).year === parts(b).year;
  let seed = 7;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const samples = [w(1, 1, 1), w(1, 1, 31), w(9999, 12, 1), w(9999, 12, 31, 23, 59)];
  for (let i = 0; i < 300; i++) samples.push((w(1, 1, 1) + Math.floor(random() * 3_651_695) * DAY + Math.floor(random() * DAY)) as WallTime);
  for (const t of samples) {
    const day = Math.floor(t / DAY) * DAY;
    let from = day;
    while (sameMonth(from - DAY, day)) from -= DAY;
    let to = day + DAY;
    while (sameMonth(to, day)) to += DAY;
    assert.equal(Number(parts(from).day), 1);
    if (from < MIN) assert.throws(() => bucketStart('month', t, o), RangeError, iso(t));
    else assert.equal(iso(bucketStart('month', t, o)), iso(from), iso(t));
    if (to >= MAX) assert.throws(() => bucketEnd('month', t, o), RangeError, iso(t));
    else assert.equal(iso(bucketEnd('month', t, o)), iso(to), iso(t));
  }
});

test('persian quarters and years start at months 1, 4, 7, 10 and 1; cells past the range ends throw', () => {
  const o = { calendarSystem: 'persian' };
  const t = w(2026, 1, 1);
  assert.deepEqual(
    (['month', 'quarter', 'year'] as const).map((u) => [iso(bucketStart(u, t, o)), iso(bucketEnd(u, t, o))]),
    [
      ['2025-12-22T00:00', '2026-01-21T00:00'],
      ['2025-12-22T00:00', '2026-03-21T00:00'],
      ['2025-03-21T00:00', '2026-03-21T00:00'],
    ],
  );
  assert.equal(iso(bucketStart('year', w(9999, 6, 1), o)), '9999-03-21T00:00');
  assert.throws(() => bucketEnd('year', w(9999, 6, 1), o), RangeError, 'persian year 9378 ends 10000-03-20');
  assert.throws(() => bucketStart('month', w(1, 1, 1), { calendarSystem: 'islamic-umalqura' }), RangeError, 'starts 0000-12-15');
});

test('japanese cells equal Gregorian from 1583 through 9999, across the 2019 era change', () => {
  const o = { calendarSystem: 'japanese' };
  let seed = 11;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const from = w(1583, 1, 1);
  const samples = [from, w(2019, 4, 30, 23, 59), w(2019, 5, 1), w(9999, 12, 31, 23, 59)];
  for (let i = 0; i < 500; i++) samples.push((from + Math.floor(random() * (w(9999, 12, 31) - from))) as WallTime);
  for (const t of samples) {
    for (const u of ['month', 'quarter', 'year'] as const) {
      assert.equal(bucketStart(u, t, o), bucketStart(u, t), `${u} start ${iso(t)}`);
      assert.equal(bucketEnd(u, t, o), bucketEnd(u, t), `${u} end ${iso(t)}`);
    }
  }
  assert.equal(iso(bucketStart('year', w(2019, 6, 1), o)), '2019-01-01T00:00');
  // Before the switch Intl's japanese dates are Julian, and October 1582 skips ten days.
  assert.equal(iso(bucketStart('month', w(1582, 10, 20), o)), '1582-10-11T00:00');
  assert.equal(iso(bucketEnd('month', w(1582, 10, 20), o)), '1582-11-01T00:00');
  assert.equal(iso(bucketStart('month', w(1000, 3, 15), o)), '1000-03-07T00:00');
});

test('hebrew years start at Tishri 1 and chinese, dangi years at month 1, leap months included', () => {
  const t = w(2026, 1, 1);
  assert.equal(iso(bucketStart('year', t, { calendarSystem: 'hebrew' })), '2025-09-23T00:00');
  assert.equal(iso(bucketEnd('year', t, { calendarSystem: 'hebrew' })), '2026-09-12T00:00');
  const parts = partsIn('chinese');
  for (const calendarSystem of ['chinese', 'dangi']) {
    const o = { calendarSystem };
    const end = bucketEnd('year', w(2025, 8, 1), o);
    assert.deepEqual([iso(bucketStart('year', w(2025, 8, 1), o)), iso(end)], ['2025-01-29T00:00', '2026-02-17T00:00']);
    const months: string[] = [];
    for (let s = bucketStart('year', w(2025, 8, 1), o); s < end; s = bucketEnd('month', s, o)) months.push(parts(s).month!);
    assert.deepEqual(months, ['1', '2', '3', '4', '5', '6', '6bis', '7', '8', '9', '10', '11', '12'], calendarSystem);
  }
});

test('calendar ids: Intl normalizes them, quarters need months 1 to 12, unknown ids throw regardless of t', () => {
  const t = w(2026, 5, 17, 9);
  for (const u of UNITS) {
    for (const calendarSystem of ['gregory', 'Gregory', 'iso8601']) assert.equal(bucketStart(u, t, { calendarSystem }), bucketStart(u, t), `${u} ${calendarSystem}`);
  }
  assert.equal(bucketStart('quarter', t, { calendarSystem: 'islamicc' }), bucketStart('quarter', t, { calendarSystem: 'islamic-civil' }));
  assert.equal(bucketStart('month', t, { calendarSystem: 'PERSIAN' }), bucketStart('month', t, { calendarSystem: 'persian' }));
  assert.equal(bucketStart('year', t, { calendarSystem: 'ethiopic-amete-alem' }), bucketStart('year', t, { calendarSystem: 'ethioaa' }));
  for (const u of ['day', 'week'] as const) assert.equal(bucketEnd(u, t, { calendarSystem: 'hebrew' }), bucketEnd(u, t), `${u} ignores the calendar`);
  for (const calendarSystem of ['hebrew', 'chinese', 'dangi', 'ethiopic', 'ethioaa', 'coptic']) {
    assert.throws(() => bucketStart('quarter', Number.NaN as WallTime, { calendarSystem }), /no quarters/, calendarSystem);
    assert.throws(() => bucketEnd('quarter', t, { calendarSystem }), /no quarters/, calendarSystem);
  }
  for (const calendarSystem of ['foo', 'x', 'gregorian']) assert.throws(() => bucketStart('day', t, { calendarSystem }), RangeError, calendarSystem);
});

test('persian month buckets of year 1404 start at Intl day 1 and group Gregorian ISO values unchanged', () => {
  interface Due {
    readonly due: string;
  }
  const o = { calendarSystem: 'persian' };
  const parts = partsIn('persian');
  const dues: Due[] = ['2025-03-20', '2025-03-21', '2025-04-20', '2025-04-21', '2026-03-20', '2026-03-21'].map((due) => ({ due }));
  const seen: string[][] = [];
  const range = { from: w(2025, 3, 21), to: w(2026, 3, 21) };
  const { buckets } = deriveBuckets(dues, {
    time: (r) => Date.parse(r.due) as WallTime,
    by: { unit: 'month', range, ...o },
    aggregates: [{ key: 'seen', fn: (records) => (seen.push(records.map((r) => r.due)), records.length) }],
  });
  const edges = ['2025-03-21', '2025-04-21', '2025-05-22', '2025-06-22', '2025-07-23', '2025-08-23', '2025-09-23', '2025-10-23', '2025-11-22', '2025-12-22', '2026-01-21', '2026-02-20', '2026-03-21'];
  assert.deepEqual(
    buckets.map((b) => [iso(b.from), iso(b.to)]),
    edges.slice(0, -1).map((e, i) => [`${e}T00:00`, `${edges[i + 1]}T00:00`]),
  );
  buckets.forEach((b, i) => {
    const { year, month, day } = parts(b.from);
    assert.deepEqual([year, month, day], ['1404', String(i + 1), '1'], iso(b.from));
    assert.equal(b.from, bucketStart('month', b.from, o), 'from is the bucketStart of its month');
    assert.equal(b.to, bucketEnd('month', b.from, o), 'to is the bucketEnd of its month');
  });
  assert.deepEqual(seen, [['2025-03-21', '2025-04-20'], ['2025-04-21'], [], [], [], [], [], [], [], [], [], ['2026-03-20']]);
  const quarters = deriveBuckets([], { time: () => null, by: { unit: 'quarter', range, ...o } }).buckets;
  assert.deepEqual(quarters.map((b) => iso(b.from)), ['2025-03-21', '2025-06-22', '2025-09-23', '2025-12-22'].map((d) => `${d}T00:00`));
  const years = deriveBuckets([], { time: () => null, by: { unit: 'year', range, ...o } }).buckets;
  assert.deepEqual(years.map((b) => [iso(b.from), iso(b.to)]), [['2025-03-21T00:00', '2026-03-21T00:00']]);
});

test('non-Gregorian buckets over random ranges: bucket edges at Intl day 1, no overlap, no gap', () => {
  const calendars = ['persian', 'islamic-umalqura', 'indian', 'japanese', 'buddhist', 'roc', 'hebrew', 'chinese', 'ethiopic', 'coptic'];
  const quartered = new Set(['persian', 'islamic-umalqura', 'indian', 'japanese', 'buddhist', 'roc']);
  const next = random(727);
  const lo = w(10, 1, 1);
  const span = w(9990, 1, 1) - lo;
  for (let i = 0; i < 300; i++) {
    const calendarSystem = calendars[i % calendars.length]!;
    const units = quartered.has(calendarSystem) ? (['month', 'quarter', 'year'] as const) : (['month', 'year'] as const);
    const unit = units[Math.floor(next() * units.length)]!;
    const o = { calendarSystem };
    const parts = partsIn(calendarSystem);
    const from = (lo + Math.floor(next() * span)) as WallTime;
    const to = (from + 1 + Math.floor(next() * 400 * DAY)) as WallTime;
    const values = Array.from({ length: 20 }, () => (from - 40 * DAY + Math.floor(next() * (to - from + 80 * DAY))) as WallTime);
    const { buckets } = deriveBuckets(values, { time: (t) => t, by: { unit, range: { from, to }, ...o } });
    const label = `${calendarSystem} ${unit} ${iso(from)}..${iso(to)}`;
    assert.ok(buckets[0]!.from <= from && buckets.at(-1)!.to >= to, label);
    buckets.forEach((b, j) => {
      assert.equal(parts(b.from).day, '1', label);
      assert.equal(bucketStart(unit, b.from, o), b.from, label);
      assert.equal(bucketStart(unit, (b.to - 1) as WallTime, o), b.from, label);
      assert.equal(bucketEnd(unit, b.from, o), b.to, label);
      if (j > 0) assert.equal(buckets[j - 1]!.to, b.from, label);
    });
    const covered = values.filter((t) => t >= buckets[0]!.from && t < buckets.at(-1)!.to).length;
    assert.equal(buckets.reduce((n, b) => n + b.count, 0), covered, label);
  }
});

test('japanese, buddhist, roc month buckets follow Intl Julian dates across October 1582 without a gap', () => {
  for (const calendarSystem of ['japanese', 'buddhist', 'roc']) {
    const { buckets } = deriveBuckets([w(1582, 10, 11), w(1582, 10, 31)], {
      time: (t) => t,
      by: { unit: 'month', range: { from: w(1582, 9, 11), to: w(1582, 12, 1) }, calendarSystem },
    });
    assert.deepEqual(
      buckets.map((b) => [iso(b.from), (b.to - b.from) / DAY, b.count]),
      [
        ['1582-09-11T00:00', 30, 0],
        ['1582-10-11T00:00', 21, 2],
        ['1582-11-01T00:00', 30, 0],
      ],
      calendarSystem,
    );
  }
});

test('calendar options throw on an empty range too', () => {
  const t = w(2026, 1, 1);
  for (const by of [{ unit: 'quarter', calendarSystem: 'hebrew' }, { unit: 'month', calendarSystem: 'foo' }, { unit: 'week', weekStart: 7 }] as const) {
    assert.throws(() => deriveBuckets([], { time: () => null, by: { ...by, range: { from: t, to: t } } }), RangeError, JSON.stringify(by));
  }
  assert.deepEqual(deriveBuckets([], { time: () => null, by: { unit: 'quarter', calendarSystem: 'persian', range: { from: t, to: t } } }).buckets, []);
});
