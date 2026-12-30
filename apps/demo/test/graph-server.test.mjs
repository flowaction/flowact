// The server-computed layout page graph-server.html: the 1,000-task fixture arrives in one `load` transaction
// with coordinates in the position field. Layout calls are counted with V8 precise coverage, so the page and the
// package need no counting hook: `?unplaced` sends no coordinates and must call `layered` exactly once, which finds
// the function in the bundle; with coordinates the same function must not run. Builds the demo first. Needs Chrome
// (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const span = (f) => f.ranges[0].endOffset - f.ranges[0].startOffset;

/** Loads the page, under coverage in Chrome, scrolls it through three positions, and returns the drawn boxes and the coverage. */
async function run(query) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const chrome = browserName() === 'chromium';
  if (chrome) await tab.coverage.startJSCoverage({ resetOnNavigation: false });
  await tab.goto(`${base}/graph-server.html${query}`);
  assert.deepEqual(errors, [], 'the load runs without a page error');
  await tab.waitForFunction(() => document.querySelectorAll('.fs-graph-node').length > 0);
  const boxes = [];
  for (const at of [0, 0.5, 1]) {
    await tab.evaluate((at) => {
      const root = document.querySelector('.fs-graph');
      root.scrollTo((root.scrollWidth - root.clientWidth) * at, (root.scrollHeight - root.clientHeight) * at);
    }, at);
    await frames(tab);
    boxes.push(...(await tab.evaluate(() => [...document.querySelectorAll('.fs-graph-node')].map((el) => [Number(el.dataset.id), el.style.left, el.style.top]))));
  }
  const out = await tab.evaluate(() => ({ txs: window.txs, sent: window.sent.map((t) => [t.x, t.y]) }));
  const coverage = chrome && (await tab.coverage.stopJSCoverage());
  assert.deepEqual(errors, []);
  await tab.close();
  return { ...out, boxes, coverage };
}

/** The bundle function whose own body holds the `'layerGap'` argument literal: `layered`'s range in its script. */
function layeredRange(coverage) {
  for (const s of coverage) {
    const at = s.source.search(/["'`]layerGap["'`]/);
    if (at < 0) continue;
    const f = s.functions.filter((f) => f.ranges[0].startOffset <= at && at < f.ranges[0].endOffset).sort((a, b) => span(a) - span(b))[0];
    return { url: s.url, start: f.ranges[0].startOffset, end: f.ranges[0].endOffset, calls: f.ranges[0].count };
  }
  assert.fail('no script holds the layered function');
}
function callsOf(coverage, r) {
  const fs = coverage.filter((s) => s.url === r.url).flatMap((s) => s.functions).filter((f) => f.ranges[0].startOffset === r.start && f.ranges[0].endOffset === r.end);
  assert.ok(fs.length > 0, 'the layered range is in the coverage, so a zero count is real');
  return fs.reduce((n, f) => n + f.ranges[0].count, 0);
}

test('server coordinates are drawn without relayout', { skip }, async (t) => {
  const control = await run('?unplaced');
  assert.deepEqual(control.txs, [{ origin: 'load', records: 1000 }]);

  const placed = await run('');
  assert.deepEqual(placed.txs, [{ origin: 'load', records: 1000 }], 'the load is the only store transaction: no coordinate write');
  assert.equal(new Set(placed.boxes.map(([id]) => id)).size > 100, true, 'nodes drawn across three scroll positions');
  for (const [id, left, top] of placed.boxes) {
    const [x, y] = placed.sent[id];
    assert.deepEqual([left, top], [`${x}px`, `${y}px`], `task ${id} at the sent coordinates`);
  }

  if (!cdpGate(t)) return;
  const layered = layeredRange(control.coverage);
  assert.equal(layered.calls, 1, 'without coordinates the view lays the 1,000 tasks out once');
  assert.equal(callsOf(placed.coverage, layered), 0, 'no layout call when every node has a position value');
});
