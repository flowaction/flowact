// Column options on test/grid-rows-fixture: `flex` shares the free width until a user sets one, and `editable` locks
// one cell of a record against the editor, the checkbox, paste and clearing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, frames, open, skip, WRAPPERS } from './grid-rows.mjs';

const widths = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-grid-head [role=columnheader]')].map((h) => h.offsetWidth));

for (const wrapper of WRAPPERS)
  test(`${wrapper}: flex columns fill the grid, and a closed record's cell takes no edit`, { skip }, async () => {
    const tab = await open('cells', '', wrapper);
    const view = await tab.evaluate(() => document.querySelector('.fs-grid').clientWidth);
    const spare = view - 120 - 3 * 140;
    const now = await widths(tab);
    assert.equal(now.reduce((a, b) => a + b), view);
    assert.equal(now[1], 140 + Math.round((spare * 2) / 3));
    await cell(tab, 'b').first().click();
    const note = tab.locator('[aria-rowindex="3"] [aria-colindex="3"]');
    assert.equal(await note.getAttribute('aria-readonly'), 'true');
    await note.click();
    await tab.keyboard.press('Enter');
    assert.equal(await tab.locator('.fs-grid-editor').count(), 0);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('a paste, a clear and the checkbox pass a locked cell by', { skip }, async () => {
  const tab = await open('cells');
  const rows = (key) => tab.evaluate((key) => ['a', 'b', 'c'].map((id) => window.store.get(id)[key]), key);
  const at = (row, col) => tab.locator(`[aria-rowindex="${row}"] [aria-colindex="${col}"]`);
  await at(2, 3).click();
  await tab.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', 'x\ny\nz');
    // Firefox drops the data handed to `new ClipboardEvent`, so this is a plain event that carries it.
    document.activeElement.dispatchEvent(Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData: data }));
  });
  assert.deepEqual(await rows('note'), ['x', 'b', 'z']);
  await tab.keyboard.press('Delete');
  assert.deepEqual(await rows('note'), ['', 'b', '']);
  for (const row of [2, 3]) {
    await at(row, 4).click();
    await tab.keyboard.press('Space');
  }
  assert.deepEqual(await rows('done'), [true, false, false]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a resize ends the share, a cancelled one does not, and the grid width moves the rest', { skip }, async () => {
  const tab = await open('cells');
  const [, name, note] = await widths(tab);
  const drag = async (dx, cancel) => {
    const box = await tab.locator('.fs-grid-head [role=columnheader]').nth(1).boundingBox();
    await tab.mouse.move(box.x + box.width - 2, box.y + 10);
    // The id of a mouse pointer differs by browser.
    await tab.evaluate(() => document.addEventListener('pointerdown', (event) => (window.pointer = event.pointerId), { capture: true, once: true }));
    await tab.mouse.down();
    await tab.mouse.move(box.x + box.width - 2 + dx, box.y + 10, { steps: 3 });
    if (cancel) await tab.evaluate(() => document.dispatchEvent(new PointerEvent('pointercancel', { pointerId: window.pointer })));
    await tab.mouse.up();
    await frames(tab);
  };
  await drag(-50, true);
  assert.equal((await widths(tab))[1], name);
  await drag(-50);
  assert.deepEqual((await widths(tab)).slice(1, 3), [name - 50, note + 50]);
  await tab.setViewportSize({ width: 900, height: 600 });
  await frames(tab);
  assert.deepEqual((await widths(tab)).slice(1, 3), [name - 50, note - 50]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
