// `Gantt.update` on gantt.html: turning `readOnly` on ends the edit under way, so a drag released after it writes
// nothing and the input row holding typed text makes no task and throws nothing; and a key the argument leaves out
// keeps the value the Gantt has, while a key set to `undefined` reads as the option's default.
// Real mouse and keyboard input. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(search) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/gantt.html${search}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  await frames(tab);
  tab.errors = errors;
  return tab;
}

const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));

test('readonly turned on while a bar is dragged writes nothing when the pointer is released', { skip }, async () => {
  const tab = await open('?tasks=200');
  const saved = await records(tab);
  const b = await tab.locator('.fs-gantt-bar[data-id="t4"]').boundingBox();
  assert.ok(b, 'the bar of t4 is on screen');
  const from = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= 10; k++) await tab.mouse.move(from.x + 8 * k, from.y);
  assert.equal(await tab.evaluate(() => !!document.querySelector('.fs-gantt-bar[data-editing]')), true, 'the drag is under way');

  await tab.evaluate(() => window.gantt.update({ readOnly: true }));
  await frames(tab);
  assert.equal(await tab.evaluate(() => !!document.querySelector('.fs-gantt-bar[data-editing]')), false, 'the drag ended with the option');
  await tab.mouse.up();
  await frames(tab);
  assert.deepEqual(await records(tab), saved, 'the release after readonly wrote nothing');
  assert.equal(await tab.evaluate(() => window.store.canUndo), false, 'no transaction');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt').classList.contains('fs-gantt-readonly')), true);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('readonly turned on while the input row holds typed text makes no task', { skip }, async () => {
  const tab = await open('?create&format=iso&tasks=200');
  const saved = await records(tab);
  for (let k = 0; k < 10 && !(await tab.evaluate(() => !!document.activeElement?.closest('.fs-grid'))); k++) await tab.keyboard.press('Tab');
  await tab.keyboard.press('Control+End');
  await tab.keyboard.press('Home');
  await frames(tab);
  await tab.keyboard.type('Typed');
  assert.equal(await tab.evaluate(() => !!document.querySelector('.fs-grid-editor input')), true, 'the input row is being typed into');

  await tab.evaluate(() => window.gantt.update({ readOnly: true }));
  await frames(tab);
  assert.equal(await tab.evaluate(() => !!document.querySelector('.fs-grid-editor input')), false, 'the input row and its cell editor went with the option');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual(await records(tab), saved, 'no task was made');
  assert.deepEqual(await tab.evaluate(() => window.created ?? []), [], 'create was not called');
  assert.equal(await tab.evaluate(() => !!document.querySelector('.fs-gantt-new')), false, 'the input row is gone');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('update keeps a key it is not given and reads a key set to undefined as the default', { skip }, async () => {
  const tab = await open('?tasks=200');
  const critical = () => tab.evaluate(() => document.querySelector('.fs-gantt').classList.contains('fs-gantt-critical'));
  assert.equal(await critical(), true, 'the page marks the critical path');

  await tab.evaluate(() => window.gantt.update({}));
  await frames(tab);
  assert.equal(await critical(), true, 'an argument without the key keeps it');
  await tab.evaluate(() => window.gantt.update());
  await frames(tab);
  assert.equal(await critical(), true, 'no argument keeps it');

  await tab.evaluate(() => window.gantt.update({ critical: undefined }));
  await frames(tab);
  assert.equal(await critical(), false, 'the key set to undefined reads as the default');
  await tab.evaluate(() => window.gantt.update({ critical: true }));
  await frames(tab);
  assert.equal(await critical(), true, 'and it comes back');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('readonly turned on with the conflict question open closes it and writes nothing', { skip }, async () => {
  const tab = await open('?conflictChoices&constraints&tasks=200');
  // A constraint t6 cannot keep once it is dropped two days on: the drop is refused and the question offers the ways out.
  await tab.evaluate(() => window.store.transact((d) => d.update('t6', (r) => ({ ...r, constraint: { type: 'SNLT', date: r.start } })), { origin: 'load' }));
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  const saved = await records(tab);
  const b = await tab.locator('.fs-gantt-bar[data-id="t6"]').boundingBox();
  assert.ok(b, 'the bar of t6 is on screen');
  await tab.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await tab.mouse.down();
  for (let k = 1; k <= 10; k++) await tab.mouse.move(b.x + b.width / 2 + 8 * k, b.y + b.height / 2);
  await tab.mouse.up();
  await tab.locator('[role=alertdialog]').waitFor();

  await tab.evaluate(() => window.gantt.update({ readOnly: true }));
  await frames(tab);
  assert.equal(await tab.locator('[role=alertdialog]').count(), 0, 'the question closed with the option');
  assert.deepEqual(await records(tab), saved, 'no choice was written');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
