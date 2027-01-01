// `groupTotals` on test/grid-rows-fixture: each group's sums under their own columns, in the group row and in a row
// after the group, through the four wrappers; the keys and ARIA over those rows; pinned columns and the headers that
// stay; the sheet and the scene; and a server's groups.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { cell, frames, open, rowBox, skip, WRAPPERS } from './grid-rows.mjs';

const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCodePoint(32 + i), 560])) })];

/** The texts of each row of the body, top to bottom, its toggle left out. */
const rows = (tab, scope = '.fs-grid-body') =>
  tab.evaluate((scope) =>
    [...document.querySelectorAll(`${scope} > [role=row]:not([hidden])`)]
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map((r) => [...r.children].map((c) => c.textContent)), scope);

for (const wrapper of WRAPPERS)
  test(`${wrapper}: the sums stand under their columns, before and after the group`, { skip }, async () => {
    const tab = await open('report', 'totals=both', wrapper);
    assert.deepEqual((await rows(tab)).slice(0, 9), [
      ['East (4)', 'sum 18', 'sum 180'],
      ['Team 0 (2)', 'sum 6', 'sum 60'],
      ['r0', 'Order 0', '0', '0'],
      ['r6', 'Order 6', '6', '60'],
      ['Team 0 total', 'sum 6', 'sum 60'],
      ['Team 1 (2)', 'sum 12', 'sum 120'],
      ['r3', 'Order 3', '3', '30'],
      ['r9', 'Order 9', '9', '90'],
      ['Team 1 total', 'sum 12', 'sum 120'],
    ]);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('footer: an open group gives its sums to the row after it, a shut one shows them itself', { skip }, async () => {
  const tab = await open('report', 'totals=footer');
  assert.deepEqual((await rows(tab))[0], ['East (4)', '', '']);
  await tab.locator('.fs-grid-body .fs-grid-toggle').first().click();
  await frames(tab);
  assert.deepEqual((await rows(tab)).slice(0, 2), [['East (4)', 'sum 18', 'sum 180'], ['North (4)', '', '']]);
  // A record that changes changes the sums.
  await tab.evaluate(() => window.store.transact((tx) => tx.update('r0', { qty: 100 })));
  await frames(tab);
  assert.equal((await rows(tab))[0][1], 'sum 118');
  await tab.close();
});

test('the arrows cross the cells of a group row, and a screen reader hears where each is', { skip }, async () => {
  const tab = await open('report', 'totals=both');
  const now = () =>
    tab.evaluate(() => {
      const c = document.activeElement;
      return [c.textContent, c.getAttribute('aria-colindex'), c.getAttribute('aria-colspan'), c.parentElement.getAttribute('aria-level'), c.parentElement.getAttribute('aria-expanded')];
    });
  await cell(tab, 'Order 6').click();
  await tab.keyboard.press('ArrowDown');
  assert.deepEqual(await now(), ['Team 0 total', '1', '2', '3', null], 'the row after a group stands at the level of its records');
  await tab.keyboard.press('ArrowRight');
  assert.deepEqual(await now(), ['sum 6', '3', null, '3', null]);
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowDown');
  assert.deepEqual(await now(), ['sum 120', '4', null, '2', 'true'], 'the column is kept down the rows');
  await tab.keyboard.press('Home');
  assert.deepEqual(await now(), ['Team 1 (2)', '1', '2', '2', 'true']);
  await tab.keyboard.press('End');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('ArrowLeft');
  assert.equal((await now())[0], 'Team 1 (2)');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await now(), ['Team 1 (2)', '1', '2', '2', 'false']);
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.equal((await now())[0], 'East total', 'a row after a group opens and shuts nothing');
  assert.equal(await tab.getAttribute('.fs-grid', 'aria-rowcount'), String(await tab.evaluate(() => window.grid.getRows().rows.length + 2)));
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('pinned columns and the headers that stay keep every sum under its column while the grid scrolls', { skip }, async () => {
  const tab = await open('report', 'totals=both&pin&wide&rows=120');
  await tab.evaluate(() => Object.assign(document.querySelector('.fs-grid'), { scrollTop: 300, scrollLeft: 700 }));
  await frames(tab);
  const off = await tab.evaluate(() => {
    const heads = new Map([...document.querySelectorAll('[role=columnheader]')].map((h) => [h.getAttribute('aria-colindex'), h.getBoundingClientRect()]));
    const all = [...document.querySelectorAll('.fs-grid-sum:not([hidden]) > .fs-grid-cell')];
    const bad = all.filter((c) => Math.abs(c.getBoundingClientRect().left - (heads.get(c.getAttribute('aria-colindex'))?.left ?? -1)) > 0.5);
    return { cells: all.length, bad: bad.map((c) => c.textContent), stuck: [...document.querySelectorAll('.fs-grid-stuck .fs-grid-sum:not([hidden])')].map((r) => [r.firstChild.textContent, r.lastChild.textContent, r.children.length > 5]) };
  });
  assert.deepEqual(off.bad, []);
  assert.deepEqual(off.stuck, [['East (40)', 'sum 23400', true], ['Team 0 (20)', 'sum 11400', true]]);
  // A column made wider moves the copies too.
  await tab.evaluate(() => {
    const s = window.grid.getColumnState();
    window.grid.setColumnState({ ...s, columns: s.columns.map((c) => (c.id === 'name' ? { ...c, width: 200 } : c)) });
  });
  await frames(tab);
  assert.equal(await tab.$eval('.fs-grid-stuck .fs-grid-sumname', (e) => e.offsetWidth), 320);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the sheet and the scene write the sums where the screen shows them', { skip }, async () => {
  const tab = await open('report', 'totals=footer');
  const out = await tab.evaluate((font) => {
    const text = (items) => items.flatMap((i) => (i.kind === 'text' ? [i] : i.items ? text(i.items) : []));
    const value = (c) => (c && typeof c === 'object' ? c.value : c);
    const scene = window.gridScene(window.grid, { fonts: [window.readFont(new Uint8Array(font))] }).items[1].items.map((r) => text(r.items).map((t) => [t.text, t.x]));
    return { sheet: window.gridSheet(window.grid).rows.slice(1, 6).map((r) => [r.level, ...r.cells.map(value)]), scene: scene.slice(1, 6) };
  }, FONT);
  assert.deepEqual(out.sheet, [[0, 'East (4)', null, null, null], [1, 'Team 0 (2)', null, null, null], [2, 'r0', 'Order 0', 0, 0], [2, 'r6', 'Order 6', 6, 60], [2, 'Team 0 total', null, 6, 60]]);
  assert.deepEqual(out.scene.map((r) => r.map(([t]) => t)), [['▾', 'East (4)'], ['▾', 'Team 0 (2)'], ['r0', 'Order 0', '0', '0'], ['r6', 'Order 6', '6', '60'], ['Team 0 total', 'sum 6', 'sum 60']]);
  assert.deepEqual(out.scene[4].slice(1).map(([, x]) => x), out.scene[3].slice(2).map(([, x]) => x), 'the sums end where the values do');
  await tab.close();
});

test("a server's groups show what the server counted, and a row after the records", { skip }, async () => {
  const tab = await open('server', 'totals=both');
  await tab.waitForFunction(() => document.querySelector('.fs-grid-sum'));
  assert.deepEqual(await rows(tab), [['East (300)', 'sum 44850'], ['West (300)', 'sum 44850']]);
  await tab.locator('.fs-grid-toggle').first().click();
  await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollTop = 1e6));
  await tab.waitForFunction(() => document.body.textContent.includes('East299'));
  assert.deepEqual((await rows(tab)).slice(-3).map((r) => r[0]), ['East299', 'East total', 'West (300)']);
  const [foot, last] = [await rowBox(tab, 'East total'), await rowBox(tab, 'East299')];
  assert.equal(foot.y, last.y + 32);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a row that showed a group, a row still to come, and a group again keeps every total in sight', { skip }, async () => {
  const tab = await open('server', 'totals=both');
  await tab.waitForFunction(() => document.querySelector('.fs-grid-sum'));
  const seen = await tab.evaluate(() => {
    const press = () => document.querySelector('.fs-grid-body .fs-grid-toggle').click();
    // Opened and shut in one turn, before the records of the group arrive.
    press();
    const waited = document.querySelectorAll('.fs-grid-body [aria-busy=true]').length;
    press();
    return [waited > 0, ...[...document.querySelectorAll('.fs-grid-body .fs-grid-sum:not([hidden])')].map((r) => [...r.children].map((c) => [c.classList.contains('fs-grid-group'), c.getAttribute('aria-colspan'), c.offsetLeft, c.offsetWidth]))];
  });
  const row = [[false, '2', 0, 260], [false, null, 260, 140]];
  assert.deepEqual(seen, [true, row, row]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
