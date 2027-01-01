// A table that changes by words (src/outside/view-talk.ts) with a stand-in for the model: what an answer changes, what
// is said and read out, what is left out, the way back by button, and which undo takes back what.
import assert from 'node:assert/strict';
import { axe, settle } from '../ui-basics-page.mjs';
import { heard, listen } from '../ui-kit-inputs-page.mjs';
import { announced, becomes, focused } from '../ui-kit-page.mjs';

const box = (page) => page.getByRole('textbox', { name: 'What to show' });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const ask = async (page, text) => {
  await box(page).fill(text);
  await page.keyboard.press('Enter');
};
const answers = (page) => page.locator('.fs-message:not([data-side=end]):not([aria-busy=true])');
const answered = async (page, text, n = 1) => {
  await ask(page, text);
  await becomes(() => answers(page).count(), n);
};
const said = async (page) => (await answers(page).last().locator('.fs-bubble').first().innerText()).trim().split(/\s*\n\s*/);
const groups = (page) => page.locator('.grid .fs-grid-group').evaluateAll((all) => all.map((one) => one.textContent.trim().replace(/\W.*/, '')).sort());
const rows = (page) => page.locator('.grid [role=treegrid], .grid [role=grid]').getAttribute('aria-rowcount').then(Number);

export const SCENARIOS = {
  async 'late orders of last month by region: the table changes, and the change is said'(page) {
    const before = await rows(page);
    await answered(page, 'Late orders of last month by region');
    assert.deepEqual(await said(page), ['Status: Late', 'Due: Last month', 'Grouped by Region']);
    await becomes(() => groups(page), ['East', 'North', 'South', 'West']);
    assert.ok((await rows(page)) < before);
    assert.ok(await focused(box(page)), 'the next words can follow at once');
    await settle(page);
    await axe(page, 'a change with its undo button');
  },

  async 'the change is read out once, whole, and not while it is on its way'(page) {
    await listen(page);
    await answered(page, 'Late orders of last month by region');
    const told = async () => (await heard(page)).filter((one) => /Grouped by Region/.test(one));
    await becomes(() => told().then((all) => all.length), 1);
    await page.waitForTimeout(400);
    const all = await told();
    assert.equal(all.length, 1, all.join(' / '));
    assert.match(all[0], /Status: Late.*Due: Last month/s);
  },

  async 'the button takes the change back and makes it again, keeps the focus, and says so'(page) {
    const before = await rows(page);
    await answered(page, 'Late orders by region');
    const after = await rows(page);
    await button(page, 'Undo').focus();
    await page.keyboard.press('Enter');
    await becomes(() => rows(page), before);
    assert.ok(await focused(button(page, 'Apply again')));
    assert.match(await announced(page), /Undone/);
    await page.keyboard.press('Enter');
    await becomes(() => rows(page), after);
  },

  async 'a change by hand ends the way back, so it is not undone with it'(page) {
    await answered(page, 'Late orders');
    await button(page, 'Undo').waitFor();
    await page.locator('.grid [role=columnheader]', { hasText: 'Total' }).first().click();
    await button(page, 'Undo').waitFor({ state: 'detached' });
    await answered(page, 'by region', 2);
    assert.deepEqual(await said(page), ['Grouped by Region'], 'the sort by hand and the filter stay');
    assert.equal(await button(page, 'Undo').count(), 1);
  },

  async 'Ctrl or Cmd with Z takes back typing in the box and never the view'(page) {
    await answered(page, 'Late orders by region');
    const after = await rows(page);
    await box(page).focus();
    await page.keyboard.type('abc');
    await page.keyboard.press('ControlOrMeta+z');
    await becomes(async () => (await box(page).inputValue()).length < 3, true);
    await page.locator('.grid [role=columnheader]').first().focus();
    await page.keyboard.press('ControlOrMeta+z');
    await settle(page);
    assert.equal(await rows(page), after);
  },

  async 'what the table does not have is left out and told, and a rule marks cells'(page) {
    await answered(page, 'Sort by price');
    assert.deepEqual(await said(page), ['The table stays as it is.']);
    await page.getByText('Left out: There is no column "price".').waitFor();
    assert.equal(await button(page, 'Undo').count(), 0);
    await answered(page, 'Hide note and mark the largest', 2);
    assert.deepEqual(await said(page), ['Sorted by Total descending', 'Hidden: Note', 'Formatting rule: Total, one of the 5 largest']);
    await becomes(() => page.locator('.grid [data-format=strong]').count().then((n) => n >= 5), true);
  },

  async 'a request can be stopped, and one that fails says so'(page) {
    await ask(page, 'Late orders');
    await page.getByRole('button', { name: /stop/i }).click();
    await becomes(() => said(page), ['Stopped. The table stays as it is.']);
    await ask(page, 'break');
    await becomes(() => said(page), ['No answer came. Try again.']);
  },

  async 'the schema the model gets names the choices of the app and no record, and the view comes back from JSON'(page) {
    const first = await rows(page);
    await answered(page, 'Late orders of last month by region');
    const schema = await page.evaluate(() => JSON.stringify(window.schema));
    assert.match(schema, /\\"late\\" is Late/);
    assert.doesNotMatch(schema, /Ada Lane|O-1\d{3}|Call first/);
    const shown = await rows(page);
    const saved = await page.evaluate(() => JSON.stringify(window.grid().getColumnState()));
    await answered(page, 'All orders', 2);
    await becomes(() => rows(page), first);
    await page.evaluate((state) => window.grid().setColumnState(JSON.parse(state)), saved);
    await becomes(() => rows(page), shown);
  },

  async 'at 390 px the table and the talk stand one over the other'(page) {
    await page.setViewportSize({ width: 390, height: 800 });
    await answered(page, 'Late orders of last month by region');
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
    const [table, talk] = await Promise.all(['.grid', '.talk'].map((at) => page.locator(`.ui-words > ${at}`).boundingBox()));
    assert.ok(table.y + table.height <= talk.y);
  },
};
