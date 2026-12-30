// Gantt input row on gantt.html?create&format=iso, keyboard only: the row under the
// last task is no store record and has no bar, the cells typed into it reach `create` alone and the saved record holds
// those fields in the store's format with no made-up dates, focus moves to the new task's row, Escape, an empty commit
// and a refusing `create` write nothing, and one undo removes the task. It stays last under sort, is filtered like an
// empty record, is off when grouped or read-only, shows no WBS code, and takes predecessor text and decimal work.
// axe finds no serious or critical violation with it focused and editing. Builds the demo into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { sections, typeSections } from './native-sections.mjs';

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
  await tab.goto(`${base}/${fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`}?create&format=iso&tasks=200${extra}`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Tabs into the task grid and goes to the last row, the input row when it is shown, in its first column. */
async function toLastRow(tab) {
  for (let k = 0; k < 10 && !(await tab.evaluate(() => !!document.activeElement?.closest('.fs-grid'))); k++) await tab.keyboard.press('Tab');
  await tab.keyboard.press('Control+End');
  await tab.keyboard.press('Home');
  await frames(tab);
}

/** The focused grid cell: its column header, its row's tree text, and whether that row is the last one. */
const focused = (tab) =>
  tab.evaluate(() => {
    const cell = document.activeElement;
    const row = cell.closest('[role=row]');
    const rows = document.querySelector('.fs-grid').getAttribute('aria-rowcount');
    return {
      role: cell.getAttribute('role'),
      header: document.querySelector(`[role=columnheader][aria-colindex="${cell.getAttribute('aria-colindex')}"]`).textContent.replace(/[^A-Za-z]/g, ''),
      task: row.querySelector('.fs-grid-toggle + span')?.textContent,
      last: row.getAttribute('aria-rowindex') === rows,
    };
  });

/** The last grid row's cell texts, or null when the last row is a task. */
const inputRow = (tab) =>
  tab.evaluate(() => {
    const rows = document.querySelector('.fs-grid').getAttribute('aria-rowcount');
    const row = document.querySelector(`.fs-grid-body [role=row][aria-rowindex="${rows}"]`);
    if (!row?.querySelector('.fs-gantt-new')) return null;
    return [...row.querySelectorAll('[role=gridcell]')].map((c) => c.textContent);
  });

const editor = (tab) => tab.evaluate(() => (document.querySelector('.fs-grid-editor input') ? document.activeElement === document.querySelector('.fs-grid-editor input') : null));
const records = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
const changedKeys = (a, b) =>
  Object.keys({ ...a, ...b }).flatMap((id) => Object.keys({ ...a[id], ...b[id] }).filter((k) => JSON.stringify(a[id]?.[k]) !== JSON.stringify(b[id]?.[k])).map((k) => `${id}.${k}`));
const created = (tab) => tab.evaluate(() => window.created);
/** Every drawn bar's task is in the store: the input row draws none. */
const barsAreTasks = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bars [data-id]')].every((el) => window.store.get(el.dataset.id) !== undefined));

for (const fw of FRAMEWORKS)
  test(`${fw}: typed cells of the input row make one task with those fields alone, by keyboard`, { skip }, async () => {
    const tab = await open(fw);
    const saved = await records(tab);
    assert.equal(Object.keys(saved).length, 200, 'the input row is no store record');
    await toLastRow(tab);
    assert.deepEqual(await focused(tab), { role: 'gridcell', header: 'Task', task: 'New task', last: true }, 'the input row is the last row');
    assert.deepEqual((await inputRow(tab)).slice(1).filter(Boolean), [], 'no dates read on the input row');
    assert.ok(await barsAreTasks(tab), 'no bar for the input row');

    await tab.keyboard.press('ArrowUp');
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.type('Typed');
    assert.equal(await editor(tab), true, 'a printable key opens the editor');
    await tab.keyboard.press('Enter');
    await frames(tab);
    assert.deepEqual(await created(tab), [{ name: 'Typed' }], 'create gets the typed field alone');
    let now = await records(tab);
    assert.deepEqual(changedKeys(saved, now), ['new1.id', 'new1.kind', 'new1.name'], 'the saved diff is the one new record');
    assert.deepEqual(now.new1, { id: 'new1', kind: 'task', name: 'Typed' }, 'typed name and the defaults of create, no dates');
    assert.deepEqual(await focused(tab), { role: 'gridcell', header: 'Task', task: 'Typed', last: false }, 'focus on the new task, same column');
    assert.equal((await inputRow(tab))[0], 'New task', 'the input row is empty and last again');

    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.type('Second');
    await tab.keyboard.press('Tab');
    await frames(tab);
    assert.deepEqual(await focused(tab), { role: 'gridcell', header: 'Start', task: 'Second', last: false }, 'Tab goes to the next cell of the new task');

    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    assert.equal(await editor(tab), true, 'Enter opens the editor');
    await typeSections(tab, sections('11092026', '0900'), 'ArrowRight');
    await tab.keyboard.press('Enter');
    await frames(tab);
    now = await records(tab);
    assert.deepEqual((await created(tab)).at(-1), { start: '2026-11-09T09:00:00+09:00' });
    assert.deepEqual(now.new3, { id: 'new3', kind: 'task', start: '2026-11-09T09:00:00+09:00' }, 'the start alone, no length or end made up');
    assert.match(now.t3.start, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+09:00$/, 'the start is written as the store reads it');
    assert.deepEqual(changedKeys(saved, now).filter((k) => !k.startsWith('new')), [], 'no other record changed');
    assert.ok(await barsAreTasks(tab));

    const version = await tab.evaluate(() => window.store.version);
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Home');
    await tab.keyboard.type('X');
    await tab.keyboard.press('Escape');
    await tab.keyboard.press('Enter');
    assert.equal(await editor(tab), true);
    await tab.keyboard.press('Enter');
    await frames(tab);
    assert.equal(await tab.evaluate(() => window.store.version), version, 'Escape and an empty commit write nothing');
    assert.equal((await created(tab)).length, 3, 'create is not called');
    await tab.keyboard.type('Refused');
    await tab.keyboard.press('Enter');
    await frames(tab);
    assert.deepEqual((await created(tab)).at(-1), { name: 'Refused' });
    assert.equal(await tab.evaluate(() => window.store.version), version, 'a null from create writes nothing');
    assert.equal(await editor(tab), null);

    await tab.keyboard.press('Control+z');
    await frames(tab);
    now = await records(tab);
    assert.equal(now.new3, undefined, 'one undo removes the task');
    assert.deepEqual(Object.keys(now).length, 202);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('the input row is never selected, so Ctrl/Cmd+A counts the tasks alone and a click selects nothing', { skip }, async () => {
  const tab = await open('vanilla');
  const said = () => tab.evaluate(() => [...document.querySelectorAll('[role=status]')].map((e) => e.textContent));
  const inputSelected = () => tab.evaluate(() => document.querySelector('.fs-grid-body [role=row]:has(.fs-gantt-new)').getAttribute('aria-selected'));
  await toLastRow(tab);
  await tab.keyboard.press('ControlOrMeta+a');
  await frames(tab);
  const all = await said();
  assert.ok(all.includes('200 rows selected'), `the 200 tasks, not the input row: ${all}`);
  assert.equal(await inputSelected(), 'false');
  await tab.locator('.fs-grid-body [role=row] .fs-gantt-new').click();
  await frames(tab);
  assert.equal(await inputSelected(), 'false', 'a click on the input row does not select it');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-grid-body [role=row][aria-selected=true]')].length), 0);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a click on another row while typing in the input row commits the task, and focus stays where the click went', { skip }, async () => {
  const tab = await open('vanilla');
  const saved = await records(tab);
  await toLastRow(tab);
  await tab.keyboard.type('Clicked');
  assert.equal(await editor(tab), true);
  const rows = Number(await tab.locator('.fs-grid').getAttribute('aria-rowcount'));
  const target = tab.locator(`.fs-grid-body [role=row][aria-rowindex="${rows - 3}"] [aria-colindex="1"]`);
  const name = await target.textContent();
  await target.click();
  await frames(tab);
  assert.deepEqual(await created(tab), [{ name: 'Clicked' }], 'the blur commits the typed name alone');
  assert.deepEqual(changedKeys(saved, await records(tab)), ['new1.id', 'new1.kind', 'new1.name']);
  assert.equal(await editor(tab), null, 'no editor left open');
  assert.deepEqual(await focused(tab), { role: 'gridcell', header: 'Task', task: name, last: false }, 'the clicked cell keeps focus');
  assert.equal((await inputRow(tab))[0], 'New task', 'the input row is empty again');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the input row stays last under sort and is filtered like an empty record', { skip }, async () => {
  const tab = await open('vanilla');
  const state = await tab.evaluate(() => window.gantt.getColumnState());
  for (const sort of [{ col: 'name', dir: 'asc' }, { col: 'name', dir: 'desc' }, { col: 'start', dir: 'asc' }, { col: 'start', dir: 'desc' }]) {
    await tab.evaluate((s) => window.demo.columnState(s), { ...state, sort: [sort] });
    await toLastRow(tab);
    assert.equal((await focused(tab)).task, 'New task', `${sort.col} ${sort.dir}`);
  }
  await tab.evaluate((s) => window.demo.columnState(s), { ...state, filters: { name: { kind: 'text', op: 'contains', value: 'job' } } });
  await toLastRow(tab);
  assert.match((await focused(tab)).task, /job/, 'a filter an empty record fails hides the input row');
  await tab.evaluate((s) => window.demo.columnState(s), state);
  await toLastRow(tab);
  assert.equal((await focused(tab)).task, 'New task');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const extra of ['&group', '&readonly'])
  test(`${extra.slice(1)}: no input row`, { skip }, async () => {
    const tab = await open('vanilla', extra);
    await toLastRow(tab);
    assert.equal(await inputRow(tab), null);
    assert.notEqual((await focused(tab)).task, 'New task');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('?wbs&preds&decimal=d&hide: no WBS code on the input row; predecessor text and decimal work make tasks of that field alone', { skip }, async () => {
  const tab = await open('vanilla', '&wbs&preds&decimal=d&hide');
  await toLastRow(tab);
  const cells = await inputRow(tab);
  assert.deepEqual([cells[0], cells[1]], ['', 'New task'], 'the input row shows no code');
  const saved = await records(tab);
  await tab.keyboard.press('End');
  assert.equal((await focused(tab)).header, 'Predecessors');
  await tab.keyboard.type('1.1.2');
  await tab.keyboard.press('Enter');
  await frames(tab);
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowLeft');
  assert.equal((await focused(tab)).header, 'Work');
  await tab.keyboard.type('1.5d');
  assert.equal(await editor(tab), true, '#491: typing on a duration cell opens its editor');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const now = await records(tab);
  assert.deepEqual(await created(tab), [{ preds: [{ source: 't3', type: 'FS' }] }, { duration: 720 }]);
  assert.deepEqual([now.new1, now.new2], [{ id: 'new1', kind: 'task', preds: [{ source: 't3', type: 'FS' }] }, { id: 'new2', kind: 'task', duration: 720 }], 'work alone, no start made up');
  assert.deepEqual(changedKeys(saved, now).filter((k) => !k.startsWith('new')), []);
  const codes = await tab.evaluate(() =>
    [...document.querySelectorAll('.fs-grid-body [role=row]')].sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top)).slice(-3).map((r) => [r.querySelector('[aria-colindex="1"]').textContent, r.querySelector('[aria-colindex="6"]').textContent]),
  );
  const roots = await tab.evaluate(() => window.store.ids().filter((id) => window.store.get(id).parent === undefined).length);
  assert.deepEqual(codes, [[String(roots - 1), ''], [String(roots), '1.5d'], ['', '']], 'the new tasks are numbered as the last roots; the work cell reads 1.5d');
  assert.ok(await barsAreTasks(tab));
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation with the input row focused and editing', { skip }, async () => {
  const tab = await open('vanilla');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const run = () => tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  await toLastRow(tab);
  assert.deepEqual(await run(), [], 'input row focused');
  await tab.keyboard.type('Ax');
  assert.deepEqual(await run(), [], 'input row editing');
  await tab.close();
});
