// The pivot to chart link on grid-pivot-chart.html and its React, Vue, Angular, and Svelte pages
// (grid-pivot-chart-<fw>.html), which share grid-pivot-chart-setup.ts: the pivot pages' 10,000 tasks, cost summed by due
// month and status, and a chart of `grid.getPivotSeries()` under the grid. On every page the chart's values, read from its
// data table and off its drawn lines, must equal the cells the grid shows, cell by cell: a line per status column and one
// for the total column, a point per month row. The chart's total line and the grid's empty and unreadable date rows add up
// to the grand total. A row header date filter whose end passes the data gives empty months, sum 0 on both. A new pivot
// with quarters on the column axis gives a line per status row and the total row, a point per quarter column. Builds the
// demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { intlText } from './browser-intl.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const FRAMEWORKS = ['vanilla', 'react', 'vue', 'angular', 'svelte'];
const pageOf = (fw) => (fw === 'vanilla' ? 'grid-pivot-chart.html' : `grid-pivot-chart-${fw}.html`);
const STATUSES = ['Doing', 'Done', 'Open'];
const BY_QUARTER = { rows: ['status'], columns: [{ column: 'due', unit: 'quarter' }], values: [{ column: 'cost', fn: 'count' }] };

let dist, server, browser, base;
/** Chrome's date-time text as the browser under test writes it (browser-intl.mjs). */
let local;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  local = await intlText(browser);
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1600 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${pageOf(fw)}`);
  await tab.waitForFunction(() => window.grid && window.chart && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  await tab.click('.fs-chart-table summary');
  await frames(tab);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

/** The grid as shown: the band rows' labels in column order, each body row and the total row as its label then its cells. */
const gridShown = (tab) =>
  tab.evaluate(() => {
    const cells = (row) => [...row.querySelectorAll('[aria-colindex]')].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex')).map((c) => (c.querySelector('.fs-grid-label') ?? c).textContent);
    const rows = (sel) => [...document.querySelectorAll(`${sel} [role=row]:not([hidden])`)].sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'));
    return {
      bands: [...document.querySelectorAll('.fs-grid-band')].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex')).map((b) => b.textContent),
      body: rows('.fs-grid-body').map(cells),
      total: cells(document.querySelector('.fs-grid-foot')),
    };
  });

/**
 * The chart: its legend, its data table rows (time, then a value per line), and each drawn line's points as the value
 * their y stands for, on the scale of the lowest and highest gridlines, with the px per value unit.
 */
const chartShown = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-chart svg');
    const ys = [...svg.querySelectorAll('.fs-chart-grid')].map((l) => Number(l.getAttribute('y1')));
    const ns = [...svg.querySelectorAll('.fs-chart-value')].map((t) => Number(t.textContent.replace(/,/g, '')));
    const unit = (ys[0] - ys.at(-1)) / (ns.at(-1) - ns[0]);
    const lines = [...svg.querySelectorAll('.fs-chart-line')].map((l) => (l.getAttribute('points') || null)?.split(' ').map((p) => p.split(',').map(Number)) ?? []);
    return {
      legend: [...document.querySelectorAll('.fs-chart-legend li')].map((li) => li.textContent),
      table: [...document.querySelectorAll('.fs-chart-table tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent)),
      drawn: lines.map((l) => l.map(([, y]) => ns[0] + (ys[0] - y) / unit)),
      unit,
    };
  });

const num = (text) => Number(text.replace(/,/g, ''));
const SPECIAL = new Set(['(empty)', '(unreadable)']);

/** Asserts the chart draws `want`, a row per point and a value per line, in its table exactly and on its lines to 0.05 px. */
function assertChart(chart, legend, want, what) {
  assert.deepEqual(chart.legend, legend, `${what}: the lines`);
  assert.deepEqual(chart.table.map((r) => r.slice(1).map(num)), want, `${what}: the chart's values are the grid's cells`);
  const lines = legend.map((_, s) => want.map((row) => row[s]));
  assert.equal(chart.drawn.length, lines.length, `${what}: a drawn line a series`);
  chart.drawn.forEach((points, s) => {
    assert.equal(points.length, lines[s].length, `${what}: a point a row on ${legend[s]}`);
    points.forEach((v, i) => assert.ok(Math.abs(v - lines[s][i]) * chart.unit <= 0.05, `${what}: ${legend[s]} point ${i} drawn at ${v}, not ${lines[s][i]}`));
  });
}

/** Rows as time: the chart's points are the month rows, its lines the status columns and the total column. */
function assertByMonth(grid, chart, what) {
  const legend = [...STATUSES, 'Total'].map((s) => `${s} Cost sum`);
  assert.deepEqual(grid.bands.slice(1), [...STATUSES, 'Total'], `${what}: the grid's status columns, then the total`);
  const months = grid.body.filter(([label]) => !SPECIAL.has(label));
  assertChart(chart, legend, months.map((row) => row.slice(1).map(num)), what);
  assert.deepEqual(
    chart.table.map(([t]) => t),
    months.map(([label]) => label.replace(' ', ' 1, ')),
    `${what}: a point at each month's first day`,
  );
  const off = grid.body.filter(([label]) => SPECIAL.has(label)).reduce((s, row) => s + num(row.at(-1)), 0);
  assert.equal(chart.table.reduce((s, row) => s + num(row.at(-1)), 0) + off, num(grid.total.at(-1)), `${what}: the total line and the undated rows add up to the grand total`);
  return months;
}

for (const fw of FRAMEWORKS) {
  test(`${fw}: the chart's values are the pivot's cells, through a date filter and a new pivot`, { skip }, async () => {
    const tab = await open(fw);
    const all = assertByMonth(await gridShown(tab), await chartShown(tab), 'month rows');
    assert.equal(all.length, 24, 'every month of 2025 and 2026');
    assert.equal(all[0][0], 'Jan 2025');

    await tab.getByLabel('Due from').fill('2026-11-01');
    await tab.getByLabel('Due to').fill('2027-02-28');
    await frames(tab);
    await frames(tab);
    const filtered = assertByMonth(await gridShown(tab), await chartShown(tab), 'Nov 2026 to Feb 2027');
    assert.deepEqual(filtered.map(([label]) => label), ['Nov 2026', 'Dec 2026', 'Jan 2027', 'Feb 2027'], 'the filter months, the empty ones too');
    assert.deepEqual(filtered.slice(2).map((row) => row.slice(1)), [['0', '0', '0', '0'], ['0', '0', '0', '0']], 'months with no task sum to 0');
    assert.deepEqual(filtered[0].slice(1), all.at(-2).slice(1), 'Nov 2026 as before the filter');

    await tab.evaluate((p) => window.demo.pivot(p), BY_QUARTER);
    await frames(tab);
    await frames(tab);
    const grid = await gridShown(tab);
    const quarters = grid.bands.slice(1, -3);
    assert.deepEqual(quarters, ['Q1 2025', 'Q2 2025', 'Q3 2025', 'Q4 2025', 'Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'], 'the new pivot, without the filter');
    assert.deepEqual(grid.bands.slice(-3), ['(empty)', '(unreadable)', 'Total']);
    const rows = [...grid.body, grid.total];
    assert.deepEqual(rows.map(([label]) => label), [...STATUSES, 'Total']);
    const chart = await chartShown(tab);
    assertChart(chart, rows.map(([label]) => `${label} Cost count`), quarters.map((_, q) => rows.map((row) => num(row[1 + q]))), 'quarter columns');
    assert.deepEqual(chart.table.map(([t]) => t), ['Jan 1, 2025', 'Apr 1, 2025', 'Jul 1, 2025', 'Oct 1, 2025', 'Jan 1, 2026', 'Apr 1, 2026', 'Jul 1, 2026', 'Oct 1, 2026'], 'a point at each quarter start');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}

test('vanilla: a ranges cell that starts at a time of day is a chart point at that time; one from midnight a day', { skip }, async () => {
  const tab = await open('vanilla');
  const at = (iso) => Date.parse(`${iso}Z`);
  const ranges = [
    { from: at('2025-01-01T12:00:00'), to: at('2025-01-03T00:00:00') },
    { from: at('2025-01-03T00:00:00'), to: at('2025-01-05T00:00:00') },
  ];
  await tab.evaluate((p) => window.demo.pivot(p), { rows: [{ column: 'due', ranges }], columns: ['status'], values: [{ column: 'cost', fn: 'sum' }] });
  await frames(tab);
  await frames(tab);
  const grid = await gridShown(tab);
  const days = grid.body.filter(([label]) => !SPECIAL.has(label) && label !== '(outside)');
  const chart = await chartShown(tab);
  assertChart(chart, [...STATUSES, 'Total'].map((s) => `${s} Cost sum`), days.map((row) => row.slice(1).map(num)), 'ranges rows');
  assert.deepEqual(chart.table.map(([t]) => t), [local('Jan 1, 2025, 12:00 PM'), 'Jan 3, 2025'], 'the noon start with its time, the midnight start a day');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});
