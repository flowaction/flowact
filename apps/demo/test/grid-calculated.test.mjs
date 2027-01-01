// Calculated columns and pivot values in the page: the dialog by keys and by pointer, its suggestions, preview and
// errors, what is announced, the saved state, a server, the pivot panel, right to left, and every wrapper.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ids, open, said, skip, WRAPPERS, frames } from './grid-rows.mjs';

const head = (tab, name) => tab.getByRole('columnheader', { name, exact: true });
const dialog = (tab) => tab.getByRole('dialog');
const formula = (tab) => dialog(tab).getByRole('combobox', { name: 'Formula' });
const note = (tab) => dialog(tab).locator('.fs-formula-note');
const options = (tab) => dialog(tab).getByRole('listbox', { name: 'Columns and functions' }).getByRole('option').allTextContents();
const state = (tab) => tab.evaluate(() => window.grid.getColumnState());
/** Opens a header's menu by its button and picks an item. */
const choose = async (tab, column, item) => {
  await head(tab, column).hover();
  await head(tab, column).locator('.fs-grid-menu').click();
  await tab.getByRole('menuitem', { name: item, exact: true }).click();
};
const closed = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};

test('a column is made with keys alone: suggestions, preview, save, and the focus on its header', { skip }, async () => {
  const tab = await open('calc');
  await tab.getByRole('gridcell', { name: 'r0', exact: true }).click();
  await tab.keyboard.press('ArrowUp');
  for (let i = 0; i < 3; i++) await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Alt+ArrowDown');
  const item = tab.getByRole('menuitem', { name: 'Add calculated column' });
  await item.waitFor();
  for (let i = 0; i < 12 && !(await item.evaluate((e) => e === document.activeElement)); i++) await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await dialog(tab).waitFor();
  assert.equal(await dialog(tab).getAttribute('aria-label'), 'Add calculated column');
  assert.equal(await tab.evaluate(() => document.activeElement.closest('label').textContent), 'Name', 'the name comes first');
  await tab.keyboard.type('Total price');
  await tab.keyboard.press('Tab');
  assert.ok(await formula(tab).evaluate((e) => e === document.activeElement));
  await tab.keyboard.type('pri');
  assert.deepEqual(await options(tab), ['Price']);
  assert.equal(await formula(tab).getAttribute('aria-expanded'), 'true');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await tab.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-activedescendant')).textContent), 'Price');
  assert.notEqual(await dialog(tab).getByRole('option', { name: 'Price' }).evaluate((e) => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)', 'the option the keys are on shows');
  await tab.keyboard.press('Enter');
  assert.equal(await formula(tab).inputValue(), '[Price]');
  await tab.keyboard.type(' * [q');
  assert.deepEqual(await options(tab), ['Qty [pcs]']);
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.equal(await formula(tab).inputValue(), '[Price] * [Qty [pcs]]]');
  assert.equal(await note(tab).textContent(), 'First row: 0');
  await tab.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some((e) => e.textContent.includes('First row: 0')));
  await tab.keyboard.press('Enter');
  await dialog(tab).waitFor({ state: 'hidden' });
  assert.match(await said(tab), /Total price saved/);
  assert.equal(await tab.evaluate(() => document.activeElement.textContent.trim()), 'Total price');
  assert.match(await head(tab, 'Total price').getAttribute('title'), /^Calculated: \[Price\] \* \[Qty \[pcs\]\]\]$/);
  assert.deepEqual((await ids(tab, 'total price')).slice(0, 7), ['0', '2', '8', '18', '0', '', '24']);
  const s = await state(tab);
  assert.deepEqual(s.calculated, [{ id: 'calculated-1', header: 'Total price', expression: { kind: 'call', fn: 'multiply', args: [{ kind: 'column', id: 'price' }, { kind: 'column', id: 'qty' }] } }]);
  assert.deepEqual(s.columns.map((c) => c.id).slice(3, 5), ['price', 'calculated-1'], 'beside the column the menu is of');
  assert.equal(await tab.evaluate(() => window.states.length), 1);
  await closed(tab);
});

test('an error names its place and keeps the dialog open; Escape closes the list, then the dialog', { skip }, async () => {
  const tab = await open('calc', 'ratio');
  await choose(tab, 'Price', 'Add calculated column');
  await formula(tab).fill('[Price] + [Cost]');
  assert.equal(await note(tab).textContent(), 'There is no column [Cost] (character 11)');
  await dialog(tab).getByRole('button', { name: 'Save' }).click();
  assert.ok(await dialog(tab).isVisible());
  assert.deepEqual(await formula(tab).evaluate((e) => [e.selectionStart, e.selectionEnd, e === document.activeElement, e.getAttribute('aria-invalid')]), [10, 16, true, 'true']);
  assert.match(await said(tab), /There is no column \[Cost\]/);
  await formula(tab).fill('ro');
  assert.equal(await formula(tab).getAttribute('aria-invalid'), null);
  assert.deepEqual(await options(tab), ['round()']);
  await tab.keyboard.press('Escape');
  assert.ok(await dialog(tab).isVisible());
  assert.equal(await formula(tab).getAttribute('aria-expanded'), 'false');
  await tab.keyboard.press('Escape');
  await dialog(tab).waitFor({ state: 'hidden' });
  assert.equal(await tab.evaluate(() => document.activeElement.textContent.trim()), 'Price');

  // A column made of itself.
  await choose(tab, 'Each', 'Edit formula');
  assert.equal(await formula(tab).inputValue(), '[Price] / [Qty [pcs]]]');
  await formula(tab).fill('[Each] + 1');
  assert.equal(await note(tab).textContent(), '[Each] is made of this column (character 1)');
  await tab.keyboard.press('Escape');
  await closed(tab);
});

test('by pointer: pick a suggestion, edit the total, then remove the column', { skip }, async () => {
  const tab = await open('calc', 'ratio');
  await choose(tab, 'Each', 'Edit formula');
  await formula(tab).fill('');
  await formula(tab).pressSequentially('round(pr');
  await dialog(tab).getByRole('option', { name: 'Price' }).click();
  await formula(tab).pressSequentially(' / 3, 1)');
  assert.equal(await formula(tab).inputValue(), 'round([Price] / 3, 1)');
  await dialog(tab).getByRole('combobox', { name: 'Total' }).selectOption('max');
  await dialog(tab).getByRole('button', { name: 'Save' }).click();
  await frames(tab);
  assert.deepEqual((await ids(tab, 'each')).slice(0, 4), ['0', '0.7', '1.3', '2']);
  assert.equal((await state(tab)).calculated[0].total, 'max');

  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), sort: [{ col: 'ratio', dir: 'desc' }], filters: { ratio: { kind: 'number', max: 2 } } }));
  await frames(tab);
  assert.deepEqual(await ids(tab, 'each'), ['2', '1.3', '0.7', '0', ...(await ids(tab, 'each')).slice(4)]);
  await choose(tab, 'Each', 'Remove calculated column');
  await frames(tab);
  assert.equal(await head(tab, 'Each').count(), 0);
  assert.match(await said(tab), /Each removed/);
  const s = await state(tab);
  assert.equal(s.calculated, undefined);
  assert.deepEqual([s.sort, s.filters], [[], {}]);
  assert.equal(await tab.evaluate(() => document.activeElement.closest('.fs-grid') !== null), true);
  await closed(tab);
});

test('sort, filter, group and copy read the value, and a saved state brings the column back', { skip }, async () => {
  const tab = await open('calc', 'ratio');
  await head(tab, 'Each').click();
  await frames(tab);
  assert.deepEqual((await ids(tab, 'each')).slice(0, 2), ['2', '2']);
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), group: [{ col: 'region' }] }));
  await frames(tab);
  // East: the even ones, whose quantities are 0 and 2; the ratio of the totals is not the sum of the ratios.
  const east = await tab.evaluate(() => [...document.querySelectorAll('[role=row]')].find((r) => r.textContent.includes('East'))?.textContent);
  assert.match(east, /38/);
  const saved = await tab.evaluate(() => JSON.parse(JSON.stringify(window.grid.getView())));
  await tab.evaluate((view) => {
    window.grid.destroy();
    const el = document.body.appendChild(document.createElement('div'));
    window.second = window.lib.createGrid(el, { ...window.options, view, columnState: undefined });
  }, saved);
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.second.getColumnState().calculated.map((c) => c.header)), ['Each']);
  assert.equal(await head(tab, 'Each').getAttribute('aria-sort'), 'ascending');
  await closed(tab);
});

test('a column that is gone says so in the cell and the header', { skip }, async () => {
  const tab = await open('calc', 'broken');
  assert.deepEqual((await ids(tab, 'gone')).slice(0, 2), ['No column "cost"', 'No column "cost"']);
  const cell = tab.getByRole('gridcell', { name: 'No column "cost"' }).first();
  assert.ok(await cell.evaluate((e) => e.classList.contains('fs-grid-fault')));
  assert.equal(await head(tab, 'Gone').getAttribute('title'), 'Calculated: [cost]');
  // The app brings the column.
  await tab.evaluate(() => window.grid.setColumns([...window.options.columns, { id: 'cost', header: 'Cost', type: 'number', value: (r) => r.qty + 1 }]));
  await frames(tab);
  assert.deepEqual((await ids(tab, 'gone')).slice(0, 3), ['1', '2', '3']);
  await closed(tab);
});

test('a locked grid shows the columns without the items, and a grid without the option leaves them out', { skip }, async () => {
  const tab = await open('calc', 'ratio&locked');
  await head(tab, 'Each').hover();
  await head(tab, 'Each').locator('.fs-grid-menu').click();
  await tab.getByRole('menuitem').first().waitFor();
  assert.equal(await tab.getByRole('menuitem', { name: /calculated|formula/i }).count(), 0);
  await closed(tab);
  const none = await open('calc', 'ratio&none');
  assert.equal(await head(none, 'Each').count(), 0);
  assert.equal((await state(none)).calculated, undefined);
  await closed(none);
});

test('a server gets the formula of the column it sorts by, and one it cannot compute stays unsortable', { skip }, async () => {
  const tab = await open('calc', 'ratio&server');
  assert.equal(await tab.evaluate(() => window.asked[0].calculated), undefined, 'nothing names it yet');
  await head(tab, 'Each').click();
  await tab.waitForFunction(() => window.asked.length > 1);
  assert.deepEqual(await tab.evaluate(() => window.asked.at(-1)), {
    sort: [{ col: 'ratio', dir: 'asc' }], filters: {}, zone: 'UTC',
    calculated: [{ id: 'ratio', expression: { kind: 'call', fn: 'divide', args: [{ kind: 'column', id: 'price' }, { kind: 'column', id: 'qty' }] } }],
  });
  await choose(tab, 'Each', 'Add calculated column');
  assert.equal(await dialog(tab).getByRole('combobox', { name: 'Total' }).count(), 0);
  await formula(tab).fill('[Price] + 1');
  await tab.keyboard.press('Enter');
  await dialog(tab).waitFor({ state: 'hidden' });
  const plain = tab.getByRole('columnheader', { name: '[Price] + 1' });
  assert.match(await plain.getAttribute('title'), /Calculated: \[Price\] \+ 1/);
  const before = await tab.evaluate(() => window.asked.length);
  await plain.click();
  await frames(tab);
  assert.deepEqual((await state(tab)).sort, [{ col: 'ratio', dir: 'asc' }]);
  assert.ok((await tab.evaluate((n) => window.asked.slice(n), before)).every((q) => q.sort[0].col === 'ratio'));
  await closed(tab);
});

test('the pivot panel adds, edits and removes a value, and the grid shows it', { skip }, async () => {
  const tab = await open('calc', 'pivot', 'react');
  const add = tab.locator('#panel').getByRole('button', { name: 'Add calculated value' });
  await add.focus();
  await tab.keyboard.press('Enter');
  await dialog(tab).waitFor();
  await tab.keyboard.type('Per piece');
  await tab.keyboard.press('Tab');
  await tab.keyboard.type('[Price]');
  assert.equal(await note(tab).textContent(), '[Price] needs an aggregate, as in sum([Price]) (character 1)');
  await formula(tab).fill('sum([Price]) / sum([Qty [pcs]]])');
  assert.equal(await note(tab).textContent(), 'The formula is complete');
  await tab.keyboard.press('Enter');
  await dialog(tab).waitFor({ state: 'hidden' });
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.pivot.calculated.map((v) => v.header)), ['Per piece']);
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Per piece');
  assert.equal(await tab.getByRole('columnheader', { name: 'Per piece' }).count(), 1);
  // East: prices 0, 4, ... 76 are 760 over 20 pieces.
  assert.match(await tab.evaluate(() => [...document.querySelectorAll('.fs-grid [role=row]')].find((r) => r.textContent.startsWith('East')).textContent), /38$/);

  const mine = tab.locator('#panel').getByRole('button', { name: 'Per piece' });
  await mine.click();
  assert.equal(await formula(tab).inputValue(), 'sum([Price]) / sum([Qty [pcs]]])');
  await dialog(tab).getByRole('button', { name: 'Remove' }).click();
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.pivot.calculated), undefined);
  assert.equal(await tab.getByRole('columnheader', { name: 'Per piece' }).count(), 0);
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Add calculated value');
  await closed(tab);
});

test('right to left the formula keeps its order and the dialog stays on the page', { skip }, async () => {
  const tab = await open('calc', 'rtl');
  await choose(tab, 'Name', 'Add calculated column');
  const at = await dialog(tab).evaluate((e) => {
    const r = e.getBoundingClientRect();
    return [r.left >= 0, r.right <= document.documentElement.clientWidth, r.bottom <= document.documentElement.clientHeight];
  });
  assert.deepEqual(at, [true, true, true]);
  assert.equal(await formula(tab).evaluate((e) => getComputedStyle(e).direction), 'ltr');
  assert.equal(await dialog(tab).evaluate((e) => getComputedStyle(e).direction), 'rtl');
  await closed(tab);
});

test('a plain grid takes it too', { skip }, async () => {
  const tab = await open('calc', 'ratio&lean');
  assert.deepEqual((await ids(tab, 'each')).slice(0, 4), ['', '2', '2', '2']);
  await closed(tab);
});

test('the task table of a Gantt takes it, and groups by none', { skip }, async () => {
  const tab = await open('calc');
  await tab.evaluate(() => window.gantt());
  await frames(tab);
  await choose(tab, 'Cost', 'Add calculated column');
  await formula(tab).fill('[Cost] * 1.5');
  await tab.keyboard.press('Enter');
  await dialog(tab).waitFor({ state: 'hidden' });
  await frames(tab);
  assert.deepEqual(await ids(tab, '[cost] * 1.5'), ['15', '6']);
  assert.equal(await tab.evaluate(() => window.states.at(-1).calculated.length), 1);
  await head(tab, '[Cost] * 1.5').hover();
  await head(tab, '[Cost] * 1.5').locator('.fs-grid-menu').click();
  await tab.getByRole('menuitem', { name: 'Edit formula' }).waitFor();
  assert.equal(await tab.getByRole('menuitem', { name: /^Group by/ }).count(), 0);
  await closed(tab);
});

for (const wrapper of WRAPPERS.slice(1))
  test(`${wrapper} passes the option and tells the page of a new column`, { skip }, async () => {
    const tab = await open('calc', 'ratio', wrapper);
    assert.deepEqual((await ids(tab, 'each')).slice(0, 2), ['', '2']);
    await choose(tab, 'Price', 'Add calculated column');
    await formula(tab).fill('[Each] * 10');
    await tab.keyboard.press('Enter');
    await dialog(tab).waitFor({ state: 'hidden' });
    await frames(tab);
    assert.deepEqual((await ids(tab, '[each] * 10')).slice(0, 2), ['', '20']);
    assert.deepEqual(await tab.evaluate(() => window.states.at(-1).calculated.map((c) => c.header)), ['Each', '[Each] * 10']);
    await closed(tab);
  });

/** Each formula of a sheet with the row it stands in, and what the row holds. */
const formulas = (sheet) => sheet.flatMap((cells, i) => cells.flatMap((c) => (c?.formula ? [{ row: i + 1, text: c.formula, value: c.value, cells: cells.map((x) => x?.value ?? x) }] : [])));
const RATIO = (n) => `IF(OR(D${n}="",E${n}=""),"",IF(E${n}=0,"",D${n}/E${n}))`;

test('a sheet has a calculated column as formulas that name their own row, sorted, filtered, grouped and collapsed', { skip }, async () => {
  const tab = await open('calc', 'ratio');
  const made = async (change) => {
    await tab.evaluate((c) => window.grid.setColumnState({ ...window.grid.getColumnState(), ...c }), change);
    return formulas(await tab.evaluate(() => window.sheet()));
  };
  const check = (list, count) => {
    assert.equal(list.length, count);
    for (const f of list) {
      assert.equal(f.text, RATIO(f.row));
      const [price, qty] = f.cells.slice(3, 5);
      assert.equal(f.value, price === null || !qty ? '' : Number((price / qty).toPrecision(15)), JSON.stringify(f));
    }
  };
  check(await made({}), 40);
  check(await made({ sort: [{ col: 'price', dir: 'desc' }] }), 40);
  check(await made({ filters: { qty: { kind: 'number', min: 2 } } }), 20);
  check(await made({ group: [{ col: 'region' }] }), 20);
  await tab.locator('[role=row][aria-expanded] [role=gridcell]').first().click();
  await tab.keyboard.press('Enter');
  await frames(tab);
  check(await made({}), 10);
  await closed(tab);
});

test('the rows of a server read for a file have them too', { skip }, async () => {
  const tab = await open('calc', 'ratio&server');
  const list = formulas(await tab.evaluate(async () => window.sheet(await window.loadAllRows(window.grid))));
  assert.equal(list.length, 20);
  assert.ok(list.every((f) => f.text === RATIO(f.row)));
  await closed(tab);
});

test('the sheet of a Gantt counts the rows it leaves out, under bands too', { skip }, async () => {
  const tab = await open('calc');
  const column = { kind: 'column', id: 'cost' };
  const sheet = await tab.evaluate(async (e) => {
    const read = await window.gantt({
      columnState: { columns: [], sort: [], filters: {}, calculated: [{ id: 'twice', header: 'Twice', expression: { kind: 'call', fn: 'add', args: [e, e] } }] },
      columns: [{ id: 'name', header: 'Name', value: (r) => r.name ?? null }, { id: 'cost', header: 'Cost', type: 'number', headerBands: ['Money'], value: (r) => r.cost ?? null }],
      create: (r) => ({ id: 9, name: 'New', ...r }),
    });
    return read();
  }, column);
  assert.deepEqual(sheet.map((r) => r.map((c) => c?.formula ?? c?.value ?? c)), [[null, 'Money', null], ['Name', 'Cost', 'Twice'], ['Draw', 10, 'IF(B3="","",B3+B3)'], ['Build', 4, 'IF(B4="","",B4+B4)']]);
  await closed(tab);
});
