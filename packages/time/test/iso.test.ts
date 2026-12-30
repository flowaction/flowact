import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wallTime, type WallTime } from '@flowact/recurrence';
import { isoDate, isoDateTime } from '@flowact/time';

test('isoDate reads a calendar date as date-only midnight and writes it back', () => {
  const v = isoDate.parse('2026-11-27', 'Asia/Seoul')!;
  assert.deepEqual(v, { wall: wallTime(2026, 11, 27), dateOnly: true });
  assert.equal(isoDate.format(v, 'America/New_York', '2026-11-27'), '2026-11-27');
  assert.equal(isoDate.format({ wall: wallTime(2026, 11, 27, 15, 0), dateOnly: false }, 'UTC', undefined), '2026-11-27');
});

test('isoDate: empty is null, impossible dates are undefined', () => {
  assert.equal(isoDate.parse(null as unknown as string, 'UTC'), null);
  for (const s of ['2026-02-30', '2026-13-01', '26-11-27', '']) assert.equal(isoDate.parse(s, 'UTC'), s === '' ? null : undefined, s);
});

test('isoDateTime reads an offset time into the zone wall clock', () => {
  assert.deepEqual(isoDateTime.parse('2026-10-05T09:12:40.118+0100', 'Asia/Seoul'), { wall: wallTime(2026, 10, 5, 17, 12, 40) + 118, dateOnly: false });
});

test('isoDateTime: empty is null, malformed or impossible is undefined', () => {
  assert.equal(isoDateTime.parse('', 'UTC'), null);
  for (const s of ['2026-10-05 09:12:40+0100', '2026-02-30T00:00:00Z', '2026-10-05T25:00:00Z', '2026-10-05T09:12:40']) assert.equal(isoDateTime.parse(s, 'UTC'), undefined, s);
});

test('isoDateTime rewrite keeps notation: colon, fraction digits, Z', () => {
  const cases: [string, string][] = [
    ['2026-10-05T09:12:40.118+0100', 'Africa/Lagos'],
    ['2026-11-02T10:00:00.000+01:00', 'Africa/Lagos'],
    ['2026-11-09T23:50:12Z', 'Asia/Seoul'],
    ['2026-03-01T08:00:00.5+05:45', 'Asia/Kathmandu'],
    ['2026-03-01T08:00:00.123456-0330', 'America/St_Johns'],
    ['2026-03-01T08:00+09:00', 'Asia/Seoul'],
  ];
  for (const [raw, zone] of cases) assert.equal(isoDateTime.format(isoDateTime.parse(raw, zone)!, zone, raw), raw, raw);
});

test('isoDateTime in another zone keeps the instant and the notation', () => {
  const raw = '2026-10-05T09:12:40.118+0100';
  const out = isoDateTime.format(isoDateTime.parse(raw, 'Asia/Seoul')!, 'Asia/Seoul', raw);
  assert.equal(out, '2026-10-05T17:12:40.118+0900');
  assert.equal(Date.parse(out.replace(/([+-]\d\d)(\d\d)$/, '$1:$2')), Date.parse('2026-10-05T09:12:40.118+01:00'));
});

test('isoDateTime writes a skipped New York wall time per toInstant', () => {
  const out = isoDateTime.format({ wall: wallTime(2026, 3, 8, 2, 30), dateOnly: false }, 'America/New_York', '2026-03-01T00:00:00-05:00');
  assert.equal(out, '2026-03-08T03:30:00-04:00');
});

test('isoDateTime without prev writes seconds and a colon offset', () => {
  assert.equal(isoDateTime.format({ wall: wallTime(2026, 1, 2, 3, 4, 5), dateOnly: false }, 'UTC', undefined), '2026-01-02T03:04:05+00:00');
});

test('isoDateTime writes a date-only value as midnight in the zone', () => {
  assert.equal(isoDateTime.format({ wall: wallTime(2026, 1, 2) as WallTime, dateOnly: true }, 'Asia/Seoul', undefined), '2026-01-02T00:00:00+09:00');
});
