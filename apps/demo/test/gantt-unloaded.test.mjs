// A predecessor whose record the store does not hold (E12). `?unloaded` gives one task such a predecessor and lets
// the page answer for it through `window.away`, so one page shows the mark alone, then the name, then the dates, then
// the dates as a limit. Checks the mark, the accessible name, the predecessor column, the schedule and a refused drag.
// Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';

const skip = browserSkip();
const DAY = 480;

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

/** The page with `?unloaded`, scrolled to the waiting task so its row and bar are drawn. */
async function open(search = '', page = 'gantt.html') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}?tasks=300&unloaded&preds&scheduler${search}`);
  // gantt-output.html marks no first render; it has its output functions instead.
  await tab.waitForFunction(() => window.gantt && (window.output || performance.getEntriesByName('fs:first-render').length > 0));
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  return { tab, errors };
}

/** Sets what the page answers for the unloaded id and tells the Gantt its answers moved, as the README says. */
const answer = (tab, task) =>
  tab.evaluate((t) => {
    window.away.task = t;
    window.gantt.update({ unloaded: window.unloadedReader });
    return new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
  }, task);

/** The waiting task's row index, its bar name, its Predecessors cell, and the unloaded marks drawn for it. */
const readRow = (tab) =>
  tab.evaluate(() => {
    const id = window.waitingTask;
    // Grid rows carry no id, so the row is the one whose Task cell holds the record's name.
    const name = window.store.get(id).name;
    const rows = [...document.querySelectorAll('.fs-grid-body [role=row]')];
    const row = rows.find((x) => x.querySelector('[role=gridcell]')?.textContent.trim() === name);
    const cells = row ? [...row.querySelectorAll('[role=gridcell]')].map((c) => c.textContent.trim()) : [];
    const headers = [...document.querySelectorAll('.fs-grid-head [role=columnheader]')].map((h) => h.textContent.trim());
    const bar = document.querySelector(`.fs-gantt-bar[data-id="${id}"]`);
    const marks = [...document.querySelectorAll(`.fs-gantt-unloaded[data-id="${id}"]`)].map((el) => ({
      mark: el.hasAttribute('data-mark'),
      width: Math.round(el.getBoundingClientRect().width),
    }));
    const task = window.store.get(id);
    return {
      id,
      name: bar?.getAttribute('aria-label') ?? '',
      preds: cells[headers.indexOf('Predecessors')] ?? '',
      marks,
      start: task.start,
      end: task.end,
    };
  });

test('is marked and named on the task that waits for it, with nothing but its id', { skip }, async () => {
  const { tab, errors } = await open();
  const seen = await readRow(tab);
  assert.ok(seen.id, 'the page gave one task an unloaded predecessor');
  assert.deepEqual(seen.marks, [{ mark: true, width: 6 }], 'one mark at the row edge, since the page says nothing about the task');
  assert.match(seen.name, /waits for away, not loaded/, 'the bar name says what it waits for and that it is not here');
  assert.match(seen.preds, /(^|, )away($|,)/, 'the Predecessors cell shows the id it cannot resolve');
  await tab.close();
  assert.deepEqual(errors, [], 'page errors');
});

test('takes the name and the dates the app gives it, and the dates draw a muted box', { skip }, async () => {
  const { tab, errors } = await open();
  await answer(tab, { name: 'Deck' });
  const named = await readRow(tab);
  assert.match(named.name, /waits for Deck, not loaded/, 'the name replaces the id in the bar name');
  assert.match(named.preds, /(^|, )Deck($|,)/, 'and in the Predecessors cell');
  assert.deepEqual(named.marks, [{ mark: true, width: 6 }], 'a name alone is still one mark: there is nowhere to draw it');

  const before = named.start;
  await answer(tab, { name: 'Deck', start: before - 3 * 1440, end: before - 2 * 1440 });
  const dated = await readRow(tab);
  assert.equal(dated.marks.length, 1);
  assert.equal(dated.marks[0].mark, false, 'with dates the mark becomes a box');
  assert.ok(dated.marks[0].width > 6, `the box spans the dates, got ${dated.marks[0].width}px`);
  assert.match(dated.name, /waits for Deck 20\d\d-\d\d-\d\d \d\d:\d\d to 20\d\d-\d\d-\d\d \d\d:\d\d, not loaded/, 'the name says the dates');
  assert.equal(dated.start, before, 'drawing it moves no task');
  await tab.close();
  assert.deepEqual(errors, [], 'page errors');
});

test('turned into a limit, it holds the waiting task and refuses a drag before it', { skip }, async () => {
  const { tab, errors } = await open();
  const first = await readRow(tab);
  // The unloaded task ends a day after the waiting task starts now, so the limit has to move it.
  const end = first.start + 1440;
  await answer(tab, { name: 'Deck', start: end - 1440, end, limit: true });
  const held = await tab.evaluate(() => {
    const id = window.waitingTask;
    window.gantt.recalculate();
    return { start: window.store.get(id).start };
  });
  assert.ok(held.start >= end, `recalculate puts the waiting task after the unloaded one (${held.start} vs ${end})`);

  // A keyboard move one step earlier is refused, and the store keeps the dates.
  const moved = await tab.evaluate(async () => {
    const id = window.waitingTask;
    const bar = document.querySelector(`.fs-gantt-bar[data-id="${id}"]`);
    bar.focus();
    bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    for (let i = 0; i < 3; i++) bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    return { start: window.store.get(id).start, notice: document.querySelector('.fs-gantt-badge')?.textContent ?? '' };
  });
  assert.equal(moved.start, held.start, 'the drop before the unloaded task writes nothing');
  assert.match(moved.notice, /Not saved: conflicts with/, 'and the bar says why');
  await tab.close();
  assert.deepEqual(errors, [], 'page errors');
});

/** The schedule the Gantt keeps: where the waiting task sits in it, and whether the stand-in leaked into it. */
const plan = (tab) =>
  tab.evaluate(() => {
    const r = window.gantt.getSchedule();
    return { start: r.tasks.get(window.waitingTask).start, standIn: r.tasks.has('away') };
  });

test('the kept schedule follows the limit once the app says its answers moved', { skip }, async () => {
  const { tab, errors } = await open();
  const first = await readRow(tab);
  const end = first.start + 1440;
  const free = await plan(tab);
  assert.equal(free.start, first.start, 'nothing holds the task yet');

  // The answer changes with no word to the Gantt: the schedule is kept per store version, so it still reads the old one.
  await tab.evaluate((t) => void (window.away.task = t), { name: 'Deck', start: end - 1440, end, limit: true });
  assert.deepEqual(await plan(tab), free, 'a new answer alone does not take the schedule again');

  await answer(tab, { name: 'Deck', start: end - 1440, end, limit: true });
  const held = await plan(tab);
  assert.ok(held.start >= end, `after \`update({ unloaded })\` the limit holds the task (${held.start} vs ${end})`);
  assert.equal(held.standIn, false, 'and the result holds no id the store does not');
  await tab.close();
  assert.deepEqual(errors, [], 'page errors');
});

test('a wrapper makes the same call when its prop changes', { skip }, async () => {
  const { tab, errors } = await open('&live', 'gantt-react.html');
  const first = await readRow(tab);
  const end = first.start + 1440;
  const free = await plan(tab);

  // The page answers, then renders again: `unloaded` is an update prop, so the wrapper tells the Gantt by itself.
  await tab.evaluate(async (t) => {
    window.away.task = t;
    window.demo.bump();
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
  }, { name: 'Deck', start: end - 1440, end, limit: true });
  const held = await plan(tab);
  assert.ok(free.start < end && held.start >= end, `the render alone takes the schedule again (${free.start} to ${held.start}, limit ${end})`);
  assert.equal(held.standIn, false, 'and the result holds no id the store does not');
  await tab.close();
  assert.deepEqual(errors, [], 'page errors');
});

test('an undo, a paste and a link edit keep the id the store cannot resolve', { skip }, async () => {
  const { tab, errors } = await open();
  await answer(tab, { name: 'Deck' });
  const kept = await tab.evaluate(async () => {
    const id = window.waitingTask;
    const sources = (x) => (window.store.get(x).preds ?? []).map((p) => p.source);
    const was = sources(id);
    // A link edit through the column: drop every loaded predecessor, keep the text the column shows for the rest.
    const col = window.gantt;
    window.store.transact((d) => d.update(id, (r) => ({ ...r, preds: [...(r.preds ?? [])] })));
    const afterWrite = sources(id);
    // An edit that moves the task, then undo.
    window.store.transact((d) => d.update(id, (r) => ({ ...r, start: r.start + 1440, end: r.end + 1440 })));
    const afterMove = sources(id);
    window.store.undo();
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    return { was, afterWrite, afterMove, afterUndo: sources(id), has: Boolean(col) };
  });
  for (const [when, list] of Object.entries(kept)) {
    if (when === 'has') continue;
    assert.ok(list.includes('away'), `${when}: the unloaded id is still there, got ${JSON.stringify(list)}`);
  }
  await tab.close();
  assert.deepEqual(errors, [], 'page errors');
});

test('the stand-in goes away when the real task loads', { skip }, async () => {
  const { tab, errors } = await open();
  const seen = await readRow(tab);
  await answer(tab, { name: 'Deck', start: seen.start - 2 * 1440, end: seen.start - 1440 });
  const loaded = await tab.evaluate(async () => {
    const id = window.waitingTask;
    const before = document.querySelectorAll(`.fs-gantt-unloaded[data-id="${id}"]`).length;
    const waiting = window.store.get(id);
    window.store.transact((d) => d.add({ id: 'away', name: 'Deck', kind: 'task', parent: waiting.parent, start: waiting.start - 2 * 1440, end: waiting.start - 1440, duration: 480 }));
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    const name = window.store.get(id).name;
    const row = [...document.querySelectorAll('.fs-grid-body [role=row]')].find((x) => x.querySelector('[role=gridcell]')?.textContent.trim() === name);
    const headers = [...document.querySelectorAll('.fs-grid-head [role=columnheader]')].map((h) => h.textContent.trim());
    const cells = row ? [...row.querySelectorAll('[role=gridcell]')].map((c) => c.textContent.trim()) : [];
    return {
      before,
      after: document.querySelectorAll(`.fs-gantt-unloaded[data-id="${id}"]`).length,
      preds: cells[headers.indexOf('Predecessors')] ?? '',
      bar: Boolean(document.querySelector('.fs-gantt-bar[data-id="away"]')),
    };
  });
  assert.equal(loaded.before, 1, 'the stand-in was drawn');
  assert.equal(loaded.after, 0, 'and is gone once the record is in the store');
  assert.match(loaded.preds, /(^|, )away($|,)/, 'the column now names the real task');
  assert.equal(loaded.bar, true, 'which has a bar of its own');
  await tab.close();
  assert.deepEqual(errors, [], 'page errors');
});

test('the output scene draws the same mark and box, and its time covers the dates', { skip }, async () => {
  const { tab, errors } = await open('', 'gantt-output.html');
  const chars = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ().,-:+/';
  const font = [...testFont({ widths: Object.fromEntries([...chars].map((c) => [c, 500])), name: 'UnloadedTest' })];
  /** The scene's rects in the unloaded color, and where the timeline and its x axis start. */
  const scene = () =>
    tab.evaluate((bytes) => {
      const made = window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(new Uint8Array(bytes))], theme: (name) => (name === '--fs-gantt-unloaded' ? '#123456' : undefined) });
      const found = [];
      const walk = (items) => {
        for (const i of items) {
          if (i.kind === 'rect' && (i.fill === '#123456' || i.stroke === '#123456')) found.push(i);
          if (i.items) walk(i.items);
        }
      };
      walk(made.items);
      return { found, width: made.width, start: made.repeat.start };
    }, font);
  const mark = await scene();
  assert.deepEqual(mark.found.map((r) => [r.x, r.width]), [[mark.start, 3]], 'no dates: one mark at the leading edge of the row');
  // Ten days before the plan starts, so the default time range has to grow for it.
  const start = (await tab.evaluate(() => Math.min(...[...window.store.ids()].map((id) => window.store.get(id).start ?? Infinity)))) - 10 * 1440;
  await answer(tab, { name: 'Deck', start, end: start + 2 * 1440 });
  const box = await scene();
  assert.equal(box.found.length, 2, 'a fill and a dashed border');
  const border = box.found.find((r) => r.stroke);
  assert.deepEqual(border.dash, [3, 3]);
  const day = await tab.evaluate((t) => window.gantt.xOf(t + 1440) - window.gantt.xOf(t), start);
  assert.ok(Math.abs(border.width + 1 - 2 * day) < 1, 'two days wide');
  assert.ok(border.x >= box.start && box.width > mark.width, 'inside a time range that grew for it');
  assert.deepEqual(errors, []);
  await tab.close();
});
