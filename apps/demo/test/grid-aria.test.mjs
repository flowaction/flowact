// E18, the three things a large grid tells a screen reader wrong. On grid-range.html with `?total=off` (a cursor
// server that sends no `total`): `aria-rowcount` is -1 while the number of rows is unknown and the real count once
// the last page arrives, and the count announced for a query selection says nothing it does not know. On
// grid-editing.html with `?locked` (a source that keeps every third record out of editing): a cell no editor opens
// on carries `aria-readonly` while its neighbours do not, and Delete over a range of cells clears it through the
// same validated path as a paste, as one undo step, skipping the cells that may not be written and saying how many
// it cleared. Real keyboard input. Builds the demo and the query selection fixture. Needs a browser.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist, fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();

/** Header rows of these pages: the title row and the filter row. */
const HEAD = 2;
/** Display column of each grid-editing.html column, as `aria-colindex` numbers them. */
const COL = { select: 1, name: 2, id: 3, region: 4 };

let server, fixture, browser, base, fixtureBase;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  fixture = await serve(fixtureDist('grid-select-query-fixture'));
  fixtureBase = `http://127.0.0.1:${fixture.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  fixture?.close();
});

async function open(url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(url);
  await tab.waitForFunction(() => window.grid !== undefined);
  tab.errors = errors;
  tab.done = async () => {
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  };
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const rowCount = (tab) => tab.evaluate(() => document.querySelector('.fs-grid').getAttribute('aria-rowcount'));
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-grid-live').textContent);
const settled = (tab) => tab.waitForFunction(() => window.server.calls.length > 0 && window.server.log().every((c) => c.answer || c.aborted) && window.connection.pending === 0);

test('range mode: aria-rowcount is -1 while the server has not said how many rows there are, and the real count once it has', { skip }, async () => {
  const tab = await open(`${base}/grid-range.html?delay=30&rows=120&total=off`);
  await tab.waitForFunction(() => window.grid.getRows().rows[0] !== undefined);
  await frames(tab);
  assert.equal(await rowCount(tab), '-1', 'unknown while the pages keep coming');
  // Reaching the bottom asks for every page, and the last one says it is the last.
  await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollTop = 1e6));
  await tab.waitForFunction(() => window.grid.getRows().rows.length === 120);
  await settled(tab);
  await frames(tab);
  assert.equal(await rowCount(tab), String(120 + HEAD), 'the real count, with the header rows a reader counts too');
  await tab.done();

  // The control: a server that sends `total` counts from its first answer, as it did before.
  const counted = await open(`${base}/grid-range.html?delay=30&rows=120`);
  await counted.waitForFunction(() => window.grid.getRows().rows[0] !== undefined);
  await frames(counted);
  assert.equal(await rowCount(counted), String(120 + HEAD), 'a server that counts is believed at once');
  await counted.done();
});

test('range mode: a query selection over an uncounted server is announced without a number', { skip }, async () => {
  const tab = await open(`${fixtureBase}?delay=50&total=off&rows=120`);
  await tab.waitForFunction(() => window.grid.getRows().rows[0] !== undefined);
  await tab.evaluate(() => window.grid.focusCell(5, 1));
  await tab.keyboard.press('ControlOrMeta+a');
  await frames(tab);
  assert.equal(await live(tab), 'All rows selected', 'no count while the server has not given one');
  // Taking one out still has a number of its own, which the grid does know.
  await tab.keyboard.press('Space');
  await frames(tab);
  assert.equal(await live(tab), 'All rows selected except 1 row');
  await tab.done();
});

test('range mode: a server search over an uncounted server announces no count until it has one', { skip }, async () => {
  // More matches than one 50-row page, so the first answer is neither the last page nor a total: the server has
  // said nothing about how many rows the search found.
  const tab = await open(`${base}/grid-range.html?search&delay=30&rows=600&total=off`);
  await tab.waitForFunction(() => window.grid.getRows().rows[0] !== undefined);
  assert.equal(await tab.evaluate(() => window.grid.setSearch({ text: 'north' })), true, 'the server takes the search');
  await tab.waitForFunction(() => window.grid.getRows().rows[0] !== undefined);
  await settled(tab);
  await frames(tab);
  assert.doesNotMatch(await live(tab), /rows found/, 'the padded window length is not a count of what the search found');
  assert.equal(await rowCount(tab), '-1');
  await tab.done();
});

/** The `aria-readonly` of one record's cells, by column name. */
const readonlyOf = (tab, id) =>
  tab.evaluate(
    ([id, cols, head]) => {
      const at = window.grid.getRows().rows.findIndex((r) => r?.kind === 'record' && r.id === id);
      const row = document.querySelector(`.fs-grid-body [role=row][aria-rowindex="${at + 1 + head}"]`);
      return Object.fromEntries(Object.entries(cols).map(([name, d]) => [name, row.querySelector(`[aria-colindex="${d}"]`)?.getAttribute('aria-readonly') ?? null]));
    },
    [id, COL, HEAD],
  );

test('a cell no editor opens on is announced read only while its neighbours are not', { skip }, async () => {
  const tab = await open(`${base}/grid-editing.html?locked&rows=60`);
  await frames(tab);
  // Record 0 is editable: only the ID column, which has no `set`, is read-only. The checkbox column is not a cell
  // the reader edits and says nothing.
  assert.deepEqual(await readonlyOf(tab, 0), { select: null, name: null, id: 'true', region: null }, 'an editable record');
  // Record 1 is one the source keeps out of editing, so every cell of it is read-only.
  assert.deepEqual(await readonlyOf(tab, 1), { select: null, name: 'true', id: 'true', region: 'true' }, 'a locked record');
  await tab.done();
});

test('Delete clears the selected range through the paste path, as one undo step, and says how many it cleared', { skip }, async () => {
  const tab = await open(`${base}/grid-editing.html?locked&rows=60`);
  const values = () => tab.evaluate(() => [0, 1].map((id) => ({ name: window.store.get(id).name, region: window.store.get(id).region, notes: window.store.get(id).notes })));
  const before = await values();
  await tab.evaluate(() => {
    const at = window.grid.getRows().rows.findIndex((r) => r?.kind === 'record' && r.id === 0);
    window.grid.setSelection({ rows: [], anchor: null, ranges: [{ rows: [0, 1], cols: ['name', 'id', 'region', 'notes'] }] });
    window.grid.focusCell(at, 1);
  });
  await frames(tab);
  await tab.keyboard.press('Delete');
  await tab.waitForFunction(() => /^Cleared /.test(document.querySelector('.fs-grid-live').textContent));
  // Of the eight cells, two are of the ID column, which has no `set`, and three are of record 1, which the source
  // keeps out of editing. Of the three left, Name is required, which the same `validate` a paste goes through
  // refuses, so two are cleared.
  assert.equal(await live(tab), 'Cleared 2 cells, 1 rejected: Name is required');
  assert.deepEqual(await values(), [{ name: before[0].name, region: '', notes: '' }, before[1]], 'only the cells that may be written and pass the check are cleared');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(await values(), before, 'one undo step puts both cells back');
  await tab.done();
});

test('Delete clears only the cells shown now, as a copy takes only those', { skip }, async () => {
  const tab = await open(`${base}/grid-editing.html?rows=60`);
  // Records 4 to 8 are tasks, the leaves of the tree, so a filter that drops one hides its row outright.
  const picked = [4, 5, 6, 7, 8];
  const values = () => tab.evaluate((ids) => ids.map((id) => window.store.get(id).metrics[2]), picked);
  const before = await values();
  await tab.evaluate((ids) => {
    window.grid.setSelection({ rows: [], anchor: null, ranges: [{ rows: ids, cols: ['m3'] }] });
    window.grid.focusCell(window.grid.getRows().rows.findIndex((r) => r?.kind === 'record' && r.id === ids[0]), 1);
  }, picked);
  await frames(tab);
  // The filter leaves records 7 and 8 of the range on screen. The range keeps all five, as a sort or a column move
  // must not lose them, but the three the user can no longer see are not what Delete acts on.
  await tab.evaluate(() => window.grid.setColumnState({ ...window.grid.getColumnState(), filters: { id: { kind: 'number', min: 7 } } }));
  await tab.waitForFunction(() => !window.grid.getRows().rows.some((r) => r?.kind === 'record' && r.id === 4));
  await frames(tab);
  await tab.keyboard.press('Delete');
  await tab.waitForFunction(() => /^Cleared /.test(document.querySelector('.fs-grid-live').textContent));
  assert.equal(await live(tab), 'Cleared 2 cells');
  assert.deepEqual(await values(), [before[0], before[1], before[2], null, null], 'the hidden records keep their value');
  await tab.done();
});

test('Delete reads an empty value through the column parse, as a paste of an empty cell does', { skip }, async () => {
  const tab = await open(`${base}/grid-editing.html?rows=60&parse`);
  const codes = () => tab.evaluate(() => [0, 1].map((id) => window.store.get(id).region));
  const before = await codes();
  await tab.evaluate(() => {
    window.grid.setSelection({ rows: [], anchor: null, ranges: [{ rows: [0, 1], cols: ['code'] }] });
    window.grid.focusCell(window.grid.getRows().rows.findIndex((r) => r?.kind === 'record' && r.id === 0), 1);
  });
  await frames(tab);
  await tab.keyboard.press('Delete');
  await tab.waitForFunction(() => /^Cleared /.test(document.querySelector('.fs-grid-live').textContent));
  // The Code column's `parse` refuses an empty value, so the cell keeps what it holds, as a paste of an empty cell
  // and an emptied editor leave it.
  assert.equal(await live(tab), 'Cleared 0 cells, 2 rejected: Code is two letters');
  assert.deepEqual(await codes(), before, 'a cell its column cannot read empty is not cleared');
  await tab.done();
});

test('Delete on a single cell still opens its editor', { skip }, async () => {
  const tab = await open(`${base}/grid-editing.html?rows=60`);
  await tab.evaluate(() => {
    const at = window.grid.getRows().rows.findIndex((r) => r?.kind === 'record' && r.id === 0);
    window.grid.focusCell(at, 3);
  });
  await frames(tab);
  await tab.keyboard.press('Delete');
  await frames(tab);
  assert.equal(await tab.$$eval('.fs-grid-editor', (els) => els.length), 1, 'one editor, empty, as before');
  await tab.done();
});
