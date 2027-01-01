// Row moving on test/grid-rows-fixture: the handle by pointer, several selected rows, a new parent in a tree,
// Alt+arrow keys and the handle's menu, the refusals and what is read out, and the option through the four wrappers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, frames, ids, open, rowBox, said, skip, WRAPPERS } from './grid-rows.mjs';

const grip = (box) => [box.x + 16, box.y + box.height / 2];
/** Drags the handle of row `from` to `part` (0 top, 1 bottom) of row `to`. */
async function drag(tab, from, to, part) {
  await tab.mouse.move(...grip(await rowBox(tab, from)));
  await tab.mouse.down();
  const at = await rowBox(tab, to);
  await tab.mouse.move(at.x + 60, at.y + at.height * part, { steps: 6 });
  await frames(tab);
  const mark = await tab.evaluate(() => document.querySelector('[data-row-drop]')?.dataset.rowDrop);
  await tab.mouse.up();
  await frames(tab);
  return mark;
}

for (const wrapper of WRAPPERS)
  test(`${wrapper}: a drag of the handle moves the row, and one undo puts it back`, { skip }, async () => {
    const tab = await open('order', '', wrapper);
    assert.deepEqual(await ids(tab), ['a', 'b', 'c', 'c1', 'c2', 'd', 'e', 'f']);
    assert.equal(await drag(tab, 'e', 'a', 0.1), 'before');
    assert.deepEqual(await ids(tab), ['e', 'a', 'b', 'c', 'c1', 'c2', 'd', 'f']);
    assert.match(await said(tab), /1 row moved before a/);
    await tab.evaluate(() => window.grid && window.store.undo());
    await frames(tab);
    assert.deepEqual(await ids(tab), ['a', 'b', 'c', 'c1', 'c2', 'd', 'e', 'f']);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('selected rows move together, into a tree parent too, and Escape leaves them', { skip }, async () => {
  const tab = await open('order');
  await cell(tab, 'a').click();
  await cell(tab, 'd').click({ modifiers: ['ControlOrMeta'] });
  assert.equal(await drag(tab, 'd', 'c', 0.5), 'into');
  assert.deepEqual(await ids(tab), ['b', 'c', 'a', 'd', 'c1', 'c2', 'e', 'f']);
  assert.deepEqual(await tab.evaluate(() => ['a', 'd'].map((id) => window.store.get(id).parent)), ['c', 'c']);
  // Into its own child, and into a parent `canDrop` refuses.
  assert.equal(await drag(tab, 'c', 'a', 0.5), 'refused');
  assert.equal(await drag(tab, 'b', 'f', 0.5), 'refused');
  assert.match(await said(tab), /cannot be moved there/);
  await tab.mouse.move(...grip(await rowBox(tab, 'b')));
  await tab.mouse.down();
  await tab.mouse.move(100, 200, { steps: 4 });
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  assert.deepEqual(await ids(tab), ['b', 'c', 'a', 'd', 'c1', 'c2', 'e', 'f']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Alt with the arrows and the handle menu move a row, and a sorted grid says why it does not', { skip }, async () => {
  const tab = await open('order');
  await cell(tab, 'd').click();
  await tab.keyboard.press('Alt+ArrowUp');
  assert.deepEqual(await ids(tab), ['a', 'b', 'd', 'c', 'c1', 'c2', 'e', 'f']);
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.keyboard.press('Alt+ArrowRight');
  assert.deepEqual(await ids(tab), ['a', 'b', 'c', 'c1', 'c2', 'd', 'e', 'f']);
  assert.equal(await tab.evaluate(() => window.store.get('d').parent), 'c');
  await tab.keyboard.press('Alt+ArrowLeft');
  assert.equal(await tab.evaluate(() => window.store.get('d').parent), null);
  assert.equal(await tab.evaluate(() => document.activeElement.closest('[role=row]').querySelector('[aria-colindex="2"]').textContent), 'd', 'focus goes with the row');
  await tab.mouse.click(...grip(await rowBox(tab, 'b')));
  await tab.getByRole('menuitem', { name: 'Move up' }).click();
  assert.deepEqual(await ids(tab), ['b', 'a', 'c', 'c1', 'c2', 'd', 'e', 'f']);
  await tab.getByRole('columnheader', { name: 'Name' }).click();
  await cell(tab, 'a').click();
  await tab.keyboard.press('Alt+ArrowDown');
  assert.match(await said(tab), /cannot be moved while the grid is sorted/);
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), sort: [], group: [{ col: 'name' }] }));
  await cell(tab, 'a').click();
  await tab.keyboard.press('Alt+ArrowDown');
  assert.match(await said(tab), /cannot be moved while the grid is grouped/);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
