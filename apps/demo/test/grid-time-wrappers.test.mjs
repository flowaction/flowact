// One time column scenario on grid-time.html, which uses
// grid-time-setup.ts. The browser runs in Asia/Seoul and the grid's zone is America/Los_Angeles. The page must
// show the cell text in that zone and store the values after the same edits. A `zone` prop change on the
// React, Vue, Angular, and Svelte pages must show and write the times in the new zone, with one grid, and a `timeEditorMessages` prop change must show
// its texts in the next time cell editor.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

const fixture = JSON.parse(readFileSync(new URL('../../../fixtures/contracts/jira/issues.json', import.meta.url), 'utf8')).issues;
const HEAD = 2;
const ORDER = ['key', 'summary', 'start', 'due', 'created', 'resolved'];
// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];
const pageOf = (fw) => (fw === 'vanilla' ? 'grid-time.html' : `grid-time-${fw}.html`);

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

async function open(fw) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${pageOf(fw)}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const records = (tab) => tab.evaluate(() => JSON.parse(JSON.stringify(window.store.ids().map((id) => window.store.get(id)))));
const text = (tab, row, col) => tab.evaluate(([i, d]) => document.querySelector(`.fs-grid-body [aria-rowindex="${i}"] [aria-colindex="${d}"]`).textContent, [row + 1 + HEAD, ORDER.indexOf(col) + 1]);
/** Every shown body row as its cell text, in column order. */
const cells = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
      .sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'))
      .map((r) => [...r.querySelectorAll('[role=gridcell]')].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex')).map((c) => c.textContent)),
  );
/** Opens the editor on a cell with Enter, fills `value`, and commits with Enter. Returns the editor's input type and starting value. */
async function edit(tab, row, col, value) {
  await tab.evaluate(([row, d]) => window.grid.focusCell(row, d), [row, ORDER.indexOf(col)]);
  await frames(tab);
  await tab.keyboard.press('Enter');
  const input = await tab.evaluate(() => {
    const el = document.querySelector('.fs-grid-editor input');
    return { type: el.type, value: el.value };
  });
  await tab.locator('.fs-grid-editor input').fill(value);
  await tab.keyboard.press('Enter');
  await frames(tab);
  return input;
}

test('the vanilla page shows the same time cells in the grid zone and stores the same values after the same edits', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(fw);
    const run = { cells: await cells(tab) };
    run.dueEditor = await edit(tab, 0, 'due', '2026-12-24');
    run.createdEditor = await edit(tab, 0, 'created', '2026-10-06T01:12:40');
    run.edited = { due: await text(tab, 0, 'due'), created: await text(tab, 0, 'created') };
    const stored = await records(tab);
    run.stored = stored[0];
    assert.deepEqual(stored.slice(1), fixture.slice(1), `${fw}: records not edited round-trip unchanged`);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.done();
  }
  const v = runs.vanilla;
  assert.ok(v.cells.length >= 10, `${v.cells.length} rows shown`);
  assert.deepEqual(v.cells[0].slice(3, 5), ['2026-12-18', '2026-10-05 01:12:40'], '+0100 shown in Los Angeles (PDT), not in the browser zone');
  assert.deepEqual([v.dueEditor, v.createdEditor], [
    { type: 'date', value: '2026-12-18' },
    { type: 'datetime-local', value: '2026-10-05T01:12:40' },
  ]);
  assert.deepEqual(v.edited, { due: '2026-12-24', created: '2026-10-06 01:12:40' });
  assert.deepEqual(v.stored, { ...fixture[0], fields: { ...fixture[0].fields, duedate: '2026-12-24', created: '2026-10-06T01:12:40.118-0700' } });
});

for (const fw of WRAPPERS) {
  test(`${fw}: a new zone prop shows and writes the times in that zone, with one grid`, { skip }, async () => {
    const tab = await open(fw);
    assert.equal(await text(tab, 0, 'created'), '2026-10-05 01:12:40');
    await tab.evaluate(() => window.demo.zone('Asia/Tokyo'));
    await frames(tab);
    assert.equal(await text(tab, 0, 'created'), '2026-10-05 17:12:40', 'the same instant in Tokyo');
    assert.equal(await text(tab, 0, 'due'), '2026-12-18', 'a date-only value reads the same in every zone');
    assert.deepEqual(await edit(tab, 0, 'created', '2026-10-06T17:12:40'), { type: 'datetime-local', value: '2026-10-05T17:12:40' });
    assert.equal((await records(tab))[0].fields.created, '2026-10-06T17:12:40.118+0900', 'written with the Tokyo offset');
    assert.equal(await tab.$$eval('.fs-grid', (g) => g.length), 1, 'one grid');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });

  test(`${fw}: a new timeEditorMessages prop shows its texts in the next time cell editor, with one grid`, { skip }, async () => {
    const tab = await open(fw);
    const zoneText = async () => {
      await tab.evaluate((d) => window.grid.focusCell(0, d), ORDER.indexOf('created'));
      await tab.keyboard.press('Enter');
      const shown = await tab.textContent('.fs-grid-editor .fs-time-editor-zone');
      await tab.keyboard.press('Escape');
      return shown;
    };
    assert.match(await zoneText(), /^America\/Los_Angeles \(UTC/, 'default text');
    await tab.evaluate(() => window.demo.timeEditorMessages({ zone: (name) => `In ${name}` }));
    await frames(tab);
    assert.equal(await zoneText(), 'In America/Los_Angeles');
    assert.equal(await tab.$$eval('.fs-grid', (g) => g.length), 1, 'one grid');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}
