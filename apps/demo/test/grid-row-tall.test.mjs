// `autoHeight` on test/grid-rows-fixture (`?case=tall`): a grid as tall as its rows, which the page scrolls, through the
// four wrappers; the header and the summary row that stay; the keyboard; an element that scrolls in place of the page;
// rows that come and go; and more rows than a browser lays out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, frames, open, skip, WRAPPERS } from './grid-rows.mjs';
import { browserName } from '../../../tools/browser-gate.mjs';

/** Where things stand on the screen: the header, the summary row, the rows drawn, and those the reader sees. */
const look = (tab) =>
  tab.evaluate(() => {
    const box = (el) => el.getBoundingClientRect();
    const head = box(document.querySelector('.fs-grid-head'));
    const foot = box(document.querySelector('.fs-grid-foot'));
    const rows = [...document.querySelectorAll('.fs-grid-body > [role=row]:not([hidden])')].sort((a, b) => box(a).top - box(b).top);
    const seen = rows.filter((r) => box(r).top > head.bottom - 1 && box(r).bottom < foot.top + 1).map((r) => r.firstChild.textContent);
    return { head: Math.round(head.top), foot: Math.round(foot.bottom), drawn: rows.length, first: seen[0], last: seen.at(-1) };
  });
const wheel = async (tab, px) => {
  await tab.mouse.move(300, 350);
  // Firefox takes at most one screen from a turn of the wheel.
  if (browserName() === 'firefox' && px > 500) await tab.evaluate((px) => scrollBy(0, px), px);
  else await tab.mouse.wheel(0, px);
  await tab.waitForTimeout(200);
  await frames(tab);
};

for (const wrapper of WRAPPERS)
  test(`${wrapper}: the page scrolls the rows, and the header and the summary row stay`, { skip }, async () => {
    const tab = await open('tall', '', wrapper);
    assert.equal(await tab.$eval('#root', (r) => r.offsetHeight), 502 * 32);
    let now = await look(tab);
    assert.deepEqual([now.head, now.first], [await tab.$eval('#root', (r) => r.getBoundingClientRect().top), 'r0']);
    await wheel(tab, 3200 + now.head);
    now = await look(tab);
    assert.deepEqual([now.head, now.foot, now.first], [0, 600, 'r100']);
    assert.ok(now.drawn < 50, `${now.drawn} rows drawn`);
    await wheel(tab, 1e6);
    now = await look(tab);
    assert.deepEqual([now.last, now.foot], ['r499', await tab.$eval('#root', (r) => Math.round(r.getBoundingClientRect().bottom))], 'the grid leaves with the page');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('the keyboard takes the page along', { skip }, async () => {
  const tab = await open('tall', 'bar');
  await cell(tab, 'r1').click();
  await tab.keyboard.press('Control+End');
  await frames(tab);
  let now = await look(tab);
  // The summary row stands at the bottom of the screen, so going to it moves no row.
  assert.deepEqual([now.head, now.foot, await tab.evaluate(() => document.activeElement.textContent)], [40, 600, 'sum 124750']);
  await tab.keyboard.press('ArrowUp');
  await frames(tab);
  now = await look(tab);
  assert.deepEqual([now.head, now.last], [40, 'r499']);
  await tab.keyboard.press('PageUp');
  await frames(tab);
  now = await look(tab);
  const at = await tab.evaluate(() => [document.activeElement.textContent, document.activeElement.getBoundingClientRect().top]);
  assert.ok(Number(at[0]) < 499 && at[1] >= 72 && at[1] < 600, `${at}`);
  await tab.keyboard.press('Control+Home');
  await frames(tab);
  now = await look(tab);
  assert.ok(now.head >= 40 && now.first === 'r0', JSON.stringify(now));
  // The page shows the top of the grid only: a cell under its edge brings the page.
  await tab.evaluate(() => scrollTo(0, 0));
  await frames(tab);
  await tab.evaluate(() => window.grid.focusCell(14, 0));
  await frames(tab);
  assert.ok(await tab.evaluate(() => document.activeElement.getBoundingClientRect().bottom <= innerHeight));
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('it sticks to an element that scrolls, and rows that come and go change its height', { skip }, async () => {
  const tab = await open('tall', 'box');
  await tab.evaluate(() => void (document.getElementById('box').scrollTop = 300 + 3200));
  await frames(tab);
  const edge = await tab.$eval('#box', (b) => Math.round(b.getBoundingClientRect().top));
  let now = await look(tab);
  assert.deepEqual([now.head, now.foot, now.first], [edge, edge + 400, 'r100']);
  assert.ok(now.drawn < 40);
  await tab.evaluate(() => window.store.transact((tx) => { for (let i = 50; i < 500; i++) tx.remove(`r${i}`); }));
  await frames(tab);
  await frames(tab);
  now = await look(tab);
  assert.equal(await tab.$eval('#root', (r) => r.offsetHeight), 52 * 32);
  assert.equal(now.last, 'r49');
  await tab.evaluate(() => void (document.getElementById('box').style.height = '300px'));
  await tab.evaluate(() => void (document.getElementById('box').scrollTop = 300));
  await tab.waitForTimeout(100);
  now = await look(tab);
  assert.deepEqual([now.foot - now.head, now.first], [300, 'r0']);
  await tab.evaluate(() => window.grid.destroy());
  assert.equal(await tab.$eval('#root', (r) => `${r.style.height}|${r.children.length}`), '|0');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('more rows than a browser lays out reach their end', { skip }, async () => {
  const tab = await open('tall', 'rows=200000&high=100');
  await tab.evaluate(() => window.grid.focusCell(199999, 0));
  await frames(tab);
  await frames(tab);
  assert.ok((await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].map((r) => r.firstChild.textContent))).includes('r199999'));
  await tab.evaluate(() => window.grid.focusCell(100000, 0));
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'r100000');
  assert.ok(await tab.evaluate(() => document.activeElement.getBoundingClientRect().top >= 99 && document.activeElement.getBoundingClientRect().bottom <= innerHeight));
  // The bar at its end with rows still to come steps back, so the wheel reaches them.
  await wheel(tab, 1e9);
  for (let i = 0; i < 4; i++) await wheel(tab, 500);
  assert.equal((await look(tab)).last, 'r199999');
  await tab.close();
});

for (const query of ['sticky', 'totals=both'])
  test(`the group headers stay under the header while the page scrolls (${query})`, { skip }, async () => {
    const tab = await open('report', `tall&rows=120&${query}`);
    const stuck = () =>
      tab.evaluate(() => {
        const head = document.querySelector('.fs-grid-head').getBoundingClientRect();
        return [Math.round(head.top), ...[...document.querySelectorAll('.fs-grid-stuck > :not([hidden])')].map((r) => [Math.round(r.getBoundingClientRect().top - head.bottom), r.querySelector('.fs-grid-cell > .fs-grid-text, .fs-grid-cell > span:last-child').textContent.replace(/ ·.*/, ''), r.querySelectorAll('.fs-grid-cell').length])];
      });
    await wheel(tab, 400);
    const cells = query === 'sticky' ? 1 : 3;
    assert.deepEqual(await stuck(), [0, [0, 'East (40)', cells], [32, 'Team 0 (20)', cells]]);
    // The row the keyboard goes up to comes out under the headers that stay, and takes the page along.
    await cell(tab, 'r84').click();
    for (let i = 0; i < 8; i++) await tab.keyboard.press('ArrowUp');
    await frames(tab);
    const at = await tab.evaluate(() => [document.activeElement.textContent, document.activeElement.getBoundingClientRect().top]);
    assert.deepEqual([at[0], at[1] >= 32 + 64, (await stuck())[0]], ['r36', true, 0]);
    await wheel(tab, 1e6);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
