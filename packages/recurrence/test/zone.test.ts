import assert from 'node:assert/strict';
import { test } from 'node:test';
import { occurrences, parseRule, toInstant, toWall, type Instant } from '@flowact/recurrence';
import { fmt, local } from './helpers.ts';

const NY = 'America/New_York';
const utc = (instant: Instant) => new Date(instant).toISOString().slice(0, 16);

function daily(start: string, from: string, to: string): string[] {
  const rule = parseRule('FREQ=DAILY');
  return [...occurrences({ start: local(start), rule }, { from: local(from), to: local(to) })].map((w) => `${fmt(w)} -> ${utc(toInstant(w, NY))}Z`);
}

// Policy: RFC 5545 section 3.3.5 (https://www.rfc-editor.org/rfc/rfc5545#section-3.3.5).
test('02:30 daily in New York: the skipped March time moves forward by the gap; November 02:30 exists once', () => {
  assert.deepEqual(daily('20260301T023000', '20260307', '20260310'), [
    '2026-03-07 02:30 -> 2026-03-07T07:30Z',
    '2026-03-08 02:30 -> 2026-03-08T07:30Z',
    '2026-03-09 02:30 -> 2026-03-09T06:30Z',
  ]);
  assert.equal(fmt(toWall(toInstant(local('20260308T023000'), NY), NY)), '2026-03-08 03:30');
  assert.deepEqual(daily('20261025T023000', '20261031', '20261103'), [
    '2026-10-31 02:30 -> 2026-10-31T06:30Z',
    '2026-11-01 02:30 -> 2026-11-01T07:30Z',
    '2026-11-02 02:30 -> 2026-11-02T07:30Z',
  ]);
});

test('01:30 daily in New York: the repeated November time is its first (EDT) occurrence', () => {
  assert.deepEqual(daily('20261025T013000', '20261031', '20261103'), [
    '2026-10-31 01:30 -> 2026-10-31T05:30Z',
    '2026-11-01 01:30 -> 2026-11-01T05:30Z',
    '2026-11-02 01:30 -> 2026-11-02T06:30Z',
  ]);
});

test('the RFC 3.3.5 examples: 2007-11-04 01:30 is EDT, 2007-03-11 02:30 is 03:30 EDT', () => {
  assert.equal(utc(toInstant(local('20071104T013000'), NY)), '2007-11-04T05:30');
  assert.equal(utc(toInstant(local('20070311T023000'), NY)), '2007-03-11T07:30');
});

test('toInstant(toWall(t)) is t or, inside a repeated hour, the first instant showing the same wall time', () => {
  const H6 = 6 * 3_600_000;
  for (const zone of [NY, 'Europe/London', 'Australia/Lord_Howe', 'Asia/Kolkata', 'UTC']) {
    const offset = (t: number) => toWall(t as Instant, zone) - t;
    const probes: number[] = [];
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += H6) {
      probes.push(t);
      if (offset(t) !== offset(t + H6)) for (let u = t - H6; u < t + 2 * H6; u += 15 * 60_000) probes.push(u);
    }
    for (const t of probes) {
      const wall = toWall(t as Instant, zone);
      const back = toInstant(wall, zone);
      assert.equal(toWall(back, zone), wall, `${zone} ${utc(t as Instant)}`);
      assert.ok(back === t || (back < t && t - back <= 3_600_000), `${zone} ${utc(t as Instant)} came back as ${utc(back)}`);
    }
  }
});

test('a UTC UNTIL needs a zone', () => {
  const rule = parseRule('FREQ=DAILY;UNTIL=20260110T000000Z');
  assert.throws(() => [...occurrences({ start: local('20260101'), rule }, { from: local('20260101'), to: local('20260201') })], RangeError);
});
