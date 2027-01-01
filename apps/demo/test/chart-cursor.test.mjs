// One cursor over several plots (chart-cursor.html): the line and the tooltip stand at the same month or day in every
// linked plot, by pointer, by keys and by touch, both ways round; Escape and leaving put them away; and a plot that is
// unlinked or destroyed follows nothing and leaves no listener on the document.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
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

const open = async (query = '', options = {}) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 1500 }, ...options });
  await page.goto(`${base}/chart-cursor.html${query}`);
  await page.waitForFunction(() => window.plots);
  return page;
};
/** Each plot's cursor line, in page px along its axis, and its tooltip's title and value. */
const shown = (page) =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('section')].map((s) => {
        const line = s.querySelector('.fs-plot-link')?.getBoundingClientRect();
        const tip = s.querySelector('.fs-chart-tooltip:not([hidden])');
        return [s.id, [line ? Math.round(s.id === 'hours' ? line.y : line.x) : null, tip ? `${tip.querySelector('.fs-chart-tooltip-title').textContent} ${tip.querySelector('.fs-chart-tooltip-value').textContent}` : null]];
      }),
    ),
  );
const tips = async (page) => Object.fromEntries(Object.entries(await shown(page)).map(([id, [line, tip]]) => [id, [line !== null, tip]]));
const NONE = { sold: [false, null], price: [false, null], hours: [false, null], day: [false, null], third: [false, null] };
/** A bar of a plot, by its place among the marks that name a point. */
const barBox = (page, id, n) => page.evaluate(([id, n]) => {
  const plot = window.plots[id].layout();
  const r = document.querySelector(`#${id} .fs-chart-svg`).getBoundingClientRect();
  const months = ['January', 'February', 'March', 'April'];
  const x = plot.x()(months[n]);
  return { x: r.x + (plot.rtl ? r.width - x : x), y: r.y + plot.area.y + plot.area.height / 2 };
}, [id, n]);

test('by pointer the other plots show the same month, and nothing once it leaves', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const page = await open(query);
    const at = await barBox(page, 'sold', 1);
    await page.mouse.move(at.x, at.y);
    const now = await shown(page);
    assert.deepEqual([now.sold[1], now.price[1], now.hours[1], now.day], ['February 62', 'February 10', null, [null, null]]);
    for (const id of ['sold', 'price']) {
      const { x } = await barBox(page, id, 1);
      assert.ok(Math.abs(now[id][0] - x) <= 1.5, `${id}${query}: the line at ${now[id][0]}, February at ${x}`);
    }
    assert.notEqual(now.hours[0], null, 'a plot with the months on y has its line across');
    await page.mouse.move(1, 1);
    assert.deepEqual(await tips(page), NONE);
    await page.close();
  }
});

test('by keys the other plots follow, only the plot with the focus speaks, and Escape and blur put it away', { skip }, async () => {
  const page = await open();
  await page.focus('#price svg.fs-chart-svg');
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowLeft');
  assert.deepEqual(await tips(page), { ...NONE, sold: [true, 'March 35'], price: [true, 'March 15'], hours: [true, null] });
  assert.equal((await page.locator('#price .fs-chart-live').textContent()).replaceAll('\u200B', ''), 'March, Price: 15');
  assert.equal((await page.locator('#sold .fs-chart-live').textContent()).replaceAll('\u200B', ''), '');
  await page.keyboard.press('Escape');
  assert.deepEqual(await tips(page), NONE);
  await page.keyboard.press('ArrowLeft');
  assert.equal((await tips(page)).sold[1], 'February 62');
  await page.evaluate(() => document.activeElement.blur());
  assert.deepEqual(await tips(page), NONE);
  await axe(page, 'chart-cursor');
  await page.close();
});

test('on a time axis the line stands at one day in both, and each tooltip names its nearest row', { skip }, async () => {
  const page = await open();
  await page.focus('#day svg.fs-chart-svg');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  const now = await shown(page);
  assert.match(now.day[1], /^May 6, 2026/);
  assert.match(now.third[1], /^May 7, 2026/);
  const dayOf = (id) => page.evaluate((id) => {
    const r = document.querySelector(`#${id} .fs-chart-svg`).getBoundingClientRect();
    return r.x + window.plots[id].layout().x()(Date.UTC(2026, 4, 6));
  }, id);
  for (const id of ['day', 'third']) assert.ok(Math.abs(now[id][0] - (await dayOf(id))) <= 1.5, id);
  await page.close();
});

test('a tap shows the month in every plot', { skip }, async () => {
  const page = await open('', { hasTouch: true });
  const at = await barBox(page, 'sold', 3);
  await page.touchscreen.tap(at.x, at.y);
  assert.deepEqual(await tips(page), { ...NONE, sold: [true, 'April 58'], price: [true, 'April 11'], hours: [true, null] });
  await page.close();
});

test('an unlinked plot follows nothing, and destroyed plots leave no listener on the document', { skip }, async () => {
  const page = await open();
  const at = await barBox(page, 'sold', 1);
  await page.mouse.move(at.x, at.y);
  await page.evaluate(() => window.plots.price.update({ cursor: undefined }));
  assert.deepEqual((await tips(page)).price, [false, null], 'unlinking puts away what the cursor showed');
  await page.mouse.move(at.x + 1, at.y);
  await page.mouse.move((await barBox(page, 'sold', 2)).x, at.y);
  assert.deepEqual([(await tips(page)).price, (await tips(page)).sold[1]], [[false, null], 'March 35']);
  await page.evaluate(() => window.plots.price.update({ cursor: window.cursor }));
  assert.equal((await tips(page)).price[1], 'March 15', 'linked again it shows where the reader is');
  // The plot under the pointer goes: the others let go of its place.
  await page.evaluate(() => window.plots.sold.destroy());
  assert.deepEqual((await tips(page)).price, [false, null]);
  if (browserName() === 'chromium') {
    const session = await page.context().newCDPSession(page);
    const count = async () => {
      const { result } = await session.send('Runtime.evaluate', { expression: 'document' });
      return (await session.send('DOMDebugger.getEventListeners', { objectId: result.objectId })).listeners.filter((l) => l.type === 'keydown').length;
    };
    const linked = await count();
    await page.evaluate(() => window.plots.price.update({ cursor: undefined }));
    assert.equal(await count(), linked - 1, 'unlinking takes its listener away');
    await page.evaluate(() => Object.values(window.plots).forEach((p) => p.destroy()));
    // Three tooltips and four cursors were left listening.
    assert.equal(await count(), linked - 7, 'so does destroying the plots');
  }
  await page.close();
});
