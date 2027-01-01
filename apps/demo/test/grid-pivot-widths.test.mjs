// The pivot of test/grid-rows-fixture (`?case=pivot`): `pivotResize` by pointer and by keyboard, its widths read and
// restored, through the four wrappers, and the running total and the app's own aggregate on screen and in the panel.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frames, open, skip, WRAPPERS } from './grid-rows.mjs';

const head = (tab, k) => tab.locator('.fs-grid-head').last().locator('[role=columnheader]').nth(k);
const width = async (tab, k) => Math.round((await head(tab, k).boundingBox()).width);
const widths = (tab) => tab.evaluate(() => Object.fromEntries(window.grid.getColumnState().columns.map((c) => [c.id, c.width])));
const drag = async (tab, k, dx) => {
  const box = await head(tab, k).locator('.fs-grid-resizer').boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await tab.mouse.move(x, y);
  await tab.mouse.down();
  await tab.mouse.move(x + dx, y, { steps: 4 });
  await tab.mouse.up();
  await frames(tab);
};

for (const wrapper of WRAPPERS)
  for (const dir of ['', 'rtl'])
    test(`${wrapper}${dir && `, ${dir}`}: a pivot column takes the width the user drags, and a saved state gives it back`, { skip }, async () => {
      const tab = await open('pivot', dir, wrapper);
      const was = await width(tab, 2);
      await drag(tab, 2, dir ? -60 : 60);
      assert.equal(await width(tab, 2), was + 60);
      const saved = await tab.evaluate(() => JSON.parse(JSON.stringify(window.grid.getColumnState())));
      assert.deepEqual(saved.sort, [], 'a drag of the grip sorts nothing');
      await tab.evaluate((s) => window.grid.setColumnState({ ...s, columns: [] }), saved);
      await frames(tab);
      assert.equal(await width(tab, 2), was);
      await tab.evaluate((s) => window.grid.setColumnState(s), saved);
      await frames(tab);
      assert.equal(await width(tab, 2), was + 60);
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });

test('the keyboard and the column menu set a width, Escape gives it back, and a filter keeps it for later', { skip }, async () => {
  const tab = await open('pivot');
  const was = await width(tab, 1);
  await head(tab, 1).focus();
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.getByRole('menuitem', { name: 'Resize with keyboard' }).click();
  await tab.keyboard.press('ArrowRight');
  await frames(tab);
  const wide = await width(tab, 1);
  assert.ok(wide > was);
  await tab.keyboard.press('Escape');
  await frames(tab);
  assert.equal(await width(tab, 1), was);
  assert.equal(await tab.getByRole('menuitem', { name: /Hide|Manage|Move/ }).count(), 0);
  await drag(tab, 1, 50);
  const set = await widths(tab);
  const id = Object.keys(set)[1];
  const filter = (filters) => tab.evaluate((filters) => window.grid.setColumnState({ ...window.grid.getColumnState(), filters }), filters);
  await filter({ due: { kind: 'date', from: '2026-02-01' } });
  await frames(tab);
  assert.equal((await widths(tab))[id], was + 50);
  await filter({});
  await frames(tab);
  assert.equal(await width(tab, 1), was + 50);
  await head(tab, 1).locator('.fs-grid-resizer').dblclick();
  await frames(tab);
  assert.notEqual(await width(tab, 1), was + 50);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('without the option a pivot has no grip and no width items', { skip }, async () => {
  const tab = await open('pivot', 'fixed');
  assert.equal(await tab.locator('.fs-grid-resizer').count(), 0);
  await head(tab, 1).focus();
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await tab.getByRole('menuitem').allTextContents(), ['Sort ascending', 'Sort descending', 'Pin to left', 'Pin to right']);
  await tab.close();
});

test('the cells show the running total and the own aggregate, and with `moreValues` the panel offers both where they apply', { skip }, async () => {
  const tab = await open('pivot', 'panel&more');
  const rows = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]')].map((r) => [...r.children].slice(0, 3).map((c) => c.textContent)));
  assert.deepEqual(rows, [['Ann', '1', '0'], ['Bob', '3', '0'], ['Cat', '6', '0']]);
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-foot [role=gridcell],.fs-grid-foot [role=rowheader]')].slice(0, 3).map((c) => c.textContent)), ['Total', '6', '2']);
  const values = tab.locator('#panel [role=listbox]').last().locator('[role=option]');
  assert.deepEqual((await values.allTextContents()).map((t) => t.trim()), ['Cost Sum running total down', 'Cost Own formula']);
  await values.nth(1).click();
  await tab.keyboard.press('Enter');
  const box = (name) => tab.getByRole('dialog').getByLabel(name);
  assert.deepEqual(await box('Show as').locator('option').allTextContents(), ['Value', '% of total', '% of row', '% of column']);
  await box('Summarize by').selectOption('sum');
  assert.deepEqual((await tab.evaluate(() => window.pivot.values))[1], { column: 'cost', fn: 'sum' });
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('without `moreValues` the panel offers neither, and a value that is one keeps its text and its choice', { skip }, async () => {
  const tab = await open('pivot', 'panel');
  const values = tab.locator('#panel [role=listbox]').last().locator('[role=option]');
  assert.deepEqual((await values.allTextContents()).map((t) => t.trim()), ['Cost Sum running total down', 'Cost Own formula']);
  const box = (name) => tab.getByRole('dialog').getByLabel(name);
  const options = (name) => box(name).locator('option').allTextContents();
  await values.nth(0).click();
  await tab.keyboard.press('Enter');
  assert.deepEqual(await options('Summarize by'), ['Sum', 'Average', 'Min', 'Max', 'Count', 'Distinct count']);
  assert.deepEqual(await options('Show as'), ['Value', '% of total', '% of row', '% of column', 'running total down']);
  assert.equal(await box('Show as').inputValue(), 'running-total-down');
  await box('Show as').selectOption('value');
  assert.deepEqual(await options('Show as'), ['Value', '% of total', '% of row', '% of column', 'running total down'], 'the dialog stays as it opened');
  await tab.keyboard.press('Escape');
  await values.nth(1).click();
  await tab.keyboard.press('Enter');
  assert.equal(await box('Summarize by').inputValue(), 'own');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
