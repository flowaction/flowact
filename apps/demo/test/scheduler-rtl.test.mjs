// Scheduler time-grid column views (day, week, period, units), day-cell views (month, week agenda, year), the agenda list,
// and timeline row views (day timeline, resource day, resource week) in a right-to-left host (scheduler-rtl.html,
// `dir="rtl"` on the scheduler's container) against the same views on scheduler.html: columns,
// day cells, and the timeline rows' time axis run right to left, the RTL screenshot is the LTR one mirrored, event,
// "+N more", and resize handle boxes sit as far from the inline start edge as in LTR, mirrored pointer drags and touch
// long-press creates save the LTR diff, popovers and the editor open mirrored, and the arrow keys follow what the user sees.
// A horizontally scrolled resource day keeps that, and a mirrored drag from a day timeline onto a second scheduler saves
// the LTR diff. Also the first-render, axe, and 4x CPU scroll gates. Builds the demo into a temp dir. Needs Chrome
// (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { checkUi } from '../../../tools/check-ui.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';
import { BROWSER } from './native-sections.mjs';

const skip = browserSkip();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const HH = 48;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;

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

const PAGES = { ltr: 'scheduler.html', rtl: 'scheduler-rtl.html' };
/** Query per view; units has Unassigned plus three people as columns. */
const VIEWS = { day: '?view=day', week: '?view=week', period: '?view=period&period=4', units: '?view=units&resources=3' };
/** Day-cell and list views. */
const DAYS = { month: '?view=month', 'week-agenda': '?view=week-agenda', year: '?view=year', agenda: '?view=agenda' };
/** Timeline row views. Resource rows: 0 Unassigned, then Hana Seo to 2; day timeline rows: Monday to Sunday. */
const LANES = { 'day-timeline': '?view=day-timeline', 'resource-day': '?view=resource-day&resources=3', 'resource-week': '?view=resource-week&resources=3' };
/** The day timeline beside a second scheduler (`?between`) that shows group b in a week. */
const BETWEEN = { 'day-timeline between': '?view=day-timeline&between' };
/** The grid view (`@flowact/grid`), on with `?grid`. */
const GRID = { grid: '?view=grid&grid' };
const QUERY = { ...VIEWS, ...DAYS, ...LANES, ...BETWEEN, ...GRID };
/** Column the seeded events are in: Hana Seo in units, the anchor Monday elsewhere. */
const home = (view) => (view === 'units' ? 1 : 0);
const who = (view) => (view === 'units' || view in LANES ? { assignees: [{ resource: 'p0' }] } : {});
/**
 * A timed event, one overlapping it (so the column splits side by side), and a two-day all-day event. Day-cell views also
 * get a four-day event from Saturday that the month draws in two weeks, and four events on Thursday past its three lanes.
 */
const seedOf = (view) => [
  { id: 't', title: 'Planning', start: at(0, 9), end: at(0, 10), ...who(view) },
  { id: 'o', title: 'Review', start: at(0, 9.5), end: at(0, 11), ...who(view) },
  { id: 'a', title: 'Offsite', start: at(0), end: at(2), allDay: true, ...who(view) },
  ...(view in DAYS
    ? [{ id: 'w', title: 'Trip', start: at(5), end: at(9), allDay: true }, ...Array.from({ length: 4 }, (_, i) => ({ id: `c${i}`, title: `Crowd ${i}`, start: at(3, 9 + i), end: at(3, 10 + i) }))]
    : []),
];

/**
 * Polls `fn` in the page. Not `waitForFunction` or `waitForSelector`: after Playwright's own page script runs, Chrome
 * sends a touch's first touchmove as cancelable whatever listeners the page has, so a touch test could not see
 * what the page's own listeners do.
 */
async function until(tab, fn) {
  while (!(await tab.evaluate(fn))) await new Promise((r) => setTimeout(r, 10));
}

/** Opens `view` in direction `dir` with events=0 plus `seed`, and records every later transaction's changes in `window.saved`. */
async function open(dir, view, seed = seedOf(view), width = 1280, height = 720) {
  const tab = await browser.newPage({ viewport: { width, height } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(`${base}/${PAGES[dir]}${QUERY[view]}&events=0`);
  await until(tab, () => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate((rs) => {
    if (rs.length) window.store.transact((d) => rs.forEach((r) => d.add(r)));
    window.saved = [];
    window.store.subscribe((tx) => window.saved.push(tx.changes.map(({ id, before, after }) => ({ id, before, after }))));
  }, seed);
  await frame(tab);
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};
const frame = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const saved = (tab) => tab.evaluate(() => window.saved);

/**
 * A viewport point from a direction-free spec, so one spec names the same spot on the LTR page and its mirror on the RTL one:
 * `{ ev, fx, fy }` a fraction of an event's box from its inline start and top edges, `{ handle, edge }` a resize handle's
 * center, `{ col, hour, fx }` time-grid column `col` at `hour`, `{ cell }` the middle of all-day cell `cell`, `{ day, fy }`
 * day cell `day` (in date order) at a fraction of its height, `{ row, f, fy }` timeline row `row` at a fraction `f` of its
 * time axis from the inline start and `fy` of its height. `dy` adds hours.
 */
const point = (tab, spec) =>
  tab.evaluate(([s, hh]) => {
    const rtl = getComputedStyle(document.querySelector('.fs-sched')).direction === 'rtl';
    const inline = (r, fx) => (rtl ? r.right - fx * r.width : r.left + fx * r.width);
    let p;
    if (s.ev) {
      const r = document.querySelector(`.fs-sched-main .fs-sched-ev[data-key^="${s.ev}@"]`).getBoundingClientRect();
      p = { x: inline(r, s.fx ?? 0.5), y: r.top + r.height * (s.fy ?? 0.5) };
    } else if (s.handle) {
      const r = document.querySelector(`.fs-sched-main .fs-sched-ev[data-key^="${s.handle}@"] > .fs-sched-rs[data-edge=${s.edge}]`).getBoundingClientRect();
      p = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    } else if (s.col !== undefined) {
      const col = document.querySelector(`.fs-sched-col[data-day="${s.col}"]`);
      const r = col.getBoundingClientRect();
      p = { x: inline(r, s.fx ?? 0.5), y: r.top + col.clientTop + s.hour * hh };
    } else if (s.row !== undefined) {
      const r = document.querySelector(`.fs-sched-lrow:not([hidden]) > .fs-sched-lane[data-row="${s.row}"]`).getBoundingClientRect();
      p = { x: inline(r, s.f), y: r.top + r.height * (s.fy ?? 0.5) };
    } else if (s.day !== undefined) {
      const r = document.querySelectorAll('.fs-sched-cell')[s.day].getBoundingClientRect();
      p = { x: r.left + r.width / 2, y: r.top + r.height * (s.fy ?? 0.5) };
    } else {
      const r = document.querySelectorAll('.fs-sched-allday > [role=gridcell]')[s.cell].getBoundingClientRect();
      p = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return { x: p.x, y: p.y + (s.dy ?? 0) * hh };
  }, [spec, HH]);

async function drag(tab, from, to) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= 10; k++) await tab.mouse.move(from.x + ((to.x - from.x) * k) / 10, from.y + ((to.y - from.y) * k) / 10);
  await tab.mouse.up();
}

/**
 * Pointer gestures per view: press and drop specs, then `'save'` when the gesture opens the editor to save. `days`
 * gestures need more than one shown day in the all-day row. The anchor Monday is month cell 21, the first of its fourth week.
 */
const gestures = (view) => {
  if (view === 'month')
    return {
      move: [{ ev: 't', fx: 0.25 }, { day: 23 }],
      'move to the next week': [{ ev: 'a', fx: 0.1 }, { day: 28 }],
      'resize end': [{ handle: 'a', edge: 'end' }, { day: 24 }],
      'resize end of a bar continued from the week before': [{ handle: 'w', edge: 'end' }, { day: 31 }],
      'resize start of a bar continued in the week after': [{ handle: 'w', edge: 'start' }, { day: 24 }],
      create: [{ day: 22, fy: 0.9 }, { day: 23, fy: 0.9 }],
    };
  // Rows: Hana Seo holds the seeded events in the resource views, Monday in the day timeline. Axis fractions: hours of 24, days of 7.
  if (view === 'resource-week')
    return {
      move: [{ ev: 'a', fx: 0.75 }, { row: 1, f: 3.5 / 7 }],
      'cross-row move': [{ ev: 'a', fx: 0.75 }, { row: 3, f: 2.5 / 7 }],
      'resize end': [{ handle: 'a', edge: 'end' }, { row: 1, f: 4.5 / 7 }],
      'resize start': [{ handle: 'a', edge: 'start' }, { row: 1, f: 1.5 / 7 }],
      create: [{ row: 2, f: 2.5 / 7 }, { row: 2, f: 4.5 / 7 }],
    };
  const own = view === 'day-timeline' ? 0 : 1;
  if (view in LANES)
    return {
      move: [{ ev: 't', fx: 0.25 }, { row: own, f: 11.3 / 24, fy: 0.2 }],
      'resize end': [{ handle: 't', edge: 'end' }, { row: own, f: 12.4 / 24 }],
      'resize start': [{ handle: 't', edge: 'start' }, { row: own, f: 7.6 / 24 }],
      create: [{ row: 2, f: 13.4 / 24 }, { row: 2, f: 15.6 / 24 }],
      'cross-row move': [{ ev: 't', fx: 0.25 }, { row: 3, f: 13.3 / 24 }],
      'all-day move': [{ ev: 'a', fx: 0.1 }, { row: 3, f: 0.6 }],
      ...(view === 'day-timeline' && { 'resize end of a part continued from the day before': [{ handle: 'a', edge: 'end' }, { row: 3, f: 0.5 }] }),
    };
  // A week agenda create opens the editor on the new event; Save writes it.
  if (view === 'week-agenda') return { move: [{ ev: 't', fx: 0.25 }, { day: 2 }], create: [{ day: 4, fy: 0.9 }, { day: 6, fy: 0.9 }, 'save'] };
  const c = home(view);
  const many = view === 'week' || view === 'period';
  return {
    move: [{ ev: 't', fx: 0.25 }, { ev: 't', fx: 0.25, dy: 2 }],
    'resize end': [{ handle: 't', edge: 'end' }, { handle: 't', edge: 'end', dy: 1.5 }],
    'resize start': [{ handle: 't', edge: 'start' }, { handle: 't', edge: 'start', dy: -1 }],
    create: [{ col: view === 'day' ? 0 : c + 2, hour: 13.4 }, { col: view === 'day' ? 0 : c + 2, hour: 15.6 }],
    ...(view !== 'day' && { 'cross-column move': [{ ev: 't', fx: 0.25 }, { col: c + 2, hour: 10.2, fx: 0.3 }] }),
    ...(view !== 'day' && { 'all-day cross-column move': [{ ev: 'a', fx: 0.1 }, { cell: c + 2 }] }),
    ...(many && { 'all-day resize end': [{ handle: 'a', edge: 'end' }, { cell: 2 }] }),
    ...(many && { 'all-day resize start': [{ handle: 'a', edge: 'start' }, { cell: 1 }] }),
  };
};

/** The diff a pointer drag between two specs saves in `view` and direction `dir`. */
async function dragDiff(dir, view, [from, to, then]) {
  const tab = await open(dir, view);
  await drag(tab, await point(tab, from), await point(tab, to));
  if (then === 'save') await tab.click('.fs-sched-editor .fs-sched-actions > :last-child');
  await frame(tab);
  const diff = await saved(tab);
  await close(tab);
  return diff;
}

test('first render of the RTL time grid, day-cell, agenda, and timeline row views under 200 ms (median of 3), axe serious and critical 0', { skip }, async (t) => {
  const pages = [`${PAGES.rtl}${VIEWS.day}`, `${PAGES.rtl}${VIEWS.period}`, `${PAGES.rtl}?view=units&resources=8&events=2000`, ...Object.values(DAYS).map((q) => `${PAGES.rtl}${q}`), `${PAGES.rtl}${LANES['day-timeline']}`, `${PAGES.rtl}?view=resource-day&resources=500&events=5000`, `${PAGES.rtl}?view=resource-week&resources=500&events=5000`];
  await timingGate(t, 'scheduler rtl first render', async () => {
    const results = await checkUi(dist, pages, { runs: 3, budgetMs: 200 });
    for (const r of results) t.diagnostic(`${r.page}: median ${r.firstRender.median_ms} ms (${r.firstRender.runs.join(', ')}); axe ${JSON.stringify(r.violations.map((v) => `${v.impact} ${v.id}`))}`);
    for (const r of results) timing.ok(r.firstRender.median_ms <= 200, `${r.page} ${r.firstRender.median_ms} ms`);
    for (const r of results) {
      assert.deepEqual(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), [], `${r.page} axe`);
      assert.deepEqual(r.errors, [], `${r.page} errors`);
    }
  });
});

test('the RTL week page with its 2,000 events draws them without a page error', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${PAGES.rtl}`);
  await tab.waitForFunction(() => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0);
  assert.ok(await tab.locator('.fs-sched-ev').count() > 0, 'events drawn');
  assert.deepEqual(errors, [], 'page errors');
  await tab.close();
});

/**
 * Each drawn `sel` match in `within` (every event, overflow and "+N more" button, resize handle, month day number, year day,
 * agenda row part, timeline tick, row header, and non-working shade by default) as its distance from `within`'s inline
 * start edge, top, width, and height.
 */
const BOXED = '.fs-sched-main :is(.fs-sched-ev, .fs-sched-overflow, .fs-sched-more, .fs-sched-rs, .fs-sched-num > [aria-hidden], .fs-sched-ycell[data-day], .fs-sched-agenda-row > *, .fs-sched-tick, .fs-sched-rname, .fs-sched-shade)';
const boxes = (tab, within = '.fs-sched', sel = BOXED) =>
  tab.evaluate(([within, sel]) => {
    const root = document.querySelector(within);
    const b = root.getBoundingClientRect();
    const rtl = getComputedStyle(root).direction === 'rtl';
    const name = (e) => (e.matches('.fs-sched-rs') ? `${e.parentElement.dataset.nav} ${e.dataset.edge}` : (e.dataset.nav ?? e.dataset.day ?? e.textContent));
    return [...root.querySelectorAll(sel)].flatMap((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width && !r.height) return [];
      return [[name(e), Math.round(rtl ? b.right - r.right : r.left - b.left), Math.round(r.top - b.top), Math.round(r.width), Math.round(r.height)]];
    });
  }, [within, sel]);

/** Per day-cell and list view, the row whose shown children run from the inline start edge in date or reading order. */
const ROW = { month: '.fs-sched-month > .fs-sched-row', 'week-agenda': '.fs-sched-month > .fs-sched-row', year: '.fs-sched-ymonth > .fs-sched-yrow', agenda: '.fs-sched-agenda-row[data-key]' };
/** Views with pointer drags; the agenda and year only open the editor or a list. */
const DRAGS = [...Object.keys(VIEWS), 'month', 'week-agenda', ...Object.keys(LANES)];

/** Width and height of a base64 PNG, from its IHDR chunk. */
const pngSize = (b64) => {
  const png = Buffer.from(b64, 'base64');
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
};

for (const view of [...Object.keys(VIEWS), ...Object.keys(DAYS), ...Object.keys(LANES)]) {
  test(`${view}: columns run right to left, boxes sit as far from the inline start as in LTR, and the RTL screenshot is the LTR one mirrored`, { skip }, async () => {
    const shots = {};
    const placed = {};
    for (const dir of ['ltr', 'rtl']) {
      const tab = await open(dir, view);
      const heads = ROW[view]
        ? await tab.$eval(ROW[view], (row) => [...row.children].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect().left))
        : await tab.$$eval(view in LANES ? '.fs-sched-tick' : '.fs-sched-tg .fs-sched-dayhead:not([hidden])', (els) => els.map((e) => e.getBoundingClientRect().left));
      assert.ok(heads.length > (view === 'day' ? 0 : 1), `${dir}: ${heads.length} columns`);
      assert.deepEqual(heads, [...heads].sort((a, b) => (dir === 'rtl' ? b - a : a - b)), `${dir}: column order ${JSON.stringify(heads)}`);
      if (view in LANES) {
        const [name, ticks] = await tab.$$eval('.fs-sched-lhead > *', (els) => els.map((e) => e.getBoundingClientRect().left));
        assert.equal(name > ticks, dir === 'rtl', `${dir}: the row headers are on the inline start side`);
      } else if (!ROW[view]) {
        const gutter = await tab.$eval('.fs-sched-times > .fs-sched-gutter', (g) => [g.getBoundingClientRect().left, g.parentElement.getBoundingClientRect().left]);
        assert.equal(gutter[0] > gutter[1], dir === 'rtl', `${dir}: the hour gutter is on the inline start side`);
      }
      placed[dir] = await boxes(tab);
      // Chrome lays the dashes of a border side out from one of its corners, clockwise, so a mirrored dashed continuation
      // mark starts its dashes at the other end of the side; marks compare as solid, on the side they are drawn on. The
      // ui-css toolbar buttons ease their colour, so the text goes transparent at once. The primary New event button's edge
      // falls on a fractional pixel that snaps to the same side in both directions, so it compares without its fill.
      await tab.addStyleTag({ content: '.fs-sched *, .fs-sched *::before { color: transparent !important; transition: none !important } .fs-sched-ev { border-style: solid !important } .fs-sched-new { background: none !important; box-shadow: none !important }' });
      await frame(tab);
      shots[dir] = (await tab.locator('.fs-sched').screenshot()).toString('base64');
      await close(tab);
    }
    assert.ok(placed.ltr.length >= 4, `events drawn: ${JSON.stringify(placed.ltr)}`);
    assert.deepEqual(placed.rtl, placed.ltr);
    // Past the end of a smaller RTL image every compare reads undefined and matches, so the sizes must match first.
    assert.deepEqual(pngSize(shots.rtl), pngSize(shots.ltr), 'the RTL screenshot is as large as the LTR one');
    const tab = await browser.newPage();
    const { differ, total, columns } = await tab.evaluate(async ({ ltr, rtl, width }) => {
      const pixels = async (b64, mirror) => {
        const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const c = new OffscreenCanvas(img.width, img.height);
        const g = c.getContext('2d');
        if (mirror) g.setTransform(-1, 0, 0, 1, img.width, 0);
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, img.width, img.height).data;
      };
      const a = await pixels(ltr, true);
      const b = await pixels(rtl, false);
      const off = (i, j) => Math.max(Math.abs(a[i] - b[j]), Math.abs(a[i + 1] - b[j + 1]), Math.abs(a[i + 2] - b[j + 2])) > 16;
      // Column and event widths are fractional, and an edge snaps to the device pixel on its side, so a mirrored edge may land
      // one pixel over. A pixel differs only when neither it nor its horizontal neighbours match; a 3px side stripe drawn on
      // the wrong side still differs.
      let differ = 0;
      const columns = new Set();
      for (let i = 4; i < a.length - 4; i += 4) if (off(i, i) && off(i, i - 4) && off(i, i + 4)) differ++, columns.add((i / 4) % width);
      return { differ, total: a.length / 4, columns: columns.size };
    }, { ...shots, width: pngSize(shots.ltr)[0] });
    await tab.close();
    // WebKit leaves out one 1px hour line of the 46px repeating gradient drawn to the left (at 18:00 on a 1104px lane, where
    // the RTL line sits exactly where the mirrored LTR one does); one pixel column of difference is that line.
    if (BROWSER === 'webkit' && columns === 1) return;
    assert.equal(differ, 0, `${differ} of ${total} pixels differ from the mirrored LTR screenshot`);
  });

  if (!DRAGS.includes(view)) continue;
  test(`${view}: each mirrored pointer drag (${Object.keys(gestures(view)).join(', ')}) saves the LTR diff`, { skip }, async () => {
    for (const [name, specs] of Object.entries(gestures(view))) {
      const ltr = await dragDiff('ltr', view, specs);
      assert.equal(ltr.length, 1, `${name}: the LTR drag saves one transaction: ${JSON.stringify(ltr)}`);
      assert.deepEqual(await dragDiff('rtl', view, specs), ltr, name);
    }
  });

  if (gestures(view).create[2] === 'save') continue;
  test(`${view}: a touch long-press create mirrored on the RTL page saves the LTR diff`, { skip }, async (t) => {
    if (!cdpGate(t)) return;
    const [from, to] = gestures(view).create;
    const diffs = {};
    for (const dir of ['ltr', 'rtl']) {
      const tab = await open(dir, view, []);
      const cdp = await tab.context().newCDPSession(tab);
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await frame(tab);
      const a = await point(tab, from);
      const b = await point(tab, to);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
      await until(tab, () => document.querySelector('.fs-sched-ghost'));
      for (let k = 1; k <= 10; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + ((b.x - a.x) * k) / 10, y: a.y + ((b.y - a.y) * k) / 10 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await frame(tab);
      diffs[dir] = await saved(tab);
      await close(tab);
    }
    assert.equal(diffs.ltr.length, 1, `one transaction: ${JSON.stringify(diffs.ltr)}`);
    assert.deepEqual(diffs.rtl, diffs.ltr);
  });
}

test('grid: the grid view runs its columns right to left, each cell as far from the inline start as in LTR, and the arrow pointing left goes to the next column', { skip }, async () => {
  const runs = {};
  for (const dir of ['ltr', 'rtl']) {
    const tab = await open(dir, 'grid');
    const cells = await tab.evaluate(() => {
      const grid = document.querySelector('.fs-sched [role=grid]');
      const g = grid.getBoundingClientRect();
      // The page direction, not the grid's own, so a grid left in LTR on the RTL page shows as unmirrored.
      const rtl = getComputedStyle(document.querySelector('.fs-sched')).direction === 'rtl';
      return [...grid.querySelectorAll('[role=columnheader], [role=gridcell]')].map((c) => {
        const r = c.getBoundingClientRect();
        return [c.textContent, Math.round(rtl ? g.right - r.right : r.left - g.left), Math.round(r.top - g.top), Math.round(r.width)];
      });
    });
    await tab.click('.fs-sched [role=gridcell]');
    const at = () => tab.evaluate(() => [document.activeElement.getAttribute('aria-colindex'), document.activeElement.textContent]);
    const first = await at();
    await tab.keyboard.press(dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight');
    runs[dir] = { cells, keys: [first, await at()] };
    await close(tab);
  }
  assert.ok(runs.ltr.cells.length > 8, `cells drawn: ${JSON.stringify(runs.ltr.cells)}`);
  assert.deepEqual(runs.rtl.cells.map(([text]) => text), runs.ltr.cells.map(([text]) => text), 'the same cells');
  runs.rtl.cells.forEach(([text, ...a], i) => a.forEach((v, k) => assert.ok(Math.abs(v - runs.ltr.cells[i][k + 1]) <= 1, `${text}: ${a} vs ${runs.ltr.cells[i].slice(1)}`)));
  assert.notDeepEqual(runs.ltr.keys[0], runs.ltr.keys[1], 'ArrowRight in LTR moves');
  assert.deepEqual(runs.rtl.keys, runs.ltr.keys, 'ArrowLeft in RTL goes where ArrowRight goes in LTR');
});

/** Per view, the button that lists events: the week's "+N" past the side-by-side cap, the month's "+N more", a marked year day. */
const LISTS = { week: '.fs-sched-overflow', month: '.fs-sched-more', year: '.fs-sched-ycell[data-count]' };
for (const [view, anchorSel] of Object.entries(LISTS)) {
  test(`${view}: the list ${anchorSel} opens under its inline start edge, the right edge in RTL`, { skip }, async () => {
    const crowd = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, title: `Crowd ${i}`, start: at(0, 9), end: at(0, 10) }));
    for (const dir of ['ltr', 'rtl']) {
      const tab = await open(dir, view, crowd);
      await tab.click(anchorSel);
      const [list, anchor] = await tab.evaluate((sel) => [document.querySelector('.fs-sched-pop:popover-open'), document.querySelector(sel)].map((e) => e.getBoundingClientRect()), anchorSel);
      const [edge, want] = dir === 'rtl' ? [list.right, anchor.right] : [list.left, anchor.left];
      assert.ok(Math.abs(edge - want) <= 1, `${dir}: list edge ${edge}, anchor edge ${want}`);
      await close(tab);
    }
  });
}

/** The focused element's column and its left edge. */
const focusedCol = (tab) =>
  tab.evaluate(() => {
    const e = document.activeElement;
    return { col: Number(e.closest('.fs-sched-col')?.dataset.day), left: e.getBoundingClientRect().left, nav: e.dataset.nav };
  });

for (const view of ['week', 'period', 'units']) {
  test(`${view}: ArrowLeft goes to the column on the left, and an Enter, ArrowLeft, Enter move saves the LTR Enter, ArrowRight, Enter diff`, { skip }, async () => {
    const c = home(view);
    const seed = [...seedOf(view), { id: 'n', title: 'Next', start: at(view === 'units' ? 0 : 1, 9.5), end: at(view === 'units' ? 0 : 1, 10.5), ...(view === 'units' && { assignees: [{ resource: 'p1' }] }) }];
    const rtl = await open('rtl', view, seed);
    await rtl.focus('.fs-sched-slot');
    const start = await focusedCol(rtl);
    await rtl.keyboard.press('ArrowLeft');
    const left = await focusedCol(rtl);
    assert.equal(left.col, start.col + 1, 'the slot goes to the next column');
    assert.ok(left.left < start.left, `which is on the left: ${left.left} < ${start.left}`);
    await rtl.keyboard.press('ArrowRight');
    assert.equal((await focusedCol(rtl)).col, start.col, 'ArrowRight comes back');

    await rtl.focus(`.fs-sched-tg .fs-sched-ev[data-key="t@${at(0, 9)}"]`);
    await rtl.keyboard.press('ArrowLeft');
    assert.equal((await focusedCol(rtl)).nav, `n@${at(view === 'units' ? 0 : 1, 9.5)}/${c + 1}`, 'focus goes to the event in the column on the left');
    await rtl.keyboard.press('ArrowRight');
    assert.match((await focusedCol(rtl)).nav, /^[to]@/, 'and back to the column on the right');

    await rtl.focus(`.fs-sched-tg .fs-sched-ev[data-key="t@${at(0, 9)}"]`);
    for (const key of ['Enter', 'ArrowLeft', 'ArrowDown', 'Enter']) await rtl.keyboard.press(key);
    await frame(rtl);
    const ltr = await open('ltr', view, seed);
    await ltr.focus(`.fs-sched-tg .fs-sched-ev[data-key="t@${at(0, 9)}"]`);
    for (const key of ['Enter', 'ArrowRight', 'ArrowDown', 'Enter']) await ltr.keyboard.press(key);
    await frame(ltr);
    const diff = await saved(ltr);
    assert.equal(diff.length, 1, JSON.stringify(diff));
    assert.deepEqual(await saved(rtl), diff);
    await close(rtl);
    await close(ltr);
  });
}

/** The focused element's index among `cells` (in date order), its left edge, and its nav target. */
const focusedCell = (tab, cells) =>
  tab.evaluate((sel) => {
    const e = document.activeElement;
    return { i: [...document.querySelectorAll(sel)].indexOf(e.closest(sel)), left: e.getBoundingClientRect().left, nav: e.dataset.nav };
  }, cells);

for (const [view, c] of [['month', 21], ['week-agenda', 0]]) {
  test(`${view}: ArrowLeft goes to the day on the left, Home to the week's first day at the right edge, and an Enter, ArrowLeft, Enter move saves the LTR Enter, ArrowRight, Enter diff`, { skip }, async () => {
    const seed = [...seedOf(view), { id: 'n', title: 'Next', start: at(1, 9.5), end: at(1, 10.5) }];
    // 800 px: a month week then holds Monday's three lanes under the page header, so Review is drawn, not behind "+N more".
    const rtl = await open('rtl', view, seed, 1280, 800);
    await rtl.focus('.fs-sched-cell[tabindex="0"]');
    const start = await focusedCell(rtl, '.fs-sched-cell');
    assert.equal(start.i, c, 'the Tab stop is the anchor Monday');
    await rtl.keyboard.press('ArrowLeft');
    const left = await focusedCell(rtl, '.fs-sched-cell');
    assert.equal(left.i, c + 1, 'the cell goes to the next day');
    assert.ok(left.left < start.left, `which is on the left: ${left.left} < ${start.left}`);
    await rtl.keyboard.press('ArrowRight');
    assert.equal((await focusedCell(rtl, '.fs-sched-cell')).i, c, 'ArrowRight comes back');
    await rtl.keyboard.press('ArrowLeft');
    await rtl.keyboard.press('End');
    const end = await focusedCell(rtl, '.fs-sched-cell');
    await rtl.keyboard.press('Home');
    const home = await focusedCell(rtl, '.fs-sched-cell');
    assert.deepEqual([home.i, end.i], [c, c + 6], 'Home and End go to the first and last day of the week');
    assert.ok(home.left > end.left, `the first day is at the right edge: ${home.left} > ${end.left}`);

    const nav = (id, day) => `${id}@${at(day, 9.5)}/${view === 'month' ? 'w3' : `d${day}`}`;
    await rtl.focus(`.fs-sched-ev[data-key="o@${at(0, 9.5)}"]`);
    await rtl.keyboard.press('ArrowLeft');
    assert.equal((await focusedCell(rtl, '.fs-sched-cell')).nav, nav('n', 1), 'focus goes to the event in the day on the left');
    await rtl.keyboard.press('ArrowRight');
    assert.equal((await focusedCell(rtl, '.fs-sched-cell')).i, c, 'and back to the day on the right');

    const diffs = [];
    for (const [tab, keys] of [[rtl, ['Enter', 'ArrowLeft', 'Enter']], [await open('ltr', view, seed), ['Enter', 'ArrowRight', 'Enter']]]) {
      await tab.focus(`.fs-sched-ev[data-key="t@${at(0, 9)}"]`);
      for (const key of keys) await tab.keyboard.press(key);
      await frame(tab);
      diffs.push(await saved(tab));
      await close(tab);
    }
    assert.equal(diffs[1].length, 1, JSON.stringify(diffs[1]));
    assert.equal(diffs[1][0][0].after.start, at(1, 9), 'the move goes one day later');
    assert.deepEqual(diffs[0], diffs[1]);
  });
}

test('year: the arrow toward the next day is the one pointing at it, ArrowLeft in RTL, and the other arrow comes back', { skip }, async () => {
  for (const dir of ['ltr', 'rtl']) {
    const [ahead, back] = dir === 'rtl' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    const tab = await open(dir, 'year');
    await tab.focus('.fs-sched-ycell[tabindex="0"]');
    const day = (t) => t.evaluate(() => ({ day: Number(document.activeElement.dataset.day), left: document.activeElement.getBoundingClientRect().left }));
    const start = await day(tab);
    assert.equal(start.day, at(0), 'the Tab stop is the anchor Monday');
    await tab.keyboard.press(ahead);
    const next = await day(tab);
    assert.equal(next.day, at(1), `${dir}: ${ahead} goes to the next day`);
    assert.equal(next.left < start.left, dir === 'rtl', `${dir}: which is on the ${dir === 'rtl' ? 'left' : 'right'}: ${next.left}, ${start.left}`);
    await tab.keyboard.press(back);
    assert.equal((await day(tab)).day, at(0), `${dir}: ${back} comes back`);
    await close(tab);
  }
});

test('month: the editor opens mirrored, its fields and buttons as far from its inline start edge as in LTR', { skip }, async () => {
  const placed = {};
  for (const dir of ['ltr', 'rtl']) {
    const tab = await open(dir, 'month');
    await tab.focus(`.fs-sched-ev[data-key="t@${at(0, 9)}"]`);
    await tab.keyboard.press('F2');
    await tab.waitForSelector('.fs-sched-editor[open]');
    assert.equal(await tab.$eval('.fs-sched-editor', (d) => getComputedStyle(d).direction), dir);
    placed[dir] = await boxes(tab, '.fs-sched-editor', ':is(h2, label, input, select, button)');
    await close(tab);
  }
  assert.ok(placed.ltr.length >= 5, JSON.stringify(placed.ltr));
  assert.deepEqual(placed.rtl, placed.ltr);
});

test('week: an hour label keeps its digits before its AM or PM in RTL, reading left to right', { skip }, async () => {
  for (const dir of ['ltr', 'rtl']) {
    const tab = await open(dir, 'week', []);
    const [text, first, last] = await tab.$eval('.fs-sched-hour:nth-child(10)', (label) => {
      const run = label.firstChild;
      const edge = (i) => {
        const r = document.createRange();
        r.setStart(run, i);
        r.setEnd(run, i + 1);
        return r.getBoundingClientRect().left;
      };
      return [run.data, edge(0), edge(run.length - 1)];
    });
    assert.match(text, /^9\D.*M$/, text);
    assert.ok(first < last, `${dir}: "${text}" reads left to right: ${first} < ${last}`);
    await close(tab);
  }
});

/** The focused element's nav target, aria-label, and left and right edges. */
const focusedBox = (tab) =>
  tab.evaluate(() => {
    const e = document.activeElement;
    const r = e.getBoundingClientRect();
    return { nav: e.dataset.nav, label: e.getAttribute('aria-label'), left: r.left, right: r.right };
  });

for (const view of Object.keys(LANES)) {
  test(`${view}: ArrowLeft steps the slot and the event focus to later times on the left, and an Enter, ArrowLeft, Enter move saves the LTR Enter, ArrowRight, Enter diff`, { skip }, async () => {
    const walks = {};
    for (const dir of ['ltr', 'rtl']) {
      const [ahead, back] = dir === 'rtl' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
      const tab = await open(dir, view);
      await tab.focus('.fs-sched-lane .fs-sched-slot');
      const slot = await focusedBox(tab);
      await tab.keyboard.press(ahead);
      const later = await focusedBox(tab);
      assert.equal(later.left < slot.left, dir === 'rtl', `${dir}: ${ahead} moves the slot ${dir === 'rtl' ? 'left' : 'right'}: ${later.left}, ${slot.left}`);
      await tab.keyboard.press(back);
      assert.equal((await focusedBox(tab)).label, slot.label, `${dir}: ${back} brings the slot back`);

      await tab.focus('.fs-sched-lane .fs-sched-ev[data-key^="t@"]');
      const ev = await focusedBox(tab);
      await tab.keyboard.press(ahead);
      const next = await focusedBox(tab);
      assert.match(next.nav, /^o@/, `${dir}: ${ahead} goes to the event that starts later`);
      assert.equal(next.right < ev.right, dir === 'rtl', `${dir}: whose end edge is further ${dir === 'rtl' ? 'left' : 'right'}: ${next.right}, ${ev.right}`);
      await tab.keyboard.press(back);
      assert.equal((await focusedBox(tab)).nav, ev.nav, `${dir}: ${back} comes back`);

      await tab.focus('.fs-sched-lane .fs-sched-ev[data-key^="t@"]');
      for (const key of ['Enter', ahead, 'Enter']) await tab.keyboard.press(key);
      await frame(tab);
      walks[dir] = { slot: later.label, saved: await saved(tab) };
      await close(tab);
    }
    assert.equal(walks.ltr.saved.length, 1, JSON.stringify(walks.ltr.saved));
    assert.ok(walks.ltr.saved[0][0].after.start > at(0, 9), 'the move goes later');
    assert.deepEqual(walks.rtl, walks.ltr);
  });
}

/**
 * Per resource (Unassigned, then Hana Seo to 2), each shaded run as [from, to] hours to a tenth: from the top of a units
 * view column, or from the inline start of a resource-day row. A units run that does not fill its column across also
 * carries its width and left edge, so it differs from the row's run.
 */
const shadeHours = (tab) =>
  tab.evaluate(() => {
    const rtl = getComputedStyle(document.querySelector('.fs-sched')).direction === 'rtl';
    const h = (f) => Math.round(f * 240) / 10;
    const cols = [...document.querySelectorAll('.fs-sched-col')];
    if (cols.length)
      return cols.map((col) =>
        [...col.querySelectorAll('.fs-sched-shade')].map((s) => {
          const run = [h(s.offsetTop / col.clientHeight), h((s.offsetTop + s.offsetHeight) / col.clientHeight)];
          return s.offsetLeft === 0 && s.offsetWidth === col.clientWidth ? run : [...run, `${s.offsetWidth}px wide at ${s.offsetLeft} of ${col.clientWidth}`];
        }),
      );
    return [...document.querySelectorAll('.fs-sched-lrow:not([hidden]) > .fs-sched-lane')]
      .sort((a, b) => a.dataset.row - b.dataset.row)
      .map((lane) => {
        const r = lane.getBoundingClientRect();
        return [...lane.querySelectorAll('.fs-sched-shade')].map((s) => {
          const b = s.getBoundingClientRect();
          const from = rtl ? r.right - b.right : b.left - r.left;
          return [h(from / r.width), h((from + b.width) / r.width)];
        });
      });
  });

test('units: each column shades the non-working runs of its resource-day row across the column, on the LTR and the RTL page; a resource without a calendar shades nothing', { skip }, async () => {
  const runs = {};
  for (const dir of ['ltr', 'rtl']) {
    const got = {};
    for (const view of ['units', 'resource-day']) {
      const tab = await open(dir, view, []);
      got[view] = await shadeHours(tab);
      await close(tab);
    }
    assert.deepEqual(got.units, got['resource-day'], `${dir}: units columns and resource-day rows`);
    runs[dir] = got.units;
  }
  assert.deepEqual(runs.ltr, [[], [[0, 9], [17, 24]], [[0, 7], [15, 24]], []], 'office hours, early shifts, and no calendar on Monday');
  assert.deepEqual(runs.rtl, runs.ltr);
});

test('resource-day in a narrow pane: scrolled as far toward the inline end, a mirrored drag saves the LTR diff, the scroll survives a commit and navigation, and the slot stepped from under the row headers scrolls out beside them', { skip }, async () => {
  const runs = {};
  for (const dir of ['ltr', 'rtl']) {
    const tab = await open(dir, 'resource-day', seedOf('resource-day'), 800);
    const scroll = (left) => tab.$eval('.fs-sched-main [role=grid]', (g, left) => (left === undefined ? null : (g.scrollLeft = left), Math.round(g.scrollLeft)), left);
    const span = await tab.$eval('.fs-sched-main [role=grid]', (g) => g.scrollWidth - g.clientWidth);
    assert.ok(span > 250, `${dir}: the grid scrolls ${span}px across`);
    const toward = dir === 'rtl' ? -1 : 1;
    assert.equal(await scroll(toward * 200), toward * 200);
    await drag(tab, await point(tab, { ev: 't', fx: 0.25 }), await point(tab, { row: 3, f: 13.3 / 24 }));
    await frame(tab);
    assert.equal(await scroll(), toward * 200, `${dir}: the commit keeps the scroll`);
    await tab.evaluate(() => (window.scheduler.next(), window.scheduler.previous()));
    await frame(tab);
    assert.equal(await scroll(), toward * 200, `${dir}: next and previous keep the scroll`);

    await tab.evaluate(() => document.activeElement.blur());
    await tab.focus('.fs-sched-lane .fs-sched-slot');
    await scroll(toward * span);
    await tab.keyboard.press(dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft');
    await frame(tab);
    const [slot, name] = await tab.evaluate(() => [document.activeElement, document.querySelector('.fs-sched-lrow:not([hidden]) > .fs-sched-rname')].map((e) => e.getBoundingClientRect()));
    assert.ok(dir === 'rtl' ? slot.right <= name.left + 1 : slot.left >= name.right - 1, `${dir}: the slot (${slot.left} to ${slot.right}) is not under the row header (${name.left} to ${name.right})`);
    runs[dir] = await saved(tab);
    await close(tab);
  }
  assert.equal(runs.ltr.length, 1, JSON.stringify(runs.ltr));
  assert.deepEqual(runs.rtl, runs.ltr);
});

test('day-timeline between: a mirrored drag from the day timeline onto the other scheduler week saves the LTR diff', { skip }, async () => {
  const ev = { id: 'e1', title: 'Planning', start: at(1, 9), end: at(1, 11), group: 'a' };
  const diffs = {};
  for (const dir of ['ltr', 'rtl']) {
    const tab = await open(dir, 'day-timeline between', [ev]);
    const from = await point(tab, { ev: 'e1', fx: 0.25 });
    const to = await tab.evaluate(([hh, rtl]) => {
      const col = document.querySelectorAll('.fs-sched')[1].querySelector('.fs-sched-col[data-day="3"]');
      const r = col.getBoundingClientRect();
      return { x: rtl ? r.right - r.width * 0.3 : r.left + r.width * 0.3, y: r.top + col.clientTop + 14.2 * hh };
    }, [HH, dir === 'rtl']);
    await drag(tab, from, to);
    await frame(tab);
    diffs[dir] = await saved(tab);
    await close(tab);
  }
  assert.equal(diffs.ltr.length, 1, JSON.stringify(diffs.ltr));
  assert.equal(diffs.ltr[0][0].after.group, 'b', 'the drop lands on the other scheduler');
  assert.deepEqual(diffs.rtl, diffs.ltr);
});

test('RTL resource-week of 500 people and 5,000 events: a 4x CPU wheel scroll has no long task and no slow page frame, and the rows stay virtualized', { skip }, async (t) => {
  await timingGate(t, 'rtl resource week 4x CPU scroll', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      await context.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
      const tab = await context.newPage();
      const errors = [];
      tab.on('pageerror', (e) => errors.push(e.message));
      await tab.goto(`${base}/${PAGES.rtl}?view=resource-week&resources=500&events=5000`);
      await tab.waitForFunction(() => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0);
      await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const grid = '.fs-sched-main [role=grid]';
      const center = await tab.$eval(grid, (g) => {
        const r = g.getBoundingClientRect();
        return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
      });
      await watchFrames(tab, ...center);
      await tab.$eval(grid, (g) => {
        window.__travel = 0;
        let last = g.scrollTop;
        g.addEventListener('scroll', () => {
          window.__travel += Math.abs(g.scrollTop - last);
          last = g.scrollTop;
        });
      });
      for (let i = 0; i < 60; i++) {
        await tab.mouse.wheel(0, Math.floor(i / 3) % 2 ? -400 : 400);
        await tab.waitForTimeout(16);
      }
      await tab.waitForTimeout(500);
      const f = frameVerdict(await stopFrames(tab));
      const [travel, rows, drawn] = await tab.evaluate(() => [window.__travel, document.querySelector('[role=grid]').getAttribute('aria-rowcount'), document.querySelectorAll('.fs-sched-lrow:not([hidden])').length]);
      t.diagnostic(`4x CPU: ${drawn} of ${rows} rows drawn, ${f.frames} frames, p95 ${f.p95.toFixed(1)} ms, max ${f.max.toFixed(1)} ms, long tasks ${f.longTasks}, page frames over 50 ms ${f.ours.length}, host stalls ${JSON.stringify(f.stalls)}, scrolled ${travel}px`);
      assert.equal(rows, '502', 'a header row, Unassigned, and 500 people');
      assert.ok(drawn < 60, `${drawn} rows drawn`);
      assert.ok(travel >= 5000, `scrolled ${travel}`);
      timing.equal(f.longTasks, 0, 'long tasks');
      timing.deepEqual(f.ours, [], 'frames over 50 ms with page work over 50 ms');
      timing.ok(f.stalls.length <= 1, `host stalls ${JSON.stringify(f.stalls)}`);
      assert.deepEqual(errors, [], 'page errors');
    } finally {
      await context.close();
    }
  });
});
