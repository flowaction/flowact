// Pinned rows on test/grid-rows-fixture: records at the two ends and the summary row at the top, while the rows
// scroll; the keyboard, copy, the sheet and the scene in screen order; and the option through the four wrappers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { cell, frames, ids, open, sameGrid, skip, WRAPPERS } from './grid-rows.mjs';

const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCodePoint(32 + i), 560])) })];
const PINS = { top: ['r150', 'r3'], bottom: ['r7'], totals: 'top' };
const index = (tab, id) => cell(tab, id).locator('xpath=..').getAttribute('aria-rowindex');

for (const wrapper of WRAPPERS)
  test(`${wrapper}: pinned rows and the summary row stay while the rows scroll`, { skip }, async () => {
    const tab = await open('pins', '', wrapper);
    assert.deepEqual((await ids(tab)).slice(0, 4), ['r0', 'r1', 'r2', 'r3']);
    await tab.evaluate((p) => window.set({ pinnedRows: p }), PINS);
    await frames(tab);
    await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollTop = 3000));
    await frames(tab);
    const seen = await tab.evaluate(() => {
      const box = document.querySelector('.fs-grid').getBoundingClientRect();
      const at = (y) => document.elementFromPoint(box.left + 20, y).closest('[role=row]').textContent;
      return [box.top + 48, box.top + 80, box.top + 112, box.bottom - 16].map((y) => at(y));
    });
    assert.match(seen[0], /sum 19900.*100$/);
    assert.match(seen[1], /^r150/);
    assert.match(seen[2], /^r3Row 3/);
    assert.match(seen[3], /^r7Row 7/);
    assert.equal(await sameGrid(tab), true);
    // The header row, the summary row, then the rows.
    assert.deepEqual([await index(tab, 'r150'), await index(tab, 'r3'), await index(tab, 'r7')], ['3', '4', '202']);
    assert.equal(await tab.getAttribute('.fs-grid', 'aria-rowcount'), '202');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('the arrows pass between pinned rows and the rest, and no focused row hides behind a pinned one', { skip }, async () => {
  const tab = await open('pins');
  await tab.evaluate((p) => window.set({ pinnedRows: p }), PINS);
  const focused = () =>
    tab.evaluate(() => {
      const el = document.activeElement;
      const b = el.getBoundingClientRect();
      return [el.closest('[role=row]').firstElementChild.textContent, el.contains(document.elementFromPoint(b.left + 4, b.top + 2)) && el.contains(document.elementFromPoint(b.left + 4, b.bottom - 3))];
    });
  await cell(tab, 'r150').click();
  await tab.keyboard.press('ArrowUp');
  assert.match((await focused())[0], /Total/);
  for (const id of ['r150', 'r3', 'r0']) {
    await tab.keyboard.press('ArrowDown');
    assert.deepEqual(await focused(), [id, true]);
  }
  await tab.keyboard.press('Control+End');
  assert.deepEqual((await focused())[0], 'r7');
  await tab.keyboard.press('ArrowUp');
  assert.deepEqual(await focused(), ['r199', true]);
  for (let i = 0; i < 30; i++) await tab.keyboard.press('ArrowUp');
  assert.deepEqual(await focused(), ['r169', true]);
  await tab.keyboard.press('PageDown');
  assert.equal((await focused())[1], true);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('selection, the sheet and the scene hold the rows as the screen shows them, also when a filter hides a pinned one', { skip }, async () => {
  const tab = await open('pins');
  await tab.evaluate((p) => {
    window.set({ pinnedRows: p, query: { filter: (r) => r.n < 100 } });
  }, PINS);
  const out = await tab.evaluate((font) => {
    window.grid.selectAll();
    const text = (items) => items.flatMap((i) => (i.kind === 'text' ? [i.text] : i.items ? text(i.items) : []));
    const scene = (visible) => window.gridScene(window.grid, { fonts: [window.readFont(new Uint8Array(font))], visible }).items[1].items.map((r) => text(r.items)[0]);
    const sheet = window.gridSheet(window.grid, { format: 'csv' }).rows.map((r) => (r.cells ?? r)[0]);
    const all = scene(false);
    return { selected: window.grid.getSelection().ranges[0].rows, sheet, all, seen: scene(true) };
  }, FONT);
  assert.deepEqual([out.selected.slice(0, 3), out.selected.at(-1), out.selected.length], [['r150', 'r3', 'r0'], 'r7', 101]);
  assert.deepEqual(out.sheet.slice(2, 5), ['r150', 'r3', 'r0']);
  assert.equal(out.sheet.at(-1), 'r7');
  assert.deepEqual([out.all.slice(2, 5), out.all.at(-1), out.all.length], [['r150', 'r3', 'r0'], 'r7', 103]);
  assert.deepEqual([out.seen.slice(2, 5), out.seen.at(-1)], [['r150', 'r3', 'r0'], 'r7']);
  assert.ok(out.seen.length < 25, `${out.seen.length} rows in the visible scene`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
