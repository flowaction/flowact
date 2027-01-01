// The overview strip (chart-overview.html): its picture is the whole plot, its window moves and resizes by drag, touch,
// keys, and single presses, zoom from elsewhere moves it, it mirrors right to left, and an output has it.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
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

const open = async (query = '', context = browser) => {
  const page = await context.newPage();
  await page.setViewportSize({ width: 900, height: 1000 });
  page.wrong = [];
  page.on('pageerror', (error) => page.wrong.push(error.message));
  await page.goto(`${base}/chart-overview.html${query}`);
  await page.waitForFunction(() => window.plots);
  return page;
};
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not within ${by} of ${b}`);
const window_ = (page, id) => page.locator(`#${id} .fs-chart-zoom-window`);
const value = (page, id) => window_(page, id).getAttribute('aria-valuetext');
const said = async (page, id) => (await page.locator(`#${id} .fs-chart-live`).textContent()).replaceAll('\u200B', '');
const log = (page) => page.evaluate(() => window.log.splice(0));

test('the picture is the whole plot under the area, both ways round', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const page = await open(query);
    const at = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect().toJSON();
      const { area } = window.plots.orders.layout();
      const svg = box('#orders .fs-chart-svg');
      // Without its stroke, which Firefox counts in the client rectangle.
      const line = document.querySelector('#orders .fs-plot-overview-picture path').getBBox();
      return { area, svg, track: box('#orders .fs-chart-zoom'), line: { width: line.width, height: line.height }, bars: document.querySelectorAll('#teams .fs-plot-overview-picture rect').length, drawn: document.querySelectorAll('#teams .fs-chart-svg rect').length };
    });
    const left = query ? at.svg.right - at.area.x - at.area.width : at.svg.left + at.area.x;
    near(at.track.left, left, 1, `${query}: the strip stands under the area`);
    near(at.track.width, at.area.width, 1, 'and is as wide');
    near(at.line.width, at.track.width, 4, 'the whole year is in it');
    assert.ok(at.line.height > 20, 'and fills its height');
    assert.equal(at.bars, 24, 'a bar for each team');
    // The pointer finds the same day on the strip and, zoomed out, on the plot: bar 7 is under the window's start.
    const [bar, thumb] = await page.evaluate(() => [document.querySelectorAll('#teams .fs-plot-overview-picture rect')[6], document.querySelector('#teams .fs-chart-zoom-window')].map((e) => e.getBoundingClientRect().toJSON()));
    near(query ? thumb.right - bar.right : bar.left - thumb.left, 4, 5, `${query}: the window begins at Team 7`);
    await axe(page, `chart-overview${query}`);
    assert.deepEqual(page.wrong, []);
    await page.close();
  }
});

test('the window moves and resizes by keys, drag, and single presses', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const page = await open(query);
    const flip = query ? -1 : 1;
    const teams = window_(page, 'teams');
    assert.equal(await teams.getAttribute('role'), 'slider');
    assert.equal(await teams.getAttribute('aria-label'), 'Shown range of Team');
    assert.equal(await value(page, 'teams'), 'Team 7 to Team 14');
    await teams.focus();
    await page.keyboard.press(query ? 'ArrowLeft' : 'ArrowRight');
    assert.equal(await value(page, 'teams'), 'Team 8 to Team 15');
    await page.keyboard.press('Home');
    assert.equal(await value(page, 'teams'), 'Team 1 to Team 8');
    await page.keyboard.press('+');
    assert.equal(await value(page, 'teams'), 'Team 3 to Team 6');
    assert.equal(await said(page, 'teams'), 'Team 3 to Team 6');
    await page.keyboard.press('0');
    assert.equal(await value(page, 'teams'), 'Team 1 to Team 24');
    assert.equal((await log(page)).length, 4);

    const buttons = page.locator('#teams .fs-plot-overview-buttons');
    assert.equal(await buttons.getAttribute('aria-label'), 'Shown range of Team');
    const [out, into] = [buttons.getByRole('button', { name: 'Zoom out' }), buttons.getByRole('button', { name: 'Zoom in' })];
    for (const b of [out, into]) {
      const box = await b.boundingBox();
      assert.ok(box.width >= 24 && box.height >= 24);
    }
    assert.equal(await out.getAttribute('aria-disabled'), 'true');
    await out.click({ force: true });
    assert.deepEqual(await log(page), []);
    await into.click();
    assert.equal(await value(page, 'teams'), 'Team 7 to Team 18');
    assert.equal(await said(page, 'teams'), 'Team 7 to Team 18');
    assert.equal(await out.getAttribute('aria-disabled'), 'false');
    for (let i = 0; i < 5; i++) await into.click({ force: true });
    assert.equal(await into.getAttribute('aria-disabled'), 'true', 'one team is the least');
    await page.evaluate(() => window.plots.teams.setZoom([{ axis: 'x', from: 6, to: 14 }]));
    await log(page);

    // A press beside the window centers it there.
    const track = await page.locator('#teams .fs-chart-zoom').boundingBox();
    const px = (team) => (query ? track.x + track.width - (track.width * team) / 24 : track.x + (track.width * team) / 24);
    await page.mouse.click(px(20), track.y + 10);
    assert.equal(await value(page, 'teams'), 'Team 17 to Team 24');
    assert.equal((await log(page)).length, 1);
    // A drag of the window, which ends over the strip, moves it once.
    const thumb = await teams.boundingBox();
    await page.mouse.move(thumb.x + thumb.width / 2, track.y + 20);
    await page.mouse.down();
    await page.mouse.move(thumb.x + thumb.width / 2 - (flip * track.width) / 4, track.y + 20, { steps: 4 });
    await page.mouse.up();
    assert.equal(await value(page, 'teams'), 'Team 11 to Team 18');
    // A grip moves its edge, and letting go over the strip is no press on it.
    const grip = await page.locator('#teams .fs-chart-zoom-grip').last().boundingBox();
    await page.mouse.move(grip.x + grip.width / 2, track.y + 20);
    await page.mouse.down();
    await page.mouse.move(px(22), track.y + 20, { steps: 4 });
    await page.mouse.up();
    assert.equal(await value(page, 'teams'), 'Team 11 to Team 22');
    assert.deepEqual(page.wrong, []);
    await page.close();
  }
});

test('zoom from elsewhere moves the window, and the window moves the others', { skip }, async () => {
  const page = await open();
  const picture = () => page.evaluate(() => (window.was ??= document.querySelector('#orders .fs-plot-overview-picture path')) === document.querySelector('#orders .fs-plot-overview-picture path'));
  await picture();
  const before = await value(page, 'orders');
  await page.locator('#returns .fs-chart-svg').focus();
  await page.keyboard.press('+');
  const after = await value(page, 'orders');
  assert.notEqual(after, before);
  await page.keyboard.press('0');
  assert.equal((await window_(page, 'orders').evaluate((e) => e.style.width)), '100%');
  await page.locator('#orders .fs-plot-overview-buttons').getByRole('button', { name: 'Zoom in' }).click();
  const shared = (await log(page)).at(-1);
  assert.equal(shared[0], 'orders');
  assert.equal(await page.locator('#returns .fs-chart-svg').evaluate((e) => [...e.querySelectorAll('text')].some((t) => t.textContent === 'Jan')), false, 'the follower shows the middle half');
  assert.ok(await picture(), 'a zoom draws the picture no second time');
  await page.evaluate(() => window.plots.orders.setDataset([{ on: '2026-01-01', orders: 1, returns: 1 }, { on: '2026-01-09', orders: 3, returns: 1 }]));
  assert.equal(await picture(), false, 'new rows do');
  // The same kind of slider in a new list keeps the window the reader is on; a plain one replaces it.
  await window_(page, 'teams').focus();
  await page.setViewportSize({ width: 600, height: 1000 });
  assert.ok(await window_(page, 'teams').evaluate((e) => e === document.activeElement));
  await page.evaluate(() => window.plots.teams.setAxes({ x: [{ field: 'team', zoom: true }] }));
  assert.equal(await page.locator('#teams .fs-plot-overview').count(), 0);
  assert.equal(await page.locator('#teams .fs-chart-zoom').count(), 1);
  assert.deepEqual(page.wrong, []);
  await page.close();
});

test('a finger drags the window and its edges', { skip: skip || (browserName() !== 'chromium' && 'touch events are sent through the Chrome protocol') }, async () => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 900, height: 1000 } });
  const page = await open('', context);
  const cdp = await context.newCDPSession(page);
  const drag = async (locator, dx) => {
    const box = await locator.boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const part of [0.5, 1]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * part, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const step = (await page.locator('#teams .fs-chart-zoom').boundingBox()).width / 24;
  await drag(window_(page, 'teams'), 3 * step);
  assert.equal(await value(page, 'teams'), 'Team 10 to Team 17');
  await drag(page.locator('#teams .fs-chart-zoom-grip').first(), -2 * step);
  assert.equal(await value(page, 'teams'), 'Team 8 to Team 17');
  await context.close();
});

test('an output has the strip under the plot', { skip }, async () => {
  const font = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), 560])), name: 'OverviewTest' })];
  for (const query of ['', '?dir=rtl']) {
    const page = await open(query);
    const out = await page.evaluate((bytes) => {
      const svg = window.picture('teams', new Uint8Array(bytes));
      const host = document.body.appendChild(document.createElement('div'));
      host.innerHTML = svg;
      const rects = [...host.querySelectorAll('rect')].map((r) => r.getBBox());
      const plot = document.querySelector('#teams .fs-chart-svg').clientHeight;
      return { tall: rects.filter((r) => Math.abs(r.height - 40) < 0.5).length, under: rects.filter((r) => r.y > plot + 8 && r.y + r.height < plot + 90 && r.width > 10 && r.width < 40).length };
    }, font);
    assert.ok(out.tall >= 2, `${query}: the window's fill and edge`);
    assert.equal(out.under, 24, `${query}: a bar for each team`);
    assert.deepEqual(page.wrong, []);
    await page.close();
  }
});
