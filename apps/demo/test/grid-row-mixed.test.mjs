// Row features that meet each other, each on a grid the test builds on the page of test/grid-rows-fixture.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frames, open, said, skip } from './grid-rows.mjs';

/** The fixture page with a grid of `count` records `r0`.. in place of its own; `extra` runs on the page and gives the other options. */
async function build(count, extra, arg) {
  const tab = await open('order');
  await tab.evaluate(
    ([count, extra, arg]) => {
      window.grid.destroy();
      const el = document.getElementById('root');
      el.replaceChildren();
      const field = (id) => ({ id, header: id, value: (r) => r[id] ?? null, set: (r, v) => ({ ...r, [id]: v }), width: 120 });
      const store = window.lib.createStore({ getId: (r) => r.id, records: Array.from({ length: count }, (_, i) => ({ id: `r${i}`, name: `n${i}`, parent: null })) });
      window.s = store;
      window.g = window.lib.createGrid(el, { source: store, label: 'Rows', columns: [field('id'), field('name')], ...new Function('store', 'field', 'arg', `return (${extra})(store, field, arg)`)(store, field, arg) });
    },
    [count, String(extra), arg],
  );
  await frames(tab);
  return tab;
}
const at = (tab, row, col) => tab.evaluate(([r, c]) => window.g.focusCell(r, c), [row, col]);
const order = (tab) => tab.evaluate(() => window.g.getRows().rows.map((r) => r.id));

test('a cell range holds no column of the grid’s own', { skip }, async () => {
  const tab = await build(5, () => ({ cellSelection: true, rowOrder: { field: 'rank' }, rowDetail: () => ({}) }));
  await at(tab, 0, 3);
  await tab.keyboard.press('Shift+Home');
  assert.deepEqual(await tab.evaluate(() => window.g.getSelection().ranges[0].cols), ['name', 'id']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
