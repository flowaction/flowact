// A column of several values per record on test/grid-values-fixture: Alpha is labelled API and UI, Bravo UI, Charlie
// API v2, Delta none. The header set filter, the filter tree panel and the search read one value at a time, so API
// finds Alpha alone and not Charlie, while the cell keeps the whole field. Real pointer and keyboard input. Builds
// the fixture into a temp dir. Needs a browser.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('grid-values-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base);
  await tab.waitForFunction(() => window.grid && window.panel);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  };
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const rows = (tab) => tab.evaluate(() => window.rows());
const cells = (tab) => tab.$$eval('.fs-grid-body [aria-colindex="2"]', (es) => es.map((e) => e.textContent));

test('the set filter lists each value once and keeps a record one of whose values matches', { skip }, async () => {
  const tab = await open();
  assert.deepEqual(await cells(tab), ['API, UI', 'UI', 'API v2', ''], 'the cell shows the whole field');
  await tab.getByLabel('Labels filter: All').click();
  assert.deepEqual(
    await tab.$$eval('.fs-grid-pop [role=listitem] label', (ls) => ls.map((l) => l.textContent)),
    ['(empty)', 'API', 'API v2', 'UI'],
    'one entry per value, named as the editor names it, and one for the record with no value',
  );

  await tab.getByRole('checkbox', { name: 'API v2' }).click();
  await tab.getByRole('checkbox', { name: 'UI' }).click();
  assert.deepEqual(await rows(tab), ['Alpha', 'Delta'], 'API alone finds the record labelled API and UI, and not API v2; the unlabelled record stays while its entry is ticked');
  await tab.getByRole('checkbox', { name: '(empty)' }).click();
  assert.deepEqual(await rows(tab), ['Alpha'], 'and goes when it is unticked');
  await tab.getByRole('checkbox', { name: '(empty)' }).click();
  await tab.getByRole('checkbox', { name: 'API', exact: true }).click();
  assert.deepEqual(await rows(tab), ['Delta'], 'the empty entry alone asks for the records with no value');
  await tab.getByRole('checkbox', { name: 'API', exact: true }).click();
  await tab.getByRole('checkbox', { name: '(empty)' }).click();
  await tab.getByRole('checkbox', { name: 'UI' }).click();
  assert.deepEqual(await rows(tab), ['Alpha', 'Bravo'], 'two values chosen are a union');
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Labels filter: 2 selected', 'Escape returns to the set filter button');
  assert.deepEqual((await tab.evaluate(() => window.grid.getColumnState())).filters, { labels: { kind: 'set', values: ['api', 'ui'] } }, 'the state holds the values, not the cell text');
  await tab.done();
});

test('a filter tree on the column reads one value at a time, and the grid and the panel agree', { skip }, async () => {
  const tab = await open();
  const panel = tab.locator('.fs-filter-panel');
  await panel.getByRole('button', { name: 'Add condition' }).click();
  await panel.getByLabel('Column').selectOption('labels');
  assert.deepEqual(await tab.$$eval('.fs-filter-panel select[multiple] option', (os) => os.map((o) => [o.value, o.textContent])), [
    ['api', 'API'],
    ['api2', 'API v2'],
    ['ui', 'UI'],
  ]);
  await panel.getByLabel('Labels values').selectOption(['api']);
  assert.deepEqual(await rows(tab), ['Alpha']);
  await panel.getByLabel('Compare').selectOption('isNot');
  assert.deepEqual(await rows(tab), ['Bravo', 'Charlie', 'Delta'], 'is not keeps exactly the rest, the record with no label included');
  await tab.done();
});

test('the search keeps a record one of whose values holds the word, and marks that cell', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.grid.setSearch({ text: 'ui' }));
  await frames(tab);
  assert.deepEqual(await rows(tab), ['Alpha', 'Bravo'], 'API v2 holds no UI');
  assert.equal(await tab.evaluate(() => window.grid.getFound().count), 2);
  assert.deepEqual(await tab.$$eval('.fs-grid-body [data-found]', (es) => es.map((e) => e.textContent)), ['API, UI', 'UI'], 'the Labels cell is the one marked');
  await tab.done();
});
