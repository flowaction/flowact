// Grouping by the user on test/grid-groups-fixture: from the column menu by pointer and keyboard, over a server of one
// million records that is asked for a branch when it opens and never twice, and over records in the page, where the
// view goes through JSON into a new grid and shows the same rows. Builds the fixture into a temp dir. Needs a browser.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('grid-groups-fixture'));
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(search = '') {
  const context = await browser.newContext({ viewport: { width: 1000, height: 600 }, locale: 'en-US' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base + search);
  await tab.waitForFunction(() => window.app);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'no page errors');
    await context.close();
  };
  return tab;
}

/** The first rows as the user reads them: a group's text, or a record's name. */
const rows = (tab, n = 20) =>
  tab.evaluate(
    (count) =>
      [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
        .sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'))
        .slice(0, count)
        .map((r) => r.querySelector('.fs-grid-group')?.lastChild.textContent ?? r.querySelector('[role=gridcell]')?.textContent),
    n,
  );
const menu = async (tab, header) => {
  const cell = tab.locator('[role=columnheader]', { hasText: header });
  await cell.hover();
  await cell.locator('.fs-grid-menu').click();
};
const items = (tab) => tab.locator('[role=menuitem]').allTextContents();

test('one million records in two levels: a group asks for what shows of it, once', { skip }, async () => {
  const tab = await open('?server');
  const calls = () => tab.evaluate(() => window.app.calls);
  const group = (text) => tab.locator('.fs-grid-group', { hasText: text });
  await group('JP').waitFor();
  assert.match((await rows(tab))[1], /JP.*250,?000.*1,?250,?000/);
  assert.equal(await tab.evaluate(() => window.app.grid.getRows().rows.length), 4);

  // The second level, from the menu.
  await menu(tab, 'Team');
  await tab.getByRole('menuitem', { name: 'Group by this column' }).click();
  await group('JP').waitFor();
  assert.deepEqual((await calls()).slice(1), [[[], 0, 100]]);

  await group('JP').locator('.fs-grid-toggle').click();
  await group('Team 0').waitFor();
  assert.deepEqual((await calls()).slice(2), [[['JP'], 0, 100]]);
  assert.equal(await tab.evaluate(() => window.app.grid.getRows().rows.length), 254);

  // The keyboard opens the team, whose rows and total are the server's.
  await group(/^\D*Team 1 /).click();
  await tab.keyboard.press('Enter');
  await tab.locator('[role=row]:not([hidden]) > [role=gridcell]', { hasText: /^Order 0$/ }).waitFor();
  assert.deepEqual((await calls()).slice(3), [[['JP', 'Team 1'], 0, 100]]);
  assert.match((await rows(tab))[3], /Team 1 .*5,?000/);
  assert.match(await tab.locator('.fs-grid-foot').textContent(), /5,?000,?000/);

  // Scrolling into the middle of the team asks for the blocks there and none before them.
  await tab.evaluate(() => window.app.grid.focusCell(3 + 750, 0));
  await tab.locator('[role=row]:not([hidden]) > [role=gridcell]', { hasText: /^Order 749$/ }).waitFor();
  const far = (await calls()).slice(4);
  assert.ok(far.length <= 2 && far.every(([parent, start]) => parent.length === 2 && start >= 600), JSON.stringify(far));

  // Closed and open again: nothing is asked for.
  const before = (await calls()).length;
  await tab.evaluate(() => window.app.grid.focusCell(1, 0));
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => window.app.grid.getRows().rows.length), 4);
  await tab.keyboard.press('Enter');
  await tab.locator('[role=row]:not([hidden]) > [role=gridcell]', { hasText: /^Order 0$/ }).waitFor();
  assert.equal(await tab.evaluate(() => window.app.grid.getRows().rows.length), 1254);
  assert.equal((await calls()).length, before);
  await tab.done();
});

test('the user groups from the menu, and the view restores the same rows', { skip }, async () => {
  const tab = await open();
  const flat = await rows(tab);
  assert.equal(await tab.evaluate(() => 'group' in window.app.grid.getColumnState()), false);
  await menu(tab, 'Name');
  assert.equal((await items(tab)).some((t) => /group/i.test(t)), false, 'a column that does not ask for it offers no grouping');
  await tab.keyboard.press('Escape');

  await menu(tab, 'Region');
  await tab.getByRole('menuitem', { name: 'Group by this column' }).click();
  // The keyboard way to the same menu, and a calendar unit.
  await tab.locator('[role=columnheader]', { hasText: 'Due' }).focus();
  await tab.keyboard.press('Alt+ArrowDown');
  assert.deepEqual((await items(tab)).filter((t) => /group/i.test(t)), ['Group by month', 'Group by year']);
  await tab.getByRole('menuitem', { name: 'Group by month' }).press('Enter');
  await tab.locator('.fs-grid-group', { hasText: 'Jan 2026' }).first().waitFor();
  await tab.locator('.fs-grid-group', { hasText: 'KR' }).locator('.fs-grid-toggle').click();
  await tab.evaluate(() => {
    const { grid } = window.app;
    grid.setColumnState({ ...grid.getColumnState(), sort: [{ col: 'cost', dir: 'desc' }], filters: { cost: { kind: 'number', min: 15 } } });
  });
  const shown = await rows(tab);
  assert.equal(shown.some((t) => /KR/.test(t)), true);
  assert.deepEqual(shown.filter((t) => t.length === 1), ['B', 'D', 'C', 'F']);
  const view = await tab.evaluate(() => {
    const text = JSON.stringify(window.app.grid.getView());
    window.app.make(JSON.parse(text));
    return JSON.parse(text);
  });
  assert.deepEqual(await rows(tab), shown);
  assert.deepEqual([view.state.group, view.collapsedGroups], [[{ col: 'region' }, { col: 'due', unit: 'month' }], ['["KR"]']]);

  await menu(tab, 'Due');
  await tab.getByRole('menuitem', { name: 'Ungroup' }).click();
  await menu(tab, 'Region');
  await tab.getByRole('menuitem', { name: 'Ungroup' }).click();
  await tab.evaluate(() => window.app.grid.setColumnState({ ...window.app.grid.getColumnState(), sort: [], filters: {} }));
  assert.deepEqual(await rows(tab), flat);

  // A view with a pivot, and the records behind its cells as the filter of a plain grid.
  const behind = await tab.evaluate(() => {
    const { grid, make } = window.app;
    const { state } = grid.getView();
    const only = { ...state, filters: { cost: { kind: 'number', min: 15 } } };
    make({ version: 1, state: only, pivot: { rows: ['region'], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum' }] } });
    const pivot = window.app.grid;
    const last = pivot.getRows().rows.length;
    // US in January, the empty dates, the total, and no cell.
    const cells = [pivot.getPivotFilter(2, 1), pivot.getPivotFilter(last, 4), pivot.getPivotFilter(last, 5), pivot.getPivotFilter(9, 9)];
    const again = JSON.parse(JSON.stringify(pivot.getView()));
    make(again);
    const text = document.querySelector('.fs-grid-foot').textContent;
    return [text, ...cells.map((where) => {
      if (!where) return null;
      make({ version: 1, state: { ...state, where } });
      return window.app.grid.getRows().rows.map((r) => r.id);
    })];
  });
  assert.deepEqual(behind, ['Total70206050200', [3, 4], [5], [2, 3, 4, 5, 6], null]);
  await tab.done();
});

test('loadAllRows reads every group of a grouped server, folded ones too, and the sheet keeps their levels', { skip }, async () => {
  const tab = await open('?server&teams=2&rows=150');
  await tab.locator('.fs-grid-group', { hasText: 'JP' }).waitFor();
  await menu(tab, 'Team');
  await tab.getByRole('menuitem', { name: 'Group by this column' }).click();
  await tab.locator('.fs-grid-group', { hasText: 'JP' }).waitFor();
  const got = await tab.evaluate(async () => {
    const { grid, store, loadAllRows, gridSheet } = window.app;
    const rows = await loadAllRows(grid);
    const sheet = gridSheet(grid, { rows });
    const text = (r) => (r.cells ?? r).map((c) => (c !== null && typeof c === 'object' ? c.value : c));
    return { first: sheet.rows.slice(1, 4).map((r) => [r.level, ...text(r)]), last: text(sheet.rows.at(-1)), rows: sheet.rows.length, records: rows.records.size, changed: rows.changed, stored: store.ids().length, shown: grid.getRows().rows.length };
  });
  assert.deepEqual(got, {
    first: [[0, 'EU (300)', null, null, 1_250_000], [1, 'Team 0 (150)', null, null, 5000], [2, 'Order 0', 'EU', 'Team 0', 1]],
    last: ['Total', null, null, 5_000_000], rows: 1 + 4 * (1 + 2 * 151) + 1, records: 1200, changed: false, stored: 0, shown: 4,
  });
  await tab.done();
});
