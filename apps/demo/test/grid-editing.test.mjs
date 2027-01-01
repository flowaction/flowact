// Cell editing on grid-editing.html (the selection page with validators, a checkbox column, and a
// multiline column), driven by real keyboard and pointer input. Enter, F2, double-click, or a printable
// key start editing (the key replaces the value, Backspace and Delete start from empty), Escape
// discards, Enter and Tab commit and move, clicking elsewhere commits, an invalid value keeps the
// editor open. Fill down
// and right follow Excel's Ctrl+D and Ctrl+R
// (https://support.microsoft.com/en-us/office/keyboard-shortcuts-in-excel-1798d9d5-842a-42b8-9c99-9b7213f0040f).
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createStore, deriveRows } from '../../../packages/data/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { installIconText } from './icon-text.mjs';
import { CHECK_MS, editColumns, makeItems, query } from '../src/grid-scenario.ts';
import { sections, typeSections } from './native-sections.mjs';

const skip = browserSkip();

const HEAD = 2;
const ORDER = ['fs-select', ...editColumns.map((c) => c.id)];
const items = makeItems(10_000);
const rows = deriveRows(createStore({ getId: (r) => r.id, records: items }), query).rows;
/** Display rows of records with no children, so Enter on the tree column edits instead of toggling. */
const leaves = rows.flatMap((r, i) => (r.kind === 'record' && !r.hasChildren ? [i] : []));
const idAt = (row) => rows[row].id;
const original = (id) => JSON.parse(JSON.stringify(items[id]));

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

async function open() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/grid-editing.html`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const focusOn = async (tab, row, col) => {
  await tab.evaluate(([row, d]) => window.grid.focusCell(row, d), [row, ORDER.indexOf(col)]);
  await frames(tab);
};
const record = (tab, id) => tab.evaluate((id) => JSON.parse(JSON.stringify(window.store.get(id))), id);
const version = (tab) => tab.evaluate(() => window.store.version);
/** The live text without the zero-width space a repeat carries (`announce`; see `live-region.test.mjs`). */
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-grid-live').textContent.replaceAll('\u200B', ''));
const selection = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.grid.getSelection())));

/** The open editor, or null: its control, where its cell is, and its validation state. */
const editor = (tab) =>
  tab.evaluate(() => {
    const wrap = document.querySelector('.fs-grid-editor');
    if (!wrap) return null;
    const el = wrap.querySelector('input,select,textarea');
    const cell = wrap.closest('[role=gridcell]');
    const msg = wrap.querySelector('.fs-grid-edit-msg');
    const described = (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent).filter(Boolean).join(' ');
    return {
      tag: el.tagName.toLowerCase(),
      type: el.type,
      label: el.getAttribute('aria-label'),
      value: el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.selectedOptions[0]?.textContent : el.value,
      focused: document.activeElement === el,
      invalid: el.getAttribute('aria-invalid'),
      busy: el.getAttribute('aria-busy'),
      message: msg.hidden ? null : msg.textContent,
      description: described || null,
      row: Number(cell.parentElement.getAttribute('aria-rowindex')),
      col: Number(cell.getAttribute('aria-colindex')),
      height: wrap.getBoundingClientRect().height,
    };
  });
/** Display row and column id of the focused grid cell, or null when focus is elsewhere. */
const active = (tab) =>
  tab.evaluate((order) => {
    const a = document.activeElement;
    if (a.getAttribute('role') !== 'gridcell') return null;
    return { row: Number(a.parentElement.getAttribute('aria-rowindex')), col: order[Number(a.getAttribute('aria-colindex')) - 1] };
  }, ORDER);
const index = (row) => row + 1 + HEAD;

/** Scrolls display row `row` into view and returns the viewport center of its cell in column `col`. */
async function point(tab, row, col) {
  await tab.evaluate(([row, d]) => {
    const g = document.querySelector('.fs-grid');
    const y = row * 32;
    if (y < g.scrollTop || y + 32 > g.scrollTop + g.clientHeight - 64) g.scrollTop = Math.max(0, y - 160);
    const shown = window.grid.getColumnState().columns.filter((c) => !c.hidden);
    const c = shown[d];
    if (c.pin) return;
    const pinned = shown.filter((x) => x.pin === 'start').reduce((w, x) => w + x.width, 0);
    const x = shown.slice(0, d).filter((x) => !x.pin).reduce((w, x) => w + x.width, 0);
    if (x < g.scrollLeft || x + c.width > g.scrollLeft + g.clientWidth - pinned) g.scrollLeft = Math.max(0, x - 200);
  }, [row, ORDER.indexOf(col)]);
  await frames(tab);
  return tab.evaluate(([i, d]) => {
    const r = document.querySelector(`.fs-grid-body [aria-rowindex="${i}"] [aria-colindex="${d + 1}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, [index(row), ORDER.indexOf(col)]);
}

test('text: a printable key replaces the value, Enter commits one transaction and moves down, Escape discards, undo and redo keys restore', { skip }, async () => {
  const tab = await open();
  const [r0, r1] = leaves;
  const id = idAt(r0);
  await focusOn(tab, r0, 'name');
  const v0 = await version(tab);
  await tab.keyboard.type('Zed');
  let e = await editor(tab);
  assert.deepEqual([e.tag, e.type, e.label, e.value, e.focused, e.row, e.col], ['input', 'text', 'Name', 'Zed', true, index(r0), ORDER.indexOf('name') + 1], 'Z opened the editor with Z, e and d went into it');
  await tab.keyboard.press('Enter');
  assert.equal(await editor(tab), null);
  assert.equal((await record(tab, id)).name, 'Zed');
  assert.equal(await version(tab), v0 + 1, 'one transaction');
  assert.deepEqual(await active(tab), { row: index(r0 + 1), col: 'name' }, 'focus moved down');

  const shown = async () => {
    await frames(tab);
    return tab.evaluate(([i, d]) => document.querySelector(`.fs-grid-body [aria-rowindex="${i}"] [aria-colindex="${d}"]`).textContent, [index(r0), ORDER.indexOf('name') + 1]);
  };
  await tab.keyboard.press('ControlOrMeta+z');
  assert.equal((await record(tab, id)).name, original(id).name, 'Ctrl/Cmd+Z undid the edit in one step');
  assert.equal(await shown(), original(id).name, 'the cell shows the old value');
  assert.deepEqual(await active(tab), { row: index(r0 + 1), col: 'name' }, 'focus stays where it was');
  await tab.keyboard.press('ControlOrMeta+Shift+z');
  assert.equal((await record(tab, id)).name, 'Zed', 'Ctrl/Cmd+Shift+Z redid it');
  assert.equal(await shown(), 'Zed');
  await tab.keyboard.press('ControlOrMeta+z');
  await tab.keyboard.press('ControlOrMeta+y');
  assert.equal((await record(tab, id)).name, 'Zed', 'Ctrl/Cmd+Y redid it');
  assert.equal(await live(tab), 'Redone');

  await focusOn(tab, r1, 'name');
  const v1 = await version(tab);
  await tab.keyboard.press('F2');
  e = await editor(tab);
  assert.equal(e.value, original(idAt(r1)).name, 'F2 keeps the value');
  assert.deepEqual(await tab.evaluate(() => [document.activeElement.selectionStart, document.activeElement.value.length]).then(([a, b]) => a === b), true, 'caret at the end');
  await tab.keyboard.type(' more');
  await tab.keyboard.press('ControlOrMeta+z');
  assert.equal((await editor(tab)).value, original(idAt(r1)).name, 'inside the editor Ctrl/Cmd+Z is the text field undo');
  assert.equal((await record(tab, id)).name, 'Zed', 'and leaves the store alone');
  assert.equal(await version(tab), v1);
  await tab.keyboard.type(' more');
  await tab.keyboard.press('Escape');
  assert.equal(await editor(tab), null);
  assert.equal(await version(tab), v1, 'Escape wrote nothing');
  assert.equal((await record(tab, idAt(r1))).name, original(idAt(r1)).name);
  assert.deepEqual(await active(tab), { row: index(r1), col: 'name' }, 'focus back on the cell');

  await tab.keyboard.press('Backspace');
  assert.equal((await editor(tab)).value, '', 'Backspace starts from empty');
  await tab.keyboard.press('Enter');
  assert.equal((await editor(tab)).message, 'Name is required', 'the validator keeps the editor open');
  await tab.keyboard.type('Ok');
  await tab.keyboard.press('Shift+Enter');
  assert.equal((await record(tab, idAt(r1))).name, 'Ok');
  assert.deepEqual(await active(tab), { row: index(r1 - 1), col: 'name' }, 'Shift+Enter moves up');
  await tab.done();
});

/** Text of the tree-column cell of display row `row`, and what it should be: its toggle mark and its record's stored name. */
const treeCell = async (tab, row) =>
  (await installIconText(tab), tab).evaluate(([i, d]) => {
    const r = window.grid.getRows().rows[i - 1 - 2];
    const c = document.querySelector(`.fs-grid-body [aria-rowindex="${i}"] [aria-colindex="${d + 1}"]`);
    return { got: window.iconText(c), want: (r.hasChildren ? (r.expanded ? '▾' : '▸') : '') + window.store.get(r.id).name };
  }, [index(row), ORDER.indexOf('name')]);

test('with cell selection on, an Enter commit in the tree column shows the stored value and leaves the next row as it was', { skip }, async () => {
  const tab = await open();
  const r0 = leaves[0];
  await focusOn(tab, r0, 'name');
  const next = await treeCell(tab, r0 + 1);
  assert.equal(next.got, next.want);
  await tab.keyboard.type('Edited');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal((await record(tab, idAt(r0))).name, 'Edited');
  const edited = await treeCell(tab, r0);
  assert.equal(edited.got, edited.want, 'the edited cell shows the stored name');
  assert.deepEqual(await treeCell(tab, r0 + 1), next, 'the next row is unchanged');
  await tab.done();
});

test('Tab and Shift+Tab commit and move across; double-click opens; clicking another cell or a header commits', { skip }, async () => {
  const tab = await open();
  const r = leaves[2];
  const id = idAt(r);
  await focusOn(tab, r, 'm3');
  await tab.keyboard.type('11');
  await tab.keyboard.press('Tab');
  assert.deepEqual(await active(tab), { row: index(r), col: 'm4' });
  await tab.keyboard.type('12');
  await tab.keyboard.press('Shift+Tab');
  assert.deepEqual(await active(tab), { row: index(r), col: 'm3' });
  assert.deepEqual((await record(tab, id)).metrics.slice(2, 4), [11, 12]);

  const p = await point(tab, r, 'm5');
  await tab.mouse.dblclick(p.x, p.y);
  let e = await editor(tab);
  assert.deepEqual([e.value, e.focused, e.col], [String(items[id].metrics[4]), true, ORDER.indexOf('m5') + 1], 'double-click opened the editor with the value');
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('5');
  const q = await point(tab, r + 1, 'm6');
  await tab.mouse.click(q.x, q.y);
  assert.equal(await editor(tab), null);
  assert.equal((await record(tab, id)).metrics[4], 5, 'clicking another cell committed');
  assert.deepEqual(await active(tab), { row: index(r + 1), col: 'm6' }, 'and focused the clicked cell');

  await focusOn(tab, r, 'm5');
  await tab.keyboard.type('6');
  await tab.getByRole('columnheader', { name: 'Week 3' }).click();
  assert.equal(await editor(tab), null);
  assert.equal((await record(tab, id)).metrics[4], 6, 'clicking a header committed');
  await tab.done();
});

test('number: locale-free parse, parse and range errors keep the editor open with aria-invalid and a described message', { skip }, async () => {
  const tab = await open();
  const r = leaves[3];
  const id = idAt(r);
  await focusOn(tab, r, 'm1');
  const v0 = await version(tab);
  await tab.keyboard.type('1,5');
  await tab.keyboard.press('Enter');
  let e = await editor(tab);
  assert.deepEqual([e.invalid, e.message, e.description, e.focused], ['true', '"1,5" is not a number', '"1,5" is not a number', true]);
  assert.equal(await live(tab), '"1,5" is not a number', 'announced');
  assert.equal(await version(tab), v0, 'nothing written');
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('2000');
  e = await editor(tab);
  assert.deepEqual([e.invalid, e.message], [null, null], 'typing clears the error until the next commit');
  await tab.keyboard.press('Enter');
  assert.equal((await editor(tab)).message, 'Estimate h must be from 0 to 1000');
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('1.5');
  await tab.keyboard.press('Enter');
  assert.equal(await editor(tab), null);
  assert.equal((await record(tab, id)).metrics[0], 1.5);
  assert.equal(await version(tab), v0 + 1);
  await tab.done();
});

test('async validation: a pending state, a rejection keeps the editor, typing abandons the check, a pass commits after it settles', { skip }, async () => {
  const tab = await open();
  const r = leaves[4];
  const id = idAt(r);
  await focusOn(tab, r, 'm2');
  const v0 = await version(tab);
  await tab.keyboard.type('600');
  await tab.keyboard.press('Enter');
  let e = await editor(tab);
  assert.deepEqual([e.busy, e.message, e.description], ['true', 'Checking…', 'Checking…'], 'pending');
  await tab.waitForFunction(() => document.querySelector('.fs-grid-editor > [aria-invalid=true]'));
  e = await editor(tab);
  assert.deepEqual([e.busy, e.message, e.focused], [null, 'Spent h must be 500 or less', true]);
  assert.equal(await version(tab), v0);

  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('450');
  await tab.keyboard.press('Enter');
  assert.equal((await editor(tab)).busy, 'true');
  await tab.keyboard.type('0');
  await tab.waitForTimeout(CHECK_MS * 2);
  e = await editor(tab);
  assert.deepEqual([e.value, e.busy, e.message], ['4500', null, null], 'typing during the check abandoned it');
  assert.equal(await version(tab), v0, 'the abandoned check wrote nothing');

  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('400');
  await tab.keyboard.press('Enter');
  assert.equal((await record(tab, id)).metrics[1], items[id].metrics[1], 'not written while pending');
  await tab.waitForFunction(() => !document.querySelector('.fs-grid-editor'));
  assert.equal((await record(tab, id)).metrics[1], 400);
  assert.equal(await version(tab), v0 + 1);
  assert.deepEqual(await active(tab), { row: index(r + 1), col: 'm2' }, 'moved down once the check passed');
  await tab.done();
});

test('date, select, checkbox, and multiline editors by keyboard', { skip }, async () => {
  const tab = await open();
  const r = leaves[5];
  const id = idAt(r);

  await focusOn(tab, r, 'due');
  await tab.keyboard.press('F2');
  let e = await editor(tab);
  assert.deepEqual([e.tag, e.type, e.value], ['input', 'date', items[id].due]);
  await typeSections(tab, sections('03152026'), 'ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal((await record(tab, id)).due, '2026-03-15', 'typed month, day, year in the native date input');
  await focusOn(tab, r, 'due');
  await tab.keyboard.press('Delete');
  assert.equal((await editor(tab)).value, '', 'Delete starts from empty');
  await tab.keyboard.press('Enter');
  assert.equal((await record(tab, id)).due, '');

  await focusOn(tab, r, 'region');
  await tab.keyboard.press('w');
  e = await editor(tab);
  assert.deepEqual([e.tag, e.value], ['select', 'West'], 'a typed letter picks the first matching option');
  await tab.keyboard.press('Enter');
  assert.equal((await record(tab, id)).region, 'West');
  await focusOn(tab, r, 'region');
  await tab.keyboard.press('F2');
  await tab.keyboard.press('n');
  assert.equal((await editor(tab)).value, 'North', 'type-ahead inside the open select');
  await tab.keyboard.press('Tab');
  assert.equal((await record(tab, id)).region, 'North');

  await focusOn(tab, r, 'done');
  const before = items[id].done;
  const v0 = await version(tab);
  await tab.keyboard.press(' ');
  assert.equal(await editor(tab), null, 'Space toggles without an editor');
  assert.equal((await record(tab, id)).done, !before);
  assert.equal(await version(tab), v0 + 1);
  assert.deepEqual(await active(tab), { row: index(r), col: 'done' });
  await tab.keyboard.press('F2');
  e = await editor(tab);
  assert.deepEqual([e.type, e.value, e.focused], ['checkbox', !before, true]);
  await tab.keyboard.press(' ');
  assert.equal((await editor(tab)).value, before, 'Space in the editor toggles the draft');
  await tab.keyboard.press('Enter');
  assert.equal((await record(tab, id)).done, before);

  await focusOn(tab, r, 'notes');
  await tab.keyboard.type('one');
  await tab.keyboard.press('Shift+Enter');
  await tab.keyboard.type('two');
  e = await editor(tab);
  assert.deepEqual([e.tag, e.value], ['textarea', 'one\ntwo'], 'Shift+Enter inserts a line break');
  assert.ok(e.height > 64, `the multiline editor is taller than a row: ${e.height}`);
  await tab.keyboard.press('Enter');
  assert.equal((await record(tab, id)).notes, 'one\ntwo');
  assert.deepEqual(await active(tab), { row: index(r + 1), col: 'notes' });
  await tab.done();
});

test('the editor survives scrolling its cell out of view both ways and keeps focus and draft', { skip }, async () => {
  const tab = await open();
  const r = leaves[1];
  const id = idAt(r);
  await focusOn(tab, r, 'm1');
  await tab.keyboard.type('12');
  const p = await point(tab, r, 'm1');
  await tab.mouse.move(p.x, p.y);
  for (let i = 0; i < 10; i++) await tab.mouse.wheel(0, 400);
  for (let i = 0; i < 6; i++) await tab.mouse.wheel(400, 0);
  await frames(tab);
  const away = await tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    const box = document.querySelector('.fs-grid-editor').getBoundingClientRect();
    return { top: g.scrollTop, left: g.scrollLeft, below: box.bottom < g.getBoundingClientRect().top + 64 };
  });
  assert.ok(away.top >= 3000 && away.left > 0 && away.below, `scrolled away ${JSON.stringify(away)}`);
  let e = await editor(tab);
  assert.deepEqual([e.value, e.focused, e.row], ['12', true, index(r)], 'still mounted, focused, same cell');
  await tab.keyboard.type('3');
  for (let i = 0; i < 10; i++) await tab.mouse.wheel(0, -400);
  for (let i = 0; i < 6; i++) await tab.mouse.wheel(-400, 0);
  await frames(tab);
  e = await editor(tab);
  assert.deepEqual([e.value, e.focused], ['123', true]);
  await tab.keyboard.press('Enter');
  assert.equal((await record(tab, id)).metrics[0], 123);
  await tab.done();
});

test('a store write to the edited record: other fields are kept, the draft wins on commit, the change is announced; a removed record discards the edit', { skip }, async () => {
  const tab = await open();
  const r = leaves[6];
  const id = idAt(r);
  await focusOn(tab, r, 'm1');
  await tab.keyboard.type('77');
  await tab.evaluate((id) => window.store.transact((d) => d.update(id, (x) => ({ ...x, name: 'renamed elsewhere', metrics: x.metrics.with(0, 5) }))), id);
  await frames(tab);
  let e = await editor(tab);
  assert.deepEqual([e.value, e.focused], ['77', true], 'the editor stayed open with the draft');
  assert.equal(await live(tab), 'Estimate h changed elsewhere to 5; your edit replaces it when you commit');
  await tab.keyboard.press('Enter');
  const after = await record(tab, id);
  assert.deepEqual([after.metrics[0], after.name], [77, 'renamed elsewhere']);

  await focusOn(tab, r, 'm3');
  await tab.keyboard.type('9');
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), sort: [{ col: 'm3', dir: 'desc' }] }));
  await frames(tab);
  e = await editor(tab);
  const sorted = deriveRows(createStore({ getId: (x) => x.id, records: items.map((x) => (x.id === id ? { ...x, ...after } : x)) }), { ...query, sort: [{ value: (x) => x.metrics[2], dir: 'desc' }] }).rows;
  const moved = sorted.findIndex((x) => x.kind === 'record' && x.id === id);
  assert.deepEqual([e.value, e.focused, e.row], ['9', true, index(moved)], 'the editor followed its record through the sort');
  await tab.keyboard.press('Escape');

  await focusOn(tab, moved, 'name');
  await tab.keyboard.press('F2');
  await tab.evaluate((id) => window.store.transact((d) => d.remove(id)), id);
  await frames(tab);
  assert.equal(await editor(tab), null);
  assert.equal(await live(tab), 'Edit of Name discarded: the cell is no longer shown');
  await tab.done();
});

test('a cell that stops taking edits while its editor is open says that the draft is gone', { skip }, async () => {
  const tab = await open();
  const row = leaves[6];
  const id = idAt(row);
  await focusOn(tab, row, 'name');
  await tab.keyboard.type('draft');
  await tab.evaluate((id) => {
    window.store.editable = (x) => x !== id;
    window.store.transact((d) => d.update(id, (x) => ({ ...x, metrics: x.metrics.with(0, 5) })));
  }, id);
  await frames(tab);
  assert.equal(await editor(tab), null);
  assert.equal(await live(tab), 'Edit of Name discarded: the cell can no longer be changed');
  await tab.done();
});

async function click(tab, row, col, modifiers = []) {
  const p = await point(tab, row, col);
  for (const m of modifiers) await tab.keyboard.down(m);
  await tab.mouse.click(p.x, p.y);
  for (const m of modifiers) await tab.keyboard.up(m);
}

test('Ctrl/Cmd+D and +R fill from the selection, Ctrl/Cmd+A selects every cell, Ctrl/Cmd+click deselects one cell', { skip }, async () => {
  const tab = await open();
  const recs = rows.flatMap((r, i) => (r.kind === 'record' ? [i] : []));
  const [a, b, c] = [recs[1], recs[2], recs[4]];
  await click(tab, a, 'm3');
  await click(tab, c, 'm4', ['Shift']);
  const v0 = await version(tab);
  await tab.keyboard.press('ControlOrMeta+d');
  assert.equal(await version(tab), v0 + 1, 'one transaction');
  for (const row of recs.slice(1, 5)) assert.deepEqual((await record(tab, idAt(row))).metrics.slice(2, 4), items[idAt(a)].metrics.slice(2, 4), `row ${row} took the top row`);
  assert.equal(await live(tab), 'Filled 6 cells');
  await tab.keyboard.press('ControlOrMeta+z');

  await click(tab, b, 'm5');
  await tab.keyboard.press('ControlOrMeta+d');
  assert.equal((await record(tab, idAt(b))).metrics[4], items[idAt(a)].metrics[4], 'one cell takes the record above');
  await tab.keyboard.press('ControlOrMeta+r');
  assert.equal((await record(tab, idAt(b))).metrics[4], items[idAt(b)].metrics[3], 'one cell takes the column to the left');
  await click(tab, b, 'm1');
  await click(tab, b, 'm3', ['Shift']);
  await tab.keyboard.press('ControlOrMeta+r');
  // Spent h is checked asynchronously, so a fill over it writes once every answer is in.
  await tab.waitForTimeout(CHECK_MS * 2);
  const m = (await record(tab, idAt(b))).metrics;
  assert.deepEqual(m.slice(0, 3), [m[0], m[0], m[0]], 'the left column fills right');

  await tab.keyboard.press('ControlOrMeta+a');
  const all = (await selection(tab)).ranges;
  assert.deepEqual(all, [{ rows: rows.flatMap((r) => (r.kind === 'record' ? [r.id] : [])), cols: editColumns.map((x) => x.id) }]);

  await click(tab, a, 'm3');
  await click(tab, b, 'm4', ['Shift']);
  await click(tab, a, 'm4', [process.platform === 'darwin' ? 'Meta' : 'Control']);
  const left = (await selection(tab)).ranges;
  const cells = new Set(left.flatMap((g) => g.rows.flatMap((row) => g.cols.map((col) => `${row}/${col}`))));
  assert.deepEqual([...cells].sort(), [`${idAt(a)}/m3`, `${idAt(b)}/m3`, `${idAt(b)}/m4`].sort(), 'only the clicked cell left the selection');
  const drawn = await tab.evaluate(([i, d]) => document.querySelector(`.fs-grid-body [aria-rowindex="${i}"] [aria-colindex="${d}"]`).getAttribute('aria-selected'), [index(a), ORDER.indexOf('m4') + 1]);
  assert.equal(drawn, 'false', 'the deselected cell is drawn unselected');
  await tab.done();
});

test('axe finds no serious or critical violation with an editor open, with an error, and with a select editor', { skip }, async () => {
  const tab = await open();
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const axe = () => tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  await focusOn(tab, leaves[0], 'm1');
  await tab.keyboard.type('abc');
  assert.deepEqual(await axe(), [], 'editing');
  await tab.keyboard.press('Enter');
  assert.equal((await editor(tab)).invalid, 'true');
  assert.deepEqual(await axe(), [], 'with an error');
  await tab.keyboard.press('Escape');
  await focusOn(tab, leaves[0], 'region');
  await tab.keyboard.press('F2');
  assert.deepEqual(await axe(), [], 'select');
  await tab.keyboard.press('Escape');
  await focusOn(tab, leaves[0], 'notes');
  await tab.keyboard.press('F2');
  assert.deepEqual(await axe(), [], 'multiline');
  await tab.done();
});

// Safari fires keydown Enter after compositionend with isComposing false and keyCode 229
// (https://developer.mozilla.org/en-US/docs/Web/API/Element/keydown_event#keydown_events_with_ime).
test('an Enter keydown with keyCode 229 belongs to the input method and does not commit', { skip }, async () => {
  const tab = await open();
  const r = leaves[6];
  const id = idAt(r);
  await focusOn(tab, r, 'name');
  const v0 = await version(tab);
  await tab.keyboard.press('F2');
  await tab.keyboard.type('かな');
  const ev = await tab.evaluate(() => {
    const el = document.activeElement;
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'かな' }));
    const e = new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, cancelable: true });
    el.dispatchEvent(e);
    return { keyCode: e.keyCode, isComposing: e.isComposing, prevented: e.defaultPrevented };
  });
  assert.deepEqual(ev, { keyCode: 229, isComposing: false, prevented: false }, 'the Safari-shaped keydown reached the editor');
  const e = await editor(tab);
  assert.deepEqual([e?.value, e?.focused], [`${original(id).name}かな`, true], 'still editing');
  assert.equal(await version(tab), v0, 'nothing written');
  await tab.keyboard.press('Enter');
  assert.equal((await record(tab, id)).name, `${original(id).name}かな`, 'the next Enter commits');
  await tab.done();
});

test('date: an incomplete native date is a validation error, not an empty value', { skip }, async () => {
  const tab = await open();
  const r = leaves[7];
  const id = idAt(r);
  await focusOn(tab, r, 'due');
  const v0 = await version(tab);
  await tab.keyboard.press('F2');
  await tab.keyboard.press('Backspace');
  assert.equal(await tab.evaluate(() => document.activeElement.validity.badInput), true, 'clearing the month leaves a partial date');
  await tab.keyboard.press('Enter');
  let e = await editor(tab);
  assert.equal(e?.message, 'Enter a complete value', 'the editor stays open with messages.incomplete');
  assert.deepEqual([e.invalid, e.description, e.focused], ['true', e.message, true]);
  assert.equal(await live(tab), e.message, 'announced');
  assert.equal(await version(tab), v0, 'nothing written');
  assert.equal((await record(tab, id)).due, items[id].due);
  await tab.keyboard.type('04');
  await tab.keyboard.press('Enter');
  assert.equal(await editor(tab), null, 'a complete date commits');
  assert.equal((await record(tab, id)).due, `${items[id].due.slice(0, 4)}-04-${items[id].due.slice(8)}`);

  await focusOn(tab, r, 'due');
  await tab.keyboard.press('Delete');
  await typeSections(tab, ['03', '15'], 'ArrowRight');
  await tab.keyboard.press('Enter');
  e = await editor(tab);
  assert.equal(e?.invalid, 'true', 'month and day without a year');
  assert.equal(await version(tab), v0 + 1);
  await tab.done();
});
