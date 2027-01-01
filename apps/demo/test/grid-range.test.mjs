// Grid range mode on grid-range.html: 100,000 server rows paged
// 50 at a time with a cursor. The requests the page's provider receives are the behavior under test: the window
// around the visible rows, the cursor of the page before, and sort and filter only for keys the server supports.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { makeItem } from '../src/grid-scenario.ts';

const skip = browserSkip();

const ROW = 32;
const HEAD = 2;
const OVERSCAN = 400;
const ZONE = 'Asia/Seoul';
/** Announced when a column state brought a filter tree the grid could not apply, whichever step refused it. */
const DROPPED = 'This filter was dropped: the rows are not filtered by it';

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

async function open(search = '?delay=100', context) {
  const own = !context;
  context ??= await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: ZONE });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/grid-range.html${search}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = () => (own ? context.close() : tab.close());
  return tab;
}

const log = (tab) => tab.evaluate(() => window.server.log());
const loaded = (tab, i) => tab.waitForFunction((i) => window.grid.getRows().rows[i] !== undefined, i);
const scrollTo = (tab, row) => tab.evaluate((y) => void (document.querySelector('.fs-grid').scrollTop = y), row * ROW);
/** Body row `i` as the DOM shows it: busy flag, text of its cells by header label, and the placeholder text. */
const rowAt = (tab, i) =>
  tab.evaluate((index) => {
    const el = document.querySelector(`.fs-grid-body [role=row][aria-rowindex="${index}"]:not([hidden])`);
    if (!el) return null;
    const labels = Object.fromEntries([...document.querySelectorAll('.fs-grid-head [role=columnheader]')].map((h) => [h.getAttribute('aria-colindex'), h.querySelector('.fs-grid-label')?.textContent]));
    const cells = Object.fromEntries([...el.querySelectorAll('[role=gridcell]:not(.fs-grid-group)')].map((c) => [labels[c.getAttribute('aria-colindex')], c.textContent]));
    return { busy: el.getAttribute('aria-busy'), cells, wide: el.querySelector('.fs-grid-group')?.textContent ?? null, retry: !!el.querySelector('.fs-grid-group button') };
  }, i + 1 + HEAD);
const header = (tab, label) =>
  tab.evaluate((label) => {
    const h = [...document.querySelectorAll('.fs-grid-head [role=columnheader]')].find((e) => e.querySelector('.fs-grid-label')?.textContent === label);
    const f = document.querySelector(`.fs-grid-fcell[aria-colindex="${h.getAttribute('aria-colindex')}"]`);
    return { sort: h.getAttribute('aria-sort'), title: h.title, filter: f.textContent, filterTitle: f.querySelector('[title]')?.title ?? '', editors: [...f.querySelectorAll('input,select,button')].map((e) => e.getAttribute('aria-label')) };
  }, label);
const clickHeader = async (tab, label, modifiers = []) => {
  await tab.locator('.fs-grid-head [role=columnheader] .fs-grid-label', { hasText: new RegExp(`^${label}$`) }).click({ modifiers });
};
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-grid-live').textContent);
const settled = (tab) => tab.waitForFunction(() => window.server.calls.length > 0 && window.server.log().every((c) => c.answer || c.aborted) && window.connection.pending === 0);

test('range mode asks for the rows around the view and shows placeholders until they arrive', { skip }, async () => {
  const tab = await open('?delay=300');
  const first = await rowAt(tab, 0);
  assert.equal(first.busy, 'true', 'row 0 is busy before its page arrives');
  assert.equal(first.wide, 'Loading…', 'a placeholder row says it is loading');
  const meta = await tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    return { role: g.getAttribute('role'), foot: document.querySelector('.fs-grid-foot').hidden };
  });
  assert.deepEqual(meta, { role: 'grid', foot: true }, 'tree, group, and summary row are off in range mode');
  const sheet = await tab.evaluate(() => { try { window.gridSheet(window.grid, { format: 'csv' }); return 'returned'; } catch (e) { return e.message; } });
  assert.match(sheet, /range mode/, 'export refuses a grid that holds only the loaded rows');
  let calls = await log(tab);
  assert.deepEqual(calls[0], { query: { sort: [], filters: {}, zone: ZONE }, start: 0, count: 100, cursor: undefined, aborted: false, answer: undefined }, 'the first block, in the grid zone');

  await loaded(tab, 60);
  const shown = await rowAt(tab, 0);
  assert.equal(shown.busy, null, 'not busy once arrived');
  assert.equal(shown.cells.Name, 'Greenhouse retrofit');
  assert.equal(shown.cells.ID, '0');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-rowcount')), String(100_000 + HEAD), 'the server total sets the row count');
  calls = await log(tab);
  assert.deepEqual(calls.slice(0, 2).map((c) => [c.start, c.count, c.cursor]), [[0, 100, undefined], [50, 50, { at: 50 }]], 'the short page is continued with its cursor');

  const far = 5000;
  await scrollTo(tab, far);
  await loaded(tab, far);
  const block = Math.floor(Math.floor((far * ROW - OVERSCAN) / ROW) / 100) * 100;
  calls = await log(tab);
  const jump = calls.find((c) => c.start >= 1000);
  assert.deepEqual([jump.start, jump.count, jump.cursor], [block, 100, undefined], 'a far block is asked for at once, without a cursor');
  assert.ok(calls.every((c) => c.start < 1000 || c.start >= block), 'blocks between are never asked for');
  assert.equal((await rowAt(tab, far)).cells.Name, makeItem(far).name);
  await tab.done();
});

test('sort and filter reach the server only for the keys it supports', { skip }, async () => {
  const tab = await open();
  await loaded(tab, 0);
  await settled(tab);
  let n = (await log(tab)).length;

  await clickHeader(tab, 'Estimate h');
  await tab.waitForFunction((n) => window.server.calls.length > n, n);
  let calls = await log(tab);
  assert.deepEqual(calls.slice(n)[0], { query: { sort: [{ col: 'm1', dir: 'asc' }], filters: {}, zone: ZONE }, start: 0, count: 100, cursor: undefined, aborted: false, answer: undefined }, 'a new sort asks from row 0');
  assert.equal((await header(tab, 'Estimate h')).sort, 'ascending');
  await loaded(tab, 10);
  const values = [];
  for (let i = 0; i < 10; i++) values.push(Number((await rowAt(tab, i)).cells['Estimate h']));
  assert.deepEqual(values, [...values].sort((a, b) => a - b), 'rows show in server order');

  await settled(tab);
  n = (await log(tab)).length;
  await clickHeader(tab, 'Spent h');
  assert.deepEqual(await header(tab, 'Spent h'), { sort: null, title: 'The server cannot sort by Spent h', filter: 'No server filter', filterTitle: 'The server cannot filter by Spent h', editors: [] }, 'unsupported keys are disabled with a reason');
  assert.equal(await live(tab), 'The server cannot sort by Spent h');
  assert.deepEqual((await header(tab, 'ID')).editors, [], 'a sortable key without server filter has no filter editor');

  await clickHeader(tab, 'ID', ['Shift']);
  await tab.waitForFunction((n) => window.server.calls.length > n, n);
  calls = await log(tab);
  assert.deepEqual(calls.at(-1).query.sort, [{ col: 'm1', dir: 'asc' }, { col: 'id', dir: 'asc' }]);
  await settled(tab);
  n = (await log(tab)).length;
  await clickHeader(tab, 'Name', ['Shift']);
  assert.equal(await live(tab), 'The server sorts by at most 2 columns');
  assert.equal((await header(tab, 'Name')).sort, null, 'a key past maxSort is not taken');

  const ops = await tab.evaluate(() => [...document.querySelector('select[aria-label="Name filter operator"]').options].map((o) => o.value));
  assert.deepEqual(ops, ['contains', 'startsWith'], 'only the text operators the server supports');
  await tab.locator('input[aria-label="Name filter"]').fill('Design');
  await tab.waitForFunction(() => window.server.calls.at(-1).request.query.filters.name?.value === 'Design');
  calls = await log(tab);
  const last = calls.at(-1);
  assert.deepEqual([last.query.filters, last.start, last.cursor], [{ name: { kind: 'text', op: 'contains', value: 'Design' } }, 0, undefined]);
  assert.ok(calls.slice(n, -1).every((c) => c.answer || c.aborted), 'requests of the older query are aborted or done');
  await tab.waitForFunction(() => window.grid.getRows().rows[0] !== undefined && window.server.calls.at(-1).answer);
  assert.match((await rowAt(tab, 0)).cells.Name, /Design/);

  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), sort: [{ col: 'm2', dir: 'asc' }, { col: 'due', dir: 'desc' }], filters: { id: { kind: 'number', min: 5 }, name: { kind: 'text', op: 'equals', value: 'x' }, m1: { kind: 'number', max: 500 } } }));
  const state = await tab.evaluate(() => window.grid.getColumnState());
  assert.deepEqual([state.sort, state.filters], [[{ col: 'due', dir: 'desc' }], { m1: { kind: 'number', max: 500 } }], 'a restored state drops keys and operators the server does not support');
  await tab.waitForFunction(() => window.server.calls.at(-1).request.query.sort[0]?.col === 'due');
  assert.deepEqual((await log(tab)).at(-1).query, { sort: [{ col: 'due', dir: 'desc' }], filters: { m1: { kind: 'number', max: 500 } }, zone: ZONE });
  await tab.done();
});

test('a filter tree the server declares reaches it; one it refuses is dropped before any request', { skip }, async () => {
  const tab = await open();
  await loaded(tab, 0);
  await settled(tab);
  const cond = (key, filter, not) => ({ kind: 'condition', key, filter, ...(not && { not: true }) });
  const name = cond('name', { kind: 'text', op: 'startsWith', value: 'Design' });
  const m1 = cond('m1', { kind: 'number', min: 998 });

  // The page's server declares one group, not nested, so a tree with a group inside a group never leaves the grid.
  let n = (await log(tab)).length;
  for (const [why, where] of [
    ['two levels of groups', { kind: 'or', nodes: [name, { kind: 'and', nodes: [m1, name] }] }],
    ['an operator outside the key list', { kind: 'and', nodes: [cond('name', { kind: 'text', op: 'equals', value: 'Design' })] }],
  ]) {
    await tab.evaluate(() => (document.querySelector('.fs-grid-live').textContent = ''));
    await tab.evaluate((w) => window.grid.setColumnState({ ...window.grid.getColumnState(), where: w }), where);
    assert.equal(await live(tab), DROPPED, why);
    assert.equal(await tab.evaluate(() => window.grid.getColumnState().where), undefined, `${why}: no tree is kept`);
    assert.equal((await log(tab)).length, n, `${why}: the server was asked nothing`);
  }
  // A column the server cannot filter by is not filterable here at all, and a malformed tree never parses, so both
  // go by the state rule before the server's own declaration is read. Whichever step dropped it, the user hears it.
  for (const [why, where] of [
    ['a column the server cannot filter by', { kind: 'or', nodes: [name, cond('id', { kind: 'number', min: 5 })] }],
    ['a group with no node list', { kind: 'and', nodes: 'all of them' }],
    ['a condition with no key', { kind: 'or', nodes: [name, { kind: 'condition', filter: { kind: 'number', min: 5 } }] }],
  ]) {
    await tab.evaluate(() => (document.querySelector('.fs-grid-live').textContent = ''));
    await tab.evaluate((w) => window.grid.setColumnState({ ...window.grid.getColumnState(), where: w }), where);
    assert.equal(await tab.evaluate(() => window.grid.getColumnState().where), undefined, `${why}: the tree is dropped whole`);
    assert.equal(await live(tab), DROPPED, `${why}: and says so`);
    assert.equal((await log(tab)).length, n, `${why}: and asks the server nothing`);
  }
  // A tree of empty conditions filters nothing, which is not a refusal: the grid drops it without a word.
  await tab.evaluate(() => (document.querySelector('.fs-grid-live').textContent = ''));
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), where: { kind: 'and', nodes: [{ kind: 'condition', key: 'name', filter: { kind: 'text', op: 'contains', value: '' } }] } }));
  assert.equal(await tab.evaluate(() => window.grid.getColumnState().where), undefined, 'an empty condition keeps no tree');
  assert.equal(await live(tab), '', 'and says nothing');
  assert.equal((await log(tab)).length, n, 'and asks the server nothing');

  // Dated rows all fall on or after 2026-01-01, so the not branch is exactly the 100 undated ones; m1 is
  // (31 * id) % 1000, which is 998 or more at ids 129 and 258 of each thousand, neither of them undated.
  const where = { kind: 'or', nodes: [m1, cond('due', { kind: 'date', from: '2026-01-01' }, true)] };
  await tab.evaluate((w) => window.grid.setColumnState({ ...window.grid.getColumnState(), where: w }), where);
  await tab.waitForFunction(() => window.server.calls.some((c) => c.request.query.where && c.answer));
  const sent = (await log(tab)).find((c) => c.query.where);
  assert.deepEqual(sent.query, { sort: [], filters: {}, zone: ZONE, where }, 'the tree rides along with the filters');
  assert.deepEqual([sent.start, sent.cursor], [0, undefined], 'a new tree is a new window, asked from row 0');
  assert.equal(sent.answer.total, 200 + 100, 'the server answered the OR of the two branches');
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().where), where);
  await loaded(tab, 0);
  assert.equal((await rowAt(tab, 0)).cells.ID, '129', 'the first row is the lowest id the m1 branch kept');

  await settled(tab);
  n = (await log(tab)).length;
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), where: undefined }));
  await tab.waitForFunction((n) => window.server.calls.length > n, n);
  assert.equal('where' in (await log(tab)).at(-1).query, false, 'a state without a tree sends no key for one');
  await tab.done();
});

test('a filter tree the grid is created with and cannot apply is silent, and shows as a state without one', { skip }, async () => {
  // A live region written while the page is still loading is not read, so the grid says nothing here, as it says
  // nothing about an initial sort or filter the server cannot take. What applies is what `getColumnState` reports.
  const where = { kind: 'and', nodes: [{ kind: 'condition', key: 'id', filter: { kind: 'number', min: 5 } }] };
  const tab = await open(`?delay=100&state=${encodeURIComponent(JSON.stringify({ columns: [], sort: [], filters: {}, where }))}`);
  await loaded(tab, 0);
  await settled(tab);
  assert.equal(await tab.evaluate(() => window.grid.getColumnState().where), undefined, 'the state the grid reports has no tree');
  assert.equal(await live(tab), '', 'and nothing was announced');
  assert.equal((await log(tab)).every((c) => c.query.where === undefined), true, 'and no request carried one');
  await tab.done();
});

test('a server that declares blank gets No date and Has date; one that does not shows no choice', { skip }, async () => {
  const tab = await open();
  await loaded(tab, 0);
  await settled(tab);
  /** Opens Due's column menu from its header and returns its item names. */
  const dueMenu = async (page) => {
    await page.evaluate(() => window.grid.focusCell(-2, window.grid.getColumnState().columns.findIndex((c) => c.id === 'due')));
    await page.keyboard.press('Alt+ArrowDown');
    return page.getByRole('menuitem').allTextContents();
  };
  assert.ok((await dueMenu(tab)).includes('No date'));
  await tab.getByRole('menuitem', { name: 'No date' }).click();
  await tab.waitForFunction(() => window.server.calls.at(-1).request.query.filters.due?.kind === 'blank' && window.server.calls.at(-1).answer);
  let last = (await log(tab)).at(-1);
  assert.deepEqual([last.query.filters, last.answer.total], [{ due: { kind: 'blank', blank: true } }, 100], 'the server keeps its 100 undated rows');
  await loaded(tab, 0);
  assert.deepEqual([(await rowAt(tab, 0)).cells.ID, (await rowAt(tab, 0)).cells.Due], ['500', '']);
  await settled(tab);
  assert.deepEqual((await header(tab, 'Due')).editors.slice(0, 3), ['Due filter operator', 'Due from', 'Due to']);
  await tab.getByLabel('Due filter operator').selectOption({ label: 'Has date' });
  await tab.waitForFunction(() => window.server.calls.at(-1).request.query.filters.due?.blank === false && window.server.calls.at(-1).answer);
  last = (await log(tab)).at(-1);
  assert.equal(last.answer.total, 100_000 - 100);
  await tab.done();
  // The React page takes a new support prop: its server now filters due by dates only.
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: ZONE });
  const react = await context.newPage();
  await react.goto(`${base}/grid-range-react.html?delay=0`);
  await react.waitForFunction(() => window.grid && window.demo);
  await react.evaluate(() => window.demo.support({ sort: [], maxSort: 0, filter: { due: ['date'] } }));
  const items = await dueMenu(react);
  assert.ok(items.length && !items.includes('No date') && !items.includes('Has date'), `no blank choice: ${items}`);
  await react.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), filters: { due: { kind: 'blank', blank: true } } }));
  assert.deepEqual(await react.evaluate(() => window.grid.getColumnState().filters), {}, 'a restored blank filter is dropped');
  assert.deepEqual((await header(react, 'Due')).editors, ['Due from', 'Due to', 'Clear Due filter']);
  await context.close();
});

test('a failed block shows its error on its rows, and retry asks again', { skip }, async () => {
  const tab = await open();
  await loaded(tab, 0);
  await settled(tab);
  await tab.evaluate(() => void (window.server.failNext = 1));
  const n = (await log(tab)).length;
  await scrollTo(tab, 3000);
  await tab.waitForFunction(() => document.querySelector('.fs-grid-body button'));
  const [failedCall] = (await log(tab)).slice(n);
  const row = failedCall.start + 99;
  const failed = await rowAt(tab, row);
  assert.deepEqual([failed.busy, failed.wide, failed.retry], [null, 'Rows did not load: Server unavailableRetry', true], 'the error and a retry button on the rows of the failed block');
  await loaded(tab, failedCall.start + 100);
  assert.equal((await rowAt(tab, failedCall.start + 100)).cells.Name, makeItem(failedCall.start + 100).name, 'the next block still loads');
  assert.equal((await rowAt(tab, row)).retry, true, 'the failed block waits for retry');
  const before = (await log(tab)).length;
  await tab.locator('.fs-grid-body button', { hasText: 'Retry' }).first().click();
  await loaded(tab, row);
  assert.equal((await log(tab))[before].start, failedCall.start, 'retry asks for the failed block again');
  const shown = await rowAt(tab, row);
  assert.deepEqual([shown.busy, shown.wide, shown.cells.Name], [null, null, makeItem(row).name], 'the rows replace the error');
  await tab.done();
});

test('4x CPU wheel scroll over 100,000 range rows has no long task, no slow page frame, no blank frame', { skip }, async (t) => {
  await timingGate(t, 'grid range 4x CPU scroll', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: ZONE });
    try {
      const tab = await open('?delay=100', context);
      await loaded(tab, 0);
      await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await watchFrames(tab, 640, 400);
      await tab.evaluate(() => {
        window.__blank = 0;
        window.__rec = true;
        const g = document.querySelector('.fs-grid');
        const tick = () => {
          const r = g.getBoundingClientRect();
          // A point near the bottom of the scrolling area lands on a record cell or a placeholder, never on empty space.
          const cell = document.elementFromPoint(r.left + 300, r.top + g.clientHeight - 12)?.closest('[role=gridcell]');
          if (!cell || cell.closest('[hidden]') || !cell.textContent) window.__blank++;
          if (window.__rec) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      for (let i = 0; i < 60; i++) {
        await tab.mouse.wheel(0, 400);
        await tab.waitForTimeout(16);
      }
      await tab.waitForTimeout(500);
      const v = frameVerdict(await stopFrames(tab));
      const { blank, top, calls } = await tab.evaluate(() => {
        window.__rec = false;
        return { blank: window.__blank, top: document.querySelector('.fs-grid').scrollTop, calls: window.server.calls.length };
      });
      t.diagnostic(`grid range 4x CPU: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, host stalls ${JSON.stringify(v.stalls)}, blank ${blank}, scrolled ${top}px, ${calls} requests`);
      assert.ok(top >= 15_000, `scrolled ${top}`);
      timing.equal(v.longTasks, 0, 'long tasks');
      timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
      timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
      assert.equal(blank, 0, 'blank frames');
    } finally {
      await context.close();
    }
  });
});

test('a server gets the dates of a range that moves, and an operator it did not declare is dropped', { skip }, async () => {
  const tab = await open();
  await loaded(tab, 0);
  await settled(tab);
  const filters = (f) => tab.evaluate((f) => {
    window.grid.setColumnState({ ...window.grid.getColumnState(), filters: f });
    return window.grid.getColumnState().filters;
  }, f);
  const week = { due: { kind: 'relative', unit: 'day', from: 0, to: 0 } };
  assert.deepEqual(await filters(week), week, 'the state keeps the range');
  await tab.waitForFunction(() => window.server.calls.at(-1).request.query.filters.due);
  const { kind, from, to } = (await log(tab)).at(-1).query.filters.due;
  assert.deepEqual([kind, from], ['date', to]);
  assert.match(from, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(await filters({ name: { kind: 'text', op: 'notContains', value: 'x' } }), {});
  await tab.done();
});
