// The Grid selection to chart link on grid-chart.html and its React, Vue, Angular, and Svelte pages (grid-chart-<fw>.html),
// which share grid-chart-setup.ts: a cell range over the hour columns of the Jira contract fixture's issues becomes a line
// per column under the grid, a point per selected cell at the issue's creation time. Every page must draw the selected
// cells' values, read off the drawn lines, then drop the cells a Status filter hides and bring them back, keep the points
// through a sort that scatters the range, and draw a range selected in the sorted order. The vanilla page also keeps a
// later series in its color slot when a filter hides every selected cell of an earlier one, and draws values below 0 on
// its own data. Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const FRAMEWORKS = ['vanilla', 'react', 'vue', 'angular', 'svelte'];
const pageOf = (fw) => (fw === 'vanilla' ? 'grid-chart.html' : `grid-chart-${fw}.html`);
/** Header row and filter row. */
const HEAD = 2;
const ORDER = ['key', 'summary', 'status', 'created', 'estimate', 'spent', 'remaining'];

// Hand count from fixtures/contracts/jira/issues.json, store order ORB-1 to ORB-10. timetracking in hours:
// originalEstimateSeconds ORB-2 24, ORB-3 4, ORB-5 2.5, ORB-7 8, ORB-8 40, ORB-9 0.75; timeSpentSeconds ORB-2 12, ORB-5 3,
// ORB-7 6; the rest none. created in UTC: ORB-1 Oct 5 08:12, ORB-2 Oct 6 01:01, ORB-3 Oct 6 23:30, ORB-4 Oct 6 23:41,
// ORB-5 Oct 2 14:20, ORB-9 Oct 8 15:00. Status: ORB-1 and ORB-2 In Progress, ORB-3, ORB-4 and ORB-9 To Do, ORB-5 Done.
// Rows 1 to 5 times Estimate h and Spent h, in creation order ORB-5, ORB-1, ORB-2, ORB-3, ORB-4: ORB-1 and ORB-4 have no
// hours and ORB-3 no time spent.
const RANGE = { legend: ['Estimate h', 'Spent h'], values: [[2.5, 24, 4], [3, 12]], count: 5 };
/** The Status filter "progress" keeps ORB-1 and ORB-2. */
const IN_PROGRESS = { legend: ['Estimate h', 'Spent h'], values: [[24], [12]], count: 2 };
/** Estimate ascending, empty last: ORB-9 0.75, ORB-5 2.5, ORB-3 4 on rows 1 to 3; by creation ORB-5, ORB-3, ORB-9. */
const SORTED_TOP = { legend: ['Estimate h'], values: [[2.5, 4, 0.75]], count: 3 };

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

async function open(fw) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${pageOf(fw)}`);
  await tab.waitForFunction(() => window.grid && window.chart && performance.getEntriesByName('fs:first-render').length > 0);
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
 * The image's name, the legend, and each line's points as x and the value its y stands for, to 0.01: the value scale
 * from the two lowest gridlines and their numbers, or from the base line at 0 and the one gridline.
 */
const read = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-chart svg');
    const ys = [...svg.querySelectorAll('.fs-chart-grid')].map((l) => Number(l.getAttribute('y1')));
    const ns = [...svg.querySelectorAll('.fs-chart-value')].map((t) => Number(t.textContent.replace('−', '-')));
    const [[y0, n0], [y1, n1]] = ys.length > 1 ? [[ys[0], ns[0]], [ys[1], ns[1]]] : [[Number(svg.querySelector('.fs-chart-base')?.getAttribute('y1')), 0], [ys[0], ns[0]]];
    const unit = (y0 - y1) / (n1 - n0);
    const lines = [...svg.querySelectorAll('.fs-chart-line')].map((l) => (l.getAttribute('points') || null)?.split(' ').map((p) => p.split(',').map(Number)) ?? []);
    return {
      name: svg.getAttribute('aria-label'),
      legend: [...document.querySelectorAll('.fs-chart-legend li')].map((li) => li.textContent),
      xs: lines.map((l) => l.map(([x]) => x)),
      values: lines.map((l) => l.map(([, y]) => Math.round((n0 + (y0 - y) / unit) * 100) / 100)),
      dots: svg.querySelectorAll('.fs-chart-dot').length,
    };
  });

function assertDrawn(got, want, what) {
  assert.deepEqual(got.legend, want.legend, `${what}: a series per selected hour column`);
  assert.deepEqual(got.values, want.values, `${what}: each line's points are the selected cells`);
  for (const xs of got.xs) assert.deepEqual(xs, [...xs].sort((a, b) => a - b), `${what}: points in time order`);
  assert.equal(got.dots, want.values.flat().length, `${what}: a dot a point`);
  assert.match(got.name, new RegExp(`^Selected cells, ${want.count} values from `), `${what}: the name counts the points`);
}

for (const fw of FRAMEWORKS) {
  test(`${fw}: the selected cells are the chart's points, through a filter and a sort`, { skip }, async () => {
    const tab = await open(fw);
    assert.equal((await read(tab)).name, 'Selected cells, no values', 'no selection, no values');
    await click(tab, 0, 'estimate');
    await click(tab, 4, 'spent', ['Shift']);
    const ranges = await tab.evaluate(() => window.grid.getSelection().ranges.map((r) => ({ rows: r.rows.map((id) => window.store.get(id).key), cols: [...r.cols] })));
    assert.deepEqual(ranges, [{ rows: ['ORB-1', 'ORB-2', 'ORB-3', 'ORB-4', 'ORB-5'], cols: ['estimate', 'spent'] }], 'Shift+click made one range');
    assertDrawn(await read(tab), RANGE, 'rows 1 to 5');

    await tab.getByLabel('Status filter', { exact: true }).fill('progress');
    await frames(tab);
    await frames(tab);
    assertDrawn(await read(tab), IN_PROGRESS, 'In Progress only');
    await tab.getByLabel('Status filter', { exact: true }).fill('');
    await frames(tab);
    await frames(tab);
    assertDrawn(await read(tab), RANGE, 'filter cleared');

    await tab.locator('.fs-grid-head [role=columnheader]', { hasText: 'Estimate h' }).first().click();
    await frames(tab);
    await frames(tab);
    const order = await tab.evaluate(() => window.grid.getRows().rows.map((r) => window.store.get(r.id).key));
    assert.deepEqual(order.slice(0, 3), ['ORB-9', 'ORB-5', 'ORB-3'], 'sorted by estimate ascending');
    assertDrawn(await read(tab), RANGE, 'after the sort the range keeps its cells');
    await click(tab, 0, 'estimate');
    await click(tab, 2, 'estimate', ['Shift']);
    assertDrawn(await read(tab), SORTED_TOP, 'rows 1 to 3 of the sorted grid');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('vanilla: a later series keeps its color when a filter hides every selected cell of an earlier one', { skip }, async () => {
  const tab = await open('vanilla');
  // Display rows in store order: row 1 is ORB-2 (In Progress, 12 h spent), row 2 is ORB-3 (To Do, 4 h estimate).
  await click(tab, 2, 'estimate');
  await click(tab, 1, 'spent', ['Meta']);
  const colors = () =>
    tab.evaluate(() => ({
      legend: [...document.querySelectorAll('.fs-chart-legend li')].map((li) => [li.textContent, li.querySelector('.fs-chart-swatch').style.background]),
      lines: [...document.querySelectorAll('.fs-chart svg .fs-chart-line')].map((l) => [l.getAttribute('stroke'), l.points.length]),
    }));
  const [blue, orange] = ['var(--fs-chart-series-1,var(--fs-chart-1,#257de0))', 'var(--fs-chart-series-2,var(--fs-chart-2,#f47230))'];
  const both = { legend: [['Estimate h', blue], ['Spent h', orange]], lines: [[blue, 1], [orange, 1]] };
  assert.deepEqual(await colors(), both, 'two ranges: Estimate h in slot 1, Spent h in slot 2');
  await tab.getByLabel('Status filter', { exact: true }).fill('progress');
  await frames(tab);
  await frames(tab);
  assert.deepEqual(await colors(), { legend: [['Spent h', orange]], lines: [[blue, 0], [orange, 1]] }, 'the filter hides ORB-3: Estimate h draws no point and leaves the legend, Spent h stays in slot 2');
  assert.deepEqual((await read(tab)).values, [[], [12]], 'In Progress only: Spent h draws ORB-2');
  await tab.getByLabel('Status filter', { exact: true }).fill('');
  await frames(tab);
  await frames(tab);
  assert.deepEqual(await colors(), both, 'filter cleared');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('vanilla: values below 0 get a scale through 0, and an empty or text cell leaves its line only', { skip }, async () => {
  const tab = await open('vanilla');
  await tab.evaluate(() => {
    const at = (day) => ({ wall: Date.parse(`2026-11-0${day}T00:00:00Z`), dateOnly: true });
    window.chart.setData({
      kind: 'values',
      records: [{ d: 1, a: -12, b: 3 }, { d: 2, a: 5, b: null }, { d: 3, a: 'n/a', b: 4 }, { d: 4, a: 20, b: -1 }],
      time: { read: (r) => at(r.d) },
      series: [
        { label: 'A', value: (r) => r.a },
        { label: 'B', value: (r) => r.b },
      ],
    });
  });
  await frames(tab);
  const got = await read(tab);
  assert.deepEqual(got.values, [[-12, 5, 20], [3, 4, -1]]);
  assert.deepEqual(got.legend, ['A', 'B']);
  const numbers = await tab.evaluate(() => [...document.querySelectorAll('.fs-chart-value')].map((t) => t.textContent));
  assert.deepEqual(numbers, ['-10', '-5', '0', '5', '10', '15', '20'], 'steps of 5 from -15, the step under -12, so a gridline at 0');
  assert.match(got.name, /^Selected cells, 6 values from Nov 1, 2026 to Nov 4, 2026/);
  await tab.close();
});
