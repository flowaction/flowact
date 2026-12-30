/**
 * Scale measurement. Chrome headless at 1280x720 unless a case names
 * another height; the XL pages fill the window.
 *
 * L, client mode with 100,000 records: Grid (30 columns), Gantt, Kanban, Timeline view, its Workload mode, and Scheduler,
 * on their demo pages with a size query. For each, 3 page loads give the median first render (`fs:render-start` to
 * `fs:first-render`, as `pnpm check:demo` measures), the redraw after a 1,000-record transaction, and the JS heap.
 *
 * XL, a server of 1,000,000 rows: Grid range mode (grid-range-large.html) and Gantt branch loading
 * (gantt-branch-large.html, the Gantt has no range mode). Both servers make each row from its index, so the page heap
 * holds only what the component loaded. 3 page loads give the median first page (`fs:render-start` to `fs:first-page`,
 * the first frame that shows the first row) and heap; then one 4x CPU wheel scroll gives frame times. The heap runs at
 * two viewport heights (720 and 4320 px) and at a 100,000-row server, so it shows whether it tracks the window, the
 * loaded rows, or the total.
 *
 * Redraw: the transaction (with every store listener) plus the script and layout work of the two frames after it,
 * without the wait for those frames. Work a component defers past them (the Gantt's critical path pass) is logged
 * apart as the wall time until no element is aria-busy. Heap: CDP `HeapProfiler.collectGarbage`, then
 * `Performance.getMetrics` `JSHeapUsedSize` of the page's main thread (workers not counted), page data included.
 *
 * It asserts that the work happened (record counts, changed records, rows drawn, distance scrolled) and asserts each
 * median against its limit, logging every value with the host load. The Gantt has no range mode,
 * so the XL Gantt branch limits bound what its store holds before any branch opens: one row per project of the server,
 * whatever the window height. Chrome only: the heap and CPU throttling read CDP, and every case is a timing gate.
 */
import assert from 'node:assert/strict';
import { availableParallelism, loadavg } from 'node:os';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';

const skip = browserSkip();
/**
 * Twice the median it measured on an idle machine (2026-12-04), rounded up to two significant digits. Kanban first
 * is measured apart: its page marked the start before it made the store, as the other pages do not.
 */
const LIMITS = {
  first: { Grid: 140, Gantt: 360, 'Gantt without scheduling engine': 360, Kanban: 77, 'Timeline view': 310, Workload: 510, Scheduler: 250 },
  redraw: { Grid: 120, Gantt: 800, 'Gantt without scheduling engine': 270, Kanban: 46, 'Timeline view': 310, Workload: 450, Scheduler: 250 },
  heap: {
    Grid: 85,
    Gantt: 240,
    'Gantt without scheduling engine': 240,
    Kanban: 40,
    'Timeline view': 87,
    Workload: 98,
    Scheduler: 38,
    'Grid range 1000k rows 720px': 3.4,
    'Grid range 1000k rows 4320px': 3.8,
    'Grid range 100k rows 720px': 3.4,
    'Gantt branch 1000k rows 720px': 20,
    'Gantt branch 1000k rows 4320px': 20,
    'Gantt branch 100k rows 720px': 5.4,
    'Graph S': 67,
    'Graph L': 160,
  },
  page: {
    'Grid range 1000k rows 720px': 45,
    'Grid range 1000k rows 4320px': 69,
    'Grid range 100k rows 720px': 43,
    'Gantt branch 1000k rows 720px': 79,
    'Gantt branch 1000k rows 4320px': 78,
    'Gantt branch 100k rows 720px': 44,
  },
};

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

const load = () => `load ${loadavg().map((l) => l.toFixed(2)).join(' ')} on ${availableParallelism()} cores`;
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const fmt = (xs, unit) => `${xs.map((x) => x.toFixed(1)).join(', ')} ${unit}, median ${median(xs).toFixed(1)} ${unit}`;
const MB = 1024 * 1024;

/** Logs `values` and asserts their median against the limit. */
function record(t, metric, name, values, unit) {
  const limit = LIMITS[metric][name];
  t.diagnostic(`scale ${metric} ${name}: ${fmt(values, unit)}; limit ${limit ?? 'none'} ${unit}; ${load()}`);
  timing.ok(median(values) <= limit, `${name} ${metric} median ${median(values).toFixed(1)} ${unit} over ${limit} ${unit}`);
}

async function open(path, height = 720) {
  const context = await browser.newContext({ viewport: { width: 1280, height } });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  const cdp = await context.newCDPSession(tab);
  await cdp.send('Performance.enable');
  await tab.goto(`${base}/${path}`, { timeout: 180_000 });
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 180_000 });
  return { tab, cdp, close: () => context.close() };
}

const settle = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 200)))));

/** Used JS heap in MB after a full GC. */
async function heap(cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  return metrics.find((m) => m.name === 'JSHeapUsedSize').value / MB;
}

const span = (tab, end) => tab.evaluate((end) => performance.measure('scale', 'fs:render-start', end).duration, end);

/**
 * In the page: changes 1,000 records of `window.store` in one transaction and times it with the two frames after it.
 * Grid and Kanban rows get a new label; Gantt, Timeline view and Scheduler tasks move one day later.
 */
const redraw = (tab, kind) =>
  tab.evaluate(
    (kind) =>
      new Promise((resolve) => {
        const store = window.store;
        const day = (s) => (s.length === 10 ? new Date(Date.parse(s) + 864e5).toISOString().slice(0, 10) : `${new Date(Date.parse(s) + 864e5).toISOString().slice(0, 19)}Z`);
        const patch = {
          grid: (r) => ({ name: `${r.name} *` }),
          kanban: (r) => ({ title: `${r.title} *` }),
          gantt: (r) => (r.kind === 'task' && typeof r.start === 'number' ? { start: r.start + 1440, end: r.end + 1440 } : null),
          timeline: (r) => (r.id.startsWith('t') && r.start && r.end ? { start: day(r.start), end: day(r.end) } : null),
          scheduler: (r) => (r.rrule ? null : { start: r.start + 864e5, end: r.end + 864e5 }),
        }[kind];
        const picks = [];
        for (const id of store.ids()) {
          const p = patch(store.get(id));
          if (p) picks.push([id, p]);
          if (picks.length === 1000) break;
        }
        const work = [0, 0];
        const starts = [0, 0];
        requestAnimationFrame(() => {
          starts[0] = performance.now();
          requestAnimationFrame(() => void (starts[1] = performance.now()));
        });
        const t0 = performance.now();
        const tx = store.transact((d) => {
          for (const [id, p] of picks) d.update(id, p);
        });
        const sync = performance.now() - t0;
        requestAnimationFrame(() => {
          void document.body.offsetHeight;
          work[0] = performance.now() - starts[0];
          requestAnimationFrame(() => {
            void document.body.offsetHeight;
            work[1] = performance.now() - starts[1];
            const done = () => {
              if (document.querySelector('[aria-busy="true"]')) return void requestAnimationFrame(done);
              resolve({ picked: picks.length, changes: tx?.changes.length ?? 0, sync, frames: work, ms: sync + work[0] + work[1], settled: performance.now() - t0 });
            };
            done();
          });
        });
      }),
    kind,
  );

const L = [
  { name: 'Grid', path: 'grid.html?rows=100000', kind: 'grid', size: 100_000 },
  { name: 'Gantt', path: 'gantt.html?tasks=100000', kind: 'gantt', size: 100_000 },
  { name: 'Gantt without scheduling engine', path: 'gantt.html?tasks=100000&scheduler=0', kind: 'gantt', size: 100_000 },
  { name: 'Kanban', path: 'kanban.html?rows=100000', kind: 'kanban', size: 100_000 },
  { name: 'Timeline view', path: 'timeline-view-large.html?tasks=100000', kind: 'timeline', size: 100_003 },
  { name: 'Workload', path: 'workload-large.html?tasks=100000', kind: 'timeline', size: 100_003 },
  { name: 'Scheduler', path: 'scheduler.html?events=100000', kind: 'scheduler', size: 100_000 },
];

/** Heap medians of the L tests so far, so Workload mode can log its heap over the Timeline view's on the same tasks. */
const lHeap = {};

for (const c of L)
  test(`L ${c.name}: 100,000 records, first render, 1,000-record redraw, and heap (median of 3)`, { skip }, async (t) => {
    await timingGate(t, `L ${c.name}`, async () => {
      const first = [], pageLoad = [], redraws = [], heaps = [], doms = [];
      for (let k = 0; k < 3; k++) {
        const { tab, cdp, close } = await open(c.path);
        try {
          first.push(await span(tab, 'fs:first-render'));
          pageLoad.push(await tab.evaluate(() => performance.getEntriesByName('fs:first-render')[0].startTime));
          await settle(tab);
          assert.equal(await tab.evaluate(() => window.store.ids().length), c.size, 'records in the store');
          heaps.push(await heap(cdp));
          doms.push(await tab.evaluate(() => document.querySelectorAll('*').length));
          const r = await redraw(tab, c.kind);
          assert.equal(r.picked, 1000, 'records picked for the transaction');
          assert.ok(r.changes >= 1000, `${r.changes} changes committed`);
          if (k === 0) t.diagnostic(`scale redraw detail ${c.name}: transaction ${r.sync.toFixed(1)} ms, frames ${r.frames.map((f) => f.toFixed(1)).join(' + ')} ms, ${r.changes} changes, ${r.settled.toFixed(1)} ms wall until nothing is aria-busy`);
          redraws.push(r.ms);
          if (c.kind === 'grid' || c.kind === 'kanban') assert.ok(await tab.evaluate(() => document.body.textContent.includes(' *')), 'a changed label is drawn');
          assert.deepEqual(tab.errors, [], 'page errors');
        } finally {
          await close();
        }
      }
      record(t, 'first', c.name, first, 'ms');
      record(t, 'redraw', c.name, redraws, 'ms');
      record(t, 'heap', c.name, heaps, 'MB');
      lHeap[c.name] = median(heaps);
      if (c.name === 'Workload' && lHeap['Timeline view'] !== undefined) t.diagnostic(`scale shape Workload: heap ${(lHeap.Workload - lHeap['Timeline view']).toFixed(1)} MB over the Timeline view on the same tasks, its lanes' load items (G7)`);
      t.diagnostic(`scale info ${c.name}: page load ${fmt(pageLoad, 'ms')}; DOM elements ${doms.join(', ')}`);
    });
  });

/**
 * The graph view's S and L pages. Their first render is the page's `fs-budget-ms` in `pnpm check:demo`
 * and their drawn DOM and pan gate are in graph-perf.test.mjs, so this logs the DOM size and gates the heap.
 */
const GRAPH = [
  { name: 'Graph S', path: 'graph-scale-s.html', size: 10_000 },
  { name: 'Graph L', path: 'graph-scale-l.html', size: 100_000 },
];

for (const c of GRAPH)
  test(`${c.name}: ${c.size.toLocaleString('en')} graph nodes, heap (median of 3)`, { skip }, async (t) => {
    await timingGate(t, c.name, async () => {
      const heaps = [], doms = [];
      for (let k = 0; k < 3; k++) {
        const { tab, cdp, close } = await open(c.path);
        try {
          await settle(tab);
          assert.equal(await tab.evaluate(() => window.store.ids().length), c.size, 'nodes in the store');
          heaps.push(await heap(cdp));
          doms.push(await tab.evaluate(() => document.querySelectorAll('*').length));
          assert.deepEqual(tab.errors, [], 'page errors');
        } finally {
          await close();
        }
      }
      record(t, 'heap', c.name, heaps, 'MB');
      t.diagnostic(`scale info ${c.name}: DOM elements ${doms.join(', ')}`);
    });
  });

/** Tall enough that the Grid's window needs a second 100-row block. */
const TALL = 4320;
const XL = [
  { name: 'Grid range', page: 'grid-range-large.html', size: 'rows', scroll: '.fs-grid', x: 640 },
  { name: 'Gantt branch', page: 'gantt-branch-large.html', size: 'tasks', scroll: '.fs-gantt-right', x: 900 },
];

/** First page and heap after it, 3 loads; returns the heap medians and loaded rows. */
async function firstPages(t, c, total, height) {
  const name = `${c.name} ${total / 1000}k rows ${height}px`;
  const first = [], heaps = [];
  let rows, doms;
  for (let k = 0; k < 3; k++) {
    const { tab, cdp, close } = await open(`${c.page}?${c.size}=${total}`, height);
    try {
      await tab.waitForFunction(() => performance.getEntriesByName('fs:first-page').length > 0, null, { timeout: 60_000 });
      first.push(await span(tab, 'fs:first-page'));
      await settle(tab);
      heaps.push(await heap(cdp));
      ({ rows, doms } = await tab.evaluate(() => ({ rows: window.store.ids().length, doms: document.querySelectorAll('*').length })));
      assert.deepEqual(tab.errors, [], 'page errors');
    } finally {
      await close();
    }
  }
  record(t, 'page', name, first, 'ms');
  record(t, 'heap', name, heaps, 'MB');
  t.diagnostic(`scale info ${name}: ${rows} records in the store, ${doms} DOM elements`);
  return { heap: median(heaps), rows };
}

for (const c of XL)
  test(`XL ${c.name}: 1,000,000 server rows, first page and heap at two window heights and a 100,000-row server, and a 4x CPU scroll`, { skip }, async (t) => {
    await timingGate(t, `XL ${c.name}`, async () => {
      const small = await firstPages(t, c, 1_000_000, 720);
      const tall = await firstPages(t, c, 1_000_000, TALL);
      const fewer = await firstPages(t, c, 100_000, 720);
      t.diagnostic(`scale shape ${c.name}: heap 720px ${small.heap.toFixed(1)} MB with ${small.rows} records, ${TALL}px ${tall.heap.toFixed(1)} MB with ${tall.rows}, 100k server ${fewer.heap.toFixed(1)} MB with ${fewer.rows}`);
      if (c.name === 'Grid range') {
        assert.ok(tall.rows > small.rows, 'a taller window loads more rows');
        assert.ok(small.rows < 1000, `${small.rows} rows loaded for a 720px window`);
      }

      const { tab, cdp, close } = await open(`${c.page}?${c.size}=1000000`);
      try {
        await tab.waitForFunction(() => performance.getEntriesByName('fs:first-page').length > 0, null, { timeout: 60_000 });
        await settle(tab);
        if (c.name === 'Gantt branch') {
          await tab.evaluate(() => {
            for (let p = 0; p < 10; p++) window.gantt.setCollapsed(`p${p}`, false);
          });
          await tab.waitForFunction(() => window.server.rows === 990 && window.store.ids().length === 10_990 && document.body.textContent.includes('Task 1.1'), null, { timeout: 60_000 });
          await settle(tab);
          const opened = await heap(cdp);
          t.diagnostic(`scale shape ${c.name}: 10 branches loaded, ${await tab.evaluate(() => window.store.ids().length)} records, heap ${opened.toFixed(1)} MB, ${((opened - small.heap) * 1024 / 990).toFixed(2)} KB per loaded task`);
        }
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        await watchFrames(tab, c.x, 400);
        for (let i = 0; i < 60; i++) {
          await tab.mouse.wheel(0, 400);
          await tab.waitForTimeout(16);
        }
        await tab.waitForTimeout(500);
        const v = frameVerdict(await stopFrames(tab));
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        const top = await tab.evaluate((sel) => document.querySelector(sel).scrollTop, c.scroll);
        await settle(tab);
        const after = await heap(cdp);
        const rows = await tab.evaluate(() => window.store.ids().length);
        t.diagnostic(`scale scroll ${c.name}: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, ours ${JSON.stringify(v.ours)}, host stalls ${JSON.stringify(v.stalls)}, scrolled ${top}px; then ${rows} records, heap ${after.toFixed(1)} MB; ${load()}`);
        assert.ok(top >= 15_000, `scrolled ${top}`);
        assert.deepEqual(tab.errors, [], 'page errors');
        timing.equal(v.longTasks, 0, 'long tasks');
        timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
      } finally {
        await close();
      }
    });
  });
