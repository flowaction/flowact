// dashboard.html: a Plot, a Grid and a Gantt in the cards of a TileLayout draw themselves anew at the size of their card,
// keep their scroll when a card moves, and the page opens as it was left.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { axe, settle } from './ui-basics-page.mjs';

const skip = browserSkip();
let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}/dashboard.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(t, viewport = { width: 1280, height: 950 }) {
  const context = await browser.newContext({ viewport, locale: 'en-US', timezoneId: 'UTC' });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await page.locator('#plan .fs-gantt-bar').first().waitFor();
  await settle(page);
  return { page, errors };
}
/** What each view drew, next to the box its card gives it. */
const drawn = (page) =>
  page.evaluate(() => {
    const box = (sel) => {
      const { left, top, right, bottom, width, height } = document.querySelector(sel).getBoundingClientRect();
      return { left, top, right, bottom, width: Math.round(width), height: Math.round(height) };
    };
    const last = (sel, side) => Math.max(...[...document.querySelectorAll(sel)].map((el) => el.getBoundingClientRect()[side]));
    const [work, tasks, plan] = ['#work', '#tasks', '#plan'].map(box);
    const svg = box('#work svg[role], #work figure svg');
    return {
      work, tasks, plan, svg,
      bars: last('#work svg rect', 'right'),
      grid: box('#tasks .fs-grid'),
      rows: last('#tasks [role=row]:not(.fs-grid-foot)', 'bottom'),
      gantt: box('#plan .fs-gantt'),
      lanes: last('#plan [role=row]', 'bottom'),
      pane: box('#plan .fs-gantt-right'),
    };
  });
/** Each view fills its card, and has drawn to the end of it. */
async function fits(page, when) {
  await page.waitForTimeout(400);
  const d = await drawn(page);
  const near = (a, b, what, slack = 2) => assert.ok(Math.abs(a - b) <= slack, `${when}: ${what}, ${a} and ${b}`);
  near(d.svg.width, d.work.width, 'the plot is as wide as its card');
  assert.ok(d.svg.height > d.work.height - 100 && d.svg.bottom <= d.work.bottom, `${when}: the plot is as tall as its card, ${d.svg.height} of ${d.work.height}`);
  assert.ok(d.bars <= d.svg.right + 1, `${when}: the marks stay in the plot`);
  near(d.grid.width, d.tasks.width, 'the grid is as wide as its card');
  near(d.grid.height, d.tasks.height, 'the grid is as tall as its card');
  near(d.gantt.width, d.plan.width, 'the Gantt is as wide as its card');
  near(d.gantt.height, d.plan.height, 'the Gantt is as tall as its card');
  near(d.pane.right, d.plan.right, 'its bars go to the edge of the card');
  return d;
}
const handle = (page, name) => page.getByRole('button', { name: `Move ${name}` });

test('each view fits its card, also after a resize by menu, by key and by pointer', { skip }, async (t) => {
  const { page, errors } = await open(t);
  const first = await fits(page, 'at first');

  await page.locator('[data-tile=work] .fs-tile-menu').click();
  for (let i = 0; i < 2; i++) await page.getByRole('menuitem', { name: 'Make narrower' }).click();
  await page.getByRole('menuitem', { name: 'Make taller' }).click();
  await page.keyboard.press('Escape');
  const menu = await fits(page, 'after the menu');
  assert.ok(menu.svg.width < first.svg.width - 150 && menu.svg.height > first.svg.height + 80, 'the plot is narrower and taller');

  await handle(page, 'Plan').focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowLeft');
  for (let i = 0; i < 2; i++) await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Enter');
  const keys = await fits(page, 'after the keys');
  assert.ok(keys.pane.width < menu.pane.width - 300, 'the timeline is narrower');
  assert.ok(keys.lanes > keys.plan.bottom - 40, 'rows are drawn to the bottom of the taller card');

  const corner = await page.locator('[data-tile=tasks] .fs-tile-size').boundingBox();
  await page.mouse.move(corner.x + 12, corner.y + 12);
  await page.mouse.down();
  await page.mouse.move(corner.x - 100, corner.y + 110, { steps: 5 });
  await page.mouse.move(corner.x - 100, corner.y + 210, { steps: 5 });
  await page.mouse.up();
  const pointer = await fits(page, 'after the pointer');
  assert.ok(pointer.grid.width < keys.grid.width - 80 && pointer.grid.height > keys.grid.height + 150, 'the grid is narrower and taller');
  assert.ok(keys.rows > keys.grid.bottom && pointer.rows < pointer.grid.bottom, 'so the last row came into sight');
  assert.equal(await page.locator('#tasks [role=row]:not(.fs-grid-foot)').count(), 14, 'and every row is drawn: the head and 13 tasks');
  assert.deepEqual(errors, []);
});

test('a moved card keeps its scroll, and the page opens with the layout it was left with', { skip }, async (t) => {
  const { page, errors } = await open(t);
  const scroller = () => page.evaluate(() => Math.max(...[...document.querySelectorAll('#tasks *')].map((el) => el.scrollTop)));
  await page.evaluate(() => [...document.querySelectorAll('#tasks *')].find((el) => el.scrollHeight > el.clientHeight + 40 && getComputedStyle(el).overflowY !== 'visible').scrollTo(0, 64));
  await settle(page);
  assert.equal(await scroller(), 64);
  await handle(page, 'Tasks').focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const order = () => page.locator('[data-tile]').evaluateAll((all) => all.map((el) => el.dataset.tile));
  assert.deepEqual(await order(), ['work', 'plan', 'tasks'], 'the grid went below the Gantt');
  assert.equal(await scroller(), 64, 'the grid stays where it was scrolled to');
  const left = await page.evaluate(() => localStorage.getItem('demo-dashboard'));

  await page.reload();
  await page.locator('#plan .fs-gantt-bar').first().waitFor();
  assert.deepEqual(await order(), ['work', 'plan', 'tasks']);
  assert.equal(await page.evaluate(() => localStorage.getItem('demo-dashboard')), left);
  await fits(page, 'after a reload');
  await page.getByRole('button', { name: 'Reset the layout' }).click();
  await settle(page);
  assert.deepEqual(await order(), ['work', 'tasks', 'plan']);
  await page.getByRole('button', { name: 'Done' }).click();
  assert.equal(await page.locator('.fs-tile-handle').count(), 0, 'nothing moves once it is done');
  assert.deepEqual(errors, []);
});

test('a narrow page has one column whose views fit, and no accessibility violation', { skip }, async (t) => {
  const { page, errors } = await open(t, { width: 420, height: 950 });
  await fits(page, 'narrow');
  await axe(page, 'dashboard, narrow');
  await page.setViewportSize({ width: 1280, height: 950 });
  await fits(page, 'wide again');
  await axe(page, 'dashboard');
  assert.deepEqual(errors, []);
});
