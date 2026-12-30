// The chart performance gate on chart-perf.html: open and done records over 100,000 day buckets (chart-perf-data.ts).
// For the stacked area and the bars, the first render median of 3 must be within the page's fs-budget-ms and axe
// serious and critical 0; the line is the page's default shape, which `pnpm check:demo` measures with the same budget.
// For all three, each series must draw at most 2 points per px of the plot's width.
// The line must keep, in each px column, the lowest and the highest of the hand-replayed open counts there. Builds
// the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { budgetOf } from '../../../tools/check-demo.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { checkUi } from '../../../tools/check-ui.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { DAYS, perfChanges } from '../src/chart-perf-data.ts';

const app = new URL('..', import.meta.url).pathname;
const skip = browserSkip();
const BUDGET = budgetOf(readFileSync(join(app, 'chart-perf.html'), 'utf8'));
const SHAPES = ['line', 'area', 'bar'];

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

async function open(shape) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-perf.html?shape=${shape}`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** The plot's width, and each series' drawn points: a line's or a band's vertices, or a bar series' rects. */
const drawn = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-chart-svg');
    const shapes = [...svg.querySelectorAll('polyline, polygon')].map((e) => e.points.length);
    const bars = new Map();
    for (const r of svg.querySelectorAll('rect.fs-chart-band')) bars.set(r.getAttribute('fill'), (bars.get(r.getAttribute('fill')) ?? 0) + 1);
    return { width: Number(svg.getAttribute('width')), series: [...shapes, ...bars.values()] };
  });

for (const shape of ['area', 'bar'])
  test(`${shape}: first render within the page budget (median of 3), axe serious and critical 0`, { skip }, async (t) => {
    await timingGate(t, `chart-perf ${shape} first render`, async () => {
      const [r] = await checkUi(dist, [`chart-perf.html?shape=${shape}`], { runs: 3, budgetMs: BUDGET });
      t.diagnostic(`chart-perf ${shape} first render median ${r.firstRender.median_ms} ms (${r.firstRender.runs.join(', ')}), budget ${BUDGET} ms`);
      timing.ok(!r.overBudget, `median ${r.firstRender.median_ms} ms over ${BUDGET} ms`);
      assert.deepEqual(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), [], 'axe');
      assert.equal(r.noRenderStart, false, 'the page sets fs:render-start');
      assert.deepEqual(r.errors, []);
    });
  });

for (const shape of SHAPES) {
  test(`${shape}: each of the two series draws at most 2 points per px of width`, { skip }, async (t) => {
    const tab = await open(shape);
    const { width, series } = await drawn(tab);
    t.diagnostic(`${shape}: ${series.join(', ')} points over ${width} px`);
    assert.ok(width > 1000, `plot width ${width}`);
    assert.equal(series.length, 2);
    for (const n of series) assert.ok(n > 0 && n <= 2 * width, `${n} points over ${width} px`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('the line keeps the lowest and the highest open count of each px column', { skip }, async () => {
  const { open: counts } = perfChanges();
  assert.equal(counts.length, DAYS + 1, 'a point at each day edge');
  const tab = await open('line');
  const page = await tab.evaluate(() => {
    const svg = document.querySelector('.fs-chart-svg');
    const grid = [...svg.querySelectorAll('line.fs-chart-grid')].map((l) => Number(l.getAttribute('y1')));
    const numbers = [...svg.querySelectorAll('text.fs-chart-value')].map((e) => Number(e.textContent));
    const points = [...svg.querySelector('polyline').points].map((p) => [p.x, p.y]);
    return { width: Number(svg.getAttribute('width')), base: Number(svg.querySelector('.fs-chart-base').getAttribute('y1')), top: [grid.at(-1), numbers.at(-1)], points };
  });
  const { width, base, points } = page;
  const [topY, topValue] = page.top;
  const column = (x) => Math.min(Math.max(Math.floor(x), 0), width - 1);
  const want = new Map();
  counts.forEach((n, i) => {
    const c = column(Math.round(((i * width) / DAYS) * 100) / 100);
    const [lo, hi] = want.get(c) ?? [n, n];
    want.set(c, [Math.min(lo, n), Math.max(hi, n)]);
  });
  const got = new Map();
  for (const [x, y] of points) {
    const c = column(x);
    got.set(c, [...(got.get(c) ?? []), Math.round(((base - y) / (base - topY)) * topValue)]);
  }
  assert.equal(got.size, width, 'every px column has a point');
  for (const [c, [lo, hi]] of want) assert.deepEqual([...got.get(c)].sort((a, b) => a - b), lo === hi ? [lo] : [lo, hi], `column ${c}`);
  await tab.close();
});
