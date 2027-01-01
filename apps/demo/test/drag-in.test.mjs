// Dragging in from outside (`?dragin`, drag-in-demo.ts): a job of the page's own list lands where it is dropped on the
// Scheduler, the Timeline view, and the Gantt, by mouse and by a finger that holds it first, as one undo step. `dropIn` returning
// null, `canDrop` and `readOnly` refuse it, and a click opens the editor on it for a person who does not drag.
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
async function open(page) {
  // With touch on, Firefox sends no pointer events for the mouse.
  const tab = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: browserName() === 'chromium' });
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
  const from = await tab.evaluate(() => window.scheduler.getRange().from);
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
  assert.equal(await tab.locator('[data-nav][tabindex="0"]').count(), 1, 'Tab still reaches an item');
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

/** A point of the Gantt: `down` of the way through the row of task `id`, over its tree cell or `x` px into the timeline. */
const inGantt = async (tab, id, down, x) => {
  const row = await tab.evaluate((i) => window.gantt.focusBar(i) && document.querySelector(`.fs-gantt-bar[data-id="${i}"]`).closest('.fs-gantt-body') && [...document.querySelectorAll('.fs-gantt-left .fs-grid-body [role=row]')].find((r) => r.textContent.includes(window.store.get(i).name)).getBoundingClientRect().toJSON(), id);
  const pane = await box(tab, '.fs-gantt-right');
  return { x: x === undefined ? row.x + 60 : pane.x + x, y: row.y + row.height * down };
};
const marks = (tab) => tab.$$eval('.fs-gantt-drop', (l) => l.filter((e) => !e.hidden).map((e) => [e.dataset.place, 'refused' in e.dataset]));
const order = (tab, id) => tab.evaluate((i) => { const p = window.store.get(i).parent; return window.store.ids().filter((k) => window.store.get(k).parent === p); }, id);

test('Gantt: a drop writes the start, the parent and the place among the rows in one undo step', { skip }, async () => {
  const tab = await open('gantt.html?tasks=40&dragin');
  const plan = await tab.evaluate(() => { const ids = window.store.ids(); const leaf = ids.find((i) => window.store.get(i).kind === 'task'); return { leaf, parent: window.store.get(leaf).parent, before: JSON.stringify(ids.map((i) => window.store.get(i))) }; });
  const all = () => tab.evaluate(() => JSON.stringify(window.store.ids().map((i) => window.store.get(i))));

  await drag(tab, 'job2', await inGantt(tab, plan.leaf, 0.8, 300), false);
  assert.deepEqual(await marks(tab), [['after', false], ['after', false]], 'a line in both panes');
  assert.equal(await tab.locator('.fs-gantt-ghost').count(), 1, 'and a box at its dates');
  await tab.mouse.up();
  await frames(tab);
  const made = await job(tab, 'job2');
  const asked = await tab.evaluate(() => window.asked.at(-1));
  assert.deepEqual(asked.row, { id: plan.leaf, place: 'after' });
  assert.equal(asked.to.parent, plan.parent);
  assert.deepEqual([made.parent, made.start], [plan.parent, asked.to.start]);
  assert.ok(made.duration === 480 || made.end > made.start, JSON.stringify(made));
  const kids = await order(tab, 'job2');
  assert.equal(kids[kids.indexOf(plan.leaf) + 1], 'job2');
  assert.deepEqual(await tab.evaluate(() => window.dropped), ['job2']);
  assert.deepEqual([await marks(tab), await tab.locator('.fs-gantt-ghost').count()], [[], 0]);
  await tab.evaluate(() => window.store.undo());
  assert.equal(await all(), plan.before, 'one undo takes it back');

  await drag(tab, 'job1', await inGantt(tab, plan.parent, 0.6), false);
  assert.deepEqual(await marks(tab), [['into', false], ['into', false]]);
  await tab.mouse.up();
  await frames(tab);
  const undated = await job(tab, 'job1');
  assert.deepEqual([undated.parent, undated.start, undated.end], [plan.parent, undefined, undefined], 'the grid has no dates to give');
  assert.equal((await order(tab, 'job1'))[0], 'job1', 'first child');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Gantt: null, canDrop and readOnly refuse a drop, and Escape gives up', { skip }, async () => {
  const tab = await open('gantt.html?tasks=40&dragin&noparent&lock=job2');
  const leaf = await tab.evaluate(() => window.store.ids().find((i) => window.store.get(i).kind === 'task'));
  const at = await inGantt(tab, leaf, 0.3, 300);
  for (const [id, text] of [['no', /Closed job/], ['job1', /Survey/], ['job2', /Report/]]) {
    await drag(tab, id, at, false);
    assert.deepEqual(await marks(tab), [['before', true], ['before', true]], id);
    assert.match(await tab.textContent('.fs-gantt-badge'), text);
    await tab.mouse.up();
    await frames(tab);
    assert.equal(await job(tab, id), null, id);
    assert.match(await tab.textContent('.fs-gantt-live'), text);
    assert.equal(await tab.locator('.fs-gantt-badge').isVisible(), true, 'the reason stays');
  }
  const free = await inGantt(tab, leaf, 0.3, 300);
  await drag(tab, 'job1', free, false);
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  assert.deepEqual([await marks(tab), await job(tab, 'job1'), await tab.locator('.fs-gantt-badge').isVisible()], [[], null, false]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Gantt: an empty and a sorted one take a drop last; a click needs no drag', { skip }, async () => {
  const empty = await open('gantt.html?tasks=40&dragin');
  await empty.evaluate(() => window.store.transact((d) => window.store.ids().forEach((i) => d.remove(i))));
  await frames(empty);
  const pane = await box(empty, '.fs-gantt-right');
  await drag(empty, 'job1', { x: pane.x + 200, y: pane.y + 150 });
  assert.ok((await job(empty, 'job1')).start > 0);
  await empty.click('#job2');
  await frames(empty);
  assert.ok((await job(empty, 'job2')).start > 0, 'without an editor it is written at once');
  assert.equal(await empty.evaluate(() => document.activeElement.dataset.id), 'job2', 'and its bar has the focus');
  assert.deepEqual(empty.errors, []);
  await empty.close();

  const tab = await open('gantt.html?tasks=40&dragin&editor');
  await tab.evaluate(() => window.gantt.setColumnState({ ...window.gantt.getColumnState(), sort: [{ col: 'name', dir: 'asc' }] }));
  await frames(tab);
  const b = await box(tab, '.fs-gantt-right');
  await drag(tab, 'job1', { x: b.x + 200, y: b.y + 150 });
  assert.equal(await tab.evaluate(() => window.asked.at(-1).row), null);
  assert.equal(await tab.evaluate(() => window.store.ids().at(-1)), 'job1');
  await tab.focus('#job2');
  await tab.keyboard.press('Enter');
  await tab.waitForSelector('.fs-gantt-editor[open]');
  assert.equal(await job(tab, 'job2'), null, 'nothing before Save');
  await tab.keyboard.press('Escape');
  await tab.waitForSelector('.fs-gantt-editor', { state: 'detached' });
  assert.equal(await job(tab, 'job2'), null, 'Escape writes nothing');
  await tab.click('#job2');
  await tab.click('.fs-gantt-editor button[type=submit]');
  await frames(tab);
  assert.ok((await job(tab, 'job2')).start > 0);
  assert.deepEqual(await tab.evaluate(() => window.dropped), ['job1', 'job2']);
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), 'job2', 'the button is gone, so the bar has the focus');
  await tab.evaluate(() => window.store.undo());
  assert.equal(await job(tab, 'job2'), null);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Gantt: a record the store holds moves, with its subtree refused', { skip }, async () => {
  const tab = await open('gantt.html?tasks=40&dragin');
  const { leaf, last, parent } = await tab.evaluate(() => { const s = window.store; const leaves = s.ids().filter((i) => s.get(i).kind === 'task'); return { leaf: leaves[0], last: leaves.at(-1), parent: s.get(leaves[0]).parent }; });
  await tab.evaluate(async (ids) => {
    const w = window;
    w.gantt.destroy();
    w.moving = ids.last;
    w.gantt = w.createGantt(document.getElementById('root'), { ...w.ganttOptions, dropIn: () => w.store.get(w.moving) });
  }, { last });
  await frames(tab);
  const at = await inGantt(tab, leaf, 0.2);
  const was = await job(tab, last);
  await drag(tab, 'job1', at);
  const now = await job(tab, last);
  assert.deepEqual([now.parent, now.start, now.end], [parent, was.start, was.end]);
  const kids = await order(tab, last);
  assert.equal(kids.indexOf(last) + 1, kids.indexOf(leaf));
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await job(tab, last), was);
  await tab.evaluate((p) => (window.moving = p), parent);
  await drag(tab, 'job2', at);
  assert.deepEqual(await tab.evaluate(() => window.dropped), ['job1'], 'a parent does not go under its own child');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a finger holds a job, then drags it in; a swipe drags nothing', { skip: skip || (browserName() !== 'chromium' && 'touch input needs CDP') }, async () => {
  for (const [page, to] of [
    ['scheduler.html?events=0&view=week&dragin', (tab) => inWeek(tab, 0.5)],
    ['gantt.html?tasks=40&dragin', async (tab) => ({ x: (await box(tab, '.fs-gantt-right')).x + 200, y: (await box(tab, '.fs-gantt-right')).y + 200 })],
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
    await t.close();
    const g = await open(`gantt-${fw}.html?tasks=40&dragin`);
    const right = await box(g, '.fs-gantt-right');
    await drag(g, 'job1', { x: right.x + 200, y: right.y + 150 });
    assert.ok((await job(g, 'job1')).start > 0);
    assert.deepEqual([...s.errors, ...t.errors, ...g.errors], []);
    await g.close();
  });
