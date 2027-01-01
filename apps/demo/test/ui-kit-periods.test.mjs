// A DatePicker and a Calendar of weeks, and a MonthPicker of quarters, on ui-times-<framework>.html.
import assert from 'node:assert/strict';
import { loadAxe, settle } from './ui-basics-page.mjs';
import { suite } from './ui-kit-suite.mjs';

const ELSEWHERE = 'ui-kit-times runs it on this page';
const SKIP = Object.fromEntries(['has no accessibility violation', 'every control has a name', 'right to left does not make the page wider', 'forced colors have no accessibility violation'].map((name) => [name, ELSEWHERE]));

const sent = (page) => page.evaluate(() => Object.fromEntries(new FormData(document.querySelector('#periods'))));
const said = (page, name) => page.evaluate((name) => window.log.filter((one) => one.startsWith(`${name}=`)).map((one) => one.slice(name.length + 1)), name);
const field = (page, name) => page.getByRole('group', { name, exact: true }).first();
const label = (page, name) => field(page, name).locator('xpath=..').locator('.fs-date-week').textContent();
const grid = (page, name) => page.getByRole('dialog', { name: `Choose ${name} date`, exact: true });
const press = async (page, ...keys) => {
  for (const key of keys) await page.keyboard.press(key);
  await settle(page);
};
const day = (iso) => `[data-day="${Date.parse(iso) / 86_400_000}"]`;
const focused = (page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label'));

const SCENARIOS = {
  async 'a week starts and is numbered as the locale says, at the turn of the year'(page) {
    const { us, iso, open, quarter } = await sent(page);
    assert.deepEqual({ us, iso, open, quarter }, { us: '2026-12-27', iso: '2026-12-28', open: '2026-12-28', quarter: '2026-10' });
    assert.equal(await label(page, 'US week'), 'Week 1, 2027');
    assert.equal(await label(page, 'ISO week'), 'Week 53, 2026');
  },
  async 'a press on a day or on a number takes the whole week'(page) {
    await page.getByRole('button', { name: 'Choose ISO week date', exact: true }).click();
    const dialog = grid(page, 'ISO week');
    assert.equal(await dialog.locator('[aria-selected=true]').count(), 4, 'the days of the week that December shows');
    await dialog.getByRole('button', { name: 'Next month' }).click();
    assert.equal(await dialog.locator('[aria-selected=true]').count(), 3, 'and those of January');
    await loadAxe(page);
    const wrong = await page.evaluate(async () => (await window.axe.run('#periods', { resultTypes: ['violations'] })).violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`));
    assert.deepEqual(wrong, []);
    assert.equal(await dialog.locator('[data-day][aria-disabled=true]').count(), 14, 'the weeks after the one that holds max');
    await dialog.locator(day('2027-01-10')).click();
    await settle(page);
    assert.deepEqual(await said(page, 'iso'), ['2027-01-04']);
    assert.equal(await label(page, 'ISO week'), 'Week 1, 2027');

    await page.getByRole('button', { name: 'Choose US week date', exact: true }).click();
    await grid(page, 'US week').getByRole('rowheader', { name: 'Week 50' }).click();
    await settle(page);
    assert.equal((await sent(page)).us, '2026-12-06');
  },
  async 'the keys go by day and Enter takes the week'(page) {
    await field(page, 'US week').getByRole('spinbutton').first().focus();
    await press(page, 'Alt+ArrowDown');
    await press(page, 'ArrowDown', 'ArrowRight');
    assert.equal(await focused(page), 'Monday, January 4, 2027');
    await press(page, 'Enter');
    assert.equal((await sent(page)).us, '2027-01-03');
    assert.equal(await label(page, 'US week'), 'Week 2, 2027');
    await page.getByRole('group', { name: 'Open week' }).locator(day('2026-12-17')).click();
    await settle(page);
    assert.deepEqual(await said(page, 'open'), ['2026-12-14']);
  },
  async 'a typed day goes to the first day of its week on Enter and on leaving'(page) {
    const part = field(page, 'ISO week').getByRole('spinbutton').first();
    await part.click();
    await page.keyboard.type('24');
    assert.deepEqual((await said(page, 'iso')).at(-1), '2026-12-21');
    await press(page, 'Enter');
    assert.equal((await sent(page)).iso, '2026-12-21', 'what the form sends');
    assert.equal(await part.inputValue(), '21');
    await part.click();
    await page.keyboard.type('10');
    await page.locator('#search input').first().focus();
    await settle(page);
    assert.equal(await part.inputValue(), '07');
  },
  async 'the up and down arrows on the day go by a week, over the end of a year'(page) {
    const part = field(page, 'US week').getByRole('spinbutton', { name: /^day/ });
    await part.focus();
    await press(page, 'ArrowUp');
    assert.equal(await part.inputValue(), '03');
    assert.equal((await sent(page)).us, '2027-01-03');
    assert.equal(await label(page, 'US week'), 'Week 2, 2027');
    await press(page, 'ArrowDown', 'ArrowDown');
    assert.deepEqual(await said(page, 'us'), ['2027-01-03', '2026-12-27', '2026-12-20']);
    await page.keyboard.type('16');
    await part.focus();
    await press(page, 'ArrowUp');
    assert.equal(await part.inputValue(), '20', 'from the first day of the week typed');
  },
  async 'a MonthPicker of quarters'(page) {
    const box = page.getByRole('combobox', { name: 'Quarter', exact: true });
    assert.equal(await box.textContent(), 'Q4 2026');
    await box.click();
    await settle(page);
    assert.equal(await focused(page), 'Q4 2026');
    assert.equal(await page.locator('#periods .is-quarters [role=gridcell]').count(), 4);
    await press(page, 'ArrowRight', 'ArrowDown');
    assert.equal(await focused(page), 'Q3 2027', 'over the turn of the year');
    assert.equal(await page.locator(':focus').getAttribute('aria-disabled'), 'true', 'after the quarter that holds max');
    await press(page, 'ArrowLeft', 'Enter');
    assert.deepEqual(await said(page, 'quarter'), ['2027-04']);
    assert.equal(await box.textContent(), 'Q2 2027');
  },
};

suite('times', { SCENARIOS, SKIP });
