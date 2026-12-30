// A cell editor whose list or box is drawn under the body, on test/grid-editor-outside-fixture: focus there keeps the
// edit open, and each save is one transaction. The grid follows the `aria-controls` of a control in the editor to the
// popup, again from there for a popup inside a popup, and asks the editor's `ownsFocus` for a popup that names
// nothing (`?owns`). Clicking the editor's own button also keeps the edit open, which WebKit broke by focusing the
// cell around the button instead. Runs in Chrome, Firefox and WebKit: the three differ in when focus arrives and in
// what they focus on a click. Builds the fixture into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const COLS = ['name', 'region', 'nest', 'plain', 'note'];

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('grid-editor-outside-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base + query);
  await tab.waitForSelector('[role=gridcell]');
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const cell = (tab, row, col) => tab.locator('.fs-grid-body [role=row]').nth(row).locator('[role=gridcell]').nth(COLS.indexOf(col));
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const record = (tab, id) => tab.evaluate((id) => ({ ...window.store.get(id) }), id);
const version = (tab) => tab.evaluate(() => window.store.version);

/** Whether an editor and a popup are open, and where focus is. */
const state = async (tab) => {
  await frames(tab);
  return tab.evaluate(() => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    const where = el?.closest('.fs-grid-editor') ? 'editor' : el?.closest('.popup') ? 'popup' : el?.closest('[role=gridcell]') ? 'cell' : (el?.id || el?.tagName.toLowerCase());
    return { editing: window.gridRoot.querySelectorAll('.fs-grid-editor').length, popups: document.querySelectorAll('.popup').length, focus: where };
  });
};

/** Opens the editor on a cell and its popup, through the editor's own button. */
async function openPopup(tab, row, col) {
  await cell(tab, row, col).dblclick();
  assert.deepEqual(await state(tab), { editing: 1, popups: 0, focus: 'editor' }, 'the editor opened with focus on its button');
  await tab.locator('.fs-grid-editor button').click();
}

test('a list under the body keeps the edit open, and Tab writes the pick in one transaction', { skip }, async () => {
  const tab = await open();
  const before = await version(tab);
  await openPopup(tab, 0, 'region');
  assert.deepEqual(await state(tab), { editing: 1, popups: 1, focus: 'popup' }, 'clicking the editor button opened the list and kept the edit');

  await tab.click('[data-item=KR]');
  assert.deepEqual(await state(tab), { editing: 1, popups: 0, focus: 'editor' }, 'picking closed the list and gave the editor its focus back');
  assert.equal((await record(tab, 1)).region, 'EU', 'nothing written yet');

  await tab.keyboard.press('Tab');
  assert.deepEqual(await state(tab), { editing: 0, popups: 0, focus: 'cell' });
  assert.equal((await record(tab, 1)).region, 'KR');
  assert.equal((await version(tab)) - before, 1, 'one transaction');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('the same list picked with the keyboard only', { skip }, async () => {
  const tab = await open();
  const before = await version(tab);
  await cell(tab, 0, 'region').click();
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  assert.deepEqual(await state(tab), { editing: 1, popups: 1, focus: 'popup' }, 'ArrowDown on the button opened the list');

  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await state(tab), { editing: 1, popups: 0, focus: 'editor' });

  await tab.keyboard.press('Tab');
  assert.equal((await record(tab, 1)).region, 'US');
  assert.equal((await version(tab)) - before, 1, 'one transaction');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('Escape closes the list only, and the next Escape cancels the edit', { skip }, async () => {
  const tab = await open();
  const before = await version(tab);
  await openPopup(tab, 0, 'region');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await state(tab), { editing: 1, popups: 0, focus: 'editor' }, 'the first Escape belongs to the list');

  await tab.keyboard.press('Escape');
  assert.deepEqual(await state(tab), { editing: 0, popups: 0, focus: 'cell' });
  assert.equal((await record(tab, 1)).region, 'EU');
  assert.equal(await version(tab), before, 'a cancelled edit writes nothing');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a draft typed in a box under the body is written by a click on another cell or on an input outside the grid', { skip }, async () => {
  const tab = await open();
  const before = await version(tab);
  await openPopup(tab, 0, 'name');
  await tab.fill('[data-in]', 'Z');
  assert.deepEqual(await state(tab), { editing: 1, popups: 1, focus: 'popup' });

  await cell(tab, 1, 'note').click();
  assert.deepEqual(await state(tab), { editing: 0, popups: 0, focus: 'cell' }, 'the click landed on the cell it clicked');
  assert.equal((await record(tab, 1)).name, 'Z');
  assert.equal((await version(tab)) - before, 1, 'one transaction');

  await openPopup(tab, 1, 'name');
  await tab.fill('[data-in]', 'Y');
  await tab.click('#other');
  assert.deepEqual(await state(tab), { editing: 0, popups: 0, focus: 'other' });
  assert.equal((await record(tab, 2)).name, 'Y');
  assert.equal((await version(tab)) - before, 2);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a press on blank page closes the popup only, and the second press writes the draft', { skip }, async () => {
  const tab = await open();
  const before = await version(tab);
  await openPopup(tab, 0, 'name');
  await tab.fill('[data-in]', 'Z');

  await tab.click('#blank');
  assert.deepEqual(await state(tab), { editing: 1, popups: 0, focus: 'editor' }, 'the popup closed and the edit took the focus nothing else took');
  assert.equal(await version(tab), before, 'nothing written yet');

  await tab.click('#blank');
  assert.deepEqual(await state(tab), { editing: 0, popups: 0, focus: 'body' });
  assert.equal((await record(tab, 1)).name, 'Z');
  assert.equal((await version(tab)) - before, 1, 'one transaction');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a list opened from a box under the body: the grid follows the names twice', { skip }, async () => {
  const tab = await open();
  const before = await version(tab);
  await openPopup(tab, 0, 'nest');
  await tab.locator('[data-popup=nest] button').click();
  assert.deepEqual(await state(tab), { editing: 1, popups: 2, focus: 'popup' }, 'the list opened from the box kept the edit');

  await tab.click('[data-item=KR]');
  assert.deepEqual(await state(tab), { editing: 1, popups: 1, focus: 'popup' }, 'the pick returned focus to the button in the box');

  await tab.keyboard.press('Escape');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await state(tab), { editing: 0, popups: 0, focus: 'cell' });
  assert.equal((await record(tab, 1)).nest, 'KR');
  assert.equal((await version(tab)) - before, 1, 'one transaction');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a kit that drops its open popup without handing focus back still writes the draft where focus lands', { skip }, async () => {
  const tab = await open('?rough');
  const before = await version(tab);
  await openPopup(tab, 0, 'name');
  await tab.fill('[data-in]', 'Z');

  await tab.click('#other');
  assert.deepEqual(await state(tab), { editing: 0, popups: 0, focus: 'other' });
  assert.equal((await record(tab, 1)).name, 'Z');
  assert.equal((await version(tab)) - before, 1, 'one transaction');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a grid in a shadow root writes the draft when focus moves to another control in that root', { skip }, async () => {
  const tab = await open('?shadow');
  const before = await version(tab);
  await cell(tab, 0, 'note').dblclick();
  assert.deepEqual(await state(tab), { editing: 1, popups: 0, focus: 'editor' });

  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('Z');
  await tab.click('#inner');
  assert.deepEqual(await state(tab), { editing: 0, popups: 0, focus: 'inner' }, 'a move inside one shadow tree never reaches the document, so the grid listens on its own root too');
  assert.equal((await record(tab, 1)).note, 'Z');
  assert.equal((await version(tab)) - before, 1, 'one transaction');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a popup under the body for a grid in a shadow root is the editor only through ownsFocus', { skip }, async () => {
  const bare = await open('?shadow');
  await openPopup(bare, 0, 'plain');
  assert.equal((await state(bare)).editing, 0, 'an id names nothing across roots, so without an answer the edit ends');
  assert.deepEqual(bare.errors, []);
  await bare.done();

  const tab = await open('?shadow&owns');
  const before = await version(tab);
  await openPopup(tab, 0, 'plain');
  assert.deepEqual(await state(tab), { editing: 1, popups: 1, focus: 'popup' });

  await tab.click('[data-item=KR]');
  assert.deepEqual(await state(tab), { editing: 1, popups: 0, focus: 'editor' }, 'focus came back into the shadow root from the popup outside it');
  await tab.keyboard.press('Enter');
  assert.equal((await record(tab, 1)).plain, 'KR');
  assert.equal((await version(tab)) - before, 1, 'one transaction');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a list that names nothing needs the editor ownsFocus answer', { skip }, async () => {
  const bare = await open();
  await openPopup(bare, 0, 'plain');
  assert.equal((await state(bare)).editing, 0, 'without an answer the grid cannot tell the list apart and ends the edit');
  assert.equal((await record(bare, 1)).plain, 'EU');
  assert.deepEqual(bare.errors, []);
  await bare.done();

  const tab = await open('?owns');
  const before = await version(tab);
  await openPopup(tab, 0, 'plain');
  assert.deepEqual(await state(tab), { editing: 1, popups: 1, focus: 'popup' }, 'ownsFocus keeps the edit open');

  await tab.click('[data-item=KR]');
  await tab.keyboard.press('Enter');
  assert.equal((await record(tab, 1)).plain, 'KR');
  assert.equal((await version(tab)) - before, 1, 'one transaction');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});
