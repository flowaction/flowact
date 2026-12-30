import assert from 'node:assert/strict';
import { test } from 'node:test';
import { epochMs, isoDate, keyField, type TimeValue } from '@flowact/time';
import { axisOf, countScale, type AxisOptions } from '../../src/axis.ts';
import { bandGroups, bandScale, numberScale, pointScale, ScaleError, timeScale } from '../../src/plot/scale.ts';

const close = (actual: number, expected: number, message = '') => assert.ok(Math.abs(actual - expected) < 1e-9, `${message} ${actual} != ${expected}`);
const closeAll = (actual: readonly (number | undefined)[], expected: readonly number[], message = '') => {
  assert.equal(actual.length, expected.length, message);
  actual.forEach((v, i) => close(v!, expected[i]!, `${message} [${i}]`));
};
const reason = (r: ScaleError['reason']) => (e: unknown) => e instanceof ScaleError && e.reason === r;

test('linear scale widens to nice ticks, maps the domain onto the range and inverts it', () => {
  const s = numberScale({ domain: [3, 97], range: [0, 500], tickCount: 5 });
  assert.deepEqual(s.domain, [0, 100]);
  assert.deepEqual(s.ticks, [0, 20, 40, 60, 80, 100], 'step 10 needs 10 intervals, 20 is the first that fits 5');
  assert.equal(s.map(0), 0);
  assert.equal(s.map(50), 250);
  assert.equal(s.map(100), 500);
  assert.equal(s.map(150), 750, 'not clamped');
  assert.equal(s.invert(125), 25);
  assert.ok(Number.isNaN(s.map(Number.NaN)));
});

test('strict keeps the data ends and ticks only inside them', () => {
  const s = numberScale({ domain: [97, 3], range: [0, 500], tickCount: 5, domainLimit: 'strict' });
  assert.deepEqual(s.domain, [3, 97], 'either order in');
  assert.deepEqual(s.ticks, [20, 40, 60, 80]);
  assert.equal(s.map(3), 0);
  assert.equal(s.map(97), 500);
});

test('a high-to-low range reverses the axis', () => {
  const s = numberScale({ domain: [0, 100], range: [300, 0], tickCount: 5 });
  assert.equal(s.map(0), 300);
  assert.equal(s.map(100), 0);
  assert.equal(s.map(25), 225);
  assert.equal(s.invert(0), 100);
});

test('the default tick count allows one interval per 50 px', () => {
  assert.equal(numberScale({ domain: [0, 100], range: [0, 500] }).ticks.length, 11);
  assert.equal(numberScale({ domain: [0, 100], range: [0, 120] }).ticks.length, 3, '2 intervals: step 50');
  assert.equal(numberScale({ domain: [0, 100], range: [0, 10] }).ticks.length, 2, 'at least one interval');
});

test('decimal ticks are the decimals, without float tails', () => {
  assert.deepEqual(numberScale({ domain: [0, 0.7], range: [0, 700], tickCount: 7 }).ticks, [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]);
  const byInterval = numberScale({ domain: [0.05, 0.95], range: [0, 100], tickInterval: 0.1 });
  assert.deepEqual(byInterval.domain, [0, 1], 'nice widens to multiples of the interval');
  assert.deepEqual(byInterval.ticks, [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
});

test('the linear step from 0 is the count axis step for the same 4 lines', () => {
  for (let max = 4; max <= 5000; max++) {
    const s = numberScale({ domain: [0, max], range: [0, 200], tickCount: 4 });
    const { step, top } = countScale(max);
    assert.equal(s.domain[1], top, `max ${max}`);
    assert.equal(s.ticks[1]! - s.ticks[0]!, step, `max ${max}`);
  }
});

test('one value draws around it, and 0 draws from -1 to 1', () => {
  const s = numberScale({ domain: [5, 5], range: [0, 600], tickCount: 4 });
  assert.deepEqual(s.domain, [2, 8], '5 +- 2.5, nice to step 2');
  assert.equal(s.map(5), 300);
  assert.deepEqual(numberScale({ domain: [0, 0], range: [0, 100], domainLimit: 'strict' }).domain, [-1, 1]);
  assert.deepEqual(numberScale({ type: 'log', domain: [100, 100], range: [0, 100] }).domain, [10, 1000]);
});

test('non-finite input and impossible tick options are refused', () => {
  assert.throws(() => numberScale({ domain: [0, Number.NaN], range: [0, 1] }), reason('not-finite'));
  assert.throws(() => numberScale({ domain: [0, Number.POSITIVE_INFINITY], range: [0, 1] }), reason('not-finite'));
  assert.throws(() => numberScale({ domain: [0, 1], range: [0, Number.NaN] }), reason('not-finite'));
  assert.throws(() => numberScale({ domain: [0, 1], range: [0, 1], tickInterval: 0 }), reason('option'));
  assert.throws(() => bandScale({ domain: ['a'], range: [0, 1], gap: 1 }), reason('option'));
  assert.throws(() => pointScale({ domain: ['a'], range: [0, 1], padding: -1 }), reason('option'));
  assert.equal(numberScale({ domain: [0, 10], range: [0, 100], tickCount: Number.POSITIVE_INFINITY }).ticks.length, 2, 'an infinite count is 1');
  assert.throws(() => numberScale({ domain: [0, 1], range: [0, 1], tickInterval: 1e-6 }), reason('too-many-ticks'));
  assert.equal(numberScale({ domain: [0, 10], range: [0, 100], tickCount: 0 }).ticks.length, 2, 'count below 1 is 1');
});

test('log scale refuses a domain that touches zero', () => {
  assert.throws(() => numberScale({ type: 'log', domain: [0, 100], range: [0, 1] }), reason('log-domain'));
  assert.throws(() => numberScale({ type: 'log', domain: [-5, 100], range: [0, 1] }), reason('log-domain'));
  assert.throws(() => numberScale({ type: 'log', domain: [-100, -1], range: [0, 1] }), reason('log-domain'));
  assert.doesNotThrow(() => numberScale({ type: 'log', domain: [1e-9, 1], range: [0, 1] }));
});

test('log scale spaces powers of ten evenly and nices out to them', () => {
  const s = numberScale({ type: 'log', domain: [3, 700], range: [0, 300], tickCount: 5 });
  assert.deepEqual(s.domain, [1, 1000]);
  assert.deepEqual(s.ticks, [1, 10, 100, 1000], '1-2-5 would be 10 ticks, more than 6');
  close(s.map(10), 100);
  close(s.map(100), 200);
  close(s.invert(150), Math.sqrt(1000));
  assert.ok(Number.isNaN(s.map(0)));
  assert.ok(Number.isNaN(s.map(-1)));
  assert.deepEqual(numberScale({ type: 'log', domain: [1, 10], range: [0, 300], tickCount: 5 }).ticks, [1, 2, 5, 10], 'room for 1-2-5');
});

test('symlog maps 0 to 0 and is odd', () => {
  const s = numberScale({ type: 'symlog', domain: [-1000, 1000], range: [-100, 100], domainLimit: 'strict' });
  assert.equal(s.map(0), 0);
  for (const v of [0.5, 1, 9, 10, 99, 500, 1000]) {
    close(s.map(-v), -s.map(v), `${v}`);
    close(s.invert(s.map(v)), v, `${v} round trip`);
  }
  close(s.map(1000), 100);
  assert.ok(s.map(10) - s.map(1) < s.map(1) - s.map(0) + s.map(10), 'compresses large values');
  assert.deepEqual(s.ticks, [-1000, -10, 0, 10, 1000], '4 intervals: every second power down from 1000');
});

test('symlog nices to powers of ten and keeps linear ticks near 0', () => {
  assert.deepEqual(numberScale({ type: 'symlog', domain: [-3, 450], range: [0, 300] }).domain, [-10, 1000]);
  assert.deepEqual(numberScale({ type: 'symlog', domain: [0, 5], range: [0, 250] }).ticks, [0, 1, 2, 3, 4, 5]);
});

test('sqrt scale is the signed square root', () => {
  const s = numberScale({ type: 'sqrt', domain: [0, 100], range: [0, 10], domainLimit: 'strict' });
  assert.equal(s.map(25), 5);
  assert.equal(s.map(-25), -5);
  assert.equal(s.invert(5), 25);
  assert.equal(s.invert(-5), -25);
});

test('band scale splits the range by padding and keeps category order', () => {
  const s = bandScale({ domain: ['b', 'a', 'b', 'c'], range: [0, 320], gap: 0.2 });
  assert.deepEqual(s.domain, ['b', 'a', 'c'], 'a repeat keeps its first place');
  assert.equal(s.step, 100, '320 / (3 bands + one gap)');
  assert.equal(s.bandwidth, 80);
  closeAll(s.domain.map((c) => s.map(c)), [20, 120, 220], 'a gap before the first band');
  assert.equal(s.map('z'), undefined);
  assert.equal(s.invert(115), 'a', 'step cells run from mid gap to mid gap: a is [110, 210)');
  assert.equal(s.invert(109), 'b');
  assert.equal(s.invert(-50), 'b', 'nearest end past the range');
  assert.equal(s.invert(1000), 'c');
  assert.equal(s.invert(Number.NaN), undefined);
});

test('a reversed band range puts the first category at the high end', () => {
  const s = bandScale({ domain: ['a', 'b', 'c'], range: [320, 0] });
  assert.equal(s.step, -100);
  assert.equal(s.bandwidth, 80);
  closeAll(s.domain.map((c) => s.map(c)), [220, 120, 20], 'map is the lower px edge');
  assert.equal(s.invert(300), 'a');
});

test('an empty band or point domain maps nothing', () => {
  const band = bandScale<string>({ domain: [], range: [0, 100] });
  assert.equal(band.step, 0);
  assert.equal(band.invert(10), undefined);
  assert.equal(pointScale<string>({ domain: [], range: [0, 100] }).invert(10), undefined);
  assert.equal(pointScale<string>({ domain: [], range: [0, 100], padding: 0.5 }).step, 0);
});

test('point scale spaces categories evenly, padded at the ends', () => {
  const s = pointScale({ domain: ['a', 'b', 'c'], range: [0, 200] });
  assert.deepEqual(s.domain.map((c) => s.map(c)), [0, 100, 200]);
  assert.equal(s.invert(140), 'b');
  assert.equal(s.invert(160), 'c');
  const padded = pointScale({ domain: ['a', 'b', 'c'], range: [0, 300], padding: 0.5 });
  assert.deepEqual(padded.domain.map((c) => padded.map(c)), [50, 150, 250]);
  assert.equal(pointScale({ domain: ['only'], range: [0, 200] }).map('only'), 100, 'one point sits mid-range');
});

test('grouped band cells join neighbouring categories with one parent and tile the steps', () => {
  const s = bandScale({ domain: ['2025-Q3', '2025-Q4', '2026-Q1'], range: [0, 310], gap: 0.1 });
  const groups = bandGroups(s, (c) => c.slice(0, 4));
  assert.deepEqual(groups.map(({ key, first, last }) => ({ key, first, last })), [
    { key: '2025', first: 0, last: 1 },
    { key: '2026', first: 2, last: 2 },
  ]);
  closeAll(groups.flatMap((g) => [g.start, g.end]), [5, 205, 205, 305], 'half a gap in from each end, joined at mid gap');
  const split = bandScale({ domain: ['a1', 'b1', 'a2'], range: [0, 310], gap: 0.1 });
  assert.deepEqual(bandGroups(split, (c) => c[0]).map((g) => g.key), ['a', 'b', 'a'], 'only neighbours join');
});

const en: AxisOptions = { weekStart: 1, locale: 'en-US', calendarSystem: 'gregory' };
const instant = keyField<{ readonly at: number }>('at', epochMs);
const date = keyField<{ readonly on: string }>('on', isoDate);
const HOUR = 3_600_000;

test('time scale ticks equal axisOf ticks for the same range and zone', () => {
  for (const zone of ['America/New_York', 'UTC', 'Asia/Kolkata']) {
    const values: TimeValue[] = Array.from({ length: 30 }, (_, h) => instant.read({ at: Date.parse('2026-03-07T20:00:00Z') + h * HOUR }, zone)!);
    const axis = axisOf(values, 600, en)!;
    const s = timeScale(values, { ...en, range: [0, 600] })!;
    assert.deepEqual(s.ticks, axis.minor, zone);
    assert.deepEqual(s.major, axis.major, zone);
    assert.deepEqual(s.domain, { from: axis.from, to: axis.to }, zone);
    const moved = timeScale(values, { ...en, range: [100, 700] })!;
    assert.deepEqual(moved.ticks.map((t) => t.x), axis.minor.map((t) => t.x + 100), `${zone}: moved into the range`);
    assert.equal(moved.map(values[5]!.wall), axis.x(values[5]!.wall) + 100);
    assert.equal(moved.invert(moved.map(values[5]!.wall)), values[5]!.wall, `${zone}: round trip on whole minutes`);
    const rtl = timeScale(values, { ...en, range: [600, 0] })!;
    assert.deepEqual(rtl.ticks, axisOf(values, 600, { ...en, direction: 'rtl' })!.minor, `${zone}: a reversed range is rtl`);
  }
});

test('time scale over dates and over a given domain', () => {
  const days = ['2026-12-01', '2026-12-05'].map((on) => date.read({ on }, 'UTC')!);
  assert.deepEqual(timeScale(days, { ...en, range: [0, 400] })!.ticks, axisOf(days, 400, en)!.minor);
  const domain = { from: days[0]!.wall, to: days[1]!.wall };
  assert.deepEqual(timeScale([], { ...en, range: [0, 400], domain })!.ticks, axisOf([], 400, en, domain)!.minor);
  assert.equal(timeScale([], { ...en, range: [0, 400] }), undefined);
  assert.equal(timeScale(days, { ...en, range: [50, 50] }), undefined);
});
