// Select all in Grid range mode on test/grid-range-select-fixture, grid-range.html's server
// with a checkbox column: the header checkbox, Ctrl/Cmd+A, and Grid.selectAll() select the rows received for the current query, not the
// server total and not records the store kept from an earlier sort, and rows that arrive later are not selected.
// The expected rows come from the server's answers and the scenario's order. Builds the fixture into a temp dir.
// Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';
import { columns, makeItems } from '../src/grid-scenario.ts';

const skip = browserSkip();

const ROW = 32;
const HEAD = 2;
const TOTAL = 100_000;
const SORT = [{ col: 'm1', dir: 'asc' }];
const m1 = columns.find((c) => c.id === 'm1').value;
const DESC = [{ col: 'm1', dir: 'desc' }];
const ORDER = makeItems(TOTAL)
  .sort((a, b) => m1(a) - m1(b) || a.id - b.id)
  .map((r) => r.id);
const DESC_ORDER = makeItems(TOTAL)
  .sort((a, b) => m1(b) - m1(a) || a.id - b.id)
  .map((r) => r.id);

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('grid-range-select-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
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
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}?delay=50`);
  await tab.waitForFunction(() => window.grid?.getRows().rows[0] !== undefined);
  await settled(tab);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const settled = (tab) => tab.waitForFunction(() => window.server.log().every((c) => c.answer || c.aborted) && window.connection.pending === 0);
/** The ids the server answered for `sort` (m1 ascending by default), whose server order is `order`. */
const received = async (tab, sort = SORT, order = ORDER) => {
  const calls = await tab.evaluate(() => window.server.log());
  const at = new Set();
  for (const c of calls) {
    if (!c.answer || c.aborted || JSON.stringify(c.query.sort) !== JSON.stringify(sort)) continue;
    const from = c.cursor?.at ?? c.start;
    for (let p = from; p < from + c.answer.rows; p++) at.add(p);
  }
  return [...at].sort((a, b) => a - b).map((p) => order[p]);
};
const selected = (tab) => tab.evaluate(() => window.grid.getSelection().rows);
const events = (tab) => tab.evaluate(() => window.events);
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-grid-live').textContent);
const headBox = (tab) => tab.getByRole('checkbox', { name: 'Select all rows' }).ariaSnapshot();
const clickHead = (tab) => tab.getByRole('columnheader').filter({ has: tab.getByLabel('Select all rows') }).click();
/** Mounted record rows: display index from 0, aria-selected, and whether the row checkbox is checked. */
const drawn = (tab) =>
  tab.evaluate(
    (head) =>
      [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden]):not([aria-busy])')]
        .filter((r) => r.querySelector('.fs-grid-check'))
        .map((r) => ({ i: Number(r.getAttribute('aria-rowindex')) - 1 - head, selected: r.getAttribute('aria-selected'), checked: r.querySelector('.fs-grid-check').checked })),
    HEAD,
  );
const sorted = (ids) => [...ids].sort((a, b) => a - b);

test('select all in range mode takes the rows received for the current query, and rows that arrive later stay unselected', { skip }, async () => {
  const tab = await open();
  await tab.locator('.fs-grid-head [role=columnheader] .fs-grid-label', { hasText: /^Estimate h$/ }).click();
  await tab.waitForFunction(() => window.server.log().some((c) => c.query.sort.length && c.answer));
  await settled(tab);
  const first = await received(tab);
  assert.ok(first.length > 0 && first.length < TOTAL);
  assert.ok((await tab.evaluate(() => window.store.ids().length)) > first.length, 'the store still holds the rows of the unsorted window');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-rowcount')), String(TOTAL + HEAD), 'the grid knows the server total');
  assert.match(await headBox(tab), /^- checkbox "Select all rows"$/, 'nothing selected: unchecked');

  await clickHead(tab);
  assert.deepEqual(sorted(await selected(tab)), sorted(first), 'the header checkbox selects exactly the received rows of the current query');
  assert.deepEqual(await events(tab), [await selected(tab)], 'one onSelectionChange with the same ids');
  assert.equal(await live(tab), `${first.length} rows selected`);
  assert.match(await headBox(tab), /^- checkbox "Select all rows" \[checked\]$/);
  const top = await drawn(tab);
  assert.ok(top.length > 0 && top.every((r) => r.selected === 'true' && r.checked), 'every mounted received row is drawn selected');

  await tab.evaluate((y) => void (document.querySelector('.fs-grid').scrollTop = y), (first.length + 20) * ROW);
  await tab.waitForFunction((n) => window.grid.getRows().rows[n + 20] !== undefined, first.length);
  await settled(tab);
  const more = await received(tab);
  assert.ok(more.length > first.length && more.length < TOTAL);
  assert.deepEqual(sorted(await selected(tab)), sorted(first), 'rows received after select all are not selected');
  assert.equal((await events(tab)).length, 1, 'arriving rows report no selection change');
  assert.match(await headBox(tab), /^- checkbox "Select all rows" \[checked=mixed\]$/, 'some received rows unselected: mixed');
  const later = (await drawn(tab)).filter((r) => r.i >= first.length);
  assert.ok(later.length > 0 && later.every((r) => r.selected === 'false' && !r.checked), 'the later rows are drawn unselected');

  await tab.evaluate((i) => window.grid.focusCell(i, 2), first.length + 5);
  await tab.keyboard.press('ControlOrMeta+a');
  assert.deepEqual(sorted(await selected(tab)), sorted(more), 'Ctrl/Cmd+A selects every row received so far');
  assert.deepEqual((await events(tab)).at(-1), await selected(tab));
  assert.equal(await live(tab), `${more.length} rows selected`);
  assert.match(await headBox(tab), /^- checkbox "Select all rows" \[checked\]$/);

  await clickHead(tab);
  assert.deepEqual(await selected(tab), []);
  assert.deepEqual((await events(tab)).at(-1), [], 'from checked the header clears the selection');
  assert.match(await headBox(tab), /^- checkbox "Select all rows"$/);

  await tab.evaluate(() => window.grid.selectAll());
  assert.deepEqual(sorted(await selected(tab)), sorted(more), 'selectAll() selects the rows received so far, like Ctrl/Cmd+A');
  assert.deepEqual((await events(tab)).at(-1), await selected(tab));
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a new sort keeps the selection, the header shows mixed for rows not received, and clearing from checked drops them all', { skip }, async () => {
  const tab = await open();
  const metric = tab.locator('.fs-grid-head [role=columnheader] .fs-grid-label', { hasText: /^Estimate h$/ });
  await metric.click();
  await tab.waitForFunction(() => window.server.log().some((c) => c.query.sort.length && c.answer));
  await settled(tab);
  const first = await received(tab);
  await clickHead(tab);
  assert.deepEqual(sorted(await selected(tab)), sorted(first));

  await metric.click();
  await tab.waitForFunction(() => window.server.log().some((c) => c.query.sort[0]?.dir === 'desc' && c.answer));
  await settled(tab);
  const second = await received(tab, DESC, DESC_ORDER);
  assert.ok(second.length > 0 && second.every((id) => !first.includes(id)), 'the descending window holds none of the ascending rows');
  assert.deepEqual(sorted(await selected(tab)), sorted(first), 'the new sort keeps the selection');
  assert.equal((await events(tab)).length, 1, 'the new sort reports no selection change');
  assert.match(await headBox(tab), /^- checkbox "Select all rows" \[checked=mixed\]$/, 'selected rows the new query has not received: mixed');
  assert.equal(await live(tab), `${first.length} rows selected`, 'the live region still names the size of the selection');
  const shown = await drawn(tab);
  assert.ok(shown.length > 0 && shown.every((r) => r.selected === 'false' && !r.checked), 'the received rows are drawn unselected');

  await clickHead(tab);
  const both = sorted([...first, ...second]);
  assert.deepEqual(sorted(await selected(tab)), both, 'from mixed the header adds the received rows to the kept ones');
  assert.equal(await live(tab), `${both.length} rows selected`);
  assert.match(await headBox(tab), /^- checkbox "Select all rows" \[checked\]$/);

  await clickHead(tab);
  assert.deepEqual(await selected(tab), [], 'from checked the header clears the rows of the earlier sort too');
  assert.deepEqual((await events(tab)).at(-1), []);
  assert.equal(await live(tab), '0 rows selected');
  assert.match(await headBox(tab), /^- checkbox "Select all rows"$/);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});
