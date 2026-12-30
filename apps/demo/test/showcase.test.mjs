// showcase.html and showcase-views.html, the screens the root README shows. Each page must open without an error, a
// request to another host, a serious or critical axe finding, or a sideways scroll, on a wide window and at phone width,
// and hold no Korean text in a Korean browser. Stretching one bar must move the bars that wait for it and nothing in
// another project, reach the workload and the chart, and come back with one undo.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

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

async function open(path = 'showcase.html', viewport = { width: 1280, height: 1000 }) {
  const tab = await browser.newPage({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' });
  const bad = [];
  tab.on('pageerror', (e) => bad.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  tab.on('request', (r) => r.url().startsWith(base) || r.url().startsWith('data:') || bad.push(`request ${r.url()}`));
  await tab.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }));
  await tab.goto(`${base}/${path}`, { waitUntil: 'networkidle' });
  return { tab, bad };
}

const PHONE = { width: 390, height: 844 };
for (const [name, path, viewport] of [
  ['light', 'showcase.html'],
  ['dark', 'showcase.html?theme=default&mode=dark'],
  ['phone', 'showcase.html', PHONE],
  ['views', 'showcase-views.html'],
  ['views, phone', 'showcase-views.html', PHONE],
]) {
  test(`opens clean: ${name}`, { skip }, async () => {
    const { tab, bad } = await open(path, viewport);
    assert.deepEqual(bad, []);
    assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'no sideways scroll');
    assert.doesNotMatch(await tab.locator('body').innerText(), /[ㄱ-ㆎ가-힣]/, 'no Korean text');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const found = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`));
    assert.deepEqual(found, []);
    await tab.close();
  });
}

test('a stretched bar moves what waits for it, in all three views', { skip }, async () => {
  const { tab, bad } = await open();
  const read = () => tab.evaluate(() => ({
    dates: Object.fromEntries(['p3', 'p4', 'p5', 'p6', 'portal', 't3', 'training'].map((id) => [id, new Date(window.store.get(id).end * 60_000).toISOString().slice(0, 10)])),
    review: document.querySelector('#load .fs-tl-item[data-key="p4"]').getBoundingClientRect().x,
    chart: document.querySelector('#chart').textContent,
  }));
  const before = await read();
  const bar = await tab.locator('.fs-gantt-bar[data-id="p3"]').boundingBox();
  const [x, y] = [bar.x + bar.width - 3, bar.y + bar.height / 2];
  await tab.mouse.move(x, y);
  await tab.mouse.down();
  await tab.mouse.move(x + 7 * 14.5, y, { steps: 8 });
  await tab.mouse.up();
  await tab.waitForFunction((end) => new Date(window.store.get('p6').end * 60_000).toISOString().slice(0, 10) !== end, before.dates.p6);
  const moved = await read();
  for (const id of ['p3', 'p4', 'p5', 'p6', 'portal']) assert.ok(moved.dates[id] > before.dates[id], `${id} ends later`);
  for (const id of ['t3', 'training']) assert.equal(moved.dates[id], before.dates[id], `${id} stays`);
  assert.ok(moved.review > before.review, 'the workload follows');
  assert.notEqual(moved.chart, before.chart, 'the chart follows');
  await tab.locator('#undo').click();
  assert.deepEqual(await read(), before);
  assert.deepEqual(bad, []);
  await tab.close();
});

test('the header changes zoom, preset and mode', { skip }, async () => {
  const { tab, bad } = await open();
  const background = () => tab.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await tab.getByRole('button', { name: 'Month', exact: true }).first().click();
  assert.equal(await tab.evaluate(() => window.gantt.getZoom()), 'month');
  const first = await background();
  await tab.getByRole('button', { name: 'Dark' }).click();
  const dark = await background();
  assert.notEqual(dark, first);
  await tab.getByLabel('Preset').selectOption('plum');
  assert.notEqual(await background(), dark);
  assert.deepEqual(bad, []);
  await tab.close();
});
