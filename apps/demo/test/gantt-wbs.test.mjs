// Gantt WBS code column on gantt.html?wbs: codes follow the hierarchy and store
// order after Alt+arrow row moves and their undo, the saved diff carries no code, header sort, filter, collapse and
// grouping renumber nothing, group rows show no code, the header shows its whole name, and axe finds no serious or
// critical violation. Builds the demo into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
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
  await tab.goto(`${base}/${fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`}?wbs${extra}&scheduler=0&tasks=200`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Codes by task name from the store alone: each record's place among its siblings in store order, from 1, joined by dots. */
const expected = (tab) =>
  tab.evaluate(() => {
    const s = window.store;
    const kids = new Map();
    for (const id of s.ids()) {
      const p = s.get(id).parent ?? null;
      if (!kids.has(p)) kids.set(p, []);
      kids.get(p).push(id);
    }
    const out = {};
    const walk = (p, prefix) => (kids.get(p) ?? []).forEach((id, i) => walk(id, (out[s.get(id).name] = `${prefix}${i + 1}`) + '.'));
    walk(null, '');
    return out;
  });

/** The rows on screen: `[task name, WBS cell text]`, or `['group', its text]` for a group row. */
const shown = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
      .sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top))
      .map((r) => {
        const group = r.querySelector('.fs-grid-group');
        if (group) return ['group', group.title];
        const wbs = r.querySelector('[aria-colindex="1"]');
        return [r.querySelector('.fs-grid-toggle + span').textContent, wbs.textContent];
      }),
  );

async function assertCodes(tab, why) {
  const want = await expected(tab);
  const rows = (await shown(tab)).filter(([name]) => name !== 'group');
  assert.ok(rows.length >= 10, `${why}: ${rows.length} rows`);
  for (const [name, code] of rows) assert.equal(code, want[name], `${why}: ${name}`);
  return Object.fromEntries(rows);
}

const records = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
const changedKeys = (a, b) =>
  Object.keys({ ...a, ...b }).flatMap((id) => Object.keys({ ...a[id], ...b[id] }).filter((k) => JSON.stringify(a[id]?.[k]) !== JSON.stringify(b[id]?.[k])).map((k) => `${id}.${k}`));

for (const fw of FRAMEWORKS)
  test(`${fw}: codes follow row moves and undo, are never saved, and survive sort, filter and collapse`, { skip }, async () => {
    const tab = await open(fw);
    const first = await assertCodes(tab, 'initial');
    assert.deepEqual([first['Greenhouse retrofit'], first['Discovery'], first['Order glazing panels'], first['Site safety walk']], ['1', '1.1', '1.1.3', '1.1.4']);
    const [header, cell] = await tab.evaluate(() => [document.querySelector('[role=columnheader][aria-colindex="1"]').textContent, document.querySelector('.fs-grid-body [aria-colindex="1"]').getAttribute('role')]);
    assert.match(header, /^WBS/);
    assert.equal(cell, 'gridcell', 'the code is a gridcell named by its text');

    const saved = await records(tab);
    const moved = Object.keys(saved).find((id) => saved[id].name === 'Site safety walk');
    await tab.locator('.fs-grid-toggle + span', { hasText: /^Site safety walk$/ }).click();
    await tab.keyboard.press('Alt+ArrowUp');
    await frames(tab);
    let now = await assertCodes(tab, 'sibling reorder');
    assert.deepEqual([now['Site safety walk'], now['Order glazing panels'], now['Pour foundation']], ['1.1.3', '1.1.4', '1.1.5']);
    assert.deepEqual(changedKeys(saved, await records(tab)), [], 'a sibling reorder writes no field, only the store order');
    await tab.keyboard.press('Alt+ArrowLeft');
    await frames(tab);
    now = await assertCodes(tab, 'out of its phase');
    assert.deepEqual([now['Site safety walk'], now['Pour foundation'], now['Plan']], ['1.2', '1.1.4', '1.3']);
    const after = await records(tab);
    assert.deepEqual(changedKeys(saved, after), [`${moved}.parent`], 'the saved diff is the parent alone');
    assert.ok(Object.values(after).every((r) => !('wbs' in r)), 'no record holds a code');

    await tab.evaluate(() => (window.store.undo(), window.store.undo()));
    await frames(tab);
    assert.deepEqual(await assertCodes(tab, 'undo'), first, 'two undos give the first codes back');

    const state = await tab.evaluate(() => window.gantt.getColumnState());
    await tab.evaluate((s) => window.demo.columnState({ ...s, sort: [{ col: 'name', dir: 'asc' }] }), state);
    await frames(tab);
    const sorted = await shown(tab);
    assert.notEqual(sorted[0][0], 'Greenhouse retrofit', 'the rows are sorted');
    await assertCodes(tab, 'header sort');

    await tab.evaluate((s) => window.demo.columnState({ ...s, filters: { name: { kind: 'text', op: 'equals', value: 'Order glazing panels' } } }), state);
    await frames(tab);
    assert.deepEqual(await shown(tab), [['Greenhouse retrofit', '1'], ['Discovery', '1.1'], ['Order glazing panels', '1.1.3']], 'a filtered row keeps its code');

    await tab.evaluate((s) => window.demo.columnState(s), state);
    const phase = Object.keys(saved).find((id) => saved[id].name === 'Discovery');
    await tab.evaluate((id) => window.gantt.setCollapsed(id, true), phase);
    await frames(tab);
    now = await assertCodes(tab, 'collapsed');
    assert.equal(now['Sign-off and freeze'], undefined, 'Discovery collapsed');
    assert.equal(now['Plan'], '1.2');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

for (const fw of FRAMEWORKS)
  test(`${fw}: group rows show no code and tasks keep their hierarchy codes`, { skip }, async () => {
    const tab = await open(fw, '&group');
    const rows = await shown(tab);
    assert.match(rows[0][1], /^Team 0 /, 'a group row first, its text the group label');
    await assertCodes(tab, 'grouped');
    await tab.locator('.fs-grid-body [role=row]:not([hidden]) .fs-grid-group').first().click();
    await tab.keyboard.press('Enter');
    await frames(tab);
    const [team0, team1, project] = await shown(tab);
    assert.deepEqual([team0[0], team1[1].slice(0, 7), project], ['group', 'Team 1 ', ['Field season logistics', '2']], 'Team 0 collapsed: Team 1 opens with Field season logistics, still 2');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('the WBS cell takes no typing, paste or fill; a paste over it and the Task cell writes the name alone', { skip }, async () => {
  // ?create gives the Task column a `set`, so the paste has one writable cell beside the code.
  const tab = await open('vanilla', '&create');
  await tab.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const records = () => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, JSON.stringify(window.store.get(id))])));
  const saved = await records(tab);
  const version = await tab.evaluate(() => window.store.version);
  const cell = tab.locator('.fs-grid-body [role=row][aria-rowindex="4"] [aria-colindex="1"]');
  const editor = () => tab.evaluate(() => document.querySelector('.fs-grid-editor') !== null);
  for (const key of ['Enter', 'F2', '9']) {
    await cell.click();
    await tab.keyboard.press(key);
    assert.equal(await editor(), false, `${key} opens no editor on the code`);
    await tab.keyboard.press('Escape');
  }
  await cell.click();
  await tab.evaluate(() => navigator.clipboard.writeText('9.9'));
  await tab.keyboard.press('ControlOrMeta+v');
  await tab.keyboard.press('ControlOrMeta+d');
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.store.version), version, 'a paste and a fill write no code');
  const id = await tab.evaluate(() => window.store.ids()[2]);
  await cell.click();
  await tab.evaluate(() => navigator.clipboard.writeText('9.9\tRenamed'));
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  const now = await records(tab);
  const changed = Object.keys(now).filter((k) => now[k] !== saved[k]);
  assert.deepEqual(changed, [id], 'one record');
  assert.deepEqual(JSON.parse(now[id]), { ...JSON.parse(saved[id]), name: 'Renamed' }, 'the name alone, no code field');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the WBS column header shows its whole name at the default width', { skip }, async () => {
  const tab = await open('vanilla');
  const got = await tab.evaluate(() => {
    const label = document.querySelector('.fs-gantt-left [role=columnheader] .fs-grid-label');
    const text = document.createRange();
    text.selectNodeContents(label);
    return { name: label.textContent, text: text.getBoundingClientRect().width, room: label.getBoundingClientRect().width };
  });
  assert.equal(got.name, 'WBS');
  assert.ok(got.text <= got.room, `"${got.name}" needs ${got.text}px, its label box is ${got.room}px`);
  await tab.close();
});

test('axe finds no serious or critical violation with the WBS column', { skip }, async () => {
  const tab = await open('vanilla');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});
