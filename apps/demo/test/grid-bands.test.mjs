// Header bands on the grid pages (`?bands=1|2`): a header row per band level over the columns whose `headerBands`
// name it. Columns next to each other on one side share a band, a column dragged between them splits it, and a
// nameless run is a blank the middle leaves out. The band rows count in aria-rowindex and aria-rowcount, take no
// focus, and move the first body row down; the header cell's name carries its bands ("Plan, Estimate h"). The sheet
// writes the same bands as rows with merges, `bands: false` writes the sheet without them, and a Gantt with bands
// still lines its first bar up with its first row. Builds the demo first. Needs Chrome (CHROME_PATH or the default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist, fixtureDist } from './demo-dist.mjs';
import { assertAligned } from './gantt-page.mjs';

const skip = browserSkip();
const ROW = 32;

let server, fixture, browser, base, fixtureBase;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  // The shadow-root grid lives in its own fixture build, which the suite shares.
  fixture = await serve(fixtureDist('grid-editor-outside-fixture'));
  fixtureBase = `http://127.0.0.1:${fixture.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  fixture?.close();
});

async function open(page, search = '', { at = () => base, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', ...options });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${at()}/${page}${search}`);
  await tab.waitForSelector('[role=gridcell]');
  tab.errors = errors;
  tab.done = async () => {
    assert.deepEqual(errors, [], `page errors on ${page}${search}`);
    await context.close();
  };
  return tab;
}

/** The header of a grid: its rows, the band cells of each band row, and the names the header cells expose. */
const IN_PAGE = `
  const root = window.gridRoot ?? document;
  const grid = root.querySelector('.fs-grid');
  const heads = [...grid.querySelectorAll('.fs-grid-head')];
  const box = (el) => { const r = el.getBoundingClientRect(); return { left: Math.round(r.left), width: Math.round(r.width) }; };
  const bandRows = () => heads.slice(0, heads.length - (grid.querySelector('.fs-grid-fcell') ? 2 : 1))
    .map((row) => [...row.children].map((c) => ({ label: c.textContent, role: c.getAttribute('role'), col: c.getAttribute('aria-colindex'), span: c.getAttribute('aria-colspan'), ...box(c) })));
  const labels = () => bandRows().map((row) => row.map((b) => b.label));
  const header = (text) => [...grid.querySelectorAll('[role=columnheader]')].find((c) => c.querySelector('.fs-grid-label')?.textContent === text);
`;
const read = (tab, body) => tab.evaluate(`(() => {${IN_PAGE}${body}})()`);
const shape = (tab) =>
  read(
    tab,
    `return {
      heads: heads.length,
      bands: bandRows(),
      rowcount: Number(grid.getAttribute('aria-rowcount')),
      firstBody: Number(grid.querySelector('.fs-grid-body [role=row]').getAttribute('aria-rowindex')),
      names: ['Estimate h', 'Spent h', 'Remaining h', 'Effort', 'Region'].map((t) => header(t)?.getAttribute('aria-label') ?? null),
    };`,
  );
const labelsOf = (tab) => read(tab, 'return labels();');
const headerBox = (tab, label) =>
  read(tab, `const r = header(${JSON.stringify(label)}).getBoundingClientRect(); return { left: r.left, right: r.right, mid: r.top + r.height / 2 };`);

test('a band row sits over the columns that name it, numbered and named with the header below', { skip }, async () => {
  const tab = await open('grid.html', '?bands');
  const got = await shape(tab);
  assert.equal(got.heads, 3, 'one band row, the column headers, the filter row');
  assert.equal(got.firstBody, 4, 'the first body row comes after all three');
  assert.deepEqual(
    got.bands[0].map((b) => [b.label, b.role, b.col, b.span]),
    [
      ['', 'presentation', null, null],
      ['Plan', 'columnheader', '4', '2'],
      ['Actual', 'columnheader', '6', null],
      ['Plan', 'columnheader', '7', null],
    ],
    'the two pinned columns and Region name nothing: a blank cell holds the pinned side, the middle has none',
  );
  // Every column header carries a name, with or without a band: the cell holds the column menu button as well as the
  // header text, so a cell left to name itself from its contents reads as both, `Region Region column menu`.
  assert.deepEqual(
    got.names,
    ['Plan, Estimate h', 'Plan, Spent h', 'Actual, Remaining h', 'Plan, Effort', 'Region'],
    'the bands lead the header name; a column without one is named by its text alone',
  );

  // Each band covers exactly the columns under it, and the blank covers the pinned block.
  const widths = await read(
    tab,
    `const w = (t) => box(header(t));
     return { plan: w('Estimate h').width + w('Spent h').width, planLeft: w('Estimate h').left, name: w('Name').left, id: w('ID').left + w('ID').width };`,
  );
  assert.equal(got.bands[0][1].width, widths.plan, 'the Plan band is as wide as its two columns');
  assert.equal(got.bands[0][1].left, widths.planLeft, 'and starts where the first of them starts');
  assert.deepEqual([got.bands[0][0].left, got.bands[0][0].width], [widths.name, widths.id - widths.name], 'the blank fills the pinned block');

  const plain = await open('grid.html', '');
  const was = await shape(plain);
  assert.equal(was.heads, 2, 'without the bands the page keeps the two header rows it always had');
  assert.equal(got.rowcount, was.rowcount + 1, 'the band row counts in aria-rowcount');
  assert.equal(await read(plain, 'return heads.some((h) => h.getAttribute("style") !== null);'), false, 'and no row carries an inline offset');
  await plain.done();
  await tab.done();
});

test('focus moves through the header rows and the column menu opens, with zero, one and two band levels', { skip }, async () => {
  for (const [query, head] of [['', 2], ['?bands', 3], ['?bands=2', 4]]) {
    const tab = await open('grid.html', query);
    const at = () => tab.evaluate(() => ({ row: Number(document.activeElement.parentElement.getAttribute('aria-rowindex')), label: document.activeElement.querySelector('.fs-grid-label')?.textContent ?? null }));
    assert.equal(await read(tab, 'return heads.length;'), head, `${query || 'no bands'}: header rows`);
    // The column header is row -2 whatever the bands do: they sit above it and take no focus.
    await tab.evaluate(() => window.grid.focusCell(-2, 3));
    assert.deepEqual(await at(), { row: head - 1, label: 'Estimate h' }, `${query}: focusCell(-2) lands on the column header`);
    await tab.keyboard.press('ArrowUp');
    assert.deepEqual(await at(), { row: head - 1, label: 'Estimate h' }, `${query}: ArrowUp stays on it, never on a band`);
    await tab.keyboard.press('ArrowDown');
    assert.equal((await at()).row, head, `${query}: ArrowDown reaches the filter row`);
    await tab.keyboard.press('ArrowDown');
    assert.equal((await at()).row, head + 1, `${query}: and then the first body row`);
    await tab.evaluate(() => window.grid.focusCell(0, 3));
    assert.equal((await at()).row, head + 1, `${query}: focusCell(0) is the same first body row`);
    assert.equal(await tab.evaluate(() => Number(document.querySelector('.fs-grid').getAttribute('aria-rowcount')) - window.grid.getRows().rows.length), head, `${query}: aria-rowcount counts the header rows`);
    // The column menu hangs off the header cell, which the bands pushed down.
    await tab.evaluate(() => window.grid.focusCell(-2, 3));
    await tab.keyboard.press('Alt+ArrowDown');
    assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('role')), 'menuitem', `${query}: the menu opens`);
    await tab.keyboard.press('Escape');
    assert.deepEqual(await at(), { row: head - 1, label: 'Estimate h' }, `${query}: Escape returns to the header`);
    await tab.done();
  }
});

test('reorder, hide, show, pin, resize and a restored state each leave the bands over the right columns', { skip }, async () => {
  const tab = await open('grid.html', '?bands');
  const first = await tab.evaluate(() => JSON.parse(JSON.stringify(window.grid.getColumnState())));
  assert.deepEqual(await labelsOf(tab), [['', 'Plan', 'Actual', 'Plan']]);

  // Drag Remaining h (Actual) past Effort: the three Plan columns meet and become one band.
  const from = await headerBox(tab, 'Remaining h');
  const to = await headerBox(tab, 'Effort');
  await tab.mouse.move(from.left + 20, from.mid);
  await tab.mouse.down();
  await tab.mouse.move(to.right - 10, to.mid, { steps: 8 });
  await tab.mouse.up();
  assert.deepEqual(await labelsOf(tab), [['', 'Plan', 'Actual']], 'the drag joined the Plan run and left Actual after it');
  assert.deepEqual(await read(tab, 'return bandRows()[0].map((b) => b.span);'), [null, '3', null], 'the joined band spans three columns');

  // Hide Spent h from its column menu: the band narrows to the two columns left.
  await tab.evaluate(() => window.grid.focusCell(-2, 4));
  await tab.keyboard.press('Alt+ArrowDown');
  for (let i = 0; i < 20; i++) {
    if (await tab.evaluate(() => document.activeElement.textContent === 'Hide column')) break;
    await tab.keyboard.press('ArrowDown');
  }
  await tab.keyboard.press('Enter');
  assert.deepEqual(await read(tab, 'return bandRows()[0].map((b) => [b.label, b.span]);'), [['', null], ['Plan', '2'], ['Actual', null]], 'hiding a column inside a band narrows it');
  assert.equal(await read(tab, 'return heads.length;'), 3, 'and the header keeps its height');

  // Show it again, pin Estimate h left, then widen it: the band follows its side and its width.
  await tab.evaluate(() => {
    const s = window.grid.getColumnState();
    window.grid.setColumnState({ ...s, columns: s.columns.map((c) => (c.id === 'm2' ? { ...c, hidden: false } : c)) });
  });
  assert.deepEqual(await labelsOf(tab), [['', 'Plan', 'Actual']], 'showing it puts the column back under the band');
  await tab.evaluate(() => window.grid.pinColumn('m1', 'start'));
  assert.deepEqual(await labelsOf(tab), [['', 'Plan', 'Plan', 'Actual']], 'the pinned column leaves the band in the middle and makes its own');
  const before = await read(tab, 'return bandRows()[0][1].width;');
  const grip = await headerBox(tab, 'Estimate h');
  await tab.mouse.move(grip.right - 2, grip.mid);
  await tab.mouse.down();
  await tab.mouse.move(grip.right + 40, grip.mid, { steps: 5 });
  await tab.mouse.up();
  const after = await read(tab, 'return [bandRows()[0][1].width, box(header("Estimate h")).width];');
  assert.ok(after[0] > before, `the drag widened the band: ${before} to ${after[0]}`);
  assert.equal(after[0], after[1], 'the band over the resized column is as wide as it is');

  // Back to the state the page started with: the bands come back with it.
  await tab.evaluate((s) => window.grid.setColumnState(s), first);
  assert.deepEqual(await labelsOf(tab), [['', 'Plan', 'Actual', 'Plan']], 'the restored state restores the bands');
  await tab.done();
});

test('setColumns rebuilds the bands, and adds or drops header rows with the levels it names', { skip }, async () => {
  const tab = await open('grid.html', '?bands');
  const rowcount = () => read(tab, 'return [heads.length, Number(grid.getAttribute("aria-rowcount")), Number(grid.querySelector(".fs-grid-body [role=row]").getAttribute("aria-rowindex"))];');
  const base = await rowcount();

  // New objects with the same ids and the same bands: the header does not move.
  await tab.evaluate(() => window.grid.setColumns(window.columns.map((c) => ({ ...c }))));
  assert.deepEqual(await labelsOf(tab), [['', 'Plan', 'Actual', 'Plan']]);
  assert.deepEqual(await rowcount(), base, 'rebuilt columns keep the header rows');

  // The same ids with other names: the labels change where the names do.
  await tab.evaluate(() => window.grid.setColumns(window.columns.map((c) => (c.headerBands ? { ...c, headerBands: c.headerBands.map((b) => (b === 'Plan' ? 'Baseline' : b)) } : c))));
  assert.deepEqual(await labelsOf(tab), [['', 'Baseline', 'Actual', 'Baseline']]);
  assert.deepEqual(await rowcount(), base);

  // A second level adds a row, and the Actual column, which names none, leaves it blank.
  await tab.evaluate(() => window.grid.setColumns(window.columns.map((c) => (c.headerBands ? { ...c, headerBands: [...c.headerBands, `${c.id} deep`] } : c))));
  assert.deepEqual(await labelsOf(tab), [
    ['', 'Plan', 'Actual', 'Plan'],
    ['', 'm1 deep', 'm2 deep', 'm3 deep', 'm4 deep'],
  ]);
  assert.deepEqual(await rowcount(), [base[0] + 1, base[1] + 1, base[2] + 1], 'the second level pushes every row down one');

  // No bands at all: back to the two header rows the page has without them.
  await tab.evaluate(() => window.grid.setColumns(window.columns.map(({ headerBands, ...c }) => c)));
  assert.deepEqual(await labelsOf(tab), []);
  assert.deepEqual(await rowcount(), [2, base[1] - 1, 3]);
  assert.equal(await read(tab, 'return heads.some((h) => h.style.top !== "");'), false, 'and the rows drop the offsets the bands gave them');
  await tab.done();
});

test('a band keeps its label in view and its pinned blank in place while the columns scroll sideways', { skip }, async () => {
  for (const [page, rtl] of [['grid.html', false], ['grid-rtl.html', true]]) {
    const tab = await open(page, '?bands');
    const at = () =>
      read(
        tab,
        `const b = bandRows()[0];
         const g = grid.getBoundingClientRect();
         const label = b.find((c) => c.label === 'Plan');
         const span = [...grid.querySelectorAll('.fs-grid-band')].find((c) => c.textContent === 'Plan').firstElementChild.getBoundingClientRect();
         return { blank: b[0].left - Math.round(g.left), band: label.left - Math.round(g.left), text: Math.round(${rtl} ? g.right - span.right : span.left - g.left) };`,
      );
    const start = await at();
    // Far enough that the band starts behind the 260 px of pinned columns, where its label has to stick.
    await tab.evaluate((rtl) => void (document.querySelector('.fs-grid').scrollLeft = rtl ? -200 : 200), rtl);
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const moved = await at();
    assert.equal(moved.blank, start.blank, `${page}: the blank over the pinned columns does not move`);
    assert.notEqual(moved.band, start.band, `${page}: the band itself scrolls with its columns`);
    assert.ok(Math.abs(moved.text - 260) <= 1, `${page}: the label sticks past the 260 px of pinned columns, not at ${moved.text}`);
    await tab.done();
  }
});

test('axe finds no serious or critical violation with bands, and forced colours keep their text', { skip }, async () => {
  const tab = await open('grid.html', '?bands=2');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const violations = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(violations, []);
  await tab.done();

  const forced = await open('grid.html', '?bands=2', { forcedColors: 'active' });
  const paint = await read(forced, 'const b = [...grid.querySelectorAll(".fs-grid-band")].find((c) => c.textContent === "Plan"); const cs = getComputedStyle(b); return { color: cs.color, text: b.textContent, shown: b.getBoundingClientRect().width > 0 };');
  assert.equal(paint.shown, true);
  assert.notEqual(paint.color, 'rgba(0, 0, 0, 0)', 'forced colours keep the band text painted');
  await forced.done();
});

test('the four wrappers and a shadow root draw the same bands as the vanilla page', { skip }, async () => {
  const want = [['', 'Plan', 'Actual', 'Plan']];
  for (const page of ['grid-react.html', 'grid-vue.html', 'grid-svelte.html', 'grid-angular.html']) {
    const tab = await open(page, '?bands');
    assert.deepEqual(await labelsOf(tab), want, page);
    await tab.done();
  }
  const shadow = await open('index.html', '?shadow&bands', { at: () => fixtureBase });
  assert.deepEqual(await labelsOf(shadow), [['Plan']], 'a grid in a shadow root draws its band row too');
  assert.equal(await read(shadow, 'return grid.style.getPropertyValue("--fs-grid-lw");'), '0px', 'and gets the offset its sticky labels read');
  await shadow.done();
});

test('the sheet writes the bands as merged rows above the header, and bands false writes the sheet without them', { skip }, async () => {
  const tab = await open('grid.html', '?bands=2');
  const got = await tab.evaluate(() => {
    const s = window.gridSheet(window.grid);
    const value = (c) => (c !== null && typeof c === 'object' && 'value' in c ? c.value : c);
    return { rows: s.rows.slice(0, 3).map((r) => (Array.isArray(r) ? r : r.cells).slice(0, 8).map(value)), merges: s.merges, freeze: s.freeze, off: window.gridSheet(window.grid, { bands: false }) };
  });
  assert.deepEqual(got.rows[0].slice(3, 7), ['Plan', null, 'Actual', 'Plan'], 'the outer band row');
  assert.deepEqual(got.rows[1].slice(3, 7), ['Dates', null, null, 'Totals'], 'the level the Actual column leaves blank');
  assert.deepEqual(got.rows[2].slice(0, 4), ['Name', 'ID', 'Region', 'Estimate h'], 'then the header row');
  assert.deepEqual(
    got.merges.filter((m) => m.col === 3),
    [{ row: 0, col: 3, rows: 1, cols: 2 }, { row: 1, col: 3, rows: 1, cols: 2 }],
    'each band of two columns is merged',
  );
  assert.equal(got.freeze.rows, 3, 'the band rows freeze with the header');
  assert.equal(got.off.merges, undefined, 'bands false writes no merge');
  assert.deepEqual(got.off.freeze, { rows: 1, cols: got.freeze.cols }, 'and freezes the header row alone');

  const plain = await open('grid.html', '');
  const same = await plain.evaluate(() => JSON.stringify(window.gridSheet(window.grid, { format: 'csv' })));
  const off = await tab.evaluate(() => JSON.stringify(window.gridSheet(window.grid, { format: 'csv', bands: false })));
  assert.equal(off, same, 'with bands off the sheet is the one the page writes without them');
  await plain.done();
  await tab.done();
});

test('a pivot keeps the band rows it draws of its own', { skip }, async () => {
  const tab = await open('grid-pivot.html', '');
  const got = await read(tab, 'return { bands: bandRows(), heads: heads.length };');
  assert.ok(got.bands.length >= 1, 'the pivot still draws its column levels');
  assert.deepEqual([...new Set(got.bands.flat().map((b) => b.role))], ['columnheader'], 'every pivot band cell stays a columnheader');
  await tab.done();
});

test('a Gantt with a band over Start and End still lines its bars up with its rows', { skip }, async () => {
  for (const query of ['?tasks=200', '?tasks=200&bands']) {
    const tab = await open('gantt.html', query);
    await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
    const head = await tab.evaluate(() => ({
      rows: document.querySelectorAll('.fs-grid-head').length,
      height: Math.round(document.querySelector('.fs-gantt-scale').getBoundingClientRect().height),
    }));
    assert.equal(head.rows, query.includes('bands') ? 2 : 1, `${query}: the task table's header rows`);
    // The chart head is the taller of the table's header rows and the scale's own two rows of 24 px.
    assert.equal(head.height, Math.max(head.rows * ROW, 48), `${query}: the chart head covers the header rows`);
    assert.ok(await assertAligned(tab, query), `${query}: every bar on screen sits beside the row that names it`);
    await tab.done();
  }
});
