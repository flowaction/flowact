// Aggregates on grid.html?aggregate: Region count, Estimate h sum, Spent h average, and Week 20 maximum show in each
// group row and in a summary row pinned under the body. Expected values are summed here from the scenario records,
// not read from deriveRows, and follow an edit and a filter. The summary row is the last row of the grid for ARIA
// and the keyboard, stays at the bottom under vertical scroll, and keeps its cells under their headers.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { REGIONS, columns, makeItems } from '../src/grid-scenario.ts';

const skip = browserSkip();

const HEAD = 2;
const N = 10_000;
const COL = Object.fromEntries(columns.map((c, d) => [c.id, d + 1]));
const round2 = (n) => Math.round(n * 100) / 100;

/** Group label and summary texts for the records that pass `keep`, by region in sorted order. */
function expected(items, keep = () => true) {
  const sum = (rs, f) => rs.reduce((n, r) => n + f(r), 0);
  const agg = (rs) => ({
    count: rs.length,
    m1: sum(rs, (r) => r.metrics[0]),
    m2: round2(sum(rs, (r) => r.metrics[1]) / rs.length),
    m26: Math.max(...rs.map((r) => r.metrics[25])),
  });
  const shown = items.filter(keep);
  const groups = [...REGIONS].sort().map((region) => {
    const a = agg(shown.filter((r) => r.region === region));
    return `${region} (${a.count}) · Region count ${a.count} · Estimate h sum ${a.m1} · Spent h avg ${a.m2} · Week 20 max ${a.m26}`;
  });
  const t = agg(shown);
  return { groups, total: { name: 'Total', region: `count ${t.count}`, m1: `sum ${t.m1}`, m2: `avg ${t.m2}`, m26: `max ${t.m26}` } };
}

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
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/grid.html?aggregate`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const scrollTo = async (tab, top, left) => {
  await tab.evaluate(([top, left]) => {
    const g = document.querySelector('.fs-grid');
    g.scrollTop = top;
    g.scrollLeft = left;
  }, [top, left]);
  await frames(tab);
};

/** Group row labels with every group collapsed, then the groups expanded again. */
async function groupLabels(tab) {
  await tab.evaluate((regions) => window.grid.setQuery({ ...window.query, collapsedGroups: new Set(regions.map((r) => JSON.stringify([r]))) }), REGIONS);
  await frames(tab);
  const labels = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden]) .fs-grid-group')].map((c) => c.lastChild.textContent));
  await tab.evaluate(() => window.grid.setQuery(window.query));
  await frames(tab);
  return labels;
}

/** The summary row's ARIA, its box, and per column id its cell's text and box, for the mounted cells. */
const summary = (tab) =>
  tab.evaluate((col) => {
    const g = document.querySelector('.fs-grid');
    const row = g.querySelector('.fs-grid-foot');
    const box = (el) => el.getBoundingClientRect();
    const cells = {};
    const lefts = {};
    for (const [id, d] of Object.entries(col)) {
      const c = row.querySelector(`[role=gridcell][aria-colindex="${d}"]`);
      if (!c) continue;
      cells[id] = c.textContent;
      lefts[id] = [box(c).left, box(g.querySelector(`[role=columnheader][aria-colindex="${d}"]`) ?? c).left];
    }
    return { role: row.getAttribute('role'), index: Number(row.getAttribute('aria-rowindex')), rowcount: Number(g.getAttribute('aria-rowcount')), rows: window.grid.getRows().rows.length, bottom: box(row).bottom, viewBottom: box(g).top + g.clientHeight, cells, lefts };
  }, COL);

test('group rows and the summary row show the column aggregates; the summary row stays at the bottom and under its headers', { skip }, async () => {
  const tab = await open();
  const want = expected(makeItems(N));
  assert.deepEqual(await groupLabels(tab), want.groups, 'group rows');

  let s = await summary(tab);
  assert.equal(s.role, 'row');
  assert.equal(s.rowcount, s.rows + HEAD + 1, 'aria-rowcount counts the summary row');
  assert.equal(s.index, s.rows + HEAD + 1, 'the summary row is the last row');
  const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
  assert.deepEqual(pick(s.cells, ['name', 'id', 'region', 'm1', 'm2', 'm3']), { name: want.total.name, id: '', region: want.total.region, m1: want.total.m1, m2: want.total.m2, m3: '' }, 'summary row at the top left');
  assert.equal(s.bottom, s.viewBottom, 'pinned to the bottom of the viewport');

  await scrollTo(tab, 150_000, 100_000);
  s = await summary(tab);
  assert.equal(s.bottom, s.viewBottom, 'still at the bottom after scrolling down');
  assert.equal(s.cells.m26, want.total.m26, 'Week 20 maximum once scrolled into view');
  assert.equal(s.cells.name, 'Total', 'the pinned Name cell stays');
  for (const [id, [cell, header]] of Object.entries(s.lefts)) assert.equal(cell, header, `${id} summary cell under its header`);
  await tab.close();
});

test('an edit updates group and summary aggregates in one transaction, and a filter narrows them to the matching records', { skip }, async () => {
  const tab = await open();
  const items = makeItems(N);
  const id = await tab.evaluate(() => window.grid.getRows().rows[1].id);
  const v0 = await tab.evaluate(() => ({ version: window.store.version, derives: window.rowsLog.length }));
  await tab.evaluate((d) => window.grid.focusCell(1, d), COL.m1 - 1);
  await tab.keyboard.press('Enter');
  await tab.locator('.fs-grid-editor input').fill('999999');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => ({ version: window.store.version, derives: window.rowsLog.length })), { version: v0.version + 1, derives: v0.derives + 1 }, 'one write, one re-derive');
  const edited = items.map((r) => (r.id === id ? { ...r, metrics: r.metrics.with(0, 999999) } : r));
  let want = expected(edited);
  assert.equal((await summary(tab)).cells.m1, want.total.m1, 'summary sum after the edit');
  assert.deepEqual(await groupLabels(tab), want.groups, 'group rows after the edit');

  const state = await tab.evaluate(() => window.grid.getColumnState());
  await tab.evaluate((s) => window.grid.setColumnState(s), { ...state, filters: { m1: { kind: 'number', min: 500 } } });
  await frames(tab);
  want = expected(edited, (r) => r.metrics[0] >= 500);
  const s = await summary(tab);
  assert.deepEqual([s.cells.region, s.cells.m1, s.cells.m2], [want.total.region, want.total.m1, want.total.m2], 'summary over the filtered records, not their context ancestors');
  assert.equal(s.index, s.rows + HEAD + 1);
  assert.deepEqual(await groupLabels(tab), want.groups, 'group rows over the filtered records');
  await tab.close();
});

test('the keyboard reaches the summary row and leaves it; axe finds no serious or critical violation', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.grid.focusCell(0, 0));
  await tab.keyboard.press('Control+End');
  await frames(tab);
  const at = () => tab.evaluate(() => {
    const a = document.activeElement;
    return { foot: a.closest('.fs-grid-foot') !== null, row: Number(a.parentElement.getAttribute('aria-rowindex')), col: Number(a.getAttribute('aria-colindex')), text: a.textContent };
  });
  const rows = await tab.evaluate(() => window.grid.getRows().rows.length);
  const want = expected(makeItems(N));
  assert.deepEqual(await at(), { foot: true, row: rows + HEAD + 1, col: columns.length, text: '' }, 'Ctrl+End lands on the last summary cell');
  await tab.keyboard.press('ArrowUp');
  assert.deepEqual(await at().then((a) => [a.foot, a.row]), [false, rows + HEAD], 'ArrowUp goes to the last body row');
  await tab.evaluate((d) => window.grid.focusCell(Infinity, d), COL.m1 - 1);
  assert.deepEqual(await at(), { foot: true, row: rows + HEAD + 1, col: COL.m1, text: want.total.m1 }, 'focusCell past the last row lands on the summary row');
  const focusLog = await tab.evaluate(() => window.focusLog.at(-1));
  assert.equal(focusLog.data, null, 'onFocusChange reports no row data on the summary row');

  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});

test('10,000 x 30 with aggregates: first render median under 100 ms', { skip }, async (t) => {
  await timingGate(t, 'grid first render with aggregates', async () => {
    const times = [];
    for (let k = 0; k < 3; k++) {
      const tab = await open();
      times.push(await tab.evaluate(() => performance.measure('r', 'fs:render-start', 'fs:first-render').duration));
      await tab.close();
    }
    const median = times.sort((a, b) => a - b)[1];
    t.diagnostic(`grid 10k x 30 with aggregates first render median ${median.toFixed(1)} ms`);
    timing.ok(median < 100, `median ${median} ms`);
  });
});
