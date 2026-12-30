// The preset switch gate on theme-perf.html. For each part (Grid 10,000 rows, Gantt
// 1,000 tasks, Scheduler week, chart 100,000 points) the page first applies `default`, then switches through SWITCHES
// ROUNDS times; each switch is timed from the `applyPreset` call to the first task after the next frame (switchTo in
// theme-perf.ts). The slowest preset's median must be within the part's LIMIT_MS, twice the first measurement.
// Per preset, since switches cost unlike amounts (a density change lays rows out again), and one median
// over all switches would fall between those groups. First render stays with `pnpm check:demo`.
// Builds the demo into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
/** Twice the first measurement: median over five file runs of the slowest preset median, 2026-12-20, Apple M1 Pro, Chrome 159. */
const LIMIT_MS = { grid: 36, gantt: 33, scheduler: 92, chart: 106 };
/** Each preset changes more than colors: density and radius (dense), interface style (soft), contrast (high-contrast), vision (color-safe), dark mode (midnight). */
const SWITCHES = ['dense', 'soft', 'high-contrast', 'color-safe', 'midnight', 'default'];
const ROUNDS = 5;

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

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};

for (const [part, limit] of Object.entries(LIMIT_MS))
  test(`${part}: preset switch to the next frame, slowest preset's median of ${ROUNDS} within ${limit} ms`, { skip }, async (t) => {
    await timingGate(t, `theme-perf ${part}`, async () => {
      const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      try {
        await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
        const errors = [];
        tab.on('pageerror', (e) => errors.push(e.message));
        await tab.goto(`${base}/theme-perf.html?part=${part}`);
        await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
        await tab.evaluate(() => switchTo('default'));
        const runs = Object.fromEntries(SWITCHES.map((name) => [name, []]));
        for (let i = 0; i < ROUNDS; i++) for (const name of SWITCHES) runs[name].push(await tab.evaluate((n) => switchTo(n), name));
        assert.equal(await tab.evaluate(() => document.documentElement.dataset.fsPreset), 'default');
        assert.deepEqual(errors, []);
        const medians = SWITCHES.map((name) => [name, median(runs[name])]);
        const ms = Math.max(...medians.map(([, m]) => m));
        t.diagnostic(`theme-perf ${part}: slowest ${ms.toFixed(1)} ms, limit ${limit} ms; medians ${medians.map(([n, m]) => `${n} ${m.toFixed(1)}`).join(', ')}`);
        timing.ok(ms <= limit, `slowest preset median ${ms.toFixed(1)} ms over ${limit} ms`);
      } finally {
        await tab.close();
      }
    });
  });
