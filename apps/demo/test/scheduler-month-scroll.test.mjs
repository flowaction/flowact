// The month view that scrolls on (`monthScroll`): what is in the DOM and how high the pane is, the month the title and the
// date follow, the steps and the saved date, gestures by mouse, finger and keys over months and what brings them back, the
// keys, the focus of a week that leaves the DOM, what a provider of ranges is asked, and what the scene and the sheet hold.
// The vanilla page is the package source bundled by esbuild (vite's); the wrappers are the demo build's pages.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';
import { demoDist } from './demo-dist.mjs';

const repo = new URL('../../../', import.meta.url).pathname;
const skip = browserSkip();
const touchSkip = skip || (browserName() !== 'chromium' && 'touch comes through the devtools protocol');
const FONT = Array.from(testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), 500])), name: 'TestSans' }));
const H = 3_600_000;
const day = (month, date, year = 2026) => Date.UTC(year, month - 1, date);

let browser, server;
let bundle = '';
before(async () => {
  if (skip) return;
  const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
  const entry = ["export { createScheduler, schedulerMonthScroll, schedulerScene, schedulerSheet } from './packages/scheduler/src/index.ts';", "export { connect, createStore } from './packages/data/src/index.ts';", "export { readFont } from './packages/export/src/index.ts';"].join('\n');
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'ts' }, bundle: true, format: 'iife', globalName: 'FS', write: false, logLevel: 'error' });
  bundle = out.outputFiles[0].text;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** Events `[id, month, day, hour, length in days]`, without an hour all day; the scheduler opens on March 25, 2026. */
async function open({ events = [], options = {}, dir = 'ltr', size = [1000, 700], touch = false, served = false, slow = 0, scroll = {}, busy = 0, blockedDay } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, ...(touch && { hasTouch: true, isMobile: true }) });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.setContent(`<!doctype html><body style="margin:0"><div id="c" dir="${dir}" style="height:${size[1]}px;font:14px sans-serif"></div>`);
  await page.addScriptTag({ content: bundle });
  await page.evaluate(
    ({ events, options, served, slow, scroll, busy, blockedDay, H }) => {
      const { connect, createScheduler, createStore, schedulerMonthScroll } = globalThis.FS;
      const records = events.map(([id, month, date, hour, days = 1, more]) => {
        const start = Date.UTC(2026, month - 1, date, hour ?? 0);
        return { id, title: id, start, end: start + (hour === undefined || hour === null ? days * 24 * H : H), allDay: hour === undefined || hour === null, ...more };
      });
      for (let i = 0; i < busy; i++) {
        const start = Date.UTC(2026, 0, 1 + Math.floor((i * 365 * 6) / busy), 8 + (i % 9));
        records.push({ id: `n${i}`, title: `Event ${i}`, start, end: start + H, allDay: false });
      }
      const store = createStore({ getId: (r) => r.id, records: served ? [] : records });
      Object.assign(globalThis, { store, said: [], dates: [], asked: [], records });
      const provider = {
        async loadPeriod({ period }) {
          globalThis.asked.push([period.from, period.to]);
          if (slow) await new Promise((r) => setTimeout(r, slow));
          return records.filter((r) => r.start < period.to && r.end > period.from);
        },
        async save() { return { records: [] }; },
      };
      globalThis.scheduler = createScheduler(document.getElementById('c'), {
        store,
        fields: { start: (r) => r.start, end: (r) => r.end, allDay: (r) => r.allDay, rrule: (r) => r.rrule, exdate: (r) => r.exdate, recurrenceId: (r) => r.rid },
        writer: { newId: () => 'new', write: (r, v) => ({ ...r, ...v }) },
        title: (r) => r.title,
        create: (range) => ({ id: 'made', title: 'made', ...range }),
        locale: 'en-US',
        zone: 'UTC',
        view: 'month',
        date: Date.UTC(2026, 2, 25),
        now: () => Date.UTC(2026, 2, 25, 10),
        onDateChange: (d) => globalThis.dates.push(d),
        monthScroll: schedulerMonthScroll(scroll),
        ...(blockedDay !== undefined && { blocked: () => [{ from: blockedDay, to: blockedDay + 24 * H }] }),
        ...(served && { connection: connect(store, provider, { getId: (r) => r.id }) }),
        ...options,
      });
      const live = document.querySelector('[role=status]');
      new MutationObserver(() => live.textContent && globalThis.said.push(live.textContent)).observe(live, { childList: true, characterData: true, subtree: true });
    },
    { events, options, served, slow, scroll, busy, blockedDay, H },
  );
  return page;
}
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const range = (page) => page.evaluate(() => { const r = globalThis.scheduler.getRange(); return [r.from, r.to]; });
const date = (page) => page.evaluate(() => globalThis.scheduler.getDate());
const dates = (page) => page.evaluate(() => globalThis.dates);
const record = (page, id) => page.evaluate((id) => { const r = globalThis.store.get(id); return r && [r.start, r.end]; }, id);
const heard = (page, text) => page.waitForFunction((t) => globalThis.said.some((s) => s.includes(t)), text).catch(async () => assert.fail(`not said: ${text}\n${(await page.evaluate(() => globalThis.said)).join('\n')}`));
const title = (page, text) => page.waitForFunction((t) => document.querySelector('.fs-toolbar-title').textContent.includes(t), text, { timeout: 8000 }).catch(async () => assert.fail(`title is ${await page.textContent('.fs-toolbar-title')}, not ${text}`));
const focused = (page) => page.evaluate(() => { const a = document.activeElement; return a.getAttribute('role') === 'grid' ? 'grid' : a.querySelector('.fs-sched-sr')?.textContent; });
const ev = (page, id) => page.locator(`.fs-sched-ev[data-key^="${id}@"]`).first();
const mid = (b) => [b.x + b.width / 2, b.y + b.height / 2];
const cellOf = (page, name) => page.locator('.fs-sched-cell', { has: page.locator(`.fs-sched-sr:text-matches("(^|, )${name}$")`) });
const cell = async (page, name) => mid(await cellOf(page, name).boundingBox());
const edge = async (page, side, column = 3) => {
  const b = await page.locator('.fs-sched-weeks').boundingBox();
  return [b.x + (b.width / 7) * (column + 0.5), side === 'bottom' ? b.y + b.height - 4 : b.y + 4];
};
/** Moves a drag off the edge, so the scroll stops, and onto the day in the middle of the view: its name and its midnight. */
const onto = async (page) => {
  const b = await page.locator('.fs-sched-weeks').boundingBox();
  const at = [b.x + b.width / 2, b.y + b.height / 2];
  await page.mouse.move(...at, { steps: 3 });
  await page.waitForTimeout(100);
  await page.mouse.move(at[0] + 2, at[1]);
  return page.evaluate(([x, y]) => {
    const name = document.elementsFromPoint(x, y).find((e) => e.matches('.fs-sched-cell')).querySelector('.fs-sched-sr').textContent.split(', ').slice(-2).join(', ');
    return { name, at: Date.parse(`${name.split(', ')[1]} ${new Date(globalThis.scheduler.getDate()).getUTCFullYear()} UTC`) };
  }, at);
};
/** The pane: its scroll, its height and that of its content, its weeks, and the starts of those in view. */
const pane = (page) => page.evaluate(() => {
  const p = document.querySelector('.fs-sched-weeks');
  const box = p.getBoundingClientRect();
  const weeks = [...p.querySelectorAll('.fs-sched-week')];
  const inView = weeks.filter((w) => { const r = w.getBoundingClientRect(); return r.top >= box.top - 1 && r.bottom <= box.bottom + 1; });
  return { top: p.scrollTop, height: p.clientHeight, full: p.scrollHeight, weeks: weeks.length, first: inView[0]?.querySelector('.fs-sched-num').textContent, seen: inView.length, row: weeks[0].getBoundingClientRect().height };
});
/** Scrolls by `weeks`, a week at a time. */
const roll = (page, weeks) => page.evaluate(async (weeks) => {
  const p = document.querySelector('.fs-sched-weeks');
  const row = p.querySelector('.fs-sched-week').getBoundingClientRect().height;
  for (let i = 0; i < Math.abs(weeks); i++) {
    p.scrollTop += Math.sign(weeks) * row;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }
}, weeks);

for (const dir of ['ltr', 'rtl'])
  test(`${dir}: the weeks go on both ways, few are in the DOM, and the height of the pane never changes`, { skip }, async () => {
    const page = await open({ dir, events: [['call', 3, 20, 9], ['far', 9, 16, 9]] });
    const at = await pane(page);
    assert.equal(at.seen, 6);
    assert.match(at.first, /February 23$/, 'the month starts at the top, as in the month view');
    assert.ok(at.weeks <= 15, `${at.weeks} weeks`);
    assert.equal(await page.locator('[data-out]').count(), 0);
    const where = () => page.evaluate(() => { const c = [...document.querySelectorAll('.fs-sched-sr')].find((e) => e.textContent.endsWith('Wednesday, April 1')).closest('.fs-sched-cell').getBoundingClientRect(); return c.top; });
    const before = await where();
    await roll(page, 3);
    assert.ok(Math.abs(before - (await where()) - 3 * at.row) < 2, 'a day moves with the scroll and by nothing else');
    await roll(page, 23);
    await title(page, 'September 2026');
    assert.equal(await ev(page, 'far').count(), 1);
    assert.equal(await ev(page, 'call').count(), 0);
    const later = await pane(page);
    assert.equal(later.full, at.full);
    assert.ok(later.weeks <= 15);
    await roll(page, -40);
    await title(page, 'December 2025');
    assert.equal((await pane(page)).full, at.full);
    const [a, b] = await page.$$eval('.fs-sched-week', (all) => [...all[0].children].slice(0, 2).map((c) => c.getBoundingClientRect().x));
    assert.ok(dir === 'rtl' ? a > b : a < b);
    await done(page);
  });

test('at the end of what the pane holds the weeks go on, and the view does not move', { skip }, async () => {
  const page = await open();
  const first = await pane(page);
  await page.evaluate(() => void (document.querySelector('.fs-sched-weeks').scrollTop = 1e9));
  await page.waitForFunction(() => globalThis.scheduler.getDate() > Date.UTC(2035, 0, 1));
  const now = await pane(page);
  assert.equal(now.full, first.full);
  assert.ok(now.top < now.full * 0.6 && now.top > now.full * 0.4, 'the scroll is back in the middle');
  assert.equal(now.seen, 6);
  const was = await date(page);
  await roll(page, 10);
  assert.ok((await date(page)) > was);
  await page.evaluate(() => globalThis.scheduler.setDate(Date.UTC(1, 0, 15) - (Date.UTC(1, 0, 1) - new Date(0).setUTCFullYear(1, 0, 1))));
  assert.ok((await pane(page)).seen >= 6, 'the first year');
  await page.evaluate(() => globalThis.scheduler.setDate(Date.UTC(9999, 11, 20)));
  await title(page, 'December 9999');
  assert.ok((await pane(page)).seen >= 6, 'the last year');
  await page.evaluate(() => globalThis.scheduler.next());
  await title(page, 'December 9999');
  await done(page);
});

test('the title, the date and the range follow the view, and the date is reported once the scroll rests', { skip }, async () => {
  const page = await open();
  assert.deepEqual(await range(page), [day(2, 23), day(4, 6)]);
  await roll(page, 9);
  await title(page, 'May 2026');
  assert.equal(await date(page), day(5, 1));
  assert.deepEqual(await range(page), [day(4, 27), day(6, 1)]);
  await heard(page, 'Month view, May 2026');
  assert.deepEqual(await dates(page), [day(5, 1)], 'April on the way is not reported');
  assert.equal((await page.evaluate(() => globalThis.said)).length, 1);

  await page.click('[aria-label="Next month"]');
  await title(page, 'June 2026');
  assert.match((await pane(page)).first, /June 2026, Monday, June 1$/);
  await page.click('[aria-label="Previous month"]');
  await page.click('[aria-label="Previous month"]');
  await title(page, 'April 2026');
  await page.click('button:text-is("Today")');
  await title(page, 'March 2026');
  assert.match((await pane(page)).first, /February 23$/);
  assert.deepEqual(await dates(page), [day(5, 1), day(6, 1), day(5, 1), day(4, 1), day(3, 25) + 10 * H]);
  await page.evaluate(() => globalThis.scheduler.setDate(Date.UTC(2031, 6, 9)));
  await title(page, 'July 2031');
  assert.equal(await date(page), day(7, 9, 2031), 'a date that is set stays');
  await page.waitForTimeout(400);
  assert.equal((await dates(page)).length, 5, 'and is not reported');
  await done(page);
});

test('another view before the scroll rests still reports the date it went to, once', { skip }, async () => {
  const page = await open();
  const go = (then) =>
    page.evaluate(async (then) => {
      const weeks = document.querySelector('.fs-sched-weeks');
      weeks.scrollTop += weeks.clientHeight * 1.5;
      const was = globalThis.scheduler.getDate();
      // In the task in which the view has followed: the scroll rests 150 ms later.
      while (globalThis.scheduler.getDate() === was) await new Promise((done) => requestAnimationFrame(done));
      if (then === 'week') document.querySelector('[data-view=week]').click();
      else globalThis.scheduler.setDate(then);
    }, then);
  await go('week');
  const went = await date(page);
  assert.notEqual(went, day(3, 25) + 10 * H);
  await page.waitForTimeout(400);
  assert.deepEqual(await dates(page), [went]);
  await page.click('[data-view=month]');
  await go(day(7, 9, 2031));
  await page.waitForTimeout(400);
  assert.deepEqual(await dates(page), [went], 'a date the app sets is not reported');
  await done(page);
});

test('the date that was saved brings the month back, and another view and back does too', { skip }, async () => {
  const page = await open();
  await roll(page, 14);
  await title(page, 'June 2026');
  const saved = await date(page);
  await page.click('[data-view=week]');
  assert.equal(await date(page), saved);
  await page.click('[data-view=month]');
  await title(page, 'June 2026');
  const at = await pane(page);
  await done(page);
  const again = await open({ options: { date: saved, view: 'day' } });
  await again.click('[data-view=month]');
  await title(again, 'June 2026');
  assert.equal(await again.locator('[role=columnheader]').first().textContent(), 'Mon');
  assert.equal((await pane(again)).first, at.first);
  await done(again);
});

test('each month starts with its name and a line, and says itself to a screen reader', { skip }, async () => {
  const page = await open({ options: { hiddenWeekdays: [0, 6] } });
  await page.evaluate(() => globalThis.scheduler.setDate(Date.UTC(2026, 7, 10)));
  // August 2026 starts on a Saturday, which is not shown.
  const starts = await page.$$eval('.fs-sched-cell[data-month]', (all) => all.map((c) => [c.hidden, c.querySelector('[aria-hidden]:not([class])').textContent, c.querySelector('.fs-sched-sr').textContent]));
  assert.deepEqual(starts.find(([, , name]) => name.startsWith('August')), [false, 'Aug 3', 'August 2026, Monday, August 3']);
  assert.deepEqual(starts.find(([, , name]) => name.startsWith('September')), [false, 'Sep 1', 'September 2026, Tuesday, September 1']);
  const line = await page.$$eval('.fs-sched-cell[data-above]', (all) => all.map((c) => [c.querySelector('.fs-sched-sr').textContent.split(' ').slice(-2).join(' '), getComputedStyle(c, '::before').borderTopWidth]).filter(([name]) => name.startsWith('September')));
  assert.deepEqual(line, [1, 2, 3, 4, 5, 6, 7].map((d) => [`September ${d}`, '2px']));
  await done(page);
});

test('a drag held at the edge scrolls over months, is one undo step, and Escape brings the view back', { skip }, async () => {
  const page = await open({ events: [['call', 3, 20, 9]] });
  const before = await pane(page);
  const grab = async () => {
    await page.mouse.move(...mid(await ev(page, 'call').boundingBox()));
    await page.mouse.down();
    await page.mouse.move(...(await cell(page, 'Wednesday, March 11')), { steps: 3 });
  };
  await grab();
  await page.mouse.move(...(await edge(page, 'bottom')), { steps: 3 });
  await title(page, 'May 2026');
  assert.equal(await page.locator('.fs-sched-ghost').count(), 1, 'the preview goes with the view');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal(await date(page), day(3, 25));
  assert.ok(Math.abs((await pane(page)).top - before.top) < 1);
  assert.equal((await record(page, 'call'))[0], day(3, 20) + 9 * H);
  assert.match(await focused(page), /^call, Friday, March 20/);
  await heard(page, 'Move cancelled. Month view, March 2026');

  await grab();
  await page.mouse.move(...(await edge(page, 'bottom')), { steps: 3 });
  await title(page, 'May 2026');
  const to = await onto(page);
  await page.waitForTimeout(400);
  assert.deepEqual(await dates(page), [], 'nothing is reported before the drop');
  await page.mouse.up();
  assert.ok(to.at >= day(5, 1));
  assert.equal((await record(page, 'call'))[0], to.at + 9 * H);
  await heard(page, `Moved call to ${to.name}`);
  assert.ok((await focused(page)).startsWith(`call, ${to.name}`));
  await page.waitForTimeout(400);
  const shown = await date(page);
  assert.ok(shown >= day(5, 1));
  assert.deepEqual(await dates(page), [shown]);
  await page.evaluate(() => globalThis.store.undo());
  assert.equal((await record(page, 'call'))[0], day(3, 20) + 9 * H);
  assert.equal(await date(page), shown);
  await done(page);
});

test('the Cancel of the dialog for a repeating event brings the view back, and nothing is reported', { skip }, async () => {
  const page = await open({ events: [['daily', 3, 18, 9, 1, { rrule: 'FREQ=DAILY;COUNT=2' }]] });
  const before = await pane(page);
  await page.mouse.move(...mid(await ev(page, 'daily').boundingBox()));
  await page.mouse.down();
  await page.mouse.move(...(await cell(page, 'Wednesday, March 11')), { steps: 3 });
  await page.mouse.move(...(await edge(page, 'bottom')), { steps: 3 });
  await title(page, 'April 2026');
  await onto(page);
  await page.mouse.up();
  await page.waitForSelector('dialog[open]');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await title(page, 'March 2026');
  assert.ok(Math.abs((await pane(page)).top - before.top) < 1);
  await page.waitForTimeout(400);
  assert.deepEqual(await dates(page), []);
  await done(page);
});

test('an event is made longer and a new one drawn over months, upwards too', { skip }, async () => {
  const page = await open({ events: [['trip', 3, 16, null, 2]] });
  const box = await ev(page, 'trip').boundingBox();
  await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(...(await cell(page, 'Wednesday, March 25')), { steps: 3 });
  await page.mouse.move(...(await edge(page, 'bottom')), { steps: 3 });
  await title(page, 'May 2026');
  const end = await onto(page);
  await page.mouse.up();
  assert.ok(end.at >= day(5, 1));
  assert.deepEqual(await record(page, 'trip'), [day(3, 16), end.at + 24 * H]);
  await page.evaluate(() => globalThis.store.undo());
  await page.evaluate(() => globalThis.scheduler.setDate(Date.UTC(2026, 7, 12)));
  await page.mouse.move(...(await cell(page, 'Thursday, August 20')));
  await page.mouse.down();
  await page.mouse.move(...(await edge(page, 'top', 2)), { steps: 3 });
  await title(page, 'June 2026');
  const start = await onto(page);
  await page.mouse.up();
  assert.ok(start.at < day(7, 1));
  assert.deepEqual(await record(page, 'made'), [start.at, day(8, 21)]);
  await done(page);
});

test('a finger scrolls, and held on an event carries it over the months', { skip: touchSkip }, async () => {
  const page = await open({ touch: true, size: [500, 700], events: [['call', 3, 18, null]] });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const [x, y] = mid(await ev(page, 'call').boundingBox());
  const top = (await pane(page)).top;
  await touch('touchStart', x, y);
  for (let i = 1; i <= 8; i++) await touch('touchMove', x, y - i * 15);
  await touch('touchEnd');
  await page.waitForFunction((t) => document.querySelector('.fs-sched-weeks').scrollTop > t + 50, top);
  assert.equal((await record(page, 'call'))[0], day(3, 18));
  await page.evaluate(() => globalThis.scheduler.setDate(Date.UTC(2026, 2, 25)));
  await page.waitForTimeout(600);
  await touch('touchStart', ...mid(await ev(page, 'call').boundingBox()));
  await page.waitForSelector('.fs-sched-ghost');
  await touch('touchMove', ...(await cell(page, 'Tuesday, March 10')));
  await touch('touchMove', ...(await edge(page, 'bottom')));
  await title(page, 'April 2026');
  await touch('touchMove', ...(await cell(page, 'Wednesday, April 15')));
  await page.waitForTimeout(100);
  await touch('touchMove', ...(await cell(page, 'Wednesday, April 15')));
  await touch('touchEnd');
  await page.waitForFunction((t) => globalThis.store.get('call').start === t, day(4, 15));
  await done(page);
});

test('keys carry an event on over the months, past a blocked day, and Escape brings the view and the focus back', { skip }, async () => {
  const page = await open({ events: [['call', 3, 20, 9]], blockedDay: day(6, 5) });
  const before = await pane(page);
  await ev(page, 'call').focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowDown');
  await title(page, 'May 2026');
  await heard(page, 'Month view, May 2026. call, Friday, May');
  assert.equal(await page.locator('.fs-sched-ghost').count(), 1);
  await page.keyboard.press('ArrowDown');
  await heard(page, 'Friday, June 5, 12:00 AM to 12:00 AM is blocked. call, Saturday, June 6');
  await page.keyboard.press('Escape');
  assert.equal(await date(page), day(3, 25));
  assert.ok(Math.abs((await pane(page)).top - before.top) < 1);
  assert.match(await focused(page), /^call, Friday, March 20/);
  await heard(page, 'Move cancelled. Month view, March 2026');

  await page.keyboard.press('Enter');
  for (let i = 0; i < 9; i++) await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Enter');
  assert.deepEqual(await record(page, 'call'), [day(3, 20) + 9 * H, day(5, 22) + 10 * H]);
  await page.evaluate(() => globalThis.store.undo());
  assert.deepEqual(await record(page, 'call'), [day(3, 20) + 9 * H, day(3, 20) + 10 * H]);
  await done(page);
});

test('keys reach every day and event, and start a new one in another month', { skip }, async () => {
  const page = await open({ events: [['near', 3, 27, 9], ['far', 11, 4, 9], ['old', 5, 6, 9, 1, { start: Date.UTC(2025, 7, 6, 9), end: Date.UTC(2025, 7, 6, 10) }]] });
  await page.locator('.fs-sched-cell[tabindex="0"]').focus();
  assert.equal(await focused(page), 'Wednesday, March 25');
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowDown');
  assert.equal(await focused(page), 'Wednesday, May 27');
  await page.keyboard.press('PageDown');
  assert.equal(await focused(page), 'Saturday, June 27');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.equal(await focused(page), 'Monday, June 29');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await focused(page), 'Sunday, June 28');
  for (let i = 0; i < 6; i++) await page.keyboard.press('PageUp');
  assert.equal(await focused(page), 'Sunday, December 28');
  assert.equal(await page.locator('.fs-sched-month [tabindex="0"]').count(), 1);
  const seen = await page.evaluate(() => { const a = document.activeElement.getBoundingClientRect(); const p = document.querySelector('.fs-sched-weeks').getBoundingClientRect(); return a.top >= p.top - 1 && a.bottom <= p.bottom + 1; });
  assert.ok(seen, 'the day is in view');
  await page.keyboard.press('e');
  assert.match(await focused(page), /^near,/, 'the next event, though its week was not drawn');
  await page.keyboard.press('ArrowRight');
  assert.match(await focused(page), /^far, Wednesday, November 4/);
  await page.keyboard.press('ArrowLeft');
  assert.match(await focused(page), /^near,/);
  await page.keyboard.press('ArrowLeft');
  assert.match(await focused(page), /^old,/);
  await page.keyboard.press('Escape');
  assert.equal(await focused(page), 'Wednesday, August 6');
  await page.keyboard.press('Enter');
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.deepEqual(await record(page, 'made'), [day(10, 1, 2025), day(10, 2, 2025)]);
  const described = await page.evaluate(() => document.getElementById(document.querySelector('.fs-sched-month').getAttribute('aria-describedby')).textContent);
  assert.match(described, /Page Up and Page Down/);
  await done(page);
});

test('the focus stays in the view when its week leaves the DOM, and a key goes back to it', { skip }, async () => {
  const page = await open({ events: [['call', 3, 20, 9]] });
  for (const [target, name] of [[ev(page, 'call'), /^call, Friday, March 20/], [cellOf(page, 'Tuesday, March 17'), /^Tuesday, March 17/]]) {
    await target.focus();
    await roll(page, 16);
    assert.equal(await focused(page), 'grid');
    await page.evaluate(() => globalThis.scheduler.update());
    assert.equal(await focused(page), 'grid', 'through a redraw as well');
    await page.keyboard.press('ArrowDown');
    assert.match(await focused(page), name);
    assert.ok((await date(page)) < day(4, 30));
  }
  await page.evaluate(() => document.activeElement.blur());
  await roll(page, 16);
  await page.waitForTimeout(400);
  const stop = await page.evaluate(() => { const a = document.querySelector('.fs-sched-month [tabindex="0"]').getBoundingClientRect(); const p = document.querySelector('.fs-sched-weeks').getBoundingClientRect(); return a.top >= p.top - 1 && a.bottom <= p.bottom + 1; });
  assert.ok(stop, 'Tab goes to a day in view');
  await done(page);
});

test('selection, the list of more, the editor, resources of the month view work in a month scrolled to', { skip }, async () => {
  const page = await open({ options: { maxLanes: 2 }, events: [...Array.from({ length: 5 }, (_, i) => [`e${i}`, 6, 10, 8 + i]), ['locked', 6, 17, 9]] });
  await roll(page, 14);
  await title(page, 'June 2026');
  await ev(page, 'e0').click();
  assert.deepEqual(await page.evaluate(() => globalThis.scheduler.getSelection()), ['e0']);
  await page.click('.fs-sched-more');
  assert.equal(await page.locator('.fs-sched-pop li').count(), 5);
  await page.keyboard.press('Escape');
  await roll(page, 12);
  await roll(page, -12);
  assert.equal(await page.locator('.fs-sched-ev[data-key^="e0@"][data-selected]').count(), 1, 'drawn again as selected');
  await ev(page, 'locked').dblclick();
  await page.fill('.fs-sched-editor [aria-label=Start]', '2026-06-18T09:00');
  await page.fill('.fs-sched-editor [aria-label=End]', '2026-06-18T10:00');
  const top = (await pane(page)).top;
  await page.click('.fs-sched-editor button:text-is("Save")');
  assert.equal((await record(page, 'locked'))[0], day(6, 18) + 9 * H);
  assert.ok(Math.abs((await pane(page)).top - top) < 1, 'a write leaves the scroll');
  await done(page);
});

test('a short pane keeps the day of the date in view, and another height keeps the month', { skip }, async () => {
  const page = await open({ size: [1000, 260], options: { now: undefined, date: day(3, 31) } });
  const inView = (name) => page.evaluate((name) => { const p = document.querySelector('.fs-sched-weeks').getBoundingClientRect(); return [...document.querySelectorAll('.fs-sched-cell')].some((c) => { const r = c.getBoundingClientRect(); return c.querySelector('.fs-sched-sr').textContent.endsWith(name) && r.top >= p.top - 1 && r.bottom <= p.bottom + 1; }); }, name);
  assert.ok(await inView('Tuesday, March 31'));
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.evaluate(() => void (document.getElementById('c').style.height = '900px'));
  await page.waitForFunction(() => document.querySelector('.fs-sched-week').getBoundingClientRect().height > 130);
  assert.match((await pane(page)).first, /February 23$/);
  await page.evaluate(() => void (document.getElementById('c').style.display = 'none'));
  await page.waitForTimeout(100);
  await page.evaluate(() => globalThis.scheduler.setDate(Date.UTC(2026, 8, 9)));
  await page.evaluate(() => void (document.getElementById('c').style.display = ''));
  await page.waitForFunction(() => document.querySelector('.fs-sched-week').getBoundingClientRect().height > 130);
  await title(page, 'September 2026');
  assert.ok(await inView('Wednesday, September 9'));
  await done(page);
});

test('a provider of ranges is asked for the months in view and one on each side, once, and an old answer changes no state', { skip }, async () => {
  const page = await open({ served: true, slow: 250, events: [['near', 3, 12, 9], ['far', 8, 12, 9]] });
  await page.waitForSelector('.fs-sched-ev[data-key^=near]');
  assert.deepEqual(await page.evaluate(() => globalThis.asked), [[day(12, 29, 2025), day(6, 1)]]);
  await roll(page, 1);
  await roll(page, -1);
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => globalThis.asked.length), 1, 'the same months are not asked for again');
  await roll(page, 23);
  await page.waitForSelector('.fs-sched-ev[data-key^=far]');
  const asked = await page.evaluate(() => globalThis.asked);
  for (const [i, [from]] of asked.entries()) assert.ok(i === 0 || from >= asked[i - 1][1], 'no day is asked for twice');
  await page.waitForFunction(() => !document.querySelector('[aria-busy]'));
  await done(page);
});

test('an answer that comes while a drag scrolls does not end it', { skip }, async () => {
  const page = await open({ served: true, slow: 200, events: [['call', 3, 12, 9], ['far', 7, 1, 9]] });
  await page.waitForSelector('.fs-sched-ev[data-key^=call]');
  await page.mouse.move(...mid(await ev(page, 'call').boundingBox()));
  await page.mouse.down();
  await page.mouse.move(...(await cell(page, 'Wednesday, March 18')), { steps: 3 });
  await page.mouse.move(...(await edge(page, 'bottom')), { steps: 3 });
  await title(page, 'June 2026');
  await page.waitForSelector('.fs-sched-ev[data-key^=far]');
  assert.equal(await page.locator('.fs-sched-ghost').count(), 1);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await title(page, 'March 2026');
  await done(page);
});

test('the picture and the sheet hold the weeks of the month in the title', { skip }, async () => {
  const page = await open({ events: [['before', 4, 20, 9], ['first', 5, 4, 9], ['last', 5, 29, 9], ['after', 6, 9, 9]] });
  await roll(page, 10);
  await title(page, 'May 2026');
  const out = await page.evaluate((font) => {
    const { readFont, schedulerScene, schedulerSheet } = globalThis.FS;
    const names = { cell: [], figure: [] };
    const walk = (i) => {
      if (i.role in names) names[i.role].push(i.name);
      i.items?.forEach(walk);
    };
    const scene = schedulerScene(globalThis.scheduler, { fonts: [readFont(new Uint8Array(font))] });
    scene.items.forEach(walk);
    const sheet = schedulerSheet(globalThis.scheduler);
    return { ...names, title: scene.title, height: scene.height, rows: sheet.rows.slice(1).map((r) => r[0]), name: sheet.name };
  }, FONT);
  assert.equal(out.cell.length, 35);
  assert.deepEqual([out.cell[0], out.cell.at(-1)], ['Monday, April 27', 'Sunday, May 31']);
  assert.deepEqual(out.figure.map((n) => n.split(',')[0]), ['first', 'last']);
  assert.ok(out.height > 300 && out.height < 1000, `${out.height}`);
  assert.deepEqual([out.title, out.name, out.rows], ['May 2026', 'May 2026', ['first', 'last']]);
  await done(page);
});

test('the number of weeks that fill the height, and what is refused', { skip }, async () => {
  const page = await open({ scroll: { weeks: 3 } });
  assert.equal((await pane(page)).seen, 3);
  await done(page);
  await assert.rejects(open({ scroll: { weeks: 0 } }), /whole number from 1/);
  await assert.rejects(open({ options: { monthWeeks: 2 } }), /monthScroll takes its number of weeks/);
});

/** Five years of scrolling over 10,000 events: how long the frames and the work in them took, and the DOM before and after. */
async function fiveYears(check) {
  const page = await open({ busy: 10_000, options: { date: day(6, 15) } });
  // A wheel notch or so each frame, 60 px, over 261 weeks; then how long the frame and the work in it took.
  const out = await page.evaluate(async () => {
    const p = document.querySelector('.fs-sched-weeks');
    const nodes = () => document.querySelectorAll('#c *').length;
    const row = p.querySelector('.fs-sched-week').getBoundingClientRect().height;
    const before = nodes();
    const frames = [];
    const work = [];
    const end = p.scrollTop + 261 * row;
    let last = await new Promise(requestAnimationFrame);
    while (p.scrollTop < end) {
      p.scrollTop += 60;
      // The scroll event and the draw run before the frame's callbacks; reading the layout after makes it part of the work.
      const from = performance.now();
      p.dispatchEvent(new Event('scroll'));
      p.getBoundingClientRect();
      work.push(performance.now() - from);
      const t = await new Promise(requestAnimationFrame);
      frames.push(t - last);
      last = t;
    }
    const sorted = (a) => a.sort((x, y) => x - y);
    sorted(frames);
    sorted(work);
    return { before, after: nodes(), count: frames.length, frame: frames.at(-1), frame95: frames[Math.floor(frames.length * 0.95)], work: work.at(-1), work95: work[Math.floor(work.length * 0.95)], year: new Date(globalThis.scheduler.getDate()).getUTCFullYear() };
  });
  check?.(out.work < 50, `the longest draw took ${out.work} ms`);
  console.log(`timing report: month scroll ${browserName()} ${JSON.stringify(out)}`);
  assert.equal(out.year, 2031);
  assert.ok(out.after < out.before * 1.3, `${out.before} nodes, then ${out.after}`);
  await done(page);
}
test('10,000 events: the frames and the DOM of five years', { skip }, (t) => (browserName() === 'chromium' ? timingGate(t, 'month scroll', () => fiveYears(timing.ok)) : fiveYears()));

for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`${fw}: the wrapper passes the option`, { skip }, async () => {
    if (!server) server = await serve(demoDist());
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/scheduler-${fw}.html?events=20&view=month&monthscroll=4`);
    await page.waitForFunction(() => window.scheduler?.getRange());
    assert.equal((await pane(page)).seen, 4);
    await roll(page, 9);
    await title(page, 'May 2026');
    await page.waitForTimeout(400);
    await title(page, 'May 2026');
    assert.deepEqual(page.errors, []);
    await page.close();
  });
