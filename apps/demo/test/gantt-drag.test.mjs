// Gantt drag editing on gantt.html (10,000 tasks, autoSchedule on the store, previews on a worker copy). Real mouse
// and keyboard input. The oracle for every commit is the same edit applied in Node to a fresh store with its own
// autoSchedule: after the drop, every record on the page equals that store's record. Dates follow the drag rules:
// edges snap to the scale's bottom unit, here a day, and to working time.
// Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createStore } from '../../../packages/data/src/index.ts';
import { autoSchedule } from '../../../packages/scheduling/src/index.ts';
import { dropIndex, shiftWork } from '../../../packages/gantt/src/edit.ts';
import { formatMinute } from '../../../packages/gantt/src/index.ts';
import { roundTo } from '../../../packages/timeline/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { calendar, calendars, fields, makeTasks, PROJECT_START, toIso } from '../src/gantt-scenario.ts';

const skip = browserSkip();

const PX_PER_DAY = 40;
const DAY = { unit: 'day' };
const tasks = makeTasks(10_000);
const byId = new Map(tasks.map((t) => [t.id, t]));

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

async function open(context, search = '') {
  const tab = await (context ?? browser).newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html${search}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  return tab;
}

/** The page's records in store order. */
const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
/** A fresh store with the scenario, autoSchedule on it, and `write` applied as one user transaction. */
function oracle(write) {
  const store = createStore({ getId: (r) => r.id, records: makeTasks(10_000) });
  autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar });
  if (write) store.transact(write);
  return store.ids().map((id) => store.get(id));
}
const datesPatch = (start, end) => ({ start, end, duration: calendar.workBetween(start, end) });

const box = async (tab, id) => {
  const b = await tab.locator(`.fs-gantt-bar[data-id="${id}"]`).boundingBox();
  assert.ok(b, `bar ${id} on screen`);
  return b;
};
/** Presses at `from`, moves to `to` in `steps` pointer moves, releases unless `hold`. */
async function drag(tab, from, to, { steps = 10, hold = false } = {}) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= steps; k++) await tab.mouse.move(from.x + ((to.x - from.x) * k) / steps, from.y + ((to.y - from.y) * k) / steps);
  if (!hold) await tab.mouse.up();
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

test('moving a bar two days moves its successors on drop, and one undo restores every task', { skip }, async () => {
  const tab = await open();
  const t = byId.get('t4');
  const b = await box(tab, 't4');
  await drag(tab, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width / 2 + 2 * PX_PER_DAY, y: b.y + b.height / 2 });
  const start = calendar.next(roundTo(DAY, t.start + 2 * 1440));
  const want = oracle((d) => d.update('t4', datesPatch(start, calendar.add(start, calendar.workBetween(t.start, t.end)))));
  const got = await records(tab);
  assert.deepEqual(got, want);
  const moved = got.filter((r, i) => r.start !== tasks[i].start).map((r) => r.id);
  assert.ok(['t5', 't6', 't9'].every((id) => moved.includes(id)), `successors moved: ${moved.join(' ')}`);
  await frames(tab);
  const left = await tab.evaluate(() => parseFloat(document.querySelector('.fs-gantt-bar[data-id="t4"]').style.left));
  assert.ok(Math.abs(left - (await tab.evaluate((s) => window.gantt.xOf(s), start))) < 0.01, 'bar drawn at the new start');
  assert.match(await tab.locator('.fs-gantt-live').textContent(), /^Saved Order glazing panels, start .*, end .*, \d+ other tasks moved$/);
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), tasks, 'Ctrl/Cmd+Z after the drop undid it');
  await frames(tab);
  const back = await tab.evaluate(() => parseFloat(document.querySelector('.fs-gantt-bar[data-id="t4"]').style.left));
  assert.ok(Math.abs(back - (await tab.evaluate((s) => window.gantt.xOf(s), t.start))) < 0.01, 'bar drawn back at its start');
  assert.equal(await tab.evaluate(() => window.store.canUndo), false, 'the drop was one transaction');
  await tab.close();
});

test('a manual task is named and marked manual, and keeps its start when its predecessor is dragged', { skip }, async () => {
  const tab = await open();
  const manual = (d) => d.update('t6', (r) => ({ ...r, manual: true }));
  await tab.evaluate(() => window.store.transact((d) => d.update('t6', (r) => ({ ...r, manual: true }))));
  await frames(tab);
  const bar = tab.locator('.fs-gantt-bar[data-id="t6"]');
  assert.equal(await bar.getAttribute('data-manual'), '');
  assert.match(await bar.getAttribute('aria-label'), /, manual(,|$)/);
  assert.equal(await tab.locator('.fs-gantt-bar[data-id="t5"]').getAttribute('data-manual'), null);
  const t = byId.get('t4');
  const b = await box(tab, 't4');
  await drag(tab, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width / 2 + 2 * PX_PER_DAY, y: b.y + b.height / 2 });
  const start = calendar.next(roundTo(DAY, t.start + 2 * 1440));
  const store = createStore({ getId: (r) => r.id, records: makeTasks(10_000) });
  autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar });
  store.transact(manual);
  store.transact((d) => d.update('t4', datesPatch(start, calendar.add(start, calendar.workBetween(t.start, t.end)))));
  const got = await records(tab);
  assert.deepEqual(got, store.ids().map((id) => store.get(id)));
  assert.equal(got.find((r) => r.id === 't6').start, byId.get('t6').start, 't6 stays where it was');
  assert.notEqual(got.find((r) => r.id === 't5').start, byId.get('t5').start, 't5, not manual, follows t4');
  await tab.close();
});

test('iso format: dragging a bar writes ISO strings for the moved tasks only, notation kept', { skip }, async () => {
  const tab = await open(undefined, '?format=iso');
  await tab.evaluate(() => {
    window.changes = [];
    window.store.subscribe((tx) => window.changes.push(...tx.changes.map((c) => ({ id: c.id, keys: Object.keys({ ...c.before, ...c.after }).filter((k) => c.before[k] !== c.after[k]) }))));
  });
  const t = byId.get('t4');
  const b = await box(tab, 't4');
  await drag(tab, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width / 2 + 2 * PX_PER_DAY, y: b.y + b.height / 2 });
  const start = calendar.next(roundTo(DAY, t.start + 2 * 1440));
  const want = oracle((d) => d.update('t4', datesPatch(start, calendar.add(start, calendar.workBetween(t.start, t.end)))));
  const got = await records(tab);
  assert.deepEqual(got, want.map(toIso), 'the same schedule as the Minute store, written as ISO strings');
  const changes = await tab.evaluate(() => window.changes);
  const moved = want.filter((r, i) => r !== tasks[i] && (r.start !== tasks[i].start || r.end !== tasks[i].end || r.duration !== tasks[i].duration)).map((r) => r.id);
  assert.deepEqual(changes.map((c) => c.id).sort(), moved.sort(), 'only the dragged task and the tasks it moved');
  for (const c of changes) for (const k of c.keys) assert.ok(['start', 'end', 'duration'].includes(k), `${c.id}.${k}`);
  for (const id of moved) for (const k of ['start', 'end']) assert.match(got.find((r) => r.id === id)[k], /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/, `${id}.${k}`);
  await tab.close();
});

test('resizing the end and the start snaps to days and working time; a resize stops at one day', { skip }, async () => {
  const tab = await open();
  const long = tasks.slice(2, 16).filter((t) => t.kind === 'task' && t.duration >= 3 * 480);
  assert.ok(long.length >= 3, 'tasks of three days or more on screen');
  const [a, c, e] = long;
  const edge = async (id, side, dx) => {
    const b = await box(tab, id);
    const x = side === 'end' ? b.x + b.width - 2 : b.x + 2;
    await drag(tab, { x, y: b.y + b.height / 2 }, { x: x + dx, y: b.y + b.height / 2 });
  };
  let write = [];
  const check = async (why) => assert.deepEqual(await records(tab), oracle((d) => write.forEach((w) => w(d))), why);

  await edge(a.id, 'end', PX_PER_DAY);
  const aEnd = calendar.previous(roundTo(DAY, a.end + 1440));
  write = [(d) => d.update(a.id, datesPatch(a.start, aEnd))];
  await check('end one day later');
  assert.equal((await records(tab)).find((r) => r.id === a.id).duration, a.duration + 480);

  await edge(c.id, 'start', PX_PER_DAY);
  const cStart = calendar.next(roundTo(DAY, c.start + 1440));
  // The oracle replays both drops as separate transactions, as the page made them.
  const w2 = (d) => d.update(c.id, datesPatch(cStart, d.get(c.id).end));
  {
    const store = createStore({ getId: (r) => r.id, records: makeTasks(10_000) });
    autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar });
    store.transact(write[0]);
    store.transact(w2);
    assert.deepEqual(await records(tab), store.ids().map((id) => store.get(id)), 'start one day later');
    const got = (await records(tab)).find((r) => r.id === c.id);
    assert.equal(got.duration, calendar.workBetween(got.start, got.end));
    assert.ok(got.duration < c.duration, 'shorter after the start moved right');

    const e0 = (await records(tab)).find((x) => x.id === e.id);
    await edge(e.id, 'end', -20 * PX_PER_DAY);
    const r = (await records(tab)).find((x) => x.id === e.id);
    assert.equal(r.start, e0.start, 'start kept');
    assert.equal(r.duration, 480, 'one working day, not less');
    assert.equal(r.end, calendar.previous(roundTo(DAY, e0.start + 1440)));
  }
  await tab.close();
});

test('dragging the progress handle sets progress, rounded to a hundredth', { skip }, async () => {
  const tab = await open();
  const id = 't6';
  const b = await box(tab, id);
  await tab.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  const g = await tab.locator('.fs-gantt-grip:not([hidden])').boundingBox();
  assert.ok(g, 'progress handle shown');
  assert.ok(Math.abs(g.x + g.width / 2 - (b.x + b.width * byId.get(id).progress)) <= 1.5, 'handle at the progress');
  await drag(tab, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, { x: b.x + b.width * 0.75, y: g.y + g.height / 2 });
  assert.deepEqual(await records(tab), oracle((d) => d.update(id, { progress: 0.75 })));
  await tab.close();
});

async function handle(tab, id, side) {
  const b = await box(tab, id);
  await tab.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  const h = await tab.locator(`.fs-gantt-handle[data-side="${side}"]:not([hidden])`).boundingBox();
  assert.ok(h, `${side} handle shown on ${id}`);
  return { x: h.x + h.width / 2, y: h.y + h.height / 2 };
}
async function link(tab, from, fromSide, to, toSide) {
  // Both bars well inside the pane, so the drag does not auto-scroll.
  await tab.evaluate(([a, b]) => {
    const r = document.querySelector('.fs-gantt-right');
    const [x, y] = [window.store.get(a), window.store.get(b)];
    r.scrollLeft = window.gantt.xOf((Math.min(x.start, y.start) + Math.max(x.end, y.end)) / 2) - r.clientWidth / 2;
  }, [from, to]);
  await frames(tab);
  const h = await handle(tab, from, fromSide);
  const b = await box(tab, to);
  await drag(tab, h, { x: toSide === 'start' ? b.x + Math.min(4, b.width / 4) : b.x + b.width - Math.min(4, b.width / 4), y: b.y + b.height / 2 }, { steps: 12 });
}

const LINK_WORDS = { FS: 'finish to start', SS: 'start to start', FF: 'finish to finish', SF: 'start to finish' };
test('dragging from a link handle to another bar writes the predecessor of each type; a cycle is refused unchanged', { skip }, async () => {
  for (const [source, side, target, toSide, type] of [['t14', 'end', 't10', 'start', 'FS'], ['t10', 'start', 't14', 'start', 'SS'], ['t14', 'end', 't10', 'end', 'FF'], ['t14', 'start', 't10', 'end', 'SF']]) {
    const tab = await open();
    await link(tab, source, side, target, toSide);
    const preds = [...(byId.get(target).preds ?? []), { source, type }];
    assert.deepEqual(await records(tab), oracle((d) => d.update(target, { preds })), `${type} link ${source} -> ${target}`);
    assert.match(await tab.locator('.fs-gantt-live').textContent(), new RegExp(`^Linked .* to .*, ${LINK_WORDS[type]}$`));
    await tab.evaluate(() => window.store.undo());
    assert.deepEqual(await records(tab), tasks, 'one undo removes the link');
    await tab.close();
  }
  const tab = await open();
  const version = await tab.evaluate(() => window.store.version);
  // t4 -> t9 is a link already, so t9 -> t4 closes a cycle.
  await link(tab, 't9', 'end', 't4', 'start');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'store unchanged');
  assert.deepEqual(await records(tab), tasks);
  const badge = await tab.locator('.fs-gantt-badge:not([hidden])').textContent();
  assert.equal(badge, 'Not saved: dependency cycle Order glazing panels > Collect driver licences > Order glazing panels');
  assert.equal(await tab.locator('.fs-gantt-live').textContent(), badge);
  await tab.close();
});

test('a task keyed to a calendar in the calendars option spans and moves in that calendar', { skip }, async () => {
  const tab = await open(undefined, '?scheduler=0');
  const t = byId.get('t4');
  const allDay = calendars.get('all-day');
  await tab.evaluate(() => window.gantt.focusBar('t4'));
  const width = async () => {
    await frames(tab);
    return tab.evaluate(() => parseFloat(document.querySelector('.fs-gantt-bar[data-id="t4"]').style.width));
  };
  // Without an end the bar is its duration in work time after the start.
  await tab.evaluate(() => window.store.transact((d) => d.update('t4', ({ end, ...r }) => r)));
  assert.ok(Math.abs((await width()) - ((calendar.add(t.start, t.duration) - t.start) * PX_PER_DAY) / 1440) < 0.01, 'office calendar span');
  await tab.evaluate(() => window.store.transact((d) => d.update('t4', (r) => ({ ...r, calendar: 'all-day' }))));
  assert.ok(Math.abs((await width()) - (t.duration * PX_PER_DAY) / 1440) < 0.01, 'around the clock the same work is a shorter span');
  // One nudge snaps to the next day boundary in working time, which on this calendar is midnight.
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  const start = allDay.next(roundTo(DAY, t.start) + 1440);
  assert.notEqual(start, calendar.next(roundTo(DAY, t.start) + 1440));
  const { end, ...rest } = t;
  assert.deepEqual((await records(tab)).find((r) => r.id === 't4'), { ...rest, calendar: 'all-day', start }, 'the move writes its start and no end');
  await tab.close();
});

test('a 2 s drag asks the scheduler a bounded number of times, shows ghosts and the count, and Escape changes nothing', { skip }, async () => {
  const tab = await open();
  const version = await tab.evaluate(() => window.store.version);
  const b = await box(tab, 't4');
  const y = b.y + b.height / 2;
  const x0 = b.x + b.width / 2;
  await tab.mouse.move(x0, y);
  await tab.mouse.down();
  const calls0 = await tab.evaluate(() => window.previews.calls);
  const t0 = Date.now();
  let moves = 0;
  while (Date.now() - t0 < 2000) {
    const k = (Date.now() - t0) / 2000;
    // Back and forth over eight days, so the snapped start changes many times.
    await tab.mouse.move(x0 + Math.sin(k * Math.PI * 2) * 4 * PX_PER_DAY, y);
    moves++;
    await tab.waitForTimeout(16);
  }
  await tab.mouse.move(x0 + 3 * PX_PER_DAY, y);
  await tab.waitForTimeout(400);
  const seen = await tab.evaluate(() => ({ calls: window.previews.calls, ghosts: document.querySelectorAll('.fs-gantt-ghost').length, badge: document.querySelector('.fs-gantt-badge:not([hidden])')?.textContent ?? null }));
  const calls = seen.calls - calls0;
  console.log(`2 s drag: ${moves} pointer moves, ${calls} previews, ${seen.ghosts} ghosts, badge ${JSON.stringify(seen.badge)}`);
  assert.ok(calls >= 2 && calls <= 2400 / 100 + 2, `previews ${calls}`);
  assert.ok(calls < moves / 3, 'not one per pointer move');
  assert.ok(seen.ghosts > 0, 'successor ghosts drawn');
  assert.match(seen.badge, /^\d+ tasks move$/);
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.store.version), version, 'store unchanged');
  assert.deepEqual(await records(tab), tasks);
  assert.equal(await tab.locator('.fs-gantt-ghost').count(), 0, 'ghosts gone');
  const left = await tab.evaluate(() => parseFloat(document.querySelector('.fs-gantt-bar[data-id="t4"]').style.left));
  assert.ok(Math.abs(left - (await tab.evaluate((s) => window.gantt.xOf(s), byId.get('t4').start))) < 0.01, 'bar back in place');
  assert.equal(await tab.locator('.fs-gantt-live').textContent(), 'Cancelled, Order glazing panels unchanged');
  await tab.close();
});

test('keyboard move mode: Enter picks up, arrows nudge over working days, Shift+arrow resizes, Enter saves, Escape cancels', { skip }, async () => {
  const tab = await open();
  const live = () => tab.locator('.fs-gantt-live').textContent();
  const t = byId.get('t4');
  await tab.evaluate(() => window.gantt.focusBar('t4'));
  await tab.keyboard.press('Enter');
  assert.match(await live(), /^Moving Order glazing panels\. Arrow keys move/);
  let start = t.start;
  for (let k = 0; k < 3; k++) {
    await tab.keyboard.press('ArrowRight');
    // One nudge: the next day boundary whose working start differs, so weekends and holidays are skipped.
    let edge = roundTo(DAY, start);
    let next = start;
    while (next === start) next = calendar.next((edge += 1440));
    start = next;
  }
  const end = calendar.add(start, calendar.workBetween(t.start, t.end));
  await tab.keyboard.press('Shift+ArrowRight');
  const end2 = calendar.previous(roundTo(DAY, end + 1440));
  await tab.waitForFunction(() => /other tasks move$/.test(document.querySelector('.fs-gantt-live').textContent));
  const fmt = (m) => new Date(m * 60_000).toISOString().slice(0, 16).replace('T', ' ');
  assert.match(await live(), new RegExp(`^end ${fmt(end2)}, duration 2d, \\d+ other tasks move$`), 'a resize names the end it moves');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await records(tab), oracle((d) => d.update('t4', datesPatch(start, end2))));
  assert.match(await live(), /^Saved Order glazing panels/);
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), 't4', 'focus stays on the bar');
  const saved = await records(tab);
  const drawnAt = async (m) => {
    await frames(tab);
    const x = await tab.evaluate(() => parseFloat(document.querySelector('.fs-gantt-bar[data-id="t4"]').style.left));
    return Math.abs(x - (await tab.evaluate((m) => window.gantt.xOf(m), m))) < 0.01;
  };
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), tasks, 'Ctrl/Cmd+Z undid the save and every task it moved');
  assert.ok(await drawnAt(t.start), 'bar drawn back at its start');
  assert.equal(await live(), 'Undone');
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), 't4', 'focus stays on the bar');
  await tab.keyboard.press('ControlOrMeta+Shift+z');
  assert.deepEqual(await records(tab), saved, 'Ctrl/Cmd+Shift+Z redid it');
  assert.ok(await drawnAt(start), 'bar drawn at the saved start');
  await tab.keyboard.press('ControlOrMeta+z');
  await tab.keyboard.press('ControlOrMeta+y');
  assert.deepEqual(await records(tab), saved, 'Ctrl/Cmd+Y redid it');
  assert.equal(await live(), 'Redone');

  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), saved, 'Ctrl/Cmd+Z during a keyboard move leaves the store alone');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await records(tab), saved);
  assert.equal(await live(), 'Cancelled, Order glazing panels unchanged');
  await tab.close();
});

test('4x CPU: dragging a bar for 2 s at 10,000 tasks has no long task and no slow page frame', { skip }, async (t) => {
  for (const search of ['', '?preview=sync']) {
    await timingGate(t, `gantt drag 4x CPU${search ? ', sync preview' : ''}`, async () => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      try {
        const tab = await open(context, search);
        await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
        const b = await box(tab, 't4');
        const y = b.y + b.height / 2;
        const x0 = b.x + b.width / 2;
        await watchFrames(tab, 900, 400);
        const calls0 = await tab.evaluate(() => window.previews.calls);
        await tab.mouse.move(x0, y);
        await tab.mouse.down();
        const t0 = Date.now();
        while (Date.now() - t0 < 2000) {
          await tab.mouse.move(x0 + ((Date.now() - t0) / 2000) * 10 * PX_PER_DAY, y);
          await tab.waitForTimeout(16);
        }
        await tab.waitForTimeout(500);
        const v = frameVerdict(await stopFrames(tab));
        const calls = (await tab.evaluate(() => window.previews.calls)) - calls0;
        const ghosts = await tab.locator('.fs-gantt-ghost').count();
        await watchFrames(tab, 900, 400);
        await tab.mouse.up();
        await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
        await tab.waitForTimeout(200);
        const drop = frameVerdict(await stopFrames(tab));
        const label = search ? 'sync preview' : 'worker preview';
        t.diagnostic(`gantt drag 4x CPU, ${label}: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, ours ${JSON.stringify(v.ours)}, host stalls ${JSON.stringify(v.stalls)}, ${calls} previews, ${ghosts} ghosts; drop: long tasks ${drop.longTasks}, max ${drop.max.toFixed(1)} ms, ours ${JSON.stringify(drop.ours)}`);
        if (!search) {
          assert.ok(ghosts > 0, 'ghosts during the drag');
          timing.equal(v.longTasks, 0, 'long tasks');
          timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
          timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
        }
      } finally {
        await context.close();
      }
    });
  }
});

test('Shift+Arrow resize keeps the moving end on screen and announces the end', { skip }, async () => {
  const tab = await open();
  const live = () => tab.locator('.fs-gantt-live').textContent();
  await tab.evaluate(() => window.gantt.focusBar('t4'));
  await tab.keyboard.press('Enter');
  for (let k = 0; k < 40; k++) await tab.keyboard.press('Shift+ArrowRight');
  const pane = await tab.locator('.fs-gantt-right').boundingBox();
  const b = await box(tab, 't4');
  assert.ok(b.x + b.width > pane.x && b.x + b.width <= pane.x + pane.width, `end at ${b.x + b.width} inside ${pane.x}..${pane.x + pane.width}`);
  assert.match(await live(), /^end \d{4}-\d\d-\d\d \d\d:\d\d, duration \d+d/);
  for (let k = 0; k < 40; k++) await tab.keyboard.press('Shift+ArrowLeft');
  const back = await box(tab, 't4');
  assert.ok(back.x + back.width > pane.x && back.x + back.width <= pane.x + pane.width, 'the end stays on screen on the way back');
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), 't4', 'focus stays on the bar');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await records(tab), tasks);
  await tab.close();
});

test('a bar moved before the scale origin extends the scale and stays visible and draggable', { skip }, async () => {
  const tab = await open();
  const pane = await tab.locator('.fs-gantt-right').boundingBox();
  const visible = async (why) => {
    const b = await box(tab, 't2');
    assert.ok(b.x >= pane.x && b.x < pane.x + pane.width, `${why}: bar start at ${b.x}, pane from ${pane.x}`);
    assert.ok((await tab.evaluate(() => parseFloat(document.querySelector('.fs-gantt-bar[data-id="t2"]').style.left))) >= 0, `${why}: drawn at or after the origin`);
  };
  await tab.evaluate(() => window.gantt.focusBar('t2'));
  await tab.keyboard.press('Enter');
  for (let k = 0; k < 10; k++) await tab.keyboard.press('ArrowLeft');
  await visible('ten working days before the first task');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await records(tab), tasks);

  const b = await box(tab, 't2');
  await drag(tab, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: pane.x + 4, y: b.y + b.height / 2 }, { hold: true });
  await tab.waitForTimeout(600);
  await visible('pointer held at the left edge');
  const start = await tab.evaluate(() => window.gantt.timeAt(parseFloat(document.querySelector('.fs-gantt-bar[data-id="t2"]').style.left)));
  assert.ok(start < byId.get('t2').start - 3 * 1440, 'auto-scroll kept dragging past the old origin');
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  assert.deepEqual(await records(tab), tasks);
  await tab.close();
});

test('a link onto its own task is refused with a reason; a second link of another type between two tasks is saved', { skip }, async () => {
  let tab = await open();
  const version = await tab.evaluate(() => window.store.version);
  await link(tab, 't4', 'end', 't4', 'start');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'store unchanged');
  assert.equal(await tab.locator('.fs-gantt-badge:not([hidden])').textContent(), 'Not saved: a task cannot link to itself');
  assert.equal(await tab.locator('.fs-gantt-live').textContent(), 'Not saved: a task cannot link to itself');
  // t4 -> t9 is FS already.
  await link(tab, 't4', 'end', 't9', 'start');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'same type refused');
  assert.equal(await tab.locator('.fs-gantt-live').textContent(), 'Not saved: the link exists');
  await tab.close();
  tab = await open();
  await link(tab, 't4', 'start', 't9', 'start');
  const preds = [...byId.get('t9').preds, { source: 't4', type: 'SS' }];
  assert.deepEqual(await records(tab), oracle((d) => d.update('t9', { preds })), 'SS beside the FS');
  await tab.close();
});

test('dragging a project bar moves every task under it by the same work, in one undo step', { skip }, async () => {
  const tab = await open();
  const id = 'p0.1';
  const b = await box(tab, id);
  // The bar runs past the pane; grab it near its start, away from the auto-scroll edge.
  await drag(tab, { x: b.x + 60, y: b.y + b.height / 2 }, { x: b.x + 60 + 2 * PX_PER_DAY, y: b.y + b.height / 2 });
  const from = byId.get(id).start;
  const work = calendar.workBetween(from, calendar.next(roundTo(DAY, from + 2 * 1440)));
  assert.ok(work > 0, 'moved right');
  const members = tasks.filter((t) => t.id === id || t.parent === id);
  const want = oracle((d) => {
    for (const t of members) d.update(t.id, { start: shiftWork(calendar, t.start, work), end: shiftWork(calendar, t.end, work) });
  });
  const got = await records(tab);
  assert.deepEqual(got, want);
  for (const t of members.filter((t) => t.id !== id)) assert.ok(got.find((r) => r.id === t.id).start > t.start, `${t.id} moved`);
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), tasks);
  assert.equal(await tab.evaluate(() => window.store.canUndo), false, 'one transaction');
  await tab.close();
});

test('a project drag the links pull back writes nothing and announces no save', { skip }, async () => {
  const tab = await open();
  const version = await tab.evaluate(() => window.store.version);
  const b = await box(tab, 'p0.1');
  // Every task under Plan has a predecessor outside it, so moving the phase left moves nothing.
  await drag(tab, { x: b.x + 60, y: b.y + b.height / 2 }, { x: b.x + 60 - 2 * PX_PER_DAY, y: b.y + b.height / 2 });
  assert.equal(await tab.evaluate(() => window.store.version), version, 'no transaction');
  assert.equal(await tab.evaluate(() => window.store.canUndo), false, 'no undo step');
  assert.deepEqual(await records(tab), tasks);
  assert.doesNotMatch(await tab.locator('.fs-gantt-live').textContent(), /Saved/);
  await tab.close();
});

/** Drags t17, the only task at the start of Plan (p0.1), two days right; returns the summary bar's ends in content px. */
async function dragFirstChild(tab) {
  const b = await box(tab, 't17');
  await drag(tab, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width / 2 + 2 * PX_PER_DAY, y: b.y + b.height / 2 });
  await frames(tab);
  return tab.evaluate(() => {
    const el = document.querySelector('.fs-gantt-bar[data-id="p0.1"]');
    return { left: parseFloat(el.style.left), right: parseFloat(el.style.left) + parseFloat(el.style.width) };
  });
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a} vs ${b}`);

test('without a scheduler, a child drag writes only the child and the summary bar still spans its children', { skip }, async () => {
  const tab = await open(undefined, '?scheduler=0');
  const bar = await dragFirstChild(tab);
  const got = await records(tab);
  assert.deepEqual(got.filter((r, i) => JSON.stringify(r) !== JSON.stringify(tasks[i])).map((r) => r.id), ['t17'], 'only the dragged task is written');
  const kids = got.filter((r) => r.parent === 'p0.1');
  const lo = Math.min(...kids.map((r) => r.start));
  assert.ok(lo > byId.get('p0.1').start, 'the drag moved the children span off the stored summary start');
  near(bar.left, await tab.evaluate((t) => window.gantt.xOf(t), lo), 'summary bar starts at the earliest child');
  near(bar.right, await tab.evaluate((t) => window.gantt.xOf(t), Math.max(...kids.map((r) => r.end))), 'summary bar ends at the latest child');
  await tab.close();
});

test("summaryDates 'stored' without a scheduler draws the summary's stored dates, not its children's span", { skip }, async () => {
  const tab = await open(undefined, '?scheduler=0&summaryDates=stored');
  const bar = await dragFirstChild(tab);
  const p = (await records(tab)).find((r) => r.id === 'p0.1');
  assert.deepEqual(p, byId.get('p0.1'), 'the summary record is unchanged');
  near(bar.left, await tab.evaluate((t) => window.gantt.xOf(t), p.start), 'summary bar at the stored start');
  near(bar.right, await tab.evaluate((t) => window.gantt.xOf(t), p.end), 'summary bar at the stored end');
  await tab.close();
});

const parentIn = (records) => (id) => records.find((r) => r.id === id)?.parent;
/** The store write of a row drop: the record moves in store order and takes its new parent. */
function moveRow(d, ids, id, target, place, parent) {
  const r = d.get(id);
  const index = dropIndex(ids, id, target, place, parentIn(tasks));
  d.remove(id);
  const next = { ...r };
  if (parent === undefined) delete next.parent;
  else next.parent = parent;
  d.add(next, index);
}
async function rowBox(tab, name) {
  const row = tab.locator('.fs-grid-body [role=row]:not([hidden])').filter({ has: tab.locator('.fs-grid-toggle + span', { hasText: new RegExp(`^${name.replaceAll('.', '\\.')}$`) }) });
  const b = await row.boundingBox();
  assert.ok(b, `row ${name} on screen`);
  const text = await row.locator('.fs-grid-toggle + span').boundingBox();
  return { ...b, grab: { x: text.x + text.width / 2, y: b.y + b.height / 2 } };
}

test('dragging a grid row reorders it among its siblings or moves it under another summary, one undo each', { skip }, async () => {
  const tab = await open();
  const ids = tasks.map((t) => t.id);
  const src = await rowBox(tab, 'Site safety walk');
  let dst = await rowBox(tab, 'Pick vent supplier');
  await drag(tab, src.grab, { x: src.grab.x, y: dst.y + dst.height * 0.25 });
  assert.deepEqual(await records(tab), oracle((d) => moveRow(d, ids, 't5', 't3', 'before', 'p0.0')), 'before Pick vent supplier');
  assert.match(await tab.locator('.fs-gantt-live').textContent(), /^Moved Site safety walk before Pick vent supplier$/);
  const order = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bar')].map((e) => [e.dataset.id, parseFloat(e.style.top)]).sort((a, b) => a[1] - b[1]).map((e) => e[0]).slice(0, 6));
  assert.deepEqual(order, ['p0', 'p0.0', 't2', 't5', 't3', 't4'], 'the timeline follows the new row order');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), tasks);

  dst = await rowBox(tab, 'Plan');
  await drag(tab, src.grab, { x: src.grab.x, y: dst.y + dst.height * 0.6 });
  assert.deepEqual(await records(tab), oracle((d) => moveRow(d, ids, 't5', 'p0.1', 'into', 'p0.1')), 'under Plan');
  assert.match(await tab.locator('.fs-gantt-live').textContent(), /^Moved Site safety walk into Plan$/);
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), tasks);
  assert.equal(await tab.evaluate(() => window.store.canUndo), false, 'each drop was one transaction');

  const version = await tab.evaluate(() => window.store.version);
  const project = await rowBox(tab, 'Greenhouse retrofit');
  dst = await rowBox(tab, 'Plan');
  await drag(tab, project.grab, { x: project.grab.x, y: dst.y + dst.height * 0.6 });
  assert.equal(await tab.evaluate(() => window.store.version), version, 'a drop into its own subtree writes nothing');
  assert.equal(await tab.locator('.fs-gantt-live').textContent(), 'Not saved: a task cannot move into its own subtree');
  await tab.close();
});

test('while a grid row is dragged, the drop marker runs across the timeline at the same row edge', { skip }, async () => {
  const tab = await open();
  const pane = await tab.locator('.fs-gantt-right').boundingBox();
  const marks = () => tab.locator('.fs-gantt-drop:not([hidden])').evaluateAll((els) => els.map((e) => ({ timeline: !!e.closest('.fs-gantt-right'), place: e.dataset.place, ...e.getBoundingClientRect().toJSON() })));
  const src = await rowBox(tab, 'Site safety walk');
  let dst = await rowBox(tab, 'Pick vent supplier');
  await drag(tab, src.grab, { x: src.grab.x, y: dst.y + dst.height * 0.25 }, { hold: true });
  let [grid, line] = await marks();
  assert.ok(grid && !grid.timeline && line?.timeline, 'one marker in each pane');
  assert.equal(line.place, 'before');
  assert.ok(Math.abs(line.top - grid.top) < 1 && Math.abs(line.top - (dst.y - 1)) < 1, `line at the top edge of Pick vent supplier: ${line.top}, grid ${grid.top}, row ${dst.y}`);
  assert.ok(line.left <= pane.x && line.right >= pane.x + pane.width - 20, 'across the visible timeline');

  dst = await rowBox(tab, 'Plan');
  await tab.mouse.move(src.grab.x, dst.y + dst.height * 0.6, { steps: 5 });
  [grid, line] = await marks();
  assert.equal(line.place, 'into');
  assert.ok(Math.abs(line.top - dst.y) < 1 && Math.abs(line.height - dst.height) < 1, 'a box over the Plan row');
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  assert.equal(await tab.locator('.fs-gantt-drop:not([hidden])').count(), 0, 'gone after the drag');
  await tab.close();
});

test('a grid row released over the timeline is not moved, and no drop marker shows there', { skip }, async () => {
  const tab = await open();
  const version = await tab.evaluate(() => window.store.version);
  const src = await rowBox(tab, 'Site safety walk');
  const dst = await rowBox(tab, 'Pick vent supplier');
  const pane = await tab.locator('.fs-gantt-right').boundingBox();
  await drag(tab, src.grab, { x: src.grab.x, y: dst.y + dst.height * 0.25 }, { hold: true });
  assert.equal(await tab.locator('.fs-gantt-drop:not([hidden])').count() > 0, true, 'a marker over the grid');
  await tab.mouse.move(pane.x + pane.width / 2, dst.y + dst.height * 0.25, { steps: 5 });
  assert.equal(await tab.locator('.fs-gantt-drop:not([hidden])').count(), 0, 'no marker over the timeline');
  await tab.mouse.up();
  assert.equal(await tab.evaluate(() => window.store.version), version, 'nothing written');
  assert.equal(await tab.locator('.fs-gantt-live').textContent(), 'Cancelled, Site safety walk unchanged');
  await tab.close();
});

test('Alt+arrows move the focused grid row among its siblings, out of its parent, and into the summary above', { skip }, async () => {
  const tab = await open();
  const live = () => tab.locator('.fs-gantt-live').textContent();
  const focused = () => tab.evaluate(() => document.activeElement.closest('[role=row]')?.querySelector('.fs-grid-toggle + span')?.textContent);
  await tab.locator('.fs-grid-toggle + span', { hasText: /^Site safety walk$/ }).click();
  await tab.keyboard.press('Alt+ArrowUp');
  assert.equal(await live(), 'Moved Site safety walk before Order glazing panels');
  assert.equal(await focused(), 'Site safety walk', 'focus follows the row');
  assert.deepEqual(await records(tab), oracle((d) => moveRow(d, tasks.map((t) => t.id), 't5', 't4', 'before', 'p0.0')), 'Alt+ArrowUp');

  await tab.keyboard.press('Alt+ArrowLeft');
  assert.equal(await live(), 'Moved Site safety walk after Discovery');
  const got = (await records(tab)).find((r) => r.id === 't5');
  assert.equal(got.parent, 'p0', 'now a child of the project');
  await tab.keyboard.press('Alt+ArrowRight');
  assert.equal(await live(), 'Moved Site safety walk after Route plan per site');
  assert.equal((await records(tab)).find((r) => r.id === 't5').parent, 'p0.0', 'back under Discovery, last');
  for (let k = 0; k < 3; k++) await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), tasks, 'each key one undo step');
  await tab.close();
});

/** Selected task ids as the grid rows (aria-selected) and the bars (data-selected) on screen show them. */
const selection = (tab) =>
  tab.evaluate(() => {
    const idOf = new Map(window.store.ids().map((id) => [window.store.get(id).name, id]));
    const rows = [...document.querySelectorAll('.fs-grid-body [role=row][aria-selected=true]')].map((r) => idOf.get(r.querySelector('.fs-grid-toggle + span').textContent));
    const bars = [...document.querySelectorAll('.fs-gantt-bar[data-selected]')];
    return { rows: rows.sort(), bars: bars.map((b) => b.dataset.id).sort(), named: bars.every((b) => b.getAttribute('aria-label').endsWith(', selected')) };
  });
const gridRow = (tab, name) => tab.locator('.fs-grid-body [role=row]:not([hidden])').filter({ has: tab.locator('.fs-grid-toggle + span', { hasText: new RegExp(`^${name.replaceAll('.', '\\.')}$`) }) });
/** The oracle's write for moving `ids` by `work` working minutes, as a selection drag moves them. */
const shiftAll = (ids, work) => (d) => {
  for (const id of ids) {
    const t = byId.get(id);
    d.update(id, { start: shiftWork(calendar, t.start, work), end: shiftWork(calendar, t.end, work) });
  }
};

test('Ctrl/Cmd+click on bars and grid rows selects tasks; dragging one moves all by the same work in one undo step; Escape clears', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    window.changed = new Set();
    window.store.subscribe((tx) => tx.changes.forEach((c) => window.changed.add(c.id)));
  });
  await tab.locator('.fs-gantt-bar[data-id="t4"]').click();
  await tab.locator('.fs-gantt-bar[data-id="t6"]').click({ modifiers: ['ControlOrMeta'] });
  await gridRow(tab, 'Compare rental quotes').locator('[role=gridcell]').nth(1).click({ modifiers: ['ControlOrMeta'] });
  assert.deepEqual(await selection(tab), { rows: ['t4', 't6', 't8'], bars: ['t4', 't6', 't8'], named: true });

  const t = byId.get('t6');
  const b = await box(tab, 't6');
  await drag(tab, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width / 2 + 2 * PX_PER_DAY, y: b.y + b.height / 2 });
  const work = calendar.workBetween(t.start, calendar.next(roundTo(DAY, t.start + 2 * 1440)));
  const want = oracle(shiftAll(['t4', 't6', 't8'], work));
  assert.deepEqual(await records(tab), want);
  const moved = want.filter((r, i) => r.start !== tasks[i].start || r.end !== tasks[i].end).map((r) => r.id);
  assert.deepEqual((await tab.evaluate(() => [...window.changed])).sort(), moved.sort(), 'only the selection and the tasks it moved are written');
  assert.match(await tab.locator('.fs-gantt-live').textContent(), /^Saved Pour foundation, start .*, \d+ other tasks moved$/);
  assert.deepEqual((await selection(tab)).bars, ['t4', 't6', 't8'], 'the selection stays');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await records(tab), tasks);
  assert.equal(await tab.evaluate(() => window.store.canUndo), false, 'the drop was one transaction');

  await tab.locator('.fs-gantt-bar[data-id="t6"]').focus();
  await tab.keyboard.press('Escape');
  assert.deepEqual(await selection(tab), { rows: [], bars: [], named: true }, 'Escape clears');

  await tab.locator('.fs-gantt-bar[data-id="t4"]').click();
  await tab.locator('.fs-gantt-bar[data-id="t9"]').click({ modifiers: ['Shift'] });
  assert.deepEqual((await selection(tab)).bars, ['t4', 't5', 't6', 't7', 't8', 't9'], 'Shift+click selects the rows between');
  await tab.locator('.fs-gantt-bar[data-id="t6"]').click();
  assert.deepEqual((await selection(tab)).bars, ['t6'], 'a click without a drag on a selected bar selects only it');

  await gridRow(tab, 'Order glazing panels').locator('[role=gridcell]').nth(1).click();
  await tab.keyboard.press('ControlOrMeta+a');
  const all = await tab.evaluate(() => ({
    bars: document.querySelectorAll('.fs-gantt-bar').length,
    selected: document.querySelectorAll('.fs-gantt-bar[data-selected]').length,
    unselectedRows: document.querySelectorAll('.fs-grid-body [role=row][aria-selected=false]').length,
    said: [...document.querySelectorAll('[role=status]')].map((e) => e.textContent),
  }));
  assert.ok(all.bars > 10 && all.selected === all.bars && all.unselectedRows === 0, `Ctrl/Cmd+A selects the tasks on screen: ${JSON.stringify(all)}`);
  assert.ok(all.said.includes(`${tasks.length} rows selected`), `and every task: ${all.said}`);
  await tab.keyboard.press('Escape');
  assert.deepEqual((await selection(tab)).bars, []);
  await tab.close();
});

test('keyboard: Space and Shift+ArrowDown on bars select tasks, and a keyboard move takes the whole selection', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.gantt.focusBar('t4'));
  await tab.keyboard.press(' ');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Shift+ArrowDown');
  assert.deepEqual(await selection(tab), { rows: ['t4', 't5', 't6'], bars: ['t4', 't5', 't6'], named: true });
  assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), 't6');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  const t = byId.get('t6');
  let edge = roundTo(DAY, t.start);
  let start = t.start;
  while (start === t.start) start = calendar.next((edge += 1440));
  assert.deepEqual(await records(tab), oracle(shiftAll(['t4', 't5', 't6'], calendar.workBetween(t.start, start))));
  await tab.keyboard.press('Space');
  assert.deepEqual((await selection(tab)).bars, ['t4', 't5'], 'Space unselects the focused bar');
  await tab.close();
});

/** An SNLT on t6 at its own start, loaded (not undoable): any push of t6 breaks it. */
const snlt = (d) => d.update('t6', (r) => ({ ...r, constraint: { type: 'SNLT', date: r.start } }));
const unconstrained = (d) => d.update('t6', ({ constraint, ...r }) => r);

test('a drop past SNLT offers remove and move; move writes the new date and the task in one undo', { skip }, async () => {
  const tab = await open(undefined, '?conflictChoices&constraints');
  await tab.evaluate(() => window.store.transact((d) => d.update('t6', (r) => ({ ...r, constraint: { type: 'SNLT', date: r.start } })), { origin: 'load' }));
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  const loaded = await records(tab);
  const version = await tab.evaluate(() => window.store.version);
  const t = byId.get('t4');
  const start = calendar.next(roundTo(DAY, t.start + 2 * 1440));
  const moveT4 = (d) => d.update('t4', datesPatch(start, calendar.add(start, calendar.workBetween(t.start, t.end))));
  const loadedStore = () => {
    const s = createStore({ getId: (r) => r.id, records: loaded });
    autoSchedule(s, fields, { project: { start: PROJECT_START }, calendar });
    return s;
  };
  const store = createStore({ getId: (r) => r.id, records: makeTasks(10_000) });
  autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar });
  store.transact(snlt, { origin: 'load' });
  assert.deepEqual(loaded, store.ids().map((id) => store.get(id)));
  assert.throws(() => store.transact(moveT4), (e) => e.refusal?.kind === 'conflict', 'the drop alone is refused');
  // Where t6 lands without its constraint is where the moved constraint goes.
  const removed = loadedStore();
  removed.transact((d) => (moveT4(d), unconstrained(d)));
  const landed = removed.get('t6').start;
  assert.ok(landed > byId.get('t6').start, 't6 lands past its SNLT');

  const dropT4 = async () => {
    const b = await box(tab, 't4');
    await drag(tab, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width / 2 + 2 * PX_PER_DAY, y: b.y + b.height / 2 });
    const dialog = tab.locator('[role=alertdialog]');
    await dialog.waitFor();
    return dialog;
  };
  const dialog = await dropT4();
  assert.equal(await tab.evaluate(() => window.store.version), version, 'nothing written while asking');
  const look = await tab.evaluate(() => {
    const d = document.querySelector('[role=alertdialog]');
    const text = (attr) => document.getElementById(d.getAttribute(attr))?.textContent;
    return { modal: d.getAttribute('aria-modal'), title: text('aria-labelledby'), desc: text('aria-describedby'), focus: document.activeElement.textContent, buttons: [...d.querySelectorAll('button')].map((b) => [b.textContent, b.disabled]) };
  });
  assert.deepEqual(look, {
    modal: 'true',
    title: 'Schedule conflict',
    desc: `The drop moves Pour foundation past its constraint, start no later than ${formatMinute(byId.get('t6').start)}, to ${formatMinute(landed)}.`,
    focus: 'Cancel',
    buttons: [['Remove the constraint', false], ['Move the constraint to the new date', false], ['Cancel', false]],
  });
  await dialog.getByRole('button', { name: 'Move the constraint to the new date' }).click();
  await dialog.waitFor({ state: 'detached' });
  store.transact((d) => (moveT4(d), d.update('t6', (r) => ({ ...r, constraint: { type: 'SNLT', date: landed } }))));
  assert.deepEqual(await records(tab), store.ids().map((id) => store.get(id)), 'the drop and the moved constraint, scheduled');
  assert.match(await tab.locator('.fs-gantt-live').textContent(), /^Saved Order glazing panels, start .*, end .*, \d+ other tasks moved/);
  // The constraint mark follows its new date and the schedule has no conflict.
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  await frames(tab);
  const mark = await tab.evaluate(() => parseFloat(document.querySelector('.fs-gantt-constraint[data-id="t6"]').style.left));
  assert.ok(Math.abs(mark - (await tab.evaluate((m) => window.gantt.xOf(m), landed))) < 0.01, 'the mark moved to the new date');
  assert.equal(await tab.locator('.fs-gantt-bar[data-conflict]').count(), 0);
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), loaded, 'one undo reverts the drop and the constraint');
  assert.equal(await tab.evaluate(() => window.store.canUndo), false, 'one transaction');

  // Remove takes the constraint off in the same write.
  await (await dropT4()).getByRole('button', { name: 'Remove the constraint' }).click();
  assert.deepEqual(await records(tab), removed.ids().map((id) => removed.get(id)));
  assert.equal((await records(tab)).find((r) => r.id === 't6').start, landed);
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), loaded);
  await tab.close();
});

test("a drag past the task's own constraint is refused and says so; with conflictChoices Move puts the constraint at the drop", { skip }, async () => {
  const t = byId.get('t6');
  /** Loads a constraint of `type` on t6 at its own start. */
  const own = (tab, type) => tab.evaluate((type) => window.store.transact((d) => d.update('t6', (r) => ({ ...r, constraint: { type, date: r.start } })), { origin: 'load' }), type);
  const dropT6 = async (tab) => {
    const b = await box(tab, 't6');
    await drag(tab, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width / 2 + 2 * PX_PER_DAY, y: b.y + b.height / 2 });
  };
  // The engine would put an MSO task back on its date without a word; the drop is refused instead, and says why.
  const plain = await open(undefined, '?constraints');
  await own(plain, 'MSO');
  const version = await plain.evaluate(() => window.store.version);
  await dropT6(plain);
  await frames(plain);
  assert.equal(await plain.evaluate(() => window.store.version), version, 'nothing written');
  assert.equal(await plain.locator('.fs-gantt-live').textContent(), 'Not saved: conflicts with Pour foundation');
  assert.equal(await plain.locator('[role=alertdialog]').count(), 0, 'no question without conflictChoices');
  await plain.close();

  // An SNLT the drop passes: Move writes the drop and the constraint at the dropped start, in one undo.
  const tab = await open(undefined, '?conflictChoices&constraints');
  await own(tab, 'SNLT');
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  const loaded = await records(tab);
  await dropT6(tab);
  const dialog = tab.locator('[role=alertdialog]');
  await dialog.waitFor();
  const start = calendar.next(roundTo(DAY, t.start + 2 * 1440));
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt-ask p').textContent), `The drop moves Pour foundation past its constraint, start no later than ${formatMinute(t.start)}, to ${formatMinute(start)}.`);
  await dialog.getByRole('button', { name: 'Move the constraint to the new date' }).click();
  await dialog.waitFor({ state: 'detached' });
  const store = createStore({ getId: (r) => r.id, records: loaded });
  autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar });
  store.transact((d) => d.update('t6', { ...datesPatch(start, calendar.add(start, t.duration)), constraint: { type: 'SNLT', date: start } }));
  assert.deepEqual(await records(tab), store.ids().map((id) => store.get(id)), 'the drop and the moved constraint, scheduled');
  await tab.keyboard.press('ControlOrMeta+z');
  assert.deepEqual(await records(tab), loaded, 'one undo reverts both');
  await tab.close();
});

/** Loads a constraint of `type` on t6 at its own start (not undoable). */
const ownT6 = (tab, type) => tab.evaluate((type) => window.store.transact((d) => d.update('t6', (r) => ({ ...r, constraint: { type, date: r.start } })), { origin: 'load' }), type);

test("with the store's onConflict 'accept', a drag past the task's own constraint is still refused and says why (the engine would put it back at its bound)", { skip }, async () => {
  const tab = await open(undefined, '?onConflict=accept&conflictChoices&constraints');
  await ownT6(tab, 'SNLT');
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  const loaded = await records(tab);
  const b = await box(tab, 't6');
  await drag(tab, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width / 2 + 2 * PX_PER_DAY, y: b.y + b.height / 2 });
  const dialog = tab.locator('[role=alertdialog]');
  await dialog.waitFor();
  assert.equal(await tab.locator('.fs-gantt-live').textContent(), 'Not saved: conflicts with Pour foundation');
  assert.deepEqual(await records(tab), loaded, 'nothing written');
  await tab.close();
});

test('an SNET at the start a predecessor already holds: Move to the same date is disabled, Remove stays', { skip }, async () => {
  const tab = await open(undefined, '?conflictChoices&constraints');
  // t4 finish to start puts t6 at its start; dragging t6 a day earlier breaks the SNET, and without it t4 still holds it there.
  await ownT6(tab, 'SNET');
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  const b = await box(tab, 't6');
  await drag(tab, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width / 2 - PX_PER_DAY, y: b.y + b.height / 2 });
  const dialog = tab.locator('[role=alertdialog]');
  await dialog.waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Move the constraint to the new date' }).isDisabled(), true, 'the move writes the constraint it holds');
  assert.equal(await dialog.getByRole('button', { name: 'Remove the constraint' }).isDisabled(), false);
  await tab.close();
});
