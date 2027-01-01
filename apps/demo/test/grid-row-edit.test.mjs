// A whole row edited at once on test/grid-rows-fixture (`?case=edit`): the editors of every cell through the four
// wrappers, Tab, Enter as one undo step, Escape, a refused value, a write from elsewhere, and a column left out.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cell, frames, open, said, skip, WRAPPERS } from './grid-rows.mjs';

const active = (tab) => tab.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent);
const names = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-grid-editor :is(input,select,textarea)')].map((e) => e.getAttribute('aria-label')).sort());
const record = (tab, id) => tab.evaluate((id) => window.store.get(id), id);
const closed = (tab) => tab.waitForFunction(() => !document.querySelector('.fs-grid-editor'));
const box = (tab, name) => tab.locator(`.fs-grid-editor [aria-label="${name}"]:is(input,select,textarea)`);
const put = (tab, name, value) => box(tab, name).fill(value);

for (const wrapper of WRAPPERS)
  test(`${wrapper}: Enter opens every editor of the row, Tab goes through them, and Enter writes one undo step`, { skip }, async () => {
    const tab = await open('edit', '', wrapper);
    await cell(tab, 'Task 1').click();
    await tab.keyboard.press('Enter');
    assert.deepEqual(await names(tab), ['Count', 'Done', 'End', 'Name', 'Note', 'Start']);
    assert.match(await said(tab), /Editing t1, 6 cells/);
    assert.equal(await active(tab), 'Name');
    await tab.keyboard.press('ControlOrMeta+a');
    await tab.keyboard.type('Plan');
    await tab.keyboard.press('Tab');
    assert.equal(await active(tab), 'Count');
    await tab.keyboard.type('12');
    await tab.keyboard.press('Shift+Tab');
    await tab.keyboard.press('Shift+Tab');
    assert.equal(await active(tab), 'End', 'Shift+Tab from the first goes to the last');
    await tab.keyboard.press('Enter');
    await closed(tab);
    await frames(tab);
    assert.match(await said(tab), /Saved 2 cells/);
    assert.deepEqual([(await record(tab, 't1')).name, (await record(tab, 't1')).n, (await record(tab, 't1')).end], ['Plan', 12, '2026-03-06']);
    assert.ok(await tab.evaluate(() => document.activeElement.classList.contains('fs-grid-cell')));
    await tab.evaluate(() => window.store.undo());
    assert.deepEqual([(await record(tab, 't1')).name, (await record(tab, 't1')).n], ['Task 1', 1], 'one undo step');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('a refused value keeps the row open, names its cell and writes nothing; Escape gives everything back', { skip }, async () => {
  const tab = await open('edit');
  await cell(tab, 't1').dblclick();
  assert.equal((await names(tab)).length, 6, 'a cell that takes no edit opens the others');
  await put(tab, 'Name', '');
  await put(tab, 'Count', '5000');
  await tab.keyboard.press('Enter');
  await tab.waitForFunction(() => document.querySelectorAll('[aria-invalid=true]').length === 2);
  assert.match(await said(tab), /Row not saved\. Name: Needs a name\. Count: Too many/);
  assert.equal(await active(tab), 'Name', 'the first refused cell has the focus');
  assert.equal(await tab.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-describedby')).textContent), 'Needs a name');
  assert.equal((await record(tab, 't1')).n, 1);
  // Both dates at once: each is checked against the other as the row will have it.
  await put(tab, 'Name', 'Later');
  await put(tab, 'Count', '3');
  await put(tab, 'Start', '2026-04-01');
  await tab.keyboard.press('Enter');
  await tab.waitForFunction(() => /End: Ends before/.test([...document.querySelectorAll('[role=status]')].map((e) => e.textContent).join()));
  assert.equal(await active(tab), 'End', 'a cell left alone that the other one made wrong');
  await put(tab, 'End', '2026-04-03');
  await tab.keyboard.press('Enter');
  await closed(tab);
  assert.deepEqual([(await record(tab, 't1')).start, (await record(tab, 't1')).end], ['2026-04-01', '2026-04-03']);
  await cell(tab, 'Task 3').dblclick();
  await put(tab, 'Name', 'Gone');
  await put(tab, 'Count', '9');
  await tab.keyboard.press('Escape');
  await closed(tab);
  assert.match(await said(tab), /Row edit cancelled/);
  assert.deepEqual([(await record(tab, 't3')).name, (await record(tab, 't3')).n], ['Task 3', 3]);
  await cell(tab, 'Task 2').dblclick();
  assert.equal(await tab.locator('.fs-grid-editor').count(), 0, 'a locked record opens nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a write from elsewhere stands in the cells left alone, and a deleted record ends the edit', { skip }, async () => {
  const tab = await open('edit');
  await cell(tab, 'Task 4').dblclick();
  await put(tab, 'Name', 'Mine');
  await tab.evaluate(() => window.store.transact((d) => d.update('t4', (r) => ({ ...r, name: 'Theirs', n: 77 }))));
  await frames(tab);
  assert.match(await said(tab), /Name changed elsewhere to Theirs/);
  assert.equal(await box(tab, 'Count').inputValue(), '77');
  await box(tab, 'Name').press('Enter');
  await closed(tab);
  assert.deepEqual([(await record(tab, 't4')).name, (await record(tab, 't4')).n], ['Mine', 77]);
  await cell(tab, 'Task 5').dblclick();
  await tab.evaluate(() => window.store.transact((d) => d.remove('t5')));
  await frames(tab);
  assert.equal(await tab.locator('.fs-grid-editor').count(), 0);
  assert.match(await said(tab), /discarded/);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a column left out of a narrow grid is edited in the detail, and the row keeps its editors through a scroll', { skip }, async () => {
  const tab = await open('edit', 'width=500');
  await cell(tab, 'Task 1').dblclick();
  await frames(tab);
  assert.ok(await tab.evaluate(() => document.querySelector('.fs-grid-folded [aria-label=Note]') !== null));
  await put(tab, 'Note', 'in the detail');
  await put(tab, 'Name', 'Kept');
  await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollTop = 600));
  await frames(tab);
  await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollLeft = 300));
  await frames(tab);
  assert.equal((await names(tab)).length, 6);
  await tab.keyboard.press('Enter');
  await closed(tab);
  await frames(tab);
  assert.deepEqual([(await record(tab, 't1')).name, (await record(tab, 't1')).note], ['Kept', 'in the detail']);
  assert.equal(await tab.$eval('.fs-grid-folded dd > span', (e) => e.textContent), 'in the detail');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual([(await record(tab, 't1')).name, (await record(tab, 't1')).note], ['Task 1', 'note 1']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the buttons under the editor save and cancel, another row takes a press, and editRow opens one by id', { skip }, async () => {
  const tab = await open('edit', 'cells');
  await cell(tab, 'Task 1').dblclick();
  assert.equal((await names(tab)).length, 1, 'one cell without the option');
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => window.grid.editRow('t20', 'n')), true);
  assert.equal(await active(tab), 'Count');
  await put(tab, 'Name', 'Saved');
  await tab.getByRole('button', { name: 'Save row' }).click();
  await closed(tab);
  assert.equal((await record(tab, 't20')).name, 'Saved');
  await tab.evaluate(() => window.grid.editRow('t21'));
  await put(tab, 'Name', 'Not saved');
  await tab.getByRole('button', { name: 'Cancel row edit' }).click();
  await closed(tab);
  assert.equal((await record(tab, 't21')).name, 'Task 21');
  await tab.evaluate(() => window.grid.editRow('t21'));
  await put(tab, 'Name', 'By focus');
  // The id of the same row ends nothing; another row writes and takes the focus.
  await cell(tab, 't21').click();
  assert.equal((await names(tab)).length, 6);
  await cell(tab, 'Task 22').click();
  await closed(tab);
  assert.equal((await record(tab, 't21')).name, 'By focus');
  assert.equal(await active(tab), 'Task 22');
  assert.deepEqual(await tab.evaluate(() => [window.grid.editRow('t2'), window.grid.editRow('none')]), [false, false]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a cell that stops taking an edit loses its editor and is not counted as saved; the others keep their drafts', { skip }, async () => {
  const tab = await open('edit');
  const change = (id, patch) => tab.evaluate(([id, patch]) => window.store.transact((d) => d.update(id, (r) => ({ ...r, ...patch }))), [id, patch]);
  await cell(tab, 'Task 1').dblclick();
  await put(tab, 'Note', 'mine');
  await put(tab, 'Count', '12');
  await change('t1', { name: 'On hold', closed: true });
  await frames(tab);
  assert.deepEqual(await names(tab), ['Done', 'End', 'Name', 'Note']);
  assert.match(await said(tab), /Edit of Count discarded/);
  assert.equal(await active(tab), 'Name', 'the focus stays in the row');
  await tab.keyboard.press('Enter');
  await closed(tab);
  assert.match(await said(tab), /Saved 1 cell/);
  assert.deepEqual([(await record(tab, 't1')).n, (await record(tab, 't1')).note], [1, 'mine']);
  // While the count is being checked.
  await cell(tab, 'Task 3').dblclick();
  await put(tab, 'Note', 'mine');
  await put(tab, 'Count', '12');
  await tab.evaluate(() => {
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    window.store.transact((d) => d.update('t3', (r) => ({ ...r, name: 'On hold' })));
  });
  await closed(tab);
  await frames(tab);
  assert.match(await said(tab), /Saved 1 cell/);
  assert.deepEqual([(await record(tab, 't3')).n, (await record(tab, 't3')).note], [3, 'mine']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a write from elsewhere takes the error of the value it replaces, and the focus stays in the editor', { skip }, async () => {
  const tab = await open('edit');
  await cell(tab, 'Task 4').dblclick();
  await put(tab, 'Start', '2026-04-01');
  await tab.keyboard.press('Enter');
  await tab.waitForFunction(() => document.activeElement.getAttribute('aria-invalid') === 'true');
  assert.equal(await active(tab), 'End');
  await tab.evaluate(() => window.store.transact((d) => d.update('t4', (r) => ({ ...r, end: '2026-04-10' }))));
  await frames(tab);
  assert.equal((await names(tab)).length, 6, 'the row stays open');
  assert.equal(await active(tab), 'End');
  await put(tab, 'Name', 'Later');
  assert.equal(await tab.locator('.fs-grid-editor [aria-invalid=true]').count(), 0);
  await tab.keyboard.press('Enter');
  await closed(tab);
  assert.deepEqual([(await record(tab, 't4')).start, (await record(tab, 't4')).end], ['2026-04-01', '2026-04-10']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
