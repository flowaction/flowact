// Grid page (grid.html): after every change that redraws cells, each rendered body cell shows its
// column's value of the record its row stands for, and each header shows its label and sort mark.
// A column-window move draws only the cells it adds and text writes reuse the cell's text node, so a
// cell kept across a move must already hold its record's current value. The expected text is read from
// the page's own store and column definitions at each step, so edits made through the grid count.
// The sequence runs again with cell selection on and the active cell in the tree column, where the
// fill handle is appended next to the toggle and the label.
// A cell's text is its column's value, formatted when the column has a formatter.
// Rows come from the grid's getRows; grid.test.mjs checks those against deriveRows.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { installIconText } from './icon-text.mjs';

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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const scrollBy = async (tab, top, left) => {
  await tab.evaluate(([top, left]) => {
    const g = document.querySelector('.fs-grid');
    g.scrollTop += top;
    g.scrollLeft += left;
  }, [top, left]);
  await frames(tab);
};

/**
 * Every rendered header and body cell against the grid's current rows, column state, and records.
 * Returns the mismatches, the number of body cells checked, and the display columns rendered.
 */
const audit = async (tab) =>
  (await installIconText(tab), tab).evaluate(() => {
    const g = document.querySelector('.fs-grid');
    const rows = window.grid.getRows().rows;
    const state = window.grid.getColumnState();
    const defs = new Map(window.columns.map((c) => [c.id, c]));
    const order = state.columns.filter((c) => !c.hidden).map((c) => defs.get(c.id));
    const head = Number(g.getAttribute('aria-rowcount')) - rows.length;
    const text = (v) => (v === null ? '' : String(v));
    const bad = [];
    const cols = new Set();
    let cells = 0;
    for (const h of g.querySelectorAll('[role=columnheader]')) {
      const def = order[Number(h.getAttribute('aria-colindex')) - 1];
      if (!def) continue;
      const at = state.sort.findIndex((s) => s.col === def.id);
      const s = state.sort[at];
      const want = [def.header, s ? `${s.dir === 'asc' ? '▲' : '▼'}${state.sort.length > 1 ? at + 1 : ''}` : ''];
      const got = [h.querySelector('.fs-grid-label').textContent, window.iconText(h.querySelector('.fs-grid-sort'))];
      if (got.join('|') !== want.join('|')) bad.push({ at: `header ${def.id}`, got, want });
    }
    for (const el of g.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')) {
      const row = rows[Number(el.getAttribute('aria-rowindex')) - 1 - head];
      if (!row) {
        bad.push({ at: `row ${el.getAttribute('aria-rowindex')}`, got: el.textContent, want: 'a row of the model' });
        continue;
      }
      if (row.kind === 'group') {
        const want = `${row.collapsed ? '▸' : '▾'}${text(row.value)} (${row.count})`;
        if (window.iconText(el) !== want) bad.push({ at: `group ${row.key}`, got: window.iconText(el), want });
        continue;
      }
      const record = window.store.get(row.id);
      for (const c of el.querySelectorAll('[role=gridcell]')) {
        const d = Number(c.getAttribute('aria-colindex'));
        const def = order[d - 1];
        const v = def?.value(record) ?? null;
        let want = def?.format ? def.format(v, record) : text(v);
        if (def?.id === 'name') want = (row.hasChildren ? (row.expanded ? '▾' : '▸') : '') + want;
        cells++;
        cols.add(d);
        if (window.iconText(c) !== want) bad.push({ at: `record ${row.id} ${def?.id ?? 'checkbox'}`, got: window.iconText(c), want });
      }
    }
    return { bad, cells, cols: [...cols].sort((a, b) => a - b) };
  });

/** A fully visible unpinned header (the first, or the last) and a fully visible record cell under it. */
const visibleCenter = (tab, last = false) =>
  tab.evaluate((last) => {
    const g = document.querySelector('.fs-grid').getBoundingClientRect();
    const pinned = Math.max(...[...document.querySelectorAll('[role=columnheader][data-pin=start]')].map((h) => h.getBoundingClientRect().right));
    const inside = (r) => r.left >= pinned && r.right <= g.right - 20 && r.bottom <= g.bottom - 20;
    const heads = [...document.querySelectorAll('[role=columnheader]')].filter((h) => Number(h.getAttribute('aria-colindex')) > 3 && inside(h.getBoundingClientRect()));
    const h = last ? heads.at(-1) : heads[0];
    const col = h.getAttribute('aria-colindex');
    const cell = [...document.querySelectorAll(`.fs-grid-body [role=row]:not([hidden]) [aria-colindex="${col}"]:not(.fs-grid-group)`)].find((c) => inside(c.getBoundingClientRect()) && c.getBoundingClientRect().top > g.top + 100);
    const box = (e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, right: r.right, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    return { col: Number(col), head: box(h), cell: box(cell), row: Number(cell.closest('[role=row]').getAttribute('aria-rowindex')) };
  }, last);

for (const select of [false, true]) test(`after scroll, edits, sort, filter, resize, and collapses every rendered cell shows its record value${select ? ', with cell selection and the active cell in the tree column' : ''}`, { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/grid.html${select ? '?select=all' : ''}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);

  const steps = [];
  let cols = null;
  const check = async (step, { moved = false } = {}) => {
    await frames(tab);
    const a = await audit(tab);
    assert.ok(a.cells > 100, `${step}: ${a.cells} cells checked`);
    if (moved) assert.notDeepEqual(a.cols, cols, `${step}: the column window moved, so cells were added`);
    cols = a.cols;
    steps.push({ step, mismatches: a.bad.length, first: a.bad.slice(0, 3) });
  };

  await check('first render');
  if (select) {
    const id = await tab.evaluate(() => {
      const g = document.querySelector('.fs-grid');
      const rows = window.grid.getRows().rows;
      const head = Number(g.getAttribute('aria-rowcount')) - rows.length;
      const shown = [...g.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].map((el) => Number(el.getAttribute('aria-rowindex')) - 1 - head);
      const at = shown.slice(2).find((i) => rows[i]?.kind === 'record' && !rows[i].hasChildren);
      window.grid.focusCell(at, window.grid.getColumnState().columns.filter((c) => !c.hidden).findIndex((c) => c.id === 'name'));
      return rows[at].id;
    });
    await check('active cell in the tree column');
    await tab.keyboard.type('tree edit');
    await tab.keyboard.press('Enter');
    assert.equal(await tab.evaluate((id) => window.store.get(id).name, id), 'tree edit');
    await check('tree column editor commit');
  }
  await scrollBy(tab, 0, 700);
  await check('horizontal scroll', { moved: true });

  const edited = await tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    const rows = window.grid.getRows().rows;
    const head = Number(g.getAttribute('aria-rowcount')) - rows.length;
    const shown = [...g.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].map((el) => rows[Number(el.getAttribute('aria-rowindex')) - 1 - head]).filter((r) => r?.kind === 'record');
    const ids = shown.slice(2, 6).map((r) => r.id);
    window.store.transact((d) => {
      for (const id of ids) d.update(id, (r) => ({ ...r, name: `edited ${id}`, region: r.region === 'West' ? 'North' : 'West', metrics: r.metrics.map((m, j) => (m ?? 0) + 7 + j) }));
    });
    return ids;
  });
  assert.equal(edited.length, 4);
  await check('store write to four shown records');

  const target = await visibleCenter(tab);
  await tab.mouse.dblclick(target.cell.x, target.cell.y);
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('777');
  await tab.keyboard.press('Enter');
  const typed = await tab.evaluate(({ row, col }) => {
    const g = document.querySelector('.fs-grid');
    const rows = window.grid.getRows().rows;
    const r = rows[row - 1 - (Number(g.getAttribute('aria-rowcount')) - rows.length)];
    const id = window.grid.getColumnState().columns.filter((c) => !c.hidden)[col - 1].id;
    return window.columns.find((c) => c.id === id).value(window.store.get(r.id));
  }, target);
  if (typed !== 777) steps.push({ step: 'cell editor commit', mismatches: 1, first: [{ at: 'record', got: typed, want: 777 }] });
  await check('cell editor commit');

  await scrollBy(tab, 0, 700);
  await check('edits then horizontal scroll', { moved: true });

  const sortBy = await visibleCenter(tab);
  await tab.mouse.click(sortBy.head.left + 20, sortBy.head.y);
  await check('header click sort');
  const second = await visibleCenter(tab, true);
  await tab.keyboard.down('Shift');
  await tab.mouse.click(second.head.left + 20, second.head.y);
  await tab.mouse.click(second.head.left + 20, second.head.y);
  await tab.keyboard.up('Shift');
  assert.equal((await tab.evaluate(() => window.grid.getColumnState().sort)).length, 2);
  await check('Shift+click second sort key, descending');
  await scrollBy(tab, 0, 700);
  await check('sort then horizontal scroll', { moved: true });

  await tab.evaluate(() => window.demo.filter('Discovery'));
  await check('filter');
  await scrollBy(tab, 0, -700);
  await check('filter then horizontal scroll', { moved: true });

  const resize = await visibleCenter(tab);
  await tab.mouse.move(resize.head.right - 2, resize.head.y);
  await tab.mouse.down();
  await tab.mouse.move(resize.head.right + 120, resize.head.y, { steps: 4 });
  await tab.mouse.up();
  await check('column resize by drag');

  await scrollBy(tab, 2000, 900);
  await check('horizontal and vertical scroll', { moved: true });

  await scrollBy(tab, -1e6, 0);
  await tab.click('.fs-grid-body [role=row]:not([hidden]) .fs-grid-group .fs-grid-toggle');
  assert.ok((await tab.evaluate(() => window.grid.getRows().rows.some((r) => r.kind === 'group' && r.collapsed))), 'a group collapsed');
  await check('group collapse');
  await scrollBy(tab, 0, -900);
  await check('group collapse then horizontal scroll', { moved: true });

  await tab.click('.fs-grid-body [role=row][aria-expanded="true"]:not([hidden]) [role=gridcell]:not(.fs-grid-group) .fs-grid-toggle');
  assert.ok((await tab.evaluate(() => window.grid.getRows().rows.some((r) => r.kind === 'record' && r.hasChildren && !r.expanded))), 'a tree row collapsed');
  await check('tree toggle');
  await scrollBy(tab, 0, 700);
  await check('tree toggle then horizontal scroll', { moved: true });

  assert.deepEqual(steps.filter((s) => s.mismatches), [], 'no rendered cell differs from its record');
  await tab.close();
});
