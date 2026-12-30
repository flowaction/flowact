// A view put away in a tab and brought back. `display:none` makes every measurement read 0: no scrollport, no
// scroll position. A view that takes those readings throws away the place the reader left, and the browser's own
// restore of the scroll position is written over. Every app with tabs hits this at any row count, so each view
// that scrolls rows is driven here: the Grid, the Gantt's two panes, the virtual list, and the Grid past the
// browser's layout limit, where the place is a content position the element cannot hold on its own.
// Also here: a scroll position written and then, in the same task, rows laid out again. The cap must read the
// element before it answers where the view is, or it answers with the place from before the write.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default), Firefox or WebKit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

const AT = 2000;
/** A second place, far from the first, so a stale reading of the first lands rows away. */
const FAR = 5000;
const ROW = 32;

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

async function open(page) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'UTC' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}`);
  tab.done = () => context.close();
  tab.frames2 = () => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return tab;
}

/** Hides the scroller's page, lets a frame pass, shows it again. What a tab strip does. */
const hideAndShow = async (tab, sel) => {
  await tab.evaluate((sel) => void (document.querySelector(sel).closest('body > *').style.display = 'none'), sel);
  await tab.frames2();
  await tab.evaluate((sel) => void (document.querySelector(sel).closest('body > *').style.removeProperty('display')), sel);
  await tab.frames2();
  await tab.frames2();
};

/** The display index of the first row the reader can see, and where the scroller stands. */
const GRID_AT = (sel, heads) => `
  const g = document.querySelector('${sel}');
  const body = g.querySelector('.fs-grid-body');
  const rows = () => [...body.querySelectorAll(':scope > [role=row]')]
    .filter((el) => !el.hidden)
    .map((el) => ({ i: Number(el.getAttribute('aria-rowindex')) - 1 - ${heads}, y: el.getBoundingClientRect().top - g.getBoundingClientRect().top - ${heads} * ${ROW}, h: el.offsetHeight }))
    .filter((r) => r.y + r.h > 0)
    .sort((a, b) => a.i - b.i);
  const first = () => (rows()[0] ?? { i: -1 }).i;
`;

test('a Grid scrolled, hidden and shown again comes back where it was', { skip }, async () => {
  const tab = await open('grid.html?rows=10000');
  try {
    await tab.waitForSelector('[role=gridcell]');
    await tab.evaluate((y) => void (document.querySelector('.fs-grid').scrollTop = y), AT);
    await tab.frames2();
    const look = () => tab.evaluate(`(() => {${GRID_AT('.fs-grid', 1)} return { top: g.scrollTop, first: first() };})()`);
    const was = await look();
    assert.equal(was.top, AT, 'the grid did not take the scroll position');

    await hideAndShow(tab, '.fs-grid');
    const now = await look();
    assert.equal(now.top, AT, `hiding and showing moved the scroll position from ${AT} to ${now.top}`);
    assert.equal(now.first, was.first, `hiding and showing changed the first row from ${was.first} to ${now.first}`);
  } finally {
    await tab.done();
  }
});

test('a Grid past the cap keeps its place through a hidden tab', { skip }, async () => {
  const tab = await open('grid-range-large.html?rows=2000000');
  try {
    await tab.waitForFunction(() => window.grid && document.querySelector('[role=gridcell]'));
    await tab.evaluate(() => window.grid.focusCell(1_000_000, 0));
    await tab.frames2();
    await tab.waitForFunction(() => window.grid.getRows().rows[1_000_000] !== undefined, null, { timeout: 20_000 });
    await tab.frames2();
    const look = () => tab.evaluate(`(() => {${GRID_AT('.fs-grid', 1)} return { top: g.scrollTop, first: first() };})()`);
    const was = await look();
    assert.ok(was.first > 999_000, `the grid did not reach row 1,000,000, it shows ${was.first}`);

    await hideAndShow(tab, '.fs-grid');
    const now = await look();
    assert.equal(now.first, was.first, `hiding and showing changed the first row from ${was.first} to ${now.first}`);
    assert.equal(now.top, was.top, `hiding and showing moved the bar from ${was.top} to ${now.top}`);
  } finally {
    await tab.done();
  }
});

test('a Gantt scrolled, hidden and shown again keeps both panes where they were', { skip }, async () => {
  const tab = await open('gantt.html');
  try {
    await tab.waitForSelector('.fs-gantt-right');
    await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
    await tab.evaluate((y) => {
      document.querySelector('.fs-gantt-right').scrollTop = y;
    }, AT);
    await tab.frames2();
    const look = () =>
      tab.evaluate(() => ({
        right: document.querySelector('.fs-gantt-right').scrollTop,
        grid: document.querySelector('.fs-gantt .fs-grid').scrollTop,
      }));
    const was = await look();
    assert.equal(was.right, AT, 'the timeline pane did not take the scroll position');
    assert.equal(was.grid, AT, 'the task grid did not follow the timeline pane');

    await hideAndShow(tab, '.fs-gantt-right');
    const now = await look();
    assert.equal(now.right, AT, `hiding and showing moved the timeline pane to ${now.right}`);
    assert.equal(now.grid, AT, `hiding and showing moved the task grid to ${now.grid}`);
  } finally {
    await tab.done();
  }
});

test('a virtual list scrolled, hidden and shown again comes back where it was', { skip }, async () => {
  const tab = await open('vanilla.html?rows=10000');
  try {
    await tab.waitForSelector('#root [data-index]');
    await tab.evaluate((y) => void (document.querySelector('#root div[style*="overflow"]').scrollTop = y), AT);
    await tab.frames2();
    const look = () =>
      tab.evaluate(() => {
        const sc = document.querySelector('#root div[style*="overflow"]');
        const b = sc.getBoundingClientRect();
        const on = [...sc.firstElementChild.children]
          .filter((el) => !el.hidden && el.getBoundingClientRect().bottom > b.top)
          .map((el) => Number(el.querySelector('[data-index]').dataset.index));
        return { top: sc.scrollTop, first: Math.min(...on) };
      });
    const was = await look();
    assert.equal(was.top, AT, 'the list did not take the scroll position');

    await hideAndShow(tab, '#root div[style*="overflow"]');
    const now = await look();
    assert.equal(now.top, AT, `hiding and showing moved the scroll position to ${now.top}`);
    assert.equal(now.first, was.first, `hiding and showing changed the first row from ${was.first} to ${now.first}`);
  } finally {
    await tab.done();
  }
});

test('a move asked for in the same task as a scroll write reads where the view now is', { skip }, async () => {
  const tab = await open('grid.html?rows=10000');
  try {
    await tab.waitForSelector('[role=gridcell]');
    // Far down first, and let it settle, so the grid holds a place of its own to go stale.
    await tab.evaluate((y) => void (document.querySelector('.fs-grid').scrollTop = y), FAR);
    await tab.frames2();

    // Back up, then ask for a row that is already on screen there, both in one task with no scroll event in
    // between. Showing a row that is already shown must move nothing. A grid that answers with the place from
    // before the write thinks the row is far above the view and scrolls to put it at the top.
    const row = Math.floor(AT / ROW) + 8;
    await tab.evaluate(
      `(() => {
      document.querySelector('.fs-grid').scrollTop = ${AT};
      window.grid.focusCell(${row}, 0);
    })()`,
    );
    await tab.frames2();
    const out = await tab.evaluate(`(() => {${GRID_AT('.fs-grid', 1)} return { first: first(), top: g.scrollTop };})()`);
    assert.equal(out.top, AT, `showing a row already on screen moved the bar from ${AT} to ${out.top}`);
    assert.equal(out.first, Math.floor(AT / ROW), `the top row became ${out.first}`);
  } finally {
    await tab.done();
  }
});
