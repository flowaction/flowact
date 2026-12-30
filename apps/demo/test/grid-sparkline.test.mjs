// The sparkline column on grid-sparkline.html: 10,000 items and a column that draws each item's Estimate h history (a
// loaded change list plus what a local recorder adds) in its cell. Every drawn cell, at the top and after a scroll that
// recycles the rows, must have a point per numeric `after` of its record's history, at its time, read back off the line;
// its name must give the count, first, last, lowest and highest value; an edit of Estimate h and history loaded later must add a
// point; RTL must mirror the time axis, and an LTR grid box in an RTL page must not. With `?buckets` each cell must draw
// bucket values instead, its record's highest Estimate h in each UTC week from Monday, a point at each week start. Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
/** The sparkline box and its margin, `sparklineColumn` defaults. */
const [W, H, PAD] = [96, 20, 2];
const COLS = { id: 2, m1: 4, trend: 5 };

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/grid-sparkline.html${query}`);
  await tab.waitForFunction(() => window.grid && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Every drawn body row: the item id, its Estimate h cell, its sparkline's name and coords, and its history. */
const read = (tab, cols) =>
  tab.evaluate((c) => {
    const cell = (row, d) => row.querySelector(`[aria-colindex="${d}"]`);
    return [...document.querySelectorAll('.fs-grid-body .fs-grid-row')]
      .filter((row) => row.offsetParent !== null && cell(row, c.trend))
      .map((row) => {
        const id = Number(cell(row, c.id).textContent);
        const svg = cell(row, c.trend).querySelector('svg');
        const coords = svg.querySelector('polyline').getAttribute('points').split(' ').map((p) => p.split(',').map(Number));
        const dot = svg.querySelector('circle');
        const changes = window.changeLog().filter((h) => h.id === id && h.field === 'm1' && typeof h.after === 'number');
        return { id, m1: cell(row, c.m1).textContent, name: svg.getAttribute('aria-label'), role: svg.getAttribute('role'), coords, dot: [Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy'))], ats: changes.map((h) => h.at), values: changes.map((h) => h.after) };
      });
  }, cols);

/** Reads each point back to its value and time through the box, from the history's lowest and highest, first and last. */
function assertDrawn(rows, what, rtl = false, endsOnMetric = true) {
  assert.ok(rows.length >= 10, `${what}: ${rows.length} rows drawn`);
  for (const r of rows) {
    const [lo, hi] = [Math.min(...r.values), Math.max(...r.values)];
    const [t0, t1] = [r.ats[0], r.ats.at(-1)];
    const xs = r.coords.map(([x]) => (rtl ? W - x : x));
    const values = r.coords.map(([, y]) => (hi === lo ? lo : Math.round(hi - ((y - PAD) / (H - 2 * PAD)) * (hi - lo))));
    assert.deepEqual(values, r.values, `${what}: item ${r.id} points are its history values`);
    xs.forEach((x, i) => assert.ok(Math.abs(t0 + ((x - PAD) / (W - 2 * PAD)) * (t1 - t0) - r.ats[i]) <= (t1 - t0) / 1000, `${what}: item ${r.id} point ${i} at its change time`));
    assert.deepEqual(r.dot, r.coords.at(-1), `${what}: item ${r.id} dot on the last point`);
    if (endsOnMetric) assert.equal(r.m1, String(r.values.at(-1)), `${what}: item ${r.id} last point is its Estimate h`);
    const n = r.values.length;
    const f = (v) => v.toLocaleString('en-US');
    assert.equal(r.role, 'img');
    assert.equal(r.name, `${n} ${n === 1 ? 'value' : 'values'}, first ${f(r.values[0])}, last ${f(r.values.at(-1))}, lowest ${f(lo)}, highest ${f(hi)}`, `${what}: item ${r.id} name`);
  }
}

test('each sparkline cell draws its record history, at the top and after a scroll', { skip }, async () => {
  const tab = await open();
  assert.equal(await tab.evaluate(() => window.grid.getRows().rows.length), 10_000);
  const top = await read(tab, COLS);
  assert.equal(top[0].id, 0);
  assert.ok(top.some((r) => r.values.length === 8) && top.some((r) => r.values.length === 2), 'rows with 2 and 8 changes');
  assertDrawn(top, 'top');

  await tab.evaluate(() => (document.querySelector('.fs-grid').scrollTop = 32 * 5000));
  await frames(tab);
  await frames(tab);
  const middle = await read(tab, COLS);
  assert.ok(middle.every((r) => r.id >= 4900 && r.id < 5100), `scrolled rows ${middle.map((r) => r.id)}`);
  assertDrawn(middle, 'after scroll');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an edit of Estimate h that the recorder records adds a point', { skip }, async () => {
  const tab = await open();
  const [first] = await read(tab, COLS);
  await tab.evaluate((d) => window.grid.focusCell(0, d - 1), COLS.m1);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type('1500');
  await tab.keyboard.press('Enter');
  await frames(tab);
  await frames(tab);
  const [edited] = await read(tab, COLS);
  assert.equal(edited.id, first.id);
  assert.deepEqual(edited.values, [...first.values, 1500], 'the history gained the edit');
  assertDrawn([edited, ...(await read(tab, COLS)).slice(1)], 'after the edit');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('RTL runs time from right to left', { skip }, async () => {
  const tab = await open('?dir=rtl');
  const rows = await read(tab, COLS);
  assert.ok(rows.every((r) => r.coords[0][0] > r.coords.at(-1)[0]), 'first point right of the last');
  assertDrawn(rows, 'rtl', true);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('an LTR grid box in an RTL page runs time from left to right', { skip }, async () => {
  const tab = await open('?dir=ltr-in-rtl');
  assert.equal(await tab.evaluate(() => [document.body.dir, getComputedStyle(document.querySelector('.fs-grid')).direction].join()), 'rtl,ltr');
  const rows = await read(tab, COLS);
  assert.ok(rows.every((r) => r.coords[0][0] < r.coords.at(-1)[0]), 'first point left of the last');
  assertDrawn(rows, 'ltr in rtl');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('history that arrives later is drawn after setColumns', { skip }, async () => {
  const tab = await open();
  const [first] = await read(tab, COLS);
  const late = { id: first.id, field: 'm1', at: first.ats.at(-1) + 86_400_000, before: first.values.at(-1), after: Number(first.m1) };
  await tab.evaluate((c) => window.loadMore([c]), late);
  await frames(tab);
  const rows = await read(tab, COLS);
  assert.deepEqual(rows[0].values, [...first.values, late.after], 'the history gained the late change');
  assertDrawn(rows, 'after the late load');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

const WEEK = 7 * 86_400_000;
/** 1970-01-05, a Monday. */
const MONDAY = 4 * 86_400_000;

test('bucket values: each cell draws its record\'s weekly highs at the week starts, at the top, after a scroll, and in RTL', { skip }, async () => {
  /** Each row's history counted by hand into Monday UTC weeks: the week starts with a change and the highest value in each. */
  const weekly = (rows) =>
    rows.map((r) => {
      const highs = new Map();
      r.ats.forEach((at, i) => {
        const week = Math.floor((at - MONDAY) / WEEK) * WEEK + MONDAY;
        highs.set(week, Math.max(highs.get(week) ?? -Infinity, r.values[i]));
      });
      return { ...r, changes: r.ats.length, ats: [...highs.keys()], values: [...highs.values()] };
    });
  for (const rtl of [false, true]) {
    const tab = await open(`?buckets${rtl ? '&dir=rtl' : ''}`);
    const top = weekly(await read(tab, COLS));
    assert.ok(top.some((r) => r.values.length >= 3) && top.some((r) => r.values.length === 1), `rows with one week and with three or more: ${top.map((r) => r.values.length)}`);
    assert.ok(top.some((r) => r.values.length < r.changes), 'some weeks hold two changes, so a point is a week, not a change');
    assertDrawn(top, `buckets${rtl ? ' rtl' : ''}`, rtl, false);
    await tab.evaluate(() => (document.querySelector('.fs-grid').scrollTop = 32 * 5000));
    await frames(tab);
    await frames(tab);
    assertDrawn(weekly(await read(tab, COLS)), `buckets after scroll${rtl ? ' rtl' : ''}`, rtl, false);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});
