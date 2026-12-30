// Server aggregates on grid-server-aggregates.html:
// group rows and the summary row show the values the server sent, which differ on purpose from what the records add
// up to; a group or key the server left out shows empty. After a local edit the sent values stay with a stale mark
// until the save answer brings new ones. Range mode shows the server's totals in the summary row.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const fixture = JSON.parse(readFileSync(new URL('../../../fixtures/server-aggregates/project.json', import.meta.url), 'utf8'));
const STALE = 'not yet updated for unsaved edits';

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

async function open(search = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/grid-server-aggregates.html${search}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Group rows in display order: label text, stale class, and title. */
const groups = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
      .filter((r) => r.querySelector('.fs-grid-group'))
      .sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'))
      .map((r) => {
        const g = r.querySelector('.fs-grid-group');
        return { label: g.lastChild.textContent, stale: g.classList.contains('fs-grid-stale'), title: g.title };
      }),
  );

/** The summary row: hidden flag, stale class, and per header label its cell text and title. */
const summary = (tab) =>
  tab.evaluate(() => {
    const row = document.querySelector('.fs-grid-foot');
    const labels = Object.fromEntries([...document.querySelectorAll('.fs-grid-head [role=columnheader]')].map((h) => [h.getAttribute('aria-colindex'), h.querySelector('.fs-grid-label')?.textContent]));
    const cells = Object.fromEntries([...row.querySelectorAll('[role=gridcell]')].map((c) => [labels[c.getAttribute('aria-colindex')], { text: c.textContent, title: c.title }]));
    return { hidden: row.hidden, stale: row.classList.contains('fs-grid-stale'), cells };
  });

const labels = (rows) => rows.map((g) => g.label);
const texts = (s) => Object.fromEntries(Object.entries(s.cells).map(([k, v]) => [k, v.text]));

/** What a client computing the aggregates from the fixture records would show. */
function localSums() {
  const sum = (keep) => fixture.records.filter(keep).reduce((n, r) => n + r.duration, 0);
  return { total: sum(() => true), a: sum((r) => r.column === 'a'), b: sum((r) => r.column === 'b'), bTask: sum((r) => r.column === 'b' && r.kind === 'task') };
}

const SENT = [
  'a (3) · Duration sum 70 · Start min 2026-10-30',
  'summary (1) · Duration sum 40.5 · Start min 2026-10-30',
  'task (2) · Duration sum 29.5 · Start min 2026-11-01',
  'b (3) · Duration sum 62',
  'summary (1) · Duration sum 22 · Start min 2026-11-04',
  'task (2)',
];
const SENT_TOTAL = { Name: 'Total', Column: '', Kind: '', Duration: 'sum 132', Start: 'min 2026-10-26' };

test('group rows and the summary row show the server aggregates exactly, not what the records add up to', { skip }, async () => {
  const local = localSums();
  assert.deepEqual(local, { total: 100, a: 64, b: 36, bTask: 16 }, 'the fixture records add up to other values than the server sent');
  const tab = await open();
  assert.deepEqual(labels(await groups(tab)), SENT, 'a group the server left out, and a null key, show empty instead of a local value');
  const s = await summary(tab);
  assert.equal(s.hidden, false);
  assert.deepEqual(texts(s), SENT_TOTAL);
  assert.equal(s.stale, false);
  const rows = await tab.evaluate(() => {
    const d = window.grid.getRows();
    return { totals: d.totals, groups: Object.fromEntries(d.rows.filter((r) => r.kind === 'group').map((r) => [r.key, r.aggregates])) };
  });
  assert.deepEqual(rows.totals, fixture.aggregates.totals, 'getRows holds the server totals');
  assert.deepEqual(rows.groups, { ...fixture.aggregates.groups, '["b","task"]': {} });
  await tab.close();
});

test('after a local edit the server aggregates stay as sent and are marked stale until the save answer replaces them', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(({ id, duration }) => window.store.transact((d) => d.update(id, (r) => ({ ...r, duration }))), fixture.edit);
  await frames(tab);
  const cell = await tab.evaluate((id) => {
    const index = window.grid.getRows().indexOf(id) + 2;
    return document.querySelector(`.fs-grid-body [role=row][aria-rowindex="${index}"] [role=gridcell][aria-colindex="4"]`)?.textContent;
  }, fixture.edit.id);
  assert.equal(cell, '10', 'the edited cell shows the new value');
  const editing = await groups(tab);
  assert.deepEqual(labels(editing), SENT, 'group rows keep the sent values: no local recomputation');
  assert.ok(editing.every((g) => g.stale && g.title === `${g.label} (${STALE})`), 'every group row is marked stale');
  const s = await summary(tab);
  assert.deepEqual(texts(s), SENT_TOTAL);
  assert.equal(s.stale, true);
  assert.equal(s.cells.Duration.title, `sum 132 (${STALE})`);
  assert.equal(await tab.evaluate(() => window.server.saves()), 1);

  await tab.evaluate(() => window.server.answer());
  await tab.waitForFunction(() => window.connection.pending === 0);
  await frames(tab);
  const answered = await groups(tab);
  assert.deepEqual(labels(answered), [
    'a (3) · Duration sum 72 · Start min 2026-10-30',
    'summary (1) · Duration sum 40.5 · Start min 2026-10-30',
    'task (2) · Duration sum 31.5 · Start min 2026-11-01',
    'b (3) · Duration sum 62',
    'summary (1) · Duration sum 22 · Start min 2026-11-04',
    'task (2)',
  ]);
  assert.ok(answered.every((g) => !g.stale && g.title === g.label), 'the stale mark is gone');
  const after = await summary(tab);
  assert.equal(after.cells.Duration.text, 'sum 134');
  assert.equal(after.stale, false);
  assert.equal(after.cells.Duration.title, 'sum 134');
  await tab.close();
});

test('range mode shows the server totals in the summary row, and marks them stale after an edit', { skip }, async () => {
  const tab = await open('?range');
  await tab.waitForFunction(() => !document.querySelector('.fs-grid-foot').hidden);
  const s = await summary(tab);
  assert.deepEqual(texts(s), SENT_TOTAL, 'the totals the page sent, not 100 and 2026-11-01');
  assert.equal(s.stale, false);
  assert.deepEqual(await tab.evaluate(() => window.grid.getRows().rows.map((r) => r?.kind)), fixture.records.map(() => 'record'), 'no group rows in range mode');
  const rowcount = await tab.evaluate(() => [document.querySelector('.fs-grid').getAttribute('aria-rowcount'), document.querySelector('.fs-grid-foot').getAttribute('aria-rowindex')]);
  assert.deepEqual(rowcount, [String(fixture.records.length + 2), String(fixture.records.length + 2)], 'the summary row is the last row for ARIA');

  await tab.evaluate(({ id, duration }) => window.store.transact((d) => d.update(id, (r) => ({ ...r, duration }))), fixture.edit);
  await frames(tab);
  const editing = await summary(tab);
  assert.deepEqual(texts(editing), SENT_TOTAL);
  assert.equal(editing.stale, true);
  await tab.evaluate(() => window.server.answer());
  await tab.waitForFunction(() => window.connection.pending === 0);
  await frames(tab);
  const answered = await summary(tab);
  assert.deepEqual(texts(answered), SENT_TOTAL, 'a save answer does not carry the totals of the query');
  assert.equal(answered.stale, true, 'they stay marked until a page asked for after the save brings new ones');
  await tab.evaluate(() => window.connection.refresh());
  await tab.waitForFunction(() => !document.querySelector('.fs-grid-foot').classList.contains('fs-grid-stale'));
  await tab.close();
});
