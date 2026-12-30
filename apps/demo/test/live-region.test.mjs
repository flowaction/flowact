// WCAG 4.1.3 for a message a view has to say twice in a row. Writing the same text into a live region again is a
// new text node in every engine, but a reader that compares it with what it last read says nothing, so the second
// one has to differ. Each view here is driven to say one thing twice over: the text reaches the region both times,
// both say the same to a reader, and the two are not the same string. Needs Chrome (CHROME_PATH or the macOS
// default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const PAGES = ['gantt.html', 'scheduler.html', 'kanban.html', 'timeline-view.html', 'graph.html', 'chart-plot-zoom.html'];
/**
 * Per page: the view's live region, the element whose key presses it takes, and the keys. A Gantt holds a grid,
 * whose live region comes first in the page, so the regions are named and not looked up by role under the root. Each run ends with the view
 * saying one thing at least twice in a row, because the key stops doing anything: a zoom or a preset at its end, or a
 * keyboard move at the edge of the view. Grid is in `grid-touch.test.mjs`, where the measurement that found this began.
 */
const RUNS = {
  'gantt.html': ['.fs-gantt-live', '.fs-gantt-bar', ['-', '-', '-', '-', '-', '-', '-']],
  'scheduler.html': ['.fs-sched [role=status]', '.fs-sched-ev', ['Enter', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']],
  'kanban.html': ['.fs-kb [role=status]', '.fs-kb-card', [' ', 'ArrowUp', 'ArrowUp', 'ArrowUp']],
  'timeline-view.html': ['.fs-tl [role=status]', '.fs-tl-item', ['-', '-', '-', '-', '-']],
  'graph.html': ['.fs-graph-live', '.fs-graph', ['-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-']],
  'chart-plot-zoom.html': ['.fs-chart-live', '.fs-plot svg:not(.fs-icon)', ['-', '-', '-', '-']],
};
/** The one character a repeated message carries so a reader takes it for a new one. */
const MARK = '\u200B';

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

for (const page of PAGES) {
  test(`${page}: the same message twice reaches the live region as two texts a reader tells apart`, { skip }, async () => {
    const [where, target, keys] = RUNS[page];
    const tab = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/${page}`, { timeout: 120_000 });
    await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 120_000 });
    await frames(tab);
    await tab.evaluate((sel) => {
      const region = document.querySelector(sel);
      if (!region) throw new Error(`no live region at ${sel}`);
      window.said = [];
      new MutationObserver(() => window.said.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
    }, where);
    await tab.focus(target);
    for (const key of keys) {
      await tab.keyboard.press(key);
      await frames(tab);
    }
    const said = await tab.evaluate(() => window.said);
    const plain = said.map((text) => text.replaceAll(MARK, ''));
    const twice = plain.findIndex((text, i) => i > 0 && text && text === plain[i - 1]);
    assert.ok(twice > 0, `${page} never said one thing twice over: ${JSON.stringify(said)}`);
    assert.notEqual(said[twice], said[twice - 1], `the same message again is the same text: ${JSON.stringify(said[twice])}`);
    assert.equal(said[twice].replaceAll(MARK, ''), plain[twice], 'the mark is all that differs, so both say the same');
    assert.deepEqual(errors, []);
    await tab.close();
  });
}
