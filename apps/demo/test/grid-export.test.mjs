// Export on grid.html?aggregate and grid-time.html: after a sort and a filter, the Export CSV and Export XLSX buttons
// download files that, read back with @flowact/export, match the grid on screen cell by cell: the header row, every
// group and record row in order with its outline level, and the summary row. Time cells are ISO 8601 text in the CSV
// and date or date-time cells in the XLSX, both in the grid's display zone. On grid-pivot.html a filtered, sorted,
// pinned, and folded pivot reads back as its band rows (merged in the XLSX), header row, lines with their tree level,
// and total row, and a refused pivot as its refusal. Group cells hold the messages.groupRow text the page shows.
// gridSheet options pick a hidden column, reorder and rename columns, format one, and colour its cells in the XLSX.
// A work duration column goes to the CSV as its screen text and to the XLSX as minutes / 1440 under [h]:mm.
// Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { dateFromSerial, parseCsv, readXlsx, toXlsx } from '../../../packages/export/src/index.ts';

const skip = browserSkip();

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

/** Opens a page with the grid tall and wide enough to mount every row and column. */
async function open(path) {
  const context = await browser.newContext({ viewport: { width: 4800, height: 900 }, locale: 'en-US', timezoneId: 'Asia/Seoul', acceptDownloads: true });
  const tab = await context.newPage();
  tab.external = [];
  await tab.route('**/*', (r) => {
    const url = r.request().url();
    if (new URL(url).hostname === '127.0.0.1') return r.continue();
    tab.external.push(url);
    return r.abort();
  });
  await tab.goto(`${base}/${path}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate(() => void (document.getElementById('root').style.height = '2400px'));
  await frames(tab);
  tab.done = () => context.close();
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function download(tab, name) {
  const [file] = await Promise.all([tab.waitForEvent('download'), tab.getByRole('button', { name }).click()]);
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}

/** The grid on screen: header labels, body rows with their aria-level and cell texts, and the summary cells. */
const screen = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    const byCol = (cells) => [...cells].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex'));
    const textOf = (c) => (c.querySelector('.fs-grid-toggle') ? c.lastChild.textContent : c.textContent);
    const rows = [...g.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
      .sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'))
      .map((r) => {
        const group = r.querySelector('.fs-grid-group');
        return { group: group !== null, level: Number(r.getAttribute('aria-level') ?? 1) - 1, cells: group ? [group.lastChild.textContent] : byCol(r.querySelectorAll('[role=gridcell]')).map(textOf) };
      });
    const foot = g.querySelector('.fs-grid-foot');
    return {
      header: byCol(g.querySelectorAll('.fs-grid-head [role=columnheader]')).map((c) => c.querySelector('.fs-grid-label').textContent),
      rows,
      summary: foot.hidden ? null : byCol(foot.querySelectorAll('[role=gridcell]')).map((c) => c.textContent),
      derived: window.grid.getRows().rows.length,
    };
  });

const ISO = /^\d{4}-\d\d-\d\d(T\d\d:\d\d:\d\d)?$/;
const pad = (n) => String(n).padStart(2, '0');
/** A time as the grid shows it: a space before the time. */
const shownTime = (iso) => iso.replace('T', ' ');
const round2 = (n) => Math.round(n * 100) / 100;

/** An XLSX cell as the grid's text: a date cell as its ISO date, a date-time serial as its wall time. */
function xlsxText(cell, isTime) {
  const value = cell !== null && typeof cell === 'object' && 'value' in cell ? cell.value : cell;
  const format = cell?.style?.format;
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    assert.ok(isTime, 'only time columns hold date cells');
    return `${value.y}-${pad(value.m)}-${pad(value.d)}`;
  }
  if (format === 'datetime') {
    assert.ok(isTime, 'only time columns hold date-time cells');
    const day = Math.floor(value);
    const secs = Math.round((value - day) * 86_400);
    const d = dateFromSerial(day);
    return shownTime(`${d.y}-${pad(d.m)}-${pad(d.d)}T${pad(Math.floor(secs / 3600))}:${pad(Math.floor(secs / 60) % 60)}:${pad(secs % 60)}`);
  }
  assert.ok(!isTime || typeof value === 'number', `a time cell is a date, not ${JSON.stringify(value)}`);
  return String(value);
}

/** Checks a summary cell from a file against the grid's `fn value` text: the file holds the value, typed, unrounded. */
function sameSummary(file, shown, where) {
  const m = /^(sum|avg|min|max|count) (.*)$/.exec(shown);
  if (!m) return assert.equal(file, shown, where);
  const [, fn, value] = m;
  if (fn === 'avg') return assert.equal(String(round2(Number(file))), value, where);
  assert.equal(file, value, where);
}

/** Compares a file read back as rows of text cells (plus outline levels for XLSX) with the grid on screen. */
function compare(file, seen, times, label) {
  const n = seen.header.length;
  assert.deepEqual(file[0].cells, seen.header, `${label}: header row`);
  assert.equal(file.length, 1 + seen.rows.length + (seen.summary ? 1 : 0), `${label}: one file row per grid row`);
  seen.rows.forEach((row, i) => {
    const got = file[i + 1];
    if (got.level !== undefined) assert.equal(got.level, row.level, `${label}: row ${i} outline level`);
    if (row.group) {
      // On screen a group row is one text, `North (12) · Cost sum 340`; the file has the name and a value per column.
      const [name, ...totals] = row.cells[0].split(' · ');
      assert.equal(got.cells[0], name, `${label}: group row ${i} name`);
      for (let d = 1; d < n; d++) {
        const shown = totals.find((t) => t.startsWith(`${seen.header[d]} `))?.slice(seen.header[d].length + 1);
        sameSummary(got.cells[d], shown ?? '', `${label}: group row ${i} ${seen.header[d]}`);
      }
    } else assert.deepEqual(got.cells, row.cells, `${label}: record row ${i}`);
  });
  if (seen.summary) seen.summary.forEach((shown, d) => sameSummary(file.at(-1).cells[d], shown, `${label}: summary ${seen.header[d]}`));
  for (const d of times) assert.ok(seen.rows.some((r) => !r.group && r.cells[d] !== ''), `${label}: time column ${seen.header[d]} has values`);
}

/** Exports both files and compares them with the grid; `timeHeaders` name the date columns. */
async function exportAndCompare(tab, timeHeaders) {
  const seen = await screen(tab);
  const times = timeHeaders.map((h) => seen.header.indexOf(h));
  assert.ok(!times.includes(-1), 'every time column is visible');
  assert.equal(seen.rows.length, seen.derived, 'every derived row is mounted');
  for (const r of seen.rows) if (!r.group) assert.equal(r.cells.length, seen.header.length, 'every column is mounted');

  const csv = await download(tab, 'Export CSV');
  assert.match(csv.name, /\.csv$/);
  const parsed = parseCsv(csv.bytes.toString('utf8'));
  assert.equal(parsed.delimiter, ',');
  const width = seen.header.length;
  for (const record of parsed.rows.slice(1, seen.summary ? -1 : undefined)) for (const d of times) if (record[d]) assert.match(record[d], ISO, 'CSV time cells are ISO 8601');
  const csvRows = parsed.rows.map((cells) => ({ cells: cells.map((c, d) => (times.includes(d) ? shownTime(c) : c)) }));
  compare(csvRows, seen, times, 'CSV');

  const xlsx = await download(tab, 'Export XLSX');
  assert.match(xlsx.name, /\.xlsx$/);
  const book = await readXlsx(new Uint8Array(xlsx.bytes));
  assert.equal(book.sheets.length, 1);
  const xlsxRows = book.sheets[0].rows.map((row, i) => {
    const cells = 'cells' in row ? row.cells : row;
    return { level: 'cells' in row ? (row.level ?? 0) : 0, cells: Array.from({ length: width }, (_, d) => xlsxText(cells[d] ?? null, i > 0 && times.includes(d))) };
  });
  xlsxRows[0].level = undefined;
  if (seen.summary) xlsxRows.at(-1).level = undefined;
  compare(xlsxRows, seen, times, 'XLSX');
  assert.deepEqual(tab.external, [], 'exporting requests nothing outside the page');
  return seen;
}

test('grid.html: sorted, filtered, grouped rows with a summary export to CSV and XLSX as the grid shows them', { skip }, async () => {
  const tab = await open('grid.html?aggregate&rows=40');
  await tab.locator('.fs-grid-head [role=columnheader]', { hasText: 'Estimate h' }).first().click();
  await tab.getByRole('textbox', { name: 'Name filter' }).fill('Discovery');
  await frames(tab);
  const state = await tab.evaluate(() => window.grid.getColumnState());
  assert.deepEqual(state.sort, [{ col: 'm1', dir: 'asc' }]);
  assert.equal(state.filters.name?.value, 'Discovery');
  const seen = await exportAndCompare(tab, ['Due']);
  assert.ok(seen.rows.some((r) => r.group) && seen.rows.some((r) => r.level >= 2), 'group rows and nested tree rows are covered');
  assert.ok(seen.rows.length < 44, 'the filter dropped rows');
  await tab.done();
});

test('grid.html: xlsx group cells use the messages.groupRow text', { skip }, async () => {
  const tab = await open('grid.html?aggregate&rows=40&messages=custom');
  const seen = await exportAndCompare(tab, ['Due']);
  const groups = seen.rows.filter((r) => r.group);
  assert.ok(groups.length > 0 && groups.every((r) => r.cells[0].startsWith('Gruppe ')), 'the page shows the custom group row text');
  await tab.done();
});

test('gridSheet options choose, order and rename columns', { skip }, async () => {
  const tab = await open('grid.html?aggregate&rows=40');
  const HIGH = { fill: '#ffeb9c', color: '#9c5700' };
  const { plain, sheet, records } = await tab.evaluate((high) => {
    const state = window.grid.getColumnState();
    window.grid.setColumnState({ ...state, columns: state.columns.map((c) => (c.id === 'm2' ? { ...c, hidden: true } : c)) });
    const plain = window.gridSheet(window.grid);
    const sheet = window.gridSheet(window.grid, {
      columns: [{ id: 'id' }, { id: 'name', header: 'Item' }, { id: 'm2', header: 'Second' }, { id: 'm1', format: 'thousands' }],
      style: ({ column, value }) => (column === 'm1' && value >= 500 ? high : undefined),
    });
    return { plain, sheet, records: window.grid.getRows().rows.map((r) => (r.kind === 'record' ? window.store.get(r.id) : null)) };
  }, HIGH);
  const cells = (row) => row.cells ?? row;
  const values = (row) => cells(row).map((c) => (c !== null && typeof c === 'object' && 'value' in c ? c.value : c));
  assert.ok(!values(plain.rows[0]).includes('Spent h'), 'Spent h is hidden on screen');
  assert.deepEqual(values(sheet.rows[0]), ['ID', 'Item', 'Second', 'Estimate h']);
  assert.deepEqual(sheet.freeze, { rows: 1, cols: 2 }, 'ID and Name are pinned left');
  assert.equal(sheet.columns.length, 4);
  let high = 0;
  records.forEach((rec, i) => {
    const row = sheet.rows[i + 1];
    assert.equal(row.level, plain.rows[i + 1].level, `row ${i} outline level`);
    if (!rec) {
      const [name, tree, second, first] = cells(row);
      assert.deepEqual([name, tree], [cells(plain.rows[i + 1])[0], null], `group row ${i} keeps the group's name`);
      assert.ok([second, first].every((c) => typeof c.value === 'number' && c.style.bold), `group row ${i} totals are numbers`);
      return assert.equal(first.style.format, 'thousands', `group row ${i} takes the column's number format`);
    }
    assert.deepEqual(values(row), [rec.id, rec.name, rec.metrics[1], rec.metrics[0]], `record row ${i}`);
    const m1 = rec.metrics[0] >= 500 ? { format: 'thousands', ...HIGH } : { format: 'thousands' };
    if (rec.metrics[0] >= 500) high++;
    assert.deepEqual(cells(row)[3], { value: rec.metrics[0], style: m1 }, `record row ${i} Estimate h style`);
  });
  assert.ok(high > 0 && high < records.filter(Boolean).length, 'some Estimate h cells are coloured, some not');
  const sum = values(plain.rows.at(-1))[values(plain.rows[0]).indexOf('Estimate h')];
  assert.deepEqual(values(sheet.rows.at(-1)).slice(0, 2), [null, 'Total'], 'the tree column, now second, holds the total label');
  assert.equal(typeof values(sheet.rows.at(-1))[2], 'number', 'the hidden column keeps its average');
  assert.deepEqual(cells(sheet.rows.at(-1))[3], { value: sum, style: { format: 'thousands', bold: true } }, 'the summary keeps the Estimate h sum, formatted');

  const back = (await readXlsx(await toXlsx({ sheets: [sheet] }))).sheets[0];
  assert.equal(back.rows.length, sheet.rows.length);
  back.rows.forEach((row, i) => assert.deepEqual(Array.from({ length: 4 }, (_, d) => cells(row)[d] ?? null), cells(sheet.rows[i]), `xlsx row ${i} reads back`));
  await tab.done();
});

test('a duration column exports minutes/1440 with the duration format to XLSX; CSV keeps 1d 4h', { skip }, async () => {
  const tab = await open('grid.html?rows=40');
  await tab.evaluate(() => {
    const field = { basis: 'work', read: (r) => r.metrics[0], write: (r) => r };
    window.grid.setColumns([...window.columns, { id: 'work', header: 'Work', duration: field, workDay: { hoursPerDay: 8, daysPerWeek: 5 }, aggregate: 'sum' }]);
  });
  await frames(tab);
  const seen = await screen(tab);
  const d = seen.header.indexOf('Work');
  assert.ok(d >= 0 && seen.rows.length === seen.derived, 'the Work column and every row are mounted');
  const minutes = await tab.evaluate(() => window.grid.getRows().rows.map((r) => (r.kind === 'record' ? window.store.get(r.id).metrics[0] : { sum: r.aggregates.work })));
  const total = minutes.reduce((a, m) => a + (typeof m === 'number' ? m : 0), 0);
  assert.ok(seen.rows.some((r) => /^\d+d( \d+h)?/.test(r.cells[d] ?? '')), 'the screen shows work days');
  assert.match(seen.summary[d], /^sum \d+[wd] /, 'the summary shows the sum in work weeks and days');

  const csv = parseCsv((await download(tab, 'Export CSV')).bytes.toString('utf8')).rows;
  const groupSum = (row) => / · Work sum ([^·]+)$/.exec(row.cells[0])?.[1] ?? '';
  seen.rows.forEach((row, i) => assert.equal(csv[i + 1][d], row.group ? groupSum(row) : row.cells[d], `CSV row ${i} holds the screen text`));
  assert.ok(seen.rows.some((row) => row.group && groupSum(row) !== ''), 'a group row sums the work');
  assert.equal(csv.at(-1)[d], seen.summary[d].replace(/^sum /, ''), 'the CSV sum is the screen text too');

  const book = await readXlsx(new Uint8Array((await download(tab, 'Export XLSX')).bytes));
  const rows = book.sheets[0].rows.map((r) => ('cells' in r ? r.cells : r));
  minutes.forEach((m, i) => assert.deepEqual(rows[i + 1][d], typeof m === 'number' ? { value: m / 1440, style: { format: 'duration' } } : { value: m.sum / 1440, style: { bold: true, format: 'duration' } }, `XLSX row ${i}`));
  assert.deepEqual(rows.at(-1)[d], { value: total / 1440, style: { bold: true, format: 'duration' } }, 'the sum is a day fraction too');
  await tab.done();
});

test('grid-time.html: time columns export as ISO text in CSV and date cells in XLSX, in the display zone', { skip }, async () => {
  const tab = await open('grid-time.html');
  const created = tab.locator('.fs-grid-head [role=columnheader]', { hasText: 'Created' });
  await created.click();
  await created.click();
  await tab.getByRole('textbox', { name: 'Summary filter' }).fill('e');
  await frames(tab);
  const state = await tab.evaluate(() => window.grid.getColumnState());
  assert.deepEqual(state.sort, [{ col: 'created', dir: 'desc' }]);
  const seen = await exportAndCompare(tab, ['Start', 'Due', 'Created', 'Resolved']);
  assert.ok(seen.rows.length < 10, 'the filter dropped rows');
  await tab.done();
});

/** The pivot on screen: each band row's cells by column and span, the header labels, the body rows with their level, and the total row. */
const pivotScreen = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    const byRow = (rows) => [...rows].sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'));
    const byCol = (cells) => [...cells].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex'));
    const textOf = (c) => (c.querySelector('.fs-grid-toggle') ? c.lastChild.textContent : c.textContent);
    const heads = byRow(g.querySelectorAll('.fs-grid-head'));
    return {
      bands: heads.slice(0, -1).map((r) => byCol(r.children).map((c) => ({ col: c.getAttribute('aria-colindex') - 1, span: Number(c.getAttribute('aria-colspan') ?? 1), text: c.textContent }))),
      header: byCol(heads.at(-1).querySelectorAll('[role=columnheader]')).map((c) => c.querySelector('.fs-grid-label').textContent),
      rows: byRow(g.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')).map((r) => ({ level: Number(r.getAttribute('aria-level') ?? 1) - 1, cells: byCol(r.querySelectorAll('[role=rowheader], [role=gridcell]')).map(textOf) })),
      summary: byCol(g.querySelectorAll('.fs-grid-foot [role=gridcell], .fs-grid-foot [role=rowheader]')).map((c) => c.textContent),
      derived: window.grid.getRows().rows.length,
    };
  });

test('grid-pivot.html: a filtered, sorted, pinned, and folded pivot exports to CSV and XLSX with the cells it shows', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  await tab.evaluate(() =>
    window.demo.pivot({
      rows: ['status', 'owner'],
      columns: [{ column: 'due', unit: 'year' }, { column: 'due', unit: 'quarter' }],
      values: [{ column: 'cost', fn: 'sum' }, { column: 'due', fn: 'min' }],
    }),
  );
  await tab.evaluate(() => window.grid.setColumnState({ columns: [], sort: [], filters: { due: { kind: 'date', from: '2025-04-01', to: '2026-09-30' } } }));
  await frames(tab);
  await tab.locator('.fs-grid-head [role=columnheader]', { hasText: 'Cost sum' }).first().click();
  await tab.evaluate(() => window.grid.pinColumn('[]0', 'start'));
  await frames(tab);
  assert.equal((await tab.evaluate(() => window.grid.getColumnState())).sort.length, 1, 'a value column sorts the lines');
  await tab.locator('.fs-grid-body [role=row][aria-expanded=true] .fs-grid-toggle').first().click();
  await frames(tab);

  const seen = await pivotScreen(tab);
  const width = seen.header.length;
  assert.equal(seen.rows.length, seen.derived, 'every line is mounted');
  for (const r of seen.rows) assert.equal(r.cells.length, width, 'every column is mounted');
  assert.equal(seen.bands.length, 2, 'two band rows');
  assert.equal(seen.header[1], 'Cost sum', 'the pinned total column follows the row header');
  assert.ok(seen.rows.some((r) => r.level === 1) && seen.rows.some((r) => r.level === 0), 'subtotal and owner lines');
  assert.ok(seen.rows.length < 63, 'a status is folded');
  assert.ok(seen.rows.flatMap((r) => r.cells).some((c) => ISO.test(c)), 'date min cells are shown');
  const bandRow = (row) => {
    const cells = Array(width).fill('');
    for (const b of row) cells[b.col] = b.text;
    return cells;
  };
  const expected = [...seen.bands.map(bandRow), seen.header, ...seen.rows.map((r) => r.cells), seen.summary];
  const merges = seen.bands.flatMap((row, r) => row.filter((b) => b.span > 1 && b.text).map((b) => ({ row: r, col: b.col, rows: 1, cols: b.span })));
  assert.ok(merges.some((m) => m.cols > 2), 'a year band spans its quarters');

  const csv = await download(tab, 'Export CSV');
  assert.equal(csv.name, 'pivot.csv');
  assert.deepEqual(parseCsv(csv.bytes.toString('utf8')).rows, expected, 'CSV: every band, header, line, and total cell');

  const xlsx = await download(tab, 'Export XLSX');
  const [sheet] = (await readXlsx(new Uint8Array(xlsx.bytes))).sheets;
  const cellsOf = (row) => ('cells' in row ? row.cells : row);
  const xlsxRows = sheet.rows.map((row) => Array.from({ length: width }, (_, d) => {
    const cell = cellsOf(row)[d] ?? null;
    const value = cell !== null && typeof cell === 'object' && 'value' in cell ? cell.value : cell;
    if (value === null) return '';
    if (typeof value === 'object') return `${value.y}-${pad(value.m)}-${pad(value.d)}`;
    return String(value);
  }));
  assert.deepEqual(xlsxRows, expected, 'XLSX: every band, header, line, and total cell');
  assert.deepEqual(sheet.merges, merges, 'XLSX: each band merges over its columns');
  const body = sheet.rows.slice(seen.bands.length + 1, -1);
  for (const row of [...body, sheet.rows.at(-1)]) for (const cell of cellsOf(row).slice(1)) if (cell !== null) assert.ok(['number', 'object'].includes(typeof (cell.value ?? cell)), `XLSX: a value cell is a number or a date, not ${JSON.stringify(cell)}`);
  assert.deepEqual(body.map((row) => ('cells' in row ? (row.level ?? 0) : 0)), seen.rows.map((r) => r.level), 'XLSX: each line keeps its tree level');
  assert.deepEqual(sheet.freeze, { rows: 3, cols: 2 });
  assert.deepEqual(tab.external, [], 'exporting requests nothing outside the page');
  await tab.done();
});

test('grid-pivot.html: a pivot refused as too large exports the refusal', { skip }, async () => {
  const tab = await open('grid-pivot.html');
  await tab.evaluate(() => window.demo.pivot({ rows: [{ column: 'due', unit: 'day' }, 'owner'], columns: ['cost'] }));
  await frames(tab);
  const refusal = await tab.textContent('.fs-grid-refused');
  const csv = await download(tab, 'Export CSV');
  assert.deepEqual(parseCsv(csv.bytes.toString('utf8')).rows, [[refusal]]);
  await tab.done();
});

/** Every mounted cell of the pivot by 1-based row and column index: band, header, line, and total cells. */
const mounted = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-grid [role=row]:not([hidden]) [aria-colindex]')].map((c) => ({
      row: Number(c.closest('[aria-rowindex]').getAttribute('aria-rowindex')),
      col: Number(c.getAttribute('aria-colindex')),
      text: (c.querySelector('.fs-grid-label') ?? (c.querySelector('.fs-grid-toggle') ? c.lastChild : c)).textContent,
    })),
  );

test('grid-pivot.html: a pivot of 20,000 day columns exports to xlsx column bands that read back as the screen cells', { skip, timeout: 300_000 }, async (t) => {
  const tab = await open('grid-pivot.html');
  await tab.evaluate(() => window.demo.pivot({ rows: ['status'], columns: [{ column: 'due', unit: 'day' }] }));
  await tab.evaluate(() => window.grid.setColumnState({ columns: [], sort: [], filters: { due: { kind: 'date', from: '2000-01-01', to: '2054-10-03' } } }));
  await frames(tab);
  const colcount = Number(await tab.$eval('.fs-grid', (g) => g.getAttribute('aria-colcount')));
  assert.ok(colcount > 20_000, `20,000 day columns after the row header, got ${colcount}`);

  const xlsx = await download(tab, 'Export XLSX');
  const book = await readXlsx(new Uint8Array(xlsx.bytes));
  const whole = await tab.evaluate(() => window.gridSheet(window.grid));
  const frozen = whole.freeze.cols;
  assert.equal(frozen, 1, 'the pivot freezes its row header column');
  assert.deepEqual(book.sheets.map((s) => s.name), [`${whole.name} 1`, `${whole.name} 2`], 'two column bands, numbered');
  for (const s of book.sheets) assert.deepEqual(s.freeze, whole.freeze, `${s.name} freezes the header rows and the row header`);
  const cellsOf = (row) => ('cells' in row ? row.cells : row);
  const text = (cell) => {
    const value = cell !== null && typeof cell === 'object' && 'value' in cell ? cell.value : cell;
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') return `${value.y}-${pad(value.m)}-${pad(value.d)}`;
    return String(value);
  };
  const [first, second] = book.sheets;
  assert.equal(first.rows.length, whole.rows.length);
  const joined = first.rows.map((row, r) => {
    const a = cellsOf(row);
    const b = cellsOf(second.rows[r]);
    assert.deepEqual(b.slice(0, frozen).map(text), a.slice(0, frozen).map(text), `row ${r + 1}: the second band repeats the row header`);
    return [...Array.from({ length: 16_384 }, (_, c) => text(a[c] ?? null)), ...Array.from({ length: colcount - 16_384 }, (_, c) => text(b[frozen + c] ?? null))];
  });
  const sheetText = whole.rows.map((row) => Array.from({ length: colcount }, (_, c) => text(cellsOf(row)[c] ?? null)));
  assert.deepEqual(joined, sheetText, 'the bands joined are the whole sheet');

  let compared = 0;
  for (const col of [1, 16_383, 16_384, 16_385, 16_386, colcount]) {
    await tab.evaluate((c) => window.grid.focusCell(0, c), col - 1);
    await frames(tab);
    const cells = await mounted(tab);
    assert.ok(cells.some((c) => c.col === col), `column ${col} is mounted`);
    for (const c of cells) assert.equal(joined[c.row - 1][c.col - 1], c.text, `row ${c.row} column ${c.col}`);
    compared += cells.length;
  }
  assert.ok(compared > 100, `${compared} screen cells compared`);
  t.diagnostic(`${colcount} columns, ${whole.rows.length} rows, ${compared} screen cells compared`);
  assert.deepEqual(tab.external, [], 'exporting requests nothing outside the page');
  await tab.done();
});
