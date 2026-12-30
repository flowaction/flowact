// Grid RTL page (grid-rtl.html): the grid.html scenario in a dir="rtl" host. The layout is the mirror image of
// grid.html, pinned columns sit on the inline-start side (right), and the horizontal arrows move the way they point.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createStore, deriveRows } from '../../../packages/data/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { columns, makeItems, query } from '../src/grid-scenario.ts';

const skip = browserSkip();
const WIDTH = 1280;
/** Header rows above the body: column headers and the filter row. */
const HEAD = 2;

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

async function open(path) {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${path}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = () => context.close();
  return tab;
}

/** Every rendered cell's box relative to the grid, keyed by row and column index. */
const boxes = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-grid').getBoundingClientRect();
    const out = {};
    for (const row of document.querySelectorAll('.fs-grid [role=row]')) {
      for (const c of row.children) {
        const b = c.getBoundingClientRect();
        if (b.right <= g.left || b.left >= g.right || b.bottom > g.bottom) continue;
        out[`${row.getAttribute('aria-rowindex')}:${c.getAttribute('aria-colindex')}`] = { x: b.left - g.left, w: b.width, top: b.top - g.top };
      }
    }
    return out;
  });

/** The focused cell: its indexes and whether it lies inside the grid's viewport. */
const focused = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    const a = document.activeElement;
    const gb = g.getBoundingClientRect();
    const b = a.getBoundingClientRect();
    return { row: Number(a.parentElement.getAttribute('aria-rowindex')), col: Number(a.getAttribute('aria-colindex')), x: b.left, inView: b.left >= gb.left - 0.5 && b.right <= gb.right + 0.5 };
  });

const cell = (row, col) => `.fs-grid [aria-rowindex="${row}"] [aria-colindex="${col}"]`;

test('the RTL layout mirrors the LTR layout, cell for cell and pixel for pixel', { skip }, async (t) => {
  const ltr = await open('grid.html');
  const rtl = await open('grid-rtl.html');
  const a = await boxes(ltr);
  const b = await boxes(rtl);
  assert.deepEqual(Object.keys(b).sort(), Object.keys(a).sort(), 'same cells in view');
  assert.ok(Object.keys(a).length > 200, `${Object.keys(a).length} cells compared`);
  for (const [k, c] of Object.entries(a)) {
    const m = b[k];
    assert.ok(Math.abs(m.x - (WIDTH - c.x - c.w)) < 0.5 && Math.abs(m.w - c.w) < 0.5 && m.top === c.top, `${k} mirrored: LTR x ${c.x} w ${c.w}, RTL x ${m.x} w ${m.w}`);
  }
  const pinned = await rtl.evaluate(() => [...document.querySelectorAll('.fs-grid-head[aria-rowindex="1"] [data-pin]')].map((c) => [c.textContent.replace('⋮', ''), Math.round(c.getBoundingClientRect().right)]));
  assert.deepEqual(pinned, [['Name', WIDTH], ['ID', WIDTH - 180]], 'pinned columns on the right edge, first column outermost');

  // Glyphs keep their reading direction, so text is hidden before the screenshots are compared.
  // The page header is not under test.
  const hide = '*,*::placeholder{color:transparent!important}select{appearance:none}.demo-head{visibility:hidden}';
  await ltr.addStyleTag({ content: hide });
  await rtl.addStyleTag({ content: hide });
  const shot = async (tab) => (await tab.screenshot()).toString('base64');
  const [left, right] = [await shot(ltr), await shot(rtl)];
  const diff = await rtl.evaluate(async ([l, r]) => {
    const load = async (b64) => createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const [li, ri] = [await load(l), await load(r)];
    const pixels = (img, mirror) => {
      const c = new OffscreenCanvas(img.width, img.height);
      const x = c.getContext('2d');
      if (mirror) x.setTransform(-1, 0, 0, 1, img.width, 0);
      x.drawImage(img, 0, 0);
      return x.getImageData(0, 0, img.width, img.height).data;
    };
    const p = pixels(li, true);
    const q = pixels(ri, false);
    let off = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 48) off++;
    return off / (p.length / 4);
  }, [left, right]);
  t.diagnostic(`${(diff * 100).toFixed(3)}% of pixels differ from the mirrored LTR screenshot`);
  assert.ok(diff < 0.002, `${(diff * 100).toFixed(3)}% of pixels differ from the mirrored LTR screenshot`);
  await ltr.done();
  await rtl.done();
});

test('in RTL the arrows move the way they point and the grid scrolls the focused cell into view', { skip }, async () => {
  const tab = await open('grid-rtl.html?select=all');
  const row = HEAD + 3;
  await tab.click(cell(row, 5));
  let at = await focused(tab);
  for (let i = 0; i < 12; i++) {
    await tab.keyboard.press('ArrowLeft');
    const next = await focused(tab);
    assert.equal(next.col, at.col + 1, 'ArrowLeft moves to the next display column');
    assert.ok(next.inView, `column ${next.col} scrolled into view`);
    at = next;
  }
  assert.ok(await tab.evaluate(() => document.querySelector('.fs-grid').scrollLeft < 0), 'scrolled toward the end, left in RTL');
  await tab.keyboard.press('ArrowRight');
  assert.equal((await focused(tab)).col, at.col - 1, 'ArrowRight moves back');
  await tab.keyboard.press('End');
  const end = await focused(tab);
  const cols = await tab.evaluate(() => Number(document.querySelector('.fs-grid').getAttribute('aria-colcount')));
  assert.deepEqual([end.col, end.inView, Math.round(end.x)], [cols, true, 0], 'End reaches the last column at the left edge');

  // A click after scrolling maps the point to the cell under it.
  const box = await tab.locator(cell(row + 2, cols - 3)).boundingBox();
  await tab.mouse.click(box.x + 5, box.y + 5);
  assert.deepEqual(await focused(tab).then((f) => [f.row, f.col]), [row + 2, cols - 3], 'clicked cell focused');
  await tab.keyboard.press('Shift+ArrowLeft');
  const range = await tab.evaluate(() => window.selectionLog.at(-1).ranges[0].cols);
  const ids = await tab.evaluate((n) => [n - 3, n - 2].map((c) => window.columns[c - 2].id), cols);
  assert.deepEqual(range, ids, 'Shift+ArrowLeft extends the range to the visually left column');

  // A drag held at the start edge of the scrolling area (beside the pinned block on the right) scrolls back toward the start.
  const scroll = () => tab.evaluate(() => document.querySelector('.fs-grid').scrollLeft);
  const s0 = await scroll();
  const pinned = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-head[aria-rowindex="1"] [data-pin]')].reduce((w, c) => w + c.getBoundingClientRect().width, 0));
  await tab.mouse.move(box.x + 5, box.y + 5);
  await tab.mouse.down();
  await tab.mouse.move(WIDTH - pinned - 4, box.y + 5, { steps: 4 });
  await tab.waitForFunction((s) => document.querySelector('.fs-grid').scrollLeft > s + 100, s0);
  await tab.mouse.up();
  await tab.done();
});

test('in RTL header keys and pointer gestures follow the screen: move, resize, reorder, menu', { skip }, async () => {
  const tab = await open('grid-rtl.html');
  const order = () => tab.evaluate(() => window.grid.getColumnState().columns.map((c) => c.id));
  const width = (id) => tab.evaluate((id) => window.grid.getColumnState().columns.find((c) => c.id === id).width, id);
  const before = await order();
  const region = before.indexOf('region');
  await tab.click(cell(HEAD + 2, region + 1));
  for (let i = 0; i < 3; i++) await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('Control+Shift+ArrowLeft');
  const moved = await order();
  assert.equal(moved.indexOf('region'), region + 1, 'Ctrl+Shift+ArrowLeft moves the column toward the end, left on screen');

  // Keyboard resize: the column's end edge is on the left, so ArrowLeft widens it.
  const w0 = await width('m1');
  await tab.click(`${cell(1, moved.indexOf('m1') + 1)} .fs-grid-menu`);
  await tab.getByRole('menuitem', { name: 'Resize with keyboard' }).click();
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('Enter');
  assert.equal(await width('m1'), w0 + 10, 'ArrowLeft widens');

  // Pointer resize: dragging the grip on the left edge leftward widens the column.
  const head = (id) => tab.locator(cell(1, moved.indexOf(id) + 1));
  const w1 = await width('m2');
  const grip = await head('m2').locator('.fs-grid-resizer').boundingBox();
  assert.ok(grip.x < (await head('m2').boundingBox()).x + 6, 'grip on the left edge');
  await tab.mouse.move(grip.x + 2, grip.y + 4);
  await tab.mouse.down();
  await tab.mouse.move(grip.x - 38, grip.y + 4, { steps: 5 });
  await tab.mouse.up();
  assert.equal(await width('m2'), w1 + 40, 'dragging left widens');

  // Reorder: dropping on the left half of a header places the column after it.
  const m3 = await head('m3').boundingBox();
  const m5 = await head('m5').boundingBox();
  await tab.mouse.move(m3.x + m3.width - 20, m3.y + m3.height / 2);
  await tab.mouse.down();
  await tab.mouse.move(m5.x + 10, m5.y + m5.height / 2, { steps: 8 });
  assert.equal(await tab.evaluate(() => document.querySelector('[data-drop]')?.dataset.drop), 'after', 'drop indicator after');
  await tab.mouse.up();
  const reordered = await order();
  assert.equal(reordered.indexOf('m3'), reordered.indexOf('m5') + 1, 'm3 placed after m5');

  // The column menu opens under the header's right edge and names sides as they appear.
  const name = tab.locator(cell(1, 1));
  await name.locator('.fs-grid-menu').click();
  const menu = await tab.evaluate(() => {
    const p = document.querySelector('.fs-grid-pop');
    return { right: Math.round(p.getBoundingClientRect().right), items: [...p.children].map((c) => c.textContent) };
  });
  assert.equal(menu.right, Math.round((await name.boundingBox()).x + (await name.boundingBox()).width), 'menu right edge at the header right edge');
  assert.ok(menu.items.includes('Pin to left') && !menu.items.includes('Pin to right'), 'a start-pinned column offers the left side');
  await tab.getByRole('menuitem', { name: 'Pin to left' }).click();
  const pinned = await tab.evaluate(() => {
    const c = document.querySelector('.fs-grid-head[aria-rowindex="1"] [data-pin=right]');
    return [c.textContent.replace('⋮', ''), Math.round(c.getBoundingClientRect().left)];
  });
  assert.deepEqual(pinned, ['Name', 0], 'Name pinned at the left edge');
  await tab.done();
});

test('in RTL a date cell editor takes the grid direction', { skip }, async () => {
  const tab = await open('grid-rtl.html');
  await tab.click(cell(HEAD + 3, 5));
  await tab.keyboard.press('End');
  await tab.keyboard.press('F2');
  const editor = await tab.waitForSelector('.fs-grid .fs-time-editor');
  assert.equal(await editor.evaluate((el) => getComputedStyle(el).direction), 'rtl', 'the editor made off the page takes rtl once in the cell');
  await tab.done();
});

test('in RTL fill mode names the left arrow, and the mirrored fill gestures save the LTR diff', { skip }, async () => {
  const rows = deriveRows(createStore({ getId: (r) => r.id, records: makeItems(10_000) }), query).rows;
  const recs = rows.flatMap((r, i) => (r.kind === 'record' ? [i] : []));
  const [r0, r1] = [recs[1], recs[2]];
  const ids = [rows[r0].id, rows[r1].id];
  /** Display column of a column id with the checkbox column first. */
  const col = (id) => columns.findIndex((c) => c.id === id) + 2;
  const at = (row, id) => cell(row + 1 + HEAD, col(id));
  const live = (tab) => tab.evaluate(() => document.querySelector('.fs-grid-live').textContent);

  const fills = async (path, rtl) => {
    const tab = await open(path);
    const [forward, back] = rtl ? ['Shift+ArrowLeft', 'Shift+ArrowRight'] : ['Shift+ArrowRight', 'Shift+ArrowLeft'];
    await tab.evaluate((ids) => window.store.transact((d) => ids.forEach((id, k) => d.update(id, (r) => ({ ...r, metrics: r.metrics.with(0, [10, 13][k]).with(1, 100) })))), ids);
    const original = await tab.evaluate((ids) => ids.map((id) => window.store.get(id)), ids);
    /** Fields each source record changed, then the fill is undone. */
    const saved = async () => {
      const diff = await tab.evaluate(([ids, original]) => ids.map((id, k) => Object.fromEntries(Object.entries(window.store.get(id)).filter(([f, v]) => JSON.stringify(v) !== JSON.stringify(original[k][f])))), [ids, original]);
      await tab.evaluate(() => window.store.undo());
      return diff;
    };
    const source = async () => {
      await tab.click(at(r0, 'm1'));
      await tab.click(at(r1, 'm2'), { modifiers: ['Shift'] });
    };

    await source();
    const handle = await tab.evaluate(() => { const r = document.querySelector('.fs-grid-fill').getBoundingClientRect(); return { x: r.left + 3, y: r.top + 3 }; });
    const end = await tab.locator(at(r1, 'm4')).boundingBox();
    await tab.mouse.move(handle.x, handle.y);
    await tab.mouse.down();
    await tab.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 4 });
    await tab.mouse.up();
    const byHandle = await saved();

    await source();
    await tab.keyboard.press('Alt+Enter');
    const mode = await live(tab);
    await tab.keyboard.press(forward);
    await tab.keyboard.press(forward);
    await tab.keyboard.press(back);
    const shrunk = await live(tab);
    await tab.keyboard.press(forward);
    const target = await live(tab);
    let violations = [];
    if (rtl) {
      await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
      violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    }
    await tab.keyboard.press('Enter');
    const byKeys = await saved();
    await tab.done();
    return { byHandle, byKeys, mode, shrunk, target, violations };
  };

  const ltr = await fills('grid.html?select=all', false);
  const rtl = await fills('grid-rtl.html?select=all', true);
  assert.deepEqual(ltr.byHandle.map(Object.keys), [['metrics'], ['metrics']], 'LTR handle drag writes only the metrics');
  assert.deepEqual(ltr.byHandle.map((r) => r.metrics.slice(0, 4)), [[10, 100, 190, 280], [13, 100, 187, 274]], 'LTR: 10, 100 and 13, 100 extend across');
  assert.deepEqual(ltr.byKeys, ltr.byHandle, 'LTR keyboard fill saves the handle diff');
  assert.deepEqual(rtl.byHandle, ltr.byHandle, 'RTL handle drag to the left saves the LTR diff');
  assert.deepEqual(rtl.byKeys, ltr.byHandle, 'RTL Alt+Enter, Shift+ArrowLeft, Enter saves the LTR diff');
  assert.equal(ltr.mode, 'Fill mode from 2 rows by 2 columns. Shift with ArrowDown or ArrowRight extends the fill, Shift with ArrowUp or ArrowLeft shrinks it, Enter fills, Escape cancels.');
  assert.equal(rtl.mode, 'Fill mode from 2 rows by 2 columns. Shift with ArrowDown or ArrowLeft extends the fill, Shift with ArrowUp or ArrowRight shrinks it, Enter fills, Escape cancels.', 'RTL names the left arrow as the one that extends');
  assert.deepEqual([ltr.shrunk, ltr.target], ['Fill 1 column right', 'Fill 2 columns right']);
  assert.deepEqual([rtl.shrunk, rtl.target], ['Fill 1 column left', 'Fill 2 columns left'], 'RTL steps name the side the fill grows on');
  assert.deepEqual(rtl.violations, [], 'axe serious and critical in RTL fill mode');
});
