// Every view inside an open shadow root, on test/shadow-focus-fixture: keyboard, mouse and touch must reach it the
// way they reach it on a plain page. The same checks run in the page, so a failure on the shadow side alone names the
// boundary and not the gesture. The rules themselves are in shadow-focus.mjs. Builds the fixture first. Needs Chrome.
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';
import { shadowFocus } from './shadow-focus.mjs';

const skip = browserSkip();
const DAY = 1440;
/** The scene's first minute, 2026-12-28 08:00 UTC, as the gantt scene counts them. */
const START = Date.UTC(2026, 11, 28, 8) / 60_000;

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('shadow-focus-fixture'));
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** The record the innermost focused element belongs to. Runs in the page, so it takes its view's `box`. */
function focusedBox({ selector, attribute }) {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  const at = el?.closest(selector);
  return at ? (attribute ? at.getAttribute(attribute) : at.textContent.trim()).split('@')[0] : 'nothing';
}

const VIEWS = [
  {
    name: 'Gantt',
    scene: 'gantt',
    box: { selector: '.fs-gantt-bar', attribute: 'data-id' },
    at: (id) => `.fs-gantt-bar[data-id="${id}"]`,
    steps: ['ArrowDown', 'ArrowDown'],
    edit: ['Enter', 'ArrowRight', 'Enter'],
    wrote: () => window.store.get('c').start,
    before: START + 2 * DAY,
    after: START + 3 * DAY,
    opens: { id: 'a', part: 'item' },
  },
  {
    name: 'Scheduler',
    scene: 'scheduler',
    box: { selector: '.fs-sched-ev', attribute: 'data-key' },
    at: (id) => `.fs-sched-ev[data-key^="${id}@"]`,
    steps: ['ArrowRight', 'ArrowRight'],
    edit: ['Enter', 'ArrowDown', 'Enter'],
    wrote: () => window.store.get('c').start,
    before: '2026-12-30T09:00',
    after: '2026-12-30T09:15',
    opens: { id: 'a', part: 'item' },
    drag: { from: '.fs-sched-ev[data-key^="c@"]', to: '.fs-sched-ev[data-key^="a@"]', wrote: () => window.store.get('c').start, after: '2026-12-28T09:00' },
    tap: { shown: () => (window.shadow ?? document).querySelector('.fs-sched-dialog[open]') !== null },
  },
  {
    // Its boxes are rows, not cells: the edit rewrites the cell's own text, which would hide a lost focus.
    name: 'Grid',
    scene: 'grid',
    first: '2',
    third: '4',
    box: { selector: '[role=row]', attribute: 'aria-rowindex' },
    at: (row) => `.fs-grid-body [role=row][aria-rowindex="${row}"] [role=gridcell]`,
    steps: ['ArrowDown', 'ArrowDown'],
    edit: ['Z', 'Enter'],
    wrote: () => window.store.get('c').name,
    before: 'c',
    after: 'Z',
    opens: { id: 'a', part: 'row' },
  },
  {
    name: 'Kanban',
    scene: 'kanban',
    box: { selector: '.fs-kb-card', attribute: 'data-id' },
    at: (id) => `.fs-kb-card[data-id="${id}"]`,
    steps: ['ArrowDown', 'ArrowDown'],
    edit: ['Space', 'ArrowRight', 'Space'],
    wrote: () => window.store.get('c').status,
    before: 'todo',
    after: 'doing',
    opens: { id: 'a', part: 'card' },
    drag: { from: '.fs-kb-card[data-id="c"]', to: '.fs-kb-cell[aria-label^="Doing"]', wrote: () => window.store.get('c').status, after: 'doing' },
  },
  {
    name: 'Timeline view',
    scene: 'timeline-view',
    box: { selector: '.fs-tl-item', attribute: 'data-key' },
    at: (id) => `.fs-tl-item[data-key="${id}"]`,
    steps: ['ArrowRight', 'ArrowRight'],
    edit: ['Enter', 'ArrowRight', 'Enter'],
    wrote: () => window.store.get('c').start,
    before: '2026-12-30',
    after: '2026-12-31',
    opens: { id: 'a', part: 'item' },
    drag: { from: '.fs-tl-item[data-key="c"]', to: '.fs-tl-item[data-key="a"]', wrote: () => window.store.get('c').start, after: '2026-12-28' },
  },
  {
    // Arrow keys move a cursor inside the one element the plot is, so the boxes a keyboard user walks here are the
    // legend's buttons and Tab walks them. Toggling a series redraws the legend, which is where its focus goes.
    name: 'Chart',
    scene: 'chart',
    first: 'Design',
    third: 'Test',
    box: { selector: '.fs-plot-item' },
    at: (text) => `.fs-plot-item:has-text("${text}")`,
    steps: ['Tab', 'Tab'],
    edit: ['Enter'],
    wrote: () => (window.shadow ?? document).querySelectorAll('.fs-plot-item[aria-pressed=false]').length,
    before: 0,
    after: 1,
    noPressFocus: browserName() === 'webkit' && 'WebKit gives a button no focus on a mouse press, in the page too',
  },
  {
    name: 'Graph',
    scene: 'graph',
    box: { selector: '.fs-graph-node', attribute: 'data-id' },
    at: (id) => `.fs-graph-node[data-id="${id}"]`,
    steps: ['ArrowDown', 'ArrowDown'],
    edit: ['Enter', 'ArrowRight', 'Enter'],
    wrote: () => typeof window.store.get('c').x,
    before: 'undefined',
    after: 'number',
    opens: { id: 'a', part: 'node' },
  },
];

for (const view of VIEWS) {
  for (const shadow of [false, true]) {
    // A touch-capable context only where a check needs a finger: Firefox there reads a mouse press as a coarse
    // pointer, and a view that asks a coarse pointer to hold before it drags never starts the drag.
    const open = async ({ touch = false } = {}) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US', hasTouch: touch });
      const tab = await context.newPage();
      await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
      const errors = [];
      tab.on('pageerror', (e) => errors.push(e.message));
      await tab.goto(`${base}?view=${view.scene}${shadow ? '&shadow' : ''}`);
      await tab.waitForSelector(view.box.selector);
      tab.errors = errors;
      tab.done = () => context.close();
      return tab;
    };
    shadowFocus({ test, skip, open, where: shadow ? 'a shadow root' : 'the page', view: { first: 'a', third: 'c', focus: focusedBox, ...view } });
  }
}
