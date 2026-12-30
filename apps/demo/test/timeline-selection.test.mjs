// The Timeline view's selecting and opening on timeline-view.html: the shared rules of selection-open.mjs on its lane
// items, and the view's own parts beside them. One record is drawn once per lane it is in, so a pick marks every box
// of it; the list of records with no dates and a "+K" list of collapsed items select and open too, with their own
// `part`. The shared rules run on a locked scenario, since the view's own action on a double click is the item editor
// in a modal dialog, which would make every element behind it inert for the key gesture of the same check; the
// `builtIn` entry opens the editable page for itself. Real mouse and keyboard input. Builds the demo. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { selectionAndOpen } from './selection-open.mjs';

const skip = browserSkip();

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}/timeline-view.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/**
 * `query` is what a check asks for, `page` its scenario. The default one gives every person one lane with two tasks
 * that do not overlap, so no item is collapsed under a "+K", and one task with no dates, so the list beside the lanes
 * holds exactly it. It is locked (`lock=all`), so no gesture of a check opens the editor; a check that wants the
 * editor passes its own scenario.
 */
async function open(query = '', page = 'tasks=20&people=10&lock=all') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}?${page}${query.replace('?', '&')}`);
  await tab.waitForFunction(() => window.timeline && document.querySelector('.fs-tl-item'));
  tab.errors = errors;
  return tab;
}

const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

selectionAndOpen({
  test,
  skip,
  open,
  view: {
    name: 'Timeline view',
    engine: 'timeline',
    ids: { a: 't0', b: 't1', missing: 'none-of-these' },
    // One part: a record is either in a lane or in the list of records with no dates, never in both, so the two
    // cannot draw the same set. The list and a "+K" list are checked below instead.
    parts: [
      {
        part: 'item',
        at: (id) => `.fs-tl-item[data-key="${id}"]`,
        pick: 'Space',
        shown: () => [...new Set([...document.querySelectorAll('.fs-tl-item[data-selected]')].map((e) => e.dataset.key))],
      },
    ],
    builtIn: [
      {
        why: 'a double click on an item opens its editor',
        page: 'tasks=20&people=10',
        at: '.fs-tl-item[data-key="t0"]',
        gesture: 'dblclick',
        shows: () => document.querySelectorAll('dialog[open]').length,
        without: 1,
        prevented: 0,
      },
    ],
  },
});

test('Timeline view selection: every lane box of one record carries the mark and tells it', { skip }, async () => {
  const tab = await open();
  // The same task to a second person, so it is drawn in two lanes.
  await tab.evaluate(() => window.store.transact((d) => d.update('t0', (r) => ({ ...r, who: [{ resource: 'p0' }, { resource: 'p1' }] }))));
  await frames(tab);
  const boxes = () => tab.evaluate(() => [...document.querySelectorAll('.fs-tl-item[data-key="t0"]')].map((e) => ({ marked: e.hasAttribute('data-selected'), label: e.getAttribute('aria-label') })));
  assert.equal((await boxes()).length, 2, 'two lanes draw it');
  await tab.evaluate(() => window.timeline.setSelection(['t0']));
  await frames(tab);
  assert.deepEqual((await boxes()).map((b) => b.marked), [true, true], 'both boxes are marked');
  assert.ok((await boxes()).every((b) => b.label.endsWith(', selected')), 'and both say so');
  await tab.evaluate(() => window.timeline.setSelection([]));
  await frames(tab);
  assert.deepEqual((await boxes()).map((b) => b.marked), [false, false], 'and both drop it');
  assert.ok((await boxes()).every((b) => !b.label.includes('selected')), 'and stop saying it');
  await close(tab);
});

test('Timeline view selection: a record with no dates selects from its list entry', { skip }, async () => {
  const tab = await open();
  await tab.click('.fs-tl-ud[data-undated="t13"]');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.selections.at(-1)), ['t13'], 'the entry reports it');
  const entry = () => tab.evaluate(() => { const e = document.querySelector('.fs-tl-ud[data-undated="t13"]'); return { marked: e.hasAttribute('data-selected'), label: e.getAttribute('aria-label') }; });
  assert.equal((await entry()).marked, true, 'and is marked');
  assert.ok((await entry()).label.endsWith(', selected'), 'and says so');
  // Space on the entry drops it again; Enter there still picks it up to schedule it.
  await tab.focus('.fs-tl-ud[data-undated="t13"]');
  await tab.keyboard.press('Space');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.selections.at(-1)), [], 'Space drops it');
  assert.equal((await entry()).marked, false, 'and the mark goes');
  await close(tab);
});

test('Timeline view open: a record with no dates opens as undated, with no start', { skip }, async () => {
  const tab = await open('?open');
  await tab.dblclick('.fs-tl-ud[data-undated="t13"]');
  await frames(tab);
  await tab.focus('.fs-tl-ud[data-undated="t13"]');
  await tab.keyboard.press('ControlOrMeta+Enter');
  await frames(tab);
  const opens = await tab.evaluate(() => window.opens);
  assert.equal(opens.length, 2, 'both gestures open it once');
  for (const o of opens) assert.deepEqual({ id: o.id, part: o.part, start: o.start }, { id: 't13', part: 'undated', start: undefined }, 'the entry says which record and that it has no box');
  assert.deepEqual(opens.map((o) => o.type), ['dblclick', 'keydown']);
  await close(tab);
});

test('Timeline view open: a "+K" list entry opens with the start of the box it stands for', { skip }, async () => {
  // Two lanes for 60 tasks, so items overlap past `maxStack` and the rest collapse under a "+K".
  const tab = await open('?open', 'tasks=60&people=2');
  await tab.click('.fs-tl-more');
  await tab.waitForFunction(() => document.querySelector('.fs-tl-pop .fs-item'));
  // Ctrl/Cmd+Enter only: a click on an entry picks that item up to move it and closes the list, so the second click
  // of a double click lands elsewhere and no double click reaches the entry.
  await tab.focus('.fs-tl-pop .fs-item');
  await tab.keyboard.press('ControlOrMeta+Enter');
  await frames(tab);
  const got = await tab.evaluate(() => window.opens.at(-1));
  assert.equal(got?.part, 'more', 'the entry opens as a "+K" entry');
  assert.equal(got.type, 'keydown');
  const want = await tab.evaluate((id) => {
    const raw = window.store.get(id).start;
    return Date.parse(raw.length === 10 ? `${raw}T00:00:00Z` : raw) / 60_000;
  }, got.id);
  assert.equal(got.start, want, 'with the wall minute the box it stands for starts at');
  assert.ok(got.name, 'and the record');
  await close(tab);
});

test('Timeline view selection: a box scrolled out of the lanes keeps its mark when it comes back', { skip }, async () => {
  const tab = await open('', 'tasks=400&people=60');
  await tab.evaluate(() => window.timeline.setSelection(['t0']));
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-tl-item[data-key="t0"][data-selected]').length), 1, 'marked before the scroll');
  await tab.evaluate(() => { document.querySelector('.fs-tl-grid').scrollTop = 4000; });
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-tl-item[data-key="t0"]').length), 0, 'its lane is not drawn down there');
  await tab.evaluate(() => { document.querySelector('.fs-tl-grid').scrollTop = 0; });
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-tl-item[data-key="t0"][data-selected]').length), 1, 'and it is marked again');
  assert.deepEqual(await tab.evaluate(() => window.selections), [], 'a redraw reports nothing');
  await close(tab);
});
