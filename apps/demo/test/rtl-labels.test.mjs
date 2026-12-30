// Labels cut with an ellipsis keep their own start: a left-to-right label in a dir="rtl" page shows its first letters
// at its left edge and the ellipsis at its right, and a right-to-left label in a left-to-right page shows its first
// letters at its right edge. Each truncating label of the timeline view, scheduler, Gantt load panel, grid (header,
// tree and plain cells), and Kanban board gets a long label and must overflow its box with its first letter inside the
// box, at the edge the label starts from. Builds the demo first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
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

/** Page pairs (LTR, RTL) and the selectors of the labels each one cuts with an ellipsis. */
const PAGES = [
  ['timeline-view.html', 'timeline-view-rtl.html', ['.fs-tl-item[data-shape=bar]', '.fs-tl-band', '.fs-tl-ud', '.fs-tl-row .fs-tl-name>span']],
  ['scheduler.html?events=200', 'scheduler-rtl.html?events=200', ['.fs-sched-ev[data-surface=days]>span:first-child', '.fs-sched-ev[data-surface=time][data-short]:not([data-recurring])>span:first-child']],
  ['scheduler.html?events=200&resources=6&view=resource-day', 'scheduler-rtl.html?events=200&resources=6&view=resource-day', ['.fs-sched-lrow .fs-sched-rname>span', '.fs-sched-ev[data-surface=timeline]>span:first-child']],
  ['gantt.html?tasks=40&resources=4', 'gantt-rtl.html?tasks=40&resources=4', ['.fs-gantt-name', '.fs-grid-label', '.fs-grid-tree>.fs-grid-text', '.fs-grid-body .fs-grid-cell:not(.fs-grid-tree)>.fs-grid-text']],
  ['grid.html', 'grid-rtl.html', ['.fs-grid-label', '.fs-grid-body .fs-grid-cell:not(.fs-grid-tree)>.fs-grid-text']],
  ['kanban.html?dates=1', 'kanban-rtl.html?dates=1', ['.fs-kb-label', '.fs-kb-date']],
];
/** Wider than the widest label box on these pages, an all-day event across the week. */
const LONG = { ltr: 'Quarterly planning review with every regional team lead '.repeat(6), rtl: 'סקירת תכנון רבעונית עם כל ראשי הצוותים האזוריים '.repeat(6) };

/** Gives the first label `sel` matches the long label of direction `text`; returns where its first letter is drawn. */
const measure = (page, sel, text) =>
  page.$eval(sel, (e, text) => {
    e.textContent = text;
    const r = document.createRange();
    r.setStart(e.firstChild, 0);
    r.setEnd(e.firstChild, 1);
    const c = r.getBoundingClientRect();
    const b = e.getBoundingClientRect();
    return { overflows: e.scrollWidth > e.clientWidth, width: c.width, fromLeft: c.left - b.left, fromRight: b.right - c.right, box: b.width };
  }, text);

for (const [ltrPage, rtlPage, selectors] of PAGES) {
  test(`an overflowing label keeps its first letters at its own start edge: ${rtlPage}, ${ltrPage}`, { skip }, async () => {
    for (const [path, text] of [[rtlPage, 'ltr'], [ltrPage, 'rtl']]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${base}/${path}`, { waitUntil: 'networkidle' });
      for (const sel of selectors) {
        await page.waitForSelector(sel, { state: 'attached' });
        const m = await measure(page, sel, LONG[text]);
        const where = `${sel} on ${path}, a ${text} label: ${JSON.stringify(m)}`;
        assert.ok(m.overflows, `${where}: the label overflows its box`);
        assert.ok(m.width > 0, `${where}: the first letter is drawn`);
        const [start, end] = text === 'ltr' ? [m.fromLeft, m.fromRight] : [m.fromRight, m.fromLeft];
        assert.ok(start > -0.5 && start <= 12 && end > 0, `${where}: the first letter sits inside the box, at its ${text === 'ltr' ? 'left' : 'right'} edge`);
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  });
}
