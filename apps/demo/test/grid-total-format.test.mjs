// E15: a column that writes its own cell text (`format`) writes its totals the same way. On
// grid-output.html?sum=format&group the summed column's group rows and summary row read as its cells do, on screen,
// in the sheet `gridSheet` gives and in the scene a PNG, a PDF and the print page are drawn from; on
// grid-pivot.html?money a pivot value of that column does too, while its count, which is not a value of the column,
// stays a plain number. Builds the demo first. Needs a browser.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';

const skip = browserSkip();
const CHARS = ' $0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+▲▼▾▸◂…';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c, i) => [c, 400 + (i % 7) * 50])), name: 'TotalFormatTest' })];
const ROWS = 90;
/** The generated table of grid-output.html: row `id` holds `(id * 7) % 100` in its number column, grouped by `id % 3`. */
const sumOf = (group) => Array.from({ length: ROWS }, (_, id) => id).filter((id) => id % 3 === group).reduce((n, id) => n + ((id * 7) % 100), 0);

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

async function open(page, query) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: 'en-US' });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}?${query}`);
  await tab.waitForFunction(() => window.grid !== undefined);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  };
  return tab;
}

test('a column format writes its group rows and summary row, on screen, in the sheet and in the scene', { skip }, async () => {
  const tab = await open('grid-output.html', `rows=${ROWS}&cols=4&sum=format&group`);
  await tab.waitForFunction(() => window.output !== undefined);
  await tab.evaluate((bytes) => {
    window.fonts = [window.output.readFont(new Uint8Array(bytes))];
  }, FONT);
  const seen = await tab.evaluate(() => {
    const scene = window.output.gridScene(window.grid, { fonts: window.fonts });
    const table = scene.items.find((i) => i.kind === 'group' && i.role === 'table');
    const textsOf = (item) => (item.kind === 'text' ? [item.text] : item.items ? item.items.flatMap(textsOf) : []);
    const g = document.querySelector('.fs-grid');
    const cells = (row) => [...row.querySelectorAll('[role=gridcell]')].map((c) => c.textContent);
    return {
      groups: [...g.querySelectorAll('.fs-grid-body [role=row]:not([hidden]) .fs-grid-group')].map((c) => c.textContent),
      summary: cells(g.querySelector('.fs-grid-foot')).at(-1),
      sheet: window.gridSheet(window.grid, { format: 'csv' }).rows.map((r) => (Array.isArray(r) ? r : r.cells).map((c) => (c !== null && typeof c === 'object' && 'value' in c ? c.value : c))),
      scene: table.items.map((row) => row.items.map((cell) => textsOf(cell).join(''))),
    };
  });
  // Today's text without the fix is the locale's `1,470`: the column's cells read `1470 h`, so its totals must too.
  const totals = [0, 1, 2].map((g) => `${sumOf(g)} h`);
  // Only the group rows in view are drawn; the sheet and the scene below hold all three.
  const shown = seen.groups.map((t) => t.slice(t.indexOf('sum ') + 4));
  assert.ok(shown.length > 0 && shown.every((t) => totals.includes(t)), `the group rows on screen: ${JSON.stringify(shown)}`);
  assert.equal(seen.summary, `sum ${sumOf(0) + sumOf(1) + sumOf(2)} h`, 'the summary row on screen');
  const sheetGroups = seen.sheet.slice(1, -1).filter((r) => / \(\d+\)$/.test(String(r[0])));
  assert.deepEqual(sheetGroups.map((r) => r.at(-1)), [0, 1, 2].map(sumOf), 'the group rows of the sheet hold numbers to add up');
  assert.deepEqual(
    seen.scene.flat().filter((t) => t.includes('sum ')).map((t) => t.slice(t.indexOf('sum ') + 4)),
    [...totals, `${sumOf(0) + sumOf(1) + sumOf(2)} h`],
    'the group rows and the summary row of the scene',
  );
  await tab.done();
});

test('a pivot value follows the column format, and its count stays a plain number', { skip }, async () => {
  const tab = await open('grid-pivot.html', 'money&rows=200');
  await tab.waitForFunction(() => document.querySelector('.fs-grid-body [role=row] [role=gridcell]:not(:empty)') !== null);
  const row = await tab.evaluate(() => {
    const cells = [...document.querySelectorAll('.fs-grid-body [role=row]')]
      .map((r) => [...r.querySelectorAll('[role=gridcell]')].map((c) => c.textContent))
      .find((c) => c.slice(1).some((t) => t !== ''));
    return cells;
  });
  // The pivot pairs each month with a Cost sum and a Cost count: the sum is a value of the column and writes its
  // text, the count is a number of records and does not.
  const values = row.slice(1).filter((t) => t !== '');
  assert.ok(values.length >= 2, `the row holds its values: ${JSON.stringify(row)}`);
  assert.ok(
    values.some((t) => /^\$\d+$/.test(t)),
    `a Cost sum reads as the column writes it: ${JSON.stringify(values)}`,
  );
  assert.ok(
    values.some((t) => /^\d+$/.test(t)),
    `a Cost count stays a plain number: ${JSON.stringify(values)}`,
  );
  await tab.done();
});
