// Export of every row of a server grid on grid-export-all.html: the file holds every row of the query in its order while
// the grid and the store stay as they were; the cancel button, Escape, a failed page and the limit end it with no file;
// what is announced; the query of a saved view; a right-to-left page; and the same through the grid of each wrapper.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { readXlsx } from '@flowact/export';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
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

async function open(search, page = 'grid-export-all') {
  const context = await browser.newContext({ viewport: { width: 1000, height: 600 }, timezoneId: 'Asia/Seoul', acceptDownloads: true });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(`${base}/${page}.html${search}`);
  await tab.waitForFunction(() => window.grid?.getRows().rows[0] !== undefined);
  // Every text of the live region, in order.
  await tab.evaluate(() => {
    window.said = [];
    const live = document.querySelector('#bar [role=status]');
    if (live) new MutationObserver(() => live.textContent && window.said.push(live.textContent)).observe(live, { childList: true });
  });
  tab.done = () => context.close();
  return tab;
}
const exportButton = (tab) => tab.getByRole('button', { name: 'Export all rows' });
const cancelButton = (tab) => tab.getByRole('button', { name: 'Cancel', exact: true });
const said = (tab) => tab.evaluate(() => window.said);
const active = (tab) => tab.evaluate(() => document.activeElement.textContent);
const shown = (tab) => tab.evaluate(() => ({ top: document.querySelector('.fs-grid').scrollTop, ids: window.store.ids().length, count: window.grid.getRows().count, state: window.grid.getColumnState() }));
const ended = (tab, text) => tab.waitForFunction((t) => window.said.at(-1)?.startsWith(t), text);
const plain = (cell) => (cell !== null && typeof cell === 'object' && 'value' in cell ? cell.value : cell);
const sheetOf = async (download) => (await readXlsx(await readFile(await download.path()), { full: true })).sheets[0];

test('the file has every row of the view in its order, and the grid is as it was', { skip }, async () => {
  const state = { columns: [], sort: [{ col: 'm1', dir: 'desc' }], filters: { m1: { kind: 'number', min: 100 } } };
  const tab = await open(`?rows=2000&delay=10&state=${encodeURIComponent(JSON.stringify(state))}`);
  // The grid asks for a block of 100 and the server answers 50 at a time: its own second page comes before the export.
  await tab.waitForFunction(() => window.store.ids().length === 100);
  const before = await shown(tab);
  const download = tab.waitForEvent('download');
  await exportButton(tab).focus();
  await tab.keyboard.press('Enter');
  assert.equal(await active(tab), 'Cancel', 'the cancel button is where the keys are');
  const sheet = await sheetOf(await download);
  await ended(tab, 'Exported');
  assert.equal(await active(tab), 'Export all rows');
  assert.deepEqual(await shown(tab), before, 'scroll place, store, rows and state');
  const total = before.count;
  const texts = sheet.rows.map((r) => ('cells' in r ? r.cells : r));
  const at = texts[0].map(plain).indexOf('Estimate h');
  const values = texts.slice(1, 1 + total).map((r) => plain(r[at]));
  assert.ok(total > 100 && total < 2000, `${total} rows pass the filter`);
  assert.equal(values.length, total);
  assert.ok(values.every((v, i) => v >= 100 && (i === 0 || v <= values[i - 1])), 'filtered and sorted by the server');
  assert.equal(texts[1][at].style.formatCode, '"$"#,##0.00');
  assert.equal(sheet.autoFilter.rows, total + 1);
  assert.ok(sheet.validations.some((v) => v.list.includes('North')), JSON.stringify(sheet.validations));
  assert.equal(sheet.print.orientation, 'landscape');
  const words = await said(tab);
  assert.deepEqual(words, ['Reading the rows', '25% read', '50% read', '75% read', `Exported ${total.toLocaleString('en-US')} rows`]);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('the button, Escape, a failed page and the limit end it without a file', { skip }, async () => {
  const tab = await open('?rows=5000&delay=60');
  let files = 0;
  tab.on('download', () => files++);
  await exportButton(tab).click();
  const bar = tab.getByRole('progressbar', { name: 'Rows read' });
  await tab.waitForFunction(() => document.querySelector('progress').value > 100);
  assert.equal(await bar.evaluate((e) => e.max), 5000);
  await cancelButton(tab).click();
  await ended(tab, 'Export canceled');
  assert.equal(await active(tab), 'Export all rows');
  assert.deepEqual([await bar.count(), await cancelButton(tab).count()], [0, 0], 'both are gone');
  const calls = await tab.evaluate(() => window.server.calls.length);
  assert.equal(await tab.evaluate(() => window.server.log().at(-1).aborted), true);

  await tab.keyboard.press('Space');
  await tab.waitForFunction((n) => window.server.calls.length > n + 1, calls);
  await tab.keyboard.press('Escape');
  await tab.waitForFunction(() => window.said.filter((t) => t === 'Export canceled').length === 2);

  await tab.evaluate(() => void (window.server.failNext = 1));
  await exportButton(tab).click();
  await ended(tab, 'Not exported: Server unavailable');
  assert.equal(files, 0);
  await tab.done();

  const small = await open('?rows=5000&delay=10&max=1000');
  await exportButton(small).click();
  await ended(small, 'Not exported: more than 1,000 rows');
  await small.done();
});

test('without a count the bar has no value, and right to left the bar runs from the right', { skip }, async () => {
  const tab = await open('?rows=600&delay=40&total=off&dir=rtl');
  const download = tab.waitForEvent('download');
  await exportButton(tab).click();
  await tab.waitForFunction(() => /^\d+ rows$/.test(document.querySelector('#bar progress + button + span').textContent));
  const place = await tab.evaluate(() => ({ value: document.querySelector('progress').hasAttribute('value'), bar: document.querySelector('progress').getBoundingClientRect().x, cancel: document.querySelector('progress + button').getBoundingClientRect().x }));
  assert.equal(place.value, false);
  assert.ok(place.cancel < place.bar, 'the cancel button stands after the bar');
  assert.equal((await sheetOf(await download)).rows.length, 601);
  await ended(tab, 'Exported 600 rows');
  assert.deepEqual(await said(tab), ['Reading the rows', 'Exported 600 rows']);
  await tab.done();
});

for (const fw of ['react', 'vue', 'svelte', 'angular']) {
  test(`${fw}: every row through the grid the wrapper hands out`, { skip }, async () => {
    const tab = await open('?rows=300&delay=5', `grid-range-${fw}`);
    const got = await tab.evaluate(async () => {
      const held = window.store.ids().length;
      const rows = await window.loadAllRows(window.grid);
      const sheet = window.gridSheet(window.grid, { rows, autoFilter: true, lists: true, currency: { m1: 'EUR' } });
      return { records: rows.records.size, rows: sheet.rows.length, filter: sheet.autoFilter.rows, lists: sheet.validations.length > 0, euro: JSON.stringify(sheet.rows[1]).includes('€'), kept: window.store.ids().length === held };
    });
    // A header row, and no summary row: this server sends no totals.
    assert.deepEqual(got, { records: 300, rows: 301, filter: 301, lists: true, euro: true, kept: true });
    await tab.done();
  });
}
