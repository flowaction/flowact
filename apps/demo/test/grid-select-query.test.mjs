// `selectAll: 'query'` in Grid range mode on test/grid-select-query-fixture, grid-range.html's 100,000 row server
// with a checkbox column: the header checkbox, Ctrl/Cmd+A and Grid.selectAll() select the query itself, the rows the
// user takes out become `all.except`, the selection has no `rows` for code that reads an id list, a new filter clears
// it while a new sort keeps it, and the checkbox, the keyboard and the announced count say the same thing. Real
// pointer and keyboard input. Builds the fixture into a temp dir. Needs a browser.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();

const ROW = 32;
const HEAD = 2;
const TOTAL = 100_000;

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('grid-select-query-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '?delay=50', wait = true) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base + query);
  await tab.waitForFunction(() => window.grid !== undefined);
  if (wait) {
    await tab.waitForFunction(() => window.grid.getRows().rows[0] !== undefined);
    await settled(tab);
  }
  tab.errors = errors;
  tab.done = async () => {
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  };
  return tab;
}

const settled = (tab) => tab.waitForFunction(() => window.server.log().every((c) => c.answer || c.aborted) && window.connection.pending === 0);
const shape = (tab) => tab.evaluate(() => window.shape());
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
/** The checkbox cell of display row `i`, which a click toggles. */
const rowCheck = (tab, i) => tab.locator(`.fs-grid-body [aria-rowindex="${i + 1 + HEAD}"] [aria-colindex="1"]`);
/** The id of the record on display row `i`. */
const idAt = (tab, i) => tab.evaluate((at) => window.grid.getRows().rows[at]?.id, i);

test('the header checkbox selects the query itself, and the selection carries no row ids', { skip }, async () => {
  const tab = await open();
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-rowcount')), String(TOTAL + HEAD), 'the grid knows the server total');
  assert.deepEqual(await shape(tab), { rows: [] }, 'nothing selected is still an id list');

  await clickHead(tab);
  const picked = await shape(tab);
  assert.deepEqual(picked.except, [], 'the whole query, nothing taken out');
  assert.equal(picked.rowsKey, false, 'no rows at all: code that reads an id list cannot take it for an empty or a partial selection');
  assert.deepEqual(picked.query.sort, [], 'the query the app sends the server');
  assert.deepEqual(picked.query.filters, {});
  assert.equal(await live(tab), `${TOTAL} rows selected`, 'the announced count is the query, not the rows received');
  assert.match(await headBox(tab), /^- checkbox "Select all rows" \[checked\]$/);
  assert.deepEqual(await events(tab), [picked], 'one onSelectionChange');
  const top = await drawn(tab);
  assert.ok(top.length > 0 && top.every((r) => r.selected === 'true' && r.checked), 'every drawn row is selected');

  await tab.evaluate((y) => void (document.querySelector('.fs-grid').scrollTop = y), 400 * ROW);
  await tab.waitForFunction(() => window.grid.getRows().rows[405] !== undefined);
  await settled(tab);
  const later = await drawn(tab);
  assert.ok(later.length > 0 && later.every((r) => r.selected === 'true' && r.checked), 'rows that arrive later are selected too');
  assert.equal((await events(tab)).length, 1, 'arriving rows report no selection change');
  await tab.done();
});

test('taking two rows out of 100,000 gives two exceptions, by pointer and by keyboard', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.grid.selectAll());
  const first = await idAt(tab, 3);
  const second = await idAt(tab, 5);

  await rowCheck(tab, 3).click();
  assert.deepEqual((await shape(tab)).except, [first], 'the checkbox takes the row out');
  assert.equal(await live(tab), `${TOTAL - 1} rows selected`);

  await tab.evaluate((i) => window.grid.focusCell(i, 1), 5);
  await tab.keyboard.press('Space');
  const two = await shape(tab);
  assert.deepEqual(two.except, [first, second], 'Space takes the focused row out');
  assert.equal(two.rowsKey, false);
  assert.equal(await live(tab), `${TOTAL - 2} rows selected`, 'the announced count agrees with the two exceptions');
  assert.match(await headBox(tab), /^- checkbox "Select all rows" \[checked=mixed\]$/, 'rows taken out: mixed');
  const rows = (await drawn(tab)).filter((r) => r.i === 3 || r.i === 5);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.selected === 'false' && !r.checked), 'the two rows are drawn unselected');

  await tab.keyboard.press('Space');
  assert.deepEqual((await shape(tab)).except, [first], 'Space again puts the row back');
  assert.equal(await live(tab), `${TOTAL - 1} rows selected`);

  await clickHead(tab);
  assert.deepEqual(await shape(tab), { rows: [] }, 'the header checkbox clears the query selection');
  assert.equal(await live(tab), '0 rows selected');
  assert.match(await headBox(tab), /^- checkbox "Select all rows"$/);
  await tab.done();
});

test('a new filter clears the query selection and a new sort keeps it with the query it now sends', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.grid.selectAll());
  await rowCheck(tab, 2).click();
  const out = (await shape(tab)).except;
  assert.equal(out.length, 1);

  await tab.locator('.fs-grid-head [role=columnheader] .fs-grid-label', { hasText: /^Estimate h$/ }).click();
  await tab.waitForFunction(() => window.server.log().some((c) => c.query.sort.length && c.answer));
  await settled(tab);
  const sorted = await shape(tab);
  assert.deepEqual(sorted.except, out, 'the same records answer the sorted query, so the selection stays');
  assert.deepEqual(sorted.query.sort, [{ col: 'm1', dir: 'asc' }], 'and carries the sort the app now sends');
  assert.equal(await live(tab), `${TOTAL - 1} rows selected`);

  await tab.getByLabel('Name filter', { exact: true }).click();
  await tab.keyboard.type('Greenhouse');
  await tab.waitForFunction(() => window.server.log().some((c) => c.query.filters.name && c.answer));
  await settled(tab);
  assert.deepEqual(await shape(tab), { rows: [] }, 'another filter answers with other records, so the selection goes');
  assert.deepEqual((await events(tab)).at(-1), { rows: [] });
  assert.match(await headBox(tab), /^- checkbox "Select all rows"$/);
  assert.equal(await live(tab), '0 rows selected');
  await tab.done();
});

test('a total the grid does not know yet is announced as unknown', { skip }, async () => {
  const tab = await open('?delay=4000', false);
  await tab.evaluate(() => window.grid.selectAll());
  assert.deepEqual((await shape(tab)).except, [], 'the query is selected before a row has arrived');
  assert.equal(await live(tab), 'All rows selected', 'no count is announced while the grid does not know one');
  assert.match(await headBox(tab), /^- checkbox "Select all rows" \[checked\]$/);
  await tab.done();
});

test('a grid that cannot make query selections shows none it is given', { skip }, async () => {
  const tab = await open('?mode=received&initial=query');
  assert.deepEqual(await shape(tab), { rows: [] }, 'the option is off, so the query selection it was made with is an empty row selection');
  assert.match(await headBox(tab), /^- checkbox "Select all rows"$/);
  const top = await drawn(tab);
  assert.ok(top.length > 0 && top.every((r) => r.selected === 'false' && !r.checked), 'no row is drawn selected');
  await tab.done();
});

test('a query selection given at creation is drawn, and goes when another filter answers', { skip }, async () => {
  const tab = await open('?initial=query');
  const picked = await shape(tab);
  assert.deepEqual(picked.except, [], 'the grid shows the query it was made with');
  assert.equal(picked.rowsKey, false);
  const top = await drawn(tab);
  assert.ok(top.length > 0 && top.every((r) => r.selected === 'true' && r.checked), 'every drawn row is selected');

  await tab.getByLabel('Name filter', { exact: true }).click();
  await tab.keyboard.type('Greenhouse');
  await tab.waitForFunction(() => window.server.log().some((c) => c.query.filters.name && c.answer));
  await settled(tab);
  assert.deepEqual((await events(tab)).at(-1), { rows: [] }, 'another filter answers with other records, so the grid reports the selection gone');
  await tab.done();
});

test('a query selection for another query is taken as an empty row selection', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.grid.selectAll());
  await rowCheck(tab, 1).click();
  const stale = await shape(tab);
  assert.equal(stale.except.length, 1);

  await tab.getByLabel('Name filter', { exact: true }).click();
  await tab.keyboard.type('Greenhouse');
  await tab.waitForFunction(() => window.server.log().some((c) => c.query.filters.name && c.answer));
  await settled(tab);
  assert.deepEqual(await shape(tab), { rows: [] }, 'the filter cleared it');

  await tab.evaluate((s) => window.grid.setSelection({ all: { query: s.query, except: s.except }, anchor: null, ranges: [] }), stale);
  assert.deepEqual(await shape(tab), { rows: [] }, 'putting the old selection back names records this query does not answer, so the grid takes none of it');
  const rows = await drawn(tab);
  assert.ok(rows.length > 0 && rows.every((r) => r.selected === 'false' && !r.checked), 'no row is drawn selected');
  assert.match(await headBox(tab), /^- checkbox "Select all rows"$/);

  const now = await tab.evaluate(() => window.grid.getColumnState());
  await tab.evaluate((filters) => window.grid.setSelection({ all: { query: { sort: [{ col: 'm1', dir: 'desc' }], filters, zone: 'Asia/Seoul' }, except: [] }, anchor: null, ranges: [] }), now.filters);
  const sorted = await shape(tab);
  assert.deepEqual(sorted.except, [], 'the same records answer a query that only sorts differently, so the grid takes it');
  assert.deepEqual(sorted.query.sort, [], 'and holds the query it sends now, not the one it was given');
  await tab.done();
});

test('a row the source keeps out of row selection is neither drawn nor counted', { skip }, async () => {
  const tab = await open('?selectable=skip');
  await tab.evaluate(() => window.grid.selectAll());
  const out = await tab.evaluate(() => window.skippedRows());
  assert.ok(out > 0, 'the fixture keeps some received records out');
  const rows = await drawn(tab);
  assert.ok(rows.length > 0 && rows.some((r) => !r.checked) && rows.some((r) => r.checked), 'the kept out rows are drawn unticked beside the selected ones');
  assert.equal(await live(tab), `${TOTAL - out} rows selected`, 'and the count leaves out the ones the grid knows about');
  await tab.done();
});

test('a record of an earlier query the source keeps out does not lower the count', { skip }, async () => {
  const tab = await open('?selectable=skip');
  assert.ok((await tab.evaluate(() => window.skippedRows())) > 0, 'the first window holds records kept out of row selection');

  // Every record kept out here is a phase named Design, so a query for Plan answers with none of them, while the
  // store still holds the ones the first query sent.
  await tab.getByLabel('Name filter', { exact: true }).click();
  await tab.keyboard.type('Plan');
  await tab.waitForFunction(() => window.server.log().some((c) => c.query.filters.name && c.answer));
  await settled(tab);
  const inStore = await tab.evaluate(() => window.skippedRows());
  const inWindow = await tab.evaluate(() => window.windowSkipped());
  assert.ok(inStore > 0 && inWindow === 0, `the store keeps ${inStore} of them, this query answers with ${inWindow}`);

  await tab.evaluate(() => window.grid.selectAll());
  const total = Number(await tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-rowcount'))) - HEAD;
  assert.ok(total > 0, 'the query answers with rows');
  assert.equal(await live(tab), `${total} rows selected`, 'only the records this query answers with count out');
  await tab.done();
});
