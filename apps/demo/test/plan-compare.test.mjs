// Two versions of a plan on plan-compare.html (`planTable`, `planSpans`, `planRestore`): the changes as rows of a Grid,
// the other version as the baseline of the Gantt, and the way back to all of it or to the selected tasks, by key and by
// pointer, in one undo step and through the automatic schedule. Builds the demo into a temp dir. Needs Chrome
// (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');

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

const ready = (tab) => tab.waitForFunction(() => window.gantt && window.table && document.querySelector('.fs-gantt-bar') && document.querySelector('#changes [role=row]'));
async function open(query = '', width = 1280) {
  const tab = await browser.newPage({ viewport: { width, height: 1000 }, locale: 'en-US' });
  // Strict CSP: no eval, no inline style element, no style attribute.
  await tab.route('**/*', async (r) => {
    if (new URL(r.request().url()).hostname !== '127.0.0.1') return r.abort();
    if (r.request().resourceType() !== 'document') return r.continue();
    const res = await r.fetch();
    return r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': "default-src 'self'; style-src 'self'; script-src 'self'" } });
  });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.exposeFunction('violated', (what) => void tab.errors.push(what));
  await tab.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.violated(`CSP ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}`)));
  await tab.bringToFront();
  await tab.goto(`${base}/plan-compare.html${query}`);
  await ready(tab);
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};
/** The rows on the screen: the level, the name and what happened. */
const rows = (tab) =>
  tab.evaluate(() => [...document.querySelectorAll('#changes [role=row][aria-level]')].map((r) => [Number(r.getAttribute('aria-level')), ...[...r.querySelectorAll('[role=gridcell],[role=rowheader]')].map((c) => c.textContent.trim()).filter(Boolean).slice(0, 2)]));
const plan = (tab) => tab.evaluate(() => JSON.stringify(window.store.ids().map((id) => window.store.get(id))));
const CHANGES = [
  [1, 'Office move', 'Moved'],
  [1, 'Draft the floor plan', 'Moved'],
  [2, 'Duration', 'Changed'],
  [1, 'Order furniture', 'Removed'],
  [1, 'Wire the network', 'Moved'],
  [1, 'Paint the walls twice', 'Moved'],
  [2, 'Name', 'Changed'],
  [2, 'Duration', 'Changed'],
  [2, 'Resource', 'Changed'],
  [1, 'Carry the boxes', 'Moved'],
  [1, 'Get the permit', 'Added'],
];

test('the changes are a tree of rows, and the bars say the other version by its name', { skip }, async () => {
  const tab = await open();
  assert.deepEqual(await rows(tab), CHANGES);
  assert.equal(await tab.locator('#changes [role=treegrid]').count(), 1);
  const draft = tab.locator('.fs-gantt-bar[data-id="draft"]');
  assert.match(await draft.getAttribute('aria-label'), /baseline 2026-11-02 08:00 to 2026-11-04 17:00/);
  // The added task has no bar of the other version, the rest have one each.
  assert.equal(await tab.locator('.fs-gantt-baseline').count(), 5);
  await tab.evaluate(axeSource);
  const found = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  assert.deepEqual(found.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 120)}`), []);
  await close(tab);
});

test('by key alone: to the task of a change, and the selected tasks put back in one undo step', { skip }, async () => {
  const tab = await open();
  const before = await plan(tab);
  await tab.evaluate(() => window.grid.focusCell(1, 1));
  await tab.keyboard.press('ControlOrMeta+Enter');
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), 'draft', 'Ctrl+Enter goes to the bar');
  // The value under a task stands for the task.
  await tab.evaluate(() => window.grid.focusCell(2, 0));
  await tab.keyboard.press('Space');
  assert.equal(await tab.evaluate(() => window.grid.getSelection().ids.length), 1);
  await tab.locator('#some').focus();
  await tab.keyboard.press('Enter');
  await tab.locator('#said').filter({ hasText: /^Put back 1 task$/ }).waitFor();
  assert.equal(await tab.evaluate(() => window.store.get('draft').duration), 3 * 480);
  assert.equal(await tab.evaluate(() => window.store.get('paint').name), 'Paint the walls twice', 'a task that was not chosen keeps its name');
  await tab.locator('#undo').focus();
  await tab.keyboard.press('Enter');
  assert.equal(await plan(tab), before, 'one step');
  await close(tab);
});

test('by pointer: a removed task comes back to its place, and what the schedule moves it to is said', { skip }, async () => {
  const tab = await open();
  await tab.locator('#changes [role=row]').filter({ hasText: 'Order furniture' }).locator('[role=gridcell]').first().click();
  await tab.locator('#some').click();
  // The draft it waits for takes a day more now, so it cannot stand where it did.
  await tab.locator('#said').filter({ hasText: 'Put back 1 task, 1 thing could not be put back' }).waitFor();
  assert.deepEqual(await tab.locator('#left li').allTextContents(), ['Order furniture: the automatic schedule gave other values: Dates']);
  assert.deepEqual(await tab.evaluate(() => window.store.ids()), ['plan', 'draft', 'order', 'wire', 'paint', 'carry', 'permit']);
  await tab.locator('#all').click();
  await tab.waitForFunction(() => window.table.changes.length === 0);
  assert.deepEqual(await tab.locator('#left li').allTextContents(), []);
  assert.deepEqual(JSON.parse(await plan(tab)), await tab.evaluate(() => JSON.parse(JSON.stringify(window.versions[0].records))));
  await close(tab);
});

test('a version is plain data: kept, read back after a reload, and compared with', { skip }, async () => {
  const tab = await open();
  await tab.locator('#keep').click();
  await tab.locator('#said').filter({ hasText: 'Kept as Version 2' }).waitFor();
  assert.deepEqual(await tab.evaluate(() => window.table.rows), [], 'nothing differs from what was just kept');
  await tab.reload();
  await ready(tab);
  assert.deepEqual(await tab.locator('#version option').allTextContents(), ['As agreed', 'Version 2']);
  assert.deepEqual(await rows(tab), CHANGES);
  await tab.locator('#version').selectOption('1');
  assert.deepEqual(await tab.evaluate(() => window.table.rows), []);
  await tab.waitForFunction(() => /baseline 2026-11-02 08:00 to 2026-11-05 17:00/.test(document.querySelector('.fs-gantt-bar[data-id="draft"]').getAttribute('aria-label')));
  await close(tab);
});

test('right to left, in the words of a language pack', { skip }, async () => {
  const tab = await open('?rtl&lang=ko');
  assert.deepEqual((await rows(tab)).slice(0, 4), [[1, 'Office move', '이동됨'], [1, 'Draft the floor plan', '이동됨'], [2, '기간', '변경됨'], [1, 'Order furniture', '삭제됨']]);
  const [name, change] = await tab.evaluate(() => [...document.querySelectorAll('#changes [role=columnheader]')].filter((c) => c.textContent).slice(0, 2).map((c) => c.getBoundingClientRect().left));
  assert.ok(name > change, 'the first column stands at the right');
  await tab.locator('#all').click();
  await tab.locator('#said').filter({ hasText: '작업 7개 되살림' }).waitFor();
  await close(tab);
});
