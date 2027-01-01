// `colSpan` on test/grid-rows-fixture (`?case=spans`): one cell over several columns on screen, to the keys, to a
// selection, a copy and a paste, beside merged rows and pinned columns, and in the sheet and the picture.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { cell, frames, open, said, skip, WRAPPERS } from './grid-rows.mjs';

const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCodePoint(32 + i), 560])) })];
/** The cells of the row whose id is `id`: column, columns covered, left and right edge. */
const cells = (tab, id) =>
  cell(tab, id).evaluate((c) =>
    [...c.parentElement.children].map((x) => {
      const b = x.getBoundingClientRect();
      return [Number(x.getAttribute('aria-colindex')), Number(x.getAttribute('aria-colspan') ?? 1), Math.round(b.left), Math.round(b.right)];
    }).sort((a, b) => a[0] - b[0]),
  );
const active = (tab) => tab.evaluate(() => [document.activeElement.parentElement.firstElementChild.textContent, Number(document.activeElement.getAttribute('aria-colindex'))]);
const press = async (tab, ...keys) => {
  for (const k of keys) await tab.keyboard.press(k);
};
const allow = (tab) => tab.context().grantPermissions(['clipboard-read', 'clipboard-write']);

for (const wrapper of WRAPPERS)
  for (const dir of ['ltr', 'rtl'])
    test(`${wrapper}, ${dir}: a cell covers the columns after it on its own side`, { skip }, async () => {
      const tab = await open('spans', dir === 'rtl' ? 'rtl' : '', wrapper);
      const [plain, wide, pinned] = [await cells(tab, 'a'), await cells(tab, 'c'), await cells(tab, 'f')];
      assert.deepEqual(wide.map(([d, n]) => [d, n]), [[1, 1], [2, 3], [5, 1], [6, 1]]);
      assert.deepEqual(pinned.map(([d, n]) => [d, n]), [[1, 1], [2, 1], [3, 1], [4, 1], [5, 2]]);
      const over = (row, from, to) => [Math.min(row[from][2], row[to][2]), Math.max(row[from][3], row[to][3])];
      assert.deepEqual(wide[1].slice(2), over(plain, 1, 3));
      assert.deepEqual(pinned[4].slice(2), over(plain, 4, 5));
      assert.deepEqual(wide[3], plain[5]);
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });

test('the keys pass a wide cell in one step and come out of it in the column they came from', { skip }, async () => {
  const tab = await open('spans');
  await cell(tab, '4').first().click();
  assert.deepEqual(await active(tab), ['b', 4]);
  await press(tab, 'ArrowDown');
  assert.deepEqual(await active(tab), ['c', 2]);
  await press(tab, 'ArrowDown', 'ArrowDown');
  assert.deepEqual(await active(tab), ['e', 4]);
  await press(tab, 'ArrowUp', 'ArrowRight');
  assert.deepEqual(await active(tab), ['d', 5]);
  await press(tab, 'ArrowLeft', 'ArrowLeft');
  assert.deepEqual(await active(tab), ['d', 1]);
  await press(tab, 'ArrowRight', 'Enter');
  assert.equal(await tab.locator('.fs-grid-editor').count(), 1);
  await press(tab, 'Tab');
  assert.deepEqual(await active(tab), ['d', 5]);
  // A plan that is no text any more gives its columns back.
  await tab.evaluate(() => window.store.transact((d) => d.update('d', { jan: 4 })));
  await frames(tab);
  assert.equal((await cells(tab, 'd')).length, 6);
  await cell(tab, '5').last().click();
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a range takes in the whole of a wide cell at its corner; copy writes it once and nothing writes under it', { skip }, async () => {
  const tab = await open('spans');
  await allow(tab);
  await cell(tab, 'b').locator('xpath=..').locator('[aria-colindex="3"]').click();
  await press(tab, 'Shift+ArrowDown');
  assert.equal(await tab.locator('[data-range]').count(), 4, 'the wide cell of c and the three above it');
  await frames(tab);
  assert.match(await tab.locator('.fs-grid-status').textContent(), /9/, '2 + 3 + 4');
  await press(tab, 'ControlOrMeta+c');
  assert.equal(await tab.evaluate(() => navigator.clipboard.readText()), '2\t3\t4\nOn hold\t\t');
  await tab.evaluate(() => navigator.clipboard.writeText('Later\t70\t80'));
  await tab.locator('[aria-colspan="3"]').first().click();
  await press(tab, 'ControlOrMeta+v');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => { const { jan, feb, mar } = window.store.get('c'); return [jan, feb, mar]; }), ['Later', 4, 5]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('rows merge only over the same columns, and the sheet and the picture have one cell', { skip }, async () => {
  const tab = await open('spans');
  const merged = () => tab.evaluate(() => [...document.querySelectorAll('[data-merge-under]')].map((c) => [c.parentElement.firstElementChild.textContent, c.getAttribute('aria-colspan')]));
  assert.deepEqual(await merged(), [['d', '3']]);
  const out = await tab.evaluate((font) => {
    const texts = (items) => items.flatMap((x) => (x.items ? texts(x.items) : x.kind === 'text' ? [x.text] : []));
    const sheet = window.gridSheet(window.grid);
    return { rows: sheet.rows.slice(3, 4).map((r) => r.cells), merges: sheet.merges, scene: window.gridScene(window.grid, { fonts: [window.readFont(new Uint8Array(font))] }).items[1].items.map((r) => texts(r.items)) };
  }, FONT);
  assert.deepEqual(out.rows, [['c', 'On hold', null, null, 'State c', 'Owner c']]);
  assert.deepEqual(out.merges, [{ row: 3, col: 1, rows: 1, cols: 3 }, { row: 4, col: 1, rows: 1, cols: 3 }, { row: 6, col: 4, rows: 1, cols: 2 }]);
  assert.deepEqual([out.scene[3], out.scene[6]], [['c', 'On hold', 'State c', 'Owner c'], ['f', '6', '7', '8', 'State f']]);
  await tab.close();
});

test('a wide cell that starts left of the view stays, and an edit under one that grows is given up', { skip }, async () => {
  const tab = await open('spans', 'width=420');
  await tab.evaluate(() => (document.querySelector('.fs-grid').scrollLeft = 300));
  await frames(tab);
  assert.equal(await tab.locator('[aria-colspan="3"]').count(), 2);
  await tab.evaluate(() => (document.querySelector('.fs-grid').scrollLeft = 0));
  await cell(tab, '2').first().click();
  await press(tab, 'ArrowRight', 'Enter');
  await tab.evaluate(() => window.store.transact((d) => d.update('a', { jan: 'On hold' })));
  await frames(tab);
  assert.equal(await tab.locator('.fs-grid-editor').count(), 0);
  assert.match(await said(tab), /Edit of March discarded/);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the search finds nothing under a wide cell', { skip }, async () => {
  const tab = await open('spans');
  await tab.evaluate(() => window.grid.setSearch({ text: '5' }));
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.grid.getRows().rows.map((r) => r.id)), ['e'], '5 is under the wide cells of c and d');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a fill takes no value from under a wide cell', { skip }, async () => {
  const tab = await open('spans');
  const row = (id) => tab.evaluate((id) => { const { jan, feb, mar, state, owner } = window.store.get(id); return [jan, feb, mar, state, owner]; }, id);
  await tab.locator('[aria-colspan="3"]').first().click();
  await tab.evaluate(() => window.grid.setSelection({ ids: [], anchor: null, ranges: [{ rows: ['c', 'd', 'e'], cols: ['jan', 'feb', 'mar'] }] }));
  await press(tab, 'ControlOrMeta+d');
  await frames(tab);
  assert.deepEqual((await row('e')).slice(0, 3), ['On hold', 6, 7]);
  await tab.evaluate(() => window.grid.setSelection({ ids: [], anchor: null, ranges: [{ rows: ['c'], cols: ['jan', 'feb', 'mar'] }] }));
  await press(tab, 'Alt+Enter', 'Shift+ArrowRight', 'Shift+ArrowRight', 'Enter');
  await frames(tab);
  assert.deepEqual((await row('c')).slice(3), ['On hold', 'On hold']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a plain grid draws every cell, and so do its sheet and its picture', { skip }, async () => {
  const tab = await open('spans', 'lean');
  assert.equal((await cells(tab, 'c')).length, 6);
  const out = await tab.evaluate((font) => {
    const texts = (items) => items.flatMap((x) => (x.items ? texts(x.items) : x.kind === 'text' ? [x.text] : []));
    const sheet = window.gridSheet(window.grid);
    return [sheet.rows[3].cells, sheet.merges ?? null, texts(window.gridScene(window.grid, { fonts: [window.readFont(new Uint8Array(font))] }).items[1].items[3].items)];
  }, FONT);
  assert.deepEqual(out, [['c', 'On hold', 4, 5, 'State c', 'Owner c'], null, ['c', 'On hold', '4', '5', 'State c', 'Owner c']]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
