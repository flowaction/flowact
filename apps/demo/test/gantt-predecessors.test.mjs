// Gantt predecessor text column on gantt.html?preds,
// keyboard only: typed text such as `t2, t3SS+1.5d` saves to the predecessors field alone and shows as written
// text, text that does not read and a link to the task itself keep the editor open with their message and write
// nothing, Escape leaves the cell focused. With ?wbs the text names tasks by WBS code. axe finds no serious or critical
// violation with the editor open on an error. Builds the demo into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw, extra = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`}?preds${extra}&scheduler=0&tasks=200`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Tabs into the task grid, then goes to the last column of display row `row` with arrow keys and End. */
async function reach(tab, row) {
  for (let k = 0; k < 10 && !(await tab.evaluate(() => !!document.activeElement?.closest('.fs-grid'))); k++) await tab.keyboard.press('Tab');
  await tab.keyboard.press('Control+Home');
  for (let k = 0; k < row; k++) await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('End');
  return tab.evaluate(() => {
    const cell = document.activeElement;
    const name = cell.closest('[role=row]').querySelector('.fs-grid-toggle + span').textContent;
    const id = window.store.ids().find((i) => window.store.get(i).name === name);
    return { header: document.querySelector(`[role=columnheader][aria-colindex="${cell.getAttribute('aria-colindex')}"]`).textContent, text: cell.textContent, id };
  });
}

/** The open editor: its text, invalid state, focus, and the texts of its description. */
const editor = (tab) =>
  tab.evaluate(() => {
    const el = document.querySelector('.fs-grid-editor input');
    if (!el) return null;
    const described = (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? '');
    return { value: el.value, invalid: el.getAttribute('aria-invalid'), focused: document.activeElement === el, message: described.join(' ').trim() };
  });

const records = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
const changedKeys = (a, b) =>
  Object.keys({ ...a, ...b }).flatMap((id) => Object.keys({ ...a[id], ...b[id] }).filter((k) => JSON.stringify(a[id]?.[k]) !== JSON.stringify(b[id]?.[k])).map((k) => `${id}.${k}`));

/** Two earlier leaves of `id`'s phase that it does not depend on yet; links only reach back, so neither can close a cycle. */
const sourcesFor = (tab, id) =>
  tab.evaluate((target) => {
    const s = window.store;
    const t = s.get(target);
    const have = new Set((t.preds ?? []).map((p) => p.source));
    const ids = s.ids();
    return ids.slice(0, ids.indexOf(target)).filter((i) => s.get(i).parent === t.parent && s.get(i).kind === 'task' && !have.has(i)).slice(0, 2);
  }, id);

for (const fw of FRAMEWORKS)
  test(`${fw}: typed predecessor text saves the predecessors field alone; bad text and a self link are refused`, { skip }, async () => {
    const tab = await open(fw);
    const at = await reach(tab, 6);
    assert.equal(at.header.replace(/[^A-Za-z]/g, ''), 'Predecessors');
    const [a, b] = await sourcesFor(tab, at.id);
    assert.ok(a && b, `two sources for ${at.id}`);
    const saved = await records(tab);
    const old = saved[at.id].preds ?? [];

    await tab.keyboard.type(`${a}, ${b}ss + 1.5d`);
    assert.deepEqual(await editor(tab), { value: `${a}, ${b}ss + 1.5d`, invalid: null, focused: true, message: '' }, 'a printable key opens the text editor');
    await tab.keyboard.press('Enter');
    await frames(tab);
    const now = await records(tab);
    assert.deepEqual(changedKeys(saved, now), [`${at.id}.preds`], 'the saved diff is the predecessors field alone');
    assert.deepEqual(now[at.id].preds, [{ source: a, type: 'FS' }, { source: b, type: 'SS', lag: 720 }], '1.5d of an 8 hour day is 720 work minutes');
    assert.equal(await editor(tab), null, 'Enter commits and closes the editor');
    assert.equal((await reach(tab, 6)).text, `${a}, ${b}SS+1d 4h`, 'the cell shows the written text');

    const version = await tab.evaluate(() => window.store.version);
    await tab.keyboard.type(`${a}SX`);
    await tab.keyboard.press('Enter');
    await frames(tab);
    assert.deepEqual(await editor(tab), { value: `${a}SX`, invalid: 'true', focused: true, message: `Item 1, ${a}SX: the type is not FS, SS, FF or SF` }, 'the editor stays open with the reason');
    await tab.keyboard.press('Escape');
    await tab.keyboard.type(`${a}, ${at.id}`);
    await tab.keyboard.press('Enter');
    await frames(tab);
    const self = await editor(tab);
    assert.equal(self?.invalid, 'true', 'a link to the task itself keeps the editor open');
    assert.match(self.message, /Not saved: a task cannot link to itself/);
    await tab.keyboard.press('Escape');
    await frames(tab);
    assert.equal(await editor(tab), null);
    assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('role')), 'gridcell', 'Escape leaves the cell focused');
    assert.equal(await tab.evaluate(() => window.store.version), version, 'refused text writes nothing');

    await tab.keyboard.press('Control+z');
    await frames(tab);
    assert.deepEqual((await records(tab))[at.id].preds ?? [], old, 'one undo puts the old predecessors back');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('?wbs: the text names tasks by WBS code', { skip }, async () => {
  const tab = await open('vanilla', '&wbs');
  const at = await reach(tab, 6);
  const [a] = await sourcesFor(tab, at.id);
  const code = await tab.evaluate((id) => {
    const row = [...document.querySelectorAll('.fs-grid-body [role=row]')].find((r) => r.querySelector('.fs-grid-toggle + span')?.textContent === window.store.get(id).name);
    return row?.querySelector('[aria-colindex="1"]').textContent;
  }, a);
  assert.match(code, /^1\.1\.\d+$/);
  await tab.keyboard.type(`${code}FF-2h`);
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual((await records(tab))[at.id].preds, [{ source: a, type: 'FF', lag: -120 }]);
  assert.equal((await reach(tab, 6)).text, `${code}FF-2h`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation with the predecessor editor open on an error', { skip }, async () => {
  const tab = await open('vanilla');
  await reach(tab, 6);
  await tab.keyboard.type('nothing');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal((await editor(tab))?.invalid, 'true');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});
