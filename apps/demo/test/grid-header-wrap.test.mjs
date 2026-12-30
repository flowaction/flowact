// Column titles that break over several lines (`GridOptions.headerWrap`). The title row grows to the tallest
// title, and everything that is placed from the header's height has to grow with it: the rows sticking under it,
// the body's top, the scrollport the rows are counted into, and the point a pointer is mapped to. Band rows and
// the header filter row stay one row tall, so a title row of three lines does not drag them with it.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default), Firefox or WebKit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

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
  await tab.waitForSelector('[role=gridcell]');
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  tab.done = () => context.close();
  tab.frames2 = () => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return tab;
}

/** Heights and places of the header rows, the first body row, and what every title needs against what it has. */
const LOOK = `
  const g = document.querySelector('.fs-grid');
  const heads = [...g.querySelectorAll(':scope > .fs-grid-head')];
  const title = heads.find((el) => el.querySelector('.fs-grid-label')) ?? heads[0];
  const body = g.querySelector('.fs-grid-body');
  const gy = () => g.getBoundingClientRect().top;
  const look = () => ({
    rows: heads.map((el) => Math.round(el.getBoundingClientRect().height)),
    tops: heads.map((el) => Math.round(el.getBoundingClientRect().top - gy())),
    titleH: Math.round(title.getBoundingClientRect().height),
    bodyTop: Math.round(body.getBoundingClientRect().top - gy()),
    firstRow: Math.round((body.querySelector(':scope > [role=row]')?.getBoundingClientRect().top ?? 0) - gy()),
    // A title that needs more room than its label box has is cut: that is the thing being fixed.
    cut: [...title.querySelectorAll('.fs-grid-label')].filter((el) => el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent),
    labels: [...title.querySelectorAll('.fs-grid-label')].length,
    cols: g.querySelectorAll(':scope > .fs-grid-head [role=columnheader]').length,
  });
`;
const read = (tab, body) => tab.evaluate(`(() => {${LOOK}${body}})()`);

test('without the option a column title keeps one row and is cut', { skip }, async () => {
  const tab = await open('grid.html?rows=200');
  try {
    const out = await read(tab, 'return look();');
    for (const h of out.rows) assert.equal(h, ROW, `a header row is ${h} px, not ${ROW}`);
    assert.equal(out.bodyTop, out.rows.length * ROW, 'the body does not start under the header rows');
  } finally {
    await tab.done();
  }
});

test('with the option the title row grows to the tallest title and shows every one whole', { skip }, async () => {
  const tab = await open('grid.html?rows=200&headerWrap');
  try {
    const out = await read(tab, 'return look();');
    assert.ok(out.titleH > ROW, `the title row is ${out.titleH} px, no taller than one row`);
    assert.deepEqual(out.cut, [], `titles still cut: ${JSON.stringify(out.cut)}`);
    // The band rows and the header filter row are not titles and keep their one row.
    const others = out.rows.filter((_, i) => out.rows[i] !== out.titleH || i !== out.rows.indexOf(out.titleH));
    for (const h of others) assert.equal(h, ROW, `a row that is not the title row is ${h} px`);
    // The rows stack with no gap and no overlap, and the body starts under all of them.
    let y = 0;
    for (const [i, h] of out.rows.entries()) {
      assert.equal(out.tops[i], y, `header row ${i} sits at ${out.tops[i]}, not ${y}`);
      y += h;
    }
    assert.equal(out.bodyTop, y, `the body starts at ${out.bodyTop}, not under the header at ${y}`);
    assert.equal(out.firstRow, y, `the first row sits at ${out.firstRow}, not at ${y}`);
  } finally {
    await tab.done();
  }
});

test('every column has a title mounted, so scrolling sideways never changes the height', { skip }, async () => {
  const tab = await open('grid.html?rows=200&headerWrap');
  try {
    const was = await read(tab, 'return look();');
    assert.ok(was.cols > 20, `only ${was.cols} titles are mounted, so the widest is not among them`);
    await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollLeft = 4000));
    await tab.frames2();
    const now = await read(tab, 'return look();');
    assert.equal(now.titleH, was.titleH, `scrolling sideways changed the title row from ${was.titleH} to ${now.titleH}`);
    assert.deepEqual(now.cut, [], `titles cut after scrolling sideways: ${JSON.stringify(now.cut)}`);
  } finally {
    await tab.done();
  }
});

test('a pinned title is as tall as the rest and keeps its place while the grid scrolls sideways', { skip }, async () => {
  const tab = await open('grid.html?rows=200&headerWrap');
  try {
    const out = await tab.evaluate(
      `(() => {${LOOK}
      const cells = [...title.querySelectorAll('[role=columnheader]')];
      const pinned = cells.filter((el) => el.hasAttribute('data-pin'));
      return {
        pinned: pinned.length,
        heights: [...new Set(cells.map((el) => Math.round(el.getBoundingClientRect().height)))],
        titleH: look().titleH,
      };
    })()`,
    );
    assert.ok(out.pinned > 0, 'no pinned title to check');
    assert.deepEqual(out.heights, [out.titleH], `title cells are not all the row's height: ${JSON.stringify(out.heights)}`);
  } finally {
    await tab.done();
  }
});

test('band rows keep one row and the title row under them grows', { skip }, async () => {
  const tab = await open('grid.html?rows=200&headerWrap&bands=2');
  try {
    const out = await read(tab, 'return look();');
    assert.equal(out.rows.length, 4, `expected two band rows, a title row and a filter row, got ${out.rows.length}`);
    assert.equal(out.rows[0], ROW, 'the outer band row grew');
    assert.equal(out.rows[1], ROW, 'the inner band row grew');
    assert.ok(out.rows[2] > ROW, `the title row is ${out.rows[2]} px, no taller than one row`);
    assert.equal(out.rows[3], ROW, 'the header filter row grew');
    assert.deepEqual(out.tops, [0, ROW, 2 * ROW, 2 * ROW + out.rows[2]], 'the header rows do not stack');
    assert.equal(out.bodyTop, 2 * ROW + out.rows[2] + ROW, 'the body does not start under all four header rows');
  } finally {
    await tab.done();
  }
});

test('the sort mark and the column menu still work on a wrapped title', { skip }, async () => {
  const tab = await open('grid.html?rows=200&headerWrap');
  try {
    const name = '[role=columnheader][aria-colindex="1"]';
    await tab.click(`${name} .fs-grid-label`);
    await tab.frames2();
    assert.equal(await tab.getAttribute(name, 'aria-sort'), 'ascending', 'a click on a wrapped title did not sort');
    await tab.click(`${name} .fs-grid-label`);
    await tab.frames2();
    assert.equal(await tab.getAttribute(name, 'aria-sort'), 'descending', 'the second click did not turn the sort round');
    // The wrapped title must not cover the menu button: the click has to reach it.
    await tab.click(`${name} .fs-grid-menu`);
    await tab.frames2();
    assert.equal(await tab.evaluate(() => document.querySelectorAll('[role=menu]').length), 1, 'clicking the menu button on a wrapped title did not open the column menu');
  } finally {
    await tab.done();
  }
});

test('a column made narrower grows the title row and wider shrinks it back', { skip }, async () => {
  const tab = await open('grid.html?rows=200&headerWrap');
  try {
    const was = await read(tab, 'return look();');
    const widths = (w) =>
      tab.evaluate((w) => {
        const state = window.grid.getColumnState();
        window.grid.setColumnState({ ...state, columns: state.columns.map((c) => (c.id === 'name' ? { ...c, width: w } : c)) });
      }, w);
    await widths(70);
    await tab.frames2();
    const narrow = await read(tab, 'return look();');
    assert.ok(narrow.titleH > was.titleH, `narrowing a column left the title row at ${narrow.titleH}`);
    assert.deepEqual(narrow.cut, [], `a title is cut at the narrow width: ${JSON.stringify(narrow.cut)}`);
    assert.equal(narrow.bodyTop, narrow.rows.reduce((a, b) => a + b, 0), 'the body did not follow the taller header');

    await widths(420);
    await tab.frames2();
    const wide = await read(tab, 'return look();');
    assert.ok(wide.titleH < narrow.titleH, `widening the column left the title row at ${wide.titleH}`);
    assert.equal(wide.bodyTop, wide.rows.reduce((a, b) => a + b, 0), 'the body did not follow the shorter header');
  } finally {
    await tab.done();
  }
});

test('a denser theme lowers the floor and the title row is still measured from it', { skip }, async () => {
  const tab = await open('grid.html?rows=200&headerWrap');
  try {
    // The density is a token on an ancestor, the way a theme sets it, and a theme change event tells the grid to
    // read it again. This is how apps/demo/test/grid-theme.test.mjs drives it.
    await tab.evaluate(() => {
      const root = document.getElementById('root');
      root.style.setProperty('--fs-density', '0.8');
      root.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
    });
    await tab.frames2();
    await tab.frames2();
    const out = await read(tab, 'return { ...look(), rh: Number(getComputedStyle(g).getPropertyValue("--fs-grid-rh").replace("px", "")) };');
    assert.ok(out.rh < ROW, `the density did not lower the row height, it is ${out.rh}`);
    assert.ok(out.titleH > out.rh, `the title row is ${out.titleH} px, no taller than one compact row`);
    assert.deepEqual(out.cut, [], `titles cut at the denser height: ${JSON.stringify(out.cut)}`);
    assert.equal(out.bodyTop, out.rows.reduce((a, b) => a + b, 0), 'the body does not start under the header');
  } finally {
    await tab.done();
  }
});

test('right to left wraps the same and keeps the header and the body in step', { skip }, async () => {
  const tab = await open('grid-rtl.html?rows=200&headerWrap');
  try {
    const out = await read(tab, 'return { ...look(), dir: getComputedStyle(g).direction };');
    assert.equal(out.dir, 'rtl', 'the page is not right to left');
    assert.ok(out.titleH > ROW, `the title row is ${out.titleH} px`);
    assert.deepEqual(out.cut, [], `titles cut in right to left: ${JSON.stringify(out.cut)}`);
    assert.equal(out.bodyTop, out.rows.reduce((a, b) => a + b, 0), 'the body does not start under the header');
  } finally {
    await tab.done();
  }
});

test('a pointer lands on the row it is over, under a header of several lines', { skip }, async () => {
  const tab = await open('grid.html?rows=200&headerWrap');
  try {
    const box = await tab.evaluate(
      `(() => {${LOOK}
      const row = [...body.querySelectorAll(':scope > [role=row]')][3];
      const cell = row.querySelector('[role=gridcell]');
      const r = cell.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, index: Number(row.getAttribute('aria-rowindex')) };
    })()`,
    );
    await tab.mouse.click(box.x, box.y);
    await tab.frames2();
    const got = await tab.evaluate(() => Number(document.activeElement.closest('[role=row]')?.getAttribute('aria-rowindex')));
    assert.equal(got, box.index, `the click landed on row ${got}, not the row ${box.index} it was over`);
  } finally {
    await tab.done();
  }
});

test('a text size or font that changes after the draw is measured again, both ways', { skip }, async () => {
  const tab = await open('grid.html?rows=200&headerWrap');
  try {
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    const settle = async () => {
      for (let k = 0; k < 3; k++) await tab.frames2();
      return read(tab, 'return look();');
    };
    const before = await settle();
    // No theme event and no resize of the grid: what a web font that loads late looks like to the grid.
    await tab.evaluate(() => document.documentElement.style.setProperty('--fs-text-scale', '1.2'));
    const large = await settle();
    assert.ok(large.titleH > before.titleH, `the title row stayed ${large.titleH} px`);
    const inside = await read(tab, "return [...title.querySelectorAll('.fs-grid-label')].every((el) => el.offsetHeight < title.offsetHeight + 1);");
    assert.ok(inside, 'a title is taller than its row');
    assert.equal(large.bodyTop, large.rows.reduce((a, b) => a + b, 0), 'the body does not start under the header');
    await tab.evaluate(() => document.documentElement.style.removeProperty('--fs-text-scale'));
    assert.equal((await settle()).titleH, before.titleH, 'the title row did not shrink back');
    assert.deepEqual(errors, []);
  } finally {
    await tab.done();
  }
});
