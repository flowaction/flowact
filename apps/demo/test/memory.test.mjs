// Making, editing and destroying a view leaves nothing behind. Each round makes one view in a host of its own, edits
// it three times, destroys it and drops the host; after a forced garbage collection the used heap, the node count and
// the listeners left on window and document must be back where the warm-up rounds left them.
// Chrome only: the numbers come from the Chrome DevTools Protocol (`HeapProfiler.collectGarbage`,
// `Performance.getMetrics`, `DOMDebugger.getEventListeners`), which Playwright has in no other browser.
// Builds the fixture first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
/**
 * Rounds thrown away first, then rounds measured, and the edits each round makes. The same count for both halves: a
 * view's first rounds fill the module caches, the adopted style sheets and the Intl formatters, and it takes as much
 * work to fill them as to measure. Together a view is made and destroyed 1,000 times and edited 10,000 times.
 */
const WARM = 500;
const ROUNDS = 500;
const EDITS = 10;
/** Views the fixture must cover, so one dropped from its list cannot pass unnoticed. */
const VIEWS = 9;
/**
 * Heap ROUNDS rounds of one view may keep.
 * Measured 2026-12-26 on Chrome 159: three runs of 500 rounds for each of the nine views kept -2 to 118 KiB (27
 * samples), and five runs of 100 rounds kept -4 to 142 KiB (45 samples). Five times the work keeps no more, which is
 * the point: there is nothing per round to accumulate. No sample held a node or a listener.
 * A leak would not be in this range, since one view kept per round is megabytes. The budget is eight times the worst
 * sample, so a clean run cannot fail by chance.
 */
const ROOM = 1024 * 1024;
/** Nodes ROUNDS rounds may keep. The host of a destroyed view is removed, so its nodes go with it: every sample was 0. */
const NODES = 0;

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('memory-fixture'));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** Two frames, or a second: a draw still in flight would count its nodes, and a page may get no frame at all. */
const settle = (tab) => tab.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => r())); setTimeout(r, 1000); }));

/** Used heap, nodes, and the listeners on window and on document, after a full garbage collection. */
async function measure(cdp, tab) {
  await settle(tab);
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const by = Object.fromEntries(metrics.map((m) => [m.name, m.value]));
  return { heap: by.JSHeapUsedSize, nodes: by.Nodes, window: await listeners(cdp, 'window'), document: await listeners(cdp, 'document') };
}

/** How many listeners sit on one object, its own only. */
async function listeners(cdp, expression) {
  const { result } = await cdp.send('Runtime.evaluate', { expression });
  const { listeners: on } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId, depth: 0 });
  await cdp.send('Runtime.releaseObject', { objectId: result.objectId });
  return on.length;
}

/** The fixture, with a CDP session that can collect garbage and read the metrics. */
async function open() {
  const context = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const tab = await context.newPage();
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  const cdp = await context.newCDPSession(tab);
  await cdp.send('Performance.enable');
  await tab.goto(`${base}/index.html`, { timeout: 60_000 });
  await tab.waitForFunction(() => window.cycle !== undefined, null, { timeout: 60_000 });
  return { tab, cdp, close: () => context.close() };
}

const cycle = (tab, view, rounds) => tab.evaluate(([view, rounds, edits]) => window.cycle(view, rounds, edits), [view, rounds, EDITS]);

// One test for the nine views, 35 s on an idle machine; the timeout is room for a loaded one, not a budget.
test('every view is made, edited and destroyed without keeping heap, nodes or listeners', { skip, timeout: 300_000 }, async (t) => {
  if (!cdpGate(t)) return;
  const { tab, cdp, close } = await open();
  try {
    const views = await tab.evaluate(() => window.views);
    assert.equal(views.length, VIEWS, 'the fixture must hold every view');
    const kept = [];
    for (const view of views) {
      await cycle(tab, view, WARM);
      const before = await measure(cdp, tab);
      await cycle(tab, view, ROUNDS);
      const after = await measure(cdp, tab);
      kept.push(`${view}: ${Math.round((after.heap - before.heap) / 1024)} KiB, ${after.nodes - before.nodes} nodes`);
      assert.deepEqual(tab.errors, [], `${view}: the page reported an error`);
      assert.equal(await tab.evaluate(() => document.getElementById('root').childElementCount), 0, `${view}: a host was left on the page`);
      assert.ok(after.heap - before.heap < ROOM, `${view}: ${ROUNDS} rounds kept ${Math.round((after.heap - before.heap) / 1024)} KiB, over the ${ROOM / 1024} KiB this test allows`);
      assert.ok(after.nodes - before.nodes <= NODES, `${view}: ${ROUNDS} rounds kept ${after.nodes - before.nodes} nodes; a destroyed view's host is gone, so its nodes must be too`);
      assert.equal(after.window, before.window, `${view}: a listener was left on window`);
      assert.equal(after.document, before.document, `${view}: a listener was left on document`);
    }
    console.log(`# kept after ${ROUNDS} rounds: ${kept.join('; ')}`);
  } finally {
    await close();
  }
});
