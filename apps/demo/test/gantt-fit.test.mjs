// `fit` on test/gantt-plan-fixture: the whole plan, given tasks, the steps out of a fitted width, and the output.
// Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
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

/** Where the bars of `ids` start and end in the timeline pane, px from its sides. */
const sides = (tab, ids) =>
  tab.evaluate((ids) => {
    const pane = document.querySelector('.fs-gantt-right');
    const view = pane.getBoundingClientRect();
    const boxes = ids.map((id) => document.querySelector(`.fs-gantt-bar[data-id="${id}"]`).getBoundingClientRect());
    return [Math.min(...boxes.map((b) => b.left)) - view.left, view.left + pane.clientWidth - Math.max(...boxes.map((b) => b.right))].map(Math.round);
  }, ids);

for (const dir of ['ltr', 'rtl']) {
  test(`fits the plan and given tasks in the pane, ${dir}`, { skip }, async () => {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(base);
    await tab.waitForFunction(() => window.gantt);
    await tab.evaluate((dir) => {
      document.getElementById('root').style.direction = dir;
      window.make({ zoom: 'month', onZoomChange: (z) => window.calls.push({ name: 'zoom', value: z }) });
    }, dir);
    assert.equal(await tab.evaluate(() => window.gantt.fit()), true);
    assert.deepEqual(await sides(tab, ['S', 'A', 'B', 'C']), [24, 24], 'the plan fills the pane');
    assert.equal(await tab.evaluate(() => window.gantt.getZoom()), 'day');

    assert.equal(await tab.evaluate(() => window.gantt.fit(['B'])), true);
    assert.deepEqual(await sides(tab, ['B']), [24, 24], 'one task fills the pane');
    const scene = await tab.evaluate((font) => window.scene(font, { rows: { from: 2, to: 3 } }).width, [...testFont({ widths: { A: 500 }, name: 'FitSceneTest' })]);
    assert.ok(scene > 1280, 'the output draws the width on screen');

    // From a fitted width, the level's own width is the next one out, and the steps go on from there.
    const px = () => tab.evaluate(() => Math.round(Math.abs(window.gantt.xOf(window.at(6)) - window.gantt.xOf(window.at(5)))));
    await tab.evaluate(() => window.gantt.zoomOut());
    assert.deepEqual([await tab.evaluate(() => window.gantt.getZoom()), await px()], ['day', 40]);
    await tab.evaluate(() => (window.gantt.fit(), window.gantt.setZoom('day')));
    assert.equal(await px(), 40, 'setZoom takes the level as it is');
    await tab.evaluate(() => (window.gantt.fit(), window.gantt.focusBar('A')));
    await tab.keyboard.press('+');
    assert.deepEqual([await tab.evaluate(() => window.gantt.getZoom()), await px()], ['hour', 960]);
    assert.deepEqual(await tab.evaluate(() => window.calls), [{ name: 'zoom', value: 'hour' }], 'only the key reports');

    assert.equal(await tab.evaluate(() => window.gantt.fit(['nobody'])), false);
    await tab.evaluate(() => window.gantt.update({ timeRange: { from: window.at(4, 0), to: window.at(7, 0) } }));
    assert.equal(await tab.evaluate(() => window.gantt.fit(['C'])), false, 'outside the fixed axis');
    assert.deepEqual(errors, []);
    await tab.close();
  });
}

for (const dir of ['ltr', 'rtl']) {
  test(`zooming out and back keeps the plan where it was, ${dir}`, { skip }, async () => {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await tab.goto(base);
    await tab.waitForFunction(() => window.gantt);
    await tab.evaluate((dir) => {
      document.getElementById('root').style.direction = dir;
      window.make({ zoom: 'day', timeRange: { from: window.at(1, 0), to: window.at(1, 0) + 400 * 1440 } });
    }, dir);
    const settled = () => tab.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const was = await sides(tab, ['A', 'C']);
    for (const level of ['quarter', 'month', 'day']) {
      await tab.evaluate((level) => window.gantt.setZoom(level), level);
      await settled();
    }
    (await sides(tab, ['A', 'C'])).forEach((px, i) => assert.ok(Math.abs(px - was[i]) <= 2, `${px} px from the side, was ${was[i]}`));
    await tab.close();
  });
}
