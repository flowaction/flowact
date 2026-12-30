// Selection, clipboard, and fill on grid-selection.html (the grid page with a checkbox column and
// cell ranges), driven by real pointer and keyboard input. Expected rows come from deriveRows over the
// same scenario; expected cell text comes from the scenario's column values.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createStore, deriveRows } from '../../../packages/data/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { columns, makeItems, query } from '../src/grid-scenario.ts';

const app = new URL('..', import.meta.url).pathname;
const skip = browserSkip();

const ROW = 32;
const HEAD = 2;
/** Visible display order on the page: the checkbox column, then the scenario's columns. */
const ORDER = ['fs-select', ...columns.map((c) => c.id)];
const byId = new Map(columns.map((c) => [c.id, c]));
const items = makeItems(10_000);
const reference = createStore({ getId: (r) => r.id, records: items });
const model = (q = {}) => deriveRows(reference, { ...query, ...q }).rows;
const text = (v) => (v === null ? '' : String(v));
/** Display row of a record id under `q`. */
const rowOf = (id, q = {}) => model(q).findIndex((r) => r.kind === 'record' && r.id === id);
/** Record ids of display rows [from, to], group rows skipped. */
const recordsIn = (rows, from, to) => rows.slice(from, to + 1).flatMap((r) => (r.kind === 'record' ? [r.id] : []));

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

async function open(search = '') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/grid-selection.html${search}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Scrolls display row `row` into view and returns the viewport center of its cell in column `col`. */
async function cell(tab, row, col) {
  await tab.evaluate(([row, d]) => {
    const g = document.querySelector('.fs-grid');
    const y = row * 32;
    if (y < g.scrollTop || y + 32 > g.scrollTop + g.clientHeight - 64) g.scrollTop = Math.max(0, y - 160);
    const shown = window.grid.getColumnState().columns.filter((c) => !c.hidden);
    const col = shown[d];
    if (col.pin) return;
    const pinned = shown.filter((c) => c.pin === 'left').reduce((w, c) => w + c.width, 0);
    const x = shown.slice(0, d).filter((c) => !c.pin).reduce((w, c) => w + c.width, 0);
    if (x < g.scrollLeft || x + col.width > g.scrollLeft + g.clientWidth - pinned) g.scrollLeft = Math.max(0, x - 200);
  }, [row, ORDER.indexOf(col)]);
  await frames(tab);
  return tab.evaluate(([index, d]) => {
    const c = document.querySelector(`.fs-grid-body [aria-rowindex="${index}"] [aria-colindex="${d + 1}"]`);
    const r = c.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, [row + 1 + HEAD, ORDER.indexOf(col)]);
}

async function click(tab, row, col, modifiers = []) {
  const p = await cell(tab, row, col);
  for (const m of modifiers) await tab.keyboard.down(m);
  await tab.mouse.click(p.x, p.y);
  for (const m of modifiers) await tab.keyboard.up(m);
}

const selection = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.grid.getSelection())));
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-grid-live').textContent);
const record = (tab, id) => tab.evaluate((id) => JSON.parse(JSON.stringify(window.store.get(id))), id);
const value = (r, col) => byId.get(col).value(r);

/** Mounted body rows and cells with their selection attributes, by record id and column id. */
const drawn = (tab) =>
  tab.evaluate(() => {
    const order = window.grid.getColumnState().columns.filter((c) => !c.hidden).map((c) => c.id);
    return [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].map((r) => ({
      index: Number(r.getAttribute('aria-rowindex')),
      selected: r.getAttribute('aria-selected'),
      checked: r.querySelector('.fs-grid-check')?.checked ?? null,
      cells: [...r.querySelectorAll('[role=gridcell]')].map((c) => ({ col: order[Number(c.getAttribute('aria-colindex')) - 1], selected: c.getAttribute('aria-selected'), fill: c.querySelector('.fs-grid-fill') !== null })),
    }));
  });

/** Every mounted record row's aria-selected and checkbox agree with `ids`, under the row model `rows`. */
function assertRowsDrawn(rows, list, ids) {
  const set = new Set(ids);
  for (const r of list) {
    const row = rows[r.index - 1 - HEAD];
    if (row.kind !== 'record') continue;
    assert.equal(r.selected, String(set.has(row.id)), `aria-selected of ${row.id}`);
    assert.equal(r.checked, set.has(row.id), `checkbox of ${row.id}`);
  }
}

/** Every mounted data cell is aria-selected exactly when (record, column) is in one of `ranges`. */
function assertCellsDrawn(rows, list, ranges) {
  let on = 0;
  for (const r of list) {
    const row = rows[r.index - 1 - HEAD];
    if (row.kind !== 'record') continue;
    for (const c of r.cells) {
      if (c.col === 'fs-select') continue;
      const want = ranges.some((g) => g.rows.includes(row.id) && g.cols.includes(c.col));
      assert.equal(c.selected, String(want), `cell ${row.id}/${c.col}`);
      if (want) on++;
    }
  }
  return on;
}

test('the header checkbox selects every filtered row, shows indeterminate, and the selection survives filter and sort', { skip }, async () => {
  const tab = await open();
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-multiselectable')), 'true');
  await tab.getByLabel('Name filter', { exact: true }).fill('Design');
  await frames(tab);
  const match = (r) => r.name.includes('Design');
  const want = items.filter(match).map((r) => r.id);
  await tab.getByRole('columnheader').filter({ has: tab.getByLabel('Select all rows') }).click();
  let sel = await selection(tab);
  assert.deepEqual(new Set(sel.rows), new Set(want), 'all records passing the filter, collapsed or not');
  assert.equal(await live(tab), `${want.length} rows selected`);
  const head = () => tab.evaluate(() => { const b = document.querySelector('[aria-label="Select all rows"]'); return [b.checked, b.indeterminate]; });
  assert.deepEqual(await head(), [true, false]);
  assertRowsDrawn(model({ filter: match }), await drawn(tab), sel.rows);
  await tab.getByLabel('Name filter', { exact: true }).fill('');
  await frames(tab);
  assert.deepEqual(await head(), [false, true], 'some of the unfiltered rows: indeterminate');
  assertRowsDrawn(model(), await drawn(tab), sel.rows);
  await tab.evaluate(() => window.grid.focusCell(-2, 4));
  await tab.keyboard.press('Enter');
  await frames(tab);
  const sorted = { sort: [{ value: byId.get('m1').value, dir: 'asc' }] };
  assert.deepEqual(await selection(tab), sel, 'sorting leaves the selection alone');
  assertRowsDrawn(model(sorted), await drawn(tab), sel.rows);
  const first = model(sorted).findIndex((r) => r.kind === 'record');
  const id = model(sorted)[first].id;
  await tab.evaluate((row) => window.grid.focusCell(row, 2), first);
  await tab.keyboard.press('Space');
  sel = await selection(tab);
  assert.equal(sel.rows.includes(id), !want.includes(id), 'Space toggles the focused row');
  await tab.getByRole('columnheader').filter({ has: tab.getByLabel('Select all rows') }).click();
  assert.equal((await selection(tab)).rows.length, 10_000, 'from indeterminate the header selects all');
  await tab.getByRole('columnheader').filter({ has: tab.getByLabel('Select all rows') }).click();
  assert.equal((await selection(tab)).rows.length, 0);
  await tab.done();
});

test('a filter that hides every selected row leaves the header mixed, and clearing from checked drops the hidden rows too', { skip }, async () => {
  const tab = await open();
  const headBox = () => tab.getByRole('checkbox', { name: 'Select all rows' }).ariaSnapshot();
  const head = () => tab.evaluate(() => { const b = document.querySelector('[aria-label="Select all rows"]'); return [b.checked, b.indeterminate]; });
  const clickHead = () => tab.getByRole('columnheader').filter({ has: tab.getByLabel('Select all rows') }).click();
  await tab.getByLabel('Name filter', { exact: true }).fill('Design');
  await frames(tab);
  await clickHead();
  const hidden = (await selection(tab)).rows;
  assert.ok(hidden.length > 0);
  await tab.getByLabel('Name filter', { exact: true }).fill('Handover notes');
  await frames(tab);
  const shown = items.filter((r) => r.name.includes('Handover notes')).map((r) => r.id);
  assert.ok(!shown.some((id) => hidden.includes(id)), 'the new filter hides every selected row');
  assert.match(await headBox(), /^- checkbox "Select all rows" \[checked=mixed\]$/, 'selected rows the filter hides: mixed');
  assert.deepEqual(await head(), [false, true]);
  await clickHead();
  assert.deepEqual(new Set((await selection(tab)).rows), new Set([...hidden, ...shown]), 'from mixed the header adds the filtered rows to the hidden ones');
  assert.deepEqual(await head(), [true, false]);
  await clickHead();
  assert.deepEqual((await selection(tab)).rows, [], 'from checked the header clears the hidden rows too');
  assert.match(await headBox(), /^- checkbox "Select all rows"$/);
  await tab.done();
});

test('selectAll() selects what Ctrl/Cmd+A does: every row past the filter, collapsed ones included, reported once', { skip }, async () => {
  const tab = await open('?select=rows');
  await tab.getByLabel('Name filter', { exact: true }).fill('Design');
  await frames(tab);
  const match = (r) => r.name.includes('Design');
  const want = items.filter(match).map((r) => r.id);
  const folded = want.find((id) => items.some((r) => r.parent === id && match(r)));
  await tab.evaluate((id) => window.grid.setQuery({ ...window.query, collapsed: new Set([id]) }), folded);
  const shown = model({ filter: match, collapsed: new Set([folded]) });
  assert.ok(want.some((id) => !shown.some((r) => r.kind === 'record' && r.id === id)), 'some matching rows are collapsed');
  await tab.evaluate(() => window.grid.selectAll());
  const sel = await selection(tab);
  assert.deepEqual(new Set(sel.rows), new Set(want));
  assert.equal(await live(tab), `${want.length} rows selected`);
  assert.deepEqual(await tab.evaluate(() => window.selectionLog.map((s) => s.rows.length)), [want.length], 'one onSelectionChange');
  assertRowsDrawn(shown, await drawn(tab), sel.rows);
  await tab.evaluate(() => window.grid.setSelection({ rows: [], anchor: null, ranges: [] }));
  await tab.evaluate((row) => window.grid.focusCell(row, 2), shown.findIndex((r) => r.kind === 'record'));
  await tab.keyboard.press('ControlOrMeta+a');
  assert.deepEqual(await selection(tab), sel, 'Ctrl/Cmd+A selects the same');
  await tab.done();
});

test('selectAll() with cell selection selects one range over every shown record and data column, like Ctrl/Cmd+A', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.grid.selectAll());
  const sel = await selection(tab);
  const cols = await tab.evaluate(() => window.grid.getColumnState().columns.filter((c) => !c.hidden && c.id !== 'fs-select').map((c) => c.id));
  assert.equal(sel.ranges.length, 1);
  assert.deepEqual(sel.ranges[0].rows, model().flatMap((r) => (r.kind === 'record' ? [r.id] : [])), 'every shown record in display order');
  assert.deepEqual(new Set(sel.ranges[0].cols), new Set(cols), 'every visible data column');
  await tab.evaluate(() => window.grid.setSelection({ rows: [], anchor: null, ranges: [] }));
  await tab.evaluate(() => window.grid.focusCell(0, 2));
  await tab.keyboard.press('ControlOrMeta+a');
  assert.deepEqual(await selection(tab), sel, 'Ctrl/Cmd+A selects the same');
  await tab.done();
});

test('row clicks: click selects one, Ctrl/Cmd toggles, Shift selects the range in visible order, Shift+Arrow extends', { skip }, async () => {
  const tab = await open('?select=rows');
  const sorted = { sort: [{ value: byId.get('m2').value, dir: 'desc' }] };
  await tab.evaluate(() => window.grid.focusCell(-2, 5));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Enter');
  const rows = model(sorted);
  const recs = rows.flatMap((r, i) => (r.kind === 'record' ? [i] : []));
  const [a, b, c] = [recs[3], recs[5], recs[12]];
  await click(tab, a, 'm3');
  assert.deepEqual((await selection(tab)).rows, [rows[a].id]);
  await click(tab, b, 'm3', ['ControlOrMeta']);
  await click(tab, c, 'm3', ['ControlOrMeta']);
  assert.deepEqual((await selection(tab)).rows, [rows[a].id, rows[b].id, rows[c].id]);
  await click(tab, b, 'm3', ['ControlOrMeta']);
  let sel = await selection(tab);
  assert.deepEqual([sel.rows, sel.anchor], [[rows[a].id, rows[c].id], rows[b].id], 'Ctrl/Cmd+click on a selected row deselects it and becomes the anchor');
  await click(tab, c, 'm3', ['Shift']);
  sel = await selection(tab);
  assert.deepEqual(sel.rows, recordsIn(rows, b, c), 'Shift+click: anchor to target in the sorted display order, group rows skipped');
  assertRowsDrawn(rows, await drawn(tab), sel.rows);
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Shift+ArrowDown');
  sel = await selection(tab);
  assert.deepEqual(sel.rows, recordsIn(rows, b, c + 2));
  await tab.done();
});

test('controlled selection shows only what the app applies', { skip }, async () => {
  const tab = await open('?select=controlled');
  const rows = model();
  const recs = rows.flatMap((r, i) => (r.kind === 'record' ? [i] : []));
  for (const i of recs.slice(0, 4)) await click(tab, i, 'fs-select');
  const sel = await selection(tab);
  assert.deepEqual(sel.rows, recs.slice(0, 3).map((i) => rows[i].id), 'the fourth toggle was reported, not applied');
  assert.equal(await tab.evaluate(() => window.selectionLog.length), 4);
  assert.equal(await tab.evaluate(() => window.selectionLog.at(-1).rows.length), 4);
  assertRowsDrawn(rows, await drawn(tab), sel.rows);
  await tab.done();
});

test('a pointer drag selects a rectangle and auto-scrolls past the bottom edge; only mounted cells draw it', { skip }, async () => {
  const tab = await open();
  // The drag goes past the grid but stays in the viewport: Playwright's Firefox reports a move outside it at a wrong y.
  await tab.evaluate(() => (document.querySelector('.fs-grid').style.maxHeight = `${innerHeight - 100}px`));
  await frames(tab);
  const rows = model();
  const from = await cell(tab, 2, 'm1');
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  const to = await tab.evaluate(() => { const g = document.querySelector('.fs-grid').getBoundingClientRect(); return { y: g.bottom + 30 }; });
  await tab.mouse.move(from.x + 180, to.y, { steps: 5 });
  await tab.waitForFunction(() => document.querySelector('.fs-grid').scrollTop > 2500);
  const back = await tab.evaluate(() => { const g = document.querySelector('.fs-grid').getBoundingClientRect(); return g.top + 300; });
  await tab.mouse.move(from.x + 180, back, { steps: 2 });
  await frames(tab);
  await tab.mouse.up();
  const sel = await selection(tab);
  assert.equal(sel.ranges.length, 1);
  const [range] = sel.ranges;
  assert.deepEqual(range.cols, ['m1', 'm2'], 'columns from the press to the release');
  const last = rowOf(range.rows.at(-1));
  assert.ok(last > 80, `drag reached row ${last} by auto-scrolling`);
  assert.deepEqual(range.rows, recordsIn(rows, 2, last), 'every record between press and release in display order');
  const list = await drawn(tab);
  const on = assertCellsDrawn(rows, list, sel.ranges);
  assert.ok(on > 0 && on < 2 * list.length, `${on} selected cells drawn among ${list.length} mounted rows`);
  assert.match(await live(tab), new RegExp(`^${range.rows.length} rows by 2 columns selected$`));
  const fill = list.flatMap((r) => r.cells.filter((c) => c.fill).map((c) => [rows[r.index - 1 - HEAD].id, c.col]));
  assert.deepEqual(fill, [[range.rows.at(-1), 'm2']], 'the fill handle sits on the far corner');
  await tab.done();
});

test('Shift+click and Shift+Arrow extend the range, Ctrl/Cmd+click adds one, a plain arrow clears them', { skip }, async () => {
  const tab = await open();
  const rows = model();
  await click(tab, 3, 'region');
  await click(tab, 6, 'm2', ['Shift']);
  let sel = await selection(tab);
  assert.deepEqual(sel.ranges, [{ rows: recordsIn(rows, 3, 6), cols: ['region', 'm1', 'm2'] }]);
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Shift+ArrowLeft');
  sel = await selection(tab);
  assert.deepEqual(sel.ranges, [{ rows: recordsIn(rows, 3, 7), cols: ['region', 'm1'] }], 'Shift+Arrow moves the far corner');
  await click(tab, 12, 'm5', ['ControlOrMeta']);
  sel = await selection(tab);
  assert.equal(sel.ranges.length, 2);
  assert.deepEqual(sel.ranges[1], { rows: [rows[12].id], cols: ['m5'] });
  assertCellsDrawn(rows, await drawn(tab), sel.ranges);
  assert.equal(await live(tab), '2 ranges, 11 cells selected');
  await tab.keyboard.press('ArrowDown');
  assert.deepEqual((await selection(tab)).ranges, []);
  await tab.done();
});

test('a range keeps its cells through a column move; a removed column or deleted record is clipped out and reported', { skip }, async () => {
  const tab = await open();
  const rows = model();
  await click(tab, 3, 'm1');
  await click(tab, 5, 'm3', ['Shift']);
  await tab.evaluate((ids) => window.grid.setSelection({ ...window.grid.getSelection(), rows: ids }), recordsIn(rows, 3, 4));
  const sel = await selection(tab);
  await tab.evaluate(() => window.grid.pinColumn('m2', 'right'));
  await frames(tab);
  assert.deepEqual(await selection(tab), sel, 'moving a column changes no selected cell');
  assertCellsDrawn(rows, await drawn(tab), sel.ranges);
  await tab.evaluate(() => window.grid.setColumns(window.columns.filter((c) => c.id !== 'm3')));
  const gone = recordsIn(rows, 3, 3)[0];
  await tab.evaluate((id) => window.store.transact((d) => d.remove(id)), gone);
  const next = await selection(tab);
  assert.deepEqual(next.ranges, [{ rows: sel.ranges[0].rows.filter((id) => id !== gone), cols: ['m1', 'm2'] }]);
  assert.deepEqual(next.rows, sel.rows.filter((id) => id !== gone));
  assert.deepEqual(await tab.evaluate(() => JSON.parse(JSON.stringify(window.selectionLog.at(-1)))), next, 'the clip fired onSelectionChange');
  await tab.done();
});

const clip = (tab) =>
  tab.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    const read = async (type) => (item.types.includes(type) ? await (await item.getType(type)).text() : null);
    return { text: await read('text/plain'), html: await read('text/html') };
  });

test('copy puts the range as TSV and an HTML table on the clipboard; ranges that do not line up copy nothing (Excel)', { skip }, async () => {
  const tab = await open();
  const rows = model();
  await click(tab, 3, 'name');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Shift+ArrowRight');
  await tab.keyboard.press('Shift+ArrowRight');
  await tab.keyboard.press('ControlOrMeta+c');
  const ids = recordsIn(rows, 3, 5);
  const cells = ids.map((id) => ['name', 'id', 'region'].map((c) => text(value(items[id], c))));
  let got = await clip(tab);
  assert.equal(got.text, cells.map((r) => r.join('\t')).join('\n'));
  const tds = (html) => [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td>(.*?)<\/td>/g)].map((d) => d[1]));
  assert.deepEqual(tds(got.html), cells, 'the HTML table has the same cells');
  assert.equal(await live(tab), 'Copied 3 rows by 3 columns');
  await click(tab, 3, 'm4', ['ControlOrMeta']);
  await click(tab, 5, 'm4', ['ControlOrMeta', 'Shift']);
  await tab.keyboard.press('ControlOrMeta+c');
  got = await clip(tab);
  assert.equal(got.text, ids.map((id) => [...['name', 'id', 'region'].map((c) => text(value(items[id], c))), text(value(items[id], 'm4'))].join('\t')).join('\n'), 'same rows: the ranges copy side by side');
  await click(tab, 9, 'm6', ['ControlOrMeta']);
  await tab.evaluate(() => navigator.clipboard.writeText('sentinel'));
  await tab.keyboard.press('ControlOrMeta+c');
  assert.equal((await clip(tab)).text, 'sentinel', 'a range on other rows and columns: nothing copied');
  assert.match(await live(tab), /^Cannot copy these ranges together/);
  await click(tab, 9, 'm6');
  await tab.evaluate((ids) => window.grid.setSelection({ rows: ids, anchor: null, ranges: [] }), [rows[9].id, rows[3].id]);
  await tab.keyboard.press('ControlOrMeta+c');
  const visible = ORDER.slice(1);
  got = await clip(tab);
  assert.equal(got.text, [rows[3].id, rows[9].id].map((id) => visible.map((c) => text(value(items[id], c))).join('\t')).join('\n'), 'selected rows copy whole, in display order');
  await tab.done();
});

test('paste writes a TSV block past the visible rows in one transaction, skips the read-only column, and one undo restores it', { skip }, async () => {
  const tab = await open();
  const rows = model();
  const ids = recordsIn(rows, 3, rows.length).slice(0, 40);
  const block = ids.map((id, i) => [`pasted ${i}`, '999', 'West', String(i * 10)]);
  await tab.evaluate((t) => navigator.clipboard.writeText(t), block.map((r) => r.join('\t')).join('\r\n') + '\r\n');
  const before = await tab.evaluate(() => window.store.version);
  await click(tab, 3, 'name');
  await tab.keyboard.press('ControlOrMeta+v');
  assert.equal(await tab.evaluate(() => window.store.version), before + 1, 'one transaction');
  for (const [i, id] of ids.entries()) {
    const r = await record(tab, id);
    assert.deepEqual([r.name, r.id, r.region, r.metrics[0]], [`pasted ${i}`, id, 'West', i * 10], `record ${id}`);
  }
  assert.deepEqual(await tab.evaluate(() => window.pasteLog.at(-1)), { written: 120, errors: [] });
  assert.deepEqual((await selection(tab)).ranges, [{ rows: ids, cols: ['name', 'id', 'region', 'm1'] }], 'the pasted block becomes the range');
  await tab.evaluate(() => window.store.undo());
  for (const id of ids) assert.deepEqual(await record(tab, id), JSON.parse(JSON.stringify(items[id])), `undo restores ${id}`);
  assert.equal(await tab.evaluate(() => window.store.canUndo), false, 'the paste was a single undo step');
  await tab.done();
});

test('pasting a full spreadsheet column (1,000,000 lines) writes the rows that exist in one transaction and announces the rest', { skip }, async () => {
  const tab = await open();
  const rows = model();
  const ids = recordsIn(rows, 3, rows.length);
  await tab.evaluate(() => navigator.clipboard.writeText(Array.from({ length: 1_000_000 }, (_, i) => String(i % 1000)).join('\n')));
  const before = await tab.evaluate(() => window.store.version);
  await click(tab, 3, 'm1');
  await tab.keyboard.press('ControlOrMeta+v');
  assert.equal(await tab.evaluate(() => window.store.version), before + 1, 'one transaction');
  assert.deepEqual(await tab.evaluate(() => window.pasteLog.at(-1)), { written: ids.length, errors: [] });
  assert.equal(await live(tab), `Pasted ${ids.length} cells; ${1_000_000 - ids.length} rows did not fit and were left out`);
  for (const [i, id] of [[0, ids[0]], [ids.length - 1, ids.at(-1)]]) assert.equal((await record(tab, id)).metrics[0], i % 1000, `record ${id}`);
  await tab.done();
});

test('paste with parse errors leaves those cells unchanged and reports each one', { skip }, async () => {
  const tab = await open();
  const rows = model();
  const ids = recordsIn(rows, 3, 4);
  await tab.evaluate((t) => navigator.clipboard.writeText(t), '5\tabc\n6\t2026-02-30');
  await click(tab, 3, 'm26');
  await tab.keyboard.press('Shift+ArrowRight');
  await tab.keyboard.press('ControlOrMeta+v');
  const log = await tab.evaluate(() => window.pasteLog.at(-1));
  assert.equal(log.written, 2);
  assert.deepEqual(log.errors.map((e) => [e.row, e.col, e.text]), [[ids[0], 'due', 'abc'], [ids[1], 'due', '2026-02-30']]);
  assert.match(log.errors[0].message, /not a YYYY-MM-DD date/);
  const a = await record(tab, ids[0]);
  const b = await record(tab, ids[1]);
  assert.deepEqual([a.metrics[25], a.due, b.metrics[25], b.due], [5, items[ids[0]].due, 6, items[ids[1]].due]);
  assert.match(await live(tab), /^Pasted 2 cells, 2 rejected: "abc" is not a YYYY-MM-DD date$/);
  await tab.done();
});

test('the fill handle extends number series down and repeats or extends across, in one undo step', { skip }, async () => {
  const tab = await open();
  const rows = model();
  const recs = rows.flatMap((r, i) => (r.kind === 'record' ? [i] : []));
  const [r0, r1] = [recs[1], recs[2]];
  await tab.evaluate(([a, b]) => window.store.transact((d) => {
    d.update(a, (r) => ({ ...r, metrics: r.metrics.with(0, 10).with(1, 100) }));
    d.update(b, (r) => ({ ...r, metrics: r.metrics.with(0, 13).with(1, 100) }));
  }), [rows[r0].id, rows[r1].id]);
  await click(tab, r0, 'm1');
  await click(tab, r1, 'm2', ['Shift']);
  const handle = await tab.evaluate(() => { const r = document.querySelector('.fs-grid-fill').getBoundingClientRect(); return { x: r.left + 3, y: r.top + 3 }; });
  const target = recs[6];
  const end = await cell(tab, target, 'm2');
  const version = await tab.evaluate(() => window.store.version);
  await tab.mouse.move(handle.x, handle.y);
  await tab.mouse.down();
  await tab.mouse.move(end.x, end.y, { steps: 4 });
  await tab.mouse.up();
  assert.equal(await tab.evaluate(() => window.store.version), version + 1, 'one transaction');
  const filled = recordsIn(rows, r1 + 1, target);
  for (const [k, id] of filled.entries()) {
    const r = await record(tab, id);
    assert.deepEqual([r.metrics[0], r.metrics[1]], [16 + 3 * k, 100], `record ${id}: 10, 13 extends by 3; 100, 100 stays`);
  }
  assert.deepEqual((await selection(tab)).ranges, [{ rows: recordsIn(rows, r0, target), cols: ['m1', 'm2'] }]);
  assert.equal(await live(tab), `Filled ${filled.length * 2} cells`);
  await tab.evaluate(() => window.store.undo());
  for (const id of filled) assert.deepEqual(await record(tab, id), JSON.parse(JSON.stringify(items[id])), `undo restores ${id}`);
  await click(tab, r0, 'm1');
  await click(tab, r0, 'm2', ['Shift']);
  const h2 = await tab.evaluate(() => { const r = document.querySelector('.fs-grid-fill').getBoundingClientRect(); return { x: r.left + 3, y: r.top + 3 }; });
  const right = await cell(tab, r0, 'm4');
  await tab.mouse.move(h2.x, h2.y);
  await tab.mouse.down();
  await tab.mouse.move(right.x, right.y, { steps: 4 });
  await tab.mouse.up();
  const r = await record(tab, rows[r0].id);
  assert.deepEqual(r.metrics.slice(0, 4), [10, 100, 190, 280], 'across: 10, 100 extends by 90');
  await tab.done();
});

/** Selects the source block, drags the fill handle to `target`, and returns the stored records of the source rows through `target`. */
async function handleFill(tab, from, to, target) {
  await click(tab, ...from);
  await click(tab, ...to, ['Shift']);
  const h = await tab.evaluate(() => { const r = document.querySelector('.fs-grid-fill').getBoundingClientRect(); return { x: r.left + 3, y: r.top + 3 }; });
  const end = await cell(tab, ...target);
  await tab.mouse.move(h.x, h.y);
  await tab.mouse.down();
  await tab.mouse.move(end.x, end.y, { steps: 4 });
  await tab.mouse.up();
}

const FILL_CASES = [
  { name: 'number series down', cols: ['m1', 'm1'], seed: (r, k) => ({ ...r, metrics: r.metrics.with(0, [10, 13][k]) }), down: 4 },
  { name: 'date series down', cols: ['due', 'due'], seed: (r, k) => ({ ...r, due: ['2026-11-02', '2026-11-05'][k] }), down: 3 },
  { name: 'repeat down', cols: ['name', 'name'], seed: (r, k) => ({ ...r, name: ['alpha', 'beta'][k] }), down: 5 },
  { name: 'number series right', cols: ['m1', 'm2'], seed: (r) => ({ ...r, metrics: r.metrics.with(0, 10).with(1, 100) }), right: 2, rows: 1 },
];

test('keyboard fill mode (Alt+Enter, Shift+arrows, Enter) stores what the fill handle stores, in one undo step', { skip }, async () => {
  const tab = await open();
  const rows = model();
  const recs = rows.flatMap((r, i) => (r.kind === 'record' ? [i] : []));
  for (const c of FILL_CASES) {
    const n = c.rows ?? 2;
    const [r0, r1] = [recs[1], recs[n]];
    const src = recordsIn(rows, r0, r1);
    const seeded = await Promise.all(src.map(async (id, k) => c.seed(await record(tab, id), k)));
    await tab.evaluate((list) => window.store.transact((d) => list.forEach((r) => d.update(r.id, () => r))), seeded);
    const target = c.down ? [recs[n + c.down], c.cols[1]] : [r0, ORDER[ORDER.indexOf(c.cols[1]) + c.right]];
    const ids = recordsIn(rows, r0, c.down ? target[0] : r1);
    const original = await Promise.all(ids.map((id) => record(tab, id)));
    const version = await tab.evaluate(() => window.store.version);

    await handleFill(tab, [r0, c.cols[0]], [r1, c.cols[1]], target);
    assert.equal(await tab.evaluate(() => window.store.version), version + 1, `${c.name}: handle drag is one transaction`);
    const byHandle = await Promise.all(ids.map((id) => record(tab, id)));
    const selByHandle = (await selection(tab)).ranges;
    const filledText = await live(tab);
    assert.notDeepEqual(byHandle, original, `${c.name}: the handle wrote something`);
    await tab.evaluate(() => window.store.undo());
    assert.deepEqual(await Promise.all(ids.map((id) => record(tab, id))), original, `${c.name}: undo restores the handle fill`);

    await click(tab, r0, c.cols[0]);
    await click(tab, r1, c.cols[1], ['Shift']);
    const v2 = await tab.evaluate(() => window.store.version);
    await tab.keyboard.press('Alt+Enter');
    assert.equal(await live(tab), `Fill mode from ${n === 1 ? '1 row' : `${n} rows`} by ${c.cols[0] === c.cols[1] ? '1 column' : '2 columns'}. Shift with ArrowDown or ArrowRight extends the fill, Shift with ArrowUp or ArrowLeft shrinks it, Enter fills, Escape cancels.`);
    const steps = c.down ?? c.right;
    const key = c.down ? 'Shift+ArrowDown' : 'Shift+ArrowRight';
    for (let k = 0; k < steps; k++) await tab.keyboard.press(key);
    await tab.keyboard.press(c.down ? 'Shift+ArrowUp' : 'Shift+ArrowLeft');
    await tab.keyboard.press(key);
    assert.equal(await live(tab), c.down ? `Fill ${steps} rows down` : `Fill ${steps} columns right`);
    assert.equal(await tab.evaluate(() => window.store.version), v2, `${c.name}: the preview writes nothing`);
    assert.deepEqual((await selection(tab)).ranges, selByHandle, `${c.name}: the preview shows source and target`);
    await tab.keyboard.press('Enter');
    assert.equal(await tab.evaluate(() => window.store.version), v2 + 1, `${c.name}: keyboard fill is one transaction`);
    assert.deepEqual(await Promise.all(ids.map((id) => record(tab, id))), byHandle, `${c.name}: keyboard fill stores what the handle stored`);
    assert.deepEqual((await selection(tab)).ranges, selByHandle, `${c.name}: source and target selected after`);
    assert.equal(await live(tab), filledText);
    assert.match(filledText, /^Filled \d+ cells$/);
    await tab.evaluate(() => window.store.undo());
    assert.deepEqual(await Promise.all(ids.map((id) => record(tab, id))), original, `${c.name}: one undo reverts the keyboard fill`);
  }
  await tab.done();
});

test('keyboard fill mode: Escape and other keys cancel without writing, and the mode passes axe', { skip }, async () => {
  const tab = await open();
  const rows = model();
  const recs = rows.flatMap((r, i) => (r.kind === 'record' ? [i] : []));
  const [r0, r1] = [recs[1], recs[2]];
  const source = [{ rows: recordsIn(rows, r0, r1), cols: ['m1', 'm2'] }];
  await click(tab, r0, 'm1');
  await click(tab, r1, 'm2', ['Shift']);
  const version = await tab.evaluate(() => window.store.version);
  await tab.keyboard.press('Alt+Enter');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Shift+ArrowDown');
  assert.equal(await live(tab), 'Fill 2 rows down');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(violations, [], 'axe serious and critical in fill mode');
  await tab.keyboard.press('Escape');
  assert.equal(await live(tab), 'Fill cancelled');
  assert.deepEqual((await selection(tab)).ranges, source, 'Escape puts the source selection back');
  await tab.keyboard.press('Alt+Enter');
  await tab.keyboard.press('Enter');
  assert.equal(await live(tab), 'Fill cancelled', 'Enter with no target cancels');
  await tab.keyboard.press('Alt+Enter');
  await tab.keyboard.press('Shift+ArrowRight');
  assert.equal(await live(tab), 'Fill 1 column right');
  await tab.keyboard.press('ArrowDown');
  assert.deepEqual((await selection(tab)).ranges, [], 'a plain arrow leaves the mode and does its usual move');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'nothing written');
  await tab.done();
});

test('with a 2,000-row range selected: axe clean, 4x CPU scroll gate passes', { skip }, async (t) => {
  const rows = model();
  const withRange = async () => {
    const tab = await open();
    await tab.evaluate((ids) => window.grid.setSelection({ rows: ids.slice(0, 500), anchor: null, ranges: [{ rows: ids, cols: ['name', 'region', 'm1', 'm2', 'm3'] }] }), recordsIn(rows, 0, 2200).slice(0, 2000));
    return tab;
  };
  let tab = await withRange();
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(violations, []);
  await timingGate(t, 'grid with range 4x CPU scroll', async (n) => {
    if (n === 2) {
      await tab.done();
      tab = await withRange();
    }
    const cdp = await tab.context().newCDPSession(tab);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await watchFrames(tab, 640, 400);
    for (let i = 0; i < 60; i++) {
      await tab.mouse.wheel(0, 400);
      await tab.waitForTimeout(16);
    }
    for (let i = 0; i < 20; i++) {
      await tab.mouse.wheel(i < 10 ? 400 : -400, 0);
      await tab.waitForTimeout(16);
    }
    await tab.waitForTimeout(500);
    const v = frameVerdict(await stopFrames(tab));
    t.diagnostic(`grid with range 4x CPU: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, host stalls ${JSON.stringify(v.stalls)}`);
    timing.equal(v.longTasks, 0, 'long tasks');
    timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
    timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });
  const sel = await selection(tab);
  assertCellsDrawn(rows, await drawn(tab), sel.ranges);
  await tab.done();
});
