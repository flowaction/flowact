import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TimeValue, WallTime } from '@flowact/time';
import { asKind, between, readRange } from '../src/range.ts';

const day = (d: number): TimeValue => ({ wall: Date.UTC(2026, 2, d) as WallTime, dateOnly: true });

test('a range reads both ends once neither is partly entered', () => {
  assert.deepEqual(readRange({ start: day(9), end: day(13) }), { start: day(9), end: day(13) });
  assert.deepEqual(readRange({ start: day(9), end: day(9) }), { start: day(9), end: day(9) }, 'a one-day range');
  assert.deepEqual(readRange({ start: null, end: day(13) }), { start: null, end: day(13) }, 'an open start');
  assert.deepEqual(readRange({ start: null, end: null }), { start: null, end: null });
  assert.equal(readRange({ start: undefined, end: day(13) }), undefined);
  assert.equal(readRange({ start: day(9), end: undefined }), undefined);
});

test('an end before the start reads undefined, so neither end is written', () => {
  assert.equal(readRange({ start: day(13), end: day(9) }), undefined, 'date-only by day');
  const at = (h: number, m = 0): TimeValue => ({ wall: Date.UTC(2026, 2, 9, h, m) as WallTime, dateOnly: false });
  assert.equal(readRange({ start: at(17), end: at(9) }), undefined, 'the same day, an earlier time');
  assert.deepEqual(readRange({ start: at(9), end: at(9) }), { start: at(9), end: at(9) }, 'a zero-length timed range');
});

test('a zoned range compares the instants its ends save', () => {
  const wall = (iso: string): TimeValue => ({ wall: Date.parse(`${iso}Z`) as WallTime, dateOnly: false });
  // 02:30 falls in the New York DST gap and saves as 03:30-04:00, after an end at 03:15.
  assert.equal(readRange({ start: wall('2026-03-08T02:30'), end: wall('2026-03-08T03:15') }, 'America/New_York'), undefined);
  assert.ok(readRange({ start: wall('2026-03-08T02:30'), end: wall('2026-03-08T03:15') }), 'a floating pair compares wall times');
  assert.ok(readRange({ start: wall('2026-03-08T01:30'), end: wall('2026-03-08T03:15') }, 'America/New_York'));
});

test('a value of the other kind takes the range kind by the inclusive end rule', () => {
  const at = (d: number, h = 0): TimeValue => ({ wall: Date.UTC(2026, 2, d, h) as WallTime, dateOnly: false });
  assert.deepEqual(asKind(at(4, 10), false, true), day(4), 'a timed start: its day');
  assert.deepEqual(asKind(at(4, 10), true, true), day(4), 'a timed end: its day');
  assert.deepEqual(asKind(at(5), true, true), day(4), 'a timed end at 00:00: the day before, its last day');
  assert.deepEqual(asKind(day(4), false, false), at(4), 'a date start: its 00:00');
  assert.deepEqual(asKind(day(4), true, false), at(5), 'an inclusive date end: the next 00:00');
  assert.deepEqual(asKind(day(4), true, true), day(4), 'a value of the range kind stays');
});

test('an end that still shows its converted value reads as given', () => {
  const given = { start: day(2), end: { wall: Date.UTC(2026, 2, 4, 10) as WallTime, dateOnly: false } };
  const shown = { start: day(2), end: day(4) };
  assert.deepEqual(readRange(shown, undefined, { given, shown }), given);
  assert.deepEqual(readRange({ start: day(2), end: day(6) }, undefined, { given, shown }), { start: day(2), end: day(6) }, 'an edited end');
  assert.deepEqual(readRange({ start: day(2), end: null }, undefined, { given, shown }), { start: day(2), end: null }, 'an emptied end');
});

test('a zoned range lasts the time between the instants it saves, a floating one between its wall times', () => {
  const at = (d: number, h: number): TimeValue => ({ wall: Date.UTC(2026, 2, d, h) as WallTime, dateOnly: false });
  const hours = (ms: number) => ms / 3_600_000;
  assert.equal(hours(between(at(8, 0), at(9, 0), 'America/New_York')), 23, 'the spring-forward day is 23 hours');
  assert.equal(hours(between(at(8, 0), at(9, 0))), 24, 'a floating day keeps 24 wall hours');
  assert.equal(hours(between(at(8, 2), at(8, 4), 'America/New_York')), 1, '02:00 in the gap saves as 03:00');
  assert.equal(between(day(9), day(13)) / 86_400_000, 4, 'date-only ends four days apart');
});
