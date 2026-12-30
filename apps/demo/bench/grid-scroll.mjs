// A/B bench for the grid's 4x CPU scroll gate (apps/demo/test/grid.test.mjs): the same wheel
// scenario on grid.html from two or more built demo dists, interleaved run by run so machine load
// hits every side alike. Per run it records the composited layer count (CDP LayerTree, unthrottled,
// in its own page so the domain adds no work to the timed run), the rAF frame distribution, long
// tasks, and the 1-minute load average.
// Usage: node apps/demo/bench/grid-scroll.mjs [--runs 5] [--page grid.html] label=distDir ...
// Needs Chrome (CHROME_PATH or the macOS default).
import { loadavg } from 'node:os';
import { launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const runs = Number(flag('--runs', 5));
const page = flag('--page', 'grid.html');
const sides = args.map((a) => {
  const [label, dir] = a.split('=');
  return { label, dir };
});
if (sides.length < 1 || sides.some((s) => !s.dir)) {
  console.error('usage: grid-scroll.mjs [--runs N] [--page P] label=distDir ...');
  process.exit(1);
}

for (const s of sides) {
  s.server = await serve(s.dir);
  s.base = `http://127.0.0.1:${s.server.address().port}`;
  s.results = [];
}
const browser = await launch();

async function open(context, base) {
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  return tab;
}

/** Layers in the compositor's tree once it settles, at the top left and after scrolling to the middle. */
async function layers(base) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const tab = await open(context, base);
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
    return last?.length ?? -1;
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

/** The grid gate's scenario: 60 wheel steps down, 10 right and 10 back, at 4x CPU. */
async function scroll(base) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const tab = await open(context, base);
  await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await watchFrames(tab, 640, 400);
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
  const v = frameVerdict(rec);
  // Long animation frames are the frames over 50 ms; `work` is their script and rendering time.
  const work = Math.max(0, ...rec.loaf.map((l) => l.work));
  const top = await tab.evaluate(() => document.querySelector('.fs-grid').scrollTop);
  await context.close();
  return { ...v, loafs: rec.loaf.length, work, top };
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
for (let k = 0; k < runs; k++) {
  // Alternate which side goes first so warmup and drift favor neither.
  for (const s of k % 2 ? [...sides].reverse() : sides) {
    const load = loadavg()[0];
    const l = await layers(s.base);
    const v = await scroll(s.base);
    const r = { run: k, side: s.label, load: +load.toFixed(1), layers: l, frames: v.frames, p95: +v.p95.toFixed(1), max: +v.max.toFixed(1), longTasks: v.longTasks, loafs: v.loafs, work: +v.work.toFixed(1), ours: v.ours, stalls: v.stalls, top: v.top };
    s.results.push(r);
    console.log(JSON.stringify(r));
  }
}
for (const s of sides) {
  const rs = s.results;
  const range = (f) => `${median(rs.map(f))} [${Math.min(...rs.map(f))}..${Math.max(...rs.map(f))}]`;
  console.log(
    `${s.label}: layers top ${range((r) => r.layers.top)}, middle ${range((r) => r.layers.middle)}; p95 ${range((r) => r.p95)} ms; max ${range((r) => r.max)} ms; long tasks ${range((r) => r.longTasks)}; frames over 50 ms ${range((r) => r.loafs)}, their max work ${range((r) => r.work)} ms; page frames over 50 ms ${rs.reduce((n, r) => n + r.ours.length, 0)}; host stalls ${rs.reduce((n, r) => n + r.stalls.length, 0)}; load ${range((r) => r.load)}`,
  );
}
await browser.close();
for (const s of sides) s.server.close();
