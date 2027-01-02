// The editor's own date and time sections (`segmentedInput`) on time-editor.html and work-calendar.html with
// `?segments`. Without the option the pages are the browser's own inputs, unchanged. With it, the order, separators,
// digits and clock of every section are the page's `locale`, `hourCycle` and `calendarSystem`, as Intl writes them, in
// every browser; the native input stays behind them as the value store, hidden and out of the Tab order, and what it
// holds, what `read()` gives and what is on screen agree after each key, paste, pick and write from outside. A value
// typed only in part is kept and blocks the save with `messages.incomplete`, never written and never dropped without
// a word. Calendars Intl writes with words or restarted years keep the browser's input.
// Builds the demo first. Runs in Chrome (CHROME_PATH or the macOS default), or FLOWACT_BROWSER=firefox or webkit.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { bundle } from './bundle-gzip.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const BROWSER = browserName();
/** Chrome runs every repeat; the other two run the representative cases (the suite's browser rule). */
const chromeOnly = BROWSER === 'chromium' ? false : `${BROWSER}: Chrome runs this repeat`;
const nodeOnly = BROWSER === 'chromium' ? false : 'node only: runs in the Chrome pass';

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

async function open(search = '?segments', page = 'time-editor.html') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}${search}`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'page errors');
    await context.close();
  };
  return tab;
}

const group = (name) => `.fs-segments[aria-label="${name}"]`;
/** The value store of field `key`, or of the range end named `key` (`Review start`): the first input of its editor. */
const store = (key) => (key.includes(' ') ? `input[aria-label="${key}"]` : `#${key} input`);
/** The sections of the group named `name`, with their ARIA value. */
const sectionsOf = (tab, name) =>
  tab.$$eval(`${group(name)} > input`, (els) =>
    els.map((el) => ({ name: el.getAttribute('aria-label'), value: el.value, now: el.getAttribute('aria-valuenow'), text: el.getAttribute('aria-valuetext'), min: el.getAttribute('aria-valuemin'), max: el.getAttribute('aria-valuemax') })),
  );
/** What the group named `name` reads on screen: its section values, or their placeholders, with the separators between. */
const shown = (tab, name) => tab.$eval(group(name), (el) => [...el.childNodes].map((n) => (n.tagName === 'INPUT' ? n.value || n.placeholder : n.textContent)).join(''));
/** What the store holds, whether it is marked partly entered, and what the editor reads. */
const state = async (tab, key, name = key) => ({
  value: await tab.$eval(store(key), (el) => el.value),
  partial: await tab.$eval(store(key), (el) => el.hasAttribute('data-partial')),
  read: await tab.evaluate((k) => JSON.stringify((window.editors[k] ?? window.ranges[k]).read()), key.includes(' ') ? key.split(' ')[0].toLowerCase() : key),
  shown: await shown(tab, name),
});
/** Focuses section `n` of the group named `name`. */
const focusSection = (tab, name, n = 0) => tab.locator(`${group(name)} > input`).nth(n).focus();
/** The accessible description of the group named `name`: the texts its aria-describedby points at. */
const describedBy = (tab, name) =>
  tab.$eval(group(name), (el) => (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => el.getRootNode().getElementById(id)?.textContent ?? '').join(' ').trim());
/** Counts the `input` and `change` events the store of `key` fires from now on. */
const counting = (tab, key) =>
  tab.$eval(store(key), (el) => {
    window.fsCounts = { input: 0, change: 0 };
    el.addEventListener('input', () => window.fsCounts.input++);
    el.addEventListener('change', () => window.fsCounts.change++);
  });
const counts = (tab) => tab.evaluate(() => window.fsCounts);
/** Dispatches a paste of `text` on the group named `name`, without touching the machine's own clipboard. */
const paste = (tab, name, text) =>
  tab.$eval(
    group(name),
    (el, t) => {
      const data = new DataTransfer();
      data.setData('text/plain', t);
      // Firefox drops the data handed to `new ClipboardEvent`, so this is a plain event that carries it.
      el.dispatchEvent(Object.defineProperty(new Event('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: data }));
    },
    text,
  );
async function noSeriousAxe(tab) {
  await tab.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  await tab.addScriptTag({ content: axe });
  const violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => `${v.id}:${v.impact}`));
  assert.deepEqual(violations.filter((v) => /:(serious|critical)$/.test(v)), [], 'axe serious or critical');
}

test('without the option the editors are the browser\'s own inputs, as they were', { skip }, async () => {
  const tab = await open('');
  assert.equal(await tab.locator('.fs-segments').count(), 0, 'no sections');
  assert.equal(await tab.locator('.fs-segments-value').count(), 0, 'no hidden value store');
  assert.deepEqual(
    await tab.$eval('#start input', (el) => ({ type: el.type, tab: el.tabIndex, hidden: el.getAttribute('aria-hidden'), value: el.value, partial: el.hasAttribute('data-partial') })),
    { type: 'datetime-local', tab: 0, hidden: null, value: '2026-03-01T19:00', partial: false },
    'the native input keeps its place in the Tab order',
  );
  await tab.done();
});

test('the sections read as Intl writes the value in the page locale, not as the browser writes it', { skip }, async () => {
  for (const locale of ['en-GB', 'ja-JP', 'de-DE']) {
    const tab = await open(`?segments&locale=${locale}`);
    const want = await tab.evaluate(
      (l) => ({
        date: new Intl.DateTimeFormat(l, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' }).format(Date.UTC(2026, 10, 5)),
        timed: new Intl.DateTimeFormat(l, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(Date.UTC(2026, 2, 1, 19, 0)),
      }),
      locale,
    );
    assert.equal(await shown(tab, 'Start'), want.timed, `${locale}: the timed value`);
    await focusSection(tab, 'Due');
    // The digits of 2026-11-05 in the order this locale shows them.
    for (const part of want.date.match(/\p{Nd}+/gu)) await tab.keyboard.type(part);
    assert.deepEqual(await state(tab, 'due', 'Due'), { value: '2026-11-05', partial: false, read: '{"wall":1793836800000,"dateOnly":true}', shown: want.date }, `${locale}: typed in its own order`);
    await tab.done();
  }
});

test('Persian digits and the Persian calendar read and take the same date', { skip: skip || chromeOnly }, async () => {
  const tab = await open('?segments&locale=fa-IR');
  await focusSection(tab, 'Due');
  // 1405-08-14 in the Persian calendar is 2026-11-05.
  await tab.keyboard.type('14050814');
  const want = await tab.evaluate(() => new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' }).format(Date.UTC(2026, 10, 5)));
  assert.deepEqual(await state(tab, 'due', 'Due'), { value: '2026-11-05', partial: false, read: '{"wall":1793836800000,"dateOnly":true}', shown: want });
  assert.match(want, /[\u06f0-\u06f9]/u, 'Persian digits');
  await tab.done();
});

test('a value typed only in part is kept, reads as undefined and stops the save', { skip }, async () => {
  const tab = await open('?segments');
  await counting(tab, 'due');
  await focusSection(tab, 'Due');
  await tab.keyboard.type('11');
  assert.deepEqual(await state(tab, 'due', 'Due'), { value: '', partial: true, read: undefined, shown: '11/da/yr' }, 'the month is kept, no value');
  assert.deepEqual(await counts(tab), { input: 1, change: 1 }, 'the partly entered value is reported as empty, once');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'day, Due', 'two digits move on to the day');

  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => window.saves()), 0, 'Enter does not submit a form holding a partly entered value');
  await tab.keyboard.press('Escape');
  assert.equal(await shown(tab, 'Due'), '11/da/yr', 'Escape leaves what was typed');

  // Out of the group: the three sections, then the clear button and the picker toggle are not sections.
  await tab.locator('#start input').first().evaluate((el) => el.focus());
  assert.equal(await describedBy(tab, 'Due'), 'Enter a complete value');
  assert.deepEqual(await tab.$$eval(`${group('Due')} > input`, (els) => els.map((el) => el.getAttribute('aria-invalid'))), ['true', 'true', 'true'], 'every section is marked');
  assert.equal(await state(tab, 'due', 'Due').then((s) => s.shown), '11/da/yr');
  await tab.done();
});

test('a day the month does not have is partly entered, not quietly moved', { skip }, async () => {
  const tab = await open('?segments');
  for (const [digits, value, partial] of [
    ['02312026', '', true],
    ['02292024', '2024-02-29', false],
    ['02292026', '', true],
    ['02282026', '2026-02-28', false],
  ]) {
    await focusSection(tab, 'Due');
    await tab.keyboard.type(digits);
    assert.deepEqual([await tab.$eval(store('due'), (el) => el.value), await tab.$eval(store('due'), (el) => el.hasAttribute('data-partial'))], [value, partial], digits);
  }
  // Two digits of a year leave its century open, so the year is asked for and not saved as 26.
  await focusSection(tab, 'Due');
  await tab.keyboard.type('020826');
  await tab.locator('#start input').first().evaluate((el) => el.focus());
  assert.deepEqual(await state(tab, 'due', 'Due'), { value: '', partial: true, read: undefined, shown: '02/08/yr' });
  await tab.done();
});

test('an ISO date typed where the month comes first is that date', { skip }, async () => {
  const tab = await open('?segments');
  await counting(tab, 'due');
  await focusSection(tab, 'Due');
  await tab.keyboard.type('2027-02-1');
  assert.deepEqual([await tab.$eval(store('due'), (el) => el.value), await tab.$eval(store('due'), (el) => el.hasAttribute('data-partial'))], ['', true], 'no value while it is typed');
  await tab.keyboard.type('5');
  assert.equal(await shown(tab, 'Due'), '02/15/2027');
  assert.equal(await tab.$eval(store('due'), (el) => el.value), '2027-02-15');
  await focusSection(tab, 'Start');
  await tab.keyboard.type('2027-02-16T14:05');
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '2027-02-16T14:05', 'on a 12 hour clock too');
  await focusSection(tab, 'Start', 1);
  await focusSection(tab, 'Start');
  await tab.keyboard.press('Home');
  await tab.keyboard.type('2027-02-17');
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '2027-02-17T14:05', 'a date alone keeps the time');
  await focusSection(tab, 'Due');
  await tab.keyboard.press('Home');
  await tab.keyboard.type('2027-02-31');
  await tab.keyboard.press('Enter');
  assert.deepEqual([await tab.$eval(store('due'), (el) => el.value), await tab.$eval(store('due'), (el) => el.hasAttribute('data-partial'))], ['', true], 'no such day, no value');
  await tab.done();
});

test('the arrows step one, the minutes step by the step option, and an off-step value still submits', { skip }, async () => {
  const tab = await open('?segments&step=900');
  const minute = () => tab.$$eval(`${group('Start')} > input`, (els) => els.map((el) => el.value).join(' '));
  await focusSection(tab, 'Start', 4);
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'minute, Start');
  await tab.keyboard.type('07');
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '2026-03-01T19:07');
  // Two digits fill the section and move on, as the browser's own do; the arrow steps the minute it came from.
  await tab.keyboard.press('Shift+Tab');
  await tab.keyboard.press('ArrowUp');
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '2026-03-01T19:15', 'the first arrow moves onto the step');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '2026-03-01T19:00');
  await tab.keyboard.type('07');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => window.saves()), 1, 'a value off the step submits');
  assert.equal(await tab.evaluate(() => window.record().start), '2026-03-01T19:07:00.000-0500');
  assert.match(await minute(), /19 07$|07 07 PM$/, 'the sections keep what was saved');

  // The hour steps by one and turns inside its own section.
  await focusSection(tab, 'Start', 3);
  await tab.keyboard.press('ArrowUp');
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '2026-03-01T20:07');
  await tab.done();
});

test('a 12-hour clock takes midnight and noon, and so does a 24-hour one', { skip }, async () => {
  for (const [cycle, midnight, noon] of [
    ['h12', '1230a', '1230p'],
    ['h23', '0030', '1230'],
  ]) {
    const tab = await open(`?segments&hourCycle=${cycle}`);
    await focusSection(tab, 'Standup');
    await tab.keyboard.type(midnight);
    assert.equal(await tab.$eval(store('standup'), (el) => el.value), '00:30', `${cycle}: midnight`);
    await focusSection(tab, 'Standup');
    await tab.keyboard.type(noon);
    assert.equal(await tab.$eval(store('standup'), (el) => el.value), '12:30', `${cycle}: noon`);
    await tab.done();
  }
});

test('a time a clock change skips or repeats keeps its note', { skip: skip || chromeOnly }, async () => {
  const tab = await open('?segments');
  await focusSection(tab, 'Start');
  // 2026-03-08 02:30 does not happen in America/New_York; 2026-11-01 01:30 happens twice.
  await tab.keyboard.type('030820260230a');
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '2026-03-08T02:30');
  const note = () => tab.$eval('#start .fs-time-editor-note', (el) => el.textContent);
  assert.equal(await note(), 'Skipped by a clock change, taken as 03:30');
  await focusSection(tab, 'Start');
  await tab.keyboard.type('110120260130a');
  assert.equal(await note(), '', 'a time that happens twice saves as the first and needs no note');
  assert.equal(await tab.$eval('#start .fs-time-editor-zone', (el) => el.textContent), 'America/New_York (UTC-04:00)', 'the offset of the first of the two');
  await tab.done();
});

test('a range end before its start is marked and reads as nothing to write', { skip }, async () => {
  const tab = await open('?segments');
  await focusSection(tab, 'Review end');
  await tab.keyboard.type('022820260900');
  await focusSection(tab, 'Review start');
  assert.deepEqual(await tab.$$eval('#review .fs-time-editor-note', (els) => els.map((el) => el.textContent)), ['', 'End is before the start'], 'the end carries the mark');
  assert.equal(await tab.evaluate(() => window.ranges.review.read()), undefined, 'neither end is written');
  await focusSection(tab, 'Review end');
  await tab.keyboard.type('030320260900');
  await focusSection(tab, 'Review start');
  assert.equal(await tab.evaluate(() => JSON.stringify(window.ranges.review.read())), '{"start":{"wall":1772391600000,"dateOnly":false},"end":{"wall":1772528400000,"dateOnly":false}}');
  await tab.done();
});

test('the grid, a shortcut, the clear button and a write from outside all show in the sections', { skip }, async () => {
  const tab = await open('?segments&dateGrid&shortcuts');
  await counting(tab, 'due');
  await focusSection(tab, 'Due');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal(await tab.evaluate(() => document.activeElement.closest('[role=dialog]')?.getAttribute('aria-label')), 'Choose Due date', 'Alt+ArrowDown opens the grid from a section');
  assert.deepEqual(await counts(tab), { input: 0, change: 0 }, 'opening the grid writes nothing');
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'month, Due', 'Escape comes back to the section');
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('Enter');
  const picked = await tab.$eval(store('due'), (el) => el.value);
  assert.match(picked, /^\d{4}-\d\d-\d\d$/);
  assert.equal(await shown(tab, 'Due'), `${picked.slice(5, 7)}/${picked.slice(8)}/${picked.slice(0, 4)}`, 'the picked day shows in the sections');
  assert.deepEqual(await counts(tab), { input: 1, change: 1 }, 'one pick, one change');

  await tab.locator('#due .fs-time-clear').click();
  assert.deepEqual(await state(tab, 'due', 'Due'), { value: '', partial: false, read: 'null', shown: 'mo/da/yr' }, 'the clear button empties the sections');

  // A write into the store from outside, as the browser's own picker makes one.
  await tab.$eval(store('due'), (el) => {
    el.valueAsNumber = Date.UTC(2026, 6, 15);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  assert.equal(await shown(tab, 'Due'), '07/15/2026');
  await tab.done();
});

test('paste takes ISO text and the locale text, and leaves the value alone otherwise', { skip }, async () => {
  const tab = await open('?segments');
  await focusSection(tab, 'Due');
  await paste(tab, 'Due', '2026-11-05');
  assert.deepEqual(await state(tab, 'due', 'Due'), { value: '2026-11-05', partial: false, read: '{"wall":1793836800000,"dateOnly":true}', shown: '11/05/2026' }, 'ISO');
  await paste(tab, 'Due', '12/25/2026');
  assert.equal(await tab.$eval(store('due'), (el) => el.value), '2026-12-25', 'the page locale order');
  await paste(tab, 'Due', '31/02/2026');
  assert.equal(await tab.$eval(store('due'), (el) => el.value), '2026-12-25', 'a date no month has leaves the value as it was');
  await paste(tab, 'Due', 'next Tuesday');
  assert.equal(await tab.$eval(store('due'), (el) => el.value), '2026-12-25', 'text that is not a date leaves the value as it was');
  // Full-width digits are the same digits.
  await paste(tab, 'Due', '\uff10\uff13/\uff10\uff14/\uff12\uff10\uff12\uff16');
  assert.equal(await tab.$eval(store('due'), (el) => el.value), '2026-03-04');
  await tab.done();
});

test('typing takes full-width digits and keys pressed during a composition are not commands', { skip }, async () => {
  const tab = await open('?segments');
  await focusSection(tab, 'Due');
  await tab.keyboard.type('\uff10\uff17');
  assert.equal(await shown(tab, 'Due'), '07/da/yr', 'full-width digits are digits');
  const section = `${group('Due')} > input`;
  await tab.$eval(section, (el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', isComposing: true, bubbles: true, cancelable: true })));
  assert.equal(await shown(tab, 'Due'), '07/da/yr', 'a key of an input method does not step the section');
  await tab.$eval(section, (el) => {
    el.value = '11';
    el.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: '11', isComposing: true, bubbles: true }));
    el.dispatchEvent(new CompositionEvent('compositionend', { data: '11', bubbles: true }));
  });
  await tab.waitForFunction((s) => document.querySelector(s).getAttribute('aria-valuenow') === '11', section);
  assert.equal(await shown(tab, 'Due'), '11/da/yr', 'the text of the composition is taken once, after it ends');
  await tab.done();
});

test('each section is a Tab stop, named, with its value and bounds, and the store is not one', { skip }, async () => {
  const tab = await open('?segments');
  assert.deepEqual(await sectionsOf(tab, 'Start'), [
    { name: 'month, Start', value: '03', now: '3', text: 'March', min: '1', max: '12' },
    { name: 'day, Start', value: '01', now: '1', text: null, min: '1', max: '31' },
    { name: 'year, Start', value: '2026', now: '2026', text: null, min: '100', max: '9999' },
    { name: 'hour, Start', value: '07', now: '7', text: null, min: '1', max: '12' },
    { name: 'minute, Start', value: '00', now: '0', text: null, min: '0', max: '59' },
    { name: 'AM/PM, Start', value: 'PM', now: '1', text: null, min: '0', max: '1' },
  ]);
  assert.deepEqual(
    await tab.$eval(store('start'), (el) => ({ tab: el.tabIndex, hidden: el.getAttribute('aria-hidden'), width: el.getBoundingClientRect().width })),
    { tab: -1, hidden: 'true', width: 1 },
    'the store is out of the Tab order and off the screen, not display:none',
  );
  assert.deepEqual(
    await sectionsOf(tab, 'Due').then((s) => s.map((x) => [x.value, x.text])),
    [['', 'Empty'], ['', 'Empty'], ['', 'Empty']],
    'an empty section reads as Empty with no value',
  );
  await focusSection(tab, 'Start');
  for (const name of ['day, Start', 'year, Start', 'hour, Start', 'minute, Start', 'AM/PM, Start']) {
    await tab.keyboard.press('Tab');
    assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), name);
  }
  await tab.keyboard.press('Shift+Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'minute, Start');
  // The arrows walk the same way inside the group.
  await tab.keyboard.press('ArrowRight');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'AM/PM, Start');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'minute, Start');
  await noSeriousAxe(tab);
  await tab.done();
});

test('Home, End, Backspace and Delete take the ends and empty a section', { skip: skip || chromeOnly }, async () => {
  const tab = await open('?segments');
  await focusSection(tab, 'Start', 4);
  await tab.keyboard.press('Home');
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '2026-03-01T19:00');
  await tab.keyboard.press('End');
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '2026-03-01T19:59');
  await tab.keyboard.press('Backspace');
  assert.deepEqual(await state(tab, 'start', 'Start').then(({ value, partial }) => ({ value, partial })), { value: '', partial: true }, 'an empty section empties the value');
  await tab.keyboard.type('30');
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '2026-03-01T19:30');
  await tab.keyboard.press('Delete');
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '');
  await tab.done();
});

test('read-only sections take focus in every browser and no key changes them', { skip }, async () => {
  const tab = await open('?segments&readOnly');
  await focusSection(tab, 'Start', 1);
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'day, Start', 'a read-only section still takes focus');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.type('15');
  await paste(tab, 'Start', '2026-11-05');
  assert.deepEqual(
    await tab.$$eval(`${group('Start')} > input`, (els) => els.map((el) => [el.readOnly, el.getAttribute('aria-readonly')])),
    [[true, 'true'], [true, 'true'], [true, 'true'], [true, 'true'], [true, 'true'], [true, 'true']],
    'every section is read-only',
  );
  assert.equal(await tab.$eval(store('start'), (el) => el.value), '2026-03-01T19:00', 'the value did not move');
  await tab.done();
});

test('a disabled store disables its sections, and so does a hidden part of the repeat rule', { skip: skip || chromeOnly }, async () => {
  const tab = await open('?segments');
  const section = `${group('Due')} > input`;
  await tab.$eval(store('due'), (el) => (el.disabled = true));
  await tab.waitForFunction((s) => document.querySelector(s).disabled, section);
  assert.deepEqual(await tab.$$eval(section, (els) => els.map((el) => el.disabled)), [true, true, true]);
  await tab.$eval(store('due'), (el) => (el.disabled = false));
  await tab.waitForFunction((s) => !document.querySelector(s).disabled, section);
  // The repeat rule disables what it hides, so a hidden error cannot stop a submit; the series ends on a date.
  const until = () => tab.$$eval(`${group('Last date')} > input`, (els) => els.map((el) => el.disabled));
  assert.deepEqual(await until(), [false, false, false], 'the last date of the series takes its sections');
  await tab.getByLabel('Ends').selectOption({ label: 'Never' });
  assert.deepEqual(await until(), [true, true, true], 'hidden, its sections cannot be reached');
  await tab.done();
});

test('the sections run right to left only where the locale marks its separators so', { skip: skip || chromeOnly }, async () => {
  const ltr = await open('?segments&dir=rtl');
  assert.equal(await ltr.$eval(group('Start'), (el) => el.dir), 'ltr', 'a right-to-left host keeps the digits left to right');
  await ltr.done();
  const rtl = await open('?segments&locale=ar-EG');
  assert.equal(await rtl.$eval(group('Start'), (el) => el.dir), 'rtl');
  await focusSection(rtl, 'Start', 1);
  await rtl.keyboard.press('ArrowLeft');
  assert.equal(await rtl.evaluate(() => document.activeElement.getAttribute('aria-label')?.split(',')[0]), await rtl.$$eval(`${group('Start')} > input`, (els) => els[2].getAttribute('aria-label').split(',')[0]), 'the left arrow goes on through the text');
  await rtl.done();
});

test('in forced colors a focused section keeps the system pair, axe serious and critical 0', { skip }, async () => {
  const tab = await open('?segments');
  await tab.emulateMedia({ forcedColors: 'active' });
  await focusSection(tab, 'Start');
  const pair = await tab.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    return [s.backgroundColor, s.color];
  });
  assert.notEqual(pair[0], pair[1], `the focused section: ${pair}`);
  // Playwright's Firefox matches forced-colors with its own default system colors, whose pair is below 3:1.
  if (BROWSER !== 'firefox') await noSeriousAxe(tab);
  await tab.done();
});

test('a form reset puts the sections back with the value store', { skip }, async () => {
  const tab = await open('?segments');
  await focusSection(tab, 'Due');
  await tab.keyboard.type('11052026');
  await tab.evaluate(() => document.getElementById('form').reset());
  await tab.waitForFunction(() => document.querySelector('#due input').value === '');
  assert.deepEqual(await state(tab, 'due', 'Due'), { value: '', partial: false, read: 'null', shown: 'mo/da/yr' });
  await tab.done();
});

test('a calendar Intl writes with words or restarted years keeps the browser\'s own input', { skip: skip || chromeOnly }, async () => {
  for (const calendarSystem of ['chinese', 'dangi', 'hebrew', 'japanese']) {
    const tab = await open(`?segments&calendarSystem=${calendarSystem}`);
    assert.deepEqual(await tab.$$eval('.fs-segments', (els) => els.map((el) => el.getAttribute('aria-label'))), ['Standup'], `${calendarSystem}: only the time of day, which has no calendar`);
    assert.equal(await tab.$eval('#start input', (el) => el.tabIndex), 0, `${calendarSystem}: the native input keeps the Tab order`);
    await tab.done();
  }
});

test('every calendar the sections take reads a date back as it was typed', { skip: skip || chromeOnly }, async () => {
  const CALENDARS = ['buddhist', 'coptic', 'ethiopic', 'ethioaa', 'gregory', 'indian', 'islamic', 'islamic-civil', 'islamic-tbla', 'islamic-umalqura', 'iso8601', 'persian', 'roc'];
  for (const calendarSystem of CALENDARS) {
    const tab = await open(`?segments&calendarSystem=${calendarSystem}`);
    assert.equal(await tab.locator(group('Due')).count(), 1, calendarSystem);
    // What this calendar calls 2026-11-05, typed back in its own order.
    const want = await tab.evaluate((c) => new Intl.DateTimeFormat('en-US', { calendar: c, year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC', numberingSystem: 'latn' }).format(Date.UTC(2026, 10, 5)), calendarSystem);
    await focusSection(tab, 'Due');
    for (const part of want.match(/\d+/g)) await tab.keyboard.type(part);
    // A year shorter than the section settles when focus leaves it (roc 115 of four digits).
    await tab.locator('#start input').first().evaluate((el) => el.focus());
    assert.equal(await tab.$eval(store('due'), (el) => el.value), '2026-11-05', `${calendarSystem}: ${want}`);
    assert.equal(await shown(tab, 'Due'), want, `${calendarSystem}: reads back as it was typed`);
    await tab.done();
  }
});

test('the work calendar editor takes the sections, in a modal dialog and in a shadow root too', { skip }, async () => {
  for (const host of ['', '&host=dialog', '&host=shadow']) {
    const tab = await open(`?segments${host}`, 'work-calendar.html');
    const sections = tab.locator('.fs-segments > input');
    await tab.getByRole('button', { name: 'Edit Monday' }).first().click();
    assert.ok((await sections.count()) >= 4, `${host}: the work hours take sections`);
    await sections.first().focus();
    await tab.keyboard.type('10');
    await tab.keyboard.press('Enter');
    assert.equal(await tab.evaluate(() => window.changes()), 1, `${host}: Enter sets the entry once`);
    assert.match(await tab.evaluate(() => JSON.stringify(window.editor.read().week[1])), /\[600,720\]/, `${host}: the typed hour was kept`);
    await tab.done();
  }
});

test('the sections of a date input in the work calendar stay with the browser picker and the grid', { skip: skip || chromeOnly }, async () => {
  const tab = await open('?segments&dateGrid', 'work-calendar.html');
  await tab.getByRole('button', { name: 'Add exception' }).click();
  const first = tab.locator('.fs-segments[aria-label="First day"] > input').first();
  await first.focus();
  await tab.keyboard.type('11052026');
  assert.equal(await tab.$eval('input[aria-label="First day"]', (el) => el.value), '2026-11-05');
  await tab.keyboard.press('Escape');
  assert.equal(await tab.locator('.fs-workcal-form').count(), 0, 'Escape closes the entry form, as it does without the sections');
  await tab.done();
});

test('the sections add no bytes to a bundle that leaves them out and stay within their budget', { skip: skip || nodeOnly }, async (t) => {
  const editor = await bundle(`export { createTimeEditor } from '@flowact/time-editor';`);
  const withSections = await bundle(`export { createTimeEditor, segmentedInput } from '@flowact/time-editor';`);
  t.diagnostic(`createTimeEditor ${editor.gzip} B gzip, with segmentedInput ${withSections.gzip} B (+${withSections.gzip - editor.gzip} B)`);
  assert.deepEqual(editor.modules.filter((m) => m.includes('segments.ts')), [], 'the sections are left out of a bundle that does not import them');
  assert.ok(withSections.gzip - editor.gzip <= 5200, `the sections add ${withSections.gzip - editor.gzip} B gzip, over the 5,200 B budget`);
});
