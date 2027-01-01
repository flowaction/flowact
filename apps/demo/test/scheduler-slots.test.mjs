// Free time slots and the overlap refusal in the Scheduler resource views (scheduler.html?resources=N with
// `?slots=1` and `?overlap=1`), against the Timeline view's Workload mode (workload.html) on the same data and the shared
// `freeRuns` of @flowact/scheduling. People p0 and p3 work office hours (9 to 17 on
// weekdays), p1 early shifts (7 to 15), p2 has no calendar and takes two events at once; rows 0 Unassigned, 1 p0, 2 p1,
// 3 p2, 4 p3. Also a drag and a draw over shaded and free time. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { freeRuns, loadItems, WorkCalendar } from '../../../packages/scheduling/src/index.ts';
import { viewRange } from '../../../packages/scheduler/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { ANCHOR, CALENDARS, LUNCH } from '../src/scheduler-scenario.ts';

const skip = browserSkip();
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;
const ALWAYS = new WorkCalendar({ week: Array.from({ length: 7 }, () => [[0, 1440]]) });
const PEOPLE = { p0: [CALENDARS.get('office'), 1], p1: [CALENDARS.get('early'), 1], p2: [ALWAYS, 2], p3: [CALENDARS.get('office'), 1] };
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');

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

async function open(search, page = 'scheduler.html', ready = '.fs-sched-lane, .fs-sched-col') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}${search}`);
  await tab.waitForFunction((s) => document.querySelector(s) && window.store, ready);
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};
const seed = (tab, records) => tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), records);
const record = (tab, id) => tab.evaluate((id) => window.store.get(id) ?? null, id);
const txCount = (tab) => tab.evaluate(() => window.txLog.length);
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent);
const ev = (id, start, end, who) => ({ id, title: `Ev ${id}`, start, end, assignees: who.map((resource) => ({ resource })) });
const sel = (id, start, row) => `.fs-sched-lane[data-row="${row}"] [data-key="${id}@${start}"]`;
const frame = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

/** The free runs `records` leave each person in `range` (wall ms), in wall minutes, as the scheduler books them. */
function want(records, range) {
  const out = {};
  for (const [id, [cal, capacity]] of Object.entries(PEOPLE)) {
    const items = records.flatMap((r) => r.assignees.filter((a) => a.resource === id).flatMap((a) => loadItems({ start: r.start / MIN, end: r.end / MIN }, a, ALWAYS)));
    out[id] = freeRuns(items, cal, capacity, 1, { start: range.from / MIN, end: range.to / MIN });
  }
  return out;
}

/** Each resource timeline row's free boxes as wall minute runs, read from their px against the row's time axis. */
const laneFree = (tab) =>
  tab.evaluate(() => {
    const { from, to } = window.scheduler.getRange();
    const out = {};
    for (const cell of document.querySelectorAll('.fs-sched-lrow:not([hidden]) > .fs-sched-lane')) {
      const r = cell.getBoundingClientRect();
      const t = (x) => (from + ((x - r.left) / r.width) * (to - from)) / 60_000;
      out[cell.previousElementSibling.textContent] = [...cell.querySelectorAll('.fs-sched-free')].map((e) => {
        const b = e.getBoundingClientRect();
        return { start: t(b.left), end: t(b.right), hidden: e.getAttribute('aria-hidden'), px: (to - from) / r.width / 60_000 };
      });
    }
    return out;
  });

/** Each units view column's free boxes as wall minute runs of its day, and whether they span the column's width. */
const columnFree = (tab) =>
  tab.evaluate(() => {
    const { from } = window.scheduler.getRange();
    return [...document.querySelectorAll('.fs-sched-col')].map((col) => {
      const perMinute = col.clientHeight / 1440;
      return [...col.querySelectorAll('.fs-sched-free')].map((s) => ({ start: from / 60_000 + s.offsetTop / perMinute, end: from / 60_000 + (s.offsetTop + s.offsetHeight) / perMinute, full: s.offsetLeft === 0 && s.offsetWidth === col.clientWidth }));
    });
  });

/** Asserts `got` runs sit at `runs` within `tolerance` minutes. */
function same(got, runs, tolerance, msg) {
  assert.equal(got.length, runs.length, `${msg}: run count ${JSON.stringify(got.map((g) => [g.start, g.end]))} vs ${JSON.stringify(runs)}`);
  runs.forEach((r, i) => assert.ok(Math.abs(got[i].start - r.start) <= tolerance && Math.abs(got[i].end - r.end) <= tolerance, `${msg}: run ${i} ${got[i].start} to ${got[i].end}, want ${r.start} to ${r.end}`));
}

/** Joins runs that touch, cuts them to `[from, to)` minutes, and rounds their ends to `step` minutes. */
const runsIn = (runs, from, to, step) =>
  runs
    .map((r) => ({ start: Math.round(Math.max(r.start, from) / step) * step, end: Math.round(Math.min(r.end, to) / step) * step }))
    .filter((r) => r.start < r.end)
    .sort((a, b) => a.start - b.start)
    .reduce((out, r) => {
      const last = out.at(-1);
      if (last && r.start <= last.end) last.end = Math.max(last.end, r.end);
      else out.push({ ...r });
      return out;
    }, []);

test('resource view free slots match Workload view slots for the same data', { skip }, async () => {
  const day = (h) => `2026-03-${h < 24 ? 16 : 17}T${String(Math.floor(h % 24)).padStart(2, '0')}:${h % 1 ? '30' : '00'}:00Z`;
  const plan = [['a', 9, 12], ['b', 10, 11], ['c', 24 + 13, 24 + 15.5], ['d', 24 + 13, 24 + 14]];
  const events = plan.map(([id, s, e]) => ev(id, at(0, s), at(0, e), ['p2']));
  const tasks = plan.map(([id, s, e]) => ({ id, title: `Task ${id}`, start: day(s), end: day(e), who: [{ resource: 'p2' }] }));

  const sched = await open('?view=resource-week&events=0&resources=4&slots=1');
  await seed(sched, events);
  const work = await open('?tasks=0&people=3&slots=1&calendar=0&preset=week&date=2026-03-16', 'workload.html', '.fs-tl-lane');
  await seed(work, tasks);
  await frame(work);
  const workload = await work.evaluate(() => {
    const row = [...document.querySelectorAll('.fs-tl-row')].find((r) => r.querySelector('[role=rowheader]').textContent === 'Mirela Dobos');
    const c = row.querySelector('.fs-tl-cell');
    const cell = { start: Number(c.dataset.start), end: Number(c.dataset.end), left: c.getBoundingClientRect().left, width: c.getBoundingClientRect().width };
    const t = (x) => cell.start + ((x - cell.left) / cell.width) * (cell.end - cell.start);
    return [...row.querySelectorAll('.fs-tl-free')].map((e) => ({ start: t(e.getBoundingClientRect().left), end: t(e.getBoundingClientRect().right) }));
  });
  const scheduler = (await laneFree(sched))['Mirela Dobos'];
  // The week both views show, Monday to Sunday; ends are read from px, about 10 minutes each, so compared by half hours.
  const [from, to] = [at(0) / MIN, at(6) / MIN];
  const expected = runsIn(want(events, viewRange('resource-week', ANCHOR)).p2, from, to, 30);
  assert.deepEqual(expected, [{ start: from, end: at(0, 10) / MIN }, { start: at(0, 11) / MIN, end: at(1, 13) / MIN }, { start: at(1, 14) / MIN, end: to }], 'capacity 2: two events at once take both units, one leaves one free');
  assert.deepEqual(runsIn(scheduler, from, to, 30), expected, 'Scheduler resource-week row of Mirela Dobos');
  assert.deepEqual(runsIn(workload, from, to, 30), expected, 'Workload lane of Mirela Dobos on the same data');
  await close(work);
  await close(sched);
});

test('free slots sit at the freeRuns positions of each resource calendar and capacity in the resource-day and resource-week rows and the units view columns, follow a write, and are hidden from assistive tech; axe 0', { skip }, async () => {
  const records = [ev('a', at(0, 9), at(0, 10), ['p0']), ev('b', at(0, 13), at(0, 14), ['p0']), ev('c', at(0, 8), at(0, 9), ['p1']), ev('d', at(0, 9), at(0, 12), ['p2']), ev('e', at(0, 10), at(0, 11), ['p2']), ev('f', at(1, 10), at(1, 11), ['p3', 'p0'])];
  const names = { p0: 'Hana Seo', p1: 'Ola Berg', p2: 'Mirela Dobos', p3: 'Tomas Lindqvist' };
  for (const view of ['resource-day', 'resource-week']) {
    const tab = await open(`?view=${view}&events=0&resources=4&slots=1`);
    await seed(tab, records);
    const got = await laneFree(tab);
    const runs = want(records, viewRange(view, ANCHOR));
    assert.deepEqual(got.Unassigned, [], `${view}: Unassigned has no free time`);
    for (const [id, name] of Object.entries(names)) {
      // Within 1px of the axis.
      same(got[name], runs[id], got[name][0]?.px ?? 1, `${view} ${name}`);
      assert.ok(got[name].every((b) => b.hidden === 'true'), `${view} ${name}: aria-hidden`);
    }
    if (view === 'resource-day') {
      assert.deepEqual(runs.p0.map((r) => [(r.start * MIN - at(0)) / HOUR, (r.end * MIN - at(0)) / HOUR]), [[10, 13], [14, 17]], 'Hana Seo on Monday: office hours less a and b');
      assert.deepEqual(runs.p2.map((r) => [(r.start * MIN - at(0)) / HOUR, (r.end * MIN - at(0)) / HOUR]), [[0, 10], [11, 24]], 'Mirela Dobos: d alone leaves one of two units free');
      await tab.evaluate((t) => window.store.transact((d) => d.update('a', (r) => ({ ...r, start: t, end: t + 3_600_000 }))), at(0, 15));
      const moved = records.map((r) => (r.id === 'a' ? { ...r, start: at(0, 15), end: at(0, 16) } : r));
      same((await laneFree(tab))['Hana Seo'], want(moved, viewRange(view, ANCHOR)).p0, got['Hana Seo'][0].px, 'Hana Seo after a moves to 15:00');
      assert.deepEqual(await axe(tab), []);
    }
    await close(tab);
  }

  const units = await open('?view=units&events=0&resources=4&slots=1');
  await seed(units, records);
  const cols = await columnFree(units);
  const runs = want(records, viewRange('units', ANCHOR));
  assert.deepEqual(cols[0], [], 'units: Unassigned has no free time');
  Object.keys(names).forEach((id, i) => {
    same(cols[i + 1], runs[id], 1.5, `units column ${id}`);
    assert.ok(cols[i + 1].every((b) => b.full), `units column ${id}: across the column`);
  });
  assert.deepEqual(await axe(units), []);
  await close(units);

  const off = await open('?view=resource-day&events=0&resources=4');
  await seed(off, records);
  assert.equal(await off.locator('.fs-sched-free').count(), 0, 'slots off draws no free time');
  await close(off);
});

/** Drags from `from` to `to` with the mouse, through a few moves past the drag threshold. */
async function drag(tab, from, to) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x + 6, from.y, { steps: 2 });
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  await tab.mouse.up();
}

/** Viewport point at wall time `t` in resource timeline row `row`. */
const lanePoint = (tab, row, t) =>
  tab.evaluate(([row, t]) => {
    const r = document.querySelector(`.fs-sched-lane[data-row="${row}"]`).getBoundingClientRect();
    const { from, to } = window.scheduler.getRange();
    return { x: r.left + ((t - from) / (to - from)) * r.width, y: r.top + 12 };
  }, [row, t]);

/** A point inside the drawn event `selector`, off its resize handles. */
const grip = (tab, selector) =>
  tab.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 12), y: r.top + r.height / 2 };
  }, selector);

/** Picks up the focused event `selector` by keys, presses `keys`, and drops it. */
async function keyMove(tab, selector, keys) {
  await tab.focus(selector);
  await tab.keyboard.press('Enter');
  for (const k of keys) await tab.keyboard.press(k);
  await tab.keyboard.press('Enter');
  return live(tab);
}

const overlap = (title, name, when) => new RegExp(`^Not moved: Ev ${title} would overlap on ${name}, Monday, March 16, ${when}$`, 'u');

test('with refuseOverlap, a pointer drag, a resize, and a keyboard move that book a person past capacity at once are refused with messages.overlap and no write; a move over its own old time and one onto a free unit are written', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4&overlap=1');
  const a = ev('a', at(0, 9), at(0, 10), ['p0']);
  const b = ev('b', at(0, 9), at(0, 10), ['p1']);
  const c = ev('c', at(0, 13), at(0, 14), ['p0']);
  const d = ev('d', at(0, 9), at(0, 10), ['p2']);
  const e = ev('e', at(0, 9.5), at(0, 10.5), []);
  await seed(tab, [a, b, c, d, e]);
  let tx = await txCount(tab);

  const from = await grip(tab, sel('b', b.start, 2));
  const start = await lanePoint(tab, 2, b.start);
  const to = await lanePoint(tab, 1, b.start);
  await drag(tab, from, { x: to.x + (from.x - start.x), y: to.y });
  assert.match(await live(tab), overlap('b', 'Hana Seo', '9:00\\sAM to 10:00\\sAM'), 'a pointer drag onto a booked person');
  assert.match(await keyMove(tab, sel('b', b.start, 2), ['ArrowUp']), overlap('b', 'Hana Seo', '9:00\\sAM to 10:00\\sAM'), 'a keyboard move onto a booked person');
  const end = await tab.evaluate((s) => {
    const r = document.querySelector(`${s} > .fs-sched-rs[data-edge=end]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, sel('a', a.start, 1));
  await drag(tab, end, { x: (await lanePoint(tab, 1, at(0, 13.5))).x, y: end.y });
  assert.match(await live(tab), overlap('a', 'Hana Seo', '1:00\\sPM to 1:30\\sPM'), 'a resize over another event');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual([await record(tab, 'a'), await record(tab, 'b')], [a, b], 'records as they were');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length), 0, 'no preview left behind');

  assert.match(await keyMove(tab, sel('a', a.start, 1), ['ArrowRight']), /^Moved Ev a to /, 'a move over its own old time is not an overlap');
  assert.equal(await txCount(tab), ++tx);
  assert.match(await keyMove(tab, sel('b', b.start, 2), ['ArrowDown']), /^Moved Ev b to Mirela Dobos, /, 'Mirela Dobos takes a second event at once');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual((await record(tab, 'b')).assignees, [{ resource: 'p2' }]);
  // e is unassigned, so a time move books no one; a move onto Mirela Dobos would be its third event at 9:30.
  assert.match(await keyMove(tab, sel('e', e.start, 0), ['ArrowDown', 'ArrowDown', 'ArrowDown']), overlap('e', 'Mirela Dobos', '9:30\\sAM to 10:00\\sAM'), 'a third event at once on capacity 2');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await axe(tab), []);
  await close(tab);

  const units = await open('?view=units&events=0&resources=4&overlap=1');
  await seed(units, [a, b]);
  tx = await txCount(units);
  assert.match(await keyMove(units, `.fs-sched-col[data-day="2"] [data-key="b@${b.start}"]`, ['ArrowLeft']), overlap('b', 'Hana Seo', '9:00\\sAM to 10:00\\sAM'), 'units view: a keyboard move to a booked column');
  assert.equal(await txCount(units), tx, 'nothing written');
  await close(units);
});

test('with refuseOverlap, a move onto a person booked only outside that person\'s working hours is written: overlap counts in the resource calendar', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4&overlap=1');
  // Hana Seo works 9:00 to 17:00, so a at 7:00 does not book them at once with b at 7:00.
  const a = ev('a', at(0, 7), at(0, 8), ['p0']);
  const b = ev('b', at(0, 7), at(0, 8), ['p1']);
  await seed(tab, [a, b]);
  const tx = await txCount(tab);
  assert.match(await keyMove(tab, sel('b', b.start, 2), ['ArrowUp']), /^Moved Ev b to Hana Seo, /);
  assert.equal(await txCount(tab), tx + 1);
  await close(tab);
});

test('Scheduler refuses an overlapping assignment and keeps the edit: refuseOverlap on the store refuses a keyboard move and an editor save with messages.overlap', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4&refuse=store');
  const a = ev('a', at(0, 9), at(0, 10), ['p0']);
  const b = ev('b', at(0, 9), at(0, 10), ['p1']);
  const c = ev('c', at(0, 13), at(0, 14), ['p0']);
  const d = ev('d', at(0, 7), at(0, 8), ['p0']);
  await seed(tab, [a, b, c, d]);
  let tx = await txCount(tab);
  assert.match(await keyMove(tab, sel('b', b.start, 2), ['ArrowUp']), overlap('b', 'Hana Seo', '9:00\\sAM to 10:00\\sAM'), 'a keyboard move onto a booked person');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await record(tab, 'b'), b);
  assert.ok(await tab.$(sel('b', b.start, 2)), 'b stays in its row');

  // All day, a books Hana Seo from midnight to midnight; d at 7:00 is outside their 9:00 to 17:00, c at 13:00 is not.
  await tab.focus(sel('a', a.start, 1));
  await tab.keyboard.press('F2');
  await tab.check('.fs-sched-editor [name=allDay]');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  const editor = await tab.evaluate(() => {
    const e = document.querySelector('.fs-sched-editor[open]');
    return e && { allDay: e.querySelector('[name=allDay]').checked, alert: e.querySelector('[role=alert]').textContent };
  });
  assert.equal(editor?.allDay, true, 'the editor stays open with the input');
  assert.match(editor.alert, overlap('a', 'Hana Seo', '1:00\\sPM to 2:00\\sPM'));
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await record(tab, 'a'), a);
  await tab.keyboard.press('Escape');

  assert.match(await keyMove(tab, sel('b', b.start, 2), ['ArrowDown']), /^Moved Ev b to Mirela Dobos, /, 'Mirela Dobos takes a second event at once');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('a resource with no calendar of its own takes the scheduler calendar for its free slots and the overlap refusal', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4&slots=1&overlap=1&calendar=1');
  // Mirela Dobos (p2, two units) has no calendar; the scheduler's works 9:00 to 17:00 with a break at 12:30.
  const records = [ev('d', at(0, 9), at(0, 12), ['p2']), ev('a', at(0, 7), at(0, 8), ['p2']), ev('b', at(0, 7), at(0, 8), ['p2']), ev('c', at(0, 7), at(0, 8), ['p1'])];
  await seed(tab, records);
  const items = records.filter((r) => r.assignees[0].resource === 'p2').flatMap((r) => loadItems({ start: r.start / MIN, end: r.end / MIN }, r.assignees[0], ALWAYS));
  const range = viewRange('resource-day', ANCHOR);
  const free = (await laneFree(tab))['Mirela Dobos'];
  same(free, freeRuns(items, LUNCH, 2, 1, { start: range.from / MIN, end: range.to / MIN }), free[0]?.px ?? 1, 'free time inside the scheduler calendar');
  // At 7:00, before the scheduler calendar's day, a and b do not count against c.
  const tx = await txCount(tab);
  assert.match(await keyMove(tab, sel('c', at(0, 7), 2), ['ArrowDown']), /^Moved Ev c to Mirela Dobos, /);
  assert.equal(await txCount(tab), tx + 1);
  await close(tab);
});

test('a draw and a drag over non-working shade and free time reach the lane under them', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4&slots=1');
  const a = ev('a', at(0, 11), at(0, 12), ['p2']);
  await seed(tab, [a]);
  let tx = await txCount(tab);
  const hit = async (row, t) => {
    const p = await lanePoint(tab, row, t);
    return tab.evaluate(([x, y]) => document.elementFromPoint(x, y).className, [p.x, p.y]);
  };
  assert.equal(await tab.locator('.fs-sched-lane[data-row="1"] .fs-sched-shade').count() > 0, true, 'Hana Seo has shade');
  assert.equal(await hit(1, at(0, 7.5)), 'fs-sched-lane', 'shade takes no pointer');
  assert.equal(await hit(3, at(0, 7.5)), 'fs-sched-lane', 'free time takes no pointer');

  // Draws 7:00 to 8:00 on Hana Seo, before office hours.
  await drag(tab, await lanePoint(tab, 1, at(0, 7)), await lanePoint(tab, 1, at(0, 8)));
  assert.equal(await txCount(tab), ++tx, 'the draw over shade creates');
  const made = await tab.evaluate(() => [...window.store.ids()].map((id) => window.store.get(id)).find((r) => r.id !== 'a'));
  assert.deepEqual([made.start, made.end, made.assignees], [at(0, 7), at(0, 8), [{ resource: 'p0' }]]);

  // Drags a from Mirela Dobos's free time onto Hana Seo's shade at 18:00.
  const from = await grip(tab, sel('a', a.start, 3));
  const start = await lanePoint(tab, 3, a.start);
  const to = await lanePoint(tab, 1, at(0, 18));
  await drag(tab, from, { x: to.x + (from.x - start.x), y: to.y });
  assert.equal(await txCount(tab), ++tx, 'the drag over free time and shade moves');
  assert.deepEqual(await record(tab, 'a'), { ...a, start: at(0, 18), end: at(0, 19), assignees: [{ resource: 'p0' }] });
  await close(tab);
});

test('the vanilla, React, Vue, Angular, and Svelte pages draw the same free time and refuse the same overlapping move', { skip }, async () => {
  const runs = {};
  for (const fw of ['vanilla', 'react', 'vue', 'angular', 'svelte']) {
    const tab = await open('?view=resource-day&events=0&resources=4&slots=1&overlap=1', fw === 'vanilla' ? 'scheduler.html' : `scheduler-${fw}.html`);
    await seed(tab, [ev('a', at(0, 9), at(0, 10), ['p0']), ev('b', at(0, 9), at(0, 10), ['p1'])]);
    const tx = await txCount(tab);
    const free = Object.fromEntries(Object.entries(await laneFree(tab)).map(([k, v]) => [k, v.map((r) => [Math.round(r.start), Math.round(r.end)])]));
    runs[fw] = { free, said: await keyMove(tab, sel('b', at(0, 9), 2), ['ArrowUp']), wrote: (await txCount(tab)) - tx };
    await close(tab);
  }
  assert.ok(runs.vanilla.free['Hana Seo'].length > 0);
  assert.match(runs.vanilla.said, overlap('b', 'Hana Seo', '9:00\\sAM to 10:00\\sAM'));
  assert.equal(runs.vanilla.wrote, 0);
  for (const fw of ['react', 'vue', 'angular', 'svelte']) assert.deepEqual(runs[fw], runs.vanilla, fw);
});
