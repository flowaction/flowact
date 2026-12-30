// Work calendar editor on work-calendar.html: Monday to Friday 09:00-12:00 and 13:00-18:00, a two-day year-end
// holiday and New Year's Day as named exceptions, and two weeks of short days as a named date range. A row is a line
// of text with buttons; Edit and the add buttons open the entry form in its place, one at a time, and Set takes it.
// Keyboard only (Tab between controls, digits in the browser's section order, Space on a checkbox, Enter to set)
// enters the weekly hours, a named exception and a date range without submitting the form. The value rules of the
// design are checked one by one: a pair that passes midnight, an empty pair, pairs that overlap, an exception or a
// range over one that is there, an exception over a year, a range over a hundred years, and a calendar with no
// working time. A refused Set keeps the form open, so `read()` is undefined and nothing typed is dropped: neither
// does Remove on another row, the year select, another Edit, or the key that ends an input method composition. Cancel
// gives back the object the editor was given. The editor reads its direction, weekday order and text from its host
// and options, works read-only, in a disabled fieldset, in a `<dialog>` and in a shadow root, and is axe clean.
// Builds the demo first. Needs the browser of the pass (CHROME_PATH or the macOS default for Chrome).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { BROWSER, pressTab, sections, typeSections } from './native-sections.mjs';

const skip = browserSkip();
const DAY = 86_400_000;
const day = (year, month, date) => Date.UTC(year, month - 1, date) / DAY;
const OFFICE = [[540, 720], [780, 1080]];
const WEEK = [[], OFFICE, OFFICE, OFFICE, OFFICE, OFFICE, []];
const OFFICE_LINE = '09:00 AM – 12:00 PM, 01:00 PM – 06:00 PM (8 h)';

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

async function open(search = '', options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US', timezoneId: 'Asia/Seoul', ...options });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/work-calendar.html${search}`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'page errors');
    await context.close();
  };
  return tab;
}

/** The three parts of the editor, in page order. The range rows hold a weekly list of their own, so a part is named by its place. */
const PART = { week: '.fs-workcal > fieldset:nth-of-type(1)', exceptions: '.fs-workcal > fieldset:nth-of-type(2)', ranges: '.fs-workcal > fieldset:nth-of-type(3)' };
/** Each row of `part` as its cells and buttons, joined by ` | `. */
const lines = (tab, part) => tab.$$eval(`${part} > ul > li > .fs-workcal-line`, (els) => els.map((el) => [...el.children].map((c) => c.textContent).join(' | ')));
/** The entry form, the one with the group role; the hours box inside it shares the class. */
const formOf = (tab) => tab.locator('.fs-workcal-form[role=group]');
const errorOf = (tab) => formOf(tab).locator('[role=alert]').textContent();
const entered = (tab) => tab.evaluate(() => window.entered());
/** The day text the browser's own Intl writes for one day or a run of days, as the rows do. */
const dates = (tab, from, to = from) =>
  tab.evaluate(([from, to]) => {
    const f = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short', timeZone: 'UTC' });
    return from === to ? f.format(from * 86_400_000) : f.formatRange(from * 86_400_000, to * 86_400_000);
  }, [from, to]);

/** The focused element's aria-label, label or text. */
const focused = (tab) =>
  tab.evaluate(() => {
    const el = document.activeElement;
    return el.getAttribute('aria-label') ?? el.labels?.[0]?.textContent ?? el.textContent;
  });
/** Presses Tab until the focused element has `name` as its aria-label, label or text. */
async function tabTo(tab, name) {
  for (let i = 0; i < 80; i++) {
    await pressTab(tab);
    if ((await focused(tab)) === name) return;
  }
  assert.fail(`Tab never reached ${name}`);
}

/** Opens the row named `what` and fills its hours with `pairs` (`['09:00', '13:00']` each), adding or removing rows to fit. */
async function openHours(tab, what, pairs) {
  await tab.click(`button[aria-label="Edit ${what}"]`);
  const form = formOf(tab);
  if (pairs.length === 0) {
    await form.getByRole('checkbox', { name: 'Working' }).uncheck();
    return form;
  }
  await form.getByRole('checkbox', { name: 'Working' }).check();
  const times = form.locator('input[type=time]');
  for (let i = (await times.count()) / 2; i > pairs.length; i--) await form.getByRole('button', { name: 'Remove Start – End' }).last().click();
  for (let i = (await times.count()) / 2; i < pairs.length; i++) await form.getByRole('button', { name: 'Add hours' }).click();
  for (const [i, [from, to]] of pairs.entries()) {
    await times.nth(i * 2).fill(from);
    await times.nth(i * 2 + 1).fill(to);
  }
  return form;
}
const set = (tab) => formOf(tab).getByRole('button', { name: 'Set', exact: true }).click();

test('keyboard alone enters the weekly hours, a named exception and a date range, one onChange each and no submit', { skip }, async () => {
  const tab = await open();
  await tab.click('h1');
  await tabTo(tab, 'Edit Monday');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Working', 'the form opens on its first control');

  await tabTo(tab, 'Start');
  await typeSections(tab, sections('1000A'));
  await tabTo(tab, 'End');
  await typeSections(tab, sections('1800P'));
  await tabTo(tab, 'Remove Start – End');
  await tabTo(tab, 'Remove Start – End');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Add hours', 'the afternoon pair goes and focus stays in the form');
  for (const name of ['Tuesday', 'Wednesday', 'Thursday', 'Friday']) {
    await tabTo(tab, name);
    await tab.keyboard.press('Space');
  }
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'Edit Monday', 'Enter in a field sets and gives focus back to the row');
  assert.deepEqual(await lines(tab, PART.week), [
    ...['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((d) => `${d} | 10:00 AM – 06:00 PM (8 h) | Edit`),
    'Saturday | Day off | Edit',
    'Sunday | Day off | Edit',
  ]);

  await tabTo(tab, 'Add exception');
  await tab.keyboard.press('Enter');
  assert.equal(await focused(tab), 'First day');
  await typeSections(tab, sections('12262026'));
  await tabTo(tab, 'Last day');
  await typeSections(tab, sections('12272026'));
  await tabTo(tab, 'Name');
  await tab.keyboard.type('Bridge');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await lines(tab, PART.exceptions), [
    `Year end, ${await dates(tab, day(2026, 12, 24), day(2026, 12, 25))} | Day off | Edit | Remove`,
    `Bridge, ${await dates(tab, day(2026, 12, 26), day(2026, 12, 27))} | Day off | Edit | Remove`,
  ]);

  await tabTo(tab, 'Add date range');
  await tab.keyboard.press('Enter');
  await typeSections(tab, sections('02012027'));
  await tabTo(tab, 'Last day');
  await typeSections(tab, sections('02142027'));
  await tabTo(tab, 'Name');
  await tab.keyboard.type('February');
  await tab.keyboard.press('Enter');
  assert.deepEqual(
    (await lines(tab, PART.ranges)).map((l) => l.split(' | ')[0]),
    [`Short days, ${await dates(tab, day(2027, 1, 4), day(2027, 1, 17))}`, `February, ${await dates(tab, day(2027, 2, 1), day(2027, 2, 14))}`],
  );

  assert.deepEqual(await tab.evaluate(() => [window.changes(), window.saves()]), [3, 0], 'one onChange per Set and no key submitted the form');
  const value = await entered(tab);
  assert.deepEqual(value.week[1], [[600, 1080]]);
  assert.deepEqual(value.exceptions.map(([d]) => d), [day(2026, 12, 24), day(2026, 12, 25), day(2026, 12, 26), day(2026, 12, 27), day(2027, 1, 1)]);
  assert.deepEqual(value.exceptionNames.filter(([d]) => d >= day(2026, 12, 26)).slice(0, 2), [[day(2026, 12, 26), 'Bridge'], [day(2026, 12, 27), 'Bridge']]);
  assert.deepEqual(value.weeks.map((w) => [w.from, w.to, w.name]), [[day(2027, 1, 4), day(2027, 1, 18), 'Short days'], [day(2027, 2, 1), day(2027, 2, 15), 'February']]);
  await tab.done();
});

test('the hours rules: midnight, an empty pair, overlapping pairs, and pairs that meet', { skip }, async () => {
  const tab = await open();
  await openHours(tab, 'Monday', [['22:00', '06:00']]);
  await set(tab);
  assert.equal(await errorOf(tab), 'Passes midnight. Enter 10:00 PM to 12:00 AM here and 12:00 AM to 06:00 AM on the next day.');
  assert.equal(await entered(tab), undefined, 'a refused Set keeps the entry, so nothing is written');
  assert.equal(await formOf(tab).locator('input[type=time]').first().getAttribute('aria-invalid'), 'true');

  await formOf(tab).locator('input[type=time]').nth(1).fill('00:00');
  await set(tab);
  assert.equal((await lines(tab, PART.week))[0], 'Monday | 10:00 PM – 12:00 AM (2 h) | Edit', 'an end at midnight is the end of the day');

  await openHours(tab, 'Monday', [['00:00', '00:00']]);
  await set(tab);
  assert.equal((await lines(tab, PART.week))[0], 'Monday | 12:00 AM – 12:00 AM (24 h) | Edit');

  await openHours(tab, 'Monday', [['09:00', '09:00']]);
  await set(tab);
  assert.equal(await errorOf(tab), 'Start and end are the same.');

  await openHours(tab, 'Monday', [['09:00', '14:00'], ['13:00', '18:00']]);
  await set(tab);
  assert.equal(await errorOf(tab), 'Overlaps other hours of this day.');

  await openHours(tab, 'Monday', [['09:00', '13:00'], ['13:00', '17:00']]);
  await set(tab);
  assert.equal((await lines(tab, PART.week))[0], 'Monday | 09:00 AM – 05:00 PM (8 h) | Edit', 'pairs that meet are one stretch, as the engine keeps them');
  await tab.done();
});

test('the day rules: an exception or a range over one that is there, an exception over a year, a range over a hundred years', { skip }, async () => {
  const tab = await open();
  const addException = (from, to) => fillSpan(tab, 'Add exception', from, to);
  await addException('2026-12-25', '2026-12-28');
  await set(tab);
  assert.equal(await errorOf(tab), `Overlaps Year end, ${await dates(tab, day(2026, 12, 24), day(2026, 12, 25))}.`);
  await formOf(tab).getByRole('button', { name: 'Cancel' }).click();

  await addException('2027-01-06', '2027-01-07');
  await set(tab);
  assert.equal(await entered(tab).then((v) => v.exceptions.length), 5, 'an exception inside a date range is taken, and wins there');

  await addException('2028-01-01', '2029-01-02');
  await set(tab);
  assert.equal(await errorOf(tab), 'Longer than a year. Use hours for a date range.');
  await formOf(tab).getByRole('button', { name: 'Cancel' }).click();

  await fillSpan(tab, 'Add date range', '2027-01-10', '2027-01-20');
  await set(tab);
  assert.equal(await errorOf(tab), `Overlaps Short days, ${await dates(tab, day(2027, 1, 4), day(2027, 1, 17))}.`);
  await formOf(tab).locator('input[type=date]').nth(0).fill('2030-01-01');
  await formOf(tab).locator('input[type=date]').nth(1).fill('2130-01-02');
  await set(tab);
  assert.equal(await errorOf(tab), 'Longer than a hundred years.');
  await formOf(tab).locator('input[type=date]').nth(1).fill('2129-12-31');
  await set(tab);
  assert.equal((await lines(tab, PART.ranges)).length, 2, 'a hundred years to the day is taken');
  await tab.done();
});

/** Opens the form the button named `what` opens and fills its first and last day. */
async function fillSpan(tab, what, from, to) {
  await tab.getByRole('button', { name: what, exact: true }).click();
  const form = formOf(tab);
  await form.locator('input[type=date]').nth(0).fill(from);
  await form.locator('input[type=date]').nth(1).fill(to);
  return form;
}

test('a calendar with no working time is taken with a warning; an unfinished entry is not dropped without a word', { skip }, async () => {
  const empty = await open('?empty');
  assert.equal(await empty.locator('.fs-workcal [role=status]').textContent(), 'This calendar has no working time, so no task can be placed.');
  await empty.done();

  const tab = await open();
  assert.equal(await tab.locator('.fs-workcal [role=status]').textContent(), '');
  await tab.getByRole('button', { name: 'Add exception', exact: true }).click();
  assert.equal(await tab.evaluate(() => window.editor.read() === window.saved()), true, 'an untouched form is no entry');
  await formOf(tab).locator('input[type=date]').nth(0).fill('2027-03-01');
  assert.equal(await entered(tab), undefined, 'the entry is unfinished, so there is nothing to write');
  // A fieldset is barred from constraint validation, so the form it sits in is what answers.
  assert.equal(await tab.evaluate(() => document.getElementById('form').checkValidity()), false, 'and the form will not submit');
  await formOf(tab).getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await tab.evaluate(() => window.editor.read() === window.saved()), true, 'Cancel gives back the calendar the editor was given');
  assert.equal(await tab.evaluate(() => document.getElementById('form').checkValidity()), true);
  await tab.done();
});

test('an error showing does not move Set out from under the pointer: one click sets the fixed value', { skip }, async () => {
  const tab = await open();
  const form = await openHours(tab, 'Tuesday', [['09:00', '09:00']]);
  await set(tab);
  assert.equal(await errorOf(tab), 'Start and end are the same.');
  await form.locator('input[type=time]').nth(1).fill('17:00');
  await set(tab);
  assert.deepEqual([await lines(tab, PART.week).then((l) => l[1]), await tab.evaluate(() => window.changes())], ['Tuesday | 09:00 AM – 05:00 PM (8 h) | Edit', 1], 'one click, one change');
  await tab.done();
});

test('Set, Cancel and Remove leave focus on the row; the year select chooses which exceptions show', { skip }, async () => {
  const tab = await open();
  const year = tab.locator('.fs-workcal select');
  assert.deepEqual(await year.locator('option').allTextContents(), ['2026', '2027']);
  await year.selectOption('2027');
  assert.deepEqual(await lines(tab, PART.exceptions), [`New Year, ${await dates(tab, day(2027, 1, 1))} | Day off | Edit | Remove`]);
  await tab.getByRole('button', { name: `Remove New Year, ${await dates(tab, day(2027, 1, 1))}` }).click();
  assert.deepEqual(await lines(tab, PART.exceptions), [`Year end, ${await dates(tab, day(2026, 12, 24), day(2026, 12, 25))} | Day off | Edit | Remove`], 'the last year left shows');
  assert.equal(await focused(tab), `Edit Year end, ${await dates(tab, day(2026, 12, 24), day(2026, 12, 25))}`, 'focus goes to the row that took its place');
  assert.equal(await year.evaluate((el) => el.hidden), true, 'one year left, no choice to make');

  await tab.click('button[aria-label="Edit Monday"]');
  await formOf(tab).getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await focused(tab), 'Edit Monday');

  await tab.click(`${PART.ranges} > ul > li ul > li[data-day="1"] button`);
  await set(tab);
  assert.deepEqual(
    await tab.evaluate((part) => [document.activeElement.getAttribute('aria-label'), document.activeElement.closest(part) !== null], PART.ranges),
    ['Edit Monday', true],
    'a weekday of a date range keeps the focus although the range list is drawn again',
  );
  await tab.done();
});

test('an unfinished entry stops every redraw: Remove, the year select and another Edit are refused, and a composing Enter is not Set', { skip }, async () => {
  const tab = await open();
  await tab.click('button[aria-label="Edit Monday"]');
  await formOf(tab).getByRole('button', { name: 'Remove Start – End' }).last().click();
  assert.equal(await entered(tab), undefined, 'a pair removed in the form is an entry, though it came from a click');
  await formOf(tab).getByRole('button', { name: 'Cancel' }).click();

  await tab.getByRole('button', { name: 'Add exception', exact: true }).click();
  await formOf(tab).locator('input[type=text]').fill('Typed');
  const year = tab.locator('.fs-workcal select');
  const shown = await year.inputValue();
  const rows = (await lines(tab, PART.exceptions)).length;
  await year.selectOption(shown === '2026' ? '2027' : '2026');
  await tab.locator(`${PART.exceptions} > ul > li > .fs-workcal-line > button`).last().click();
  await tab.click('button[aria-label="Edit Monday"]');
  assert.deepEqual(
    [await formOf(tab).count(), await formOf(tab).getAttribute('aria-label'), await formOf(tab).locator('input[type=text]').inputValue(), await year.inputValue(), (await lines(tab, PART.exceptions)).length],
    [1, 'Add exception', 'Typed', shown, rows],
    'the entry is still there and nothing moved under it',
  );
  assert.deepEqual([await entered(tab), await focused(tab)], [undefined, 'First day'], 'each refusal points at the unfinished entry');

  await formOf(tab).locator('input[type=date]').nth(0).fill('2027-06-01');
  await formOf(tab).locator('input[type=text]').evaluate((el) => {
    el.focus();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }));
  });
  assert.deepEqual([await formOf(tab).count(), await tab.evaluate(() => window.changes())], [1, 0], 'the Enter that ends a composition belongs to the input method');
  await tab.keyboard.press('Enter');
  assert.deepEqual([await formOf(tab).count(), await tab.evaluate(() => window.changes())], [0, 1], 'the next Enter sets');
  await tab.done();
});

test('read-only shows the rows and takes no entry; a disabled fieldset disables every control', { skip }, async () => {
  const only = await open('?readOnly');
  assert.deepEqual(await lines(only, PART.week).then((l) => l.slice(0, 1)), [`Monday | ${OFFICE_LINE}`], 'the lines show without the buttons');
  assert.deepEqual(await only.$$eval('.fs-workcal button', (b) => b.length), 0);
  assert.equal(await only.evaluate(() => window.editor.read() === window.saved()), true);
  await only.done();

  const off = await open('?disabled');
  assert.deepEqual(await lines(off, PART.week).then((l) => l.slice(0, 1)), [`Monday | ${OFFICE_LINE} | Edit`]);
  assert.equal(await off.$$eval('.fs-workcal button, .fs-workcal select', (els) => els.length > 0 && els.every((el) => el.matches(':disabled'))), true, 'the host fieldset disables the editor');
  await off.done();
});

test('with the repeat on, Set writes the years the repeat holds, and the last year adds or drops them', { skip }, async () => {
  const tab = await open();
  const add = await fillSpan(tab, 'Add exception', '2026-05-01', '2026-05-01');
  await add.getByLabel('Name').fill('May Day');
  await add.getByRole('checkbox', { name: 'Every year' }).check();
  await add.getByRole('spinbutton', { name: 'Until year' }).fill('2030');
  await set(tab);
  const years = tab.locator(`${PART.exceptions} select`);
  const may = async () => (await entered(tab)).exceptionNames.filter(([, name]) => name.startsWith('May'));
  const on = (...list) => list.map((y) => day(y, 5, 1));
  const edit = async (year) => {
    await years.selectOption(String(year));
    await tab.click(`button[aria-label^="Edit May"][aria-label$="${year}"]`);
    return formOf(tab);
  };
  assert.deepEqual(await may().then((l) => l.map(([d]) => d)), on(2026, 2027, 2028, 2029, 2030), 'five years, one day in each');

  // A middle row with the repeat left on: every year of the repeat takes the edit and none is dropped.
  const middle = await edit(2028);
  assert.deepEqual(
    [await middle.getByRole('checkbox', { name: 'Every year' }).isChecked(), await middle.getByRole('spinbutton', { name: 'Until year' }).inputValue()],
    [true, '2030'],
    'the form of a middle row opens on the whole repeat',
  );
  await middle.getByLabel('Name').fill('May holiday');
  await set(tab);
  assert.deepEqual(await may(), on(2026, 2027, 2028, 2029, 2030).map((d) => [d, 'May holiday']), 'the years before the edited one are written, not dropped');

  // A repeat with a hole: the year taken out by hand does not come back.
  await years.selectOption('2029');
  await tab.click(`button[aria-label^="Remove May"][aria-label$="2029"]`);
  assert.deepEqual(await may().then((l) => l.map(([d]) => d)), on(2026, 2027, 2028, 2030), 'one year of the repeat goes');
  const holed = await edit(2028);
  await holed.getByLabel('Name').fill('May break');
  await set(tab);
  assert.deepEqual(await may(), on(2026, 2027, 2028, 2030).map((d) => [d, 'May break']), 'the year that left stays out');

  // The last year moved later adds the years after it, moved earlier drops them.
  const later = await edit(2026);
  await later.getByRole('spinbutton', { name: 'Until year' }).fill('2032');
  await set(tab);
  assert.deepEqual(await may().then((l) => l.map(([d]) => d)), on(2026, 2027, 2028, 2030, 2031, 2032), 'the hole stays and two years join');
  const sooner = await edit(2026);
  await sooner.getByRole('spinbutton', { name: 'Until year' }).fill('2028');
  await set(tab);
  assert.deepEqual(await may().then((l) => l.map(([d]) => d)), on(2026, 2027, 2028), 'the years past the new last year go');

  // Moved into a year past the repeat's last: the day entered is never left out without a word.
  const moved = await edit(2028);
  await moved.locator('input[type=date]').nth(0).fill('2029-05-02');
  await moved.locator('input[type=date]').nth(1).fill('2029-05-02');
  await set(tab);
  assert.equal(await errorOf(tab), "Enter a year from the first day's year to 9999.");
  await moved.getByRole('spinbutton', { name: 'Until year' }).fill('2029');
  await set(tab);
  assert.deepEqual(await may().then((l) => l.map(([d]) => d)), [2026, 2027, 2028, 2029].map((y) => day(y, 5, 2)), 'the day entered is among those written');
  await tab.done();
});

test('days with no name are not read as one repeat', { skip }, async () => {
  const tab = await open();
  for (const date of ['2027-09-06', '2028-09-06']) {
    await fillSpan(tab, 'Add exception', date, date);
    await set(tab);
  }
  assert.deepEqual(
    await lines(tab, PART.exceptions),
    [`${await dates(tab, day(2028, 9, 6))} | Day off | Edit | Remove`],
    'the same day of two years with no name says nothing about one holiday, so no Remove every year',
  );
  await tab.done();
});

test('a yearly span that reaches the next year writes each day once, and the repeat counts the years it really writes', { skip }, async () => {
  const tab = await open();
  // A span of 366 days reaches the next year's, which must not leave the same day stored twice.
  const long = await fillSpan(tab, 'Add exception', '2027-02-01', '2028-02-01');
  await long.getByLabel('Name').fill('Shutdown');
  await long.getByRole('checkbox', { name: 'Every year' }).check();
  await long.getByRole('spinbutton', { name: 'Until year' }).fill('2028');
  await set(tab);
  const shut = await entered(tab).then((v) => v.exceptions.map(([d]) => d).filter((d) => d >= day(2027, 2, 1)));
  assert.deepEqual([shut.length, new Set(shut).size, shut.at(-1)], [731, 731, day(2029, 1, 31)], 'the two spans meet on one day and that day is stored once');

  const leap = await fillSpan(tab, 'Add exception', '2032-02-29', '2032-02-29');
  await leap.getByLabel('Name').fill('Leap');
  await leap.getByRole('checkbox', { name: 'Every year' }).check();
  await leap.getByRole('spinbutton', { name: 'Until year' }).fill('2036');
  assert.equal(
    await leap.locator('.fs-workcal-row:has(input[type=number]) .fs-help').textContent(),
    'Writes 2 days, one set in each of 2 years.',
    'the years without a 29 February are not counted',
  );
  await tab.done();
});

test('in a dialog the first Escape closes the entry only; in a shadow root the editor keeps its style and its focus', { skip }, async () => {
  const dialog = await open('?host=dialog');
  await dialog.click('button[aria-label="Edit Monday"]');
  await dialog.keyboard.press('Escape');
  assert.deepEqual(await dialog.evaluate(() => [document.querySelector('.fs-workcal-form[role=group]') !== null, document.getElementById('host-dialog').open]), [false, true]);
  await dialog.keyboard.press('Escape');
  assert.equal(await dialog.evaluate(() => document.getElementById('host-dialog').open), false, 'the second Escape closes the dialog');
  await dialog.done();

  const shadow = await open('?host=shadow');
  assert.deepEqual(
    await shadow.evaluate(() => {
      const root = document.querySelector('#root div').shadowRoot;
      const el = root.querySelector('.fs-workcal');
      root.querySelector('button[aria-label="Edit Monday"]').click();
      return [getComputedStyle(el).display, getComputedStyle(root.querySelector('.fs-workcal-line')).display, root.activeElement?.labels?.[0]?.textContent];
    }),
    ['grid', 'flex', 'Working'],
    'the editor and the primitive styles reach the shadow root, and the form takes focus in it',
  );
  await shadow.done();
});

test('the host direction, the week start and the locale calendar shape the rows; the saved days do not change', { skip }, async () => {
  const tab = await open('?dir=rtl&locale=ar&calendarSystem=persian&weekStart=6');
  const names = await tab.evaluate(() => {
    const f = new Intl.DateTimeFormat('ar', { weekday: 'long', calendar: 'persian', timeZone: 'UTC' });
    return [6, 0, 1, 2, 3, 4, 5].map((d) => f.format(((d + 3) % 7) * 86_400_000));
  });
  assert.deepEqual(await lines(tab, PART.week).then((l) => l.map((x) => x.split(' | ')[0])), names, 'Saturday first, named by the locale calendar');
  assert.equal(await tab.$eval('.fs-workcal', (el) => el.dir), 'rtl', 'the editor pins the host direction');
  assert.ok(await tab.$$eval(`${PART.exceptions} bdi`, (els) => els.length >= 2), 'the name and the dates are each a run of their own');

  await fillSpan(tab, 'Add exception', '2027-03-01', '2027-03-01');
  await set(tab);
  assert.deepEqual(
    await entered(tab).then((v) => v.exceptions.map(([d]) => d)),
    [day(2026, 12, 24), day(2026, 12, 25), day(2027, 1, 1), day(2027, 3, 1)],
    'the saved days are the same Gregorian epoch days',
  );
  await tab.done();
});

test('the editor is axe clean with an entry open, and its form keeps a visible edge in forced colors', { skip }, async () => {
  const tab = await open('?dateGrid');
  await tab.getByRole('button', { name: 'Add exception', exact: true }).click();
  // axe's own color work reads Firefox's canvas differently; time-editor.test.mjs leaves it out there for the same reason.
  if (BROWSER !== 'firefox') {
    await tab.addScriptTag({ content: axe });
    const violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => `${v.id}:${v.impact}`));
    assert.deepEqual(violations.filter((v) => /:(serious|critical)$/.test(v)), [], 'axe serious or critical');
  }
  // Playwright turns forced colors on in Chrome only.
  if (BROWSER === 'chromium') {
    await tab.emulateMedia({ forcedColors: 'active' });
    const edge = await tab.$eval('.fs-workcal-form[role=group]', (el) => [getComputedStyle(el).borderInlineStartWidth, getComputedStyle(el).borderInlineStartColor]);
    assert.equal(edge[0], '2px');
    assert.ok(!/rgba\(0, 0, 0, 0\)|transparent/.test(edge[1]), `the form edge is ${edge[1]}`);
    await tab.emulateMedia({ forcedColors: 'none' });
  }
  await tab.done();
});

test('a holiday repeats every year as plain days, and a row of a repeat is edited or removed by one year or by every year', { skip }, async () => {
  const tab = await open();
  const form = await fillSpan(tab, 'Add exception', '2027-07-04', '2027-07-04');
  await form.getByLabel('Name').fill('Founders Day');
  await form.getByRole('checkbox', { name: 'Every year' }).check();
  await form.getByRole('spinbutton', { name: 'Until year' }).fill('2029');
  assert.equal(await form.locator('.fs-workcal-row:has(input[type=number]) .fs-help').textContent(), 'Writes 3 days, one set in each of 3 years.', 'the form says what Set would write');
  await set(tab);
  assert.deepEqual(
    await entered(tab).then((v) => v.exceptions.map(([d]) => d).filter((d) => d > day(2027, 1, 1))),
    [day(2027, 7, 4), day(2028, 7, 4), day(2029, 7, 4)],
    'three plain days, one a year, and nothing else in the stored calendar',
  );
  const years = tab.locator(`${PART.exceptions} select`);
  assert.deepEqual(await years.locator('option').allTextContents(), ['2026', '2027', '2028', '2029'], 'the year list holds every year written');
  assert.deepEqual(await lines(tab, PART.exceptions), [
    `New Year, ${await dates(tab, day(2027, 1, 1))} | Day off | Edit | Remove`,
    `Founders Day, ${await dates(tab, day(2027, 7, 4))} | Day off | Edit | Remove | Remove every year`,
  ], 'only a day of a repeat offers Remove every year');

  // One year of the repeat, by turning the repeat off in its own form.
  await years.selectOption('2028');
  await tab.click(`button[aria-label="Edit Founders Day, ${await dates(tab, day(2028, 7, 4))}"]`);
  const one = formOf(tab);
  assert.deepEqual(await one.getByRole('checkbox', { name: 'Every year' }).isChecked(), true, 'the form of a repeat opens on the whole repeat');
  assert.equal(await one.getByRole('spinbutton', { name: 'Until year' }).inputValue(), '2029', 'running to the last year it holds');
  await one.getByRole('checkbox', { name: 'Every year' }).uncheck();
  await one.getByLabel('Name').fill('Founders morning');
  await set(tab);
  assert.deepEqual(
    await entered(tab).then((v) => v.exceptionNames.filter(([d]) => d >= day(2027, 7, 4)).map(([, name]) => name)),
    ['Founders Day', 'Founders morning', 'Founders Day'],
    'the repeat off, Set writes the one year it shows',
  );

  // Every year, by the second button of the row.
  await years.selectOption('2027');
  await tab.click(`button[aria-label="Remove every year Founders Day, ${await dates(tab, day(2027, 7, 4))}"]`);
  assert.deepEqual(
    await entered(tab).then((v) => v.exceptions.map(([d]) => d)),
    [day(2026, 12, 24), day(2026, 12, 25), day(2027, 1, 1), day(2028, 7, 4)],
    'the two days still named Founders Day go, and the year that left the repeat stays',
  );
  assert.deepEqual(await lines(tab, PART.exceptions), [`New Year, ${await dates(tab, day(2027, 1, 1))} | Day off | Edit | Remove`], 'one day alone has no Remove every year');
  await tab.done();
});
