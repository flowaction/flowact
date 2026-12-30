// The Gantt's selecting and opening on test/gantt-fixture: the shared rules of selection-open.mjs run on its two
// parts, the task grid row and the timeline bar, with a task that has no dates opening from its row. The Gantt's own
// actions a `preventDefault` has to stop are the task grid's cell editor and the split of a bar. Real mouse and
// keyboard input. Builds the fixture into a temp dir. Needs Chrome.
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';
import { selectionAndOpen } from './selection-open.mjs';

const skip = browserSkip();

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

/**
 * `query` is what the shared rules ask for; `page` the scenario, the undated one unless a check names another. `ids`
 * gives every row an Id cell carrying its record id, and `time` makes the date columns editable, so a double click
 * on one has an editor to open.
 */
async function open(query = '', page = 'case=unscheduled&ids&time') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}?${page}${query.replace('?', '&')}`);
  await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt') && !document.querySelector('.fs-gantt-right[aria-busy]'));
  tab.errors = errors;
  return tab;
}

selectionAndOpen({
  test,
  skip,
  open,
  view: {
    name: 'Gantt',
    engine: 'gantt',
    // A and B are scheduled, so both parts draw them; N has no dates and no duration, so only its row is drawn.
    ids: { a: 'A', b: 'B', missing: 'none-of-these' },
    parts: [
      {
        part: 'row',
        at: (id) => `[role=gridcell][data-row-id="${id}"]`,
        pick: 'Space',
        shown: () => [...document.querySelectorAll('[role=row][aria-selected=true]:not([hidden]) [data-row-id]')].map((c) => c.dataset.rowId),
        only: ['N'],
      },
      {
        part: 'item',
        at: (id) => `.fs-gantt-bar[data-id="${id}"]`,
        pick: 'Space',
        shown: () => [...document.querySelectorAll('.fs-gantt-bar[data-selected]')].map((b) => b.dataset.id),
      },
    ],
    builtIn: [
      {
        why: 'a double click on a date cell opens the cell editor',
        at: '[role=gridcell][data-row-id="A"] ~ [role=gridcell][aria-colindex="3"]',
        gesture: 'dblclick',
        shows: () => document.querySelectorAll('.fs-grid-editor').length,
        without: 1,
        prevented: 0,
      },
      {
        why: 'a double click on a bar opens the task detail dialog',
        page: 'case=unscheduled&ids&time&editor',
        at: '.fs-gantt-bar[data-id="A"]',
        gesture: 'dblclick',
        shows: () => document.querySelectorAll('dialog.fs-gantt-editor[open]').length,
        without: 1,
        prevented: 0,
      },
      {
        why: 'a double click in the gap of a split bar joins it',
        page: 'case=segments&ids',
        at: '.fs-gantt-bar[data-id="P"]',
        gesture: 'dblclick',
        shows: () => window.store.get('P').segments.length,
        without: 1,
        prevented: 2,
      },
    ],
  },
});
