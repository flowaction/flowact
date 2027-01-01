// Grid page (grid.html): 10,000 records, 30 columns, two pinned left, tree depth 3, grouped by region,
// with a header filter row. Expected rows come from deriveRows over the same scenario module, so every
// check compares the DOM with the row model rather than with numbers copied from a run. ARIA follows
// the APG grid and treegrid patterns (https://www.w3.org/WAI/ARIA/apg/patterns/grid/,
// https://www.w3.org/WAI/ARIA/apg/patterns/treegrid/); aria-rowcount counts the header rows.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { deriveRows, createStore } from '../../../packages/data/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { columns, makeItems, monthQuery, query } from '../src/grid-scenario.ts';

const skip = browserSkip();

const ROW = 32;
/** Header rows above the body: column headers and the filter row. Body row i has aria-rowindex i + 1 + HEAD. */
const HEAD = 2;
const PINNED_WIDTH = 180 + 80;
const OVERSCAN = 400;
const store = createStore({ getId: (r) => r.id, records: makeItems(10_000) });
const expected = (q = {}) => deriveRows(store, { ...query, ...q }).rows;
const text = (v) => (v === null ? '' : String(v));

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

async function open(context, search = '') {
  const tab = await (context ?? browser).newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/grid.html${search}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const scrollTo = async (tab, top, left) => {
  await tab.evaluate(([top, left]) => {
    const g = document.querySelector('.fs-grid');
    g.scrollTop = top;
    g.scrollLeft = left;
  }, [top, left]);
  await frames(tab);
};

/**
 * Rendered rows with their ARIA attributes; per cell its aria-colindex, text (the tree column's text
 * without its toggle), toggle, left edge, and width; header cells with label, sort, and geometry;
 * filter editor values.
 */
const snapshot = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    const box = (c) => c.getBoundingClientRect();
    const rows = [...g.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].map((r) => ({
      index: Number(r.getAttribute('aria-rowindex')),
      level: r.getAttribute('aria-level'),
      expanded: r.getAttribute('aria-expanded'),
      cells: [...r.querySelectorAll('[role=gridcell]')].map((c) => {
        const toggle = c.querySelector('.fs-grid-toggle');
        return { col: Number(c.getAttribute('aria-colindex')), span: c.getAttribute('aria-colspan'), text: toggle ? c.lastChild.textContent : c.textContent, toggle: toggle?.textContent ?? null, left: box(c).left, width: box(c).width };
      }),
    }));
    const head = [...g.querySelectorAll('[role=columnheader]')].map((c) => ({
      col: Number(c.getAttribute('aria-colindex')),
      text: c.querySelector('.fs-grid-label').textContent,
      sort: c.getAttribute('aria-sort'),
      // The shown arrow icon as ▲ or ▼, then the priority number.
      mark: [...c.querySelector('.fs-grid-sort').children].map((e) => (getComputedStyle(e).display === 'none' ? '' : ({ 'arrow-up': '▲', 'arrow-down': '▼' }[e.dataset.fsIcon] ?? e.textContent))).join(''),
      left: box(c).left,
      width: box(c).width,
    }));
    const filters = [...g.querySelectorAll('.fs-grid-fcell')].map((c) => [Number(c.getAttribute('aria-colindex')), [...c.querySelectorAll('.fs-grid-fedit')].map((e) => [e.getAttribute('aria-label'), e.value])]);
    return { role: g.getAttribute('role'), rowcount: Number(g.getAttribute('aria-rowcount')), colcount: Number(g.getAttribute('aria-colcount')), top: g.scrollTop, left: g.scrollLeft, height: g.clientHeight, width: g.clientWidth, rows, head, filters };
  });

/**
 * Every rendered row and cell agrees with the row model; body cells line up under their header cells
 * with the same width. `cols` is the expected visible display order; `tree` the column with the toggle.
 */
function assertMatches(snap, model, cols = columns, tree = 'name') {
  assert.equal(snap.role, 'treegrid');
  assert.equal(snap.rowcount, model.length + HEAD);
  assert.equal(snap.colcount, cols.length);
  for (const h of snap.head) assert.equal(h.text, cols[h.col - 1].header, `header ${h.col}`);
  const headAt = new Map(snap.head.map((h) => [h.col, h]));
  for (const r of snap.rows) {
    const row = model[r.index - 1 - HEAD];
    assert.ok(row, `row ${r.index}`);
    if (row.kind === 'group') {
      assert.deepEqual(r.cells.map((c) => [c.col, c.span]), [[1, String(cols.length)]]);
      assert.equal(r.cells[0].text, `${row.value} (${row.count})`);
      assert.equal(r.level, String(row.depth + 1));
      assert.equal(r.expanded, String(!row.collapsed));
      continue;
    }
    const record = store.get(row.id);
    assert.equal(r.level, String(1 + row.level + 1), `aria-level of ${row.id}`);
    assert.equal(r.expanded, row.hasChildren ? String(row.expanded) : null);
    for (const c of r.cells) {
      const col = cols[c.col - 1];
      assert.equal(c.text, text(col.value(record)), `row ${r.index} col ${c.col}`);
      assert.equal(c.toggle !== null, col.id === tree, `row ${r.index} col ${c.col}: toggle only in the tree column`);
      const h = headAt.get(c.col);
      if (!h) continue;
      assert.equal(c.left, h.left, `row ${r.index} col ${c.col} under its header`);
      assert.equal(c.width, h.width, `row ${r.index} col ${c.col} as wide as its header`);
    }
  }
}

/** Center columns [start, end) intersecting the column window at `left`, as display column numbers (1-based). */
function centerWindow(left, width) {
  const lo = left - OVERSCAN;
  const hi = left + width - PINNED_WIDTH + OVERSCAN;
  const out = [];
  let x = 0;
  for (let d = 2; d < columns.length; d++) {
    const w = columns[d].width;
    if (x + w > lo && x < hi) out.push(d + 1);
    x += w;
  }
  return out;
}

test('10,000 x 30: at most 60 DOM rows, cells bounded by the column window', { skip }, async (t) => {
  const tab = await open();
  const snap = await snapshot(tab);
  const cells = snap.rows.reduce((n, r) => n + r.cells.length, 0);
  const perRow = 2 + centerWindow(0, snap.width).length;
  t.diagnostic(`grid DOM: ${snap.rows.length} rows, ${cells} cells (${perRow} per record row of ${columns.length} columns)`);
  assert.ok(snap.rows.length <= 60, `${snap.rows.length} rows`);
  for (const r of snap.rows) if (r.cells[0].span === null) assert.equal(r.cells.length, perRow, `row ${r.index}`);
  assertMatches(snap, expected());
  await tab.close();
});

test('after scrolling both axes, aria indexes, cell texts, and column positions match the row model', { skip }, async () => {
  const tab = await open();
  for (const [top, left] of [[5000 * ROW, 1500], [100, 0], [9990 * ROW, 99_999], [2500 * ROW + 7, 640]]) {
    await scrollTo(tab, top, left);
    const snap = await snapshot(tab);
    assertMatches(snap, expected());
    const first = Math.floor(snap.top / ROW) + 1 + HEAD;
    const last = Math.min(Math.ceil((snap.top + snap.height - HEAD * ROW) / ROW) + HEAD, snap.rowcount);
    const shown = new Set(snap.rows.map((r) => r.index));
    for (let i = first; i <= last; i++) assert.ok(shown.has(i), `visible row ${i} at scrollTop ${snap.top}`);
    for (const r of snap.rows.filter((r) => r.cells[0].span === null)) {
      assert.deepEqual(r.cells.map((c) => c.col), [1, 2, ...centerWindow(snap.left, snap.width)], `row ${r.index} columns at scrollLeft ${snap.left}`);
      assert.deepEqual(r.cells.slice(0, 2).map((c) => c.left), [0, 180], 'pinned cells stay put');
    }
  }
  await tab.close();
});

const active = (tab) =>
  tab.evaluate(() => {
    const a = document.activeElement;
    const g = document.querySelector('.fs-grid');
    const r = a.getBoundingClientRect();
    const box = g.getBoundingClientRect();
    const row = Number(a.parentElement.getAttribute('aria-rowindex'));
    return {
      row,
      col: Number(a.getAttribute('aria-colindex')),
      label: a.querySelector('.fs-grid-label')?.textContent ?? null,
      tabindex: a.tabIndex,
      tabbable: g.querySelectorAll('[tabindex="0"]').length,
      visible: (row <= 2 || (r.top >= box.top + 64 - 0.5 && r.bottom <= box.top + g.clientHeight + 0.5)) && (a.dataset.pin !== undefined || (r.left >= box.left + 260 - 0.5 && r.right <= box.left + g.clientWidth + 0.5)),
      last: window.focusLog.at(-1) && { row: window.focusLog.at(-1).row, col: window.focusLog.at(-1).col },
    };
  });

test('keyboard moves one roving tab stop across header rows, pinned and scrolled columns, and rows', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.grid.focusCell(1, 0));
  const expectAt = async (row, col, why) => {
    const a = await active(tab);
    assert.deepEqual({ row: a.row, col: a.col }, { row, col }, why);
    assert.equal(a.tabindex, 0, why);
    assert.equal(a.tabbable, 1, `${why}: one tab stop`);
    assert.ok(a.visible, `${why}: scrolled into view`);
    assert.deepEqual(a.last, { row: row - 1 - HEAD, col: col - 1 }, `${why}: focus event`);
  };
  await expectAt(4, 1, 'focusCell');
  for (let col = 2; col <= columns.length; col++) {
    await tab.keyboard.press('ArrowRight');
    await expectAt(4, col, `ArrowRight to ${col}`);
  }
  await tab.keyboard.press('ArrowRight');
  await expectAt(4, columns.length, 'right edge clamps');
  await tab.keyboard.press('Home');
  await expectAt(4, 1, 'Home');
  await tab.keyboard.press('End');
  await expectAt(4, columns.length, 'End');
  for (let col = columns.length - 1; col >= 1; col--) {
    await tab.keyboard.press('ArrowLeft');
    await expectAt(4, col, `ArrowLeft to ${col}`);
  }
  await tab.keyboard.press('ArrowDown');
  await expectAt(5, 1, 'ArrowDown');
  await tab.keyboard.press('PageDown');
  // The grid fills the window under the page header.
  const height = await tab.evaluate(() => document.getElementById('root').clientHeight);
  const page = Math.floor((height - HEAD * ROW) / ROW);
  await expectAt(5 + page, 1, 'PageDown');
  await tab.keyboard.press('PageUp');
  await expectAt(5, 1, 'PageUp');
  await tab.keyboard.press('Control+End');
  await expectAt(10_004 + HEAD, columns.length, 'Ctrl+End');
  await tab.keyboard.press('Control+Home');
  await expectAt(1, 1, 'Ctrl+Home lands on the first column header');
  assert.equal((await active(tab)).label, 'Name');
  await tab.keyboard.press('ArrowDown');
  await expectAt(2, 1, 'the filter row is the second row');
  await tab.keyboard.press('ArrowDown');
  await expectAt(3, 1, 'then the first group row');
  await tab.keyboard.press('ArrowRight');
  await expectAt(3, 1, 'a group row has one cell');
  await tab.close();
});

test('the focused cell stays mounted and focused while scrolled far away, and the next key brings it back', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    window.grid.focusCell(3, 20);
    document.activeElement.mark = 'kept';
  });
  await scrollTo(tab, 7000 * ROW, 0);
  const far = await tab.evaluate(() => {
    const a = document.activeElement;
    return { mark: a.mark, connected: a.isConnected, col: a.getAttribute('aria-colindex'), row: a.parentElement.getAttribute('aria-rowindex'), rows: document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])').length };
  });
  assert.deepEqual(far, { mark: 'kept', connected: true, col: '21', row: String(4 + HEAD), rows: far.rows });
  assert.ok(far.rows <= 60, `${far.rows} rows`);
  await tab.keyboard.press('ArrowDown');
  const a = await active(tab);
  assert.deepEqual({ row: a.row, col: a.col, visible: a.visible }, { row: 5 + HEAD, col: 21, visible: true });
  await tab.close();
});

test('group by due month shows month names and an empty April group from order', { skip }, async () => {
  const tab = await open(undefined, '?rows=10&group=month&locale=en-US');
  const model = deriveRows(createStore({ getId: (r) => r.id, records: makeItems(10) }), monthQuery({ locale: 'en-US' })).rows;
  const counts = model.filter((r) => r.kind === 'group').map((r) => r.count);
  assert.deepEqual(counts.slice(-1), [0], 'April has no record and still shows');
  const names = ['January 2026', 'February 2026', 'March 2026', 'April 2026'];
  const shown = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row][aria-expanded]:not([hidden])')].filter((r) => r.querySelector('[aria-colspan]')).map((r) => r.querySelector('[role=gridcell]').lastChild.textContent));
  assert.deepEqual(shown, names.map((n, i) => `${n} (${counts[i]})`));
  const sheet = await tab.evaluate(() => window.gridSheet(window.grid, { format: 'csv' }).rows.map((r) => String((r.cells ?? r)[0]?.value ?? (r.cells ?? r)[0])));
  assert.deepEqual(sheet.filter((c) => names.some((n) => c.startsWith(n))), shown, 'the sheet group text is the screen text');
  await tab.close();
});

test('Enter and Space toggle tree rows and group rows; rows below follow the row model', { skip }, async () => {
  const tab = await open();
  const check = async (q, why) => {
    await frames(tab);
    const snap = await snapshot(tab);
    assertMatches(snap, expected(q));
    return snap;
  };
  await tab.evaluate(() => window.grid.focusCell(1, 1));
  await tab.keyboard.press('Enter');
  await check({}, 'Enter on a read-only cell off the tree column does nothing');
  await tab.keyboard.press('Home');
  await tab.keyboard.press('Enter');
  const collapsed = await check({ collapsed: new Set([10]) }, 'Enter collapses');
  assert.equal(collapsed.rowcount, 10_004 + HEAD - 9);
  assert.deepEqual(await active(tab).then((a) => [a.row, a.col]), [2 + HEAD, 1], 'focus stays on the toggled row');
  await tab.keyboard.press(' ');
  await check({}, 'Space expands');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('Enter');
  const group = await check({ collapsedGroups: new Set(['["East"]']) }, 'Enter collapses a group');
  assert.equal(group.rowcount, 10_004 + HEAD - 2500);
  await tab.keyboard.press(' ');
  await check({}, 'Space expands a group');
  await tab.close();
});

test('onRowsChange follows every re-derive; onQueryChange reports only the collapse changes the grid makes', { skip }, async () => {
  const tab = await open();
  const logs = () =>
    tab.evaluate(() => {
      const rows = window.grid.getRows();
      return {
        rows: window.rowsLog.length,
        latest: window.rowsLog.at(-1) === rows,
        ids: rows.rows.map((r) => (r.kind === 'record' ? r.id : r.key)),
        queries: window.queryLog.map((q) => ({ collapsed: [...(q.collapsed ?? [])], groups: [...(q.collapsedGroups ?? [])], parent: typeof q.parent })),
      };
    });
  const idsOf = (rows) => rows.map((r) => (r.kind === 'record' ? r.id : r.key));
  let now = await logs();
  assert.equal(now.rows, 0, 'creation fires no onRowsChange');
  assert.deepEqual(now.ids, idsOf(expected()), 'getRows reads the first rows');
  await tab.evaluate(() => window.grid.focusCell(1, 0));
  await tab.keyboard.press('Enter');
  now = await logs();
  assert.deepEqual([now.rows, now.latest], [1, true], 'a keyboard collapse re-derives once');
  assert.deepEqual(now.ids, idsOf(expected({ collapsed: new Set([10]) })));
  assert.deepEqual(now.queries, [{ collapsed: [10], groups: [], parent: 'function' }], 'the query setQuery would take, with the rest of the query kept');
  await tab.evaluate(() => window.store.transact((d) => d.update(11, (r) => ({ ...r, name: 'renamed' }))));
  await tab.evaluate(() => window.grid.setQuery(window.query));
  await tab.click('[role=columnheader][aria-colindex="2"] .fs-grid-label');
  now = await logs();
  assert.deepEqual([now.rows, now.latest, now.queries.length], [4, true, 1], 'a store write, setQuery, and a sort re-derive without a query change');
  assert.deepEqual(now.ids, idsOf(deriveRows(store, { ...query, sort: [{ value: (r) => r.id, dir: 'asc' }] }).rows));
  const first = now.ids[0];
  await tab.click('.fs-grid-body [aria-rowindex="3"] .fs-grid-toggle');
  now = await logs();
  assert.deepEqual(now.queries.at(-1), { collapsed: [], groups: [first], parent: 'function' }, 'a toggle click collapses the first group');
  assert.deepEqual([now.rows, now.latest], [5, true]);
  await tab.close();
});

test('a store transaction updates the visible cell in place without remounting the grid', { skip }, async () => {
  const tab = await open();
  const cellSel = `[aria-rowindex="${3 + HEAD}"] [aria-colindex="4"]`;
  const before = await tab.evaluate((sel) => {
    const g = document.querySelector('.fs-grid');
    g.mark = 'grid';
    const cell = g.querySelector(sel);
    cell.mark = 'cell';
    return cell.textContent;
  }, cellSel);
  assert.equal(before, text(store.get(11).metrics[0]));
  const after = await tab.evaluate((sel) => {
    window.store.transact((d) => d.update(11, (r) => ({ ...r, metrics: [123456, ...r.metrics.slice(1)] })));
    const g = document.querySelector('.fs-grid');
    const cell = g.querySelector(sel);
    return { grid: g.mark, cell: cell.mark, text: cell.textContent, grids: document.querySelectorAll('.fs-grid').length };
  }, cellSel);
  assert.deepEqual(after, { grid: 'grid', cell: 'cell', text: '123456', grids: 1 });
  await tab.close();
});

test('4x CPU wheel scroll on both axes has no long task, no slow page frame, no blank frame', { skip }, async (t) => {
  await timingGate(t, 'grid 4x CPU scroll', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      const tab = await open(context);
      await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await watchFrames(tab, 640, 400);
      await tab.evaluate(() => {
        window.__blank = 0;
        window.__rec = true;
        const g = document.querySelector('.fs-grid');
        const tick = () => {
          const r = g.getBoundingClientRect();
          // Points near the bottom corners of the scrolling area must land on a cell with content.
          for (const x of [r.left + 260 + 20, r.left + g.clientWidth - 20]) {
            const cell = document.elementFromPoint(x, r.top + g.clientHeight - 12)?.closest('[role=gridcell]');
            if (!cell || cell.closest('[hidden]') || !cell.textContent) window.__blank++;
          }
          if (window.__rec) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      for (let i = 0; i < 60; i++) {
        await tab.mouse.wheel(0, 400);
        await tab.waitForTimeout(16);
      }
      let left = 0;
      for (let i = 0; i < 20; i++) {
        await tab.mouse.wheel(i < 10 ? 400 : -400, 0);
        await tab.waitForTimeout(16);
        if (i === 9) left = await tab.evaluate(() => document.querySelector('.fs-grid').scrollLeft);
      }
      await tab.waitForTimeout(500);
      const v = frameVerdict(await stopFrames(tab));
      const { blank, top } = await tab.evaluate(() => {
        window.__rec = false;
        const g = document.querySelector('.fs-grid');
        return { blank: window.__blank, top: g.scrollTop };
      });
      t.diagnostic(`grid 4x CPU: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, host stalls ${JSON.stringify(v.stalls)}, blank ${blank}, scrolled ${top}px down, ${left}px across`);
      assert.ok(top >= 15_000, `scrolled ${top}`);
      assert.ok(left >= 2000, `scrolled across ${left}`);
      timing.equal(v.longTasks, 0, 'long tasks');
      timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
      timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
      assert.equal(blank, 0, 'blank frames');
    } finally {
      await context.close();
    }
  });
});

// Column interactions: sorting, header filters, column ordering, pinning, visibility, and resizing and autosizing.

const byId = new Map(columns.map((c) => [c.id, c]));
const ids = () => columns.map((c) => c.id);
const inOrder = (list) => list.map((id) => byId.get(id));
const sortBy = (...keys) => ({ sort: keys.map(([id, dir]) => ({ value: byId.get(id).value, dir })) });
/** Body rows and header cells of the page agree with the row model under `q` and the visible column order `order`. */
const check = async (tab, q, order = ids(), tree = 'name') => {
  await frames(tab);
  const snap = await snapshot(tab);
  assertMatches(snap, expected(q), inOrder(order), tree);
  return snap;
};
const sorted = (snap) => Object.fromEntries(snap.head.filter((h) => h.sort).map((h) => [h.text, [h.sort, h.mark]]));
const headerBox = (tab, label) =>
  tab.evaluate((label) => {
    const c = [...document.querySelectorAll('[role=columnheader]')].find((h) => h.querySelector('.fs-grid-label').textContent === label);
    const r = c.getBoundingClientRect();
    return { left: r.left, right: r.right, width: r.width, mid: r.top + r.height / 2 };
  }, label);
const focusHeader = (tab, label) =>
  tab.evaluate((label) => {
    const c = [...document.querySelectorAll('[role=columnheader]')].find((h) => h.querySelector('.fs-grid-label').textContent === label);
    window.grid.focusCell(-2, Number(c.getAttribute('aria-colindex')) - 1);
  }, label);
const activeLabel = (tab) => tab.evaluate(() => document.activeElement.getAttribute('aria-label'));
/** Opens the focused header's column menu with Alt+ArrowDown and activates `label` with ArrowDown and Enter. */
const menu = async (tab, label) => {
  await tab.keyboard.press('Alt+ArrowDown');
  const seen = [];
  for (let i = 0; i < 20; i++) {
    const t = await tab.evaluate(() => (document.activeElement.getAttribute('role') === 'menuitem' ? document.activeElement.textContent : null));
    if (t === label) break;
    seen.push(t);
    await tab.keyboard.press('ArrowDown');
  }
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), label, `menu has ${label}: ${seen}`);
  await tab.keyboard.press('Enter');
};
const lastState = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.stateLog.at(-1))));

test('header sort: Enter cycles asc, desc, none; Shift adds keys; clicks do the same; order matches deriveRows', { skip }, async () => {
  const tab = await open();
  await focusHeader(tab, 'Estimate h');
  await tab.keyboard.press('Enter');
  let snap = await check(tab, sortBy(['m1', 'asc']));
  assert.deepEqual(sorted(snap), { 'Estimate h': ['ascending', '▲'] });
  await tab.keyboard.press('Enter');
  await check(tab, sortBy(['m1', 'desc']));
  await tab.keyboard.press('Enter');
  snap = await check(tab, {});
  assert.deepEqual(sorted(snap), {}, 'third press removes the sort');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Shift+Enter');
  snap = await check(tab, sortBy(['m1', 'asc'], ['m2', 'asc']));
  assert.deepEqual(sorted(snap), { 'Estimate h': ['ascending', '▲1'], 'Spent h': ['ascending', '▲2'] });
  await tab.keyboard.press('Shift+Enter');
  await check(tab, sortBy(['m1', 'asc'], ['m2', 'desc']));
  await tab.keyboard.press('Shift+Space');
  await check(tab, sortBy(['m1', 'asc']));
  const region = await headerBox(tab, 'Region');
  await tab.mouse.click(region.left + 20, region.mid);
  await check(tab, sortBy(['region', 'asc']));
  const id = await headerBox(tab, 'ID');
  await tab.keyboard.down('Shift');
  await tab.mouse.click(id.left + 20, id.mid);
  await tab.mouse.click(id.left + 20, id.mid);
  await tab.keyboard.up('Shift');
  snap = await check(tab, sortBy(['region', 'asc'], ['id', 'desc']));
  assert.deepEqual(sorted(snap), { Region: ['ascending', '▲1'], ID: ['descending', '▼2'] });
  assert.equal(await tab.getByRole('columnheader', { name: 'ID, sort priority 2', exact: true }).count(), 1, 'the priority is in the accessible name');
  assert.equal(await tab.getByRole('columnheader', { name: 'Region, sort priority 1', exact: true }).count(), 1);
  assert.deepEqual((await lastState(tab)).sort, [{ col: 'region', dir: 'asc' }, { col: 'id', dir: 'desc' }]);
  await tab.close();
});

test('header filters: text, number range, date range, and set filter match a reference filter on the scenario data', { skip }, async () => {
  const tab = await open();
  await tab.getByLabel('Name filter', { exact: true }).click();
  await tab.keyboard.type('Greenhouse');
  const name = (r) => r.name.includes('Greenhouse');
  await check(tab, { filter: name });
  assert.equal(await activeLabel(tab), 'Name filter', 'typing keeps focus in the editor');
  await tab.getByLabel('Estimate h minimum').click();
  await tab.keyboard.type('100');
  await tab.getByLabel('Estimate h maximum').click();
  await tab.keyboard.type('300');
  const range = (r) => name(r) && r.metrics[0] >= 100 && r.metrics[0] <= 300;
  await check(tab, { filter: range });
  await tab.getByLabel('Region filter: All').click();
  await tab.getByRole('checkbox', { name: 'East' }).click();
  await tab.getByRole('checkbox', { name: 'West' }).click();
  await tab.keyboard.press('Escape');
  assert.equal(await activeLabel(tab), 'Region filter: 2 selected', 'Escape returns to the set filter button');
  const set = (r) => range(r) && (r.region === 'North' || r.region === 'South');
  await check(tab, { filter: set });
  await tab.evaluate(() => window.grid.focusCell(-1, 29));
  // Date inputs take locale-specific keystrokes, so the value is set with fill, which fires the input event.
  await tab.getByLabel('Due from').fill('2026-03-01');
  await tab.getByLabel('Due to').fill('2026-06-30');
  const all = (r) => set(r) && r.due >= '2026-03-01' && r.due <= '2026-06-30';
  await scrollTo(tab, 0, 0);
  const snap = await check(tab, { filter: all });
  const matching = store.ids().filter((id) => all(store.get(id))).length;
  assert.ok(matching > 0 && matching < 2000, `${matching} records match`);
  assert.ok(snap.rowcount - HEAD > matching, 'every match shows, with its tree context and groups');
  assert.deepEqual((await lastState(tab)).filters, {
    name: { kind: 'text', op: 'contains', value: 'Greenhouse' },
    m1: { kind: 'number', min: 100, max: 300 },
    region: { kind: 'set', values: ['North', 'South'] },
    due: { kind: 'date', from: '2026-03-01', to: '2026-06-30' },
  });
  await tab.getByLabel('Name filter operator').selectOption('startsWith');
  await scrollTo(tab, 0, 0);
  await check(tab, { filter: (r) => all(r) && r.name.startsWith('Greenhouse') });
  await tab.getByLabel('Name filter', { exact: true }).fill('GREENHOUSE RETROFIT 1');
  await check(tab, { filter: (r) => all(r) && r.name.startsWith('Greenhouse retrofit 1') }, ids(), 'name');
  await tab.getByLabel('Name filter operator').selectOption('equals');
  await check(tab, { filter: (r) => all(r) && r.name === 'Greenhouse retrofit 1' });
  await tab.close();
});

test('No date shows undated rows', { skip }, async () => {
  const tab = await open();
  const undated = [5, 17, 4321];
  const local = createStore({ getId: (r) => r.id, records: makeItems(10_000).map((r) => (undated.includes(r.id) ? { ...r, due: '' } : r)) });
  const want = (filter) => deriveRows(local, { ...query, filter }).rows;
  await tab.evaluate((ids) => window.store.transact((d) => ids.forEach((id) => d.update(id, { due: '' }))), undated);
  const dueHeader = () => tab.evaluate(() => window.grid.focusCell(-2, 29));
  /** The Due filter cell's controls that take room: no select while it filters between dates, so the dates keep their width. */
  const shown = () =>
    tab.evaluate(() => {
      const h = [...document.querySelectorAll('[role=columnheader]')].find((e) => e.querySelector('.fs-grid-label').textContent === 'Due');
      const f = document.querySelector(`.fs-grid-fcell[aria-colindex="${h.getAttribute('aria-colindex')}"]`);
      return [...f.querySelectorAll('input,select')].filter((e) => e.getClientRects().length).map((e) => e.getAttribute('aria-label'));
    });
  await dueHeader();
  assert.deepEqual(await shown(), ['Due from', 'Due to']);
  await menu(tab, 'No date');
  await scrollTo(tab, 0, 0);
  await frames(tab);
  assertMatches(await snapshot(tab), want((r) => r.due === ''));
  assert.deepEqual((await lastState(tab)).filters, { due: { kind: 'blank', blank: true } });
  // The scroll home took Due out of view; back in view its filter cell is drawn from the state.
  await dueHeader();
  const op = tab.getByLabel('Due filter operator');
  assert.deepEqual(await op.evaluate((s) => [s.options[0], ...[...s.options].slice(-2)].map((o) => o.text)), ['Between', 'No date', 'Has date'], 'the ranges that move with the day come between');
  assert.deepEqual([await op.inputValue(), await shown()], ['blank', ['Due filter operator']], 'the choice takes the place of the two dates');
  await dueHeader();
  await menu(tab, 'Has date');
  await scrollTo(tab, 0, 0);
  await frames(tab);
  assertMatches(await snapshot(tab), want((r) => r.due !== ''));
  assert.deepEqual((await lastState(tab)).filters, { due: { kind: 'blank', blank: false } });
  await dueHeader();
  await op.selectOption({ label: 'Between' });
  assert.deepEqual([(await lastState(tab)).filters, await shown(), await activeLabel(tab)], [{}, ['Due from', 'Due to'], 'Due from'], 'between drops the filter and gives back the dates');
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('Enter');
  assert.equal(await activeLabel(tab), 'Due from', 'Enter after Between enters the dates, not the hidden choice');
  await dueHeader();
  await menu(tab, 'No date');
  await tab.getByLabel('Clear Due filter').click();
  assert.deepEqual([(await lastState(tab)).filters, await shown()], [{}, ['Due from', 'Due to']], 'clear goes back to between and no filter');
  await tab.evaluate(() => window.grid.focusCell(-1, 29));
  await tab.keyboard.press('Enter');
  assert.equal(await activeLabel(tab), 'Due from', 'Enter after Clear enters the dates');
  await tab.close();
});

test('a filter cell is a grid cell: Enter moves into its editors, Tab cycles them, Escape returns', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.grid.focusCell(-1, 3));
  const where = () => tab.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.className);
  assert.equal(await where(), 'fs-grid-cell fs-grid-fcell');
  await tab.keyboard.press('Enter');
  assert.equal(await where(), 'Estimate h minimum');
  await tab.keyboard.press('Tab');
  assert.equal(await where(), 'Estimate h maximum');
  await tab.keyboard.press('Tab');
  assert.equal(await where(), 'Estimate h minimum');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await where(), 'Estimate h minimum', 'arrows stay in the editor');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await active(tab).then((a) => [a.row, a.col, a.tabindex]), [2, 4, 0]);
  await tab.keyboard.press('ArrowUp');
  assert.deepEqual(await active(tab).then((a) => [a.row, a.label]), [1, 'Estimate h']);
  await tab.close();
});

test('resize by pointer drag and by keyboard mode honors minWidth and keeps cells under the header; double-click autosizes', { skip }, async () => {
  const tab = await open();
  const m1 = await headerBox(tab, 'Estimate h');
  await tab.mouse.move(m1.right - 2, m1.mid);
  await tab.mouse.down();
  await tab.mouse.move(m1.right + 48, m1.mid, { steps: 5 });
  await tab.mouse.up();
  let snap = await check(tab, {});
  assert.equal(snap.head.find((h) => h.text === 'Estimate h').width, 150);
  assert.deepEqual(sorted(snap), {}, 'the drag did not sort');
  await focusHeader(tab, 'Spent h');
  await menu(tab, 'Resize with keyboard');
  for (let i = 0; i < 3; i++) await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Shift+ArrowLeft');
  await tab.keyboard.press('Enter');
  const wider = byId.get('m2').width + 29;
  snap = await check(tab, {});
  assert.equal(snap.head.find((h) => h.text === 'Spent h').width, wider);
  assert.deepEqual(await active(tab).then((a) => [a.row, a.label]), [1, 'Spent h'], 'focus stays on the resized header');
  await menu(tab, 'Resize with keyboard');
  for (let i = 0; i < 30; i++) await tab.keyboard.press('ArrowLeft');
  snap = await check(tab, {});
  assert.equal(snap.head.find((h) => h.text === 'Spent h').width, 40, 'clamped to minWidth');
  await tab.keyboard.press('Escape');
  snap = await check(tab, {});
  assert.equal(snap.head.find((h) => h.text === 'Spent h').width, wider, 'Escape restores the width');
  const before = await headerBox(tab, 'Region');
  await tab.mouse.dblclick(before.right - 2, before.mid);
  await frames(tab);
  const fit = await tab.evaluate(() => {
    const cells = [...document.querySelectorAll('.fs-grid-head:first-child [aria-colindex="3"], .fs-grid-body [aria-colindex="3"]')].filter((c) => !c.closest('[hidden]') && !c.classList.contains('fs-grid-group'));
    // A header label shrinks inside its flex cell, so the header overflows at the label.
    const cut = (c) => {
      const t = c.querySelector('.fs-grid-label') ?? c;
      return t.scrollWidth > t.clientWidth;
    };
    const overflow = cells.filter(cut).length;
    const width = cells[0].getBoundingClientRect().width;
    for (const c of cells) c.style.width = `${width - 2}px`;
    const tighter = cells.filter(cut).length;
    for (const c of cells) c.style.width = `${width}px`;
    return { overflow, tighter, width, cells: cells.length };
  });
  assert.ok(fit.cells > 10, `${fit.cells} cells`);
  assert.equal(fit.overflow, 0, 'no rendered cell is cut off');
  assert.ok(fit.tighter > 0, `width ${fit.width} fits the widest content: 2px less cuts a cell off`);
  assert.notEqual(fit.width, before.width);
  await check(tab, {});
  await tab.close();
});

test('reorder by pointer drag and Ctrl+Shift+Arrow stays within the pinned side', { skip }, async () => {
  const tab = await open();
  const m2 = await headerBox(tab, 'Spent h');
  const region = await headerBox(tab, 'Region');
  await tab.mouse.move(m2.left + 20, m2.mid);
  await tab.mouse.down();
  await tab.mouse.move(region.left + 15, region.mid, { steps: 8 });
  assert.equal(await tab.evaluate(() => document.querySelector('[data-drop]')?.dataset.drop), 'before', 'drop indicator');
  await tab.mouse.up();
  let order = ['name', 'id', 'm2', 'region', 'm1', ...ids().slice(5)];
  const snap = await check(tab, {}, order);
  assert.deepEqual(sorted(snap), {}, 'the drag did not sort');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('[data-drop]').length), 0);
  const name = await headerBox(tab, 'Name');
  const moved = await headerBox(tab, 'Spent h');
  await tab.mouse.move(moved.left + 20, moved.mid);
  await tab.mouse.down();
  await tab.mouse.move(name.left + 10, name.mid, { steps: 8 });
  await tab.mouse.up();
  await check(tab, {}, order, 'name');
  await focusHeader(tab, 'Region');
  await tab.keyboard.press('Control+Shift+ArrowRight');
  order = ['name', 'id', 'm2', 'm1', 'region', ...ids().slice(5)];
  await check(tab, {}, order);
  assert.deepEqual(await active(tab).then((a) => [a.col, a.label]), [5, 'Region'], 'focus follows the moved header');
  await focusHeader(tab, 'ID');
  await tab.keyboard.press('Control+Shift+ArrowRight');
  await check(tab, {}, order);
  await tab.keyboard.press('Control+Shift+ArrowLeft');
  order = ['id', 'name', ...order.slice(2)];
  const after = await check(tab, {}, order);
  assert.deepEqual(await active(tab).then((a) => [a.col, a.label]), [1, 'ID']);
  assert.deepEqual(after.rows.find((r) => r.cells.length > 1).cells.slice(0, 2).map((c) => c.left), [0, 80], 'the pinned block keeps its sticky offsets');
  assert.deepEqual((await lastState(tab)).columns.map((c) => c.id), order);
  await tab.close();
});

test('pin and unpin from the menu and the API keep focus on the same column', { skip }, async () => {
  const tab = await open();
  await focusHeader(tab, 'Remaining h');
  await menu(tab, 'Pin to left');
  let order = ['name', 'id', 'm3', 'region', 'm1', 'm2', ...ids().slice(6)];
  const snap = await check(tab, {}, order);
  assert.deepEqual(await active(tab).then((a) => [a.row, a.col, a.label, a.tabbable]), [1, 3, 'Remaining h', 1]);
  assert.deepEqual(snap.rows.find((r) => r.cells.length > 1).cells.slice(0, 3).map((c) => c.left), [0, 180, 260]);
  await scrollTo(tab, 0, 600);
  assert.equal((await headerBox(tab, 'Remaining h')).left, 260, 'a pinned column stays put while scrolling across');
  await scrollTo(tab, 0, 0);
  await menu(tab, 'Pin to right');
  order = ['name', 'id', 'region', 'm1', 'm2', ...ids().slice(6), 'm3'];
  await check(tab, {}, order);
  assert.deepEqual(await active(tab).then((a) => [a.col, a.label]), [30, 'Remaining h']);
  const right = await headerBox(tab, 'Remaining h');
  assert.equal(Math.round(right.right), await tab.evaluate(() => document.querySelector('.fs-grid').clientWidth), 'right-pinned at the right edge');
  await menu(tab, 'Unpin');
  await scrollTo(tab, 0, 0);
  await check(tab, {}, order);
  assert.deepEqual(await active(tab).then((a) => [a.col, a.label]), [30, 'Remaining h'], 'unpinned next to the side it left');
  await tab.evaluate(() => window.grid.focusCell(4, 3));
  const before = await active(tab);
  await tab.evaluate(() => window.grid.pinColumn('m1', 'end'));
  order = ['name', 'id', 'region', 'm2', ...ids().slice(6), 'm3', 'm1'];
  await scrollTo(tab, 0, 0);
  await check(tab, {}, order);
  const after = await active(tab);
  assert.deepEqual([after.row, after.col], [before.row, 30], 'focus stays on the same record and column');
  assert.deepEqual(after.last, { row: 4, col: 29 }, 'the focus event reports the new display column');
  await tab.evaluate(() => window.grid.pinColumn('m1', null));
  assert.deepEqual(await active(tab).then((a) => [a.row, a.col]), [before.row, 30]);
  await tab.close();
});

test('hidden columns leave aria-colcount and aria-colindex contiguous; the columns panel shows them again', { skip }, async () => {
  const tab = await open();
  await focusHeader(tab, 'Region');
  await menu(tab, 'Hide column');
  let order = ids().filter((id) => id !== 'region');
  const snap = await check(tab, {}, order);
  assert.equal(snap.colcount, 29);
  for (const r of snap.rows.filter((r) => r.cells.length > 1)) {
    const cols = r.cells.map((c) => c.col);
    assert.deepEqual(cols, [...cols].sort((a, b) => a - b));
    assert.ok(cols.every((c) => c >= 1 && c <= 29));
  }
  assert.equal(snap.rows.find((r) => r.cells[0].span).cells[0].span, '29', 'a group row spans the visible columns');
  assert.deepEqual(await active(tab).then((a) => [a.col, a.label]), [3, 'Estimate h'], 'focus moves to the column that took its place');
  await menu(tab, 'Manage columns');
  assert.equal(await tab.evaluate(() => document.activeElement.closest('[role=dialog]')?.getAttribute('aria-label')), 'Columns');
  const box = tab.getByRole('checkbox', { name: 'Region' });
  assert.equal(await box.isChecked(), false);
  await box.click();
  await tab.getByRole('checkbox', { name: 'Estimate h', exact: true }).press('Space');
  order = ids().filter((id) => id !== 'm1');
  await check(tab, {}, order);
  await tab.keyboard.press('Escape');
  assert.equal(await active(tab).then((a) => a.row), 1, 'Escape returns to the header row');
  await tab.close();
});

test('the column state saved from onColumnStateChange restores the same DOM in a fresh page', { skip }, async () => {
  const tab = await open();
  await focusHeader(tab, 'Estimate h');
  await menu(tab, 'Sort descending');
  await focusHeader(tab, 'ID');
  await tab.keyboard.press('Shift+Enter');
  await tab.getByLabel('Name filter', { exact: true }).click();
  await tab.keyboard.type('Design');
  await focusHeader(tab, 'Spent h');
  await menu(tab, 'Resize with keyboard');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  await focusHeader(tab, 'Region');
  await tab.keyboard.press('Control+Shift+ArrowRight');
  await tab.evaluate(() => window.grid.pinColumn('m4', 'start'));
  await focusHeader(tab, 'Points');
  await menu(tab, 'Hide column');
  await tab.getByLabel('Region filter: All').click();
  await tab.getByRole('checkbox', { name: 'North' }).click();
  await tab.keyboard.press('Escape');
  const saved = await lastState(tab);
  assert.deepEqual(await tab.evaluate(() => JSON.parse(JSON.stringify(window.grid.getColumnState()))), saved);
  assert.equal(saved.columns.find((c) => c.id === 'm5').hidden, true);
  await scrollTo(tab, 0, 0);
  const a = await snapshot(tab);
  const fresh = await open(undefined, `?state=${encodeURIComponent(JSON.stringify(saved))}`);
  const b = await snapshot(fresh);
  assert.deepEqual(b, a);
  const order = saved.columns.filter((c) => !c.hidden).map((c) => c.id);
  assertMatches(b, expected({ ...sortBy(['m1', 'desc'], ['id', 'asc']), filter: (r) => r.name.includes('Design') && r.region !== 'North' }), inOrder(order));
  assert.equal(await fresh.evaluate(() => window.stateLog.length), 0, 'restoring fires no change');
  await fresh.close();
  await tab.close();
});

test('a corrupt saved state still builds the grid with the well-formed parts', { skip }, async () => {
  const corrupt = { columns: [null, { id: 'm1', width: 1e9 }, 'x'], sort: { col: 'id' }, filters: { __proto__: null, region: { kind: 'set', values: 'North' }, id: { kind: 'number', max: 5 } } };
  const tab = await open(undefined, `?state=${encodeURIComponent(JSON.stringify(corrupt))}`);
  const state = await tab.evaluate(() => window.grid.getColumnState());
  assert.equal(state.columns.find((c) => c.id === 'm1').width, 4000, 'width capped');
  assert.deepEqual(state.sort, []);
  assert.deepEqual(state.filters, { id: { kind: 'number', max: 5 } });
  assert.deepEqual(state.columns.slice(0, 4).map((c) => c.id), ['name', 'id', 'm1', 'region'], 'saved order kept for the valid entry');
  assertMatches(await snapshot(tab), expected({ filter: (r) => r.id <= 5 }), inOrder(state.columns.map((c) => c.id)));
  await tab.close();
});

test('axe finds no serious or critical violation with the column menu, the set filter, or the columns panel open', { skip }, async () => {
  const tab = await open();
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const audit = async (why) => {
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], why);
  };
  await focusHeader(tab, 'Name');
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('role')), 'menuitem');
  await audit('column menu open');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await active(tab).then((a) => [a.row, a.label]), [1, 'Name'], 'Escape closes the menu and returns to the header');
  await tab.getByLabel('Region filter: All').click();
  await audit('set filter open');
  await tab.keyboard.press('Escape');
  await focusHeader(tab, 'Name');
  await menu(tab, 'Manage columns');
  await audit('columns panel open');
  await tab.close();
});

test('setColumns and setQuery move focus through onFocusChange and keep it on the same column id', { skip }, async () => {
  const tab = await open();
  const model = expected();
  const id = model[2600].id;
  await tab.evaluate(() => window.grid.focusCell(2600, 5));
  const at = (q) => expected(q).findIndex((r) => r.kind === 'record' && r.id === id);
  const east = { collapsedGroups: new Set(['["East"]']) };
  await tab.evaluate(() => window.grid.setQuery({ ...window.query, collapsedGroups: new Set(['["East"]']) }));
  let a = await active(tab);
  assert.deepEqual([a.row - 1 - HEAD, a.col], [at(east), 6], 'focus stays on the record');
  assert.deepEqual(a.last, { row: at(east), col: 5 }, 'setQuery fired onFocusChange');
  await tab.evaluate(() => window.grid.setColumns(window.columns.filter((c) => c.id !== 'region')));
  a = await active(tab);
  assert.deepEqual([a.col, a.last], [5, { row: at(east), col: 4 }], 'focus keeps column m3 when a column before it goes');
  const n = await tab.evaluate(() => window.focusLog.length);
  await tab.evaluate(() => window.grid.setColumns(window.columns.filter((c) => c.id !== 'region' && c.id !== 'm3')));
  a = await active(tab);
  assert.equal(a.col, 5, 'with m3 gone, focus takes the nearest visible column');
  assert.equal(await tab.evaluate(() => window.focusLog.at(-1).col), 4);
  assert.equal(await tab.evaluate(() => window.focusLog.length), n + 1, 'the column change fired onFocusChange');
  await tab.close();
});

test('with no rows the header keeps the tab stop; with no columns the grid element does; a cell takes focus back', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.grid.focusCell(3, 2));
  await tab.evaluate(() => window.grid.setQuery({ ...window.query, filter: () => false }));
  let a = await active(tab);
  assert.deepEqual([a.row, a.tabindex, a.tabbable], [2, 0, 1], 'focus moves to the filter row');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-rowcount')), String(HEAD));
  await tab.evaluate(() => window.grid.setQuery(window.query));
  a = await active(tab);
  assert.deepEqual([a.row, a.tabbable], [2, 1]);
  await tab.keyboard.press('ArrowDown');
  assert.equal((await active(tab)).row, 3, 'rows are reachable again');
  await tab.evaluate(() => window.grid.setColumns([]));
  const empty = await tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    return { focused: document.activeElement === g, tabIndex: g.tabIndex, cells: g.querySelectorAll('.fs-grid-cell').length };
  });
  assert.deepEqual(empty, { focused: true, tabIndex: 0, cells: 0 });
  await tab.evaluate(() => window.grid.setColumns(window.columns));
  a = await active(tab);
  assert.deepEqual([a.row, a.col, a.tabindex, a.tabbable], [3, 1, 0, 1], 'a cell takes focus back when columns return');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid').tabIndex), -1);
  await tab.close();
});

test('the tree column is the treeColumn id and keeps the toggle through pinning and reorder', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.grid.pinColumn('name', 'end'));
  let order = ['id', ...ids().slice(2), 'name'];
  await check(tab, {}, order, 'name');
  await tab.evaluate(() => window.grid.focusCell(1, 29));
  await tab.keyboard.press('Enter');
  await check(tab, { collapsed: new Set([10]) }, order, 'name');
  await tab.evaluate(() => window.grid.pinColumn('name', null));
  await tab.evaluate(() => window.grid.focusCell(-2, 29));
  assert.equal((await active(tab)).label, 'Name', 'unpinned to the end of the unpinned columns');
  await tab.keyboard.press('Control+Shift+ArrowLeft');
  order = ['id', ...ids().slice(2, -1), 'name', 'due'];
  await scrollTo(tab, 0, 0);
  await check(tab, { collapsed: new Set([10]) }, order, 'name');
  await tab.close();
});

