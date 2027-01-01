// The Gantt's plan features on test/gantt-plan-fixture with real pointer, touch, and keys: collapsed rows as data,
// the progress line, link selection, rows shaded by their own calendar, and a fixed time axis.
// Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const FONT = [...testFont({ widths: Object.fromEntries([...' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+%/#'].map((c, i) => [c, 400 + (i % 7) * 50])), name: 'PlanSceneTest' })];
let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('gantt-plan-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(options) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(base);
  await tab.waitForFunction(() => window.gantt);
  return tab;
}
const names = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden]) [role=gridcell]')].map((c) => [c.getBoundingClientRect().top, c.textContent.trim()]).sort((a, b) => a[0] - b[0]).map((c) => c[1]));

test('collapsed rows are read, saved, given back, and reported', { skip }, async () => {
  const tab = await open();
  await tab.locator('.fs-grid-body [role=row]', { hasText: 'Frame' }).locator('.fs-grid-toggle').click();
  assert.deepEqual(await names(tab), ['Site', 'Dig', 'Pour', 'Frame']);
  assert.deepEqual(await tab.evaluate(() => window.calls), [{ name: 'collapsed', value: { ids: ['T'] } }]);
  const saved = await tab.evaluate(() => JSON.stringify(window.gantt.getCollapsed()));
  await tab.evaluate((s) => void window.make({ collapsed: JSON.parse(s) }), saved);
  assert.deepEqual(await names(tab), ['Site', 'Dig', 'Pour', 'Frame']);
  await tab.evaluate(() => window.gantt.expandAll());
  assert.deepEqual(await names(tab), ['Site', 'Dig', 'Pour', 'Frame', 'Cut']);
  await tab.evaluate(() => window.gantt.collapseAll());
  assert.deepEqual(await names(tab), ['Site']);
  assert.deepEqual(await tab.evaluate(() => window.gantt.getCollapsed().ids), ['S', 'T']);
  await tab.evaluate(() => window.gantt.setCollapsed({ ids: ['T'] }));
  assert.deepEqual(await names(tab), ['Site', 'Dig', 'Pour', 'Frame']);
  assert.equal(await tab.evaluate(() => window.calls.length), 1, 'the methods report nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** Each point of an `M x,y L x,y` path as px from its first one. */
const steps = (d) => {
  const n = d.match(/-?[\d.]+/g).map(Number);
  return n.map((v, i) => Math.round((v - n[i % 2]) * 100) / 100);
};

test('the progress line goes out to the tasks behind and ahead, the same in the output', { skip }, async () => {
  const tab = await open();
  // On November 5 at noon: Dig is half done and was due, so it is behind. Pour is half done and ahead. Cut is not due.
  await tab.evaluate(() => void window.make({ progressLine: true, statusDate: window.at(5, 12) }));
  const d = await tab.locator('.fs-gantt-progress-line').getAttribute('d');
  const line = steps(d);
  assert.equal(line.length, 2 * 8, 'two rows leave the line');
  assert.ok(line[4] < 0, 'Dig is behind');
  assert.ok(line[10] > 0, 'Pour is ahead');
  const drawn = await tab.evaluate((font) => window.scene(font).items.filter((i) => i.kind === 'path' && i.stroke === '#7c3aed' && !i.arrow).map((i) => i.d), FONT);
  assert.deepEqual(drawn.map(steps), [line]);
  const legend = await tab.evaluate((font) => window.scene(font).legend.map((e) => e.label), FONT);
  assert.deepEqual(legend, ['Task', 'Summary', 'Progress', 'Dependency', 'Status date', 'Progress line']);
  await tab.evaluate(() => window.gantt.update({ progressLine: false }));
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-progress-line'));
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('each project has a status date over its own rows, in the critical pass and the output too', { skip }, async () => {
  const tab = await open();
  // A and B are one project and C another, by a key on its parent. S is in neither, and nothing is planned past it.
  const make = (more) =>
    tab.evaluate((o) => {
      const dates = new Map(Object.entries(o.dates).map(([k, d]) => [k, window.at(d, 12)]));
      window.make({ critical: true, progressLine: true, fields: { ...window.fields, projectKey: (r) => ({ A: 'one', B: 'one', T: 'two' })[r.id] }, statusDates: dates });
    }, more);
  await make({ dates: { one: 5, two: 10 } });
  const lines = () =>
    tab.evaluate(() => {
      const top = document.querySelector('.fs-gantt-body').getBoundingClientRect().top;
      return [...document.querySelectorAll('.fs-gantt-status')].map((e) => [e.textContent, Math.round(e.getBoundingClientRect().top - top), Math.round(e.getBoundingClientRect().height)]);
    });
  const rh = await tab.evaluate(() => document.querySelector('.fs-grid-row, [role=row][aria-rowindex="2"]').getBoundingClientRect().height);
  assert.deepEqual(await lines(), [['Status date of one 2026-11-05 12:00', rh, 2 * rh], ['Status date of two 2026-11-10 12:00', 3 * rh, 2 * rh]]);
  assert.equal((await tab.locator('.fs-gantt-progress-line').getAttribute('d')).match(/M/g).length, 2, 'one progress line per project');
  const scene = await tab.evaluate((font) => window.scene(font), FONT);
  const drawn = scene.items.filter((i) => i.kind === 'rect' && i.fill === '#7c3aed');
  assert.deepEqual(drawn.map((i) => i.height), [2 * rh, 2 * rh]);
  assert.equal(drawn[1].y - drawn[0].y, 2 * rh);
  assert.equal(scene.items.find((i) => i.kind === 'path' && i.stroke === '#7c3aed' && !i.arrow).d.match(/M/g).length, 2);
  const cut = () => tab.evaluate(() => window.gantt.getSchedule().tasks.get('C').start - window.at(9));
  // Nothing is reported as started: Dig waits for its status date, and Pour and Cut come after it.
  assert.equal(await cut(), 3 * 1440 + 180);
  await tab.evaluate(() => window.gantt.setStatusDate(null, 'one'));
  await tab.waitForFunction(() => document.querySelectorAll('.fs-gantt-status').length === 1);
  assert.equal(await cut(), 1440 + 180, 'Cut waits for the status date of its own project');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a row is shaded by its own calendar, and a fixed axis cuts what lies outside, the same in the output', { skip }, async () => {
  const tab = await open();
  // The week of `weekend` has Monday and Tuesday off, so Dig moves on to Wednesday.
  await tab.evaluate(() => {
    window.make({ rowShading: true, timeRange: { from: window.at(2), to: window.at(9, 0) } });
    window.store.transact((d) => d.update('A', (r) => ({ ...r, calendar: 'weekend' })));
  });
  await tab.waitForSelector('.fs-gantt-rowbase');
  const seen = await tab.evaluate(() => {
    const body = document.querySelector('.fs-gantt-body').getBoundingClientRect();
    const boxes = [...document.querySelectorAll('.fs-gantt-shade')].map((e) => e.getBoundingClientRect());
    return { width: body.width, scroll: document.querySelector('.fs-gantt-right').scrollWidth, view: document.querySelector('.fs-gantt-right').clientWidth, shades: boxes.map((b) => [(b.left - body.left) / (body.width / 7), b.width / (body.width / 7), b.height < 60]) };
  });
  // Seven days from Monday: Saturday and Sunday off for every row, and Monday and Tuesday for the one on `weekend`.
  assert.deepEqual(seen.shades.map((s) => s.map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))), [[5, 2, false], [0, 2, true]]);
  assert.equal(seen.scroll, Math.max(seen.width, seen.view), 'nothing outside the axis widens it');
  const scene = await tab.evaluate((font) => window.scene(font), FONT);
  assert.equal(scene.width - scene.start, seen.width);
  const shades = scene.items.filter((i) => i.kind === 'rect' && i.fill === '#f4f4f5' && i.x >= scene.start && i.y > 0).map((i) => [Math.round((i.x - scene.start) / (seen.width / 7)), Math.round(i.width / (seen.width / 7)), i.height < 60]);
  assert.deepEqual(shades, [[5, 2, false], [0, 2, true]]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

const calls = (tab) => tab.evaluate(() => window.calls.filter((c) => c.name === 'links').map((c) => c.value.ids));
const preds = (tab) => tab.evaluate(() => ['B', 'C'].map((id) => window.store.get(id).preds.length));
/** The middle of the longest run of a link in client px. */
const onLink = (tab, id) =>
  tab.evaluate((id) => {
    const p = document.querySelector(`.fs-gantt-linkhits path[data-id="${id}"]`);
    const n = p.getAttribute('d').match(/-?[\d.]+/g).map(Number);
    let best = [0, 0, -1];
    for (let k = 0; k + 3 < n.length; k += 2) {
      const len = Math.abs(n[k + 2] - n[k]) + Math.abs(n[k + 3] - n[k + 1]);
      if (len > best[2]) best = [(n[k] + n[k + 2]) / 2, (n[k + 1] + n[k + 3]) / 2, len];
    }
    const m = p.getScreenCTM();
    return { x: m.a * best[0] + m.e, y: m.d * best[1] + m.f };
  }, id);

test('a link is chosen and deleted by pointer and by keyboard, one undo step each', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => void window.make({ linkSelection: true }));
  const { x, y } = await onLink(tab, 'C:0');
  await tab.mouse.click(x, y);
  assert.deepEqual(await calls(tab), [['C:0']]);
  assert.deepEqual(await tab.evaluate(() => window.gantt.getLinkSelection()), ['C:0']);
  assert.equal(await tab.locator('.fs-gantt-links path[data-selected]').count(), 1);
  await tab.keyboard.press('Delete');
  assert.deepEqual([await preds(tab), await calls(tab)], [[1, 0], [['C:0'], []]]);
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await preds(tab), [1, 1]);
  // From the keyboard: K steps through the links of the bar, Escape lets go.
  await tab.evaluate(() => void window.gantt.focusBar('B'));
  await tab.keyboard.press('k');
  await tab.keyboard.press('k');
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('k');
  assert.deepEqual((await calls(tab)).slice(2), [['B:0'], ['C:0'], [], ['B:0']]);
  await tab.keyboard.press('Delete');
  assert.deepEqual(await preds(tab), [0, 1]);
  // Read only keeps the choice and refuses the deletion.
  await tab.evaluate(() => (window.store.undo(), void window.gantt.update({ readOnly: true })));
  await tab.keyboard.press('k');
  await tab.keyboard.press('Delete');
  assert.deepEqual(await preds(tab), [1, 1]);
  assert.equal(await tab.locator('.fs-gantt-unlink').count(), 0);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the second of two links of one type between the same tasks stays the chosen one', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    void window.make({ linkSelection: true });
    const [first] = window.store.get('C').preds;
    window.store.transact((d) => d.update('C', { preds: [first, { ...first, lag: 1440 }] }));
  });
  await tab.evaluate(() => (window.gantt.setLinkSelection(['C:1']), window.gantt.focusBar('C')));
  // Any edit of the links, here another task's, reads the chosen ones again.
  await tab.evaluate(() => window.store.transact((d) => d.update('B', { preds: [] })));
  assert.deepEqual(await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(window.gantt.getLinkSelection()))))), ['C:1']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a finger chooses a link and deletes it with the button on it', { skip }, async () => {
  const tab = await open({ hasTouch: true });
  await tab.evaluate(() => void window.make({ linkSelection: true }));
  const { x, y } = await onLink(tab, 'B:0');
  await tab.touchscreen.tap(x, y);
  const { width, height } = await tab.locator('.fs-gantt-unlink').boundingBox();
  assert.ok(Math.min(width, height) >= 24, `the button is ${width} by ${height}`);
  await tab.locator('.fs-gantt-unlink').tap();
  assert.deepEqual([await preds(tab), await calls(tab)], [[0, 1], [['B:0'], []]]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
