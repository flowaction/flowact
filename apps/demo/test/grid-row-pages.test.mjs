// Pages on test/grid-rows-fixture: the rows and counts of one page, what the rest of the grid does over all of them,
// and a server asked for the rows of the page shown.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, frames, ids, open, sameGrid, skip, WRAPPERS } from './grid-rows.mjs';

const turn = async (tab, page, size = 20) => {
  await tab.evaluate((page) => window.set({ page }), { page, size });
  await frames(tab);
};
const row = (tab, id) => cell(tab, id).locator('xpath=..');
const now = (tab) => tab.evaluate(() => window.grid.getPage());
const first = (tab) => tab.evaluate(() => window.grid.getRows().rows[0].id);

for (const wrapper of WRAPPERS)
  test(`${wrapper}: a page shows its rows, with their place among all of them`, { skip }, async () => {
    const tab = await open('pages', '', wrapper);
    await turn(tab, 5);
    assert.equal(await tab.evaluate(() => window.grid.getRows().rows.length), 15);
    assert.equal((await ids(tab))[0], 'r80');
    assert.equal(await sameGrid(tab), true);
    // The header is row 1; 95 records and the summary row follow.
    assert.equal(await row(tab, 'r80').getAttribute('aria-rowindex'), '82');
    assert.equal(await tab.getAttribute('.fs-grid', 'aria-rowcount'), '97');
    assert.deepEqual((await tab.evaluate(() => window.pages)).at(-1), [5, 5, 95]);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('totals, the header checkbox, a sort, the search and the sheet work over every page', { skip }, async () => {
  const tab = await open('pages');
  await turn(tab, 3);
  assert.match(await tab.locator('.fs-grid-foot').textContent(), /4465/);
  await tab.getByRole('columnheader').filter({ has: tab.getByLabel('Select all rows') }).click();
  assert.equal(await tab.evaluate(() => window.grid.getSelection().ids.length), 95);
  assert.equal(await tab.evaluate(() => window.gridSheet(window.grid).rows.length), 97);
  await tab.evaluate(() => (window.grid.setSearch({ text: 'r77', filter: false }), window.grid.findNext()));
  assert.deepEqual([(await now(tab)).page, await first(tab)], [4, 'r60']);
  await tab.evaluate(() => document.activeElement.blur());
  assert.deepEqual(await tab.evaluate(() => [window.grid.scrollToRecord('r19'), window.grid.scrollToRecord('none'), document.activeElement === document.body]), [true, false, true]);
  assert.equal((await now(tab)).page, 1, 'scrollToRecord turns to the page of the record');
  const box = await row(tab, 'r19').boundingBox();
  const frame = await tab.locator('.fs-grid').boundingBox();
  assert.ok(box.y >= frame.y && box.y + box.height <= frame.y + frame.height, 'and shows its row, with no focus moved');
  await tab.evaluate(() => window.grid.setPage({ page: 4, size: 20 }));
  const saved = await tab.evaluate(() => window.grid.getView().page);
  assert.deepEqual(saved, { page: 4, size: 20 });
  await tab.evaluate(() => window.grid.setSearch(null));
  // A row moved past the end of its page is followed to the next one.
  await turn(tab, 1);
  await cell(tab, 'r19').click();
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual([(await now(tab)).page, await tab.evaluate(() => document.activeElement.textContent)], [2, 'r19']);
  await turn(tab, 4);
  await tab.locator('[role=columnheader]', { hasText: 'Region' }).click();
  assert.deepEqual([(await now(tab)).page, (await tab.evaluate(() => window.pages)).at(-1)], [1, [1, 5, 95]]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a page counts groups with everything in them, and one that is gone gives the last', { skip }, async () => {
  const tab = await open('pages');
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), group: [{ col: 'region' }] }));
  await turn(tab, 2, 3);
  const { page, pages, total } = await now(tab);
  assert.deepEqual([page, pages, total, await tab.evaluate(() => window.grid.getRows().rows.length)], [2, 2, 4, 24]);
  await tab.evaluate(() => window.store.transact((d) => window.store.ids().forEach((id) => window.store.get(id).region === 'West' && d.remove(id))));
  assert.deepEqual([(await now(tab)).page, (await now(tab)).pages], [1, 1]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a server gives the rows of the page shown, also a late one before it said how many there are', { skip }, async () => {
  const tab = await open('blocks');
  await cell(tab, 'r240').waitFor();
  await turn(tab, 15);
  await cell(tab, 'r299').waitFor({ state: 'attached' }).catch(() => {});
  assert.deepEqual([await first(tab), (await now(tab)).total], ['r280', 300]);
  assert.deepEqual(await tab.evaluate(() => window.asked), [0, 100, 200]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('groups a server makes are paged by group', { skip }, async () => {
  const tab = await open('server');
  await turn(tab, 2, 1);
  await tab.locator('.fs-grid-body>[role=row]:not([hidden])', { hasText: 'West' }).locator('.fs-grid-toggle').click();
  await cell(tab, 'West0').waitFor();
  assert.equal(await tab.evaluate(() => window.grid.getRows().rows.length), 301);
  // The header, East, West, then its records.
  assert.equal(await row(tab, 'West0').getAttribute('aria-rowindex'), '4');
  await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollTop = 1000));
  await frames(tab);
  assert.match(await tab.locator('.fs-grid-stuck [role=row]:not([hidden])').textContent(), /West/);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
