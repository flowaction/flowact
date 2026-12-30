// One time value editor scenario on time-editor.html, which uses
// time-editor-setup.ts. The page must show the editors for the same options
// (zone, floating, calendar, messages, work hours) and save the record and series after the edits, reading each
// editor on Save. On the React, Vue, Angular, and Svelte pages a wrapper must keep its editor while
// its own value comes back, show a value set from outside, and destroy every editor on unmount. A zone, messages, or
// label changed at runtime makes only the editors it reaches again, once each, on every page, with no change call; values typed by
// keyboard into the date sections save the same record. `readOnly` and `recordZone` reach every editor that takes
// them: keys change nothing and the original zone shows. `step` reaches every time and range editor: the arrow keys move
// the minutes by it and an off-step value saves as read. `picker` reaches them too: a time picked from the list or the
// clock by keyboard saves the same record, and so does a shortcut picked by keyboard (`shortcuts`).
// `locale` and `calendarSystem` reach every grid: the same Intl month, year and day text, the same Gregorian record.
// `hourCycle` reaches every picker: the same Intl clock text, AM/PM control on `h12` alone, the same record.
// `weekStart` and `weekNumbering` reach every grid: the same weekday columns and week numbers, the same week picked.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { ARROWS_TAKE_STEP, BACKSPACE_GOES_BACK, sections, typeSections } from './native-sections.mjs';

const skip = browserSkip();
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];
const pageOf = (fw) => (fw === 'vanilla' ? 'time-editor.html' : `time-editor-${fw}.html`);
const EDITORS = '.fs-time-editor, .fs-time-range, .fs-recurrence';

let dist, server, browser, base, axe;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  axe = readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(fw, search = '') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${pageOf(fw)}${search}`);
  await tab.waitForFunction(() => window.record && performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = async () => {
    assert.deepEqual(errors, [], `${fw}: page errors`);
    await context.close();
  };
  return tab;
}

/** Every control and legend of the editors in the form: what a user sees and a screen reader announces. */
const editors = (tab) =>
  tab.evaluate(() => {
    const described = (el) => (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id).textContent).join(' ').trim();
    return [...document.querySelectorAll('form :is(input, select, button:not([type=submit]), legend, label)')].map((el) => ({
      tag: el.tagName,
      type: el.type ?? null,
      name: el.getAttribute('aria-label') ?? el.labels?.[0]?.textContent ?? null,
      text: el.matches('legend, label, button') ? el.textContent : null,
      value: el.value ?? null,
      checked: el.checked ?? null,
      disabled: el.disabled ?? null,
      readOnly: el.readOnly ?? null,
      ariaReadOnly: el.getAttribute('aria-readonly'),
      invalid: el.getAttribute('aria-invalid'),
      described: described(el),
      options: el.tagName === 'SELECT' ? [...el.options].map((o) => o.text) : null,
    }));
  });
const saved = (tab) => tab.evaluate(() => ({ record: window.record(), series: window.series() }));
const field = (tab, name) => tab.locator('form').getByLabel(name, { exact: true });

/** The same edits on every page, by label: one of each editor kind and every recurrence part. */
async function edit(tab) {
  await field(tab, 'Due').fill('2026-07-18');
  await field(tab, 'Start').fill('2026-07-15T10:30');
  await field(tab, 'Meeting').fill('2026-03-03T08:15');
  await field(tab, 'Standup').fill('10:00');
  await field(tab, 'Plan start').fill('2026-03-09');
  await field(tab, 'Plan end').fill('2026-03-14');
  await field(tab, 'Review end').fill('2026-03-03T18:00');
  await field(tab, 'Estimate').fill('1d 4h');
  await field(tab, 'Tracked').fill('2h');
  await field(tab, 'Interval in weeks').fill('2');
  await field(tab, 'Friday').check();
  await field(tab, 'Ends').selectOption('count');
  await field(tab, 'Number of times').fill('6');
  await tab.getByRole('button', { name: 'Remove 2026-10-28 09:30' }).click();
  await field(tab, 'Date to skip').fill('2026-11-16');
  await tab.getByRole('button', { name: 'Skip date' }).click();
}
const save = (tab) => tab.getByRole('button', { name: 'Save', exact: true }).click();

test('the vanilla page shows the same editors for the same options', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?zone=Asia/Kolkata&hoursPerDay=6&calendar=gantt&messages=custom');
    runs[fw] = await editors(tab);
    await tab.done();
  }
  const v = runs.vanilla;
  const by = (name) => v.find((c) => c.name === name);
  assert.match(by('Start').described, /^Zeitzone Asia\/Kolkata, UTC\+05:30/, 'zone and messages');
  assert.equal(by('Meeting').described, 'Gleiche Uhrzeit in jeder Zeitzone', 'floating');
  assert.equal(by('Standup').type, 'time', 'floating time of day');
  assert.equal(by('Estimate').described, '16 Arbeitsstunden, 6 Stunden pro Tag', 'work hours a day');
  assert.ok(v.some((c) => c.name === 'Plan, Beginn'), 'range messages');
  assert.ok(v.some((c) => c.text === 'Montag'), 'recurrence messages');
});

test('the vanilla page saves the same record and series after the same edits', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?calendar=gantt');
    const before = await saved(tab);
    await edit(tab);
    runs[fw] = { edited: await editors(tab) };
    await save(tab);
    runs[fw].saved = await saved(tab);
    runs[fw].before = before;
    await tab.done();
  }
  const v = runs.vanilla;
  const described = (name) => v.edited.find((c) => c.name === name).described;
  assert.deepEqual([described('Due'), described('Plan end'), described('Start')], ['Non-working day', 'Non-working day', 'America/New_York (UTC-04:00)'], 'the Gantt calendar marks a Saturday');
  assert.deepEqual(v.saved.record, {
    ...v.before.record,
    due: '2026-07-18',
    start: '2026-07-15T10:30:00.000-0400',
    meeting: '2026-03-03T08:15',
    standup: 600,
    planStart: '2026-03-09',
    planEnd: '2026-03-14',
    reviewEnd: '2026-03-03T18:00:00.000-0500',
    estimate: 12 * 3600,
    tracked: 2 * 3_600_000,
  }, 'each value in the notation it was read in');
  const lines = v.saved.series.filter((l) => /^(RRULE|EXDATE)/.test(l));
  assert.deepEqual(lines, ['RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=6;BYDAY=MO,WE,FR', 'EXDATE;TZID=Europe/Berlin:20261111T093000,20261116T093000']);
});

const OUTSIDE = {
  times: { due: { wall: Date.UTC(2026, 0, 2), dateOnly: true }, start: { wall: Date.UTC(2026, 0, 2, 9), dateOnly: false }, meeting: null, standup: { wall: 8 * 3_600_000, dateOnly: false } },
  ranges: { plan: { start: { wall: Date.UTC(2026, 0, 5), dateOnly: true }, end: { wall: Date.UTC(2026, 0, 9), dateOnly: true } }, review: { start: null, end: null } },
  durations: { estimate: 30, tracked: null },
  repeat: { rrule: 'FREQ=DAILY', exdate: [] },
};

for (const fw of WRAPPERS) {
  test(`${fw}: an edit keeps its editor and focus, a value set from outside shows, and unmount destroys every editor`, { skip }, async () => {
    const tab = await open(fw);
    assert.equal(await tab.$$eval(EDITORS, (els) => els.length), 13, 'four values, two ranges of two inputs, two lengths, one recurrence');
    for (const name of ['Due', 'Review end', 'Estimate', 'Interval in weeks']) {
      await field(tab, name).evaluate((el) => (window.kept = el));
      const value = { 'Due': '2026-07-15', 'Review end': '2026-03-03T18:00', 'Estimate': '3h', 'Interval in weeks': '3' }[name];
      await field(tab, name).click();
      await field(tab, name).fill(value);
      assert.ok(await tab.evaluate(() => window.kept.isConnected && document.activeElement === window.kept), `${name}: the same input keeps focus after its value comes back`);
    }

    await tab.evaluate((next) => window.demo.set(next), OUTSIDE);
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await tab.evaluate(() => window.kept.isConnected), false, 'a value from outside makes a new editor');
    const shown = Object.fromEntries((await editors(tab)).filter((c) => c.name && c.tag !== 'LABEL').map((c) => [c.name, c.value]));
    assert.deepEqual(
      [shown['Due'], shown['Start'], shown['Meeting'], shown['Standup'], shown['Plan start'], shown['Plan end'], shown['Review start'], shown['Estimate'], shown['Tracked'], shown['Repeat']],
      ['2026-01-02', '2026-01-02T09:00', '', '08:00', '2026-01-05', '2026-01-09', '', '30m', '', 'DAILY'],
    );
    await save(tab);
    const { record, series } = await saved(tab);
    assert.deepEqual(
      [record.due, record.start, record.meeting, record.standup, record.planStart, record.planEnd, record.reviewStart, record.estimate, record.tracked],
      ['2026-01-02', '2026-01-02T09:00:00.000-0500', null, 480, '2026-01-05', '2026-01-09', null, 1800, null],
    );
    assert.ok(series.includes('RRULE:FREQ=DAILY') && !series.some((l) => l.startsWith('EXDATE')), series.join('\n'));

    await tab.addScriptTag({ content: axe });
    const violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((x) => `${x.id}:${x.impact}`));
    assert.deepEqual(violations.filter((x) => /:(serious|critical)$/.test(x)), [], 'axe serious or critical');

    await tab.evaluate(() => window.demo.unmount());
    assert.equal(await tab.$$eval(EDITORS, (els) => els.length), 0, 'no editor left after unmount');
    await tab.done();
  });
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Counts from now on the editors made in the form: their root elements, as a range's inputs come inside its own. */
const countMade = (tab) =>
  tab.evaluate((selector) => {
    window.made = 0;
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1 && n.matches(selector)) window.made++;
    }).observe(document.querySelector('form'), { childList: true, subtree: true });
  }, EDITORS);
/** The editors made since the last call. */
const made = async (tab) => {
  await frames(tab);
  return tab.evaluate(() => {
    const n = window.made;
    window.made = 0;
    return n;
  });
};
const retune = async (tab, change) => {
  await tab.evaluate((c) => window.demo.retune(c), change);
  return made(tab);
};
const RULE = 'FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261118T083000Z';

test('a changed zone, messages, or label makes each editor it reaches once more, with the same value', { skip }, async () => {
  const runs = {};
  for (const fw of ['vanilla', ...WRAPPERS]) {
    const tab = await open(fw);
    const before = await saved(tab);
    const start = await field(tab, 'Start').inputValue();
    await countMade(tab);
    const run = { made: [await retune(tab, { zone: 'Asia/Kolkata' })] };
    run.zone = await editors(tab);
    const shown = run.zone.find((c) => c.name === 'Start');
    assert.deepEqual([shown.value, shown.described], [start, 'Asia/Kolkata (UTC+05:30)'], `${fw}: the same wall clock in the new zone`);

    if (fw !== 'vanilla') {
      await field(tab, 'Interval in weeks').fill('2');
      run.made.push(await retune(tab, { labels: { due: 'Deadline', repeat: 'Series' } }));
      assert.equal(await field(tab, 'Interval in weeks').inputValue(), '2', `${fw}: the remade recurrence editor shows the bound rule`);
      await field(tab, 'Interval in weeks').fill('1');
      run.made.push(await made(tab));
      assert.notEqual(await tab.evaluate(() => window.entered().repeat.rrule), RULE, `${fw}: the remade editor gives the first rule in its own text`);
    } else run.made.push(await retune(tab, { labels: { due: 'Deadline', repeat: 'Series' } }));
    run.made.push(await retune(tab, { messages: true }), await retune(tab, {}));
    run.final = await editors(tab);
    run.changes = await tab.evaluate(() => window.changes());
    await save(tab);
    assert.deepEqual(await saved(tab), before, `${fw}: no value changes with the options, and a rule of the same meaning keeps its RRULE line`);
    assert.ok(before.series.includes(`RRULE:${RULE}`), 'the series rule in a part order other than the editor writes');
    runs[fw] = run;
    await tab.done();
  }
  const v = runs.vanilla;
  assert.ok(['Deadline', 'Series', 'Mittwoch'].every((name) => v.final.some((c) => c.name === name || c.text === name)), 'labels and messages');
  for (const fw of WRAPPERS) {
    assert.deepEqual([runs[fw].zone, runs[fw].final], [v.zone, v.final], `${fw}: the editors vanilla makes with the same options`);
    assert.deepEqual(runs[fw].made, [6, 2, 0, 9, 0], `${fw}: editors made by the zone (values and ranges), two labels, an interval edit, messages, the same options`);
    assert.equal(runs[fw].changes, 2, `${fw}: a change call for each interval edit and none for a remade editor`);
  }
});

/** Focuses the input named `name` at its first section and types the date and time `texts` into its sections. */
async function typeInto(tab, name, ...texts) {
  await field(tab, name).focus();
  await field(tab, name).evaluate((el) => (window.kept = el));
  await typeSections(tab, sections(...texts));
  assert.ok(await tab.evaluate(() => window.kept.isConnected && document.activeElement === window.kept), `${name}: the input keeps focus while typed into`);
}

test('the vanilla page saves the same values typed by keyboard into date sections', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw);
    await typeInto(tab, 'Due', '07152026');
    // `A` sets AM where the browser shows a 12-hour clock and is ignored on a 24-hour one.
    await typeInto(tab, 'Start', '07152026', '1030A');
    await typeInto(tab, 'Plan start', '03092026');
    await typeInto(tab, 'Plan end', '03142026');
    await typeInto(tab, 'Review end', '03032026', '0815A');
    await save(tab);
    runs[fw] = await saved(tab);
    await tab.done();
  }
  const v = runs.vanilla;
  assert.deepEqual(
    [v.record.due, v.record.start, v.record.planStart, v.record.planEnd, v.record.reviewEnd],
    ['2026-07-15', '2026-07-15T10:30:00.000-0400', '2026-03-09', '2026-03-14', '2026-03-03T08:15:00.000-0500'],
  );
});

test('the vanilla page passes readOnly, recordZone and a range floating per end: keys change nothing, no change call, the original zones show', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?readOnly&recordZone=Europe/London&recordEndZone=Asia/Tokyo&floatingStart');
    const before = await saved(tab);
    for (const name of ['Due', 'Start', 'Plan start', 'Review end', 'Estimate']) {
      await field(tab, name).focus();
      await tab.keyboard.type('0715202610');
      // Playwright's WebKit would leave the page on Backspace.
      if (!BACKSPACE_GOES_BACK) await tab.keyboard.press('Backspace');
    }
    for (const name of ['Repeat', 'Interval in weeks', 'Friday', 'Ends', 'Last date']) {
      await field(tab, name).focus();
      for (const key of ['ArrowDown', 'Space', '2', 'n']) await tab.keyboard.press(key);
    }
    runs[fw] = await editors(tab);
    await save(tab);
    assert.deepEqual(await saved(tab), before, `${fw}: Save writes nothing`);
    assert.equal(await tab.evaluate(() => window.changes()), 0, `${fw}: no change call`);
    await tab.done();
  }
  const v = runs.vanilla;
  const by = (name) => v.find((c) => c.name === name);
  assert.deepEqual(
    v.filter((c) => c.readOnly).map((c) => c.name),
    ['Due', 'Start', 'Meeting', 'Standup', 'Plan start', 'Plan end', 'Review start', 'Review end', 'Estimate', 'Tracked', 'Interval in weeks', 'Number of times', 'Last date'],
    'every time, range and duration input, and the recurrence number and date inputs',
  );
  assert.deepEqual(
    v.filter((c) => c.tag === 'SELECT' || c.type === 'checkbox').filter((c) => c.ariaReadOnly !== 'true'),
    [],
    'every recurrence select and checkbox is aria-readonly',
  );
  assert.deepEqual(
    v.filter((c) => c.tag === 'BUTTON' || c.name === 'Date to skip').map((c) => c.name),
    [],
    'no picker, shortcut or exception button, and no exception date input',
  );
  assert.equal(by('Start').described, 'America/New_York (UTC-05:00) Saved in Europe/London (UTC+00:00)');
  assert.equal(by('Review start').described, 'Same time in every time zone', 'a floating range start beside a zoned end');
  assert.equal(by('Review end').described, 'America/New_York (UTC-05:00) Saved in Asia/Tokyo (UTC+09:00)', 'a range end in its own zone');
  assert.equal(by('Meeting').described, 'Same time in every time zone', 'a floating value has no original zone');
});

test('the vanilla page passes step: the arrow keys move the minutes by it in Chrome and by one in Firefox and WebKit, an off-step value saves as read', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?step=1200');
    for (const name of ['Start', 'Meeting', 'Review end']) {
      await field(tab, name).focus();
      for (let i = 0; i < 4; i++) await tab.keyboard.press('Tab');
      await tab.keyboard.press('ArrowUp');
    }
    assert.equal(await field(tab, 'Standup').inputValue(), '09:30', `${fw}: the off-step value shows as read`);
    await save(tab);
    runs[fw] = await saved(tab);
    await tab.done();
  }
  const { record } = runs.vanilla;
  // Firefox and WebKit move the minutes by one, whatever the step.
  const up = ARROWS_TAKE_STEP ? '20' : '01';
  assert.deepEqual(
    [record.start, record.meeting, record.reviewEnd, record.standup],
    [`2026-03-01T19:${up}:00.000-0500`, `2026-03-02T09:${up}`, `2026-03-02T03:${up}:00.000-0500`, 570],
  );
});

test('the vanilla page passes picker: a time picked by keyboard from the list or the clock saves the same record', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const list = await open(fw, '?picker=list&step=1200');
    // A range's one toggle opens the pickers of the end focused last.
    const choose = async (tab, name) => {
      if (name.endsWith(' end')) await tab.locator(`input[aria-label="${name}"]`).focus();
      return tab.getByRole('button', { name: `Choose ${name} time`, exact: true });
    };
    await (await choose(list, 'Start')).focus();
    await list.keyboard.press('Enter');
    await list.keyboard.type('104');
    await list.keyboard.press('Enter');
    await (await choose(list, 'Review end')).focus();
    await list.keyboard.press('Enter');
    await list.keyboard.press('PageDown');
    await list.keyboard.press('Enter');
    await save(list);
    const clock = await open(fw, '?picker=clock&step=900');
    await (await choose(clock, 'Standup')).focus();
    await clock.keyboard.press('Enter');
    await clock.keyboard.press('ArrowUp');
    await clock.keyboard.press('Tab');
    await clock.keyboard.press('ArrowDown');
    await clock.keyboard.press('Enter');
    await save(clock);
    runs[fw] = [await saved(list), await saved(clock)];
    await list.done();
    await clock.done();
  }
  const [list, clock] = runs.vanilla;
  assert.deepEqual([list.record.start, list.record.reviewEnd], ['2026-03-01T10:40:00.000-0500', '2026-03-02T04:00:00.000-0500']);
  assert.equal(clock.record.standup, 615, '09:30, an hour up, a 15-minute step down: 10:15');
});

test('the vanilla page passes hourCycle: the clock writes h12 and h23 times as Intl does and AM/PM saves the same record', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const clockOf = async (cycle) => {
      const tab = await open(fw, `?picker=clock&hourCycle=${cycle}`);
      await tab.getByRole('button', { name: 'Choose Start time', exact: true }).focus();
      await tab.keyboard.press('Enter');
      const intl = await tab.evaluate((hourCycle) => new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hourCycle }).format(19 * 3_600_000), cycle);
      const shown = await tab.evaluate(() => ({ hour: document.activeElement.getAttribute('aria-valuetext'), periods: document.activeElement.closest('.fs-time-clock').querySelectorAll('[role=spinbutton]').length }));
      return { tab, intl, shown };
    };
    const h23 = await clockOf('h23');
    assert.deepEqual(h23.shown, { hour: h23.intl, periods: 0 }, `${fw}: h23`);
    await h23.tab.done();
    const { tab, intl, shown } = await clockOf('h12');
    assert.deepEqual(shown, { hour: intl, periods: 1 }, `${fw}: h12`);
    await tab.keyboard.press('Tab');
    await tab.keyboard.press('Tab');
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    await save(tab);
    runs[fw] = await saved(tab);
    await tab.done();
  }
  assert.equal(runs.vanilla.record.start, '2026-03-01T07:00:00.000-0500', '07:00 PM switched to AM');
});

test('the vanilla page passes shortcuts: shortcuts picked by keyboard save the same record', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?shortcuts');
    await tab.clock.setFixedTime(new Date('2026-03-04T20:30:00Z'));
    const pick = async (name, ...keys) => {
      await tab.getByRole('button', { name: `${name} shortcuts`, exact: true }).focus();
      await tab.keyboard.press('Enter');
      for (const key of keys) await tab.keyboard.press(key);
      await tab.keyboard.press('Enter');
    };
    await pick('Due', 'Home');
    await pick('Meeting', 'ArrowDown');
    await pick('Standup', 'End');
    await pick('Review');
    await save(tab);
    runs[fw] = { ...(await saved(tab)), changes: await tab.evaluate(() => window.changes()) };
    await tab.done();
  }
  const { record } = runs.vanilla;
  assert.deepEqual(
    [record.due, record.meeting, record.standup, record.reviewStart, record.reviewEnd],
    ['2026-03-04', '2026-03-09T09:00', null, '2026-03-02T00:00:00.000-0500', '2026-03-09T00:00:00.000-0400'],
  );
});

test('the vanilla page passes dateGrid: dates picked in the grid by keyboard save the same record', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?dateGrid');
    await tab.clock.setFixedTime(new Date('2026-03-04T20:30:00Z'));
    const pick = async (name, ...keys) => {
      // A range's one toggle opens the grid of the end focused last.
      if (name.endsWith(' end')) await tab.locator(`input[aria-label="${name}"]`).focus();
      await tab.getByRole('button', { name: `Choose ${name} date`, exact: true }).focus();
      await tab.keyboard.press('Enter');
      for (const key of keys) await tab.keyboard.press(key);
      await tab.keyboard.press('Enter');
    };
    // The group's live regions, one per grid: only the picking grid's speaks.
    const announced = (name) => tab.evaluate((name) => [...document.querySelector(`button[aria-label="Choose ${name} date"]`).parentElement.querySelectorAll('[role=status]')].map((el) => el.textContent).join(''), name);
    await pick('Due', 'ArrowDown');
    const due = await announced('Due');
    await pick('Meeting', 'PageDown');
    await pick('Plan end', 'End');
    const planEnd = await announced('Plan end');
    await save(tab);
    runs[fw] = { ...(await saved(tab)), changes: await tab.evaluate(() => window.changes()), announced: [due, planEnd] };
    await tab.done();
  }
  const { record } = runs.vanilla;
  assert.deepEqual([record.due, record.meeting, record.planEnd], ['2026-03-11', '2026-04-02T09:00', '2026-03-08']);
  assert.deepEqual(runs.vanilla.announced, ['Chose Wednesday, March 11, 2026', 'Chose Sunday, March 8, 2026'], 'the pick is announced after the value change re-renders the page');
});

test('the vanilla page passes locale and calendarSystem: the grid shows the same Intl text and a pick saves the same Gregorian ISO', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?dateGrid&locale=fa-IR');
    await tab.clock.setFixedTime(new Date('2026-03-04T20:30:00Z'));
    const shown = [];
    const read = () =>
      tab.evaluate(() => {
        const DAY = 86_400_000;
        const f = (o) => new Intl.DateTimeFormat('fa-IR', { ...o, timeZone: 'UTC' });
        const dialog = document.activeElement.closest('[role=dialog]');
        const focus = Number(document.activeElement.dataset.day) * DAY;
        const days = [...dialog.querySelectorAll('td[data-day]')];
        const [month, year] = dialog.querySelectorAll('.fs-date-grid > .fs-date-grid-head button');
        return {
          text: [dialog.querySelector('h2').textContent, month.textContent, year.textContent, days.map((td) => td.textContent)],
          intl: [f({ year: 'numeric', month: 'long' }).format(focus), `Choose all of ${f({ year: 'numeric', month: 'long' }).format(focus)}`, `Choose all of ${f({ year: 'numeric' }).format(focus)}`, days.map((td) => f({ day: 'numeric' }).formatToParts(Number(td.dataset.day) * DAY).find((p) => p.type === 'day').value)],
        };
      });
    for (const [name, key] of [['Due', 'PageDown'], ['Plan start', 'ArrowDown']]) {
      await tab.getByRole('button', { name: `Choose ${name} date`, exact: true }).focus();
      await tab.keyboard.press('Enter');
      shown.push(await read());
      await tab.keyboard.press(key);
      shown.push(await read());
      await tab.keyboard.press('Enter');
    }
    await save(tab);
    runs[fw] = { shown, ...(await saved(tab)) };
    await tab.done();
  }
  for (const { text, intl } of runs.vanilla.shown) assert.deepEqual(text, intl, 'title, month and year picks and day numbers are Intl fa-IR');
  assert.equal(runs.vanilla.shown[0].text[0], new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', calendar: 'persian', timeZone: 'UTC' }).format(Date.UTC(2026, 2, 4)), 'a Persian month');
  const { record } = runs.vanilla;
  assert.deepEqual([record.due, record.planStart], ['2026-04-02', '2026-03-11']);
});

test('the vanilla page passes decorate: each grid calls it with the days it shows and marks the same days', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?dateGrid&months=2&decorate');
    await tab.clock.setFixedTime(new Date('2026-03-04T20:30:00Z'));
    for (const name of ['Choose Due date', 'Choose Plan dates']) {
      await tab.getByRole('button', { name, exact: true }).focus();
      await tab.keyboard.press('Enter');
      await tab.keyboard.press('Escape');
    }
    runs[fw] = await tab.evaluate(() => ({
      calls: window.decorateCalls.length,
      marked: [...document.querySelectorAll('td.has-events')].map((td) => td.getAttribute('aria-label')),
    }));
    await tab.done();
  }
  assert.deepEqual(runs.vanilla, { calls: 31 + 31 + 30, marked: ['Tuesday, March 10, 2026', 'Tuesday, March 10, 2026', 'Friday, April 10, 2026'] });
});

test('the vanilla page passes months: a range picked across a month in one grid saves the same inclusive range as one change', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?dateGrid&months=2');
    await tab.clock.setFixedTime(new Date('2026-03-04T20:30:00Z'));
    await tab.getByRole('button', { name: 'Choose Plan dates', exact: true }).focus();
    await tab.keyboard.press('Enter');
    for (const key of ['End', 'Enter', 'PageDown', 'Enter']) await tab.keyboard.press(key);
    await save(tab);
    runs[fw] = { ...(await saved(tab)), changes: await tab.evaluate(() => window.changes()) };
    await tab.done();
  }
  const { record } = runs.vanilla;
  assert.deepEqual([record.planStart, record.planEnd], ['2026-03-08', '2026-04-08']);
});

test('the vanilla page passes weekStart and weekNumbering: the same Monday rows and week numbers, and a week pick saves the same record', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?dateGrid&months=2&weekStart=1&weekNumbering=1,1');
    await tab.clock.setFixedTime(new Date('2026-12-04T20:30:00Z'));
    await tab.getByRole('button', { name: 'Choose Plan dates', exact: true }).focus();
    await tab.keyboard.press('Enter');
    const rows = await tab.evaluate(() =>
      [...document.activeElement.closest('[role=dialog]').querySelectorAll('[role=grid]')].map((g) => [g.querySelector('thead th[aria-label]').getAttribute('aria-label'), ...[...g.querySelectorAll('tbody th')].map((th) => th.getAttribute('aria-label'))]),
    );
    for (let i = 0; i < 4; i++) await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Shift+Enter');
    await save(tab);
    runs[fw] = { rows, ...(await saved(tab)) };
    await tab.done();
  }
  assert.deepEqual(
    runs.vanilla.rows,
    [
      ['Monday', 'Week 49', 'Week 50', 'Week 51', 'Week 52', 'Week 1'],
      ['Monday', 'Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5'],
    ],
    'Monday weeks numbered from the week of January 1',
  );
  const { record } = runs.vanilla;
  assert.deepEqual([record.planStart, record.planEnd], ['2026-12-28', '2027-01-03'], 'the week holding 2027-01-01, four rows below December 4');
});

test('the vanilla page in a right-to-left host: every editor takes the direction, ArrowLeft picks the next day, and the grid hangs from the input right edge', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw, '?dir=rtl&dateGrid&months=2');
    await tab.clock.setFixedTime(new Date('2026-03-04T20:30:00Z'));
    const directions = await tab.$$eval(EDITORS, (els) => [...new Set(els.map((el) => getComputedStyle(el).direction))]);
    await tab.getByRole('button', { name: 'Choose Due date', exact: true }).focus();
    await tab.keyboard.press('Enter');
    const hang = await tab.evaluate(async () => {
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      // The popover hangs 4px under the input group.
      const input = document.querySelector('button[aria-label="Choose Due date"]').closest('.fs-field').getBoundingClientRect();
      const popup = document.activeElement.closest('.fs-time-picker').getBoundingClientRect();
      return [Math.round(popup.right - input.right) + 0, Math.round(popup.top - input.bottom - 4) + 0];
    });
    await tab.keyboard.press('ArrowLeft');
    await tab.keyboard.press('Enter');
    await tab.getByRole('button', { name: 'Choose Plan dates', exact: true }).focus();
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('Enter');
    for (let i = 0; i < 3; i++) await tab.keyboard.press('ArrowLeft');
    await tab.keyboard.press('Enter');
    await tab.addScriptTag({ content: axe });
    const axeOk = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((v) => /serious|critical/.test(v.impact)).map((v) => v.id));
    await save(tab);
    runs[fw] = { directions, hang, axe: axeOk, ...(await saved(tab)) };
    await tab.done();
  }
  const { record } = runs.vanilla;
  assert.deepEqual([runs.vanilla.directions, runs.vanilla.hang, runs.vanilla.axe], [['rtl'], [0, 0], []]);
  assert.deepEqual([record.due, record.planStart, record.planEnd], ['2026-03-05', '2026-03-04', '2026-03-07'], 'ArrowLeft is a day later');
});
