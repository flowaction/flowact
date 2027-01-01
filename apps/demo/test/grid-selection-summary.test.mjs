// The numbers of the selected cells on test/grid-rows-fixture (`?case=sums`): the line under the rows, the callback
// through the four wrappers, mixed cells, and a change of the data.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, frames, open, skip, WRAPPERS } from './grid-rows.mjs';

const line = (tab) => tab.locator('.fs-grid-status').textContent();
const last = (tab) => tab.evaluate(() => window.sums.at(-1));

for (const wrapper of WRAPPERS)
  test(`${wrapper}: the line and the callback give the numbers of the selected cells`, { skip }, async () => {
    const tab = await open('sums', '', wrapper);
    await cell(tab, '1').click();
    await cell(tab, '3').click({ modifiers: ['Shift'] });
    await frames(tab);
    assert.equal(await line(tab), 'Count 3 · Sum 6 · Average 2 · Min 1 · Max 3');
    assert.deepEqual(await last(tab), { cells: 3, numbers: 3, sum: 6, average: 2, min: 1, max: 3 });
    await tab.evaluate(() => window.store.transact((d) => d.update('r2', (r) => ({ ...r, n: 20 }))));
    await frames(tab);
    assert.equal((await last(tab)).sum, 24);
    await cell(tab, 'Part 5').click();
    await frames(tab);
    assert.deepEqual([await line(tab), await last(tab)], ['', null]);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('mixed cells say how many are numbers, one column keeps its format, and each cell counts once', { skip }, async () => {
  const tab = await open('sums');
  await cell(tab, 'Part 3').click();
  await cell(tab, '\\$4.1').click({ modifiers: ['Shift'] });
  await frames(tab);
  assert.equal(await line(tab), 'Count 3 of 6 cells · Sum 10.2 · Average 3.4 · Min 3 · Max 4.1');
  await cell(tab, '\\$1.1').click();
  await cell(tab, '\\$2.1').click({ modifiers: ['Shift'] });
  await frames(tab);
  assert.equal(await line(tab), 'Count 2 · Sum $3.2 · Average $1.6 · Min $1.1 · Max $2.1');
  await cell(tab, 'Part 1').click();
  await cell(tab, 'Part 2').click({ modifiers: ['Shift'] });
  await frames(tab);
  assert.equal(await line(tab), '2 cells, no numbers');
  await tab.evaluate(() => window.grid.setSelection({ ids: [], anchor: null, ranges: [{ rows: ['r1', 'r2'], cols: ['n'] }, { rows: ['r2', 'r3'], cols: ['n'] }] }));
  assert.equal(await tab.evaluate(() => window.grid.getSelectionSummary().sum), 6);
  // The line takes its place from the rows, not from the page.
  assert.ok(await tab.evaluate(() => { const [g, s, c] = [document.querySelector('.fs-grid'), document.querySelector('.fs-grid-status'), document.querySelector('.fs-grid').parentElement].map((e) => e.getBoundingClientRect()); return Math.abs(g.bottom - s.top) < 1 && Math.abs(s.bottom - c.bottom) < 1; }));
  assert.deepEqual(tab.errors, []);
  await tab.close();
  const plain = await open('sums', 'plain');
  assert.equal(await plain.locator('.fs-grid-status').count(), 0);
  await plain.close();
});

test('a selection the grid is made with is added up at once', { skip }, async () => {
  const tab = await open('sums', 'picked');
  assert.match(await tab.locator('.fs-grid-status').textContent(), /Count 2 · Sum 5 /);
  assert.deepEqual(await tab.evaluate(() => [window.sums.map((s) => s?.sum), window.grid.getSelectionSummary().sum]), [[5], 5]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
