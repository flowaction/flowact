// `onMenu` of the Gantt on test/gantt-plan-fixture: a right click, a long press lifted in place, and Shift+F10 on a bar
// and on a grid row each report the task, the part, and the place once, and a press that drags reports none.
// Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { LONG_PRESS_MS } from '@flowact/dom/internal';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('gantt-plan-fixture'));
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('the menu gestures report the task, the part, and the place', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base);
  await tab.evaluate(() => {
    window.make({ menu: true });
    addEventListener('contextmenu', (e) => (window.stopped = e.defaultPrevented));
  });
  const last = async (n) => {
    const all = (await tab.evaluate(() => window.calls)).filter((c) => c.name === 'menu');
    assert.equal(all.length, n);
    return all.at(-1).value;
  };
  const box = await tab.locator('.fs-gantt-bar[data-id=B]').boundingBox();
  const p = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };

  await tab.mouse.click(p.x, p.y, { button: 'right' });
  assert.deepEqual(await last(1), { id: 'B', part: 'item', type: 'contextmenu', ...p });
  assert.equal(await tab.evaluate(() => window.stopped), true, 'preventDefault keeps the built-in menu shut');
  const cell = await tab.locator('.fs-grid-body [role=gridcell]', { hasText: 'Pour' }).boundingBox();
  const c = { x: Math.round(cell.x + 80), y: Math.round(cell.y + 10) };
  await tab.mouse.click(c.x, c.y, { button: 'right' });
  assert.deepEqual(await last(2), { id: 'B', part: 'row', type: 'contextmenu', ...c });

  await tab.evaluate(() => void window.gantt.focusBar('B'));
  await tab.keyboard.press('Shift+F10');
  assert.deepEqual(await last(3), { id: 'B', part: 'item', type: 'keydown', x: Math.round(box.x), y: Math.round(box.y + box.height) });

  // Touch input needs CDP.
  if (browserName() === 'chromium') {
    const cdp = await tab.context().newCDPSession(tab);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    const version = () => tab.evaluate(() => window.store.version);
    const before = await version();
    await touch('touchStart', [p]);
    await tab.waitForTimeout(LONG_PRESS_MS + 100);
    await last(3);
    await touch('touchEnd', []);
    assert.deepEqual(await last(4), { id: 'B', part: 'item', type: 'touchend', ...p });
    assert.equal(await version(), before, 'the press moved nothing');
    await touch('touchStart', [p]);
    await tab.waitForTimeout(LONG_PRESS_MS + 100);
    for (const dx of [40, 80, 120]) await touch('touchMove', [{ x: p.x + dx, y: p.y }]);
    await touch('touchEnd', []);
    await last(4);
    assert.notEqual(await version(), before, 'a press that moved was a drag');
  }
  assert.deepEqual(errors, []);
  await tab.close();
});
