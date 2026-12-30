import assert from 'node:assert/strict';
import { test } from 'node:test';
import { occurrences, parseRule, toInstant, toWall, wallFields, wallTime, type Instant } from '@flowact/recurrence';
import { fmt, local } from './helpers.ts';

test('years 1, 50, 99 and 100 keep their number through wallTime, wallFields, toInstant and toWall', () => {
  for (const year of [1, 50, 99, 100]) {
    const wall = wallTime(year, 6, 15, 12, 30, 15);
    assert.deepEqual(wallFields(wall), { year, month: 6, day: 15, hour: 12, minute: 30, second: 15 });
    for (const zone of ['UTC', 'Asia/Seoul', 'America/New_York']) assert.equal(toWall(toInstant(wall, zone), zone), wall, `${year} ${zone}`);
  }
  assert.equal(toInstant(wallTime(1, 1, 1), 'UTC'), -62_135_596_800_000);
  assert.throws(() => wallTime(100, 2, 29), RangeError, '100 is not a leap year');
});

test('0001-01-01T00:00Z, which New York shows in year 0, reads as year 0', () => {
  assert.deepEqual(wallFields(toWall(-62_135_596_800_000 as Instant, 'America/New_York')), { year: 0, month: 12, day: 31, hour: 19, minute: 3, second: 58 });
});

test('a monthly last day rule crosses from year 99 into year 100', () => {
  const rule = parseRule('FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=4');
  assert.deepEqual([...occurrences({ start: local('00991130'), rule }, { from: local('00990101'), to: local('01010101') })].map(fmt), [
    '99-11-30 00:00',
    '99-12-31 00:00',
    '100-01-31 00:00',
    '100-02-28 00:00',
  ]);
});
