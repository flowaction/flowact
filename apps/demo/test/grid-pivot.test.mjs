// One pivot scenario on grid-pivot.html, which uses
// grid-pivot-setup.ts: 10,000 tasks' cost summed and counted by owner and due month. The page must show the
// header bands, cells, and total row, and a `pivot` prop change must show the new pivot with one grid. A day pivot
// keeps a bounded number of cells in the DOM, the keyboard moves the way the arrows point in either
// direction, a pivot over 1,000,000 cells is refused until a filter narrows it, a pivot without `pivotEngine` throws
// RangeError, and locale fa groups by Persian months. After a header sort, a pin from the column menu, and a fold and
// unfold of subtotal rows, every cell checked equals the store's tally, and the row header filter cell's date condition
// keeps the days the day rule bounds: the `from` day from 00:00, the `to` day through 23:59:59. Empty and unreadable dates sit
// after the date cells on either axis, a date column reads by the date reading table, a date filter on a column axis or
// off the axes keeps its days, every total counts the tasks past the filters, and such a filter keeps focus on its line.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { installIconText } from './icon-text.mjs';

const skip = browserSkip();
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const pageOf = (fw) => (fw === 'vanilla' ? 'grid-pivot.html' : `grid-pivot-${fw}.html`);
const QUARTER = { rows: ['owner'], columns: [{ column: 'due', unit: 'quarter' }], values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'count' }] };
const DAY = { rows: ['owner'], columns: [{ column: 'due', unit: 'day' }], values: [{ column: 'cost', fn: 'sum' }] };

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(page) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Every shown row from the top: its index, then each cell as `colindex[+span] text`. A column header's text is its label. */
const shown = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    const rows = [...g.querySelectorAll('[role=row]:not([hidden])')].sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'));
    return {
      colcount: g.getAttribute('aria-colcount'),
      rowcount: g.getAttribute('aria-rowcount'),
      rows: rows.map((r) => [
        r.getAttribute('aria-rowindex'),
        ...[...r.children]
          .sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex'))
          .map((c) => `${c.getAttribute('aria-colindex')}${c.hasAttribute('aria-colspan') ? `+${c.getAttribute('aria-colspan')}` : ''} ${(c.querySelector('.fs-grid-label') ?? c).textContent}`),
      ]),
    };
  });
/** The text of the cell at a 1-based row and column index, mounted or not: the grid scrolls it into view first. A column header's is its label. */
async function cell(tab, row, col, focusRow) {
  await tab.evaluate(([r, c]) => window.grid.focusCell(r, c), [focusRow, col - 1]);
  await frames(tab);
  return tab.evaluate(([r, c]) => {
    const el = document.querySelector(`.fs-grid [aria-rowindex="${r}"] [aria-colindex="${c}"]`);
    return el ? (el.querySelector('.fs-grid-label') ?? el).textContent : null;
  }, [row, col]);
}
/** In the page: the store's tasks that pass `test`, as a count and a cost sum. */
const tally = (tab, test) =>
  tab.evaluate((src) => {
    const keep = new Function('t', `return ${src}`);
    const tasks = window.store.ids().map((id) => window.store.get(id)).filter((t) => keep(t));
    return { count: tasks.length, sum: tasks.reduce((s, t) => s + t.cost, 0) };
  }, test);

test('the vanilla page shows the same pivot, and its totals count and sum every task', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(pageOf(fw));
    runs[fw] = await shown(tab);
    assert.deepEqual(tab.errors, [], fw);
    if (fw === 'vanilla') {
      const all = await tally(tab, 'true');
      const ada = await tally(tab, "t.owner === 'Ada'");
      const jan = await tally(tab, "t.due?.startsWith('2025-01')");
      // 24 months with tasks, then (empty), (unreadable), and Total, two values each, after the row header.
      assert.equal(runs[fw].colcount, '55');
      assert.equal(runs[fw].rowcount, '23', 'two header rows, 20 owners, the total row');
      assert.deepEqual(runs[fw].rows[0].slice(0, 4), ['1', '1 Due', '2+2 Jan 2025', '4+2 Feb 2025']);
      assert.deepEqual(runs[fw].rows[1].slice(0, 4), ['2', '1 Owner', '2 Cost sum', '3 Cost count']);
      assert.equal(runs[fw].rows.at(-1)[1], '1 Total');
      assert.deepEqual([await cell(tab, 23, 2, 20), await cell(tab, 23, 3, 20)], [String(jan.sum), String(jan.count)], 'Jan 2025 totals');
      assert.deepEqual([await cell(tab, 23, 54, 20), await cell(tab, 23, 55, 20)], [String(all.sum), String(all.count)], 'the grand total is every task');
      assert.equal(all.count, 10_000);
      assert.equal(await cell(tab, 3, 1, 0), 'Ada');
      assert.deepEqual([await cell(tab, 3, 54, 0), await cell(tab, 3, 55, 0)], [String(ada.sum), String(ada.count)], 'the row total of Ada');
      assert.deepEqual(await cell(tab, 2, 54, -1), 'Cost sum');
    }
    await tab.done();
  }
});

for (const fw of FRAMEWORKS) {
  test(`${fw}: a new pivot prop shows the new pivot, with one grid`, { skip }, async () => {
    const tab = await open(pageOf(fw));
    await tab.evaluate((next) => window.demo.pivot(next), QUARTER);
    await frames(tab);
    const now = await shown(tab);
    // 8 quarters, (empty), (unreadable), and Total, two values each.
    assert.equal(now.colcount, '23');
    assert.deepEqual(now.rows[0].slice(0, 4), ['1', '1 Due', '2+2 Q1 2025', '4+2 Q2 2025']);
    assert.equal(await tab.$$eval('.fs-grid', (g) => g.length), 1, 'one grid');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}

test('a day pivot of 734 columns keeps a bounded number of cells in the DOM, scrolled to either end', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  await tab.evaluate((next) => window.demo.pivot(next), DAY);
  await frames(tab);
  // 730 days, (empty), (unreadable), Total, after the row header.
  assert.equal(await tab.$eval('.fs-grid', (g) => g.getAttribute('aria-colcount')), '734');
  const widest = () => tab.$$eval('.fs-grid [role=row]:not([hidden])', (rows) => Math.max(...rows.map((r) => r.children.length)));
  assert.ok((await widest()) <= 24, `at most 24 cells in a row, got ${await widest()}`);
  const all = await tally(tab, 'true');
  assert.equal(await cell(tab, 23, 734, 20), String(all.sum), 'the total column, scrolled to the end');
  assert.ok((await widest()) <= 24, `at most 24 cells in a row at the end, got ${await widest()}`);
  assert.equal(await tab.$eval('.fs-grid-band[aria-colindex="734"]', (c) => c.textContent), 'Total', 'its band');
  assert.equal(await cell(tab, 3, 2, 0), String((await tally(tab, "t.owner === 'Ada' && t.due === '2025-01-01'")).sum), 'back at the start');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

for (const dir of ['ltr', 'rtl']) {
  test(`${dir}: arrows move the way they point, and the bands sit over their columns`, { skip }, async () => {
    const tab = await open(dir === 'rtl' ? 'grid-pivot.html?rtl' : 'grid-pivot.html');
    await tab.evaluate(() => window.grid.focusCell(0, 1));
    await frames(tab);
    const focused = () => tab.evaluate(() => [document.activeElement.parentElement.getAttribute('aria-rowindex'), document.activeElement.getAttribute('aria-colindex')]);
    assert.deepEqual(await focused(), ['3', '2']);
    await tab.keyboard.press(dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight');
    assert.deepEqual(await focused(), ['3', '3'], 'to the next column');
    await tab.keyboard.press('Home');
    assert.deepEqual(await focused(), ['3', '1'], 'Home reaches the row header');
    assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('role')), 'rowheader');
    await tab.keyboard.press('ArrowUp');
    await tab.keyboard.press('ArrowUp');
    assert.deepEqual(await focused(), ['2', '1'], 'focus stops at the column headers, under the bands');
    const box = await tab.evaluate(() => {
      const rect = (el) => el.getBoundingClientRect();
      const head = rect(document.querySelector('.fs-grid-head [aria-colindex="1"][role=columnheader]:not(.fs-grid-band)'));
      const band = rect([...document.querySelectorAll('.fs-grid-band')].find((b) => b.textContent === 'Jan 2025'));
      const sum = rect(document.querySelector('.fs-grid-body [aria-rowindex="3"] [aria-colindex="2"]'));
      const count = rect(document.querySelector('.fs-grid-body [aria-rowindex="3"] [aria-colindex="3"]'));
      return { head, band, sum, count };
    });
    const [near, far] = dir === 'rtl' ? ['right', 'left'] : ['left', 'right'];
    assert.equal(Math.round(box.band[near]), Math.round(box.sum[near]), 'the band starts at its first column');
    assert.equal(Math.round(box.band[far]), Math.round(box.count[far]), 'and ends at its last');
    assert.equal(Math.round(box.band[near]), Math.round(box.head[far]), 'next to the row header');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}

test('a pivot over 1,000,000 cells shows the refusal in place of the grid until a date filter narrows it', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  await tab.evaluate(() => window.demo.pivot({ rows: [{ column: 'due', unit: 'day' }, 'owner'], columns: ['cost'] }));
  await frames(tab);
  assert.equal(await tab.textContent('.fs-grid-refused'), 'Pivot has more than 1,000,000 cells. Narrow the filter or choose a larger date unit.');
  assert.equal(await tab.$eval('.fs-grid', (g) => g.hidden), true);
  await tab.evaluate(() => window.grid.setColumnState({ columns: [], sort: [], filters: { due: { kind: 'date', from: '2025-01-01', to: '2025-01-31' } } }));
  await frames(tab);
  assert.equal(await tab.$eval('.fs-grid-refused', (r) => r.hidden), true);
  assert.equal(await tab.$eval('.fs-grid', (g) => g.hidden), false);
  const jan = await tally(tab, "t.due?.startsWith('2025-01')");
  assert.equal(await tab.$eval('.fs-grid-foot [aria-colindex="1"]', (c) => c.textContent), 'Total');
  assert.equal((await tab.evaluate(() => window.grid.getRows().count)), jan.count, 'the pivot counts the tasks past the filter');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a store write and setColumns show the next pivot; setColumns without a pivot column throws RangeError', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  const before = await tally(tab, "t.owner === 'Ada'");
  await tab.evaluate(() => window.store.transact((d) => d.update(1, (t) => ({ ...t, owner: 'Ada', cost: t.cost + 1000 }))));
  await frames(tab);
  const after = await tally(tab, "t.owner === 'Ada'");
  assert.ok(after.sum >= before.sum + 1000);
  assert.deepEqual([await cell(tab, 3, 54, 0), await cell(tab, 3, 55, 0)], [String(after.sum), String(after.count)], 'the row totals after the write');
  await tab.evaluate(() => window.grid.setColumns(window.columns.map((c) => (c.id === 'cost' ? { ...c, header: 'Price' } : c))));
  await frames(tab);
  assert.equal(await cell(tab, 2, 2, -1), 'Price sum', 'a renamed column renames its value headers');
  const thrown = await tab.evaluate(() => {
    try {
      window.grid.setColumns(window.columns.filter((c) => c.id !== 'cost'));
      return null;
    } catch (e) {
      return e.name;
    }
  });
  assert.equal(thrown, 'RangeError');
  assert.equal(await cell(tab, 2, 2, -1), 'Price sum', 'the grid keeps the pivot it showed');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('pivot without pivotEngine throws RangeError when the grid is created, before it adds anything', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  const thrown = await tab.evaluate(() => {
    const el = document.createElement('div');
    try {
      window.createGrid(el, { ...window.options, pivotEngine: undefined });
      return null;
    } catch (e) {
      return [e.name, e.message, el.childElementCount];
    }
  });
  assert.deepEqual(thrown, ['RangeError', 'pivot needs pivotEngine: pass gridPivot from @flowact/grid', 0]);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

const TREE = { rows: ['owner', { column: 'due', unit: 'year' }], columns: ['status'], values: [{ column: 'cost', fn: 'sum' }] };
/** The shown body rows from the top: the row header's label, without the fold glyph. */
const labels = (tab) =>
  tab.$$eval('.fs-grid-body [role=row]:not([hidden])', (rows) =>
    rows.sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex')).map((r) => r.querySelector('[aria-colindex="1"]').lastChild.textContent),
  );
/** In the page: each owner's cost sum, the largest first. */
const owners = (tab) =>
  tab.evaluate(() => {
    const by = {};
    for (const id of window.store.ids()) {
      const t = window.store.get(id);
      by[t.owner] = (by[t.owner] ?? 0) + t.cost;
    }
    return Object.entries(by).sort((a, b) => b[1] - a[1]);
  });
/** The due test of a year line's label. */
const dueOf = (label) => (label === '(empty)' ? 't.due === null' : label === '(unreadable)' ? "t.due === 'soon'" : `t.due?.startsWith('${label}')`);

test('a value header sorts the owners by its cell and the row header by member, every cell the pivot model value', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  const sums = await owners(tab);
  await tab.evaluate(() => window.grid.focusCell(-1, 53));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal(await tab.$eval('.fs-grid-head [role=columnheader][aria-colindex="54"]:not(.fs-grid-band)', (c) => c.getAttribute('aria-sort')), 'descending');
  assert.deepEqual(await labels(tab), sums.map(([o]) => o), 'owners by their total cost, the largest first');
  for (const r of [0, 9, 19]) assert.equal(await cell(tab, r + 3, 54, r), String(sums[r][1]), `the total of row ${r + 3}`);
  const jan = await tally(tab, `t.owner === '${sums[0][0]}' && t.due?.startsWith('2025-01')`);
  assert.deepEqual([await cell(tab, 3, 2, 0), await cell(tab, 3, 3, 0)], [String(jan.sum), String(jan.count)], 'the Jan 2025 cells of the first row');
  const names = sums.map(([o]) => o).sort();
  await tab.evaluate(() => window.grid.focusCell(-1, 0));
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual(await labels(tab), names, 'the row header ascending: member order');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual(await labels(tab), [...names].reverse(), 'descending');
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().sort), [{ col: 'fs-pivot-rows', dir: 'desc' }]);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('subtotal rows fold and unfold; unfolded, each cell is the pivot model value, and sorting keeps the special members last under each parent', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  await tab.evaluate((next) => window.demo.pivot(next), TREE);
  await frames(tab);
  const row = (i) => tab.$eval(`.fs-grid-body [aria-rowindex="${i}"]`, (r) => [r.getAttribute('aria-level'), r.getAttribute('aria-expanded'), r.querySelector('[aria-colindex="1"]').lastChild.textContent]);
  assert.equal(await tab.$eval('.fs-grid', (g) => g.getAttribute('role')), 'treegrid');
  assert.deepEqual([await row(3), await row(4)], [['1', 'true', 'Ada'], ['2', null, '2025']]);
  await tab.click('.fs-grid-body [aria-rowindex="3"] .fs-grid-toggle');
  await frames(tab);
  assert.deepEqual([await row(3), await row(4)], [['1', 'false', 'Ada'], ['1', 'true', 'Ben']], 'Ada folded');
  await tab.evaluate(() => window.grid.focusCell(0, 0));
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual([await row(3), await row(4)], [['1', 'true', 'Ada'], ['2', null, '2025']], 'unfolded by Enter');
  // Status columns in value order: Doing, Done, Open, then the total.
  const open2025 = await tally(tab, "t.owner === 'Ada' && t.due?.startsWith('2025') && t.status === 'Open'");
  const ada = await tally(tab, "t.owner === 'Ada'");
  assert.deepEqual([await cell(tab, 4, 4, 1), await cell(tab, 3, 5, 0)], [String(open2025.sum), String(ada.sum)]);
  await tab.evaluate(() => window.grid.focusCell(-1, 0));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const shownRows = await labels(tab);
  assert.equal(shownRows[0], 'Tae');
  const next = shownRows.indexOf('Sol');
  const kids = shownRows.slice(1, next);
  const present = [];
  for (const label of ['2026', '2025', '(empty)', '(unreadable)']) if ((await tally(tab, `t.owner === 'Tae' && ${dueOf(label)}`)).count) present.push(label);
  assert.deepEqual(kids, present, 'years descending, the special members after them');
  for (const [i, label] of kids.entries()) {
    const t = await tally(tab, `t.owner === 'Tae' && ${dueOf(label)}`);
    assert.equal(await cell(tab, 4 + i, 5, 1 + i), String(t.sum), `Tae ${label}`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a value column pinned from its menu stays beside the row header with its own band, its cells the pivot model values', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  await tab.evaluate(() => window.grid.focusCell(-1, 53));
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual(await tab.$$eval('[role=menuitem]', (m) => m.map((b) => b.textContent)), ['Sort ascending', 'Sort descending', 'Pin to left', 'Pin to right'], 'a pivot column menu sorts and pins');
  await tab.click('[role=menuitem]:has-text("Pin to left")');
  await frames(tab);
  const ada = await tally(tab, "t.owner === 'Ada'");
  assert.equal(await cell(tab, 2, 2, -1), 'Cost sum');
  assert.equal(await cell(tab, 3, 2, 0), String(ada.sum));
  assert.equal(await tab.$eval('.fs-grid-band[aria-colindex="2"]', (c) => c.textContent), 'Total');
  assert.equal(await cell(tab, 3, 55, 0), String(ada.count), 'the total count, scrolled to the end');
  assert.equal(await tab.$eval('.fs-grid-band[aria-colindex="55"]', (c) => c.textContent), 'Total', 'the rest of its band');
  const box = await tab.evaluate(() => {
    const at = (sel) => document.querySelector(sel).getBoundingClientRect();
    return { rows: at('.fs-grid-body [aria-rowindex="3"] [aria-colindex="1"]'), pinned: at('.fs-grid-body [aria-rowindex="3"] [aria-colindex="2"]'), band: at('.fs-grid-band[aria-colindex="2"]') };
  });
  assert.equal(Math.round(box.pinned.left), Math.round(box.rows.right), 'beside the row header at the scrolled end');
  assert.deepEqual([Math.round(box.band.left), Math.round(box.band.width)], [Math.round(box.pinned.left), Math.round(box.pinned.width)], 'its band over it');
  assert.deepEqual((await tab.evaluate(() => window.grid.getColumnState().columns)).filter((c) => c.pin).map((c) => [c.id, c.pin]), [['fs-pivot-rows', 'left'], ['[]0', 'left']]);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

/** In the page: pins and sorts the Mar 2025 sum column, applies a due filter that drops it, then the saved state again through `apply`. */
const restore = (tab, apply) =>
  tab.evaluate((how) => {
    const set = how === 'prop' ? window.demo.columnState : (s) => window.grid.setColumnState(s);
    const march = window.grid.getColumnState().columns[5].id;
    window.grid.pinColumn(march, 'right');
    set({ ...window.grid.getColumnState(), sort: [{ col: march, dir: 'desc' }] });
    const saved = window.grid.getColumnState();
    set({ ...saved, filters: { due: { kind: 'date', from: '2026-01-01', to: '2026-01-31' } } });
    const narrowed = [...document.querySelectorAll('.fs-grid-band')].some((b) => b.textContent === 'Mar 2025');
    set(saved);
    return { saved, narrowed, back: window.grid.getColumnState() };
  }, apply);

for (const [page, apply] of [['grid-pivot.html', 'setColumnState'], ['grid-pivot-react.html', 'prop']]) {
  test(`${page}: a saved column state comes back whole through ${apply}, after a filter that dropped its pinned and sorted column`, { skip }, async () => {
    const tab = await open(page);
    const out = await restore(tab, apply);
    assert.equal(out.narrowed, false, 'the Jan 2026 filter drops the Mar 2025 column');
    assert.deepEqual(out.back, out.saved, 'pin and sort come back with the column');
    await frames(tab);
    assert.equal(await tab.$eval('.fs-grid-head [role=columnheader][aria-colindex="55"]:not(.fs-grid-band)', (c) => c.getAttribute('aria-sort')), 'descending', 'pinned at the right end, sorted');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}

const OWNER_COLUMNS = { rows: [{ column: 'due', unit: 'month' }], columns: ['owner'], values: [{ column: 'cost', fn: 'sum' }] };
/** Each value header's band label, or ROWS for the row header, in display order, with its pin side and sort direction. */
const heads = async (tab) =>
  (await installIconText(tab), tab).evaluate(() => {
    const at = (el) => Number(el.getAttribute('aria-colindex'));
    const bands = [...document.querySelectorAll('.fs-grid-band')].map((b) => ({ from: at(b), to: at(b) + Number(b.getAttribute('aria-colspan') ?? 1), label: b.textContent }));
    return [...document.querySelectorAll('.fs-grid-head [role=columnheader]:not(.fs-grid-band)')]
      .sort((a, b) => at(a) - at(b))
      .map((c) => {
        const d = at(c);
        const key = c.querySelector('.fs-grid-label').textContent === 'Cost sum' ? bands.find((b) => b.from <= d && d < b.to).label : 'ROWS';
        return { key, pin: c.dataset.pin ?? null, sort: c.getAttribute('aria-sort'), glyph: window.iconText(c.querySelector('.fs-grid-sort')) };
      });
  });

/** Sets one end of the due filter: through the row header filter cell, or through `setColumnState` as a settings panel does. */
async function setEnd(tab, end, v, how) {
  if (how === 'cell') await tab.getByLabel(`Due ${end}`).fill(v);
  else
    await tab.evaluate(
      ([e, value]) => {
        const s = window.grid.getColumnState();
        const due = { kind: 'date', ...s.filters.due, [e]: value || undefined };
        window.grid.setColumnState({ ...s, filters: due.from || due.to ? { due } : {} });
      },
      [end, v],
    );
  await frames(tab);
}
const twoStep = async (tab, from, to, how) => {
  await setEnd(tab, 'from', from, how);
  await setEnd(tab, 'to', to, how);
};

for (const how of ['cell', 'setColumnState']) {
  test(`${how}: a filter's from step that hides a pinned, sorted column, then its to step that shows it again, keeps its pin and sort`, { skip }, async () => {
    const tab = await open('grid-pivot.html');
    await tab.evaluate((p) => {
      window.store.transact((d) => ['2027-03-05', '2027-03-20'].forEach((due, i) => d.add({ id: 30_000 + i, owner: 'Zed', status: 'Open', due, cost: 1 + i })));
      window.demo.pivot(p, { headerFilters: true });
    }, OWNER_COLUMNS);
    await frames(tab);
    await twoStep(tab, '2027-03-01', '2027-03-10', how);
    assert.deepEqual((await heads(tab)).map((h) => h.key), ['ROWS', 'Zed', 'Total'], 'Zed is the one owner in the filter days');
    await tab.evaluate(() => {
      window.grid.pinColumn('["Zed"]0', 'right');
      window.grid.setColumnState({ ...window.grid.getColumnState(), sort: [{ col: '["Zed"]0', dir: 'desc' }] });
    });
    await twoStep(tab, '2027-03-12', '2027-03-31', how);
    assert.deepEqual(await heads(tab), [
      { key: 'ROWS', pin: 'left', sort: null, glyph: '' },
      { key: 'Total', pin: null, sort: null, glyph: '' },
      { key: 'Zed', pin: 'right', sort: 'descending', glyph: '▼' },
    ]);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}

// Sorted only, not pinned: the kept sort must not depend on the column also having a pin entry. Through the filter cell,
// since a `setColumnState` call keeps it on another path.
test("cell: a filter's from step that hides a sorted column that is not pinned, then its to step that shows it again, keeps its sort", { skip }, async () => {
  const tab = await open('grid-pivot.html');
  await tab.evaluate((p) => {
    window.store.transact((d) => ['2027-03-05', '2027-03-20'].forEach((due, i) => d.add({ id: 30_000 + i, owner: 'Zed', status: 'Open', due, cost: 1 + i })));
    window.demo.pivot(p, { headerFilters: true });
  }, OWNER_COLUMNS);
  await frames(tab);
  await twoStep(tab, '2027-03-01', '2027-03-10', 'cell');
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), sort: [{ col: '["Zed"]0', dir: 'desc' }] }));
  await frames(tab);
  assert.ok((await heads(tab)).every((h) => h.key === 'ROWS' || h.pin === null), 'no value column is pinned');
  await twoStep(tab, '2027-03-12', '2027-03-31', 'cell');
  assert.deepEqual(await heads(tab), [
    { key: 'ROWS', pin: 'left', sort: null, glyph: '' },
    { key: 'Zed', pin: null, sort: 'descending', glyph: '▼' },
    { key: 'Total', pin: null, sort: null, glyph: '' },
  ]);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

/** Seeded numbers in [0, 1): mulberry32. */
const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const MONTH_NAME = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * The pivot as the model says it shows: the columns the filtered tasks give, in display order with their pin and sort,
 * and the month lines in sort order, each as its label and its cells in that column order. The model keeps the pins and
 * sort of every column, shown or not, and the filter as its two ends.
 */
function modelView(tasks, m) {
  const { from, to } = m.filter;
  const pass = tasks.filter((t) => (!from && !to) || (isDay(t.due) && (!from || t.due >= from) && (!to || t.due <= to)));
  const shown = ['ROWS', ...[...new Set(pass.map((t) => t.owner))].sort(), 'Total'];
  const months = new Set(pass.flatMap((t) => (isDay(t.due) ? [t.due.slice(0, 7)] : [])));
  if (from && to && from <= to) {
    for (let k = from.slice(0, 7); k <= to.slice(0, 7); ) {
      months.add(k);
      const [y, mo] = k.split('-').map(Number);
      k = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
    }
  }
  const lines = [...months].sort().map((k) => ({ label: MONTH_NAME.format(Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5)) - 1)), test: (t) => isDay(t.due) && t.due.startsWith(k) }));
  if (pass.some((t) => t.due === null)) lines.push({ label: '(empty)', test: (t) => t.due === null, special: true });
  if (pass.some((t) => t.due !== null && !isDay(t.due))) lines.push({ label: '(unreadable)', test: (t) => t.due !== null && !isDay(t.due), special: true });
  const rows = lines.map((l, i) => {
    const mine = pass.filter(l.test);
    const sum = (o) => mine.reduce((s, t) => s + (o === undefined || t.owner === o ? t.cost : 0), 0);
    return { i, values: { ROWS: l.special ? null : i, Total: sum() }, cells: { ROWS: l.label, Total: String(sum()) }, owner: sum };
  });
  for (const r of rows) for (const o of shown.slice(1, -1)) [r.values[o], r.cells[o]] = [r.owner(o), String(r.owner(o))];
  const sort = m.sort.filter((s) => shown.includes(s.key));
  rows.sort((a, b) => {
    for (const s of sort) {
      const [x, y] = [a.values[s.key], b.values[s.key]];
      if (x === y) continue;
      if (x === null || y === null) return x === null ? 1 : -1;
      return (x < y ? -1 : 1) * (s.dir === 'asc' ? 1 : -1);
    }
    return a.i - b.i;
  });
  const side = (pin) => m.pins.filter((p) => p.pin === pin && shown.includes(p.key)).map((p) => p.key);
  const order = [...side('left'), ...shown.filter((k) => !m.pins.some((p) => p.key === k)), ...side('right')];
  return {
    heads: order.map((key) => {
      const at = sort.findIndex((s) => s.key === key);
      const dir = sort[at]?.dir;
      return { key, pin: m.pins.find((p) => p.key === key)?.pin ?? null, sort: dir ? `${dir}ending` : null, glyph: dir ? `${dir === 'asc' ? '▲' : '▼'}${sort.length > 1 ? at + 1 : ''}` : '' };
    }),
    rows: rows.map((r) => order.map((k) => r.cells[k])),
  };
}

/** Body rows from the top, each cell's text in display order. */
const bodyRows = (tab) =>
  tab.evaluate(() => {
    const at = (el) => Number(el.getAttribute('aria-colindex') ?? el.getAttribute('aria-rowindex'));
    return [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
      .sort((a, b) => Number(a.getAttribute('aria-rowindex')) - Number(b.getAttribute('aria-rowindex')))
      .map((r) => [...r.querySelectorAll('[aria-colindex]')].sort((a, b) => at(a) - at(b)).map((c) => c.lastChild?.textContent ?? ''));
  });

/** The header rule for a plain or added sort: asc, desc, then none; plain makes the column the only key. */
function cycle(sort, key, add) {
  const at = sort.findIndex((s) => s.key === key);
  const dir = at < 0 ? 'asc' : sort[at].dir === 'asc' ? 'desc' : null;
  if (!add) return dir ? [{ key, dir }] : [];
  if (at < 0) return [...sort, { key, dir: 'asc' }];
  return dir ? sort.map((s, i) => (i === at ? { key, dir } : s)) : sort.filter((_, i) => i !== at);
}

/** A pin lands at the inner edge of its side, the end of the left pins or the start of the right ones. */
function pinTo(pins, key, pin) {
  const rest = pins.filter((p) => p.key !== key);
  return pin ? [...rest.filter((p) => p.pin === 'left'), { key, pin }, ...rest.filter((p) => p.pin === 'right')] : rest;
}

// The oracle checks the pivot model, which no browser changes: every seed in Chrome, the first 25 in Firefox and
// WebKit, where it confirms the same DOM reads.
const ORACLE_SEEDS = browserName() === 'chromium' ? 200 : 25;
const ORACLE_STEPS = 6;
const randomDay = (r) => new Date(Date.UTC(2024, 10, 1) + Math.floor(r() * 850) * 86_400_000).toISOString().slice(0, 10);

test(`random oracle, ${ORACLE_SEEDS} seeds: sort, menu sort and pin, two-step date filters, and state round trips keep every column's pin and sort, a hidden column's too`, { skip, timeout: 600_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 3200, height: 1600 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/grid-pivot.html?rows=400`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  const tasks = await tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
  let hidden = 0;
  for (let seed = 1; seed <= ORACLE_SEEDS; seed++) {
    const r = random(seed);
    const how = seed % 2 ? 'setColumnState' : 'cell';
    const m = { pins: [{ key: 'ROWS', pin: 'left' }], sort: [], filter: {} };
    const log = [];
    await tab.evaluate((p) => window.demo.pivot(p, { headerFilters: true }), OWNER_COLUMNS);
    await frames(tab);
    const check = async () => {
      const want = modelView(tasks, m);
      const what = `seed ${seed} (${how}): ${log.join(', ')}`;
      assert.deepEqual(await heads(tab), want.heads, `${what}: the columns, their pins and sort`);
      assert.deepEqual(await bodyRows(tab), want.rows, `${what}: the lines in sort order, every cell the tasks' sum`);
      hidden += m.pins.concat(m.sort).filter((p) => !want.heads.some((h) => h.key === p.key)).length;
    };
    for (let step = 0; step < ORACLE_STEPS; step++) {
      const kind = r();
      const shown = await heads(tab);
      const d = Math.floor(r() * shown.length);
      const { key } = shown[d];
      if (kind < 0.3) {
        const add = r() < 0.3;
        log.push(`${add ? 'shift+' : ''}sort ${key}`);
        await tab.evaluate((col) => window.grid.focusCell(-2, col), d);
        await tab.keyboard.press(add ? 'Shift+Enter' : 'Enter');
        m.sort = cycle(m.sort, key, add);
      } else if (kind < 0.6) {
        await tab.evaluate((col) => window.grid.focusCell(-2, col), d);
        await tab.keyboard.press('Alt+ArrowDown');
        const items = await tab.$$eval('[role=menuitem]', (els) => els.map((b) => b.textContent));
        const dir = m.sort.find((s) => s.key === key)?.dir;
        const pin = m.pins.find((p) => p.key === key)?.pin;
        const want = [dir !== 'asc' && 'Sort ascending', dir !== 'desc' && 'Sort descending', dir && 'Unsort', pin !== 'left' && 'Pin to left', pin !== 'right' && 'Pin to right', pin && 'Unpin'].filter(Boolean);
        assert.deepEqual(items, want, `seed ${seed}: the menu of ${key}`);
        const item = items[Math.floor(r() * items.length)];
        log.push(`${item} ${key}`);
        await tab.click(`[role=menuitem]:text-is("${item}")`);
        if (item === 'Sort ascending' || item === 'Sort descending') m.sort = [{ key, dir: item === 'Sort ascending' ? 'asc' : 'desc' }];
        else if (item === 'Unsort') m.sort = m.sort.filter((s) => s.key !== key);
        else m.pins = pinTo(m.pins, key, item === 'Pin to left' ? 'left' : item === 'Pin to right' ? 'right' : null);
      } else if (kind < 0.9) {
        const from = r() < 0.25 ? '' : randomDay(r);
        const to = r() < 0.25 ? '' : randomDay(r);
        log.push(`filter ${from || '-'} to ${to || '-'}`);
        for (const [end, v] of [['from', from], ['to', to]]) {
          await setEnd(tab, end, v, how);
          m.filter = { ...m.filter, [end]: v };
          await check();
        }
        continue;
      } else {
        log.push('state round trip');
        await tab.evaluate(() => window.grid.setColumnState(window.grid.getColumnState()));
      }
      await frames(tab);
      await check();
    }
  }
  assert.ok(hidden > ORACLE_SEEDS / 2, `pins and sorts of hidden columns were checked ${hidden} times`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('an unpinned column goes back to its pivot place: the total column last, the row header first under its band', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  const ids = () => tab.evaluate(() => window.grid.getColumnState().columns.map((c) => c.id));
  const start = await ids();
  await tab.evaluate(() => {
    window.grid.pinColumn('[]0', 'left');
    window.grid.pinColumn('[]0', null);
  });
  assert.deepEqual(await ids(), start, 'the total sum column last but one again');
  await tab.evaluate(() => window.grid.pinColumn('fs-pivot-rows', 'right'));
  await frames(tab);
  await tab.evaluate(() => window.grid.focusCell(-1, 54));
  await tab.keyboard.press('Alt+ArrowDown');
  await tab.click('[role=menuitem]:has-text("Unpin")');
  await frames(tab);
  assert.deepEqual(await ids(), start, 'the row header first again');
  assert.equal(await cell(tab, 2, 1, -1), 'Owner');
  assert.equal(await tab.$eval('.fs-grid-band[aria-colindex="1"]', (c) => c.textContent), 'Due');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('setColumns drops the filter of a column it removes, and a pivot without row levels names its row header', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  const filters = await tab.evaluate(() => {
    window.grid.setColumnState({ ...window.grid.getColumnState(), filters: { status: { kind: 'text', op: 'contains', value: 'Do' } } });
    window.grid.setColumns(window.columns.filter((c) => c.id !== 'status'));
    return window.grid.getColumnState().filters;
  });
  assert.deepEqual(filters, {});
  await tab.evaluate(() => window.demo.pivot({ rows: [], columns: [{ column: 'due', unit: 'year' }], values: [{ column: 'cost', fn: 'sum' }] }));
  await frames(tab);
  const head = await tab.$eval('.fs-grid-head [role=columnheader][aria-colindex="1"]:not(.fs-grid-band)', (c) => [c.querySelector('.fs-grid-label').textContent, c.querySelector('.fs-grid-menu').getAttribute('aria-label')]);
  assert.deepEqual(head, ['Total', 'Total column menu']);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('the row header filter cell takes the date condition of a row date level, bounded by the day rule', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  await tab.evaluate(() => window.demo.pivot({ rows: [{ column: 'due', unit: 'month' }], columns: [], values: [{ column: 'cost', fn: 'count' }] }, { headerFilters: true }));
  await frames(tab);
  await tab.getByLabel('Due from').fill('2025-01-15');
  await tab.getByLabel('Due to').fill('2025-03-10');
  await frames(tab);
  assert.deepEqual(await labels(tab), ['Jan 2025', 'Feb 2025', 'Mar 2025'], 'no empty or unreadable date passes the filter');
  const jan = await tally(tab, "t.due >= '2025-01-15' && t.due <= '2025-01-31'");
  const mar = await tally(tab, "t.due >= '2025-03-01' && t.due <= '2025-03-10'");
  const all = await tally(tab, "t.due >= '2025-01-15' && t.due <= '2025-03-10'");
  assert.deepEqual([await cell(tab, 3, 2, 0), await cell(tab, 5, 2, 2)], [String(jan.count), String(mar.count)], 'from and to days included');
  assert.equal(await tab.$eval('.fs-grid-foot [aria-colindex="2"]', (c) => c.textContent), String(all.count));
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().filters), { due: { kind: 'date', from: '2025-01-15', to: '2025-03-10' } });
  await tab.evaluate(() => {
    const times = ['2026-03-07 23:59:59', '2026-03-08 00:00:00', '2026-03-10 23:59:59', '2026-03-11 00:00:00'];
    window.store.transact((d) => times.forEach((at, i) => d.add({ id: 20_000 + i, owner: 'Ada', status: 'Open', due: null, cost: 1, at })));
    window.demo.pivot({ rows: [{ column: 'at', unit: 'day' }], columns: [] }, { headerFilters: true, columns: [...window.columns, { id: 'at', header: 'At', type: 'date', value: (t) => t.at ?? null }] });
  });
  await frames(tab);
  await tab.getByLabel('At from').fill('2026-03-08');
  await tab.getByLabel('At to').fill('2026-03-10');
  await frames(tab);
  assert.deepEqual(await labels(tab), ['Mar 8, 2026', 'Mar 9, 2026', 'Mar 10, 2026'], 'every filter day, the empty one too');
  assert.deepEqual([await cell(tab, 3, 2, 0), await cell(tab, 4, 2, 1), await cell(tab, 5, 2, 2)], ['1', '0', '1'], 'from 00:00 in, to 23:59:59 in, the days around out');
  assert.equal(await tab.$eval('.fs-grid-foot [aria-colindex="2"]', (c) => c.textContent), '2');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

for (const fw of FRAMEWORKS) {
  test(`${fw}: a row header click sorts, and a subtotal row folds`, { skip }, async () => {
    const tab = await open(pageOf(fw));
    const head = '.fs-grid-head [role=columnheader][aria-colindex="1"]:not(.fs-grid-band) .fs-grid-label';
    await tab.click(head);
    await tab.click(head);
    await frames(tab);
    assert.deepEqual((await labels(tab)).slice(0, 2), ['Tae', 'Sol']);
    await tab.evaluate((next) => window.demo.pivot(next), TREE);
    await frames(tab);
    await tab.click('.fs-grid-body [aria-rowindex="3"] .fs-grid-toggle');
    await frames(tab);
    assert.deepEqual((await labels(tab)).slice(0, 2), ['Ada', 'Ben']);
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}

test('locale fa: due months are Persian months, named as the page Intl names them', { skip }, async () => {
  const tab = await open('grid-pivot.html?locale=fa');
  const fa = await tab.evaluate(() => {
    const f = new Intl.DateTimeFormat('fa', { timeZone: 'UTC', year: 'numeric', month: 'short' });
    // Dey 1403 runs to 2025-01-19; Bahman 1403 starts 2025-01-20.
    return [f.format(Date.UTC(2025, 0, 1)), f.format(Date.UTC(2025, 0, 20))];
  });
  const now = await shown(tab);
  assert.deepEqual(now.rows[0].slice(2, 4).map((c) => c.replace(/^\S+ /, '')), fa);
  const dey = await tally(tab, "t.due !== null && t.due >= '2025-01-01' && t.due <= '2025-01-19'");
  const count = await tab.evaluate(() => document.querySelector('.fs-grid-foot [aria-colindex="3"]').textContent);
  assert.equal(count, new Intl.NumberFormat('fa').format(dey.count), 'the first month ends with Dey');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

/** The shown rows by row header label: each later cell's text. */
const byLabel = async (tab) => new Map((await shown(tab)).rows.map((r) => [r[1]?.replace(/^\S+ /, ''), r.slice(2).map((c) => c.replace(/^\S+ /, ''))]));
const setFilters = async (tab, filters) => {
  await tab.evaluate((f) => window.grid.setColumnState({ columns: [], sort: [], filters: f }), filters);
  await frames(tab);
};

test('empty and unreadable due dates take the cells after the date cells on either axis, and every total counts its tasks', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  const empty = await tally(tab, 't.due === null');
  const unreadable = await tally(tab, "t.due === 'soon'");
  assert.ok(empty.count > 0 && unreadable.count > 0);
  assert.deepEqual([await cell(tab, 1, 48, -1), await cell(tab, 1, 50, -1), await cell(tab, 1, 52, -1), await cell(tab, 1, 54, -1)], ['Dec 2026', '(empty)', '(unreadable)', 'Total'], 'column axis: the date cells, then empty, unreadable, the total');
  assert.deepEqual([await cell(tab, 23, 51, 20), await cell(tab, 23, 53, 20)], [String(empty.count), String(unreadable.count)]);

  await tab.evaluate(() => window.demo.pivot({ rows: [{ column: 'due', unit: 'quarter' }], columns: ['status'], values: [{ column: 'cost', fn: 'count' }] }));
  await frames(tab);
  const quarters = ['Q1 2025', 'Q2 2025', 'Q3 2025', 'Q4 2025', 'Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'];
  assert.deepEqual(await labels(tab), [...quarters, '(empty)', '(unreadable)'], 'row axis: the date cells, then empty, unreadable');
  const rows = await byLabel(tab);
  const statuses = ['Doing', 'Done', 'Open'];
  for (const [label, due] of [['(empty)', 't.due === null'], ['(unreadable)', "t.due === 'soon'"]]) {
    const want = [];
    for (const s of statuses) want.push(String((await tally(tab, `${due} && t.status === '${s}'`)).count));
    want.push(String((await tally(tab, due)).count));
    assert.deepEqual(rows.get(label), want, label);
  }
  const want = [];
  for (const s of statuses) want.push(String((await tally(tab, `t.status === '${s}'`)).count));
  assert.deepEqual(rows.get('Total'), [...want, '10000'], 'column totals count each status, the grand total every task');
  const lineTotals = [...quarters, '(empty)', '(unreadable)'].reduce((s, l) => s + Number(rows.get(l).at(-1)), 0);
  assert.equal(lineTotals, 10_000, 'the row totals add up to every task');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a date filter on a column axis or an off-axis field: the cells of the filter days only, every total the tasks past it', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  await setFilters(tab, { due: { kind: 'date', from: '2025-01-15', to: '2025-03-10' } });
  const now = await shown(tab);
  assert.equal(now.colcount, '9', 'three months and the total, two values each, after the row header');
  assert.deepEqual(now.rows[0].slice(1), ['1 Due', '2+2 Jan 2025', '4+2 Feb 2025', '6+2 Mar 2025', '8+2 Total'], 'no empty or unreadable date passes');
  const past = "t.due >= '2025-01-15' && t.due <= '2025-03-10'";
  const all = await tally(tab, past);
  const ada = await tally(tab, `${past} && t.owner === 'Ada'`);
  const jan = await tally(tab, "t.due >= '2025-01-15' && t.due <= '2025-01-31'");
  assert.deepEqual(now.rows.at(-1).slice(1), ['1 Total', `2 ${jan.sum}`, `3 ${jan.count}`, ...now.rows.at(-1).slice(4, 8), `8 ${all.sum}`, `9 ${all.count}`]);
  assert.deepEqual(now.rows[2].slice(1).filter((c) => /^[18] |^9 /.test(c)), ['1 Ada', `8 ${ada.sum}`, `9 ${ada.count}`]);
  assert.equal(await tab.evaluate(() => window.grid.getRows().count), all.count);

  await tab.evaluate(() => window.demo.pivot({ rows: ['owner'], columns: ['status'], values: [{ column: 'cost', fn: 'count' }] }));
  await frames(tab);
  await setFilters(tab, { due: { kind: 'date', from: '2025-01-01', to: '2025-06-30' } });
  const half = "t.due >= '2025-01-01' && t.due <= '2025-06-30'";
  const want = [];
  for (const s of ['Doing', 'Done', 'Open']) want.push(String((await tally(tab, `${half} && t.status === '${s}'`)).count));
  want.push(String((await tally(tab, half)).count));
  assert.deepEqual((await byLabel(tab)).get('Total'), want, 'an off-axis filter: the totals count the tasks past it');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a date column reads by the day and date reading rules: text dates by the day, empty and unreadable apart, the filter by the first ten characters', { skip }, async () => {
  const tab = await open('grid-pivot.html?rows=0');
  await tab.evaluate(() => {
    const at = ['2026-11-26', '2026-11-26 10:00', '2026-11-26T10:00:59', ' 2026-11-26', '2026-11-26T10', '2026-11-26junk', '2026-11-26T10:00:00Z', '2026-11-26T10:00:00.123', '2026-02-30', '2026-13-01', '11/26/2026', '', '   ', null, '0000-03-01', '0050-06-15'];
    window.store.transact((d) => at.forEach((v, i) => d.add({ id: i, owner: 'Ada', status: 'Open', due: null, cost: 1, at: v })));
    window.demo.pivot({ rows: [{ column: 'at', unit: 'month' }], columns: [], values: [{ column: 'cost', fn: 'count' }] }, { columns: [...window.columns, { id: 'at', header: 'At', type: 'date', value: (t) => t.at }] });
  });
  await frames(tab);
  const counts = async () => [...(await byLabel(tab))].filter(([l]) => l !== 'At').map(([l, c]) => `${l} ${c[0]}`);
  assert.deepEqual(await counts(), ['Jun 50 1', 'Nov 2026 4', '(empty) 3', '(unreadable) 8', 'Total 16'], 'no filter; year 50 reads as written');
  await setFilters(tab, { at: { kind: 'date', from: '2026-01-01', to: '2026-12-31' } });
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'].map((m) => `${m} 2026 0`);
  assert.deepEqual(await counts(), [...months, 'Nov 2026 3', 'Dec 2026 0', '(unreadable) 5', 'Total 8'], 'every month of the filter; a date-shaped first ten characters passes even unread');
  await setFilters(tab, { at: { kind: 'date', from: '0000-01-01', to: '0099-12-31' } });
  assert.deepEqual(await counts(), ['Jun 50 1', '(unreadable) 1', 'Total 2'], 'years 0 to 99 pass the filter; year 0 is unread and its end gives no range');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a filter that changes the pivot columns keeps focus on the same line and column', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  await tab.evaluate(() => window.grid.focusCell(3, 1));
  await frames(tab);
  const active = () =>
    tab.evaluate(() => {
      const a = document.activeElement;
      return [a.closest('[role=row]').querySelector('[aria-colindex="1"]').textContent, a.getAttribute('aria-colindex')];
    });
  assert.deepEqual(await active(), ['Dev', '2']);
  await setFilters(tab, { owner: { kind: 'set', values: ['Cleo', 'Dev', 'Eun'] }, due: { kind: 'date', from: '2025-01-01', to: '2025-03-31' } });
  assert.deepEqual(await labels(tab), ['Cleo', 'Dev', 'Eun']);
  assert.deepEqual(await active(), ['Dev', '2'], 'Dev is now the second line; Jan 2025 sum is still the first value column');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});
