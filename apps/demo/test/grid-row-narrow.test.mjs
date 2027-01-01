// Columns with a `priority` on test/grid-rows-fixture (`?case=narrow`): they leave a grid too narrow for them and their
// values stand in the row's detail, through the four wrappers; the keyboard and ARIA; editing there; the app's own
// detail; the search; and the sheet, which has every column.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, frames, open, skip, WRAPPERS } from './grid-rows.mjs';

const heads = (tab) => tab.evaluate(() => [...document.querySelectorAll('[role=columnheader]')].map((h) => h.textContent.trim()).filter(Boolean));
const list = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-grid-detail dl > div')].map((d) => [d.querySelector('dt').textContent, d.querySelector('dd > span').textContent]));
const width = async (tab, px) => {
  await tab.evaluate((px) => void (document.getElementById('root').style.width = `${px}px`), px);
  await frames(tab);
  await frames(tab);
};
const active = (tab) => tab.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent);

for (const wrapper of WRAPPERS)
  test(`${wrapper}: columns leave by priority, their values open under the row, and a wider grid has them back`, { skip }, async () => {
    const tab = await open('narrow', 'width=460', wrapper);
    assert.deepEqual(await heads(tab), ['Id', 'Name', 'Owner']);
    await tab.locator('.fs-grid-open').nth(1).click();
    await frames(tab);
    assert.deepEqual(await list(tab), [['Cost', '$10'], ['Done', 'No']]);
    await width(tab, 360);
    assert.deepEqual(await heads(tab), ['Id', 'Name']);
    assert.deepEqual(await list(tab), [['Owner', 'Bob'], ['Cost', '$10'], ['Done', 'No']]);
    assert.ok(await tab.evaluate(() => { const g = document.querySelector('.fs-grid'); return g.scrollWidth <= g.clientWidth; }));
    await width(tab, 900);
    assert.deepEqual(await heads(tab), ['Id', 'Name', 'Owner', 'Cost', 'Done']);
    assert.equal(await tab.locator('.fs-grid-detail, .fs-grid-open').count(), 0);
    assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().columns.filter((c) => c.hidden)), []);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('the keyboard reaches and edits every value, and the detail reads them out', { skip }, async () => {
  const tab = await open('narrow');
  await cell(tab, 't1').click();
  await tab.keyboard.press('Home');
  await tab.keyboard.press('Enter');
  await frames(tab);
  await tab.keyboard.press('ArrowDown');
  const said = await tab.evaluate(() => [document.activeElement.getAttribute('role'), document.getElementById(document.activeElement.getAttribute('aria-describedby')).textContent]);
  assert.deepEqual(said, ['gridcell', 'OwnerBobCost$10DoneNo']);
  await tab.keyboard.press('Enter');
  assert.equal(await active(tab), 'Edit Owner');
  await tab.keyboard.press('Enter');
  assert.equal(await active(tab), 'Owner');
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('Cleo');
  // No column moves under an open editor.
  await width(tab, 900);
  assert.deepEqual(await heads(tab), ['Id', 'Name']);
  await width(tab, 360);
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual([await active(tab), (await list(tab))[0], await tab.evaluate(() => window.store.get('t1').owner)], ['Edit Owner', ['Owner', 'Cleo'], 'Cleo']);
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('5000');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await tab.evaluate(() => [document.activeElement.getAttribute('aria-invalid'), document.querySelector('.fs-grid-edit-msg').textContent, window.store.get('t1').cost]), ['true', 'Too much', 10]);
  // The message lies over the value under it.
  assert.ok(await tab.$eval('.fs-grid-edit-msg', (m) => { const b = m.getBoundingClientRect(); return m.contains(document.elementFromPoint(b.left + 12, b.top + b.height / 2)); }));
  await tab.keyboard.press('Escape');
  assert.deepEqual([await active(tab), await tab.evaluate(() => window.store.get('t1').cost)], ['Edit Cost', 10]);
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await tab.evaluate(() => document.activeElement.closest('[role=row]').textContent.includes('t2')), true);
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.equal((await list(tab))[0][1], 'Bob', 'one undo step');
  // Focus that leaves the editor writes, as in a cell.
  await tab.getByRole('button', { name: 'Edit Owner' }).click();
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('Dan');
  await cell(tab, 't5').click();
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.store.get('t1').owner), 'Dan');
  // The editor of a detail that shuts goes with it.
  await tab.getByRole('button', { name: 'Edit Cost' }).click();
  await tab.evaluate(() => window.grid.setOpenDetails([]));
  await frames(tab);
  assert.equal(await tab.locator('.fs-grid-editor').count(), 0);
  await cell(tab, 'Task 3').dblclick();
  assert.equal(await active(tab), 'Name', 'a cell still edits');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test("the values stand over the app's own detail, which keeps its button", { skip }, async () => {
  const tab = await open('narrow', 'own');
  await tab.locator('.fs-grid-open').first().click();
  await frames(tab);
  assert.equal(await tab.$eval('.fs-grid-dcell', (c) => c.textContent), 'OwnerAnnCost$0DoneYesTask 0');
  await tab.getByLabel('Note').fill('kept');
  await width(tab, 900);
  assert.deepEqual([await tab.$eval('.fs-grid-dcell', (c) => c.textContent.trim()), await tab.getByLabel('Note').inputValue(), await tab.locator('.fs-grid-dcell dl').isVisible()], ['Task 0', 'kept', false]);
  assert.ok(await tab.locator('.fs-grid-open').count() > 5);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the search finds a value left out, and the sheet has every column', { skip }, async () => {
  const tab = await open('narrow', 'search=%24390');
  assert.equal(await tab.evaluate(() => window.grid.findNext()), true);
  await frames(tab);
  assert.deepEqual(await list(tab), [['Owner', 'Bob'], ['Cost', '$390'], ['Done', 'Yes']]);
  assert.deepEqual(await tab.evaluate(() => window.gridSheet(window.grid).rows.map((r) => r.cells ?? r)[0].map((c) => c?.value ?? c)), ['Id', 'Name', 'Owner', 'Cost', 'Done']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
