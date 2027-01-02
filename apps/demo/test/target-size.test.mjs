// WCAG 2.5.8 for the small controls of the views, with a mouse. What is measured is not the box a control draws
// but the box a press lands on it in: from the center outward, as far as `elementFromPoint` still answers the
// control or something inside it. That is what a pointer has, pseudo-elements and negative margins included, and
// what another target over it takes away. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const TARGET_PX = 24;
const PAGES = ['grid.html', 'gantt.html', 'scheduler.html?view=month', 'scheduler.html?view=resource-week&resources=12&teams=3', 'timeline-view.html'];
/** Per page, what each control is called and how to find it. Every one of them is at least 24 px high to a mouse. */
const CONTROLS = {
  'grid.html': [
    ['tree toggle', '.fs-grid-toggle'],
    ['filter field', '.fs-grid-ffield'],
    ['filter text input', '.fs-grid-fcell input[type=text]:not([inputmode=decimal])'],
    ['filter number input', '.fs-grid-fcell input[inputmode=decimal]'],
    ['filter operator select', '.fs-grid-op select'],
    ['filter clear button', '.fs-grid-fclear'],
  ],
  'gantt.html': [['tree toggle', '.fs-grid-toggle']],
  'scheduler.html?view=month': [['"+N more"', '.fs-sched-more']],
  'scheduler.html?view=resource-week&resources=12&teams=3': [['resource group button', '.fs-sched-fold']],
  'timeline-view.html': [['undated row', '.fs-tl-ud']],
};

/** The clear button is drawn only once a filter has a value, so the page gets one before it is measured. */
const SETUP = {
  'grid.html': () => {
    const input = document.querySelector('.fs-grid-fcell input[type=text]:not([inputmode=decimal])');
    input.value = 'a';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  },
};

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

/** The width and height of what a press lands on `selector` in, in CSS px, for the first one drawn. */
const hitBox = (tab, selector) =>
  tab.evaluate((sel) => {
    const el = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length);
    if (!el) return null;
    const box = el.getBoundingClientRect();
    const [cx, cy] = [Math.round(box.left + box.width / 2), Math.round(box.top + box.height / 2)];
    const on = (x, y) => {
      const at = document.elementFromPoint(x, y);
      return !!at && (at === el || el.contains(at));
    };
    if (!on(cx, cy)) return 'another element is over its centre';
    // Far enough to tell 24 from less, and no further: a long walk over a wide control says nothing more.
    const walk = (dx, dy) => {
      let n = 0;
      while (n < 30 && on(cx + dx * (n + 1), cy + dy * (n + 1))) n++;
      return n;
    };
    return [walk(-1, 0) + walk(1, 0) + 1, walk(0, -1) + walk(0, 1) + 1];
  }, selector);

for (const page of PAGES) {
  test(`${page}: every small control is at least 24 px high where a mouse presses it`, { skip }, async () => {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/${page}`, { timeout: 120_000 });
    await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 120_000 });
    await frames(tab);
    if (SETUP[page]) {
      await tab.evaluate(SETUP[page]);
      await frames(tab);
    }
    for (const [name, selector] of CONTROLS[page]) {
      const hit = await hitBox(tab, selector);
      assert.ok(Array.isArray(hit), `${name} (${selector}): ${hit ?? 'none is drawn'}`);
      assert.ok(hit[1] >= TARGET_PX, `${name} (${selector}) is ${hit[1]} px high to a mouse, under ${TARGET_PX}`);
    }
    assert.deepEqual(errors, []);
    await tab.close();
  });
}

test('grid.html: a tree toggle is at least 24 px wide where a mouse presses it, over the 16 px it draws', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await tab.goto(`${base}/grid.html`, { timeout: 120_000 });
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 120_000 });
  await frames(tab);
  const drawn = await tab.evaluate(() => Math.round(document.querySelector('.fs-grid-toggle').getBoundingClientRect().width));
  assert.equal(drawn, 16, 'the toggle draws its glyph in the row indent');
  assert.ok((await hitBox(tab, '.fs-grid-toggle'))[0] >= TARGET_PX, 'its hit area reaches into the padding beside it');
  await tab.close();
});
