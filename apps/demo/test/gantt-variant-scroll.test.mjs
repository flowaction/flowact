// Gantt variant pages (gantt.html?<option>, 10,000 tasks): the wheel scroll of the plain page's 4x CPU gate in
// gantt.test.mjs, run without CPU throttling or frame measurement. Down and across over the timeline, then up over
// the grid, the timeline moves as far as the wheel asks and both panes keep the same scrollTop. With a shown row's bar
// brought in across, every bar on screen sits beside the grid row that names its task. Variant pages have no timing
// gate. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { assertAligned, expandAll } from './gantt-page.mjs';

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

/** Waits until the timeline stops scrolling: Firefox animates each wheel step, so the last ones end after the loop. */
const still = (tab) =>
  tab.waitForFunction(() => {
    const r = document.querySelector('.fs-gantt-right');
    const at = `${r.scrollTop},${r.scrollLeft}`;
    const same = window.lastAt === at;
    window.lastAt = at;
    return same;
  }, undefined, { polling: 100 });

/** Opens `search`, wheels down and across over the timeline and up over the grid, and checks where both panes ended. */
async function scrollAndCheck(search) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html${search}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  if (search === '?branch') await expandAll(tab);
  await tab.mouse.move(900, 400);
  for (let i = 0; i < 60; i++) {
    await tab.mouse.wheel(0, 400);
    await tab.waitForTimeout(16);
  }
  await still(tab);
  for (let i = 0; i < 30 && (await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollTop)) < 15_000; i++) {
    await tab.mouse.wheel(0, 400);
    await still(tab);
  }
  const down = await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollTop);
  assert.ok(down >= 15_000, `${search}: scrolled ${down}`);
  let left = 0;
  for (let i = 0; i < 20; i++) {
    await tab.mouse.wheel(i < 10 ? 400 : -400, 0);
    await tab.waitForTimeout(16);
    if (i === 9) left = await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollLeft);
  }
  assert.ok(left >= 2000, `${search}: scrolled across ${left}`);
  await tab.mouse.move(200, 400);
  for (let i = 0; i < 30; i++) {
    await tab.mouse.wheel(0, -400);
    await tab.waitForTimeout(16);
  }
  await tab.waitForTimeout(500);
  await still(tab);
  // Firefox under load merges wheel events into fewer scroll steps; wheel on until the panes have come back up.
  for (let i = 0; i < 30 && (await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollTop)) > down - 11_000; i++) {
    await tab.mouse.wheel(0, -400);
    await still(tab);
  }
  const [top, gridTop] = await tab.evaluate(() => [document.querySelector('.fs-gantt-right').scrollTop, document.querySelector('.fs-grid').scrollTop]);
  assert.ok(Math.abs(top - gridTop) < 1 && top <= down - 11_000, `${search}: grid wheel scrolled both panes: ${top}, ${gridTop}`);
  // Where the wheel stops, the shown tasks start later than the time in view, so no bar is on screen. focusBar on a
  // shown row brings its bar in across, and also scrolls the rows when that row is partly out of view, so alignment
  // is checked where focusBar leaves the panes.
  const focused = await tab.evaluate(() => {
    const ids = window.store.ids();
    for (const span of document.querySelectorAll('.fs-grid-body [role=row]:not([hidden]) .fs-grid-toggle + span')) {
      const id = ids.find((i) => window.store.get(i).name === span.textContent);
      if (id !== undefined && window.gantt.focusBar(id)) return id;
    }
    return null;
  });
  assert.notEqual(focused, null, `${search}: a shown row has a bar`);
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const aligned = await assertAligned(tab, `${search} after the wheel scroll`);
  assert.ok(aligned > 0, `${search}: ${aligned} bars on screen`);
  await tab.close();
}

test('on every variant page a wheel scroll on both axes keeps the panes together and each bar beside its grid row', { skip }, async () => {
  const pages = ['?split', '?format=iso&split', '?markers', '?layer', '?hide', '?rollup', '?group', '?wbs', '?decimal=d', '?preds', '?create', '?alternative', '?branch', '?locale=fa-IR&calendarSystem=persian&hourCycle=h23'];
  // Four pages at a time: each spends most of its time waiting between wheel steps.
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let search; (search = pages.shift()) !== undefined; ) await scrollAndCheck(search);
  }));
});
