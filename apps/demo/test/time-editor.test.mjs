// Time value editor on time-editor.html: a record with an empty date-only field (isoDate), a timed
// field in `+0900` notation with milliseconds, a floating date-time (isoLocalDateTime), a floating time of day
// (minutes), an empty date-only range, a timed range in `+0900` notation, a work estimate in seconds read with
// `?hoursPerDay=` (default 8) and a clock-time length in milliseconds, shown in America/New_York or `?zone=` while the
// browser runs in Asia/Seoul, and a recurring series of the iCalendar fixture (`?series=` UID). Values go in by
// keyboard only (Tab between controls, digits in the browser's en-US section order, duration text typed over the
// selected text, Space on a checkbox, type-ahead in a select) and Save writes them through the fields: the date-only
// value without a time, the timed value in the notation it was read in, a floating value as the same wall clock in
// every display zone, a date-only range end as the inclusive last day, a duration in the unit it was read in, an
// edited RRULE and EXDATE through `icsWriter` in RFC 5545 form, an unedited field as it was. With `?calendar=gantt`
// every date input marks the days off of the Gantt page calendar, the days the Gantt page shades, judged on the
// wall-clock date the input shows. A read-only editor takes no key, paste or picker input and still reads and
// describes its value; a value with an original zone shows it as the field's `zone(record)` gives it, and a range
// shows its length. A time step (`?step=`) moves the arrow keys by it and keeps an off-step value as read. A
// shortcut picked by keyboard (`?shortcuts`) saves its value in the read form, both ends for a range.
// Date grid text is in the page's `locale` option (`?locale=`, default en-US), not the browser's locale.
// Picker times are in `?hourCycle=` or, without it, the locale's cycle; a 12-hour cycle gives the clock an
// AM/PM spinbutton.
// The grid's rows start on `?weekStart=` (default Monday) and its weeks are numbered by `?weekNumbering=` (default ISO
// 8601); the row number, its name and the week pick name the same seven days.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { HOSTS, shownGrid } from './host-date-grid.mjs';
import { ARROWS_TAKE_STEP, BACKSPACE_GOES_BACK, BROWSER, DATE_STOPS, PICKED_DATE_STOPS, FOCUS_KEEPS_SECTION, pressTab, READ_ONLY_DATE_IN_TAB_ORDER, sections, TYPED_HOUR_KEEPS_HALF, typeSections } from './native-sections.mjs';
import { isoLocalDateTime, keyField } from '../../../packages/time/src/index.ts';

const skip = browserSkip();
const INITIAL = {
  id: 't1',
  due: null,
  start: '2026-03-02T09:00:00.000+0900',
  meeting: '2026-03-02T09:00',
  standup: 570,
  planStart: null,
  planEnd: null,
  reviewStart: '2026-03-02T09:00:00.000+0900',
  reviewEnd: '2026-03-02T17:00:00.000+0900',
  estimate: 57_600,
  tracked: 5_430_000,
};

let server, browser, base, axe;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  axe = readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(search = '') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/time-editor.html${search}`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'page errors');
    await context.close();
  };
  return tab;
}

/** The focused element's aria-label, label or text. */
const focused = (tab) =>
  tab.evaluate(() => {
    const el = document.activeElement;
    return el.getAttribute('aria-label') ?? el.labels?.[0]?.textContent ?? el.textContent;
  });
/** Presses Tab, or `key`, until the focused element has `name` as its aria-label, label or text. */
async function tabTo(tab, name, key = 'Tab') {
  for (let i = 0; i < 120; i++) {
    await pressTab(tab, key);
    if ((await focused(tab)) === name) return;
  }
  assert.fail(`Tab never reached ${name}`);
}
/** Empties each section of the focused date or date-and-time input `name` with Backspace, from the focused one, Tab after each. */
async function clearSections(tab, name) {
  do {
    await tab.keyboard.press('Backspace');
    await tab.keyboard.press('Tab');
  } while ((await focused(tab)) === name);
  // Past the group's picker toggle.
  if ((await focused(tab)).startsWith(`Choose ${name} `)) await tab.keyboard.press('Tab');
}
/** The input of field `key`, or the range input named `key` (`Plan start`). */
const input = (key) => (key.includes(' ') ? `input[aria-label="${key}"]` : `#${key} input`);
/** The input's accessible description: the texts its aria-describedby points at. */
const description = (tab, key) => tab.$eval(input(key), (el) => el.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent).join(' ').trim());
const record = (tab) => tab.evaluate(() => window.record());
const save = async (tab) => {
  await tabTo(tab, 'Save');
  await tab.keyboard.press('Enter');
};
async function noSeriousAxe(tab) {
  // Colors still in a transition (a day just picked, forced colors just turned on) read as their midpoint.
  await tab.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  await tab.addScriptTag({ content: axe });
  const violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => `${v.id}:${v.impact}`));
  assert.deepEqual(violations.filter((v) => /:(serious|critical)$/.test(v)), [], 'axe serious or critical');
}

test('date-only and timed values entered by keyboard save in the form they were read', { skip }, async () => {
  const tab = await open();
  assert.equal(await tab.$eval(input('due'), (el) => el.type), 'date', 'an empty date-only field takes a date input');
  assert.equal(await tab.$eval(input('start'), (el) => el.type), 'datetime-local');
  assert.equal(await description(tab, 'start'), 'America/New_York (UTC-05:00)', 'display zone and its offset at 2026-03-01 19:00');
  assert.equal(await description(tab, 'due'), '', 'no zone on a date-only value');

  await tabTo(tab, 'Due');
  await typeSections(tab, ['07', '15', '2026']);
  await tabTo(tab, 'Start');
  // `A` sets AM where the browser shows a 12-hour clock and is ignored on a 24-hour one.
  await typeSections(tab, sections('07152026', '1030A'));
  assert.equal(await description(tab, 'start'), 'America/New_York (UTC-04:00)', 'the offset follows the entered summer date');
  assert.deepEqual(await tab.evaluate(() => window.editors.due.read()), { wall: Date.UTC(2026, 6, 15), dateOnly: true });
  assert.deepEqual(await tab.evaluate(() => window.editors.start.read()), { wall: Date.UTC(2026, 6, 15, 10, 30), dateOnly: false });

  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 1);
  assert.deepEqual(await record(tab), { ...INITIAL, due: '2026-07-15', start: '2026-07-15T10:30:00.000-0400' });
  await noSeriousAxe(tab);
  await tab.done();
});

test('a wall time a DST gap skips shows the offset and time it saves with', { skip }, async () => {
  const tab = await open();
  await tabTo(tab, 'Start');
  await typeSections(tab, sections('03082026', '0230A'));
  assert.equal(await description(tab, 'start'), 'America/New_York (UTC-04:00) Skipped by a clock change, taken as 03:30');
  assert.equal(await tab.getAttribute(input('start'), 'aria-invalid'), null, 'a skipped time is not invalid');
  await save(tab);
  assert.equal((await record(tab)).start, '2026-03-08T03:30:00.000-0400');
  await noSeriousAxe(tab);
  await tab.done();
});

for (const zone of ['America/New_York', 'Asia/Kolkata']) {
  test(`floating values entered by keyboard save as the same wall clock in display zone ${zone}`, { skip }, async () => {
    const tab = await open(`?zone=${zone}`);
    assert.equal(await tab.$eval(input('meeting'), (el) => el.type), 'datetime-local');
    assert.equal(await tab.$eval(input('standup'), (el) => el.type), 'time', 'a floating time of day takes a time input');
    assert.deepEqual(await tab.evaluate(() => window.editors.meeting.read()), { wall: Date.UTC(2026, 2, 2, 9), dateOnly: false }, 'read as written');
    assert.deepEqual(await tab.evaluate(() => window.editors.standup.read()), { wall: 570 * 60_000, dateOnly: false });

    await tabTo(tab, 'Meeting');
    // 02:30 on the New York DST start day: a floating time has no zone to skip it.
    await typeSections(tab, sections('03082026', '0230A'));
    await tabTo(tab, 'Standup');
    await typeSections(tab, sections('0745A'));
    for (const key of ['meeting', 'standup']) assert.equal(await description(tab, key), 'Same time in every time zone', `${key} shows no zone or offset`);

    await save(tab);
    assert.deepEqual(await record(tab), { ...INITIAL, meeting: '2026-03-08T02:30', standup: 465 });
    await noSeriousAxe(tab);
    await tab.done();
  });
}

test('a date-only range entered by keyboard saves its end as the inclusive last day', { skip }, async () => {
  const tab = await open();
  assert.equal(await tab.$eval('#plan [role=group]', (el) => el.getAttribute('aria-label')), 'Plan', 'the two inputs are one named group');
  assert.deepEqual(await tab.$$eval('#plan input', (els) => els.map((el) => el.type)), ['date', 'date'], 'an empty date-only range takes two date inputs');
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['03', '09', '2026']);
  await tabTo(tab, 'Plan end');
  await typeSections(tab, ['03', '13', '2026']);
  const day = (d) => ({ wall: Date.UTC(2026, 2, d), dateOnly: true });
  assert.deepEqual(await tab.evaluate(() => window.ranges.plan.read()), { start: day(9), end: day(13) });
  await save(tab);
  assert.deepEqual(await record(tab), { ...INITIAL, planStart: '2026-03-09', planEnd: '2026-03-13' }, 'the end is the last day of the range, not the day after');
  await noSeriousAxe(tab);
  await tab.done();
});

test('a timed range entered by keyboard saves both ends in the notation they were read in', { skip }, async () => {
  const tab = await open();
  assert.equal(await description(tab, 'Review end'), 'America/New_York (UTC-05:00)', '17:00+0900 is 03:00 in New York');
  await tabTo(tab, 'Review start');
  await typeSections(tab, sections('03102026', '0900A'));
  await tabTo(tab, 'Review end');
  await typeSections(tab, sections('03122026', '1730P'));
  assert.equal(await description(tab, 'Review end'), 'America/New_York (UTC-04:00)', 'the offset after the DST start');
  await save(tab);
  assert.deepEqual(await record(tab), { ...INITIAL, reviewStart: '2026-03-10T09:00:00.000-0400', reviewEnd: '2026-03-12T17:30:00.000-0400' });
  await noSeriousAxe(tab);
  await tab.done();
});

test('an end entered before the start is marked on the end and nothing saves until it is fixed', { skip }, async () => {
  const tab = await open();
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['03', '13', '2026']);
  await tabTo(tab, 'Plan end');
  await typeSections(tab, ['03', '09', '2026']);
  await save(tab);
  assert.equal(await tab.getAttribute(input('Plan end'), 'aria-invalid'), 'true');
  assert.equal(await description(tab, 'Plan end'), 'End is before the start');
  assert.equal(await tab.getAttribute(input('Plan start'), 'aria-invalid'), null, 'only the end is marked');
  assert.equal(await tab.evaluate(() => window.ranges.plan.read()), undefined);
  assert.equal(await tab.evaluate(() => window.saves()), 0, 'native form validation stops the submit');
  assert.deepEqual(await record(tab), INITIAL);
  await noSeriousAxe(tab);

  // The blocked submit focuses the end; back out to the start so Tab lands on the end's first section.
  await tabTo(tab, 'Plan start', 'Shift+Tab');
  await tabTo(tab, 'Plan end');
  await typeSections(tab, ['03', '13', '2026']);
  assert.equal(await tab.getAttribute(input('Plan end'), 'aria-invalid'), null, 'a one-day range is valid');
  await save(tab);
  assert.deepEqual(await record(tab), { ...INITIAL, planStart: '2026-03-13', planEnd: '2026-03-13' });
  await tab.done();
});

test('a start moved past the end marks the end when focus leaves the start', { skip }, async () => {
  const tab = await open();
  await tabTo(tab, 'Review start');
  await typeSections(tab, ['03', '03', '2026']);
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Tab');
  await tabTo(tab, 'Review end');
  assert.equal(await tab.getAttribute(input('Review end'), 'aria-invalid'), 'true');
  assert.equal(await description(tab, 'Review end'), 'America/New_York (UTC-05:00) End is before the start');
  await tab.done();
});

test('onChange reports each complete entered value that differs from the one last reported', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('div'));
    probe.id = 'probe';
    const day = (d) => ({ wall: Date.UTC(2026, 2, d), dateOnly: true });
    window.reports = [];
    const log = (name) => (value) => window.reports.push([name, value]);
    window.createTimeEditor(probe, { label: 'Probe', value: day(2), onChange: log('time') });
    window.createRangeEditor(probe, { label: 'Probe range', start: day(2), end: day(4), onChange: log('range') });
    window.createDurationEditor(probe, { label: 'Probe length', value: 90, basis: 'elapsed', onChange: log('duration') });
    window.createRecurrenceEditor(probe, { label: 'Probe series', value: { rrule: 'FREQ=DAILY', exdate: [] }, start: day(2), zone: 'UTC', onChange: log('recurrence') });
  });
  const reports = () => tab.evaluate(() => window.reports.splice(0));
  const probe = tab.locator('#probe');
  const day = (d) => ({ wall: Date.UTC(2026, 2, d), dateOnly: true });

  await probe.getByLabel('Probe', { exact: true }).fill('2026-03-09');
  await probe.getByLabel('Probe', { exact: true }).fill('');
  assert.deepEqual(await reports(), [['time', day(9)], ['time', null]]);

  await probe.getByLabel('Probe range end', { exact: true }).fill('2026-03-01');
  assert.deepEqual(await reports(), [], 'an end before the start reads undefined');
  await probe.getByLabel('Probe range end', { exact: true }).fill('2026-03-05');
  assert.deepEqual(await reports(), [['range', { start: day(2), end: day(5) }]]);

  const length = probe.getByLabel('Probe length');
  await length.fill('2h');
  await length.fill('120m');
  await length.fill('2d');
  assert.deepEqual(await reports(), [['duration', 120]], 'the same length again and a refused one are not reported');

  await probe.getByLabel('Ends').selectOption('count');
  assert.deepEqual(await reports(), [], 'the number of times is still empty');
  await probe.getByLabel('Number of times').fill('3');
  await probe.getByLabel('Date to skip', { exact: true }).fill('2026-03-03');
  await probe.getByRole('button', { name: 'Skip date' }).click();
  await probe.getByRole('button', { name: 'Remove 2026-03-03' }).click();
  const rrule = 'FREQ=DAILY;COUNT=3';
  assert.deepEqual(await reports(), [
    ['recurrence', { rrule, exdate: [] }],
    ['recurrence', { rrule, exdate: [Date.UTC(2026, 2, 3)] }],
    ['recurrence', { rrule, exdate: [] }],
  ], 'adding and removing an exception fire no input event and are reported');
  await tab.done();
});

test('a range read with its end before its start shows both values, marks the end and reads undefined', { skip }, async () => {
  const tab = await open();
  const state = await tab.evaluate(() => {
    const day = (d) => ({ wall: Date.UTC(2026, 2, d), dateOnly: true });
    const editor = window.createRangeEditor(document.querySelector('form'), { label: 'Reversed', start: day(13), end: day(9) });
    const [start, end] = editor.element.querySelectorAll('input');
    return { values: [start.value, end.value], invalid: end.getAttribute('aria-invalid'), read: editor.read() ?? 'undefined' };
  });
  assert.deepEqual(state, { values: ['2026-03-13', '2026-03-09'], invalid: 'true', read: 'undefined' });
  await tab.done();
});

test('a range read with mixed kinds takes the start kind, shows the other end by the inclusive rule and keeps it unless edited', { skip }, async () => {
  const tab = await open();
  const shown = await tab.evaluate(() => {
    const form = document.querySelector('form');
    const at = (d, h = 0) => Date.UTC(2026, 2, d, h);
    const make = (label, start, end) => {
      const editor = window.createRangeEditor(form, { label, start, end, zone: 'UTC' });
      const inputs = [...editor.element.querySelectorAll('input')];
      return { editor, shown: { types: inputs.map((el) => el.type), values: inputs.map((el) => el.value), read: editor.read() } };
    };
    const dated = make('Dated', { wall: at(2), dateOnly: true }, { wall: at(4, 10), dateOnly: false });
    const timed = make('Timed', { wall: at(2, 9), dateOnly: false }, { wall: at(4), dateOnly: true });
    window.mixed = dated.editor;
    return [dated.shown, timed.shown];
  });
  const at = (d, h = 0) => Date.UTC(2026, 2, d, h);
  assert.deepEqual(shown[0], {
    types: ['date', 'date'],
    values: ['2026-03-02', '2026-03-04'],
    read: { start: { wall: at(2), dateOnly: true }, end: { wall: at(4, 10), dateOnly: false } },
  }, 'a timed end shows as its day; unedited, it reads as given');
  assert.deepEqual(shown[1], {
    types: ['datetime-local', 'datetime-local'],
    values: ['2026-03-02T09:00', '2026-03-05T00:00'],
    read: { start: { wall: at(2, 9), dateOnly: false }, end: { wall: at(4), dateOnly: true } },
  }, 'an inclusive date end shows as the next 00:00');

  await tabTo(tab, 'Dated end');
  await typeSections(tab, ['03', '06', '2026']);
  assert.deepEqual(await tab.evaluate(() => window.mixed.read().end), { wall: at(6), dateOnly: true }, 'an edited end takes the range kind');
  await tab.done();
});

for (const [hoursPerDay, shown, total] of [[8, '2d', 12], [6, '2d 4h', 10]]) {
  test(`a work duration typed by keyboard reads with ${hoursPerDay} h days and saves in the form it was read`, { skip }, async () => {
    const tab = await open(hoursPerDay === 8 ? '' : `?hoursPerDay=${hoursPerDay}`);
    assert.equal(await tab.$eval(input('estimate'), (el) => el.value), shown, '57600 s is 16 h of work');
    assert.equal(await description(tab, 'estimate'), `= 16 h of work at ${hoursPerDay} h a day`);
    await tabTo(tab, 'Estimate');
    await tab.keyboard.press('ControlOrMeta+A');
    await tab.keyboard.type('1d 4h');
    assert.equal(await description(tab, 'estimate'), `= ${total} h of work at ${hoursPerDay} h a day`, 'the interpretation follows the text as typed');
    assert.equal(await tab.evaluate(() => window.durations.estimate.read()), total * 60);
    await save(tab);
    assert.deepEqual(await record(tab), { ...INITIAL, estimate: total * 3600 }, 'seconds stay a number of seconds');
    await noSeriousAxe(tab);
    await tab.done();
  });
}

test('a clock-time duration refuses days, is marked until fixed, and saves hours as milliseconds', { skip }, async () => {
  const tab = await open();
  assert.equal(await tab.$eval(input('tracked'), (el) => el.value), '1h 31m', '1 h 30 m 30 s to the minute');
  assert.equal(await description(tab, 'tracked'), '= 1 h 31 min of clock time');
  await tabTo(tab, 'Tracked');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('1.01h');
  assert.equal(await description(tab, 'tracked'), '= 1 h 1 min of clock time', '60.6 min reads as the 61 it saves');
  assert.equal(await tab.evaluate(() => window.durations.tracked.read()), 61);
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.press('Backspace');
  assert.equal(await description(tab, 'tracked'), 'Clock time in hours and minutes', 'blank text shows what to enter');
  await tab.keyboard.type('1d');
  await tabTo(tab, 'Save');
  assert.equal(await tab.getAttribute(input('tracked'), 'aria-invalid'), 'true');
  assert.equal(await description(tab, 'tracked'), 'Enter hours and minutes such as 12h 30m');
  assert.equal(await tab.evaluate(() => window.durations.tracked.read()), undefined);
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => window.saves()), 0, 'native form validation stops the submit');
  await noSeriousAxe(tab);

  await tabTo(tab, 'Tracked', 'Shift+Tab');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('26h 30m');
  assert.equal(await tab.getAttribute(input('tracked'), 'aria-invalid'), null, 'the mark clears once the text reads');
  await save(tab);
  assert.deepEqual(await record(tab), { ...INITIAL, tracked: 95_400_000 });
  await tab.done();
});

test('text that is not a work length is marked and not saved', { skip }, async () => {
  const tab = await open();
  await tabTo(tab, 'Estimate');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('P1DT4H');
  await tabTo(tab, 'Tracked');
  assert.equal(await tab.getAttribute(input('estimate'), 'aria-invalid'), 'true');
  assert.equal(await description(tab, 'estimate'), 'Enter a length such as 1d 4h');
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 0);
  assert.deepEqual(await record(tab), INITIAL);
  await tab.done();
});

test('a length whose milliseconds pass the largest safe integer is marked and not saved', { skip }, async () => {
  const tab = await open();
  await tabTo(tab, 'Estimate');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('99999999999999999999h');
  await tabTo(tab, 'Tracked');
  await tab.keyboard.press('ControlOrMeta+A');
  // 150119987580 minutes: one past the largest length whose milliseconds stay a safe integer.
  await tab.keyboard.type('2501999793h');
  await tabTo(tab, 'Save');
  for (const key of ['estimate', 'tracked']) {
    assert.equal(await tab.getAttribute(input(key), 'aria-invalid'), 'true', key);
    assert.equal(await description(tab, key), 'Too large to save', key);
    assert.equal(await tab.evaluate((k) => window.durations[k].read(), key), undefined, key);
  }
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => window.saves()), 0, 'not 3.6e+23 seconds');

  await tabTo(tab, 'Estimate', 'Shift+Tab');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('1d');
  await tabTo(tab, 'Tracked');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('2501999792h 59m');
  assert.equal(await tab.getAttribute(input('tracked'), 'aria-invalid'), null, 'the largest length is valid');
  await save(tab);
  assert.deepEqual(await record(tab), { ...INITIAL, estimate: 28_800, tracked: 9_007_199_254_740_000 }, 'milliseconds as exact digits');
  await tab.done();
});

test('saving without edits keeps every field as it was read', { skip }, async () => {
  const tab = await open();
  const series = await seriesLines(tab);
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 1, 'the form submitted');
  assert.deepEqual(await record(tab), INITIAL);
  assert.deepEqual(await seriesLines(tab), series, 'the RRULE keeps its part order');
  await tab.done();
});

// Recurrence: the weekly design review of events.ics, DTSTART;TZID=Europe/Berlin:20261019T093000 (a Monday).
const RRULE = 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261118T083000Z';
const EXDATE = 'EXDATE;TZID=Europe/Berlin:20261028T093000,20261111T093000';
/** The series' RRULE and EXDATE lines as saved. */
const seriesLines = (tab) => tab.evaluate(() => window.series().filter((l) => /^(RRULE|EXDATE)[;:]/.test(l)));
/** The control labelled `name` in the recurrence editor. */
const control = (tab, name) => tab.locator('.fs-recurrence').getByLabel(name, { exact: true });
const describedBy = (locator) => locator.evaluate((el) => (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id).textContent).join(' ').trim());

test('a recurrence edited by keyboard alone saves its RRULE and EXDATE in RFC 5545 form', { skip }, async () => {
  const tab = await open();
  assert.deepEqual(await seriesLines(tab), [RRULE, EXDATE]);
  assert.equal(await control(tab, 'Repeat').inputValue(), 'WEEKLY');
  assert.deepEqual(await tab.$$eval('.fs-recurrence-days input:checked', (els) => els.map((el) => el.value)), ['MO', 'WE']);
  assert.equal(await control(tab, 'Last date').inputValue(), '2026-11-18', '08:30Z is 09:30 in Berlin');

  await tabTo(tab, 'Interval in weeks');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('2');
  await tabTo(tab, 'Wednesday');
  await tab.keyboard.press('Space');
  await tabTo(tab, 'Friday');
  await tab.keyboard.press('Space');
  await tabTo(tab, 'Ends');
  // A focused select takes type-ahead without opening.
  await tab.keyboard.type('After');
  assert.equal(await control(tab, 'Ends').inputValue(), 'count');
  await tabTo(tab, 'Number of times');
  await tab.keyboard.type('6');
  await tabTo(tab, 'Remove 2026-10-28 09:30');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Remove 2026-11-11 09:30', 'focus moves to the next exception');
  await tabTo(tab, 'Date to skip');
  await typeSections(tab, ['11', '16', '2026']);
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => window.saves()), 0, 'Enter adds the date and does not submit');
  assert.deepEqual(await tab.$$eval('.fs-recurrence-exceptions li', (els) => els.map((el) => el.firstChild.textContent)), ['2026-11-11 09:30', '2026-11-16 09:30']);

  await save(tab);
  assert.deepEqual(await seriesLines(tab), ['RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=6;BYDAY=MO,FR', 'EXDATE;TZID=Europe/Berlin:20261111T093000,20261116T093000']);
  assert.deepEqual(await record(tab), INITIAL);
  await noSeriousAxe(tab);
  await tab.done();
});

test('a last date entered by keyboard saves as a UTC UNTIL through the series zone, and one before the start is refused', { skip }, async () => {
  const tab = await open();
  const until = control(tab, 'Last date');
  await tabTo(tab, 'Last date');
  await typeSections(tab, ['10', '01', '2026']);
  await tabTo(tab, 'Remove 2026-10-28 09:30');
  assert.equal(await until.getAttribute('aria-invalid'), 'true');
  assert.equal(await describedBy(until), 'The last date is before the start');
  assert.equal(await tab.evaluate(() => window.repeat.read()), undefined);
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 0, 'native form validation stops the submit');
  await noSeriousAxe(tab);

  await tabTo(tab, 'Ends', 'Shift+Tab');
  await tabTo(tab, 'Last date');
  await typeSections(tab, ['12', '02', '2026']);
  assert.equal(await until.getAttribute('aria-invalid'), null, 'the mark clears once the date is fixed');
  await save(tab);
  assert.deepEqual(await seriesLines(tab), ['RRULE:FREQ=WEEKLY;UNTIL=20261202T225959Z;BYDAY=MO,WE', EXDATE], 'the last second of 2026-12-02 in Berlin');
  await tab.done();
});

test('a weekday unchecked and checked again leaves the RRULE as written', { skip }, async () => {
  const tab = await open();
  await tabTo(tab, 'Monday');
  await tab.keyboard.press('Space');
  await tab.keyboard.press('Space');
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 1);
  assert.deepEqual(await seriesLines(tab), [RRULE, EXDATE], 'not rewritten in canonical part order');
  await tab.done();
});

test('an interval of 0 and a weekly rule without weekdays are marked and not saved', { skip }, async () => {
  const tab = await open();
  const interval = control(tab, 'Interval in weeks');
  await tabTo(tab, 'Interval in weeks');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('0');
  await tabTo(tab, 'Monday');
  assert.equal(await interval.getAttribute('aria-invalid'), 'true');
  assert.equal(await describedBy(interval), 'Enter a whole number of 1 or more');
  await tabTo(tab, 'Interval in weeks', 'Shift+Tab');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('1');
  assert.equal(await interval.getAttribute('aria-invalid'), null);

  await tabTo(tab, 'Monday');
  await tab.keyboard.press('Space');
  await tabTo(tab, 'Wednesday');
  await tab.keyboard.press('Space');
  const monday = control(tab, 'Monday');
  assert.equal(await monday.getAttribute('aria-invalid'), 'true');
  assert.equal(await describedBy(monday), 'Choose at least one day');
  assert.equal(await tab.evaluate(() => window.repeat.read()), undefined);
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 0);
  assert.deepEqual(await seriesLines(tab), [RRULE, EXDATE]);
  await noSeriousAxe(tab);
  await tab.done();
});

test('an interval or number of times past the largest safe integer is marked and not saved', { skip }, async () => {
  const tab = await open();
  const huge = '99999999999999999999999';
  const interval = control(tab, 'Interval in weeks');
  await tabTo(tab, 'Interval in weeks');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type(huge);
  await tabTo(tab, 'Ends');
  await tab.keyboard.type('After');
  await tabTo(tab, 'Number of times');
  await tab.keyboard.type(huge);
  await tabTo(tab, 'Date to skip');
  const count = control(tab, 'Number of times');
  for (const c of [interval, count]) {
    assert.equal(await c.getAttribute('aria-invalid'), 'true');
    assert.equal(await describedBy(c), 'Too large to save');
  }
  assert.equal(await tab.evaluate(() => window.repeat.read()), undefined, 'not FREQ=WEEKLY;INTERVAL=1e+23');
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 0);
  assert.deepEqual(await seriesLines(tab), [RRULE, EXDATE]);

  await tabTo(tab, 'Interval in weeks', 'Shift+Tab');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type(String(Number.MAX_SAFE_INTEGER));
  assert.equal(await interval.getAttribute('aria-invalid'), null, 'the largest safe integer is a valid interval');
  await tab.done();
});

test('a rule with parts the editor does not edit shows them, fixes the frequency and keeps them on save', { skip }, async () => {
  const tab = await open();
  await probe(tab, (el) => {
    const start = { wall: Date.UTC(2026, 9, 23, 16), dateOnly: false };
    window.repeat = window.createRecurrenceEditor(el, { label: 'Series', value: { rrule: 'FREQ=MONTHLY;BYDAY=-2FR;COUNT=4', exdate: [] }, start, zone: 'America/New_York' });
  });
  const repeat = control(tab, 'Repeat');
  assert.equal(await repeat.isDisabled(), true);
  assert.equal(await describedBy(repeat), 'Also repeats by BYDAY=-2FR, kept as read');
  assert.equal(await tab.locator('.fs-recurrence-days').isHidden(), true, 'weekdays edit a weekly rule only');
  assert.equal(await tab.locator('.fs-recurrence-pattern').isHidden(), true, 'a second to last Friday is no day in the month the editor shows');
  await tabTo(tab, 'Number of times');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('6');
  assert.equal((await tab.evaluate(() => window.repeat.read()))?.rrule, 'FREQ=MONTHLY;COUNT=6;BYDAY=-2FR');
  await noSeriousAxe(tab);
  await tab.done();
});

test('a monthly or yearly day in the month goes in by keyboard alone and saves as an ordinal BYDAY or a BYMONTHDAY', { skip }, async () => {
  // DTSTART;TZID=America/New_York:20261030T160000, the last Friday of October. Each select takes type-ahead once per
  // page: Playwright's WebKit reads a second word typed into the same select as the first one continued.
  const series = async (keys) => {
    const tab = await open('?series=monthly-demo@contract.example');
    for (const [name, text] of keys) {
      await tabTo(tab, name);
      await tab.keyboard.type(text);
    }
    return tab;
  };
  let tab = await series([]);
  assert.deepEqual(await seriesLines(tab), ['RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=4']);
  assert.equal(await control(tab, 'Repeat').isDisabled(), false);
  assert.deepEqual(await Promise.all(['Repeats on', 'Which', 'Weekday'].map((n) => control(tab, n).inputValue())), ['weekday', '-1', 'FR']);
  assert.equal(await control(tab, 'Month').isHidden(), true, 'a monthly rule has no month');
  await save(tab);
  assert.deepEqual(await seriesLines(tab), ['RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=4'], 'unedited, the line as read');
  await tab.done();

  tab = await series([['Which', 'Sec'], ['Weekday', 'Tu']]);
  await save(tab);
  assert.deepEqual(await seriesLines(tab), ['RRULE:FREQ=MONTHLY;COUNT=4;BYDAY=2TU']);
  await tab.done();

  tab = await series([['Repeat', 'Y']]);
  assert.equal(await control(tab, 'Month').inputValue(), '10', 'the start month');
  for (const [name, text] of [['Month', 'Nov'], ['Which', 'Fou'], ['Weekday', 'Th']]) {
    await tabTo(tab, name);
    await tab.keyboard.type(text);
  }
  await save(tab);
  assert.deepEqual(await seriesLines(tab), ['RRULE:FREQ=YEARLY;COUNT=4;BYMONTH=11;BYDAY=4TH']);
  await tab.done();

  tab = await series([['Repeat', 'Y'], ['Month', 'Feb'], ['Repeats on', 'Day'], ['Day', '30']]);
  assert.equal(await control(tab, 'Day').getAttribute('aria-invalid'), 'true');
  assert.equal(await describedBy(control(tab, 'Day')), 'This month has no such day');
  assert.equal(await tab.evaluate(() => window.repeat.read()), undefined);
  await tab.done();

  tab = await series([['Repeat', 'Y'], ['Month', 'Ap'], ['Repeats on', 'Day'], ['Day', '30']]);
  assert.equal(await control(tab, 'Day').getAttribute('aria-invalid'), null);
  await save(tab);
  assert.deepEqual(await seriesLines(tab), ['RRULE:FREQ=YEARLY;COUNT=4;BYMONTH=4;BYMONTHDAY=30']);
  await noSeriousAxe(tab);
  await tab.done();
});

test('a monthly rule of one weekday and one BYSETPOS shows as that weekday of the month and reads as given', { skip }, async () => {
  const tab = await open();
  await probe(tab, (el) => {
    const start = { wall: Date.UTC(2026, 10, 10, 9), dateOnly: false };
    window.repeat = window.createRecurrenceEditor(el, { label: 'Series', value: { rrule: 'FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2', exdate: [] }, start, zone: 'UTC' });
  });
  assert.deepEqual(await Promise.all(['Repeats on', 'Which', 'Weekday'].map((n) => control(tab, n).inputValue())), ['weekday', '2', 'TU']);
  assert.equal((await tab.evaluate(() => window.repeat.read()))?.rrule, 'FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2');
  await tabTo(tab, 'Which');
  await tab.keyboard.type('L');
  assert.equal((await tab.evaluate(() => window.repeat.read()))?.rrule, 'FREQ=MONTHLY;BYDAY=-1TU');
  await tab.done();
});

test('a keptParts message gets the frequency, so the same BYDAY=-2FR reads as the second to last Friday of the month or of the year', { skip }, async () => {
  const tab = await open();
  await probe(tab, (el) => {
    const keptParts = (parts, freq) => (parts === 'BYDAY=-2FR' ? `Second to last Friday of the ${{ MONTHLY: 'month', YEARLY: 'year' }[freq]}` : parts);
    const start = { wall: Date.UTC(2026, 2, 20), dateOnly: true };
    for (const freq of ['MONTHLY', 'YEARLY']) window.createRecurrenceEditor(el, { label: freq, value: { rrule: `FREQ=${freq};BYDAY=-2FR`, exdate: [] }, start, messages: { keptParts } });
  });
  assert.deepEqual(await tab.locator('#probe .fs-recurrence-kept').allTextContents(), ['Second to last Friday of the month', 'Second to last Friday of the year']);
  await tab.done();
});

test('a series that stops repeating by keyboard loses its RRULE and EXDATE', { skip }, async () => {
  const tab = await open();
  await tabTo(tab, 'Repeat');
  await tab.keyboard.type('Does');
  assert.equal(await control(tab, 'Repeat').inputValue(), '');
  assert.equal(await tab.locator('.fs-recurrence-exceptions').isHidden(), true);
  await save(tab);
  assert.deepEqual(await seriesLines(tab), []);
  await tab.done();
});

test('a date series takes an exception date as a DATE', { skip }, async () => {
  const tab = await open('?series=year-end-freeze@contract.example');
  assert.deepEqual(await seriesLines(tab), ['RRULE:FREQ=YEARLY', 'EXDATE;VALUE=DATE:20271225']);
  await tabTo(tab, 'Date to skip');
  await typeSections(tab, ['12', '25', '2028']);
  await tabTo(tab, 'Skip date');
  await tab.keyboard.press('Enter');
  await save(tab);
  assert.deepEqual(await seriesLines(tab), ['RRULE:FREQ=YEARLY', 'EXDATE;VALUE=DATE:20271225,20281225']);
  await tab.done();
});

test('a partly entered value reads undefined and is marked invalid with the incomplete text', { skip }, async () => {
  const tab = await open();
  await tabTo(tab, 'Due');
  await tab.keyboard.type('07');
  await tabTo(tab, 'Start');
  assert.equal(await tab.evaluate(() => window.editors.due.read()), undefined);
  assert.equal(await tab.getAttribute(input('due'), 'aria-invalid'), 'true');
  assert.equal(await description(tab, 'due'), 'Enter a complete value');
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 0, 'native form validation stops the submit');
  assert.deepEqual(await record(tab), INITIAL);
  await noSeriousAxe(tab);
  await tab.done();
});

test('a custom message object replaces the zone, floating and incomplete texts', { skip }, async () => {
  const tab = await open('?messages=custom');
  assert.equal(await description(tab, 'start'), 'Zeitzone America/New_York, UTC-05:00');
  assert.equal(await description(tab, 'meeting'), 'Gleiche Uhrzeit in jeder Zeitzone');
  assert.deepEqual(await tab.$$eval('#plan input', (els) => els.map((el) => el.getAttribute('aria-label'))), ['Plan, Beginn', 'Plan, Ende']);
  assert.equal(await description(tab, 'estimate'), '16 Arbeitsstunden, 8 Stunden pro Tag');
  assert.equal(await description(tab, 'tracked'), '1 Stunden 31 Minuten Zeitdauer');
  assert.equal(await control(tab, 'Wiederholen').inputValue(), 'WEEKLY');
  assert.deepEqual(await tab.$$eval('.fs-recurrence-days label', (els) => els.map((el) => el.textContent)), ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'], 'weekday names come from the message table');
  await tabTo(tab, 'Due');
  await tab.keyboard.type('07');
  await tabTo(tab, 'Start');
  assert.equal(await description(tab, 'due'), 'Wert vollständig eingeben');
  await tab.done();
});

const NOVEMBER = Array.from({ length: 15 }, (_, i) => Date.UTC(2026, 10, 16 + i));
/** 2026-11-16 to 30 off in the Gantt page calendar: two weekends and the 26th, a holiday. */
const DAYS_OFF = [21, 22, 26, 28, 29].map((d) => Date.UTC(2026, 10, d));

/** The days of `days` (UTC midnights) the Gantt page shades at day zoom, read from its shading elements. */
async function ganttShaded(days) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html?scheduler=0`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  const runs = await tab.evaluate(async (from) => {
    document.querySelector('.fs-gantt-right').scrollLeft = window.gantt.xOf(from / 60_000);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const at = (x) => window.gantt.timeAt(x) * 60_000;
    return [...document.querySelectorAll('.fs-gantt-shade')].map((el) => [at(parseFloat(el.style.left)), at(parseFloat(el.style.left) + parseFloat(el.style.width))]);
  }, days[0]);
  await context.close();
  return days.filter((d) => runs.some(([start, end]) => start <= d && d < end));
}

/** The accessible description the browser computes for the control named `name`. */
async function axDescription(tab, name) {
  const cdp = await tab.context().newCDPSession(tab);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  return nodes.find((n) => n.name?.value === name && !['StaticText', 'InlineTextBox'].includes(n.role?.value))?.description?.value ?? '';
}

/**
 * Asserts the description of the control named `name`: in every browser the texts its aria-describedby points at, and in
 * Chrome also the description the browser computes for a screen reader. `locator` finds the control.
 */
async function describes(tab, name, text, message, locator = tab.getByLabel(name, { exact: true })) {
  assert.equal(await describedBy(locator), text, message);
  if (BROWSER === 'chromium') assert.equal(await axDescription(tab, name), text, `${message ?? name}, as a screen reader gets it`);
}
/** The day cell named `name` in the open date grid. */
const gridDay = (tab, name) => tab.locator(`.fs-time-picker:popover-open [aria-label="${name}"]`);
/** The range group named `name`. */
const group = (tab, name) => tab.getByRole('group', { name, exact: true });

test('with the Gantt calendar, a date moved by keyboard is marked non-working on the days the Gantt shades', { skip }, async (t) => {
  assert.deepEqual(await ganttShaded(NOVEMBER), DAYS_OFF, 'the Gantt shades the weekends and the holiday');

  const tab = await open('?calendar=gantt');
  const due = tab.getByLabel('Due', { exact: true });
  await tabTo(tab, 'Due');
  await typeSections(tab, ['11', '16', '2026']);
  // From the year section back to the day section, where ArrowUp moves to the next day.
  await tab.keyboard.press('ArrowLeft');
  const marked = [];
  for (const day of NOVEMBER) {
    if (day !== NOVEMBER[0]) await tab.keyboard.press('ArrowUp');
    assert.equal(await due.inputValue(), new Date(day).toISOString().slice(0, 10));
    if ((await describedBy(due)) === 'Non-working day') marked.push(day);
  }
  assert.deepEqual(marked, DAYS_OFF, 'the editor marks the days the Gantt shades');
  await describes(tab, 'Due', '', 'Monday 2026-11-30 has no mark');
  await tab.keyboard.press('ArrowDown');
  await describes(tab, 'Due', 'Non-working day', 'the browser exposes the mark on Sunday 2026-11-29 as the description');
  assert.equal(await due.getAttribute('aria-invalid'), null, 'a day off is a valid date');
  await noSeriousAxe(tab);
  cdpGate(t);
  await tab.done();
});

for (const [date, off] of [['11262026', true], ['11252026', false]]) {
  test(`every date input ${off ? 'marks' : 'does not mark'} ${date} non-working, and a time of day never`, { skip }, async () => {
    const tab = await open('?calendar=gantt');
    // Document order; a timed input takes 09:00 after its date.
    const inputs = [['Due'], ['Start', true], ['Meeting', true], ['Plan start'], ['Plan end'], ['Review start', true], ['Review end', true], ['Last date'], ['Date to skip']];
    for (const [name, timed] of inputs) {
      await tabTo(tab, name);
      await typeSections(tab, timed ? sections(date, '0900A') : sections(date));
    }
    await tabTo(tab, 'Skip date');
    for (const [name] of inputs) assert.equal((await describedBy(tab.getByLabel(name, { exact: true }))).endsWith('Non-working day'), off, name);
    assert.equal(await describedBy(tab.getByLabel('Standup', { exact: true })), 'Same time in every time zone', 'a time of day has no date to be off');
    await noSeriousAxe(tab);
    await tab.keyboard.press('Enter');
    assert.equal(await describedBy(tab.getByLabel('Date to skip', { exact: true })), '', 'the mark goes with the date the exception takes');
    await tab.done();
  });
}

// The day a date-and-time input is judged on is the wall-clock date it shows in its display zone. 21:00 on 11-25 in New
// York is 02:00 on 11-26, the holiday, in UTC; 08:00 on 11-26 in Tokyo is 23:00 on 11-25 in UTC.
const HOLIDAY = Date.UTC(2026, 10, 26);
const EVE = Date.UTC(2026, 10, 25);
for (const [zone, date, time, value, shown, utc, saved] of [
  ['America/New_York', '11252026', '2100P', '2026-11-25T21:00', EVE, HOLIDAY, '2026-11-25T21:00:00.000-0500'],
  ['Asia/Tokyo', '11262026', '0800A', '2026-11-26T08:00', HOLIDAY, EVE, '2026-11-26T08:00:00.000+0900'],
]) {
  test(`with the Gantt calendar, a time near midnight in ${zone} is marked by the date its input shows, not its UTC date`, { skip }, async () => {
    assert.deepEqual(await ganttShaded([EVE, HOLIDAY]), [HOLIDAY], 'the Gantt shades 11-26 and not 11-25');

    const tab = await open(`?calendar=gantt&zone=${zone}`);
    const start = tab.getByLabel('Start', { exact: true });
    await tabTo(tab, 'Start');
    await typeSections(tab, sections(date, time));
    assert.equal(await start.inputValue(), value);
    assert.equal((await describedBy(start)).endsWith('Non-working day'), shown === HOLIDAY, 'marked when the shown date is 11-26');
    await save(tab);
    const { start: written } = await record(tab);
    assert.equal(written, saved);
    const t = Date.parse(written.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
    assert.equal(t - (t % 86_400_000), utc, 'the instant saved falls on the other UTC date');
    await tab.done();
  });
}

/** Removes the page's form and runs `make(probe, ...args)` on the page, `probe` a new element for editors of the test's own. */
const probe = (tab, make, ...args) =>
  tab.evaluate(
    ([source, args]) => {
      document.getElementById('form').remove();
      const el = document.body.appendChild(document.createElement('div'));
      el.id = 'probe';
      return new Function(`return ${source}`)()(el, ...args);
    },
    [make.toString(), args],
  );

test('a date-only value emptied section by section saves as null, and one emptied section reads incomplete', { skip }, async () => {
  const tab = await open();
  await tabTo(tab, 'Due');
  await typeSections(tab, ['07', '15', '2026']);
  await save(tab);
  assert.equal((await record(tab)).due, '2026-07-15');

  // Shift+Tab passes the group's toggle into the input (on Firefox's own picker button first), then steps
  // through year, day and month.
  await tabTo(tab, 'Due', 'Shift+Tab');
  await tab.keyboard.press('Shift+Tab');
  await tab.keyboard.press('Backspace');
  await tabTo(tab, 'Start');
  assert.equal(await tab.getAttribute(input('due'), 'aria-invalid'), 'true');
  assert.equal(await description(tab, 'due'), 'Enter a complete value');
  assert.equal(await tab.evaluate(() => window.editors.due.read()), undefined);

  for (let i = 0; i < DATE_STOPS; i++) await tab.keyboard.press('Shift+Tab');
  await clearSections(tab, 'Due');
  assert.equal(await focused(tab), 'Start');
  assert.equal(await tab.getAttribute(input('due'), 'aria-invalid'), null, 'an empty value is not incomplete');
  assert.equal(await description(tab, 'due'), '');
  assert.equal(await tab.evaluate(() => window.editors.due.read()), null);
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 2);
  assert.deepEqual(await record(tab), INITIAL, 'due written back as null');
  await tab.done();
});

// 2026-11-01 01:00 to 01:59 occurs twice in New York; the editor and the write take the first, still in EDT.
for (const [time, offset, saved] of [
  ['0130A', '-04:00', '2026-11-01T01:30:00.000-0400'],
  ['0159A', '-04:00', '2026-11-01T01:59:00.000-0400'],
  ['0200A', '-05:00', '2026-11-01T02:00:00.000-0500'],
]) {
  test(`a wall time entered as ${time} on the New York DST end day shows and saves UTC${offset}`, { skip }, async () => {
    const tab = await open();
    await tabTo(tab, 'Start');
    await typeSections(tab, sections('11012026', time));
    assert.equal(await description(tab, 'start'), `America/New_York (UTC${offset})`, 'no gap note: the time exists');
    await save(tab);
    assert.deepEqual(await record(tab), { ...INITIAL, start: saved });
    await tab.done();
  });
}

test('a range start in a DST gap counts from past the gap: an earlier end is marked, an end at the taken time is valid', { skip }, async () => {
  const tab = await open();
  await tabTo(tab, 'Review start');
  await typeSections(tab, sections('03082026', '0230A'));
  await tabTo(tab, 'Review end');
  await typeSections(tab, sections('03082026', '0315A'));
  await tabTo(tab, 'Estimate');
  assert.equal(await tab.getAttribute(input('Review end'), 'aria-invalid'), 'true', '03:15 is before 02:30, taken as 03:30');
  assert.equal(await description(tab, 'Review end'), 'America/New_York (UTC-04:00) End is before the start');
  assert.equal(await tab.evaluate(() => window.ranges.review.read()), undefined);

  await tabTo(tab, 'Review start', 'Shift+Tab');
  await tabTo(tab, 'Review end');
  await typeSections(tab, sections('03082026', '0330A'));
  assert.equal(await tab.getAttribute(input('Review end'), 'aria-invalid'), null, 'a zero-length range is valid');
  await save(tab);
  assert.deepEqual(await record(tab), { ...INITIAL, reviewStart: '2026-03-08T03:30:00.000-0400', reviewEnd: '2026-03-08T03:30:00.000-0400' });
  await tab.done();
});

for (const [name, key] of [['Review end', 'reviewEnd'], ['Review start', 'reviewStart']]) {
  test(`a range with its ${name.split(' ')[1]} emptied by keyboard saves that end as null and keeps the other`, { skip }, async () => {
    const tab = await open();
    await tabTo(tab, name);
    await clearSections(tab, name);
    assert.equal(await tab.getAttribute(input(name), 'aria-invalid'), null);
    assert.equal((await tab.evaluate(() => window.ranges.review.read()))[key === 'reviewStart' ? 'start' : 'end'], null);
    await save(tab);
    assert.deepEqual(await record(tab), { ...INITIAL, [key]: null });
    await tab.done();
  });
}

for (const [name, key, shown] of [['Estimate', 'estimate', ''], ['Tracked', 'tracked', 'Clock time in hours and minutes']]) {
  test(`a ${key === 'estimate' ? 'work' : 'clock-time'} duration whose text is deleted saves as null`, { skip }, async () => {
    const tab = await open();
    await tabTo(tab, name);
    await tab.keyboard.press('ControlOrMeta+A');
    await tab.keyboard.press('Backspace');
    await tab.keyboard.press('Tab');
    assert.equal(await description(tab, key), shown, 'no length to show');
    assert.equal(await tab.getAttribute(input(key), 'aria-invalid'), null);
    assert.equal(await tab.evaluate((k) => window.durations[k].read(), key), null);
    await save(tab);
    assert.deepEqual(await record(tab), { ...INITIAL, [key]: null });
    await tab.done();
  });
}

const exceptions = (tab) => tab.$$eval('.fs-recurrence-exceptions li', (els) => els.map((el) => el.firstChild.textContent));

test('removing the last exception moves focus to the one before, then to the date input, and hides the list', { skip }, async () => {
  const tab = await open();
  await tabTo(tab, 'Remove 2026-11-11 09:30');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Remove 2026-10-28 09:30');
  assert.deepEqual(await exceptions(tab), ['2026-10-28 09:30']);
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Date to skip');
  assert.equal(await tab.locator('.fs-recurrence-exceptions ul').isHidden(), true);
  await save(tab);
  assert.deepEqual(await seriesLines(tab), [RRULE]);
  await tab.done();

  const single = await open('?series=year-end-freeze@contract.example');
  await tabTo(single, 'Remove 2027-12-25');
  await single.keyboard.press('Enter');
  assert.equal(await focused(single), 'Date to skip', 'a sole exception hands focus to the date input');
  assert.equal(await single.locator('.fs-recurrence-exceptions ul').isHidden(), true);
  await single.done();
});

test('an exception date entered again is not added twice and not reported; the same day at another time is a new one', { skip }, async () => {
  const tab = await open();
  await probe(tab, (el) => {
    window.reports = [];
    const at = (d, h) => Date.UTC(2026, 2, d, h);
    window.createRecurrenceEditor(el, {
      label: 'Series',
      value: { rrule: 'FREQ=WEEKLY', exdate: [at(9, 9), at(16, 14)] },
      start: { wall: at(2, 9), dateOnly: false },
      zone: 'UTC',
      onChange: (v) => window.reports.push(v.exdate),
    });
  });
  const reports = () => tab.evaluate(() => window.reports.splice(0));
  await tabTo(tab, 'Date to skip');
  await typeSections(tab, ['03', '09', '2026']);
  await tab.keyboard.press('Enter');
  assert.deepEqual(await exceptions(tab), ['2026-03-09 09:00', '2026-03-16 14:00']);
  assert.deepEqual(await reports(), [], 'no change, no onChange');
  assert.equal(await tab.getByLabel('Date to skip', { exact: true }).inputValue(), '', 'the input is emptied');

  // Enter leaves focus on the year section; round to the button before the input, so Tab lands on its month. Forward,
  // as WebKit's Option+Shift+Tab out of a date input passes over the buttons before it.
  await tabTo(tab, 'Remove 2026-03-16 14:00');
  await tab.keyboard.press('Tab');
  await typeSections(tab, ['03', '16', '2026']);
  await tab.keyboard.press('Enter');
  assert.deepEqual(await exceptions(tab), ['2026-03-09 09:00', '2026-03-16 09:00', '2026-03-16 14:00'], 'the instance at the series time of day');
  assert.equal((await reports()).length, 1);
  await tab.done();
});

test('a partly entered exception date is marked incomplete on Enter and not added; completed, Enter adds it', { skip }, async () => {
  const tab = await open();
  const date = control(tab, 'Date to skip');
  await tabTo(tab, 'Date to skip');
  await typeSections(tab, ['11', '16', '']);
  await tab.keyboard.press('Enter');
  assert.deepEqual(await exceptions(tab), ['2026-10-28 09:30', '2026-11-11 09:30'], 'nothing added');
  assert.equal(await date.getAttribute('aria-invalid'), 'true');
  assert.equal(await describedBy(date), 'Enter a complete value');
  assert.equal(await tab.evaluate(() => window.repeat.read()), undefined);

  // Enter leaves focus on the year section, the one still empty.
  await tab.keyboard.type('2026');
  assert.equal(await date.getAttribute('aria-invalid'), null, 'the mark clears once the date is complete');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await exceptions(tab), ['2026-10-28 09:30', '2026-11-11 09:30', '2026-11-16 09:30']);
  await save(tab);
  assert.deepEqual(await seriesLines(tab), [RRULE, 'EXDATE;TZID=Europe/Berlin:20261028T093000,20261111T093000,20261116T093000']);
  await tab.done();
});

test('a fifth year digit never leaves a date past 9999-12-31 to save: date inputs keep four digits, a date and time is too large', { skip }, async () => {
  // Where a fifth year digit goes: Chrome keeps a date input to four digits by its max and takes the digit into
  // a date-and-time year, WebKit takes it into both, past the max. Firefox ends both years at four digits: the digit goes
  // on to the hour of a date and time, and starts the year of a date input again, 0001 once focus leaves. A year past
  // 9999 is marked too large and native validation stops the submit.
  const fifth = { chromium: { date: false, time: true }, firefox: { date: false, time: false }, webkit: { date: true, time: true } }[BROWSER];
  const year = (five) => (five ? /^\d{5}-\d\d-\d\d/ : /^\d{4}-\d\d-\d\d/);
  const tab = await open();
  await tabTo(tab, 'Due');
  await typeSections(tab, ['07', '15', '20261']);
  assert.match(await tab.inputValue(input('due')), year(fifth.date));
  await tabTo(tab, 'Start');
  await typeSections(tab, ['07', '15', '20261']);
  await tabTo(tab, 'Last date');
  assert.match(await tab.inputValue(input('start')), year(fifth.time));
  for (const [key, five] of [['due', fifth.date], ['start', fifth.time]]) {
    assert.equal(await tab.evaluate((key) => window.editors[key].read(), key) === undefined, five, `${key}: no value past 9999 reads`);
    assert.equal(await tab.getAttribute(input(key), 'aria-invalid'), five ? 'true' : null);
    assert.equal(/Too large to save$/.test(await description(tab, key)), five);
  }
  const last = control(tab, 'Last date');
  await typeSections(tab, ['11', '18', '20261']);
  assert.match(await last.inputValue(), year(fifth.date));
  await tabTo(tab, 'Date to skip');
  assert.equal(/Too large to save$/.test(await describedBy(last)), fifth.date, 'a last date past 9999 is marked too large once focus leaves');
  await typeSections(tab, ['11', '16', '20261']);
  await tab.keyboard.press('Enter');
  for (const text of await exceptions(tab)) assert.match(text, /^\d{4}-\d\d-\d\d /, 'no exception past 9999 is added');
  assert.equal(/Too large to save$/.test(await describedBy(control(tab, 'Date to skip'))), fifth.date);
  await save(tab);
  // In Firefox no year passes 9999, but the last date, year 0001 once focus left, is before the start.
  assert.equal(await tab.evaluate(() => window.saves()), 0, 'native form validation stops the submit');
  await tab.done();
});

test('a late 9999-12-31 time west of UTC whose instant falls in year 10000 is too large; the last minute in 9999 saves', { skip }, async () => {
  const tab = await open();
  // Only the date changes, so the shown 19:00 in New York (UTC-05:00) stays: 10000-01-01T00:00Z.
  await tabTo(tab, 'Start');
  await typeSections(tab, ['12', '31', '9999']);
  await tabTo(tab, 'Last date');
  assert.equal(await tab.inputValue(input('start')), '9999-12-31T19:00');
  assert.equal(await tab.evaluate(() => window.editors.start.read()), undefined);
  assert.equal(await tab.getAttribute(input('start'), 'aria-invalid'), 'true');
  assert.match(await description(tab, 'start'), /Too large to save$/);
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 0, 'native form validation stops the submit');

  // Arrow keys step the hour and wrap the minute the same on a 12- and a 24-hour clock: 18:59, 23:59Z.
  await tab.evaluate(() => window.editors.start.focus());
  for (let i = 0; i < 3; i++) await tab.keyboard.press('Tab');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await tab.inputValue(input('start')), '9999-12-31T18:59');
  assert.equal(await tab.getAttribute(input('start'), 'aria-invalid'), null, 'the mark clears at once');
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 1);
  assert.equal((await record(tab)).start, '9999-12-31T18:59:00.000-0500');
  await tab.done();
});

test('an instant before 0001-01-01 is refused like the year upper bound', { skip }, async () => {
  // Tokyo kept +09:18:59 then, so the shown 09:00 on 0001-01-01 is 0000-12-31T23:41:01Z.
  const tab = await open('?zone=Asia/Tokyo');
  await tabTo(tab, 'Start');
  await typeSections(tab, ['01', '01', '0001']);
  await tabTo(tab, 'Last date');
  assert.equal(await tab.inputValue(input('start')), '0001-01-01T09:00');
  assert.equal(await tab.evaluate(() => window.editors.start.read()), undefined);
  assert.equal(await tab.getAttribute(input('start'), 'aria-invalid'), 'true');
  assert.match(await description(tab, 'start'), /Too early to save$/);
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 0, 'native form validation stops the submit');

  await tab.evaluate(() => window.editors.start.focus());
  await typeSections(tab, ['01', '01', '2026']);
  await tabTo(tab, 'Last date');
  assert.equal(await tab.inputValue(input('start')), '2026-01-01T09:00');
  assert.equal(await tab.getAttribute(input('start'), 'aria-invalid'), null);
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 1);
  assert.equal((await record(tab)).start, '2026-01-01T09:00:00.000+0900');
  await tab.done();
});

test('a zoned time in year 50 is taken and saved in year 50', { skip }, async () => {
  const tab = await open('?zone=UTC');
  await tabTo(tab, 'Start');
  await typeSections(tab, ['01', '01', '0050']);
  await tabTo(tab, 'Last date');
  assert.equal(await tab.inputValue(input('start')), '0050-01-01T00:00');
  assert.equal(await tab.getAttribute(input('start'), 'aria-invalid'), null);
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 1);
  assert.equal((await record(tab)).start, '0050-01-01T00:00:00.000+0000');
  await tab.done();
});

test('a last date of 9999-12-31 west of UTC saves an UNTIL in 9999 that the editor reads back', { skip }, async () => {
  // Los Angeles is UTC-08:00, so the end of 9999-12-31 there is 10000-01-01T07:59:59Z, past what an UNTIL holds.
  for (const [day, rrule] of [['31', 'FREQ=DAILY;UNTIL=99991231T235959Z'], ['30', 'FREQ=DAILY;UNTIL=99991231T075959Z']]) {
    const tab = await open();
    await probe(tab, (el) => {
      window.repeat = window.createRecurrenceEditor(el, {
        label: 'Series',
        value: { rrule: 'FREQ=DAILY;UNTIL=20261231T075959Z', exdate: [] },
        start: { wall: Date.UTC(2026, 10, 2, 9, 30), dateOnly: false },
        zone: 'America/Los_Angeles',
      });
    });
    await tabTo(tab, 'Last date');
    await typeSections(tab, ['12', day, '9999']);
    await tabTo(tab, 'Date to skip');
    assert.equal(await control(tab, 'Last date').inputValue(), `9999-12-${day}`);
    assert.equal((await tab.evaluate(() => window.repeat.read()))?.rrule, rrule, `9999-12-${day}`);
    assert.doesNotMatch(await describedBy(control(tab, 'Last date')), /Too large to save$/, `9999-12-${day} not marked too large`);
    await tab.done();
  }
});

test('a stored UNTIL of 99991231T235959Z on a series west of UTC is read back unchanged, not marked too large', { skip }, async () => {
  // The last instance, 9999-12-31 09:30 in Los Angeles, shows as the last date; the end of that day is in year 10000.
  const tab = await open();
  await probe(tab, (el) => {
    window.repeat = window.createRecurrenceEditor(el, {
      label: 'Series',
      value: { rrule: 'FREQ=DAILY;UNTIL=99991231T235959Z', exdate: [] },
      start: { wall: Date.UTC(2026, 10, 2, 9, 30), dateOnly: false },
      zone: 'America/Los_Angeles',
    });
  });
  await tabTo(tab, 'Last date');
  await tabTo(tab, 'Date to skip');
  assert.equal(await control(tab, 'Last date').inputValue(), '9999-12-31');
  assert.equal((await tab.evaluate(() => window.repeat.read()))?.rrule, 'FREQ=DAILY;UNTIL=99991231T235959Z');
  assert.doesNotMatch(await describedBy(control(tab, 'Last date')), /Too large to save$/);
  await tab.done();
});

test('focus() goes to the interval when the frequency is kept as read, else to the frequency', { skip }, async () => {
  for (const series of ['monthly-demo@contract.example', 'weekly-review@contract.example']) {
    const tab = await open(`?series=${series}`);
    await tab.evaluate(() => window.repeat.focus());
    assert.equal(await focused(tab), 'Repeat', series);
    await tab.done();
  }
  const tab = await open();
  await probe(tab, (el) => {
    window.repeat = window.createRecurrenceEditor(el, { label: 'Series', value: { rrule: 'FREQ=MONTHLY;BYDAY=-2FR', exdate: [] }, start: { wall: Date.UTC(2026, 9, 23), dateOnly: true } });
    window.repeat.focus();
  });
  assert.equal(await focused(tab), 'Interval in months', 'BYDAY=-2FR is kept as read');
  await tab.done();
});

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
for (const [rrule, days, after] of [
  ['FREQ=WEEKLY;BYDAY=MO;WKST=SU', [WEEK[6], ...WEEK.slice(0, 6)], 'FREQ=WEEKLY;BYDAY=SU,MO;WKST=SU'],
  ['FREQ=WEEKLY;BYDAY=MO', WEEK, 'FREQ=WEEKLY;BYDAY=MO,SU'],
]) {
  test(`weekdays of ${rrule} are shown and tabbed from the rule's week start, which the edited rule keeps`, { skip }, async () => {
    const tab = await open();
    await probe(
      tab,
      (el, rrule) => {
        window.probed = window.createRecurrenceEditor(el, { label: 'Series', value: { rrule, exdate: [] }, start: { wall: Date.UTC(2026, 2, 2, 9), dateOnly: false }, zone: 'UTC' });
      },
      rrule,
    );
    assert.deepEqual(await tab.$$eval('.fs-recurrence-days label', (els) => els.map((el) => el.textContent)), days);
    await tabTo(tab, 'Interval in weeks');
    const order = [];
    for (let i = 0; i < 7; i++) {
      await tab.keyboard.press('Tab');
      order.push(await focused(tab));
    }
    assert.deepEqual(order, days, 'Tab order follows the shown order');
    for (let i = days.indexOf('Sunday'); i < 6; i++) await tab.keyboard.press('Shift+Tab');
    await tab.keyboard.press('Space');
    assert.equal(await tab.evaluate(() => window.probed.read().rrule), after);
    await tab.done();
  });
}

test('a recurrence editor given an RRULE that does not parse throws RRuleError and adds nothing to the page', { skip }, async () => {
  const tab = await open();
  const thrown = await probe(tab, (el) =>
    ['FREQ=BOGUS', ''].map((rrule) => {
      try {
        window.createRecurrenceEditor(el, { label: 'Series', value: { rrule, exdate: [] }, start: { wall: 0, dateOnly: true }, zone: 'UTC' });
        return 'created';
      } catch (e) {
        return `${e.name} ${el.childElementCount}`;
      }
    }),
  );
  assert.deepEqual(thrown, ['RRuleError 0', 'RRuleError 0'], 'an unknown FREQ and an empty rule');
  await tab.done();
});

// Each text of the table names its key and the arguments it got, so a text taken from the default table shows.
const MESSAGE_FUNCTIONS = ['zone', 'recordZone', 'gap', 'start', 'end', 'rangeDays', 'rangeTime', 'workTotal', 'elapsedTotal', 'frequency', 'interval', 'weekday', 'monthName', 'repeatsOnKind', 'ordinal', 'ending', 'keptParts', 'removeException'];
const MESSAGE_TEXTS = ['incomplete', 'floating', 'endBeforeStart', 'nonWorking', 'elapsed', 'invalidWork', 'invalidElapsed', 'repeat', 'weekdays', 'month', 'repeatsOn', 'monthDay', 'occurrence', 'weekdayOfMonth', 'noSuchDay', 'ends', 'count', 'until', 'wholeNumber', 'tooLarge', 'noWeekday', 'untilBeforeStart', 'exceptions', 'exceptionDate', 'addException'];

test('a message table replacing every key changes every text the editors show by keyboard, with the arguments it gets', { skip }, async () => {
  const tab = await open();
  await probe(
    tab,
    (el, functions, texts) => {
      const messages = Object.fromEntries([...functions.map((k) => [k, (...a) => `X-${k}(${a.join('|')})`]), ...texts.map((k) => [k, `X-${k}`])]);
      const day = (d) => ({ wall: Date.UTC(2026, 2, d), dateOnly: true });
      window.createTimeEditor(el, { label: 'Gap', value: null, zone: 'America/New_York', recordZone: 'Europe/London', messages });
      window.createRangeEditor(el, { label: 'Span', start: null, end: null, dateOnly: true, messages });
      window.createDurationEditor(el, { label: 'Work', value: null, basis: 'work', hoursPerDay: 8, daysPerWeek: 5, messages });
      window.createDurationEditor(el, { label: 'Clock', value: null, basis: 'elapsed', messages });
      window.createRecurrenceEditor(el, { label: 'Series', value: { rrule: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20260401', exdate: [day(9).wall] }, start: day(2), messages });
      window.createRecurrenceEditor(el, { label: 'Kept', value: { rrule: 'FREQ=MONTHLY;BYDAY=-2FR', exdate: [] }, start: day(20), messages });
      window.createRangeEditor(el, { label: 'Days', start: day(9), end: day(13), messages });
      const at = (h, m) => ({ wall: Date.UTC(2026, 2, 9, h, m), dateOnly: false });
      window.createRangeEditor(el, { label: 'Hours', start: at(9, 0), end: at(17, 30), floating: 'date-time', messages });
      window.createRecurrenceEditor(el, { label: 'Yearly', value: { rrule: 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28', exdate: [] }, start: day(2), messages });
    },
    MESSAGE_FUNCTIONS,
    MESSAGE_TEXTS,
  );
  const shown = (name) => describedBy(tab.getByLabel(name, { exact: true }).first());
  const texts = (selector) => tab.$$eval(selector, (els) => els.map((el) => el.textContent));
  const choice = (n) => tab.locator('#probe .fs-recurrence').first().locator('select').nth(n).evaluate((s) => [s.labels[0].textContent, ...[...s.options].map((o) => o.text)]);

  await tabTo(tab, 'Gap');
  await typeSections(tab, sections('03082026', '0230A'));
  assert.equal(await shown('Gap'), 'X-zone(America/New_York|-04:00) X-recordZone(Europe/London|+00:00) X-gap(03:30)');

  await tabTo(tab, 'X-start(Span)');
  await typeSections(tab, ['03', '13', '2026']);
  await tabTo(tab, 'X-end(Span)');
  await typeSections(tab, ['03', '09', '2026']);
  await tabTo(tab, 'Work');
  assert.equal(await shown('X-end(Span)'), 'X-endBeforeStart');

  await tab.keyboard.type('P1D');
  await tab.keyboard.press('Tab');
  assert.equal(await shown('Work'), 'X-invalidWork');
  assert.equal(await shown('Clock'), 'X-elapsed', 'blank clock-time text');
  await tab.keyboard.type('1d');
  await tab.keyboard.press('Tab');
  assert.equal(await shown('Clock'), 'X-invalidElapsed');
  await tabTo(tab, 'Work', 'Shift+Tab');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('99999999999999999999h');
  assert.equal(await shown('Work'), 'X-tooLarge');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('1d 4h');
  assert.equal(await shown('Work'), 'X-workTotal(12|0|8)');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('1h 5m');
  assert.equal(await shown('Clock'), 'X-elapsedTotal(1|5)');

  assert.deepEqual(await choice(0), ['X-repeat', 'X-frequency()', 'X-frequency(DAILY)', 'X-frequency(WEEKLY)', 'X-frequency(MONTHLY)', 'X-frequency(YEARLY)']);
  assert.deepEqual(await choice(1), ['X-month', ...Array.from({ length: 12 }, (_, i) => `X-monthName(${i + 1})`)]);
  assert.deepEqual(await choice(2), ['X-repeatsOn', 'X-repeatsOnKind(day)', 'X-repeatsOnKind(weekday)']);
  assert.deepEqual((await choice(3))[0], 'X-monthDay');
  assert.deepEqual(await choice(4), ['X-occurrence', ...[1, 2, 3, 4, -1].map((n) => `X-ordinal(${n})`)]);
  assert.deepEqual(await choice(5), ['X-weekdayOfMonth', ...['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].map((d) => `X-weekday(${d})`)]);
  assert.deepEqual(await choice(6), ['X-ends', 'X-ending(never)', 'X-ending(count)', 'X-ending(until)']);
  assert.deepEqual(await texts('#probe legend'), ['Series', 'X-weekdays', 'X-exceptions', 'Kept', 'X-weekdays', 'X-exceptions', 'Yearly', 'X-weekdays', 'X-exceptions']);
  assert.deepEqual((await texts('#probe .fs-recurrence-days label')).slice(0, 7), ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].map((d) => `X-weekday(${d})`));
  assert.deepEqual((await texts('#probe .fs-recurrence > span > label')).slice(0, 5), ['X-repeat', 'X-interval(WEEKLY)', 'X-ends', 'X-count', 'X-until']);
  assert.equal(await tab.locator('#probe .fs-recurrence-kept').nth(1).textContent(), 'X-keptParts(BYDAY=-2FR|MONTHLY)');
  assert.equal(await tab.locator('#probe .fs-recurrence-exceptions label').first().textContent(), 'X-exceptionDate');
  assert.equal(await tab.locator('#probe .fs-recurrence-exceptions .fs-recurrence-add > button').first().textContent(), 'X-addException');

  await tabTo(tab, 'X-interval(WEEKLY)');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('0');
  await tab.keyboard.press('Tab');
  assert.equal(await shown('X-interval(WEEKLY)'), 'X-wholeNumber');
  await tab.keyboard.press('Space');
  assert.equal(await describedBy(tab.getByLabel('X-weekday(MO)').first()), 'X-noWeekday', 'Monday unchecked');
  await tabTo(tab, 'X-until');
  await typeSections(tab, ['02', '01', '2026']);
  await tabTo(tab, 'X-exceptionDate');
  assert.equal(await shown('X-until'), 'X-untilBeforeStart');
  await typeSections(tab, ['03', '16', '2026']);
  await tab.keyboard.press('Enter');
  assert.deepEqual(await tab.locator('#probe .fs-recurrence').first().locator('li button').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label'))), [
    'X-removeException(2026-03-09)',
    'X-removeException(2026-03-16)',
  ]);
  assert.deepEqual(await texts('#probe .fs-time-range-length'), ['', 'X-rangeDays(5)', 'X-rangeTime(8|30)'], 'none on the reversed range');
  await tabTo(tab, 'X-monthDay');
  await tab.keyboard.type('30');
  assert.equal(await describedBy(tab.getByLabel('X-monthDay', { exact: true }).last()), 'X-noSuchDay');
  await tab.done();
});

test('a message table replacing some keys leaves the default text of every other key', { skip }, async () => {
  const tab = await open('?messages=custom');
  await tabTo(tab, 'Start');
  await typeSections(tab, sections('03082026', '0230A'));
  assert.equal(await description(tab, 'start'), 'Zeitzone America/New_York, UTC-04:00 Skipped by a clock change, taken as 03:30');
  await tabTo(tab, 'Plan, Beginn');
  await typeSections(tab, ['03', '13', '2026']);
  await tabTo(tab, 'Plan, Ende');
  await typeSections(tab, ['03', '09', '2026']);
  await tabTo(tab, 'Estimate');
  assert.equal(await description(tab, 'Plan, Ende'), 'End is before the start');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('P1D');
  await tab.keyboard.press('Tab');
  assert.equal(await description(tab, 'estimate'), 'Enter a length such as 1d 4h');
  for (const name of ['Interval in weeks', 'Ends', 'Last date', 'Date to skip']) assert.equal(await control(tab, name).count(), 1, name);
  for (const name of ['Remove 2026-10-28 09:30', 'Skip date']) assert.equal(await tab.getByRole('button', { name, exact: true }).count(), 1, name);
  await tab.done();
});

test('a date-only field given floating takes a date input with no floating text and reads a date only', { skip }, async () => {
  const tab = await open();
  const made = await probe(tab, (el) =>
    [
      ['Day', null, 'date-time'],
      ['Day of time', { wall: Date.UTC(2026, 6, 14), dateOnly: true }, 'time'],
      ['Floating', null, 'date-time'],
    ].map(([label, value, floating], i) => {
      const editor = window.createTimeEditor(el, { label, value, dateOnly: i < 2, floating, zone: 'America/New_York' });
      (window.probed ??= {})[label] = editor;
      return editor.element.querySelector('input').type;
    }),
  );
  assert.deepEqual(made, ['date', 'date', 'datetime-local']);
  const shown = (name) => describedBy(tab.getByLabel(name, { exact: true }));
  assert.equal(await shown('Day'), '');
  assert.equal(await shown('Day of time'), '');
  assert.equal(await shown('Floating'), 'Same time in every time zone', 'a timed field shows it');
  await tabTo(tab, 'Day');
  await typeSections(tab, ['07', '15', '2026']);
  await tabTo(tab, 'Day of time');
  assert.equal(await shown('Day'), '');
  assert.deepEqual(await tab.evaluate(() => window.probed.Day.read()), { wall: Date.UTC(2026, 6, 15), dateOnly: true });
  await tab.done();
});

/**
 * The browser's accessibility node for the control named `name`: whether a screen reader may set its value (`settable`
 * for a date or time input, not `readonly` for a text input), whether it takes focus, its value and its description.
 */
async function axNode(tab, name) {
  const cdp = await tab.context().newCDPSession(tab);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const node = nodes.find((n) => n.name?.value === name && !['StaticText', 'InlineTextBox'].includes(n.role?.value));
  const state = (key) => node?.properties?.find((p) => p.name === key)?.value.value ?? false;
  return {
    settable: node?.role?.value === 'textbox' ? !state('readonly') : state('settable'),
    focusable: state('focusable'),
    value: node?.value?.value,
    description: node?.description?.value ?? '',
  };
}

const READ_ONLY = ['Read day', 'Read time', 'Read span start', 'Read span end', 'Read length'];

test('a read-only editor takes no key, paste or picker input, stays focusable and described, and reads its value', { skip }, async (t) => {
  const tab = await open();
  await tab.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const given = await probe(tab, (el) => {
    const day = (d) => ({ wall: Date.UTC(2026, 2, d), dateOnly: true });
    window.reports = [];
    const log = (name) => (value) => window.reports.push([name, value]);
    window.probed = {
      day: window.createTimeEditor(el, { label: 'Read day', value: day(2), readOnly: true, onChange: log('day') }),
      time: window.createTimeEditor(el, { label: 'Read time', value: { wall: Date.UTC(2026, 2, 10, 13), dateOnly: false }, zone: 'Europe/London', readOnly: true, onChange: log('time') }),
      span: window.createRangeEditor(el, { label: 'Read span', start: day(9), end: day(13), readOnly: true, onChange: log('span') }),
      length: window.createDurationEditor(el, { label: 'Read length', value: 90, basis: 'elapsed', readOnly: true, onChange: log('length') }),
      editable: window.createDurationEditor(el, { label: 'Editable length', value: 90, basis: 'elapsed', onChange: log('editable') }),
    };
    return Object.fromEntries(Object.entries(window.probed).map(([k, e]) => [k, e.read()]));
  });
  const values = () => tab.$$eval('#probe input', (els) => els.map((el) => el.value));
  const before = await values();
  await tab.evaluate(() => navigator.clipboard.writeText('2h'));
  // Firefox leaves the read-only date and time inputs out of the Tab order, and Playwright's WebKit would leave the page
  // on Backspace.
  if (!READ_ONLY_DATE_IN_TAB_ORDER) {
    await tab.keyboard.press('Tab');
    assert.equal(await focused(tab), 'Read length', 'Tab passes over the read-only date and time inputs');
  }
  for (const name of READ_ONLY_DATE_IN_TAB_ORDER ? READ_ONLY : ['Read length']) {
    await tabTo(tab, name);
    await tab.keyboard.type('0715202610');
    for (const key of ['ArrowUp', 'ArrowDown', ...(BACKSPACE_GOES_BACK ? [] : ['Backspace']), 'Delete', 'ControlOrMeta+X', 'ControlOrMeta+V', 'Alt+ArrowDown', 'Space', 'Enter']) await tab.keyboard.press(key);
    await tab.keyboard.press('Escape');
    assert.equal(await focused(tab), name, `${name} keeps focus`);
  }
  assert.deepEqual(await values(), before, 'no input changed');
  assert.deepEqual(await tab.evaluate(() => Object.fromEntries(Object.entries(window.probed).map(([k, e]) => [k, e.read()]))), given, 'read() gives the values passed');
  assert.deepEqual(await tab.evaluate(() => window.reports), [], 'no change reported');

  await tabTo(tab, 'Editable length');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.press('ControlOrMeta+V');
  assert.deepEqual(await tab.evaluate(() => window.reports), [['editable', 120]], 'the same paste reaches an editable input');

  for (const name of [...READ_ONLY, 'Editable length']) assert.equal(await tab.getByLabel(name, { exact: true }).isDisabled(), false, `${name} is not disabled`);
  const takesFocus = (name) =>
    tab.getByLabel(name, { exact: true }).evaluate((el) => {
      el.focus();
      return document.activeElement === el;
    });
  for (const name of READ_ONLY) assert.equal(await takesFocus(name), READ_ONLY_DATE_IN_TAB_ORDER || name === 'Read length', `focus() on ${name}`);
  assert.equal(await description(tab, 'Read time'), 'Europe/London (UTC+00:00)', 'the zone text still describes it');
  assert.equal(await describedBy(tab.getByRole('group', { name: 'Read span' })), '5 days', 'the range length still describes its group');
  assert.equal(await description(tab, 'Read length'), '= 1 h 30 min of clock time');
  await noSeriousAxe(tab);

  if (!cdpGate(t)) return tab.done();
  const ax = [];
  for (const name of [...READ_ONLY, 'Editable length']) {
    const { settable, focusable, value } = await axNode(tab, name);
    ax.push([name, settable, focusable, value]);
  }
  assert.deepEqual(
    ax,
    [
      ['Read day', false, true, '2026-03-02'],
      ['Read time', false, true, '2026-03-10T13:00'],
      ['Read span start', false, true, '2026-03-09'],
      ['Read span end', false, true, '2026-03-13'],
      ['Read length', false, true, '1h 30m'],
      ['Editable length', true, true, '2h'],
    ],
    'a screen reader reads each value and may not set a read-only one',
  );
  assert.equal((await axNode(tab, 'Read time')).description, 'Europe/London (UTC+00:00)', 'the zone text still describes it');
  assert.equal((await axNode(tab, 'Read span')).description, '5 days', 'the range length still describes its group');
  assert.equal((await axNode(tab, 'Read length')).description, '= 1 h 30 min of clock time');
  await tab.done();
});

test('a value with an original zone shows that zone, as the field gives it, after the display zone', { skip }, async (t) => {
  const field = keyField('at', isoLocalDateTime, { zone: 'tz' });
  const row = { at: '2026-03-10T09:00', tz: 'US/Eastern' };
  const value = field.read(row, 'Europe/London');
  assert.deepEqual(value, { wall: Date.UTC(2026, 2, 10, 13), dateOnly: false }, '09:00 in New York is 13:00 in London');

  const tab = await open();
  // WebKit's Intl keeps the alias as given; the field gives the canonical name in every browser.
  const recordZone = await tab.evaluate((row) => window.keyField('at', window.isoLocalDateTime, { zone: 'tz' }).zone(row), row);
  assert.equal(recordZone, 'America/New_York', 'decision B: the canonical name of the record zone');
  await probe(
    tab,
    (el, value, recordZone) => {
      window.createTimeEditor(el, { label: 'Moved', value, zone: 'Europe/London', recordZone });
      window.createRangeEditor(el, { label: 'Stay', start: value, end: { wall: value.wall + 3_600_000, dateOnly: false }, zone: 'Europe/London', recordZone });
      window.createRangeEditor(el, { label: 'Trip', start: value, end: value, zone: 'Europe/London', recordZone: { start: recordZone, end: 'Europe/Paris' } });
      window.createRangeEditor(el, { label: 'Away', start: value, end: value, zone: 'Europe/London', recordZone: { end: recordZone } });
      window.createTimeEditor(el, { label: 'Home', value: { wall: Date.UTC(2026, 2, 10, 9), dateOnly: false }, zone: 'US/Eastern', recordZone });
      window.createTimeEditor(el, { label: 'Wall', value, zone: 'Europe/London', recordZone, floating: 'date-time' });
      window.createTimeEditor(el, { label: 'Date', value: { wall: Date.UTC(2026, 2, 10), dateOnly: true }, zone: 'Europe/London', recordZone });
      window.createTimeEditor(el, { label: 'Iceland', value: { wall: Date.UTC(2026, 2, 10, 9), dateOnly: false }, zone: 'UTC', recordZone: 'Atlantic/Reykjavik' });
    },
    value,
    recordZone,
  );
  const shown = (name) => describedBy(tab.getByLabel(name, { exact: true }));
  assert.equal(await shown('Moved'), 'Europe/London (UTC+00:00) Saved in America/New_York (UTC-04:00)', 'past the US clock change, before the UK one');
  assert.equal(await shown('Stay start'), 'Europe/London (UTC+00:00) Saved in America/New_York (UTC-04:00)', 'one zone for both range ends');
  assert.equal(await shown('Stay end'), 'Europe/London (UTC+00:00) Saved in America/New_York (UTC-04:00)', 'one zone for both range ends');
  assert.equal(await shown('Trip start'), 'Europe/London (UTC+00:00) Saved in America/New_York (UTC-04:00)', 'a zone per end');
  assert.equal(await shown('Trip end'), 'Europe/London (UTC+00:00) Saved in Europe/Paris (UTC+01:00)', 'a zone per end');
  assert.equal(await shown('Away start'), 'Europe/London (UTC+00:00)', 'none for an end given none');
  assert.equal(await shown('Away end'), 'Europe/London (UTC+00:00) Saved in America/New_York (UTC-04:00)');
  assert.equal(await shown('Home'), 'US/Eastern (UTC-04:00)', 'none when the display zone is the same zone by another name');
  assert.equal(await shown('Wall'), 'Same time in every time zone', 'none on a floating value');
  assert.equal(await shown('Date'), '', 'none on a date-only value');
  assert.equal(await shown('Iceland'), 'UTC (UTC+00:00) Saved in Atlantic/Reykjavik (UTC+00:00)', 'another zone with the same offsets is still another zone');

  await tabTo(tab, 'Moved');
  await typeSections(tab, ['03', '30', '2026']);
  assert.equal(await shown('Moved'), 'Europe/London (UTC+01:00) Saved in America/New_York (UTC-04:00)', 'the offsets follow the entered date');
  await tab.keyboard.press('Shift+Tab');
  await tab.keyboard.press('Shift+Tab');
  await tab.keyboard.type('01');
  assert.equal(await shown('Moved'), 'Europe/London (UTC+00:00) Saved in America/New_York (UTC-05:00)', 'January in both zones');
  await noSeriousAxe(tab);
  if (!cdpGate(t)) return tab.done();
  assert.equal((await axNode(tab, 'Moved')).description, 'Europe/London (UTC+00:00) Saved in America/New_York (UTC-05:00)', 'as a screen reader gets it');
  await tab.done();
});

test('a range shows its length: days with the end day for dates, the time between the saved instants for times', { skip }, async (t) => {
  const tab = await open();
  const length = (key) => tab.$eval(`#${key} .fs-time-range-length`, (el) => el.textContent);
  assert.equal(await length('plan'), '', 'none while an end is empty');
  assert.equal(await length('review'), '8 h', '09:00 to 17:00 +0900');
  const groupText = (name) => describedBy(tab.getByRole('group', { name, exact: true }));
  assert.equal(await groupText('Review'), '8 h', 'it describes the group');

  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['03', '09', '2026']);
  await tabTo(tab, 'Plan end');
  await typeSections(tab, ['03', '13', '2026']);
  assert.equal(await length('plan'), '5 days', 'the end day counts');
  assert.equal(await groupText('Plan'), '5 days');
  // Typed again from the first section: which section a typed day leaves focus in differs by browser.
  const retype = async (name, typed) => {
    await tabTo(tab, `${name} start`, 'Shift+Tab');
    await tabTo(tab, `${name} end`);
    await typeSections(tab, typed);
  };
  await retype('Plan', ['03', '09', '2026']);
  assert.equal(await length('plan'), '1 day', 'a one-day range');
  await retype('Plan', ['03', '08', '2026']);
  assert.equal(await length('plan'), '', 'none while the end is before the start');

  await tabTo(tab, 'Review end');
  await typeSections(tab, ['03', '08', '2026']);
  assert.equal(await length('review'), '151 h', '03-01 19:00 EST to 03-08 03:00 EDT: 152 wall hours, 151 elapsed');
  await retype('Review', sections('03082026', '0330A'));
  assert.equal(await length('review'), '151 h 30 min');
  assert.equal(await groupText('Review'), '151 h 30 min');
  await noSeriousAxe(tab);
  if (!cdpGate(t)) return tab.done();
  assert.equal((await axNode(tab, 'Review')).description, '151 h 30 min', 'as a screen reader gets it on entering the group');
  await tab.done();
});

/** Tabs to input `name`, then `n` more Tabs into its sections from the first, then presses `keys`. */
async function inSection(tab, name, n, ...keys) {
  await tabTo(tab, name);
  for (let i = 0; i < n; i++) await tab.keyboard.press('Tab');
  for (const key of keys) await tab.keyboard.press(key);
}
const shownValue = (tab, key) => tab.$eval(input(key), (el) => el.value);
const formValid = (tab) => tab.evaluate(() => document.getElementById('form').checkValidity());

test('a time step moves the minutes by the step and onto it, keeps an off-step value as read, and saves in the read form', { skip }, async () => {
  const tab = await open('?step=1200');
  assert.equal(await shownValue(tab, 'standup'), '09:30', 'the off-step 09:30 shows as read');
  assert.equal(await tab.getAttribute(input('standup'), 'aria-invalid'), null, 'and is not marked');
  assert.equal(await formValid(tab), true, 'nor fails the form');
  assert.deepEqual(await tab.evaluate(() => window.editors.standup.read()), { wall: 570 * 60_000, dateOnly: false }, 'read() gives it as read');
  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 1, 'the form submitted');
  assert.deepEqual(await record(tab), INITIAL, 'an unedited off-step value is not written');

  await inSection(tab, 'Standup', 1);
  assert.equal(await tab.$eval(input('standup'), (el) => el.step), '1200', 'the step is on while focused');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => window.saves()), 2, 'Enter in the focused off-step input submits the form');
  assert.equal(await tab.$eval(input('standup'), (el) => el.step), '1200', 'and the step is on again after it');
  // Chrome moves the minutes by the step and onto it; Firefox and WebKit move them by one, whatever the step.
  const moved = ARROWS_TAKE_STEP ? { standup: ['09:40', '09:00', '09:40'], start: '19:40', meeting: '09:20', end: '03:20' } : { standup: ['09:31', '09:32', '09:31'], start: '19:59', meeting: '09:01', end: '03:01' };
  await tab.keyboard.press('ArrowUp');
  assert.equal(await shownValue(tab, 'standup'), moved.standup[0], 'the first arrow key moves 09:30 onto the 20-minute step');
  await tab.keyboard.press('ArrowUp');
  assert.equal(await shownValue(tab, 'standup'), moved.standup[1], 'the minutes wrap within the hour, as in the native input');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await shownValue(tab, 'standup'), moved.standup[2]);
  await inSection(tab, 'Start', 4, 'ArrowDown');
  assert.equal(await shownValue(tab, 'start'), `2026-03-01T${moved.start}`, 'down from :00 wraps to the last step of the hour');
  await inSection(tab, 'Meeting', 4, 'ArrowUp');
  assert.equal(await shownValue(tab, 'meeting'), `2026-03-02T${moved.meeting}`);
  await inSection(tab, 'Review end', 4, 'ArrowUp');
  assert.equal(await shownValue(tab, 'Review end'), `2026-03-02T${moved.end}`, 'a range end takes the step too');
  await inSection(tab, 'Review start', 4);
  await tab.keyboard.type('07');
  await tabTo(tab, 'Review end');
  assert.equal(await shownValue(tab, 'Review start'), '2026-03-01T19:07', 'a typed minute off the step is kept as typed');
  assert.equal(await tab.getAttribute(input('Review start'), 'aria-invalid'), null);
  assert.equal(await tab.$eval(input('Review start'), (el) => el.step), '', 'focus left: the step is off again');
  await tabTo(tab, 'Due');
  // Checked with focus out of every stepped input: in Firefox and WebKit the focused Review end shows 03:01, off its
  // step while the step is on, until Enter or focus leaving turns the step off.
  assert.equal(await formValid(tab), true, 'so the form stays valid');
  assert.equal(await tab.$eval(input('due'), (el) => el.step), '', 'a date input takes no step');

  await save(tab);
  assert.equal(await tab.evaluate(() => window.saves()), 3);
  assert.deepEqual(await record(tab), {
    ...INITIAL,
    start: `2026-03-01T${moved.start}:00.000-0500`,
    meeting: `2026-03-02T${moved.meeting}`,
    standup: ARROWS_TAKE_STEP ? 580 : 571,
    reviewStart: '2026-03-01T19:07:00.000-0500',
    reviewEnd: `2026-03-02T${moved.end}:00.000-0500`,
  });
  await noSeriousAxe(tab);
  await tab.done();
});

test('a host Ctrl+S or Cmd+S that calls requestSubmit from inside a focused off-step input submits once', { skip }, async () => {
  const tab = await open('?step=1200');
  await tab.evaluate(() =>
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        document.getElementById('form').requestSubmit();
      }
    }),
  );
  await inSection(tab, 'Standup', 1);
  await tab.keyboard.press('Control+s');
  assert.equal(await tab.evaluate(() => window.saves()), 1, 'Ctrl+S submits the form once');
  await tab.keyboard.press('Meta+s');
  assert.equal(await tab.evaluate(() => window.saves()), 2, 'Cmd+S submits the form once');
  assert.deepEqual(await record(tab), INITIAL, 'the unedited off-step value is not written');
  assert.equal(await focused(tab), 'Standup', 'focus stays in the input');
  assert.equal(await tab.$eval(input('standup'), (el) => el.step), '1200', 'the step is on again once the modifier is released');
  // Firefox and WebKit move the minutes by one, whatever the step.
  await tab.keyboard.press('ArrowUp');
  assert.equal(await shownValue(tab, 'standup'), ARROWS_TAKE_STEP ? '09:40' : '09:31', 'an arrow key after a released modifier still lands on the step');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await shownValue(tab, 'standup'), ARROWS_TAKE_STEP ? '09:20' : '09:30');
  await tab.done();
});

test('with a time step, two typed digits in a section both land, as in the native input', { skip }, async () => {
  const tab = await open('?step=1200');
  await inSection(tab, 'Standup', 1);
  await tab.keyboard.type('45');
  assert.equal(await shownValue(tab, 'standup'), '09:45', 'typed 45 in the minutes of the off-step 09:30');
  await inSection(tab, 'Start', 4);
  await tab.keyboard.type('45');
  assert.equal(await shownValue(tab, 'start'), '2026-03-01T19:45', 'typed 45 in the minutes of a date-time input');
  await inSection(tab, 'Standup', 0);
  await tab.keyboard.type('11');
  assert.equal(await shownValue(tab, 'standup'), '11:45', 'typed 11 in the hours');
  await inSection(tab, 'Start', 3);
  await tab.keyboard.type('08');
  // Firefox and WebKit keep 19:45's PM for a typed hour, and move the minutes by one on an arrow key.
  assert.equal(await shownValue(tab, 'start'), TYPED_HOUR_KEEPS_HALF ? '2026-03-01T20:45' : '2026-03-01T08:45', 'typed 08 in the hours of a date-time input');
  await inSection(tab, 'Standup', 1, 'Control+a');
  await tab.keyboard.type('50');
  assert.equal(await shownValue(tab, 'standup'), '11:50', 'Ctrl+A, then typed 50 in the minutes');
  // Firefox moved on to the AM/PM section once the minutes were full.
  if (BROWSER === 'firefox') await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('ArrowUp');
  assert.equal(await shownValue(tab, 'standup'), ARROWS_TAKE_STEP ? '11:00' : '11:51', 'an arrow key after typing still lands on the step');
  await tab.done();
});

/** The picker popup of input `name`: whether it is open, its active option or hand, and the picker button's state. */
const pickerState = (tab, name) =>
  tab.evaluate((name) => {
    const button = document.querySelector(`button[aria-label="Choose ${name} time"]`);
    const view = document.getElementById(button.getAttribute('aria-controls'));
    const active = view.getAttribute('aria-activedescendant');
    return {
      open: view.closest('.fs-time-picker').matches(':popover-open'),
      expanded: button.getAttribute('aria-expanded'),
      active: active && document.getElementById(active).textContent,
      selected: [...view.querySelectorAll('[aria-selected=true]')].map((o) => o.textContent),
      options: view.querySelectorAll('[role=option]').length,
    };
  }, name);
const focusedValue = (tab) => tab.evaluate(() => document.activeElement.getAttribute('aria-valuetext'));

test('without a picker an input takes only the toggle of the browser picker, read-only none', { skip }, async () => {
  const tab = await open('');
  assert.equal(await tab.locator('.fs-time-picker-button[aria-haspopup]').count(), 0, 'no popover of its own');
  assert.ok((await tab.locator('.fs-time-picker-button').count()) >= 8, 'a toggle per date and time group');
  await tab.done();
  const readOnly = await open('?picker=list&readOnly');
  assert.equal(await readOnly.locator('.fs-time-picker-button').count(), 0, 'read-only');
  await readOnly.done();
});

test('a time list picker opens from its button, moves by key and type-ahead, and saves the picked time in the read form', { skip }, async (t) => {
  const tab = await open('?picker=list&step=1200&hourCycle=h23');
  assert.equal(await tab.locator('#due .fs-time-picker-button[aria-haspopup]').count(), 0, 'a date input takes no time picker');
  await tabTo(tab, 'Choose Start time');
  assert.deepEqual(await pickerState(tab, 'Start'), { open: false, expanded: 'false', active: null, selected: [], options: 72 });
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('role')), 'listbox', 'focus is on the listbox');
  assert.deepEqual(await pickerState(tab, 'Start'), { open: true, expanded: 'true', active: '19:00', selected: ['19:00'], options: 72 }, '72 times at the 20-minute step, 19:00 shown');
  await noSeriousAxe(tab);
  await tab.keyboard.press('ArrowDown');
  assert.equal((await pickerState(tab, 'Start')).active, '19:20');
  await tab.keyboard.press('End');
  assert.equal((await pickerState(tab, 'Start')).active, '23:40');
  await tab.keyboard.press('Home');
  assert.equal((await pickerState(tab, 'Start')).active, '00:00');
  await tab.keyboard.press('PageDown');
  assert.equal((await pickerState(tab, 'Start')).active, '01:00', 'PageDown moves an hour');
  await tab.keyboard.type('104');
  assert.equal((await pickerState(tab, 'Start')).active, '10:40', 'type-ahead');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Start', 'a pick returns focus to the input');
  assert.equal(await shownValue(tab, 'start'), '2026-03-01T10:20', 'on the date the input shows');
  assert.equal((await pickerState(tab, 'Start')).open, false);
  assert.equal(await description(tab, 'start'), 'America/New_York (UTC-05:00)');

  await tabTo(tab, 'Choose Meeting time');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Escape');
  assert.equal(await focused(tab), 'Choose Meeting time', 'Escape closes and returns focus to the button');
  assert.deepEqual(await pickerState(tab, 'Meeting'), { open: false, expanded: 'false', active: '09:20', selected: ['09:00'], options: 72 });
  assert.equal(await shownValue(tab, 'meeting'), '2026-03-02T09:00', 'and picks nothing');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Tab');
  assert.equal((await pickerState(tab, 'Meeting')).open, false, 'Tab out of the list closes it');
  // WebKit's Option+Shift+Tab from the next input skips the button after a date-and-time input; Tab goes round.
  await tabTo(tab, 'Choose Meeting time', BROWSER === 'webkit' ? 'Tab' : 'Shift+Tab');
  await tab.keyboard.press('Enter');
  await tab.keyboard.type('8');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'meeting'), '2026-03-02T08:00', 'a floating date-time');

  await tabTo(tab, 'Choose Standup time');
  await tab.keyboard.press('Enter');
  assert.deepEqual((await pickerState(tab, 'Standup')).selected, [], 'the off-step 09:30 is no option');
  assert.equal((await pickerState(tab, 'Standup')).active, '09:40', 'the list opens at the next time');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'standup'), '09:40', 'a time of day');

  await tabTo(tab, 'Choose Review end time');
  await tab.keyboard.press('Enter');
  await tab.keyboard.type('0120');
  await tab.keyboard.press('Enter');
  assert.equal(await description(tab, 'Review end'), 'America/New_York (UTC-05:00)');
  await describes(tab, 'Review', '6 h 20 min', 'a range end; the length follows', group(tab, 'Review'));

  await save(tab);
  assert.deepEqual(await record(tab), {
    ...INITIAL,
    start: '2026-03-01T10:20:00.000-0500',
    meeting: '2026-03-02T08:00',
    standup: 580,
    reviewEnd: '2026-03-02T01:20:00.000-0500',
  });
  cdpGate(t);
  await tab.done();
});

test('a list picker without a step lists every 30 minutes; a pointer pick saves as a key pick', { skip }, async () => {
  const tab = await open('?picker=list&hourCycle=h23');
  await tab.click('button[aria-label="Choose Start time"]');
  assert.deepEqual(await pickerState(tab, 'Start'), { open: true, expanded: 'true', active: '19:00', selected: ['19:00'], options: 48 });
  await tab.getByRole('option', { name: '19:30' }).click();
  assert.equal(await shownValue(tab, 'start'), '2026-03-01T19:30');
  assert.equal(await focused(tab), 'Start');
  await save(tab);
  assert.deepEqual(await record(tab), { ...INITIAL, start: '2026-03-01T19:30:00.000-0500' });
  await tab.done();
});

test('typing in a list picker finds no time its host hides', { skip }, async () => {
  const tab = await open('?picker=list&hourCycle=h23');
  await tab.click('button[aria-label="Choose Start time"]');
  // As a host with a smallest and a largest time does it: 09:00 to 19:00 stay.
  await tab.getByRole('option').evaluateAll((items) => items.forEach((item) => (item.hidden = item.textContent < '09:00' || item.textContent > '19:00')));
  const active = async () => (await pickerState(tab, 'Start')).active;
  await tab.keyboard.press('2');
  assert.equal(await active(), '19:00', 'only hidden times start with 2, so the list stays where it was');
  await tab.waitForTimeout(1100);
  await tab.keyboard.press('0');
  assert.equal(await active(), '09:00', 'the first shown time, not the hidden 00:00');
  await tab.done();
});

test('a clock picker moves its hour and minute hands by key and step, and Enter or Set time saves the time', { skip }, async () => {
  const tab = await open('?picker=clock&step=900&hourCycle=h23');
  await tabTo(tab, 'Choose Start time');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Hours', 'focus is on the hour hand');
  assert.equal(await focusedValue(tab), '19:00');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('role')), 'slider');
  await noSeriousAxe(tab);
  await tab.keyboard.press('ArrowUp');
  assert.equal(await focusedValue(tab), '20:00');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await focusedValue(tab), '18:00');
  await tab.keyboard.press('End');
  assert.equal(await focusedValue(tab), '23:00');
  await tab.keyboard.press('ArrowUp');
  assert.equal(await focusedValue(tab), '00:00', 'the hour wraps in the day');
  await tab.keyboard.press('Tab');
  assert.equal(await focused(tab), 'Minutes');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await focusedValue(tab), '00:45', 'the minutes move by the 15-minute step and wrap in the hour');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Start');
  assert.equal(await shownValue(tab, 'start'), '2026-03-01T00:45');

  await tabTo(tab, 'Choose Standup time');
  await tab.keyboard.press('Enter');
  assert.equal(await focusedValue(tab), '09:30', 'an off-step value shows as read');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ArrowUp');
  assert.equal(await focusedValue(tab), '09:45', 'and moves onto the step');
  await tab.keyboard.press('Tab');
  assert.equal(await focused(tab), 'Set time');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'standup'), '09:45');

  await tabTo(tab, 'Choose Meeting time');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Escape');
  assert.equal(await focused(tab), 'Choose Meeting time');
  assert.equal(await shownValue(tab, 'meeting'), '2026-03-02T09:00', 'Escape picks nothing');

  await save(tab);
  assert.deepEqual(await record(tab), { ...INITIAL, start: '2026-03-01T00:45:00.000-0500', standup: 585 });
  await tab.done();
});

test('a clock picker with a whole-hour step has the hour hand alone, moving by the step', { skip }, async () => {
  const tab = await open('?picker=clock&step=7200&hourCycle=h23');
  await tabTo(tab, 'Choose Meeting time');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.locator('[role=slider][aria-label=Minutes]').count(), 0);
  await tab.keyboard.press('ArrowUp');
  assert.equal(await focusedValue(tab), '10:00', 'the off-step 09:00 moves onto the 2-hour step');
  await tab.keyboard.press('ArrowUp');
  assert.equal(await focusedValue(tab), '12:00');
  await tab.keyboard.press('Enter');
  await save(tab);
  assert.deepEqual(await record(tab), { ...INITIAL, meeting: '2026-03-02T12:00' });
  await tab.done();
});

/** The hour of the day the open clock of input `name` shows, from the hour hand's and the AM/PM control's values. */
const clockHour = (tab, name) =>
  tab.evaluate((name) => {
    const view = document.getElementById(document.querySelector(`button[aria-label="Choose ${name} time"]`).getAttribute('aria-controls'));
    const period = view.querySelector('[role=spinbutton]');
    return Number(view.querySelector('[role=slider][aria-label=Hours]').getAttribute('aria-valuenow')) + 12 * Number(period?.getAttribute('aria-valuenow') ?? 0);
  }, name);

for (const [cycle, hours] of [['h12', 5], ['h12', 7], ['h23', 5]]) {
  test(`a ${hours}-hour step on ${cycle} moves the hour hand by key over every step time from 00:00 and no other`, { skip }, async () => {
    const grid = Array.from({ length: Math.ceil(24 / hours) }, (_, i) => i * hours);
    const tab = await open(`?picker=clock&step=${hours * 3600}&hourCycle=${cycle}`);
    await tabTo(tab, 'Choose Standup time');
    await tab.keyboard.press('Enter');
    const seen = [];
    const press = async (key) => {
      await tab.keyboard.press(key);
      seen.push(await clockHour(tab, 'Standup'));
    };
    const switchHalf = async () => {
      if (cycle !== 'h12') return;
      await tab.keyboard.press('Tab');
      await press('ArrowUp');
      await tab.keyboard.press('Shift+Tab');
    };
    for (const key of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'Home', 'End']) await press(key);
    await switchHalf();
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Home', 'End']) await press(key);
    await switchHalf();
    await press('ArrowDown');
    assert.deepEqual(seen.filter((h) => !grid.includes(h)), [], `off-step hours from the off-step 09:30: ${seen}`);
    assert.deepEqual([...new Set(seen)].sort((a, b) => a - b), grid, `every step time is reached: ${seen}`);
    await tab.keyboard.press('Enter');
    await save(tab);
    assert.equal((await record(tab)).standup, seen.at(-1) * 60, 'the shown step time saves');
    await tab.done();
  });
}

/** `Intl` time text in the page for `locale` and `hourCycle` (the locale's when undefined) at each of `times`, minutes after 00:00. */
const intlTimes = (tab, locale, hourCycle, times) =>
  tab.evaluate(
    ([locale, hourCycle, times]) => {
      const f = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC', ...(hourCycle && { hourCycle }) });
      return times.map((m) => ({ text: f.format(m * 60_000), period: f.formatToParts(m * 60_000).find((p) => p.type === 'dayPeriod')?.value ?? null }));
    },
    [locale, hourCycle, times],
  );
/** What the open clock of input `name` shows: the hour hand's value, its range, the AM/PM control's value, and the readout. */
const clockState = (tab, name) =>
  tab.evaluate((name) => {
    const view = document.getElementById(document.querySelector(`button[aria-label="Choose ${name} time"]`).getAttribute('aria-controls'));
    const hour = view.querySelector('[role=slider][aria-label=Hours]');
    const period = view.querySelector('[role=spinbutton]');
    return {
      hour: hour.getAttribute('aria-valuetext'),
      hourNow: hour.getAttribute('aria-valuenow'),
      hourMax: hour.getAttribute('aria-valuemax'),
      period: period && { name: period.getAttribute('aria-label'), text: period.getAttribute('aria-valuetext'), now: period.getAttribute('aria-valuenow') },
      readout: view.querySelector(':scope > span').textContent,
    };
  }, name);
/** The text of every option of the list of input `name`. */
const optionTexts = (tab, name) =>
  tab.evaluate((name) => [...document.getElementById(document.querySelector(`button[aria-label="Choose ${name} time"]`).getAttribute('aria-controls')).querySelectorAll('[role=option]')].map((o) => o.textContent), name);

test('the picker writes times as Intl does for hourCycle, else for the locale, with AM/PM on a 12-hour cycle alone', { skip }, async () => {
  const listTimes = Array.from({ length: 48 }, (_, i) => i * 30);
  for (const [locale, hourCycle, twelve] of [['en-US', 'h12', true], ['en-US', 'h23', false], ['en-US', undefined, true], ['de-DE', undefined, false], ['de-DE', 'h12', true], ['en-US', 'h11', true], ['en-US', 'h24', false]]) {
    const search = `locale=${locale}${hourCycle ? `&hourCycle=${hourCycle}` : ''}`;
    const tab = await open(`?picker=clock&${search}`);
    const [at] = await intlTimes(tab, locale, hourCycle, [19 * 60]);
    await tabTo(tab, 'Choose Start time');
    await tab.keyboard.press('Enter');
    assert.deepEqual(
      await clockState(tab, 'Start'),
      { hour: at.text, hourNow: twelve ? '7' : '19', hourMax: twelve ? '11' : '23', period: twelve ? { name: 'AM/PM', text: at.period, now: '1' } : null, readout: at.text },
      search,
    );
    await tab.done();
    const list = await open(`?picker=list&${search}`);
    assert.deepEqual(
      await optionTexts(list, 'Start'),
      (await intlTimes(list, locale, hourCycle, listTimes)).map((t) => t.text),
      `${search}: list`,
    );
    await list.done();
  }
});

test('on a 12-hour list, type-ahead takes the first letter of AM or PM after the digits', { skip }, async () => {
  const tab = await open('?picker=list&step=1200&hourCycle=h12');
  const [am7, pm7, pm12, pm1040, am1040] = (await intlTimes(tab, 'en-US', 'h12', [7 * 60, 19 * 60, 12 * 60, 22 * 60 + 40, 10 * 60 + 40])).map((t) => t.text);
  await tabTo(tab, 'Choose Start time');
  await tab.keyboard.press('Enter');
  const typed = async (keys) => {
    await tab.keyboard.type(keys);
    const { active } = await activeOption(tab);
    await tab.waitForTimeout(1100);
    return active;
  };
  assert.equal(await typed('7'), am7, 'digits alone, the first match');
  assert.equal(await typed('7p'), pm7);
  assert.equal(await typed('7a'), am7);
  assert.equal(await typed('p'), pm12, 'a letter alone, the first time of that half');
  assert.equal(await typed('104P'), pm1040, 'either case');
  assert.equal(await typed('104a'), am1040);
  await tab.keyboard.type('104p');
  await tab.keyboard.press('Enter');
  await save(tab);
  assert.equal((await record(tab)).start, '2026-03-01T22:40:00.000-0500');
  await tab.done();
});

test('the AM/PM spinbutton switches the half by key; times save across noon, midnight and a DST gap', { skip }, async () => {
  const tab = await open('?picker=clock');
  const [pm7, am7, am1130, am1230, pm1230, am12, am11, pm11, pm230, am230] = (
    await intlTimes(tab, 'en-US', undefined, [19 * 60, 7 * 60, 11 * 60 + 30, 30, 12 * 60 + 30, 0, 11 * 60, 23 * 60, 14 * 60 + 30, 2 * 60 + 30])
  ).map((t) => t.text);
  const period = async () => (await clockState(tab, 'Start')).period;
  await tabTo(tab, 'Choose Start time');
  await tab.keyboard.press('Enter');
  assert.equal(await focusedValue(tab), pm7, 'en-US without hourCycle is 12-hour');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Tab');
  assert.equal(await focused(tab), 'AM/PM', 'after the minute hand');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('role')), 'spinbutton');
  assert.deepEqual(await period(), { name: 'AM/PM', text: 'PM', now: '1' });
  await noSeriousAxe(tab);
  await tab.keyboard.press('ArrowUp');
  assert.deepEqual(await period(), { name: 'AM/PM', text: 'AM', now: '0' }, 'ArrowUp switches the half');
  assert.equal((await clockState(tab, 'Start')).hour, am7, 'the hour hand keeps its hour');
  await tab.keyboard.press('ArrowDown');
  assert.equal((await period()).text, 'PM', 'ArrowDown switches back');
  await tab.keyboard.press('Home');
  assert.equal((await period()).text, 'AM');
  await tab.keyboard.press('End');
  assert.equal((await period()).text, 'PM');
  await tab.keyboard.type('a');
  assert.equal((await period()).text, 'AM', 'A as the native AM/PM section takes it');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Start');
  assert.equal(await shownValue(tab, 'start'), '2026-03-01T07:00');

  await tabTo(tab, 'Choose Standup time');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('End');
  assert.equal(await focusedValue(tab), am1130);
  await tab.keyboard.press('ArrowUp');
  assert.equal(await focusedValue(tab), am1230, 'the hour hand turns within the morning: 11:30 AM up is 00:30');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-valuetext')), 'PM');
  await tab.keyboard.press('Shift+Tab');
  await tab.keyboard.press('Shift+Tab');
  assert.equal(await focusedValue(tab), pm1230, 'noon by the AM/PM control');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'standup'), '12:30');

  await tabTo(tab, 'Choose Meeting time');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Home');
  assert.equal(await focusedValue(tab), am12, 'Home is the first hour of the morning, midnight');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await focusedValue(tab), am11, 'down from 12 AM stays in the morning of the same date');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Tab');
  await tab.keyboard.type('p');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'meeting'), '2026-03-02T23:00', `${pm11}, before the next midnight`);

  await tabTo(tab, 'Start');
  await typeSections(tab, sections('03082026', '0230'));
  assert.equal(await shownValue(tab, 'start'), '2026-03-08T02:30', 'typed into the morning the clock left');
  const switchStart = async (from, to) => {
    await tabTo(tab, 'Choose Start time');
    await tab.keyboard.press('Enter');
    assert.equal(await focusedValue(tab), from);
    await tab.keyboard.press('Tab');
    await tab.keyboard.press('Tab');
    await tab.keyboard.press('ArrowDown');
    assert.equal((await clockState(tab, 'Start')).hour, to);
    await tab.keyboard.press('Enter');
  };
  await switchStart(am230, pm230);
  assert.equal(await shownValue(tab, 'start'), '2026-03-08T14:30');
  assert.equal(await description(tab, 'start'), 'America/New_York (UTC-04:00)', 'the afternoon of the DST day');
  await switchStart(pm230, am230);
  assert.equal(await shownValue(tab, 'start'), '2026-03-08T02:30');
  assert.equal(await description(tab, 'start'), 'America/New_York (UTC-04:00) Skipped by a clock change, taken as 03:30', 'the DST gap as typed');

  await save(tab);
  assert.deepEqual(await record(tab), { ...INITIAL, start: '2026-03-08T03:30:00.000-0400', standup: 750, meeting: '2026-03-02T23:00' });
  await tab.done();
});

test('the same picker keys save the same record on every hour cycle', { skip }, async () => {
  const runs = {};
  for (const cycle of ['h11', 'h12', 'h23', 'h24']) {
    const list = await open(`?picker=list&step=1200&hourCycle=${cycle}`);
    await tabTo(list, 'Choose Start time');
    await list.keyboard.press('Enter');
    await list.keyboard.press('PageDown');
    await list.keyboard.press('Enter');
    await tabTo(list, 'Choose Standup time');
    await list.keyboard.press('Enter');
    for (let i = 0; i < 3; i++) await list.keyboard.press('PageDown');
    await list.keyboard.press('Enter');
    await tabTo(list, 'Choose Review end time');
    await list.keyboard.press('Enter');
    await list.keyboard.press('End');
    await list.keyboard.press('Enter');
    await save(list);
    const clock = await open(`?picker=clock&step=900&hourCycle=${cycle}`);
    await tabTo(clock, 'Choose Start time');
    await clock.keyboard.press('Enter');
    await clock.keyboard.press('ArrowDown');
    await clock.keyboard.press('Tab');
    await clock.keyboard.press('ArrowUp');
    await clock.keyboard.press('Enter');
    await tabTo(clock, 'Choose Standup time');
    await clock.keyboard.press('Enter');
    await clock.keyboard.press('ArrowUp');
    await clock.keyboard.press('Tab');
    await clock.keyboard.press('ArrowDown');
    await clock.keyboard.press('Enter');
    await save(clock);
    const hours = await open(`?picker=clock&step=18000&hourCycle=${cycle}`);
    await tabTo(hours, 'Choose Start time');
    await hours.keyboard.press('Enter');
    await hours.keyboard.press('ArrowUp');
    await hours.keyboard.press('Enter');
    // The range's one toggle edits the end focused last.
    await hours.focus('input[aria-label="Review start"]');
    await hours.focus('#review .fs-time-picker-button');
    assert.equal(await focused(hours), 'Choose Review start time');
    await hours.keyboard.press('Enter');
    await hours.keyboard.press('End');
    await hours.keyboard.press('Enter');
    await save(hours);
    runs[cycle] = [await record(list), await record(clock), await record(hours)];
    await list.done();
    await clock.done();
    await hours.done();
  }
  assert.deepEqual(runs.h23, [
    { ...INITIAL, start: '2026-03-01T20:00:00.000-0500', standup: 760, reviewEnd: '2026-03-02T23:40:00.000-0500' },
    { ...INITIAL, start: '2026-03-01T18:15:00.000-0500', standup: 615 },
    { ...INITIAL, start: '2026-03-01T20:00:00.000-0500', reviewStart: '2026-03-01T20:00:00.000-0500' },
  ]);
  for (const cycle of ['h11', 'h12', 'h24']) assert.deepEqual(runs[cycle], runs.h23, cycle);
});

/** The active option of the open listbox that has focus, and whether focus is on a listbox. */
const activeOption = (tab) =>
  tab.evaluate(() => {
    const list = document.activeElement;
    const id = list.getAttribute('aria-activedescendant');
    return { role: list.getAttribute('role'), name: list.getAttribute('aria-label'), active: id && document.getElementById(id).textContent };
  });
/** 2026-03-04 15:30 in America/New_York, a Wednesday; the next Monday is past the 2026-03-08 DST start. */
const NOW = new Date('2026-03-04T20:30:00Z');

test('without shortcuts, or read-only, an editor takes no shortcut button', { skip }, async () => {
  for (const search of ['', '?shortcuts&readOnly']) {
    const tab = await open(search);
    assert.equal(await tab.locator('button[aria-label$=" shortcuts"]').count(), 0, search || 'default');
    await tab.done();
  }
});

test('a shortcut picked by keyboard saves its value in the read form, a range shortcut both ends', { skip }, async (t) => {
  const tab = await open('?shortcuts');
  await tab.clock.setFixedTime(NOW);
  await tabTo(tab, 'Due shortcuts');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await activeOption(tab), { role: 'listbox', name: 'Due shortcuts', active: 'Clear' }, 'the empty Due opens on Clear');
  await noSeriousAxe(tab);
  await tab.keyboard.press('Home');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Due', 'a pick returns focus to the input');
  assert.equal(await shownValue(tab, 'due'), '2026-03-09', 'a date input takes the date of a timed shortcut');

  await tabTo(tab, 'Start shortcuts');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('End');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'start'), '', 'Clear empties the input');
  await tabTo(tab, 'Start shortcuts');
  await tab.keyboard.press('Enter');
  await tab.keyboard.type('t');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'start'), '2026-03-04T00:00', 'a timed input takes 00:00 of a date shortcut');
  assert.equal(await description(tab, 'start'), 'America/New_York (UTC-05:00)');

  await tabTo(tab, 'Meeting shortcuts');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Escape');
  assert.equal(await focused(tab), 'Meeting shortcuts', 'Escape closes and returns focus to the button');
  assert.equal(await shownValue(tab, 'meeting'), '2026-03-02T09:00', 'and picks nothing');
  await tab.keyboard.press('Enter');
  await tab.keyboard.type('n');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'meeting'), '2026-03-09T09:00', 'a floating date-time');

  await tabTo(tab, 'Standup shortcuts');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'standup'), '09:00', 'a time input takes the time of day');

  await tabTo(tab, 'Plan shortcuts');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await activeOption(tab), { role: 'listbox', name: 'Plan shortcuts', active: 'This week' });
  await noSeriousAxe(tab);
  await tab.keyboard.press('Enter');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-03-02', '2026-03-08']);
  await describes(tab, 'Plan', '7 days', undefined, group(tab, 'Plan'));

  await tabTo(tab, 'Review shortcuts');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Enter');
  assert.deepEqual([await shownValue(tab, 'Review start'), await shownValue(tab, 'Review end')], ['2026-03-02T00:00', '2026-03-09T00:00'], 'the inclusive end day ends at 00:00 of the next');
  await describes(tab, 'Review', '167 h', 'the DST start shortens the week by an hour', group(tab, 'Review'));

  await save(tab);
  assert.deepEqual(await record(tab), {
    ...INITIAL,
    due: '2026-03-09',
    start: '2026-03-04T00:00:00.000-0500',
    meeting: '2026-03-09T09:00',
    standup: 540,
    planStart: '2026-03-02',
    planEnd: '2026-03-08',
    reviewStart: '2026-03-02T00:00:00.000-0500',
    reviewEnd: '2026-03-09T00:00:00.000-0400',
  });
  cdpGate(t);
  await tab.done();
});

/** The date grid of input `name`: whether it is open, its month, the focused day's name, and the button's state. */
const gridState = (tab, name) =>
  tab.evaluate((name) => {
    const button = document.querySelector(`button[aria-label="Choose ${name} date"]`);
    const dialog = document.getElementById(button.getAttribute('aria-controls'));
    const el = document.activeElement;
    return {
      open: dialog.closest('.fs-time-picker').matches(':popover-open'),
      expanded: button.getAttribute('aria-expanded'),
      month: dialog.querySelector('h2').textContent,
      focused: dialog.contains(el) ? el.getAttribute('aria-label') : null,
      tabStops: dialog.querySelectorAll('[role=grid] [tabindex="0"]').length,
      selected: [...dialog.querySelectorAll('[aria-selected=true]')].map((c) => c.getAttribute('aria-label')),
    };
  }, name);

test('without dateGrid an editor takes no date grid; with it every date and date-and-time input does, and Tab opens none', { skip }, async () => {
  const plain = await open();
  assert.equal(await plain.locator('button[aria-label$=" date"][aria-haspopup]').count(), 0, 'only the toggles of the browser picker');
  await plain.done();
  const tab = await open('?dateGrid');
  assert.deepEqual(
    await tab.$$eval('button[aria-label^="Choose "][aria-label$=" date"][aria-haspopup]', (els) => els.map((el) => el.getAttribute('aria-label'))),
    ['Choose Due date', 'Choose Start date', 'Choose Meeting date', 'Choose Plan start date', 'Choose Review start date', 'Choose last date'],
    'a time of day takes none; a range takes one, named for the end it edits; the recurrence last date takes one',
  );
  await tabTo(tab, 'Save');
  assert.equal(await tab.locator('.fs-time-picker:popover-open').count(), 0, 'Tab through the form opens no grid');
  await tab.done();
});

/** Whether the element at `selector` shows the system pair HighlightText on Highlight. */
const systemHighlight = (tab, selector) =>
  tab.$eval(selector, (el) => {
    const pair = document.body.appendChild(Object.assign(document.createElement('i'), { style: 'color:HighlightText;background:Highlight' }));
    const [want, got] = [getComputedStyle(pair), getComputedStyle(el)];
    const same = want.color === got.color && want.backgroundColor === got.backgroundColor;
    pair.remove();
    return same;
  });

test('in forced colors the picked day and the active listed time keep the system colors, axe serious and critical 0', { skip }, async () => {
  // Playwright's Firefox matches forced-colors but keeps its default system colors, whose HighlightText on Highlight is
  // 2.94:1; a user's forced colors come from their contrast theme. There the pair is checked, not its contrast.
  const axeChecks = BROWSER !== 'firefox';
  const tab = await open('?dateGrid&picker=list');
  await tab.emulateMedia({ forcedColors: 'active' });
  await tabTo(tab, 'Due');
  await typeSections(tab, ['03', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal(await systemHighlight(tab, 'td[aria-selected=true] .fs-day'), true, 'the picked day');
  if (axeChecks) await noSeriousAxe(tab);
  await tab.keyboard.press('Escape');
  await tabTo(tab, 'Choose Standup time');
  await tab.keyboard.press('Enter');
  assert.equal(await systemHighlight(tab, '[role=option].fs-active'), true, 'the active listed time');
  if (axeChecks) await noSeriousAxe(tab);
  await tab.done();
});

test('the date grid follows the APG date picker keys, picks with Enter or Space, and Escape leaves the value', { skip }, async () => {
  const tab = await open('?dateGrid');
  await tabTo(tab, 'Due');
  await typeSections(tab, ['03', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await gridState(tab, 'Due'), { open: true, expanded: 'true', month: 'March 2026', focused: 'Monday, March 16, 2026', tabStops: 1, selected: ['Monday, March 16, 2026'] });
  assert.deepEqual(
    await tab.evaluate(() => {
      const grid = document.activeElement.closest('[role=grid]');
      return { rows: grid.querySelectorAll('tbody tr').length, head: [...grid.querySelectorAll('thead th')].map((th) => th.getAttribute('aria-label')), weeks: [...grid.querySelectorAll('tbody th')].map((th) => th.textContent), off: grid.querySelectorAll('.fs-off,[aria-describedby]').length };
    }),
    { rows: 6, head: [null, 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], weeks: ['9', '10', '11', '12', '13', '14'], off: 0 },
    'rows from Monday, each one the ISO week its number names, and no calendar marks no day',
  );
  await noSeriousAxe(tab);
  for (const [key, name, month = 'March 2026'] of [
    ['ArrowRight', 'Tuesday, March 17, 2026'],
    ['ArrowDown', 'Tuesday, March 24, 2026'],
    ['ArrowLeft', 'Monday, March 23, 2026'],
    ['ArrowUp', 'Monday, March 16, 2026'],
    ['Home', 'Monday, March 16, 2026'],
    ['End', 'Sunday, March 22, 2026'],
    ['PageDown', 'Wednesday, April 22, 2026', 'April 2026'],
    ['PageUp', 'Sunday, March 22, 2026'],
    ['Shift+PageDown', 'Monday, March 22, 2027', 'March 2027'],
    ['Shift+PageUp', 'Sunday, March 22, 2026'],
    ['ArrowDown', 'Sunday, March 29, 2026'],
    ['ArrowRight', 'Monday, March 30, 2026'],
    ['ArrowRight', 'Tuesday, March 31, 2026'],
    ['ArrowRight', 'Wednesday, April 1, 2026', 'April 2026'],
    ['ArrowLeft', 'Tuesday, March 31, 2026', 'March 2026'],
    ['ArrowDown', 'Tuesday, April 7, 2026', 'April 2026'],
    ['ArrowLeft', 'Monday, April 6, 2026', 'April 2026'],
  ]) {
    await tab.keyboard.press(key);
    const state = await gridState(tab, 'Due');
    assert.deepEqual([state.focused, state.month, state.tabStops], [name, month, 1], key);
  }
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Due', 'a pick returns focus to the input');
  assert.equal(await shownValue(tab, 'due'), '2026-04-06');
  assert.deepEqual(await gridState(tab, 'Due'), { open: false, expanded: 'false', month: 'April 2026', focused: null, tabStops: 1, selected: [] });

  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual([(await gridState(tab, 'Due')).focused, (await gridState(tab, 'Due')).selected], ['Monday, April 6, 2026', ['Monday, April 6, 2026']], 'opens on the value');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Escape');
  assert.equal(await focused(tab), 'Due', 'Escape returns focus to the input');
  assert.equal(await shownValue(tab, 'due'), '2026-04-06', 'and picks nothing');
  assert.equal((await gridState(tab, 'Due')).open, false);

  await tabTo(tab, 'Choose Due date');
  await tab.keyboard.press('Enter');
  assert.equal((await gridState(tab, 'Due')).focused, 'Monday, April 6, 2026', 'the button opens on the value too');
  await tab.keyboard.press('Shift+Tab');
  assert.equal(await focused(tab), 'Next month');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Tab');
  const may = await gridState(tab, 'Due');
  assert.deepEqual([may.month, may.focused], ['May 2026', 'Friday, May 1, 2026'], 'a month without the value or today stops on the 1st');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press(' ');
  assert.equal(await shownValue(tab, 'due'), '2026-04-30', 'Space picks');

  await tabTo(tab, 'Choose Start date');
  await tab.keyboard.press('Enter');
  assert.equal((await gridState(tab, 'Start')).focused, 'Sunday, March 1, 2026', '09:00 +0900 is 19:00 the day before in New York');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'start'), '2026-03-02T19:00', 'the time of day is kept');

  // Tab leaves the range's end last, so its one toggle opens the end's grid.
  await tabTo(tab, 'Choose Plan end date');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-current')), 'date', 'an empty input opens on today');
  await tab.keyboard.press('Escape');
  await save(tab);
  const saved = await record(tab);
  assert.deepEqual([saved.due, new Date(saved.start).toISOString(), saved.planStart], ['2026-04-30', '2026-03-03T00:00:00.000Z', null]);
  await tab.done();
});

/**
 * The open grid's month title, month and year pick text and day cells, with what Intl writes for them in `locale` and
 * `calendar` (undefined for the locale's), the grid's first and last day, and the day parts that bound its month.
 */
const gridText = (tab, locale, calendar) =>
  tab.evaluate(
    ([locale, calendar]) => {
      const DAY = 86_400_000;
      const f = (o) => new Intl.DateTimeFormat(locale, { ...o, ...(calendar && { calendar }), timeZone: 'UTC' });
      const resolved = f({}).resolvedOptions().calendar;
      const parts = (t) => Object.fromEntries(new Intl.DateTimeFormat('en-US', { calendar: resolved, timeZone: 'UTC', numberingSystem: 'latn', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(t).map((p) => [p.type, p.value]));
      const dialog = document.activeElement.closest('[role=dialog]');
      const focus = Number(document.activeElement.dataset.day) * DAY;
      const cells = [...dialog.querySelectorAll('td[data-day]')];
      const days = cells.map((td) => Number(td.dataset.day) * DAY);
      const [monthPick, yearPick] = dialog.querySelectorAll('.fs-date-grid > .fs-date-grid-head button');
      const iso = (t) => new Date(t).toISOString().slice(0, 10);
      return {
        calendar: resolved,
        text: [dialog.querySelector('h2').textContent, monthPick.textContent, yearPick.textContent, cells.map((td) => td.textContent)],
        intl: [f({ year: 'numeric', month: 'long' }).format(focus), `Choose all of ${f({ year: 'numeric', month: 'long' }).format(focus)}`, `Choose all of ${f({ year: 'numeric' }).format(focus)}`, days.map((t) => f({ day: 'numeric' }).formatToParts(t).find((p) => p.type === 'day').value)],
        span: [iso(days[0]), iso(days.at(-1))],
        bounds: [parts(days[0]).day, parts(days.at(-1) + DAY).day, new Set(days.map((t) => `${parts(t).year}-${parts(t).month}`)).size],
      };
    },
    [locale, calendar],
  );

test('the date grid shows months of calendarSystem, else of the locale default calendar, in Intl text, and a pick saves Gregorian ISO', { skip }, async () => {
  for (const [search, locale, calendar, expected, spans] of [
    ['locale=fa-IR', 'fa-IR', undefined, 'persian', [['2026-02-20', '2026-03-20'], ['2026-03-21', '2026-04-20']]],
    ['calendarSystem=persian', 'en-US', 'persian', 'persian', [['2026-02-20', '2026-03-20'], ['2026-03-21', '2026-04-20']]],
    ['locale=fa-IR&calendarSystem=gregory', 'fa-IR', 'gregory', 'gregory', [['2026-03-01', '2026-03-31'], ['2026-04-01', '2026-04-30']]],
  ]) {
    const tab = await open(`?dateGrid&${search}`);
    await tab.clock.setFixedTime(new Date('2026-03-04T20:30:00Z'));
    await tabTo(tab, 'Choose Due date');
    await tab.keyboard.press('Enter');
    for (const [i, key] of ['', 'PageDown'].entries()) {
      if (key) await tab.keyboard.press(key);
      const shown = await gridText(tab, locale, calendar);
      assert.equal(shown.calendar, expected, search);
      assert.deepEqual(shown.text, shown.intl, `${search} ${key}: title, month and year picks and day numbers are Intl's`);
      assert.deepEqual(shown.span, spans[i], `${search} ${key}: the month's days`);
      assert.deepEqual(shown.bounds, ['1', '1', 1], `${search} ${key}: the cells are one ${expected} month from its day 1`);
    }
    await tab.keyboard.press('Enter');
    const picked = await shownValue(tab, 'due');
    await tab.keyboard.press('Alt+ArrowDown');
    await tab.evaluate(() => document.activeElement.closest('[role=dialog]').querySelector('.fs-date-grid > .fs-date-grid-head button').click());
    const month = await shownValue(tab, 'due');
    await save(tab);
    assert.deepEqual([picked, month, (await record(tab)).due], [expected === 'persian' ? '2026-04-02' : '2026-04-04', spans[1][0], spans[1][0]], `${search}: the picked day, then its month's first day, saved as Gregorian ISO`);
    await tab.done();
  }
  const tab = await open();
  const error = await probe(tab, (el) => {
    try {
      window.createTimeEditor(el, { label: 'Unknown', value: null, dateOnly: true, dateGrid: window.dateGrid, calendarSystem: 'foo' });
    } catch (e) {
      return e.name;
    }
  });
  assert.equal(error, 'RangeError', 'a calendarSystem Intl does not know throws as the grid is made');
  await tab.done();
});

test('the repeat editor UNTIL date grid button and dialog are named Choose last date', { skip }, async () => {
  for (const [search, name] of [['?dateGrid', 'Choose last date'], ['?dateGrid&messages=custom', 'Letztes Datum wählen']]) {
    const tab = await open(search);
    assert.equal(await tab.locator('.fs-recurrence').getByRole('button', { name, exact: true }).count(), 1, `${search}: the grid button`);
    await control(tab, 'Last date').focus();
    await tab.keyboard.press('Alt+ArrowDown');
    assert.equal(await tab.evaluate(() => document.activeElement.closest('[role=dialog]').getAttribute('aria-label')), name, `${search}: the dialog`);
    await tab.done();
  }
});

test('the repeat editor UNTIL input opens a date grid in the given locale, calendarSystem, and weekStart', { skip }, async () => {
  let saved;
  for (const [i, { search, locale, calendar }] of HOSTS.entries()) {
    const [weekStart, day] = [['', 1], ['&weekStart=1', 1], ['&weekStart=3', 3]][i];
    const name = search + weekStart;
    const tab = await open(name);
    const until = control(tab, 'Last date');
    assert.equal(await tab.getByRole('button', { name: 'Choose last date', exact: true }).count(), 1, `${name}: the last date takes a grid button`);
    await until.focus();
    await tab.keyboard.press('Alt+ArrowDown');
    const shown = await shownGrid(tab, locale, calendar);
    assert.equal(shown.calendar, calendar, name);
    assert.deepEqual(shown.text, shown.intl, `${name}: title and day numbers are Intl's`);
    assert.deepEqual(shown.starts, [day], `${name}: rows start on weekStart`);
    assert.deepEqual(shown.columns, shown.weekdays, `${name}: weekday names in the locale from weekStart`);
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    assert.equal(await until.inputValue(), '2026-11-25', `${name}: a week after the last date`);
    await save(tab);
    const lines = await seriesLines(tab);
    assert.deepEqual(lines, ['RRULE:FREQ=WEEKLY;UNTIL=20261125T225959Z;BYDAY=MO,WE', EXDATE], `${name}: UNTIL through the end of the picked Berlin day`);
    saved ??= lines;
    assert.deepEqual(lines, saved, `${name}: the same saved RRULE`);
    await tab.done();
  }
  for (const search of ['', '?dateGrid&readOnly']) {
    const tab = await open(search);
    assert.equal(await tab.locator('.fs-recurrence button[aria-label$=" date"][aria-haspopup]').count(), 0, `${search || 'no dateGrid'}: no grid button in the recurrence editor`);
    await tab.done();
  }
});

test('after a date grid pick, focus is on the first section, so eight digits typed replace the whole picked date', { skip }, async () => {
  const tab = await open('?dateGrid&months=2');
  await tabTo(tab, 'Due');
  await typeSections(tab, ['03', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'due'), '2026-03-17');
  await typeSections(tab, ['07', '15', '2026']);
  assert.equal(await shownValue(tab, 'due'), '2026-07-15', 'a keyboard pick opened from the year section');
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('Escape');
  // Firefox and WebKit give focus back to the first section, not the one it left.
  await typeSections(tab, FOCUS_KEEPS_SECTION ? ['2027'] : ['07', '15', '2027']);
  assert.equal(await shownValue(tab, 'due'), '2027-07-15', 'Escape picks nothing and leaves focus on the section it left');

  await tabTo(tab, 'Choose Due date');
  await tab.keyboard.press('Enter');
  await tab.click('.fs-time-picker:popover-open td[aria-label="Friday, July 16, 2027"]');
  assert.equal(await shownValue(tab, 'due'), '2027-07-16');
  await typeSections(tab, ['08', '20', '2027']);
  assert.equal(await shownValue(tab, 'due'), '2027-08-20', 'a click pick opened by the button');

  await tabTo(tab, 'Start');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'start'), '2026-03-02T19:00');
  await typeSections(tab, ['07', '15', '2026']);
  assert.equal(await shownValue(tab, 'start'), '2026-07-15T19:00', 'a date and time opened from its day section keeps its time');

  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['01', '28', '2026']);
  await tabTo(tab, 'Plan end');
  await typeSections(tab, ['01', '29']);
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-01-28', '2026-01-29']);
  await typeSections(tab, ['02', '05', '2026']);
  assert.equal(await shownValue(tab, 'Plan end'), '2026-02-05', 'a range end that opened the grid');
  await tab.done();
});

test('with the Gantt calendar, the date grid marks non-working the days the Gantt shades, and they can be picked', { skip }, async (t) => {
  assert.deepEqual(await ganttShaded(NOVEMBER), DAYS_OFF, 'the Gantt shades the weekends and the holiday');
  const tab = await open('?calendar=gantt&dateGrid');
  await tabTo(tab, 'Due');
  await typeSections(tab, ['11', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  const marked = await tab.evaluate(() =>
    [...document.activeElement.closest('[role=grid]').querySelectorAll('td[data-day]')]
      .filter((td) => td.classList.contains('fs-off') && document.getElementById(td.getAttribute('aria-describedby'))?.textContent === 'Non-working day')
      .map((td) => Number(td.dataset.day) * 86_400_000),
  );
  assert.deepEqual(
    marked.filter((d) => d >= NOVEMBER[0]),
    DAYS_OFF,
    'the grid marks the days the Gantt shades',
  );
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowDown');
  const monday = 'Monday, November 30, 2026';
  await describes(tab, monday, '', 'a working day has no mark', gridDay(tab, monday));
  await tab.keyboard.press('ArrowLeft');
  const sunday = 'Sunday, November 29, 2026';
  await describes(tab, sunday, 'Non-working day', 'the browser exposes the mark as the description', gridDay(tab, sunday));
  await noSeriousAxe(tab);
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'due'), '2026-11-29', 'a day off can be picked');
  assert.equal(await description(tab, 'due'), 'Non-working day');
  assert.equal(await tab.getByLabel('Due', { exact: true }).getAttribute('aria-invalid'), null);
  cdpGate(t);
  await tab.done();
});

test('decorate is called once with each shown day as a date-only value, marks a day with a class and a description, shows a loading day as busy until its mark comes, and leaves a day whose decorator throws or rejects unmarked', { skip }, async (t) => {
  const tab = await open('?dateGrid&decorate');
  await tabTo(tab, 'Due');
  await typeSections(tab, ['11', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  const november = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')} true`);
  assert.deepEqual(await tab.evaluate(() => window.decorateCalls), november, 'one call a shown day, date-only, in order');
  const grid = () => tab.evaluate(() => document.activeElement.closest('[role=grid]').getAttribute('aria-busy'));
  assert.equal(await grid(), 'true', 'the grid is busy while a mark loads');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await tab.evaluate(() => document.activeElement.className), 'has-events', 'the mark class is on the cell');
  const tuesday = 'Tuesday, November 10, 2026';
  await describes(tab, tuesday, 'Has events', 'the mark label is the description', gridDay(tab, tuesday));
  await tab.keyboard.press('ArrowRight');
  const wednesday = 'Wednesday, November 11, 2026';
  await describes(tab, wednesday, 'Loading', 'a day whose mark loads says so', gridDay(tab, wednesday));
  await noSeriousAxe(tab);
  await tab.evaluate(() => window.releaseMarks());
  await tab.waitForFunction(() => !document.activeElement.closest('[role=grid]')?.hasAttribute('aria-busy'));
  await describes(tab, wednesday, 'Loaded events', 'the loaded mark replaces the loading note', gridDay(tab, wednesday));
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Wednesday, November 11, 2026', 'focus stays on the day');
  assert.equal(await tab.evaluate(() => document.activeElement.closest('[role=grid]').querySelectorAll('td[data-day]').length), 30, 'a decorator that throws for a day leaves every day drawn');
  for (const name of ['Thursday, November 12, 2026', 'Friday, November 13, 2026']) {
    assert.equal(await tab.evaluate((name) => document.querySelector(`td[aria-label="${name}"]`).className, name), '', `${name} has no mark when its decorator throws or rejects`);
    await describes(tab, name, '', `${name} has no description`, gridDay(tab, name));
  }
  await tab.keyboard.press('PageDown');
  assert.equal(await tab.evaluate(() => window.decorateCalls.length), 30 + 31, 'a new month calls for its days only');
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal(await tab.evaluate(() => window.decorateCalls.length), 30 + 31 + 30, 'opening again calls again');
  cdpGate(t);
  await tab.done();
});

/** The range date grid of `name`: its months, the focused day's name, the selected days, and the status. */
const rangeGridState = (tab, name) =>
  tab.evaluate((name) => {
    const dialog = document.getElementById(document.querySelector(`button[aria-label="Choose ${name} dates"]`).getAttribute('aria-controls'));
    const el = document.activeElement;
    return {
      open: dialog.closest('.fs-time-picker').matches(':popover-open'),
      months: [...dialog.querySelectorAll('h2')].map((h) => h.textContent),
      focused: dialog.contains(el) ? el.getAttribute('aria-label') : null,
      tabStops: dialog.querySelectorAll('[role=grid] [tabindex="0"]').length,
      selected: [...dialog.querySelectorAll('[aria-selected=true]')].map((c) => c.getAttribute('aria-label')),
      status: document.querySelector(`button[aria-label="Choose ${name} dates"]`).parentElement.querySelector('[role=status]').textContent,
    };
  }, name);

test('with months a range takes one grid of that many months, and two keyboard picks across a month save the inclusive range', { skip }, async (t) => {
  const tab = await open('?dateGrid&months=2');
  assert.deepEqual(
    await tab.$$eval('button[aria-label^="Choose "][aria-haspopup]', (els) => els.map((el) => el.getAttribute('aria-label'))),
    ['Choose Due date', 'Choose Start date', 'Choose Meeting date', 'Choose Plan dates', 'Choose Review dates', 'Choose last date'],
    'one grid a range in place of one an input',
  );
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['01', '28', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await rangeGridState(tab, 'Plan'), {
    open: true,
    months: ['January 2026', 'February 2026'],
    focused: 'Wednesday, January 28, 2026',
    tabStops: 1,
    selected: ['Wednesday, January 28, 2026'],
    status: '',
  });
  assert.deepEqual(
    await tab.evaluate(() => [...document.activeElement.closest('[role=dialog]').querySelectorAll('[role=grid]')].map((g) => [g.getAttribute('aria-multiselectable'), document.getElementById(g.getAttribute('aria-labelledby')).textContent])),
    [
      ['true', 'January 2026'],
      ['true', 'February 2026'],
    ],
  );
  await noSeriousAxe(tab);
  await tab.keyboard.press('Enter');
  const marked = await rangeGridState(tab, 'Plan');
  assert.deepEqual([marked.open, marked.focused, marked.selected, marked.status], [true, 'Wednesday, January 28, 2026', ['Wednesday, January 28, 2026'], 'Start marked. Choose the end date'], 'the first pick marks the start and keeps the grid open');
  assert.equal(await shownValue(tab, 'Plan end'), '', 'and writes nothing yet');
  await tab.keyboard.press('ArrowDown');
  assert.deepEqual((await rangeGridState(tab, 'Plan')).focused, 'Wednesday, February 4, 2026', 'ArrowDown crosses into the second month');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Plan start', 'the second pick closes the grid, focus back on the input');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-01-28', '2026-02-03']);
  assert.equal(await tab.$eval('#plan .fs-time-range-length', (el) => el.textContent), '7 days', 'the end day is in the range');

  await tabTo(tab, 'Plan end');
  await tab.keyboard.press('Alt+ArrowDown');
  const open2 = await rangeGridState(tab, 'Plan');
  assert.equal(open2.selected.length, 7, 'the grid shows the range selected');
  for (const [name, text] of [['Wednesday, January 28, 2026', 'Plan start'], ['Tuesday, February 3, 2026', 'Plan end'], ['Thursday, January 29, 2026', '']]) {
    await describes(tab, name, text, 'the ends carry the range start and end as their description', gridDay(tab, name));
  }
  await noSeriousAxe(tab);
  assert.deepEqual([open2.focused, open2.months], ['Wednesday, January 28, 2026', ['January 2026', 'February 2026']]);
  for (const [key, name, months] of [
    ['PageDown', 'Saturday, February 28, 2026', ['January 2026', 'February 2026']],
    ['ArrowRight', 'Sunday, March 1, 2026', ['February 2026', 'March 2026']],
    ['PageUp', 'Sunday, February 1, 2026', ['February 2026', 'March 2026']],
  ]) {
    await tab.keyboard.press(key);
    const state = await rangeGridState(tab, 'Plan');
    assert.deepEqual([state.focused, state.months, state.tabStops], [name, months, 1], key);
  }
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Escape');
  assert.equal(await focused(tab), 'Plan end', 'Escape after one pick returns focus to the input that opened the grid');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-01-28', '2026-02-03'], 'and changes nothing');

  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal((await rangeGridState(tab, 'Plan')).status, '', 'a new open starts from the first pick');
  await tab.keyboard.press('PageDown');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('PageUp');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press(' ');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-01-29', '2026-02-28'], 'an earlier second pick is the start');

  await tabTo(tab, 'Choose Review dates');
  await tab.keyboard.press('Enter');
  assert.equal((await rangeGridState(tab, 'Review')).focused, 'Sunday, March 1, 2026', '09:00 +0900 is 19:00 the day before in New York');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.deepEqual([await shownValue(tab, 'Review start'), await shownValue(tab, 'Review end')], ['2026-03-01T19:00', '2026-03-03T03:00'], 'each end keeps its time of day');
  await tabTo(tab, 'Review end');
  await clearSections(tab, 'Review end');
  await tab.getByRole('button', { name: 'Choose Review dates', exact: true }).focus();
  for (const key of ['Enter', 'Enter', 'ArrowRight', 'Enter']) await tab.keyboard.press(key);
  assert.deepEqual([await shownValue(tab, 'Review start'), await shownValue(tab, 'Review end')], ['2026-03-01T19:00', '2026-03-02T19:00'], 'an empty end takes the start time of day');

  await save(tab);
  const saved = await record(tab);
  assert.deepEqual([saved.planStart, saved.planEnd], ['2026-01-29', '2026-02-28'], 'the end is the last day picked, not the day after');
  cdpGate(t);
  await tab.done();
});

test('with weekStart 0 the range grid numbers each row by the ISO week of its Monday, and a week picked by keyboard or click saves that ISO week, Monday to Sunday', { skip }, async () => {
  const tab = await open('?dateGrid&months=2&weekStart=0');
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['12', '01', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  const weeks = () =>
    tab.evaluate(() =>
      [...document.activeElement.closest('[role=dialog]').querySelectorAll('[role=grid]')].map((g) => [
        g.querySelector('thead th').textContent,
        ...[...g.querySelectorAll('tbody th')].map((th) => [th.textContent, th.getAttribute('aria-label')]),
      ]),
    );
  assert.deepEqual(
    await weeks(),
    [
      ['Week', ['49', 'Week 49'], ['50', 'Week 50'], ['51', 'Week 51'], ['52', 'Week 52'], ['53', 'Week 53']],
      ['Week', ['53', 'Week 53'], ['1', 'Week 1'], ['2', 'Week 2'], ['3', 'Week 3'], ['4', 'Week 4'], ['5', 'Week 5']],
    ],
    '2026 has 53 weeks and 2027-01-04 starts week 1',
  );
  assert.equal(await tab.evaluate(() => document.activeElement.closest('[role=grid]').getAttribute('aria-keyshortcuts')), 'Shift+Enter');
  await noSeriousAxe(tab);
  for (let i = 0; i < 4; i++) await tab.keyboard.press('ArrowDown');
  assert.equal((await rangeGridState(tab, 'Plan')).focused, 'Tuesday, December 29, 2026');
  await tab.keyboard.press('Shift+Enter');
  assert.equal(await focused(tab), 'Plan start', 'a week pick closes the grid, focus back on the input');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-12-28', '2027-01-03'], 'ISO week 53 of 2026 across the year');
  assert.equal(await tab.$eval('#plan .fs-time-range-length', (el) => el.textContent), '7 days');

  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(
    (await rangeGridState(tab, 'Plan')).selected,
    [
      'Monday, December 28, 2026',
      'Tuesday, December 29, 2026',
      'Wednesday, December 30, 2026',
      'Thursday, December 31, 2026',
      'Friday, January 1, 2027',
      'Saturday, January 2, 2027',
      'Sunday, January 3, 2027',
    ],
    'the highlight is the picked Monday to Sunday across two rows',
  );
  await tab.keyboard.press('Enter');
  await tab.locator('[role=dialog]:visible th[aria-label="Week 2"]').click();
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2027-01-11', '2027-01-17'], 'a click on a week number takes the ISO week it names and drops a marked start');

  await tabTo(tab, 'Choose Due date');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => document.activeElement.closest('[role=grid]').getAttribute('aria-keyshortcuts')), null, 'a single date grid has no week pick');
  await tab.keyboard.press('Shift+Enter');
  assert.notEqual(await shownValue(tab, 'due'), '', 'Shift+Enter there picks the day');

  await save(tab);
  const saved = await record(tab);
  assert.deepEqual([saved.planStart, saved.planEnd], ['2027-01-11', '2027-01-17'], 'a date-only range with the Sunday inclusive');
  await tab.done();
});

/** Each grid of the open dialog: its weekday column names, then each row's week name and the days it shows. */
const gridRows = (tab) =>
  tab.evaluate(() =>
    [...document.activeElement.closest('[role=dialog]').querySelectorAll('[role=grid]')].map((g) => ({
      columns: [...g.querySelectorAll('thead th[aria-label]')].map((th) => th.getAttribute('aria-label')),
      rows: [...g.querySelectorAll('tbody tr')].map((tr) => [tr.querySelector('th').getAttribute('aria-label'), ...[...tr.querySelectorAll('td[aria-label]')].map((td) => td.getAttribute('aria-label'))]),
    })),
  );
/** The days of the rows named `week` across the grids, in order. */
const rowDays = (grids, week) => grids.flatMap((g) => g.rows.filter(([name]) => name === week).flatMap(([, ...days]) => days));

test('with weekStart 1 the rows start on Monday, keep their ISO week numbers, and a week pick is the row it names', { skip }, async () => {
  const tab = await open('?dateGrid&months=2&weekStart=1');
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['12', '01', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  const grids = await gridRows(tab);
  for (const { columns } of grids) assert.deepEqual(columns, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
  assert.deepEqual(
    grids.map((g) => g.rows.map(([name]) => name)),
    [
      ['Week 49', 'Week 50', 'Week 51', 'Week 52', 'Week 53'],
      ['Week 53', 'Week 1', 'Week 2', 'Week 3', 'Week 4'],
    ],
    'the same ISO weeks as a Sunday-start grid, each now one row',
  );
  assert.deepEqual(grids[0].rows[0], ['Week 49', 'Tuesday, December 1, 2026', 'Wednesday, December 2, 2026', 'Thursday, December 3, 2026', 'Friday, December 4, 2026', 'Saturday, December 5, 2026', 'Sunday, December 6, 2026'], 'Monday November 30 is the empty first cell');
  await noSeriousAxe(tab);
  for (let i = 0; i < 4; i++) await tab.keyboard.press('ArrowDown');
  assert.equal((await rangeGridState(tab, 'Plan')).focused, 'Tuesday, December 29, 2026');
  await tab.keyboard.press('Home');
  assert.equal((await rangeGridState(tab, 'Plan')).focused, 'Monday, December 28, 2026', 'Home goes to the row start');
  await tab.keyboard.press('End');
  assert.equal((await rangeGridState(tab, 'Plan')).focused, 'Sunday, January 3, 2027', 'End goes to the row end, shown in the next month');
  await tab.keyboard.press('Shift+Enter');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-12-28', '2027-01-03'], 'ISO week 53 of 2026');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual((await rangeGridState(tab, 'Plan')).selected, rowDays(await gridRows(tab), 'Week 53'), 'the highlight is the rows named Week 53');
  await tab.keyboard.press('Enter');
  await tab.locator('[role=dialog]:visible th[aria-label="Week 2"]').click();
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2027-01-11', '2027-01-17'], 'a click on a week number takes its row');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual((await rangeGridState(tab, 'Plan')).selected, rowDays(await gridRows(tab), 'Week 2'));
  await tab.keyboard.press('Escape');

  await save(tab);
  const saved = await record(tab);
  assert.deepEqual([saved.planStart, saved.planEnd], ['2027-01-11', '2027-01-17']);
  await tab.done();
});

test('with weeks numbered from the week of January 1, the row number, its name and the week pick are the same seven days', { skip }, async () => {
  const tab = await open('?dateGrid&months=2&weekStart=0&weekNumbering=0,1');
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['12', '01', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  const grids = await gridRows(tab);
  assert.equal(grids[0].columns[0], 'Sunday', 'rows start on the weekStart asked for, not on the numbering');
  assert.deepEqual(
    await tab.evaluate(() => [...document.activeElement.closest('[role=dialog]').querySelectorAll('[role=grid]')].map((g) => [...g.querySelectorAll('tbody th')].map((th) => [th.textContent, th.getAttribute('aria-label')]))),
    [
      [['49', 'Week 49'], ['50', 'Week 50'], ['51', 'Week 51'], ['52', 'Week 52'], ['1', 'Week 1']],
      [['1', 'Week 1'], ['2', 'Week 2'], ['3', 'Week 3'], ['4', 'Week 4'], ['5', 'Week 5'], ['6', 'Week 6']],
    ],
    'the week of 2027-01-01 is week 1 from its Sunday, December 27',
  );
  for (let i = 0; i < 4; i++) await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Shift+Enter');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-12-27', '2027-01-02'], 'Shift+Enter on December 29 takes week 1, its row');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual((await rangeGridState(tab, 'Plan')).selected, rowDays(await gridRows(tab), 'Week 1'));
  await tab.keyboard.press('Enter');
  await tab.locator('[role=dialog]:visible th[aria-label="Week 3"]').click();
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2027-01-10', '2027-01-16'], 'a click on Week 3 takes its row, Sunday to Saturday');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual((await rangeGridState(tab, 'Plan')).selected, rowDays(await gridRows(tab), 'Week 3'));
  await tab.keyboard.press('Escape');
  await save(tab);
  const saved = await record(tab);
  assert.deepEqual([saved.planStart, saved.planEnd], ['2027-01-10', '2027-01-16']);
  await tab.done();
});

test('when rows start three or more days before the numbered week, a row shows the week that holds most of its days', { skip }, async () => {
  const tab = await open('?dateGrid&months=1&weekStart=2&weekNumbering=1,4');
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['12', '01', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal((await gridRows(tab))[0].columns[0], 'Tuesday');
  assert.deepEqual(
    await tab.evaluate(() => [...document.activeElement.closest('[role=dialog]').querySelector('[role=grid]').querySelectorAll('tbody th')].map((th) => th.getAttribute('aria-label'))),
    ['Week 49', 'Week 50', 'Week 51', 'Week 52', 'Week 53'],
    'Tuesday December 1 to Monday December 7 is six days of ISO week 49; December 29 to January 4 is six days of 2026 week 53',
  );
  await tab.done();
});

test('a month or year picked by keyboard saves the date-only days it names, a range grid the whole span and a single grid its first day', { skip }, async () => {
  const tab = await open('?dateGrid&months=2');
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['12', '01', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('PageDown');
  await tabTo(tab, 'Choose all of January 2027');
  await noSeriousAxe(tab);
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Plan start', 'a month pick closes the grid, focus back on the input');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2027-01-01', '2027-01-31'], 'the whole month, the last day inclusive');
  assert.equal(await tab.$eval('#plan .fs-time-range-length', (el) => el.textContent), '31 days');

  await tab.keyboard.press('Alt+ArrowDown');
  await tabTo(tab, 'Choose all of 2027');
  await tab.keyboard.press('Enter');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2027-01-01', '2027-12-31'], 'the whole year');

  await tabTo(tab, 'Choose Due date');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('PageDown');
  const month = await tab.evaluate(() => document.activeElement.closest('[role=dialog]').querySelector('[aria-label^="Choose all of"]').getAttribute('aria-label'));
  await tabTo(tab, month);
  await tab.keyboard.press('Enter');
  assert.equal((await shownValue(tab, 'due')).slice(8), '01', 'a single grid writes the first day of the month');
  await tab.keyboard.press('Alt+ArrowDown');
  await tabTo(tab, `Choose all of ${(await shownValue(tab, 'due')).slice(0, 4)}`);
  await tab.keyboard.press('Enter');
  assert.equal((await shownValue(tab, 'due')).slice(4), '-01-01', 'and January 1 for a year');

  await save(tab);
  const saved = await record(tab);
  assert.deepEqual([saved.planStart, saved.planEnd], ['2027-01-01', '2027-12-31'], 'a date-only range, never a month-only value');
  assert.match(saved.due, /^\d{4}-01-01$/, 'the due date stays date-only');
  await tab.done();
});

test('months needs dateGrid, a whole number from 1, and keeps a read-only range without a grid', { skip }, async () => {
  const tab = await open('?months=2');
  assert.equal(await tab.locator('button[aria-label^="Choose "][aria-haspopup]').count(), 0, 'without dateGrid no grid');
  await tab.done();
  const ro = await open('?dateGrid&months=2&readOnly');
  assert.equal(await ro.locator('button[aria-label^="Choose "]').count(), 0, 'read-only takes no grid');
  assert.deepEqual(
    await ro.evaluate(() =>
      [0, 1.5, Number.NaN].map((months) => {
        try {
          window.createRangeEditor(document.createElement('div'), { label: 'X', start: null, end: null, months });
          return 'made';
        } catch (e) {
          return e.name;
        }
      }),
    ),
    ['RangeError', 'RangeError', 'RangeError'],
  );
  await ro.done();
});

/** The text of the live region beside the grid button named `button`, or null when it is gone or hidden from assistive technology. */
const announced = (tab, button) =>
  tab.evaluate((button) => {
    const region = document.querySelector(`button[aria-label="${button}"]`).parentElement.querySelector('[role=status]');
    return region?.checkVisibility() ? region.textContent : null;
  }, button);

test('a date grid pick is announced in a live region that outlives the grid: the date, then a range start and the whole range', { skip }, async () => {
  const tab = await open('?dateGrid&months=2');
  await tabTo(tab, 'Due');
  await typeSections(tab, ['03', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal(await announced(tab, 'Choose Due date'), '', 'quiet before a pick');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Due', 'the grid closed');
  assert.equal(await announced(tab, 'Choose Due date'), 'Chose Tuesday, March 17, 2026');
  await noSeriousAxe(tab);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal(await announced(tab, 'Choose Due date'), '', 'a new open clears the last pick');
  await tab.keyboard.press('Escape');

  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['01', '28', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('Enter');
  assert.equal(await announced(tab, 'Choose Plan dates'), 'Start marked. Choose the end date');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Plan start', 'the grid closed');
  assert.equal(await announced(tab, 'Choose Plan dates'), 'Chose Wednesday, January 28, 2026 to Tuesday, February 3, 2026');
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('Shift+Enter');
  assert.equal(await announced(tab, 'Choose Plan dates'), 'Chose Monday, January 26, 2026 to Sunday, February 1, 2026', 'a week pick');
  await tab.done();
});

test('with decorate, a range picked while a mark loads is announced, and the live month title is written only when the month changes', { skip }, async (t) => {
  const tab = await open('?dateGrid&months=2&decorate');
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['11', '09', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  // The description of the day named `name` in the open grid, from its aria-describedby.
  const dayText = (name) =>
    tab.evaluate((name) => {
      const ids = document.activeElement.closest('[role=dialog]').querySelector(`[aria-label="${name}"]`).getAttribute('aria-describedby') ?? '';
      return ids.split(' ').filter(Boolean).map((id) => document.getElementById(id).textContent).join(' ');
    }, name);
  assert.equal(await dayText('Wednesday, November 11, 2026'), 'Loading');
  if (BROWSER === 'chromium') assert.equal(await axDescription(tab, 'Wednesday, November 11, 2026'), 'Loading', 'as a screen reader gets it');
  await tab.keyboard.press('Enter');
  assert.equal(await announced(tab, 'Choose Plan dates'), 'Chose Monday, November 9, 2026 to Wednesday, November 11, 2026');

  // Shift+Tab enters Due on its year (its grid button hides the native picker button), then steps back to the month.
  await tabTo(tab, 'Due', 'Shift+Tab');
  for (let i = 1; i < PICKED_DATE_STOPS; i++) await tab.keyboard.press('Shift+Tab');
  await typeSections(tab, ['11', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal(await focused(tab), 'Monday, November 16, 2026', 'the grid opens on the typed date, not on today');
  await tab.evaluate(() => {
    window.titleWrites = 0;
    const observer = new MutationObserver((records) => (window.titleWrites += records.length));
    for (const title of document.activeElement.closest('[role=dialog]').querySelectorAll('[aria-live]')) observer.observe(title, { childList: true, characterData: true, subtree: true });
  });
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('ArrowRight');
  await tab.evaluate(() => window.releaseMarks());
  await tab.waitForFunction(() => !document.activeElement.closest('[role=grid]')?.hasAttribute('aria-busy'));
  assert.equal(await dayText('Wednesday, November 11, 2026'), 'Loaded events');
  if (BROWSER === 'chromium') assert.equal(await axDescription(tab, 'Wednesday, November 11, 2026'), 'Loaded events', 'as a screen reader gets it');
  assert.equal(await tab.evaluate(() => window.titleWrites), 0, 'moves in the month and a loaded mark leave the title alone');
  await tab.keyboard.press('PageDown');
  assert.equal(await tab.evaluate(() => document.activeElement.closest('[role=dialog]').querySelector('[aria-live]').textContent), 'December 2026');
  assert.ok((await tab.evaluate(() => window.titleWrites)) > 0, 'a new month is written');
  cdpGate(t);
  await tab.done();
});

test('a message table replacing some grid keys changes only those texts in that editor; the others and other editors keep the defaults', { skip }, async (t) => {
  const tab = await open();
  await probe(tab, (el) => {
    const day = { wall: Date.UTC(2026, 2, 16), dateOnly: true };
    window.createTimeEditor(el, { label: 'Eins', value: day, dateGrid: window.dateGrid, locale: 'en-US', messages: { previousMonth: 'Voriger Monat', picked: (date) => `Gewählt ${date}` } });
    window.createTimeEditor(el, { label: 'Zwei', value: day, dateGrid: window.dateGrid, locale: 'en-US' });
    window.createRangeEditor(el, { label: 'Span', start: day, end: null, dateOnly: true, dateGrid: window.dateGrid, locale: 'en-US', months: 2, messages: { pickEnd: 'Ende wählen', end: (label) => `${label}, Ende` } });
  });
  const grid = (button) =>
    tab.evaluate((button) => {
      const dialog = document.getElementById(document.querySelector(`button[aria-label="${button}"]`).getAttribute('aria-controls'));
      const names = (selector) => [...dialog.querySelectorAll(selector)].map((el) => el.getAttribute('aria-label'));
      return { dialog: dialog.getAttribute('aria-label'), moves: names('.fs-date-grid-months button'), week: names('tbody th')[0], picks: names('.fs-date-grid > .fs-date-grid-head button') };
    }, button);
  const pick = async (button, ...keys) => {
    await tab.getByRole('button', { name: button, exact: true }).focus();
    await tab.keyboard.press('Enter');
    for (const key of keys) await tab.keyboard.press(key);
  };

  await pick('Choose Eins date');
  assert.deepEqual(await grid('Choose Eins date'), { dialog: 'Choose Eins date', moves: ['Voriger Monat', 'Next month'], week: 'Week 9', picks: ['Choose all of March 2026', 'Choose all of 2026'] });
  await noSeriousAxe(tab);
  await tab.keyboard.press('Enter');
  assert.equal(await announced(tab, 'Choose Eins date'), 'Gewählt Monday, March 16, 2026');

  await pick('Choose Zwei date', 'Enter');
  assert.deepEqual((await grid('Choose Zwei date')).moves, ['Previous month', 'Next month'], 'another editor keeps the defaults');
  assert.equal(await announced(tab, 'Choose Zwei date'), 'Chose Monday, March 16, 2026');

  await pick('Choose Span dates', 'Enter');
  assert.equal(await announced(tab, 'Choose Span dates'), 'Ende wählen');
  assert.deepEqual((await grid('Choose Span dates')).moves, ['Previous month', 'Next month']);
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await announced(tab, 'Choose Span dates'), 'Chose Monday, March 16, 2026 to Tuesday, March 17, 2026');
  await tab.keyboard.press('Alt+ArrowDown');
  for (const [name, text] of [['Monday, March 16, 2026', 'Span start'], ['Tuesday, March 17, 2026', 'Span, Ende']]) {
    await describes(tab, name, text, 'a replaced range text in the grid, the other default', gridDay(tab, name));
  }
  cdpGate(t);
  await tab.done();
});

test('with months, a range grid opened at December 9999 shows the months before it, not December twice', { skip }, async () => {
  const tab = await open('?dateGrid&months=2');
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['12', '15', '9999']);
  await tab.keyboard.press('Alt+ArrowDown');
  const state = await rangeGridState(tab, 'Plan');
  assert.deepEqual(state.months, ['November 9999', 'December 9999'], 'the last month shown is December 9999');
  assert.equal(state.focused, 'Wednesday, December 15, 9999');
  assert.equal(state.tabStops, 1);
  await tab.keyboard.press('PageDown');
  await tab.keyboard.press('ArrowRight');
  assert.deepEqual((await rangeGridState(tab, 'Plan')).months, ['November 9999', 'December 9999'], 'paging on at the last day keeps the months');
  assert.equal((await rangeGridState(tab, 'Plan')).focused, 'Friday, December 31, 9999');
  await tab.keyboard.press('PageUp');
  await tab.keyboard.press('PageUp');
  assert.deepEqual((await rangeGridState(tab, 'Plan')).months, ['October 9999', 'November 9999'], 'paging back moves the months again');
  await noSeriousAxe(tab);
  await tab.done();
});

for (const modifier of ['Control', 'Meta', 'Alt']) {
  test(`with a time step, a ${modifier} tap between two digits of a section keeps the first digit, as in the native input`, { skip }, async () => {
    const tab = await open('?step=1200');
    await inSection(tab, 'Standup', 1);
    await tab.keyboard.type('4');
    await tab.keyboard.press(modifier);
    await tab.keyboard.type('5');
    assert.equal(await shownValue(tab, 'standup'), '09:45', 'typed 4, the modifier, then 5 in the minutes');
    await inSection(tab, 'Start', 3);
    await tab.keyboard.type('1');
    await tab.keyboard.press(modifier);
    await tab.keyboard.type('1');
    // Firefox and WebKit keep 19:00's PM for a typed hour; Firefox then moves the minutes by one, and WebKit, which stays
    // on the hours after two digits, moves the hour.
    const [typed, up] = { chromium: ['11:00', '11:20'], firefox: ['23:00', '23:01'], webkit: ['23:00', '12:00'] }[BROWSER];
    assert.equal(await shownValue(tab, 'start'), `2026-03-01T${typed}`, 'typed 1, the modifier, then 1 in the hours of a date-time input');
    await tab.keyboard.press('ArrowUp');
    assert.equal(await shownValue(tab, 'start'), `2026-03-01T${up}`, 'the minutes, focused after the hours, still move by the step');
    await tab.done();
  });
}

/** The shortcut list named `name`: its active option and the options marked selected. */
const shortcutState = (tab, name) =>
  tab.evaluate((name) => {
    const list = document.querySelector(`[role=listbox][aria-label="${name}"]`);
    const id = list.getAttribute('aria-activedescendant');
    return { active: id && document.getElementById(id).textContent, selected: [...list.querySelectorAll('[aria-selected=true]')].map((o) => o.textContent) };
  }, name);

test('a shortcut list opens on the shortcut equal to the value shown and marks it selected, and none for another value', { skip }, async () => {
  const tab = await open('?shortcuts');
  await tab.clock.setFixedTime(NOW);
  await tabTo(tab, 'Due shortcuts');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await shortcutState(tab, 'Due shortcuts'), { active: 'Clear', selected: ['Clear'] }, 'the empty Due is the Clear shortcut');
  await tab.keyboard.press('Home');
  await tab.keyboard.press('Enter');
  await tabTo(tab, 'Due shortcuts');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await shortcutState(tab, 'Due shortcuts'), { active: 'Today', selected: ['Today'] }, 'Today, once picked');
  await noSeriousAxe(tab);
  await tab.keyboard.press('Escape');

  await tabTo(tab, 'Start shortcuts');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await shortcutState(tab, 'Start shortcuts'), { active: 'Today', selected: [] }, 'no shortcut gives 2026-03-01 19:00');
  await tab.keyboard.type('n');
  await tab.keyboard.press('Enter');
  await tabTo(tab, 'Start shortcuts');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await shortcutState(tab, 'Start shortcuts'), { active: 'Next Monday 9:00', selected: ['Next Monday 9:00'] });
  await tab.keyboard.press('Escape');

  await tabTo(tab, 'Plan shortcuts');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await shortcutState(tab, 'Plan shortcuts'), { active: 'This week', selected: [] });
  await tab.keyboard.press('Enter');
  await tabTo(tab, 'Plan shortcuts');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await shortcutState(tab, 'Plan shortcuts'), { active: 'This week', selected: ['This week'] }, 'a range shortcut by both ends');
  await tab.keyboard.press('Escape');
  await tabTo(tab, 'Plan end');
  await tab.keyboard.press('ArrowUp');
  await tabTo(tab, 'Plan shortcuts');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await shortcutState(tab, 'Plan shortcuts'), { active: 'This week', selected: [] }, 'not once one end moved');
  await tab.done();
});

test('an open clock picker follows its input when the page scrolls', { skip }, async () => {
  const tab = await open('?picker=clock');
  await tab.evaluate(() => (document.body.style.paddingBottom = '200vh'));
  const gap = () =>
    tab.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      const input = document.querySelector('#start .fs-field').getBoundingClientRect();
      const popup = document.querySelector('#start .fs-time-picker').getBoundingClientRect();
      return { left: popup.left - input.left, top: popup.top - input.bottom - 4, scrolled: scrollY > 0 };
    });
  await tabTo(tab, 'Choose Start time');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Hours');
  assert.deepEqual(await gap(), { left: 0, top: 0, scrolled: false }, 'opened below the input');
  // A key in the clock does not scroll the page, so a wheel over the page does, with focus kept in the clock.
  await tab.mouse.move(5, 5);
  await tab.mouse.wheel(0, 300);
  await tab.waitForFunction(() => scrollY > 0);
  assert.equal(await focused(tab), 'Hours', 'the clock stays open');
  assert.deepEqual(await gap(), { left: 0, top: 0, scrolled: true }, 'still below the input after the page scrolled');
  await noSeriousAxe(tab);
  await tab.done();
});

test('a record zone the runtime does not take shows no original zone, as the field reports none', { skip }, async (t) => {
  const tab = await open();
  await probe(tab, (el) => {
    window.createTimeEditor(el, { label: 'Odd zone', value: { wall: Date.UTC(2026, 2, 10, 13), dateOnly: false }, zone: 'Europe/London', recordZone: 'Not/A_Zone' });
  });
  await tabTo(tab, 'Odd zone');
  await describes(tab, 'Odd zone', 'Europe/London (UTC+00:00)');
  await typeSections(tab, ['03', '30', '2026']);
  await describes(tab, 'Odd zone', 'Europe/London (UTC+01:00)', 'an edit still shows the display zone');
  cdpGate(t);
  await tab.done();
});

test('a read-only recurrence editor takes no key, click or exception input, stays focusable and reads its value', { skip }, async (t) => {
  const tab = await open();
  const given = await probe(tab, (el) => {
    window.reports = [];
    window.probed = window.createRecurrenceEditor(el, {
      label: 'Read repeat',
      value: { rrule: 'FREQ=WEEKLY;BYDAY=MO,WE;COUNT=5', exdate: [Date.UTC(2026, 2, 4, 9, 30)] },
      start: { wall: Date.UTC(2026, 2, 2, 9, 30), dateOnly: false },
      zone: 'Europe/Berlin',
      readOnly: true,
      onChange: (v) => window.reports.push(v),
    });
    return window.probed.read();
  });
  assert.deepEqual(given, { rrule: 'FREQ=WEEKLY;BYDAY=MO,WE;COUNT=5', exdate: [Date.UTC(2026, 2, 4, 9, 30)] });
  const state = () =>
    tab.$$eval('#probe :is(input, select)', (els) => els.map((el) => `${el.getAttribute('aria-label') ?? el.labels[0].textContent}=${el.type === 'checkbox' ? el.checked : el.value}`));
  const before = await state();
  assert.deepEqual(before, ['Repeat=WEEKLY', 'Interval in weeks=1', 'Monday=true', 'Tuesday=false', 'Wednesday=true', 'Thursday=false', 'Friday=false', 'Saturday=false', 'Sunday=false', 'Month=3', 'Repeats on=day', 'Day=2', 'Which=1', 'Weekday=MO', 'Ends=count', 'Number of times=5', 'Last date=']);
  assert.equal(await tab.locator('#probe button').count(), 0, 'no button adds or removes an exception');
  assert.deepEqual(await tab.$$eval('#probe .fs-recurrence-exceptions li', (els) => els.map((el) => el.textContent)), ['2026-03-04 09:30'], 'the exceptions still show');

  for (const name of ['Repeat', 'Interval in weeks', 'Monday', 'Tuesday', 'Ends', 'Number of times']) {
    await tabTo(tab, name);
    // Playwright's WebKit would leave the page on Backspace.
    for (const key of ['ArrowDown', 'ArrowUp', 'End', 'Home', 'PageDown', 'Space', 'Alt+ArrowDown', ...(BACKSPACE_GOES_BACK ? [] : ['Backspace']), 'Delete', 'n', '7', 'Enter']) await tab.keyboard.press(key);
    await tab.keyboard.press('Escape');
    assert.equal(await focused(tab), name, `${name} keeps focus`);
  }
  await tab.locator('#probe .fs-recurrence-days').getByText('Tuesday', { exact: true }).click();
  await tab.locator('#probe').getByLabel('Ends', { exact: true }).click();
  await tab.keyboard.press('Escape');
  assert.deepEqual(await state(), before, 'no control changed');
  assert.deepEqual(await tab.evaluate(() => window.probed.read()), given, 'read() gives the value passed');
  assert.deepEqual(await tab.evaluate(() => window.reports), [], 'no change reported');
  await noSeriousAxe(tab);

  if (!cdpGate(t)) return tab.done();
  const ax = [];
  for (const name of ['Repeat', 'Interval in weeks', 'Monday', 'Ends', 'Number of times']) {
    const { settable, focusable } = await axNode(tab, name);
    ax.push([name, settable, focusable]);
  }
  assert.deepEqual(
    ax,
    [
      ['Repeat', false, true],
      ['Interval in weeks', false, true],
      ['Monday', false, true],
      ['Ends', false, true],
      ['Number of times', false, true],
    ],
    'a screen reader may not set a read-only control',
  );
  await tab.done();
});

test('a read-only monthly or yearly rule shows its day selects, takes no key or click on them, and names each apart from the weekday group', { skip }, async () => {
  const tab = await open();
  const rules = ['FREQ=YEARLY;BYMONTH=11;BYDAY=4TH;COUNT=4', 'FREQ=MONTHLY;BYMONTHDAY=15'];
  await probe(
    tab,
    (el, rules) => {
      window.reports = [];
      window.probed = rules.map((rrule, i) =>
        window.createRecurrenceEditor(el, { label: `Read ${i}`, value: { rrule, exdate: [] }, start: { wall: Date.UTC(2026, 10, 2), dateOnly: true }, readOnly: true, onChange: (v) => window.reports.push(v) }),
      );
    },
    rules,
  );
  // The visible selects of both editors: accessible name and value.
  const state = () =>
    tab.$$eval('#probe .fs-recurrence-pattern select', (els) => els.filter((el) => !el.closest('[hidden]')).map((el) => `${el.labels[0].textContent}=${el.value}`));
  const before = await state();
  assert.deepEqual(before, ['Month=11', 'Repeats on=weekday', 'Which=4', 'Weekday=TH', 'Repeats on=day', 'Day=15']);
  for (const [i, name] of [[0, 'Month'], [0, 'Repeats on'], [0, 'Which'], [0, 'Weekday'], [1, 'Repeats on'], [1, 'Day']]) {
    const select = tab.locator('#probe .fs-recurrence').nth(i).getByLabel(name, { exact: true });
    await select.focus();
    for (const key of ['ArrowDown', 'ArrowUp', 'End', 'Home', 'PageDown', 'Space', 'Alt+ArrowDown', 'Delete', 'n', '7', 'Enter']) await tab.keyboard.press(key);
    await tab.keyboard.press('Escape');
    assert.equal(await select.evaluate((el) => el === document.activeElement && el.getAttribute('aria-readonly')), 'true', `${name} keeps focus and is aria-readonly`);
    await select.click();
    await tab.keyboard.press('Escape');
  }
  assert.deepEqual(await state(), before, 'no select changed');
  assert.deepEqual(await tab.evaluate(() => window.probed.map((e) => e.read().rrule)), rules, 'read() gives the rules passed');
  assert.deepEqual(await tab.evaluate(() => window.reports), [], 'no change reported');
  assert.deepEqual(await tab.$$eval('#probe .fs-recurrence-days legend', (els) => els.map((el) => el.textContent)), ['On', 'On'], 'the weekday group keeps its own name, apart from Repeats on');
  await noSeriousAxe(tab);
  await tab.done();
});

test('Escape after the first range pick drops the marked start: opened again, the grid selects the saved range and the next pick marks a new start', { skip }, async (t) => {
  const tab = await open('?dateGrid&months=2');
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['01', '28', '2026']);
  await tabTo(tab, 'Plan end');
  await typeSections(tab, ['02', '03', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.deepEqual((await rangeGridState(tab, 'Plan')).selected, ['Wednesday, February 11, 2026'], 'the first pick marks the start alone');
  await tab.keyboard.press('Escape');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-01-28', '2026-02-03'], 'Escape writes nothing');

  await tabTo(tab, 'Choose Plan dates');
  await tab.keyboard.press('Enter');
  const state = await rangeGridState(tab, 'Plan');
  assert.deepEqual([state.focused, state.selected.length, state.selected[0], state.status], ['Wednesday, January 28, 2026', 7, 'Wednesday, January 28, 2026', ''], 'the saved range, not the marked start');
  for (const [name, text] of [['Wednesday, January 28, 2026', 'Plan start'], ['Tuesday, February 3, 2026', 'Plan end'], ['Wednesday, February 11, 2026', '']]) {
    await describes(tab, name, text, 'the dropped start carries no start description', gridDay(tab, name));
  }
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  const marked = await rangeGridState(tab, 'Plan');
  assert.deepEqual([marked.open, marked.selected, marked.status], [true, ['Wednesday, February 11, 2026'], 'Start marked. Choose the end date'], 'a pick there is a first pick');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-02-11', '2026-02-12']);
  cdpGate(t);
  await tab.done();
});

/** The last row of the last month in the open grid: its week number's name and its cells' names. */
const lastRow = (tab) =>
  tab.evaluate(() => {
    const grids = document.querySelector('.fs-time-picker:popover-open').querySelectorAll('[role=grid]');
    const row = [...grids[grids.length - 1].querySelectorAll('tbody tr')].at(-1);
    return [row.querySelector('th').getAttribute('aria-label'), ...[...row.querySelectorAll('td')].map((td) => td.getAttribute('aria-label'))];
  });

test('a week picked on the last row shown saves to its Sunday past the months shown, by click or Shift+Enter, and stops at 9999-12-31', { skip }, async () => {
  const tab = await open('?dateGrid&months=2');
  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['02', '15', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual((await rangeGridState(tab, 'Plan')).months, ['February 2026', 'March 2026']);
  assert.deepEqual(await lastRow(tab), ['Week 14', 'Monday, March 30, 2026', 'Tuesday, March 31, 2026', null, null, null, null, null], 'April 5 has no cell');
  await tab.locator('.fs-time-picker:popover-open th[aria-label="Week 14"]').click();
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-03-30', '2026-04-05'], 'a click takes the Monday shown to the Sunday not shown');
  assert.equal(await tab.$eval('#plan .fs-time-range-length', (el) => el.textContent), '7 days');

  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('PageDown');
  const april = await rangeGridState(tab, 'Plan');
  assert.deepEqual([april.months, april.focused], [['March 2026', 'April 2026'], 'Thursday, April 30, 2026']);
  assert.equal((await lastRow(tab))[0], 'Week 18');
  await tab.keyboard.press('Shift+Enter');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-04-27', '2026-05-03'], 'Shift+Enter on the last row takes the Sunday after it');
  await tab.done();

  const last = await open('?dateGrid&months=2');
  await tabTo(last, 'Plan start');
  await typeSections(last, ['12', '15', '9999']);
  await last.keyboard.press('Alt+ArrowDown');
  await last.keyboard.press('ArrowDown');
  await last.keyboard.press('ArrowDown');
  assert.equal((await rangeGridState(last, 'Plan')).focused, 'Wednesday, December 29, 9999');
  const [week, ...cells] = await lastRow(last);
  assert.deepEqual(cells, [
    'Monday, December 27, 9999',
    'Tuesday, December 28, 9999',
    'Wednesday, December 29, 9999',
    'Thursday, December 30, 9999',
    'Friday, December 31, 9999',
    null,
    null,
  ]);
  await noSeriousAxe(last);
  await last.keyboard.press('Shift+Enter');
  assert.deepEqual([await shownValue(last, 'Plan start'), await shownValue(last, 'Plan end')], ['9999-12-27', '9999-12-31'], 'the week stops at the last day there is');
  await last.keyboard.press('Alt+ArrowDown');
  await last.keyboard.press('Enter');
  await last.locator(`.fs-time-picker:popover-open th[aria-label="${week}"]`).last().click();
  assert.deepEqual([await shownValue(last, 'Plan start'), await shownValue(last, 'Plan end')], ['9999-12-27', '9999-12-31'], 'and so does a click on its number');
  await save(last);
  const saved = await record(last);
  assert.deepEqual([saved.planStart, saved.planEnd], ['9999-12-27', '9999-12-31']);
  await last.done();
});

test('a decorate mark that comes after the grid closed and opened again is dropped for the mark of the new opening', { skip }, async (t) => {
  const tab = await open();
  await probe(tab, (el) => {
    window.loads = [];
    const day = Date.UTC(2026, 10, 16);
    window.createTimeEditor(el, {
      label: 'Late',
      value: { wall: day, dateOnly: true },
      dateGrid: window.dateGrid, locale: 'en-US',
      decorate: (d) => (d.wall === day ? new Promise((resolve) => window.loads.push(resolve)) : undefined),
    });
  });
  // The decorate classes of the focused cell (the `is-` state classes left out) and its grid's aria-busy.
  const cell = () => tab.evaluate(() => [[...document.activeElement.classList].filter((c) => !c.startsWith('is-')).join(' '), document.activeElement.closest('[role=grid]').getAttribute('aria-busy')]);
  await tabTo(tab, 'Late');
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal(await tab.evaluate(() => window.loads.length), 2, 'each opening calls for the day');
  await tab.evaluate(() => window.loads[0]({ className: 'old', label: 'Old mark' }));
  await tab.evaluate(() => new Promise((r) => setTimeout(r)));
  assert.deepEqual(await cell(), ['', 'true'], 'the mark of the last opening does not land');
  const monday = 'Monday, November 16, 2026';
  await describes(tab, monday, 'Loading', undefined, gridDay(tab, monday));
  await tab.evaluate(() => window.loads[1]({ className: 'new', label: 'New mark' }));
  await tab.waitForFunction(() => !document.activeElement.closest('[role=grid]')?.hasAttribute('aria-busy'));
  assert.deepEqual(await cell(), ['new', null]);
  await describes(tab, monday, 'New mark', undefined, gridDay(tab, monday));
  await noSeriousAxe(tab);
  cdpGate(t);
  await tab.done();
});

/** Opens the grid of the focused input, moves by `keys`, then Tabs to the month or year button `name` and presses it. */
async function pickSpanBy(tab, name, ...keys) {
  await tab.keyboard.press('Alt+ArrowDown');
  for (const key of keys) await tab.keyboard.press(key);
  await tabTo(tab, name);
  await tab.keyboard.press('Enter');
}

test('a month or year picked in a date-and-time range writes its first and last day at the time of day of each end', { skip }, async () => {
  const tab = await open('?dateGrid&months=2');
  const review = async () => [await shownValue(tab, 'Review start'), await shownValue(tab, 'Review end')];
  await tabTo(tab, 'Review start');
  await pickSpanBy(tab, 'Choose all of March 2026');
  assert.deepEqual(await review(), ['2026-03-01T19:00', '2026-03-31T03:00']);
  assert.equal(await focused(tab), 'Review start', 'focus back on the input that opened the grid');
  await pickSpanBy(tab, 'Choose all of February 2028', 'Shift+PageDown', 'Shift+PageDown', 'PageUp');
  assert.deepEqual(await review(), ['2028-02-01T19:00', '2028-02-29T03:00'], 'February 29 in a leap year');
  await pickSpanBy(tab, 'Choose all of 2028');
  assert.deepEqual(await review(), ['2028-01-01T19:00', '2028-12-31T03:00']);
  await save(tab);
  const saved = await record(tab);
  assert.deepEqual([saved.reviewStart, saved.reviewEnd], ['2028-01-01T19:00:00.000-0500', '2028-12-31T03:00:00.000-0500']);
  await tab.done();
});

for (const [field, typed, name, days] of [
  ['Plan start', '02152100', 'Choose all of February 2100', ['2100-02-01', '2100-02-28']],
  ['Plan start', '02152000', 'Choose all of February 2000', ['2000-02-01', '2000-02-29']],
  ['Plan start', '01150001', 'Choose all of January 1', ['0001-01-01', '0001-01-31']],
  ['Plan start', '01150001', 'Choose all of 1', ['0001-01-01', '0001-12-31']],
  ['Plan start', '12159999', 'Choose all of December 9999', ['9999-12-01', '9999-12-31']],
  ['Plan start', '12159999', 'Choose all of 9999', ['9999-01-01', '9999-12-31']],
  ['Due', '01150001', 'Choose all of 1', ['0001-01-01']],
  ['Due', '12159999', 'Choose all of December 9999', ['9999-12-01']],
]) {
  test(`${name}, picked in the ${field} grid, saves ${days.join(' to ')} as date-only days`, { skip }, async () => {
    const tab = await open('?dateGrid&months=2');
    await tabTo(tab, field);
    await typeSections(tab, sections(typed));
    await pickSpanBy(tab, name);
    const keys = field === 'Due' ? ['due'] : ['Plan start', 'Plan end'];
    assert.deepEqual(await Promise.all(keys.map((key) => shownValue(tab, key))), days);
    await save(tab);
    const saved = await record(tab);
    assert.deepEqual(field === 'Due' ? [saved.due] : [saved.planStart, saved.planEnd], days);
    await tab.done();
  });
}

/**
 * Where the open popup holding `popup` sits against the input group of `input` and the viewport, in px: `start`, its
 * inline start edge less the group's (the right edges in a right-to-left editor, else the left), `top`, its top less the
 * group's bottom and the 4px gap, and `left` and `right`, its gaps to the viewport's edges.
 */
const placement = (tab, popup, input) =>
  tab.evaluate(
    async ([popup, input]) => {
      // Two frames: the first frame of a popover shown by the last action places it in its rendering steps, after rAF.
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      const el = document.querySelector(input);
      const p = document.querySelector(popup).closest('.fs-time-picker').getBoundingClientRect();
      // The popover hangs from the input group around the input, 4 viewport px below it.
      const i = (el.closest('.fs-field') ?? el).getBoundingClientRect();
      // The editor's direction: Chrome lays out a date or time input left to right in any host.
      const rtl = getComputedStyle(el.parentElement).direction === 'rtl';
      // `+ 0` makes the -0 a sub-pixel difference rounds to 0.
      const px = (n) => Math.round(n) + 0;
      return { start: px(rtl ? p.right - i.right : p.left - i.left), top: px(p.top - i.bottom - 4), left: px(p.left), right: px(document.documentElement.clientWidth - p.right) };
    },
    [popup, input],
  );
/** `[start, top]` of `placement`: [0, 0] is a gap under the input group, inline start edges together. */
const hang = async (tab, popup, input) => {
  const { start, top } = await placement(tab, popup, input);
  return [start, top];
};
/** The focused grid cell's label, its center x and its top, in px. */
const focusedCell = (tab) =>
  tab.evaluate(() => {
    const r = document.activeElement.getBoundingClientRect();
    return { name: document.activeElement.getAttribute('aria-label'), x: r.left + r.width / 2, y: Math.round(r.top) };
  });
const DUE_GRID = '[aria-label="Choose Due date"] ~ .fs-time-picker [role=dialog]';

test('in a right-to-left host the date grid runs from the right, ArrowLeft and ArrowRight move the way they point, and the grid hangs from the input right edge', { skip }, async () => {
  const tab = await open('?dir=rtl&dateGrid');
  await tabTo(tab, 'Due');
  await typeSections(tab, ['03', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await gridState(tab, 'Due'), { open: true, expanded: 'true', month: 'March 2026', focused: 'Monday, March 16, 2026', tabStops: 1, selected: ['Monday, March 16, 2026'] });
  assert.deepEqual(await hang(tab, DUE_GRID, input('due')), [0, 0], 'under the input, right edges together');
  assert.deepEqual(
    await tab.evaluate(() => {
      const dialog = document.activeElement.closest('[role=dialog]');
      const x = (sel) => dialog.querySelector(sel).getBoundingClientRect().left;
      const row = [...document.activeElement.parentElement.children].map((c) => c.getBoundingClientRect().left);
      return {
        previousRight: x('[aria-label="Previous month"]') > x('[aria-label="Next month"]'),
        weekNumberRight: row[0] === Math.max(...row),
        monthPickRight: x('.fs-date-grid > .fs-date-grid-head button') > x('.fs-date-grid > .fs-date-grid-head button + button'),
      };
    }),
    { previousRight: true, weekNumberRight: true, monthPickRight: true },
    'the grid is the left-to-right grid mirrored',
  );
  await noSeriousAxe(tab);
  // The left-to-right APG date picker key scenario with the arrows mirrored.
  for (const [key, name, month = 'March 2026'] of [
    ['ArrowLeft', 'Tuesday, March 17, 2026'],
    ['ArrowDown', 'Tuesday, March 24, 2026'],
    ['ArrowRight', 'Monday, March 23, 2026'],
    ['ArrowUp', 'Monday, March 16, 2026'],
    ['Home', 'Monday, March 16, 2026'],
    ['End', 'Sunday, March 22, 2026'],
    ['PageDown', 'Wednesday, April 22, 2026', 'April 2026'],
    ['PageUp', 'Sunday, March 22, 2026'],
    ['Shift+PageDown', 'Monday, March 22, 2027', 'March 2027'],
    ['Shift+PageUp', 'Sunday, March 22, 2026'],
    ['ArrowDown', 'Sunday, March 29, 2026'],
    ['ArrowLeft', 'Monday, March 30, 2026'],
    ['ArrowLeft', 'Tuesday, March 31, 2026'],
    ['ArrowLeft', 'Wednesday, April 1, 2026', 'April 2026'],
    ['ArrowRight', 'Tuesday, March 31, 2026'],
  ]) {
    const was = await focusedCell(tab);
    await tab.keyboard.press(key);
    const now = await focusedCell(tab);
    const state = await gridState(tab, 'Due');
    assert.deepEqual([state.focused, state.month, state.tabStops], [name, month, 1], key);
    if ((key === 'ArrowLeft' || key === 'ArrowRight') && now.y === was.y) assert.ok(key === 'ArrowLeft' ? now.x < was.x : now.x > was.x, `${key} to ${name} moves the focus the way the key points`);
    if (key === 'Home' || key === 'End') {
      const row = await tab.evaluate(() => [...document.activeElement.parentElement.querySelectorAll('td[data-day]')].map((c) => c.getBoundingClientRect().left + c.getBoundingClientRect().width / 2));
      assert.equal(now.x, key === 'Home' ? Math.max(...row) : Math.min(...row), `${key} goes to the row's ${key === 'Home' ? 'right' : 'left'} end`);
    }
  }
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'due'), '2026-03-31');

  // The direction is read once, when the editor is made: a later change of the host's leaves the editor as it was.
  await tab.evaluate(() => (document.getElementById('form').dir = 'ltr'));
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('ArrowLeft');
  assert.equal((await gridState(tab, 'Due')).focused, 'Wednesday, April 1, 2026', 'ArrowLeft still goes to the next day');
  assert.ok(
    await tab.$eval(DUE_GRID, (d) => d.querySelector('[aria-label="Previous month"]').getBoundingClientRect().left > d.querySelector('[aria-label="Next month"]').getBoundingClientRect().left),
    'and the grid still runs from the right',
  );
  await tab.done();
});

test('a range grid picked with mirrored arrows in a right-to-left host saves what the same picks save left to right', { skip }, async () => {
  const runs = {};
  for (const dir of ['ltr', 'rtl']) {
    const tab = await open(`?dateGrid&months=2${dir === 'rtl' ? '&dir=rtl' : ''}`);
    const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    await tabTo(tab, 'Plan start');
    await typeSections(tab, ['01', '31', '2026']);
    await tab.keyboard.press('Alt+ArrowDown');
    const dialog = '[aria-label="Choose Plan dates"] ~ .fs-time-picker [role=dialog]';
    assert.deepEqual(await hang(tab, dialog, input('Plan start')), [0, 0], `${dir}: under the start input, inline start edges together`);
    const [january, february] = await tab.$$eval(`${dialog} [role=grid]`, (els) => els.map((g) => g.getBoundingClientRect().left));
    assert.ok(dir === 'rtl' ? january > february : january < february, `${dir}: the months run from the inline start`);
    await noSeriousAxe(tab);
    await tab.keyboard.press('Enter');
    await tab.keyboard.press(forward);
    const into = await tab.evaluate(() => [document.activeElement.getAttribute('aria-label'), document.activeElement.closest('[role=grid]').getAttribute('aria-labelledby').endsWith('title1')]);
    assert.deepEqual(into, ['Sunday, February 1, 2026', true], `${dir}: ${forward} from the last day of the first month goes to the first day of the second`);
    await tab.keyboard.press(forward);
    await tab.keyboard.press('Enter');
    await save(tab);
    runs[dir] = await record(tab);
    await tab.done();
  }
  assert.deepEqual([runs.ltr.planStart, runs.ltr.planEnd], ['2026-01-31', '2026-02-02']);
  assert.deepEqual(runs.rtl, runs.ltr);
});

test('in a right-to-left host the clock, list and shortcut popups hang from the input right edge, and the clock face and its keys are not mirrored', { skip }, async () => {
  const tab = await open('?dir=rtl&picker=clock&hourCycle=h23&shortcuts');
  await tabTo(tab, 'Choose Start time');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Hours');
  assert.deepEqual(await hang(tab, '#start [role=slider]', input('start')), [0, 0]);
  assert.deepEqual(
    await tab.$eval('#start .fs-time-clock-face', (face) => {
      const r = face.getBoundingClientRect();
      const at = (n) => [...face.querySelectorAll('span')].find((s) => s.textContent === n).getBoundingClientRect();
      return { three: at('3').left > r.left + r.width / 2, nine: at('9').right < r.left + r.width / 2 };
    }),
    { three: true, nine: true },
    'a clock runs clockwise in either direction',
  );
  const hour = () => tab.evaluate(() => document.activeElement.getAttribute('aria-valuetext'));
  assert.equal(await hour(), '19:00');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await hour(), '20:00', 'ArrowRight still turns the hand clockwise, as at the top of the face');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await hour(), '18:00');
  await noSeriousAxe(tab);
  await tab.keyboard.press('Escape');

  await tabTo(tab, 'Due shortcuts');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await hang(tab, '#due [role=listbox]', input('due')), [0, 0]);
  await noSeriousAxe(tab);
  await tab.done();

  const list = await open('?dir=rtl&picker=list');
  await tabTo(list, 'Choose Start time');
  await list.keyboard.press('Enter');
  assert.deepEqual(await hang(list, '#start [role=listbox]', input('start')), [0, 0]);
  await list.keyboard.press('ArrowDown');
  await list.keyboard.press('Enter');
  assert.equal(await shownValue(list, 'start'), '2026-03-01T19:30');
  await list.done();
});

test('a popup that would cross a viewport edge moves in to fit, in either direction, and otherwise keeps to the input inline start edge', { skip }, async () => {
  const tab = await open('?dateGrid');
  await probe(tab, (el) => {
    for (const [id, dir, side, top] of [
      ['rtl-left', 'rtl', 'left', 0],
      ['rtl-right', 'rtl', 'right', 40],
      ['ltr-left', 'ltr', 'left', 80],
      ['ltr-right', 'ltr', 'right', 120],
    ]) {
      const host = el.appendChild(document.createElement('div'));
      host.id = id;
      host.dir = dir;
      host.style.cssText = `position:absolute;${side}:0;top:${top}px;width:max-content`;
      window.createTimeEditor(host, { label: id, dateOnly: true, value: { wall: Date.UTC(2026, 2, 16), dateOnly: true }, dateGrid: window.dateGrid, locale: 'en-US' });
    }
  });
  const got = {};
  for (const id of ['rtl-left', 'rtl-right', 'ltr-left', 'ltr-right']) {
    await tab.getByRole('button', { name: `Choose ${id} date`, exact: true }).click();
    const { start, left, right } = await placement(tab, `#${id} [role=dialog]`, `#${id} input`);
    got[id] = { start, inside: left >= 0 && right >= 0, edge: Math.min(left, right) };
    await tab.keyboard.press('Escape');
  }
  assert.deepEqual(
    Object.fromEntries(Object.entries(got).map(([id, { start, inside, edge }]) => [id, { atStart: start === 0, inside, edge }])),
    {
      'rtl-left': { atStart: false, inside: true, edge: 0 },
      'rtl-right': { atStart: true, inside: true, edge: 0 },
      'ltr-left': { atStart: true, inside: true, edge: 0 },
      'ltr-right': { atStart: false, inside: true, edge: 0 },
    },
    JSON.stringify(got),
  );
  await tab.done();
});

test('an open popup moves in when the window narrows past it', { skip }, async () => {
  const tab = await open('?dateGrid');
  await probe(tab, (el) => {
    el.style.cssText = 'position:absolute;left:800px;top:0';
    window.createTimeEditor(el, { label: 'Late', dateOnly: true, value: { wall: Date.UTC(2026, 2, 16), dateOnly: true }, dateGrid: window.dateGrid, locale: 'en-US' });
  });
  await tab.getByRole('button', { name: 'Choose Late date', exact: true }).click();
  assert.equal((await placement(tab, '#probe [role=dialog]', '#probe input')).start, 0, 'under the input at first');
  await tab.setViewportSize({ width: 900, height: 720 });
  const { left, right } = await placement(tab, '#probe [role=dialog]', '#probe input');
  assert.deepEqual({ left: left > 0, right }, { left: true, right: 0 }, 'at the new right edge of the window');
  await tab.done();
});

for (const dir of ['ltr', 'rtl']) {
  test(`${dir}: the popup under a CSS zoom ancestor opens next to its input inside the viewport`, { skip }, async () => {
    const tab = await open(`?dateGrid${dir === 'rtl' ? '&dir=rtl' : ''}`);
    for (const zoom of ['1.5', '0.5']) {
      await tab.evaluate((zoom) => (document.getElementById('form').style.zoom = zoom), zoom);
      await tab.getByRole('button', { name: 'Choose Due date', exact: true }).click();
      const { start, top, left, right } = await placement(tab, DUE_GRID, input('due'));
      assert.deepEqual({ start, top, inside: left >= 0 && right >= 0 }, { start: 0, top: 0, inside: true }, `zoom ${zoom}`);
      await tab.keyboard.press('Escape');
    }
    await tab.done();
  });

  test(`${dir}: a window resize that moves the input moves the open popup with it`, { skip }, async () => {
    const tab = await open('?dateGrid');
    await probe(
      tab,
      (el, dir) => {
        el.dir = dir;
        el.style.cssText = 'position:absolute;left:50%;top:0';
        window.createTimeEditor(el, { label: 'Middle', dateOnly: true, value: { wall: Date.UTC(2026, 2, 16), dateOnly: true }, dateGrid: window.dateGrid, locale: 'en-US' });
      },
      dir,
    );
    const sizes = () =>
      tab.evaluate(() => {
        const p = document.querySelector('#probe .fs-time-picker').getBoundingClientRect();
        return { input: Math.round(document.querySelector('#probe input').getBoundingClientRect().left), popup: [p.width, p.height] };
      });
    await tab.getByRole('button', { name: 'Choose Middle date', exact: true }).click();
    assert.deepEqual(await hang(tab, '#probe [role=dialog]', '#probe input'), [0, 0], 'under the input at first');
    const was = await sizes();
    await tab.setViewportSize({ width: 1000, height: 720 });
    assert.deepEqual(await hang(tab, '#probe [role=dialog]', '#probe input'), [0, 0], 'still under the input');
    const now = await sizes();
    assert.deepEqual({ moved: now.input < was.input, popup: now.popup }, { moved: true, popup: was.popup }, 'the input moved and the popup kept its size');
    await tab.done();
  });
}

/**
 * Whether the open popup sits inside the viewport, whether its content is taller than the viewport (the case under
 * test), and whether what holds focus, the listbox's active option for a listbox, shows inside both.
 */
const fit = (tab) =>
  tab.evaluate(async () => {
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    const popup = document.querySelector('.fs-time-picker:popover-open');
    const el = document.activeElement.getAttribute('role') === 'listbox' ? document.activeElement.querySelector('.fs-active') : document.activeElement;
    const [p, f] = [popup, el].map((e) => {
      const r = e.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom) };
    });
    const height = document.documentElement.clientHeight;
    // A time list scrolls inside its listbox, which the popup shrinks to fit.
    const content = Math.max(popup.scrollHeight, popup.querySelector('[role=listbox]')?.scrollHeight ?? 0);
    return { inside: p.top >= 0 && p.bottom <= height, taller: content > height, focusShown: popup.contains(el) && f.top >= Math.max(p.top, 0) && f.bottom <= Math.min(p.bottom, height) };
  });

test('a date grid popup opened in a tall window and kept open while the window gets low moves inside it and scrolls inside', { skip }, async () => {
  const tab = await open('?dateGrid');
  await tabTo(tab, 'Due');
  await typeSections(tab, ['03', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal((await fit(tab)).inside, true, 'opened inside the tall window');
  await tab.setViewportSize({ width: 1280, height: 200 });
  assert.deepEqual(await fit(tab), { inside: true, taller: true, focusShown: true }, 'after the resize');
  await tab.keyboard.press('ArrowDown');
  assert.deepEqual(await fit(tab), { inside: true, taller: true, focusShown: true }, 'ArrowDown');
  await tab.done();
});

for (const dir of ['ltr', 'rtl']) {
  for (const [kind, search, opener, keys, height = 200] of [
    ['date grid', '?dateGrid', async (tab) => (await tabTo(tab, 'Due'), await typeSections(tab, ['03', '16', '2026']), await tab.keyboard.press('Alt+ArrowDown')), ['ArrowDown', 'Shift+Tab', 'Tab', 'Enter']],
    ['three-month range grid', '?dateGrid&months=3', async (tab) => (await tabTo(tab, 'Plan start'), await typeSections(tab, ['01', '31', '2026']), await tab.keyboard.press('Alt+ArrowDown')), ['Enter', 'ArrowDown', 'Enter']],
    ['time list', '?picker=list', async (tab) => (await tabTo(tab, 'Choose Start time'), await tab.keyboard.press('Enter')), ['ArrowDown', 'End', 'Enter']],
    ['clock', '?picker=clock', async (tab) => (await tabTo(tab, 'Choose Start time'), await tab.keyboard.press('Enter')), ['ArrowUp', 'Tab', 'ArrowDown', 'Enter']],
    ['date grid, a month on with PageDown,', '?dateGrid', async (tab) => (await tabTo(tab, 'Due'), await typeSections(tab, ['03', '16', '2026']), await tab.keyboard.press('Alt+ArrowDown')), ['PageDown', 'PageDown', 'ArrowDown', 'Enter']],
    // Three shortcuts: a lower window makes the list the taller one.
    ['shortcut list', '?shortcuts', async (tab) => (await tabTo(tab, 'Due shortcuts'), await tab.keyboard.press('Enter')), ['ArrowDown', 'End', 'Enter'], 50],
  ]) {
    test(`${dir}: a ${kind} popup taller than the space above and below its input stays in a low viewport, and keys keep focus in view`, { skip }, async () => {
      const tab = await open(`${search}${dir === 'rtl' ? '&dir=rtl' : ''}`);
      await tab.setViewportSize({ width: 1280, height });
      await opener(tab);
      assert.deepEqual(await fit(tab), { inside: true, taller: true, focusShown: true }, 'opened');
      await noSeriousAxe(tab);
      for (const key of keys.slice(0, -1)) {
        await tab.keyboard.press(key);
        assert.deepEqual(await fit(tab), { inside: true, taller: true, focusShown: true }, key);
      }
      await tab.keyboard.press(keys.at(-1));
      assert.equal(await tab.locator('.fs-time-picker:popover-open').count(), 0, `${keys.at(-1)} picks and closes the popup`);
      assert.equal(await tab.evaluate(() => document.activeElement.tagName), 'INPUT', 'focus returns to an input');
      await tab.done();
    });
  }
}

// The in-page date grid (`createInlineDateGrid`) of the Visit section, which the page owns the two date inputs of.
/** The grid's month titles, in order. */
const inlineMonths = (tab) => tab.evaluate(() => [...document.querySelectorAll('#visit-grid h2')].map((h) => h.textContent));
/** Each day cell by its ISO date: what the limits put on it, whether it is picked and whether it is the Tab stop. */
const inlineDays = (tab) =>
  tab.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('#visit-grid td[data-day]')].map((td) => [
        new Date(Number(td.dataset.day) * 86_400_000).toISOString().slice(0, 10),
        { off: td.getAttribute('aria-disabled') === 'true' && td.classList.contains('is-disabled'), picked: td.getAttribute('aria-selected') === 'true', stop: td.tabIndex === 0 },
      ]),
    ),
  );
/** The accessible name of what has focus, or the tag name when nothing in the grid has it. */
const activeName = (tab) => tab.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.tagName);
/** The two date inputs the page keeps the value in. */
const visit = (tab) => tab.evaluate(() => [document.getElementById('inline-start').value, document.getElementById('inline-end').value]);
/** Clicks the day cell of `iso`. `force` presses a day the grid marks `aria-disabled`, which Playwright waits out. */
const clickDay = (tab, iso, force = false) => tab.locator(`#visit-grid td[data-day="${Date.parse(`${iso}T00:00:00Z`) / 86_400_000}"]`).click({ force });

test('the in-page date grid is a group the app names and describes, and no draw of its own takes the focus', { skip }, async () => {
  const tab = await open('?inline&inlineValue=2026-03-10');
  assert.deepEqual(
    await tab.evaluate(() => {
      const el = document.getElementById('visit-grid');
      return {
        role: el.getAttribute('role'),
        modal: el.getAttribute('aria-modal'),
        name: el.getAttribute('aria-label'),
        described: document.getElementById(el.getAttribute('aria-describedby')).textContent,
        autofocus: el.querySelectorAll('[autofocus]').length,
        toggles: document.querySelectorAll('#inline-grid .fs-time-picker-button, #inline-grid [popover]').length,
      };
    }),
    { role: 'group', modal: null, name: 'Visit', described: 'Pick the day of the visit.', autofocus: 0, toggles: 0 },
    'a group in the page, named and described by the app, with no popover and nothing to open it',
  );
  assert.equal(await activeName(tab), 'BODY', 'making the grid leaves the focus where it was');
  const days = await inlineDays(tab);
  assert.deepEqual(
    Object.entries(days).filter(([, day]) => day.stop).map(([iso]) => iso),
    ['2026-03-10'],
    'one Tab stop, the value',
  );
  assert.equal(days['2026-03-10'].picked, true);
  await noSeriousAxe(tab);
  await tab.evaluate(() => window.setInlineLimits({ max: { wall: Date.parse('2026-03-20T00:00:00Z'), dateOnly: true } }));
  assert.equal(await activeName(tab), 'BODY', 'and so does an update');
  assert.equal((await inlineDays(tab))['2026-03-21'].off, true, 'which draws the new limit');
  await tab.done();
});

test('a pick in the page grid keeps the months in view and leaves focus on the day picked, the second of a range', { skip }, async () => {
  const tab = await open('?inline&inlineRange&inlineValue=2026-03-10&inlineEnd=2026-03-12');
  const months = await inlineMonths(tab);
  assert.deepEqual(months, ['March 2026', 'April 2026']);
  await tab.evaluate(() => window.inlineGrid.focus());
  assert.equal(await activeName(tab), 'Tuesday, March 10, 2026', 'focus() goes to the Tab stop, the start');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await visit(tab), ['2026-03-10', '2026-03-12'], 'the first of two picks writes nothing');
  assert.equal(await activeName(tab), 'Wednesday, March 11, 2026');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await visit(tab), ['2026-03-11', '2026-03-18'], 'the second writes both ends, the earlier one first');
  assert.equal(await activeName(tab), 'Wednesday, March 18, 2026', 'focus stays on the end picked second');
  assert.deepEqual(await inlineMonths(tab), months, 'and the months in view stay');
  assert.deepEqual(
    await tab.evaluate(() => window.inlinePicks()),
    ['2026-03-11..2026-03-18', '2026-03-11..2026-03-18'],
    'each end fires change once, both after both ends were written, and the first pick fired none',
  );
  assert.equal(
    await tab.evaluate(() => document.querySelector('#visit-grid [role=status]').textContent),
    'Chose Wednesday, March 11, 2026 to Wednesday, March 18, 2026',
    'the pick is announced in the grid, which stays on screen',
  );

  await clickDay(tab, '2026-04-06');
  await clickDay(tab, '2026-04-02');
  assert.deepEqual(await visit(tab), ['2026-04-02', '2026-04-06'], 'a click picks too, and the earlier day is the start');
  assert.equal(await activeName(tab), 'Thursday, April 2, 2026', 'a pick clicked with focus inside keeps it on the day picked');
  await tab.done();
});

test('the page grid takes a value, min, max, disabled and readOnly in place, without being made again', { skip }, async () => {
  const tab = await open('?inline&inlineValue=2026-03-10');
  const same = () => tab.evaluate(() => document.getElementById('visit-grid') === window.inlineGrid.element);
  await tab.evaluate(() => window.setInlineValue('2026-05-04'));
  assert.deepEqual(await inlineMonths(tab), ['May 2026'], 'a value written from outside brings its month into view');
  assert.equal((await inlineDays(tab))['2026-05-04'].picked, true);
  assert.equal(await same(), true, 'the same element throughout');

  await tab.evaluate(() => window.setInlineLimits({ readOnly: true }));
  assert.deepEqual(
    await tab.evaluate(() => [...document.querySelectorAll('#visit-grid table')].map((t) => t.getAttribute('aria-readonly'))),
    ['true'],
    'read-only marks the month',
  );
  assert.equal((await inlineDays(tab))['2026-05-11'].off, false, 'read-only marks no day');
  await clickDay(tab, '2026-05-11');
  assert.deepEqual(await visit(tab), ['2026-05-04', ''], 'and takes no pick');

  await tab.evaluate(() => window.setInlineLimits({ readOnly: false, disabled: true }));
  assert.deepEqual(
    await tab.evaluate(() => [...document.querySelectorAll('#visit-grid table')].map((t) => t.getAttribute('aria-readonly'))),
    [null],
    'read-only taken back',
  );
  assert.equal(await tab.evaluate(() => document.querySelectorAll('#visit-grid td[data-day]:not([aria-disabled="true"])').length), 0, 'disabled marks every day');
  await clickDay(tab, '2026-05-11', true);
  await tab.evaluate(() => window.inlineGrid.focus());
  await tab.keyboard.press('Enter');
  assert.deepEqual(await visit(tab), ['2026-05-04', ''], 'and takes no pick by click or key');
  assert.equal(await same(), true);
  await tab.done();
});

test('a day outside min or max or one the function refuses is marked, takes no pick, and the keys still move over it', { skip }, async () => {
  const tab = await open('?inline&inlineValue=2026-03-10&inlineMin=2026-03-05&inlineMax=2026-03-25&inlineOff=2026-03-11,2026-03-12');
  const days = await inlineDays(tab);
  assert.deepEqual(
    Object.entries(days).filter(([, day]) => day.off).map(([iso]) => iso),
    ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-11', '2026-03-12', '2026-03-26', '2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'],
    'before min, after max, and the two the function refuses',
  );
  await clickDay(tab, '2026-03-11', true);
  assert.deepEqual(await visit(tab), ['2026-03-10', ''], 'a click on a refused day picks nothing');
  await tab.evaluate(() => window.inlineGrid.focus());
  await tab.keyboard.press('ArrowRight');
  assert.equal(await activeName(tab), 'Wednesday, March 11, 2026', 'the keys move onto it');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press(' ');
  assert.deepEqual(await visit(tab), ['2026-03-10', ''], 'Enter and Space pick nothing there');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await visit(tab), ['2026-03-13', ''], 'and the next free day picks');
  await noSeriousAxe(tab);
  await tab.done();
});

test('the month buttons stop at min and max, and say so', { skip }, async () => {
  const tab = await open('?inline&inlineValue=2026-03-10&inlineMin=2026-03-05&inlineMax=2026-04-20');
  const buttons = () => tab.evaluate(() => [...document.querySelectorAll('#visit-grid .fs-date-grid-months .fs-date-grid-head > button')].map((b) => b.getAttribute('aria-disabled')));
  assert.deepEqual(await buttons(), ['true', null], 'March holds min, so the previous month button is off');
  await tab.locator('#visit-grid button[aria-label="Previous month"]').click({ force: true });
  assert.deepEqual(await inlineMonths(tab), ['March 2026'], 'and it does nothing');
  await tab.locator('#visit-grid button[aria-label="Next month"]').click();
  assert.deepEqual(await inlineMonths(tab), ['April 2026']);
  assert.deepEqual(await buttons(), [null, 'true'], 'April holds max, so the next month button is off');
  await tab.locator('#visit-grid button[aria-label="Next month"]').click({ force: true });
  assert.deepEqual(await inlineMonths(tab), ['April 2026'], 'and it does nothing');
  await tab.done();
});

test('a week pick is refused by the first or last day of the week it would take, which starts on the numbering first day', { skip }, async () => {
  // Sunday rows and ISO weeks: the row holding Sunday 2026-03-08 is numbered for the week of Monday 2026-03-02.
  const tab = await open('?inline&inlineRange&inlineMonths=1&inlineValue=2026-03-08&inlineOff=2026-03-02');
  await tab.evaluate(() => window.inlineGrid.focus());
  assert.equal(await activeName(tab), 'Sunday, March 8, 2026');
  await tab.keyboard.press('Shift+Enter');
  assert.deepEqual(await visit(tab), ['2026-03-08', ''], 'the Monday the week starts on is refused, so the week is');
  await tab.locator('#visit-grid th[aria-label="Week 10"]').click();
  assert.deepEqual(await visit(tab), ['2026-03-08', ''], 'the same week by its number, which names the same seven days');
  await tab.evaluate(() => window.setInlineLimits({ unavailable: (day) => new Date(day.wall).toISOString().slice(0, 10) === '2026-03-09' }));
  await tab.evaluate(() => window.inlineGrid.focus());
  await tab.keyboard.press('Shift+Enter');
  assert.deepEqual(await visit(tab), ['2026-03-02', '2026-03-08'], 'the Monday of the row that Sunday starts is in the week after, so it refuses nothing');
  await tab.done();
});

test('an unbroken range ends before a refused day on either side, and Escape or the second pick frees the days again', { skip }, async () => {
  const tab = await open('?inline&inlineRange&inlineMonths=1&inlineUnbroken&inlineValue=2026-03-10&inlineEnd=2026-03-10&inlineOff=2026-03-08,2026-03-14');
  const off = async () => Object.entries(await inlineDays(tab)).filter(([, day]) => day.off).map(([iso]) => Number(iso.slice(8)));
  assert.deepEqual(await off(), [8, 14], 'before a pick only the refused days');
  await clickDay(tab, '2026-03-11');
  const behind = [1, 2, 3, 4, 5, 6, 7, 8, ...Array.from({ length: 18 }, (_, i) => 14 + i)];
  assert.deepEqual(await off(), behind, 'then every day behind one, on both sides');
  await clickDay(tab, '2026-03-16', true);
  await clickDay(tab, '2026-03-06', true);
  assert.deepEqual(await visit(tab), ['2026-03-10', '2026-03-10'], 'a day behind a refused one ends no range');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await off(), [8, 14], 'Escape frees them');
  await clickDay(tab, '2026-03-11');
  await clickDay(tab, '2026-03-13');
  assert.deepEqual(await visit(tab), ['2026-03-11', '2026-03-13']);
  assert.deepEqual(await off(), [8, 14], 'and so does the second pick');
  await tab.locator('#visit-grid th[aria-label="Week 11"]').click();
  assert.deepEqual(await visit(tab), ['2026-03-11', '2026-03-13'], 'a week over a refused day is not taken');
  await tab.locator('#visit-grid th[aria-label="Week 13"]').click();
  assert.deepEqual(await visit(tab), ['2026-03-23', '2026-03-29']);
  await tab.done();
});

test('an update redraws for what unavailable answers, not for which function it is', { skip }, async () => {
  const tab = await open('?inline&inlineValue=2026-03-10');
  const kept = await tab.evaluate(() => {
    window.inlineGrid.focus();
    const cell = document.activeElement;
    window.booked = new Set(['2026-03-20']);
    const inline = () => (day) => window.booked.has(new Date(day.wall).toISOString().slice(0, 10));
    window.setInlineLimits({ unavailable: inline() });
    const redrawn = document.activeElement;
    window.setInlineLimits({ unavailable: inline() });
    return [cell === redrawn, redrawn === document.activeElement];
  });
  assert.deepEqual(kept, [false, true], 'a new answer redraws, a new function with the same answers does not');
  await tab.evaluate(() => {
    window.booked.add('2026-03-21');
    window.inlineGrid.update();
  });
  const days = await inlineDays(tab);
  assert.deepEqual([days['2026-03-20'].off, days['2026-03-21'].off, days['2026-03-22'].off], [true, true, false], 'the same function with a new answer redraws');
  assert.equal(await activeName(tab), 'Tuesday, March 10, 2026', 'focus stays on its day');
  await tab.done();
});

test('the arrow keys of a page grid follow a direction the page changes while the grid stands', { skip }, async () => {
  const tab = await open('?inline&inlineValue=2026-03-10');
  await tab.evaluate(() => {
    document.documentElement.dir = 'rtl';
    window.inlineGrid.focus();
  });
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await activeName(tab), 'Wednesday, March 11, 2026');
  await tab.done();
});

test('a host redraws the open popup grid when its limits change, and a closed one reads them as it opens', { skip }, async () => {
  const tab = await open('');
  await tab.evaluate(() => {
    const input = Object.assign(document.createElement('input'), { type: 'date', value: '2026-03-10' });
    const box = document.body.insertBefore(document.createElement('div'), document.body.firstChild);
    window.booked = new Set();
    const make = (context) =>
      window.dateGrid({
        ...context,
        id: 'watched',
        range: undefined,
        limits: () => ({ unavailable: (day) => window.booked.has(new Date(day.wall).toISOString().slice(0, 10)) }),
        watchLimits: (changed) => (window.limitsChanged = changed),
      });
    window.watched = window.createTimeEditor(box, { value: { wall: Date.UTC(2026, 2, 10), dateOnly: true }, label: 'Watched', locale: 'en-US', dateGrid: make });
  });
  const off = () => tab.evaluate(() => [...document.querySelectorAll('#watched td.is-disabled')].map((cell) => cell.textContent));
  const book = (iso) =>
    tab.evaluate((iso) => {
      window.booked.add(iso);
      window.limitsChanged();
    }, iso);
  await book('2026-03-12');
  await tab.evaluate(() => document.getElementById('watched').closest('[popover]').showPopover());
  assert.deepEqual(await off(), ['12'], 'read as it opens');
  await tab.keyboard.press('ArrowRight');
  await book('2026-03-20');
  assert.deepEqual(await off(), ['12', '20'], 'and again while it is open');
  assert.equal(await activeName(tab), 'Wednesday, March 11, 2026', 'focus stays on the day the keys are on');
  await tab.done();
});

test('the page grid leaves Escape to the page, and keeps it only to drop a range start already picked', { skip }, async () => {
  const tab = await open('?inline&inlineRange&inlineMonths=1');
  await tab.evaluate(() => {
    window.escapes = 0;
    document.addEventListener('keydown', (e) => e.key === 'Escape' && window.escapes++);
  });
  await tab.evaluate(() => window.inlineGrid.focus());
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => window.escapes), 1, 'with nothing picked the page gets the key');
  await tab.keyboard.press('Enter');
  assert.equal(
    await tab.evaluate(() => document.querySelector('#visit-grid [role=status]').textContent),
    'Start marked. Choose the end date',
    'the first pick marks the start',
  );
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => window.escapes), 1, 'the key that drops the marked start does not reach the page');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('#visit-grid td[aria-selected="true"]').length), 0, 'and the mark is gone');
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => window.escapes), 2, 'with none left to drop the page gets it again');
  assert.deepEqual(await visit(tab), ['', ''], 'and nothing was written');
  await tab.done();
});

test('the page grid leaves out the week number column when it is turned off', { skip }, async () => {
  const tab = await open('?inline&inlineNoWeeks&inlineValue=2026-03-10');
  assert.deepEqual(
    await tab.evaluate(() => [document.querySelectorAll('#visit-grid .fs-cal-week').length, document.querySelectorAll('#visit-grid thead th').length, document.querySelectorAll('#visit-grid tbody tr:first-child > *').length]),
    [0, 7, 7],
    'seven weekday columns and no week number cell',
  );
  await noSeriousAxe(tab);
  await tab.done();
});

/** The days the open popover grid refuses, marked both ways. */
const refusedDays = (tab) =>
  tab.evaluate(() =>
    [...document.activeElement.closest('[role=dialog]').querySelectorAll('td[data-day][aria-disabled="true"].is-disabled')].map((td) =>
      new Date(Number(td.dataset.day) * 86_400_000).toISOString().slice(0, 10),
    ),
  );
/** What the open popover grid's month buttons say about being off. */
const monthButtons = (tab) =>
  tab.evaluate(() => [...document.activeElement.closest('[role=dialog]').querySelectorAll('.fs-date-grid-months .fs-date-grid-head > button')].map((b) => b.getAttribute('aria-disabled')));

test('the popover date grid takes the same limits: refused days, the month buttons, a week pick and read-only', { skip }, async () => {
  const tab = await open('?dateGrid&months=2&gridMin=2026-03-05&gridMax=2026-03-25&gridOff=2026-03-09,2026-03-11');
  await tabTo(tab, 'Due');
  await typeSections(tab, ['03', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(
    await refusedDays(tab),
    ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-09', '2026-03-11', '2026-03-26', '2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'],
    'before min, after max and the two the function refuses',
  );
  assert.deepEqual(await monthButtons(tab), ['true', 'true'], 'March holds both min and max, so neither button moves');
  await tab.locator('[role=dialog]:visible button[aria-label="Next month"]').click({ force: true });
  assert.equal((await gridState(tab, 'Due')).month, 'March 2026', 'and a press on one does nothing');

  await tab.locator('[role=dialog]:visible td[aria-label="Monday, March 16, 2026"]').focus();
  for (let i = 0; i < 5; i++) await tab.keyboard.press('ArrowLeft');
  assert.equal((await gridState(tab, 'Due')).focused, 'Wednesday, March 11, 2026', 'the keys move onto a refused day');
  await tab.keyboard.press('Enter');
  assert.deepEqual([(await gridState(tab, 'Due')).open, await shownValue(tab, 'due')], [true, '2026-03-16'], 'which takes no pick, leaving the typed date, and leaves the grid open');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await shownValue(tab, 'due'), '2026-03-13', 'the next free day picks as it always did');

  await tabTo(tab, 'Plan start');
  await typeSections(tab, ['03', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('Shift+Enter');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-03-16', ''], 'the week of Monday March 9 is refused by its own first day');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Shift+Enter');
  assert.deepEqual([await shownValue(tab, 'Plan start'), await shownValue(tab, 'Plan end')], ['2026-03-16', '2026-03-22'], 'the week after it has both its ends free');

  await tab.evaluate(() => window.setGridLimits({ readOnly: true }));
  await tabTo(tab, 'Choose Due date');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await tab.evaluate(() => [...document.activeElement.closest('[role=dialog]').querySelectorAll('table')].map((t) => t.getAttribute('aria-readonly'))), ['true'], 'read-only marks the month');
  await tab.keyboard.press('Enter');
  assert.deepEqual([(await gridState(tab, 'Due')).open, await shownValue(tab, 'due')], [true, '2026-03-13'], 'and takes no pick');
  await tab.done();
});

/** The name of what has focus, through open shadow roots: `document.activeElement` stops at their host. */
const deepActive = (tab) =>
  tab.evaluate(() => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el.getAttribute('aria-label') ?? el.tagName;
  });

test('a grid in a shadow root keeps focus on the Tab stop over an update and over a dropped range start', { skip }, async () => {
  const tab = await open('?inline&inlineRange&inlineShadow&inlineValue=2026-03-11');
  assert.equal(await tab.evaluate(() => document.getElementById('inline').shadowRoot.querySelectorAll('[role=group]').length), 1, 'the grid is in the shadow root');
  await tab.evaluate(() => window.inlineGrid.focus());
  assert.equal(await deepActive(tab), 'Wednesday, March 11, 2026', 'the grid gives focus to its Tab stop');
  await tab.evaluate(() => window.setInlineLimits({ min: { wall: Date.parse('2026-03-05T00:00:00Z'), dateOnly: true } }));
  assert.equal(await deepActive(tab), 'Wednesday, March 11, 2026', 'an update that redraws the focused day keeps the focus on it');
  await tab.keyboard.press('Enter');
  assert.equal(await deepActive(tab), 'Wednesday, March 11, 2026', 'the first end of the range leaves focus there');
  await tab.keyboard.press('Escape');
  assert.deepEqual(
    [await deepActive(tab), ...(await visit(tab))],
    ['Wednesday, March 11, 2026', '2026-03-11', ''],
    'Escape drops the range start, writes nothing and keeps the focus',
  );
  await tab.done();
});

test('a grid with no value opens on a month its limits allow, and on the value when it has one', { skip }, async () => {
  const past = await open('?inline&inlineMax=2010-12-31');
  const stops = async (tab) => Object.entries(await inlineDays(tab)).filter(([, day]) => day.stop).map(([iso]) => iso);
  assert.deepEqual(await inlineMonths(past), ['December 2010'], 'a max years back and no value opens on the max month, not on a month of refused days');
  assert.deepEqual(await stops(past), ['2010-12-01'], 'with the Tab stop on a day the limits allow');
  await past.done();

  const ahead = await open('?inline&inlineMin=2030-01-05');
  assert.deepEqual(await inlineMonths(ahead), ['January 2030'], 'a min years ahead opens on the min month');
  assert.deepEqual(await stops(ahead), ['2030-01-05'], 'and the Tab stop is min itself, not the 1st it refuses');
  await ahead.done();

  const held = await open('?inline&inlineValue=2026-03-11&inlineMax=2010-12-31');
  assert.deepEqual(await inlineMonths(held), ['March 2026'], 'a value outside the limits still shows its own month');
  await held.done();

  const tab = await open('?dateGrid&gridMax=2010-12-31');
  await tabTo(tab, 'Due');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal((await gridState(tab, 'Due')).month, 'December 2010', 'the popover grid opens on the max month too');
  await tab.done();
});

/** The years the open single-month grid offers, in order. */
test('a picker opened by a mouse click leaves focus where Escape puts it, never on the body', { skip }, async () => {
  const tab = await open('?picker=list&dateGrid');
  // A click, not Alt+ArrowDown: a browser that does not focus a button on a mouse click leaves the popover nothing to
  // hand focus back to. Escape gives the time list back to its button and the date grid back to the input it belongs
  // to, so neither leaves focus on the body.
  for (const [kind, tag, back] of [['listbox', 'BUTTON', 'Choose Standup time'], ['dialog', 'INPUT', 'Due']]) {
    const button = tab.locator(`.fs-time-picker-button[aria-haspopup=${kind}]`).first();
    await button.click();
    assert.equal(await tab.locator('.fs-time-picker:popover-open').count(), 1, `${kind}: the click opens the popup`);
    await tab.keyboard.press('Escape');
    assert.deepEqual(
      await tab.evaluate(() => [document.activeElement.tagName, document.activeElement.getAttribute('aria-label')]),
      [tag, back],
      `${kind}: Escape leaves focus on what owns the popup`,
    );
  }
  await tab.done();
});

const yearList = (tab) => tab.evaluate(() => [...document.querySelector('.fs-time-picker:popover-open select[aria-label=Year]').options].map((o) => o.text));

test('the year list holds fifty years either side, and with limits only the years they allow', { skip }, async () => {
  const far = await open('?dateGrid');
  await tabTo(far, 'Due');
  await typeSections(far, ['03', '16', '2026']);
  await far.keyboard.press('Alt+ArrowDown');
  const all = await yearList(far);
  assert.deepEqual([all.length, all[0], all.at(-1), all.includes('1980')], [101, '1976', '2076', true], 'a year a lifetime back is one step away');
  await far.done();

  const tab = await open('?dateGrid&gridMin=2026-03-05&gridMax=2028-06-30');
  await tabTo(tab, 'Due');
  await typeSections(tab, ['03', '16', '2026']);
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await yearList(tab), ['2026', '2027', '2028'], 'the limits leave three years to show');
  await tab.locator('.fs-time-picker:popover-open select[aria-label=Year]').selectOption({ label: '2028' });
  assert.equal((await gridState(tab, 'Due')).month, 'March 2028', 'and the list still moves the view');
  await tab.done();

  // A value the limits refuse still shows its own month, and the list must name the year the grid shows.
  const past = await open('?dateGrid&gridMin=2026-03-05&gridMax=2028-06-30');
  await tabTo(past, 'Due');
  await typeSections(past, ['05', '10', '2030']);
  await past.keyboard.press('Alt+ArrowDown');
  const picked = await past.evaluate(() => {
    const list = document.querySelector('.fs-time-picker:popover-open select[aria-label=Year]');
    return list.options[list.selectedIndex].text;
  });
  assert.deepEqual([await yearList(past), picked, (await gridState(past, 'Due')).month], [['2026', '2027', '2028', '2030'], '2030', 'May 2030'], 'the shown year is in the list and picked');
  await past.done();
});

/** The days the grid hints a second pick would take, as ISO dates. */
const hinted = (tab) => tab.evaluate(() => [...document.querySelectorAll('#visit-grid td.is-ahead')].map((td) => new Date(Number(td.dataset.day) * 86_400_000).toISOString().slice(0, 10)));

test('while a range waits for its end the days to the pointer or the focus take a hint, with no selection and no new words', { skip }, async () => {
  const tab = await open('?inline&inlineRange&inlineValue=2026-03-11');
  const said = () => tab.$eval('#visit-grid [role=status]', (el) => el.textContent);
  await tab.evaluate(() => window.inlineGrid.focus());
  assert.deepEqual(await hinted(tab), [], 'nothing before a start is marked');
  await tab.keyboard.press('Enter');
  const marked = await said();
  await tab.locator('#visit-grid td[aria-label="Saturday, March 14, 2026"]').hover();
  assert.deepEqual(await hinted(tab), ['2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14'], 'the days from the marked start to the day under the pointer');
  assert.deepEqual(
    await tab.evaluate(() => [...document.querySelectorAll('#visit-grid td[aria-selected=true]')].map((td) => td.getAttribute('aria-label'))),
    ['Wednesday, March 11, 2026'],
    'the hint is no selection: only the marked start is selected',
  );
  assert.deepEqual([await said(), await visit(tab)], [marked, ['2026-03-11', '']], 'and it says nothing new and writes nothing');
  assert.equal(
    await tab.$eval('#visit-grid td[aria-label="Friday, March 13, 2026"] .fs-day', (el) => getComputedStyle(el).outlineStyle),
    'dashed',
    'a dashed edge, which a picked day never has',
  );
  // While the pointer rests on a day it names the hint, so the keyboard takes it back once the pointer leaves.
  await tab.mouse.move(0, 0);
  assert.deepEqual(await hinted(tab), ['2026-03-11'], 'the pointer leaving puts the hint back on the day the keys are on');
  await tab.keyboard.press('ArrowRight');
  assert.deepEqual(await hinted(tab), ['2026-03-11', '2026-03-12'], 'and a key moves it with the focus');
  await tab.keyboard.press('Enter');
  assert.deepEqual([await hinted(tab), await visit(tab)], [[], ['2026-03-11', '2026-03-12']], 'the second pick clears the hint and writes the range');
  await tab.done();
});
