// The Gantt's plan features on test/gantt-plan-fixture with real pointer, touch, and keys: collapsed rows as data.
// Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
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
