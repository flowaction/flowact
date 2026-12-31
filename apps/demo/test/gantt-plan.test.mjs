// The Gantt's plan features on test/gantt-plan-fixture with real pointer, touch, and keys: collapsed rows as data,
// the progress line, link selection, rows shaded by their own calendar, and a fixed time axis.
// Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const FONT = [...testFont({ widths: Object.fromEntries([...' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+%/#'].map((c, i) => [c, 400 + (i % 7) * 50])), name: 'PlanSceneTest' })];
let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('gantt-plan-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(options) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(base);
  await tab.waitForFunction(() => window.gantt);
  return tab;
}
const names = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden]) [role=gridcell]')].map((c) => [c.getBoundingClientRect().top, c.textContent.trim()]).sort((a, b) => a[0] - b[0]).map((c) => c[1]));

test('collapsed rows are read, saved, given back, and reported', { skip }, async () => {
  const tab = await open();
  await tab.locator('.fs-grid-body [role=row]', { hasText: 'Frame' }).locator('.fs-grid-toggle').click();
  assert.deepEqual(await names(tab), ['Site', 'Dig', 'Pour', 'Frame']);
  assert.deepEqual(await tab.evaluate(() => window.calls), [{ name: 'collapsed', value: { ids: ['T'] } }]);
  const saved = await tab.evaluate(() => JSON.stringify(window.gantt.getCollapsed()));
  await tab.evaluate((s) => void window.make({ collapsed: JSON.parse(s) }), saved);
  assert.deepEqual(await names(tab), ['Site', 'Dig', 'Pour', 'Frame']);
  await tab.evaluate(() => window.gantt.expandAll());
  assert.deepEqual(await names(tab), ['Site', 'Dig', 'Pour', 'Frame', 'Cut']);
  await tab.evaluate(() => window.gantt.collapseAll());
  assert.deepEqual(await names(tab), ['Site']);
  assert.deepEqual(await tab.evaluate(() => window.gantt.getCollapsed().ids), ['S', 'T']);
  await tab.evaluate(() => window.gantt.setCollapsed({ ids: ['T'] }));
  assert.deepEqual(await names(tab), ['Site', 'Dig', 'Pour', 'Frame']);
  assert.equal(await tab.evaluate(() => window.calls.length), 1, 'the methods report nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** Each point of an `M x,y L x,y` path as px from its first one. */
const steps = (d) => {
  const n = d.match(/-?[\d.]+/g).map(Number);
  return n.map((v, i) => Math.round((v - n[i % 2]) * 100) / 100);
};

test('the progress line goes out to the tasks behind and ahead, the same in the output', { skip }, async () => {
  const tab = await open();
  // On November 5 at noon: Dig is half done and was due, so it is behind. Pour is half done and ahead. Cut is not due.
  await tab.evaluate(() => void window.make({ progressLine: true, statusDate: window.at(5, 12) }));
  const d = await tab.locator('.fs-gantt-progress-line').getAttribute('d');
  const line = steps(d);
  assert.equal(line.length, 2 * 8, 'two rows leave the line');
  assert.ok(line[4] < 0, 'Dig is behind');
  assert.ok(line[10] > 0, 'Pour is ahead');
  const drawn = await tab.evaluate((font) => window.scene(font).items.filter((i) => i.kind === 'path' && i.stroke === '#7c3aed' && !i.arrow).map((i) => i.d), FONT);
  assert.deepEqual(drawn.map(steps), [line]);
  await tab.evaluate(() => window.gantt.update({ progressLine: false }));
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-progress-line'));
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a row is shaded by its own calendar, and a fixed axis cuts what lies outside, the same in the output', { skip }, async () => {
  const tab = await open();
  // The week of `weekend` has Monday and Tuesday off, so Dig moves on to Wednesday.
  await tab.evaluate(() => {
    window.make({ rowShading: true, timeRange: { from: window.at(2), to: window.at(9, 0) } });
    window.store.transact((d) => d.update('A', (r) => ({ ...r, calendar: 'weekend' })));
  });
  await tab.waitForSelector('.fs-gantt-rowbase');
  const seen = await tab.evaluate(() => {
    const body = document.querySelector('.fs-gantt-body').getBoundingClientRect();
    const boxes = [...document.querySelectorAll('.fs-gantt-shade')].map((e) => e.getBoundingClientRect());
    return { width: body.width, scroll: document.querySelector('.fs-gantt-right').scrollWidth, view: document.querySelector('.fs-gantt-right').clientWidth, shades: boxes.map((b) => [(b.left - body.left) / (body.width / 7), b.width / (body.width / 7), b.height < 60]) };
  });
  // Seven days from Monday: Saturday and Sunday off for every row, and Monday and Tuesday for the one on `weekend`.
  assert.deepEqual(seen.shades.map((s) => s.map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))), [[5, 2, false], [0, 2, true]]);
  assert.equal(seen.scroll, Math.max(seen.width, seen.view), 'nothing outside the axis widens it');
  const scene = await tab.evaluate((font) => window.scene(font), FONT);
  assert.equal(scene.width - scene.start, seen.width);
  const shades = scene.items.filter((i) => i.kind === 'rect' && i.fill === '#f4f4f5' && i.x >= scene.start && i.y > 0).map((i) => [Math.round((i.x - scene.start) / (seen.width / 7)), Math.round(i.width / (seen.width / 7)), i.height < 60]);
  assert.deepEqual(shades, [[5, 2, false], [0, 2, true]]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
