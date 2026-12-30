// Ctrl/Cmd+A on a focused Gantt bar (gantt.html, 10,000 tasks, autoSchedule on the store): it selects what the grid's
// Ctrl/Cmd+A selects (every task past the header filters, collapsed ones included), shows it on bars and grid rows, and
// a keyboard move then takes the whole selection. It does nothing in a keyboard edit and leaves the browser shortcut
// alone off the bars. The oracle for the save is the same edit applied in Node to a fresh store with its own
// autoSchedule. Real keyboard input. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createStore } from '../../../packages/data/src/index.ts';
import { shiftWork } from '../../../packages/gantt/src/edit.ts';
import { autoSchedule } from '../../../packages/scheduling/src/index.ts';
import { roundTo } from '../../../packages/timeline/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { calendar, fields, makeTasks, PROJECT_START } from '../src/gantt-scenario.ts';

const skip = browserSkip();

const DAY = { unit: 'day' };
const tasks = makeTasks(10_000);
const byId = new Map(tasks.map((t) => [t.id, t]));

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

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html${query}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  return tab;
}

const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
function oracle(write, n = 10_000) {
  const store = createStore({ getId: (r) => r.id, records: makeTasks(n) });
  autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar });
  store.transact(write);
  return store.ids().map((id) => store.get(id));
}
/** What the bars, grid rows, and live regions on screen show of the selection, and whether the page text got selected. */
const shown = (tab) =>
  tab.evaluate(() => {
    const bars = [...document.querySelectorAll('.fs-gantt-bar')];
    const on = bars.filter((b) => b.hasAttribute('data-selected'));
    return {
      bars: bars.length,
      selected: on.map((b) => b.dataset.id).sort(),
      named: on.every((b) => b.getAttribute('aria-label').endsWith(', selected')),
      rows: document.querySelectorAll('.fs-grid-body [role=row][aria-selected=true]').length,
      unselectedRows: document.querySelectorAll('.fs-grid-body [role=row][aria-selected=false]').length,
      said: [...document.querySelectorAll('[role=status]')].map((e) => e.textContent),
      pageText: window.getSelection().toString().length,
    };
  });

test('Ctrl/Cmd+A on a focused bar selects every task, as the grid does; Escape clears', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.gantt.focusBar('t4'));
  await tab.keyboard.press('ControlOrMeta+a');
  const all = await shown(tab);
  assert.ok(all.bars > 10 && all.selected.length === all.bars && all.named, `every drawn bar is selected and named so: ${JSON.stringify(all)}`);
  assert.ok(all.rows > 10 && all.unselectedRows === 0, `every grid row is aria-selected: ${JSON.stringify(all)}`);
  assert.ok(all.said.includes(`${tasks.length} rows selected`), `and every task, collapsed or scrolled out: ${all.said}`);
  assert.equal(all.pageText, 0, 'the page text is not selected');
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), 't4', 'focus stays on the bar');
  await tab.keyboard.press('Escape');
  assert.deepEqual((await shown(tab)).selected, [], 'Escape clears');
  await tab.close();
});

test('with a header filter Ctrl/Cmd+A on a bar selects the filtered tasks, the same set as the grid; a keyboard move takes them all', { skip }, async () => {
  // Task names share words across phases and projects: the first phase alone keeps the filtered bars on screen.
  const tab = await open('?tasks=12');
  await tab.evaluate(() => window.gantt.setColumnState({ ...window.gantt.getColumnState(), filters: { name: { kind: 'text', op: 'contains', value: 'a' } } }));
  const ids = makeTasks(12).filter((t) => t.name.includes('a')).map((t) => t.id).sort();
  await tab.evaluate(() => window.gantt.focusBar('t6'));
  await tab.keyboard.press('ControlOrMeta+a');
  const fromBar = await shown(tab);
  assert.deepEqual(fromBar.selected, ids);
  assert.equal(fromBar.rows, ids.length);
  assert.ok(fromBar.said.includes(`${ids.length} rows selected`), fromBar.said);

  await tab.keyboard.press('Escape');
  await tab.locator('.fs-grid-body [role=row]:not([hidden]) [role=gridcell]').nth(1).click();
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('ControlOrMeta+a');
  assert.deepEqual((await shown(tab)).selected, fromBar.selected, 'the grid Ctrl/Cmd+A selects the same tasks');

  await tab.evaluate(() => window.gantt.focusBar('t6'));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  const t = byId.get('t6');
  let edge = roundTo(DAY, t.start);
  let start = t.start;
  while (start === t.start) start = calendar.next((edge += 1440));
  const work = calendar.workBetween(t.start, start);
  assert.deepEqual(
    await records(tab),
    oracle((d) => {
      for (const id of ids) d.update(id, { start: shiftWork(calendar, byId.get(id).start, work), end: shiftWork(calendar, byId.get(id).end, work) });
    }, 12),
  );
  await tab.close();
});

test('in keyboard move, link, and progress mode Ctrl/Cmd+A selects nothing and the mode goes on; off the bars it stays the browser shortcut', { skip }, async () => {
  const tab = await open();
  for (const key of ['l', 'p']) {
    await tab.evaluate(() => window.gantt.focusBar('t4'));
    await tab.keyboard.press(key);
    const mode = await tab.locator('.fs-gantt-live').textContent();
    await tab.keyboard.press('ControlOrMeta+a');
    const during = await shown(tab);
    assert.deepEqual([during.selected, during.rows, during.pageText], [[], 0, 0], `${key} mode`);
    assert.equal(await tab.locator('.fs-gantt-live').textContent(), mode, `nothing announced in ${key} mode`);
    await tab.keyboard.press('Escape');
  }
  await tab.evaluate(() => window.gantt.focusBar('t4'));
  await tab.keyboard.press('Enter');
  const moving = await tab.locator('.fs-gantt-live').textContent();
  await tab.keyboard.press('ControlOrMeta+a');
  const during = await shown(tab);
  assert.deepEqual(during.selected, []);
  assert.equal(during.rows, 0);
  assert.equal(during.pageText, 0, 'the page text is not selected while a bar has focus');
  assert.equal(await tab.locator('.fs-gantt-live').textContent(), moving, 'nothing announced');
  const v = await tab.evaluate(() => window.store.version);
  await tab.keyboard.press('ArrowRight');
  assert.notEqual(await tab.locator('.fs-gantt-live').textContent(), moving, 'the move mode is still on and takes the arrow');
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => window.store.version), v, 'Escape cancels the move');

  await tab.evaluate(() => document.activeElement.blur());
  await tab.keyboard.press('ControlOrMeta+a');
  const off = await shown(tab);
  assert.deepEqual(off.selected, []);
  assert.ok(off.pageText > 0, 'the browser selected the page text');
  await tab.close();
});

// The same check in gantt-fixture.test.mjs, on the crew fixture, has three rows; this one runs where rows scroll, fold
// and filter.
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
test('scrolled, with a summary collapsed and under a header filter, a click selects its row and that bar alone, and each bar sits beside its own row', { skip }, async () => {
  const tab = await open();
  const view = () =>
    tab.evaluate(() => {
      const pane = document.querySelector('.fs-gantt-right').getBoundingClientRect();
      const head = document.querySelector('.fs-gantt-scale').getBoundingClientRect().bottom;
      const mid = (el) => {
        const b = el.getBoundingClientRect();
        return (b.top + b.bottom) / 2;
      };
      const bars = [...document.querySelectorAll('.fs-gantt-bar')].map((b) => ({ name: b.getAttribute('aria-label').split(',')[0], mid: mid(b), selected: b.hasAttribute('data-selected') }));
      return [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
        .filter((row) => row.getBoundingClientRect().top >= head && row.getBoundingClientRect().bottom <= pane.bottom - 20)
        .map((row) => {
          const box = row.getBoundingClientRect();
          const bar = bars.find((b) => b.mid > box.top && b.mid < box.bottom);
          return { index: row.getAttribute('aria-rowindex'), name: row.querySelector('.fs-grid-toggle + span')?.textContent, bar: bar?.name, barSelected: bar?.selected, selected: row.getAttribute('aria-selected') === 'true', focused: row.contains(document.activeElement) };
        });
    });
  const check = async (why) => {
    // Bars are drawn for the dates in view: start the view at the middle row's task.
    await tab.evaluate(() => {
      const rows = [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')];
      const name = rows[rows.length >> 1].querySelector('.fs-grid-toggle + span').textContent;
      const id = window.store.ids().find((id) => window.store.get(id).name === name);
      document.querySelector('.fs-gantt-right').scrollLeft = window.gantt.xOf(window.store.get(id).start) - 200;
    });
    await frames(tab);
    const rows = await view();
    assert.ok(rows.length > 10, `${why}: ${rows.length} rows in view`);
    for (const pick of [rows[1], rows[rows.length >> 1], rows.at(-2)]) {
      await tab.locator(`.fs-grid-body [role=row][aria-rowindex="${pick.index}"] .fs-grid-toggle + span`).click();
      await frames(tab);
      const now = await view();
      const paired = now.filter((r) => r.bar !== undefined);
      assert.ok(paired.length > 5, `${why}, ${pick.name}: ${paired.length} rows beside a bar`);
      for (const r of now) {
        const hit = r.name === pick.name;
        if (r.bar !== undefined) assert.equal(r.bar, r.name, `${why}, ${pick.name}: the bar beside row ${r.name}`);
        assert.deepEqual([r.selected, r.focused, r.bar === undefined ? hit : r.barSelected], [hit, hit, hit], `${why}, ${pick.name} clicked: row ${r.name}`);
      }
      assert.ok((await tab.evaluate(() => document.querySelectorAll('.fs-gantt-bar[data-selected]').length)) <= 1, 'one selected bar at most');
    }
  };
  await tab.evaluate(() => (document.querySelector('.fs-gantt-right').scrollTop = 40 * 32 + 13));
  await frames(tab);
  await check('scrolled 40.4 rows down');
  const summary = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row][aria-expanded=true]')].find((r) => r.getBoundingClientRect().top > 200)?.getAttribute('aria-rowindex'));
  await tab.locator(`.fs-grid-body [role=row][aria-rowindex="${summary}"] .fs-grid-toggle`).click();
  await frames(tab);
  assert.equal(await tab.locator(`.fs-grid-body [role=row][aria-rowindex="${summary}"]`).getAttribute('aria-expanded'), 'false');
  await check('a summary collapsed');
  const state = await tab.evaluate(() => window.gantt.getColumnState());
  await tab.evaluate((s) => window.demo.columnState(s), { ...state, filters: { name: { kind: 'text', op: 'contains', value: 'spec' } } });
  await frames(tab);
  await check('filtered to spec');
  await tab.close();
});
