// `onMenu` on the Scheduler, Timeline view, Kanban, and Graph (`?menu`, menu-demo.ts, draws a menu of the page's own): a
// right click, a long press lifted in place, and Shift+F10 each report the record, the part, and the place once, and the
// press that drags reports none. The Scheduler's wrapper pages report it too.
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
  const tab = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.menus && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  return tab;
}
const menus = (tab) => tab.evaluate(() => window.menus);
const shown = (tab) => tab.evaluate(() => document.querySelector('#menu')?.matches(':popover-open') ?? false);
/** The middle of the part of `selector`'s first match that is in the window. */
const middle = (tab, selector) =>
  tab.$eval(selector, (e) => {
    const r = e.getBoundingClientRect();
    return { x: Math.round((Math.max(r.left, 0) + Math.min(r.right, innerWidth)) / 2), y: Math.round((r.top + Math.min(r.bottom, innerHeight)) / 2) };
  });

const VIEWS = {
  Scheduler: { page: 'scheduler.html?events=5&view=week&menu', at: '.fs-sched-ev', part: 'item', id: (e) => e.dataset.key.split('@')[0] },
  'Scheduler, read-only': { page: 'scheduler.html?events=5&view=week&menu&lock=all', at: '.fs-sched-ev', part: 'item', id: (e) => e.dataset.key.split('@')[0] },
  'Timeline view': { page: 'timeline-view.html?tasks=20&people=10&menu', at: '.fs-tl-item', part: 'item', id: (e) => e.dataset.key },
  Kanban: { page: 'kanban.html?menu', at: '.fs-kb-card', part: 'card', id: (e) => e.dataset.id },
  Graph: { page: 'graph.html?layered&menu', at: '.fs-graph-node', part: 'node', id: (e) => e.dataset.id },
};

for (const [name, v] of Object.entries(VIEWS)) {
  test(`${name}: a right click, a long press, and Shift+F10 report the record once`, { skip }, async () => {
    const tab = await open(v.page);
    const id = await tab.$eval(v.at, v.id);
    const p = await middle(tab, v.at);
    const check = async (n, type, why) => {
      const list = await menus(tab);
      assert.equal(list.length, n, `${why}: reported once`);
      const { start: _start, ...last } = list.at(-1);
      assert.deepEqual({ ...last, id: String(last.id), x: 0, y: 0 }, { id, part: v.part, type, x: 0, y: 0 }, why);
      assert.ok(await shown(tab), `${why}: the page's menu is open`);
      return last;
    };

    await tab.mouse.click(p.x, p.y, { button: 'right' });
    const click = await check(1, 'contextmenu', 'right click');
    assert.deepEqual([click.x, click.y], [p.x, p.y], 'at the pointer');
    await tab.keyboard.press('Escape');

    await tab.focus(v.at);
    await tab.keyboard.press('Shift+F10');
    const key = await check(2, 'keydown', 'Shift+F10');
    const box = await tab.$eval(v.at, (e) => e.getBoundingClientRect().toJSON());
    assert.deepEqual([Math.round(key.x), Math.round(key.y)], [Math.round(Math.max(box.left, 0)), Math.round(Math.min(box.bottom, 800))], 'under the focused record');
    await tab.keyboard.press('Escape');
    await frames(tab);

    if (browserName() === 'chromium') {
      const cdp = await tab.context().newCDPSession(tab);
      const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
      const before = await tab.evaluate(() => JSON.stringify(window.store.ids().map((i) => window.store.get(i))));
      await touch('touchStart', [p]);
      await tab.waitForTimeout(LONG_PRESS_MS + 100);
      assert.equal((await menus(tab)).length, 2, 'nothing while the finger is down');
      await touch('touchEnd', []);
      await frames(tab);
      const press = await check(3, 'touchend', 'long press');
      assert.deepEqual([Math.round(press.x), Math.round(press.y)], [p.x, p.y], 'where the finger was');
      assert.equal(await tab.evaluate(() => JSON.stringify(window.store.ids().map((i) => window.store.get(i)))), before, 'the press wrote nothing');
      await tab.keyboard.press('Escape');

      await touch('touchStart', [p]);
      await touch('touchEnd', []);
      await frames(tab);
      assert.equal((await menus(tab)).length, 3, 'a tap asks for no menu');
      await tab.keyboard.press('Escape');
      await touch('touchStart', [p]);
      await tab.waitForTimeout(LONG_PRESS_MS + 100);
      for (const dx of [20, 40, 60]) await touch('touchMove', [{ x: p.x + dx, y: p.y }]);
      await touch('touchEnd', []);
      await frames(tab);
      assert.equal((await menus(tab)).length, 3, 'a press that moved was a drag');
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test("without preventDefault the browser's menu is left to open", { skip }, async () => {
  const tab = await open('scheduler.html?events=5&menu=pass');
  await tab.evaluate(() => addEventListener('contextmenu', (e) => (window.stopped = e.defaultPrevented)));
  await tab.click('.fs-sched-ev', { button: 'right' });
  assert.equal(await tab.evaluate(() => window.stopped), false);
  assert.equal((await menus(tab)).length, 1);
  await tab.close();
});

for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`${fw}: the wrapper reports it`, { skip }, async () => {
    const tab = await open(`scheduler-${fw}.html?events=5&menu`);
    await tab.click('.fs-sched-ev', { button: 'right' });
    assert.deepEqual((await menus(tab)).map((m) => [m.part, m.type]), [['item', 'contextmenu']]);
    assert.ok(await shown(tab));
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
