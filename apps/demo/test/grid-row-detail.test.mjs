// Row details on test/grid-rows-fixture: the open button, measured height, ARIA counts, the keyboard in and out, and
// among 10,000 rows the text and the scroll of a detail whose row left the window, in the four wrappers too.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, frames, open, sameGrid, skip, WRAPPERS } from './grid-rows.mjs';

const button = (tab, id) => cell(tab, id).locator('xpath=..').locator('.fs-grid-open');
const settle = async (tab) => {
  await frames(tab);
  await frames(tab);
};

for (const wrapper of WRAPPERS)
  test(`${wrapper}: the text and scroll of an open detail are there when its row comes back`, { skip }, async () => {
    const tab = await open('detail', 'rows=10000', wrapper);
    await button(tab, 'r3').click();
    const detail = tab.locator('.detail');
    await detail.waitFor();
    await settle(tab);
    // Under its own row, over the next, with nothing between or over.
    const boxes = await Promise.all([cell(tab, 'r3').locator('xpath=..'), tab.locator('.fs-grid-dcell'), cell(tab, 'r4').locator('xpath=..')].map((l) => l.boundingBox()));
    assert.ok(Math.abs(boxes[0].y + boxes[0].height - boxes[1].y) < 1 && Math.abs(boxes[1].y + boxes[1].height - boxes[2].y) < 1, JSON.stringify(boxes));
    assert.equal(await tab.getAttribute('.fs-grid', 'aria-rowcount'), '10002');
    assert.deepEqual(await Promise.all([cell(tab, 'r3').locator('xpath=..'), tab.locator('.fs-grid-detail'), cell(tab, 'r4').locator('xpath=..')].map((l) => l.getAttribute('aria-rowindex'))), ['5', '6', '7']);
    await tab.getByLabel('Note').fill('typed');
    await tab.evaluate(() => void (document.querySelector('.tall').scrollTop = 120));
    for (const y of [5000, 200_000, 0]) {
      await tab.evaluate((y) => void (document.querySelector('.fs-grid').scrollTop = y), y);
      await settle(tab);
    }
    assert.deepEqual(await tab.evaluate(() => [document.querySelector('.detail input').value, document.querySelector('.tall').scrollTop, document.activeElement.getAttribute('aria-label')]), ['typed', 120, 'Note']);
    await tab.evaluate(() => window.store.transact((d) => d.update('r3', { name: 'Renamed' })));
    await settle(tab);
    assert.equal(await detail.locator('h3').textContent(), 'Renamed');
    assert.equal(await detail.locator('input').inputValue(), 'typed');
    await tab.evaluate(() => window.set({ openDetails: ['r3', 'r5'] }));
    await settle(tab);
    assert.deepEqual([await detail.count(), await sameGrid(tab)], [2, true]);
    await tab.evaluate(() => window.set({ openDetails: ['r3'] }));
    await button(tab, 'r3').click();
    await settle(tab);
    assert.deepEqual(await tab.evaluate(() => window.opened), [['r3'], []]);
    assert.equal(await detail.count(), 0);
    assert.equal(await tab.getAttribute('.fs-grid', 'aria-rowcount'), '10001');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('the keyboard opens a detail, walks over it, goes in and comes out', { skip }, async () => {
  const tab = await open('detail');
  const active = () => tab.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent);
  await cell(tab, 'r2').click();
  await tab.keyboard.press('Home');
  await tab.keyboard.press('Enter');
  await settle(tab);
  assert.equal(await button(tab, 'r2').getAttribute('aria-expanded'), 'true');
  await tab.keyboard.press('End');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await active(), 'Details of r2');
  await tab.keyboard.press('Enter');
  assert.equal(await active(), 'Note');
  // An arrow in the input is the input's, and typing opens no cell editor.
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.type('abc');
  assert.equal(await tab.getByLabel('Note').inputValue(), 'abc');
  await tab.keyboard.press('Escape');
  assert.equal(await active(), 'Details of r2');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await active(), 'Row 3');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('ArrowUp');
  assert.equal(await active(), 'Row 2');
  // A pinned row has no detail, and one whose record goes is taken down.
  await tab.evaluate(() => window.store.transact((d) => d.remove('r2')));
  await settle(tab);
  assert.equal(await tab.locator('.detail').count(), 0);
  assert.equal(await tab.evaluate(() => window.unmounted), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
