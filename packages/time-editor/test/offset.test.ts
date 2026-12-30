import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WallTime } from '@flowact/time';
import type { Instant } from '@flowact/recurrence';
import { offsetAt, resolve } from '../src/offset.ts';

const wall = (iso: string) => Date.parse(`${iso}Z`) as WallTime;
const offset = (iso: string, zone: string) => resolve(wall(iso), zone).offset;

test('offset of the zone at the entered wall time, following DST', () => {
  assert.equal(offset('2026-01-15T09:00', 'America/New_York'), '-05:00');
  assert.equal(offset('2026-07-15T09:00', 'America/New_York'), '-04:00');
  assert.equal(offset('2026-03-10T09:00', 'Asia/Seoul'), '+09:00');
  assert.equal(offset('2026-03-10T09:00', 'Asia/Kolkata'), '+05:30');
  assert.equal(offset('2026-03-10T09:00', 'UTC'), '+00:00');
  assert.equal(resolve(wall('2026-07-15T09:00'), 'America/New_York').wall, wall('2026-07-15T09:00'), 'a wall time the zone shows stays');
});

test('a wall time that occurs twice shows the first offset', () => {
  assert.equal(offset('2026-11-01T01:30', 'America/New_York'), '-04:00');
});

test('a wall time a DST gap skips resolves past the gap, with the offset there', () => {
  assert.deepEqual(resolve(wall('2026-03-08T02:30'), 'America/New_York'), { wall: wall('2026-03-08T03:30'), offset: '-04:00' });
});

test('the offset of another zone at an instant, as the original zone text shows it', () => {
  const at = Date.parse('2026-03-10T13:00Z') as Instant;
  assert.equal(offsetAt(at, 'America/New_York'), '-04:00', 'past the US change on 03-08');
  assert.equal(offsetAt(at, 'Europe/London'), '+00:00', 'before the UK change on 03-29');
  assert.equal(offsetAt(at, 'Asia/Kolkata'), '+05:30');
});
