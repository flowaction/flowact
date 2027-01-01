// `flashChanges` on test/grid-rows-fixture (`?flash` with another case), through the four wrappers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, frames, open, said, skip, WRAPPERS } from './grid-rows.mjs';

/** The marked cells: the row's id, the column, and the way the value went. */
const marks = (tab) => tab.evaluate(() => [...document.querySelectorAll('[data-flash]')].map((c) => [c.parentElement.firstElementChild.textContent, Number(c.getAttribute('aria-colindex')), c.getAttribute('data-flash')]));
const change = (tab, id, patch) => tab.evaluate(([id, patch]) => window.store.transact((d) => d.update(id, patch)), [id, patch]);

for (const wrapper of WRAPPERS)
  test(`${wrapper}: a value from outside is marked for a moment, and the grid's own edit is not`, { skip }, async () => {
    const tab = await open('clip', 'flash', wrapper);
    await change(tab, 'a', { n: 9 });
    await change(tab, 'b', { n: 1, name: 'Other' });
    assert.deepEqual(await marks(tab), [['a', 3, 'up'], ['b', 2, ''], ['b', 3, 'down']]);
    await tab.waitForFunction(() => !document.querySelector('[data-flash]'));
    await cell(tab, 'Part d').click();
    await tab.keyboard.press('Enter');
    await tab.keyboard.type('!');
    await tab.keyboard.press('Enter');
    assert.equal(await tab.evaluate(() => window.store.get('d').name), 'Part d!');
    assert.deepEqual(await marks(tab), []);
    await tab.evaluate(() => window.store.undo());
    assert.deepEqual(await marks(tab), [['d', 2, '']], 'an undo is no edit in this grid');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('the mark has an arrow and a ring beside its tint, and a person who asked for less motion gets none', { skip }, async () => {
  const tab = await open('clip', 'flash');
  const look = () => tab.evaluate(() => { const c = document.querySelector('[data-flash=up]'); const s = getComputedStyle(c, '::after'); return [s.content, s.borderTopWidth, getComputedStyle(c).backgroundColor]; });
  await change(tab, 'a', { n: 9 });
  const shown = await look();
  assert.match(shown[0], /▲/);
  assert.equal(shown[1], '1px');
  assert.notEqual(shown[2], 'rgba(0, 0, 0, 0)');
  await tab.emulateMedia({ reducedMotion: 'reduce' });
  await change(tab, 'a', { n: 10 });
  assert.deepEqual([(await look())[0], (await look())[2]], ['none', 'rgba(0, 0, 0, 0)']);
  await tab.close();
});

test('only the change of the cell the reader is on is said, and a sort or a filter marks nothing', { skip }, async () => {
  const tab = await open('clip', 'flash');
  await cell(tab, 'Part b').click();
  await change(tab, 'a', { name: 'First' });
  assert.doesNotMatch(await said(tab), /changed/);
  await change(tab, 'b', { name: 'Second' });
  assert.match(await said(tab), /Name changed to Second/);
  await tab.waitForFunction(() => !document.querySelector('[data-flash]'));
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), sort: [{ col: 'name', dir: 'desc' }] }));
  await frames(tab);
  assert.deepEqual(await marks(tab), []);
  // An open editor says it the way it always did, and keeps its draft.
  await cell(tab, '3').click();
  await cell(tab, '4').click();
  await tab.keyboard.press('Enter');
  await change(tab, 'd', { n: 40 });
  assert.match(await said(tab), /In stock changed elsewhere to 40/);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
