// chart-plot-csp.html under its meta policy `default-src 'self'; style-src 'self'; script-src 'self'`. Every
// plot must draw (marks in its svg, or painted px on the canvas plot), take its container's styles (the box rule from
// the adopted sheet), play its first draw's animation (`plotAnimation`), and highlight a point under the pointer
// (`plotHighlight`); the bar plot zooms and brushes (`plotZoom`) with its slider and selection, all with no
// `securitypolicyviolation` event, no console error, no page error, and no request off 127.0.0.1. Runs in Chrome,
// Firefox, and WebKit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const NAMES = ['bar', 'canvas', 'rangeBar', 'line', 'scatter', 'candlestick', 'heatmap', 'pie', 'funnel', 'gauge', 'radar', 'radialBar', 'radialLine', 'treemap', 'sankey'];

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

test('every plot draws, animates, and highlights under the strict policy with no violation, error, or external request', { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  const tab = await context.newPage();
  const external = [];
  await tab.route('**/*', (r) => {
    if (new URL(r.request().url()).hostname === '127.0.0.1') return r.continue();
    external.push(r.request().url());
    return r.abort();
  });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.addInitScript(() => {
    window.violations = [];
    document.addEventListener('securitypolicyviolation', (e) => window.violations.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await tab.goto(`${base}/chart-plot-csp.html`);
  await tab.waitForFunction(() => window.plots && performance.getEntriesByName('fs:first-render').length > 0);
  const policy = await tab.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content);
  assert.equal(policy, "default-src 'self'; style-src 'self'; script-src 'self'");
  // The policy covers only what comes after it: the meta must lead the head, before every script and link.
  assert.equal(await tab.evaluate(() => document.head.firstElementChild.httpEquiv), 'Content-Security-Policy');
  const played = await tab.evaluate(() => document.getAnimations().length);
  await tab.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));

  const drawn = await tab.evaluate((names) => {
    const out = {};
    for (const name of names) {
      const section = document.getElementById(name);
      const svg = section.querySelector('svg.fs-chart-svg');
      const canvas = section.querySelector('canvas');
      let painted = 0;
      if (canvas) {
        const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        for (let i = 3; i < px.length; i += 4) if (px[i] > 0) painted++;
      }
      const area = window.plots[name].layout().area;
      const box = svg.getBoundingClientRect();
      // Pointer moves over a 40 x 20 grid of the area, until a point lights up.
      let lit = 0;
      for (let k = 0; k < 800 && !lit; k++) {
        const at = { clientX: box.left + area.x + (area.width * ((k % 40) + 0.5)) / 40, clientY: box.top + area.y + (area.height * (Math.floor(k / 40) + 0.5)) / 20, bubbles: true };
        svg.dispatchEvent(new PointerEvent('pointermove', at));
        lit = section.querySelectorAll('.fs-plot-highlight').length;
      }
      out[name] = { marks: svg.querySelectorAll('rect, path, circle, line').length, painted, height: getComputedStyle(section.querySelector('.fs-plot')).display, lit };
    }
    return out;
  }, NAMES);

  for (const name of NAMES) {
    const d = drawn[name];
    assert.ok(d.marks > 0, `${name} drew no svg marks`);
    assert.equal(d.height, 'flex', `${name}: the adopted container rule did not apply`);
    assert.ok(d.lit > 0, `${name}: no point highlighted under the pointer`);
  }
  assert.ok(drawn.canvas.painted > 0, 'the canvas plot painted nothing');
  assert.ok(played > 0, 'no first draw animated');
  assert.equal(await tab.locator('#bar [role="toolbar"] button').count(), 1);
  // Zoom in with `+` on the bar plot, which shows its slider window, then brush weeks 2 to 3 with Shift moves.
  await tab.focus('#bar .fs-chart-svg');
  await tab.keyboard.press('Equal');
  assert.equal(await tab.locator('#bar .fs-chart-zoom:not([hidden]) .fs-chart-zoom-window').count(), 1, 'no zoom slider after +');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Shift+ArrowRight');
  assert.equal(await tab.locator('#bar .fs-plot-brush').count(), 1, 'no brush after Shift+ArrowRight');
  assert.deepEqual(await tab.evaluate(() => window.violations), []);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  await context.close();
});
