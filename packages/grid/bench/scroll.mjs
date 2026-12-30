// A/B bench for the two grid 4x CPU scroll gates (apps/demo/test/grid.test.mjs and
// grid-selection.test.mjs): the same wheel scenario, one attempt per run with no retry, on built demo
// dists interleaved run by run so machine load hits every side alike. `grid` is grid.html; `range` is
// grid-selection.html with a 2,000-row by 5-column range selected. Each run prints the gate's verdict
// (long tasks, page frames over 50 ms, host stalls), the rAF frame p95, the renderer main thread's busy
// time over the scenario (CDP Performance metrics: tasks, layout, style, script; throttled wall time),
// and the 1-minute load average.
// `--trace dir` records one extra Chrome trace per side and scenario (not counted) to dir/<side>-<scenario>.json.
// Usage: node packages/grid/bench/scroll.mjs [--runs 10] [--scenarios grid,range] [--trace dir] label=distDir ...
// Needs Chrome (CHROME_PATH or the macOS default).
import { writeFileSync } from 'node:fs';
import { availableParallelism, loadavg } from 'node:os';
import { deriveRows, createStore } from '../../data/src/index.ts';
import { makeItems, query } from '../../../apps/demo/src/grid-scenario.ts';
import { launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const runs = Number(flag('--runs', 10));
const scenarios = flag('--scenarios', 'grid,range').split(',');
const traceDir = flag('--trace', null);
const sides = args.map((a) => {
  const [label, dir] = a.split('=');
  return { label, dir };
});
if (sides.length < 1 || sides.some((s) => !s.dir)) {
  console.error('usage: scroll.mjs [--runs N] [--scenarios grid,range] [--trace dir] label=distDir ...');
  process.exit(1);
}
const rows = deriveRows(createStore({ getId: (r) => r.id, records: makeItems(10_000) }), query).rows;
const rangeIds = rows.slice(0, 2201).flatMap((r) => (r.kind === 'record' ? [r.id] : [])).slice(0, 2000);

for (const s of sides) {
  s.server = await serve(s.dir);
  s.base = `http://127.0.0.1:${s.server.address().port}`;
  s.results = Object.fromEntries(scenarios.map((sc) => [sc, []]));
}
const browser = await launch();

async function open(base, scenario) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${scenario === 'range' ? 'grid-selection.html' : 'grid.html'}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  if (scenario === 'range') {
    await tab.evaluate((ids) => window.grid.setSelection({ rows: ids.slice(0, 500), anchor: null, ranges: [{ rows: ids, cols: ['name', 'region', 'm1', 'm2', 'm3'] }] }), rangeIds);
  }
  return { context, tab };
}

/** The gates' scenario: 60 wheel steps down, 10 right and 10 back, at 4x CPU. */
async function scroll(base, scenario, tracePath) {
  const { context, tab } = await open(base, scenario);
  const cdp = await context.newCDPSession(tab);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await watchFrames(tab, 640, 400);
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const m0 = await metrics();
  const chunks = [];
  if (tracePath) {
    cdp.on('Tracing.dataCollected', (e) => chunks.push(...e.value));
    await cdp.send('Tracing.start', {
      transferMode: 'ReportEvents',
      traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'blink.user_timing', 'loading', 'v8.execute', 'disabled-by-default-v8.cpu_profiler'] },
    });
  }
  for (let i = 0; i < 60; i++) {
    await tab.mouse.wheel(0, 400);
    await tab.waitForTimeout(16);
  }
  for (let i = 0; i < 20; i++) {
    await tab.mouse.wheel(i < 10 ? 400 : -400, 0);
    await tab.waitForTimeout(16);
  }
  await tab.waitForTimeout(500);
  const rec = await stopFrames(tab);
  const m1 = await metrics();
  const ms = (k) => +((m1[k] - m0[k]) * 1000).toFixed(0);
  const busy = { task: ms('TaskDuration'), script: ms('ScriptDuration'), layout: ms('LayoutDuration'), style: ms('RecalcStyleDuration') };
  if (tracePath) {
    const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
    await cdp.send('Tracing.end');
    await done;
    writeFileSync(tracePath, JSON.stringify({ traceEvents: chunks }));
  }
  const top = await tab.evaluate(() => document.querySelector('.fs-grid').scrollTop);
  await context.close();
  return { ...frameVerdict(rec), loaf: rec.loaf, busy, top };
}

const cores = availableParallelism();
if (traceDir) {
  for (const s of sides) for (const sc of scenarios) await scroll(s.base, sc, `${traceDir}/${s.label}-${sc}.json`);
}
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
for (let k = 0; k < runs; k++) {
  for (const sc of scenarios) {
    // Alternate which side goes first so warmup and drift favor neither.
    for (const s of k % 2 ? [...sides].reverse() : sides) {
      const load = loadavg()[0];
      const v = await scroll(s.base, sc);
      const pass = v.longTasks === 0 && v.ours.length === 0 && v.stalls.length <= 1;
      const r = { run: k, scenario: sc, side: s.label, load: +load.toFixed(1), cores, pass, frames: v.frames, p95: +v.p95.toFixed(1), max: +v.max.toFixed(1), longTasks: v.longTasks, busy: v.busy, loafWork: v.loaf.map((l) => +l.work.toFixed(0)), ours: v.ours, stalls: v.stalls, top: v.top };
      s.results[sc].push(r);
      console.log(JSON.stringify(r));
    }
  }
}
for (const sc of scenarios) {
  for (const s of sides) {
    const rs = s.results[sc];
    if (!rs.length) continue;
    const range = (f) => `${median(rs.map(f))} [${Math.min(...rs.map(f))}..${Math.max(...rs.map(f))}]`;
    console.log(
      `${sc} ${s.label}: pass ${rs.filter((r) => r.pass).length}/${rs.length}; long tasks ${range((r) => r.longTasks)} (total ${rs.reduce((n, r) => n + r.longTasks, 0)}); p95 ${range((r) => r.p95)} ms; main-thread busy ${range((r) => r.busy.task)} ms (layout ${range((r) => r.busy.layout)}, style ${range((r) => r.busy.style)}, script ${range((r) => r.busy.script)}); max ${range((r) => r.max)} ms; page frames over 50 ms ${rs.reduce((n, r) => n + r.ours.length, 0)}; host stalls ${rs.reduce((n, r) => n + r.stalls.length, 0)}; load ${range((r) => r.load)} on ${cores} cores`,
    );
  }
}
await browser.close();
for (const s of sides) s.server.close();
