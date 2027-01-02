// A file brought in through src/outside/import-file.ts: the match of the columns, the questions, the problems in the
// rows and how they are put right, what is saved and taken back, what is read out, and a file of 50,000 rows.
import assert from 'node:assert/strict';
import { toXlsx } from '@flowact/export';
import { axe, settle } from '../ui-basics-page.mjs';
import { becomes, focused } from '../ui-kit-page.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const heading = (page, name) => page.getByRole('heading', { name, level: 2 });
const give = (page, name, text) => page.locator('input[type=file]').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
const records = (page) => page.evaluate(() => window.store.ids().slice(2).map((id) => window.store.get(id)));
const sample = async (page) => {
  await button(page, /^Try it/).click();
  await heading(page, 'Match the columns of orders.csv').waitFor();
};
const answer = async (page) => {
  await page.getByRole('radio', { name: /April 3, 2026/ }).click();
  await page.getByRole('radio', { name: /after a comma/ }).click();
};
const check = async (page) => {
  await button(page, 'Check the rows').click();
  await heading(page, /^Check the rows/).waitFor();
};
/** WebKit ends the text with a line break. */
const words = async (at) => (await at.innerText()).trim();
const status = (page) => page.locator('.import-line [role=status]').innerText();
const cell = (page, row, column) => page.locator('.import-rows .fs-grid-row:not(.fs-grid-head)').filter({ has: page.locator('[role=gridcell],[role=rowheader]').first().getByText(String(row), { exact: true }) }).locator('[role=gridcell],[role=rowheader]').nth(column);

export const SCENARIOS = {
  async 'a file goes from its columns to records by keys alone, and the focus follows'(page) {
    await sample(page);
    await becomes(() => focused(heading(page, /^Match/)), true);
    assert.equal(await words(page.getByRole('combobox', { name: 'Column for Customer' })), 'CLIENT');
    await settle(page);
    await axe(page, 'the columns');
    for (const group of [/dates in Due/, /numbers in Total/]) {
      await page.getByRole('radiogroup', { name: group }).getByRole('radio').first().focus();
      await page.keyboard.press('Space');
    }
    await button(page, 'Check the rows').focus();
    await page.keyboard.press('Enter');
    await becomes(() => focused(heading(page, /^Check the rows/)), true);
    assert.equal(await status(page), '3 rows of 5 have problems');
    await settle(page);
    await axe(page, 'the rows');
    await button(page, 'Import 2 rows').focus();
    await page.keyboard.press('Enter');
    await becomes(() => focused(heading(page, '2 rows imported')), true);
    await button(page, 'Undo').focus();
    await page.keyboard.press('Enter');
    await becomes(() => focused(heading(page, 'The import was taken back')), true);
    assert.deepEqual(await records(page), []);
  },

  async 'a date and a number with two ways to read them hold the import until the user answers'(page) {
    await sample(page);
    assert.ok(await button(page, 'Check the rows').isDisabled());
    await page.getByText('Say how the dates of Due are written. Say how the numbers of Total are written.').waitFor();
    assert.equal(await page.getByRole('radio', { checked: true }).count(), 0, 'nothing is guessed');
    await answer(page);
    await check(page);
    await button(page, 'Import 2 rows').click();
    await becomes(async () => (await records(page)).map(({ order, due, total, state, paid }) => [order, due, total, state, paid]), [['A-102', '2026-04-03', 1234, 'open', true], ['A-103', '2026-04-05', 2950, 'late', false]]);
  },

  async 'a wrong cell is marked and told in words, and is put right in the table'(page) {
    await sample(page);
    await answer(page);
    await check(page);
    assert.match(await words(cell(page, 5, 1)), /Order: Use a letter.*Status: "paused" is not one of Open, Late, Done/);
    assert.match(await cell(page, 5, 2).getAttribute('class'), /import-wrong/);
    const live = await page.locator('.import-line [role=status]').elementHandle();
    await cell(page, 6, 3).dblclick();
    await page.keyboard.type('Fir & Sons');
    await page.keyboard.press('Enter');
    await becomes(() => status(page), '2 rows of 5 have problems');
    assert.equal(await live.innerText(), '2 rows of 5 have problems', 'the same live region says the new count');
    assert.equal(await words(cell(page, 6, 1)), 'Put right', 'the row stays in the list');
    await button(page, 'Import 3 rows').waitFor();
    // Back and forth keeps what was put right.
    await button(page, 'Back').click();
    await heading(page, /^Match/).waitFor();
    await check(page);
    assert.equal(await status(page), '2 rows of 5 have problems');
  },

  async 'rows with problems stay out until the user says so, and all of it is one undo step'(page) {
    await sample(page);
    await answer(page);
    await check(page);
    const box = page.getByRole('checkbox', { name: 'Also import the 3 rows with problems' });
    assert.equal(await box.getAttribute('aria-checked'), 'false');
    await box.click();
    await button(page, 'Import 5 rows').click();
    await heading(page, '5 rows imported').waitFor();
    const all = await records(page);
    assert.deepEqual([all.length, all[2].due, all[3].order, all[3].customer], [5, null, null, 'Ada Lane']);
    await button(page, 'Undo').click();
    await heading(page, 'The import was taken back').waitFor();
    assert.deepEqual(await records(page), []);
    assert.equal(await button(page, 'Undo').count(), 0);
  },

  async 'another change ends the undo of the import'(page) {
    await sample(page);
    await answer(page);
    await check(page);
    await button(page, /^Import/).first().click();
    await button(page, 'Undo').waitFor();
    await page.evaluate(() => window.store.transact((draft) => draft.update(1, { customer: 'Ada' })));
    await button(page, 'Undo').waitFor({ state: 'detached' });
  },

  async 'the answer of a server leaves the undo of the import, until it takes the records out'(page) {
    const load = (write) => page.evaluate((code) => window.store.transact(new Function('draft', code), { origin: 'load' }), write);
    const run = async () => {
      await sample(page);
      await answer(page);
      await check(page);
      await button(page, 'Import 2 rows').click();
      await button(page, 'Undo').waitFor();
    };
    await run();
    await load("for (const id of window.store.ids().slice(2)) draft.update(id, { customer: 'From the server' })");
    await settle(page);
    await button(page, 'Undo').click({ timeout: 5000 });
    await heading(page, 'The import was taken back').waitFor();
    assert.deepEqual(await records(page), []);
    await button(page, 'Import another file').click();
    await run();
    // The step is gone with its records, so Undo would take back something older.
    await load('for (const id of window.store.ids().slice(2)) draft.remove(id)');
    await button(page, 'Undo').waitFor({ state: 'detached' });
  },

  async 'a column is chosen by hand, and a needed field without one holds the import'(page) {
    await give(page, 'plain.csv', 'Ref,Customer\nB-1,Ada\n');
    await page.getByText('Choose the column for Order.').waitFor();
    await page.getByRole('combobox', { name: 'Column for Order' }).click();
    assert.equal(await page.getByRole('option', { name: 'Customer' }).getAttribute('aria-disabled'), 'true', 'a field has it');
    await page.getByRole('option', { name: 'Ref' }).click();
    await check(page);
    assert.equal(await status(page), 'No problems in 1 row');
  },

  async 'a file that is no table is refused in words, and markup in a cell stays text'(page) {
    await give(page, 'photo.csv', '\u0089PNG\0\0');
    await page.getByText('This is not an Excel (.xlsx) or CSV file.').waitFor();
    await give(page, 'old.csv', 'Order,Customer\nA-1,<img src=x onerror=alert(1)>\nA-2,=1+1\n');
    await heading(page, 'Match the columns of old.csv').waitFor();
    assert.equal(await page.getByText('This is not an Excel').count(), 0);
    await check(page);
    assert.equal(await words(cell(page, 2, 3)), '<img src=x onerror=alert(1)>');
    assert.equal(await words(cell(page, 3, 3)), '=1+1');
  },

  async 'a workbook with two sheets reads the one chosen'(page) {
    const head = ['Order', 'Customer', 'Due', 'Total'];
    const file = await toXlsx({ sheets: [{ name: 'March', rows: [head, ['A-1', 'Ada', { y: 2026, m: 3, d: 4 }, 12.5]] }, { name: 'April', rows: [head, ['A-2', 'Bo', { y: 2026, m: 4, d: 5 }, 7]] }] });
    await page.locator('input[type=file]').setInputFiles({ name: 'orders.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(file) });
    await page.getByRole('combobox', { name: 'Sheet' }).click();
    await page.getByRole('option', { name: 'April' }).click();
    await page.getByText('2026-04-05').waitFor();
    await check(page);
    await button(page, 'Import 1 row').click();
    await becomes(async () => (await records(page)).map(({ order, due, total }) => [order, due, total]), [['A-2', '2026-04-05', 7]]);
  },

  async 'right to left, and at 390 px, the rows stay in the page'(page) {
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await page.setViewportSize({ width: 390, height: 800 });
    await sample(page);
    await answer(page);
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok((await wide()) <= 0);
    await check(page);
    assert.ok((await wide()) <= 0);
    await page.setViewportSize({ width: 1100, height: 800 });
    assert.match(await cell(page, 4, 4).evaluate((el) => getComputedStyle(el).boxShadow), /-3px/);
  },

  async 'a file of 50,000 rows is read and checked while the page stays in use'(page) {
    const rows = Array.from({ length: 50_000 }, (_, i) => `A-${i},Customer ${i % 400},${1 + (i % 12)}/${13 + (i % 15)}/2026,${i % 500 ? `${i}.5` : 'none'},open,yes,Remark ${i}`);
    await page.evaluate(() => {
      window.longest = 0;
      let last = performance.now();
      setInterval(() => {
        const now = performance.now();
        window.longest = Math.max(window.longest, now - last);
        last = now;
      }, 1);
    });
    await give(page, 'large.csv', ['Order,Customer,Due,Total,Status,Paid,Remark', ...rows].join('\n'));
    await heading(page, 'Match the columns of large.csv').waitFor();
    await button(page, 'Check the rows').click();
    await becomes(() => page.locator('.import-line [role=status]').innerText().catch(() => ''), '100 rows of 50,000 have problems');
    // Generous, for a machine under load: the guide has the numbers of a quiet one.
    assert.ok((await page.evaluate(() => window.longest)) < 2000, `${await page.evaluate(() => window.longest)} ms`);
    await button(page, 'Import 49,900 rows').click();
    await heading(page, '49,900 rows imported').waitFor();
    assert.equal((await records(page)).length, 49_900);
  },
};
