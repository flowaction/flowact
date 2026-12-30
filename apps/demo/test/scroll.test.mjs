// Scroll gate on the vanilla VirtualList page: at 4x CPU, 60 wheel steps of 400 px
// give no long task, no frame over 50 ms of page work, at most one host stall, and no blank frame.
// Wrapper row reuse is checked by wrapper-contract.test.mjs.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';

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

for (const name of ['vanilla']) {
  test(`${name}: 4x CPU wheel scroll has no long task, no slow page frame, no blank frame`, { skip }, async (t) => {
    await timingGate(t, `${name} 4x CPU scroll`, async () => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      try {
        await context.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
        const page = await context.newPage();
        await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
        await page.goto(`${base}/${name}.html`);
        await page.waitForFunction(() => document.querySelectorAll('#root [data-index]').length > 0);
        await watchFrames(page, 640, 400);
        await page.evaluate(() => {
          window.__blank = 0;
          window.__rec = true;
          const scroller = document.querySelector('#root div[style*="overflow"]');
          const tick = () => {
            const r = scroller.getBoundingClientRect();
            // A point near the bottom of the scrollport must land on a row showing the item for its position.
            const el = document.elementFromPoint(r.left + 20, r.bottom - 12);
            // Row elements are the absolutely placed slots; the canvas around them is blank space.
            const slot = el?.closest('div[style*="translateY"]');
            const row = slot && !slot.hidden ? slot.querySelector('[data-index]') : null;
            // A recycled slot moves at once; its content is stale until the framework flushes.
            const index = slot ? Math.round(new DOMMatrix(slot.style.transform).m42 / slot.offsetHeight) : -1;
            if (!row || Number(row.dataset.index) !== index || row.textContent !== `row ${index}`) window.__blank++;
            if (window.__rec) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        for (let i = 0; i < 60; i++) {
          await page.mouse.wheel(0, 400);
          await page.waitForTimeout(16);
        }
        await page.waitForTimeout(500);
        const v = frameVerdict(await stopFrames(page));
        const { blank, top } = await page.evaluate(() => {
          window.__rec = false;
          return { blank: window.__blank, top: document.querySelector('#root div[style*="overflow"]').scrollTop };
        });
        t.diagnostic(`${name} 4x CPU: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, host stalls ${JSON.stringify(v.stalls)}, blank ${blank}, scrolled ${top}px`);
        assert.ok(top >= 15_000, `scrolled ${top}`);
        timing.equal(v.longTasks, 0, 'long tasks');
        timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
        timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
        assert.equal(blank, 0, 'blank frames');
      } finally {
        await context.close();
      }
    });
  });
}
