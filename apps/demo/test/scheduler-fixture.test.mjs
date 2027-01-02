// Scheduler on test/scheduler-fixture (the agenda, a custom editor that reads a Date and an array back as new objects)
// driven with real keyboard input: a save of new but equal values writes nothing, a focused agenda row that scrolls out
// of a 2,000-event list keeps its event and focus, and deleting the last event leaves focus on the list. Builds the fixture into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('scheduler-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(search = '') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + search);
  await page.waitForFunction(() => window.scheduler && document.querySelector('.fs-sched-agenda-row[data-key]'));
  page.errors = errors;
  return page;
}

const close = async (page) => {
  assert.deepEqual(page.errors, [], 'page errors');
  await page.close();
};

const LIST = '.fs-sched-main [role=list]';
const ROW_A = '.fs-sched-agenda-row[data-key^="a@"]';
const history = (page) => page.evaluate(() => ({ version: window.store.version, canUndo: window.store.canUndo }));
const editorOpen = (page) => page.$('.fs-sched-editor[open]').then((h) => h !== null);
const focused = (page) =>
  page.evaluate((sel) => {
    const a = document.activeElement;
    const list = document.querySelector(sel);
    return { list: a === list, key: a.dataset.key ?? null, scrollTop: list?.scrollTop ?? null };
  }, LIST);
const idOf = (key) => key.slice(0, key.indexOf('@'));
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

test('saving the editor unchanged writes nothing when its draft holds new but equal Date and array values; a real change is one write', { skip }, async () => {
  const page = await open();
  const before = await history(page);
  assert.deepEqual(before, { version: 0, canUndo: false });
  await page.focus(ROW_A);
  await page.keyboard.press('Enter');
  assert.ok(await editorOpen(page));
  await page.click('.fs-sched-editor[open] button:text-is("Save")');
  assert.equal(await editorOpen(page), false, 'the save closes the editor');
  assert.deepEqual(await history(page), before, 'no store write and no undo step');

  await page.focus(ROW_A);
  await page.keyboard.press('Enter');
  await page.fill('.fs-sched-editor[open] [name=title]', 'Design sync');
  await page.click('.fs-sched-editor[open] button:text-is("Save")');
  assert.deepEqual(await history(page), { version: 1, canUndo: true }, 'one write for a changed title');
  const saved = await page.evaluate(() => {
    const r = window.store.get('a');
    return { title: r.title, due: r.due instanceof Date ? r.due.toISOString() : null, owners: r.owners };
  });
  assert.deepEqual(saved, { title: 'Design sync', due: '2026-03-20T00:00:00.000Z', owners: [{ id: 'p1', units: 1 }] });
  await close(page);
});

test('the editor window is as high as its content', { skip }, async () => {
  const page = await open();
  await page.focus(ROW_A);
  await page.keyboard.press('Enter');
  const { height } = await page.locator('.fs-sched-editor[open]').boundingBox();
  assert.ok(height < 400, `the window is ${height} px high`);
  await close(page);
});

test('a custom editor cannot save an end before the start; a record loaded so still takes another title', { skip }, async () => {
  const page = await open();
  await page.focus(ROW_A);
  await page.keyboard.press('Enter');
  const save = () => page.click('.fs-sched-editor[open] button:text-is("Save")');
  const { start, end } = await page.evaluate(() => window.store.get('a'));
  await page.evaluate((end) => void (window.draft = { end }), start - 3_600_000);
  await save();
  assert.ok(await editorOpen(page), 'the editor stays open');
  assert.deepEqual(await page.locator('.fs-sched-editor[open] [role=alert]').allTextContents().then((t) => t.filter(Boolean)), ['End is before the start']);
  assert.deepEqual(await history(page), { version: 0, canUndo: false }, 'nothing is stored');
  await page.evaluate((end) => void (window.draft = { end }), end + 3_600_000);
  await save();
  assert.equal(await page.evaluate(() => window.store.get('a').end), end + 3_600_000);

  // A record the app loaded reversed still takes another title.
  await page.evaluate((end) => {
    window.store.transact((d) => d.update('a', { end }), { origin: 'load' });
    window.draft = undefined;
  }, start - 3_600_000);
  await page.focus(ROW_A);
  await page.keyboard.press('Enter');
  await page.fill('.fs-sched-editor[open] [name=title]', 'Renamed');
  await save();
  assert.equal(await page.evaluate(() => window.store.get('a').title), 'Renamed');
  await close(page);
});

test('agenda of 2,000 events: a focused row scrolled far away keeps its event and focus; a write from elsewhere moves neither; Delete removes that event', { skip }, async () => {
  const page = await open('?events=2000');
  await page.focus('.fs-sched-agenda-row[data-key]');
  const first = (await focused(page)).key;
  assert.ok(first);
  await page.evaluate((sel) => {
    const list = document.querySelector(sel);
    list.scrollTop = 20_000;
    list.dispatchEvent(new Event('scroll'));
  }, LIST);
  await frames(page);
  const far = await focused(page);
  assert.deepEqual({ list: far.list, key: far.key }, { list: false, key: first }, 'focus stays on the row, which still shows its event');
  assert.ok(far.scrollTop > 15_000);

  await page.evaluate((id) => window.store.transact((d) => d.update(id, { title: 'Renamed elsewhere' })), idOf(first));
  await frames(page);
  assert.deepEqual(await focused(page), far, 'a write from elsewhere redraws the agenda without moving focus or scroll');

  await page.keyboard.press('Delete');
  await frames(page);
  assert.equal(await page.evaluate((id) => window.store.get(id) ?? null, idOf(first)), null, 'the focused event is deleted');
  const after = await focused(page);
  assert.ok(after.key && after.key !== first, `focus on the next event: ${after.key}`);
  await close(page);
});

test('deleting the last agenda event leaves focus on the list, which holds the Tab stop', { skip }, async () => {
  const page = await open();
  await page.focus(ROW_A);
  await page.keyboard.press('Delete');
  await frames(page);
  assert.equal(await page.evaluate(() => window.store.get('a') ?? null), null);
  assert.equal((await focused(page)).list, true, 'focus on the list, not the page body');
  assert.equal(await page.$eval(LIST, (e) => e.tabIndex), 0);
  await close(page);
});
