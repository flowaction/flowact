// WCAG 1.3.2 for the views that recycle their row elements. Each scrolling view draws a window of its rows and
// reuses the elements of the rows that left, so the page order drifts from the screen order unless the view puts them
// back. The rule here is one: inside each element that holds them, the rows, cards or items follow the page in the
// order they are drawn, top to bottom and each line from its inline start, before a scroll and after every step of
// one, down and back up. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
/** The pages whose rows are recycled, and the Gantt, whose table is a grid of its own. */
const PAGES = ['grid.html', 'gantt.html', 'scheduler.html?view=agenda', 'kanban.html'];
/** What each page draws per row, the rows it is expected to draw, and the window height that makes it scroll. */
const ROWS = {
  'grid.html': ['.fs-grid-row', 20, 800],
  'gantt.html': ['.fs-grid-row', 20, 800],
  'scheduler.html?view=agenda': ['.fs-sched-agenda-row', 15, 800],
  'kanban.html': ['.fs-kb-card', 30, 800],
};
/** Scroll steps in px: down with an overlap, further, then back up in halves, which is what leaves rows out of order. */
const STEPS = [300, 300, -150, -150, 900, -450];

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

/**
 * Every pair of neighbors, in each element that holds rows, whose page order is not their screen order, as
 * `"<what came first> before <what is drawn first>"`. Hidden rows and rows with no box are left out: a reader
 * does not meet them.
 */
const outOfOrder = (tab, selector) =>
  tab.evaluate((sel) => {
    const rtl = (el) => getComputedStyle(el).direction === 'rtl';
    const holders = new Map();
    for (const el of document.querySelectorAll(sel)) {
      if (el.hidden || !el.getClientRects().length) continue;
      const box = el.getBoundingClientRect();
      const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24) || el.getAttribute('aria-rowindex') || '?';
      const row = { top: Math.round(box.top), start: Math.round(rtl(el.parentElement) ? -box.right : box.left), name };
      holders.get(el.parentElement)?.push(row) ?? holders.set(el.parentElement, [row]);
    }
    const bad = [];
    for (const rows of holders.values())
      for (let i = 1; i < rows.length; i++) {
        const [a, b] = [rows[i - 1], rows[i]];
        if (a.top > b.top || (a.top === b.top && a.start > b.start)) bad.push(`${a.name} before ${b.name}`);
      }
    return { bad, rows: [...holders.values()].reduce((n, rows) => n + rows.length, 0) };
  }, selector);

/** The nearest scrolling box over each row, which is the view's own scrollport, and scrolls it by `by` on both axes. */
const scrollBy = (tab, selector, by) =>
  tab.evaluate(
    ([sel, step]) => {
      const boxes = new Set();
      for (const el of document.querySelectorAll(sel))
        for (let p = el.parentElement; p; p = p.parentElement)
          if (p.scrollHeight > p.clientHeight + 4 || p.scrollWidth > p.clientWidth + 4) {
            boxes.add(p);
            break;
          }
      for (const box of boxes) box.scrollBy(step, step);
      return boxes.size;
    },
    [selector, by],
  );

for (const page of PAGES) {
  test(`${page}: row elements are in reading order, before and after a scroll`, { skip }, async () => {
    const [selector, least, height] = ROWS[page];
    const tab = await browser.newPage({ viewport: { width: 1280, height } });
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/${page}`, { timeout: 120_000 });
    await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 120_000 });
    await frames(tab);
    const first = await outOfOrder(tab, selector);
    assert.ok(first.rows >= least, `${page} draws ${first.rows} of ${selector}, fewer than the ${least} the test needs`);
    assert.deepEqual(first.bad, [], 'before a scroll');
    for (const step of STEPS) {
      assert.ok((await scrollBy(tab, selector, step)) > 0, `${page} has a scrolling box over ${selector}`);
      await frames(tab);
      await frames(tab);
      assert.deepEqual((await outOfOrder(tab, selector)).bad, [], `after ${step} px`);
    }
    assert.deepEqual(errors, []);
    await tab.close();
  });
}
