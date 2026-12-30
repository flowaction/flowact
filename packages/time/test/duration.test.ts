import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyDuration, milliseconds, seconds, workUnits } from '@flowact/time';

const jira = workUnits({ hoursPerDay: 8, daysPerWeek: 5 });

test('workUnits parses w d h m with spaces, joined, and decimals', () => {
  assert.equal(jira.parse('3d'), 3 * 8 * 60);
  assert.equal(jira.parse('1w 2d 4h 30m'), (5 * 8 + 2 * 8 + 4) * 60 + 30);
  assert.equal(jira.parse('2h30m'), 150);
  assert.equal(jira.parse('1.5h'), 90);
  assert.equal(jira.parse('0m'), 0);
  assert.equal(jira.parse('3x'), undefined);
  assert.equal(jira.parse('h'), undefined);
  assert.equal(jira.parse(''), null);
});

test('workUnits formats greedily without decimals', () => {
  assert.equal(jira.format(3 * 480, undefined), '3d');
  assert.equal(jira.format(480 * 7 + 270, undefined), '1w 2d 4h 30m');
  assert.equal(jira.format(0, undefined), '0m');
});

test('seconds and milliseconds keep the raw type', () => {
  assert.equal(seconds.parse(86400), 1440);
  assert.equal(seconds.format(1440, 86400), 86400);
  assert.equal(milliseconds.parse('10800000'), 180);
  assert.equal(milliseconds.format(180, '10800000'), '10800000');
  assert.equal(milliseconds.format(180, 57600000), 10800000);
  assert.equal(seconds.parse('x'), undefined);
  assert.equal(seconds.parse(null as unknown as number), null);
});

test('keyDuration reads minutes at a path and writes a copy', () => {
  const r = { t: { s: 86400 } };
  const f = keyDuration<typeof r>(['t', 's'], seconds, 'work');
  assert.equal(f.basis, 'work');
  assert.equal(f.read(r), 1440);
  assert.equal(f.write(r, 60).t.s, 3600);
  assert.equal(r.t.s, 86400);
});
