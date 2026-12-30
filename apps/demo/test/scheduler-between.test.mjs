// Drag between two schedulers on one store on scheduler.html with `?between`: the first scheduler shows the
// records of `group` a, the second those of b in the view `?other` names. A drop on the other scheduler writes the
// times and the group in one transaction that one undo restores; the other scheduler's view sets the time (a time grid
// snaps the grabbed point, a month cell keeps the time of day); a drop where it cannot take the event writes nothing.
// The editor's calendar field makes the same move with no drag, judged by the same rules.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';

const skip = browserSkip();

const HOUR = 3_600_000;
const DAY = 86_400_000;
const HH = 48;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;
const key = (id, start) => `[data-key="${id}@${start}"]`;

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

const ev = { id: 'e1', title: 'Planning', start: at(1, 9), end: at(1, 11), group: 'a', color: '#7c3aed' };

async function open(search = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(`${base}/scheduler.html?events=0&between${search}`);
  await tab.waitForFunction(() => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate((r) => window.store.transact((d) => d.add(r)), ev);
  return tab;
}

const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

const record = (tab, id) => tab.evaluate((id) => window.store.get(id) ?? null, id);
const txCount = (tab) => tab.evaluate(() => window.txLog.length);
const live = (tab, side) => tab.evaluate((side) => document.querySelectorAll('.fs-sched')[side].querySelector('[role=status]').textContent, side);
/** Keys of the events drawn by each scheduler. */
const drawn = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-sched')].map((s) => [...new Set([...s.querySelectorAll('.fs-sched-ev[data-key]')].map((b) => b.dataset.key))]));
/** The scheduler side holding focus and the key of the focused event. */
const focus = (tab) => tab.evaluate(() => ({ side: [...document.querySelectorAll('.fs-sched')].findIndex((s) => s.contains(document.activeElement)), key: document.activeElement.dataset.key ?? null }));
const ghosts = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-sched')].map((s) => s.querySelectorAll('.fs-sched-ghost').length));

/** Viewport point at `hour` in day column `day` of the scheduler `side`. */
const timePoint = (tab, side, day, hour) =>
  tab.evaluate(([side, day, hour, hh]) => {
    const col = document.querySelectorAll('.fs-sched')[side].querySelectorAll('.fs-sched-col')[day];
    const r = col.getBoundingClientRect();
    return { x: r.left + col.clientLeft + col.clientWidth / 2, y: r.top + col.clientTop + hour * hh };
  }, [side, day, hour, HH]);
/** A point 8px into the top of the first drawn segment of `selector`: 10 minutes after its start in a time grid. */
const grabPoint = (tab, selector) =>
  tab.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 20), y: r.top + 8 };
  }, selector);

async function press(tab, from) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x, from.y + 6, { steps: 2 });
}
async function drag(tab, from, to) {
  await press(tab, from);
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  await tab.mouse.up();
}

/** The fields whose values differ between two records. */
const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort();

test('a drop on the other week writes the times and the group in one transaction, the other fields stay, and one undo restores it', { skip }, async () => {
  const tab = await open();
  assert.deepEqual(await drawn(tab), [[`e1@${ev.start}`], []]);
  const tx = await txCount(tab);
  const to = await timePoint(tab, 1, 3, 14 + 10 / 60);
  await drag(tab, await grabPoint(tab, key('e1', ev.start)), to);
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  const moved = await record(tab, 'e1');
  assert.deepEqual(moved, { ...ev, start: at(3, 14), end: at(3, 16), group: 'b' });
  assert.deepEqual(diff(ev, moved), ['end', 'group', 'start'], 'only the times and the group');
  assert.deepEqual(await drawn(tab), [[], [`e1@${at(3, 14)}`]]);
  assert.deepEqual(await ghosts(tab), [0, 0]);
  assert.equal(await live(tab, 0), 'Moved Planning to Other calendar, Thursday, March 19, 2:00 PM to 4:00 PM');
  assert.deepEqual(await focus(tab), { side: 1, key: `e1@${at(3, 14)}` }, 'focus follows the event to the other scheduler');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'e1'), ev, 'one undo');
  assert.deepEqual(await drawn(tab), [[`e1@${ev.start}`], []]);
  await close(tab);
});

test('a drop on a month day keeps the time of day', { skip }, async () => {
  const tab = await open('&other=month');
  // The month starts on Monday, February 23; its 25th cell is Thursday, March 19.
  const cell = await tab.evaluate(() => {
    const r = document.querySelectorAll('.fs-sched')[1].querySelectorAll('.fs-sched-cell')[24].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await drag(tab, await grabPoint(tab, key('e1', ev.start)), cell);
  assert.deepEqual(await record(tab, 'e1'), { ...ev, start: at(3, 9), end: at(3, 11), group: 'b' });
  await close(tab);
});

test('the other scheduler shows the drop while dragging; a drop where it cannot take the event, and Escape, write nothing', { skip }, async () => {
  const tab = await open();
  const tx = await txCount(tab);
  await press(tab, await grabPoint(tab, key('e1', ev.start)));
  const over = await timePoint(tab, 1, 2, 10);
  await tab.mouse.move(over.x, over.y, { steps: 8 });
  assert.deepEqual(await ghosts(tab), [0, 1], 'the ghost is on the other scheduler');
  assert.equal(await txCount(tab), tx, 'no write while dragging');
  const heading = await tab.evaluate(() => {
    const r = document.querySelectorAll('.fs-sched')[1].querySelector('h2').getBoundingClientRect();
    return { x: r.left + 4, y: r.top + r.height / 2 };
  });
  await tab.mouse.move(heading.x, heading.y, { steps: 4 });
  assert.deepEqual(await ghosts(tab), [0, 0], 'no ghost where it cannot drop');
  await tab.mouse.up();
  assert.equal(await live(tab, 0), 'Move cancelled');
  assert.equal(await txCount(tab), tx);
  assert.deepEqual(await record(tab, 'e1'), ev);

  await press(tab, await grabPoint(tab, key('e1', ev.start)));
  await tab.mouse.move(over.x, over.y, { steps: 8 });
  await tab.keyboard.press('Escape');
  await tab.mouse.up();
  assert.deepEqual(await ghosts(tab), [0, 0]);
  assert.equal(await txCount(tab), tx);
  assert.deepEqual(await record(tab, 'e1'), ev);
  await close(tab);
});

test('a drop is judged by the blocked spans of the scheduler it lands on: refused in its preview there, nothing written', { skip }, async () => {
  // `?blocked=other` blocks 14:00 to 16:00 of every day on the second scheduler only.
  const tab = await open('&blocked=other');
  const hatches = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched')].map((s) => s.querySelectorAll('.fs-sched-blocked').length));
  assert.deepEqual(hatches, [0, 7], 'only the second scheduler hatches');
  const tx = await txCount(tab);
  await press(tab, await grabPoint(tab, key('e1', ev.start)));
  const over = await timePoint(tab, 1, 3, 14 + 10 / 60);
  await tab.mouse.move(over.x, over.y, { steps: 8 });
  const refused = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched')].map((s) => [...s.querySelectorAll('.fs-sched-ghost')].map((g) => g.hasAttribute('data-refused'))));
  assert.deepEqual(refused, [[], [true]], 'the receiver marks its preview refused');
  await tab.mouse.up();
  assert.deepEqual([await record(tab, 'e1'), await txCount(tab)], [ev, tx], 'nothing written');
  assert.equal(await live(tab, 0), 'Move cancelled');
  await drag(tab, await grabPoint(tab, key('e1', ev.start)), await timePoint(tab, 1, 3, 9 + 10 / 60));
  assert.deepEqual(await record(tab, 'e1'), { ...ev, start: at(3, 9), end: at(3, 11), group: 'b' }, 'a free time there takes it');
  await close(tab);
});

test('a drop is judged by the `canDrop` of the scheduler it lands on: asked once per place, drawn refused, asked again by the next drag', { skip }, async () => {
  // `?block` refuses every place that starts at or after that wall minute: day 3 from 14:00.
  const tab = await open(`&block=${at(3, 14) / 60_000}`);
  const tx = await txCount(tab);
  const over = await timePoint(tab, 1, 3, 14 + 10 / 60);
  await press(tab, await grabPoint(tab, key('e1', ev.start)));
  await tab.mouse.move(over.x, over.y, { steps: 8 });
  const asked = await tab.evaluate(() => window.drops.length);
  for (const dx of [1, 2, 3, 4]) await tab.mouse.move(over.x + dx, over.y);
  assert.equal(await tab.evaluate(() => window.drops.length), asked, 'moves inside one place ask nothing');
  const ghost = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched')[1].querySelectorAll('.fs-sched-ghost')].map((g) => [g.hasAttribute('data-refused'), g.textContent]));
  assert.deepEqual(ghost, [[true, 'Planning cannot go here']], 'the receiver marks its preview refused and says why');
  await tab.mouse.up();
  assert.deepEqual([await record(tab, 'e1'), await txCount(tab)], [ev, tx], 'nothing written');
  await tab.evaluate(() => window.allowAll());
  // One step onto the receiver, so the first place it is asked about is the one it refused last.
  await press(tab, await grabPoint(tab, key('e1', ev.start)));
  await tab.mouse.move(over.x, over.y);
  await tab.mouse.up();
  assert.deepEqual(await record(tab, 'e1'), { ...ev, start: at(3, 14), end: at(3, 16), group: 'b' }, 'the new answer counts');
  await close(tab);
});

test('the other scheduler\'s field refusing the key writes nothing and says so', { skip }, async () => {
  const tab = await open('=refuse');
  const tx = await txCount(tab);
  await drag(tab, await grabPoint(tab, key('e1', ev.start)), await timePoint(tab, 1, 3, 14));
  assert.equal(await live(tab, 0), "Not moved: Planning can't go to Other calendar");
  assert.equal(await txCount(tab), tx);
  assert.deepEqual(await record(tab, 'e1'), ev);
  assert.deepEqual(await ghosts(tab), [0, 0]);
  await close(tab);
});

test('back over its own scheduler, the drag moves the event there as before', { skip }, async () => {
  const tab = await open();
  await press(tab, await grabPoint(tab, key('e1', ev.start)));
  const over = await timePoint(tab, 1, 2, 10);
  await tab.mouse.move(over.x, over.y, { steps: 8 });
  const back = await timePoint(tab, 0, 2, 13 + 10 / 60);
  await tab.mouse.move(back.x, back.y, { steps: 8 });
  assert.deepEqual(await ghosts(tab), [1, 0]);
  await tab.mouse.up();
  assert.deepEqual(await record(tab, 'e1'), { ...ev, start: at(2, 13), end: at(2, 15) });
  await close(tab);
});

/** Presses Tab up to 12 times until the focused element's text is `label`. */
async function tabTo(tab, label) {
  for (let i = 0; i < 12; i++) {
    if (await tab.evaluate((l) => document.activeElement?.textContent === l, label)) return true;
    await tab.keyboard.press('Tab');
  }
  return false;
}

test("the editor's calendar field moves the event to the other scheduler with no drag, by keyboard and by presses", { skip }, async () => {
  const tab = await open();
  let tx = await txCount(tab);
  // Keyboard only: F2 opens the editor, typing picks the other calendar, Tab reaches Save, Enter saves.
  await tab.focus(key('e1', ev.start));
  await tab.keyboard.press('F2');
  assert.deepEqual(await tab.$$eval('.fs-sched-editor select[name=member] option', (os) => os.map((o) => o.textContent)), ['Team calendar', 'Other calendar']);
  await tab.focus('.fs-sched-editor select[name=member]');
  // A letter picks the option it starts: an arrow key opens the list instead on macOS.
  await tab.keyboard.press('o');
  assert.equal(await tab.$eval('.fs-sched-editor select[name=member]', (e) => e.selectedOptions[0].textContent), 'Other calendar');
  assert.ok(await tabTo(tab, 'Save'), 'Save is reachable by Tab from the field');
  await tab.keyboard.press('Enter');
  await tab.waitForFunction(() => !document.querySelector('.fs-sched-editor[open]'));
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'e1'), { ...ev, group: 'b' }, 'only the group, the times stay');
  assert.deepEqual(await drawn(tab), [[], [`e1@${ev.start}`]], 'the other scheduler draws it');
  assert.notEqual(await tab.evaluate(() => document.activeElement?.tagName), 'BODY', 'focus is not lost');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'e1'), ev, 'one undo');

  // Presses and typing only: a double click opens the same editor, no drag anywhere.
  tx = await txCount(tab);
  await tab.dblclick(key('e1', ev.start));
  await tab.selectOption('.fs-sched-editor select[name=member]', { label: 'Other calendar' });
  await tab.click('.fs-sched-editor button:text-is("Save")');
  await tab.waitForFunction(() => !document.querySelector('.fs-sched-editor[open]'));
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  assert.deepEqual(await record(tab, 'e1'), { ...ev, group: 'b' });
  assert.deepEqual(await drawn(tab), [[], [`e1@${ev.start}`]]);
  await close(tab);
});

test("the other scheduler's field refusing the key leaves the editor open and says so, and writes nothing", { skip }, async () => {
  const tab = await open('=refuse');
  const tx = await txCount(tab);
  await tab.focus(key('e1', ev.start));
  await tab.keyboard.press('F2');
  await tab.selectOption('.fs-sched-editor select[name=member]', { label: 'Other calendar' });
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.match(await tab.$eval('.fs-sched-editor [role=alert]', (e) => e.textContent), /can't go to Other calendar/);
  assert.ok(await tab.$('.fs-sched-editor[open]'), 'the editor stays open');
  assert.equal(await txCount(tab), tx);
  assert.deepEqual(await record(tab, 'e1'), ev);
  await close(tab);
});

test('cut and paste keys write nothing to either scheduler', { skip }, async () => {
  const tab = await open();
  const tx = await txCount(tab);
  await tab.focus(key('e1', ev.start));
  await tab.keyboard.press('Control+x');
  const slot = await timePoint(tab, 1, 3, 14.1);
  await tab.mouse.click(slot.x, slot.y);
  await tab.keyboard.press('Control+v');
  assert.equal(await txCount(tab), tx);
  assert.deepEqual(await record(tab, 'e1'), ev);
  await close(tab);
});

test('an instance of a series asks the scope first; "Only this event" moves that instance alone in one transaction', { skip }, async () => {
  const tab = await open();
  const series = { id: 's', title: 'Standup', start: at(0, 8), end: at(0, 8.5), rrule: 'FREQ=DAILY;COUNT=3', group: 'a' };
  await tab.evaluate((r) => window.store.transact((d) => d.add(r)), series);
  const before = await drawn(tab);
  const tx = await txCount(tab);
  await drag(tab, await grabPoint(tab, key('s', at(1, 8))), await timePoint(tab, 1, 3, 14 + 10 / 60));
  assert.equal(await txCount(tab), tx, 'nothing before the choice');
  await tab.getByRole('button', { name: 'Only this event' }).click();
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  const [a, b] = await drawn(tab);
  assert.deepEqual(a.filter((k) => k.startsWith('s@')).sort(), [`s@${at(0, 8)}`, `s@${at(2, 8)}`]);
  assert.equal(b.length, 1);
  assert.ok(b[0].endsWith(`@${at(3, 14)}`), b[0]);
  assert.deepEqual(await focus(tab), { side: 1, key: b[0] }, 'focus follows the instance');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await drawn(tab), before, 'one undo');
  await close(tab);
});

test('with three schedulers on one store, the one under the pointer receives the drop, for each of the other two, in one transaction', { skip }, async () => {
  const tab = await open();
  await tab.setViewportSize({ width: 1800, height: 720 });
  await tab.evaluate(() => {
    const o = window.options;
    const host = document.getElementById('root').appendChild(document.createElement('div'));
    window.createScheduler(host, { store: o.store, fields: o.fields, writer: o.writer, title: o.title, view: 'week', date: o.date, now: o.now, locale: 'en-US', label: 'Third calendar', member: { field: o.member.field, key: 'c' } });
  });
  const ev2 = { ...ev, id: 'e2', title: 'Review', start: at(2, 9), end: at(2, 10) };
  await tab.evaluate((r) => window.store.transact((d) => d.add(r)), ev2);
  assert.deepEqual(await drawn(tab), [[`e1@${ev.start}`, `e2@${ev2.start}`], [], []]);

  let tx = await txCount(tab);
  await press(tab, await grabPoint(tab, key('e1', ev.start)));
  const middle = await timePoint(tab, 1, 3, 12);
  await tab.mouse.move(middle.x, middle.y, { steps: 8 });
  assert.deepEqual(await ghosts(tab), [0, 1, 0], 'passing over the middle scheduler draws the drop there');
  const third = await timePoint(tab, 2, 3, 14 + 10 / 60);
  await tab.mouse.move(third.x, third.y, { steps: 8 });
  assert.deepEqual(await ghosts(tab), [0, 0, 1], 'then on the third one only');
  await tab.mouse.up();
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'e1'), { ...ev, start: at(3, 14), end: at(3, 16), group: 'c' });
  assert.deepEqual(await drawn(tab), [[`e2@${ev2.start}`], [], [`e1@${at(3, 14)}`]]);
  assert.deepEqual(await ghosts(tab), [0, 0, 0]);
  assert.equal(await live(tab, 0), 'Moved Planning to Third calendar, Thursday, March 19, 2:00 PM to 4:00 PM');
  assert.deepEqual(await focus(tab), { side: 2, key: `e1@${at(3, 14)}` });

  await drag(tab, await grabPoint(tab, key('e2', ev2.start)), await timePoint(tab, 1, 4, 11 + 10 / 60));
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'e2'), { ...ev2, start: at(4, 11), end: at(4, 12), group: 'b' });
  assert.deepEqual(await drawn(tab), [[], [`e2@${at(4, 11)}`], [`e1@${at(3, 14)}`]]);
  assert.deepEqual(await focus(tab), { side: 1, key: `e2@${at(4, 11)}` });
  await close(tab);
});

test('a drop the store refuses writes nothing, announces it, keeps focus on the dragged event, and leaves the other scheduler no focus target', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    const b = document.createElement('button');
    b.id = 'outside';
    b.textContent = 'Outside';
    document.body.append(b);
    window.refused = 0;
    window.allow = window.store.beforeCommit(() => {
      window.refused++;
      throw new Error('refused');
    });
  });
  const tx = await txCount(tab);
  await drag(tab, await grabPoint(tab, key('e1', ev.start)), await timePoint(tab, 1, 3, 14 + 10 / 60));
  assert.equal(await tab.evaluate(() => window.refused), 1, 'the store refused the drop');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await drawn(tab), [[`e1@${ev.start}`], []]);
  assert.deepEqual(await ghosts(tab), [0, 0]);
  assert.equal(await live(tab, 0), 'Not saved: the change to Planning was refused');
  assert.deepEqual(await focus(tab), { side: 0, key: `e1@${ev.start}` });
  await tab.evaluate(() => window.allow());
  await tab.focus('#outside');
  await tab.evaluate(() => window.store.transact((d) => d.add({ id: 'e2', title: 'Other', start: 0, end: 3_600_000, group: 'b' })));
  assert.equal(await tab.evaluate(() => document.activeElement.id || document.activeElement.className), 'outside', 'focus stays on the page button');
  await close(tab);
});
