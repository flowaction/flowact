// Notes on the Grid's cells: the mark, the note under the pointer, writing and deleting from the keyboard with one undo
// step each, a cell that may not change, where the notes go when the rows move, the mark right to left, and what a
// screen reader gets.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { cell, frames, open, said, skip, WRAPPERS } from './grid-rows.mjs';

const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCodePoint(32 + i), 560])) })];
const note = (tab) => tab.locator('.fs-grid-note-box');
const field = (tab) => tab.locator('.fs-grid-note-box textarea');
const mark = (tab, text) => cell(tab, text).locator('.fs-grid-note');
const kept = (tab, id, col) => tab.evaluate(([id, col]) => window.store.get(id).notes[col] ?? null, [id, col]);
const focusedCell = (tab) => tab.evaluate(() => document.activeElement.closest('[role=gridcell]')?.textContent ?? document.activeElement.tagName);
/** The ids of the rows on the page whose cell in the column at `at` has a mark. */
const marked = (tab, at) =>
  tab.evaluate(
    (at) =>
      [...document.querySelectorAll('.fs-grid-body [role=row]')]
        .filter((r) => r.querySelector(`[aria-colindex="${at}"] .fs-grid-note`))
        .map((r) => r.querySelector('[aria-colindex="1"]').textContent)
        .sort((a, b) => a.slice(1) - b.slice(1)),
    at,
  );

test('a note opens under a resting pointer, stays while the pointer is on it, and goes after', { skip }, async () => {
  const tab = await open('notes');
  await cell(tab, 'Order 1').click();
  await cell(tab, 'Order 2').hover();
  await cell(tab, 'Order 1').hover();
  await tab.waitForTimeout(100);
  assert.equal(await note(tab).count() && (await note(tab).isVisible()), 0, 'not at once');
  await note(tab).waitFor();
  assert.match(await note(tab).innerText(), /Ana\s+Mar 2, 2026(?:,| at) 9:30\sAM\s+Ask about\nthe delivery/);
  assert.equal(await focusedCell(tab), 'Order 1', 'the focus stays in the grid');
  assert.match(await said(tab), /Ask about/);
  await note(tab).hover();
  await tab.waitForTimeout(700);
  assert.ok(await note(tab).isVisible());
  await cell(tab, 'Order 12').hover();
  await note(tab).waitFor({ state: 'hidden' });
  assert.equal(await focusedCell(tab), 'Order 1');

  // Edit from the note a pointer opened.
  await cell(tab, 'Order 1').hover();
  await note(tab).getByRole('button', { name: 'Edit' }).click();
  await field(tab).fill('From the pointer');
  await note(tab).getByRole('button', { name: 'Save' }).click();
  assert.deepEqual(await kept(tab, 'n1', 'name'), { text: 'From the pointer', author: 'Me' });
  assert.equal(await focusedCell(tab), 'Order 1');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('Shift+F2 writes a note, Escape keeps the old one, and each change is one undo step', { skip }, async () => {
  const tab = await open('notes');
  await cell(tab, 'Order 2').click();
  await tab.keyboard.press('Shift+F2');
  await field(tab).waitFor();
  assert.ok(await field(tab).evaluate((e) => e === document.activeElement));
  await tab.keyboard.type('First');
  await tab.keyboard.press('Enter');
  await tab.keyboard.type('Second');
  await tab.keyboard.press('ControlOrMeta+Enter');
  assert.deepEqual(await kept(tab, 'n2', 'name'), { text: 'First\nSecond', author: 'Me' });
  assert.equal(await focusedCell(tab), 'Order 2');
  assert.equal(await mark(tab, 'Order 2').count(), 1);

  await tab.keyboard.press('Shift+F2');
  await tab.keyboard.type('dropped');
  await tab.keyboard.press('Escape');
  assert.equal((await kept(tab, 'n2', 'name')).text, 'First\nSecond');
  assert.equal(await focusedCell(tab), 'Order 2');

  await tab.keyboard.press('Shift+F2');
  await note(tab).getByRole('button', { name: 'Delete' }).click();
  assert.equal(await kept(tab, 'n2', 'name'), null);
  assert.equal(await mark(tab, 'Order 2').count(), 0);
  await tab.evaluate(() => window.store.undo());
  assert.equal((await kept(tab, 'n2', 'name')).text, 'First\nSecond');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.equal(await kept(tab, 'n2', 'name'), null);
  assert.equal(await mark(tab, 'Order 2').count(), 0);

  // A click elsewhere keeps what was written.
  await tab.keyboard.press('Shift+F2');
  await tab.keyboard.type('Kept');
  await cell(tab, 'Order 12').click();
  await frames(tab);
  assert.equal((await kept(tab, 'n2', 'name')).text, 'Kept');
  assert.equal(await focusedCell(tab), 'Order 12');
  // F2 alone is still the cell's editor.
  await tab.keyboard.press('F2');
  assert.equal(await tab.locator('.fs-grid-editor').count(), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a note that may not change is read, and a refused one comes back with its text', { skip }, async () => {
  const tab = await open('notes');
  const reads = async (at, text) => {
    await cell(tab, at).click();
    await tab.keyboard.press('Shift+F2');
    await note(tab).waitFor();
    assert.equal(await note(tab).innerText(), text);
    assert.equal(await note(tab).locator('button, textarea').count(), 0);
    await tab.keyboard.press('Escape');
    assert.equal(await focusedCell(tab), at);
  };
  await reads('Order 3', 'Closed order');
  // The total of n0, a column whose `editable` says no.
  await tab.evaluate(() => window.grid.openNote('n0', 'total'));
  assert.equal(await note(tab).innerText(), 'Checked');
  assert.equal(await note(tab).locator('button').count(), 0);
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => window.grid.openNote('n3', 'qty')), false, 'no note to read and none may be written');
  assert.equal(await tab.evaluate(() => window.grid.openNote('n280', 'qty')), true, 'a row out of view comes into it');
  await tab.keyboard.press('Escape');
  await tab.close();

  const locked = await open('notes', 'readonly');
  await cell(locked, 'Order 1').click();
  await locked.keyboard.press('Shift+F2');
  await note(locked).waitFor();
  assert.equal(await note(locked).locator('button, textarea').count(), 0);
  await locked.close();

  const refused = await open('notes', 'refuse');
  await cell(refused, 'Order 2').click();
  await refused.keyboard.press('Shift+F2');
  await refused.keyboard.type('Long text');
  await refused.keyboard.press('ControlOrMeta+Enter');
  await note(refused).locator('.fs-grid-edit-msg').waitFor();
  assert.match(await note(refused).innerText(), /Not today/);
  assert.equal(await field(refused).inputValue(), 'Long text');
  await refused.evaluate(() => void (window.allowed = true));
  await refused.keyboard.press('ControlOrMeta+Enter');
  assert.equal((await kept(refused, 'n2', 'name')).text, 'Long text');
  await refused.close();
});

test('the marks follow the records through sort, filter, groups, moved columns, scroll and merged cells', { skip }, async () => {
  const tab = await open('notes');
  assert.deepEqual(await marked(tab, 2), ['n1', 'n3']);
  await tab.evaluate(() => window.grid.setQuery({ sort: [{ value: (r) => r.qty, dir: 'desc' }] }));
  await frames(tab);
  assert.deepEqual(await marked(tab, 2), []);
  assert.ok((await marked(tab, 3)).every((id) => id.slice(1) % 5 === 0));
  await tab.evaluate(() => window.grid.setQuery({ filter: (r) => r.qty < 4 }));
  await frames(tab);
  assert.deepEqual(await marked(tab, 2), ['n1', 'n3']);
  await tab.evaluate(() => window.grid.setQuery({}));
  for (const top of [3000, 6000, 1500, 0]) {
    await tab.locator('.fs-grid').evaluate((g, top) => void (g.scrollTop = top), top);
    await frames(tab);
    const [all, on] = [await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [aria-colindex="1"]')].map((c) => c.textContent)), await marked(tab, 3)];
    assert.deepEqual(on, all.filter((id) => id.slice(1) % 5 === 0).sort((a, b) => a.slice(1) - b.slice(1)), `at ${top}px`);
  }
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), columns: window.grid.getColumnState().columns.toReversed() }));
  await frames(tab);
  assert.equal(await cell(tab, 'Order 1').getAttribute('aria-colindex'), '5');
  assert.equal(await mark(tab, 'Order 1').count(), 1);
  assert.equal(await mark(tab, 'Order 2').count(), 0);
  await tab.close();

  const merged = await open('notes', 'merge');
  const seen = (id) => merged.evaluate((id) => {
    const row = [...document.querySelectorAll('.fs-grid-body [role=row]')].find((r) => r.querySelector('[aria-colindex="1"]').textContent === id);
    const m = row.querySelector('[aria-colindex="3"] .fs-grid-note');
    return m && getComputedStyle(m).opacity;
  }, id);
  assert.equal(await seen('n0'), '1');
  await merged.evaluate(() => window.grid.openNote('n2', 'region'));
  await merged.keyboard.type('In a run');
  await merged.keyboard.press('ControlOrMeta+Enter');
  await frames(merged);
  assert.equal(await seen('n2'), '1', 'a cell under a merged one shows its own mark');
  await merged.close();

  const grouped = await open('notes', 'group');
  assert.deepEqual(await marked(grouped, 2), ['n1', 'n3']);
  await grouped.close();
});

test('the mark is at the end of the cell, on the left side right to left', { skip }, async () => {
  for (const rtl of [false, true]) {
    const tab = await open('notes', rtl ? 'rtl' : '');
    const [c, m] = [await cell(tab, 'Order 1').boundingBox(), await mark(tab, 'Order 1').boundingBox()];
    assert.ok(Math.abs(rtl ? m.x - c.x : c.x + c.width - m.x - m.width) <= 1, JSON.stringify([rtl, c, m]));
    assert.ok(Math.abs(m.y - c.y) <= 1);
    await mark(tab, 'Order 1').click();
    const b = await note(tab).boundingBox();
    assert.ok(b.x >= 0 && b.x + b.width <= 1000 && b.y >= c.y + c.height - 1);
    await tab.close();
  }
  // Under a cell at the foot of the page there is no room: the note goes above it.
  const tab = await open('notes');
  const low = await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row]')].map((r) => [r.querySelector('[aria-colindex="1"]').textContent, r.getBoundingClientRect().bottom]).filter(([, b]) => b <= innerHeight).sort((a, b) => b[1] - a[1])[0][0]);
  await tab.evaluate((id) => window.grid.openNote(id, 'qty'), low);
  const b = await note(tab).boundingBox();
  assert.ok(b.y >= 0 && b.y + b.height <= 600, JSON.stringify(b));
  await tab.close();
});

test('a screen reader hears of the note in the cell, and the open note is a named dialog', { skip }, async () => {
  const tab = await open('notes');
  assert.equal(await tab.getByRole('gridcell', { name: 'Order 1 Open note', exact: true }).count(), 1);
  assert.equal(await tab.getByRole('gridcell', { name: 'Order 2', exact: true }).count(), 1);
  // A click is also what a tap and a screen reader's press end in.
  await mark(tab, 'Order 1').click();
  const dialog = tab.getByRole('dialog', { name: 'Note on Name' });
  await dialog.waitFor();
  assert.ok(await dialog.evaluate((d) => d === document.activeElement));
  assert.equal(await tab.locator('.fs-grid-editor').count(), 0);
  assert.match(await said(tab), /Ask about/);
  await tab.keyboard.press('Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Edit');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.getByRole('textbox', { name: 'Note on Name' }).inputValue(), 'Ask about\nthe delivery');
  await tab.keyboard.press('Escape');
  assert.equal(await focusedCell(tab), 'Order 1');
  await tab.close();
});

test('the sheet and the picture have the notes, right to left too', { skip }, async () => {
  for (const q of ['', 'rtl']) {
    const tab = await open('notes', q);
    const [xlsx, csv, paths] = await tab.evaluate((font) => {
      const cells = (s) => s.rows.flatMap((r) => r.cells ?? r);
      const flat = (items) => items.flatMap((i) => [i, ...(i.items ? flat(i.items) : [])]);
      const count = (f) => cells(window.gridSheet(window.grid, { format: f })).filter((c) => c?.note).map((c) => c.note);
      return [count('xlsx'), count('csv'), flat(window.gridScene(window.grid, { fonts: [window.readFont(new Uint8Array(font))] }).items).filter((i) => i.kind === 'path').map((p) => p.d)];
    }, FONT);
    assert.equal(xlsx.length, 63);
    assert.deepEqual(xlsx[2], { text: 'Ask about\nthe delivery', author: 'Ana' });
    assert.equal(csv.length, 0);
    assert.equal(paths.length, 63);
    const [, inner, outer] = /^M (\S+) \S+ L (\S+)/.exec(paths[0]).map(Number);
    assert.equal(outer - inner, q ? -8 : 8);
    await tab.close();
  }
});

for (const wrapper of WRAPPERS)
  test(`${wrapper}: takes the notes`, { skip }, async () => {
    const tab = await open('notes', '', wrapper);
    await cell(tab, 'Order 2').click();
    await tab.keyboard.press('Shift+F2');
    await tab.keyboard.type('Hello');
    await tab.keyboard.press('ControlOrMeta+Enter');
    assert.equal((await kept(tab, 'n2', 'name')).text, 'Hello');
    assert.equal(await mark(tab, 'Order 2').count(), 1);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
