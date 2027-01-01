// Search and find on the grid pages (`?search` puts the page's own box in the toolbar): words split across columns
// match the text on screen and not the stored value, the matches are marked, findNext walks them and wraps while the
// box keeps focus, a collapsed group opens to reach one, a column filter and a search narrow together, an edit under a
// live search moves the row, export follows the rows left, a pivot and a server that does not declare search refuse,
// and axe finds nothing serious or critical, in a right-to-left scene too.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

let server, browser, base, axe;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  axe = readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(page, query) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}${query}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  };
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const live = (tab) => tab.textContent('.fs-grid-live');
const found = (tab) => tab.evaluate(() => window.grid.getFound());
/** Types `text` into the page's search box, as a person does, and lets the grid draw. */
const type = async (tab, text) => {
  await tab.fill('#search-text', '');
  await tab.type('#search-text', text);
  await frames(tab);
};
/** Visible body rows: level, whether the row is a group, its cells by column header, and the marked ones. */
const rows = (tab) =>
  tab.evaluate(() => {
    const head = [...document.querySelectorAll('.fs-grid [role=columnheader]')].map((c) => [Number(c.getAttribute('aria-colindex')), c.querySelector('.fs-grid-label').textContent]);
    const by = new Map(head);
    return [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].map((r) => {
      const cells = {};
      const marked = [];
      for (const c of r.querySelectorAll('[role=gridcell]')) {
        const name = by.get(Number(c.getAttribute('aria-colindex'))) ?? '';
        const toggle = c.querySelector('.fs-grid-toggle');
        cells[name] = toggle ? c.lastChild.textContent : c.textContent;
        if (c.hasAttribute('data-found')) marked.push([name, c.getAttribute('data-found')]);
      }
      return { group: r.querySelector('[aria-colspan]') !== null, cells, marked };
    });
  });

async function axeClean(tab, why) {
  await tab.addScriptTag({ content: axe });
  const violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => `${v.id}:${v.impact}`));
  assert.deepEqual(violations.filter((v) => /:(serious|critical)$/.test(v)), [], `axe serious or critical, ${why}`);
}

test('two words in two columns keep a row, and the text compared is the one on screen', { skip }, async () => {
  // Korean dates draw as 2026. 1. 8., so the ISO value a cell holds is not the text the search reads.
  const tab = await open('grid.html', '?search&rows=40&locale=ko-KR');
  await type(tab, 'discovery north');
  const records = (await rows(tab)).filter((r) => !r.group);
  assert.ok(records.length > 0, 'rows are left');
  assert.deepEqual([...new Set(records.map((r) => r.cells['Region']))], ['North'], 'only the North group is left');
  const hit = records.filter((r) => r.marked.length > 0);
  assert.deepEqual([...new Set(hit.map((r) => r.cells['Name']))], ['Discovery'], 'only the rows whose name holds the other word match');
  assert.deepEqual(
    [...new Set(hit.flatMap((r) => r.marked.map(([col]) => col)))].sort(),
    ['Name', 'Region'],
    'the two words are marked in the two columns that hold them',
  );
  // A parent kept to show a matching child is not itself a match, so no cell of it is marked.
  assert.deepEqual([...new Set(records.filter((r) => r.marked.length === 0).map((r) => r.cells['Name']))], ['Greenhouse retrofit']);
  assert.deepEqual([hit.length, await live(tab)], [1, '1 row found'], 'the count is announced, and one row reads as a row');
  // The Due column is far to the right, so the grid has to draw it before the test can read what it draws.
  await tab.evaluate(() => void (document.querySelector('.fs-grid').scrollLeft = 1e6));
  await frames(tab);
  const due = (await rows(tab)).filter((r) => !r.group).map((r) => r.cells['Due']);
  assert.ok(due.length > 0 && due.every((v) => /^2026\. \d+\. \d+\.$/.test(v)), `the locale's date text: ${JSON.stringify(due)}`);
  await type(tab, 'north 2026');
  assert.equal((await found(tab)).count, 10, 'the year as the locale writes it is in the Due text');
  await type(tab, 'north 2026-01');
  assert.deepEqual(await found(tab), { at: 0, count: 0 }, 'the ISO text of the same dates finds nothing');
  assert.equal(await live(tab), '0 rows found');
  await tab.done();
});

test('Enter walks the matches and wraps, and the search box keeps the focus', { skip }, async () => {
  // Records 0 to 9 are the North group: ten matches, and no other column holds the word.
  const tab = await open('grid.html', '?search&rows=40');
  await tab.click('#search-text');
  await type(tab, 'north');
  assert.deepEqual(await found(tab), { at: 0, count: 10 }, 'a search that has not been walked yet is at 0');
  for (let i = 0; i < 11; i++) {
    await tab.keyboard.press('Enter');
    await frames(tab);
  }
  assert.deepEqual(await found(tab), { at: 1, count: 10 }, 'the eleventh press is back at the first match');
  assert.equal(await tab.evaluate(() => document.activeElement.id), 'search-text', 'focus never left the box');
  assert.equal(await tab.textContent('#search-count'), '1/10');
  assert.equal(await live(tab), 'Match 1 of 10, Region, North');
  const current = (await rows(tab)).flatMap((r) => r.marked.filter(([, mark]) => mark === 'current'));
  assert.deepEqual(current, [['Region', 'current']], 'exactly one cell is the current match');
  // Shift+Enter walks back over the wrap, to the last match.
  await tab.keyboard.press('Shift+Enter');
  await frames(tab);
  assert.deepEqual(await found(tab), { at: 10, count: 10 });
  await tab.done();
});

test('a match inside a collapsed group opens it, and the grid reports the query it changed', { skip }, async () => {
  const tab = await open('grid.html', '?search&rows=40');
  await tab.evaluate(() => window.grid.setQuery({ ...window.query, collapsedGroups: new Set(['["North"]']) }));
  await frames(tab);
  await type(tab, 'north');
  assert.deepEqual((await rows(tab)).filter((r) => !r.group), [], 'every match is folded away');
  assert.deepEqual(await found(tab), { at: 0, count: 10 }, 'the folded rows are counted as matches');
  await tab.evaluate(() => window.queryLog.splice(0));
  assert.equal(await tab.evaluate(() => window.grid.findNext()), true);
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.queryLog.map((q) => [...(q.collapsedGroups ?? [])])), [[]], 'the group it opened is reported once');
  assert.equal((await rows(tab)).filter((r) => !r.group).length, 10, 'the group is open');
  assert.deepEqual(await found(tab), { at: 1, count: 10 });
  await tab.done();
});

test('a column filter and a search narrow together, and an edit under a live search moves the row', { skip }, async () => {
  const tab = await open('grid.html', '?search&rows=40');
  await type(tab, 'north');
  const all = (await rows(tab)).filter((r) => !r.group).length;
  // The filter row's Name editor, on top of the search.
  await tab.locator('input[aria-label="Name filter"]').fill('Plan');
  await frames(tab);
  const both = (await rows(tab)).filter((r) => !r.group && r.cells['Name'].includes('Plan'));
  assert.ok(both.length > 0 && both.length < all, `the filter narrows the search: ${both.length} of ${all}`);
  assert.deepEqual([...new Set(both.map((r) => r.cells['Region']))], ['North'], 'and the search still holds');
  await tab.locator('input[aria-label="Name filter"]').fill('');
  await frames(tab);
  // A record the store rewrites out of the search leaves the rows while the search runs.
  const gone = await tab.evaluate(() => {
    const before = window.grid.getRows().count;
    window.store.transact((d) => d.update(5, (r) => ({ ...r, region: 'East' })));
    return [before, window.grid.getRows().count];
  });
  await frames(tab);
  assert.deepEqual(gone, [all, all - 1], 'the rewritten record is no longer a match');
  assert.deepEqual(await found(tab), { at: 0, count: all - 1 });
  await tab.done();
});

test('export takes the rows the search left, and keeps them all when the search only marks', { skip }, async () => {
  const tab = await open('grid.html', '?search&rows=40');
  const whole = await tab.evaluate(() => window.gridSheet(window.grid, { format: 'csv' }).rows.length);
  await type(tab, 'north');
  const left = await tab.evaluate(() => window.gridSheet(window.grid, { format: 'csv' }).rows.length);
  const shown = (await rows(tab)).length;
  assert.equal(left, shown + 1, 'the sheet is the rows on screen and the header');
  assert.ok(left < whole, `the search narrowed the export: ${left} of ${whole}`);
  // `filter: false` marks and finds without hiding a row, so the export is whole again.
  assert.equal(await tab.evaluate(() => window.grid.setSearch({ text: 'north', filter: false })), true);
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.gridSheet(window.grid, { format: 'csv' }).rows.length), whole);
  const marked = (await rows(tab)).filter((r) => r.marked.length > 0);
  assert.ok(marked.length > 0 && marked.every((r) => r.cells['Region'] === 'North'), 'only matching rows are marked');
  await tab.done();
});

/** Focuses the header of `label` and activates `item` in its column menu, as Alt+ArrowDown and Enter do. */
const menu = async (tab, label, item) => {
  await tab.evaluate((label) => {
    const h = [...document.querySelectorAll('[role=columnheader]')].find((c) => c.querySelector('.fs-grid-label')?.textContent === label);
    window.grid.focusCell(-2, Number(h.getAttribute('aria-colindex')) - 1);
  }, label);
  await tab.keyboard.press('Alt+ArrowDown');
  for (let i = 0; i < 20; i++) {
    if ((await tab.evaluate(() => document.activeElement.textContent)) === item) break;
    await tab.keyboard.press('ArrowDown');
  }
  assert.equal(await tab.evaluate(() => document.activeElement.textContent), item, `the menu of ${label} has ${item}`);
  await tab.keyboard.press('Enter');
  await frames(tab);
};

test('hiding the column that held the word leaves no row matching it', { skip }, async () => {
  const tab = await open('grid.html', '?search&rows=40');
  await type(tab, 'north');
  assert.equal((await found(tab)).count, 10);
  // The column menu applies a column state without a sort or filter change, so only the search makes the rows move.
  await menu(tab, 'Region', 'Hide column');
  assert.deepEqual(await found(tab), { at: 0, count: 0 }, 'no visible column holds the word any more');
  assert.deepEqual((await rows(tab)).filter((r) => !r.group), [], 'and no row is left');
  await tab.done();
});

test('setColumns with the same ids but a new format or value reads the new text', { skip }, async () => {
  const tab = await open('grid.html', '?search&rows=40');
  await type(tab, 'north');
  assert.equal((await found(tab)).count, 10);
  // Same id, same value, a format that draws something else. The made text must not survive it.
  await tab.evaluate(() => window.grid.setColumns(window.columns.map((c) => (c.id === 'region' ? { ...c, format: () => 'elsewhere' } : c))));
  await frames(tab);
  assert.deepEqual(await found(tab), { at: 0, count: 0 }, 'no column shows the word any more');
  assert.deepEqual((await rows(tab)).filter((r) => !r.group), [], 'and no row is left');
  await type(tab, 'elsewhere');
  assert.equal((await found(tab)).count, 40, 'the new format text is what the search reads');
  await tab.done();
});

test('setColumns with a new value on the same id reads the new value', { skip }, async () => {
  const tab = await open('grid.html', '?search&rows=40');
  await type(tab, 'north');
  assert.equal((await found(tab)).count, 10);
  // Same id, no format, a value that reads another field of the record.
  await tab.evaluate(() => window.grid.setColumns(window.columns.map((c) => (c.id === 'region' ? { ...c, value: (r) => r.name } : c))));
  await frames(tab);
  assert.deepEqual(await found(tab), { at: 0, count: 0 }, 'the column no longer holds a region');
  await type(tab, 'discovery');
  const hit = (await rows(tab)).filter((r) => r.marked.length > 0);
  assert.ok(hit.length > 0 && hit.every((r) => r.marked.some(([col]) => col === 'Region')), 'the rebuilt column is searched on its new value');
  await tab.done();
});

test('a pivot refuses a search and says so', { skip }, async () => {
  const tab = await open('grid-pivot.html', '');
  assert.equal(await tab.evaluate(() => window.grid.setSearch({ text: 'north' })), false);
  assert.equal(await live(tab), 'This grid cannot search');
  assert.equal(await found(tab), null);
  assert.equal(await tab.$$eval('.fs-grid [data-found]', (els) => els.length), 0);
  await tab.done();
});

test('range mode sends the text to the server, and refuses it when the server does not declare search', { skip }, async () => {
  const tab = await open('grid-range.html', '?search&delay=0');
  await type(tab, 'north');
  await tab.waitForFunction(() => window.grid.getRows().count > 0 && window.grid.getRows().rows[0] !== undefined);
  // Each keystroke opens a window, so the server sees the prefixes; what matters is that the last text reached it.
  const asked = await tab.evaluate(() => window.server.log().map((c) => c.query.search).filter((s) => s !== undefined));
  assert.equal(asked.at(-1), 'north', 'the server was asked for the text');
  const first = await tab.evaluate(() => window.grid.getRows().rows[0]?.id);
  assert.equal(await tab.evaluate(() => window.store.get(window.grid.getRows().rows[0].id).region), 'North');
  // Every row of the window matched, so the count is the window and the first find is its first row.
  assert.deepEqual(await found(tab), { at: 0, count: await tab.evaluate(() => window.grid.getRows().count) });
  assert.equal(await tab.evaluate(() => window.grid.findNext()), true);
  await frames(tab);
  assert.equal((await found(tab)).at, 1);
  assert.equal(await tab.evaluate(() => window.grid.getRows().rows[0]?.id), first, 'the window did not move');
  await tab.done();

  const off = await open('grid-range.html', '?search=off&delay=0');
  assert.equal(await off.evaluate(() => window.grid.setSearch({ text: 'north' })), false);
  assert.equal(await live(off), 'This grid cannot search');
  assert.equal(await off.evaluate(() => window.server.log().every((c) => c.query.search === undefined)), true, 'nothing was sent');
  await off.done();
});

test('a right-to-left page with a search running has no serious or critical axe violation', { skip }, async () => {
  const tab = await open('grid-rtl.html', '?search&rows=40');
  await axeClean(tab, 'before any search');
  await type(tab, 'north');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal((await found(tab)).at, 1);
  await axeClean(tab, 'right to left, with a match found');
  await tab.done();
});
