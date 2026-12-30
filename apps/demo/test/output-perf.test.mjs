/**
 * Output performance on output-perf.html. For each case, 3 page loads each run the
 * case's write once (`window.write(font)`) and give each stage's ms; the median of 3 of each stage is asserted against
 * LIMITS. Heap: CDP `HeapProfiler.collectGarbage`, then `Performance.getMetrics` `JSHeapUsedSize` of the page's main
 * thread, after the write while the page holds its outputs (`window.held`), so it counts the component, its data, and
 * the sheet; the file's bytes are an ArrayBuffer outside that count, so its size is logged apart, beside the heap
 * before the write; `heapGrowth` is that heap less the one before the write. Neither is the write's peak, which a GC'd
 * reading cannot see. A stage or heap without a limit is logged only.
 * Every value is logged with the host load. Chrome only: the heap reads CDP, and every case is a timing gate.
 *
 * grid-xlsx: a client mode Grid of 100,000 rows in 30 columns, `getSheet('xlsx')` then `toXlsx`.
 * grid-pdf, gantt-pdf, graph-pdf: a Grid of 10,000 rows in 30 columns, a Gantt of 10,000 tasks, and a graph of
 * 10,000 nodes, each through its scene function, `paginate` and `toPdf` (output-perf.ts says which page options). The
 * text is in a test font made by packages/export/test/test-font.ts, since the suite carries no font.
 */
import assert from 'node:assert/strict';
import { availableParallelism, loadavg } from 'node:os';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';

const skip = browserSkip();
/**
 * Twice the median of 3, rounded up to two significant digits. grid-xlsx on 2026-12-12:
 * getSheet 67.7 ms, toXlsx 1654.5 ms, heap 54.5 MB at load 12.2 on 14 cores. The PDF cases on 2026-12-13, at load 2.3
 * to 3.2 on 14 cores: grid-pdf total 2187.6 ms and heap 225.9 MB, gantt-pdf 7778.8 ms and 435.5 MB, graph-pdf
 * 1206.7 ms and 88.9 MB. A PDF case gates its total and logs each stage.
 */
const LIMITS = {
  'grid-xlsx': { getSheet: 140, toXlsx: 3400, heap: 110 },
  'grid-pdf': { total: 4400, heap: 460 },
  'gantt-pdf': { total: 12_000, heap: 880 },
  'graph-pdf': { total: 2500, heap: 180 },
};
/** What each case's write must have produced: rows of the sheet (header included) or pages of the PDF, and the file signature. */
const CASES = [
  { name: 'grid-xlsx', count: 100_001, head: 'PK\x03\x04' },
  { name: 'grid-pdf', count: 3000, head: '%PDF-' },
  { name: 'gantt-pdf', count: 11_500, head: '%PDF-' },
  { name: 'graph-pdf', count: 1, head: '%PDF-' },
];
const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), 560])) })];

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

/** Logs `values` and asserts their median against the case's limit for `metric`, if it has one. */
function record(t, name, metric, values, unit) {
  const limit = LIMITS[name][metric];
  t.diagnostic(`output ${name} ${metric}: ${fmt(values, unit)}; limit ${limit ?? 'none'} ${unit}; ${load()}`);
  if (limit !== undefined) timing.ok(median(values) <= limit, `${name} ${metric} median ${median(values).toFixed(1)} ${unit} over ${limit} ${unit}`);
}

/** Used JS heap in MB after a full GC. */
async function heap(cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  return metrics.find((m) => m.name === 'JSHeapUsedSize').value / (1024 * 1024);
}

for (const c of CASES)
  test(`${c.name}: each write stage and the heap holding the file (median of 3)`, { skip }, async (t) => {
    await timingGate(t, `output ${c.name}`, async () => {
      const stages = {}, heaps = [], bare = [], sizes = [], loads = [];
      for (let k = 0; k < 3; k++) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
        try {
          loads.push(loadavg()[0].toFixed(2));
          const tab = await context.newPage();
          await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
          const errors = [];
          tab.on('pageerror', (e) => errors.push(e.message));
          const cdp = await context.newCDPSession(tab);
          await cdp.send('Performance.enable');
          await tab.goto(`${base}/output-perf.html?case=${c.name}`, { timeout: 180_000 });
          await tab.waitForFunction(() => window.write && performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 180_000 });
          bare.push(await heap(cdp));
          const w = await tab.evaluate((font) => window.write(new Uint8Array(font)), FONT);
          assert.equal(w.count, c.count, 'rows of the written sheet or pages of the written PDF');
          assert.equal(w.head, c.head, 'file signature');
          for (const [stage, ms] of Object.entries(w.ms)) (stages[stage] ??= []).push(ms);
          sizes.push(w.size);
          heaps.push(await heap(cdp));
          assert.deepEqual(errors, [], 'page errors');
        } finally {
          await context.close();
        }
      }
      for (const [stage, ms] of Object.entries(stages)) record(t, c.name, stage, ms, 'ms');
      record(t, c.name, 'heap', heaps, 'MB');
      record(t, c.name, 'heapGrowth', heaps.map((h, k) => h - bare[k]), 'MB');
      t.diagnostic(`output ${c.name} info: heap before the write ${fmt(bare, 'MB')}; file ${sizes.join(', ')} bytes; 1-min load at each run ${loads.join(', ')}`);
    });
  });
