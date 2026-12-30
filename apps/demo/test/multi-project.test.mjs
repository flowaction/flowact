// Three projects from two local sources in one store, on multi-project.html: Gantt, Scheduler and Grid draw the
// records of both sources, every project keeps its own critical path, an edit over both sources is saved by each in
// its own part, and a refusal takes back only the refusing source's record while the user keeps one undo step.
// Needs Chrome (CHROME_PATH or the macOS default).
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

async function open() {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/multi-project.html`);
  await tab.waitForFunction(() => window.store && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  tab.errors = errors;
  return tab;
}

const names = (tab, selector) => tab.evaluate((s) => [...document.querySelectorAll(s)].map((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').split(',')[0].trim()), selector);

test('both sources load into one store and all three components draw them', { skip }, async () => {
  const tab = await open();
  const ids = await tab.evaluate(() => [...window.store.ids()]);
  assert.equal(ids.length, 15, 'three projects of five records');
  assert.deepEqual([ids.includes('P1t1'), ids.includes('P3t1')], [true, true], 'records of both sources');
  const bars = await names(tab, '#gantt .fs-gantt-bar');
  const events = await names(tab, '#scheduler .fs-sched-ev');
  const rows = await tab.evaluate(() => [...document.querySelectorAll('#grid [role=row] [role=gridcell]:first-child')].map((c) => c.textContent.trim()));
  for (const [what, list] of [['bars', bars], ['events', events], ['rows', rows]]) {
    for (const project of ['P1', 'P2', 'P3']) assert.ok(list.some((t) => t.startsWith(project)), `${what} show ${project} (${list.join(' | ')})`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('each project keeps its own critical path', { skip }, async () => {
  const tab = await open();
  const critical = await names(tab, '#gantt .fs-gantt-bar[data-critical]');
  for (const project of ['P1', 'P2', 'P3']) assert.ok(critical.some((t) => t.startsWith(project)), `${project} has a critical task (${critical.join(' | ')})`);
  assert.ok(!critical.some((t) => t.endsWith('spare')), 'the task its project does not wait for is not critical');
  await tab.close();
});

test('one edit over both sources is saved by each source in its own part', { skip }, async () => {
  const tab = await open();
  await tab.click('#shift');
  await tab.waitForFunction(() => window.saves.alpha.length > 0 && window.saves.beta.length > 0);
  assert.deepEqual(await tab.evaluate(() => window.saves), { alpha: [['P1t1']], beta: [['P3t1']] });
  await tab.close();
});

test('a refused save takes back its own record only, and the user keeps one undo step', { skip }, async () => {
  const tab = await open();
  const start = (id) => tab.evaluate((x) => window.store.get(x).start, id);
  const before = { p1: await start('P1t1'), p3: await start('P3t1') };
  await tab.click('#refuse');
  await tab.click('#shift');
  await tab.waitForFunction(() => window.refused.length > 0);
  assert.equal(await start('P1t1'), before.p1 + 1440, 'the source that took the edit keeps it');
  assert.equal(await start('P3t1'), before.p3, 'the source that refused is back where it was');
  assert.equal(await tab.evaluate(() => window.store.canUndo), true, 'the edit is still one undo step');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual([await start('P1t1'), await start('P3t1')], [before.p1, before.p3], 'undo takes back what is left');
  assert.equal(await tab.evaluate(() => window.store.canUndo), false, 'and it was the only step');
  await tab.close();
});
