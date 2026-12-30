/**
 * Graph view scale pages. S is graph-scale-s.html, 10,000 nodes and 20,000 edges that
 * the view lays out with `layered`; L is graph-scale-l.html, 100,000 nodes with position values, no layout. Their first
 * render is the pages' `fs-budget-ms`, measured by `pnpm check:demo` (median of 3); this file does not time it again.
 *
 * Drawn DOM: at several scroll positions the node elements are exactly the nodes whose box meets the scrollport grown
 * by 400px a side, at the box the layout gave (S: `window.expected()`, a second `layered` call on the same input; L:
 * the store's position minus the least one), and at most the number of disjoint 160 x 48 boxes that can meet that
 * area, whatever the graph's size. The edge paths are exactly those whose points' box meets the scrollport.
 * Pan scroll gate: 4x CPU wheel scrolling on both axes has no long task and no page frame over 50 ms.
 * Builds the demo first. The census runs in every browser; the timing gates only in Chrome.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';

const skip = browserSkip();
const SCALES = [
  { name: 'S', page: 'graph-scale-s.html', nodes: 10_000, edges: 20_000 },
  { name: 'L', page: 'graph-scale-l.html', nodes: 100_000, edges: 199_350 },
];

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

async function open(c) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${c.page}`, { timeout: 120_000 });
  await tab.waitForFunction(() => window.graph && performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 120_000 });
  await frames(tab);
  return { tab, context };
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/**
 * In the page: stores on `window.__want` the layout the view should have drawn, as node boxes and edge path `d`
 * strings in canvas coordinates. S lays the graph out again; L reads the store, each edge a segment between the two
 * box borders on the line between their centers.
 */
const prepare = (tab, c) =>
  tab.evaluate((large) => {
    const boxes = new Map();
    const lines = [];
    let layoutMs;
    if (large) {
      for (const id of window.store.ids()) {
        const n = window.store.get(id);
        boxes.set(id, { x: n.x, y: n.y, width: 160, height: 48 });
      }
      const center = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
      const border = (b, to) => {
        const m = center(b);
        const dx = to.x - m.x;
        const dy = to.y - m.y;
        const t = Math.min(dx === 0 ? Infinity : b.width / 2 / Math.abs(dx), dy === 0 ? Infinity : b.height / 2 / Math.abs(dy));
        return { x: m.x + dx * t, y: m.y + dy * t };
      };
      for (const [id, a] of boxes)
        for (const rel of window.store.get(id).after) {
          const s = boxes.get(rel.source);
          lines.push([border(s, center(a)), border(a, center(s))]);
        }
    } else {
      const t0 = performance.now();
      const { nodes, edges } = window.expected();
      layoutMs = performance.now() - t0;
      for (const [id, b] of nodes) boxes.set(id, b);
      for (const [, points] of edges) lines.push(points);
    }
    let minX = 0, minY = 0;
    for (const b of boxes.values()) {
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
    }
    const ox = 0 - minX, oy = 0 - minY;
    const nodes = new Map([...boxes].map(([id, b]) => [id, { x0: b.x + ox, y0: b.y + oy, x1: b.x + ox + b.width, y1: b.y + oy + b.height }]));
    const edges = lines.map((points) => {
      const xs = points.map((q) => q.x + ox), ys = points.map((q) => q.y + oy);
      return { d: points.map((q, i) => `${i ? 'L' : 'M'}${q.x + ox} ${q.y + oy}`).join(''), x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), xs, ys };
    });
    window.__want = { nodes, edges };
    return { nodes: nodes.size, edges: edges.length, origin: [ox, oy], layoutMs };
  }, c.name === 'L');

/**
 * The drawn nodes and paths against `window.__want` at the current scroll position. `crossing` counts the edges whose
 * end boxes both miss the scrollport while a point of their path is inside it, and how many of those are drawn.
 */
const census = (tab) =>
  tab.evaluate(() => {
    const root = document.querySelector('.fs-graph');
    const z = new DOMMatrix(getComputedStyle(root.querySelector('.fs-graph-stage')).transform).a;
    const v = { x0: root.scrollLeft / z, y0: root.scrollTop / z, x1: (root.scrollLeft + root.clientWidth) / z, y1: (root.scrollTop + root.clientHeight) / z };
    const meets = (b, pad) => b.x0 < v.x1 + pad && b.x1 >= v.x0 - pad && b.y0 < v.y1 + pad && b.y1 >= v.y0 - pad;
    const { nodes, edges } = window.__want;
    const want = [], misplaced = [];
    for (const [id, b] of nodes) if (meets(b, 400 / z)) want.push(String(id));
    const els = [...root.querySelectorAll('.fs-graph-node')];
    for (const el of els) {
      const b = nodes.get(Number(el.dataset.id));
      if (el.style.left !== `${b.x0}px` || el.style.top !== `${b.y0}px`) misplaced.push(el.dataset.id);
    }
    const drawn = new Set([...root.querySelectorAll('.fs-graph-edges > g > path')].map((p) => p.getAttribute('d')));
    const wantPaths = edges.filter((e) => meets(e, 0));
    const inside = (x, y) => x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1;
    const crossing = wantPaths.filter((e) => e.xs.some((x, i) => inside(x, e.ys[i])) && !meets({ x0: e.xs[0], x1: e.xs[0], y0: e.ys[0], y1: e.ys[0] }, 0) && !meets({ x0: e.xs.at(-1), x1: e.xs.at(-1), y0: e.ys.at(-1), y1: e.ys.at(-1) }, 0));
    return {
      ids: els.map((e) => e.dataset.id).sort().join(),
      want: want.sort().join(),
      nodes: els.length,
      // Boxes laid edge to edge that each meet the area: one more column and row than the area ratio may fit.
      cap: Math.ceil((root.clientWidth + 800 + 160 * z) / (160 * z)) * Math.ceil((root.clientHeight + 800 + 48 * z) / (48 * z)),
      misplaced: misplaced.length,
      paths: drawn.size,
      pathElements: root.querySelectorAll('.fs-graph-edges > g > path').length,
      wantPaths: wantPaths.length,
      missingPaths: wantPaths.filter((e) => !drawn.has(e.d)).length,
      crossing: crossing.length,
      crossingDrawn: crossing.filter((e) => drawn.has(e.d)).length,
      alive: window.log.created - window.log.destroyed,
      stale: els.filter((e) => e.textContent !== window.store.get(Number(e.dataset.id)).title).length,
    };
  });

/** Scrolls so the canvas point (`x`, `y`) is at the scrollport's center. */
const center = (tab, x, y) =>
  tab.evaluate(([x, y]) => {
    const root = document.querySelector('.fs-graph');
    root.scrollTo(x - root.clientWidth / 2, y - root.clientHeight / 2);
  }, [x, y]);

/** Canvas points to look at with the node centered there: the first, middle and last node, then the middle point of the edge with the most points. */
const spots = (tab) =>
  tab.evaluate(() => {
    const { nodes, edges } = window.__want;
    const ids = [...nodes.keys()];
    const at = (id) => nodes.get(id);
    const spot = [0, 0.5, 1].map((f) => ids[Math.round(f * (ids.length - 1))]).map((id) => [at(id).x0 + 80, at(id).y0 + 24, String(id)]);
    const long = edges.reduce((m, e) => (e.xs.length > m.xs.length ? e : m));
    const k = Math.floor(long.xs.length / 2);
    return [...spot, [long.xs[k], long.ys[k], null]];
  });

for (const c of SCALES)
  test(`${c.name}: ${c.nodes.toLocaleString('en')} nodes draw only the scrollport's nodes and edges, at most the area cap`, { skip, timeout: 300_000 }, async (t) => {
    const { tab, context } = await open(c);
    try {
      assert.equal(await tab.evaluate(() => window.store.ids().length), c.nodes, 'nodes in the store');
      const want = await prepare(tab, c);
      assert.equal(want.edges, c.edges, 'edges in the graph');
      t.diagnostic(`${c.name}: ${want.nodes} nodes, ${want.edges} edges, canvas origin ${want.origin.join(', ')}${want.layoutMs ? `; readGraph and layered again in the page ${want.layoutMs.toFixed(0)} ms` : ''}`);
      if (c.name === 'L') assert.deepEqual(want.origin, [48_000, 15_000], 'the L grid starts left of and above 0');
      let crossing = 0;
      for (const [x, y, id] of await spots(tab)) {
        await center(tab, x, y);
        await frames(tab);
        const r = await census(tab);
        t.diagnostic(`${c.name} at ${Math.round(x)},${Math.round(y)}: ${r.nodes} node elements (cap ${r.cap}), ${r.paths} paths, ${r.crossing} edges crossing with both ends out of view`);
        if (id !== null) assert.ok(r.ids.split(',').includes(id), `node ${id} drawn when centered`);
        assert.equal(r.ids, r.want, `at ${x},${y}: the nodes in the scrollport and overscan, no other`);
        assert.ok(r.nodes <= r.cap, `at ${x},${y}: ${r.nodes} node elements over the area cap ${r.cap}`);
        assert.equal(r.misplaced, 0, `at ${x},${y}: every node element at its layout box`);
        assert.deepEqual([r.paths, r.pathElements, r.missingPaths], [r.wantPaths, r.wantPaths, 0], `at ${x},${y}: the edges whose path box meets the scrollport, no other`);
        assert.deepEqual([r.alive, r.stale], [r.nodes, 0], `at ${x},${y}: one template view per drawn node, each showing its record`);
        assert.equal(r.crossingDrawn, r.crossing, `at ${x},${y}: an edge through the scrollport with both ends outside is drawn`);
        crossing += r.crossing;
      }
      if (c.name === 'S') assert.ok(crossing > 0, 'a spot has an edge through the scrollport with both ends outside');
      if (c.name === 'L') {
        // A coordinate write deferred by a few seconds would show as a store transaction, so txs is read later.
        await tab.waitForFunction(() => performance.now() - performance.getEntriesByName('fs:first-render')[0].startTime > 5000, null, { timeout: 30_000 });
        assert.deepEqual(await tab.evaluate(() => window.txs), [], 'no store transaction: the view writes no coordinate');
      }
      assert.deepEqual(tab.errors, [], 'page errors');
    } finally {
      await context.close();
    }
  });

for (const c of SCALES)
  test(`${c.name}: 4x CPU wheel pan on both axes has no long task and no slow page frame`, { skip, timeout: 300_000 }, async (t) => {
    await timingGate(t, `${c.name} 4x CPU pan`, async () => {
      const { tab, context } = await open(c);
      try {
        await prepare(tab, c);
        const [, middle] = await spots(tab);
        await center(tab, ...middle);
        await frames(tab);
        const cdp = await context.newCDPSession(tab);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        await watchFrames(tab, 640, 360);
        const created = await tab.evaluate(() => window.log.created);
        await tab.evaluate(() => {
          const root = document.querySelector('.fs-graph');
          window.__travel = 0;
          let [x, y] = [root.scrollLeft, root.scrollTop];
          root.addEventListener('scroll', () => {
            window.__travel += Math.abs(root.scrollLeft - x) + Math.abs(root.scrollTop - y);
            [x, y] = [root.scrollLeft, root.scrollTop];
          });
        });
        for (let i = 0; i < 60; i++) {
          const step = Math.floor(i / 6) % 2 ? -400 : 400;
          await tab.mouse.wheel(i % 2 ? step : 0, i % 2 ? 0 : step);
          await tab.waitForTimeout(16);
        }
        await tab.waitForTimeout(500);
        const f = frameVerdict(await stopFrames(tab));
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        const travel = await tab.evaluate(() => window.__travel);
        const mounted = (await tab.evaluate(() => window.log.created)) - created;
        await frames(tab);
        const r = await census(tab);
        t.diagnostic(`${c.name} 4x CPU pan: ${f.frames} frames, p95 ${f.p95.toFixed(1)} ms, max ${f.max.toFixed(1)} ms, long tasks ${f.longTasks}, page frames over 50 ms ${JSON.stringify(f.ours)}, host stalls ${JSON.stringify(f.stalls)}, panned ${travel}px, ${mounted} node views created on the way; then ${r.nodes} node elements, ${r.paths} paths`);
        assert.ok(travel >= 5000, `panned ${travel}px`);
        assert.ok(mounted > 0, 'the pan mounted nodes it scrolled to');
        assert.equal(r.ids, r.want, 'after the pan: the nodes in the scrollport and overscan, no other');
        assert.equal(r.missingPaths + Math.abs(r.paths - r.wantPaths), 0, 'after the pan: the edges whose path box meets the scrollport, no other');
        assert.deepEqual(tab.errors, [], 'page errors');
        timing.equal(f.longTasks, 0, 'long tasks');
        timing.deepEqual(f.ours, [], 'frames over 50 ms with page work over 50 ms');
        timing.ok(f.stalls.length <= 1, `host stalls ${JSON.stringify(f.stalls)}`);
      } finally {
        await context.close();
      }
    });
  });

// Recorded, not gated: fit-to-view at L puts every node in the scrollport, so it mounts all of
// them; an arrow key scans every node's center for the nearest one (`nearest` in packages/graph/src/view/graph.ts).
test('L: fit-to-view and arrow key costs at 100,000 nodes, recorded', { skip, timeout: 300_000 }, async (t) => {
  await timingGate(t, 'L fit and arrow keys', async () => {
    const { tab, context } = await open(SCALES[1]);
    try {
      const keys = await tab.evaluate(() => {
        document.querySelector('.fs-graph').focus();
        const press = (key) => {
          const t0 = performance.now();
          document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
          return { ms: performance.now() - t0, id: document.activeElement.dataset.id };
        };
        press('ArrowRight');
        return Array.from({ length: 9 }, (_, i) => press(i % 2 ? 'ArrowDown' : 'ArrowRight'));
      });
      assert.equal(new Set(keys.map((k) => k.id)).size, 9, `each arrow key moves to another node: ${keys.map((k) => k.id)}`);
      const fit = await tab.evaluate(
        () =>
          new Promise((resolve) => {
            const t0 = performance.now();
            window.graph.fit();
            const script = performance.now() - t0;
            requestAnimationFrame(() => requestAnimationFrame(() => resolve({ script, frames: performance.now() - t0, nodes: document.querySelectorAll('.fs-graph-node').length, paths: document.querySelectorAll('.fs-graph-edges > g > path').length })));
          }),
      );
      const ms = keys.map((k) => k.ms).sort((a, b) => a - b);
      t.diagnostic(`L arrow key: median ${ms[4].toFixed(1)} ms, max ${ms[8].toFixed(1)} ms over 9 keys; fit-to-view: ${fit.script.toFixed(0)} ms script, ${fit.frames.toFixed(0)} ms to the second frame after it, ${fit.nodes} node elements, ${fit.paths} paths`);
      assert.deepEqual([fit.nodes, fit.paths], [100_000, 199_350], 'fit-to-view mounts every node and edge');
      assert.deepEqual(tab.errors, [], 'page errors');
    } finally {
      await context.close();
    }
  });
});

// Recorded, not gated: the table alternative is closed at first render and holds no rows, so
// first render and heap above do not include it; opening it at L makes a row per node.
test('L: opening the table alternative at 100,000 nodes, recorded', { skip, timeout: 300_000 }, async (t) => {
  await timingGate(t, 'L table alternative', async () => {
    const { tab, context } = await open(SCALES[1]);
    try {
      assert.equal(await tab.$$eval('.fs-graph-table tr', (r) => r.length), 0, 'the closed table holds no rows');
      const cdp = await context.newCDPSession(tab);
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = async () => (await cdp.send('Runtime.getHeapUsage')).usedSize / 2 ** 20;
      const before = await heap();
      const r = await tab.evaluate(
        () =>
          new Promise((resolve) => {
            const details = document.querySelector('.fs-graph-table');
            const t0 = performance.now();
            details.addEventListener('toggle', () => {
              const script = performance.now() - t0;
              requestAnimationFrame(() => requestAnimationFrame(() => resolve({ script, frames: performance.now() - t0, rows: details.querySelectorAll('tbody tr').length })));
            }, { once: true });
            details.open = true;
          }),
      );
      await cdp.send('HeapProfiler.collectGarbage');
      const after = await heap();
      t.diagnostic(`L table open: ${r.script.toFixed(0)} ms to the toggle event's end, ${r.frames.toFixed(0)} ms to the second frame after it, ${r.rows} rows; heap ${before.toFixed(1)} MB closed, ${after.toFixed(1)} MB open`);
      assert.equal(r.rows, 100_000, 'a row per node');
      assert.deepEqual(tab.errors, [], 'page errors');
    } finally {
      await context.close();
    }
  });
});
