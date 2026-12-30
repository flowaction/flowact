// Kanban on test/kanban-fixture (4 cards, a Date and an array field, a column at its blocking WIP limit)
// driven with real pointer and keyboard input: a save whose draft holds new but equal Date and array
// values writes nothing, a custom editor's read() refusal shows before a native constraint violation, and
// a pointer drag over a cell a WIP limit blocks marks that cell before the drop. Builds the fixture into a
// temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('kanban-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + query);
  await page.waitForFunction(() => window.kanban && document.querySelector('.fs-kb-card'));
  page.errors = errors;
  return page;
}

const history = (page) => page.evaluate(() => ({ version: window.store.version, canUndo: window.store.canUndo }));
const dialogOpen = (page) => page.$('dialog[open]').then((h) => h !== null);
const cell = (column) => `.fs-kb-cell[aria-label^="${column},"]`;
const dropMark = (page, column) => page.$eval(cell(column), (e) => e.dataset.drop ?? null);

test('saving the editor unchanged writes nothing when its draft holds new but equal Date and array values', { skip }, async () => {
  const page = await open();
  const before = await history(page);
  assert.deepEqual(before, { version: 0, canUndo: false });
  for (const id of [1, 2]) {
    await page.focus(`.fs-kb-card[data-id="${id}"]`);
    await page.keyboard.press('Enter');
    assert.ok(await dialogOpen(page));
    await page.click('dialog[open] button:text-is("Save")');
    assert.equal(await dialogOpen(page), false, 'the save closes the editor');
    assert.deepEqual(await history(page), before, `card ${id}: no store write and no undo step`);
  }

  await page.evaluate(() => void (window.owners = window.store.get(1).owners));
  await page.focus('.fs-kb-card[data-id="1"]');
  await page.keyboard.press('Enter');
  await page.fill('dialog[open] [name=due]', '2026-11-09');
  await page.click('dialog[open] button:text-is("Save")');
  assert.equal(await dialogOpen(page), false);
  assert.deepEqual(await history(page), { version: 1, canUndo: true }, 'a changed date is one write');
  const r = await page.evaluate(() => {
    const t = window.store.get(1);
    return { due: t.due.toISOString(), ownersKept: t.owners === window.owners };
  });
  assert.deepEqual(r, { due: '2026-11-09T00:00:00.000Z', ownersKept: true }, 'only the changed field is written');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a custom editor whose read() refuses is reported before the native violation of the same input', { skip }, async () => {
  const page = await open('?editor=strict');
  await page.focus('.fs-kb-card[data-id="1"]');
  await page.keyboard.press('Enter');
  await page.fill('dialog[open] [name=due]', '');
  const due = await page.$eval('dialog[open] [name=due]', (e) => ({ invalid: e.matches(':invalid'), native: e.validationMessage }));
  assert.ok(due.invalid && due.native, 'the empty required input is a native violation');
  await page.click('dialog[open] button:text-is("Save")');
  assert.ok(await dialogOpen(page), 'the refused save keeps the editor open');
  assert.equal(await page.$eval('dialog[open] [role=alert]', (e) => e.textContent), 'Due: pick a day', `read() speaks first, not "${due.native}"`);
  assert.deepEqual(await history(page), { version: 0, canUndo: false });
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a pointer drag over a cell a blocking WIP limit fills marks it blocked, and the drop is refused', { skip }, async () => {
  const page = await open();
  const centre = async (sel) => {
    const b = await (await page.$(sel)).boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const box = await (await page.$('.fs-kb-card[data-id="1"]')).boundingBox();
  await page.mouse.move(box.x + 20, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 20, { steps: 2 });
  await page.mouse.move(...(await centre(cell('Full'))), { steps: 8 });
  assert.equal(await dropMark(page, 'Full'), 'blocked', 'the cell under the pointer shows the block before the drop');
  assert.ok(await page.$(`${cell('Full')} .fs-kb-slot`), 'the placeholder sits in the blocked cell');
  assert.equal(await dropMark(page, 'Open'), null);

  await page.mouse.move(...(await centre(cell('Open'))), { steps: 8 });
  assert.equal(await dropMark(page, 'Open'), null, 'a cell that takes the drop is not marked');
  assert.equal(await dropMark(page, 'Full'), null, 'leaving the blocked cell clears its mark');

  await page.mouse.move(...(await centre(cell('Full'))), { steps: 8 });
  assert.equal(await dropMark(page, 'Full'), 'blocked');
  await page.mouse.up();
  assert.equal(await dropMark(page, 'Full'), null, 'the mark ends with the drag');
  assert.deepEqual(await history(page), { version: 0, canUndo: false }, 'the refused drop writes nothing');
  assert.equal(await page.evaluate(() => window.store.get(1).status), 'todo');
  assert.match(await page.$eval('.fs-kb-notice', (e) => (e.hidden ? '' : e.textContent)), /Full allows 2 cards; the move would make 3\./);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a keyboard drag marks the blocked cell as the pointer drag does', { skip }, async () => {
  const page = await open();
  await page.focus('.fs-kb-card[data-id="1"]');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  assert.equal(await dropMark(page, 'Open'), null);
  await page.keyboard.press('ArrowRight');
  assert.equal(await dropMark(page, 'Full'), 'blocked');
  assert.match(await page.$eval('.fs-kb [role=status]', (e) => e.textContent), /Drop blocked here\. Full allows 2 cards/);
  await page.keyboard.press('Escape');
  assert.equal(await dropMark(page, 'Full'), null);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Kanban refuses an overlapping assignment and keeps the edit: refuseOverlap on the store refuses an editor save with messages.writeFailed', { skip }, async () => {
  const page = await open('?overlap=1');
  await page.focus('.fs-kb-card[data-id="5"]');
  await page.keyboard.press('Enter');
  await page.fill('dialog[open] [name=due]', '2026-11-02');
  await page.click('dialog[open] button:text-is("Save")');
  assert.ok(await dialogOpen(page), 'the editor stays open');
  assert.equal(await page.inputValue('dialog[open] [name=due]'), '2026-11-02', 'with the entered day');
  assert.equal(await page.textContent('dialog[open] [role=alert]'), 'edit books resource a past its capacity at once from 2026-11-02T00:00 to 2026-11-03T00:00');
  assert.deepEqual(await history(page), { version: 0, canUndo: false }, 'nothing written');
  await page.fill('dialog[open] [name=due]', '2026-11-04');
  await page.click('dialog[open] button:text-is("Save")');
  assert.equal(await dialogOpen(page), false, 'a day owner a is free saves');
  assert.equal(await page.evaluate(() => window.store.get(5).due.toISOString()), '2026-11-04T00:00:00.000Z');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a drop the store refuses writes nothing and shows messages.writeFailed through cannotMove', { skip }, async () => {
  const page = await open();
  await page.evaluate(() =>
    window.store.beforeCommit(() => {
      throw new Error('No moves today');
    }),
  );
  await page.focus('.fs-kb-card[data-id="1"]');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  assert.equal(await page.$eval('.fs-kb-notice', (e) => (e.hidden ? '' : e.textContent)), 'Cannot move Task 1. No moves today');
  assert.deepEqual(await history(page), { version: 0, canUndo: false });
  assert.equal(await page.evaluate(() => window.store.get(1).status), 'todo');
  assert.deepEqual(page.errors, []);
  await page.close();
});
