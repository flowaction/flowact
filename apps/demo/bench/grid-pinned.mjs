// A/B bench for the cost of pinned (CSS sticky) columns in the grid's 4x CPU scroll gate scenario
// (apps/demo/test/grid.test.mjs). One built demo dist, the same data, three arms set up at runtime:
//   pinned   Name and ID pinned left, Metric 25 and 26 pinned right (sticky cells on both sides)
//   none     no pinned columns (group rows keep their one sticky label cell)
//   static   the pinned arm's DOM with sticky turned off by CSS, so only the sticky layers differ
// Arms run interleaved, rotating which goes first. Each run has two passes: an untraced pass for the
// rAF frame distribution, long tasks, and long animation frames, and a traced pass (devtools.timeline)
// for the renderer main thread split into script, style, layout, prepaint, paint, layerize, and
// commit, plus compositor and GPU thread busy time. Frame numbers never come from a traced pass.
// Usage: node apps/demo/bench/grid-pinned.mjs [--runs 10] [--arms pinned,none,static] [--max-load 4] [--json out.jsonl] distDir
// Needs Chrome (CHROME_PATH or the macOS default).
import { appendFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const runs = Number(flag('--runs', 10));
const armNames = flag('--arms', 'pinned,none,static').split(',');
const maxLoad = Number(flag('--max-load', Infinity));
const jsonOut = flag('--json', null);
const dir = args[0];
if (!dir) {
  console.error('usage: grid-pinned.mjs [--runs N] [--arms a,b] [--max-load L] [--json file] distDir');
  process.exit(1);
}

const ARMS = {
  pinned: { pins: { name: 'left', id: 'left', m25: 'right', m26: 'right' }, css: null },
  none: { pins: { name: null, id: null }, css: null },
  static: { pins: { name: 'left', id: 'left', m25: 'right', m26: 'right' }, css: '.fs-grid-cell[data-pin]{position:relative!important;left:auto!important;right:auto!important}' },
};
const arms = armNames.map((n) => {
  if (!ARMS[n]) throw new Error(`unknown arm ${n}`);
  return { name: n, ...ARMS[n], results: [] };
});

const server = await serve(dir);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await launch();

async function open(context, arm) {
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/grid.html`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate(({ pins, css }) => {
    for (const [id, pin] of Object.entries(pins)) window.grid.pinColumn(id, pin);
    if (css) document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
  }, arm);
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return tab;
}

/** Pinned and sticky cells and the compositor layer count, settled at the top left and after scrolling to the middle. */
async function shape(arm) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const tab = await open(context, arm);
  const cdp = await context.newCDPSession(tab);
  let last = null;
  cdp.on('LayerTree.layerTreeDidChange', (e) => {
    if (e.layers) last = e.layers;
  });
  await cdp.send('LayerTree.enable');
  const settle = async () => {
    last = null;
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await tab.waitForTimeout(300);
    const dom = await tab.evaluate(() => {
      const cells = [...document.querySelectorAll('.fs-grid-cell')];
      return { cells: cells.length, sticky: cells.filter((c) => getComputedStyle(c).position === 'sticky').length };
    });
    return { layers: last?.length ?? -1, ...dom };
  };
  const top = await settle();
  await tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    g.scrollTop = 160_000;
    g.scrollLeft = 1500;
  });
  const middle = await settle();
  await context.close();
  return { top, middle };
}

async function wheel(tab) {
  for (let i = 0; i < 60; i++) {
    await tab.mouse.wheel(0, 400);
    await tab.waitForTimeout(16);
  }
  for (let i = 0; i < 20; i++) {
    await tab.mouse.wheel(i < 10 ? 400 : -400, 0);
    await tab.waitForTimeout(16);
  }
  await tab.waitForTimeout(500);
}

/** The grid gate's scenario at 4x CPU, untraced: 60 wheel steps down, 10 right and 10 back. */
async function frames(arm) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const tab = await open(context, arm);
  await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await watchFrames(tab, 640, 400);
  await wheel(tab);
  const rec = await stopFrames(tab);
  const v = frameVerdict(rec);
  const gaps = rec.frames.slice(1).map((f, i) => f - rec.frames[i]);
  const pos = await tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    return { top: g.scrollTop, cellsWithText: [...g.querySelectorAll('[role=gridcell]')].filter((c) => c.textContent).length };
  });
  await context.close();
  return { frames: v.frames, p95: v.p95, max: v.max, over33: gaps.filter((g) => g > 33.4).length, longTasks: v.longTasks, loafs: rec.loaf.length, ours: v.ours.length, stalls: v.stalls.length, ...pos };
}

const BUCKET = {
  FunctionCall: 'script', EvaluateScript: 'script', TimerFire: 'script', EventDispatch: 'script', FireAnimationFrame: 'script', RunMicrotasks: 'script', V8Execute: 'script', 'v8.run': 'script', 'v8.compile': 'script', MajorGC: 'gc', MinorGC: 'gc', 'V8.GC_SCAVENGER': 'gc',
  UpdateLayoutTree: 'style', RecalculateStyles: 'style', ScheduleStyleRecalculation: 'style',
  Layout: 'layout', PrePaint: 'prepaint', Paint: 'paint', PaintImage: 'paint',
  Layerize: 'layerize', UpdateLayer: 'layerize', UpdateLayerTree: 'layerize', Commit: 'commit', HitTest: 'hittest',
};

const isTask = (e) => e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask';

/** Self time per bucket of the renderer main thread, its long tasks' split, and busy time of compositor and GPU threads. */
function attribute(events) {
  const names = new Map();
  for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') names.set(`${e.pid}:${e.tid}`, e.args.name);
  const main = [...names].filter(([, n]) => n === 'CrRendererMain').map(([k]) => k);
  // The page's renderer is the CrRendererMain that ran our frames: the one with the most Paint events.
  const paints = new Map(main.map((k) => [k, 0]));
  for (const e of events) if (e.name === 'Paint' && paints.has(`${e.pid}:${e.tid}`)) paints.set(`${e.pid}:${e.tid}`, paints.get(`${e.pid}:${e.tid}`) + 1);
  const page = [...paints].sort((a, b) => b[1] - a[1])[0]?.[0];
  const pagePid = page?.split(':')[0];
  const xs = events.filter((e) => e.ph === 'X' && e.dur > 0 && `${e.pid}:${e.tid}` === page).sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  const self = {}, inLong = {}, counts = {};
  let longTasks = 0, longMs = 0;
  // Walk nested complete events with a stack; each event's self time goes to its own bucket, or its parent's.
  const stack = [];
  let task = null;
  const credit = (bucket, ms) => {
    self[bucket] = (self[bucket] ?? 0) + ms;
    if (task && task.dur > 50_000) inLong[bucket] = (inLong[bucket] ?? 0) + ms;
  };
  const pop = () => {
    const f = stack.pop();
    credit(f.bucket, (f.e.dur - f.child) / 1000);
    if (stack.length) stack[stack.length - 1].child += f.e.dur;
    else task = null;
  };
  for (const e of xs) {
    while (stack.length && stack[stack.length - 1].e.ts + stack[stack.length - 1].e.dur <= e.ts) pop();
    const parent = stack[stack.length - 1];
    const bucket = BUCKET[e.name] ?? parent?.bucket ?? 'other';
    if (BUCKET[e.name]) counts[e.name] = (counts[e.name] ?? 0) + 1;
    if (!stack.length) {
      task = e;
      if (e.dur > 50_000) { longTasks++; longMs += e.dur / 1000; }
    }
    stack.push({ e, bucket, child: 0 });
  }
  while (stack.length) pop();
  const busy = {};
  for (const [k, n] of names) {
    if (!['Compositor', 'VizCompositorThread', 'CrGpuMain'].includes(n)) continue;
    if (n === 'Compositor' && k.split(':')[0] !== pagePid) continue;
    const top = events.filter((e) => e.ph === 'X' && `${e.pid}:${e.tid}` === k && isTask(e));
    busy[n] = (busy[n] ?? 0) + top.reduce((s, e) => s + e.dur, 0) / 1000;
  }
  const r = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(1)]));
  return { main: r(self), inLongTasks: r(inLong), longTasks, longMs: +longMs.toFixed(1), commits: counts.Commit ?? 0, busy: +Object.values(self).reduce((a, b) => a + b, 0).toFixed(1), counts, threads: r(busy) };
}

/** The same scenario with a devtools.timeline trace. */
async function traced(arm) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const tab = await open(context, arm);
  const cdp = await context.newCDPSession(tab);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await watchFrames(tab, 640, 400);
  const events = [];
  cdp.on('Tracing.dataCollected', (e) => events.push(...e.value));
  const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: { includedCategories: ['toplevel', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink', 'cc', 'viz', 'gpu', '__metadata'], excludedCategories: ['*'] },
  });
  await wheel(tab);
  await cdp.send('Tracing.end');
  await done;
  await stopFrames(tab);
  await context.close();
  return attribute(events);
}

async function quiet() {
  if (!Number.isFinite(maxLoad)) return loadavg()[0];
  for (let waited = 0; loadavg()[0] > maxLoad; waited += 15) {
    if (waited >= 1800) throw new Error(`load ${loadavg()[0].toFixed(1)} stayed above ${maxLoad} for 30 min`);
    console.error(`load ${loadavg()[0].toFixed(1)} > ${maxLoad}, waiting`);
    await sleep(15_000);
  }
  return loadavg()[0];
}

const emit = (r) => {
  console.log(JSON.stringify(r));
  if (jsonOut) appendFileSync(jsonOut, `${JSON.stringify(r)}\n`);
};
for (const a of arms) emit({ kind: 'shape', arm: a.name, ...(await shape(a)) });
for (let k = 0; k < runs; k++) {
  const before = await quiet();
  const order = arms.map((_, i) => arms[(i + k) % arms.length]);
  for (const a of order) {
    const load = loadavg()[0];
    const f = await frames(a);
    const t = await traced(a);
    const r = { kind: 'run', run: k, arm: a.name, load: +load.toFixed(2), ...f, p95: +f.p95.toFixed(1), max: +f.max.toFixed(1), trace: t };
    a.results.push(r);
    emit(r);
  }
  emit({ kind: 'round', run: k, loadBefore: +before.toFixed(2), loadAfter: +loadavg()[0].toFixed(2) });
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const stat = (rs, f) => {
  const xs = rs.map(f);
  return `${+median(xs).toFixed(1)} [${+Math.min(...xs).toFixed(1)}..${+Math.max(...xs).toFixed(1)}]`;
};
const BUCKETS = ['script', 'gc', 'style', 'layout', 'prepaint', 'paint', 'layerize', 'commit', 'hittest', 'other'];
for (const a of arms) {
  const rs = a.results;
  console.log(`\n${a.name} (${rs.length} runs, load ${stat(rs, (r) => r.load)})`);
  console.log(`  frames ${stat(rs, (r) => r.frames)}; p95 ${stat(rs, (r) => r.p95)} ms; max ${stat(rs, (r) => r.max)} ms; gaps over 33 ms ${stat(rs, (r) => r.over33)}; long tasks ${stat(rs, (r) => r.longTasks)}; loafs ${stat(rs, (r) => r.loafs)}; page frames over 50 ms ${stat(rs, (r) => r.ours)}; host stalls ${stat(rs, (r) => r.stalls)}; scrolled ${stat(rs, (r) => r.top)}`);
  console.log(`  traced main thread self ms: ${BUCKETS.map((b) => `${b} ${stat(rs, (r) => r.trace.main[b] ?? 0)}`).join('; ')}`);
  const perFrame = (r, ...bs) => bs.reduce((n, b) => n + (r.trace.main[b] ?? 0), 0) / Math.max(1, r.trace.commits);
  console.log(`  per committed frame ms: main busy ${stat(rs, (r) => r.trace.busy / Math.max(1, r.trace.commits))}; prepaint+layerize+commit ${stat(rs, (r) => perFrame(r, 'prepaint', 'layerize', 'commit'))}; paint ${stat(rs, (r) => perFrame(r, 'paint'))}; layout ${stat(rs, (r) => perFrame(r, 'layout'))}; commits ${stat(rs, (r) => r.trace.commits)}; Paint events ${stat(rs, (r) => r.trace.counts.Paint ?? 0)}`);
  console.log(`  traced long tasks ${stat(rs, (r) => r.trace.longTasks)}, their ms ${stat(rs, (r) => r.trace.longMs)}; inside them: ${BUCKETS.map((b) => `${b} ${stat(rs, (r) => r.trace.inLongTasks[b] ?? 0)}`).join('; ')}`);
  console.log(`  threads busy ms: ${['Compositor', 'VizCompositorThread', 'CrGpuMain'].map((n) => `${n} ${stat(rs, (r) => r.trace.threads[n] ?? 0)}`).join('; ')}`);
}
await browser.close();
server.close();
