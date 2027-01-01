// Copy, cut, paste and duplicate of Gantt tasks (`GanttOptions.clipboard`, `createCopy`) on gantt.html?clip: by key on
// the bars and in the table, and by method. The tasks under a copied one and the links between the copies come along,
// links to other tasks do not, dates come from the schedule in the same transaction, one undo takes all of it back,
// a cut moves the records themselves, cells still copy and paste as text, and `readOnly`, `canDrop` and a null
// `createCopy` refuse with a reason. Right to left, the live region, and the option through each wrapper too.
// Builds the demo into a temp dir. Needs Chrome.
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
async function open(extra = '', page = 'gantt', clip = 'clip&') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}.html?${clip}tasks=40${extra}`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate(() => {
    window.commits = 0;
    window.store.subscribe(() => void window.commits++);
  });
  await frames(tab);
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};
/** The Gantt's own live region, beside the one of its task grid. */
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-gantt-live').textContent.replace(/\u200b/g, ''));
const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
const commits = (tab) => tab.evaluate(() => window.commits);
const task = (all, id) => all.find((r) => r.id === id);
const select = (tab, ...ids) => tab.evaluate((l) => window.gantt.setSelection(l), ids);
const focusBar = (tab, id) => tab.evaluate((i) => window.gantt.focusBar(i), id);
/** Puts the focus on the first cell of the row of task `id`. */
const focusRow = async (tab, name) => {
  await tab.evaluate((n) => {
    const row = [...document.querySelectorAll('.fs-grid-body [role=row]')].find((r) => r.querySelector('.fs-grid-toggle + span, [role=gridcell]')?.textContent === n);
    row.querySelector('[role=gridcell]').focus();
  }, name);
  await frames(tab);
};
const focusedText = (tab) => tab.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent);

test('on the bars: a copy of linked tasks pastes after the focused one, scheduled, in one undo step', { skip }, async () => {
  const tab = await open();
  const was = await records(tab);
  await select(tab, 't25', 't31', 't32');
  await focusBar(tab, 't31');
  await tab.keyboard.press('ControlOrMeta+c');
  assert.equal(await live(tab), 'Copied 3 tasks');
  assert.equal(await commits(tab), 0, 'a copy writes nothing');
  await focusBar(tab, 't15');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  const all = await records(tab);
  assert.match(await live(tab), /^Pasted 3 tasks, 3 links/);
  assert.equal(await commits(tab), 1);
  const made = all.filter((r) => r.id.startsWith('copy'));
  assert.deepEqual(made.map((r) => [r.id, r.name, r.parent]), [['copy1', 'Fix flaky upload test copy', 'p0.1'], ['copy2', 'Collect feedback copy', 'p0.1'], ['copy3', 'Write changelog copy', 'p0.1']]);
  assert.deepEqual(made.map((r) => r.preds.map((p) => `${p.source}${p.type}`)), [[], ['copy1FS'], ['copy1FS', 'copy2FS']], 'links between the copies alone');
  assert.ok(made[1].start >= made[0].end && made[2].start >= made[1].end);
  assert.ok(task(was, 'p0.1').end < made[2].end && task(all, 'p0.1').end === made[2].end, 'the schedule ran in the same transaction: the summary spans the copies');
  assert.deepEqual(all.map((r) => r.id).slice(all.findIndex((r) => r.id === 't15')).slice(0, 5), ['t15', 'copy1', 'copy2', 'copy3', 't16']);
  assert.match(await focusedText(tab), /^Write changelog copy/, 'the focus is on the last copy');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  assert.equal((await records(tab)).filter((r) => r.id.startsWith('copy')).length, 6, 'a second paste');
  await tab.evaluate(() => void (window.store.undo(), window.store.undo()));
  assert.deepEqual(await records(tab), was);
  await close(tab);
});

test('a summary brings everything under it, and the links from its tasks to others stay behind', { skip }, async () => {
  const tab = await open();
  const before = await records(tab);
  await select(tab, 'p0.1', 't15');
  assert.equal(await tab.evaluate(() => window.gantt.copyTasks()), 11, 'a task under a copied summary is taken once');
  assert.equal(await tab.evaluate(() => window.gantt.pasteTasks({ id: 'p0.2', place: 'into' })), 11);
  await frames(tab);
  const all = await records(tab);
  const made = all.filter((r) => r.id.startsWith('copy'));
  assert.deepEqual(made.map((r) => r.parent), ['p0.2', ...Array(10).fill('copy1')]);
  const inner = before.filter((r) => r.parent === 'p0.1').flatMap((r) => (r.preds ?? []).filter((p) => task(before, p.source).parent === 'p0.1'));
  assert.equal(made.flatMap((r) => r.preds ?? []).length, inner.length);
  assert.ok(made.flatMap((r) => r.preds ?? []).every((p) => p.source.startsWith('copy')));
  assert.ok((await live(tab)).startsWith(`Pasted 11 tasks, ${inner.length} links`));
  assert.ok(all.findIndex((r) => r.id === 'copy1') < all.findIndex((r) => r.id === 't24'), 'it is the first child');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), before);

  assert.equal(await tab.evaluate(() => window.gantt.duplicateTasks(['p0.0'])), 11);
  const twice = await records(tab);
  const rows = twice.filter((r) => r.parent === 'p0').map((r) => r.name);
  assert.deepEqual(rows.slice(0, 3), ['Discovery', 'Discovery copy', 'Plan'], 'a duplicate goes after its original');
  await tab.evaluate(() => window.store.undo());
  assert.equal(await tab.evaluate(() => window.gantt.pasteTasks({ id: 't2', place: 'before' })), 11, 'a duplicate leaves the clipboard as it was');
  await close(tab);
});

test('a cut waits for the paste, which moves the tasks with their links and their ids', { skip }, async () => {
  const tab = await open();
  const was = await records(tab);
  await select(tab, 't7', 't3');
  await focusBar(tab, 't7');
  await tab.keyboard.press('ControlOrMeta+x');
  await frames(tab);
  assert.equal(await live(tab), 'Cut 2 tasks. Paste moves them');
  assert.equal(await commits(tab), 0);
  assert.deepEqual(await tab.$$eval('.fs-gantt-bar[data-cut]', (l) => l.map((b) => b.dataset.id).sort()), ['t3', 't7']);
  await focusBar(tab, 't15');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  const all = await records(tab);
  assert.match(await live(tab), /^Pasted 2 tasks/);
  assert.equal(await commits(tab), 1);
  assert.deepEqual(all.filter((r) => r.parent === 'p0.1').map((r) => r.id).slice(0, 5), ['t13', 't14', 't15', 't3', 't7']);
  assert.deepEqual(task(all, 't7').preds, task(was, 't7').preds, 'a moved task keeps every link');
  assert.equal(await tab.$$eval('.fs-gantt-bar[data-cut]', (l) => l.length), 0);
  await tab.keyboard.press('ControlOrMeta+v');
  assert.equal(await live(tab), 'Nothing to paste', 'a cut pastes once');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), was);

  await tab.evaluate(() => window.gantt.copyTasks({ ids: ['p0.0'], cut: true }));
  const n = await commits(tab);
  assert.equal(await tab.evaluate(() => window.gantt.pasteTasks({ id: 't4', place: 'after' })), 0);
  assert.match(await live(tab), /Not saved|cannot|itself|under/i, 'a summary does not go into itself');
  assert.equal(await commits(tab), n);

  await tab.evaluate(() => void (window.gantt.copyTasks({ ids: ['p0.3'], cut: true }), window.store.transact((d) => window.store.ids().filter((id) => id === 'p0.3' || window.store.get(id).parent === 'p0.3').forEach((id) => d.remove(id)))));
  assert.equal(await tab.evaluate(() => window.gantt.pasteTasks({ id: 't4', place: 'after' })), 0);
  assert.equal(await live(tab), 'Nothing to paste', 'the cut tasks are gone');
  await close(tab);
});

test('in the table: cells copy and paste as text as before, and selected rows also bring their tasks', { skip }, async () => {
  const text = async (clip) => {
    const tab = await open('', 'gantt', clip);
    await tab.evaluate(() => document.addEventListener('copy', (e) => (window.copiedText = e.clipboardData.getData('text/plain'))));
    await focusRow(tab, 'Load test');
    await tab.keyboard.press('ControlOrMeta+c');
    const cell = await tab.evaluate(() => window.copiedText);
    await select(tab, 't26', 't27');
    await tab.keyboard.press('ControlOrMeta+c');
    return [tab, cell, await tab.evaluate(() => window.copiedText)];
  };
  const [plain, ...before] = await text('');
  await close(plain);
  const [tab, ...now] = await text('clip&');
  assert.deepEqual(now, before, 'the same text with the option');
  assert.equal(now[0], 'Load test');
  assert.equal(now[1].split('\n').length, 2);
  assert.equal(await live(tab), 'Copied 2 tasks');
  await focusRow(tab, 'Parse source rows');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  const all = await records(tab);
  assert.deepEqual(all.filter((r) => r.id.startsWith('copy')).map((r) => [r.name, r.parent]), [['Load test copy', 'p0.1'], ['Draft spec copy', 'p0.1']]);
  assert.match(await focusedText(tab), /Draft spec copy/);
  assert.equal(await commits(tab), 1);
  await tab.evaluate(() => window.store.undo());

  // With no row selected it is the cell alone, and the tasks copied before are not what the next paste brings.
  await select(tab);
  await focusRow(tab, 'Load test');
  await tab.keyboard.press('ControlOrMeta+c');
  const n = await commits(tab);
  await focusRow(tab, 'Parse source rows');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  assert.equal(await commits(tab), n, 'no task was pasted: the text went to the cell, which takes none');

  // A cut in the table is of the focused row's task.
  await tab.keyboard.press('ControlOrMeta+x');
  assert.equal(await live(tab), 'Cut 1 task. Paste moves it');
  await focusRow(tab, 'Draft spec');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  assert.equal(task(await records(tab), 't19').parent, 'p0.2');
  await close(tab);
});

test('refusals: a whole-view and a per-task lock, canDrop, a null createCopy, and nothing copied', { skip }, async () => {
  const none = await open();
  await focusBar(none, 't15');
  await none.evaluate(() => window.gantt.pasteTasks());
  assert.equal(await live(none), 'Nothing to paste');
  await close(none);

  const shut = await open('&readonly');
  await focusBar(shut, 't15');
  await shut.keyboard.press('ControlOrMeta+c');
  assert.equal(await live(shut), 'Copied 1 task', 'a read-only task is copied');
  await shut.keyboard.press('ControlOrMeta+v');
  assert.equal(await live(shut), 'Inspect is read only');
  await shut.keyboard.press('ControlOrMeta+x');
  assert.equal(await shut.evaluate(() => window.gantt.pasteTasks()), 0);
  assert.equal(await commits(shut), 0);
  await close(shut);

  const one = await open('&lock=t15');
  await focusBar(one, 't15');
  await one.keyboard.press('ControlOrMeta+x');
  assert.equal(await live(one), 'Inspect is read only');
  await select(one, 't15', 't16');
  await focusBar(one, 't16');
  await one.keyboard.press('ControlOrMeta+x');
  assert.equal(await live(one), 'Cut 1 task. Paste moves it', 'the open one alone');
  await close(one);

  const drop = await open('&noparent&nocopy=t16');
  const was = await records(drop);
  for (const cut of [false, true]) {
    await drop.evaluate((cut) => window.gantt.copyTasks({ ids: ['t15'], cut }), cut);
    assert.equal(await drop.evaluate(() => window.gantt.pasteTasks({ id: 't25', place: 'after' })), 0);
    assert.equal(await live(drop), 'Inspect cannot go here');
  }
  await drop.evaluate(() => window.gantt.copyTasks({ ids: ['t15', 't16'] }));
  assert.equal(await drop.evaluate(() => window.gantt.pasteTasks({ id: 'p0', place: 'after' })), 0);
  assert.equal(await live(drop), 'Collect field list cannot go here', 'one refused task pastes none');
  assert.deepEqual(await records(drop), was);
  await close(drop);
});

test('without the option the keys and the methods do nothing to tasks', { skip }, async () => {
  const tab = await open('', 'gantt', '');
  await focusBar(tab, 't15');
  await tab.keyboard.press('ControlOrMeta+c');
  await tab.keyboard.press('ControlOrMeta+v');
  assert.deepEqual(await tab.evaluate(() => [window.gantt.copyTasks(), window.gantt.pasteTasks(), window.gantt.duplicateTasks()]), [0, 0, 0]);
  assert.equal(await commits(tab), 0);
  await close(tab);
});

test('right to left the keys do the same', { skip }, async () => {
  const tab = await open('&rtl');
  await focusBar(tab, 't31');
  await tab.keyboard.press('ControlOrMeta+c');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  assert.match(await focusedText(tab), /^Collect feedback copy/);
  await close(tab);
});

for (const page of ['react', 'vue', 'svelte', 'angular']) {
  test(`${page}: clipboard and createCopy reach the Gantt`, { skip }, async () => {
    const tab = await open('', `gantt-${page}`);
    await focusBar(tab, 't31');
    await tab.keyboard.press('ControlOrMeta+c');
    await tab.keyboard.press('ControlOrMeta+v');
    await frames(tab);
    assert.equal(task(await records(tab), 'copy1')?.parent, 'p0.2');
    assert.equal(await tab.evaluate(() => window.gantt.duplicateTasks(['t31'])), 1);
    await close(tab);
  });
}
