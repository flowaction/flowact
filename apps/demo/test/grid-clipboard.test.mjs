// The headers of a copy, cut, and `copy()` on test/grid-rows-fixture (`?case=clip`), the option through the four wrappers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, open, said, skip, WRAPPERS } from './grid-rows.mjs';

const clip = (tab) => tab.evaluate(() => navigator.clipboard.readText());
const allow = (tab) => tab.context().grantPermissions(['clipboard-read', 'clipboard-write']);
const names = (tab) => tab.evaluate(() => window.store.ids().map((id) => [window.store.get(id).name, window.store.get(id).n]));
const WHOLE = [['Part a', 1], ['Part b', 2], ['Part c', 3], ['Part d', 4]];

for (const wrapper of WRAPPERS)
  test(`${wrapper}: a copy starts with the headers, and a cut clears what may be cleared as one undo step`, { skip }, async () => {
    const tab = await open('clip', '', wrapper);
    await allow(tab);
    await cell(tab, 'Part a').click();
    await cell(tab, '4').click({ modifiers: ['Shift'] });
    await tab.keyboard.press('ControlOrMeta+c');
    assert.equal(await clip(tab), 'Name\tIn stock\nPart a\t1\nPart b\t2\nPart c\t3\nPart d\t4');
    await cell(tab, 'Part b').click();
    await cell(tab, 'Part d').click({ modifiers: ['Shift'] });
    await tab.keyboard.press('ControlOrMeta+x');
    assert.equal(await clip(tab), 'Name\nPart b\nPart c\nPart d');
    assert.deepEqual(await names(tab), [['Part a', 1], ['', 2], ['Part c', 3], ['', 4]], 'the closed record keeps its value');
    assert.match(await said(tab), /Cut 2 cells$/);
    await tab.evaluate(() => window.store.undo());
    assert.deepEqual(await names(tab), WHOLE, 'one undo step');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('without the option a copy holds the cells and Ctrl+X does nothing; copy() asks for either', { skip }, async () => {
  const tab = await open('clip', 'plain');
  await allow(tab);
  await cell(tab, 'Part b').click();
  await tab.keyboard.press('ControlOrMeta+c');
  assert.equal(await clip(tab), 'Part b');
  await tab.keyboard.press('ControlOrMeta+x');
  assert.deepEqual(await names(tab), WHOLE);
  assert.equal(await tab.evaluate(() => window.grid.copy({ headers: true })), true);
  assert.equal(await clip(tab), 'Name\nPart b');
  await cell(tab, '2').click();
  assert.equal(await tab.evaluate(() => window.grid.copy({ cut: true })), true);
  assert.match(await said(tab), /Cut 0 cells, 1 rejected: Needs a number/);
  await cell(tab, 'Part b').click();
  assert.equal(await tab.evaluate(() => window.grid.copy({ cut: true })), true);
  assert.deepEqual((await names(tab))[1], ['', 2]);
  // Ranges that do not line up copy nothing and clear nothing.
  await cell(tab, 'Part a').click();
  await cell(tab, '4').click({ modifiers: ['ControlOrMeta'] });
  assert.equal(await tab.evaluate(() => window.grid.copy({ cut: true })), false);
  assert.match(await said(tab), /Cannot copy/);
  // A browser that refuses the clipboard loses no value.
  await cell(tab, 'Part a').click();
  await tab.evaluate(() => (navigator.clipboard.write = () => Promise.reject(new Error('no'))));
  assert.equal(await tab.evaluate(() => window.grid.copy({ cut: true })), false);
  assert.equal((await names(tab))[0][0], 'Part a');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
