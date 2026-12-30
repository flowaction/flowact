// The monday work calendar round trip on test/monday-calendar-fixture: the availability fixture's default work schedule
// and time offs, read by @flowact/reference into a WorkCalendar, used by a Gantt as its task calendar or its
// resources' calendar and by a Scheduler resource view, over the board's items in monday's notation. Loading writes
// nothing; a Gantt move lands on monday working time and writes only the timeline column's raw `value`, as dates; the
// Scheduler shades monday's non-working time and a move writes only the timeline and people values. Real keyboard and
// pointer input. Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const items = JSON.parse(readFileSync(new URL('../../../fixtures/contracts/monday/board.json', import.meta.url), 'utf8')).data.boards[0].items_page.items;
const availability = JSON.parse(readFileSync(new URL('../../../fixtures/contracts/monday/availability.json', import.meta.url), 'utf8')).data;
const skip = browserSkip();
const LOAD_TEST = '9180000107';
const minute = (iso) => Date.parse(`${iso}Z`) / 60_000;

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('monday-calendar-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(search, ready) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}${search}`);
  await page.waitForFunction((s) => window.view && document.querySelector(s), ready);
  page.errors = errors;
  return page;
}

const records = (page) => page.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** The board with item `id`'s column `col` raw value merged with `patch`, keys in the order monday sent them. */
function withValue(id, col, patch, list = items) {
  return list.map((it) => (it.id !== id ? it : { ...it, column_values: it.column_values.map((c) => (c.id === col ? { ...c, value: JSON.stringify({ ...JSON.parse(c.value), ...patch }) } : c)) }));
}

const bar = (page, id) => page.locator(`.fs-gantt-bar[data-id="${id}"]`);
/** Scrolls the Gantt timeline so `iso` is 200px into it; bars outside the scrolled window are not drawn. */
async function reveal(page, iso) {
  await page.evaluate((m) => {
    const right = document.querySelector('.fs-gantt-right');
    right.scrollLeft = window.view.xOf(m) - 200;
  }, minute(iso));
  await frames(page);
}

const GANTTS = [
  ['task', 'as the Gantt calendar'],
  ['resource', 'as the calendar of every resource'],
];

for (const [c, how] of GANTTS) {
  test(`Gantt with the monday calendar ${how}: loading writes nothing; a keyboard move of a day lands on working time and writes only the timeline value, as dates`, { skip }, async () => {
    const page = await open(`?c=${c}`, '.fs-gantt-bar');
    assert.deepEqual(await records(page), items, 'loading writes nothing, not even Write release notes, stored from the Dec 24 time off');
    await reveal(page, '2026-12-22');
    // Load test is Tue Dec 22 to Wed Dec 23, two monday days of 9 h; a day later its second day falls on Thu Dec 24,
    // the first time off day, so it ends on Mon Dec 28.
    await bar(page, LOAD_TEST).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    assert.deepEqual(await records(page), withValue(LOAD_TEST, 'plan', { from: '2026-12-23', to: '2026-12-28' }));
    await page.evaluate(() => window.store.undo());
    assert.deepEqual(await records(page), items, 'one undo restores the board');
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`Gantt with the monday calendar ${how}: a pointer drag onto the Dec 24 time off starts on the next monday working day`, { skip }, async () => {
    const page = await open(`?c=${c}`, '.fs-gantt-bar');
    await reveal(page, '2026-12-22');
    const b = await bar(page, LOAD_TEST).boundingBox();
    const dx = await page.evaluate(([a, z]) => window.view.xOf(z) - window.view.xOf(a), [minute('2026-12-22T00:00'), minute('2026-12-24T00:00')]);
    const from = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let k = 1; k <= 8; k++) await page.mouse.move(from.x + (dx * k) / 8, from.y);
    await page.mouse.up();
    assert.deepEqual(await records(page), withValue(LOAD_TEST, 'plan', { from: '2026-12-28', to: '2026-12-29' }), 'the Dec 24 to 26 time off and the Dec 26 to 27 weekend are off, so the two days are Mon Dec 28 and Tue Dec 29');
    assert.deepEqual(page.errors, []);
    await page.close();
  });
}

test('Gantt without the monday calendar: the same keyboard move keeps two calendar days and writes Dec 23 to Dec 24', { skip }, async () => {
  const page = await open('?c=always', '.fs-gantt-bar');
  await reveal(page, '2026-12-22');
  await bar(page, LOAD_TEST).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.deepEqual(await records(page), withValue(LOAD_TEST, 'plan', { from: '2026-12-23', to: '2026-12-24' }));
  await page.close();
});

test('Gantt with the monday calendar as its calendar shades the weekends and the Dec 24 to 26 time off as non-working', { skip }, async () => {
  const page = await open('?c=task', '.fs-gantt-bar');
  await reveal(page, '2026-12-22');
  const runs = await page.evaluate(() => [...document.querySelectorAll('.fs-gantt-shade')].map((s) => [parseFloat(s.style.left), parseFloat(s.style.left) + parseFloat(s.style.width)]));
  const x = (iso) => page.evaluate((m) => window.view.xOf(m), minute(iso));
  for (const [day, off] of [['2026-12-22', false], ['2026-12-23', false], ['2026-12-24', true], ['2026-12-25', true], ['2026-12-26', true], ['2026-12-27', true], ['2026-12-28', false]]) {
    const noon = await x(`${day}T12:00`);
    assert.equal(runs.some(([l, r]) => l <= noon && noon < r), off, `${day} noon ${off ? 'shaded' : 'not shaded'}`);
  }
  await page.close();
});

/** Each lane of the Scheduler resource view: its row name, width, shaded runs in px from its left, and events. */
const lanes = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.fs-sched-lrow:not([hidden]) > .fs-sched-lane')].map((cell) => {
      const r = cell.getBoundingClientRect();
      return {
        name: cell.previousElementSibling.textContent,
        width: r.width,
        shade: [...cell.querySelectorAll('.fs-sched-shade')].map((e) => [e.getBoundingClientRect().left - r.left, e.getBoundingClientRect().right - r.left]),
        events: [...cell.querySelectorAll('.fs-sched-ev')].map((e) => e.dataset.key),
      };
    }),
  );
/** The row shades exactly `runs`, given as fractions of its width, to within a px. */
function assertShade(row, runs, why) {
  const px = runs.map(([a, b]) => [a * row.width, b * row.width]);
  const ok = row.shade.length === px.length && row.shade.every(([a, b], i) => Math.abs(a - px[i][0]) <= 1 && Math.abs(b - px[i][1]) <= 1);
  assert.ok(ok, `${why}: shaded ${JSON.stringify(row.shade)}, want ${JSON.stringify(px)}`);
}

test('Scheduler resource week with the monday calendar: every resource row shades the Dec 24 to 26 time off and the Dec 26 to 27 weekend as one run and nothing else; Unassigned shades nothing; loading writes nothing', { skip }, async () => {
  const page = await open('?c=resource-week&date=2026-12-21', '.fs-sched-lane');
  const rows = await lanes(page);
  assert.deepEqual(rows.map((r) => r.name), ['Unassigned', 'Hana Seo', 'Ola Berg', 'Platform team']);
  assert.deepEqual(rows[0].shade, [], 'Unassigned has no calendar');
  for (const r of rows.slice(1)) assertShade(r, [[3 / 7, 1]], `${r.name}: Thursday Dec 24 to Sunday Dec 27 shaded, Monday to Wednesday not`);
  assert.deepEqual(await records(page), items);
  assert.deepEqual(page.errors, []);
  await page.close();
});

/**
 * The whole days off in the week from Monday `monday` (ISO date), read straight from the availability fixture, as runs
 * of fractions of the week: inactive days of the default schedule and every day of a default time off, `end` included.
 */
function weekOff(monday) {
  const days = availability.work_schedules.work_schedules.find((s) => s.is_default).days;
  const entries = availability.time_offs.time_offs.filter((t) => t.is_default).flatMap((t) => t.entries);
  const runs = [];
  for (let i = 0; i < 7; i++) {
    const day = new Date(Date.parse(monday) + i * 86_400_000);
    const iso = day.toISOString().slice(0, 10);
    const name = day.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }).toUpperCase();
    if (days.find((d) => d.week_day === name).is_active && !entries.some((e) => e.start <= iso && iso <= e.end)) continue;
    if (runs.at(-1)?.[1] === i) runs.at(-1)[1] = i + 1;
    else runs.push([i, i + 1]);
  }
  return runs.map(([a, b]) => [a / 7, b / 7]);
}

test('Scheduler resource week with the monday calendar: every resource row shades the one-day Fri Jan 1 time off and the weekend as one run; Unassigned shades nothing; loading writes nothing', { skip }, async () => {
  const page = await open('?c=resource-week&date=2026-12-28', '.fs-sched-lane');
  const rows = await lanes(page);
  assert.deepEqual(rows[0].shade, [], 'Unassigned has no calendar');
  for (const r of rows.slice(1)) assertShade(r, weekOff('2026-12-28'), `${r.name}: Friday Jan 1, whose time off starts and ends that day, to Sunday Jan 3 shaded, Monday to Thursday not`);
  assert.deepEqual(await records(page), items);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Scheduler resource day with the monday calendar: on Friday Dec 18 every resource row shades before 09:00 and from 15:00', { skip }, async () => {
  const page = await open('?c=resource-day&date=2026-12-18', '.fs-sched-lane');
  const rows = await lanes(page);
  for (const r of rows.slice(1)) assertShade(r, [[0, 9 / 24], [15 / 24, 1]], r.name);
  assert.deepEqual(rows[0].shade, []);
  await page.close();
});

test('Scheduler resource week with the monday calendar: a keyboard move a day earlier and to another person writes only the timeline and people values in monday notation', { skip }, async () => {
  const page = await open('?c=resource-week&date=2026-12-21', '.fs-sched-lane');
  const key = `${LOAD_TEST}@${Date.parse('2026-12-22T00:00Z')}`;
  const rows = await lanes(page);
  assert.ok(rows[2].events.includes(key), 'Load test is in Ola Berg\'s row');
  await page.focus(`.fs-sched-lane[data-row="2"] [data-key="${key}"]`);
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  const moved = withValue(LOAD_TEST, 'owner', { personsAndTeams: [{ id: 61001, kind: 'person' }] }, withValue(LOAD_TEST, 'plan', { from: '2026-12-21', to: '2026-12-22' }));
  assert.deepEqual(await records(page), moved);
  await page.evaluate(() => window.store.undo());
  assert.deepEqual(await records(page), items, 'one undo restores both values');
  assert.deepEqual(page.errors, []);
  await page.close();
});
