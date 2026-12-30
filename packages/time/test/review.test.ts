// Review findings: each failed before its fix.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { epochMs, isoDateTime, workUnits } from '@flowact/time';

const NY = 'America/New_York';

test('isoDateTime keeps the second 01:30 of a fall-back day when rewritten', () => {
  const raw = '2026-11-01T01:30:00-05:00';
  assert.equal(isoDateTime.format(isoDateTime.parse(raw, NY)!, NY, raw), raw);
});

test('epochMs keeps the second 01:30 of a fall-back day when rewritten', () => {
  const raw = Date.parse('2026-11-01T01:30:00-05:00');
  assert.equal(epochMs.format(epochMs.parse(raw, NY)!, NY, raw), raw);
});

test('workUnits.parse returns undefined for a non-string raw value instead of throwing', () => {
  const units = workUnits({ hoursPerDay: 8, daysPerWeek: 5 });
  assert.equal(units.parse(3 as unknown as string), undefined);
  assert.equal(units.parse(0 as unknown as string), undefined);
});

test('workUnits.format clamps a negative length to 0m', () => {
  assert.equal(workUnits({ hoursPerDay: 8, daysPerWeek: 5 }).format(-5, undefined), '0m');
});

test('epochMs.parse returns undefined for an integer outside the Date range', () => {
  assert.equal(epochMs.parse(9e15, 'UTC'), undefined);
  assert.equal(epochMs.parse('9007199254740991', 'UTC'), undefined);
});
