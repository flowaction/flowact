// The parts of a pivot engine: the largest members of a level with the others in one, and column groups that fold by
// keys and by pointer. What is announced, what a saved state, a sheet and a printed page hold, what a server is asked,
// the panel's settings, right to left, and every wrapper.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { frames, open, said, skip, WRAPPERS } from './grid-rows.mjs';

const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCodePoint(32 + i), 560])) })];
const Y2026 = `[${Date.UTC(2026, 0, 1)}]`;
const band = (tab, name) => tab.locator('.fs-grid-band').filter({ hasText: new RegExp(`^${name}$`) }).first();
/** Each band row's text, in order of the columns. */
const bands = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-grid [role=row]:has(.fs-grid-band)')].map((r) => [...r.querySelectorAll('.fs-grid-band')].sort((a, b) => a.ariaColIndex - b.ariaColIndex).map((e) => e.textContent).join(' | ')));
/** Each body row and the total: the row header and the last column. */
const rows = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-grid [role=row]')]
      .filter((r) => r.getClientRects().length && r.querySelector('[role=gridcell]'))
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map((r) => [...r.querySelectorAll('[role=gridcell],[role=rowheader]')].sort((a, b) => a.ariaColIndex - b.ariaColIndex).map((c) => c.textContent))
      .map((c) => `${c[0]} ${c.at(-2)}`),
  );
const active = (tab) => tab.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent);
const state = (tab) => tab.evaluate(() => window.grid.getColumnState());
const press = async (tab, ...keys) => {
  for (const k of keys) await tab.keyboard.press(k);
};
const closed = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};
const OPEN = ['Due | 2026 | 2027 | Total', 'Due | Jan 2026 | Feb 2026 | Mar 2026 | Total | Jan 2027 | Feb 2027 | Mar 2027 | Total'];
const FOLDED = ['Due | 2026 | 2027 | Total', 'Due | Total | Jan 2027 | Feb 2027 | Mar 2027 | Total'];

test('keys fold a column group from its band, and the focus stays on it', { skip }, async () => {
  const tab = await open('pivotParts');
  await tab.setViewportSize({ width: 2600, height: 600 });
  await frames(tab);
  assert.deepEqual(await bands(tab), OPEN);
  await tab.locator('.fs-grid-head .fs-grid-cell:not(.fs-grid-band)[aria-colindex="4"]').focus();
  await press(tab, 'ArrowUp');
  assert.equal(await active(tab), 'Feb 2026');
  assert.equal(await band(tab, 'Feb 2026').getAttribute('aria-expanded'), null, 'nothing under it to fold');
  await press(tab, 'Enter');
  assert.deepEqual(await bands(tab), OPEN);
  await press(tab, 'ArrowUp');
  assert.equal(await active(tab), '2026');
  assert.equal(await band(tab, '2026').getAttribute('aria-expanded'), 'true');
  await press(tab, 'Enter');
  assert.deepEqual(await bands(tab), FOLDED);
  assert.equal(await active(tab), '2026');
  assert.equal(await band(tab, '2026').getAttribute('aria-expanded'), 'false');
  assert.match(await said(tab), /2026 collapsed, 2 columns shown/);
  assert.deepEqual((await state(tab)).collapsedColumns, [Y2026]);
  assert.ok((await state(tab)).columns.every((c) => !c.hidden));
  assert.equal(await tab.evaluate(() => window.states.length), 1);
  await press(tab, 'ArrowRight');
  assert.equal(await active(tab), '2027');
  await press(tab, 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'Home', 'ArrowRight', 'Space');
  assert.deepEqual(await bands(tab), OPEN);
  assert.match(await said(tab), /2026 expanded, 8 columns shown/);
  assert.equal('collapsedColumns' in (await state(tab)), false);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-grid [tabindex="0"]').length), 1, 'one tab stop');
  await closed(tab);
});

test('a press on a band folds it, in a page that reads right to left too', { skip }, async () => {
  for (const query of ['', 'rtl']) {
    const tab = await open('pivotParts', query);
    await band(tab, '2026').click();
    assert.equal((await bands(tab))[1].split(' | ')[1], 'Total', query);
    const [a, b] = [await band(tab, '2026').boundingBox(), await band(tab, '2027').boundingBox()];
    assert.ok(query ? a.x > b.x : a.x < b.x);
    await tab.locator('.fs-grid-fold').first().click();
    assert.equal((await bands(tab))[1].split(' | ')[1], 'Jan 2026', 'by its chevron');
    await closed(tab);
  }
});

test('a saved view opens as it was left, and a sheet and a page have what shows', { skip }, async () => {
  const tab = await open('pivotParts', 'saved&top=hide');
  assert.equal((await bands(tab))[1].split(' | ')[1], 'Total');
  const sheet = await tab.evaluate(() => window.gridSheet(window.grid));
  const text = (row) => row.cells.map((c) => c?.value ?? c);
  assert.deepEqual(text(sheet.rows[1]), ['Due', 'Total', null, 'Jan 2027', null, 'Feb 2027', null, 'Mar 2027', null, 'Total', null, null, null]);
  assert.deepEqual(sheet.rows.slice(3).map((r) => text(r)[0]), ['Dee', 'Eve', 'Flo', 'Total (others included)']);
  const scene = await tab.evaluate((font) => JSON.stringify(window.gridScene(window.grid, { fonts: [window.readFont(new Uint8Array(font))] })), FONT);
  for (const word of ['2026', 'Jan 2027', 'Total (others included)']) assert.ok(scene.includes(word), word);
  assert.ok(!scene.includes('Jan 2026'));
  const again = await tab.evaluate(() => {
    const view = window.grid.getView();
    window.grid.destroy();
    window.two = window.lib.createGrid(document.getElementById('root'), { ...window.options, columnState: undefined, view: JSON.parse(JSON.stringify(view)) });
    return window.two.getColumnState().collapsedColumns;
  });
  assert.deepEqual(again, [Y2026]);
  await closed(tab);
});

test('the others come last, in any order, and the total says whether it has them', { skip }, async () => {
  for (const [others, want] of [['', ['Dee 310', 'Eve 410', 'Flo 510', 'Others 330', 'Total 1560']], ['drop', ['Dee 310', 'Eve 410', 'Flo 510', 'Total (others left out) 1230']]]) {
    const tab = await open('pivotParts', `top=${others}`);
    await tab.setViewportSize({ width: 2600, height: 600 });
    await frames(tab);
    assert.deepEqual(await rows(tab), want);
    assert.match(await tab.locator('.fs-grid-head .fs-grid-cell:not(.fs-grid-band)').first().innerText(), /Owner \(3 largest by Cost sum\)/);
    if (!others) {
      const head = tab.locator('.fs-grid-head .fs-grid-cell:not(.fs-grid-band)[aria-colindex="18"]');
      await head.click();
      assert.deepEqual((await rows(tab)).map((r) => r.split(' ')[0]), ['Dee', 'Eve', 'Flo', 'Others', 'Total']);
      await head.click();
      assert.deepEqual((await rows(tab)).map((r) => r.split(' ')[0]), ['Flo', 'Eve', 'Dee', 'Others', 'Total']);
    }
    await closed(tab);
  }
});

test('a server gets both as data, and is asked again for what it left out once that opens', { skip }, async () => {
  const tab = await open('pivotParts', 'server&saved&top=hide');
  await tab.waitForFunction(() => document.querySelectorAll('.fs-grid-body [role=row]').length === 3);
  assert.equal(await tab.evaluate(() => window.asked.length), 1);
  const [first] = await tab.evaluate(() => window.asked);
  assert.deepEqual(first.rows, [{ kind: 'value', field: 'owner', keep: { count: 3, pick: 'largest', by: '0', others: 'hide' } }]);
  assert.deepEqual(first.collapsedColumns, [[Date.UTC(2026, 0, 1)]]);
  assert.equal(await band(tab, '2026').getAttribute('aria-expanded'), 'false', 'it opens though the answer has nothing under it');
  await band(tab, '2026').click();
  await tab.waitForFunction(() => window.asked.length === 2);
  await tab.locator('.fs-grid-band').filter({ hasText: /^Jan 2026$/ }).waitFor();
  assert.equal(await tab.evaluate(() => 'collapsedColumns' in window.asked[1]), false);
  await band(tab, '2026').click();
  await frames(tab);
  assert.equal(await band(tab, 'Jan 2026').count(), 0);
  assert.equal(await tab.evaluate(() => window.asked.length), 2, 'folding asks for nothing');
  await closed(tab);
});

test('a server that does not say it can is not asked for a part of the members, and gets every column line', { skip }, async () => {
  const tab = await open('pivotParts', 'server&old&saved');
  await tab.waitForFunction(() => window.asked.length === 1);
  assert.equal(await tab.evaluate(() => 'collapsedColumns' in window.asked[0]), false);
  await band(tab, '2026').waitFor();
  assert.equal(await band(tab, 'Jan 2026').count(), 0, 'the grid folds it by itself');
  await closed(tab);
  const kept = await open('pivotParts', 'server&top=');
  assert.equal(await kept.evaluate(() => {
    window.grid.destroy();
    window.asked.length = 0;
    const two = window.lib.createGrid(document.getElementById('root'), { ...window.options, support: { sort: [], maxSort: 0, filter: {}, pivot: { collapsedColumns: true } } });
    return `${two.getPivotRefusal()} ${window.asked.length}`;
  }), 'partial-data 0');
  await closed(kept);
});

test('the panel sets how many members show, by what, and what becomes of the others', { skip }, async () => {
  const tab = await open('pivotParts', 'panel');
  await tab.setViewportSize({ width: 2600, height: 1000 });
  const pivot = () => tab.evaluate(() => window.pivot.rows[0]);
  const list = tab.getByRole('listbox', { name: 'Rows' });
  await list.focus();
  await press(tab, 'Enter');
  const dialog = tab.getByRole('dialog');
  assert.equal(await dialog.getByLabel('How many').isVisible(), false);
  await dialog.getByLabel('Show members').selectOption('Largest');
  assert.deepEqual(await pivot(), { column: 'owner', keep: { count: 10, pick: 'largest' } });
  await dialog.getByLabel('How many').fill('2');
  await press(tab, 'Tab');
  await dialog.getByLabel('Ranked by').selectOption('Cost Count');
  await dialog.getByLabel('Other members').selectOption('Left out of the totals too');
  assert.deepEqual(await pivot(), { column: 'owner', keep: { count: 2, pick: 'largest', by: 1, others: 'drop' } });
  assert.match(await said(tab), /Owner shows the 2 largest by Cost Count\. Other members: left out of the totals too\./);
  assert.deepEqual(await rows(tab), ['Ann 10', 'Bob 110', 'Total (others left out) 120'], 'equal counts go by the order of the members');
  assert.match(await list.innerText(), /Owner, 2 largest/);
  await press(tab, 'Escape');
  // The value it ranks by moves up, then goes: the level follows it, and then ranks by the first value.
  await tab.getByRole('listbox', { name: 'Values' }).focus();
  await press(tab, 'ArrowDown', 'Alt+ArrowUp');
  assert.deepEqual((await pivot()).keep, { count: 2, pick: 'largest', others: 'drop' });
  await press(tab, 'Alt+ArrowDown');
  assert.equal((await pivot()).keep.by, 1);
  await press(tab, 'Delete');
  assert.deepEqual((await pivot()).keep, { count: 2, pick: 'largest', others: 'drop' });
  await list.focus();
  await press(tab, 'Enter');
  await dialog.getByLabel('Show members').selectOption('All');
  assert.equal(await pivot(), 'owner');
  assert.match(await said(tab), /Owner shows all members\./);
  await closed(tab);
});

for (const wrapper of WRAPPERS)
  test(`${wrapper}: the engine with its parts, and the panel's settings, pass through`, { skip }, async () => {
    const tab = await open('pivotParts', 'top&panel', wrapper);
    await band(tab, '2026').click();
    assert.deepEqual((await state(tab)).collapsedColumns, [Y2026]);
    await tab.getByRole('listbox', { name: 'Rows' }).focus();
    await press(tab, 'Enter');
    await tab.getByRole('dialog').getByLabel('Show members').selectOption('Smallest');
    await frames(tab);
    assert.deepEqual((await rows(tab)).map((r) => r.split(' ')[0]), ['Ann', 'Bob', 'Cy', 'Others', 'Total']);
    await closed(tab);
  });
