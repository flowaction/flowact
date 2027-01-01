// Scheduler detail checks on test/scheduler-detail-fixture, which builds each scheduler from the
// options a test passes: header buttons and the recurring scope dialog by keyboard, an event across midnight, the DST
// days of America/New_York, the default editor's floating check on `keyField` times, `maxLanes`, the resource "+K"
// popover by keyboard, date-only values in far zones and calendar shading in the resource timeline, period loading
// driven answer by answer, and local mode. Builds the fixture into a temp dir. Needs Chrome
// (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';
import { ANCHOR, CALENDARS } from '../src/scheduler-scenario.ts';
import { ENTER_IN_HALF_SUBMITS, sections, typeSections } from './native-sections.mjs';

const skip = browserSkip();
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const HH = 48;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('scheduler-detail-fixture', { config: true });
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/**
 * Polls `fn` in the page. Not `waitForFunction` or `waitForSelector`: after Playwright's own page script runs, Chrome
 * sends a touch's first touchmove as cancelable whatever listeners the page has, so a touch test could not see
 * what the page's own listeners do.
 */
async function until(tab, fn) {
  while (!(await tab.evaluate(fn))) await new Promise((r) => setTimeout(r, 10));
}

async function open(config, wrapper) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(base);
  await until(tab, () => typeof window.mount === 'function');
  await (wrapper ? tab.evaluate(([fw, c]) => window.mountWrapper(fw, c), [wrapper, config]) : tab.evaluate((c) => window.mount(c), config));
  await until(tab, () => document.querySelector('.fs-sched'));
  return tab;
}

const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

const title = (tab) => tab.textContent('.fs-sched-bar h2');
/** Read with evaluate, not a locator, which runs Playwright's page script (see `until`). */
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent.replaceAll('\u200B', ''));
const txCount = (tab) => tab.evaluate(() => window.txLog.length);
const record = (tab, id) => tab.evaluate((id) => window.store.get(id) ?? null, id);
const active = (tab) => tab.evaluate(() => ({ text: document.activeElement.textContent, label: document.activeElement.getAttribute('aria-label'), key: document.activeElement.dataset.key ?? null, nav: document.activeElement.dataset.nav ?? null, inGrid: document.querySelector('.fs-sched-main').contains(document.activeElement) }));
const key = (id, start) => `.fs-sched-ev[data-key="${id}@${start}"]`;
/** Accessible names of the drawn events, in document order. */
const names = (tab) => tab.$$eval('.fs-sched-main .fs-sched-ev', (els) => els.map((e) => e.querySelector('.fs-sched-sr').textContent));
/** Box of each drawn segment of `selector` against the time-grid column holding it. */
const segments = (tab, selector) =>
  tab.$$eval(selector, (els) =>
    els.map((e) => {
      const col = e.closest('.fs-sched-col');
      const c = col.getBoundingClientRect();
      const b = e.getBoundingClientRect();
      return { day: [...document.querySelectorAll('.fs-sched-col')].indexOf(col), top: Math.round(b.top - c.top - col.clientTop), height: Math.round(b.height) };
    }),
  );

test('header buttons work from the keyboard: Tab reaches them in order, Enter and Space navigate, focus stays on the pressed button', { skip }, async () => {
  const tab = await open({});
  // The navigation group runs Previous, Today, Next.
  await tab.keyboard.press('Tab');
  assert.equal((await active(tab)).label, 'Previous week', 'the first Tab stop');
  await tab.keyboard.press('Tab');
  assert.equal((await active(tab)).text, 'Today');
  await tab.keyboard.press('Tab');
  assert.equal((await active(tab)).label, 'Next week');
  await tab.keyboard.press('Enter');
  assert.equal(await title(tab), 'Mar 23 – 29, 2026');
  assert.equal(await live(tab), 'Week view, Mar 23 – 29, 2026');
  await tab.keyboard.press('Space');
  assert.equal(await title(tab), 'Mar 30 – Apr 5, 2026');
  assert.equal((await active(tab)).label, 'Next week', 'focus stays on Next');
  await tab.keyboard.press('Shift+Tab');
  await tab.keyboard.press('Shift+Tab');
  await tab.keyboard.press('Enter');
  assert.equal(await title(tab), 'Mar 23 – 29, 2026');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Space');
  assert.equal(await title(tab), 'Mar 16 – 22, 2026', 'Today');
  assert.equal((await active(tab)).text, 'Today');

  const toMonth = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-bar button')].findIndex((b) => b.dataset.view === 'month') - 1);
  for (let i = 0; i < toMonth; i++) await tab.keyboard.press('Tab');
  assert.equal((await active(tab)).text, 'Month', 'Next, New event when the page creates, Day, Week, then Month');
  await tab.keyboard.press('Enter');
  assert.equal(await title(tab), 'March 2026');
  assert.equal(await tab.getAttribute('[data-view=month]', 'aria-pressed'), 'true');
  assert.equal(await tab.getAttribute('[data-view=week]', 'aria-pressed'), 'false');
  assert.equal(await live(tab), 'Month view, March 2026');
  assert.equal((await active(tab)).text, 'Month', 'focus stays on the view button');
  assert.equal(await tab.$$eval('.fs-sched-bar button[aria-label="Previous month"]', (b) => b.length), 1, 'Previous steps by month');
  await tab.keyboard.press('Shift+Tab');
  await tab.keyboard.press('Space');
  assert.equal(await title(tab), 'Mar 16 – 22, 2026', 'Week by Space');
  assert.equal(await tab.getAttribute('[data-view=week]', 'aria-pressed'), 'true');
  await close(tab);
});

test('an event across midnight shows as two segments, to the end of its first day and from the start of the next; its name keeps the whole span', { skip }, async () => {
  const late = { id: 'n', title: 'Night shift', start: at(0, 22), end: at(1, 2) };
  const tab = await open({ records: [late] });
  assert.deepEqual(await segments(tab, key('n', late.start)), [
    { day: 0, top: 22 * HH, height: 2 * HH },
    { day: 1, top: 0, height: 2 * HH },
  ]);
  assert.deepEqual(await names(tab), ['Night shift, Monday, March 16, 10:00 PM to Tuesday, March 17, 2:00 AM', 'Night shift, Monday, March 16, 10:00 PM to Tuesday, March 17, 2:00 AM']);
  await tab.evaluate(() => window.scheduler.setView('day'));
  await tab.evaluate((d) => window.scheduler.setDate(d), at(1));
  assert.deepEqual(await segments(tab, key('n', late.start)), [{ day: 0, top: 0, height: 2 * HH }], 'the next day shows the part after midnight');
  await close(tab);
});

const NY = 'America/New_York';

test('DST start in New York: the day keeps a 24-hour axis; 1:30 AM EST to 3:30 AM EDT is drawn two hours tall; a keyboard move writes the instants 15 minutes later', { skip }, async () => {
  const spring = { id: 'd', title: 'Deploy', start: '2026-03-08T06:30:00Z', end: '2026-03-08T07:30:00Z' };
  const tab = await open({ fields: 'dateTime', zone: NY, view: 'day', date: Date.UTC(2026, 2, 8), records: [spring] });
  assert.equal(await title(tab), 'Sunday, March 8, 2026');
  const hours = await tab.$$eval('.fs-sched-hour', (els) => els.map((e) => e.textContent));
  assert.equal(hours.length, 24, `hour labels ${hours}`);
  assert.ok(hours.includes('2:00 AM'), 'the skipped hour keeps its row');
  const sel = '.fs-sched-col .fs-sched-ev';
  assert.deepEqual(await segments(tab, sel), [{ day: 0, top: 1.5 * HH, height: 2 * HH }]);
  assert.deepEqual(await names(tab), ['Deploy, Sunday, March 8, 1:30 AM to 3:30 AM']);
  const tx = await txCount(tab);
  await tab.focus(sel);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), tx + 1);
  assert.deepEqual(await record(tab, 'd'), { ...spring, start: '2026-03-08T06:45:00Z', end: '2026-03-08T07:45:00Z' }, 'still one hour long in real time');
  assert.deepEqual(await names(tab), ['Deploy, Sunday, March 8, 1:45 AM to 3:45 AM']);
  await close(tab);
});

test('DST end in New York: 12:30 AM EDT to 1:30 AM EST is drawn one hour tall; Shift+Down keeps the end in the repeated 1:00 hour', { skip }, async () => {
  const fall = { id: 'd', title: 'Backup', start: '2026-11-01T04:30:00Z', end: '2026-11-01T06:30:00Z' };
  const tab = await open({ fields: 'dateTime', zone: NY, view: 'day', date: Date.UTC(2026, 10, 1), records: [fall] });
  assert.equal((await tab.$$eval('.fs-sched-hour', (els) => els.length)), 24);
  const sel = '.fs-sched-col .fs-sched-ev';
  assert.deepEqual(await segments(tab, sel), [{ day: 0, top: 0.5 * HH, height: HH }]);
  assert.deepEqual(await names(tab), ['Backup, Sunday, November 1, 12:30 AM to 1:30 AM']);
  await tab.focus(sel);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await record(tab, 'd'), { ...fall, end: '2026-11-01T06:45:00Z' }, '1:45 AM EST, not 1:45 AM EDT');
  await close(tab);
});

test('DST end in New York on a record zone wall clock: a keyboard move to the first 1:30 AM saves, to the second is refused with the reason', { skip }, async () => {
  // In UTC, 05:30 is the first New York 01:30 (EDT) and 06:30 the second (EST), which a wall clock alone cannot name.
  const rec = { id: 'w', title: 'Window', start: '2026-11-01T00:30', end: '2026-11-01T00:45', zone: NY };
  const tab = await open({ fields: 'local', zone: 'UTC', view: 'day', date: Date.UTC(2026, 10, 1), records: [rec] });
  const sel = '.fs-sched-col .fs-sched-ev';
  const hourLater = async () => {
    await tab.focus(sel);
    await tab.keyboard.press('Enter');
    for (let i = 0; i < 4; i++) await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
  };
  const tx = await txCount(tab);
  await hourLater();
  assert.equal(await txCount(tab), tx + 1);
  const moved = { ...rec, start: '2026-11-01T01:30', end: '2026-11-01T01:45' };
  assert.deepEqual(await record(tab, 'w'), moved);
  await hourLater();
  assert.equal(await live(tab), 'This time occurs twice in America/New_York and this field can save only the earlier one');
  assert.equal(await txCount(tab), tx + 1, 'no write');
  assert.deepEqual(await record(tab, 'w'), moved);
  assert.deepEqual(await names(tab), ['Window, Sunday, November 1, 5:30 AM to 5:45 AM'], 'drawn where it was');
  await close(tab);
});

test('DST end in New York: a create on the second 1:30 AM, by pointer drag or by touch long press and drag, is refused with the reason', { skip }, async (t) => {
  // The new record holds a New York wall clock, and the create starts at 06:30 UTC, the second New York 01:30 (EST).
  const tab = await open({ fields: 'local', zone: 'UTC', view: 'day', date: Date.UTC(2026, 10, 1) });
  await tab.evaluate((zone) => window.remount({ create: ({ start, end }) => ({ id: 'n', title: 'New event', start, end, zone }) }), NY);
  const [from, to] = await tab.evaluate((hh) => {
    document.querySelector('.fs-sched-tg').scrollTop = 5 * hh;
    const col = document.querySelector('.fs-sched-col').getBoundingClientRect();
    const x = col.left + col.width / 2;
    return [{ x, y: col.top + 6.6 * hh }, { x, y: col.top + 7.4 * hh }];
  }, HH);
  const path = Array.from({ length: 10 }, (_, k) => ({ x: from.x, y: from.y + ((to.y - from.y) * (k + 1)) / 10 }));
  const ambiguous = 'This time occurs twice in America/New_York and this field can save only the earlier one';
  const tx = await txCount(tab);

  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (const p of path) await tab.mouse.move(p.x, p.y);
  await tab.mouse.up();
  assert.equal(await live(tab), ambiguous);
  await tab.evaluate(() => (document.querySelector('.fs-sched [role=status]').textContent = ''));
  if (!cdpGate(t)) return close(tab);

  const cdp = await tab.context().newCDPSession(tab);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  await until(tab, () => document.querySelector('.fs-sched-ghost'));
  for (const p of path) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.equal(await live(tab), ambiguous);
  assert.equal(await txCount(tab), tx, 'no write');
  assert.equal(await tab.locator('.fs-sched-ghost').count(), 0, 'no preview left');
  await close(tab);
});

test('editor on keyField times: the field tells floating from zoned, and a keyed start saves in the wall clock it was read in', { skip }, async () => {
  // isoLocalDateTime with a zone key: a record without a zone is floating, one with a zone holds that zone's wall clock.
  const floating = { id: 'f', title: 'Floating', start: '2026-03-17T09:00', end: '2026-03-17T10:00' };
  const zoned = { id: 'z', title: 'Zoned', start: '2026-03-17T09:00', end: '2026-03-17T10:00', zone: NY };
  const tab = await open({ fields: 'local', zone: 'Asia/Seoul', view: 'week', date: ANCHOR, records: [floating, zoned] });
  const startNote = () => tab.$eval('.fs-sched-editor[open] input[aria-label="Start"]', (el) => el.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent).join(' ').trim());
  const editStart = async (id, wall, time) => {
    await tab.focus(key(id, wall));
    await tab.keyboard.press('F2');
    await tab.waitForSelector('.fs-sched-editor[open]');
    const note = await startNote();
    await tab.focus('.fs-sched-editor[open] input[aria-label="Start"]');
    await typeSections(tab, sections('03172026', time));
    if (!ENTER_IN_HALF_SUBMITS) await tab.keyboard.press('ArrowLeft');
    await tab.keyboard.press('Enter');
    return note;
  };
  assert.equal(await editStart('f', Date.UTC(2026, 2, 17, 9), '0930A'), 'Same time in every time zone');
  assert.deepEqual(await record(tab, 'f'), { ...floating, start: '2026-03-17T09:30' }, 'the wall clock as keyed');
  // 09:00 in New York (EDT) is 22:00 in Seoul.
  const note = await editStart('z', Date.UTC(2026, 2, 17, 22), '2130P');
  assert.deepEqual(await record(tab, 'z'), { ...zoned, start: '2026-03-17T08:30' }, '21:30 in Seoul is 08:30 in New York');
  assert.equal(note, 'Asia/Seoul (UTC+09:00) Saved in America/New_York (UTC-04:00)');
  await close(tab);
});

test('editor on keyField times: each end shows the zone its own field saves in', { skip }, async () => {
  const split = { id: 't', title: 'Trip', start: '2026-03-17T09:00', end: '2026-03-17T14:00', zone: NY, endZone: 'Europe/London' };
  const same = { id: 'u', title: 'Call', start: '2026-03-18T09:00', end: '2026-03-18T10:00', zone: NY, endZone: NY };
  const tab = await open({ fields: 'split', zone: 'Asia/Seoul', view: 'week', date: ANCHOR, records: [split, same] });
  const note = (label) => tab.$eval(`.fs-sched-editor[open] input[aria-label="${label}"]`, (el) => el.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent).join(' ').trim());
  const notes = async (id, wall) => {
    await tab.focus(key(id, wall));
    await tab.keyboard.press('F2');
    await tab.waitForSelector('.fs-sched-editor[open]');
    const shown = [await note('Start'), await note('End')];
    await tab.keyboard.press('Escape');
    return shown;
  };
  // 09:00 in New York (EDT) and 14:00 in London (GMT) are 22:00 and 23:00 in Seoul.
  assert.deepEqual(await notes('t', Date.UTC(2026, 2, 17, 22)), ['Asia/Seoul (UTC+09:00) Saved in America/New_York (UTC-04:00)', 'Asia/Seoul (UTC+09:00) Saved in Europe/London (UTC+00:00)']);
  assert.deepEqual(await notes('u', Date.UTC(2026, 2, 18, 22)), ['Asia/Seoul (UTC+09:00) Saved in America/New_York (UTC-04:00)', 'Asia/Seoul (UTC+09:00) Saved in America/New_York (UTC-04:00)']);
  await close(tab);
});

// New York skips 02:00 to 03:00 on 2026-03-08. London keeps GMT until 2026-03-29.
/** Opens `rec`'s editor from its event at `wall`, types 2026-03-08 02:30 into End, and saves; returns what each input showed. */
async function gapEnd(rec, wall) {
  const tab = await open({ fields: 'split', zone: NY, view: 'week', date: Date.UTC(2026, 2, 8), records: [rec] });
  const note = (label) => tab.$eval(`.fs-sched-editor[open] input[aria-label="${label}"]`, (el) => el.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent).join(' ').trim());
  await tab.focus(key(rec.id, wall));
  await tab.keyboard.press('F2');
  await tab.waitForSelector('.fs-sched-editor[open]');
  await tab.focus('.fs-sched-editor[open] input[aria-label="End"]');
  await typeSections(tab, sections('03082026', '0230A'), 'Tab');
  const shown = { start: await note('Start'), end: await note('End'), type: await tab.$eval('.fs-sched-editor[open] input[aria-label="End"]', (el) => el.type) };
  if (!ENTER_IN_HALF_SUBMITS) await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('Enter');
  const saved = await record(tab, rec.id);
  await close(tab);
  return { shown, saved };
}

test('editor on keyField times: a zoned start beside a floating end; a gap time on the floating end is typed as is', { skip }, async () => {
  const rec = { id: 'm', title: 'Move', start: '2026-03-08T06:00', end: '2026-03-08T05:00', zone: 'Europe/London' };
  const { shown, saved } = await gapEnd(rec, Date.UTC(2026, 2, 8, 1));
  assert.deepEqual(shown, { start: 'America/New_York (UTC-05:00) Saved in Europe/London (UTC+00:00)', end: 'Same time in every time zone', type: 'datetime-local' }, 'no zone and no gap note on the floating end');
  assert.deepEqual(saved, { ...rec, end: '2026-03-08T02:30' }, 'the floating wall clock as typed');
});

test('editor on keyField times: a floating start beside a zoned end; a gap time on the zoned end is noted and orders by its saved instant', { skip }, async () => {
  const rec = { id: 'n', title: 'Night', start: '2026-03-08T03:00', end: '2026-03-08T09:00', endZone: 'Europe/London' };
  const { shown, saved } = await gapEnd(rec, Date.UTC(2026, 2, 8, 3));
  assert.deepEqual(shown, { start: 'Same time in every time zone', end: 'America/New_York (UTC-04:00) Saved in Europe/London (UTC+00:00) Skipped by a clock change, taken as 03:30', type: 'datetime-local' });
  // 03:30 EDT, 07:30 UTC, is after the floating 03:00 drawn at 03:00 EDT.
  assert.deepEqual(saved, { ...rec, end: '2026-03-08T07:30' }, 'the London wall clock of the saved instant');
});

const series = { id: 's', title: 'Standup', start: at(0, 9), end: at(0, 9.5), rrule: 'FREQ=WEEKLY;BYDAY=MO' };
const scopeDialog = '.fs-sched-dialog:not(.fs-sched-editor)';

/** Picks up the Monday instance of `series` with Enter, moves it a day with ArrowRight, and drops it with Enter. */
async function keyboardDrop(tab, start = series.start) {
  await tab.focus(key('s', start));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
}
const dialogState = (tab) => tab.evaluate((s) => {
  const d = document.querySelector(s);
  return { open: d.open, focused: d.contains(document.activeElement) ? document.activeElement.textContent : null };
}, scopeDialog);

test('recurring: a keyboard drop opens the scope dialog with focus on its first choice; Tab and Enter, or Space, pick a scope; Escape cancels', { skip }, async () => {
  const tab = await open({ records: [series] });
  let tx = await txCount(tab);
  await keyboardDrop(tab);
  assert.deepEqual(await dialogState(tab), { open: true, focused: 'Only this event' });
  assert.equal(await tab.textContent(`${scopeDialog} h2`), 'Edit recurring event');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Tab');
  assert.equal((await dialogState(tab)).focused, 'All events');
  await tab.keyboard.press('Enter');
  assert.equal((await dialogState(tab)).open, false);
  assert.equal(await txCount(tab), ++tx, 'one transaction');
  assert.deepEqual(await record(tab, 's'), { ...series, start: at(1, 9), end: at(1, 9.5), rrule: 'FREQ=WEEKLY;BYDAY=TU' });
  assert.equal((await active(tab)).key, `s@${at(1, 9)}`, 'focus on the moved instance');

  await keyboardDrop(tab, at(1, 9));
  await tab.keyboard.press('Space');
  assert.equal(await txCount(tab), ++tx);
  const exception = await tab.evaluate(() => window.store.ids().filter((id) => id !== 's').map((id) => window.store.get(id)));
  assert.deepEqual(exception, [{ ...series, id: 'x0', start: at(2, 9), end: at(2, 9.5), rrule: undefined, rid: { series: 's', start: at(1, 9) } }].map((r) => JSON.parse(JSON.stringify(r))), '"Only this event" by Space');

  await tab.click('.fs-sched-bar button[aria-label="Next week"]');
  await keyboardDrop(tab, at(8, 9));
  await tab.keyboard.press('Escape');
  assert.equal((await dialogState(tab)).open, false);
  assert.equal(await live(tab), 'Move cancelled');
  assert.equal(await txCount(tab), tx, 'Escape writes nothing');
  assert.equal((await active(tab)).key, `s@${at(8, 9)}`, 'focus back on the instance');
  await close(tab);
});

const ev = (id, start, end, who) => ({ id, title: `Task ${id}`, start, end, ...(who && { assignees: who.map((resource) => ({ resource })) }) });
const lane = (row) => `.fs-sched-lane[data-row="${row}"]`;

test('maxLanes: 1 shows one lane per resource row and per month cell, with the rest behind "+K" and "+N more"', { skip }, async () => {
  const records = [ev('a', at(0, 9), at(0, 10), ['p0']), ev('b', at(0, 9.5), at(0, 11), ['p0']), ev('c', at(0, 9.75), at(0, 10.5), ['p0']), ev('d', at(0, 14), at(0, 15), ['p0'])];
  const tab = await open({ people: 2, view: 'resource-day', maxLanes: 1, records });
  const row = await tab.$eval(lane(1), (cell) => ({
    events: [...cell.querySelectorAll('.fs-sched-ev')].map((e) => e.dataset.key),
    tops: [...cell.querySelectorAll('.fs-sched-ev')].map((e) => Math.round(e.getBoundingClientRect().top - cell.getBoundingClientRect().top)),
    more: [...cell.querySelectorAll('.fs-sched-overflow')].map((e) => [e.textContent, e.getAttribute('aria-label')]),
  }));
  assert.deepEqual(row.events, [`a@${at(0, 9)}`, `d@${at(0, 14)}`]);
  assert.deepEqual(row.tops, [2, 2], 'one lane');
  assert.deepEqual(row.more.map((m) => m[0]), ['+2']);
  assert.match(row.more[0][1], /^\+2 more events, /);

  await tab.evaluate(() => window.scheduler.setView('month'));
  const cell = await tab.evaluate(() => {
    const day = document.querySelectorAll('.fs-sched-week [role=gridcell]')[21];
    return { events: day.querySelectorAll('.fs-sched-ev').length, more: day.querySelector('.fs-sched-more')?.textContent };
  });
  assert.deepEqual(cell, { events: 1, more: '+3 more' }, 'Monday, March 16 in the month grid');
  await close(tab);
});

test('maxLanes past 24: E and Shift+E from a month cell step by day before lane', { skip }, async () => {
  const records = [...Array.from({ length: 30 }, (_, i) => ev(`a${i}`, at(0, 10 + i / 4), at(0, 10.25 + i / 4))), ev('b0', at(1, 9), at(1, 10)), ev('b1', at(1, 11), at(1, 12))];
  const tab = await open({ view: 'month', maxLanes: 30, records });
  const reached = [];
  for (const k of ['e', 'Shift+E']) {
    await tab.evaluate(() => document.querySelectorAll('.fs-sched-week [role=gridcell]')[22].focus());
    await tab.keyboard.press(k);
    reached.push((await active(tab)).key);
  }
  assert.deepEqual(reached, [`b0@${at(1, 9)}`, `a29@${at(0, 17.25)}`], 'from Tuesday, March 17');
  await close(tab);
});

test('resource "+K" by keyboard: Enter opens the list of every hidden event, Escape returns to "+K"; Enter on an item picks it up and Down then Enter moves it to the next resource', { skip }, async () => {
  const records = Array.from({ length: 5 }, (_, i) => ev(`r${i}`, at(0, 10), at(0, 11), ['p0']));
  const tab = await open({ people: 2, view: 'resource-day', records });
  const more = `${lane(1)} .fs-sched-overflow`;
  assert.equal(await tab.textContent(more), '+2');
  await tab.focus(more);
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open')), true);
  assert.deepEqual(await tab.$$eval('.fs-sched-pop button', (bs) => bs.map((b) => b.textContent.split(',')[0])), ['Task r3', 'Task r4']);
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open')), false);
  assert.match((await active(tab)).nav ?? '', /^more\/1\//, 'focus back on "+K"');

  const tx = await txCount(tab);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Enter');
  assert.match(await live(tab), /^Moving Task r3\./);
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  assert.equal(await txCount(tab), tx + 1, 'one transaction');
  assert.deepEqual(await record(tab, 'r3'), { ...records[3], assignees: [{ resource: 'p1' }] });
  assert.deepEqual([(await active(tab)).key, await tab.evaluate(() => document.activeElement.dataset.row)], [`r3@${at(0, 10)}`, '2'], 'focus on the moved event in its new row');
  await close(tab);
});

for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
  test(`resource timeline in ${zone}: a date-only event covers its own date, and a keyboard move writes the next date as a date`, { skip }, async () => {
    const holiday = { id: 'h', title: 'Holiday', start: '2026-03-17', end: '2026-03-17', assignees: [{ resource: 'p0' }] };
    const tab = await open({ fields: 'date', zone, people: 2, view: 'resource-week', records: [holiday] });
    const box = () =>
      tab.$eval(`${lane(1)} .fs-sched-ev`, (e) => {
        const c = e.closest('.fs-sched-lane').getBoundingClientRect();
        const b = e.getBoundingClientRect();
        return { left: (b.left - c.left) / c.width, width: b.width / c.width };
      });
    const b = await box();
    assert.ok(Math.abs(b.left - 1 / 7) < 0.005 && Math.abs(b.width - 1 / 7) < 0.01, `Tuesday's cell: ${JSON.stringify(b)}`);
    assert.deepEqual(await names(tab), ['Holiday, Tuesday, March 17, all day, Hana Seo']);
    await tab.focus(`${lane(1)} .fs-sched-ev`);
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowRight');
    await tab.keyboard.press('Enter');
    assert.deepEqual(await record(tab, 'h'), { ...holiday, start: '2026-03-18', end: '2026-03-18' });
    await tab.evaluate((d) => {
      window.scheduler.setView('resource-day');
      window.scheduler.setDate(d);
    }, at(2));
    const day = await box();
    assert.ok(Math.abs(day.left) < 0.005 && day.width > 0.99, `the whole day: ${JSON.stringify(day)}`);
    await close(tab);
  });
}

test('resource rows shade exactly the hour and day cells in which their WorkCalendar has no working minute', { skip }, async () => {
  for (const [view, cells, minutes] of [['resource-day', 24, 60], ['resource-week', 7, 1440]]) {
    const tab = await open({ people: 4, view });
    const shaded = await tab.$$eval('.fs-sched-lane', (lanes, n) =>
      lanes.map((cell) => {
        const r = cell.getBoundingClientRect();
        const boxes = [...cell.querySelectorAll('.fs-sched-shade')].map((s) => s.getBoundingClientRect());
        return Array.from({ length: n }, (_, i) => r.left + ((i + 0.5) / n) * r.width).map((x) => boxes.some((b) => b.left <= x && x <= b.right));
      }), cells);
    for (const [row, cal] of [[1, 'office'], [2, 'early'], [3, undefined], [4, 'office']]) {
      const calendar = CALENDARS.get(cal);
      const want = Array.from({ length: cells }, (_, i) => {
        if (!calendar) return false;
        const from = ANCHOR / MIN + i * minutes;
        for (let t = from; t < from + minutes; t++) if (calendar.isWorking(t)) return false;
        return true;
      });
      assert.deepEqual(shaded[row], want, `${view} row ${row} (${cal ?? 'no calendar'})`);
    }
    assert.ok(shaded[0].every((s) => !s), `${view}: Unassigned unshaded`);
    await tab.close();
  }
});

const periods = (tab) => tab.evaluate(() => window.server.log());
const answer = (tab, i) => tab.evaluate((i) => window.server.calls[i].answer(), i);
const fail = (tab, i) => tab.evaluate((i) => window.server.calls[i].fail('Server unavailable'), i);
const status = (tab) => tab.evaluate(() => ({ busy: document.querySelector('.fs-sched-main').getAttribute('aria-busy'), text: document.querySelector('.fs-sched-load').textContent }));
const settle = (tab) => tab.evaluate(() => new Promise((r) => setTimeout(r, 0)));
const LOADING = { busy: 'true', text: 'Loading events…' };
const IDLE = { busy: null, text: '' };
const FAILED = { busy: null, text: 'Events did not load: Server unavailable Retry' };
const week = [ev('w1', at(0, 9), at(0, 10)), ev('w2', at(1, 13), at(1, 14))];
const nextWeek = [ev('n1', at(7, 9), at(7, 10))];
const step = (tab, dir) => tab.click(`.fs-sched-bar button[aria-label="${dir} week"]`);
const drawn = (tab) => tab.$$eval('.fs-sched-main .fs-sched-ev', (els) => [...new Set(els.map((e) => e.dataset.key.split('@')[0]))].sort());

test('period: a late answer for a week no longer shown leaves the busy state alone, and so does a late failure', { skip }, async () => {
  for (const late of ['answer', 'failure']) {
    const tab = await open({ server: [...week, ...nextWeek] });
    await step(tab, 'Next');
    assert.deepEqual((await periods(tab)).map((c) => c.period), ['2026-03-16..2026-03-23', '2026-03-23..2026-03-30']);
    await (late === 'answer' ? answer(tab, 0) : fail(tab, 0));
    await settle(tab);
    assert.deepEqual(await status(tab), LOADING, `${late}: the shown week is still loading`);
    assert.equal(await live(tab), 'Week view, Mar 23 – 29, 2026', `${late}: nothing announced`);
    assert.equal((await periods(tab)).length, 2, `${late}: no side weeks asked for the old week`);
    await answer(tab, 1);
    await settle(tab);
    assert.deepEqual(await status(tab), IDLE);
    assert.deepEqual(await drawn(tab), ['n1']);
    assert.deepEqual((await periods(tab)).slice(2).map((c) => c.period), late === 'answer' ? ['2026-03-30..2026-04-06'] : ['2026-03-16..2026-03-23', '2026-03-30..2026-04-06'], `${late}: then only the weeks around it not yet received`);
    await close(tab);
  }
});

test('period: the request of a week left before its answer is not aborted; its answer is kept, and going back shows that week without asking again', { skip }, async () => {
  const tab = await open({ server: [...week, ...nextWeek] });
  await step(tab, 'Next');
  await answer(tab, 1);
  await settle(tab);
  assert.deepEqual((await periods(tab)).map((c) => [c.period, c.state]), [
    ['2026-03-16..2026-03-23', 'pending'],
    ['2026-03-23..2026-03-30', 'answered'],
    ['2026-03-30..2026-04-06', 'pending'],
  ]);
  await answer(tab, 0);
  await settle(tab);
  assert.deepEqual(await status(tab), IDLE, 'the late answer does not show a busy state');
  await step(tab, 'Previous');
  assert.deepEqual(await status(tab), IDLE, 'the received week shows at once');
  assert.deepEqual(await drawn(tab), ['w1', 'w2']);
  assert.deepEqual((await periods(tab)).slice(3).map((c) => c.period), ['2026-03-09..2026-03-16'], 'only the week before it is asked for');
  await close(tab);
});

test('period: moving to another week clears a failed week\'s error; a failed week before or after the shown one shows no error and is asked for again when it shows', { skip }, async () => {
  const tab = await open({ server: [...week, ...nextWeek] });
  await fail(tab, 0);
  await settle(tab);
  assert.deepEqual(await status(tab), FAILED);
  await step(tab, 'Next');
  assert.deepEqual(await status(tab), LOADING, 'the error is gone once another week loads');
  await answer(tab, 1);
  await settle(tab);
  assert.deepEqual(await status(tab), IDLE);
  assert.deepEqual((await periods(tab)).slice(2).map((c) => c.period), ['2026-03-16..2026-03-23', '2026-03-30..2026-04-06'], 'the failed week counts as not received');
  await fail(tab, 2);
  await fail(tab, 3);
  await settle(tab);
  assert.deepEqual(await status(tab), IDLE, 'side weeks fail quietly');
  assert.equal(await live(tab), 'Week view, Mar 23 – 29, 2026');
  await step(tab, 'Next');
  assert.deepEqual(await status(tab), LOADING);
  assert.equal((await periods(tab))[4].period, '2026-03-30..2026-04-06', 'the failed side week, now shown, is asked for again');
  await answer(tab, 4);
  await settle(tab);
  assert.deepEqual(await status(tab), IDLE);
  await close(tab);
});

test('period: Retry by keyboard moves focus to the view\'s Tab stop while the week loads, and focus stays there when it fails again', { skip }, async () => {
  const tab = await open({ server: week });
  await fail(tab, 0);
  await settle(tab);
  await tab.focus('.fs-sched-load button');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await status(tab), LOADING);
  const stop = await active(tab);
  assert.equal(stop.inGrid, true, `focus is in the view: ${JSON.stringify(stop)}`);
  assert.match(stop.label ?? '', /^Time slot, /);
  await fail(tab, 1);
  await settle(tab);
  assert.deepEqual(await status(tab), FAILED);
  assert.equal(await live(tab), 'Events did not load: Server unavailable');
  assert.equal((await active(tab)).inGrid, true, 'still in the view');
  // Back past the seven view buttons (Week agenda and Day timeline included) and, when the page creates, the
  // New event action before them.
  const back = 8 + (await tab.locator('.fs-sched-new').count());
  for (let i = 0; i < back; i++) await tab.keyboard.press('Shift+Tab');
  assert.equal((await active(tab)).text, 'Retry', 'back past New event and the seven view buttons to Retry');
  await tab.keyboard.press('Space');
  await answer(tab, 2);
  await settle(tab);
  assert.deepEqual(await status(tab), IDLE);
  assert.deepEqual(await drawn(tab), ['w1', 'w2']);
  await close(tab);
});

test('period: with the toolbar hidden the load line, its error and Retry still show, and Retry keeps the focus in the view', { skip }, async () => {
  const tab = await open({ server: week, toolbar: false });
  const bar = () => tab.$eval('.fs-sched-bar', (e) => Math.round(e.getBoundingClientRect().height));
  assert.equal(await tab.$$eval('.fs-sched-bar[role=toolbar]', (els) => els.length), 0, 'the toolbar is out');
  assert.deepEqual(await status(tab), LOADING, 'the busy state shows without it');
  assert.ok((await bar()) > 0, 'the bar makes room for the load line');

  await fail(tab, 0);
  await settle(tab);
  assert.deepEqual(await status(tab), FAILED, 'the error and Retry show');
  await tab.focus('.fs-sched-load button');
  assert.equal((await active(tab)).text, 'Retry', 'Retry is the Tab stop the error adds');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await status(tab), LOADING);
  assert.equal((await active(tab)).inGrid, true, 'the focus Retry held went to the view, not the body');

  await answer(tab, 1);
  await settle(tab);
  assert.deepEqual(await status(tab), IDLE);
  assert.deepEqual(await drawn(tab), ['w1', 'w2'], 'the week the retry loaded is drawn');
  assert.equal(await bar(), 0, 'the bar gives the room back once the load is done');
  await close(tab);
});

test('period: a scheduler recreated in another zone on the same connection aborts the old zone\'s request and asks again in the new zone', { skip }, async () => {
  const timed = { id: 't', title: 'Call', start: '2026-03-17T00:00:00Z', end: '2026-03-17T01:00:00Z' };
  const tab = await open({ fields: 'dateTime', zone: 'Asia/Seoul', server: [timed] });
  await tab.evaluate(() => window.remount({ zone: 'America/New_York' }));
  assert.deepEqual(await periods(tab), [
    { period: '2026-03-16..2026-03-23', zone: 'Asia/Seoul', state: 'aborted' },
    { period: '2026-03-16..2026-03-23', zone: 'America/New_York', state: 'pending' },
  ]);
  assert.deepEqual(await status(tab), LOADING);
  await answer(tab, 1);
  await settle(tab);
  assert.deepEqual(await status(tab), IDLE);
  assert.deepEqual(await names(tab), ['Call, Monday, March 16, 8:00 PM to 9:00 PM']);
  assert.equal(await tab.$$eval('.fs-sched', (s) => s.length), 1);
  await close(tab);
});

test('period: the resource views ask for the shown day or week and the ones around it, and draw the answer in the resource rows', { skip }, async () => {
  const records = [ev('a', at(0, 9), at(0, 10), ['p0']), ev('b', at(0, 13), at(0, 14), ['p1']), ev('c', at(3, 9), at(3, 10))];
  const tab = await open({ people: 2, view: 'resource-day', server: records });
  assert.deepEqual(await status(tab), LOADING);
  await answer(tab, 0);
  await settle(tab);
  assert.deepEqual(await status(tab), IDLE);
  const rows = await tab.$$eval('.fs-sched-lane', (cells) => cells.map((c) => [...c.querySelectorAll('.fs-sched-ev')].map((e) => e.dataset.key.split('@')[0])));
  assert.deepEqual(rows, [[], ['a'], ['b']]);
  await tab.click('.fs-sched-bar button[data-view="resource-week"]');
  assert.deepEqual(await status(tab), LOADING);
  await tab.evaluate(() => window.server.answerAll());
  await settle(tab);
  await tab.evaluate(() => window.server.answerAll());
  await settle(tab);
  assert.deepEqual((await periods(tab)).map((c) => c.period), [
    '2026-03-16..2026-03-17',
    '2026-03-15..2026-03-16',
    '2026-03-17..2026-03-18',
    '2026-03-18..2026-03-23',
    '2026-03-09..2026-03-15',
    '2026-03-23..2026-03-30',
  ]);
  assert.deepEqual(await status(tab), IDLE);
  assert.deepEqual(await tab.$$eval(`${lane(0)} .fs-sched-ev`, (els) => els.map((e) => e.dataset.key.split('@')[0])), ['c'], 'Thursday\'s unassigned event arrived with the week');
  await close(tab);
});

test('local mode: without a connection, or with one whose provider has no loadPeriod, the scheduler shows the store with no busy state or load status', { skip }, async () => {
  for (const config of [{ records: week }, { full: week }]) {
    const tab = await open(config);
    await tab.waitForSelector('.fs-sched-main .fs-sched-ev');
    assert.deepEqual(await status(tab), IDLE, JSON.stringify(Object.keys(config)));
    assert.equal(await tab.isVisible('.fs-sched-load'), false);
    assert.deepEqual(await drawn(tab), ['w1', 'w2']);
    await step(tab, 'Next');
    assert.deepEqual(await status(tab), IDLE);
    await close(tab);
  }
});
