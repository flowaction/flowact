// `rows: 'selected'` of `gridSheet` and `gridScene` on test/grid-rows-fixture: the rows a person picked, in display
// order, with no group row and no totals, and what a filter hides left out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { cell, open, skip } from './grid-rows.mjs';

const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCodePoint(32 + i), 560])) })];

const written = (tab) =>
  tab.evaluate((font) => {
    const text = (items) => items.flatMap((i) => (i.kind === 'text' ? [i.text] : i.items ? text(i.items) : []));
    const sheet = window.gridSheet(window.grid, { rows: 'selected' });
    const scene = (o) => window.gridScene(window.grid, { fonts: [window.readFont(new Uint8Array(font))], rows: 'selected', ...o }).items[1].items.map((r) => text(r.items));
    return { sheet: sheet.rows.slice(1).map((r) => [r.level, ...r.cells]), scene: scene().slice(1), seen: scene({ visible: true }).slice(1) };
  }, FONT);

test('the selected rows alone, flat and in display order', { skip }, async () => {
  const tab = await open('report');
  assert.deepEqual(await written(tab), { sheet: [], scene: [], seen: [] }, 'none selected');
  await cell(tab, 'r4').click();
  await cell(tab, 'r0').click({ modifiers: ['ControlOrMeta'] });
  const rows = [['r0', 'Order 0', 0, 0], ['r4', 'Order 4', 4, 40]];
  const texts = rows.map((r) => r.map(String));
  assert.deepEqual(await written(tab), { sheet: rows.map((r) => [0, ...r]), scene: texts, seen: texts });
  await tab.evaluate(() => window.grid.setQuery({ filter: (r) => r.qty > 2 }));
  assert.deepEqual((await written(tab)).sheet, [[0, 'r4', 'Order 4', 4, 40]], 'a filter hides one of them');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
