/**
 * Workload view first render and scroll on workload-large.html, 10,000 tasks in 500 person lanes with a load cell
 * row each. The page draws load cells in under 60 lanes without a page error; its
 * first-render budget (the Gantt's 107 ms) is `pnpm check:demo`'s. At 4x CPU a wheel scroll down and across has no long
 * task, no slow page frame, no blank lane, and no resource lane drawn without its load cells. The first render
 * median of 3 under 107 ms and the scroll again with free time slots and the overlap refusal on (`?slots=1&overlap=1`).
 * That first render again with field sums (`?sum=1`). The same page without Workload mode
 * (timeline-view-large.html) and the cost of one navigation are logged beside them. Builds the demo first. Needs Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';

const skip = browserSkip();
const BUDGET_MS = 107;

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

async function open(page, context) {
  const tab = await (context ? context.newPage() : browser.newPage({ viewport: { width: 1280, height: 720 } }));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.timeline && performance.getEntriesByName('fs:first-render').length > 0);
  return tab;
}

const median = (xs) => [...xs].sort((a, b) => a - b)[1];
const ms = (xs) => `${xs.map((x) => x.toFixed(1)).join(', ')} ms, median ${median(xs).toFixed(1)} ms`;

/** First render of `page` and the time of one `next()` with its layout, 3 runs each. */
async function measure(page) {
  const first = [];
  const next = [];
  for (let k = 0; k < 3; k++) {
    const tab = await open(page);
    first.push(await tab.evaluate(() => performance.measure('r', 'fs:render-start', 'fs:first-render').duration));
    if (page.startsWith('workload')) assert.ok(await tab.evaluate(() => document.querySelectorAll('.fs-tl-cell').length) > 0, 'the first render draws cells');
    next.push(await tab.evaluate(() => {
      const t = performance.now();
      window.timeline.next();
      void document.body.offsetHeight;
      return performance.now() - t;
    }));
    await assertDrawn(tab, page);
  }
  return { first, next };
}

/** After one `next()`: the store holds every task, under 60 lane rows are drawn, a Workload page draws load cells, and no page error; closes `tab`. */
async function assertDrawn(tab, page) {
  const dom = await tab.evaluate(() => ({ store: window.store.ids().length, rows: document.querySelectorAll('.fs-tl-row').length, cells: document.querySelectorAll('.fs-tl-cell').length }));
  assert.equal(dom.store, 10_003, '10,000 tasks and their 3 groups');
  assert.ok(dom.rows < 60, `${dom.rows} lane rows drawn of 501`);
  // No task starts in April, so after next() a sum page draws no cell.
  if (page.startsWith('workload') && !page.includes('sum=')) assert.ok(dom.cells > 0 && dom.cells < 2000, `${dom.cells} load cells drawn`);
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
}

test('Workload view of 10,000 tasks draws load cells in under 60 lanes, also after next(), without a page error', { skip }, async () => {
  const tab = await open('workload-large.html');
  assert.ok(await tab.evaluate(() => document.querySelectorAll('.fs-tl-cell').length) > 0, 'the first render draws cells');
  await tab.evaluate(() => window.timeline.next());
  await assertDrawn(tab, 'workload-large.html');
});

test(`Workload view of 10,000 tasks with ?slots=1&overlap=1 and with ?sum=1, first render median of 3 under ${BUDGET_MS} ms`, { skip }, async (t) => {
  await timingGate(t, 'workload first render', async () => {
    const plain = await measure('timeline-view-large.html');
    const slots = await measure('workload-large.html?slots=1&overlap=1');
    const sum = await measure('workload-large.html?sum=1');
    t.diagnostic(`timeline view 10k first render ${ms(plain.first)}; one next() ${ms(plain.next)}`);
    t.diagnostic(`workload 10k with slots first render ${ms(slots.first)}; one next() ${ms(slots.next)}`);
    t.diagnostic(`workload 10k with sum first render ${ms(sum.first)}; one next() ${ms(sum.next)}`);
    timing.ok(median(slots.first) < BUDGET_MS, `with slots median ${median(slots.first)} ms`);
    timing.ok(median(sum.first) < BUDGET_MS, `with sum median ${median(sum.first)} ms`);
  });
});

for (const search of ['', '?slots=1&overlap=1'])
test(`4x CPU wheel scroll over 10,000 tasks in Workload mode${search && ` (${search})`}, down and across, has no long task, no slow page frame, no blank lane, and no resource lane without load cells`, { skip }, async (t) => {
  await timingGate(t, `workload 4x CPU scroll${search}`, async () => {
    // Narrower than the month, so the view scrolls across too.
    const context = await browser.newContext({ viewport: { width: 800, height: 720 } });
    try {
      const tab = await open(`workload-large.html${search}`, context);
      await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await watchFrames(tab, 500, 400);
      await tab.evaluate(() => {
        const w = (window.__watch = { blank: 0, bare: 0, checked: 0, on: true });
        const grid = document.querySelector('.fs-tl-grid');
        const tick = () => {
          const r = grid.getBoundingClientRect();
          // A point near the bottom of the lane area must be on a lane row, and a resource lane there must show the
          // load cells of the time window: a lane drawn before its cells is blank too.
          const cell = document.elementFromPoint(r.left + 180, r.bottom - 24)?.closest('.fs-tl-row')?.querySelector('.fs-tl-lane');
          if (!cell) w.blank++;
          else if (cell.dataset.lane !== '0') {
            const left = grid.scrollLeft;
            const right = left + grid.clientWidth - 160;
            const shown = [...cell.querySelectorAll('.fs-tl-cell')].filter((e) => e.offsetLeft < right && e.offsetLeft + e.offsetWidth > left);
            w.checked++;
            if (!shown.length) w.bare++;
          }
          if (w.on) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      for (let i = 0; i < 60; i++) {
        await tab.mouse.wheel(0, 400);
        await tab.waitForTimeout(16);
      }
      await tab.waitForTimeout(300);
      const down = await tab.evaluate(() => document.querySelector('.fs-tl-grid').scrollTop);
      let across = 0;
      for (let i = 0; i < 10; i++) {
        await tab.mouse.wheel(i < 5 ? 400 : -400, 0);
        await tab.waitForTimeout(16);
        if (i === 4) {
          await tab.waitForTimeout(300);
          across = await tab.evaluate(() => document.querySelector('.fs-tl-grid').scrollLeft);
        }
      }
      await tab.waitForTimeout(500);
      const v = frameVerdict(await stopFrames(tab));
      const w = await tab.evaluate(() => {
        window.__watch.on = false;
        return window.__watch;
      });
      t.diagnostic(`workload${search} 4x CPU: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, ours ${JSON.stringify(v.ours)}, host stalls ${JSON.stringify(v.stalls)}, blank ${w.blank}, resource lanes without cells ${w.bare} of ${w.checked}, ${down}px down, ${across}px across`);
      assert.ok(down >= 15_000 && across > 200, `scrolled ${down} down, ${across} across`);
      timing.equal(v.longTasks, 0, 'long tasks');
      timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
      timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
      assert.equal(w.blank, 0, 'blank frames');
      assert.ok(w.checked > 0, 'resource lanes sampled');
      assert.equal(w.bare, 0, 'frames whose sampled resource lane has no load cell in view');
      assert.deepEqual(tab.errors, [], 'page errors');
    } finally {
      await context.close();
    }
  });
});
