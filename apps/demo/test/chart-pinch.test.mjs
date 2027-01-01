// Touch on a plot (chart-plot-zoom.html) and a chart (chart-flow.html) with zoom: two fingers zoom and pan with the value
// between them held in place, one finger pans what is zoomed, a pinch takes over from a brush a first finger began, and a
// finger the plot has no use for scrolls the page. Touches go in through the devtools protocol, so Chrome only.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip() || (browserName() !== 'chromium' && 'touch comes through the devtools protocol');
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

/** A page tall enough to scroll, with `touch(type, ...points)` and the client box of the drawing. */
async function open(path) {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, hasTouch: true });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.goto(`${base}/${path}`);
  await page.waitForFunction(() => (window.plot || window.chart) && performance.getEntriesByName('fs:first-render').length > 0);
  await page.evaluate(() => {
    document.body.style.paddingBottom = '2000px';
    window.scrollTo(0, 0);
  });
  const cdp = await page.context().newCDPSession(page);
  page.touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  page.frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  /** One finger from `a` by (dx, dy), lifted at the end. */
  page.swipe = async ([x, y], dx, dy) => {
    await page.touch('touchStart', [x, y]);
    for (let i = 1; i <= 8; i++) await page.touch('touchMove', [x + (dx * i) / 8, y + (dy * i) / 8]);
    await page.touch('touchEnd');
    await page.frame();
  };
  /** Two fingers `from` px to either side of (x, y), then `to` px, the middle moved by `dx`. The first finger lands first. */
  page.pinch = async ([x, y], from, to, dx = 0) => {
    await page.touch('touchStart', [x - from, y]);
    await page.touch('touchStart', [x - from, y], [x + from, y]);
    for (let i = 1; i <= 8; i++) {
      const [half, mid] = [from + ((to - from) * i) / 8, x + (dx * i) / 8];
      await page.touch('touchMove', [mid - half, y], [mid + half, y]);
    }
    await page.touch('touchEnd');
    await page.frame();
  };
  /** Back to the top once the last swipe's own momentum is spent. */
  page.top = () => page.evaluate(async () => {
    for (let was = -1; was !== scrollY; ) {
      was = scrollY;
      await new Promise((r) => setTimeout(r, 150));
    }
    scrollTo(0, 0);
  });
  page.scrolled = () => page.evaluate(() => scrollY);
  page.box = await page.locator('svg.fs-chart-svg').first().boundingBox();
  page.mid = [page.box.x + page.box.width / 2, page.box.y + page.box.height / 2];
  return page;
}
const view = (page) => page.evaluate(() => window.zooms.at(-1)?.find((r) => r.axis === 'x') ?? null);
/** The client x of value `v` on the plot's x axis. */
const xOf = (page, v) => page.evaluate((v) => {
  const l = window.plot.layout();
  const r = document.querySelector('svg.fs-chart-svg').getBoundingClientRect();
  return l.rtl ? r.right - l.x()(v) : r.x + l.x()(v);
}, v);

test('two fingers zoom a plot around the value between them and pan with them, both ways round', { skip }, async () => {
  for (const dir of ['', '&dir=rtl']) {
    const page = await open(`chart-plot-zoom.html?view=log${dir}`);
    const [x, y] = [await xOf(page, 1000), page.mid[1]];
    await page.pinch([x, y], 40, 120, 30);
    const now = await view(page);
    assert.ok(now.from > 1 && now.to < 1e6, JSON.stringify(now));
    // Three times as far apart: a third of the six decades.
    assert.ok(Math.abs(Math.log10(now.to / now.from) - 2) < 0.05, `${Math.log10(now.to / now.from)} decades`);
    assert.ok(Math.abs((await xOf(page, 1000)) - (x + 30)) < 2, 'the value stays between the fingers');
    assert.equal(await page.scrolled(), 0);
    await page.pinch([x, y], 120, 20);
    assert.equal(await view(page), null, 'closing them shows the whole axis');
    assert.deepEqual(page.errors, []);
    await page.close();
  }
});

test('one finger pans a zoomed axis and scrolls the page along the other; unzoomed it only scrolls', { skip }, async () => {
  const page = await open('chart-plot-zoom.html?view=log');
  await page.swipe(page.mid, 0, -150);
  assert.ok((await page.scrolled()) > 80, 'unzoomed, up scrolls');
  assert.equal(await page.evaluate(() => window.zooms.length), 0);
  await page.top();
  await page.evaluate(() => window.plot.setZoom([{ axis: 'x', from: 100, to: 10000 }]));
  const x = await xOf(page, 1000);
  await page.swipe([x, page.mid[1]], -60, 0);
  const moved = await view(page);
  assert.ok(moved.from > 100, 'sideways pans');
  assert.ok(Math.abs((await xOf(page, 1000)) - (x - 60)) < 2, 'with the finger');
  assert.equal(await page.scrolled(), 0);
  await page.swipe(page.mid, 0, -150);
  assert.ok((await page.scrolled()) > 80, 'zoomed along x, up still scrolls');
  assert.deepEqual(await view(page), moved, 'and the view stays');
  await page.close();
  // Both axes zoomed: the finger has both ways to pan.
  const both = await open('chart-plot-zoom.html?view=number');
  await both.pinch(both.mid, 40, 120);
  const before = await both.evaluate(() => window.zooms.at(-1));
  assert.deepEqual(before.map((r) => r.axis), ['x', 'y']);
  await both.swipe(both.mid, -50, -50);
  const after = await both.evaluate(() => window.zooms.at(-1));
  assert.ok(after[0].from > before[0].from && after[1].from !== before[1].from);
  assert.equal(await both.scrolled(), 0);
  await both.close();
});

test('a second finger turns a brush into a zoom, and the brush is neither kept nor reported', { skip }, async () => {
  const page = await open('chart-plot-zoom.html');
  const [x, y] = page.mid;
  await page.swipe([x, y], 120, 0);
  assert.equal(await page.evaluate(() => window.brushes.length), 1, 'one finger brushes');
  const kept = await page.evaluate(() => window.brushes[0]);
  await page.touch('touchStart', [x - 100, y]);
  for (const to of [90, 80, 60]) await page.touch('touchMove', [x - to, y]);
  await page.touch('touchStart', [x - 60, y], [x + 60, y]);
  for (const to of [100, 150, 200]) await page.touch('touchMove', [x - to, y], [x + to, y]);
  await page.touch('touchEnd');
  await page.frame();
  const now = await view(page);
  assert.ok(now.to - now.from < 24 && Number.isInteger(now.from) && Number.isInteger(now.to), JSON.stringify(now));
  assert.deepEqual(await page.evaluate(() => window.brushes), [kept]);
  await page.close();
});

test('a time chart takes the same fingers', { skip }, async () => {
  const page = await open('chart-flow.html?zoom');
  const shown = () => page.locator('.fs-chart-zoom-window').getAttribute('aria-valuetext');
  const whole = await shown();
  await page.swipe(page.mid, 0, -150);
  assert.ok((await page.scrolled()) > 80, 'unzoomed, one finger scrolls');
  assert.equal(await shown(), whole);
  await page.top();
  await page.pinch(page.mid, 40, 120);
  const near = await shown();
  assert.notEqual(near, whole);
  await page.swipe(page.mid, -80, 0);
  const panned = await shown();
  assert.notEqual(panned, near, 'one finger pans');
  assert.equal(await page.scrolled(), 0);
  await page.swipe(page.mid, 0, -150);
  assert.ok((await page.scrolled()) > 80, 'up scrolls');
  assert.equal(await shown(), panned);
  await page.top();
  await page.pinch(page.mid, 200, 20);
  assert.equal(await shown(), whole);
  assert.deepEqual(page.errors, []);
  await page.close();
});
