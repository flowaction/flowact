// `Gantt.getSchedule()` on the `?schedule` pages: one pass over the store answers each task's slack, early and late
// dates and the cause that placed it, and the whole plan's conflicts, each naming the bound it violates and the bound
// that wins. The Total slack and Late start columns the page builds on it read the same numbers on screen, in the
// xlsx sheet and in the output scene, and a filter on the slack column narrows the rows. An edit that breaks a
// constraint turns the slack negative and shows up in the conflict list. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { readXlsx } from '../../../packages/export/src/index.ts';
import { testFont } from '../../../packages/export/test/test-font.ts';

const skip = browserSkip();
const CHARS = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+/';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c, i) => [c, 400 + (i % 7) * 50])), name: 'GanttScheduleTest' })];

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

async function open(page, query, viewport = { width: 1800, height: 1400 }) {
  const context = await browser.newContext({ viewport, locale: 'en-US', timezoneId: 'UTC' });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}?${query}`);
  await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt-bar'));
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  return { tab, context, errors };
}

/** The task grid as text: the header labels and, per row, the cells by column index. */
const screen = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-gantt-left .fs-grid');
    const byCol = (cells) => [...cells].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex'));
    const textOf = (c) => (c.querySelector('.fs-grid-toggle') ? c.lastChild.textContent : c.textContent);
    return {
      header: byCol(g.querySelectorAll('.fs-grid-head [role=columnheader]')).map((c) => c.querySelector('.fs-grid-label').textContent),
      rows: [...g.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
        .sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'))
        .map((r) => byCol(r.querySelectorAll('[role=gridcell]')).map(textOf)),
    };
  });

/** What `getSchedule()` says, as plain values a page message can carry. */
const read = (tab) =>
  tab.evaluate(() => {
    const now = window.gantt.getSchedule();
    if (!now?.ok) return { ok: false };
    return {
      ok: true,
      start: now.start,
      finish: now.finish,
      conflicts: now.conflicts,
      criticalLinks: [...now.criticalLinks],
      tasks: Object.fromEntries([...now.tasks].map(([id, t]) => [id, { ...t, name: window.store.get(id)?.name ?? null }])),
    };
  });

test('one pass answers slack, early and late dates, and the whole plan', { skip, timeout: 120_000 }, async () => {
  const { tab, context, errors } = await open('gantt.html', 'tasks=60&schedule');
  const now = await read(tab);
  assert.ok(now.ok, 'the store schedules');
  const ids = Object.keys(now.tasks);
  assert.ok(ids.length > 40, `${ids.length} tasks in the result`);
  const dated = ids.map((id) => now.tasks[id]).filter((t) => Number.isFinite(t.totalSlack));
  assert.ok(dated.length > 20, `${dated.length} tasks have a slack window`);
  for (const t of dated) {
    assert.ok(t.earlyStart !== undefined && t.earlyEnd !== undefined, 'early dates');
    assert.ok(t.lateStart !== undefined && t.lateEnd !== undefined, 'late dates');
    assert.ok(t.lateStart >= t.earlyStart === t.totalSlack >= 0, 'the late start sits on the slack side of the early start');
    assert.ok(t.freeSlack <= t.totalSlack, 'free slack is never more than total slack');
    assert.equal(t.critical, t.totalSlack <= 0, 'critical is the zero-slack mark');
  }
  assert.ok(dated.some((t) => t.totalSlack > 0) && dated.some((t) => t.totalSlack === 0), 'both slack and no slack are covered');
  assert.ok(now.finish > now.start && now.criticalLinks.length > 0, 'the plan has a span and a critical chain');

  // Reading it twice at the same store version is the same pass, so a column may call it for every cell.
  assert.equal(await tab.evaluate(() => window.gantt.getSchedule() === window.gantt.getSchedule()), true, 'the result is held until the store changes');
  assert.deepEqual(errors, []);
  await context.close();
});

test('the slack column reads the same number on screen and in the sheet, and filters', { skip, timeout: 120_000 }, async () => {
  const { tab, context, errors } = await open('gantt.html', 'tasks=60&schedule');
  const now = await read(tab);
  const seen = await screen(tab);
  const slackCol = seen.header.indexOf('Total slack');
  const lateCol = seen.header.indexOf('Late start');
  const nameCol = seen.header.indexOf('Task');
  assert.ok(slackCol >= 0 && lateCol >= 0, `the page shows both columns: ${seen.header.join(', ')}`);

  const byName = new Map(Object.values(now.tasks).map((t) => [t.name, t]));
  const iso = (t) => new Date(t * 60_000).toISOString().slice(0, 10);
  let filled = 0;
  for (const cells of seen.rows) {
    const t = byName.get(cells[nameCol]);
    if (!t || !Number.isFinite(t.totalSlack)) continue;
    assert.equal(cells[slackCol], String(Math.round((t.totalSlack / 480) * 100) / 100), `${cells[nameCol]} slack on screen`);
    assert.equal(cells[lateCol], iso(t.lateStart), `${cells[nameCol]} late start on screen`);
    filled++;
  }
  assert.ok(filled > 10, `${filled} rows show the schedule`);

  const { bytes, rows } = await tab.evaluate(async () => {
    const sheet = window.ganttSheet(window.gantt);
    return { bytes: Array.from(await window.toXlsx({ sheets: [sheet] })), rows: sheet.rows.length };
  });
  const book = await readXlsx(new Uint8Array(bytes));
  const [header, ...body] = book.sheets[0].rows.map((row) => ('cells' in row ? row : { cells: row }));
  const cellText = (cell) => {
    const value = cell !== null && typeof cell === 'object' && 'value' in cell ? cell.value : cell;
    if (value === null || value === undefined) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return typeof value === 'object' ? `${value.y}-${pad(value.m)}-${pad(value.d)}` : String(value);
  };
  // The grid mounts the rows in view; the sheet holds every row, so the two meet on the names on screen.
  assert.ok(rows >= 1 + seen.rows.length, `the sheet has every row (${rows}) and the screen shows ${seen.rows.length}`);
  assert.deepEqual([header.cells[slackCol], header.cells[lateCol]].map(cellText), ['Total slack', 'Late start']);
  const written = new Map(body.map((row) => [cellText(row.cells[nameCol] ?? null), row]));
  for (const cells of seen.rows) {
    const row = written.get(cells[nameCol]);
    assert.ok(row, `${cells[nameCol]} is in the sheet`);
    assert.equal(cellText(row.cells[slackCol] ?? null), cells[slackCol], `${cells[nameCol]} slack in the sheet`);
    assert.equal(cellText(row.cells[lateCol] ?? null), cells[lateCol], `${cells[nameCol]} late start in the sheet`);
  }

  // A filter on the column the schedule fills narrows the rows, as one on a stored value does.
  const cut = await tab.evaluate(() => {
    const before = window.gantt.getColumnState();
    const slacks = [...window.store.ids()].map((id) => window.gantt.getSchedule().tasks.get(id)?.totalSlack).filter((s) => Number.isFinite(s));
    const limit = Math.max(...slacks) / 2;
    window.gantt.setColumnState({ ...before, filters: { ...before.filters, slack: { kind: 'number', max: limit / 480 } } });
    return { limit, rows: document.querySelectorAll('.fs-gantt-left .fs-grid-body [role=row]:not([hidden])').length };
  });
  assert.ok(cut.limit > 0, 'some task has slack to filter on');
  assert.ok(cut.rows > 0 && cut.rows < seen.rows.length, `the filter narrows ${seen.rows.length} rows to ${cut.rows}`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the output scene draws the slack column the screen shows', { skip, timeout: 180_000 }, async () => {
  const { tab, context, errors } = await open('gantt-output.html', 'tasks=60&schedule');
  const seen = await screen(tab);
  const slackCol = seen.header.indexOf('Total slack');
  assert.ok(slackCol >= 0, `the page shows the column: ${seen.header.join(', ')}`);
  const texts = await tab.evaluate((font) => {
    const scene = window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(new Uint8Array(font))] });
    const out = [];
    const walk = (items) => {
      for (const i of items) {
        if (i.kind === 'text') out.push(i.text);
        if (i.items) walk(i.items);
      }
    };
    walk(scene.items);
    return out;
  }, FONT);
  assert.ok(texts.includes('Total slack'), 'the scene has the column header');
  const wanted = [...new Set(seen.rows.map((r) => r[slackCol]).filter((t) => t !== ''))];
  assert.ok(wanted.length > 3, `${wanted.length} slack values on screen`);
  const missing = wanted.filter((t) => !texts.includes(t));
  assert.deepEqual(missing, [], 'every slack value on screen is in the scene');
  assert.deepEqual(errors, []);
  await context.close();
});

test('a broken constraint shows as negative slack and in the conflict list', { skip, timeout: 120_000 }, async () => {
  const { tab, context, errors } = await open('gantt.html', 'tasks=60&schedule&constraints&onConflict=accept');
  const before = await read(tab);
  assert.deepEqual(before.conflicts, [], 'the scenario starts without a conflict');
  // A finish-no-later-than four weeks before the task's own start: nothing can meet it, so the bound is broken.
  const target = await tab.evaluate(() => {
    const id = window.store.ids().find((x) => {
      const r = window.store.get(x);
      return r.kind === 'task' && r.preds?.length && r.end !== undefined;
    });
    window.store.transact((d) => d.update(id, (r) => ({ ...r, constraint: { type: 'FNLT', date: r.start - 20 * 1440 } })));
    return id;
  });
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  const now = await read(tab);
  const found = now.conflicts.filter((c) => c.task === target);
  assert.equal(found.length, 1, `one conflict on ${target}: ${JSON.stringify(now.conflicts)}`);
  assert.equal(found[0].violated.kind, 'constraint', 'the bound it breaks');
  assert.ok(found[0].by.kind === 'link' || found[0].by.kind === 'project', `the bound that wins: ${JSON.stringify(found[0].by)}`);
  const t = now.tasks[target];
  assert.ok(t.totalSlack < 0, `the task runs out of slack: ${t.totalSlack}`);
  assert.ok(t.lateEnd < t.earlyEnd, 'its late end is before the earliest it can finish');

  const seen = await screen(tab);
  const slackCol = seen.header.indexOf('Total slack');
  const nameCol = seen.header.indexOf('Task');
  const row = seen.rows.find((cells) => cells[nameCol] === t.name);
  assert.ok(row, `${t.name} has a row`);
  assert.equal(row[slackCol], String(Math.round((t.totalSlack / 480) * 100) / 100), 'the column shows the negative slack');
  assert.deepEqual(errors, []);
  await context.close();
});

test('right after an edit the schedule is the one of that edit, and a constraint reaches every slack cell', { skip, timeout: 120_000 }, async () => {
  // Nothing on screen needs the pass here, so only the app's own call keeps the column current.
  const { tab, context, errors } = await open('gantt.html', 'tasks=60&schedule&constraint=copy&critical=0&scheduler=0');
  const got = await tab.evaluate(async () => {
    const { gantt, store } = window;
    const slacks = () => JSON.stringify([...gantt.getSchedule().tasks].map(([id, t]) => [id, t.totalSlack]));
    const before = slacks();
    // In the same turn: the Gantt draws a frame later, so the links it drew are still those from before the edit.
    store.transact((d) => {
      for (const id of store.ids()) if (store.get(id).preds?.length) d.update(id, { preds: [] });
    });
    const now = slacks();
    await new Promise((r) => setTimeout(r, 500));
    return { before, now, later: slacks() };
  });
  assert.notEqual(got.now, got.before, 'without links the tasks have more slack');
  assert.equal(got.now, got.later, 'and the drawn frame changes nothing about the answer');

  // A constraint moves no date of its own record's neighbours, so their cells are redrawn for the pass alone.
  await tab.evaluate(() => window.store.undo());
  await tab.waitForTimeout(500);
  const drawn = async () => {
    const seen = await screen(tab);
    return Object.fromEntries(seen.rows.map((cells) => [cells[seen.header.indexOf('Task')], cells[seen.header.indexOf('Total slack')]]));
  };
  const start = await drawn();
  await tab.evaluate(() => {
    const { store } = window;
    const id = store.ids().findLast((x) => store.get(x).kind === 'task' && store.get(x).preds?.length && store.get(x).end !== undefined);
    store.transact((d) => d.update(id, (r) => ({ ...r, constraint: { type: 'FNLT', date: r.start - 60 * 1440 } })));
  });
  await tab.waitForTimeout(500);
  const shown = await drawn();
  const wanted = Object.fromEntries(Object.values((await read(tab)).tasks).map((t) => [t.name, Number.isFinite(t.totalSlack) ? String(Math.round((t.totalSlack / 480) * 100) / 100) : '']));
  assert.ok(Object.keys(shown).filter((name) => shown[name] !== start[name]).length > 1, 'the constraint takes slack from the tasks before it too');
  for (const [name, text] of Object.entries(shown)) assert.equal(text, wanted[name], `${name} shows the slack of the last pass`);
  assert.deepEqual(errors, []);
  await context.close();
});
