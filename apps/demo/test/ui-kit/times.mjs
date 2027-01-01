// Scenarios of ui-times-<framework>.html.
import assert from 'node:assert/strict';
import { focusName, loadAxe, settle } from '../ui-basics-page.mjs';

const log = (page, name) => page.evaluate((name) => window.log.filter((one) => one.startsWith(`${name}=`)).map((one) => one.slice(name.length + 1)), name);
const last = async (page, name) => (await log(page, name)).at(-1);
/** Waits until `read` gives `wanted`. */
async function becomes(read, wanted, what) {
  let now;
  for (const end = Date.now() + 4000; Date.now() < end; await new Promise((done) => setTimeout(done, 40))) {
    now = await read();
    if (JSON.stringify(now) === JSON.stringify(wanted)) return;
  }
  assert.deepEqual(now, wanted, what);
}
const said = (page, name, wanted, what) => becomes(() => last(page, name), wanted, what ?? `${name} reported`);
const keys = async (page, ...all) => {
  for (const key of all) {
    await page.keyboard.press(key);
    await settle(page);
  }
};
/** What the form would send now, by name. */
const sent = (page) => page.evaluate(() => Object.fromEntries(new FormData(document.querySelector('#times'))));
const sends = (page, name, wanted, what) => becomes(async () => (await sent(page))[name] ?? null, wanted, what ?? `the form sends ${name}`);

// TimePicker, DateTimePicker
/** The parts of a time or a date that are typed, in order. */
const parts = (page, name) => page.getByRole('group', { name, exact: true }).first().getByRole('spinbutton');
/** The time as it stands in the box. */
const shown = (page, name) => parts(page, name).evaluateAll((all) => all.map((one) => one.value).join(' '));
const shows = (page, name, wanted, what) => becomes(() => shown(page, name), wanted, what ?? `${name} shows`);
const opener = (page, name) => page.getByRole('button', { name: `Choose ${name}`, exact: true });
const openList = async (page, name) => {
  await opener(page, name).click();
  await list(page, name).waitFor({ timeout: 3000 });
  await settle(page);
};
const list = (page, name) => page.getByRole('listbox', { name: `Choose ${name}`, exact: true });
const isOpen = (page, name) => list(page, name).isVisible();
const times = (page, name, only = '') => list(page, name).locator(`[role=option]${only}`).evaluateAll((all) => all.filter((one) => one.checkVisibility()).map((one) => one.textContent.replace(/\s/g, ' ')));
const active = (page, name) => list(page, name).evaluate((el) => document.getElementById(el.getAttribute('aria-activedescendant')).textContent.replace(/\s/g, ' '));
const time = (page, name, text) => list(page, name).getByRole('option', { name: new RegExp(`^${text.replace(' ', '\\s')}$`) });

// MonthPicker
const month = (page, name) => page.getByRole('combobox', { name, exact: true });
const months = (page, name) => page.getByRole('dialog', { name: `Choose ${name}`, exact: true });
const monthOf = (page, name) => month(page, name).textContent();
const onMonth = (page, name) => becomes(() => page.evaluate(() => document.activeElement?.getAttribute('aria-label')), name, 'focus');

const dialog = (page) => page.getByRole('dialog', { name: 'Plan' });
const openDialog = async (page) => {
  await page.getByRole('button', { name: 'Open dialog' }).click();
  await dialog(page).waitFor({ timeout: 3000 });
  await settle(page);
};

// VirtualScroller
const lines = (page) => page.getByRole('list', { name: 'Lines' });
/** The number of the first and the last row in view, and how far each is from the edge of the box. */
const window_ = (page) =>
  lines(page).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const rows = [...el.querySelectorAll('[role=listitem]')].map((row) => [Number(row.getAttribute('aria-posinset')), row.getBoundingClientRect()]).filter(([, r]) => r.bottom > box.top + 1 && r.top < box.bottom - 1);
    rows.sort(([a], [b]) => a - b);
    return { first: rows[0]?.[0], top: Math.round(rows[0]?.[1].top - box.top), last: rows.at(-1)?.[0], bottom: Math.round(rows.at(-1)?.[1].bottom - box.bottom) };
  });

/** A rule beyond WCAG that wants more than the `title` a SearchInput without a label is named by. A label or an aria-label wins over it. */
const TITLED = 'a SearchInput nobody named is named by its title; the first scenario runs every other rule';
export const SKIP = { 'has no accessibility violation': TITLED, 'forced colors have no accessibility violation': TITLED };

export const SCENARIOS = {
  async 'no accessibility violation apart from the search box named by its title'(page, { browserName }) {
    await loadAxe(page);
    const run = () =>
      page.evaluate(async () => {
        const { violations } = await window.axe.run({ resultTypes: ['violations'], rules: { region: { enabled: false } } });
        const allowed = (id, target) => id === 'label-title-only' && document.querySelector(target).matches('input[type=search][title=Search]:not([aria-label])');
        return violations.flatMap(({ id, nodes }) => nodes.map((node) => node.target.join(' ')).filter((target) => !allowed(id, target)).map((target) => `${id}: ${target}`));
      });
    assert.deepEqual(await run(), []);
    if (browserName !== 'chromium') return;
    await page.emulateMedia({ forcedColors: 'active' });
    await settle(page);
    assert.deepEqual(await run(), [], 'in forced colors');
  },

  async 'time: typed part by part, reported and sent'(page) {
    await page.click('label[for=start]');
    await page.keyboard.type('0215p');
    await said(page, 'start', '14:15');
    await sends(page, 'start', '14:15');
    await shows(page, 'Start', '02 15 PM');
    await keys(page, 'Shift+Tab', 'ArrowUp');
    await said(page, 'start', '14:16', 'an arrow key moves a part');
  },

  async 'a press beside the parts goes to the nearest one'(page) {
    const all = parts(page, 'Start');
    const at = async (n, x, y) => {
      const box = await all.nth(n).boundingBox();
      await page.mouse.click(box.x + box.width / 2 + x, box.y + y);
      await becomes(() => all.nth(n).evaluate((el) => el === document.activeElement), true, `part ${n}`);
    };
    await at(1, 0, -6);
    await at(0, -24, 0);
    await at(2, 40, 6);
  },

  async 'time: a part-typed one is held back and says so'(page) {
    await parts(page, 'Opens').first().click();
    await page.keyboard.type('09');
    await page.locator('#search input').first().focus();
    await settle(page);
    assert.equal((await sent(page)).opens, undefined);
    assert.equal(await parts(page, 'Opens').first().evaluate((el) => el.closest('form').checkValidity()), false);
  },

  async 'time: a value the app keeps comes back'(page) {
    await parts(page, 'Frozen time').first().click();
    await page.keyboard.type('1130');
    await said(page, 'frozen', '11:30');
    await page.locator('#search input').first().focus();
    await shows(page, 'Frozen time', '08 00 AM');
  },

  async 'time: the list holds what can be picked, lunch is off'(page) {
    await openList(page, 'Office hours');
    const all = await times(page, 'Office hours');
    assert.deepEqual([all[0], all.at(-1), all.length], ['9:00 AM', '6:00 PM', 37].map((one) => (typeof one === 'string' && /^0/.test(all[0]) ? `0${one}` : one)));
    assert.equal((await times(page, 'Office hours', '[aria-disabled=true]')).length, 4, 'a quarter each from 12:00 to 12:45');
    await time(page, 'Office hours', '12:15 PM').click({ force: true });
    await settle(page);
    assert.ok(await isOpen(page, 'Office hours'), 'a time that is off picks nothing');
    assert.deepEqual(await log(page, 'office'), []);
    await time(page, 'Office hours', '10:15 AM').click();
    await said(page, 'office', '10:15');
    await becomes(() => isOpen(page, 'Office hours'), false);
    await sends(page, 'office', '10:15');
  },

  async 'time: typing in a cut list goes to the best time in it'(page) {
    await openList(page, 'Office hours');
    for (const [typed, wanted] of [
      ['2', /^0?2:00 PM$/],
      ['1', /^10:00 AM$|^0?1:00 PM$/],
      ['3p', /^0?3:00 PM$/],
      ['1130', /^11:30 AM$/],
    ]) {
      // A word starts anew after a second without a key.
      await page.waitForTimeout(1050);
      await page.keyboard.type(typed);
      await settle(page);
      assert.match(await active(page, 'Office hours'), wanted, `after ${typed}`);
    }
    await page.keyboard.press('Enter');
    await said(page, 'office', '11:30');
    await page.keyboard.press('Alt+ArrowDown');
  },

  async 'time: the keys of the list stay inside its limits'(page) {
    await openList(page, 'Office hours');
    await keys(page, 'Home');
    assert.match(await active(page, 'Office hours'), /^0?9:00 AM$/);
    await keys(page, 'ArrowUp');
    assert.match(await active(page, 'Office hours'), /^0?9:00 AM$/);
    await keys(page, 'End', 'ArrowDown');
    assert.match(await active(page, 'Office hours'), /^0?6:00 PM$/);
    await keys(page, 'Escape');
    await becomes(() => isOpen(page, 'Office hours'), false);
    assert.deepEqual(await log(page, 'office'), []);
    assert.equal(await focusName(page), 'button:Choose Office hours', 'focus goes back');
  },

  async 'time: a night shift runs past midnight'(page) {
    await openList(page, 'Night shift');
    const all = (await times(page, 'Night shift')).map((one) => one.replace(/^0/, ''));
    assert.deepEqual([all.includes('12:00 AM'), all.includes('6:00 AM'), all.includes('10:00 PM'), all.includes('11:30 PM')], [true, true, true, true]);
    assert.deepEqual([all.includes('6:30 AM'), all.includes('12:00 PM'), all.includes('9:30 PM')], [false, false, false]);
    await page.keyboard.press('Escape');
    await parts(page, 'Night shift').first().click();
    await page.keyboard.type('1200p');
    await page.locator('#times').getByText('This time is not available').waitFor({ timeout: 2000 });
  },

  async 'time: seconds are shown, typed and sent'(page) {
    assert.equal(await parts(page, 'Lap').count(), 3);
    assert.equal((await sent(page)).lap, '00:01:30');
    await parts(page, 'Lap').nth(2).click();
    await page.keyboard.type('00');
    await said(page, 'lap', '00:01:00');
    await sends(page, 'lap', '00:01:00', 'a full minute keeps its seconds');
  },

  async 'time: the clock is set by its hands and the keys'(page) {
    await opener(page, 'Alarm').click();
    const clock = page.getByRole('dialog', { name: 'Choose Alarm' });
    const hours = clock.getByRole('slider').first();
    await hours.waitFor({ timeout: 3000 });
    assert.match(await hours.getAttribute('aria-valuetext'), /7:00/);
    await hours.focus();
    await keys(page, 'ArrowUp');
    assert.match(await hours.getAttribute('aria-valuetext'), /8:00/);
    await clock.getByRole('slider').nth(1).focus();
    await keys(page, 'ArrowUp', 'Enter');
    await shows(page, 'Alarm', '08 01 AM');
    await becomes(() => clock.isVisible(), false);
  },

  async 'time: in a right-to-left page the parts still run left to right'(page) {
    await parts(page, 'RTL time').first().focus();
    await keys(page, 'ArrowRight', 'ArrowUp');
    await shows(page, 'RTL time', '09 01 AM');
  },

  async 'time: the cross empties it, a required one then stops the form'(page) {
    await page.getByRole('button', { name: 'Clear Start', exact: true }).click();
    await said(page, 'start', 'null');
    await sends(page, 'start', null);
    assert.equal(await page.getByRole('button', { name: 'Clear Start', exact: true }).isVisible(), false);
    assert.equal(await page.getByRole('button', { name: 'Clear Typed only' }).isVisible(), false, 'clearable={false}');
    await page.getByRole('button', { name: 'Send', exact: true }).first().click();
    await settle(page);
    assert.deepEqual(await log(page, 'form'), []);
    await becomes(() => parts(page, 'Start').first().evaluate((el) => el === document.activeElement), true, 'focus on the missing one');
  },

  async 'time: a preset sets it, one past the limit is off'(page) {
    const open = opener(page, 'Preset time');
    await open.click();
    const presets = page.getByRole('listbox', { name: 'Preset time shortcuts' });
    await presets.waitFor({ timeout: 3000 });
    assert.equal(await presets.getByRole('option', { name: 'Closing' }).getAttribute('aria-disabled'), 'true');
    await presets.getByRole('option', { name: 'Noon' }).click();
    await shows(page, 'Preset time', '12 00 PM');
  },

  async 'time: read-only and disabled take no edit, only read-only is sent'(page) {
    const form = await sent(page);
    assert.equal(form.fixed, '09:00');
    assert.equal(form.off, undefined);
    await parts(page, 'Read-only time').first().focus();
    await page.keyboard.type('1');
    assert.equal(await shown(page, 'Read-only time'), '09 00 AM');
    assert.ok(await parts(page, 'Disabled time').first().isDisabled());
    assert.equal(await page.getByRole('button', { name: 'Clear Read-only time' }).count(), 0);
  },

  async 'a reset puts the first values back and the app hears it'(page) {
    const before = await sent(page);
    await parts(page, 'Start').first().click();
    await page.keyboard.type('1145a');
    await parts(page, 'Lap').first().click();
    await page.keyboard.type('050505');
    await month(page, 'Report month').click();
    await months(page, 'Report month').getByRole('gridcell', { name: /^(January|December) /, disabled: false }).last().click();
    await said(page, 'start', '11:45');
    await sends(page, 'lap', '05:05:05');
    assert.ok((await sent(page)).report);
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await said(page, 'start', '09:30');
    await said(page, 'report', 'null');
    await becomes(() => sent(page), before);
  },

  async 'a Field names the time, the date with a time and the month'(page) {
    const field = page.locator('#times');
    assert.equal(await field.getByRole('group', { name: 'Opens' }).count() > 0, true);
    assert.equal(await field.getByRole('group', { name: 'Reminder' }).count() > 0, true);
    assert.equal(await month(page, 'Expiry').count(), 1);
    assert.equal(await month(page, 'Expiry').getAttribute('aria-required'), 'true');
    await page.locator('label', { hasText: 'Expiry' }).click();
    // A press on the label of a button presses the button.
    await months(page, 'Expiry').waitFor({ timeout: 2000 });
  },

  async 'a control in a Field that has the name sends the whole value, and an unopened calendar holds nothing up'(page) {
    const form = page.locator('#fields');
    const values = () => page.evaluate(() => {
      const data = new FormData(document.querySelector('#fields'));
      return Object.fromEntries([...new Set(data.keys())].map((name) => [name, data.getAll(name)]));
    });
    const send = () => form.getByRole('button', { name: 'Send the fields' }).click();
    assert.deepEqual(await values(), {}, 'nothing while empty');
    await send();
    await becomes(() => form.getByText('This field is required').count(), 7, 'every field says so');
    const type = async (name, text) => {
      await parts(page, name).first().click();
      await page.keyboard.type(text);
    };
    await type('Ship by', '03022026');
    await type('Stay start', '03022026');
    await type('Stay end', '03062026');
    await type('Doors', '090000a');
    await type('Call', '030220260930a');
    await month(page, 'Paid in').click();
    await months(page, 'Paid in').getByRole('gridcell').first().click();
    await form.getByRole('gridcell', { name: / 15[^\d]/ }).first().click();
    await form.getByRole('combobox', { name: 'Who' }).fill('In');
    await page.keyboard.press('Enter');
    const now = await values();
    const [paid, off] = [now.paid?.[0], now.off?.[0]];
    assert.match(paid ?? '', /^\d{4}-01$/);
    assert.match(off ?? '', /^\d{4}-\d{2}-15$/);
    const wanted = { ship: ['2026-03-02'], stay: ['2026-03-02', '2026-03-06'], doors: ['09:00:00'], call: ['2026-03-02T09:30'], paid: [paid], off: [off], who: ['ines'] };
    assert.deepEqual(now, wanted);
    await send();
    await becomes(async () => JSON.parse((await last(page, 'fields')) ?? 'null'), { ...Object.fromEntries(Object.entries(wanted).map(([name, all]) => [name, all[0]])), stay: wanted.stay, who: ['ines'], team: [] }, 'the form was sent, a list for those that take several');
  },

  async 'date and time: a day leads to the times, both make the value'(page) {
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
    await opener(page, 'Meeting date').click();
    const day = (n) => page.locator('[popover]:popover-open').getByRole('gridcell', { name: n }).first();
    await day(/December 28/).click();
    await becomes(() => page.evaluate(() => document.activeElement.getAttribute('role')), 'listbox', 'focus on the times');
    await said(page, 'meeting', '2026-12-28T10:00', 'the first time that can be picked that day');
    assert.deepEqual(await log(page, 'meeting'), ['2026-12-28T10:00'], 'one pick is one report');
    const off = (await times(page, 'Meeting time', '[aria-disabled=true]')).map((one) => one.replace(/^0/, ''));
    assert.ok(off.includes('9:30 AM') && !off.includes('10:00 AM'), 'early on that day alone');
    await keys(page, 'ArrowDown', 'Enter');
    await said(page, 'meeting', '2026-12-28T10:30');
    await sends(page, 'meeting', '2026-12-28T10:30');
    await becomes(() => page.locator('[popover]:popover-open').count(), 0);
    await opener(page, 'Meeting date').click();
    await becomes(() => day(/December 28/).getAttribute('aria-selected'), 'true', 'opened again on the day');
    assert.match(await list(page, 'Meeting time').locator('[aria-selected=true]').textContent(), /10:30/);
  },

  async 'date and time: limits and days off hold for typing too'(page) {
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
    await parts(page, 'Meeting').first().click();
    await page.keyboard.type('122620261000a');
    await said(page, 'meeting', '2026-12-26T10:00');
    await page.locator('#times').getByText('This date and time is not available').waitFor({ timeout: 2000 });
    await page.getByRole('button', { name: 'Clear Meeting' }).click();
    await becomes(() => page.locator('#times').getByText('This date and time is not available').count(), 0);
    await opener(page, 'Meeting date').click();
    const open = page.locator('[popover]:popover-open');
    assert.equal(await open.getByRole('gridcell', { name: /December 26/ }).first().getAttribute('aria-disabled'), 'true', 'a Saturday');
    assert.equal(await open.getByRole('gridcell', { name: /December 18/ }).first().getAttribute('aria-disabled'), 'true', 'before the first');
  },

  async 'date and time: seconds are sent on a full minute'(page) {
    assert.equal((await sent(page)).logged, '2026-12-24T08:00:00');
    assert.equal((await sent(page)).due, '2026-12-24T14:00');
  },

  async 'date and time: a limit that is a day alone takes the whole day'(page) {
    const refused = () => page.locator('#times').getByText('This date and time is not available').count();
    for (const [typed, value, bad] of [['122220261130p', '2026-12-22T23:30', 0], ['122320260100a', '2026-12-23T01:00', 1], ['122120261200a', '2026-12-21T00:00', 0], ['122020261130p', '2026-12-20T23:30', 1]]) {
      await parts(page, 'Whole days').first().click();
      await page.keyboard.type(typed);
      await said(page, 'whole', value);
      await becomes(refused, bad, `${value} refused`);
    }
  },

  async 'a value in another form is no value, so no wrong time is shown'(page) {
    for (const name of ['In UTC', 'With words']) {
      assert.equal(await page.getByRole('button', { name: `Clear ${name}`, exact: true }).isVisible(), false, `${name} shows a value`);
      assert.doesNotMatch(await shown(page, name), /\d/);
    }
  },

  async 'month: the arrow keys move, a page key turns the year, Enter picks'(page) {
    await month(page, 'Billing month').focus();
    await keys(page, 'ArrowDown');
    await onMonth(page, 'December 2026');
    await keys(page, 'ArrowLeft');
    await onMonth(page, 'November 2026');
    await keys(page, 'ArrowUp');
    await onMonth(page, 'August 2026');
    await keys(page, 'PageDown');
    await onMonth(page, 'August 2027');
    await keys(page, 'End', 'ArrowRight');
    await onMonth(page, 'January 2028');
    await keys(page, 'Enter');
    await said(page, 'month', '2028-01');
    await sends(page, 'month', '2028-01');
    assert.equal(await focusName(page), 'combobox:Billing month', 'focus goes back');
    assert.equal(await monthOf(page, 'Billing month'), 'January 2028');
  },

  async 'month: right to left turns the keys around'(page) {
    await month(page, 'RTL month').click();
    await onMonth(page, 'December 2026');
    await keys(page, 'ArrowRight');
    await onMonth(page, 'November 2026');
    await keys(page, 'Escape');
    await becomes(() => months(page, 'RTL month').isVisible(), false);
    assert.equal(await focusName(page), 'combobox:RTL month');
  },

  async 'month: the year by its arrows and its list, inside min and max'(page) {
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
    await month(page, 'Report month').click();
    const open = months(page, 'Report month');
    const cell = (name) => open.getByRole('gridcell', { name, exact: true });
    await onMonth(page, 'December 2026');
    assert.ok(await open.getByRole('button', { name: 'Previous year' }).isDisabled(), 'nothing before 2026-03');
    assert.equal(await cell('February 2026').getAttribute('aria-disabled'), 'true');
    assert.equal(await cell('July 2026').getAttribute('aria-disabled'), 'true');
    await cell('July 2026').click({ force: true });
    assert.deepEqual(await log(page, 'report'), []);
    assert.deepEqual(await open.getByRole('combobox', { name: 'Year' }).locator('option').allTextContents(), ['2026', '2027']);
    await open.getByRole('button', { name: 'Next year' }).click();
    assert.equal(await cell('March 2027').getAttribute('aria-disabled'), 'true');
    assert.ok(await open.getByRole('button', { name: 'Next year' }).isDisabled());
    await open.getByRole('combobox', { name: 'Year' }).selectOption('2026');
    await cell('March 2026').click();
    await said(page, 'report', '2026-03');
    await sends(page, 'report', '2026-03');
    await page.getByRole('button', { name: 'Clear Report month' }).click();
    await said(page, 'report', 'null');
    await becomes(() => monthOf(page, 'Report month'), 'Any month', 'the placeholder is back');
  },

  async 'month: the arrow of the last year keeps the focus'(page) {
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
    await month(page, 'Report month').click();
    const next = months(page, 'Report month').getByRole('button', { name: 'Next year' });
    await next.focus();
    await keys(page, 'Enter', 'Enter');
    assert.equal(await next.getAttribute('aria-disabled'), 'true');
    assert.equal(await next.evaluate((el) => el === document.activeElement), true, 'the focus fell to the page');
    assert.equal(await months(page, 'Report month').getByRole('combobox', { name: 'Year' }).inputValue(), '2027');
  },

  async 'month: the years are counted as the language counts them'(page) {
    assert.match(await monthOf(page, 'Thai month'), /2569/);
    assert.equal(await monthOf(page, 'Large month'), 'December 2026');
  },

  async 'month: a value the app keeps comes back, read-only and disabled do not open'(page) {
    await month(page, 'Frozen month').click();
    await months(page, 'Frozen month').getByRole('gridcell', { name: 'September 2026' }).click();
    await said(page, 'frozen-month', '2026-09');
    await becomes(() => monthOf(page, 'Frozen month'), 'June 2026');
    await month(page, 'Read-only month').click();
    await settle(page);
    assert.equal(await months(page, 'Read-only month').isVisible(), false);
    assert.ok(await month(page, 'Disabled month').isDisabled());
    await month(page, 'Monat').click();
    assert.equal(await page.getByRole('button', { name: 'Voriges Jahr' }).isVisible(), true);
  },

  async 'the cross of every picker looks the same'(page) {
    const color = (name) => page.getByRole('button', { name: `Clear ${name}`, exact: true }).evaluate((el) => [getComputedStyle(el).color, el.getBoundingClientRect().width]);
    assert.deepEqual(await color('Billing month'), await color('Start'));
    assert.deepEqual(await color('Billing month'), await color('Due'));
  },

  async 'search: every letter is heard, Enter searches, the cross empties it and keeps focus'(page) {
    const box = page.getByRole('searchbox', { name: 'Find a line' });
    await box.click();
    await page.keyboard.type('ab');
    await said(page, 'query', 'ab');
    assert.deepEqual(await log(page, 'search'), [], 'not before Enter');
    await page.keyboard.press('Enter');
    await said(page, 'search', 'ab');
    await page.locator('#search').getByRole('button', { name: 'Clear search' }).first().click();
    await said(page, 'search', '');
    assert.equal(await box.inputValue(), '');
    assert.equal(await box.evaluate((el) => el === document.activeElement), true, 'focus stays in the box');
    assert.equal(await page.getByRole('button', { name: 'Leeren', exact: true }).count(), 0, 'clearable={false}');
  },

  async 'search: with a delay it runs once, when typing pauses'(page) {
    const box = page.getByRole('searchbox', { name: 'Search', exact: true });
    await box.click();
    await page.keyboard.type('plan');
    await said(page, 'delayed', 'plan');
    await page.keyboard.type('s');
    await page.keyboard.press('Enter');
    await said(page, 'delayed', 'plans');
    await page.waitForTimeout(400);
    assert.deepEqual(await log(page, 'delayed'), ['plan', 'plans'], 'once each');
  },

  async 'search: keys of an input method are not its own'(page) {
    const box = page.getByRole('searchbox', { name: 'Find a line' });
    await box.fill('한');
    await box.evaluate((el) => ['Enter', 'Escape'].forEach((key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, isComposing: true }))));
    await settle(page);
    assert.deepEqual(await log(page, 'search'), []);
    assert.equal(await box.inputValue(), '한');
  },

  async 'in a dialog, Escape clears the search or closes the picker first'(page) {
    await openDialog(page);
    const box = dialog(page).getByRole('searchbox', { name: 'Dialog search' });
    await box.focus();
    await keys(page, 'Escape');
    assert.equal(await box.inputValue(), '');
    assert.ok(await dialog(page).isVisible(), 'the first Escape is the search box’s');
    await month(page, 'Dialog month').click();
    await months(page, 'Dialog month').waitFor({ timeout: 2000 });
    await keys(page, 'Escape');
    await becomes(() => months(page, 'Dialog month').isVisible(), false);
    assert.ok(await dialog(page).isVisible(), 'the second is the picker’s');
    await box.focus();
    await keys(page, 'Escape');
    await becomes(() => dialog(page).isVisible(), false, 'the third closes the dialog');
  },

  async 'in a dialog, the wheel scrolls the list of times'(page) {
    await openDialog(page);
    await openList(page, 'Dialog time');
    const scrolled = () => list(page, 'Dialog time').evaluate((el) => { let box = el; while (box.scrollHeight <= box.clientHeight + 1) box = box.parentElement; return box.scrollTop; });
    const before = await scrolled();
    const { x, y, width, height } = await list(page, 'Dialog time').boundingBox();
    const box = await list(page, 'Dialog time').evaluate((el) => el.closest('[popover]').getBoundingClientRect().toJSON());
    await page.mouse.move(x + width / 2, Math.max(y, box.y) + Math.min(height, box.height) / 2);
    await page.mouse.wheel(0, before > 200 ? -150 : 150);
    await becomes(async () => (await scrolled()) !== before, true);
  },

  async 'split button: the action and the menu, and focus goes back'(page) {
    const group = page.locator('#split').getByRole('group').first();
    await group.getByRole('button', { name: 'Save', exact: true }).click();
    await said(page, 'press', 'save');
    const more = group.getByRole('button', { name: 'More actions' });
    await more.focus();
    await keys(page, 'Enter');
    await page.getByRole('menuitem', { name: 'Save as draft' }).waitFor({ timeout: 2000 });
    await keys(page, 'ArrowDown', 'Enter');
    await said(page, 'menu', 'close');
    await becomes(() => more.evaluate((el) => el === document.activeElement), true, 'after a choice');
    await keys(page, 'Enter', 'Escape');
    await becomes(() => page.getByRole('menuitem').count(), 0);
    await becomes(() => more.evaluate((el) => el === document.activeElement), true, 'after Escape');
    assert.deepEqual(await log(page, 'press'), ['save'], 'the menu does not press the action');
  },

  async 'split button: disabled, busy, or only its menu off'(page) {
    const off = (name) =>
      page.locator('#split').getByRole('group').filter({ hasText: name }).getByRole('button').evaluateAll((all) => all.map((one) => one.disabled || one.getAttribute('aria-disabled') === 'true' || one.getAttribute('aria-busy') === 'true'));
    assert.deepEqual(await off('Menu off'), [false, true]);
    assert.deepEqual(await off('Saving'), [true, true]);
    assert.deepEqual(await off(/^\s*Off/), [true, true]);
    assert.equal(await page.getByRole('button', { name: 'Other ways to send' }).count(), 1);
  },

  async 'skip link: the first Tab shows it, Enter goes to the target'(page) {
    const links = page.getByRole('link', { name: /^Skip to/ });
    const seen = (n) => links.nth(n).evaluate((el) => el.getBoundingClientRect().width > 20);
    assert.equal(await seen(0), false, 'out of sight');
    await links.nth(0).focus();
    assert.equal(await seen(0), true);
    await links.nth(1).focus();
    await page.keyboard.press('Enter');
    await becomes(() => page.evaluate(() => document.activeElement.id), 'search');
    assert.equal(await page.evaluate(() => location.hash), '');
    // Safari's Tab goes past links, so the way on from the target is what is tried.
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.closest('section')?.id), 'search', 'Tab goes on from there');
  },

  async 'color mode: dark, light and system over the preset of the app'(page) {
    const look = () => page.evaluate(() => ({ dark: matchMedia ? getComputedStyle(document.documentElement).colorScheme : '', primary: getComputedStyle(document.documentElement).getPropertyValue('--fs-primary').trim(), bg: getComputedStyle(document.documentElement).getPropertyValue('--fs-bg').trim() }));
    const mode = (name) => page.locator('#mode').getByRole('button', { name, exact: true }).or(page.locator('#mode').getByRole('radio', { name, exact: true })).first();
    await page.emulateMedia({ colorScheme: 'light' });
    const plain = await look();
    await page.evaluate(() => window.setPreset('plum'));
    const light = await look();
    assert.notEqual(light.primary, plain.primary, 'the preset is on');
    await mode('Dark').click();
    await said(page, 'mode', 'dark');
    const dark = await look();
    assert.notEqual(dark.bg, light.bg);
    await mode('Light').click();
    await becomes(look, light, 'light again, still the preset');
    await mode('System').click();
    await said(page, 'mode', 'system');
    await becomes(look, { ...light, dark: (await look()).dark }, 'the system is light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await becomes(async () => (await look()).bg, dark.bg, 'it follows the system');
  },

  async 'color mode: a switch for a part of the page leaves the rest'(page) {
    const bg = (where) => page.evaluate((where) => getComputedStyle(document.querySelector(where)).getPropertyValue('--fs-bg').trim(), where);
    const before = await bg('main');
    await page.locator('#mode').getByText('Dunkel').click();
    await becomes(async () => (await page.evaluate(() => getComputedStyle(document.querySelector('.demo-head') ?? document.body).getPropertyValue('--fs-bg').trim())) !== before, true);
    if (await page.locator('.demo-head').count()) assert.equal(await bg('main'), before);
  },

  async 'scroller: jumps to a row far down and to the last one'(page) {
    await page.getByRole('button', { name: 'Go to 5001' }).click();
    await becomes(async () => { const { first, top } = await window_(page); return [first, top]; }, [5001, 0]);
    assert.deepEqual(await log(page, 'end'), [], 'the end is not near');
    await page.getByRole('button', { name: 'Go to the end' }).click();
    await becomes(async () => { const { last: n, bottom } = await window_(page); return [n, bottom]; }, [10000, 0]);
    await said(page, 'end', '10000');
    assert.deepEqual(await log(page, 'end'), ['10000'], 'once');
    assert.ok((await lines(page).getByRole('listitem').count()) < 60, 'only what is near is in the page');
    assert.equal(await lines(page).getByRole('listitem').last().getAttribute('aria-setsize'), '10000');
  },

  async 'scroller: rows of any height never overlap'(page) {
    const gaps = () =>
      lines(page).evaluate((el) => {
        const rows = [...el.querySelectorAll('[role=listitem]')].map((row) => row.getBoundingClientRect()).sort((a, b) => a.top - b.top);
        return [...new Set(rows.slice(1).map((row, n) => Math.round(row.top - rows[n].bottom)))];
      });
    await becomes(gaps, [4]);
    for (const top of [700, 20000, 19000]) {
      await lines(page).evaluate((el, top) => (el.scrollTop = top), top);
      await settle(page);
      await becomes(gaps, [4], `at ${top}`);
    }
  },

  async 'scroller: the row with focus stays while it is out of view'(page) {
    const first = lines(page).getByRole('button', { name: 'Open line-1', exact: true });
    await first.focus();
    await lines(page).evaluate((el) => (el.scrollTop = 9000));
    await becomes(async () => (await window_(page)).first > 20, true);
    assert.equal(await focusName(page), 'button:Open line-1');
    await page.getByRole('button', { name: 'Go to 5001' }).focus();
    await lines(page).evaluate((el) => (el.scrollTop = 9100));
    await becomes(() => lines(page).getByRole('button', { name: 'Open line-1', exact: true }).count(), 0, 'gone once focus is');
  },

  async 'scroller: a list cut to five rows shows them'(page) {
    await page.getByRole('button', { name: 'Go to 5001' }).click();
    await becomes(async () => (await window_(page)).first, 5001);
    await page.getByRole('button', { name: 'Keep five' }).click();
    await becomes(() => lines(page).getByRole('listitem').evaluateAll((all) => all.map((one) => one.getAttribute('aria-posinset')).join()), '1,2,3,4,5');
    await becomes(async () => { const { last: n, bottom } = await window_(page); return [n, bottom]; }, [5, 0], 'at its new end');
    await said(page, 'end', '5', 'a new end is told');
  },

  async 'scroller: rows that come in above leave the ones in view where they are'(page) {
    await page.getByRole('button', { name: 'Go to 5001' }).click();
    await becomes(async () => { const { first, top } = await window_(page); return [first, top]; }, [5001, 0]);
    // A jump goes on correcting itself for a moment.
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Ten above' }).click();
    await becomes(async () => { const { first, top } = await window_(page); return [first, top]; }, [5011, 0]);
    assert.ok(await lines(page).getByRole('button', { name: 'Open line-5001', exact: true }).isVisible(), 'other rows took their place');
  },

  async 'scroller: the end is told again after a way back'(page) {
    for (const wanted of [['10000'], ['10000', '10000']]) {
      await page.getByRole('button', { name: 'Go to the end' }).click();
      await becomes(async () => (await window_(page)).last, 10000);
      await becomes(() => log(page, 'end'), wanted);
      await lines(page).evaluate((el) => (el.scrollTop = 0));
      await becomes(async () => (await window_(page)).first, 1);
    }
  },

  async 'scroller: the keyboard scrolls it'(page) {
    await lines(page).focus();
    await page.keyboard.press('PageDown');
    await becomes(async () => (await lines(page).evaluate((el) => el.scrollTop)) > 100, true);
  },
};
