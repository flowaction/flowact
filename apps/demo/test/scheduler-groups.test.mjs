// Resource groups in the Scheduler's resource timeline (`?teams=N`, `SchedulerResources.parent`): rows of their own
// heights, totals on the parent, folding by the button and by keys, and folding and dragging with 1,000 resources.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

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
async function open(page, width = 1280) {
  // With touch on, Firefox sends no pointer events for the mouse.
  const tab = await browser.newPage({ viewport: { width, height: 700 }, hasTouch: browserName() === 'chromium' });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.scheduler?.getRange() && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  return tab;
}
const rows = (tab) =>
  tab.$$eval('.fs-sched-lrow:not([hidden])', (list) => list.map((r) => ({ name: r.querySelector('[role=rowheader]').textContent, level: r.getAttribute('aria-level'), open: r.getAttribute('aria-expanded'), row: Number(r.querySelector('.fs-sched-lane').dataset.row), top: r.getBoundingClientRect().top, bottom: r.getBoundingClientRect().bottom, inner: Math.max(0, ...[...r.querySelectorAll('.fs-sched-ev')].map((e) => e.getBoundingClientRect().bottom)) })));
const names = async (tab) => (await rows(tab)).map((r) => r.name);
const totals = (tab, name) => tab.$$eval('.fs-sched-lrow:not([hidden])', (list, n) => [...list.find((r) => r.querySelector('[role=rowheader]').textContent === n).querySelectorAll('.fs-sched-total')].map((t) => Number(t.firstChild.textContent)), name);
const fold = (tab, name) => tab.click(`.fs-sched-fold:has-text("${name}")`);
const log = (tab) => tab.evaluate(() => window.navLog.filter((l) => /^collapsed /.test(l)));

test('rows fit their own events, a parent totals what is under it, and folding keeps the total', { skip }, async () => {
  const tab = await open('scheduler.html?events=40&resources=6&teams=2&view=resource-week');
  const all = await rows(tab);
  assert.equal(all.length, 9, 'Unassigned, two teams, six people');
  assert.deepEqual([all[1].name, all[1].level, all[1].open, all[2].level, all[2].open], ['Team 1', '1', 'true', '2', null]);
  assert.ok(new Set(all.map((r) => Math.round(r.bottom - r.top))).size > 1, 'rows differ in height');
  for (const [i, r] of all.entries()) {
    assert.ok(r.inner <= r.bottom, `${r.name}: its events fit`);
    if (i) assert.ok(Math.abs(r.top - all[i - 1].bottom) < 1, `${r.name}: no gap over it`);
  }
  const counted = await tab.evaluate(() => {
    const team = new Set(window.resources.ids().filter((id) => window.resources.get(id).team === 't0'));
    const { from, to } = window.scheduler.getRange();
    return window.store.ids().map((i) => window.store.get(i)).filter((e) => e.start < to && e.end > from && (e.assignees ?? []).some((a) => team.has(a.resource))).length;
  });
  const before = await totals(tab, 'Team 1');
  assert.ok(before.reduce((a, b) => a + b, 0) >= counted && counted > 0, `each of the ${counted} events counts in its days`);

  await fold(tab, 'Team 1');
  await frames(tab);
  assert.equal((await rows(tab)).length, 6);
  assert.equal((await rows(tab))[1].open, 'false');
  assert.deepEqual(await totals(tab, 'Team 1'), before, 'the total stays');
  assert.equal(await tab.$$eval('.fs-sched-lane[data-row="0"] .fs-sched-ev', (l) => l.length), await tab.evaluate(() => { const { from, to } = window.scheduler.getRange(); return window.store.ids().map((i) => window.store.get(i)).filter((e) => !(e.assignees ?? []).length && e.start < to && e.end > from).length; }), 'a folded event does not show as unassigned');

  // Keys: from the slot of a person, Minus folds the group it is in and Plus opens it.
  await tab.focus('.fs-sched-slot');
  assert.match(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), /Team 1/, 'the slot is in the row that was folded');
  await tab.keyboard.press('+');
  await frames(tab);
  assert.equal((await rows(tab)).length, 9);
  await tab.keyboard.press('ArrowDown');
  assert.match(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), new RegExp((await names(tab))[2]));
  await tab.keyboard.press('-');
  await frames(tab);
  assert.equal((await rows(tab)).length, 6);
  assert.match(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), /Team 1/, 'focus goes to the group');
  assert.deepEqual(await log(tab), ['collapsed t0', 'collapsed ', 'collapsed t0']);
  await tab.evaluate(() => window.scheduler.setCollapsed('t1', true));
  await frames(tab);
  assert.deepEqual([(await rows(tab)).length, (await log(tab)).length, await tab.evaluate(() => window.scheduler.isCollapsed('t1'))], [3, 3, true], 'the method folds and reports nothing');
  // The whole state as saved data: back in, it shows the same rows, and an id of a team not loaded yet is kept.
  const saved = await tab.evaluate(() => JSON.stringify(window.scheduler.getCollapsed()));
  assert.equal(saved, '{"ids":["t0","t1"]}');
  await tab.evaluate(() => window.scheduler.setCollapsed({ ids: ['later'] }));
  await frames(tab);
  assert.deepEqual([(await rows(tab)).length, await tab.evaluate(() => window.scheduler.getCollapsed().ids)], [9, ['later']]);
  await tab.focus('.fs-sched-slot');
  await tab.keyboard.press('ArrowDown');
  const held = await tab.evaluate(() => document.activeElement.getAttribute('aria-label'));
  await tab.evaluate((s) => window.scheduler.setCollapsed(JSON.parse(s)), saved);
  await frames(tab);
  assert.equal((await rows(tab)).length, 3);
  assert.doesNotMatch(held, /Team/, 'the slot was in the row of a person');
  assert.match(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), /Team 1/, 'focus goes to the group that hides its row');
  assert.equal((await log(tab)).length, 3);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('1,000 resources fold and take a drag to another row', { skip }, async () => {
  const tab = await open('scheduler.html?events=1000&resources=1000&teams=20&view=resource-week&folded=t0&fill=1');
  assert.deepEqual((await names(tab)).slice(1, 3), ['Team 1', 'Team 2'], 'folded at the start');
  const spent = await tab.evaluate(() => {
    const at = performance.now();
    window.scheduler.setCollapsed('t1', true);
    window.scheduler.setCollapsed('t1', false);
    return performance.now() - at;
  });
  assert.ok(spent < 1000, `two folds took ${Math.round(spent)} ms`);
  // Down among rows of other heights: a drag to the row under the pointer assigns that very resource.
  await tab.$eval('[role=treegrid]', (g) => (g.scrollTop = 9_000));
  await frames(tab);
  await frames(tab);
  const seen = (await rows(tab)).filter((r) => r.top > 200 && r.bottom < 750);
  // One event that does not repeat, as an occurrence of a series first asks which ones to move.
  const ev = await tab.evaluate((shown) => {
    for (const e of document.querySelectorAll('.fs-sched-ev')) {
      const id = e.dataset.key.split('@')[0];
      const row = Number(e.dataset.row);
      if (shown.includes(row) && window.store.get(id) && !window.store.get(id).rrule) return { id, row, ...e.getBoundingClientRect().toJSON() };
    }
  }, seen.map((r) => r.row));
  const to = seen.find((r) => r.level === '2' && Math.abs(r.row - ev.row) > 2);
  await tab.mouse.move(ev.x + ev.width / 2, ev.y + 5);
  await tab.mouse.down();
  await tab.mouse.move(ev.x + ev.width / 2, to.top + 8, { steps: 5 });
  await tab.mouse.up();
  await frames(tab);
  const now = await tab.evaluate((id) => window.store.get(id).assignees.map((a) => window.resources.get(a.resource).name), ev.id);
  assert.ok(now.includes(to.name), `${now} holds ${to.name}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`${fw}: the wrapper passes the groups`, { skip }, async () => {
    const tab = await open(`scheduler-${fw}.html?events=20&resources=6&teams=2&view=resource-week`);
    await fold(tab, 'Team 1');
    await frames(tab);
    assert.equal((await rows(tab)).length, 6);
    assert.deepEqual(await log(tab), ['collapsed t0']);
    await tab.evaluate(() => window.demo.collapsed({ ids: ['t1'] }));
    await frames(tab);
    assert.deepEqual([(await rows(tab)).map((r) => r.open), await tab.evaluate(() => window.scheduler.getCollapsed())], [[null, 'true', null, null, null, 'false'], { ids: ['t1'] }], 'the prop folds exactly these');
    assert.equal((await log(tab)).length, 1, 'and reports nothing');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
