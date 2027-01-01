import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyDuration, milliseconds, seconds, workUnits } from '@flowact/time';
import type { LagUnit } from '@flowact/scheduling';
import { formatDuration, formatElapsed, formatLag, formatSignedDuration, MAX_MINUTES, parseDuration, parseElapsed, parseLag, type DurationBasis, type LagText } from '../src/duration.ts';
import { createDurationEditor, DEFAULT_MESSAGES, type DurationUnits } from '../src/index.ts';

const work = (hoursPerDay: number): DurationBasis => ({ basis: 'work', hoursPerDay, daysPerWeek: 5 });
const elapsed: DurationBasis = { basis: 'elapsed' };
const WORDS: DurationUnits = { w: 'wk', d: 'day', h: 'hr', m: 'min' };
/** Spaces and dots in the letters, capitals in the hour and the minute. */
const DE: DurationUnits = { w: ' Wo.', d: ' T.', h: ' Std.', m: ' Min.' };
/** Day `h` is the English hour letter; week `mg` starts with the minute letter `m`. */
const ID: DurationUnits = { w: 'mg', d: 'h', h: 'j', m: 'm' };

test('the hours-per-day setting changes what the same work text means', () => {
  assert.equal(parseDuration('1d 4h', work(8)), 12 * 60);
  assert.equal(parseDuration('1d 4h', work(6)), 10 * 60);
  assert.equal(parseDuration('1w', work(6)), 30 * 60, 'a week is daysPerWeek work days');
});

test('work text takes w d h m in any spacing and case, with decimals', () => {
  assert.equal(parseDuration('1w 2d 4h 30m', work(8)), (40 + 16 + 4) * 60 + 30);
  assert.equal(parseDuration('2h30m', work(8)), 150);
  assert.equal(parseDuration(' 1D 4H ', work(8)), 12 * 60);
  assert.equal(parseDuration('1.5h', work(8)), 90);
  assert.equal(parseDuration('0m', work(8)), 0);
});

test('a comma before one or two digits is a decimal one, before three it is refused', () => {
  const work = { basis: 'work', hoursPerDay: 8 } as const;
  assert.equal(parseDuration('1,5d', work), 720);
  assert.equal(parseDuration('1w 0,25h', { ...work, daysPerWeek: 5 }), 2415);
  assert.equal(parseDuration('1,500h', work), undefined);
  assert.equal(parseDuration('1,h', work), undefined);
});

test('blank text reads null and text that is not a length reads undefined', () => {
  for (const basis of [work(8), elapsed]) {
    assert.equal(parseDuration('', basis), null);
    assert.equal(parseDuration('   ', basis), null);
    for (const text of ['4', 'h', '-1h', '1h 1x', 'P1DT4H', 'PT12H']) assert.equal(parseDuration(text, basis), undefined, text);
  }
});

test('clock-time text takes hours and minutes and refuses work days and weeks', () => {
  assert.equal(parseDuration('26h 30m', elapsed), 26 * 60 + 30);
  assert.equal(parseDuration('1.5h', elapsed), 90);
  assert.equal(parseDuration('1d', elapsed), undefined, 'a day of clock time reads as a work day too easily');
  assert.equal(parseDuration('1w 2h', elapsed), undefined);
});

test('typed text reads whole minutes, the smallest unit it shows and a work unit string writes', () => {
  assert.equal(parseDuration('20.4m', work(8)), 20);
  assert.equal(parseDuration('0.0001m', elapsed), 0, 'a 0.006 s length is no length a field keeps as written');
});

test('the longest length the editor takes writes as exact digits in every field unit', () => {
  assert.equal(parseDuration('2501999792h 59m', elapsed), MAX_MINUTES);
  const record = { ms: '0', s: 0, units: '0m' };
  let saved = keyDuration<typeof record>('ms', milliseconds, 'elapsed').write(record, MAX_MINUTES);
  saved = keyDuration<typeof record>('s', seconds, 'elapsed').write(saved, MAX_MINUTES);
  saved = keyDuration<typeof record>('units', workUnits({ hoursPerDay: 8, daysPerWeek: 5 }), 'work').write(saved, MAX_MINUTES);
  assert.deepEqual(saved, { ms: '9007199254740000', s: 9_007_199_254_740, units: '62549994w 4d 59m' });
});

test('a length shows in the units of its basis', () => {
  assert.equal(formatDuration(12 * 60, work(8)), '1d 4h');
  assert.equal(formatDuration(12 * 60, work(6)), '2d');
  assert.equal(formatDuration(26 * 60 + 30, elapsed), '26h 30m');
  assert.equal(formatDuration(60, elapsed), '1h');
  assert.equal(formatDuration(0, elapsed), '0m');
});

test('typed text saves through the field in the form the record was read in', () => {
  for (const hoursPerDay of [8, 6]) {
    const units = { hoursPerDay, daysPerWeek: 5 };
    const record = { estimate: '2d', estimateSeconds: 2 * hoursPerDay * 3600, estimateText: '57600' };
    const minutes = parseDuration('1d 4h', { basis: 'work', ...units }) as number;
    let saved = keyDuration<typeof record>('estimate', workUnits(units), 'work').write(record, minutes);
    saved = keyDuration<typeof record>('estimateSeconds', seconds, 'work').write(saved, minutes);
    saved = keyDuration<typeof record>('estimateText', seconds, 'work').write(saved, minutes);
    const total = (hoursPerDay + 4) * 3600;
    assert.deepEqual(saved, { estimate: '1d 4h', estimateSeconds: total, estimateText: String(total) }, `${hoursPerDay} h days`);
  }
});

test('a work day or week outside a calendar day or week is refused', () => {
  for (const [hoursPerDay, daysPerWeek] of [[0, 5], [25, 5], [8, 0], [8, 8], [Number.NaN, 5]] as const) {
    assert.throws(() => createDurationEditor({} as HTMLElement, { label: 'Estimate', value: null, basis: 'work', hoursPerDay, daysPerWeek }), RangeError);
  }
});

test('the default table holds the English letters, so a length shows and reads as before', () => {
  assert.deepEqual(DEFAULT_MESSAGES.units, { w: 'w', d: 'd', h: 'h', m: 'm' });
  assert.equal(formatDuration(2400 + 750, work(8), DEFAULT_MESSAGES.units), '1w 1d 4h 30m');
});

test('a length shows in the letters of the message table, one letter for every count', () => {
  assert.equal(formatDuration(2400 + 480 + 4 * 60 + 30, work(8), WORDS), '1wk 1day 4hr 30min');
  assert.equal(formatDuration(2 * 2400 + 2 * 480 + 2 * 60 + 2, work(8), WORDS), '2wk 2day 2hr 2min');
  assert.equal(formatDuration(26 * 60 + 30, elapsed, WORDS), '26hr 30min');
  assert.equal(formatDuration(0, work(8), WORDS), '0min');
  assert.equal(formatDuration(0, elapsed, WORDS), '0min');
  assert.equal(formatDuration(720, work(8), DE), '1 T. 4 Std.', 'whitespace in a letter shows');
});

test('unit letters outside ASCII show and read', () => {
  const units: DurationUnits = { w: '\uC8FC', d: '\uC77C', h: '\uC2DC\uAC04', m: '\uBD84' };
  assert.equal(formatDuration(720, work(8), units), '1\uC77C 4\uC2DC\uAC04');
  assert.equal(parseDuration('1.5\uC77C', work(8), units), 720);
  assert.equal(parseDuration('1\uC77C4\uC2DC\uAC04', work(8), units), 720);
});

test('typed text takes the table letters and the English letters, mixed, in any case and spacing', () => {
  assert.equal(parseDuration('1day 4hr', work(8), WORDS), 720);
  assert.equal(parseDuration('1d 4hr', work(8), WORDS), 720);
  assert.equal(parseDuration('1.5day', work(8), WORDS), 720);
  assert.equal(parseDuration('1wk2day', work(8), WORDS), 2400 + 960);
  assert.equal(parseDuration('26hr 30min', elapsed, WORDS), 26 * 60 + 30);
  assert.equal(parseDuration('1 t. 4 STD.', work(8), DE), 720);
  assert.equal(parseDuration('1t.4std.', work(8), DE), 720, 'whitespace in a letter is not read');
  assert.equal(parseDuration('1.5t.', work(8), DE), 720, 'a dot after a unit letter is part of it');
  assert.equal(parseDuration('1day', elapsed, WORDS), undefined, 'a day of clock time, in the table letter too');
  assert.equal(parseDuration('1wk', elapsed, WORDS), undefined);
  for (const text of ['4', 'day', '-1hr', '1hr 1x', '1dayday', '1 day 4', 'P1DT4H']) assert.equal(parseDuration(text, work(8), WORDS), undefined, text);
});

test("a table letter that is another unit's English letter means the table unit, and a letter is read whole", () => {
  assert.equal(parseDuration('1h', work(8), ID), 480, 'h is the table day, not the English hour');
  assert.equal(parseDuration('1j 30m', work(8), ID), 90);
  assert.equal(parseDuration('2mg', work(8), ID), 2 * 2400, 'mg is the week, not m and then g');
  assert.equal(parseDuration('2mg 3m', work(8), ID), 2 * 2400 + 3);
  assert.equal(parseDuration('1d 1w', work(8), ID), 480 + 2400, 'an English letter no table letter takes still reads');
  assert.equal(parseDuration('1h', elapsed, ID), undefined, 'the table day in clock time');
  assert.equal(parseDuration('2j', elapsed, ID), 120);
  assert.equal(formatDuration(2400 + 480 + 90, work(8), ID), '1mg 1h 1j 30m');
});

test('shown table text reads back as the same whole minutes', () => {
  for (const units of [WORDS, DE, ID, DEFAULT_MESSAGES.units])
    for (const b of [work(8), work(6), elapsed])
      for (let m = 0; m <= 2 * 2400 + 600; m++) {
        const text = formatDuration(m, b, units);
        assert.equal(parseDuration(text, b, units), m, `${m} as ${text}`);
      }
});

test('a table whose shown text could not read back is refused', () => {
  const bad: DurationUnits[] = [{ ...WORDS, h: 'day' }, { w: 'w', d: 'D', h: 'd', m: 'm' }, { ...WORDS, m: '' }, { ...WORDS, m: ' ' }, { ...WORDS, d: 'day1' }, { ...WORDS, w: '.' }, { ...WORDS, h: '  ..' }];
  for (const units of bad) {
    assert.throws(() => parseDuration('1d', work(8), units), RangeError, JSON.stringify(units));
    assert.throws(() => formatDuration(480, work(8), units), RangeError, JSON.stringify(units));
  }
});

const DAY: LagText = { hoursPerDay: 8, daysPerWeek: 5 };
const KO: DurationUnits = { w: '주', d: '일', h: '시간', m: '분' };
/** A table whose hour letter already starts with the elapsed mark. */
const EH: DurationUnits = { w: 'w', d: 'd', h: 'eh', m: 'm' };

test('lag text reads work, elapsed and percent, and work wins where both could read it', () => {
  const read = (text: string, how: LagText = DAY) => parseLag(text, how);
  assert.deepEqual(read('+1d'), { lag: 480, lagUnit: 'work' });
  assert.deepEqual(read('-4h'), { lag: -240, lagUnit: 'work' });
  assert.deepEqual(read('1w'), { lag: 2400, lagUnit: 'work' }, 'a work week is daysPerWeek work days');
  assert.deepEqual(read('+24eh'), { lag: 1440, lagUnit: 'elapsed' });
  assert.deepEqual(read('+1ed'), { lag: 1440, lagUnit: 'elapsed' }, 'a clock day is 24 hours');
  assert.deepEqual(read('1ew'), { lag: 10080, lagUnit: 'elapsed' }, 'a clock week is 7 clock days');
  assert.deepEqual(read('-30em'), { lag: -30, lagUnit: 'elapsed' });
  assert.deepEqual(read('+1.5ed'), { lag: 2160, lagUnit: 'elapsed' });
  assert.deepEqual(read(' +1ED 2EH '), { lag: 1560, lagUnit: 'elapsed' }, 'case and spaces');
  assert.deepEqual(read('+50%'), { lag: 50, lagUnit: 'percent' });
  assert.deepEqual(read('-12.5%'), { lag: -12.5, lagUnit: 'percent' }, 'a percent lag takes a fraction');
  assert.deepEqual(read('+50 %'), { lag: 50, lagUnit: 'percent' });
  assert.equal(read(''), null);
  assert.equal(read('+'), null, 'a sign alone is blank');
  for (const bad of ['+1d 12eh', '50e%', '+5e', '+ed', '%', '+1%2', 'eh']) assert.equal(read(bad), undefined, bad);
  // The elapsed mark of the table, and the English `e` beside it. Work still wins where the text reads as work.
  const ko: LagText = { ...DAY, units: KO, elapsed: '경과' };
  assert.deepEqual(read('1경과일', ko), { lag: 1440, lagUnit: 'elapsed' });
  assert.deepEqual(read('1ed', ko), { lag: 1440, lagUnit: 'elapsed' }, 'the English form reads whatever the table says');
  assert.deepEqual(read('1일', ko), { lag: 480, lagUnit: 'work' });
  assert.deepEqual(read('1d', ko), { lag: 480, lagUnit: 'work' });
  // The table's hour letter is `eh`, so that text is a work hour and the elapsed hour carries the mark once more.
  assert.deepEqual(read('1eh', { ...DAY, units: EH }), { lag: 60, lagUnit: 'work' });
  assert.deepEqual(read('1eeh', { ...DAY, units: EH }), { lag: 60, lagUnit: 'elapsed' });
  assert.throws(() => read('1eh', { ...DAY, elapsed: ' ' }), RangeError, 'a blank mark could not be read back');
});

test('lag text writes what it reads back, in every unit and letter table', () => {
  assert.equal(formatLag({ lag: 0, lagUnit: 'work' }, DAY), '', 'no lag is empty text');
  assert.equal(formatLag({ lag: 0, lagUnit: 'percent' }, DAY), '');
  assert.equal(formatLag({ lag: 2400, lagUnit: 'work' }, DAY), '+5d', 'a work lag never writes weeks');
  assert.equal(formatLag({ lag: -90, lagUnit: 'work' }, DAY), '-1h 30m');
  assert.equal(formatLag({ lag: 2160, lagUnit: 'elapsed' }, DAY), '+1ed 12eh');
  assert.equal(formatLag({ lag: 2160, lagUnit: 'elapsed' }, { ...DAY, units: KO, elapsed: '경과' }), '+1경과일 12경과시간');
  assert.equal(formatLag({ lag: -12.5, lagUnit: 'percent' }, DAY), '-12.5%');
  const random = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x80000000);
  const next = random(20261223);
  const units: readonly LagUnit[] = ['work', 'elapsed', 'percent'];
  for (const how of [DAY, { ...DAY, units: KO, elapsed: '경과' }, { ...DAY, units: KO }, { ...DAY, units: EH }, { ...DAY, units: WORDS }, { ...DAY, units: DE }, { ...DAY, units: ID }]) {
    for (let k = 0; k < 3000; k++) {
      const lagUnit = units[k % 3]!;
      const lag = Math.round((next() - 0.5) * 30000) / (lagUnit === 'percent' ? 8 : 1) || 1;
      const text = formatLag({ lag, lagUnit }, how);
      assert.deepEqual(parseLag(text, how), { lag, lagUnit }, `${JSON.stringify(how.units)} ${text}`);
    }
  }
});

test('formatSignedDuration keeps a lead sign and writes no weeks', () => {
  assert.equal(formatSignedDuration(0), '0m');
  assert.equal(formatSignedDuration(-2400, 480), '-5d');
  assert.equal(formatSignedDuration(2400, 480, WORDS), '5day');
  assert.equal(formatSignedDuration(1500, 1440), '1d 1h');
});

test('an elapsed length shows and reads in Microsoft Project notation, in the mark of its table', () => {
  // https://learn.microsoft.com/en-us/office-project/xml-data-interchange/durationformat-element: em, eh, ed, ew.
  assert.equal(formatElapsed(1440), '1ed');
  assert.equal(formatElapsed(90), '1eh 30em');
  assert.equal(formatElapsed(0), '0em');
  assert.equal(formatElapsed(-10), '0em');
  assert.equal(parseElapsed('1ed'), 1440);
  assert.equal(parseElapsed('24eh'), 1440);
  assert.equal(parseElapsed('30em'), 30);
  assert.equal(parseElapsed('1ew'), 10_080);
  // A work length, blank text and a mixed length are no elapsed length.
  for (const text of ['1d', '', '1d 12eh', '50e%', '12']) assert.equal(parseElapsed(text), undefined, text);
  // The table's mark goes in front of the table's letters, and English `e` with the English letters reads as well.
  const how = { units: { w: 'W', d: 'T', h: 'S', m: 'M' }, elapsed: 'v' };
  assert.equal(formatElapsed(1440, how), '1vT');
  assert.equal(parseElapsed('1vT', how), 1440);
  assert.equal(parseElapsed('1ed', how), 1440);
  assert.equal(parseElapsed('1eT', how), undefined);
  // What `formatElapsed` writes always reads back, in either table.
  for (const minutes of [1, 59, 60, 1439, 1440, 10_081]) {
    assert.equal(parseElapsed(formatElapsed(minutes)), minutes, String(minutes));
    assert.equal(parseElapsed(formatElapsed(minutes, how), how), minutes, String(minutes));
  }
});
