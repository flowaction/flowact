// Paste and fill on test/grid-paste-validate-fixture, a Grid whose Qty column takes 0 or more, whose Status column is
// a closed list of ids shown by name, and whose Limit column is checked asynchronously. Every value a gesture writes
// goes through the column's `validate`, so no paste, fill handle, keyboard fill, Ctrl/Cmd+D or Ctrl/Cmd+R can store a
// value the cell editor would refuse; a refused cell keeps its value and comes back in `onPaste`'s errors and in the
// live region. Real keyboard and clipboard input. Builds the fixture into a temp dir. Needs a browser.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const ORDER = ['name', 'qty', 'status', 'limit', 'due', 'price'];
const HEAD = 2;
const ROWS = ['a', 'b', 'c', 'd', 'e', 'f'];
const QTY = [-5, 10, 5, 1000, 2000, 3000];

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('grid-paste-validate-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', permissions: ['clipboard-read', 'clipboard-write'] });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base + query);
  await tab.waitForFunction(() => window.grid && window.panel);
  tab.errors = errors;
  tab.done = async () => {
    assert.deepEqual(tab.errors, [], 'no page errors');
    await context.close();
  };
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => ({ ...window.store.get(id) })));
const version = (tab) => tab.evaluate(() => window.store.version);
const live = (tab) => tab.textContent('.fs-grid-live');
const lastPaste = (tab) => tab.evaluate(() => window.pasteLog.at(-1));
const cellText = (tab, row, col) =>
  tab.evaluate(([i, d]) => document.querySelector(`.fs-grid-body [aria-rowindex="${i}"] [aria-colindex="${d}"]`)?.textContent, [row + 1 + HEAD, ORDER.indexOf(col) + 1]);
/** Focuses the cell of display row `row` in column `col`, as the only cell a gesture acts on. */
async function focusOn(tab, row, col) {
  await tab.evaluate(([row, d]) => {
    window.grid.setSelection({ ids: [], anchor: null, ranges: [] });
    window.grid.focusCell(row, d);
  }, [row, ORDER.indexOf(col)]);
  await frames(tab);
}
/** Puts `text` on the clipboard and pastes it at `row`, `col`. */
async function paste(tab, row, col, text) {
  await focusOn(tab, row, col);
  await tab.evaluate((t) => navigator.clipboard.writeText(t), text);
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
}
const value = (list, id, field) => list.find((r) => r.id === id)[field];

test('paste puts every cell through the column validate: a refused cell keeps its value, is reported, and the write is one step', { skip }, async () => {
  const tab = await open();
  const before = await version(tab);
  await paste(tab, 1, 'qty', '-5\n7');
  const after = await records(tab);
  assert.equal(value(after, 'b', 'qty'), QTY[1], 'the refused cell keeps its value');
  assert.equal(value(after, 'c', 'qty'), 7, 'the cell that passed is written');
  assert.equal(await version(tab), before + 1, 'one transaction, one undo step');
  assert.deepEqual(await lastPaste(tab), { written: 1, errors: [{ row: 'b', col: 'qty', text: '-5', message: 'Qty must be 0 or more' }] });
  assert.equal(await live(tab), 'Pasted 1 cell, 1 rejected: Qty must be 0 or more');
  assert.equal(await cellText(tab, 1, 'qty'), '10');

  // The same text in the cell editor, the comparison the paste now meets.
  await focusOn(tab, 1, 'qty');
  await tab.keyboard.type('-5');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.textContent('.fs-grid-edit-msg'), 'Qty must be 0 or more', 'the editor refuses it too and stays open');
  await tab.keyboard.press('Escape');
  await tab.done();
});

test('a column with options takes a label, then the value itself, and refuses anything else', { skip }, async () => {
  const tab = await open();
  await paste(tab, 0, 'status', 'In progress\ndone\nMars');
  const after = await records(tab);
  assert.deepEqual([value(after, 'a', 'status'), value(after, 'b', 'status'), value(after, 'c', 'status')], ['doing', 'done', 'todo'], 'the label, then the raw value; the unknown name is refused');
  assert.deepEqual(await lastPaste(tab).then((p) => [p.written, p.errors]), [2, [{ row: 'c', col: 'status', text: 'Mars', message: '"Mars" is not one of the choices' }]]);
  assert.equal(await cellText(tab, 0, 'status'), 'In progress');
  await tab.done();
});

test('the set filter list and the filter panel show the labels the editor shows', { skip }, async () => {
  const tab = await open();
  await focusOn(tab, 0, 'status');
  await tab.keyboard.press('F2');
  const editor = await tab.$$eval('.fs-grid-editor option', (os) => os.map((o) => o.textContent));
  assert.deepEqual(editor, ['To do', 'In progress', 'Done'], 'the select editor');
  await tab.keyboard.press('Escape');

  await tab.evaluate(() =>
    window.store.transact((d) => {
      d.update('a', (r) => ({ ...r, status: 'done' }));
      d.update('b', (r) => ({ ...r, status: 'doing' }));
    }),
  );
  await tab.getByLabel('Status filter: All').click();
  assert.deepEqual(await tab.$$eval('.fs-grid-pop [role=listitem] label', (ls) => ls.map((l) => l.textContent)), ['Done', 'In progress', 'To do'], 'the values the records hold, as names and in their order');
  await tab.keyboard.press('Escape');

  const panel = tab.locator('.fs-filter-panel');
  await panel.getByRole('button', { name: 'Add condition' }).click();
  await panel.getByLabel('Column').selectOption('status');
  assert.deepEqual(await tab.$$eval('.fs-filter-panel select[multiple] option', (os) => os.map((o) => [o.value, o.textContent])), [
    ['todo', 'To do'],
    ['doing', 'In progress'],
    ['done', 'Done'],
  ]);
  await tab.done();
});

test('a number and a date paste in the form the grid writes them, and a cell copied from the grid comes back', { skip }, async () => {
  const tab = await open();
  assert.equal(await cellText(tab, 3, 'qty'), '1,000', 'the column groups its numbers');
  await focusOn(tab, 3, 'qty');
  await tab.keyboard.press('ControlOrMeta+c');
  assert.equal(await tab.evaluate(() => navigator.clipboard.readText()), '1,000');
  await focusOn(tab, 4, 'qty');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  assert.equal(value(await records(tab), 'e', 'qty'), 1000, 'the copied cell is the same value again');

  await paste(tab, 4, 'qty', '1,234.50');
  assert.equal(value(await records(tab), 'e', 'qty'), 1234.5, "a spreadsheet's grouped number");
  await paste(tab, 0, 'due', '12/25/2026\n25/12/2026');
  const after = await records(tab);
  assert.deepEqual([value(after, 'a', 'due'), value(after, 'b', 'due')], ['2026-12-25', '2026-03-02'], 'the locale day reads; a day written another way is refused');
  assert.deepEqual(await lastPaste(tab).then((p) => [p.written, p.errors.map((e) => [e.col, e.text])]), [1, [['due', '25/12/2026']]]);
  assert.match(await live(tab), /^Pasted 1 cell, 1 rejected: "25\/12\/2026" is not a /);
  await tab.done();
});

test('Ctrl/Cmd+D and Ctrl/Cmd+R refuse what the validator refuses and write the rest in one step', { skip }, async () => {
  const tab = await open();
  const before = await version(tab);
  await focusOn(tab, 0, 'qty');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('ControlOrMeta+d');
  await frames(tab);
  assert.equal(value(await records(tab), 'b', 'qty'), QTY[1], 'the -5 of the row above is refused');
  assert.equal(await live(tab), 'Filled 0 cells, 1 rejected: Qty must be 0 or more');
  assert.equal(await version(tab), before, 'nothing written, no undo step');

  await focusOn(tab, 1, 'name');
  await tab.keyboard.press('Shift+ArrowRight');
  await tab.keyboard.press('ControlOrMeta+r');
  await frames(tab);
  assert.equal(value(await records(tab), 'b', 'qty'), QTY[1], 'the name to its left is no number');
  assert.equal(await live(tab), 'Filled 0 cells, 1 rejected: Qty must be 0 or more');

  await focusOn(tab, 2, 'qty');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('ControlOrMeta+d');
  await frames(tab);
  assert.equal(value(await records(tab), 'd', 'qty'), QTY[2], 'a value the validator takes fills as it always did');
  assert.equal(await live(tab), 'Filled 1 cell');
  assert.equal(await version(tab), before + 1);
  await tab.done();
});

test('the keyboard fill extends a series and refuses the values that fall below the limit', { skip }, async () => {
  const tab = await open();
  const before = await version(tab);
  await focusOn(tab, 1, 'qty');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Alt+Enter');
  for (let i = 0; i < 3; i++) await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const after = await records(tab);
  assert.deepEqual([value(after, 'd', 'qty'), value(after, 'e', 'qty'), value(after, 'f', 'qty')], [0, QTY[4], QTY[5]], '10, 5 goes on to 0 and then below zero, which is refused');
  assert.equal(await live(tab), 'Filled 1 cell, 2 rejected: Qty must be 0 or more');
  assert.equal(await version(tab), before + 1, 'one transaction');
  await tab.evaluate(() => window.store.undo());
  assert.equal(value(await records(tab), 'd', 'qty'), QTY[3], 'one undo takes the fill back');
  await tab.done();
});

test('an asynchronous validator holds the whole paste: one write, one undo step, after every answer', { skip }, async () => {
  const tab = await open('?check=400');
  const before = await version(tab);
  await paste(tab, 0, 'limit', '50\n500');
  assert.equal(await live(tab), 'Checking…', 'the wait is announced');
  assert.equal(await version(tab), before, 'nothing is written while the checks run');
  await tab.waitForFunction(() => window.pasteLog.length > 0);
  const after = await records(tab);
  assert.deepEqual([value(after, 'a', 'limit'), value(after, 'b', 'limit')], [50, 10]);
  assert.equal(await version(tab), before + 1, 'one transaction for the cells that passed');
  assert.deepEqual(await lastPaste(tab).then((p) => [p.written, p.errors.map((e) => [e.row, e.message])]), [1, [['b', 'Limit must be 100 or less']]]);
  assert.equal(await live(tab), 'Pasted 1 cell, 1 rejected: Limit must be 100 or less');
  await tab.done();
});

test('a newer gesture takes only the cells it writes: the older one still writes the rest and reports them', { skip }, async () => {
  const tab = await open('?check=400');
  await paste(tab, 0, 'limit', '60');
  await paste(tab, 1, 'limit', '70');
  await tab.waitForFunction(() => window.pasteLog.length > 1);
  let after = await records(tab);
  assert.deepEqual([value(after, 'a', 'limit'), value(after, 'b', 'limit')], [60, 70], 'both pastes write: neither cell is the other');
  assert.deepEqual(await tab.evaluate(() => window.pasteLog.map((p) => p.written)), [1, 1], 'each reports what it wrote');
  assert.equal(await live(tab), 'Pasted 1 cell');

  await paste(tab, 2, 'limit', '80');
  await paste(tab, 2, 'limit', '81');
  await tab.waitForFunction(() => window.pasteLog.length > 3);
  after = await records(tab);
  assert.equal(value(after, 'c', 'limit'), 81, 'on the same cell the newer paste wins');
  assert.deepEqual(await tab.evaluate(() => window.pasteLog.slice(2).map((p) => [p.written, p.errors.length])), [[0, 0], [1, 0]], 'the older one writes nothing there and reports no error for a cell it gave up');
  await tab.done();
});

test('a cell changed while it was checked keeps the change and is reported; another field of the record is not in the way', { skip }, async () => {
  const tab = await open('?check=400');
  await paste(tab, 2, 'limit', '80');
  await tab.evaluate(() => window.store.transact((d) => d.update('c', (r) => ({ ...r, name: 'edited' }))));
  await tab.waitForFunction(() => window.pasteLog.length > 0);
  let after = await records(tab);
  assert.deepEqual([value(after, 'c', 'limit'), value(after, 'c', 'name')], [80, 'edited'], 'the other field changed, so the checked cell still goes in');
  assert.deepEqual(await lastPaste(tab).then((p) => [p.written, p.errors]), [1, []]);

  await paste(tab, 4, 'limit', '90');
  await tab.evaluate(() => window.store.transact((d) => d.update('e', (r) => ({ ...r, limit: 5 }))));
  await tab.waitForFunction(() => window.pasteLog.length > 1);
  after = await records(tab);
  assert.equal(value(after, 'e', 'limit'), 5, 'the write made during the check stands');
  assert.deepEqual(await lastPaste(tab).then((p) => [p.written, p.errors.map((e) => [e.row, e.col, e.text, e.message])]), [
    0,
    [['e', 'limit', '90', 'Limit changed elsewhere to 5 while it was checked; it was left as it is']],
  ]);
  assert.equal(await live(tab), 'Pasted 0 cells, 1 rejected: Limit changed elsewhere to 5 while it was checked; it was left as it is');

  await paste(tab, 5, 'limit', '95');
  await tab.evaluate(() => window.store.transact((d) => d.remove('f')));
  await tab.waitForFunction(() => window.pasteLog.length > 2);
  assert.deepEqual(await records(tab).then((rs) => rs.map((r) => r.id)), ROWS.filter((id) => id !== 'f'), 'the removed record stays removed');
  assert.deepEqual(await lastPaste(tab).then((p) => [p.written, p.errors.map((e) => [e.row, e.message])]), [0, [['f', 'Limit changed elsewhere to empty while it was checked; it was left as it is']]]);
  await tab.done();
});

test('an empty cell of a block clears a column with options, as it clears every other type', { skip }, async () => {
  const tab = await open();
  await paste(tab, 0, 'status', '\nDone');
  let after = await records(tab);
  assert.deepEqual([value(after, 'a', 'status'), value(after, 'b', 'status')], [null, 'done'], 'the empty cell clears, it is not refused');
  assert.deepEqual(await lastPaste(tab).then((p) => [p.written, p.errors]), [2, []]);
  assert.equal(await cellText(tab, 0, 'status'), '');

  // The same block copied from the grid and pasted back two rows down.
  await focusOn(tab, 0, 'status');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('ControlOrMeta+c');
  assert.equal(await tab.evaluate(() => navigator.clipboard.readText()), '\nDone');
  await focusOn(tab, 2, 'status');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  after = await records(tab);
  assert.deepEqual([value(after, 'c', 'status'), value(after, 'd', 'status')], [null, 'done'], 'the copied block comes back as it was');
  await tab.done();
});

test('a locale that groups with a point reads a number as the column writes it, not a thousand times smaller', { skip }, async () => {
  const tab = await open('?locale=de-DE');
  assert.equal(await cellText(tab, 3, 'qty'), '1.000', 'the column writes a thousand with a point');
  await focusOn(tab, 3, 'qty');
  await tab.keyboard.press('ControlOrMeta+c');
  await focusOn(tab, 4, 'qty');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  assert.equal(value(await records(tab), 'e', 'qty'), 1000, 'the copied cell is the same value again');

  await paste(tab, 4, 'qty', '1.234');
  assert.equal(value(await records(tab), 'e', 'qty'), 1234, 'the column writes 1234 as this text, so this text is 1234');
  await paste(tab, 4, 'qty', '1,5');
  assert.equal(value(await records(tab), 'e', 'qty'), 1.5, 'the decimal comma of the locale');

  // A column with no `format` shows its numbers in the locale too, so it reads them by it.
  await paste(tab, 0, 'limit', '1,234');
  await tab.waitForFunction(() => window.pasteLog.length > 3);
  assert.equal(value(await records(tab), 'a', 'limit'), 1.234);
  await tab.done();
});

test('after an asynchronous check the gesture leaves a selection the user has moved on from alone', { skip }, async () => {
  const tab = await open('?check=400');
  await paste(tab, 0, 'limit', '50');
  await focusOn(tab, 4, 'name');
  await tab.waitForFunction(() => window.pasteLog.length > 0);
  assert.equal(value(await records(tab), 'a', 'limit'), 50, 'the paste still writes');
  assert.deepEqual(await tab.evaluate(() => window.grid.getSelection().ranges), [], 'it does not take the selection back from where the user put it');
  await tab.done();
});

test('an asynchronous check that answers with nothing passes, as a synchronous one does, and a destroyed grid writes nothing', { skip }, async () => {
  const tab = await open('?undef=1');
  await paste(tab, 0, 'limit', '50');
  await tab.waitForFunction(() => window.pasteLog.length > 0);
  assert.equal(value(await records(tab), 'a', 'limit'), 50, 'undefined is no error message');

  const tab2 = await open('?check=400');
  const before = await version(tab2);
  await paste(tab2, 0, 'limit', '50');
  await tab2.evaluate(() => window.grid.destroy());
  await tab2.waitForTimeout(600);
  assert.equal(await version(tab2), before, 'the check of a destroyed grid writes nothing');
  assert.equal(await tab2.evaluate(() => window.pasteLog.length), 0, 'and reports nothing');
  await tab.done();
  await tab2.done();
});

test('a commit, a paste or a fill of the value a cell already holds writes nothing and leaves no undo step', { skip }, async () => {
  const tab = await open();
  const start = await version(tab);
  for (const col of ['name', 'qty', 'status']) {
    await focusOn(tab, 1, col);
    await tab.keyboard.press('F2');
    await tab.keyboard.press('Enter');
    await frames(tab);
    assert.equal(await version(tab), start, `Enter on an unchanged ${col}`);
  }
  await focusOn(tab, 2, 'qty');
  await tab.keyboard.press('ControlOrMeta+c');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  assert.equal(await version(tab), start, 'a cell pasted onto itself');
  assert.equal(await tab.evaluate(() => window.store.canUndo), false);

  // One changed cell beside an unchanged one: one step, and the cell that kept its value is no error.
  await paste(tab, 1, 'qty', '10\n6');
  assert.equal(await version(tab), start + 1);
  assert.deepEqual([value(await records(tab), 'b', 'qty'), value(await records(tab), 'c', 'qty')], [10, 6]);
  assert.deepEqual((await lastPaste(tab)).errors, []);
  await tab.done();
});

test('a money cell copied in the grid comes back as the same value, and so does its text from elsewhere', { skip }, async () => {
  const tab = await open();
  await focusOn(tab, 1, 'price');
  await tab.keyboard.press('ControlOrMeta+c');
  await focusOn(tab, 3, 'price');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  assert.equal(value(await records(tab), 'd', 'price'), 2001.004, 'every digit, not only those on screen');
  await paste(tab, 4, 'price', '\u20ac3,005.00');
  assert.equal(value(await records(tab), 'e', 'price'), 3005);
  await paste(tab, 4, 'price', '$2,002.00');
  assert.equal(value(await records(tab), 'e', 'price'), 3005, 'another currency is refused');
  assert.equal((await lastPaste(tab)).errors.length, 1);
  await tab.done();
});

test('a number is typed the way the locale writes it, in a cell and in a filter', { skip }, async () => {
  const tab = await open('?locale=de-DE');
  const put = async (text) => {
    await focusOn(tab, 3, 'limit');
    await tab.keyboard.type(text);
    await tab.keyboard.press('Enter');
    await tab.waitForTimeout(150);
    return value(await records(tab), 'd', 'limit');
  };
  assert.equal(await put('12,5'), 12.5);
  assert.equal(await put('0.050'), 12.5, 'refused, not read as 0.05');
  await tab.keyboard.press('Escape');
  const low = tab.locator('#root').getByLabel('Qty minimum');
  await low.fill('2.000');
  assert.deepEqual(await tab.evaluate(() => window.grid.getColumnState().filters), { qty: { kind: 'number', min: 2000 } });
  await low.fill('2.00');
  assert.equal(await low.getAttribute('aria-invalid'), 'true');
  await tab.done();
});

test('Shift+Space and Space leave the number of a cell as it is', { skip }, async () => {
  const tab = await open();
  const before = await records(tab);
  for (const key of ['Shift+Space', 'Space']) {
    await focusOn(tab, 1, 'price');
    await tab.keyboard.press(key);
    await tab.click(`.fs-grid-body [aria-rowindex="${3 + HEAD}"] [aria-colindex="1"]`);
    await frames(tab);
    assert.deepEqual(await records(tab), before, key);
  }
  await tab.done();
});

test('typing over several selected cells edits the one the selection started from', { skip }, async () => {
  const tab = await open();
  const cell = (row, col) => `.fs-grid-body [aria-rowindex="${row + 1 + HEAD}"] [aria-colindex="${ORDER.indexOf(col) + 1}"]`;
  for (const [from, to, text] of [[1, 3, '77'], [4, 2, '88']]) {
    await tab.click(cell(from, 'qty'));
    await tab.click(cell(to, 'qty'), { modifiers: ['Shift'] });
    const before = await records(tab);
    await tab.keyboard.type(text);
    await tab.keyboard.press('Enter');
    await frames(tab);
    assert.deepEqual(await records(tab), before.map((r, i) => (i === from ? { ...r, qty: Number(text) } : r)));
  }
  await tab.done();
});
