// The Grid to bar plot recipe on grid-plot.html. Default view: a cell range over the hour columns of the Jira contract
// fixture's issues is a bar series per column, a bar per selected issue on a band axis of issue keys in the grid's row
// order. The bars, read back through the value axis, must be the selected cells through a Status filter, a sort, a new
// range in the sorted order, and a store edit. `?view=pivot`: the pivot pages' 10,000 tasks, cost summed by due month
// and status, a bar series per `getPivotSeries()` line. Its bands must be the grid's month rows by name and its bars the
// grid's cells, through a store edit and a new pivot with quarters on the column axis. axe must find no serious or
// critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
/** Header row and filter row. */
const HEAD = 2;
const ORDER = ['key', 'summary', 'status', 'created', 'estimate', 'spent', 'remaining'];
const HOURS = ['Estimate h', 'Spent h'];
// Hand count from fixtures/contracts/jira/issues.json, store order ORB-1 to ORB-10. timetracking in hours:
// originalEstimateSeconds ORB-2 24, ORB-3 4, ORB-5 2.5, ORB-9 0.75; timeSpentSeconds ORB-2 12, ORB-5 3; ORB-1 and
// ORB-4 none. Status: ORB-1 and ORB-2 In Progress.
const RANGE = { keys: ['ORB-1', 'ORB-2', 'ORB-3', 'ORB-4', 'ORB-5'], legend: HOURS, values: [[null, 24, 4, null, 2.5], [null, 12, null, null, 3]] };
/** The Status filter "progress" keeps ORB-1 and ORB-2. */
const IN_PROGRESS = { keys: ['ORB-1', 'ORB-2'], legend: HOURS, values: [[null, 24], [null, 12]] };
/** Estimate ascending, empty last: of rows 1 to 5, ORB-5 2.5, ORB-3 4, ORB-2 24, then ORB-1 and ORB-4. */
const RANGE_SORTED = { keys: ['ORB-5', 'ORB-3', 'ORB-2', 'ORB-1', 'ORB-4'], legend: HOURS, values: [[2.5, 4, 24, null, null], [3, null, 12, null, null]] };
/** Rows 1 to 3 of the sorted grid: ORB-9 0.75, ORB-5 2.5, ORB-3 4. */
const SORTED_TOP = { keys: ['ORB-9', 'ORB-5', 'ORB-3'], legend: ['Estimate h'], values: [[0.75, 2.5, 4]] };
const BY_QUARTER = { rows: ['status'], columns: [{ column: 'due', unit: 'quarter' }], values: [{ column: 'cost', fn: 'sum' }] };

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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 1400 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/grid-plot.html${query}`);
  await tab.waitForFunction(() => window.grid && window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Clicks the cell of display row `row` (from 0) in column `col`, with `modifiers` held. */
async function click(tab, row, col, modifiers = []) {
  const p = await tab.evaluate(([index, d]) => {
    const r = document.querySelector(`.fs-grid-body [aria-rowindex="${index}"] [aria-colindex="${d}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, [row + 1 + HEAD, ORDER.indexOf(col) + 1]);
  for (const m of modifiers) await tab.keyboard.down(m);
  await tab.mouse.click(p.x, p.y);
  for (const m of modifiers) await tab.keyboard.up(m);
  await frames(tab);
  await frames(tab);
}

/**
 * The plot as drawn for `categories`: its name, its legend, the px per value unit, and per series (its fill's slot) the
 * value each category's bar top stands for on the value axis, null where it draws none. A bar belongs to the category
 * whose band middle is nearest its middle.
 */
const drawn = (tab, categories) =>
  tab.evaluate((categories) => {
    const legend = [...document.querySelectorAll('.fs-plot .fs-chart-legend li')].map((li) => li.textContent);
    const name = document.querySelector('.fs-plot svg').getAttribute('aria-label');
    if (!legend.length) return { name, legend, values: [], per: 1 };
    const layout = window.plot.layout();
    const [x, y] = [layout.x(), layout.y()];
    const [y0, per] = [y(0), y(1) - y(0)];
    const mids = categories.map((c) => x(c));
    const values = legend.map(() => categories.map(() => null));
    for (const r of document.querySelectorAll('.fs-plot svg rect:not(.fs-chart-cursor)')) {
      const slot = Number(/--fs-chart-series-(\d+)/.exec(r.getAttribute('fill'))?.[1]);
      const [left, top, w] = ['x', 'y', 'width'].map((k) => Number(r.getAttribute(k)));
      const mid = left + w / 2;
      const i = mids.reduce((best, m, j) => (Math.abs(m - mid) < Math.abs(mids[best] - mid) ? j : best), 0);
      if (values[slot - 1][i] !== null) throw new Error(`two bars for ${categories[i]} in slot ${slot}`);
      values[slot - 1][i] = (top - y0) / per;
    }
    return { name, legend, values, per: Math.abs(per) };
  }, categories);

/** Asserts each drawn bar top is its wanted value to 0.02 px, and a bar is drawn exactly where a value is wanted. */
function assertValues(got, want, what) {
  assert.equal(got.values.length, want.length, `${what}: a series per line`);
  got.values.forEach((line, s) =>
    line.forEach((v, i) => {
      const w = want[s][i];
      assert.ok(w === null ? v === null : v !== null && Math.abs(v - w) * got.per <= 0.02, `${what}: series ${s + 1} bar ${i + 1} reads ${v}, not ${w}`);
    }),
  );
}

async function assertBars(tab, want, what) {
  const got = await drawn(tab, want.keys);
  assert.deepEqual(got.legend, want.legend, `${what}: a series per selected hour column`);
  assertValues(got, want.values, what);
  const texts = await tab.evaluate(() => [...document.querySelectorAll('.fs-plot svg text')].map((t) => t.textContent));
  for (const k of want.keys) assert.ok(texts.includes(k), `${what}: ${k} names a band`);
}

test('the selected cells are the drawn bar values through a filter and a sort', { skip }, async () => {
  const tab = await open();
  assert.match((await drawn(tab, [])).name, /^Selected cells/, 'no selection, no bars');
  await click(tab, 0, 'estimate');
  await click(tab, 4, 'spent', ['Shift']);
  await assertBars(tab, RANGE, 'rows 1 to 5');

  await tab.getByLabel('Status filter', { exact: true }).fill('progress');
  await frames(tab);
  await frames(tab);
  await assertBars(tab, IN_PROGRESS, 'In Progress only');
  await tab.getByLabel('Status filter', { exact: true }).fill('');
  await frames(tab);
  await frames(tab);
  await assertBars(tab, RANGE, 'filter cleared');

  await tab.locator('.fs-grid-head [role=columnheader]', { hasText: 'Estimate h' }).first().click();
  await frames(tab);
  await frames(tab);
  await assertBars(tab, RANGE_SORTED, 'after the sort the bands follow the grid rows');
  await click(tab, 0, 'estimate');
  await click(tab, 2, 'estimate', ['Shift']);
  await assertBars(tab, SORTED_TOP, 'rows 1 to 3 of the sorted grid');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a store edit of a selected cell redraws its bar', { skip }, async () => {
  const tab = await open();
  await click(tab, 0, 'estimate');
  await click(tab, 4, 'spent', ['Shift']);
  await tab.evaluate(() => {
    const id = window.store.ids().find((i) => window.store.get(i).key === 'ORB-2');
    window.store.transact((d) =>
      d.update(id, (r) => ({ ...r, fields: { ...r.fields, timetracking: { ...r.fields.timetracking, originalEstimateSeconds: 36 * 3600 } } })),
    );
  });
  await frames(tab);
  const cell = await tab.evaluate(([index, d]) => document.querySelector(`.fs-grid-body [aria-rowindex="${index}"] [aria-colindex="${d}"]`).textContent, [2 + HEAD, ORDER.indexOf('estimate') + 1]);
  assert.equal(cell, '36', 'the grid shows the edit');
  await assertBars(tab, { ...RANGE, values: [[null, 36, 4, null, 2.5], RANGE.values[1]] }, 'ORB-2 estimate 36 h');
  await tab.close();
});

/** The grid as shown: each body row and the total row as its label then its cells, and each header cell's column and text. */
const gridShown = (tab) =>
  tab.evaluate(() => {
    const byCol = (a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex');
    const cells = (row) => [...row.querySelectorAll('[aria-colindex]')].sort(byCol).map((c) => (c.querySelector('.fs-grid-label') ?? c).textContent);
    const rows = [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'));
    const head = [...document.querySelectorAll('.fs-grid-head [role=columnheader]')].map((c) => ({ col: Number(c.getAttribute('aria-colindex')), text: c.textContent }));
    return { head, body: rows.map(cells), total: cells(document.querySelector('.fs-grid-foot')) };
  });

const num = (text) => Number(text.replace(/,/g, ''));
const SPECIAL = new Set(['(empty)', '(unreadable)']);

test('pivot: each band is a month row of the grid and each bar its cell, through an edit and a new pivot', { skip, timeout: 120_000 }, async () => {
  const tab = await open('?view=pivot');
  // Tall enough that the grid draws every row of either pivot.
  await tab.evaluate(() => (document.querySelector('#root .grid').style.height = '1100px'));
  await frames(tab);
  const check = async (what) => {
    const grid = await gridShown(tab);
    const rows = grid.body.filter((r) => !SPECIAL.has(r[0]));
    assert.equal(rows.length, 24, `${what}: 24 due months`);
    const got = await drawn(tab, rows.map((r) => r[0]));
    assert.deepEqual(got.legend, ['Doing Cost sum', 'Done Cost sum', 'Open Cost sum', 'Total Cost sum'], `${what}: a series per status column and the total`);
    assertValues(got, got.legend.map((_, s) => rows.map((r) => num(r[s + 1]))), `${what}: each bar is the grid's cell`);
  };
  await check('month by status');
  const before = (await gridShown(tab)).body[0];
  await tab.evaluate(() => {
    const store = window.store;
    const id = store.ids().find((i) => store.get(i).due?.startsWith('2025-01') && store.get(i).status === 'Done');
    store.transact((d) => d.update(id, (r) => ({ ...r, cost: r.cost + 1000 })));
  });
  await frames(tab);
  const after = (await gridShown(tab)).body[0];
  assert.equal(num(after[2]), num(before[2]) + 1000, 'the grid adds the edit to Jan 2025 Done');
  await check('after the edit');

  await tab.evaluate((p) => window.demo.pivot(p), BY_QUARTER);
  await frames(tab);
  const grid = await gridShown(tab);
  const quarters = grid.head.filter((h) => /^Q\d \d{4}$/.test(h.text));
  assert.equal(quarters.length, 8, 'eight due quarters');
  const got = await drawn(tab, quarters.map((q) => q.text));
  assert.deepEqual(got.legend, ['Doing Cost sum', 'Done Cost sum', 'Open Cost sum', 'Total Cost sum'], 'a series per status row and the total row');
  const lines = [...grid.body.filter((r) => !SPECIAL.has(r[0])), grid.total];
  assertValues(got, lines.map((r) => quarters.map((q) => num(r[q.col - 1]))), 'each bar is the cell of its status row or the total row at its quarter');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation in each view, table open', { skip }, async () => {
  for (const query of ['', '?view=pivot']) {
    const tab = await open(query);
    if (!query) {
      await click(tab, 0, 'estimate');
      await click(tab, 4, 'spent', ['Shift']);
    }
    await tab.click('.fs-plot + details summary');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], `grid-plot.html${query}`);
    await tab.close();
  }
});
