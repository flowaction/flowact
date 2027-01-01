// From a load cell to its tasks (`loadSelection`): by mouse, touch and keys, what the app is told, and what follows an
// edit, a zoom and the option going off. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('gantt-plan-fixture'));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** Kim is on Dig and Pour, which a start edit lays over each other on Nov 4; Lee is on Cut; nobody is on nothing. */
async function open(t, options = {}, context = {}, dir = '') {
  const page = await browser.newContext({ viewport: { width: 1100, height: 560 }, ...context });
  t.after(() => page.close());
  const tab = await page.newPage();
  await tab.goto(`${base}/index.html`);
  await tab.waitForFunction(() => window.gantt);
  await tab.evaluate(([options, dir]) => {
    document.documentElement.dir = dir;
    const { at, fields } = window;
    window.make({
      scheduler: undefined,
      project: undefined,
      fields: { ...fields, assignments: 'who' },
      resources: { records: { ids: () => ['kim', 'lee', 'max'], get: (id) => id }, name: (id) => id[0].toUpperCase() + id.slice(1) },
      loadSelection: true,
      onLoadSelectionChange: (value) => window.calls.push({ name: 'load', value }),
      ...options,
    });
    window.store.transact((d) => {
      d.update('A', (r) => ({ ...r, who: [{ resource: 'kim' }] }));
      d.update('B', (r) => ({ ...r, preds: [], start: at(4), who: [{ resource: 'kim', units: 0.5 }] }));
      d.update('C', (r) => ({ ...r, who: [{ resource: 'lee' }] }));
    });
  }, [options, dir]);
  await frames(tab);
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const state = (tab) =>
  tab.evaluate(() => {
    const active = document.getElementById(document.querySelector('.fs-gantt-load').getAttribute('aria-activedescendant') ?? '');
    return {
      marked: [...document.querySelectorAll('.fs-gantt-bar[data-load]')].map((b) => b.dataset.id).sort(),
      pressed: [...document.querySelectorAll('.fs-gantt-bucket[aria-pressed=true]')].map((b) => b.dataset.resource),
      active: active && active.getAttribute('aria-label'),
      said: document.querySelector('.fs-gantt-live').textContent,
      calls: window.calls.filter((c) => c.name === 'load').map((c) => c.value),
    };
  });
/** The Nov 4 cell of `resource`. */
const cell = (tab, resource, day = 4) => tab.locator(`.fs-gantt-bucket[data-resource=${resource}][data-start="${Date.UTC(2026, 10, day) / 60_000}"]`);

test('a click on an overloaded cell marks its tasks and tells the app, and again lets them go', { skip }, async (t) => {
  const tab = await open(t);
  assert.equal(await cell(tab, 'kim').getAttribute('data-over'), '');
  await cell(tab, 'kim').click();
  const on = await state(tab);
  assert.deepEqual([on.marked, on.pressed, on.said], [['A', 'B'], ['kim'], '2 tasks: Dig, Pour']);
  assert.deepEqual(on.calls, [{ resource: 'kim', start: Date.UTC(2026, 10, 4) / 60_000, end: Date.UTC(2026, 10, 5) / 60_000, load: 720, available: 480, over: true, ids: ['A', 'B'] }]);
  assert.deepEqual(await tab.evaluate(() => window.gantt.getLoadSelection()), on.calls[0]);
  assert.notEqual(await tab.evaluate(() => getComputedStyle(document.querySelector('.fs-gantt-bar[data-load]')).outlineStyle), 'none', 'the mark is drawn');

  // An edit that ends the overload is told, and its tasks are marked no more.
  await tab.evaluate(() => window.store.transact((d) => d.update('B', (r) => ({ ...r, start: window.at(5) }))));
  await frames(tab);
  const less = await state(tab);
  assert.deepEqual([less.marked, less.calls.length, less.calls[1].over, less.calls[1].ids], [['A'], 2, false, ['A']]);

  await cell(tab, 'kim').click();
  const off = await state(tab);
  assert.deepEqual([off.marked, off.pressed, off.calls[2]], [[], [], null]);
});

test('the arrow keys, Enter and Escape do the same with the focus on the panel', { skip }, async (t) => {
  const tab = await open(t);
  await tab.locator('.fs-gantt-load').focus();
  await tab.keyboard.press('ArrowRight');
  assert.match((await state(tab)).active, /^Kim, 2026-11-04.*over-allocated$/, 'the first overloaded cell comes first');
  await tab.keyboard.press('Enter');
  assert.deepEqual((await state(tab)).marked, ['A', 'B']);
  await tab.keyboard.press('ArrowRight');
  assert.match((await state(tab)).active, /^Kim, 2026-11-05/);
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  const monday = await state(tab);
  assert.match(monday.active, /^Kim, 2026-11-09/, 'the weekend has no cells');
  assert.deepEqual(monday.marked, ['A', 'B'], 'moving marks nothing');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Space');
  const lee = await state(tab);
  assert.deepEqual([lee.marked, lee.said], [['C'], '1 task: Cut']);
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('ArrowLeft');
  assert.match((await state(tab)).active, /^Kim, 2026-11-06/);
  await tab.keyboard.press('Escape');
  assert.deepEqual((await state(tab)).marked, []);
  for (let i = 0; i < 40; i++) await tab.keyboard.press('ArrowLeft');
  const far = await state(tab);
  assert.ok(far.active, 'the cell the keys are on is drawn wherever they go');
  assert.equal(await tab.evaluate(() => document.activeElement.className), 'fs-gantt-load');
});

test('a tap does it too, a right-to-left Gantt mirrors the keys, and a zoom keeps the choice', { skip }, async (t) => {
  const tab = await open(t, {}, { hasTouch: true });
  await cell(tab, 'kim').tap();
  assert.deepEqual((await state(tab)).marked, ['A', 'B']);
  await tab.evaluate(() => window.gantt.zoomOut());
  await frames(tab);
  const week = await state(tab);
  assert.deepEqual([week.marked, week.pressed], [['A', 'B'], ['kim']]);

  const rtl = await open(t, {}, {}, 'rtl');
  await rtl.locator('.fs-gantt-load').focus();
  await rtl.keyboard.press('ArrowLeft');
  assert.match((await state(rtl)).active, /^Kim, 2026-11-04/);
  await rtl.keyboard.press('ArrowLeft');
  assert.match((await state(rtl)).active, /^Kim, 2026-11-05/, 'later is to the left');
  await rtl.keyboard.press('ArrowRight');
  await rtl.keyboard.press('ArrowRight');
  assert.match((await state(rtl)).active, /^Kim, 2026-11-03/);
});

test('the app can choose a period, and the option off clears it', { skip }, async (t) => {
  const tab = await open(t);
  await tab.evaluate(() => window.gantt.setLoadSelection({ resource: 'kim', start: window.at(1, 0), end: window.at(8, 0) }));
  const week = await state(tab);
  assert.deepEqual([week.marked, week.calls], [['A', 'B'], []], 'the app is not told of its own choice');
  assert.ok(week.pressed.length >= 5, 'every cell of the period is marked');
  await tab.evaluate(() => window.gantt.setLoadSelection({ resource: 'nobody', start: 0, end: 1 }));
  assert.equal(await tab.evaluate(() => window.gantt.getLoadSelection()), null);
  await cell(tab, 'kim').click();
  await tab.evaluate(() => window.gantt.update({ loadSelection: false }));
  await frames(tab);
  const off = await state(tab);
  assert.deepEqual([off.marked, off.pressed, await tab.evaluate(() => window.gantt.getLoadSelection())], [[], [], null]);
  assert.equal(await cell(tab, 'kim').getAttribute('role'), 'img');
  await cell(tab, 'kim').click();
  assert.deepEqual((await state(tab)).marked, []);
});
