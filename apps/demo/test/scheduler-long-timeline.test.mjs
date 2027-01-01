// The resource timeline over longer times (`resource-two-weeks`, `resource-month`, and `resource-period` with
// `SchedulerOptions.resourcePeriod`): its cells and header rows, recurring events, folded groups and totals, a drag, the
// keys and a touch drag, working time, and 200 resources over a month. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const DAY = 86_400_000;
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
  const tab = await browser.newPage({ viewport: { width: 1280, height: 700 } });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.scheduler?.getRange() && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  return tab;
}
/** The header cells in screen order: the row over them, then the cells. */
const header = (tab) =>
  tab.evaluate(() => {
    const row = (sel) => [...document.querySelectorAll(sel)].map((t) => t.textContent);
    return { upper: row('.fs-sched-tick.fs-sched-up'), cells: row('.fs-sched-tick:not(.fs-sched-up)'), title: document.querySelector('.fs-toolbar-title').textContent };
  });
const buttons = (tab) => tab.$$eval('.fs-seg-item[data-view]', (l) => l.map((b) => b.textContent));
const record = (tab, id) => tab.evaluate((i) => window.store.get(i), id);
/** A drawn event that does not repeat and is one person's, in the middle of the pane, with its box. */
const single = (tab) =>
  tab.evaluate(() => {
    const pane = document.querySelector('.fs-sched-main :is([role=grid], [role=treegrid])').getBoundingClientRect();
    for (const e of document.querySelectorAll('.fs-sched-ev')) {
      const id = e.dataset.key?.split('@')[0];
      const r = window.store.get(id);
      const b = e.getBoundingClientRect();
      if (r && !r.rrule && !r.allDay && r.assignees?.length === 1 && b.left > pane.left + 260 && b.right < pane.right - 120 && b.top > pane.top + 80 && b.bottom < pane.bottom - 60) return { id, x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }
  });

test('two weeks, a month and a range of the app: cells, header rows, title and steps', { skip }, async () => {
  const tab = await open('scheduler.html?events=60&resources=6&days=28&view=resource-month&cells=10,hour,6');
  const shown = await buttons(tab);
  assert.ok(shown.includes('Resource month') && shown.includes('Resource period') && !shown.includes('Resource 2 weeks'), String(shown));
  const month = await header(tab);
  assert.deepEqual([month.title, month.upper, month.cells.length, month.cells[0], month.cells[30]], ['March 2026', [], 31, 'Sun 1', 'Tue 31']);

  await tab.evaluate(() => window.scheduler.setView('resource-two-weeks'));
  const two = await header(tab);
  assert.deepEqual([two.cells.length, two.cells[0], two.cells[13]], [14, 'Mon 16', 'Sun 29']);
  await tab.click('button[aria-label="Next 2 weeks"]');
  assert.equal((await header(tab)).cells[0], 'Mon 30');

  await tab.evaluate(() => {
    window.scheduler.setView('resource-period');
    window.scheduler.setDate(Date.UTC(2026, 2, 16));
  });
  const own = await header(tab);
  assert.deepEqual([own.upper.length, own.cells.length], [10, 40]);
  assert.match(own.upper[0], /16/);
  assert.match(own.cells[1], /6\sAM/u);
  const [cell, lane] = await tab.evaluate(() => [document.querySelector('.fs-sched-tick:not(.fs-sched-up)').offsetWidth, document.querySelector('.fs-sched-lane').offsetWidth]);
  assert.ok(cell >= 40 && Math.abs(lane - 40 * cell) < 41, `${cell} px cells in ${lane} px`);
  await tab.click('button[aria-label="Next period"]');
  assert.match((await header(tab)).upper[0], /26/);
  assert.deepEqual(tab.errors, []);
  await tab.close();

  const week = await open('scheduler.html?events=10&resources=6&view=resource-week');
  assert.ok(!(await buttons(week)).some((b) => /^Resource (2 weeks|month|period)$/.test(b)), 'a screen that names none of the three keeps its buttons');
  await week.close();
});

test('a month draws every occurrence, shades time off, folds a group into totals, and moves an event by drag and by key', { skip }, async () => {
  const tab = await open('scheduler.html?events=90&resources=9&teams=2&days=28&view=resource-month&fill=1');
  const series = await tab.evaluate(() => {
    const r = window.store.ids().map((i) => window.store.get(i)).find((e) => e.rrule === 'FREQ=WEEKLY;BYDAY=TU,TH' && e.assignees?.length === 1);
    return { id: r.id, drawn: new Set([...document.querySelectorAll('.fs-sched-ev')].map((e) => e.dataset.key).filter((k) => k.startsWith(`${r.id}@`))).size };
  });
  assert.ok(series.drawn >= 4, `${series.id}: ${series.drawn} occurrences in the month`);
  assert.ok((await tab.$$('.fs-sched-lane .fs-sched-shade')).length > 0, 'weekends of people with hours are shaded');

  await tab.click('.fs-sched-fold:has-text("Team 1")');
  await frames(tab);
  const totals = await tab.$$eval('.fs-sched-lrow[aria-expanded=false] .fs-sched-total', (l) => l.map((t) => Number(t.firstChild.textContent)));
  assert.ok(totals.length > 7 && totals.every((n) => n > 0), `a total per day of the month: ${totals}`);

  const ev = await single(tab);
  const was = await record(tab, ev.id);
  const dayPx = await tab.$eval('.fs-sched-tick', (t) => t.getBoundingClientRect().width);
  const tx = await tab.evaluate(() => window.txLog.length);
  await tab.mouse.move(ev.x, ev.y);
  await tab.mouse.down();
  await tab.mouse.move(ev.x + 2 * dayPx, ev.y, { steps: 6 });
  await tab.mouse.up();
  await frames(tab);
  assert.equal((await record(tab, ev.id)).start, was.start + 2 * DAY, 'two cells are two days');
  assert.equal(await tab.evaluate(() => window.txLog.length), tx + 1, 'one undo step');

  await tab.focus(`.fs-sched-ev[data-key^="${ev.id}"]`);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal((await record(tab, ev.id)).start, was.start + DAY, 'a key moves a day');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a press on a fold button leaves a month where it is scrolled', { skip }, async () => {
  const tab = await open('scheduler.html?events=40&resources=12&teams=2&view=resource-month');
  const left = () => tab.evaluate(() => document.querySelector('.fs-sched-main [role=treegrid]').scrollLeft);
  await tab.evaluate(() => void (document.querySelector('.fs-sched-main [role=treegrid]').scrollLeft = 300));
  await frames(tab);
  const from = await left();
  assert.ok(from > 0);
  await tab.click('.fs-sched-fold');
  await frames(tab);
  assert.equal(await left(), from);
  await tab.close();
});

test('cells of six hours: a short bar moves, not resizes, by a touch drag in its middle', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open('scheduler.html?events=40&resources=6&view=resource-period&cells=10,hour,6');
  const cdp = await tab.context().newCDPSession(tab);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await frames(tab);
  const ev = await single(tab);
  const was = await record(tab, ev.id);
  const cellPx = await tab.$eval('.fs-sched-tick:not(.fs-sched-up)', (c) => c.getBoundingClientRect().width);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: ev.x, y: ev.y }] });
  await tab.waitForTimeout(700);
  for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: ev.x + (cellPx * k) / 8, y: ev.y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await frames(tab);
  const moved = (await record(tab, ev.id)).start - was.start;
  assert.ok(Math.abs(moved - 6 * 3_600_000) <= 15 * 60_000, `one cell is six hours: ${moved / 3_600_000}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('200 resources over a month scroll without a long frame', { skip }, async (t) => {
  const tab = await open('scheduler.html?events=2000&resources=200&days=28&view=resource-month&calendar=1');
  const spent = await tab.evaluate(async () => {
    const at = performance.now();
    window.scheduler.setView('resource-day');
    window.scheduler.setView('resource-month');
    document.querySelector('.fs-sched-lane').getBoundingClientRect();
    const draw = performance.now() - at;
    const pane = document.querySelector('.fs-sched-main :is([role=grid], [role=treegrid])');
    const gaps = [];
    let last = performance.now();
    for (let i = 0; i < 60; i++) {
      pane.scrollTop += 120;
      await new Promise((r) => requestAnimationFrame(r));
      gaps.push(performance.now() - last);
      last = performance.now();
    }
    return { draw, worst: Math.max(...gaps), mounted: document.querySelectorAll('.fs-sched-lrow:not([hidden])').length };
  });
  t.diagnostic(`draw ${Math.round(spent.draw)} ms, worst scroll frame ${Math.round(spent.worst)} ms, ${spent.mounted} rows mounted`);
  assert.ok(spent.draw < 1500 && spent.worst < 250, JSON.stringify(spent));
  assert.ok(spent.mounted < 60, `${spent.mounted} of 201 rows mounted`);
  await tab.close();
});

for (const page of ['react', 'vue', 'svelte', 'angular']) {
  test(`${page}: resourcePeriod reaches the view`, { skip }, async () => {
    const tab = await open(`scheduler-${page}.html?events=20&resources=4&view=resource-period&cells=28,week`);
    const { upper, cells } = await header(tab);
    assert.deepEqual([upper, cells], [['March 2026', 'April 2026'], ['Mar 16', 'Mar 23', 'Mar 30', 'Apr 6']]);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}
