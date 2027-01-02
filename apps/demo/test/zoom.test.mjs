// Zoom, a narrow window, and a reader's own text spacing (WCAG 2.2, 1.4.4, 1.4.10 and 1.4.12). A 1280 by 800 window is
// 640 by 400 CSS pixels at 200% zoom and 320 wide at 400%, so the pages open at those sizes: the page never scrolls
// sideways, no control is cut off, and only the parts that need two directions (tables, timelines, boards, graphs) and
// strips with a scroll of their own (tabs, carousels) move sideways. Then the spacing 1.4.12 names is set on every
// element at the full width, and no text outside a table cell or a bar may be cut that was whole before.
// The four frameworks share one stylesheet, so the UI kit runs on its React pages. Two exceptions are the design's own:
// a sidebar with `sheetBelow: 0` is told to stay beside its page on a narrow screen, and the work in progress note of a
// Kanban column gives its room to the column's name, with its full text in the heading's name and title.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { settle } from './ui-basics-page.mjs';

const skip = browserSkip();
const VIEWS = ['grid', 'grid-pivot-panel', 'grid-filter-panel', 'grid-column-panel', 'gantt', 'scheduler', 'kanban', 'timeline-view', 'graph', 'chart', 'chart-plot', 'time-editor', 'work-calendar'];
const KIT = ['basics', 'parts', 'choices', 'inputs', 'fields', 'select', 'overlays', 'display', 'feedback', 'links', 'shell', 'times', 'chat'].map((name) => `ui-${name}-react`);
const SIZES = { '200% zoom': { width: 640, height: 400 }, '320 CSS pixels': { width: 320, height: 640 } };
const SPACING = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-block-end:2em!important}';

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

async function open(name, viewport) {
  const page = await browser.newPage({ viewport, locale: 'en-US', timezoneId: 'UTC' });
  await page.goto(`${base}/${name}.html`);
  await page.waitForFunction(() => document.querySelector('[class*="fs-"]')?.checkVisibility());
  await settle(page);
  return page;
}

/** How far the page scrolls sideways, and the controls that are cut off or in a sideways scroll they have no need of. */
const lost = () => {
  const root = document.documentElement;
  const TWO_WAY = '[role=grid],[role=treegrid],[role=table],table,svg,.fs-gantt,.fs-kb,.fs-graph,.fs-tabs,.fs-carousel,.fs-steps,.fs-attachments,.fs-scroll,pre,.fs-shell:not([data-sheet])';
  const controls = [];
  for (const el of document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=combobox]')) {
    const box = el.getBoundingClientRect();
    // A native input under a drawn control is one pixel wide or transparent.
    if (box.width < 3 || box.height < 3 || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest(TWO_WAY)) continue;
    for (let at = el.parentElement; at; at = at.parentElement) {
      const edge = at === root ? { left: 0, right: root.clientWidth } : at.getBoundingClientRect();
      if (at !== root && getComputedStyle(at).overflowX === 'visible') continue;
      // A text button reaches up to 8 px past its text, and that part may be cut.
      if (box.right > edge.right + 8 || box.left < edge.left - 8) {
        controls.push(`${el.className} "${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30)}"`);
        break;
      }
    }
  }
  return { sideways: Math.max(0, root.scrollWidth - root.clientWidth - 1), controls };
};

/** Text its own box cuts, outside table cells and bars, whose width is data. */
const cut = () =>
  [...document.querySelectorAll('body *')]
    .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && el.checkVisibility({ visibilityProperty: true }))
    .filter((el) => !el.closest('[role=grid],[role=treegrid],[role=table],svg,.fs-tl,.fs-gantt,.fs-sched,.fs-kb-state,.demo-head,.sr-only') && el.getBoundingClientRect().width > 2)
    .filter((el) => {
      const { overflowX, overflowY } = getComputedStyle(el);
      const clips = (value) => value === 'hidden' || value === 'clip';
      return (clips(overflowX) && el.scrollWidth > el.clientWidth + 1) || (clips(overflowY) && el.scrollHeight > el.clientHeight + 2);
    })
    .map((el) => `${el.className} "${el.textContent.trim().slice(0, 30)}"`);

for (const [size, viewport] of Object.entries(SIZES))
  for (const name of [...VIEWS, ...KIT])
    test(`${name} loses nothing at ${size}`, { skip }, async () => {
      const page = await open(name, viewport);
      assert.deepEqual(await page.evaluate(lost), { sideways: 0, controls: [] });
      await page.close();
    });

for (const name of [...VIEWS, ...KIT])
  test(`${name} cuts no text under wide text spacing`, { skip }, async () => {
    const page = await open(name, { width: 1280, height: 800 });
    const before = new Set(await page.evaluate(cut));
    await page.addStyleTag({ content: SPACING });
    await settle(page);
    assert.deepEqual((await page.evaluate(cut)).filter((text) => !before.has(text)), []);
    await page.close();
  });
