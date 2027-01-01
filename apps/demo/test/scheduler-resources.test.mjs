// Scheduler resource timeline (scheduler.html?view=resource-day|resource-week&resources=N): people as rows after an
// "Unassigned" row, time across. Expected boxes come from the pure layout (resourceRows) and the timeline's
// nonWorkingRuns over the page's calendars. Interactions run with real pointer and keyboard input on `?events=0`
// plus fixtures added through the page's store; people p0 and p3 work office hours, p1 early shifts, p2 has no
// calendar. Rows: 0 Unassigned, 1 p0, 2 p1, 3 p2, 4 p3. The units view (`?view=units`) has the same resources as columns
// of one day's time grid. The editor's resource field makes the same move with no drag, judged by the same rules.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { createStore } from '../../../packages/data/src/index.ts';
import { eventOccurrences, resourceRows, viewRange } from '../../../packages/scheduler/src/index.ts';
import { nonWorkingRuns, timeScale } from '../../../packages/timeline/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { ANCHOR, CALENDARS, fields } from '../src/scheduler-scenario.ts';

const app = new URL('..', import.meta.url).pathname;
const skip = browserSkip();
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;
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

async function open(search = '?view=resource-day&events=0&resources=4', page = 'scheduler.html') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(`${base}/${page}${search}`);
  await tab.waitForFunction(() => document.querySelector('.fs-sched-lane, .fs-sched-col'));
  return tab;
}

const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

const seed = (tab, records) =>
  tab.evaluate((rs) => {
    window.store.transact((d) => rs.forEach((r) => d.add(r)));
    return window.txLog.length;
  }, records);
const record = (tab, id) => tab.evaluate((id) => window.store.get(id) ?? null, id);
const txCount = (tab) => tab.evaluate(() => window.txLog.length);
/** The live text without the zero-width space a repeat carries (`announce`; see `live-region.test.mjs`). */
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent.replaceAll('\u200B', ''));
const focused = (tab) => tab.evaluate(() => ({ key: document.activeElement?.dataset.key ?? null, row: document.activeElement?.dataset.row ?? null, nav: document.activeElement?.dataset.nav ?? null }));
const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1, `${msg}: ${a} vs ${b}`);
const ev = (id, start, end, who) => ({ id, title: `Ev ${id}`, start, end, ...(who && { assignees: who.map((resource) => ({ resource })) }) });
const sel = (id, start, row) => `.fs-sched-lane[data-row="${row}"] [data-key="${id}@${start}"]`;

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

/** Viewport point at wall time `t` in row `row`, in lane `lane`. */
const lanePoint = (tab, row, t, lane = 0) =>
  tab.evaluate(([row, t, lane]) => {
    const cell = document.querySelector(`.fs-sched-lane[data-row="${row}"]`);
    const r = cell.getBoundingClientRect();
    const { from, to } = window.scheduler.getRange();
    return { x: r.left + ((t - from) / (to - from)) * r.width, y: r.top + 2 + lane * 22 + 10 };
  }, [row, t, lane]);

/** A point inside the drawn event `selector`, off its resize handles. */
const grip = (tab, selector) =>
  tab.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 12), y: r.top + r.height / 2 };
  }, selector);

const handle = (tab, selector, edge) =>
  tab.evaluate(([s, edge]) => {
    const r = document.querySelector(`${s} > .fs-sched-rs[data-edge=${edge}]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, [selector, edge]);

/** px from wall time `a` to `b` on the time axis. */
const dx = async (tab, a, b) => (await lanePoint(tab, 0, b)).x - (await lanePoint(tab, 0, a)).x;
const by = (p, x) => ({ x: p.x + x, y: p.y });

async function drag(tab, from, to) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x + 6, from.y, { steps: 2 });
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  await tab.mouse.up();
}

/** Drawn events, "+K" buttons and shading of the mounted rows, against each row's lane cell. */
const drawn = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-sched-lrow:not([hidden]) > .fs-sched-lane')].map((cell) => {
      const r = cell.getBoundingClientRect();
      const box = (e) => {
        const b = e.getBoundingClientRect();
        return { left: b.left - r.left, top: b.top - r.top, width: b.width };
      };
      return {
        row: Number(cell.dataset.row),
        width: r.width,
        name: cell.previousElementSibling.textContent,
        events: [...cell.querySelectorAll('.fs-sched-ev')].map((e) => ({ key: e.dataset.key, label: e.querySelector('.fs-sched-sr').textContent, ...box(e) })),
        more: [...cell.querySelectorAll('.fs-sched-overflow')].map((e) => ({ text: e.textContent, ...box(e) })),
        shade: [...cell.querySelectorAll('.fs-sched-shade')].map(box),
      };
    }),
  );

/** The page's rows and assignments, mirrored: row 0 is Unassigned, row i + 1 is person p<i>. */
function expectedRows(records, view, width, people) {
  const range = viewRange(view, ANCHOR);
  const src = { records: createStore({ getId: (r) => r.id, records }), fields };
  const rowOf = (o) => {
    const rows = (src.records.get(o.id).assignees ?? []).map((a) => Number(a.resource.slice(1)) + 1).filter((r) => r <= people);
    return rows.length ? [...new Set(rows)] : [0];
  };
  return resourceRows(eventOccurrences(src, range), { rows: people + 1, rowsOf: rowOf, x: (t) => ((t - range.from) / (range.to - range.from)) * width, width, minWidth: 12, maxLanes: 3 });
}

test('each event shows in the row of every resource it is assigned to, unassigned ones in the Unassigned row, overlaps in lanes, as resourceRows places them; axe 0', { skip }, async () => {
  const tab = await open();
  const records = [ev('a', at(0, 9), at(0, 10), ['p0']), ev('b', at(0, 9.5), at(0, 11), ['p0']), ev('c', at(0, 13), at(0, 14), ['p0', 'p2']), ev('d', at(0, 8), at(0, 9)), ev('e', at(0, 9.75), at(0, 10.5), ['p0']), ev('f', at(0, 9.8), at(0, 10.2), ['p0'])];
  await seed(tab, records);
  const rows = await drawn(tab);
  assert.deepEqual(rows.map((r) => r.name), ['Unassigned', 'Hana Seo', 'Ola Berg', 'Mirela Dobos', 'Tomas Lindqvist']);
  const layout = expectedRows(records, 'resource-day', rows[0].width, 4);
  for (const row of rows) {
    const want = layout[row.row];
    assert.deepEqual(row.events.map((e) => e.key), want.items.map((i) => `${i.occurrence.id}@${i.occurrence.start}`), `row ${row.row} events`);
    want.items.forEach((item, i) => {
      near(row.events[i].left, item.x, `row ${row.row} ${row.events[i].key} left`);
      near(row.events[i].width, item.width, `row ${row.row} ${row.events[i].key} width`);
      near(row.events[i].top, 2 + item.lane * 22, `row ${row.row} ${row.events[i].key} lane`);
      assert.ok(row.events[i].label.endsWith(`, ${row.name}`), `label names the row: ${row.events[i].label}`);
    });
    assert.deepEqual(row.more.map((m) => m.text), want.more.map((m) => `+${m.items.length}`), `row ${row.row} "+K"`);
  }
  assert.deepEqual(rows[1].events.slice(0, 3).map((e) => e.top), [2, 24, 46], 'four overlapping events: three lanes and a "+K"');
  assert.deepEqual(rows[1].more.map((m) => m.text), ['+1']);
  assert.deepEqual(rows[3].events.map((e) => e.key), [`c@${at(0, 13)}`], 'a second assignment draws the event in that row too');
  assert.deepEqual(rows[0].events.map((e) => e.key), [`d@${at(0, 8)}`], 'unassigned');
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('rows of resources with a calendar shade the cells nonWorkingRuns gives, by hours and by days; rows without one shade nothing', { skip }, async () => {
  for (const [view, unit] of [['resource-day', 'hour'], ['resource-week', 'day']]) {
    const tab = await open(`?view=${view}&events=0&resources=4`);
    const rows = await drawn(tab);
    const range = viewRange(view, ANCHOR);
    const width = rows[0].width;
    const scale = timeScale({ start: range.from / MIN, end: range.to / MIN, zoom: { name: view, rows: [{ unit }], pxPerDay: width / ((range.to - range.from) / DAY) } });
    for (const [row, cal] of [[1, 'office'], [2, 'early'], [4, 'office']]) {
      const runs = nonWorkingRuns(scale, CALENDARS.get(cal), 0, width, { unit });
      assert.ok(runs.length > 0, `${view} ${cal} has non-working cells`);
      assert.equal(rows[row].shade.length, runs.length, `${view} row ${row} shade count`);
      runs.forEach((c, i) => {
        near(rows[row].shade[i].left, c.x, `${view} row ${row} shade ${i} left`);
        near(rows[row].shade[i].width, c.width, `${view} row ${row} shade ${i} width`);
      });
    }
    assert.deepEqual([rows[0].shade.length, rows[3].shade.length], [0, 0], `${view}: Unassigned and p2 unshaded`);
    if (view === 'resource-week') near(rows[1].shade[0].left, (5 / 7) * width, 'office hours: Saturday and Sunday shaded');
    await close(tab);
  }
});

test('pointer: dragging to another row and a later time writes the times and the assignment in one transaction; undo restores both; a move onto an assigned resource writes nothing', { skip }, async () => {
  const tab = await open();
  const a = ev('a', at(0, 9), at(0, 10), ['p0']);
  const c = ev('c', at(0, 13), at(0, 14), ['p0', 'p2']);
  const d = ev('d', at(0, 15), at(0, 16));
  let tx = await seed(tab, [a, c, d]);

  const from = await grip(tab, sel('a', a.start, 1));
  const start = await lanePoint(tab, 1, a.start);
  const to = await lanePoint(tab, 2, at(0, 11));
  await drag(tab, from, { x: to.x + (from.x - start.x), y: to.y });
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'a'), { ...a, start: at(0, 11), end: at(0, 12), assignees: [{ resource: 'p1' }] });
  assert.deepEqual(await focused(tab), { key: `a@${at(0, 11)}`, row: '2', nav: `a@${at(0, 11)}/r2` }, 'focus follows the event to its row');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'a'), a);
  tx++;

  // From the p2 row: p2 is replaced by p3, p0 stays.
  const fromC = await grip(tab, sel('c', c.start, 3));
  await drag(tab, fromC, { x: fromC.x, y: (await lanePoint(tab, 4, c.start)).y });
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'c'), { ...c, assignees: [{ resource: 'p0' }, { resource: 'p3' }] });
  const both = await tab.evaluate((k) => [...document.querySelectorAll(`[data-key="${k}"]`)].map((e) => e.dataset.row), `c@${c.start}`);
  assert.deepEqual(both, ['1', '4']);

  // Onto p3, which c already has: refused.
  await drag(tab, await grip(tab, sel('c', c.start, 1)), { x: fromC.x, y: (await lanePoint(tab, 4, c.start)).y });
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.match(await live(tab), /^Not moved: Ev c/);

  // From Unassigned to p0, and back.
  const fromD = await grip(tab, sel('d', d.start, 0));
  await drag(tab, fromD, { x: fromD.x, y: (await lanePoint(tab, 1, d.start)).y });
  assert.deepEqual(await record(tab, 'd'), { ...d, assignees: [{ resource: 'p0' }] });
  await drag(tab, await grip(tab, sel('d', d.start, 1)), { x: fromD.x, y: (await lanePoint(tab, 0, d.start)).y });
  assert.deepEqual(await record(tab, 'd'), { ...d, assignees: [] });
  assert.equal(await txCount(tab), tx + 2);
  await close(tab);
});

test("the editor's resource field moves the event to another row with no drag, by keyboard and by presses", { skip }, async () => {
  const tab = await open();
  const a = ev('a', at(0, 9), at(0, 10), ['p0']);
  let tx = await seed(tab, [a]);
  // Keyboard only: F2 opens the editor, typing the name picks the row, Tab reaches Save, Enter saves.
  await tab.focus(sel('a', a.start, 1));
  await tab.keyboard.press('F2');
  const rows = await tab.$$eval('.fs-sched-editor select[name=resource] option', (os) => os.map((o) => o.textContent));
  assert.equal(rows.length, 5, `Unassigned and the four people: ${rows}`);
  assert.equal(await tab.$eval('.fs-sched-editor select[name=resource]', (e) => e.selectedOptions[0].textContent), rows[1], 'the row it is in now');
  await tab.focus('.fs-sched-editor select[name=resource]');
  // The letters pick the option they start: an arrow key opens the list instead on macOS.
  await tab.keyboard.type(rows[2]);
  assert.equal(await tab.$eval('.fs-sched-editor select[name=resource]', (e) => e.selectedOptions[0].textContent), rows[2]);
  for (let i = 0; i < 12 && (await tab.evaluate(() => document.activeElement?.textContent !== 'Save')); i++) await tab.keyboard.press('Tab');
  assert.equal(await tab.evaluate(() => document.activeElement?.textContent), 'Save', 'Save is reachable by Tab from the field');
  await tab.keyboard.press('Enter');
  await tab.waitForFunction(() => !document.querySelector('.fs-sched-editor[open]'));
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'a'), { ...a, assignees: [{ resource: 'p1' }] }, 'only the assignment, the times stay');
  assert.ok(await tab.$(sel('a', a.start, 2)), 'drawn in the new row');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'a'), a, 'one undo');

  // Presses and typing only: a double click opens the same editor, no drag anywhere.
  tx = await txCount(tab);
  await tab.dblclick(sel('a', a.start, 1));
  await tab.selectOption('.fs-sched-editor select[name=resource]', { label: rows[3] });
  await tab.click('.fs-sched-editor button:text-is("Save")');
  await tab.waitForFunction(() => !document.querySelector('.fs-sched-editor[open]'));
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  assert.deepEqual(await record(tab, 'a'), { ...a, assignees: [{ resource: 'p2' }] });
  assert.ok(await tab.$(sel('a', a.start, 3)), 'drawn in the new row');

  // To Unassigned and back, through the same field.
  await tab.dblclick(sel('a', a.start, 3));
  await tab.selectOption('.fs-sched-editor select[name=resource]', { label: rows[0] });
  await tab.click('.fs-sched-editor button:text-is("Save")');
  await tab.waitForFunction(() => !document.querySelector('.fs-sched-editor[open]'));
  assert.deepEqual(await record(tab, 'a'), { ...a, assignees: [] });
  assert.ok(await tab.$(sel('a', a.start, 0)), 'drawn in the Unassigned row');
  await close(tab);
});

test("the editor asks canDrop again on each save, so a place refused once can be allowed later", { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4&block=1');
  const a = ev('a', at(0, 9), at(0, 10), ['p0']);
  await seed(tab, [a]);
  await tab.dblclick(sel('a', a.start, 1));
  await tab.selectOption('.fs-sched-editor select[name=resource]', { index: 2 });
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.match(await tab.$eval('.fs-sched-editor [role=alert]', (e) => e.textContent), /cannot go here/);
  await tab.evaluate(() => window.allowAll());
  await tab.click('.fs-sched-editor button:text-is("Save")');
  await tab.waitForFunction(() => !document.querySelector('.fs-sched-editor[open]'));
  assert.deepEqual(await record(tab, 'a'), { ...a, assignees: [{ resource: 'p1' }] });
  await close(tab);
});

test("the editor's resource field is judged as a drop is: a row the event already has, and an overlap, keep it open and say why", { skip }, async () => {
  // `?overlap=1` refuses a move that books a person past their capacity at once.
  const tab = await open('?view=resource-day&events=0&resources=4&overlap=1');
  const c = ev('c', at(0, 13), at(0, 14), ['p0', 'p2']);
  const d = ev('d', at(0, 13), at(0, 14), ['p1']);
  const tx = await seed(tab, [c, d]);
  const alert = () => tab.$eval('.fs-sched-editor [role=alert]', (e) => e.textContent);
  // The field holds the first row the event is assigned to, p0, whichever row it was opened from.

  // p0 to p2, which c already has: the lane field refuses the move.
  await tab.dblclick(sel('c', c.start, 3));
  await tab.selectOption('.fs-sched-editor select[name=resource]', { index: 3 });
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.match(await alert(), /^Not moved: Ev c/);
  assert.ok(await tab.$('.fs-sched-editor[open]'), 'the editor stays open');
  await tab.keyboard.press('Escape');

  // p0 to p1, where d already books the hour: refuseOverlap refuses it.
  await tab.dblclick(sel('c', c.start, 3));
  await tab.selectOption('.fs-sched-editor select[name=resource]', { index: 2 });
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.match(await alert(), /would overlap/);
  await tab.keyboard.press('Escape');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await record(tab, 'c'), c);
  await close(tab);
});

test('blocked: every resource row hatches the blocked span; a drag into it on another row and a resize write nothing and say so; a keyboard step jumps past it', { skip }, async () => {
  // `?blocked=1` blocks 14:00 to 16:00 of every day.
  const tab = await open('?view=resource-day&events=0&resources=4&blocked=1');
  const a = ev('a', at(0, 12), at(0, 13), ['p0']);
  const tx = await seed(tab, [a]);
  const [left, right] = [await lanePoint(tab, 0, at(0, 14)), await lanePoint(tab, 0, at(0, 16))];
  const hatch = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-lrow:not([hidden])>.fs-sched-lane')].map((l) => [...l.querySelectorAll('.fs-sched-blocked')].map((s) => [s.getBoundingClientRect().left, s.getBoundingClientRect().width, s.getAttribute('aria-hidden')])));
  assert.equal(hatch.length, 5, 'Unassigned and four people');
  for (const [i, row] of hatch.entries()) {
    assert.equal(row.length, 1, `row ${i}: one hatch`);
    near(row[0][0], left.x, `row ${i} hatch left`);
    near(row[0][1], right.x - left.x, `row ${i} hatch width`);
    assert.equal(row[0][2], 'true');
  }
  const said = /^Not available: Monday, March 16, 2:00\sPM to 4:00\sPM is blocked$/;

  // To p1 at 14:30: the preview is refused and the drop writes nothing.
  const from = await grip(tab, sel('a', a.start, 1));
  const to = await lanePoint(tab, 2, at(0, 14.5));
  const start = await lanePoint(tab, 1, a.start);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x + 6, from.y, { steps: 2 });
  await tab.mouse.move(to.x + (from.x - start.x), to.y, { steps: 8 });
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-ghost')].map((g) => [g.closest('.fs-sched-lane').dataset.row, g.hasAttribute('data-refused')])), [['2', true]]);
  await tab.mouse.up();
  assert.deepEqual([await record(tab, 'a'), await txCount(tab)], [a, tx], 'move: nothing written');
  assert.match(await live(tab), said);

  const end = await handle(tab, sel('a', a.start, 1), 'end');
  await drag(tab, end, by(end, await dx(tab, at(0, 13), at(0, 14.5))));
  assert.deepEqual([await record(tab, 'a'), await txCount(tab)], [a, tx], 'resize: nothing written');
  assert.match(await live(tab), said);

  // Keyboard: Right steps 15 minutes; the fifth step would enter the span, so it jumps past it.
  await tab.focus(sel('a', a.start, 1));
  await tab.keyboard.press('Enter');
  for (let i = 0; i < 4; i++) await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  assert.match(await live(tab), /^Not available: Monday, March 16, 2:00\sPM to 4:00\sPM is blocked\. .*4:00\sPM to 5:00\sPM$/);
  await tab.keyboard.press('Enter');
  const moved = await record(tab, 'a');
  assert.deepEqual([moved.start, moved.end, await txCount(tab)], [at(0, 16), at(0, 17), tx + 1], 'the drop past the span writes');
  await close(tab);
});

test('pointer: both edges resize by 15 minutes in the day by hours, and by whole days in the week by days, keeping the row', { skip }, async () => {
  const tab = await open();
  const a = ev('a', at(0, 9), at(0, 10), ['p1']);
  let tx = await seed(tab, [a]);
  let from = await handle(tab, sel('a', a.start, 2), 'end');
  await drag(tab, from, by(from, await dx(tab, a.end, at(0, 11.5))));
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'a'), { ...a, end: at(0, 11.5) });
  from = await handle(tab, sel('a', a.start, 2), 'start');
  await drag(tab, from, by(from, await dx(tab, a.start, at(0, 8.25))));
  assert.deepEqual(await record(tab, 'a'), { ...a, start: at(0, 8.25), end: at(0, 11.5) });
  await tab.evaluate(() => window.scheduler.setView('resource-week'));
  const s = at(0, 8.25);
  from = await handle(tab, sel('a', s, 2), 'end');
  await drag(tab, from, by(from, await dx(tab, at(0), at(2))));
  assert.deepEqual(await record(tab, 'a'), { ...a, start: s, end: at(2, 11.5) }, 'end moved by two days, time kept');
  from = await grip(tab, sel('a', s, 2));
  await drag(tab, from, by(from, await dx(tab, at(0), at(1))));
  assert.deepEqual(await record(tab, 'a'), { ...a, start: at(1, 8.25), end: at(3, 11.5) }, 'moved by a day, time kept');
  assert.equal(await txCount(tab), tx + 3);
  await close(tab);
});

test('keyboard: Enter picks up an event; Right moves it 15 minutes, Down to the next resource, Shift+Right its end; Enter drops in one transaction; Escape cancels', { skip }, async () => {
  const tab = await open();
  const a = ev('a', at(0, 9), at(0, 10), ['p0']);
  let tx = await seed(tab, [a]);
  await tab.focus(sel('a', a.start, 1));
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /^Moving Ev a\. .*up and down arrows move to another resource/);
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowDown');
  assert.match(await live(tab), /^Ev a, Ola Berg, Monday, March 16, 9:30 AM to 10:30 AM$/);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-lane[data-row="2"] .fs-sched-ghost').length), 1, 'preview in the target row');
  await tab.keyboard.press('Shift+ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'a'), { ...a, start: at(0, 9.5), end: at(0, 10.75), assignees: [{ resource: 'p1' }] });
  assert.deepEqual(await focused(tab), { key: `a@${at(0, 9.5)}`, row: '2', nav: `a@${at(0, 9.5)}/r2` });

  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('Escape');
  assert.equal(await live(tab), 'Move cancelled');
  assert.equal(await txCount(tab), tx);
  await close(tab);
});

test('keyboard: one Tab stop; arrows walk a row and reach the nearest event of the next row; Escape goes to the slot, which steps by 15 minutes and rows; Enter there creates an event assigned to the row', { skip }, async () => {
  const tab = await open();
  const records = [ev('a', at(0, 9), at(0, 10), ['p0']), ev('b', at(0, 12), at(0, 13), ['p0']), ev('c', at(0, 11.5), at(0, 12.5), ['p2'])];
  let tx = await seed(tab, records);
  await tab.focus('.fs-sched-bar [data-view="resource-week"]');
  await tab.keyboard.press('Tab');
  assert.equal((await focused(tab)).nav, 'slot', 'the slot is the Tab stop');
  assert.match(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), /^Time slot, Unassigned, Monday, March 16, 7:00 AM to 7:15 AM$/);
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('e');
  assert.equal((await focused(tab)).nav, `a@${at(0, 9)}/r1`, 'E goes to the next event of the row');
  await tab.keyboard.press('ArrowRight');
  assert.equal((await focused(tab)).nav, `b@${at(0, 12)}/r1`);
  await tab.keyboard.press('ArrowDown');
  assert.equal((await focused(tab)).nav, `c@${at(0, 11.5)}/r3`, 'Down skips the empty row to the nearest event');
  await tab.keyboard.press('Escape');
  assert.match(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), /^Time slot, Mirela Dobos, Monday, March 16, 11:30 AM to 11:45 AM$/);
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Shift+ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx);
  const made = await tab.evaluate(() => window.store.ids().filter((id) => id.startsWith('new')).map((id) => window.store.get(id)));
  assert.deepEqual(made, [{ id: 'new0', title: 'New event', start: at(0, 11.75), end: at(0, 12.25), assignees: [{ resource: 'p1' }] }]);
  assert.equal((await focused(tab)).nav, `new0@${at(0, 11.75)}/r2`);
  await close(tab);
});

test('a repeating event moves to another resource by key and by drag, and asks which events first', { skip }, async () => {
  const tab = await open();
  const s = { ...ev('s', at(0, 9), at(0, 10), ['p0']), rrule: 'FREQ=DAILY;COUNT=3' };
  const tx = await seed(tab, [s]);
  await tab.focus(sel('s', s.start, 1));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-lane[data-row="2"] .fs-sched-ghost').length), 1, 'preview in the next row');
  await tab.keyboard.press('Escape');
  const from = await grip(tab, sel('s', s.start, 1));
  await drag(tab, from, { x: from.x, y: (await lanePoint(tab, 3, s.start)).y });
  assert.equal(await tab.getByRole('dialog').count(), 1, 'the scope question');
  assert.equal(await txCount(tab), tx, 'no write before the answer');
  await close(tab);
});

test('event content and the editor work in the resource timeline; recycled rows release their content', { skip }, async () => {
  const tab = await open('?view=resource-week&events=3000&resources=300&content=app');
  const spans = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-lane .fs-sched-ev span[data-parent]')].length);
  assert.ok(spans > 50, `${spans} content views`);
  const before = await tab.evaluate(() => ({ ...window.contentLog }));
  await tab.evaluate(() => {
    const g = document.querySelector('[role=grid]');
    g.scrollTop = 20_000;
    g.dispatchEvent(new Event('scroll'));
  });
  const after = await tab.evaluate(() => ({ ...window.contentLog }));
  assert.ok(after.unmounted > before.unmounted && after.mounted > before.mounted, `recycled: ${JSON.stringify([before, after])}`);
  assert.equal(after.mounted - after.unmounted, await tab.evaluate(() => document.querySelectorAll('.fs-sched-lrow:not([hidden]) span[data-parent]').length + document.querySelectorAll('.fs-sched-lrow[hidden] span[data-parent]').length), 'live views are the drawn ones');
  const target = await tab.evaluate(() => {
    const b = [...document.querySelectorAll('.fs-sched-lrow:not([hidden]) .fs-sched-ev')].find((e) => e.getBoundingClientRect().top > 100 && !('recurring' in e.dataset));
    return b.dataset.key;
  });
  const id = target.split('@')[0];
  await tab.focus(`.fs-sched-ev[data-key="${target}"]`);
  await tab.keyboard.press('F2');
  await tab.fill('.fs-sched-editor input[name=title]', 'Renamed');
  const tx = await txCount(tab);
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.equal(await txCount(tab), tx + 1);
  assert.equal((await record(tab, id)).title, 'Renamed');
  assert.equal(await tab.evaluate((k) => document.activeElement?.dataset.key, target), target, 'focus back on the event');
  await close(tab);
});

test('a change to the resource store alone redraws the rows: an added resource gets its row and events, a renamed one its header', { skip }, async () => {
  const tab = await open();
  await seed(tab, [ev('a', at(0, 9), at(0, 10), ['p4'])]);
  assert.deepEqual((await drawn(tab)).map((r) => [r.name, r.events.length]), [['Unassigned', 1], ['Hana Seo', 0], ['Ola Berg', 0], ['Mirela Dobos', 0], ['Tomas Lindqvist', 0]], 'an unknown resource is Unassigned');
  await tab.evaluate(() => window.resources.transact((d) => d.add({ id: 'p4', name: 'Ines Varga' })));
  assert.deepEqual((await drawn(tab)).map((r) => [r.name, r.events.length]), [['Unassigned', 0], ['Hana Seo', 0], ['Ola Berg', 0], ['Mirela Dobos', 0], ['Tomas Lindqvist', 0], ['Ines Varga', 1]], 'added');
  assert.equal(await tab.evaluate(() => document.querySelector('[role=grid]').getAttribute('aria-rowcount')), '7');
  await tab.evaluate(() => window.resources.transact((d) => d.update('p0', { name: 'Renamed' })));
  assert.deepEqual((await drawn(tab)).map((r) => r.name), ['Unassigned', 'Renamed', 'Ola Berg', 'Mirela Dobos', 'Tomas Lindqvist', 'Ines Varga'], 'renamed');
  await close(tab);
});

test('a resource store change that moves the rows under a pointer drag cancels it and writes nothing', { skip }, async () => {
  const tab = await open();
  const a = ev('a', at(0, 9), at(0, 10), ['p1']);
  const tx = await seed(tab, [a]);
  const from = await grip(tab, sel('a', a.start, 2));
  const to = await lanePoint(tab, 3, at(0, 11));
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x + 6, from.y, { steps: 2 });
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  const ghosts = () => tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length);
  assert.equal(await ghosts(), 1);
  await tab.evaluate(() => window.resources.transact((d) => d.remove('p0')));
  assert.equal(await live(tab), 'Move cancelled', 'row 3 is another resource now');
  assert.equal(await ghosts(), 0);
  await tab.mouse.up();
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await record(tab, 'a'), a);
  await close(tab);
});

test('500 resources: rows are virtualized, the grid counts every row, and the last person is reached by scrolling', { skip }, async () => {
  const tab = await open('?view=resource-day&events=5000&resources=500');
  const info = await tab.evaluate(() => ({ rows: document.querySelectorAll('.fs-sched-lrow:not([hidden])').length, count: document.querySelector('[role=grid]').getAttribute('aria-rowcount') }));
  assert.equal(info.count, '502');
  assert.ok(info.rows < 40, `${info.rows} rows mounted`);
  await tab.evaluate(() => {
    const g = document.querySelector('[role=grid]');
    g.scrollTop = g.scrollHeight;
    g.dispatchEvent(new Event('scroll'));
  });
  const last = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-lrow:not([hidden])')].map((r) => r.getAttribute('aria-rowindex')).sort((a, b) => b - a)[0]);
  assert.equal(last, '502');
  await close(tab);
});

test('an all-day event moves by whole days in the day by hours: a drag across hours and rows changes only its resource', { skip }, async () => {
  const tab = await open();
  const a = { ...ev('a', at(0), at(1), ['p0']), allDay: true };
  const tx = await seed(tab, [a]);
  const from = await grip(tab, sel('a', a.start, 1));
  await drag(tab, from, { x: from.x + (await dx(tab, at(0, 2), at(0, 5))), y: (await lanePoint(tab, 2, at(0, 3))).y });
  assert.equal(await txCount(tab), tx + 1);
  assert.deepEqual(await record(tab, 'a'), { ...a, assignees: [{ resource: 'p1' }] });
  await close(tab);
});

test('a keyboard move to the last of 100 rows survives its first row scrolling out; the grid keeps a Tab stop', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=100');
  const a = ev('a', at(0, 9), at(0, 10), ['p80']);
  const tx = await seed(tab, [a]);
  await tab.evaluate(() => {
    const g = document.querySelector('[role=grid]');
    g.scrollTop = 81 * 27 - 200;
    g.dispatchEvent(new Event('scroll'));
  });
  await tab.focus(sel('a', a.start, 81));
  await tab.keyboard.press('Enter');
  for (let i = 81; i < 100; i++) await tab.keyboard.press('ArrowDown');
  assert.match(await live(tab), /^Ev a, Tomas Lindqvist 9, /);
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), tx + 1, 'dropped');
  assert.deepEqual(await record(tab, 'a'), { ...a, assignees: [{ resource: 'p99' }] });
  await tab.evaluate(() => {
    const g = document.querySelector('[role=grid]');
    g.scrollTop = 0;
    g.dispatchEvent(new Event('scroll'));
  });
  assert.equal(await tab.evaluate(() => document.querySelector('[role=grid]').tabIndex), 0, 'the grid is the Tab stop while the focused row is not drawn');
  await close(tab);
});

const UNITS = '?view=units&events=0&resources=4';
/** A units view event in column `col`: the copy for one of its resources. */
const usel = (id, start, col) => `.fs-sched-tg .fs-sched-ev[data-row="${col}"][data-key="${id}@${start}"]`;
/** Each units view column's header and the accessible names of the events drawn in it. */
const columns = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-sched-tg .fs-sched-dayhead')].map((h, c) => [h.textContent, [...document.querySelectorAll(`.fs-sched-tg .fs-sched-ev[data-row="${c}"]`)].map((e) => e.querySelector('.fs-sched-sr').textContent)]),
  );
/** Viewport x of the middle of units view column `col`. */
const columnX = (tab, col) =>
  tab.evaluate((c) => {
    const r = document.querySelector(`.fs-sched-col[data-day="${c}"]`).getBoundingClientRect();
    return r.left + r.width / 2;
  }, col);
/** The keys whose values differ between two records. */
const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));

/**
 * The units view scenario every page runs: an event with two assignments shows in both columns, an unassigned one in
 * Unassigned, an all-day one in its column's all-day cell; a drag to another column at the same time writes one
 * transaction that changes only the assignment.
 */
async function unitsScenario(tab, page) {
  const c = ev('c', at(0, 13), at(0, 14), ['p0', 'p2']);
  const u = ev('u', at(0, 9), at(0, 10));
  const d = { ...ev('d', at(0), at(1), ['p1']), allDay: true };
  let tx = await seed(tab, [c, u, d]);
  await tab.waitForFunction(() => document.querySelectorAll('.fs-sched-tg .fs-sched-ev').length === 4);
  assert.deepEqual(await columns(tab), [
    ['Unassigned', ['Ev u, Monday, March 16, 9:00 AM to 10:00 AM, Unassigned']],
    ['Hana Seo', ['Ev c, Monday, March 16, 1:00 PM to 2:00 PM, Hana Seo']],
    ['Ola Berg', ['Ev d, Monday, March 16, all day, Ola Berg']],
    ['Mirela Dobos', ['Ev c, Monday, March 16, 1:00 PM to 2:00 PM, Mirela Dobos']],
    ['Tomas Lindqvist', []],
  ], page);

  const from = await grip(tab, usel('c', c.start, 3));
  await drag(tab, from, { x: await columnX(tab, 4), y: from.y });
  assert.equal(await txCount(tab), ++tx, `${page}: one transaction`);
  const moved = await record(tab, 'c');
  assert.deepEqual(changed(c, moved), ['assignees'], `${page}: only the assignment changed`);
  assert.deepEqual(moved.assignees, [{ resource: 'p0' }, { resource: 'p3' }], `${page}: p2 replaced by p3`);
  assert.equal(await tab.evaluate((s) => document.querySelectorAll(s).length, usel('c', c.start, 4)), 1, `${page}: drawn in the p3 column`);

  const fromD = await grip(tab, usel('d', d.start, 2));
  await drag(tab, fromD, { x: await columnX(tab, 0), y: fromD.y });
  assert.equal(await txCount(tab), ++tx, `${page}: all-day move, one transaction`);
  const movedD = await record(tab, 'd');
  assert.deepEqual(changed(d, movedD), ['assignees'], `${page}: an all-day event dragged to Unassigned changes only its assignment`);
  assert.deepEqual(movedD.assignees, []);
}

test('units view: day columns per resource after Unassigned; an event with two assignments shows in both columns; a drag between columns writes only the assignment; axe 0', { skip }, async () => {
  const tab = await open(UNITS);
  const buttons = await tab.$$eval('.fs-sched-bar [data-view]', (bs) => bs.map((b) => [b.dataset.view, b.getAttribute('aria-pressed')]));
  assert.deepEqual(buttons.slice(-3), [['units', 'true'], ['resource-day', 'false'], ['resource-week', 'false']]);
  assert.equal(await tab.textContent('.fs-sched-bar h2'), 'Monday, March 16, 2026');
  await unitsScenario(tab, 'scheduler.html');
  assert.deepEqual(await axe(tab), []);
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual((await record(tab, 'd')).assignees, [{ resource: 'p1' }], 'undo restores the assignment');
  await close(tab);

  const plain = await browser.newPage();
  await plain.goto(`${base}/scheduler.html?view=week&events=0`);
  await plain.waitForSelector('.fs-sched-col');
  assert.equal(await plain.$$eval('.fs-sched-bar [data-view=units]', (bs) => bs.length), 0, 'no Units button without resources');
  await plain.close();
});

/** Each units view column's shading as [from, to] hours of its day, and whether it spans the column's width. */
const unitsShade = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-sched-col')].map((col) => {
      const perHour = col.clientHeight / 24;
      return [...col.querySelectorAll('.fs-sched-shade')].map((s) => ({ hours: [s.offsetTop / perHour, (s.offsetTop + s.offsetHeight) / perHour], full: s.offsetLeft === 0 && s.offsetWidth === col.clientWidth }));
    }),
  );
const nearHours = (a, b, msg) => {
  assert.equal(a.length, b.length, `${msg}: run count`);
  a.forEach((run, i) => run.forEach((h, j) => assert.ok(Math.abs(h - b[i][j]) < 0.05, `${msg}: run ${i} ${JSON.stringify(a)} vs ${JSON.stringify(b)}`)));
};

test('units column shades non-working time from its resource calendar: the runs of its resource-day row, nonWorkingRuns by hours; a resource without a calendar shades nothing', { skip }, async () => {
  const lanes = await open('?view=resource-day&events=0&resources=4');
  const cols = await open(UNITS);
  for (const day of [0, 5]) {
    for (const tab of [lanes, cols]) await tab.evaluate((t) => new Promise((r) => (window.scheduler.setDate(t), requestAnimationFrame(() => requestAnimationFrame(r)))), at(day));
    const rows = [];
    for (const r of await drawn(lanes)) rows[r.row] = r.shade.map((s) => [(s.left / r.width) * 24, ((s.left + s.width) / r.width) * 24]);
    const shade = await unitsShade(cols);
    assert.equal(shade.length, 5, 'Unassigned and four people');
    const scale = timeScale({ start: at(day) / MIN, end: at(day + 1) / MIN, zoom: { name: 'units', rows: [{ unit: 'hour' }], pxPerDay: 24 } });
    for (const [col, cal] of [[0, undefined], [1, 'office'], [2, 'early'], [3, undefined], [4, 'office']]) {
      const want = cal ? nonWorkingRuns(scale, CALENDARS.get(cal), 0, 24, { unit: 'hour' }).map((c) => [c.x, c.x + c.width]) : [];
      const msg = `day ${day} column ${col}`;
      nearHours(shade[col].map((s) => s.hours), want, `${msg} against nonWorkingRuns`);
      nearHours(shade[col].map((s) => s.hours), rows[col], `${msg} against its resource-day row`);
      assert.ok(shade[col].every((s) => s.full), `${msg}: across the column`);
    }
    if (day === 0) nearHours(shade[1].map((s) => s.hours), [[0, 9], [17, 24]], 'office hours on Monday');
    else nearHours(shade[2].map((s) => s.hours), [[0, 24]], 'early shifts on Saturday');
  }
  await close(lanes);
  await close(cols);
});

test('units view keyboard: Left and Right move a picked-up event to the next resource, Down by 15 minutes; Escape goes to the slot, Right to the next column, Enter creates an event assigned to it', { skip }, async () => {
  const tab = await open(UNITS);
  const a = ev('a', at(0, 9), at(0, 10), ['p0']);
  let tx = await seed(tab, [a]);
  await tab.focus(usel('a', a.start, 1));
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /^Moving Ev a\. Up and down arrows move by 15 minutes, with Shift they change the end, left and right arrows move to another resource\./);
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowDown');
  assert.equal(await live(tab), 'Ev a, Mirela Dobos, Monday, March 16, 9:15 AM to 10:15 AM');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-col[data-day="3"] .fs-sched-ghost').length), 1, 'preview in the target column');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length), 1, 'and nowhere else');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'a'), { ...a, start: at(0, 9.25), end: at(0, 10.25), assignees: [{ resource: 'p2' }] });
  assert.deepEqual(await focused(tab), { key: `a@${at(0, 9.25)}`, row: '3', nav: `a@${at(0, 9.25)}/3` }, 'focus follows the event to its column');

  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Time slot, Mirela Dobos, Monday, March 16, 9:15 AM to 9:30 AM');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await tab.evaluate(() => document.activeElement.closest('.fs-sched-col').dataset.day), '4');
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /^New event, Tomas Lindqvist, /);
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), ++tx);
  const made = await tab.evaluate(() => [...window.store.ids()].map((id) => window.store.get(id)).find((r) => r.id !== 'a'));
  assert.deepEqual([made.start, made.end, made.assignees], [at(0, 9.25), at(0, 9.5), [{ resource: 'p3' }]]);
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('an all-day event in the units and day views has no resize handles, as no pointer there reaches another day; a press on its end moves it to another column', { skip }, async () => {
  const tab = await open(UNITS);
  const d = { ...ev('d', at(0), at(1), ['p1']), allDay: true };
  const a = ev('a', at(0, 9), at(0, 10), ['p0']);
  let tx = await seed(tab, [d, a]);
  const handles = (s) => tab.evaluate((s) => document.querySelector(s).querySelectorAll('.fs-sched-rs').length, s);
  assert.equal(await handles(usel('d', d.start, 2)), 0, 'all-day: none');
  assert.equal(await handles(usel('a', a.start, 1)), 2, 'timed: both');
  const end = await tab.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.right - 3, y: r.top + r.height / 2 };
  }, usel('d', d.start, 2));
  await drag(tab, end, { x: await columnX(tab, 0), y: end.y });
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(changed(d, await record(tab, 'd')), ['assignees']);
  await tab.evaluate((t) => window.scheduler.setView('day', t), at(0));
  assert.equal(await handles(`[data-key="d@${d.start}"]`), 0, 'day view: none');
  await tab.evaluate(() => window.scheduler.setView('week'));
  assert.equal(await handles(`[data-key="d@${d.start}"]`), 2, 'week view: both');
  await close(tab);
});

test('after destroy, a change to the resource store draws nothing: no row comes back and nothing throws', { skip }, async () => {
  const tab = await open();
  await seed(tab, [ev('a', at(0, 9), at(0, 10), ['p4'])]);
  const rows = () => tab.evaluate(() => [...window.oldRoot.querySelectorAll('.fs-sched-lrow:not([hidden]) > .fs-sched-lane')].map((c) => c.previousElementSibling.textContent));
  await tab.evaluate(() => {
    window.oldRoot = document.querySelector('.fs-sched');
    window.scheduler.destroy();
  });
  assert.deepEqual(await rows(), [], 'destroy releases the rows');
  await tab.evaluate(() => window.resources.transact((d) => d.add({ id: 'p4', name: 'Ines Varga' })));
  await tab.evaluate(() => window.resources.transact((d) => d.update('p0', { name: 'Renamed' })));
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.deepEqual(await rows(), [], 'no row drawn again in the destroyed scheduler');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched, .fs-sched-lrow').length), 0, 'nothing in the page');
  await close(tab);
});

test('a hidden group stays out of the resource timeline, and a read-only group, a repeating one too, refuses pointer and keys there', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4&groups');
  const team = { ...ev('team', at(0, 9), at(0, 10), ['p0']), group: 'team' };
  const rep = { ...ev('rep', at(0, 13), at(0, 14), ['p2']), group: 'team', rrule: 'FREQ=DAILY;COUNT=3' };
  const trip = { ...ev('trip', at(0, 9), at(0, 10), ['p1']), group: 'trips' };
  const tx = await seed(tab, [team, rep, trip]);
  const said = async (action) => {
    await tab.evaluate(() => (document.querySelector('.fs-sched [role=status]').textContent = ''));
    await action();
    return [await live(tab), await tab.evaluate(() => document.querySelectorAll('dialog[open]').length)];
  };
  const keys = (s, k) =>
    said(async () => {
      await tab.focus(s);
      await tab.keyboard.press(k);
    });
  const dragged = (s, row) =>
    said(async () => {
      const from = await grip(tab, s);
      await drag(tab, from, { x: from.x + (await dx(tab, at(0, 9), at(0, 11))), y: (await lanePoint(tab, row, at(0, 11))).y });
    });
  assert.deepEqual((await drawn(tab)).map((r) => [r.name, r.events.map((e) => e.key.split('@')[0])]), [['Unassigned', []], ['Hana Seo', ['team']], ['Ola Berg', []], ['Mirela Dobos', ['rep']], ['Tomas Lindqvist', []]]);
  const teamSel = sel('team', team.start, 1);
  const repSel = sel('rep', rep.start, 3);
  const results = [await dragged(teamSel, 4), await keys(teamSel, 'Enter'), await keys(teamSel, 'F2'), await keys(teamSel, 'Delete'), await dragged(repSel, 3), await keys(repSel, 'Enter'), await keys(repSel, 'Delete')];
  const no = (t) => [`${t} is read only`, 0];
  assert.deepEqual(results, [no('Ev team'), no('Ev team'), no('Ev team'), no('Ev team'), no('Ev rep'), no('Ev rep'), no('Ev rep')]);
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual([await record(tab, 'team'), await record(tab, 'rep')], [team, rep]);
  await close(tab);
});

test('units view: an assignment past the field max or to a resource already assigned is refused, writes nothing, and says why', { skip }, async () => {
  const tab = await open(UNITS);
  await tab.evaluate(() => {
    window.scheduler.destroy();
    const { read, write } = window.options.resources.assignments;
    window.scheduler = window.createScheduler(document.getElementById('root'), { ...window.options, resources: { ...window.options.resources, assignments: { read, write, max: 1 } } });
  });
  const x = ev('x', at(0, 9), at(0, 10), ['zz']);
  const u = ev('u', at(0, 15), at(0, 16));
  const c = ev('c', at(0, 13), at(0, 14), ['p0', 'p2']);
  let tx = await seed(tab, [x, u, c]);
  assert.deepEqual((await columns(tab)).map(([name, evs]) => [name, evs.map((e) => e.split(',')[0])]), [['Unassigned', ['Ev x', 'Ev u']], ['Hana Seo', ['Ev c']], ['Ola Berg', []], ['Mirela Dobos', ['Ev c']], ['Tomas Lindqvist', []]], 'an assignment to a resource not listed shows in Unassigned');
  const dragTo = async (s, col) => {
    const from = await grip(tab, s);
    await drag(tab, from, { x: await columnX(tab, col), y: from.y });
    return live(tab);
  };
  const keysTo = async (s, steps) => {
    await tab.focus(s);
    await tab.keyboard.press('Enter');
    for (let i = 0; i < steps; i++) await tab.keyboard.press('ArrowRight');
    await tab.keyboard.press('Enter');
    return live(tab);
  };
  assert.equal(await dragTo(usel('x', x.start, 0), 1), "Not moved: Ev x can't go to Hana Seo", 'past max 1: zz and p0');
  assert.equal(await keysTo(usel('x', x.start, 0), 1), "Not moved: Ev x can't go to Hana Seo");
  assert.equal(await dragTo(usel('c', c.start, 1), 3), "Not moved: Ev c can't go to Mirela Dobos", 'p2 is assigned already');
  assert.equal(await keysTo(usel('c', c.start, 1), 2), "Not moved: Ev c can't go to Mirela Dobos");
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual([await record(tab, 'x'), await record(tab, 'c')], [x, c]);
  assert.match(await dragTo(usel('u', u.start, 0), 1), /^Moved Ev u to Hana Seo, /, 'one assignment is within max 1');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual((await record(tab, 'u')).assignees, [{ resource: 'p0' }]);
  await close(tab);
});

test('units view: a read-only group refuses pointer and keys, and a create that returns null makes nothing', { skip }, async () => {
  const tab = await open(`${UNITS}&groups&create=refuse`);
  const team = { ...ev('team', at(0, 9), at(0, 10), ['p0']), group: 'team' };
  const tx = await seed(tab, [team]);
  const from = await grip(tab, usel('team', team.start, 1));
  await drag(tab, from, { x: await columnX(tab, 2), y: from.y + 48 });
  const results = [await live(tab)];
  for (const k of ['Enter', 'F2', 'Delete']) {
    await tab.evaluate(() => (document.querySelector('.fs-sched [role=status]').textContent = ''));
    await tab.focus(usel('team', team.start, 1));
    await tab.keyboard.press(k);
    results.push(await live(tab));
  }
  const empty = { x: await columnX(tab, 3), y: from.y + 5 * 48 };
  await drag(tab, empty, { x: empty.x, y: empty.y + 96 });
  results.push(await live(tab));
  await tab.focus('.fs-sched-slot');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Enter');
  results.push(await live(tab));
  assert.deepEqual(results, ['Ev team is read only', 'Ev team is read only', 'Ev team is read only', 'Ev team is read only', 'Create cancelled', 'Create cancelled']);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('dialog[open]').length), 0);
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await tab.evaluate(() => window.store.ids()), ['team']);
  await close(tab);
});

test('units view: an occurrence of a repeating event moves in time through the scope dialog, by pointer and by keys, keeping its column', { skip }, async () => {
  const tab = await open(UNITS);
  const s = { ...ev('s', at(0, 9), at(0, 10), ['p1']), rrule: 'FREQ=DAILY;COUNT=3' };
  let tx = await seed(tab, [s]);
  const scope = () => tab.evaluate(() => [...document.querySelectorAll('dialog[open] button')].map((b) => b.textContent));
  const scopes = ['Only this event', 'This and following events', 'All events', 'Cancel'];
  const from = await grip(tab, usel('s', s.start, 2));
  await drag(tab, from, { x: from.x, y: from.y + 48 });
  assert.deepEqual(await scope(), scopes);
  assert.equal(await txCount(tab), tx, 'nothing written before a scope is picked');
  await tab.click('dialog[open] button:text-is("Only this event")');
  assert.equal(await txCount(tab), ++tx);
  const shownAt = () => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-tg .fs-sched-ev')].map((e) => [Number(e.dataset.key.split('@')[1]), e.dataset.row]));
  assert.deepEqual(await shownAt(), [[at(0, 10), '2']], 'drawn an hour later, in the same column only');

  await tab.focus(`.fs-sched-tg .fs-sched-ev[data-row="2"][data-key$="@${at(0, 10)}"]`);
  await tab.keyboard.press('Enter');
  for (let i = 0; i < 4; i++) await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await scope(), scopes);
  await tab.click('dialog[open] button:text-is("Only this event")');
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await shownAt(), [[at(0, 11), '2']], 'drawn another hour later, in the same column only');
  await tab.evaluate(() => window.scheduler.setView('week'));
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-ev[data-key]')].map((e) => Number(e.dataset.key.split('@')[1])).sort()), [at(0, 11), at(1, 9), at(2, 9)], 'the other occurrences stay');
  await close(tab);
});

test('fillDays: week events fill the days they touch with their text and times; move, resize, keys and the preview keep the times', { skip }, async () => {
  const tab = await open('?view=resource-week&events=0&resources=4&fill=1');
  const [a, late, end, twin] = [ev('a', at(0, 9), at(0, 17), ['p0']), ev('l', at(1, 22), at(2, 6), ['p0']), ev('e', at(3, 16), at(4), ['p0']), ev('t', at(0, 18), at(0, 22), ['p0'])];
  let tx = await seed(tab, [a, late, end, twin]);
  const day = await dx(tab, at(0), at(1));
  /** Each drawn event's first day, days covered, top, text and name. */
  const boxes = () =>
    tab.evaluate(([w]) => {
      const lane = document.querySelector('.fs-sched-lane').getBoundingClientRect();
      return Object.fromEntries([...document.querySelectorAll('.fs-sched-ev')].map((e) => {
        const b = e.getBoundingClientRect();
        return [e.dataset.key.split('@')[0], { from: Math.round(((b.left - lane.left) / w) * 100) / 100, days: Math.round((b.width / w) * 100) / 100, top: Math.round(b.top), text: e.textContent, bare: 'bare' in e.dataset }];
      }));
    }, [day]);
  const drawn = await boxes();
  assert.deepEqual(Object.fromEntries(Object.entries(drawn).map(([k, b]) => [k, [b.from, b.days, b.bare]])), { a: [0, 1, false], l: [1, 2, false], e: [3, 1, false], t: [0, 1, false] });
  assert.ok(drawn.t.top > drawn.a.top, 'two events of one day take two lanes');
  assert.equal(drawn.l.top, drawn.a.top, 'the next day starts over in the first lane');
  assert.match(drawn.a.text, /^9:00\sAM Ev a/);
  assert.match(drawn.a.text, /9:00\sAM to 5:00\sPM/, 'the hidden name gives both times');
  // A move by a day: the preview fills the day, the write keeps the hours.
  let from = await grip(tab, sel('a', a.start, 1));
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x + 3 * day, from.y, { steps: 5 });
  const ghost = await tab.evaluate(() => document.querySelector('.fs-sched-ghost').getBoundingClientRect().width);
  assert.ok(Math.abs(ghost - day) <= 1, `the preview is a day wide: ${ghost} of ${day}`);
  await tab.mouse.up();
  assert.equal(await txCount(tab), ++tx);
  assert.deepEqual(await record(tab, 'a'), { ...a, start: at(3, 9), end: at(3, 17) });
  // The end handle moves the end by whole days.
  from = await handle(tab, sel('t', twin.start, 1), 'end');
  await drag(tab, from, by(from, day));
  assert.deepEqual(await record(tab, 't'), { ...twin, end: at(1, 22) });
  assert.deepEqual([(await boxes()).t.days, await txCount(tab)], [2, ++tx]);
  // Keys: a day to the right, a resource down.
  await tab.focus(sel('e', end.start, 1));
  for (const key of ['Enter', 'ArrowRight', 'ArrowDown', 'Enter']) await tab.keyboard.press(key);
  assert.deepEqual(await record(tab, 'e'), { ...end, start: at(4, 16), end: at(5), assignees: [{ resource: 'p1' }] });
  assert.deepEqual([(await boxes()).e.from, (await boxes()).e.days], [4, 1]);
  // By hours the day view stays exact.
  await tab.evaluate(() => window.scheduler.setView('resource-day'));
  await tab.evaluate((d) => window.scheduler.setDate(d), at(3));
  assert.ok((await tab.$eval(sel('a', at(3, 9), 1), (e) => e.getBoundingClientRect().width / document.querySelector('.fs-sched-lane').getBoundingClientRect().width)) < 0.4);
  await close(tab);
});
