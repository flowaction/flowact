// Gantt branch loading on gantt.html?branch: the store holds the projects alone and
// an in-page server answers `loadRows` by the `parent` filter. A flagged summary starts collapsed with a toggle; the
// first expand asks for its children once, by mouse or keyboard, and a row under it says they are loading; they attach
// as collapsed branches of their own. A failure says so and the next expand asks again; a branch collapsed while it
// loads stays collapsed; destroy and a disposed connection ask nothing more. Unloaded summaries draw their stored
// dates. It works grouped, with the input row and with WBS codes. axe finds no serious or critical violation with the
// loading and the failed row shown. Builds the demo into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { phase, project, uniqueTask } from '../src/sample-names.ts';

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
const ROWS = '.fs-grid-body [role=row]:not([hidden])';
const MORE = `${ROWS} .fs-gantt-more`;
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const PHASES = Array.from({ length: 9 }, (_, k) => [phase(k), 'false', '2']);

async function open(fw, extra = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`}?branch&scheduler=0&tasks=200${extra}`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** The grid rows top to bottom: tree text, aria-expanded, aria-level. */
const shown = (tab) =>
  tab.evaluate(
    (sel) =>
      [...document.querySelectorAll(sel)]
        .sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top))
        .map((r) => [r.querySelector('.fs-grid-toggle + span')?.textContent, r.getAttribute('aria-expanded'), r.getAttribute('aria-level')]),
    ROWS,
  );
const labelOf = (tab, name) => tab.locator(`${ROWS} .fs-grid-toggle + span`, { hasText: new RegExp(`^${name.replace('.', '\\.')}$`) });
const toggle = (tab, name) => labelOf(tab, name).locator('xpath=preceding-sibling::*[1]').click();
const requests = (tab) => tab.evaluate(() => window.branchServer.requests.map(({ signal, ...r }) => ({ ...r, aborted: signal.aborted })));
const settled = (tab) => tab.waitForFunction((sel) => !document.querySelector(sel), MORE).then(() => frames(tab));
const asked = (parent, zone) => ({ query: { sort: [], filters: { parent: { kind: 'set', values: [parent] } }, zone }, start: 0, count: 100, aborted: false });

for (const fw of FRAMEWORKS)
  test(`${fw}: expanding a flagged summary loads its children once, by mouse and keyboard; destroy asks nothing more`, { skip }, async () => {
    const tab = await open(fw);
    const zone = await tab.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    assert.deepEqual(await shown(tab), [['Greenhouse retrofit', 'false', '1'], ['Field season logistics', 'false', '1']], 'flagged and childless, collapsed with a toggle');
    assert.deepEqual(await requests(tab), [], 'nothing asked before an expand');

    await tab.evaluate(() => (window.branchServer.delay = 300));
    await toggle(tab, 'Greenhouse retrofit');
    await frames(tab);
    assert.deepEqual(await requests(tab), [asked('p0', zone)], 'one request with the branch id');
    assert.deepEqual(await shown(tab), [['Greenhouse retrofit', 'true', '1'], ['Loading subtasks', null, '2'], ['Field season logistics', 'false', '1']], 'a loading row under it');
    await settled(tab);
    assert.deepEqual(await shown(tab), [['Greenhouse retrofit', 'true', '1'], ...PHASES, ['Field season logistics', 'false', '1']], 'the children attach, flagged ones collapsed');

    await toggle(tab, 'Greenhouse retrofit');
    await frames(tab);
    await toggle(tab, 'Greenhouse retrofit');
    await frames(tab);
    assert.equal((await requests(tab)).length, 1, 'expanding the same branch again asks nothing');
    assert.equal((await shown(tab)).length, 11);

    await tab.evaluate(() => (window.branchServer.delay = 0));
    await labelOf(tab, 'Discovery').click();
    await tab.keyboard.press('Enter');
    await settled(tab);
    assert.deepEqual((await requests(tab)).at(-1), asked('p0.0', zone), 'one level per request');
    assert.deepEqual((await shown(tab)).slice(1, 13).map((r) => r[0]), ['Discovery', ...Array.from({ length: 10 }, (_, k) => uniqueTask(k)), 'Plan']);

    await tab.evaluate(() => (window.branchServer.delay = 300));
    const size = await tab.evaluate(() => window.store.size);
    await toggle(tab, 'Field season logistics');
    await tab.evaluate(() => window.demo.unmount());
    await tab.evaluate(() => new Promise((r) => setTimeout(r, 600)));
    const after = await requests(tab);
    assert.equal(after.length, 3, 'destroy: no request after it');
    assert.equal(after[2].aborted, true, 'destroy aborts the request in flight');
    assert.equal(await tab.evaluate(() => window.store.size), size, 'its answer changes nothing');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('a failed branch says so; the next expand asks again', { skip }, async () => {
  const tab = await open('vanilla');
  await tab.evaluate(() => (window.branchServer.fail = true));
  await toggle(tab, 'Field season logistics');
  await tab.waitForFunction((sel) => document.querySelector(sel)?.textContent === 'Subtasks did not load', MORE);
  assert.deepEqual(await shown(tab), [['Greenhouse retrofit', 'false', '1'], ['Field season logistics', 'true', '1'], ['Subtasks did not load', null, '2']]);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt-live').textContent), 'Subtasks did not load');
  await tab.evaluate(() => (window.branchServer.fail = false));
  await frames(tab);
  assert.equal((await requests(tab)).length, 1, 'no retry while it stays expanded');
  await toggle(tab, 'Field season logistics');
  await toggle(tab, 'Field season logistics');
  await settled(tab);
  assert.deepEqual((await requests(tab)).map((r) => r.query.filters.parent.values[0]), ['p1', 'p1']);
  assert.deepEqual((await shown(tab)).slice(2).map((r) => r[0]), PHASES.map((_, k) => phase(9 + k)));
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a branch collapsed while it loads takes its children and stays collapsed', { skip }, async () => {
  const tab = await open('vanilla');
  await tab.evaluate(() => (window.branchServer.delay = 300));
  await toggle(tab, 'Greenhouse retrofit');
  await toggle(tab, 'Greenhouse retrofit');
  await tab.waitForFunction(() => window.store.size > 2);
  await frames(tab);
  assert.deepEqual(await shown(tab), [['Greenhouse retrofit', 'false', '1'], ['Field season logistics', 'false', '1']]);
  assert.equal(await tab.evaluate(() => window.store.ids().filter((id) => window.store.get(id).parent === 'p0').length), 9);
  await toggle(tab, 'Greenhouse retrofit');
  await frames(tab);
  assert.deepEqual(await shown(tab), [['Greenhouse retrofit', 'true', '1'], ...PHASES, ['Field season logistics', 'false', '1']]);
  assert.equal((await requests(tab)).length, 1);
  await tab.close();
});

test('an unloaded summary draws its stored dates; loaded, the rollup of its children', { skip }, async () => {
  const tab = await open('vanilla');
  const bar = () =>
    tab.evaluate(() => {
      const el = document.querySelector('.fs-gantt-bars [data-id="p1"]');
      const r = window.store.get('p1');
      return [parseFloat(el.style.left) - window.gantt.xOf(r.start), parseFloat(el.style.left) + el.offsetWidth - window.gantt.xOf(r.end)].map((d) => Math.abs(d) < 1);
    });
  assert.deepEqual(await bar(), [true, true], 'stored dates, no children');
  await toggle(tab, 'Field season logistics');
  await settled(tab);
  assert.deepEqual(await bar(), [true, true], 'the phases span the stored dates');
  await tab.close();
});

test('a disposed connection asks nothing', { skip }, async () => {
  const tab = await open('vanilla');
  await tab.evaluate(() => window.connection.dispose());
  await toggle(tab, 'Greenhouse retrofit');
  await tab.evaluate(() => new Promise((r) => setTimeout(r, 100)));
  assert.deepEqual(await requests(tab), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('grouped, with the input row and WBS codes: the loading row sits under its branch with no code', { skip }, async () => {
  const tab = await open('vanilla', '&group');
  assert.deepEqual((await shown(tab)).filter((r) => [project(0), project(1)].includes(r[0])), [['Greenhouse retrofit', 'false', '2'], ['Field season logistics', 'false', '2']], 'the loading row is in its branch group');
  await toggle(tab, 'Greenhouse retrofit');
  await settled(tab);
  assert.equal((await requests(tab)).length, 1);
  await tab.close();

  const both = await open('vanilla', '&create&wbs');
  await both.evaluate(() => (window.branchServer.delay = 300));
  await toggle(both, 'Greenhouse retrofit');
  await frames(both);
  const cells = () =>
    both.evaluate(
      (sel) => [...document.querySelectorAll(sel)].sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top)).map((r) => [r.querySelector('[aria-colindex="1"]').textContent, r.querySelector('[aria-colindex="2"]').textContent.replace(/^[▸▾]/, '')]),
      ROWS,
    );
  assert.deepEqual(await cells(), [['1', 'Greenhouse retrofit'], ['', 'Loading subtasks'], ['2', 'Field season logistics'], ['', 'New task']]);
  await settled(both);
  assert.deepEqual((await cells()).slice(0, 3), [['1', 'Greenhouse retrofit'], ['1.1', 'Discovery'], ['1.2', 'Plan']]);
  assert.deepEqual((await cells()).at(-1), ['', 'New task']);
  assert.deepEqual(both.errors, []);
  await both.close();
});

test('the loading row opens no editor and takes no paste', { skip }, async () => {
  const tab = await open('vanilla', '&create');
  await tab.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await tab.evaluate(() => (window.branchServer.delay = 60_000));
  await toggle(tab, 'Greenhouse retrofit');
  await frames(tab);
  const version = await tab.evaluate(() => window.store.version);
  const editing = () => tab.evaluate(() => !!document.querySelector('.fs-grid-editor'));
  for (const col of ['1', '2']) {
    await tab.locator(`${ROWS}:has(.fs-gantt-more) [aria-colindex="${col}"]`).click();
    for (const key of ['Enter', 'F2', 'x', 'Delete']) {
      await tab.keyboard.press(key);
      assert.equal(await editing(), false, `${key} in column ${col}`);
    }
    await tab.evaluate((t) => navigator.clipboard.writeText(t), 'Pasted\t2026-11-10');
    await tab.keyboard.press('ControlOrMeta+v');
    await frames(tab);
    const said = await tab.evaluate(() => [...document.querySelectorAll('[role=status]')].map((e) => e.textContent));
    assert.ok(said.some((t) => t.startsWith('Pasted 0 cells')), `the paste says it wrote nothing: ${said}`);
  }
  assert.equal(await tab.evaluate(() => window.store.version), version, 'nothing written');
  assert.deepEqual(await tab.evaluate(() => window.created), [], 'the paste made no task either');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation with the loading row and the failed row shown', { skip }, async () => {
  const tab = await open('vanilla');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const run = () => tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  await tab.evaluate(() => (window.branchServer.delay = 60_000));
  await toggle(tab, 'Greenhouse retrofit');
  await frames(tab);
  assert.deepEqual(await run(), [], 'loading');
  await tab.evaluate(() => Object.assign(window.branchServer, { delay: 0, fail: true }));
  await toggle(tab, 'Field season logistics');
  await tab.waitForFunction((sel) => [...document.querySelectorAll(sel)].some((el) => el.textContent === 'Subtasks did not load'), MORE);
  assert.deepEqual(await run(), [], 'failed');
  await tab.close();
});
