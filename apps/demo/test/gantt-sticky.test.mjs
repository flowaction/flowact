// `stickyParents` on test/gantt-plan-fixture: the parents that stay in both panes, the press on a copy, the keyboard
// focus below them, and an output that does not change. Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const FONT = [...testFont({ widths: { A: 500 }, name: 'StickyTest' })];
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

async function open(options, dir = 'ltr') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 600 } });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(base);
  await tab.waitForFunction(() => window.gantt);
  await tab.evaluate(([options, dir]) => {
    document.getElementById('root').style.direction = dir;
    window.makeDeep(options);
  }, [options, dir]);
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const scroll = async (tab, y) => {
  await tab.evaluate((y) => (document.querySelector('.fs-gantt-right').scrollTop = y), y);
  await frames(tab);
};
/** The copies in each pane: text or kinds, and top under the head. */
const stuck = (tab) =>
  tab.evaluate(() => {
    const top = document.querySelector('.fs-gantt-body').getBoundingClientRect().top + document.querySelector('.fs-gantt-right').scrollTop;
    const at = (e) => Math.round(e.getBoundingClientRect().top - top);
    return {
      grid: [...document.querySelectorAll('.fs-grid-stuck > :not([hidden])')].map((e) => [e.textContent.trim(), at(e)]),
      time: [...document.querySelectorAll('.fs-gantt-stuck > *')].map((e) => [window.store.get(window.gantt.getRows?.().rows[e.dataset.row]?.id)?.name ?? Number(e.dataset.row), at(e)]),
    };
  });

for (const dir of ['ltr', 'rtl']) {
  test(`the parents of the rows in view stay in both panes, ${dir}`, { skip }, async () => {
    const tab = await open({ stickyParents: true, rowHeight: 30 }, dir);
    assert.deepEqual(await stuck(tab), { grid: [], time: [] });
    await scroll(tab, 30 * 5);
    assert.deepEqual(await stuck(tab), { grid: [['Phase 0', 0], ['Stage 0.0', 30]], time: [[0, 0], [1, 30]] });
    // The bar of a copy is the bar of its row, drawn in the copy.
    const real = await tab.evaluate(() => {
      const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.width, r.height].map(Math.round); };
      const copies = [...document.querySelectorAll('.fs-gantt-stuck > *')].map((e) => e.querySelector('.fs-gantt-bar'));
      return { copies: copies.map(box), inside: copies.every((e) => { const [a, b] = [e.getBoundingClientRect(), e.parentElement.getBoundingClientRect()]; return a.top >= b.top && a.bottom <= b.bottom; }), ids: document.querySelectorAll('.fs-gantt-stuck [data-id], .fs-gantt-stuck [id]').length };
    });
    assert.ok(real.inside);
    assert.equal(real.ids, 0, 'a copy answers to no id');
    await scroll(tab, 0);
    assert.deepEqual(await tab.evaluate(() => ['P0', 'P0-0'].map((id) => { const r = document.querySelector(`.fs-gantt-bar[data-id="${id}"]`).getBoundingClientRect(); return [r.left, r.width, r.height].map(Math.round); })), real.copies);
    // Row 14 is the next stage: it pushes the one before up, under the phase, and then takes its place.
    await scroll(tab, 30 * 12 + 10);
    assert.deepEqual(await stuck(tab), { grid: [['Phase 0', 0], ['Stage 0.0', 20]], time: [[0, 0], [1, 20]] });
    await scroll(tab, 30 * 13 + 10);
    assert.deepEqual(await stuck(tab), { grid: [['Phase 0', 0], ['Stage 0.1', 30]], time: [[0, 0], [14, 30]] });
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('the focused bar and the focused row stay clear of the parents', { skip }, async () => {
  const tab = await open({ stickyParents: true, rowHeight: 30 });
  const clear = () =>
    tab.evaluate(() => {
      const e = document.activeElement;
      const pane = e.closest('.fs-gantt-bar') ? '.fs-gantt-stuck > *' : '.fs-grid-stuck > :not([hidden])';
      const low = Math.max(0, ...[...document.querySelectorAll(pane)].map((s) => s.getBoundingClientRect().bottom));
      return [e.dataset.id ?? e.textContent.trim(), e.getBoundingClientRect().top >= low - 1];
    });
  await tab.evaluate(() => window.gantt.focusBar('P1-1-11'));
  for (let k = 0; k < 30; k++) {
    await tab.keyboard.press('ArrowUp');
    await frames(tab);
    const [id, seen] = await clear();
    assert.ok(seen, `bar ${id}`);
  }
  await scroll(tab, 30 * 60);
  await tab.locator('.fs-grid-body [role=gridcell]', { hasText: 'Task 1.1.11' }).click();
  for (let k = 0; k < 20; k++) {
    await tab.keyboard.press('ArrowUp');
    await frames(tab);
    const [name, seen] = await clear();
    assert.ok(seen, `row ${name}`);
  }
  await tab.evaluate(() => window.gantt.scrollToRecord('P0-1-0'));
  await frames(tab);
  // Its stage stands in its own place, right under the phase that stays.
  assert.deepEqual(await stuck(tab).then((s) => s.grid), [['Phase 0', 0]]);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollTop), 30 * 13);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a press on a copy goes to its row, and its arrow shuts the branch', { skip }, async () => {
  const tab = await open({ stickyParents: true, rowHeight: 30 });
  await scroll(tab, 30 * 20);
  await tab.locator('.fs-gantt-stuck > *').nth(1).click();
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), 'P0-1');
  assert.ok(await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollTop <= 30 * 13), 'the row is in view under its phase');
  await scroll(tab, 30 * 20);
  await tab.locator('.fs-grid-stuck > :not([hidden])').nth(1).locator('.fs-grid-toggle').click();
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.gantt.isCollapsed('P0-1')), true);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a row dropped on a copy goes into the parent it stands for', { skip }, async () => {
  const tab = await open({ stickyParents: true, rowHeight: 30 });
  await scroll(tab, 30 * 20);
  const from = await tab.locator('.fs-grid-body [role=gridcell]', { hasText: 'Task 0.1.11' }).boundingBox();
  const to = await tab.locator('.fs-grid-stuck > :not([hidden])').first().boundingBox();
  await tab.mouse.move(from.x + 60, from.y + 15);
  await tab.mouse.down();
  await tab.mouse.move(from.x + 60, from.y - 40, { steps: 4 });
  await tab.mouse.move(to.x + 60, to.y + 18, { steps: 4 });
  await tab.mouse.up();
  await tab.waitForFunction(() => window.store.get('P0-1-11').parent === 'P0');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the output is the same with the parents that stay', { skip }, async () => {
  const draw = async (stickyParents) => {
    const tab = await open({ stickyParents, rowHeight: 30 });
    await scroll(tab, 30 * 20);
    const scenes = await tab.evaluate((font) => [undefined, { visible: true }].map((o) => JSON.stringify(window.scene(font, o))), FONT);
    const copies = await tab.locator('.fs-gantt-stuck').count();
    await tab.close();
    return { scenes, copies };
  };
  const [off, on] = [await draw(false), await draw(true)];
  assert.deepEqual([off.copies, on.copies], [0, 1]);
  assert.deepEqual(on.scenes, off.scenes);
});
