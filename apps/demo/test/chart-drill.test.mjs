// Drill down (chart-drill.html): a press or Enter opens the level under a mark, Backspace and the path go back with the
// keyboard where it went in, a level that loads can fail, be retried, and be left, and the path is saved and restored.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { axe } from './ui-basics-page.mjs';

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

const open = async (query = '') => {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 }, reducedMotion: 'reduce' });
  page.wrong = [];
  page.on('pageerror', (error) => page.wrong.push(error.message));
  await page.goto(`${base}/chart-drill.html${query}`);
  await page.waitForFunction(() => window.plots);
  return page;
};
const said = async (page, id) => (await page.locator(`#${id} .fs-chart-live`).textContent()).replaceAll('\u200B', '');
const path = (page, id) => page.locator(`#${id} .fs-plot-path li`).allTextContents();
const label = (page, id) => page.locator(`#${id} .fs-chart-svg, #${id} svg[tabindex]`).first().getAttribute('aria-label');
const svg = (page, id) => page.locator(`#${id} svg[tabindex]`);
const rows = async (page, id) => {
  const details = page.locator(`#${id} details`);
  if (!(await details.evaluate((d) => d.open))) await details.locator('summary').click();
  return [await details.locator('caption').first().textContent(), ...(await details.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.cells].map((c) => c.textContent).join(' '))))];
};
const log = (page) => page.evaluate(() => window.log.splice(0));
const step = (...names) => names.map((name) => ({ id: name, label: name }));

test('keys go down and back, both ways round', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const page = await open(query);
    const on = query ? 'ArrowLeft' : 'ArrowRight';
    await svg(page, 'local').focus();
    await page.keyboard.press(on);
    await page.keyboard.press(on);
    assert.equal(await said(page, 'local'), 'South, Orders: 63. Enter opens it');
    await page.keyboard.press('Enter');
    assert.equal(await said(page, 'local'), 'South, level 2');
    assert.deepEqual(await path(page, 'local'), ['Orders by place', 'South']);
    assert.match(await label(page, 'local'), /^Orders by place, South/);
    assert.equal(await page.locator('#local .fs-chart-cursor').count(), 0, 'no point yet on the new level');
    await page.keyboard.press(on);
    assert.equal(await said(page, 'local'), 'Rome, Orders: 49. Enter opens it');
    await page.keyboard.press('Enter');
    await page.keyboard.press(on);
    assert.equal(await said(page, 'local'), 'Chairs, Orders: 31', 'nothing under it');
    await page.keyboard.press('Enter');
    assert.deepEqual(await log(page), [['local', step('South')], ['local', step('South', 'Rome')], ['press', 'Chairs']]);
    assert.deepEqual(await rows(page, 'local'), ['Orders by place, South, Rome', 'Chairs 31', 'Desks 18']);
    await svg(page, 'local').focus();
    await page.keyboard.press('Backspace');
    assert.equal(await said(page, 'local'), 'South, level 2');
    assert.equal(await page.locator('#local .fs-chart-cursor').count(), 1, 'on the bar that was opened');
    await page.keyboard.press(on);
    assert.equal(await said(page, 'local'), 'Naples, Orders: 14. Enter opens it', 'one on from Rome');
    await page.keyboard.press('Backspace');
    assert.equal(await said(page, 'local'), 'Orders by place, level 1');
    assert.equal(await page.locator('#local .fs-plot-path').isVisible(), false);
    assert.deepEqual(await log(page), [['local', step('South')], ['local', []]]);
    await page.keyboard.press('Backspace');
    assert.deepEqual(await log(page), [], 'nothing above the first level');
    assert.deepEqual(page.wrong, []);
    await page.close();
  }
});

test('a press opens a level, and the path goes back from any depth with the focus on the plot', { skip }, async () => {
  const page = await open();
  const press = async (n) => {
    const box = await page.locator('#local svg[tabindex] rect:not(.fs-chart-cursor)').nth(n).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [box.x + box.width / 2, box.y + box.height / 2]), 'pointer');
    await page.mouse.down();
    await page.mouse.up();
  };
  await press(0);
  await press(0);
  assert.deepEqual(await path(page, 'local'), ['Orders by place', 'North', 'Oslo']);
  const buttons = page.locator('#local .fs-plot-path button');
  for (const box of await buttons.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) assert.ok(box.height >= 24 && box.width >= 24);
  await axe(page, 'chart-drill, local');
  await buttons.first().focus();
  await page.keyboard.press('Enter');
  assert.equal(await said(page, 'local'), 'Orders by place, level 1');
  assert.ok(await svg(page, 'local').evaluate((e) => e === document.activeElement), 'the focus is on the plot');
  assert.deepEqual(await log(page), [['local', step('North')], ['local', step('North', 'Oslo')], ['local', []]]);
  assert.deepEqual(page.wrong, []);
  await page.close();
});

test('the path is restored, set, and kept over new rows, and a zoom ends with its level', { skip }, async () => {
  const page = await open(`?path=${encodeURIComponent(JSON.stringify(step('South', 'Rome')))}`);
  assert.deepEqual(await path(page, 'local'), ['Orders by place', 'South', 'Rome']);
  assert.equal(await said(page, 'local'), '', 'nobody moved');
  assert.deepEqual(await rows(page, 'local'), ['Orders by place, South, Rome', 'Chairs 31', 'Desks 18']);
  await page.evaluate(() => window.plots.local.setDrill([{ id: 'South', label: 'South' }]));
  assert.deepEqual((await rows(page, 'local')).slice(1), ['Rome 49', 'Naples 14']);
  // The same path again is no move: an app that keeps the path in its own state gives it back on every change.
  await page.evaluate(() => window.plots.local.update({ drilled: [{ id: 'South', label: 'South' }], dataset: [{ name: 'South', orders: 5, under: [{ name: 'Rome', orders: 5 }] }] }));
  assert.deepEqual((await rows(page, 'local')).slice(1), ['Rome 5'], 'the level follows the rows it is made from');
  assert.deepEqual(await log(page), [], 'the app knows what it set');
  await page.evaluate(() => window.plots.local.setDrill([]));
  assert.deepEqual((await rows(page, 'local')).slice(1), ['South 5']);
  await page.evaluate(() => window.plots.local.update({ dataset: ['a', 'b', 'c', 'd'].map((name) => ({ name, orders: 1, under: [{ name: `${name}1`, orders: 1 }] })) }));
  await svg(page, 'local').focus();
  await page.keyboard.press('+');
  await page.keyboard.press('ArrowRight');
  await log(page);
  await page.keyboard.press('Enter');
  const [zoom, drilled] = await log(page);
  assert.deepEqual(zoom, ['zoom', []]);
  assert.equal(drilled[0], 'local');
  assert.deepEqual(page.wrong, []);
  await page.close();
});

test('a level that loads can fail, be retried, and be left before it comes', { skip }, async () => {
  const page = await open('?held');
  const give = (n, name) => page.evaluate(([at, text]) => window.loads[at].give({ dataset: [{ name: text, orders: 3 }], rotation: [], x: [{ field: 'name' }], series: [window.bar({ value: 'orders', label: 'Orders' })] }), [n, name]);
  const fail = (n) => page.evaluate((at) => window.loads[at].fail(new Error('No connection.')), n);
  await svg(page, 'loaded').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.match(await said(page, 'loaded'), /^Orders by product, Chairs.*oading/);
  await fail(0);
  const panel = page.locator('#loaded .fs-plot-failed');
  await panel.waitFor();
  assert.equal(await said(page, 'loaded'), 'Chairs did not load: No connection.');
  assert.equal(await page.locator('#loaded details tbody tr').count(), 0, 'no rows of another level');
  await axe(page, 'chart-drill, loaded');
  await panel.getByRole('button', { name: 'Retry' }).focus();
  await page.keyboard.press('Enter');
  assert.ok(await svg(page, 'loaded').evaluate((e) => e === document.activeElement), 'the button left, so the focus is on the plot');
  assert.deepEqual(await page.evaluate(() => window.loads[1].path), step('Chairs'));
  await give(1, 'May');
  await page.waitForFunction(() => document.querySelector('#loaded .fs-chart-live').textContent.includes('level 2'));
  assert.equal(await panel.count(), 0);
  assert.deepEqual(await rows(page, 'loaded'), ['Orders by product, Chairs', 'May 3']);
  await svg(page, 'loaded').focus();
  await page.keyboard.press('Backspace');
  assert.equal((await rows(page, 'loaded')).length, 4);
  // Left while it loads: what comes late draws nothing.
  await svg(page, 'loaded').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Backspace');
  assert.ok(await page.evaluate(() => window.loads[2].signal.aborted));
  await give(2, 'late');
  await page.waitForTimeout(50);
  assert.equal((await rows(page, 'loaded')).length, 4);
  // A failure is left by the keyboard too.
  await svg(page, 'loaded').focus();
  await page.keyboard.press('Enter');
  await fail(3);
  await panel.waitFor();
  await page.keyboard.press('Backspace');
  assert.equal(await panel.count(), 0);
  await svg(page, 'loaded').focus();
  await page.keyboard.press('Enter');
  await page.evaluate(() => window.plots.loaded.destroy());
  assert.ok(await page.evaluate(() => window.loads[4].signal.aborted), 'destroy aborts');
  await give(4, 'late');
  await page.waitForTimeout(50);
  assert.deepEqual(page.wrong, []);
  await page.close();
});
