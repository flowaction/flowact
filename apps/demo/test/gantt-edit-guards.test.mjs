// The Gantt's `readOnly` and `canDrop` on test/gantt-fixture: the shared rules of edit-guards.mjs on the `backward`
// scenario, plus the Gantt's own rules, that a locked task's grid cells take no editor, paste, fill or clear, and that
// `readOnly: true` takes the history keys while a locked record alone leaves them. `?block` refuses every drop that
// starts at or after Task D's own start, so dragging D later is refused and dragging it earlier is not. Real mouse and
// keyboard input. Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';
import { editGuards } from './edit-guards.mjs';
import { scenario } from './gantt-fixture/scenario.js';

const skip = browserSkip();
/** Task D has no link, so moving it moves nothing else. The line is a minute past its start: where it sits is
 * allowed, and every later place is refused. */
const BLOCK = scenario('backward').store.get('D').start + 1;
// A bar that is due is held to its due date, so a move to a later day writes nothing even once it is allowed. The
// stale-answer rule needs a refused place that writes, so it refuses from a day earlier on and drags there.
const BLOCK_BACK = scenario('backward').store.get('D').start - 1440;

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('gantt-fixture', { config: true });
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '', page = 'case=backward&ids') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}?${page}${query.replace('?', '&')}`);
  await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt') && !document.querySelector('.fs-gantt-right[aria-busy]'));
  tab.errors = errors;
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const bar = (id) => `.fs-gantt-bar[data-id="${id}"]`;

editGuards({
  test,
  skip,
  open,
  view: {
    name: 'Gantt',
    engine: 'gantt',
    // A heads the chain A > B > C; D hangs off nothing, so a drag of it writes one record.
    ids: { locked: 'A', free: 'D' },
    at: bar,
    // The grips that write the bar itself: its two resize edges, pseudo-elements the lock turns off, and the
    // progress grip (the scenario maps no progress field, so that one never shows here). The link handles are not
    // among them, since a link is written on the successor; the link test below checks they stay.
    handles: (id) => {
      const el = document.querySelector(`.fs-gantt-bar[data-id="${id}"]`);
      if (!el) return -1;
      const edges = ['::before', '::after'].filter((p) => getComputedStyle(el, p).content !== 'none').length;
      return edges + (document.querySelector('.fs-gantt-grip:not([hidden])') ? 1 : 0);
    },
    reach: (tab, id) => tab.hover(bar(id)),
    // One and a half days at the default 40 px a day, which snaps to a day earlier: an allowed place.
    drag: { dx: -60, dy: 0 },
    keys: { start: 'Enter', step: 'ArrowRight', commit: 'Enter' },
    live: '.fs-gantt-live',
    says: { locked: /Task A is read only/, blocked: /Task D cannot go here/ },
    refused: (id) => Boolean(document.querySelector(`.fs-gantt-bar[data-id="${id}"][data-refused]`)),
    block: { query: `block=${BLOCK}`, drag: { dx: 60, dy: 0 }, stale: { query: `block=${BLOCK_BACK}`, drag: { dx: -60, dy: 0 } } },
  },
});

test('Gantt read-only: a locked task takes no cell editor, clear or paste, and a free one still does', { skip }, async () => {
  // The timed scenario is the one with editable date cells; A and B are its two tasks with dates.
  const tab = await open('?lock=A', 'case=unscheduled&ids&time');
  /** Row `id`'s Start cell: the Id cell carries `data-row-id`, and Start is the column after it. */
  const start = (id) => `[role=gridcell][data-row-id="${id}"] ~ [role=gridcell][aria-colindex="3"]`;
  const editors = () => tab.evaluate(() => document.querySelectorAll('.fs-grid-editor').length);
  const locked = () => tab.evaluate(() => JSON.stringify(window.store.get('A')));
  const before = await locked();
  for (const [id, open] of [['A', 0], ['B', 1]]) {
    await tab.dblclick(start(id));
    await frames(tab);
    assert.equal(await editors(), open, `a double click on ${id}'s Start cell opens ${open} editor`);
    await tab.keyboard.press('Escape');
    await frames(tab);
    // Delete and paste both go through the same guard the editor does, so a locked row takes neither.
    await tab.focus(start(id));
    await tab.keyboard.press('Delete');
    await frames(tab);
    assert.equal(await editors(), open, `Delete on ${id}'s Start cell opens ${open} editor`);
    await tab.keyboard.press('Escape');
    await frames(tab);
    await tab.evaluate((selector) => {
      const data = new DataTransfer();
      data.setData('text/plain', '2026-12-01 08:00');
      document.querySelector(selector).dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    }, start(id));
    await frames(tab);
  }
  assert.equal(await locked(), before, 'the locked task is unchanged');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Gantt read-only: true takes the task grid history keys, and a locked record alone leaves them', { skip }, async () => {
  for (const [lock, undone] of [['all', false], ['A', true]]) {
    const tab = await open(`?lock=${lock}`);
    // One edit of a free task to have something to rewind. With every task locked there is none, so the store's
    // history is empty either way and only the Gantt's own guard decides.
    await tab.evaluate(() => window.store.transact((d) => d.update('D', (r) => ({ ...r, name: 'Edited' }))));
    await frames(tab);
    await tab.focus(`[role=gridcell][data-row-id="D"]`);
    await tab.keyboard.press('ControlOrMeta+z');
    await frames(tab);
    assert.equal(await tab.evaluate(() => window.store.get('D').name === 'Task D'), undone, `lock=${lock}: Ctrl/Cmd+Z ${undone ? 'rewinds' : 'does nothing'}`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('Gantt canDrop: a row drag asks about the parent it would change, and not about a reorder', { skip }, async () => {
  // The tree scenario: summary P over X, then A and B at the top level. Alt+ArrowRight puts A under P, which the
  // page refuses; Alt+ArrowDown swaps A and B, which keeps the parent and so is never asked about.
  const tab = await open('?blockParent=P', 'case=tree&ids');
  const parents = () => tab.evaluate(() => Object.fromEntries(window.store.ids().map((i) => [i, window.store.get(i).parent ?? null])));
  const asked = () => tab.evaluate(() => window.drops.map((d) => `${d.record}:${String(d.to.parent)}`));
  const before = await parents();
  await tab.focus(`[role=gridcell][data-row-id="A"]`);
  await tab.keyboard.press('Alt+ArrowRight');
  await frames(tab);
  assert.deepEqual(await parents(), before, 'the refused reparent writes nothing');
  assert.match(await tab.$eval('.fs-gantt-live', (e) => e.textContent), /Task A cannot go here/, 'and reads why');
  assert.deepEqual(await asked(), ['A:P'], 'the parent it would take is what canDrop was asked');

  // A reorder among siblings keeps the parent, so it is not asked and it still writes.
  await tab.keyboard.press('Alt+ArrowDown');
  await frames(tab);
  assert.deepEqual(await asked(), ['A:P'], 'a reorder asks nothing more');
  assert.deepEqual(await tab.evaluate(() => window.store.ids()), ['P', 'X', 'B', 'A'], 'and the reorder is written');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Gantt canDrop: a row dragged onto a refused parent is drawn refused and writes nothing', { skip }, async () => {
  const tab = await open('?blockParent=P', 'case=tree&ids');
  const before = await tab.evaluate(() => window.store.get('A').parent ?? null);
  const box = async (id) => tab.evaluate((i) => {
    const r = document.querySelector(`[role=gridcell][data-row-id="${i}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, id);
  const [from, onto] = [await box('A'), await box('X')];
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  // Onto the lower half of X, the last child of P: a drop there would make A a child of P too.
  await tab.mouse.move(onto.x, onto.y + 6, { steps: 6 });
  await frames(tab);
  assert.ok(await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-drop')].some((e) => !e.hidden && e.hasAttribute('data-refused'))), 'the drop line is drawn refused');
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.store.get('A').parent ?? null), before, 'and the drop writes nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Gantt read-only: a locked task may be a link predecessor and may not be a successor', { skip }, async () => {
  // A link is written on the successor's predecessors field, so that is the record the lock stops.
  const tab = await open('?lock=B', 'case=links&ids');
  const preds = (id) => tab.evaluate((i) => (window.store.get(i).preds ?? []).map((p) => p.source).sort().join(), id);
  assert.ok(await tab.evaluate(() => { document.querySelector('.fs-gantt-bar[data-id="B"]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); return true; }));
  await tab.hover('.fs-gantt-bar[data-id="B"]');
  await frames(tab);
  assert.ok(await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-handle')].some((h) => !h.hidden)), 'a locked bar keeps its link handles');

  // Keyboard: L from the locked B onto G writes G, which is open.
  const wasG = await preds('G');
  await tab.focus(bar('B'));
  await tab.keyboard.press('l');
  await frames(tab);
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowDown');
  await frames(tab);
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.notEqual(await preds('G'), wasG, 'a locked predecessor may start a link the open successor takes');

  // Keyboard: L from the open A onto the locked B is refused and says why.
  const wasB = await preds('B');
  await tab.focus(bar('A'));
  await tab.keyboard.press('l');
  await frames(tab);
  await tab.keyboard.press('ArrowDown');
  await frames(tab);
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal(await preds('B'), wasB, 'a locked successor takes no link');
  assert.match(await tab.$eval('.fs-gantt-live', (e) => e.textContent), /Task B is read only/, 'and reads why');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Gantt read-only: a move that would push a locked task writes nothing and names it', { skip }, async () => {
  // The links scenario runs forward, so moving A later pushes every task after it. B is locked, and autoSchedule
  // would write it in the same transaction as A.
  const tab = await open('?lock=B', 'case=links&ids');
  const all = () => tab.evaluate(() => Object.fromEntries(window.store.ids().map((i) => [i, [window.store.get(i).start, window.store.get(i).end]])));
  const before = await all();
  await tab.focus(bar('A'));
  await tab.keyboard.press('Enter');
  await frames(tab);
  await tab.keyboard.press('ArrowRight');
  await frames(tab);
  await tab.evaluate(() => new Promise((r) => setTimeout(r, 250)));
  assert.match(await tab.$eval('.fs-gantt-live', (e) => e.textContent), /Task B is read only/, 'the step reads which locked task the schedule would push');
  assert.ok(await tab.evaluate(() => Boolean(document.querySelector('.fs-gantt-bar[data-id="A"][data-refused]'))), 'and the bar is drawn refused while the move runs');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual(await all(), before, 'the save writes nothing, not even the open task');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Gantt read-only: a grid edit that would push a locked task writes nothing and names it', { skip }, async () => {
  // A cell edit reaches the scheduler the same way a drag does. `?time` gives the links scenario editable date
  // cells; pasting a later start on A would move every task after it, B among them.
  // The real clipboard, not a synthesised event: Firefox hands a built `DataTransfer` no text, so a synthetic
  // paste would write nothing there and the test would pass for the wrong reason.
  const paste = async (tab) => {
    await tab.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await tab.evaluate(() => navigator.clipboard.writeText('2026-12-01 08:00'));
    await tab.click(`[role=gridcell][data-row-id="A"] ~ [role=gridcell][aria-colindex="3"]`);
    await tab.keyboard.press('ControlOrMeta+v');
    await frames(tab);
  };
  const all = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((i) => [i, [window.store.get(i).start, window.store.get(i).end]])));

  const locked = await open('?lock=B', 'case=links&ids&time');
  const before = await all(locked);
  await paste(locked);
  assert.deepEqual(await all(locked), before, 'the paste writes nothing, not even the open cell it was pasted on');
  assert.match(await locked.$eval('.fs-grid-live', (e) => e.textContent), /Task B is read only/, 'and the grid reads which locked task the schedule would push');
  assert.deepEqual(locked.errors, []);
  await locked.close();

  // The same paste with nothing locked moves A and the tasks after it, so the refusal above is the lock's doing.
  const free = await open('', 'case=links&ids&time');
  const was = await all(free);
  await paste(free);
  await free.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  await frames(free);
  const now = await all(free);
  assert.ok(Object.keys(now).filter((i) => String(now[i]) !== String(was[i])).length > 1, 'with no lock the paste moves A and its successors');
  assert.deepEqual(free.errors, []);
  await free.close();
});

test('Gantt read-only: a link or a split that would push a locked task writes nothing and names it', { skip }, async () => {
  // Every edit this view makes meets in `save`, so the check sits there once. A link writes only its successor, but
  // the schedule then moves that successor's own successors: linking B to C, both open, pushes the locked E.
  const all = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((i) => [i, [window.store.get(i).start, window.store.get(i).end, (window.store.get(i).preds ?? []).map((p) => p.source).join()]])));
  const tab = await open('?lock=E', 'case=links&ids');
  const before = await all(tab);
  await tab.focus(bar('B'));
  await tab.keyboard.press('l');
  await frames(tab);
  await tab.keyboard.press('ArrowDown');
  await frames(tab);
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual(await all(tab), before, 'the link writes nothing, not even the open successor it is written on');
  assert.match(await tab.$eval('.fs-gantt-live', (e) => e.textContent), /Task E is read only/, 'and names the locked task the schedule would push');

  // The same link with nothing locked is written and moves the tasks after it, so the refusal is the lock's doing.
  const free = await open('', 'case=links&ids');
  const was = await all(free);
  await free.focus(bar('B'));
  await free.keyboard.press('l');
  await frames(free);
  await free.keyboard.press('ArrowDown');
  await frames(free);
  await free.keyboard.press('Enter');
  await free.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  await frames(free);
  const now = await all(free);
  assert.ok(Object.keys(now).filter((i) => String(now[i]) !== String(was[i])).length > 1, 'with no lock the link is written and moves the tasks after it');
  assert.deepEqual(tab.errors, []);
  assert.deepEqual(free.errors, []);
  await tab.close();
  await free.close();
});
