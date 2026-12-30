// Paste and fill on test/grid-write-fail-fixture, a Grid whose Qty column's `set` throws while `window.locked` is
// true. A gesture whose write throws announces `messages.writeFailed(error)`, writes nothing (the Store applies a
// transaction only when its write returns), adds no undo step, keeps the selection, and raises no page error.
// Real keyboard, pointer, and clipboard input. Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const START = [
  { id: 'a', name: 'Alpha', qty: 1 },
  { id: 'b', name: 'Beta', qty: 2 },
  { id: 'c', name: 'Gamma', qty: 3 },
];

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('grid-write-fail-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base + query);
  await tab.waitForFunction(() => window.grid);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const cell = (tab, name, col) => tab.getByRole('row').filter({ has: tab.getByRole('gridcell', { name, exact: true }) }).getByRole('gridcell').nth(col);
const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
const state = (tab) => tab.evaluate(() => ({ version: window.store.version, canUndo: window.store.canUndo, selection: window.grid.getSelection() }));
const live = (tab) => tab.locator('.fs-grid-live').textContent();

/** Runs `gesture` with Qty locked and checks that it wrote nothing, said why, and kept the selection. */
async function refused(tab, gesture) {
  const before = await state(tab);
  await gesture();
  assert.equal(await live(tab), 'Qty is locked', 'the live region announces messages.writeFailed');
  assert.deepEqual(tab.errors, [], 'no page error');
  assert.deepEqual(await records(tab), START, 'nothing written, not even the Name cells');
  assert.deepEqual(await state(tab), before, 'same store version, no undo step, same selection');
}

test('a paste whose set throws writes nothing, announces writeFailed, and still reports to onPaste; unlocked, the same paste writes', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => navigator.clipboard.writeText('Delta\t10\nEpsilon\t20'));
  await cell(tab, 'Alpha', 0).click();
  await refused(tab, () => tab.keyboard.press('ControlOrMeta+v'));
  assert.deepEqual(await tab.evaluate(() => window.pasteLog), [{ written: 0, errors: [] }]);
  await tab.evaluate(() => void (window.locked = false));
  await tab.keyboard.press('ControlOrMeta+v');
  assert.deepEqual((await records(tab)).slice(0, 2), [{ id: 'a', name: 'Delta', qty: 10 }, { id: 'b', name: 'Epsilon', qty: 20 }]);
  assert.equal(await live(tab), 'Pasted 4 cells');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('Ctrl/Cmd+D and Ctrl/Cmd+R whose set throws write nothing and announce writeFailed', { skip }, async () => {
  const tab = await open();
  await cell(tab, 'Alpha', 0).click();
  await cell(tab, 'Gamma', 1).click({ modifiers: ['Shift'] });
  await refused(tab, () => tab.keyboard.press('ControlOrMeta+d'));
  await cell(tab, 'Alpha', 1).click();
  await refused(tab, () => tab.keyboard.press('ControlOrMeta+r'));
  await tab.done();
});

test('a fill handle drag whose set throws writes nothing, announces writeFailed, and keeps the source range', { skip }, async () => {
  const tab = await open();
  await cell(tab, 'Alpha', 1).click();
  const handle = await tab.evaluate(() => { const r = document.querySelector('.fs-grid-fill').getBoundingClientRect(); return { x: r.left + 3, y: r.top + 3 }; });
  const end = await cell(tab, 'Gamma', 1).boundingBox();
  await refused(tab, async () => {
    await tab.mouse.move(handle.x, handle.y);
    await tab.mouse.down();
    await tab.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 4 });
    await tab.mouse.up();
  });
  await tab.done();
});

test('Grid refuses an overlapping assignment and keeps the edit: refuseOverlap on the store keeps the cell editor open with messages.writeFailed', { skip }, async () => {
  const tab = await open('?overlap=1');
  const before = await tab.evaluate(() => [window.store.version, window.store.get('c')]);
  await cell(tab, 'Gamma', 2).click();
  await tab.keyboard.press('F2');
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('p');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.locator('.fs-grid-editor input').inputValue(), 'p', 'the editor stays open with the input');
  assert.equal(await tab.locator('.fs-grid-edit-msg').textContent(), 'edit books resource p past its capacity at once from 2026-03-02T10:00 to 2026-03-02T11:00');
  assert.deepEqual(await tab.evaluate(() => [window.store.version, window.store.get('c')]), before, 'nothing written');
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.type('r');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => window.store.get('c').who), 'r', 'an owner the store does not know is written');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});
