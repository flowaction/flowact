// Detail checks of Grid range mode on grid-range.html, by keyboard: Retry on a failed
// block, sorting by a key the server does not support, Ctrl+End to a far row that has not arrived, and an edit that
// the provider saves. The provider's requests and what it answers afterwards are the observed results.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { columns, makeItem } from '../src/grid-scenario.ts';

const skip = browserSkip();

const ROW = 32;
const HEAD = 2;
const TOTAL = 100_000;
const COL = Object.fromEntries(columns.map((c, d) => [c.id, d]));

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/grid-range.html?delay=100`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  await loaded(tab, 0);
  await settled(tab);
  tab.done = () => context.close();
  return tab;
}

const log = (tab) => tab.evaluate(() => window.server.log());
const loaded = (tab, i) => tab.waitForFunction((i) => window.grid.getRows().rows[i] !== undefined, i);
const settled = (tab) => tab.waitForFunction(() => window.server.log().every((c) => c.answer || c.aborted) && window.connection.pending === 0);
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-grid-live').textContent);
/** The focused element: its row and column indexes, its text, and whether its row is busy. */
const active = (tab) =>
  tab.evaluate(() => {
    const a = document.activeElement;
    const row = a.closest('[role=row]');
    return { row: Number(row?.getAttribute('aria-rowindex')), col: Number(a.getAttribute('aria-colindex')), text: a.textContent, busy: row?.getAttribute('aria-busy') ?? null };
  });
/** Body row `i`: busy flag, the wide placeholder text, and the text of the Name cell. */
const rowAt = (tab, i) =>
  tab.evaluate((index) => {
    const el = document.querySelector(`.fs-grid-body [role=row][aria-rowindex="${index}"]:not([hidden])`);
    return el && { busy: el.getAttribute('aria-busy'), wide: el.querySelector('.fs-grid-group')?.textContent ?? null, name: el.querySelector('[aria-colindex="1"]:not(.fs-grid-group)')?.textContent ?? null };
  }, i + 1 + HEAD);

test('Enter and Space on a failed block row retry it, and focus stays on the row as its records arrive', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => void (window.server.failNext = 1));
  const n = (await log(tab)).length;
  /** Every request since `n` answered or aborted, except the one failed block. */
  const onlyFailedOpen = () => tab.waitForFunction((n) => window.server.log().slice(n).filter((c) => !c.answer && !c.aborted).length === 1 && document.querySelector('.fs-grid-body .fs-grid-retry'), n);
  await tab.evaluate((y) => void (document.querySelector('.fs-grid').scrollTop = y), 3000 * ROW);
  await onlyFailedOpen();
  const failed = (await log(tab)).slice(n).find((c) => !c.answer && !c.aborted);
  const row = failed.start + 10;
  await tab.evaluate((r) => window.grid.focusCell(r, 0), row);
  await onlyFailedOpen();
  assert.deepEqual(await rowAt(tab, row), { busy: null, wide: 'Rows did not load: Server unavailableRetry', name: null });
  assert.equal((await active(tab)).row, row + 1 + HEAD, 'focus is on the failed row');

  await tab.evaluate(() => void (window.server.failNext = 1));
  let before = (await log(tab)).length;
  await tab.keyboard.press('Enter');
  await tab.waitForFunction((n) => window.server.calls.length > n && window.server.failNext === 0 && document.querySelector('.fs-grid-body .fs-grid-retry'), before);
  assert.deepEqual((await log(tab)).slice(before).map((c) => c.start), [failed.start], 'Enter asks for the failed block, and only it');
  assert.equal((await rowAt(tab, row)).wide, 'Rows did not load: Server unavailableRetry', 'the second failure shows again');
  assert.equal((await active(tab)).row, row + 1 + HEAD);

  before = (await log(tab)).length;
  await tab.keyboard.press('Space');
  await loaded(tab, row);
  const again = (await log(tab)).slice(before);
  assert.equal(again[0].start, failed.start, 'Space asks for the failed block again');
  assert.ok(again.every((c) => c.start >= failed.start && c.start < failed.start + failed.count), `and continues only inside it: ${again.map((c) => c.start)}`);
  const shown = await rowAt(tab, row);
  assert.deepEqual([shown.busy, shown.wide, shown.name], [null, null, makeItem(row).name], 'the records replace the error');
  assert.deepEqual(await active(tab).then((a) => [a.row, a.col, a.text]), [row + 1 + HEAD, 1, makeItem(row).name], 'focus is on the arrived Name cell');
  await tab.done();
});

test('Enter on the header of a key the server cannot sort announces why and asks for nothing', { skip }, async () => {
  const tab = await open();
  const n = (await log(tab)).length;
  await tab.evaluate((d) => window.grid.focusCell(-2, d), COL.m2);
  await tab.keyboard.press('Enter');
  assert.equal(await live(tab), 'The server cannot sort by Spent h');
  const head = (d) => tab.evaluate((d) => document.querySelector(`[role=columnheader][aria-colindex="${d + 1}"]`).getAttribute('aria-sort'), d);
  assert.equal(await head(COL.m2), null);
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().sort), []);

  await tab.evaluate((d) => window.grid.focusCell(-2, d), COL.m1);
  await tab.keyboard.press('Enter');
  await tab.evaluate((d) => window.grid.focusCell(-2, d), COL.id);
  await tab.keyboard.press('Shift+Enter');
  await tab.evaluate((d) => window.grid.focusCell(-2, d), COL.name);
  await tab.keyboard.press('Shift+Enter');
  assert.equal(await live(tab), 'The server sorts by at most 2 columns');
  assert.equal(await head(COL.name), null, 'a key past maxSort is not taken');
  await settled(tab);
  const sorts = (await log(tab)).slice(n).map((c) => JSON.stringify(c.query.sort));
  assert.ok(!sorts.some((s) => s.includes('m2') || s.includes('name')), `no request sorts by Spent h or Name: ${[...new Set(sorts)]}`);
  assert.deepEqual(await tab.evaluate(() => window.server.log().at(-1).query.sort), [{ col: 'm1', dir: 'asc' }, { col: 'id', dir: 'asc' }]);
  await tab.done();
});

test('Ctrl+End jumps to the last server row before it arrives, asks for its block at once, and keeps focus there', { skip }, async () => {
  const tab = await open();
  const n = (await log(tab)).length;
  await tab.evaluate(() => window.grid.focusCell(0, 0));
  await tab.keyboard.press('Control+End');
  const last = TOTAL + HEAD;
  const at = await active(tab);
  assert.equal(at.row, last, 'focus is on the last row');
  assert.equal(at.busy, 'true', 'which has not arrived');
  await tab.waitForFunction(() => window.grid.getRows().rows[99_999] !== undefined);
  const calls = (await log(tab)).slice(n);
  assert.ok(calls.every((c) => c.start >= 99_000), `only blocks near the end are asked for: ${calls.map((c) => c.start)}`);
  assert.ok(calls.some((c) => c.start <= 99_999 && c.start + c.count > 99_999 && c.cursor === undefined), 'the last block is asked for without a cursor');
  const now = await active(tab);
  assert.deepEqual([now.row, now.col, now.busy], [last, columns.length, null], 'focus is on the last cell of the arrived row');
  const due = await tab.evaluate(() => window.store.get(99_999).due);
  assert.equal(now.text, due);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid').scrollTop + document.querySelector('.fs-grid').clientHeight >= document.querySelector('.fs-grid').scrollHeight - 1), true, 'scrolled to the bottom');
  await tab.done();
});

test('an edit in range mode is saved through the provider: the server returns the new value to a later query', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.grid.focusCell(3, 0));
  await tab.keyboard.press('F2');
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('renamed three');
  await tab.keyboard.press('Enter');
  assert.equal((await rowAt(tab, 3)).name, 'renamed three', 'the cell shows the edit');
  assert.equal(await tab.evaluate(() => window.store.get(3).name), 'renamed three');
  await settled(tab);

  const n = (await log(tab)).length;
  await tab.locator('input[aria-label="Name filter"]').fill('renamed');
  await tab.waitForFunction((n) => window.server.calls.length > n && window.server.log().at(-1).answer, n);
  const answer = (await log(tab)).at(-1);
  assert.deepEqual([answer.query.filters, answer.answer.total], [{ name: { kind: 'text', op: 'contains', value: 'renamed' } }, 1], 'the server filters on the saved name');
  await loaded(tab, 0);
  assert.equal((await rowAt(tab, 0)).name, 'renamed three');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-rowcount')), String(1 + HEAD));
  await tab.done();
});
