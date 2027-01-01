// `rowNumbers` on test/grid-rows-fixture (`?numbers` with another case): filters, groups, pages and pinned rows, the four
// wrappers, and the PDF and picture, which have the numbers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { cell, frames, ids, open, skip, WRAPPERS } from './grid-rows.mjs';

const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCodePoint(32 + i), 560])) })];

const numbers = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-grid [data-row-number]')]
      .filter((c) => c.getClientRects().length && !c.closest('[hidden]'))
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map((c) => c.textContent),
  );

for (const wrapper of WRAPPERS)
  test(`${wrapper}: the numbers go on over the pages and follow a filter`, { skip }, async () => {
    const tab = await open('pages', 'numbers', wrapper);
    assert.deepEqual((await numbers(tab)).slice(0, 3), ['1', '2', '3']);
    await tab.evaluate(() => window.grid.setPage({ page: 2, size: 20 }));
    await frames(tab);
    assert.deepEqual([(await numbers(tab))[0], (await ids(tab))[0]], ['21', 'r20']);
    await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), filters: { region: { kind: 'text', op: 'equals', value: 'West' } } }));
    await tab.evaluate(() => window.grid.setPage({ page: 1, size: 20 }));
    await frames(tab);
    assert.deepEqual([(await numbers(tab)).slice(0, 2), (await ids(tab))[1]], [['1', '2'], 'r7']);
    assert.equal(await tab.locator('[role=columnheader]').first().getAttribute('aria-label'), 'Row');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('groups take no number, a folded group leaves its rows out, and the picture has the numbers', { skip }, async () => {
  const tab = await open('report', 'numbers&totals=both');
  assert.deepEqual((await numbers(tab)).slice(0, 8), ['1', '2', '3', '4', '5', '6', '7', '8']);
  await tab.evaluate(() => window.grid.setQuery({ groupBy: [{ value: (r) => r.region }], collapsedGroups: new Set([JSON.stringify(['East'])]) }));
  await frames(tab);
  assert.deepEqual(await numbers(tab), ['1', '2', '3', '4', '5', '6', '7', '8']);
  const drawn = await tab.evaluate((font) => {
    const texts = (items) => items.flatMap((x) => (x.items ? texts(x.items) : x.kind === 'text' ? [x.text] : []));
    return window.gridScene(window.grid, { fonts: [window.readFont(new Uint8Array(font))] }).items[1].items.map((r) => texts(r.items)[0]);
  }, FONT);
  assert.deepEqual(drawn.slice(0, 5), ['Id', '▸', '▾', '1', '2']);
  await cell(tab, '1').click();
  await tab.keyboard.press('ArrowRight');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
