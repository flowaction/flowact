// Scheduler editor entry points beyond the drawn event: the agenda list, the month
// "+N more" popover, the resource timeline "+K" popover, and the Delete key on a focused event. Each path opens
// the same editor as F2 and deletes through the same scope dialog as the editor's Delete button.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { createStore } from '../../../packages/data/src/index.ts';
import { agenda, eventOccurrences, viewRange } from '../../../packages/scheduler/src/index.ts';
import { ANCHOR, fields, makeEvents } from '../src/scheduler-scenario.ts';

const skip = browserSkip();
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

async function open(search, height = 720) {
  const tab = await browser.newPage({ viewport: { width: 1280, height } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(`${base}/scheduler.html${search}`);
  await tab.waitForFunction(() => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0);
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
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent);
const key = (id, start) => `[data-key="${id}@${start}"]`;
const focused = (tab) => tab.evaluate(() => ({ key: document.activeElement?.dataset.key ?? null, nav: document.activeElement?.dataset.nav ?? null, cls: document.activeElement?.className ?? null }));
/** The open editor's accessible name and title field, or null. */
const editor = (tab) =>
  tab.evaluate(() => {
    const d = document.querySelector('.fs-sched-editor[open]');
    return d && { modal: d.matches(':modal'), name: document.getElementById(d.getAttribute('aria-labelledby')).textContent, title: d.querySelector('[name=title]').value };
  });
const popOpen = (tab) => tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open'));
const scopeDialog = '.fs-sched-dialog:not(.fs-sched-editor)';

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

const meeting = { id: 'a', title: 'Design review', start: at(1, 10), end: at(1, 11) };
const lunch = { id: 'b', title: 'Lunch', start: at(2, 12), end: at(2, 13) };
const series = { id: 's', title: 'Standup', start: at(0, 9), end: at(0, 9.5), rrule: 'FREQ=WEEKLY;BYDAY=MO' };

test('agenda: Tab reaches the first event, arrows walk the events, Enter and a click open the editor; a save persists and focus returns to the row', { skip }, async () => {
  const tab = await open('?view=agenda&events=0');
  let tx = await seed(tab, [meeting, lunch]);
  await tab.focus('button[data-view=agenda]');
  await tab.keyboard.press('Tab');
  assert.equal((await focused(tab)).key, `a@${meeting.start}`, 'one Tab stop, on the first event');
  await tab.keyboard.press('ArrowDown');
  assert.equal((await focused(tab)).key, `b@${lunch.start}`, 'Down skips the day heading');
  await tab.keyboard.press('ArrowUp');
  assert.equal((await focused(tab)).key, `a@${meeting.start}`);
  assert.deepEqual(await axe(tab), [], 'axe serious/critical on the agenda with focusable events');

  await tab.keyboard.press('Enter');
  assert.deepEqual(await editor(tab), { modal: true, name: 'Edit Design review', title: 'Design review' });
  await tab.fill('.fs-sched-editor [name=title]', 'Design sync');
  await tab.keyboard.press('Enter');
  assert.equal(await editor(tab), null, 'Enter in a field saves and closes');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 'a'), { ...meeting, title: 'Design sync' });
  assert.equal(await live(tab), 'Saved Design review');
  assert.equal((await focused(tab)).key, `a@${meeting.start}`, 'focus back on the redrawn row');
  assert.equal(await tab.textContent(key('a', meeting.start)), '10:00 AM to 11:00 AMDesign sync', 'the row shows the saved title');

  await tab.click(key('b', lunch.start));
  assert.equal((await editor(tab))?.name, 'Edit Lunch', 'a click opens the editor');
  await tab.keyboard.press('Escape');
  assert.equal(await editor(tab), null);
  assert.equal((await focused(tab)).key, `b@${lunch.start}`, 'Escape returns focus to the clicked row');
  assert.equal(await txCount(tab), tx, 'nothing written');
  await close(tab);
});

test('agenda of 2,000 events: Down walks past the drawn rows in agenda order; after a scroll Tab returns to the focused row, and a click on the list then Down goes to the first event in sight', { skip }, async () => {
  const tab = await open('?view=agenda');
  const source = { records: createStore({ getId: (r) => r.id, records: makeEvents(2000) }), fields };
  const days = agenda(eventOccurrences(source, viewRange('agenda', ANCHOR)), viewRange('agenda', ANCHOR));
  const order = days.flatMap((d) => d.occurrences.map((o) => `${o.id}@${o.start}`));
  await tab.focus('button[data-view=agenda]');
  await tab.keyboard.press('Tab');
  for (let i = 0; i < 60; i++) await tab.keyboard.press('ArrowDown');
  assert.equal((await focused(tab)).key, order[60], 'the 61st event row');
  await tab.keyboard.press('Enter');
  assert.equal(await editor(tab).then((e) => e?.modal), true);
  await tab.keyboard.press('Escape');
  assert.equal((await focused(tab)).key, order[60], 'Escape returns focus to the row');

  const scrollTo = (top) =>
    tab.evaluate((top) => {
      const list = document.querySelector('.fs-sched-main [role=list]');
      list.scrollTop = top;
      list.dispatchEvent(new Event('scroll'));
    }, top);
  await scrollTo(20_000);
  await tab.focus('button[data-view=agenda]');
  await tab.keyboard.press('Tab');
  assert.equal((await focused(tab)).key, order[60], 'the row scrolled away stays the Tab stop');

  const secondDay = 1 + days[0].occurrences.length;
  await scrollTo((secondDay - 2) * 40);
  await tab.click(`.fs-sched-agenda-row[aria-posinset="${secondDay + 1}"]`);
  assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('role')), 'list', 'a click on a day row focuses the list');
  await tab.keyboard.press('ArrowDown');
  const first = await tab.evaluate(() => {
    const list = document.querySelector('.fs-sched-main [role=list]');
    const top = list.getBoundingClientRect().top;
    const a = document.activeElement;
    return { key: a.dataset.key, inSight: a.getBoundingClientRect().top >= top - 1 && a.getBoundingClientRect().top < top + 40 * 2 };
  });
  assert.ok(first.key && first.inSight, `focus on an event at the top of the scrolled list: ${JSON.stringify(first)}`);
  await close(tab);
});

test('agenda: Delete on a focused event removes it in one transaction and focus moves to the next event; undo restores it', { skip }, async () => {
  const tab = await open('?view=agenda&events=0');
  let tx = await seed(tab, [meeting, lunch]);
  await tab.focus(key('a', meeting.start));
  await tab.keyboard.press('Delete');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.equal(await record(tab, 'a'), null);
  assert.equal(await live(tab), 'Deleted Design review');
  assert.equal((await focused(tab)).key, `b@${lunch.start}`, 'focus on the event that took its place');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'a'), meeting);
  await close(tab);
});

test('month "+N more": a click on a listed event opens the editor and a save persists; F2 opens it from the keyboard; Delete removes the event; focus returns to "+N more"', { skip }, async () => {
  // 800 px: a month week then holds the default 3 lanes under the page header.
  const tab = await open('?view=month&events=0', 800);
  const day = Array.from({ length: 5 }, (_, i) => ({ id: `m${i}`, title: `Item ${i}`, start: at(1, 8 + i), end: at(1, 8.5 + i) }));
  let tx = await seed(tab, day);
  const more = '.fs-sched-more';
  assert.equal(await tab.textContent(more), '+2 more', 'precondition: two hidden');

  await tab.click(more);
  await tab.click('.fs-sched-pop button:has-text("Item 4")');
  assert.equal(await popOpen(tab), false, 'the popover closes');
  assert.deepEqual(await editor(tab), { modal: true, name: 'Edit Item 4', title: 'Item 4' });
  await tab.fill('.fs-sched-editor [name=title]', 'Item four');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.equal((await record(tab, 'm4')).title, 'Item four');
  assert.equal((await focused(tab)).cls, 'fs-sched-more', 'focus on the "+N more" holding the saved event');

  await tab.keyboard.press('Enter');
  assert.equal(await popOpen(tab), true);
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('F2');
  assert.equal(await popOpen(tab), false);
  assert.equal((await editor(tab))?.name, 'Edit Item 0', 'F2 on the first listed event');
  await tab.keyboard.press('Escape');
  assert.equal(await editor(tab), null);
  assert.equal((await focused(tab)).cls, 'fs-sched-more', 'Escape returns focus to "+N more"');
  assert.equal(await txCount(tab), tx, 'nothing written');

  await tab.keyboard.press('Enter');
  await tab.focus('.fs-sched-pop button:has-text("Item four")');
  await tab.keyboard.press('Delete');
  assert.equal(await popOpen(tab), false);
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.equal(await record(tab, 'm4'), null);
  assert.equal(await live(tab), 'Deleted Item four');
  assert.equal(await tab.textContent(more), '+1 more');
  assert.equal((await focused(tab)).cls, 'fs-sched-more', 'focus back on "+N more"');
  await close(tab);
});

test('resource "+K": a click on a listed event opens the editor and a save persists; F2 opens it from the keyboard; focus returns to "+K"', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4');
  const row = Array.from({ length: 4 }, (_, i) => ({ id: `r${i}`, title: `Task ${i}`, start: at(0, 10), end: at(0, 11), assignees: [{ resource: 'p0' }] }));
  let tx = await seed(tab, row);
  const more = '.fs-sched-lane[data-row="1"] [data-nav^="more/1/"]';
  assert.equal(await tab.textContent(more), '+1', 'precondition: one hidden past maxLanes');

  await tab.click(more);
  assert.equal(await popOpen(tab), true);
  await tab.click('.fs-sched-pop button:has-text("Task 3")');
  assert.equal(await popOpen(tab), false);
  assert.deepEqual(await editor(tab), { modal: true, name: 'Edit Task 3', title: 'Task 3' });
  await tab.fill('.fs-sched-editor [name=title]', 'Task three');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.equal((await record(tab, 'r3')).title, 'Task three');
  assert.match((await focused(tab)).nav ?? '', /^more\/1\//, 'focus on the "+K" holding the saved event');

  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('F2');
  assert.equal(await popOpen(tab), false);
  assert.match((await editor(tab))?.name ?? '', /^Edit Task/, 'F2 on a listed event');
  await tab.keyboard.press('Escape');
  assert.equal(await editor(tab), null);
  assert.match((await focused(tab)).nav ?? '', /^more\/1\//, 'Escape returns focus to "+K"');
  assert.equal(await txCount(tab), tx, 'nothing written');
  await close(tab);
});

test('Delete key: on a focused event it deletes like the editor; a recurring event asks the scope, Escape keeps it, "Only this event" writes an EXDATE; each is one undo', { skip }, async () => {
  const tab = await open('?events=0');
  let tx = await seed(tab, [meeting, series]);
  await tab.focus(key('a', meeting.start));
  await tab.keyboard.press('Delete');
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.equal(await record(tab, 'a'), null);
  assert.equal(await live(tab), 'Deleted Design review');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-main').contains(document.activeElement)), true, 'focus stays in the grid');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 'a'), meeting);
  tx++;

  await tab.focus(key('s', series.start));
  await tab.keyboard.press('Delete');
  const scope = await tab.evaluate((s) => {
    const d = document.querySelector(s);
    return { modal: d.matches(':modal'), heading: d.querySelector('h2').textContent, buttons: [...d.querySelectorAll('button')].map((b) => b.textContent) };
  }, scopeDialog);
  assert.deepEqual(scope, { modal: true, heading: 'Delete recurring event', buttons: ['Only this event', 'This and following events', 'All events', 'Cancel'] });
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate((s) => document.querySelector(s).open, scopeDialog), false);
  assert.equal(await txCount(tab), tx, 'Escape writes nothing');
  assert.equal((await focused(tab)).key, `s@${series.start}`, 'focus back on the event');

  await tab.keyboard.press('Delete');
  await tab.click(`${scopeDialog} button:text-is("Only this event")`);
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 's'), { ...series, exdate: [series.start] });
  assert.ok((await tab.$(key('s', series.start))) === null, 'this Monday is gone');
  assert.equal(await live(tab), 'Deleted Standup');
  await tab.evaluate(() => window.store.undo());
  assert.deepEqual(await record(tab, 's'), series);

  await tab.focus(key('a', meeting.start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Delete');
  assert.deepEqual(await record(tab, 'a'), meeting, 'Delete during a keyboard move writes nothing');
  await tab.keyboard.press('Escape');
  await close(tab);
});
