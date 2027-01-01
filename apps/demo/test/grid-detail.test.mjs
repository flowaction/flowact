// Detail checks of the Grid on grid.html and grid-selection.html, by real keyboard and
// pointer input: the right-pinned column under horizontal scroll and beside the summary row, Autosize from the column
// menu, multi-level and empty groups, the summary of a tree page without groups, date filter typing, undo shortcuts
// after paste and fill, row-mode select all, the header checkbox by keyboard, and what CSV and XLSX leave out.
// Expected rows and values come from the scenario module, not from a run.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { createStore, deriveRows } from '../../../packages/data/src/index.ts';
import { parseCsv, readXlsx } from '../../../packages/export/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { installIconText } from './icon-text.mjs';
import { columns, makeItems, query } from '../src/grid-scenario.ts';
import { sections, typeSections } from './native-sections.mjs';

const skip = browserSkip();

const HEAD = 2;
const N = 10_000;
const items = makeItems(N);
const reference = createStore({ getId: (r) => r.id, records: items });
const model = (q = {}) => deriveRows(reference, { ...query, ...q }).rows;
const byId = new Map(columns.map((c) => [c.id, c]));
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

async function open(path, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', permissions: ['clipboard-read', 'clipboard-write'], ...options });
  const tab = await context.newPage();
  tab.external = [];
  await tab.route('**/*', (r) => {
    const url = r.request().url();
    if (new URL(url).hostname === '127.0.0.1') return r.continue();
    tab.external.push(url);
    return r.abort();
  });
  await tab.goto(`${base}/${path}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = () => context.close();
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
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-grid-live').textContent);
const record = (tab, id) => tab.evaluate((id) => JSON.parse(JSON.stringify(window.store.get(id))), id);
const selection = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.grid.getSelection())));
const lastState = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.stateLog.at(-1))));
/** The focused element's row and column indexes, header label, and text. */
const active = async (tab) =>
  (await installIconText(tab), tab).evaluate(() => {
    const a = document.activeElement;
    return { row: Number(a.parentElement?.getAttribute('aria-rowindex')), col: Number(a.getAttribute('aria-colindex')), label: a.querySelector('.fs-grid-label')?.textContent ?? null, text: window.iconText(a) };
  });
const focusHeader = (tab, label) =>
  tab.evaluate((label) => {
    const c = [...document.querySelectorAll('[role=columnheader]')].find((h) => h.querySelector('.fs-grid-label').textContent === label);
    window.grid.focusCell(-2, Number(c.getAttribute('aria-colindex')) - 1);
  }, label);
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
  await frames(tab);
};

/** Mounted body rows: aria-rowindex, aria-level, aria-expanded, and per cell its column index, span, and text. */
const bodyRows = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
      .map((r) => ({
        index: Number(r.getAttribute('aria-rowindex')),
        level: r.getAttribute('aria-level'),
        expanded: r.getAttribute('aria-expanded'),
        cells: [...r.querySelectorAll('[role=gridcell]')].map((c) => ({ col: Number(c.getAttribute('aria-colindex')), span: c.getAttribute('aria-colspan'), text: c.querySelector('.fs-grid-toggle') ? c.lastChild.textContent : c.textContent })),
      }))
      .sort((a, b) => a.index - b.index),
  );

/** Every mounted row agrees with `rows`: group label, span, and level; record cell texts and level. */
function assertRows(list, rows, groupDepth) {
  for (const r of list) {
    const row = rows[r.index - 1 - HEAD];
    assert.ok(row, `row ${r.index}`);
    if (row.kind === 'group') {
      assert.deepEqual(r.cells.map((c) => [c.col, c.span, c.text]), [[1, String(columns.length), `${text(row.value)} (${row.count})`]], `group row ${r.index}`);
      assert.deepEqual([r.level, r.expanded], [String(row.depth + 1), String(!row.collapsed)], `group row ${r.index} level`);
      continue;
    }
    assert.equal(r.level, String(groupDepth + row.level + 1), `aria-level of ${row.id}`);
    for (const c of r.cells) assert.equal(c.text, text(columns[c.col - 1].value(items[row.id])), `row ${r.index} col ${c.col}`);
  }
}

test('a right-pinned column stays at the right edge and under its header while scrolling across, and its summary cell lines up', { skip }, async () => {
  const tab = await open('grid.html?aggregate');
  await tab.evaluate((d) => window.grid.focusCell(-2, d), columns.findIndex((c) => c.id === 'm26'));
  await menu(tab, 'Pin to right');
  const max = Math.max(...items.map((r) => r.metrics[25]));
  const d = columns.length;
  for (const left of [0, 600, 1500, 99_999]) {
    await scrollTo(tab, 2000 * 32, left);
    const got = await tab.evaluate((d) => {
      const g = document.querySelector('.fs-grid');
      const x0 = g.getBoundingClientRect().left;
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left - x0, right: r.right - x0 };
      };
      const head = document.querySelector(`[role=columnheader][aria-colindex="${d}"]`);
      const records = [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].filter((r) => !r.querySelector('.fs-grid-group'));
      return {
        scrollLeft: g.scrollLeft,
        edge: g.clientWidth,
        label: head.querySelector('.fs-grid-label').textContent,
        head: box(head),
        cells: records.map((r) => r.querySelector(`[aria-colindex="${d}"]`)).map((c) => c && box(c)),
        foot: box(document.querySelector(`.fs-grid-foot [aria-colindex="${d}"]`)),
        footText: document.querySelector(`.fs-grid-foot [aria-colindex="${d}"]`).textContent,
      };
    }, d);
    const where = `scrollLeft ${got.scrollLeft}`;
    assert.equal(got.label, 'Week 20');
    assert.equal(Math.round(got.head.right), got.edge, `${where}: the header sits at the right edge`);
    assert.ok(got.cells.length > 10, `${where}: ${got.cells.length} record rows mounted`);
    for (const [i, c] of got.cells.entries()) assert.deepEqual(c, got.head, `${where}: record row ${i} cell under its header`);
    assert.deepEqual(got.foot, got.head, `${where}: the summary cell under its header`);
    assert.equal(got.footText, `max ${max}`, `${where}: the summary cell keeps its value`);
  }
  assert.deepEqual(await active(tab).then((a) => [a.col, a.label]), [d, 'Week 20'], 'focus stays on the pinned header');
  await tab.done();
});

test('Autosize from the column menu by keyboard fits the widest mounted cell and keeps focus on the header', { skip }, async () => {
  const tab = await open('grid.html');
  await focusHeader(tab, 'Region');
  await menu(tab, 'Autosize');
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
  assert.notEqual(fit.width, byId.get('region').width);
  assert.equal((await lastState(tab)).columns.find((c) => c.id === 'region').width, fit.width, 'the new width is reported');
  assert.deepEqual(await active(tab).then((a) => [a.row, a.label]), [1, 'Region'], 'focus returns to the header');
  await tab.done();
});

test('two group levels with an empty fixed group: labels, levels, spans, and keyboard collapse at each level', { skip }, async () => {
  const tab = await open('grid.html');
  const groupBy = [{ value: (r) => r.region, order: ['Mars', 'North'] }, { value: (r) => (r.done ? 'done' : 'open') }];
  await tab.evaluate(() => window.grid.setQuery({ ...window.query, groupBy: [{ value: (r) => r.region, order: ['Mars', 'North'] }, { value: (r) => (r.done ? 'done' : 'open') }] }));
  await frames(tab);
  let rows = model({ groupBy });
  assert.deepEqual(rows.slice(0, 2).map((r) => [r.kind, r.value, r.count, r.depth]), [['group', 'Mars', 0, 0], ['group', 'North', 2500, 0]], 'the model starts with the empty fixed group');
  assertRows(await bodyRows(tab), rows, 2);
  const rowcount = () => tab.evaluate(() => Number(document.querySelector('.fs-grid').getAttribute('aria-rowcount')));
  assert.equal(await rowcount(), rows.length + HEAD);

  const inner = rows.findIndex((r) => r.kind === 'group' && r.depth === 1);
  await tab.evaluate((i) => window.grid.focusCell(i, 3), inner);
  await tab.keyboard.press('Enter');
  await frames(tab);
  const collapsed = new Set([rows[inner].key]);
  rows = model({ groupBy, collapsedGroups: collapsed });
  assert.equal(rows[inner].collapsed, true, 'the model folds the same group');
  assert.equal(await rowcount(), rows.length + HEAD, 'Enter on an inner group row folds its records');
  assertRows(await bodyRows(tab), rows, 2);
  assert.deepEqual(await active(tab).then((a) => [a.row, a.text]), [inner + 1 + HEAD, `▸${rows[inner].value} (${rows[inner].count})`], 'focus stays on the group row');

  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('Space');
  await frames(tab);
  rows = model({ groupBy, collapsedGroups: new Set([...collapsed, rows[inner - 1].key]) });
  assert.equal(await rowcount(), rows.length + HEAD, 'Space on the outer group row folds its inner groups');
  assertRows(await bodyRows(tab), rows, 2);
  assert.deepEqual(rows.slice(0, 3).map((r) => [r.value, r.collapsed]), [['Mars', false], ['North', true], ['East', false]]);
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal(await rowcount(), rows.length + HEAD, 'the empty group folds nothing');
  assert.deepEqual(await active(tab).then((a) => [a.row, a.text]), [1 + HEAD, '▸Mars (0)']);
  await tab.done();
});

test('a tree page without groups shows the summary row over the matching records, not their context ancestors', { skip }, async () => {
  const tab = await open('grid.html?aggregate');
  await tab.evaluate(() => window.grid.setQuery({ parent: window.query.parent }));
  await frames(tab);
  const total = (rs) => ({
    region: `count ${rs.length}`,
    m1: `sum ${rs.reduce((n, r) => n + r.metrics[0], 0)}`,
    m26: `max ${Math.max(...rs.map((r) => r.metrics[25]))}`,
  });
  const summary = () =>
    tab.evaluate(() => {
      const g = document.querySelector('.fs-grid');
      const foot = g.querySelector('.fs-grid-foot');
      const cell = (d) => foot.querySelector(`[aria-colindex="${d}"]`)?.textContent;
      return { role: g.getAttribute('role'), rowcount: Number(g.getAttribute('aria-rowcount')), index: Number(foot.getAttribute('aria-rowindex')), groups: g.querySelectorAll('.fs-grid-body .fs-grid-group').length, name: cell(1), region: cell(3), m1: cell(4), bottom: foot.getBoundingClientRect().bottom, viewBottom: g.getBoundingClientRect().top + g.clientHeight };
    });
  let rows = model({ groupBy: undefined });
  let s = await summary();
  assert.deepEqual([s.role, s.groups], ['treegrid', 0]);
  assert.deepEqual([s.rowcount, s.index], [rows.length + HEAD + 1, rows.length + HEAD + 1], 'the summary row is the last row');
  assert.equal(s.bottom, s.viewBottom, 'pinned to the bottom');
  const all = total(items);
  assert.deepEqual([s.name, s.region, s.m1], ['Total', all.region, all.m1]);
  assertRows(await bodyRows(tab), rows, 0);

  await tab.getByLabel('Name filter', { exact: true }).click();
  await tab.keyboard.type('Design');
  await frames(tab);
  const match = (r) => r.name.includes('Design');
  rows = model({ groupBy: undefined, filter: match });
  const matching = items.filter(match);
  assert.ok(rows.length > matching.length, 'the tree keeps context ancestors');
  s = await summary();
  assert.deepEqual([s.rowcount, s.index], [rows.length + HEAD + 1, rows.length + HEAD + 1]);
  assert.deepEqual([s.region, s.m1], [total(matching).region, total(matching).m1], 'aggregates over the matching records only');
  assertRows(await bodyRows(tab), rows, 0);
  await scrollTo(tab, 0, 99_999);
  assert.equal(await tab.evaluate((d) => document.querySelector(`.fs-grid-foot [aria-colindex="${d}"]`).textContent, columns.findIndex((c) => c.id === 'm26') + 1), total(matching).m26);
  await tab.done();
});

test('the date filter takes typed dates: Enter, digits, Tab to the second date, Backspace clears one bound, Escape returns', { skip }, async () => {
  const tab = await open('grid.html');
  const due = columns.findIndex((c) => c.id === 'due');
  await tab.evaluate((d) => window.grid.focusCell(-1, d), due);
  await tab.keyboard.press('Enter');
  const label = () => tab.evaluate(() => document.activeElement.getAttribute('aria-label'));
  assert.equal(await label(), 'Due from');
  await typeSections(tab, sections('03012026'), 'ArrowRight');
  await tab.keyboard.press('Tab');
  assert.equal(await label(), 'Due to');
  await typeSections(tab, sections('06302026'), 'ArrowRight');
  await frames(tab);
  assert.deepEqual((await lastState(tab)).filters, { due: { kind: 'date', from: '2026-03-01', to: '2026-06-30' } });
  const filtered = (r) => r.due >= '2026-03-01' && r.due <= '2026-06-30';
  let rows = model({ filter: filtered });
  await scrollTo(tab, 0, 0);
  assert.equal(await tab.evaluate(() => Number(document.querySelector('.fs-grid').getAttribute('aria-rowcount'))), rows.length + HEAD);
  assertRows(await bodyRows(tab), rows, 1);

  await tab.keyboard.press('Backspace');
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelector('[aria-label="Due to"]').value), '', 'a partial date has no value');
  assert.deepEqual((await lastState(tab)).filters, { due: { kind: 'date', from: '2026-03-01' } }, 'the cleared bound drops out of the filter');
  rows = model({ filter: (r) => r.due >= '2026-03-01' });
  assertRows(await bodyRows(tab), rows, 1);
  await tab.keyboard.press('Escape');
  assert.deepEqual(await active(tab).then((a) => [a.row, a.col]), [2, due + 1], 'Escape returns to the filter cell');
  await tab.done();
});

/** Scrolls display row `row` into view and returns the viewport center of its cell in column `col` (grid-selection.html). */
async function point(tab, row, col) {
  const d = 1 + columns.findIndex((c) => c.id === col);
  await tab.evaluate(([row, d]) => {
    const g = document.querySelector('.fs-grid');
    const y = row * 32;
    if (y < g.scrollTop || y + 32 > g.scrollTop + g.clientHeight - 64) g.scrollTop = Math.max(0, y - 160);
    const shown = window.grid.getColumnState().columns.filter((c) => !c.hidden);
    if (shown[d].pin) return;
    const x = shown.slice(0, d).filter((c) => !c.pin).reduce((w, c) => w + c.width, 0);
    const pinned = shown.filter((c) => c.pin === 'start').reduce((w, c) => w + c.width, 0);
    if (x < g.scrollLeft || x + shown[d].width > g.scrollLeft + g.clientWidth - pinned) g.scrollLeft = Math.max(0, x - 200);
  }, [row, d]);
  await frames(tab);
  return tab.evaluate(([i, d]) => {
    const r = document.querySelector(`.fs-grid-body [aria-rowindex="${i}"] [aria-colindex="${d + 1}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, [row + 1 + HEAD, d]);
}
async function click(tab, row, col, modifiers = []) {
  const p = await point(tab, row, col);
  for (const m of modifiers) await tab.keyboard.down(m);
  await tab.mouse.click(p.x, p.y);
  for (const m of modifiers) await tab.keyboard.up(m);
}
const cellText = (tab, row, col) => tab.evaluate(([i, d]) => document.querySelector(`.fs-grid-body [aria-rowindex="${i}"] [aria-colindex="${d}"]`)?.textContent, [row + 1 + HEAD, 2 + columns.findIndex((c) => c.id === col)]);
const recordRows = (rows) => rows.flatMap((r, i) => (r.kind === 'record' ? [i] : []));

test('Ctrl/Cmd+Z undoes a paste in one step with a live "Undone", keeps focus, and Ctrl/Cmd+Shift+Z redoes it', { skip }, async () => {
  const tab = await open('grid-selection.html');
  const rows = model();
  const at = recordRows(rows).slice(1, 4);
  const ids = at.map((i) => rows[i].id);
  await tab.evaluate((t) => navigator.clipboard.writeText(t), '10\t1\n20\t2\n30\t3');
  await click(tab, at[0], 'm1');
  const v0 = await tab.evaluate(() => window.store.version);
  await tab.keyboard.press('ControlOrMeta+v');
  assert.match(await live(tab), /^Pasted 6 cells/);
  assert.deepEqual(await Promise.all(ids.map((id) => record(tab, id).then((r) => r.metrics.slice(0, 2)))), [[10, 1], [20, 2], [30, 3]]);
  const focus = await active(tab).then((a) => [a.row, a.col]);
  await tab.keyboard.press('ControlOrMeta+z');
  assert.equal(await live(tab), 'Undone');
  for (const id of ids) assert.deepEqual(await record(tab, id), items[id], `record ${id} restored`);
  assert.equal(await tab.evaluate(() => window.store.version), v0 + 2, 'the undo is one transaction');
  for (const [k, i] of at.entries()) {
    assert.equal(await cellText(tab, i, 'm1'), text(items[ids[k]].metrics[0]), `row ${i} Estimate h shows the old value`);
    assert.equal(await cellText(tab, i, 'm2'), text(items[ids[k]].metrics[1]), `row ${i} Spent h shows the old value`);
  }
  assert.deepEqual(await active(tab).then((a) => [a.row, a.col]), focus, 'focus stays on the cell');
  await tab.keyboard.press('ControlOrMeta+Shift+z');
  assert.equal(await live(tab), 'Redone');
  assert.equal((await record(tab, ids[2])).metrics[1], 3, 'redo writes the paste again');
  assert.equal(await cellText(tab, at[2], 'm2'), '3');
  await tab.done();
});

test('Ctrl/Cmd+Z right after a fill handle drag and right after Ctrl/Cmd+D restores every filled cell', { skip }, async () => {
  const tab = await open('grid-selection.html');
  const rows = model();
  const recs = recordRows(rows);
  const [r0, r1, target] = [recs[1], recs[2], recs[5]];
  await click(tab, r0, 'm3');
  await click(tab, r1, 'm3', ['Shift']);
  const handle = await tab.evaluate(() => { const r = document.querySelector('.fs-grid-fill').getBoundingClientRect(); return { x: r.left + 3, y: r.top + 3 }; });
  const end = await point(tab, target, 'm3');
  await tab.mouse.move(handle.x, handle.y);
  await tab.mouse.down();
  await tab.mouse.move(end.x, end.y, { steps: 4 });
  await tab.mouse.up();
  const filled = recs.slice(3, 6).map((i) => rows[i].id);
  assert.equal(await live(tab), 'Filled 3 cells');
  const step = items[rows[r1].id].metrics[2] - items[rows[r0].id].metrics[2];
  assert.deepEqual(await Promise.all(filled.map((id) => record(tab, id).then((r) => r.metrics[2]))), filled.map((_, k) => items[rows[r1].id].metrics[2] + step * (k + 1)), 'the drag extended the series');
  await tab.keyboard.press('ControlOrMeta+z');
  assert.equal(await live(tab), 'Undone');
  for (const id of filled) assert.deepEqual(await record(tab, id), items[id], `fill handle undo restores ${id}`);
  for (const i of recs.slice(3, 6)) assert.equal(await cellText(tab, i, 'm3'), text(items[rows[i].id].metrics[2]));

  await click(tab, r0, 'm4');
  await click(tab, target, 'm5', ['Shift']);
  await tab.keyboard.press('ControlOrMeta+d');
  assert.equal(await live(tab), 'Filled 8 cells');
  const below = recs.slice(2, 6).map((i) => rows[i].id);
  for (const id of below) assert.deepEqual((await record(tab, id)).metrics.slice(3, 5), items[rows[r0].id].metrics.slice(3, 5), `Ctrl/Cmd+D copied the top row into ${id}`);
  await tab.keyboard.press('ControlOrMeta+z');
  assert.equal(await live(tab), 'Undone');
  for (const id of below) assert.deepEqual(await record(tab, id), items[id], `Ctrl/Cmd+D undo restores ${id}`);
  for (const i of recs.slice(2, 6)) assert.equal(await cellText(tab, i, 'm5'), text(items[rows[i].id].metrics[4]));
  assert.equal(await tab.evaluate(() => window.store.canUndo), false, 'each fill was one undo step');
  await tab.done();
});

test('row mode: Ctrl/Cmd+A selects every filtered row; the header checkbox toggles all with Space and Enter', { skip }, async () => {
  const tab = await open('grid-selection.html?select=rows');
  await tab.getByLabel('Name filter', { exact: true }).click();
  await tab.keyboard.type('Design');
  await frames(tab);
  const want = items.filter((r) => r.name.includes('Design')).map((r) => r.id);
  const rows = model({ filter: (r) => r.name.includes('Design') });
  await click(tab, rows.findIndex((r) => r.kind === 'record' && want.includes(r.id)), 'm2');
  await tab.keyboard.press('ControlOrMeta+a');
  assert.deepEqual(new Set((await selection(tab)).rows), new Set(want), 'every record passing the filter');
  assert.equal(await live(tab), `${want.length} rows selected`);
  assert.deepEqual((await selection(tab)).ranges, [], 'row mode makes no cell range');
  const checked = () => tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].filter((r) => r.querySelector('.fs-grid-check')).map((r) => [Number(r.getAttribute('aria-rowindex')), r.getAttribute('aria-selected'), r.querySelector('.fs-grid-check').checked]));
  const drawn = await checked();
  assert.ok(drawn.length > 5);
  for (const [i, selected, box] of drawn) {
    const on = want.includes(rows[i - 1 - HEAD].id);
    assert.deepEqual([selected, box], [String(on), on], `row ${i}: selected only when it matches, not as a context ancestor`);
  }

  await tab.evaluate(() => window.grid.focusCell(-2, 0));
  const head = () => tab.evaluate(() => { const b = document.querySelector('[aria-label="Select all rows"]'); return [b.checked, b.indeterminate]; });
  assert.deepEqual(await head(), [true, false]);
  await tab.keyboard.press('Space');
  assert.deepEqual((await selection(tab)).rows, [], 'Space on the header checkbox cell clears the filtered rows');
  assert.equal(await live(tab), '0 rows selected');
  assert.deepEqual(await head(), [false, false]);
  for (const [, selected, box] of await checked()) assert.deepEqual([selected, box], ['false', false]);
  await tab.keyboard.press('Enter');
  assert.deepEqual(new Set((await selection(tab)).rows), new Set(want), 'Enter selects them again');
  assert.deepEqual(await head(), [true, false]);
  assert.deepEqual(await active(tab).then((a) => [a.row, a.col]), [1, 1], 'focus stays on the header cell');
  await tab.done();
});

async function download(tab, name) {
  const [file] = await Promise.all([tab.waitForEvent('download'), tab.getByRole('button', { name }).click()]);
  return readFileSync(await file.path());
}

test('CSV and XLSX leave out hidden columns and the records of collapsed groups; XLSX freezes the header and left-pinned columns at the grid widths', { skip }, async () => {
  const tab = await open('grid.html?aggregate&rows=40', { viewport: { width: 4800, height: 900 }, acceptDownloads: true });
  await tab.evaluate(() => void (document.getElementById('root').style.height = '2400px'));
  await frames(tab);
  await focusHeader(tab, 'Spent h');
  await menu(tab, 'Hide column');
  await focusHeader(tab, 'Remaining h');
  await menu(tab, 'Pin to left');
  await focusHeader(tab, 'Effort');
  await menu(tab, 'Resize with keyboard');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  const east = await tab.evaluate(() => window.grid.getRows().rows.findIndex((r) => r.kind === 'group' && r.value === 'East'));
  await tab.evaluate((i) => window.grid.focusCell(i, 2), east);
  await tab.keyboard.press('Enter');
  await frames(tab);

  const seen = await tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    const byCol = (cells) => [...cells].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex'));
    const heads = byCol(g.querySelectorAll('.fs-grid-head [role=columnheader]'));
    const rows = [...g.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
      .sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'))
      .map((r) => {
        const group = r.querySelector('.fs-grid-group');
        return group ? [group.lastChild.textContent] : byCol(r.querySelectorAll('[role=gridcell]')).map((c) => (c.querySelector('.fs-grid-toggle') ? c.lastChild.textContent : c.textContent));
      });
    return { header: heads.map((c) => c.querySelector('.fs-grid-label').textContent), widths: heads.map((c) => c.getBoundingClientRect().width), rows, derived: window.grid.getRows().rows.length };
  });
  assert.equal(seen.rows.length, seen.derived, 'every derived row is mounted');
  assert.ok(!seen.header.includes('Spent h'), 'Spent h is hidden');
  assert.deepEqual(seen.header.slice(0, 3), ['Name', 'ID', 'Remaining h']);
  const region = seen.header.indexOf('Region');
  const eastRow = seen.rows.findIndex((r) => r.length === 1 && r[0].startsWith('East ('));
  assert.ok(eastRow >= 0 && seen.rows[eastRow + 1].length === 1, 'the East group row shows, folded');
  assert.ok(!seen.rows.some((r) => r[region] === 'East'), 'no East record shows');
  const width = seen.header.length;
  // On screen a group row is one text, `East (10) · Estimate h sum 4495`; the file puts each total in its own column.
  const asFile = (r) => {
    if (r.length > 1) return r;
    const [name, ...totals] = r[0].split(' · ');
    const row = [name, ...Array(width - 1).fill('')];
    for (const t of totals) {
      const col = seen.header.findIndex((h, i) => i > 0 && t.startsWith(`${h} `));
      assert.ok(col > 0, `${t} names a visible column`);
      row[col] = t.slice(t.lastIndexOf(' ') + 1);
    }
    return row;
  };

  const csv = parseCsv((await download(tab, 'Export CSV')).toString('utf8')).rows;
  assert.deepEqual(csv[0], seen.header, 'CSV header: the visible columns in display order');
  assert.deepEqual(csv.slice(1, 1 + seen.rows.length), seen.rows.map(asFile), 'CSV rows: the grid rows, no East record');
  assert.equal(csv.length, 1 + seen.rows.length + 1, 'and the summary row');

  const sheet = (await readXlsx(new Uint8Array(await download(tab, 'Export XLSX')))).sheets[0];
  const cells = (row) => ('cells' in row ? row.cells : row).map((c) => (c !== null && typeof c === 'object' && 'value' in c ? c.value : c));
  assert.deepEqual(cells(sheet.rows[0]), seen.header, 'XLSX header');
  assert.equal(sheet.rows.length, 1 + seen.rows.length + 1, 'XLSX rows: the grid rows and the summary row');
  assert.ok(sheet.rows.slice(1, -1).every((r) => cells(r)[region] !== 'East'), 'no East record in XLSX');
  assert.deepEqual(sheet.freeze, { rows: 1, cols: 3 }, 'the header row and the three left-pinned columns are frozen');
  assert.deepEqual(sheet.columns.map((c) => c.width), seen.widths.map((w) => Math.round(w / 7)), 'column widths follow the grid, Effort resized');
  assert.equal(seen.widths[seen.header.indexOf('Effort')], byId.get('m4').width + 10);
  assert.deepEqual(tab.external, [], 'exporting requests nothing outside the page');
  await tab.done();
});
