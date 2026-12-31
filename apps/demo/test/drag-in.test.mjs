// Dragging in from outside (`?dragin`, drag-in-demo.ts): a job of the page's own list lands where it is dropped on the
// Scheduler and the Timeline view, by mouse and by a finger that holds it first, as one undo step. `dropIn` returning
// null, `canDrop` and `readOnly` refuse it, and a click opens the editor on it for a person who does not drag.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { LONG_PRESS_MS } from '@flowact/dom';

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
async function open(page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => document.querySelector('#jobs') && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  return tab;
}
const DAY = 86_400_000;
const job = (tab, id) => tab.evaluate((i) => window.store.get(i) ?? null, id);
const box = (tab, selector) => tab.$eval(selector, (e) => e.getBoundingClientRect().toJSON());
const ghost = (tab) => tab.$$eval('.fs-sched-ghost, .fs-tl-ghost', (list) => list.map((g) => [g.textContent, g.hasAttribute('data-refused')]));

async function drag(tab, id, to, up = true) {
  const b = await box(tab, `#${id}`);
  await tab.mouse.move(b.x + 5, b.y + 5);
  await tab.mouse.down();
  await tab.mouse.move(b.x + 15, b.y - 5);
  await tab.mouse.move(to.x, to.y, { steps: 4 });
  if (up) await tab.mouse.up();
  await frames(tab);
}
/** A point `down` of the way through the third day of the week view. */
const inWeek = async (tab, down) => {
  const c = await tab.$$eval('.fs-sched-col', (l) => l[2].getBoundingClientRect().toJSON());
  return { x: c.x + c.width / 2, y: c.y + c.height * down };
};

test('Scheduler: a mouse drop writes the record at the pointer in one undo step', { skip }, async () => {
  const tab = await open('scheduler.html?events=0&view=week&hours=8-18&dragin');
  const from = await tab.evaluate(() => window.scheduler.range.from);
  const at = await inWeek(tab, 0.201);
  await drag(tab, 'job1', at, false);
  assert.deepEqual((await ghost(tab)).map((g) => g[1]), [false], 'one box where it lands');
  await tab.mouse.up();
  await frames(tab);
  const made = await job(tab, 'job1');
  assert.deepEqual([made.start, made.end], [from + 2 * DAY + 10 * 3_600_000, from + 2 * DAY + 11.5 * 3_600_000], '10:00 for its own 90 minutes');
  assert.deepEqual(await tab.evaluate(() => window.dropped), ['job1'], 'the page heard it once');
  assert.deepEqual(await ghost(tab), []);
  await tab.evaluate(() => window.store.undo());
  assert.equal(await job(tab, 'job1'), null, 'one undo takes it back');

  await drag(tab, 'no', at, false);
  assert.deepEqual(await ghost(tab), [['Closed job cannot go here', true]], 'the app returned null');
  await tab.mouse.up();
  assert.equal(await job(tab, 'no'), null);
  await drag(tab, 'job2', at, false);
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  assert.equal(await job(tab, 'job2'), null, 'Escape gives up');
  assert.deepEqual(await tab.evaluate(() => [document.querySelector('dialog[open]'), window.dropped.length]), [null, 1], 'the end of a drag is not a click');

  await tab.click('#job2');
  await tab.waitForSelector('.fs-sched-editor[open]');
  assert.equal(await job(tab, 'job2'), null, 'nothing before Save');
  await tab.click('.fs-sched-editor button:has-text("Save")');
  await frames(tab);
  assert.ok((await job(tab, 'job2')).start > 0, 'a click and Save add it with no drag');
  assert.deepEqual(await tab.evaluate(() => window.dropped), ['job1', 'job2']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Scheduler: the resource row under the pointer takes it; canDrop and readOnly refuse', { skip }, async () => {
  const tab = await open('scheduler.html?events=0&resources=5&view=resource-week&dragin');
  const row = await box(tab, '.fs-sched-lane[data-row="2"]');
  await drag(tab, 'job2', { x: row.x + 200, y: row.y + 5 });
  const made = await job(tab, 'job2');
  assert.equal(made.assignees.length, 1, 'assigned to the row');
  await tab.close();
  for (const rule of ['block=0', 'lock=all', 'lock=job1']) {
    const no = await open(`scheduler.html?events=0&view=week&dragin&${rule}`);
    await drag(no, 'job1', await inWeek(no, 0.5), false);
    assert.equal((await ghost(no))[0][1], true, rule);
    await no.mouse.up();
    assert.equal(await job(no, 'job1'), null, rule);
    assert.deepEqual(no.errors, []);
    await no.close();
  }
});

test('Timeline view: a mouse drop writes the dates and the lane; a click opens the editor', { skip }, async () => {
  const tab = await open('timeline-view.html?tasks=5&people=3&dragin');
  const lane = await box(tab, '.fs-tl-lane[data-lane="1"]');
  await drag(tab, 'job2', { x: Math.max(lane.x, 0) + 400, y: lane.y + 10 });
  const made = await job(tab, 'job2');
  assert.ok(made.start && made.end && made.who.length === 1, JSON.stringify(made));
  await drag(tab, 'no', { x: Math.max(lane.x, 0) + 400, y: lane.y + 10 }, false);
  assert.deepEqual(await ghost(tab), [['Closed job cannot go here', true]]);
  await tab.mouse.up();
  await tab.click('#job1');
  await tab.waitForSelector('.fs-tl-dialog[open]');
  await tab.click('.fs-tl-dialog button[type=submit]');
  await frames(tab);
  assert.ok((await job(tab, 'job1')).start);
  assert.deepEqual(await tab.evaluate(() => window.dropped), ['job2', 'job1']);
  await tab.evaluate(() => window.store.undo());
  assert.equal(await job(tab, 'job1'), null);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a finger holds a job, then drags it in; a swipe drags nothing', { skip: skip || (browserName() !== 'chromium' && 'touch input needs CDP') }, async () => {
  for (const [page, to] of [
    ['scheduler.html?events=0&view=week&dragin', (tab) => inWeek(tab, 0.5)],
    ['timeline-view.html?tasks=5&people=3&dragin', async (tab) => ({ x: 700, y: (await box(tab, '.fs-tl-lane[data-lane="1"]')).y + 10 })],
  ]) {
    const tab = await open(page);
    const cdp = await tab.context().newCDPSession(tab);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    const b = await box(tab, '#job1');
    const p = { x: b.x + 5, y: b.y + 5 };
    const end = await to(tab);
    for (const hold of [false, true]) {
      await touch('touchStart', [p]);
      if (hold) await tab.waitForTimeout(LONG_PRESS_MS + 100);
      for (const k of [0.3, 0.6, 1]) await touch('touchMove', [{ x: p.x + (end.x - p.x) * k, y: p.y + (end.y - p.y) * k }]);
      await touch('touchEnd', []);
      await frames(tab);
      assert.equal((await job(tab, 'job1')) !== null, hold, `${page} hold ${hold}`);
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`${fw}: the wrappers take a drop`, { skip }, async () => {
    const s = await open(`scheduler-${fw}.html?events=0&view=week&dragin`);
    await drag(s, 'job1', await inWeek(s, 0.5));
    assert.ok(await job(s, 'job1'));
    await s.close();
    const t = await open(`timeline-view-${fw}.html?tasks=5&people=3&dragin`);
    const lane = await box(t, '.fs-tl-lane[data-lane="1"]');
    await drag(t, 'job1', { x: 700, y: lane.y + 10 });
    assert.ok(await job(t, 'job1'));
    assert.deepEqual([...s.errors, ...t.errors], []);
    await t.close();
  });
