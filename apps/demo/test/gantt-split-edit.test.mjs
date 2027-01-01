// Pointer and keyboard edits of split tasks on gantt.html?split (10,000 tasks, autoSchedule on the store, previews on a
// worker copy). Real mouse and keyboard input. The oracle for every commit is the expected record, worked out from the
// drag and key rules, written to a fresh store with its own autoSchedule: after the drop or Enter every record on the
// page equals that store's record, and the edited task's changed keys are its segments and only the start, end and
// duration fields that hold a value. Edges snap to the scale's bottom unit, a day, and to working time, as
// a bar drag does; an arrow key steps to the next day with work. Builds the demo first, and test/gantt-fixture for the
// segment notation test. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createStore } from '../../../packages/data/src/index.ts';
import { formatWorkDuration, formatMinute } from '../../../packages/gantt/src/index.ts';
import { autoSchedule } from '../../../packages/scheduling/src/index.ts';
import { shiftWork } from '../../../packages/gantt/src/edit.ts';
import { roundTo } from '../../../packages/timeline/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist, fixtureDist } from './demo-dist.mjs';
import { calendar, calendars, PROJECT_START, setupOf } from '../src/gantt-scenario.ts';
import { SEGMENTS } from './gantt-fixture/scenario.js';

const skip = browserSkip();

const PX_PER_DAY = 40;
const DAY = { unit: 'day' };
const { records: tasks, fields } = setupOf(null, 10_000, 0, true);
const byId = new Map(tasks.map((t) => [t.id, t]));
const work = (s) => calendar.workBetween(s.start, s.end);

// t13 works 11-17 8:00 to 11-19 12:00 and 11-20 13:00 to 11-24 17:00, after t7 (FS); t15 follows it (FS).
const SPLIT = 't13';
const [S1, S2] = byId.get(SPLIT).segments;
// t14 is not split: 11-17 8:00 to 11-20 17:00.
const PLAIN = 't14';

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

/** gantt.html?split with t13 in the middle of the timeline, recording every transaction's changed keys per record. */
async function open() {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html?split`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  await tab.evaluate((id) => {
    const r = document.querySelector('.fs-gantt-right');
    const t = window.store.get(id);
    r.scrollLeft = window.gantt.xOf((t.start + t.end) / 2) - r.clientWidth / 2;
    window.txs = [];
    window.store.subscribe((tx) => window.txs.push(tx.changes.map((c) => ({ id: c.id, keys: Object.keys({ ...c.before, ...c.after }).filter((k) => JSON.stringify(c.before?.[k]) !== JSON.stringify(c.after?.[k])).sort() }))));
  }, SPLIT);
  await frames(tab);
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));

/** A fresh store with the scenario, autoSchedule on it, and each of `writes` applied as one user transaction. */
function oracle(...writes) {
  const store = createStore({ getId: (r) => r.id, records: setupOf(null, 10_000, 0, true).records });
  autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar, calendars });
  for (const write of writes) store.transact(write);
  return store.ids().map((id) => store.get(id));
}
/** The patch a segment edit writes: the list, and the start, end and duration of a record that holds them. */
const segmentsPatch = (segments) => ({ segments, start: segments[0].start, end: segments.at(-1).end, duration: segments.reduce((sum, s) => sum + work(s), 0) });

/** The records of `got` that differ from `want`, each beside the wanted one. */
const differing = (got, want) => got.flatMap((r, i) => (JSON.stringify(r) === JSON.stringify(want[i]) ? [] : [{ got: r, want: want[i] }]));
/**
 * The page equals the oracle, the drop was one transaction whose edited record changed only `keys` (and each record of
 * `more` only its keys), and one undo restores every task to `before`.
 */
async function check(tab, want, id, keys, more = {}, before = tasks) {
  assert.deepEqual(differing(await records(tab), want), [], 'every record equals the oracle');
  const txs = await tab.evaluate(() => window.txs);
  assert.equal(txs.length, 1, 'one transaction');
  for (const [k, v] of Object.entries({ ...more, [id]: keys })) assert.deepEqual(txs[0].find((c) => c.id === k)?.keys, v, `${k} changed only ${v.join(', ')}`);
  const others = txs[0].filter((c) => c.id !== id);
  for (const c of others) assert.ok(c.keys.every((k) => ['start', 'end', 'duration', 'segments'].includes(k)), `${c.id} moved by the scheduler: ${c.keys}`);
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(differing(await records(tab), before), [], 'one undo restores every task');
  assert.equal(await tab.evaluate(() => window.store.canUndo), before !== tasks);
}

const segment = (tab, id, k) => tab.locator(`.fs-gantt-group[data-id="${id}"] > .fs-gantt-segment`).nth(k);
const box = async (locator, why) => {
  const b = await locator.boundingBox();
  assert.ok(b, why);
  return b;
};
/** Presses at `from`, moves to `to` in `steps` pointer moves, releases unless `hold`. */
async function drag(tab, from, to, { steps = 10, hold = false } = {}) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= steps; k++) await tab.mouse.move(from.x + ((to.x - from.x) * k) / steps, from.y + ((to.y - from.y) * k) / steps);
  if (!hold) await tab.mouse.up();
}
const by = (b, dx, at = 0.5) => [{ x: b.x + b.width * at, y: b.y + b.height / 2 }, { x: b.x + b.width * at + dx, y: b.y + b.height / 2 }];

/** The drawn segment bars of `id` in timeline content px, and the x of `want` segments by the page's own scale. */
const drawnAt = (tab, id, want) =>
  tab.evaluate(([id, want]) => {
    const g = document.querySelector(`.fs-gantt-group[data-id="${id}"]`);
    return {
      drawn: g ? [...g.querySelectorAll('.fs-gantt-segment')].map((e) => [parseFloat(e.style.left), parseFloat(e.style.left) + parseFloat(e.style.width)]) : null,
      want: want.map((s) => [window.gantt.xOf(s.start), window.gantt.xOf(s.end)]),
    };
  }, [id, want]);
async function assertDrawn(tab, id, segments, why) {
  const { drawn, want } = await drawnAt(tab, id, segments);
  assert.equal(drawn?.length, want.length, `${why}: segment count`);
  drawn.forEach(([a, b], k) => assert.ok(Math.abs(a - want[k][0]) <= 1 && Math.abs(b - want[k][1]) <= 1, `${why}: segment ${k + 1} at ${a}..${b}, want ${want[k]}`));
}

test('dragging a segment moves it alone by whole days, its successor follows, and the bars land at the engine segments', { skip }, async () => {
  const tab = await open();
  const [from, to] = by(await box(segment(tab, SPLIT, 1), 'S2 on screen'), PX_PER_DAY);
  await drag(tab, from, to, { hold: true });
  const start = calendar.next(roundTo(DAY, S2.start + 1440));
  const moved = { start, end: calendar.add(start, work(S2)) };
  await assertDrawn(tab, SPLIT, [S1, moved], 'while held');
  await tab.mouse.up();
  const want = oracle((d) => d.update(SPLIT, segmentsPatch([S1, moved])));
  assert.notDeepEqual(want.find((r) => r.id === 't15').start, byId.get('t15').start, 't15 (FS) is pushed');
  await frames(tab);
  await assertDrawn(tab, SPLIT, [S1, moved], 'after the drop');
  assert.match((await tab.locator('.fs-gantt-live').textContent()).replaceAll('\u200B', ''), /^Saved Mark fuel stops, start .*, end .*, \d+ other tasks? moved$/);
  await check(tab, want, SPLIT, ['end', 'segments']);
  await tab.close();
});

test('a segment dragged into or past its neighbor stops where it touches it and merges, one segment left', { skip }, async () => {
  const tab = await open();
  // S1 keeps its work and ends where S2 starts, the two one segment.
  const merged = [{ start: calendar.add(S2.start, -work(S1)), end: S2.end }];
  const want = oracle((d) => d.update(SPLIT, segmentsPatch(merged)));
  for (const days of [2, 5, 9]) {
    const [from, to] = by(await box(segment(tab, SPLIT, 0), 'S1 on screen'), days * PX_PER_DAY);
    await drag(tab, from, to, { steps: 20 });
    await frames(tab);
    assert.deepEqual(await tab.evaluate(() => [document.activeElement.className, document.activeElement.dataset.id]), ['fs-gantt-bar', SPLIT], 'the pressed segment merged away hands focus to the bar');
    await check(tab, want, SPLIT, ['segments', 'start']);
    await tab.evaluate(() => (window.txs = []));
    await frames(tab);
  }
  await tab.close();
});

test('resizing a segment end or start moves only that edge; a resize stops at one day', { skip }, async () => {
  const tab = await open();
  const one = async (k, side, dx, segments, keys) => {
    await tab.evaluate(() => (window.txs = []));
    const b = await box(segment(tab, SPLIT, k), `segment ${k + 1} on screen`);
    const x = side === 'end' ? b.x + b.width - 2 : b.x + 2;
    await drag(tab, { x, y: b.y + b.height / 2 }, { x: x + dx, y: b.y + b.height / 2 });
    await frames(tab);
    await assertDrawn(tab, SPLIT, segments, `${side} of segment ${k + 1}`);
    await check(tab, oracle((d) => d.update(SPLIT, segmentsPatch(segments))), SPLIT, keys);
  };
  await one(1, 'end', PX_PER_DAY, [S1, { start: S2.start, end: calendar.previous(roundTo(DAY, S2.end + 1440)) }], ['duration', 'end', 'segments']);
  await one(1, 'start', -PX_PER_DAY, [S1, { start: calendar.next(roundTo(DAY, S2.start - 1440)), end: S2.end }], ['duration', 'segments']);
  // Dragged far left, S1 keeps one day: it ends 11-17 17:00, the last working minute before 11-18 00:00.
  await one(0, 'end', -5 * PX_PER_DAY, [{ start: S1.start, end: calendar.previous(S1.start - 480 + 1440) }, S2], ['duration', 'segments']);
  await tab.close();
});

test('dragging the line in a gap moves the whole split task, segments drawn moving with it, as one block', { skip }, async () => {
  const tab = await open();
  const s1 = await box(segment(tab, SPLIT, 0), 'S1');
  const s2 = await box(segment(tab, SPLIT, 1), 'S2');
  const y = s1.y + s1.height / 2;
  const x = (s1.x + s1.width + s2.x) / 2;
  const t = byId.get(SPLIT);
  const by2 = calendar.workBetween(t.start, calendar.next(roundTo(DAY, t.start + 2 * 1440)));
  const shifted = [S1, S2].map((s) => ({ start: shiftWork(calendar, s.start, by2), end: shiftWork(calendar, s.end, by2) }));
  await drag(tab, { x, y }, { x: x + 2 * PX_PER_DAY, y }, { hold: true });
  await assertDrawn(tab, SPLIT, shifted, 'while held, both segments move');
  await tab.mouse.up();
  await frames(tab);
  await assertDrawn(tab, SPLIT, shifted, 'after the drop');
  await check(tab, oracle((d) => d.update(SPLIT, segmentsPatch(shifted))), SPLIT, ['end', 'segments', 'start']);
  await tab.close();
});

test('the first segment dragged before its predecessor ends is pushed back with the task; the ghost shows the segments', { skip }, async () => {
  const tab = await open();
  const [from, to] = by(await box(segment(tab, SPLIT, 0), 'S1'), -2 * PX_PER_DAY);
  await drag(tab, from, to, { hold: true });
  const start = calendar.next(roundTo(DAY, S1.start - 2 * 1440));
  const dropped = [{ start, end: calendar.add(start, work(S1)) }, S2];
  const want = oracle((d) => d.update(SPLIT, segmentsPatch(dropped)));
  const placed = want.find((r) => r.id === SPLIT).segments;
  assert.equal(placed[0].start, S1.start, 't7 (FS) holds t13 at 11-17 8:00');
  assert.ok(placed[1].start > S2.start, 'the wider gap pushes S2 later');
  await tab.waitForFunction((id) => document.querySelectorAll(`.fs-gantt-ghost[data-id="${id}"]`).length === 2, SPLIT);
  const ghosts = await tab.evaluate(([id, placed]) => ({
    drawn: [...document.querySelectorAll(`.fs-gantt-ghost[data-id="${id}"]`)].map((e) => [parseFloat(e.style.left), parseFloat(e.style.left) + parseFloat(e.style.width)]),
    want: placed.map((s) => [window.gantt.xOf(s.start), window.gantt.xOf(s.end)]),
  }), [SPLIT, placed]);
  ghosts.drawn.forEach(([a, b], k) => assert.ok(Math.abs(a - ghosts.want[k][0]) <= 1 && Math.abs(b - ghosts.want[k][1]) <= 1, `ghost ${k + 1} at the engine segment`));
  await tab.mouse.up();
  await check(tab, want, SPLIT, ['end', 'segments']);
  await tab.close();
});

test('a segment of one of several selected tasks moves the selection, the split task as one block', { skip }, async () => {
  const tab = await open();
  await tab.locator(`.fs-gantt-bar[data-id="${PLAIN}"]`).click();
  await segment(tab, SPLIT, 0).click({ modifiers: ['ControlOrMeta'] });
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bar[data-selected]')].map((b) => b.dataset.id)), [SPLIT, PLAIN]);
  await tab.evaluate(() => (window.txs = []));
  const [from, to] = by(await box(segment(tab, SPLIT, 1), 'S2'), PX_PER_DAY);
  await drag(tab, from, to);
  const t = byId.get(SPLIT);
  const by1 = calendar.workBetween(t.start, calendar.next(roundTo(DAY, t.start + 1440)));
  const shift = (s) => ({ start: shiftWork(calendar, s.start, by1), end: shiftWork(calendar, s.end, by1) });
  const p = byId.get(PLAIN);
  const want = oracle((d) => {
    d.update(SPLIT, segmentsPatch([S1, S2].map(shift)));
    d.update(PLAIN, shift(p));
  });
  await check(tab, want, SPLIT, ['end', 'segments', 'start']);
  await tab.close();
});

test('a double click splits a task at the snapped time, pushing the rear one day; on the gap line it joins', { skip }, async () => {
  const tab = await open();
  const p = byId.get(PLAIN);
  // Just after 11-19 00:00, which snaps to 11-19 8:00: the rear part (11-19 and 11-20) moves to 11-20 and 11-23.
  const cut = p.start + 2 * 1440;
  const x = await tab.evaluate((t) => window.gantt.xOf(t) + 3, cut - 480);
  const bar = await box(tab.locator(`.fs-gantt-bar[data-id="${PLAIN}"]`), 't14');
  const left = await tab.evaluate(() => document.querySelector('.fs-gantt-right').getBoundingClientRect().left - document.querySelector('.fs-gantt-right').scrollLeft);
  await tab.mouse.dblclick(left + x, bar.y + bar.height / 2);
  const front = { start: p.start, end: calendar.previous(cut) };
  const rear = { start: cut + 1440, end: calendar.add(cut + 1440, calendar.workBetween(cut, p.end)) };
  const split = oracle((d) => d.update(PLAIN, segmentsPatch([front, rear])));
  await frames(tab);
  await assertDrawn(tab, PLAIN, [front, rear], 'split');
  await check(tab, split, PLAIN, ['end', 'segments']);

  await tab.evaluate(() => (window.txs = []));
  const s1 = await box(segment(tab, SPLIT, 0), 'S1');
  const s2 = await box(segment(tab, SPLIT, 1), 'S2');
  await tab.mouse.dblclick((s1.x + s1.width + s2.x) / 2, s1.y + s1.height / 2);
  const joined = [{ start: S1.start, end: calendar.add(S1.end, work(S2)) }];
  await check(tab, oracle((d) => d.update(SPLIT, segmentsPatch(joined))), SPLIT, ['end', 'segments']);

  await tab.evaluate(() => (window.txs = []));
  const first = await box(segment(tab, SPLIT, 0), 'S1');
  await tab.mouse.dblclick(first.x + 2, first.y + first.height / 2);
  assert.equal((await tab.locator('.fs-gantt-live').textContent()).replaceAll('\u200B', ''), 'Not split: Mark fuel stops has no work on one side of that time');
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'a cut at the start writes nothing');
  await tab.close();
});

test('the progress handle of a split task sits at its fill end and sets progress by segment work', { skip }, async () => {
  const tab = await open();
  const t = byId.get(SPLIT);
  const s1 = await box(segment(tab, SPLIT, 0), 'S1');
  const s2 = await box(segment(tab, SPLIT, 1), 'S2');
  await tab.mouse.move(s1.x + s1.width / 2, s1.y + s1.height / 2);
  const g = await box(tab.locator('.fs-gantt-grip:not([hidden])'), 'progress handle shown');
  const done = t.progress * (work(S1) + work(S2));
  assert.ok(Math.abs(g.x + g.width / 2 - (s1.x + (s1.width * done) / work(S1))) <= 1.5, 'handle at the end of the fill, in S1');
  // In the gap the share is S1's work over the total.
  await drag(tab, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, { x: (s1.x + s1.width + s2.x) / 2, y: g.y + g.height / 2 });
  const share = Math.round((work(S1) / (work(S1) + work(S2))) * 100) / 100;
  await check(tab, oracle((d) => d.update(SPLIT, { progress: share })), SPLIT, ['progress']);
  await tab.close();
});

test('a drag of a task bar with a split task selected moves the split task as one block, its segments and its valued fields', { skip }, async () => {
  const tab = await open();
  await segment(tab, SPLIT, 0).click();
  await tab.locator(`.fs-gantt-bar[data-id="${PLAIN}"]`).click({ modifiers: ['ControlOrMeta'] });
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bar[data-selected]')].map((b) => b.dataset.id)), [SPLIT, PLAIN]);
  await tab.evaluate(() => (window.txs = []));
  const [from, to] = by(await box(tab.locator(`.fs-gantt-bar[data-id="${PLAIN}"]`), 't14'), PX_PER_DAY);
  await drag(tab, from, to);
  // One day of work later: a start (a working minute) moves to the next working minute, an end to the last before.
  const p = byId.get(PLAIN);
  const w = calendar.workBetween(p.start, nextStart(p.start));
  const want = oracle((d) => {
    d.update(PLAIN, { start: calendar.next(calendar.add(p.start, w)), end: calendar.previous(calendar.add(p.end, w)) });
    d.update(SPLIT, segmentsPatch([S1, S2].map((s) => ({ start: calendar.next(calendar.add(s.start, w)), end: calendar.previous(calendar.add(s.end, w)) }))));
  });
  await check(tab, want, PLAIN, ['end', 'start'], { [SPLIT]: ['end', 'segments', 'start'] });
  await tab.close();
});

// Keyboard. An arrow key moves an edge to the next day with work: a start to its first working minute, an end to its last.
const dayOf = (t) => t - (t % 1440);
const nextStart = (t) => calendar.next(dayOf(t) + 1440);
const nextEnd = (t) => calendar.previous(dayOf(nextStart(t)) + 1440);
/** The live text without the zero-width space a repeat carries (`announce`; see `live-region.test.mjs`). */
const live = async (tab) => (await tab.locator('.fs-gantt-live').textContent()).replaceAll('\u200B', '');
/** The focused element: its class, its task, and its accessible name. */
const active = (tab) =>
  tab.evaluate(() => {
    const a = document.activeElement;
    return { cls: a.className, id: a.dataset.id ?? a.parentElement?.dataset.id ?? null, label: a.getAttribute('aria-label') };
  });
const segmentName = (k, n, p) => `Segment ${k} of ${n}, start ${formatMinute(p.start)}, end ${formatMinute(p.end)}, duration ${formatWorkDuration(work(p))}`;
const onSegment = (k, n, p) => ({ cls: 'fs-gantt-segment', id: SPLIT, label: segmentName(k, n, p) });
const onBar = async (tab, id) => ({ cls: 'fs-gantt-bar', id, label: await tab.locator(`.fs-gantt-bar[data-id="${id}"]`).getAttribute('aria-label') });
async function press(tab, ...keys) {
  for (const k of keys) await tab.keyboard.press(k);
}
async function focusSplit(tab, ...keys) {
  await tab.evaluate((id) => window.gantt.focusBar(id), SPLIT);
  await press(tab, ...keys);
}

test('] and [ step focus through the whole bar and each segment as a ring and announce nothing; one tab stop stays', { skip }, async () => {
  const tab = await open();
  await focusSplit(tab);
  const quiet = await live(tab);
  const bar = await onBar(tab, SPLIT);
  const seen = [];
  for (const key of [']', ']', ']', '[', '[', '[']) {
    await tab.keyboard.press(key);
    seen.push(await active(tab));
  }
  assert.deepEqual(seen, [onSegment(1, 2, S1), onSegment(2, 2, S2), bar, onSegment(2, 2, S2), onSegment(1, 2, S1), bar]);
  assert.equal(await live(tab), quiet, 'focus names the segment; the live region says nothing');
  await press(tab, ']');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-gantt-layer [tabindex="0"]').length), 1, 'one tab stop');
  await tab.close();
});

test('+ on a focused later segment zooms with that segment\'s start in place, not its task\'s', { skip }, async () => {
  const tab = await open();
  await focusSplit(tab, ']', ']');
  assert.deepEqual(await active(tab), onSegment(2, 2, S2));
  const left = () => tab.evaluate(() => document.activeElement.getBoundingClientRect().left);
  const before = await left();
  await tab.keyboard.press('+');
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.gantt.getZoom()), 'hour');
  assert.deepEqual(await active(tab), onSegment(2, 2, S2), 'the segment keeps focus');
  const now = await left();
  assert.ok(Math.abs(now - before) <= 1, `the segment start stays at ${before}, is at ${now}`);
  await tab.close();
});

test('on a focused segment, ArrowUp, ArrowDown, ArrowLeft, Space, L and P act on its task as on the whole bar', { skip }, async () => {
  const tab = await open();
  const v0 = await tab.evaluate(() => window.store.version);
  await focusSplit(tab, ']', ' ');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bar[data-selected]')].map((b) => b.dataset.id)), [SPLIT], 'Space selects the task');
  await press(tab, 'ArrowDown');
  assert.deepEqual(await active(tab), await onBar(tab, PLAIN), 'ArrowDown goes to the next bar');
  await press(tab, 'ArrowUp', ']', 'ArrowUp');
  assert.equal((await active(tab)).id, 'p0.1', 'ArrowUp from a segment goes to the bar above, its phase');
  await focusSplit(tab, ']', 'ArrowLeft');
  assert.equal(await tab.evaluate(() => document.activeElement.closest('[role=row]')?.querySelector('.fs-grid-toggle')?.nextSibling?.textContent), byId.get(SPLIT).name, 'ArrowLeft goes to the task row in the grid');
  await focusSplit(tab, ']', 'l');
  assert.match(await live(tab), /^Linking from Mark fuel stops\. /);
  await press(tab, 'Escape');
  await focusSplit(tab, ']', ']', 'p');
  assert.match(await live(tab), /^Changing progress of Mark fuel stops, /);
  await press(tab, 'Escape');
  assert.equal(await tab.evaluate(() => window.store.version), v0, 'nothing written');
  await tab.close();
});

test('Enter on a segment moves it alone by arrow keys, its bar drawn at each step; Enter saves its segments', { skip }, async () => {
  const tab = await open();
  await focusSplit(tab, ']', ']', 'Enter');
  assert.match(await live(tab), /^Moving Mark fuel stops\. /);
  await press(tab, 'ArrowRight');
  const start = nextStart(S2.start);
  const moved = { start, end: calendar.add(start, work(S2)) };
  await assertDrawn(tab, SPLIT, [S1, moved], 'in move mode');
  assert.ok((await live(tab)).startsWith(`start ${formatMinute(moved.start)}, end ${formatMinute(moved.end)}`), 'the step names the segment dates');
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'nothing written before Enter');
  await press(tab, 'Enter');
  await frames(tab);
  await assertDrawn(tab, SPLIT, [S1, moved], 'saved');
  assert.match(await live(tab), /^Saved Mark fuel stops, /);
  await check(tab, oracle((d) => d.update(SPLIT, segmentsPatch([S1, moved]))), SPLIT, ['end', 'segments']);
  await tab.close();
});

test('a segment stepped into its neighbor stops there merged; one step back parts them again', { skip }, async () => {
  const tab = await open();
  const merged = [{ start: calendar.add(S2.start, -work(S1)), end: S2.end }];
  await focusSplit(tab, ']', 'Enter', 'ArrowRight', 'ArrowRight', 'ArrowRight');
  await assertDrawn(tab, SPLIT, merged, 'stopped at S2 and merged');
  await press(tab, 'ArrowLeft');
  await assertDrawn(tab, SPLIT, [S1, S2], 'one step back');
  await press(tab, 'Enter');
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'back where it was: nothing written');
  await focusSplit(tab, ']', 'Enter', 'ArrowRight', 'ArrowRight', 'Enter');
  await frames(tab);
  assert.deepEqual(await active(tab), await onBar(tab, SPLIT), 'the merged segment hands focus to the bar');
  await check(tab, oracle((d) => d.update(SPLIT, segmentsPatch(merged))), SPLIT, ['segments', 'start']);
  await tab.close();
});

test('in segment move mode Shift+Arrow resizes its end and Alt+Arrow its start', { skip }, async () => {
  const tab = await open();
  const one = async (keys, segments, changed) => {
    await tab.evaluate(() => (window.txs = []));
    await focusSplit(tab, ']', ']', 'Enter', ...keys);
    await assertDrawn(tab, SPLIT, segments, keys.join());
    await press(tab, 'Enter');
    await check(tab, oracle((d) => d.update(SPLIT, segmentsPatch(segments))), SPLIT, changed);
  };
  await one(['Shift+ArrowRight'], [S1, { start: S2.start, end: nextEnd(S2.end) }], ['duration', 'end', 'segments']);
  // S2 starts after lunch, so the first step left is that day's first working minute.
  await one(['Alt+ArrowLeft'], [S1, { start: calendar.next(dayOf(S2.start)), end: S2.end }], ['duration', 'segments']);
  await tab.close();
});

test('Enter on the whole bar moves every segment; Shift+Arrow then resizes the last segment from there, Alt+Arrow the first', { skip }, async () => {
  const tab = await open();
  const t = byId.get(SPLIT);
  const w = calendar.workBetween(t.start, nextStart(t.start));
  const shifted = [S1, S2].map((s) => ({ start: calendar.next(calendar.add(s.start, w)), end: calendar.previous(calendar.add(s.end, w)) }));
  await focusSplit(tab, 'Enter', 'ArrowRight');
  await assertDrawn(tab, SPLIT, shifted, 'both segments move');
  await press(tab, 'Shift+ArrowRight');
  // 11-26 is a holiday: the end steps from 11-25 to 11-27.
  const resized = [shifted[0], { start: shifted[1].start, end: nextEnd(shifted[1].end) }];
  await assertDrawn(tab, SPLIT, resized, 'then the last segment end');
  await press(tab, 'Enter');
  await check(tab, oracle((d) => d.update(SPLIT, segmentsPatch(resized))), SPLIT, ['duration', 'end', 'segments', 'start']);

  await tab.evaluate(() => (window.txs = []));
  await focusSplit(tab, 'Enter', 'Alt+ArrowRight', 'Enter');
  await check(tab, oracle((d) => d.update(SPLIT, segmentsPatch([{ start: nextStart(S1.start), end: S1.end }, S2]))), SPLIT, ['duration', 'segments', 'start']);
  await tab.close();
});

test('S splits a segment or a plain task near the middle of its work, pushing the rear a day; J joins a segment with its neighbor', { skip }, async () => {
  const tab = await open();
  const cutOf = (p) => {
    const mid = calendar.add(p.start, Math.round(work(p) / 2));
    const day = dayOf(mid);
    return calendar.next(mid - day < day + 1440 - mid ? day : day + 1440);
  };
  const split = (p) => {
    const cut = cutOf(p);
    const rear = nextStart(cut);
    return [{ start: p.start, end: calendar.previous(cut) }, { start: rear, end: calendar.add(rear, calendar.workBetween(cut, p.end)) }];
  };
  const three = [S1, ...split(S2)];
  await focusSplit(tab, ']', ']', 's');
  await frames(tab);
  await assertDrawn(tab, SPLIT, three, 'S2 split in two');
  assert.deepEqual(await active(tab), onSegment(2, 3, three[1]), 'focus stays on the front part');
  await check(tab, oracle((d) => d.update(SPLIT, segmentsPatch(three))), SPLIT, ['end', 'segments']);

  const joined = [{ start: S1.start, end: calendar.add(S1.end, work(S2)) }];
  for (const keys of [[']', 'j'], [']', ']', 'j']]) {
    await tab.evaluate(() => (window.txs = []));
    await focusSplit(tab, ...keys);
    await frames(tab);
    assert.deepEqual(await active(tab), await onBar(tab, SPLIT), `${keys.join(' ')}: one segment left, focus on the bar`);
    await check(tab, oracle((d) => d.update(SPLIT, segmentsPatch(joined))), SPLIT, ['end', 'segments']);
  }

  await tab.evaluate(() => (window.txs = []));
  await focusSplit(tab, 's', 'j');
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'S and J on the whole bar of a split task do nothing');

  const p = byId.get(PLAIN);
  await tab.evaluate((id) => window.gantt.focusBar(id), PLAIN);
  await press(tab, 's');
  await frames(tab);
  const parts = split(p);
  await assertDrawn(tab, PLAIN, parts, 't14 split');
  assert.deepEqual(await active(tab), await onBar(tab, PLAIN), 'the bar keeps focus in its new group');
  await check(tab, oracle((d) => d.update(PLAIN, segmentsPatch(parts))), PLAIN, ['end', 'segments']);
  await tab.close();
});

test('a keyboard edit of a task whose segment list holds unreadable elements keeps them where they were', { skip }, async () => {
  const tab = await open();
  // A string, and an element without an end, around S1: neither is read, and a write leaves both in place.
  const raw = ['tbd', S1, { start: S1.end, end: null, note: 'tentative' }, S2];
  const mixed = (d) => d.update(SPLIT, { segments: raw });
  await tab.evaluate(([id, segments]) => {
    window.store.transact((d) => d.update(id, { segments }));
    window.txs = [];
  }, [SPLIT, raw]);
  const before = oracle(mixed);
  assert.deepEqual(differing(await records(tab), before), [], 'the list is stored as written');
  await frames(tab);
  await assertDrawn(tab, SPLIT, [S1, S2], 'only the readable elements draw');

  // A move and then an end resize of S2 in one edit, so the sources compose over the list read with the unreadable elements.
  await focusSplit(tab, ']', ']', 'Enter', 'ArrowRight', 'Shift+ArrowRight');
  const start = nextStart(S2.start);
  // The moved end falls at noon, so the first step right is that day's last working minute.
  const moved = { start, end: calendar.previous(dayOf(calendar.add(start, work(S2))) + 1440) };
  await assertDrawn(tab, SPLIT, [S1, moved], 'moved, then resized');
  await press(tab, 'Enter');
  await frames(tab);
  assert.deepEqual((await tab.evaluate((id) => window.store.get(id), SPLIT)).segments, [raw[0], S1, raw[2], moved], 'unreadable elements stay in place');
  await check(tab, oracle(mixed, (d) => d.update(SPLIT, { ...segmentsPatch([S1, moved]), segments: [raw[0], S1, raw[2], moved] })), SPLIT, ['duration', 'end', 'segments'], {}, before);
  await tab.close();
});

test('Enter on a segment of one of several selected tasks moves the selection, the split task as one block', { skip }, async () => {
  const tab = await open();
  await tab.evaluate((id) => window.gantt.focusBar(id), PLAIN);
  await press(tab, ' ', 'ArrowUp', ']', ' ');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bar[data-selected]')].map((b) => b.dataset.id)), [SPLIT, PLAIN]);
  await press(tab, 'Enter', 'ArrowRight', 'Enter');
  const t = byId.get(SPLIT);
  const w = calendar.workBetween(t.start, nextStart(t.start));
  const shift = (s) => ({ start: calendar.next(calendar.add(s.start, w)), end: calendar.previous(calendar.add(s.end, w)) });
  const want = oracle((d) => {
    d.update(SPLIT, segmentsPatch([S1, S2].map(shift)));
    d.update(PLAIN, shift(byId.get(PLAIN)));
  });
  await check(tab, want, SPLIT, ['end', 'segments', 'start'], { [PLAIN]: ['end', 'start'] });
  await tab.close();
});

test('P on the whole bar changes the progress of a split task', { skip }, async () => {
  const tab = await open();
  await focusSplit(tab, 'p', 'ArrowRight', 'Enter');
  const progress = Math.round((byId.get(SPLIT).progress + 0.1) * 100) / 100;
  assert.equal(await live(tab), `Saved Mark fuel stops, progress ${Math.round(progress * 100)}%`);
  await check(tab, oracle((d) => d.update(SPLIT, { progress })), SPLIT, ['progress']);
  await tab.close();
});

test('Escape or focus leaving cancels a segment move, merged or not, and Escape cancels a held segment drag: the bars go back, nothing written', { skip }, async () => {
  const tab = await open();
  const unchanged = async (why) => {
    await frames(tab);
    await assertDrawn(tab, SPLIT, [S1, S2], why);
    assert.deepEqual(await tab.evaluate(() => window.txs), [], `${why}: nothing written`);
  };
  // Two steps right: S1 stops at S2 and merges with it (one step already reaches it).
  await focusSplit(tab, ']', 'Enter', 'ArrowRight', 'ArrowRight');
  await assertDrawn(tab, SPLIT, [{ start: calendar.add(S2.start, -work(S1)), end: S2.end }], 'merged');
  await press(tab, 'Escape');
  assert.equal(await live(tab), 'Cancelled, Mark fuel stops unchanged');
  assert.deepEqual(await active(tab), onSegment(1, 2, S1), 'focus is back on the segment');
  await unchanged('Escape when merged');

  // Mon 11-16 and Fri 11-13: two steps left, still two segments.
  const left = { start: S1.start - 4 * 1440, end: calendar.add(S1.start - 4 * 1440, work(S1)) };
  await focusSplit(tab, ']', 'Enter', 'ArrowLeft', 'ArrowLeft');
  await assertDrawn(tab, SPLIT, [left, S2], 'two steps left');
  await press(tab, 'Escape');
  assert.equal(await live(tab), 'Cancelled, Mark fuel stops unchanged');
  assert.deepEqual(await active(tab), onSegment(1, 2, S1), 'focus stays on the segment');
  await unchanged('Escape');

  await focusSplit(tab, ']', 'Enter', 'ArrowRight', 'ArrowRight', 'Tab');
  assert.equal(await tab.evaluate(() => document.activeElement.closest('.fs-gantt-layer')), null, 'Tab leaves the bars');
  assert.equal(await live(tab), 'Cancelled, Mark fuel stops unchanged');
  await unchanged('focus left');

  const [from, to] = by(await box(segment(tab, SPLIT, 1), 'S2'), 2 * PX_PER_DAY);
  await drag(tab, from, to, { hold: true });
  const held = await drawnAt(tab, SPLIT, [S2]);
  assert.ok(held.drawn[1][0] - held.want[0][0] > PX_PER_DAY, 'S2 follows the pointer while held');
  await press(tab, 'Escape');
  assert.equal(await live(tab), 'Cancelled, Mark fuel stops unchanged');
  await unchanged('Escape while held');
  await tab.mouse.up();
  await unchanged('release after Escape');
  await tab.close();
});

test('S on a one-day task, a one-day segment, or a segment whose middle snaps to its start says it cannot split and writes nothing', { skip }, async () => {
  const tab = await open();
  const refused = async (name, why) => {
    const text = `Not split: ${name} has no work on one side of that time`;
    assert.equal(await live(tab), text, why);
    assert.equal(await tab.locator('.fs-gantt-badge:not([hidden])').textContent(), text, `${why}: the badge beside the bar`);
    assert.deepEqual(await tab.evaluate(() => window.txs), [], `${why}: nothing written`);
  };
  const day = tasks.find((t) => t.kind === 'task' && !t.segments && t.duration === 480 && t.start % 1440 === 480);
  await tab.evaluate((id) => window.gantt.focusBar(id), day.id);
  await press(tab, 's');
  await refused(day.name, `one-day task ${day.id}`);
  assert.equal(await tab.locator(`.fs-gantt-group[data-id="${day.id}"]`).count(), 0, `${day.id} is still not split`);

  const days = tasks.find((t) => t.segments?.length === 2 && t.segments.every((s) => s.end - s.start === 540 && s.start % 1440 === 480));
  assert.ok(days, 'a split task of two one-day segments');
  await tab.evaluate((id) => window.gantt.focusBar(id), days.id);
  await press(tab, ']', 's');
  await refused(days.name, `one-day segment of ${days.id}`);
  await assertDrawn(tab, days.id, days.segments, `${days.id} keeps its segments`);

  // S1 cut to its first morning: its middle, 10:00, snaps back to 08:00, the segment start.
  const morning = [{ start: S1.start, end: S1.start + 240 }, S2];
  await tab.evaluate(([id, segments]) => {
    window.store.transact((d) => d.update(id, { segments }), { origin: 'load' });
    window.txs = [];
  }, [SPLIT, morning]);
  await frames(tab);
  await focusSplit(tab, ']', 's');
  await refused('Mark fuel stops', 'a cut at the segment start');
  await assertDrawn(tab, SPLIT, morning, 'the segments stay');
  await tab.close();
});

/** Writes `segments` to the split task as a load and, before the next frame, presses `key` on the focused element. */
const keyAfterWrite = (tab, segments, key) =>
  tab.evaluate(([id, segments, key]) => {
    window.store.transact((d) => d.update(id, (r) => (segments ? { ...r, segments } : (({ segments, ...rest }) => rest)(r))), { origin: 'load' });
    window.txs = [];
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  }, [SPLIT, segments, key]);

test('a key pressed in the frame of a store change acts on the changed task', { skip }, async () => {
  const tab = await open();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  // S1 cut to its first morning cannot split, as above, though the S1 still drawn could.
  await focusSplit(tab, ']');
  await keyAfterWrite(tab, [{ start: S1.start, end: S1.start + 240 }, S2], 's');
  assert.equal(await live(tab), 'Not split: Mark fuel stops has no work on one side of that time', 'S reads the written segment');
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'S writes nothing');
  await tab.close();

  // The focused second segment is gone once the task is no longer split: S has nothing to split.
  const again = await open();
  again.on('pageerror', (e) => errors.push(e.message));
  await focusSplit(again, ']', ']');
  await keyAfterWrite(again, null, 's');
  await frames(again);
  assert.deepEqual(await again.evaluate(() => window.txs), [], 'S on a removed segment writes nothing');
  assert.deepEqual(errors, []);
  await again.close();
});

test('S, J and a double click do nothing on a summary, a milestone or a task with only a start, nor S and J on the whole bar of a split task', { skip }, async () => {
  const tab = await open();
  await tab.evaluate((id) => {
    window.store.transact((d) => d.update(id, ({ end, duration, ...r }) => r), { origin: 'load' });
    window.txs = [];
  }, PLAIN);
  await frames(tab);
  assert.equal(await tab.locator(`.fs-gantt-bar[data-id="${PLAIN}"]`).getAttribute('data-single'), 'start', `${PLAIN} has only a start`);
  const quiet = await live(tab);
  const { parent } = byId.get(SPLIT);
  const milestone = tasks.find((t) => t.kind === 'milestone' && t.parent === parent);
  for (const id of [parent, milestone.id, PLAIN]) {
    await tab.evaluate((id) => window.gantt.focusBar(id), id);
    await press(tab, 's', 'j');
    const b = await box(tab.locator(`.fs-gantt-bar[data-id="${id}"]`), `${id} on screen`);
    await tab.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
    await frames(tab);
    assert.equal(await tab.locator(`.fs-gantt-group[data-id="${id}"]`).count(), 0, `${id} is not split`);
    assert.deepEqual(await tab.evaluate(() => window.txs), [], `${id}: nothing written`);
    assert.equal(await live(tab), quiet, `${id}: nothing said`);
  }
  await focusSplit(tab, 's', 'j');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.txs), [], 'S and J on the whole bar write nothing');
  await assertDrawn(tab, SPLIT, [S1, S2], 'the split task as it was');
  await tab.close();
});

test('a dragged segment of a list of ISO elements rewrites that element alone in its notation, the others raw; date-only elements stay dates', { skip }, async () => {
  const fixture = await serve(fixtureDist('gantt-fixture', { config: true }));
  try {
    // P's second segment, Thu-Fri 11-05 to 06, one day later: Fri 11-06 to Mon 11-09.
    const cases = {
      segments: { segment: { start: '2026-11-06T08:00Z', end: '2026-11-09T17:00Z' }, end: '2026-11-09T17:00:00+00:00' },
      segmentdays: { segment: { start: '2026-11-06', end: '2026-11-09' }, end: '2026-11-09' },
    };
    for (const [name, want] of Object.entries(cases)) {
      const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
      const errors = [];
      tab.on('pageerror', (e) => errors.push(e.message));
      await tab.goto(`http://127.0.0.1:${fixture.address().port}/index.html?case=${name}`);
      await tab.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt-group[data-id="P"]') && !document.querySelector('.fs-gantt-right[aria-busy]'));
      const loaded = await tab.evaluate(() => {
        window.txs = [];
        window.store.subscribe((tx) => window.txs.push(tx.changes.map((c) => ({ id: c.id, keys: Object.keys({ ...c.before, ...c.after }).filter((k) => JSON.stringify(c.before?.[k]) !== JSON.stringify(c.after?.[k])).sort() }))));
        return window.store.get('P');
      });
      assert.deepEqual([loaded.start, loaded.end, loaded.segments], [SEGMENTS[name].start, SEGMENTS[name].end, SEGMENTS[name].segments], `${name}: the page holds the fixture`);
      const [from, to] = by(await box(segment(tab, 'P', 1), `${name}: second segment on screen`), PX_PER_DAY);
      await drag(tab, from, to);
      await frames(tab);
      const saved = await tab.evaluate(() => window.store.get('P'));
      assert.deepEqual(saved, { ...loaded, end: want.end, segments: [loaded.segments[0], want.segment] }, `${name}: the moved element and the end field rewritten in their notation, nothing else`);
      assert.deepEqual(await tab.evaluate(() => window.txs), [[{ id: 'P', keys: ['end', 'segments'] }]], `${name}: one transaction`);
      await tab.evaluate(() => window.store.undo());
      assert.deepEqual(await tab.evaluate(() => window.store.get('P')), loaded, `${name}: one undo restores the raw list`);
      assert.deepEqual(errors, [], name);
      await tab.close();
    }
  } finally {
    fixture.close();
  }
});
