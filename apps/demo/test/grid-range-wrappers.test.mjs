// One range mode scenario on grid-range.html, which uses
// grid-range-setup.ts. The page must show placeholders and then rows, ask the server for the same windows, and
// send the same ServerQuery for a header sort as the engine. A `support` prop change on the React, Vue, Angular, and Svelte pages must
// reach the grid. Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

const ROW = 32;
const HEAD = 2;
const ZONE = 'Asia/Seoul';
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];
const pageOf = (fw) => (fw === 'vanilla' ? 'grid-range.html' : `grid-range-${fw}.html`);

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(fw, search = '?delay=300') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: ZONE });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${pageOf(fw)}${search}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const log = (tab) => tab.evaluate(() => window.server.log().map(({ query, start, count, cursor }) => ({ query, start, count, cursor })));
const loaded = (tab, i) => tab.waitForFunction((i) => window.grid.getRows().rows[i] !== undefined, i);
const settled = (tab) => tab.waitForFunction(() => window.server.calls.length > 0 && window.server.log().every((c) => c.answer || c.aborted) && window.connection.pending === 0);
const scrollTo = (tab, row) => tab.evaluate((y) => void (document.querySelector('.fs-grid').scrollTop = y), row * ROW);
/** Body row `i` as the DOM shows it: busy flag, cell text by header label, and the placeholder text. */
const rowAt = (tab, i) =>
  tab.evaluate((index) => {
    const el = document.querySelector(`.fs-grid-body [role=row][aria-rowindex="${index}"]:not([hidden])`);
    if (!el) return null;
    const labels = Object.fromEntries([...document.querySelectorAll('.fs-grid-head [role=columnheader]')].map((h) => [h.getAttribute('aria-colindex'), h.querySelector('.fs-grid-label')?.textContent]));
    const cells = Object.fromEntries([...el.querySelectorAll('[role=gridcell]:not(.fs-grid-group)')].map((c) => [labels[c.getAttribute('aria-colindex')], c.textContent]));
    return { busy: el.getAttribute('aria-busy'), cells, wide: el.querySelector('.fs-grid-group')?.textContent ?? null };
  }, i + 1 + HEAD);
const header = (tab, label) =>
  tab.evaluate((label) => {
    const h = [...document.querySelectorAll('.fs-grid-head [role=columnheader]')].find((e) => e.querySelector('.fs-grid-label')?.textContent === label);
    return { sort: h.getAttribute('aria-sort'), title: h.title };
  }, label);
const clickHeader = (tab, label) => tab.locator('.fs-grid-head [role=columnheader] .fs-grid-label', { hasText: new RegExp(`^${label}$`) }).click();
const rowCount = (tab) => tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-rowcount'));

test('the vanilla page asks for the same windows, shows placeholders then rows, and sends the same sort query', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    // Long enough for a slow machine to read the placeholder before the rows replace it.
    const tab = await open(fw, '?delay=1500');
    const run = { placeholder: await rowAt(tab, 0), first: (await log(tab))[0] };
    await loaded(tab, 60);
    run.rows = { first: await rowAt(tab, 0), count: await rowCount(tab) };
    await scrollTo(tab, 5000);
    await loaded(tab, 5000);
    run.jump = (await log(tab)).find((c) => c.start >= 1000);
    run.far = await rowAt(tab, 5000);
    await scrollTo(tab, 0);
    await loaded(tab, 0);
    await settled(tab);
    const n = (await log(tab)).length;
    await clickHeader(tab, 'Estimate h');
    await tab.waitForFunction((n) => window.server.calls.length > n, n);
    run.sort = { request: (await log(tab))[n], header: await header(tab, 'Estimate h') };
    runs[fw] = run;
    assert.deepEqual(tab.errors, [], fw);
    await tab.done();
  }
  const v = runs.vanilla;
  assert.deepEqual([v.placeholder.busy, v.placeholder.wide], ['true', 'Loading…'], 'a placeholder row before its page arrives');
  assert.deepEqual(v.first, { query: { sort: [], filters: {}, zone: ZONE }, start: 0, count: 100, cursor: undefined }, 'the first window');
  assert.deepEqual([v.rows.first.busy, v.rows.first.cells.Name, v.rows.count], [null, 'Greenhouse retrofit', String(100_000 + HEAD)], 'rows replace the placeholders');
  assert.deepEqual([v.jump.count, v.jump.cursor, v.far.cells.Name], [100, undefined, 'Greenhouse retrofit 126'], 'a scroll asks for the far window');
  assert.deepEqual(v.sort, { request: { query: { sort: [{ col: 'm1', dir: 'asc' }], filters: {}, zone: ZONE }, start: 0, count: 100, cursor: undefined }, header: { sort: 'ascending', title: '' } }, 'a sort sends a ServerQuery');
});

for (const fw of WRAPPERS) {
  test(`${fw}: a new support prop reaches the grid`, { skip }, async () => {
    const tab = await open(fw, '?delay=50');
    await loaded(tab, 0);
    await settled(tab);
    assert.equal((await header(tab, 'Estimate h')).title, '');
    await tab.evaluate(() => window.demo.support({ sort: ['name'], maxSort: 1, filter: {} }));
    await frames(tab);
    assert.deepEqual(await header(tab, 'Estimate h'), { sort: null, title: 'The server cannot sort by Estimate h' });
    await loaded(tab, 0);
    assert.equal((await rowAt(tab, 0)).cells.Name, 'Greenhouse retrofit', 'still in range mode');
    assert.equal(await tab.$$eval('.fs-grid', (g) => g.length), 1, 'one grid');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}
