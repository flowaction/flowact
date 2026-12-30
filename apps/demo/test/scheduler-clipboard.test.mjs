// Copying and pasting events on scheduler.html. A copy takes the focused event and the other selected records the
// screen shows; a paste adds a new event per copied one at the focused event or the keyboard's slot, keeping each
// one's distance from the first, in one transaction and so one undo step. `copyEvents()` and `pasteEvents()` are the
// same actions without a key, for an app's own menu. The text on the clipboard is one tab-separated line per event,
// which a person reads and this suite also writes by hand, since pasted text is a stranger's.
// Fixtures are added through the page's store on `?events=0`, in the anchor week of Monday 2026-03-16. Builds the
// demo first. Needs Chrome (CHROME_PATH or the macOS default), or FLOWACT_BROWSER=firefox or webkit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';

const skip = browserSkip();
/** Firefox drops the `clipboardData` of a `ClipboardEvent` built by hand, so only there the pasted text has to be real. */
const madeSkip = skip || (browserName() === 'firefox' ? 'Firefox gives a built ClipboardEvent no clipboardData' : false);
const HOUR = 3_600_000;
const DAY = 86_400_000;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;

/** Three timed events on the Monday and an all-day one on the Tuesday. `note` is a field the scheduler knows nothing of. */
const FIXTURE = [
  { id: 'a', title: 'Alpha', start: at(0, 9), end: at(0, 10), note: 'keep me' },
  { id: 'b', title: 'Beta', start: at(0, 11), end: at(0, 12) },
  { id: 'c', title: 'Gamma', start: at(0, 13), end: at(0, 14) },
  { id: 'd', title: 'Offsite', start: at(1), end: at(2), allDay: true },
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

async function open(search = '', records = FIXTURE, view = 'week') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  tab.errors = errors;
  await tab.goto(`${base}/scheduler.html?events=0&view=${view}${search}`);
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
const transactions = (tab) => tab.evaluate(() => window.txLog.length);
/** Every record now as title, start, end and all-day, in store order. */
const records = (tab) =>
  tab.evaluate(() => window.store.ids().map((id) => ({ id, ...window.store.get(id) })).map(({ id, title, start, end, allDay }) => ({ id, title, start, end, allDay: allDay === true })));
/** The records the fixture did not put there, which are the pasted ones. */
const added = async (tab) => (await records(tab)).filter((r) => !['a', 'b', 'c', 'd', 'r'].includes(r.id));
/** Every record now, whole, by id. */
const whole = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));

/** Focuses the box of `id` and selects `ids`, as a checkbox list or a rubber band in an app would leave them. */
async function pick(tab, ids, id) {
  await tab.focus(`.fs-sched-ev[data-key^="${id}@"]`);
  await tab.evaluate((x) => window.scheduler.setSelection(x), ids);
  await frames(tab);
}

const copy = (tab) => tab.evaluate(() => window.scheduler.copyEvents());
const paste = async (tab) => {
  const n = await tab.evaluate(() => window.scheduler.pasteEvents());
  await frames(tab);
  return n;
};

test('a copy takes the focused event and the others selected, and a paste adds one new event each', { skip }, async () => {
  const tab = await open();
  await pick(tab, ['a', 'b', 'c'], 'a');
  assert.equal(await copy(tab), 3, 'three events copied');
  assert.match(await live(tab), /Copied 3 events/, 'the live region says how many were copied');
  const was = await transactions(tab);
  assert.equal(await paste(tab), 3, 'three events pasted');
  const made = await added(tab);
  assert.deepEqual(made.map((r) => r.title), ['Alpha', 'Beta', 'Gamma'], 'each copy keeps its title');
  assert.equal(await transactions(tab), was + 1, 'one transaction, so one undo step');
  assert.match(await live(tab), /Pasted 3 events/, 'the live region says how many were pasted');
  await close(tab);
});

test('pasted events keep their distance from the first one and land on the focused event', { skip }, async () => {
  const tab = await open();
  await pick(tab, ['a', 'b', 'c'], 'a');
  await copy(tab);
  // Focus Gamma, so the group lands there: Alpha on Gamma's start, the other two the same hours later.
  await tab.focus('.fs-sched-ev[data-key^="c@"]');
  await paste(tab);
  const made = await added(tab);
  assert.deepEqual(
    made.map((r) => r.start - at(0, 13)),
    [0, 2 * HOUR, 4 * HOUR],
    'the first copy lands on Gamma and the rest keep their gaps',
  );
  assert.deepEqual(made.map((r) => r.end - r.start), [HOUR, HOUR, HOUR], 'each keeps its length');
  await close(tab);
});

test('one undo takes every pasted event away', { skip }, async () => {
  const tab = await open();
  await pick(tab, ['a', 'b', 'c'], 'a');
  await copy(tab);
  await paste(tab);
  assert.equal((await added(tab)).length, 3, 'three were added');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual(await added(tab), [], 'one undo took all three');
  await close(tab);
});

test('an all-day event pasted beside a timed one moves by whole days', { skip }, async () => {
  const tab = await open();
  await pick(tab, ['a', 'd'], 'a');
  assert.equal(await copy(tab), 2, 'the timed event and the all-day one');
  // Paste from a slot half an hour off a whole day, which an all-day event may not take.
  await tab.evaluate(() => window.scheduler.setSelection([]));
  await tab.focus('.fs-sched-ev[data-key^="b@"]');
  await paste(tab);
  const made = await added(tab);
  assert.equal(made.length, 2, 'both were pasted');
  const [timed, allDay] = made;
  assert.equal(timed.start, at(0, 11), 'the timed copy lands on the focused event');
  assert.equal(allDay.allDay, true, 'the all-day copy is still all-day');
  assert.equal(allDay.start % DAY, ANCHOR % DAY, 'and still starts at midnight');
  assert.equal(allDay.start - at(1), timed.start - at(0, 9) - ((timed.start - at(0, 9)) % DAY), 'it moved by whole days alone');
  await close(tab);
});

test('a copy of one event alone takes only that one, whatever is selected elsewhere', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.scheduler.setSelection(['b', 'c']));
  await tab.focus('.fs-sched-ev[data-key^="a@"]');
  await frames(tab);
  assert.equal(await copy(tab), 1, 'the focused event is not in the selection, so it is copied alone');
  await paste(tab);
  assert.deepEqual((await added(tab)).map((r) => r.title), ['Alpha'], 'one copy of the focused event');
  await close(tab);
});

test('a read-only event is copied like any other, since a copy writes nothing', { skip }, async () => {
  const tab = await open('&lock=b');
  await pick(tab, ['a', 'b'], 'a');
  assert.equal(await copy(tab), 2, 'the read-only event comes along');
  await paste(tab);
  assert.deepEqual((await added(tab)).map((r) => r.title), ['Alpha', 'Beta'], 'both were pasted as new events');
  await close(tab);
});

test('a copy with no event focused takes nothing, and a paste with nothing copied says so', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => document.querySelector('.fs-sched-slot').focus());
  await frames(tab);
  assert.equal(await copy(tab), 0, 'no event has focus');
  assert.equal(await paste(tab), 0, 'nothing to paste');
  assert.match(await live(tab), /Nothing to paste/, 'the live region says the clipboard held no event');
  assert.deepEqual(await added(tab), [], 'nothing was written');
  await close(tab);
});

test('the clipboard text is one readable line per event, which a paste reads back', { skip }, async () => {
  const tab = await open();
  await pick(tab, ['a', 'd'], 'a');
  await tab.keyboard.press('ControlOrMeta+c');
  await frames(tab);
  assert.match(await live(tab), /Copied 2 events/, 'the keys copied both');
  const text = await tab.evaluate(() => navigator.clipboard.readText().catch(() => null));
  if (text === null) {
    // Reading the system clipboard back needs a permission the run may not have; the keys were still proven above.
    await close(tab);
    return;
  }
  assert.deepEqual(text.split('\n'), ['Alpha\t2026-03-16T09:00:00\t2026-03-16T10:00:00', 'Offsite\t2026-03-17\t2026-03-17'], 'title, start and end, a date alone for the all-day event whose end is its last day');
  await close(tab);
});

test('text written by hand pastes as events, and text that is not events pastes nothing', { skip: madeSkip }, async () => {
  const tab = await open();
  await tab.focus('.fs-sched-ev[data-key^="a@"]');
  const pasteText = async (text) => {
    await tab.evaluate((t) => {
      const data = new DataTransfer();
      data.setData('text/plain', t);
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true, composed: true }));
    }, text);
    await frames(tab);
  };
  await pasteText('Name\tStart\tEnd\nTyped\t2026-03-18T14:00\t2026-03-18T15:30\n\nAll day\t2026-03-19\t2026-03-20\n');
  const made = await added(tab);
  assert.deepEqual(
    made.map((r) => [r.title, r.end - r.start, r.allDay]),
    [
      ['Typed', 90 * 60_000, false],
      ['All day', 2 * DAY, true],
    ],
    'the two lines that read became events, the header and the blank line did not',
  );
  assert.equal(made[0].start, at(0, 9), 'the first lands on the focused event');
  const was = await transactions(tab);
  await pasteText('Lunch with the team at one, Thursday');
  assert.equal(await transactions(tab), was, 'prose wrote nothing');
  assert.match(await live(tab), /Nothing to paste/, 'and said so');
  await pasteText('Rolled over\t2026-02-31T09:00\t2026-02-31T10:00');
  assert.equal(await transactions(tab), was, 'a date no month holds wrote nothing');
  await close(tab);
});

test('the copy keys cut, which deletes what it took in one transaction', { skip }, async () => {
  const tab = await open();
  await pick(tab, ['a', 'b'], 'a');
  const was = await transactions(tab);
  await tab.keyboard.press('ControlOrMeta+x');
  await frames(tab);
  assert.deepEqual((await records(tab)).map((r) => r.id), ['c', 'd'], 'both cut events are gone');
  assert.equal(await transactions(tab), was + 1, 'one transaction, so one undo step');
  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.deepEqual((await records(tab)).map((r) => r.id).sort(), ['a', 'b', 'c', 'd'], 'one undo brings them back');
  await tab.keyboard.press('ControlOrMeta+v');
  await frames(tab);
  assert.deepEqual((await added(tab)).map((r) => r.title), ['Alpha', 'Beta'], 'the cut events are still on the clipboard');
  await close(tab);
});

test('a paste keeps what the scheduler knows nothing of, through the record it hands `create`', { skip }, async () => {
  const tab = await open();
  await tab.focus('.fs-sched-ev[data-key^="a@"]');
  await copy(tab);
  await paste(tab);
  const made = await added(tab);
  assert.equal(made.length, 1, 'one event pasted');
  const got = (await whole(tab))[made[0].id];
  assert.equal(got.note, 'keep me', 'the field the scheduler never reads came along');
  assert.equal(got.title, 'Alpha', 'and the title is still written by the scheduler');
  assert.notEqual(got.id, 'a', 'the app gave it a new id');
  await close(tab);
});

test('a copy of several events comes back whole though the clipboard changed its line ends', { skip: madeSkip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.scheduler.setSelection(['a', 'b']));
  await frames(tab);
  await tab.focus('.fs-sched-ev[data-key^="a@"]');
  await tab.evaluate(() => {
    const send = (type, clipboardData) => document.activeElement.dispatchEvent(new ClipboardEvent(type, { clipboardData, bubbles: true, cancelable: true, composed: true }));
    const taken = new DataTransfer();
    send('copy', taken);
    // Windows gives text back with CR LF.
    const back = new DataTransfer();
    back.setData('text/plain', taken.getData('text/plain').replaceAll('\n', '\r\n'));
    send('paste', back);
  });
  await frames(tab);
  const made = await added(tab);
  assert.equal(made.length, 2, 'two events pasted');
  const all = await whole(tab);
  assert.equal(made.filter((r) => all[r.id].note === 'keep me').length, 1, 'the field the scheduler never reads came along');
  await close(tab);
});

test('text from outside hands `create` no record, so the paste is a bare event', { skip: madeSkip }, async () => {
  const tab = await open();
  await tab.focus('.fs-sched-ev[data-key^="a@"]');
  await tab.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', 'Typed\t2026-03-18T14:00\t2026-03-18T15:00');
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true, composed: true }));
  });
  await frames(tab);
  const made = await added(tab);
  assert.equal(made.length, 1, 'one event pasted');
  assert.equal((await whole(tab))[made[0].id].note, undefined, 'nothing came from a record, since text carries none');
  await close(tab);
});

test('a copied occurrence of a series pastes as one event that does not repeat', { skip }, async () => {
  const series = [...FIXTURE, { id: 'r', title: 'Repeat', start: at(1, 9), end: at(1, 10), rrule: 'FREQ=DAILY' }];
  const tab = await open('', series);
  const was = await tab.evaluate(() => document.querySelectorAll('.fs-sched-ev').length);
  await tab.focus('.fs-sched-ev[data-key^="r@"]');
  await copy(tab);
  await tab.focus('.fs-sched-ev[data-key^="c@"]');
  await paste(tab);
  const made = await added(tab);
  assert.equal(made.length, 1, 'one event pasted');
  const got = (await whole(tab))[made[0].id];
  assert.equal(got.rrule, undefined, 'the copy does not repeat');
  assert.equal(got.rid, undefined, 'and is no occurrence of the series it came from');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-ev').length), was + 1, 'one box more, not a second series of them');
  await close(tab);
});

test('in the month view a timed event pasted on a day keeps its time of day', { skip }, async () => {
  const tab = await open('', FIXTURE, 'month');
  await tab.focus('.fs-sched-ev[data-key^="a@"]');
  await copy(tab);
  // The keyboard's place in the month view is a day cell, which names a day and no time of day.
  await tab.evaluate(() => document.activeElement.blur());
  await paste(tab);
  const made = await added(tab);
  assert.equal(made.length, 1, 'one event pasted');
  assert.equal((made[0].start - at(0, 9)) % DAY, 0, 'it moved by whole days alone, keeping 09:00');
  assert.equal(made[0].end - made[0].start, HOUR, 'and its length');
  await close(tab);
});

test('an all-day event under the keyboard takes a pasted timed event by whole days too', { skip }, async () => {
  const tab = await open();
  await tab.focus('.fs-sched-ev[data-key^="a@"]');
  await copy(tab);
  await tab.focus('.fs-sched-ev[data-key^="d@"]');
  await paste(tab);
  const made = await added(tab);
  assert.equal(made.length, 1, 'one event pasted');
  assert.equal((made[0].start - at(0, 9)) % DAY, 0, 'a day named by an all-day event moves it by whole days');
  assert.equal(made[0].start, at(1, 9), 'onto the all-day event day, still at 09:00');
  await close(tab);
});

test('in a resource view a paste lands in the lane the keyboard holds, as a create there does', { skip }, async () => {
  const tab = await open('&resources=4', [{ id: 'a', title: 'Alpha', start: at(0, 9), end: at(0, 10) }], 'resource-day');
  await tab.focus('.fs-sched-ev[data-key^="a@"]');
  await copy(tab);
  // Row 0 is Unassigned, so one step down is the first person's lane.
  await tab.focus('.fs-sched-slot');
  await tab.keyboard.press('ArrowDown');
  await frames(tab);
  await paste(tab);
  const made = await added(tab);
  assert.equal(made.length, 1, 'one event pasted');
  assert.deepEqual((await whole(tab))[made[0].id].assignees, [{ resource: 'p0' }], 'it took the lane the keyboard held');
  assert.equal((await whole(tab)).a.assignees, undefined, 'the event it was copied from is still unassigned');
  await close(tab);
});
