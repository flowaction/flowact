// The Scheduler in a narrow box (`?narrow=<px>,<view>`): it changes to the view the app chose, and back, and at 320 px a
// person makes, edits, and moves an event, by finger in the day view and through the editor in the agenda.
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
async function open(page, width = 320) {
  const tab = await browser.newPage({ viewport: { width, height: 700 }, hasTouch: true });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.scheduler?.getRange() && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  return tab;
}
const view = (tab) => tab.evaluate(() => window.scheduler.getView());
const events = (tab) => tab.evaluate(() => window.store.ids().map((i) => window.store.get(i)));
const fits = (tab) => tab.evaluate(() => document.querySelector('.fs-sched').scrollWidth <= document.querySelector('.fs-sched').clientWidth && document.documentElement.scrollWidth <= innerWidth);
const resize = async (tab, width) => {
  await tab.setViewportSize({ width, height: 700 });
  await frames(tab);
  await frames(tab);
};

test('the box crossing the width changes the view and back', { skip }, async () => {
  const tab = await open('scheduler.html?events=5&view=week&narrow=600,agenda', 1000);
  assert.equal(await view(tab), 'week');
  await resize(tab, 500);
  assert.equal(await view(tab), 'agenda');
  assert.ok(await tab.$eval('.fs-seg-item[data-view=agenda]', (b) => b.getAttribute('aria-pressed') === 'true'));
  await resize(tab, 1000);
  assert.equal(await view(tab), 'week', 'back');
  await resize(tab, 500);
  await tab.click('.fs-seg-item[data-view=day]');
  await resize(tab, 1000);
  assert.equal(await view(tab), 'day', 'a view the person picked stays');
  assert.deepEqual(await tab.evaluate(() => window.navLog.filter((l) => l.startsWith('view'))), ['view day'], 'only the pick is reported');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('320 px, agenda: make, move, and edit an event with taps', { skip }, async () => {
  const tab = await open('scheduler.html?events=0&view=week&narrow=600,agenda');
  assert.equal(await view(tab), 'agenda');
  await tab.tap('.fs-sched-new');
  await tab.waitForSelector('.fs-sched-editor[open]');
  assert.ok(await tab.$eval('.fs-sched-editor', (e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth; }), 'the editor fits');
  await tab.tap('.fs-sched-editor button:has-text("Save")');
  await frames(tab);
  const [made] = await events(tab);
  assert.ok(made, 'made');
  await tab.tap('.fs-sched-agenda-row:not([data-day]):not([hidden])');
  await tab.waitForSelector('.fs-sched-editor[open]');
  await tab.fill('.fs-sched-editor input[name=title]', 'Review');
  const later = (t) => new Date(t + 86_400_000).toISOString().slice(0, 16);
  const inputs = tab.locator('.fs-sched-editor input[type=datetime-local]');
  await inputs.nth(1).fill(later(made.end));
  await inputs.nth(0).fill(later(made.start));
  await tab.tap('.fs-sched-editor button:has-text("Save")');
  await frames(tab);
  const [moved] = await events(tab);
  assert.deepEqual([moved.title, moved.start], ['Review', made.start + 86_400_000]);
  assert.ok(await fits(tab), 'nothing wider than the box');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('320 px, day: a finger makes and moves an event', { skip: skip || (browserName() !== 'chromium' && 'touch input needs CDP') }, async () => {
  const tab = await open('scheduler.html?events=0&view=week&narrow=600,day');
  assert.equal(await view(tab), 'day');
  const cdp = await tab.context().newCDPSession(tab);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const pull = async (from, dy) => {
    await touch('touchStart', [from]);
    await tab.waitForTimeout(LONG_PRESS_MS + 100);
    for (const k of [0.3, 0.6, 1]) await touch('touchMove', [{ x: from.x, y: from.y + dy * k }]);
    await touch('touchEnd', []);
    await frames(tab);
  };
  const hour = await tab.$eval('.fs-sched-col', (c) => c.getBoundingClientRect().height / 24);
  await pull({ x: 180, y: 420 }, hour);
  const [made] = await events(tab);
  assert.ok(made, 'made');
  const e = await tab.$eval('.fs-sched-ev', (b) => b.getBoundingClientRect().toJSON());
  await pull({ x: e.x + e.width / 2, y: e.y + e.height / 2 }, hour);
  const [moved] = await events(tab);
  assert.equal(moved.start - made.start, 3_600_000, 'moved an hour');
  assert.ok(await fits(tab), 'nothing wider than the box');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`${fw}: the wrapper passes it`, { skip }, async () => {
    const tab = await open(`scheduler-${fw}.html?events=5&view=week&narrow=600,agenda`);
    assert.equal(await view(tab), 'agenda');
    await resize(tab, 1000);
    assert.equal(await view(tab), 'week');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
