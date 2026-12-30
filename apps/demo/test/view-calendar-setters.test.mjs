// Scheduler.setCalendars and TimelineView.setCalendars: what changing the work calendar costs a page that is already
// open. A calendar is a class instance, so an app that rebuilds one from its spec on every render passes a new
// object; both setters compare the working time it holds, so that is not a change. A real change keeps the scroll,
// the focus and an open editor, cancels a move in progress, and reaches the shades, the resource rows, the workload,
// the overlap refusal and the scene. Runs on scheduler.html, timeline-view.html and their output pages, which expose
// `WorkCalendar` so a test can build one from a spec.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { ANCHOR } from '../src/scheduler-scenario.ts';

const skip = browserSkip();
const HOUR = 3_600_000;
const DAY = 86_400_000;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;
/** Any font, so the scene can set its text; the widths are the scene's, not the screen's. */
const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), i ? 500 : 250])), name: 'CalendarSetterTest' })];

/** Monday to Friday on `hours`, `[start, end)` minutes of the day, as the work calendar editor writes a week. */
const week = (hours) => ({ week: [[], hours, hours, hours, hours, hours, []] });
/** Half days, 09:00 to 13:00, and whole ones, 09:00 to 18:00. */
const HALF = week([[540, 780]]);
const FULL = week([[540, 1080]]);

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

async function open(page, search = '', height = 720) {
  const tab = await browser.newPage({ viewport: { width: 1280, height } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(`${base}/${page}${search}`);
  // The output pages mark no first render, so the wait is for the instance the page puts on the window.
  await tab.waitForFunction(() => window.scheduler ?? window.timeline);
  await frames(tab);
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

/** Sets the calendars of `instance` from plain specs, as an app does with what the work calendar editor reports. */
const setCalendars = (tab, instance, spec, byKey) =>
  tab
    .evaluate(
      ({ instance, spec, byKey }) =>
        window[instance].setCalendars({
          ...(spec && { calendar: new window.WorkCalendar(spec) }),
          ...(byKey && { calendars: new Map(Object.entries(byKey).map(([k, s]) => [k, new window.WorkCalendar(s)])) }),
        }),
      { instance, spec, byKey },
    )
    .then(() => frames(tab));

/** Marks every drawn node of `selector`, so a later count says how many of them the view kept. */
const mark = (tab, selector) => tab.evaluate((s) => document.querySelectorAll(s).forEach((e, i) => (e.dataset.mark = String(i))), selector);
const kept = (tab, selector) => tab.$$eval(selector, (els) => els.filter((e) => e.dataset.mark !== undefined).length);
/** The placement of every box `selector` draws, which is what a calendar change moves. */
const boxes = (tab, selector) => tab.$$eval(selector, (els) => els.map((e) => e.style.cssText));

const status = (tab, root) => tab.evaluate((r) => document.querySelector(`${r} [role=status]`).textContent, root);
const focused = (tab) => tab.evaluate(() => document.activeElement?.dataset.key ?? document.activeElement?.getAttribute('name') ?? document.activeElement?.tagName ?? null);

const EVENT = { id: 'e1', title: 'Review', start: at(1, 10), end: at(1, 11) };
const add = (tab, record) => tab.evaluate((r) => window.store.transact((d) => d.add(r)), record).then(() => frames(tab));

test('scheduler: an equal but new calendar is not a change, so the scroll, the focus, the open editor and the drawn shades stay', { skip }, async () => {
  const tab = await open('scheduler.html', '?events=0&view=week&calendar=1');
  await add(tab, EVENT);
  await tab.$eval('.fs-sched-tg', (e) => (e.scrollTop = 240));
  await tab.click('.fs-sched-ev');
  await tab.keyboard.press('F2');
  await tab.fill('.fs-sched-editor [name=title]', 'Review draft');
  await mark(tab, '.fs-sched-shade');
  const was = await boxes(tab, '.fs-sched-shade');
  assert.ok(was.length > 0, 'the page shades its lunch calendar');

  // The page's own calendar, rebuilt from its spec three times over, as a render loop passes it.
  for (let i = 0; i < 3; i++) await tab.evaluate(() => window.demo.calendar(true));
  await frames(tab);

  assert.deepEqual(await boxes(tab, '.fs-sched-shade'), was, 'the same shades');
  assert.equal(await kept(tab, '.fs-sched-shade'), was.length, 'the same shade nodes, so the grid was not drawn again');
  assert.equal(await tab.$eval('.fs-sched-tg', (e) => e.scrollTop), 240, 'the scroll stays');
  assert.deepEqual(await tab.$$eval('.fs-sched-editor[open] [name=title]', (els) => els.map((e) => e.value)), ['Review draft'], 'the open editor keeps what was typed');
  assert.equal(await focused(tab), 'title', 'focus stays in the editor');
  await close(tab);
});

test('scheduler: a changed calendar draws the new shades and keeps the scroll, the focus and the open editor', { skip }, async () => {
  const tab = await open('scheduler.html', '?events=0&view=week');
  await add(tab, EVENT);
  assert.deepEqual(await boxes(tab, '.fs-sched-shade'), [], 'the page starts with no calendar');
  await tab.$eval('.fs-sched-tg', (e) => (e.scrollTop = 240));
  await tab.click('.fs-sched-ev');
  await tab.keyboard.press('F2');
  await tab.fill('.fs-sched-editor [name=title]', 'Review draft');

  await setCalendars(tab, 'scheduler', HALF);
  const half = await boxes(tab, '.fs-sched-shade');
  assert.ok(half.length > 0, 'the half-day calendar shades');
  assert.equal(await tab.$eval('.fs-sched-tg', (e) => e.scrollTop), 240, 'the scroll stays');
  assert.deepEqual(await tab.$$eval('.fs-sched-editor[open] [name=title]', (els) => els.map((e) => e.value)), ['Review draft'], 'the open editor keeps what was typed');
  assert.equal(await focused(tab), 'title', 'focus stays in the editor');

  await setCalendars(tab, 'scheduler', FULL);
  const full = await boxes(tab, '.fs-sched-shade');
  assert.notDeepEqual(full, half, 'a second change draws other shades');
  await setCalendars(tab, 'scheduler', HALF);
  assert.deepEqual(await boxes(tab, '.fs-sched-shade'), half, 'going back to the first calendar draws its shades again');
  await close(tab);
});

test('scheduler: a change during a keyboard move cancels it and says so, and the event stays where it was', { skip }, async () => {
  const tab = await open('scheduler.html', '?events=0&view=week');
  await add(tab, EVENT);
  await tab.click('.fs-sched-ev');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await setCalendars(tab, 'scheduler', HALF);
  assert.equal(await status(tab, '.fs-sched'), 'Move cancelled');
  assert.deepEqual(await tab.evaluate(() => [window.store.get('e1').start, window.store.get('e1').end]), [EVENT.start, EVENT.end], 'the event did not move');
  assert.equal(await tab.evaluate(() => window.txLog.length), 1, 'only the record that was added was written');
  await close(tab);
});

test('scheduler: the grid view draws no calendar, so a change leaves it and its open cell editor alone until the next view', { skip }, async () => {
  const tab = await open('scheduler.html', '?events=0&grid&view=grid');
  await add(tab, EVENT);
  await tab.locator('.fs-sched [role=grid] [role=gridcell]').first().click();
  await tab.keyboard.press('F2');
  await frames(tab);
  const editing = await tab.evaluate(() => document.activeElement?.tagName);
  assert.equal(editing, 'INPUT', 'the cell editor is open');
  await mark(tab, '.fs-sched [role=grid] [role=row]');
  const rows = await tab.$$eval('.fs-sched [role=grid] [role=row]', (els) => els.length);

  await setCalendars(tab, 'scheduler', HALF);
  assert.equal(await kept(tab, '.fs-sched [role=grid] [role=row]'), rows, 'the grid was not drawn again');
  assert.equal(await tab.evaluate(() => document.activeElement?.tagName), editing, 'the open cell editor keeps the focus');
  assert.deepEqual(await boxes(tab, '.fs-sched-shade'), [], 'nothing is shaded');

  await tab.keyboard.press('Escape');
  await tab.evaluate(() => window.scheduler.setView('week'));
  await frames(tab);
  assert.ok((await boxes(tab, '.fs-sched-shade')).length > 0, 'the next view shades the calendar the setter gave');
  await close(tab);
});

test('scheduler: the resource rows shade the calendars map the setter gives, and the overlap refusal reads it', { skip }, async () => {
  const tab = await open('scheduler.html', '?events=0&resources=4&overlap=1&view=resource-day');
  // p0 and p3 are on "office", p1 on "early", p2 on none. Two events on p0, back to back in the afternoon.
  await add(tab, { id: 'e1', title: 'First', start: at(0, 14), end: at(0, 15), assignees: [{ resource: 'p0', units: 1 }] });
  await add(tab, { id: 'e2', title: 'Second', start: at(0, 15), end: at(0, 16), assignees: [{ resource: 'p0', units: 1 }] });
  const was = await boxes(tab, '.fs-sched-shade');

  // "office" becomes half days, so p0's afternoon is non-working; "early" is dropped and falls back to the view calendar.
  await setCalendars(tab, 'scheduler', FULL, { office: HALF });
  assert.notDeepEqual(await boxes(tab, '.fs-sched-shade'), was, 'the rows shade the calendars the setter gave');

  /** Moves Second one snap step back, over First, and says whether the write went through. */
  const nudge = async () => {
    await tab.click('.fs-sched-ev[data-key="e2@' + at(0, 15) + '"]');
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowLeft');
    await tab.keyboard.press('Enter');
    await frames(tab);
    return tab.evaluate(() => window.store.get('e2').start);
  };
  assert.equal(await nudge(), at(0, 15) - 15 * 60_000, 'an overlap outside p0 working time is allowed');

  await setCalendars(tab, 'scheduler', FULL, { office: FULL });
  const before = await tab.evaluate(() => window.store.get('e2').start);
  await tab.click('.fs-sched-ev[data-key="e2@' + before + '"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowLeft');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.store.get('e2').start), before, 'the same overlap inside working time is refused');
  assert.match(await status(tab, '.fs-sched'), /would overlap/, 'the refusal says so');
  await close(tab);
});

test('scheduler: a run of changes writes no transaction, so undo belongs to the records beside them', { skip }, async () => {
  const tab = await open('scheduler.html', '?events=0&view=week');
  await add(tab, EVENT);
  await setCalendars(tab, 'scheduler', HALF);
  await tab.evaluate(() => window.store.transact((d) => d.update('e1', (r) => ({ ...r, title: 'Renamed' }))));
  await setCalendars(tab, 'scheduler', FULL);
  await setCalendars(tab, 'scheduler', HALF);
  const half = await boxes(tab, '.fs-sched-shade');

  assert.notEqual(await tab.evaluate(() => window.store.undo()?.changes.length ?? 0), 0, 'the record edit undoes');
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.store.get('e1').title), 'Review', 'undo put the title back');
  assert.deepEqual(await boxes(tab, '.fs-sched-shade'), half, 'the calendar the setter last gave is still shown');
  assert.equal(await tab.evaluate(() => window.txLog.length), 3, 'the three setter calls wrote no transaction of their own');
  await close(tab);
});

test('scheduler: the scene after a change draws the new calendar, and an equal but new one draws the same scene', { skip }, async () => {
  const tab = await open('scheduler-output.html', '?events=0&view=week');
  const scene = () => tab.evaluate((font) => JSON.stringify(window.schedulerScene(window.scheduler, { fonts: [window.readFont(new Uint8Array(font))] })), FONT);
  const bare = await scene();
  await setCalendars(tab, 'scheduler', HALF);
  const shaded = await scene();
  assert.notEqual(shaded, bare, 'the scene draws the calendar the setter gave');
  await setCalendars(tab, 'scheduler', HALF);
  assert.equal(await scene(), shaded, 'an equal but new calendar draws the same scene');
  await setCalendars(tab, 'scheduler', FULL);
  assert.notEqual(await scene(), shaded, 'another calendar draws another scene');
  await close(tab);
});

test('timeline view: an equal but new calendar is not a change, and a changed one keeps the scroll and the focus', { skip }, async () => {
  // 300 px tall, so the lanes overflow and the grid has a scroll to keep.
  const tab = await open('timeline-view.html', '?preset=day', 300);
  await setCalendars(tab, 'timeline', HALF);
  await tab.$eval('.fs-tl-grid', (e) => (e.scrollTop = 40));
  await tab.click('.fs-tl-item');
  const held = await focused(tab);
  await mark(tab, '.fs-tl-shade');
  const was = await boxes(tab, '.fs-tl-shade');
  assert.ok(was.length > 0, 'the half-day calendar shades');

  for (let i = 0; i < 3; i++) await setCalendars(tab, 'timeline', HALF);
  assert.deepEqual(await boxes(tab, '.fs-tl-shade'), was, 'the same shades');
  assert.equal(await kept(tab, '.fs-tl-shade'), was.length, 'the same shade nodes, so nothing was drawn again');

  await setCalendars(tab, 'timeline', FULL);
  assert.notDeepEqual(await boxes(tab, '.fs-tl-shade'), was, 'the whole-day calendar shades less');
  assert.equal(await tab.$eval('.fs-tl-grid', (e) => e.scrollTop), 40, 'the scroll stays');
  assert.equal(await focused(tab), held, 'the focused item keeps the focus');
  await close(tab);
});

test('timeline view: a lane with a calendar of its own keeps it while the others take the one the setter gives', { skip }, async () => {
  const tab = await open('timeline-view.html', '?preset=day');
  // Ola Berg's lane is on the around-the-clock calendar through `lanes.calendar`, so the view calendar never shades it.
  const perLane = () => tab.$$eval('.fs-tl-row', (rows) => rows.map((r) => [r.querySelector('[role=rowheader]').textContent, r.querySelectorAll('.fs-tl-shade').length]));
  const was = await perLane();
  assert.deepEqual(was.filter(([name]) => name === 'Ola Berg'), [['Ola Berg', 0]], 'the lane on its own calendar shades nothing');

  await setCalendars(tab, 'timeline', HALF);
  const now = await perLane();
  assert.deepEqual(now.filter(([name]) => name === 'Ola Berg'), [['Ola Berg', 0]], "the lane's own calendar still shades nothing");
  assert.notDeepEqual(now, was, 'the other lanes shade the calendar the setter gave');
  await close(tab);
});

test('scheduler: a change with the month "+N more" list open leaves the list open and working', { skip }, async () => {
  // 800 px: a month week then holds the default 3 lanes under the page header.
  const tab = await open('scheduler.html', '?view=month&events=0', 800);
  for (let i = 0; i < 5; i++) await add(tab, { id: `m${i}`, title: `Item ${i}`, start: at(1, 8 + i), end: at(1, 8.5 + i) });
  await tab.click('.fs-sched-more');
  const listed = await tab.$$eval('.fs-sched-pop button', (els) => els.map((e) => e.textContent));
  assert.ok(listed.length > 0, 'the list is open');

  await setCalendars(tab, 'scheduler', HALF);
  // The list holds the events of a day, which a calendar change does not move, so it stays open rather than
  // losing the reader's place; the day cells behind it shade the new calendar.
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open')), true, 'the list stays open');
  assert.deepEqual(await tab.$$eval('.fs-sched-pop button', (els) => els.map((e) => e.textContent)), listed, 'with the same entries');
  assert.ok((await boxes(tab, '.fs-sched-shade')).length > 0, 'the month days shade the new calendar');

  // The entries still reach the events the redraw replaced.
  await tab.click('.fs-sched-pop button:has-text("Item 4")');
  assert.equal(await tab.$$eval('.fs-sched-editor[open]', (els) => els.length), 1, 'an entry still opens the editor of its event');
  await close(tab);
});

test('timeline view: a change during a keyboard move cancels it, and hidden non-working time follows the new calendar', { skip }, async () => {
  const tab = await open('timeline-view.html', '?preset=day&hide');
  // The shown hours always share the whole pane, so the calendar shows in which hours the axis has, not in its width.
  const hours = () => tab.$$eval('.fs-tl-ticks .fs-tl-tick', (els) => els.map((e) => e.textContent));
  const was = await hours();
  await tab.click('.fs-tl-item');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await setCalendars(tab, 'timeline', HALF);
  assert.match(await status(tab, '.fs-tl'), /cancelled/i, 'the move is cancelled');
  const now = await hours();
  assert.ok(now.length > 0 && now.length < was.length, `half days show fewer hours: ${was} then ${now}`);
  await close(tab);
});

test('timeline view: the workload rows and the free time follow the new calendar, and so does the scene', { skip }, async () => {
  const tab = await open('timeline-view-output.html', '?preset=day&load=1&slots=1');
  const scene = () => tab.evaluate((font) => window.output.draw(new Uint8Array(font)).then((r) => JSON.stringify(r.scene)), FONT);
  const was = {
    free: await tab.$$eval('.fs-tl-free', (els) => els.length),
    cells: await tab.$$eval('.fs-tl-cell', (els) => els.map((e) => e.getAttribute('aria-label'))),
    scene: await scene(),
  };
  assert.ok(was.cells.length > 0, 'the workload rows are drawn');

  await setCalendars(tab, 'timeline', HALF);
  assert.notDeepEqual(await tab.$$eval('.fs-tl-cell', (els) => els.map((e) => e.getAttribute('aria-label'))), was.cells, 'the load cells count the new calendar');
  assert.notEqual(await tab.$$eval('.fs-tl-free', (els) => els.length), was.free, 'the free time follows the new calendar');
  assert.notEqual(await scene(), was.scene, 'the scene draws the new calendar');
  await close(tab);
});

test('timeline view: a calendar only the tasks read counts the load again', { skip }, async () => {
  const tab = await open('timeline-view.html', '?preset=day&load=1&taskcal=1');
  const cells = () => tab.$$eval('.fs-tl-cell', (els) => els.map((e) => e.getAttribute('aria-label')));
  const taskCalendar = (spec) => tab.evaluate((s) => (window.taskCalendar = new window.WorkCalendar(s)), spec);
  await taskCalendar(FULL);
  await setCalendars(tab, 'timeline', FULL);
  const whole = await cells();
  await taskCalendar(HALF);
  await setCalendars(tab, 'timeline', FULL);
  assert.notDeepEqual(await cells(), whole, 'the load follows the task calendar while the view calendar stays');

  await mark(tab, '.fs-tl-cell');
  const drawn = await kept(tab, '.fs-tl-cell');
  await taskCalendar(HALF);
  await setCalendars(tab, 'timeline', FULL);
  assert.equal(await kept(tab, '.fs-tl-cell'), drawn, 'an equal but new task calendar draws nothing again');
  await close(tab);
});
