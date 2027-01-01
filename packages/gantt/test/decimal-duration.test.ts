// Decimal work lengths and their reading back as the grid's work duration column reads typed or pasted text.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workUnits } from '@flowact/time';
import { parseDuration } from '@flowact/time-editor';
import { DEFAULT_MESSAGES, formatDecimalDuration, formatWorkDuration } from '../src/index.ts';

const readBack = (text: string, hoursPerDay: number): number => Math.round(workUnits({ hoursPerDay, daysPerWeek: 5 }).parse(text.replace(/^-/, '')) as number) * (text.startsWith('-') ? -1 : 1);

test('days and hours with the fewest decimals that keep the minute', () => {
  assert.deepEqual([720, 192, 600, 480, 2400, 487, 61, 1, 0, -240].map((m) => formatDecimalDuration(m, 'd')), ['1.5d', '0.4d', '1.25d', '1d', '5d', '1.015d', '0.127d', '0.002d', '0d', '-0.5d']);
  assert.deepEqual([135, 720, 90, 61, 1, 0, 150].map((m) => formatDecimalDuration(m, 'h')), ['2.25h', '12h', '1.5h', '1.02h', '0.02h', '0h', '2.5h']);
  assert.deepEqual([720, 1680].map((m) => formatDecimalDuration(m, 'd', 1440)), ['0.5d', '1.167d'], 'a day is minutesPerDay');
  assert.deepEqual([450, 675].map((m) => formatDecimalDuration(m, 'd', 450)), ['1d', '1.5d']);
});

test('a fraction of a minute rounds half away from zero first, and zero has no sign', () => {
  assert.deepEqual([719.5, 0.4, -0.4, -0.5, -1.5].map((m) => formatDecimalDuration(m, 'd')), ['1.5d', '0d', '0d', '-0.002d', '-0.004d']);
  assert.deepEqual([0.5, 29.5].map((m) => formatDecimalDuration(m, 'h')), ['0.02h', '0.5h']);
});

test('a length that is no finite number reads as no value, as a non-number cell does', () => {
  for (const unit of ['d', 'h'] as const) assert.deepEqual([NaN, Infinity, -Infinity].map((m) => formatDecimalDuration(m, unit)), ['', '', '']);
});

test('the text reads back as the same whole minutes for every length up to 30 work days', () => {
  for (const hoursPerDay of [8, 7.5, 24])
    for (const unit of ['d', 'h'] as const)
      for (let m = -480; m <= 30 * hoursPerDay * 60; m++) {
        const text = formatDecimalDuration(m, unit, hoursPerDay * 60);
        assert.equal(readBack(text, hoursPerDay), m, `${m} as ${text}, ${hoursPerDay}h day`);
        assert.match(text, /^-?\d+(\.\d{0,3}[1-9])?[dh]$/, 'no trailing zero, four decimals at most');
      }
});

test('the unit notation stays as it was', () => {
  assert.deepEqual([0, 61, 487, 720, -90].map((m) => formatWorkDuration(m)), ['0m', '1h 1m', '1d 7m', '1d 4h', '-1h 30m']);
  const bar = { name: 'A', kind: 'task', start: 0, end: 0, duration: 720 } as Parameters<typeof DEFAULT_MESSAGES.bar>[0];
  assert.match(DEFAULT_MESSAGES.bar(bar), /, duration 1d 4h$/);
  assert.deepEqual(DEFAULT_MESSAGES.units, { w: 'w', d: 'd', h: 'h', m: 'm' });
});

const WORDS = { w: 'wk', d: 'day', h: 'hr', m: 'min' };

test('both notations write the letters of the message table, and the text reads back with them', () => {
  assert.deepEqual([0, 61, 487, 720, -90].map((m) => formatWorkDuration(m, 480, WORDS)), ['0min', '1hr 1min', '1day 7min', '1day 4hr', '-1hr 30min']);
  assert.deepEqual([720, 487, 0, -240].map((m) => formatDecimalDuration(m, 'd', 480, WORDS)), ['1.5day', '1.015day', '0day', '-0.5day']);
  assert.deepEqual([135, 0].map((m) => formatDecimalDuration(m, 'h', 480, WORDS)), ['2.25hr', '0hr']);
  const basis = { basis: 'work', hoursPerDay: 8, daysPerWeek: 5 } as const;
  const back = (text: string): number => (parseDuration(text.replace(/^-/, ''), basis, WORDS) as number) * (text.startsWith('-') ? -1 : 1);
  for (let m = -480; m <= 30 * 480; m++) {
    for (const text of [formatWorkDuration(m, 480, WORDS), formatDecimalDuration(m, 'd', 480, WORDS), formatDecimalDuration(m, 'h', 480, WORDS)]) assert.equal(back(text), m, `${m} as ${text}`);
  }
});
