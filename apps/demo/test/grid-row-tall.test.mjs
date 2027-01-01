// `autoHeight` on test/grid-rows-fixture (`?case=tall`): a grid as tall as its rows, which the page scrolls, through the
// four wrappers; the header and the summary row that stay; the keyboard; an element that scrolls in place of the page;
// rows that come and go; and more rows than a browser lays out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, frames, open, skip, WRAPPERS } from './grid-rows.mjs';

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
  await tab.mouse.wheel(0, px);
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
  assert.deepEqual([now.head, now.last, await tab.evaluate(() => document.activeElement.textContent)], [40, 'r499', 'sum 124750']);
  await tab.keyboard.press('ArrowUp');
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
  const tab = await open('tall', 'rows=20000&high=2000');
  await cell(tab, 'r0').click();
  await tab.keyboard.press('Control+End');
  await frames(tab);
  await frames(tab);
  assert.ok((await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].map((r) => r.firstChild.textContent))).includes('r19999'));
  await tab.evaluate(() => window.grid.focusCell(10000, 0));
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'r10000');
  assert.ok(await tab.evaluate(() => document.activeElement.getBoundingClientRect().top < innerHeight && document.activeElement.getBoundingClientRect().bottom > 0));
  await tab.close();
});
