// ganttSheet on gantt.html: the task grid written with toXlsx and read back with readXlsx holds the cells the task grid
// shows, row by row with the tree depth as the outline level. Start (a time column) is a date-time cell and End a date
// cell, both Excel date values; Work (a work duration column) is a day fraction under [h]:mm that reads back as the
// 1.5d the page shows at 8 hours a day; the WBS and Predecessors columns hold their screen text. A collapsed summary's
// children are left out as on screen, and so are the new-task input row and a loading row, which the style callback
// never sees. Option errors name ganttSheet. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { dateFromSerial, readXlsx, toXlsx } from '../../../packages/export/src/index.ts';
import { formatDecimalDuration } from '../../../packages/gantt/src/index.ts';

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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** The task grid on screen, every row mounted: header labels, and each row's aria-level and cell texts. */
const screen = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-gantt-left .fs-grid');
    const byCol = (cells) => [...cells].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex'));
    const textOf = (c) => (c.querySelector('.fs-grid-toggle') ? c.lastChild.textContent : c.textContent);
    return {
      header: byCol(g.querySelectorAll('.fs-grid-head [role=columnheader]')).map((c) => c.querySelector('.fs-grid-label').textContent),
      rows: [...g.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
        .sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'))
        .map((r) => ({ input: r.querySelector('.fs-gantt-new') !== null, level: Number(r.getAttribute('aria-level') ?? 1) - 1, cells: byCol(r.querySelectorAll('[role=gridcell]')).map(textOf) })),
    };
  });

const pad = (n) => String(n).padStart(2, '0');

/**
 * A cell read back as the grid's text: a date as its ISO date, a date-time serial as the wall time the grid shows, a
 * duration as the page's `?decimal=d` work days of 8 hours.
 */
function cellText(cell) {
  const value = cell !== null && typeof cell === 'object' && 'value' in cell ? cell.value : cell;
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return `${value.y}-${pad(value.m)}-${pad(value.d)}`;
  if (cell?.style?.format === 'duration') return formatDecimalDuration(Math.round(value * 1440), 'd', 480);
  if (cell?.style?.format !== 'datetime') return String(value);
  const day = Math.floor(value);
  const d = dateFromSerial(day);
  const secs = Math.round((value - day) * 86_400);
  return `${d.y}-${pad(d.m)}-${pad(d.d)} ${pad(Math.floor(secs / 3600))}:${pad(Math.floor(secs / 60) % 60)}:${pad(secs % 60)}`;
}

test('gantt sheet reads back with the screen grid cells', { skip, timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 2400, height: 3200 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  const external = [];
  await tab.route('**/*', (r) => {
    const url = r.request().url();
    if (new URL(url).hostname === '127.0.0.1') return r.continue();
    external.push(url);
    return r.abort();
  });
  await tab.goto(`${base}/gantt.html?tasks=60&create&wbs&preds&decimal=d`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate(() => {
    document.getElementById('root').style.height = '3100px';
    document.querySelector('.fs-gantt').style.setProperty('--fs-gantt-left', '1600px');
    const parents = new Set(window.store.ids().map((id) => window.store.get(id).parent).filter((p) => p !== undefined));
    const nested = [...parents].find((id) => window.store.get(id).parent !== undefined);
    window.gantt.setCollapsed(nested, true);
    window.collapsedId = nested;
  });
  await frames(tab);
  const seen = await screen(tab);
  const { bytes, rows, hidden } = await tab.evaluate(async () => {
    const kids = window.store.ids().filter((id) => window.store.get(id).parent === window.collapsedId);
    const sheet = window.ganttSheet(window.gantt);
    return { bytes: Array.from(await window.toXlsx({ sheets: [sheet] })), rows: sheet.rows.length, hidden: kids.length };
  });
  const filter = await tab.evaluate(() => window.ganttSheet(window.gantt, { autoFilter: true }).autoFilter);
  assert.deepEqual([filter.row, filter.rows], [0, rows], 'a filter ends with the last task, not with the input row left out');
  assert.ok(hidden > 0, 'the collapsed summary has children');
  assert.deepEqual(seen.header.slice(0, 5), ['WBS', 'Task', 'Start', 'End', 'Days'], 'columns in screen order');
  for (const h of ['Work', 'Predecessors']) assert.ok(seen.header.includes(h), `${h} is on screen`);
  const tasks = seen.rows.filter((r) => !r.input);
  assert.equal(seen.rows.length - tasks.length, 1, 'the page shows the new-task input row');
  for (const r of tasks) assert.equal(r.cells.length, seen.header.length, 'every column is mounted');

  assert.equal(rows, 1 + tasks.length, 'the sheet has the header and the task rows on screen, not the input row');
  const book = await readXlsx(new Uint8Array(bytes));
  assert.equal(book.sheets.length, 1);
  const [header, ...body] = book.sheets[0].rows.map((row) => ('cells' in row ? row : { cells: row }));
  assert.deepEqual(header.cells.map(cellText), seen.header, 'header row');
  assert.equal(body.length, tasks.length, 'one sheet row per task row on screen, the input row and collapsed children left out');
  body.forEach((row, i) => {
    assert.equal(row.level ?? 0, tasks[i].level, `row ${i} outline level`);
    assert.deepEqual(Array.from({ length: seen.header.length }, (_, d) => cellText(row.cells[d] ?? null)), tasks[i].cells, `row ${i} cells`);
  });

  const col = (name) => seen.header.indexOf(name);
  const values = (name) => body.map((r) => r.cells[col(name)]).filter((c) => c !== null && c !== undefined);
  assert.ok(values('Start').length > 0 && values('Start').every((c) => typeof c.value === 'number' && c.style?.format === 'datetime'), 'Start cells are date-time serials');
  assert.ok(values('End').length > 0 && values('End').every((c) => typeof c.y === 'number' && typeof c.m === 'number' && typeof c.d === 'number'), 'End cells are dates');
  assert.ok(values('Work').length > 0 && values('Work').every((c) => typeof c.value === 'number' && c.style?.format === 'duration'), 'Work cells are [h]:mm day fractions');
  assert.ok(values('Predecessors').some((c) => typeof c === 'string' && c !== ''), 'predecessor text is covered');
  assert.ok(body.some((r) => (r.level ?? 0) >= 2), 'nested outline levels are covered');
  assert.deepEqual(external, [], 'exporting requests nothing outside the page');
  await context.close();
});

test('gantt sheet options choose, order and rename columns', { skip, timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1200 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.goto(`${base}/gantt.html?tasks=60&create&wbs&preds&decimal=d`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  const out = await tab.evaluate(() => {
    const { gantt, ganttSheet, ganttOptions, store } = window;
    const ids = ganttOptions.columns.map((c) => c.id);
    const seen = [];
    const style = (c) => {
      seen.push(c.record);
      return c.column === 'end' ? { fill: '#C6EFCE' } : undefined;
    };
    const error = (() => {
      try {
        ganttSheet(gantt, { columns: [{ id: 'nope' }] });
      } catch (e) {
        return e.name;
      }
    })();
    return {
      ids,
      plain: ganttSheet(gantt),
      empty: ganttSheet(gantt, {}),
      every: ganttSheet(gantt, { columns: ids.map((id) => ({ id })) }),
      pick: ganttSheet(gantt, { columns: [{ id: 'end', header: 'Finish' }, { id: 'name' }, { id: 'start', format: 'date' }] }),
      styled: ganttSheet(gantt, { style }),
      tasks: seen.length > 0 && seen.every((r) => store.get(r.id) === r),
      error,
    };
  });
  const cells = (sheet) => sheet.rows.map((r) => ('cells' in r ? r.cells : r));
  assert.deepEqual(out.empty, out.plain, 'empty options give the default sheet');
  assert.deepEqual(out.every, out.plain, 'every column in screen order gives the default sheet');
  const col = (id) => out.ids.indexOf(id);
  const plain = cells(out.plain);
  const pick = cells(out.pick);
  assert.deepEqual(pick[0].map((c) => c.value), ['Finish', 'Task', 'Start']);
  assert.equal(pick.length, plain.length, 'the same task rows, the input row still left out');
  pick.slice(1).forEach((row, i) => {
    const full = plain[i + 1];
    assert.deepEqual(row.slice(0, 2), [full[col('end')], full[col('name')]], `row ${i} cells`);
    if (full[col('start')] !== null) assert.deepEqual(row[2], { value: full[col('start')].value, style: { format: 'date' } }, `row ${i} start in the column format`);
  });
  assert.deepEqual(out.pick.rows.map((r) => r.level), out.plain.rows.map((r) => r.level), 'outline levels stay');
  assert.ok(out.tasks, 'the style callback sees task records only, not the new-task input row');
  const book = await readXlsx(await toXlsx({ sheets: [out.styled] }));
  const ends = book.sheets[0].rows.slice(1).map((r) => ('cells' in r ? r.cells : r)[col('end')]).filter((c) => c !== null && c !== undefined);
  assert.ok(ends.length > 0 && ends.every((c) => c.style?.fill === '#c6efce'), 'every end cell reads back with its fill');
  assert.equal(out.error, 'RangeError');
  await context.close();
});

test('ganttSheet names itself for an unknown column', { skip, timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1200 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.goto(`${base}/gantt.html?tasks=20`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  const errors = await tab.evaluate(() =>
    [[{ id: 'nope' }], []].map((columns) => {
      try {
        window.ganttSheet(window.gantt, { columns });
        return null;
      } catch (e) {
        return `${e.name}: ${e.message}`;
      }
    }),
  );
  assert.deepEqual(errors, ['RangeError: ganttSheet: no column "nope"', 'RangeError: ganttSheet: no columns']);
  await context.close();
});

test('a RangeError the style callback throws reaches the caller as the same object', { skip, timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1200 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.goto(`${base}/gantt.html?tasks=20`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  const out = await tab.evaluate(() => {
    class Stop extends RangeError {}
    const mine = new Stop('gridSheet: stop');
    try {
      window.ganttSheet(window.gantt, { style: () => { throw mine; } });
      return 'no throw';
    } catch (e) {
      return { same: e === mine, message: e.message };
    }
  });
  assert.deepEqual(out, { same: true, message: 'gridSheet: stop' });
  await context.close();
});

test('the style callback skips the loading row of an expanding summary', { skip, timeout: 120_000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1200 }, locale: 'en-US', timezoneId: 'Asia/Seoul' });
  const tab = await context.newPage();
  await tab.goto(`${base}/gantt.html?tasks=60&branch`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate(() => {
    window.branchServer.delay = 600_000;
    window.gantt.setCollapsed('p0', false);
  });
  await tab.waitForFunction(() => document.querySelector('.fs-gantt-more'));
  const out = await tab.evaluate(() => {
    const { gantt, ganttSheet, store } = window;
    const seen = [];
    // In place of `sheetFormulas()`, to see the row number each task's formulas would name.
    let at = [];
    const sheet = ganttSheet(gantt, { style: (c) => void seen.push(c.record), formulas: (lines) => (at = lines.map((l) => l.at)) });
    return { at, rows: sheet.rows.length - 1, cols: sheet.columns.length, tasks: store.ids().length, calls: seen.length, inStore: seen.every((r) => store.get(r.id) === r) };
  });
  assert.ok(out.tasks > 0);
  assert.equal(out.rows, out.tasks, 'one sheet row per task in the store, the loading row left out');
  assert.deepEqual(out.at, Array.from({ length: out.rows }, (_, i) => i + 2), 'the rows after the loading row move up');
  assert.equal(out.calls, out.rows * out.cols, 'one call per task cell');
  assert.ok(out.inStore, 'the style callback sees task records only, not the loading row');
  await context.close();
});
