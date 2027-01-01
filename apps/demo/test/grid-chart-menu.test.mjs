// `onMenu` on the Grid, the Chart, and the general chart: a right click, a long press lifted in place, and Shift+F10
// each report the record or the mark and the place once; a place with neither reports nothing.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { LONG_PRESS_MS } from '@flowact/dom/internal';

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
const box = (tab, selector) => tab.$eval(selector, (e) => e.getBoundingClientRect().toJSON());

const VIEWS = {
  Grid: {
    page: 'grid.html?rows=50',
    log: 'window.gridEvents.filter(([n]) => n === "menu").map(([, m]) => m)',
    is: { part: 'row' },
    // The second cell of the first record row: the one the focus is put on.
    focus: async (tab) => {
      const row = await tab.evaluate(() => window.grid.getRows().rows.findIndex((r) => r.kind === 'record'));
      await tab.evaluate((row) => window.grid.focusCell(row, 1), row);
      return '.fs-grid [role=gridcell]:focus';
    },
    nothing: '.fs-grid [role=columnheader]',
  },
  Chart: {
    page: 'chart.html?press',
    log: 'window.chartMenus',
    is: { index: 0 },
    focus: async (tab) => {
      await tab.focus('.fs-chart svg');
      await tab.keyboard.press('ArrowRight');
      return '.fs-chart .fs-chart-cursor';
    },
    nothing: '.fs-chart + details summary',
  },
  Plot: {
    page: 'chart-plot.html',
    log: 'window.plotEvents.filter(([n]) => n === "menu").map(([, m]) => m)',
    is: { series: 'bar-1', index: 0, week: 'Week 1' },
    focus: async (tab) => {
      await tab.focus('.fs-plot svg');
      await tab.keyboard.press('ArrowRight');
      return '.fs-plot .fs-chart-cursor';
    },
    nothing: '.fs-plot + details summary',
  },
};

for (const [name, v] of Object.entries(VIEWS))
  test(`${name}: a right click, a long press, and Shift+F10 report it once`, { skip }, async () => {
    const tab = await browser.newPage({ viewport: { width: 1000, height: 800 }, hasTouch: true });
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/${v.page}`);
    await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
    await frames(tab);
    const at = await v.focus(tab);
    await frames(tab);
    const r = await box(tab, at);
    const p = { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    const said = () => tab.evaluate(v.log);
    const check = async (n, type, place) => {
      const list = await said();
      assert.equal(list.length, n, `${type}: reported once`);
      const last = list.at(-1);
      assert.equal(last.type, type);
      for (const [k, want] of Object.entries(v.is)) assert.equal(last[k], want, k);
      assert.ok(Math.abs(last.x - place.x) <= 1 && Math.abs(last.y - place.y) <= 1, `${type}: ${last.x},${last.y} is ${place.x},${place.y}`);
      return last;
    };

    await tab.keyboard.press('Shift+F10');
    const key = await check(1, 'keydown', { x: r.left, y: r.bottom });
    await tab.mouse.click(p.x, p.y, { button: 'right' });
    const click = await check(2, 'contextmenu', p);
    assert.equal(click.id, key.id);
    assert.equal(click.name, key.name);

    if (browserName() === 'chromium') {
      const cdp = await tab.context().newCDPSession(tab);
      const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await touch('touchStart', [p]);
      await tab.waitForTimeout(LONG_PRESS_MS + 100);
      await touch('touchEnd', []);
      await frames(tab);
      assert.equal((await check(3, 'touchend', p)).id, key.id);
    }
    const before = (await said()).length;
    await tab.click(v.nothing, { button: 'right' });
    assert.equal((await said()).length, before, 'no record and no mark there');
    assert.deepEqual(errors, []);
    await tab.close();
  });
