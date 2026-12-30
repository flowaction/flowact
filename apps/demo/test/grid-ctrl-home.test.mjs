// Ctrl+Home. Its focus target is the first cell of the grid, which is in the column title row, and that row
// sticks to the top: showing it moves nothing, so a reader far down the rows pressed the key and stayed there
// while Ctrl+End reached the last row. The key now takes the rows to the top as well, and only the key does.
// Everything else that puts focus in the header, a click on a title to sort, a header filter, a Tab or an arrow
// up out of the rows, must leave the scroll position where the reader put it.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default), Firefox or WebKit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

const AT = 3000;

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

/** A grid scrolled well down the rows, with a cell focused so the keyboard reaches the grid. */
async function open(page = 'grid.html?rows=10000') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'UTC' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}`);
  await tab.waitForSelector('[role=gridcell]');
  tab.done = () => context.close();
  tab.frames2 = () => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  tab.top = () => tab.evaluate(() => document.querySelector('.fs-grid').scrollTop);
  // The page starts with rows kept ready above the window; Playwright would scroll to one of those to click it.
  tab.clickSeen = async () => {
    const box = await tab.locator('.fs-grid').boundingBox();
    await tab.mouse.click(box.x + 200, box.y + box.height / 2);
  };
  await tab.evaluate((y) => void (document.querySelector('.fs-grid').scrollTop = y), AT);
  await tab.frames2();
  return tab;
}

/** The display row of the cell that has DOM focus, counting the header rows as the grid counts them. */
const focusRow = (tab) =>
  tab.evaluate(() => {
    const el = document.activeElement?.closest('[role=row]');
    return el === null || el === undefined ? null : Number(el.getAttribute('aria-rowindex'));
  });

test('Ctrl+Home takes the rows to the top and lands on the first cell', { skip }, async () => {
  const tab = await open();
  try {
    await tab.clickSeen();
    await tab.frames2();
    const from = await tab.top();
    assert.ok(from > AT - 100, `the click moved the view from ${AT} to ${from}`);

    await tab.keyboard.press('ControlOrMeta+Home');
    await tab.frames2();
    assert.equal(await tab.top(), 0, 'Ctrl+Home left the rows where they were');
    // The first cell of the grid is in the title row, which is row 1 by aria-rowindex.
    assert.equal(await focusRow(tab), 1, 'Ctrl+Home did not land on the first cell of the grid');
    const first = await tab.evaluate(() => {
      const g = document.querySelector('.fs-grid');
      // Rows are recycled, so the DOM order is not the drawing order, and a row kept mounted outside the window
      // is parked above the top edge. Take the highest of the rows that are actually on screen.
      const gb = g.getBoundingClientRect();
      const rows = [...g.querySelectorAll('.fs-grid-body > [role=row]')]
        .filter((el) => el.getBoundingClientRect().bottom > gb.top)
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      const row = rows[0];
      return { index: Number(row.getAttribute('aria-rowindex')), y: Math.round(row.getBoundingClientRect().top - g.getBoundingClientRect().top) };
    });
    // Rows 1 and 2 are the title row and the header filter row, so the first record row is 3.
    assert.equal(first.index, 3, 'the row drawn at the top is not the first record row');
    assert.ok(first.y > 0, 'the first row is not below the header rows');
  } finally {
    await tab.done();
  }
});

test('Ctrl+End then Ctrl+Home makes the round trip', { skip }, async () => {
  const tab = await open();
  try {
    await tab.clickSeen();
    await tab.keyboard.press('ControlOrMeta+End');
    await tab.frames2();
    const end = await tab.top();
    assert.ok(end > AT, `Ctrl+End did not reach the last row, the view is at ${end}`);

    await tab.keyboard.press('ControlOrMeta+Home');
    await tab.frames2();
    assert.equal(await tab.top(), 0, 'Ctrl+Home did not come back to the top');
  } finally {
    await tab.done();
  }
});

test('clicking a column title to sort leaves the scroll position alone', { skip }, async () => {
  const tab = await open();
  try {
    const title = '[role=columnheader][aria-colindex="1"]';
    await tab.click(`${title} .fs-grid-label`);
    await tab.frames2();
    assert.equal(await focusRow(tab), 1, 'the click did not put focus in the title row');
    assert.equal(await tab.top(), AT, 'sorting by a title click moved the view to the top');

    // And again, to the other direction, still without moving.
    await tab.click(`${title} .fs-grid-label`);
    await tab.frames2();
    assert.equal(await tab.top(), AT, 'the second title click moved the view');
  } finally {
    await tab.done();
  }
});

test('typing in a header filter leaves the scroll position alone', { skip }, async () => {
  const tab = await open();
  try {
    const cell = await tab.$('.fs-grid-head:last-of-type [role=columnheader] input, .fs-grid-head [role=columnheader] input');
    if (cell === null) return; // the page has no header filter row
    await cell.click();
    await tab.frames2();
    assert.equal(await tab.top(), AT, 'clicking a header filter moved the view to the top');
    await cell.type('a');
    await tab.frames2();
    assert.equal(await tab.top(), AT, 'typing in a header filter moved the view to the top');
  } finally {
    await tab.done();
  }
});

test('arrowing up walks by a row and never jumps home', { skip }, async () => {
  const tab = await open();
  try {
    await tab.evaluate(() => document.querySelector('.fs-grid-body [role=gridcell]').focus());
    await tab.frames2();
    const before = await tab.top();
    for (let k = 0; k < 4; k++) {
      await tab.keyboard.press('ArrowUp');
      await tab.frames2();
    }
    // Walking up scrolls by a row at a time, which is what it has always done; what it must not do is jump home.
    const now = await tab.top();
    assert.ok(now > before - 400, `four arrows up moved the view from ${before} to ${now}`);
    assert.notEqual(now, 0, 'arrowing up took the view to the top');
  } finally {
    await tab.done();
  }
});

test('arrowing up from the first row into the header does not jump past it', { skip }, async () => {
  const tab = await open();
  try {
    // Near the top, one arrow up out of row 1 reaches the title row. Reaching it is allowed to bring the view to
    // the top; what must not happen is the header stealing the view from a reader who is not near it, which the
    // title click and the Tab tests cover at 3000.
    await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollTop = 0));
    await tab.frames2();
    await tab.evaluate(() => {
      const gb = document.querySelector('.fs-grid').getBoundingClientRect();
      const rows = [...document.querySelectorAll('.fs-grid-body > [role=row]')]
        .filter((el) => el.getBoundingClientRect().bottom > gb.top)
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      rows[0].querySelector('[role=gridcell]').focus();
    });
    await tab.frames2();
    await tab.keyboard.press('ArrowUp');
    await tab.frames2();
    const row = await focusRow(tab);
    assert.ok(row !== null && row <= 2, `one arrow up from the first row did not reach the header, focus is on row ${row}`);
    assert.equal(await tab.top(), 0, 'the view left the top');
  } finally {
    await tab.done();
  }
});

test('Tab into the header leaves the scroll position alone', { skip }, async () => {
  const tab = await open();
  try {
    await tab.evaluate(() => document.querySelector('.fs-grid-head [role=columnheader]').focus());
    await tab.frames2();
    assert.equal(await focusRow(tab), 1, 'focusing a title did not land in the title row');
    assert.equal(await tab.top(), AT, 'taking focus into the header moved the view to the top');
  } finally {
    await tab.done();
  }
});
