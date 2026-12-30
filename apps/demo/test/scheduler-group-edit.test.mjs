// Editing several selected events at once on scheduler.html: a move of one of them takes the rest by the same time
// shift, a delete takes them all, and both are one transaction and one undo step. The rules: a read-only member is
// left behind and the rest still go, a read-only held event moves nothing, `canDrop`, `blocked` and `refuseOverlap`
// refuse the whole group and name the member they refused, `refuseOverlap` weighs the group where it lands and not
// where it was, the scope of a repeating member is asked once, and the live region says how many events went.
// Fixtures are added through the page's store on `?events=0`, in the anchor week of Monday 2026-03-16. Builds the
// demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';

const skip = browserSkip();
const HOUR = 3_600_000;
const DAY = 86_400_000;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;

/** Three timed events on the Monday, an hour apart, plus a daily series on the Tuesday. */
const FIXTURE = [
  { id: 'a', title: 'Alpha', start: at(0, 9), end: at(0, 10) },
  { id: 'b', title: 'Beta', start: at(0, 11), end: at(0, 12) },
  { id: 'c', title: 'Gamma', start: at(0, 13), end: at(0, 14) },
  { id: 'r', title: 'Repeat', start: at(1, 9), end: at(1, 10), rrule: 'FREQ=DAILY' },
];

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

async function open(search = '', records = FIXTURE) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  tab.errors = errors;
  await tab.goto(`${base}/scheduler.html?events=0&view=week${search}`);
  await tab.waitForFunction(() => window.scheduler && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate((rs) => void window.store.transact((d) => rs.forEach((r) => d.add(r))), records);
  await frames(tab);
  return tab;
}

const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

const live = (tab) => tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent);
/** The start of every fixture record now, by id. */
const starts = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id).start])));
/** The ids of the boxes the gesture dims as the ones it would move. */
const dimmed = (tab) => tab.evaluate(() => [...new Set([...document.querySelectorAll('.fs-sched-ev[data-held]')].map((e) => e.dataset.key.split('@')[0]))].sort());
const transactions = (tab) => tab.evaluate(() => window.txLog.length);
/**
 * Focuses the box of `id`, selects `ids`, then picks `id` up for a keyboard move. Focus comes first because a plain
 * click on a box replaces the selection with that one record; `setSelection` after it is what a checkbox list or a
 * rubber band in an app would leave behind.
 */
async function pick(tab, ids, id) {
  await tab.focus(`.fs-sched-ev[data-key^="${id}@"]`);
  await tab.evaluate((x) => window.scheduler.setSelection(x), ids);
  await frames(tab);
}
async function hold(tab, ids, id) {
  await pick(tab, ids, id);
  await tab.keyboard.press('Enter');
}

test('a keyboard move of one of several selected events shifts them all by the same time, in one transaction', { skip }, async () => {
  const tab = await open();
  const before = await starts(tab);
  const was = await transactions(tab);
  await hold(tab, ['a', 'b', 'c'], 'a');
  assert.deepEqual(await dimmed(tab), ['a', 'b', 'c'], 'all three are dimmed as the ones that would move');
  assert.match(await live(tab), /^Moving Alpha and 2 more\./, 'the pick-up says how many it holds');
  // One step down the time grid is one snap, the same shift for every member.
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const now = await starts(tab);
  const shift = now.a - before.a;
  assert.ok(shift > 0, `the held event moved, by ${shift}`);
  assert.deepEqual([now.b - before.b, now.c - before.c], [shift, shift], 'the other two took the same shift');
  assert.equal(now.r, before.r, 'an event outside the selection stayed');
  assert.equal(await transactions(tab), was + 1, 'one transaction, so one undo step');
  assert.match(await live(tab), /Alpha and 2 more/, 'the live region says how many went');
  await close(tab);
});

test('one undo puts the whole group back', { skip }, async () => {
  const tab = await open();
  const before = await starts(tab);
  await hold(tab, ['a', 'b', 'c'], 'a');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.notEqual((await starts(tab)).a, before.a, 'the group moved');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(await starts(tab), before, 'one undo put all three back');
  await close(tab);
});

test('a move of an event that is not in the selection takes nothing else', { skip }, async () => {
  const tab = await open();
  const before = await starts(tab);
  await hold(tab, ['b', 'c'], 'a');
  assert.deepEqual(await dimmed(tab), ['a'], 'only the held event is dimmed');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const now = await starts(tab);
  assert.notEqual(now.a, before.a, 'the held event moved');
  assert.deepEqual([now.b, now.c], [before.b, before.c], 'the selected ones stayed');
  assert.doesNotMatch(await live(tab), /more/, 'the announcement names one event');
  await close(tab);
});

test('a resize takes only the event it holds, as the Gantt does', { skip }, async () => {
  const tab = await open();
  const before = await starts(tab);
  await hold(tab, ['a', 'b', 'c'], 'a');
  // Shift turns the keyboard move into a resize of the end.
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const now = await starts(tab);
  assert.deepEqual([now.a, now.b, now.c], [before.a, before.b, before.c], 'no start moved');
  assert.ok((await tab.evaluate(() => window.store.get('a').end)) > FIXTURE[0].end, 'the held event grew');
  assert.equal(await tab.evaluate(() => window.store.get('b').end), FIXTURE[1].end, 'the others kept their length');
  await close(tab);
});

test('a read-only member stays behind and the rest still move', { skip }, async () => {
  // `?lock=c` marks that one record read-only through the `readOnly` option.
  const tab = await open('&lock=c');
  const before = await starts(tab);
  await hold(tab, ['a', 'b', 'c'], 'a');
  assert.deepEqual(await dimmed(tab), ['a', 'b'], 'the locked event is not dimmed');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const now = await starts(tab);
  assert.ok(now.a !== before.a && now.b - before.b === now.a - before.a, 'the two that may move went together');
  assert.equal(now.c, before.c, 'the locked one stayed');
  assert.match(await live(tab), /Alpha and 1 more/, 'the count leaves out the one left behind');
  await close(tab);
});

test('a read-only held event moves nothing, as a single move of it does', { skip }, async () => {
  const tab = await open('&lock=a');
  const before = await starts(tab);
  await pick(tab, ['a', 'b', 'c'], 'a');
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /read.only|locked/i, 'it said the event is read-only');
  assert.deepEqual(await starts(tab), before, 'nothing moved');
  await close(tab);
});

test('canDrop refuses the whole group and names the member it refused', { skip }, async () => {
  // `?nodrop=b` answers false for that record at any place.
  const tab = await open('&nodrop=b');
  const before = await starts(tab);
  const was = await transactions(tab);
  await hold(tab, ['a', 'b', 'c'], 'a');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual(await starts(tab), before, 'no member moved');
  assert.equal(await transactions(tab), was, 'nothing was written');
  assert.match(await live(tab), /Beta/, 'the refusal names the member that was refused');
  await close(tab);
});

test('the scope of a repeating member is asked once, and the group goes in one transaction', { skip }, async () => {
  const tab = await open();
  const was = await transactions(tab);
  await hold(tab, ['a', 'r'], 'a');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('dialog[open]').length), 1, 'one scope dialog for the group');
  await tab.click('dialog[open] button:text-is("Only this event")');
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelectorAll('dialog[open]').length), 0, 'it was asked once');
  assert.equal(await transactions(tab), was + 1, 'one transaction for the group');
  await close(tab);
});

test('Delete removes every selected event in one transaction', { skip }, async () => {
  const tab = await open();
  const was = await transactions(tab);
  await pick(tab, ['a', 'b', 'c'], 'a');
  await tab.keyboard.press('Delete');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.store.ids().sort()), ['r'], 'all three went');
  assert.equal(await transactions(tab), was + 1, 'one transaction, so one undo step');
  assert.match(await live(tab), /Alpha and 2 more/, 'the live region says how many went');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.store.ids().sort()), ['a', 'b', 'c', 'r'], 'one undo put them back');
  await close(tab);
});

test('Delete leaves a read-only member and removes the rest', { skip }, async () => {
  const tab = await open('&lock=c');
  await pick(tab, ['a', 'b', 'c'], 'a');
  await tab.keyboard.press('Delete');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.store.ids().sort()), ['c', 'r'], 'the locked one stayed');
  await close(tab);
});

test('refuseOverlap weighs the group where it lands, not where it was', { skip }, async () => {
  // Two events an hour apart on one person, moved together by one snap: they keep their distance, so the move that
  // would overlap their own old places is not refused.
  const paired = [
    { id: 'a', title: 'Alpha', start: at(0, 9), end: at(0, 10), assignees: [{ resource: 'p0' }] },
    { id: 'b', title: 'Beta', start: at(0, 10), end: at(0, 11), assignees: [{ resource: 'p0' }] },
  ];
  const tab = await open('&view=resource-day&resources=4&overlap=1', paired);
  const before = await starts(tab);
  await hold(tab, ['a', 'b'], 'a');
  // In the resource timeline the right arrow steps the move forward in time.
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const now = await starts(tab);
  const shift = now.a - before.a;
  assert.ok(shift > 0, 'the pair moved');
  assert.equal(now.b - before.b, shift, 'both took the same shift, so Beta did not land on Alpha');
  assert.doesNotMatch(await live(tab), /overlap/i, 'the group was not refused for overlapping itself');
  await close(tab);
});

/** The series, plus one occurrence of it detached into its own record (RECURRENCE-ID), as an edit of one instance leaves. */
const DETACHED = [
  { id: 'r', title: 'Repeat', start: at(1, 9), end: at(1, 10), rrule: 'FREQ=DAILY' },
  { id: 'x0', title: 'Repeat', start: at(2, 9.25), end: at(2, 10.25), rid: { series: 'r', start: at(2, 9) } },
];

test('an all-day member moves by whole days, so a move inside one day leaves it where it is', { skip }, async () => {
  const day = { id: 'd', title: 'Day', start: at(1), end: at(2), allDay: true };
  const tab = await open('', [FIXTURE[0], day]);
  const before = await starts(tab);
  await hold(tab, ['a', 'd'], 'a');
  // Two snap steps down the time grid: half an hour, which is no calendar day at all.
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const now = await starts(tab);
  assert.ok(now.a > before.a && now.a - before.a < DAY, 'the held timed event moved inside its day');
  assert.equal(now.d, before.d, 'the all-day event did not take the minutes');
  assert.equal(await tab.evaluate(() => window.store.get('d').end), day.end, 'and kept its end');
  await close(tab);
});

test('an all-day member takes the days a move across days crosses, and one undo puts both back', { skip }, async () => {
  const day = { id: 'd', title: 'Day', start: at(1), end: at(2), allDay: true };
  const tab = await open('', [FIXTURE[0], day]);
  const before = await starts(tab);
  await hold(tab, ['a', 'd'], 'a');
  // A left or right arrow in the time grid moves by a whole day.
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  await frames(tab);
  const now = await starts(tab);
  assert.deepEqual([now.a - before.a, now.d - before.d], [DAY, DAY], 'both moved one day');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(await starts(tab), before, 'one undo put both back');
  await close(tab);
});

test('a series and its own detached occurrence, deleted with All events, go once and leave nothing', { skip }, async () => {
  const tab = await open('', DETACHED);
  const was = await transactions(tab);
  await pick(tab, ['r', 'x0'], 'r');
  await tab.keyboard.press('Delete');
  await frames(tab);
  await tab.click('dialog[open] button:text-is("All events")');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.store.ids()), [], 'the series took its detached occurrence with it');
  assert.equal(await transactions(tab), was + 1, 'one transaction');
  // The series delete already carries the occurrence, so the count is what was really edited.
  assert.equal(await live(tab), 'Deleted Repeat', 'it counted one edit, not two');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.store.ids().sort()), ['r', 'x0'], 'one undo put both back');
  await close(tab);
});

test('a series and its own detached occurrence, deleted with Only this event, both leave the series', { skip }, async () => {
  const tab = await open('', DETACHED);
  await pick(tab, ['r', 'x0'], 'r');
  await tab.keyboard.press('Delete');
  await frames(tab);
  await tab.click('dialog[open] button:text-is("Only this event")');
  await frames(tab);
  const out = await tab.evaluate(() => ({ ids: window.store.ids().sort(), exdate: window.store.get('r')?.exdate ?? [] }));
  assert.deepEqual(out.ids, ['r'], 'the detached record went');
  // One exdate per member: the first instance the series drew, and the instance the detached record stood for.
  assert.equal(out.exdate.length, 2, `both instances are excluded, got ${JSON.stringify(out.exdate)}`);
  assert.match(await live(tab), /Repeat and 1 more/, 'two edits were counted');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => ({ ids: window.store.ids().sort(), exdate: window.store.get('r').exdate ?? [] })), { ids: ['r', 'x0'], exdate: [] }, 'one undo put both back');
  await close(tab);
});

test('a move of a series and its own detached occurrence with All events writes once and throws nothing', { skip }, async () => {
  const tab = await open('', DETACHED);
  const was = await transactions(tab);
  await hold(tab, ['r', 'x0'], 'r');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  await tab.click('dialog[open] button:text-is("All events")');
  await frames(tab);
  assert.equal(await transactions(tab), was + 1, 'one transaction');
  assert.ok((await tab.evaluate(() => window.store.get('r').start)) > DETACHED[0].start, 'the series moved');
  assert.equal(await live(tab), (await live(tab)).replace(/ and \d+ more/, ''), 'the count leaves out the occurrence the series carried');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.store.get('r').start), DETACHED[0].start, 'one undo put the series back');
  await close(tab);
});

for (const [scope, left] of [
  ['Only this event', 'the series keeps the instances neither member named'],
  ['This and following events', 'the series is cut before both'],
]) {
  test(`a delete of a series and its detached occurrence under ${scope} does not turn on which one is held`, { skip }, async () => {
    /** The store after deleting both, with `id` held. */
    const after = async (id) => {
      const tab = await open('', DETACHED);
      await pick(tab, ['r', 'x0'], id);
      await tab.keyboard.press('Delete');
      await frames(tab);
      await tab.click(`dialog[open] button:text-is("${scope}")`);
      await frames(tab);
      const out = await tab.evaluate(() => ({ ids: window.store.ids().sort(), r: window.store.get('r') ?? null, boxes: document.querySelectorAll('.fs-sched-ev').length }));
      await tab.evaluate(() => window.store.undo());
      await frames(tab);
      assert.deepEqual(await tab.evaluate(() => window.store.ids().sort()), ['r', 'x0'], `${id} held: one undo put both back`);
      await close(tab);
      return out;
    };
    const held = await after('r');
    const detached = await after('x0');
    assert.deepEqual(detached, held, `holding the detached record left a different store: ${left}`);
  });
}
