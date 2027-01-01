// The work calendar beside the Gantt on gantt-calendar.html: the editor writes to the schedule, the schedule writes
// the dates, and `Gantt.setCalendars` brings the new working time to the bars, their names, the shading,
// `hideNonWorking`, the load, the critical path, the difference columns and the output scene, while the scroll, the
// collapsed groups and the focus stay. One change is one transaction and one announcement, so no loop and no double
// write; a set equal in contents redraws nothing; a calendar with no working time is refused and said out loud.
// Mixed with bar drags, cell edits, undo and redo, the screen and the store stay in step. Builds the demo into a temp
// dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { formatWorkDuration, formatMinute } from '../../../packages/gantt/src/index.ts';
import { WorkCalendar } from '../../../packages/scheduling/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';

/** A font for `ganttScene`, which draws no text without one. */
const SCENE_FONT = [...testFont({ widths: Object.fromEntries([...' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+%/#'].map((c, i) => [c, 400 + (i % 7) * 50])), name: 'CalendarSceneTest' })];

const skip = browserSkip();
const DAY = 1440;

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

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/gantt-calendar.html?tasks=40&preview=sync&${query}`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** The spec the page starts from, and the three the tests put in force. */
const specs = (tab) =>
  tab.evaluate(() => {
    const spec = window.ganttOptions.calendar.spec;
    const worked = (d) => d.length > 0;
    return {
      start: spec,
      /** Half a work day: 08:00 to 12:00 only, so every task takes twice as many days. */
      short: { ...spec, week: spec.week.map((d) => (worked(d) ? [[480, 720]] : [])) },
      /** Every day worked around the clock, so no cell is shaded and none is hidden. */
      allDay: { week: Array.from({ length: 7 }, () => [[0, 1440]]) },
      /** No working time at all, which the schedule refuses. */
      none: { week: Array.from({ length: 7 }, () => []) },
    };
  });

/** The spec with `day` (an epoch day number) added as a named day off. */
const withHoliday = (spec, day) => ({
  ...spec,
  exceptions: [...(spec.exceptions ?? []), [day, []]],
  exceptionNames: [...(spec.exceptionNames ?? []), [day, 'Bridge']],
});

/** Puts `spec` in force the way the editor's `onChange` does, and waits for the frame that draws it. */
async function put(tab, spec) {
  await tab.evaluate((s) => window.demo.set(s), spec);
  await frames(tab);
}

/** Every drawn task bar whose box disagrees with the record it names, and the ids of the bars that were read. */
const outOfStep = (tab) =>
  tab.evaluate(() => {
    const bad = [];
    const ids = [];
    for (const el of document.querySelectorAll('.fs-gantt-bars .fs-gantt-bar[data-id][data-kind=task]:not([data-split]):not([data-single])')) {
      const r = window.store.get(el.dataset.id);
      if (!r || typeof r.start !== 'number' || typeof r.end !== 'number') continue;
      ids.push(el.dataset.id);
      const left = window.gantt.xOf(r.start);
      const width = window.gantt.xOf(r.end) - left;
      if (Math.abs(parseFloat(el.style.left) - left) > 1.5) bad.push(`${el.dataset.id}: left ${el.style.left} for start ${r.start}`);
      if (Math.abs(parseFloat(el.style.width) - width) > 1.5) bad.push(`${el.dataset.id}: width ${el.style.width} for ${r.start}..${r.end}`);
    }
    return { bad, ids };
  });

/** Puts `day` at the left of the timeline, so the shades drawn cover it. */
async function scrollTo(tab, day) {
  await tab.evaluate((t) => (document.querySelector('.fs-gantt-right').scrollLeft = window.gantt.xOf(t) - 100), day * DAY);
  await frames(tab);
}

/** The time span of every non-working shade drawn, in minutes. */
const shaded = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-gantt-shade')].map((el) => {
      const left = parseFloat(el.style.left);
      return [Math.round(window.gantt.timeAt(left)), Math.round(window.gantt.timeAt(left + parseFloat(el.style.width)))];
    }),
  );

/** Asserts every shade covers only time the calendar does not work, and that `covered` days all sit under one. */
function assertShading(runs, spec, covered, why) {
  const cal = new WorkCalendar(spec);
  for (const [a, b] of runs) assert.equal(cal.workBetween(a, b), 0, `${why}: shade ${a}..${b} holds working time`);
  for (const day of covered) {
    const [a, b] = [day * DAY, (day + 1) * DAY];
    assert.ok(
      runs.some(([x, y]) => x <= a && y >= b),
      `${why}: day ${day} is not shaded by any of ${JSON.stringify(runs)}`,
    );
  }
}

const version = (tab) => tab.evaluate(() => window.store.version);
const record = (tab, id) => tab.evaluate((x) => window.store.get(x), id);
const barName = (tab, id) => tab.$eval(`.fs-gantt-bar[data-id="${id}"]`, (el) => el.getAttribute('aria-label'));
/** The longest drawn task bar with both dates, so a holiday inside its span moves its end. */
async function aTask(tab) {
  const id = await tab.evaluate(() => {
    let best;
    let span = -1;
    for (const el of document.querySelectorAll('.fs-gantt-bars .fs-gantt-bar[data-kind=task]:not([data-split])')) {
      const r = window.store.get(el.dataset.id);
      if (!r || typeof r.start !== 'number' || typeof r.end !== 'number' || r.end - r.start <= span) continue;
      span = r.end - r.start;
      best = el.dataset.id;
    }
    return best;
  });
  assert.ok(id, 'a dated task bar is drawn');
  return id;
}

/** A point inside both the bar of `id` and the timeline on screen, so a drag from it reaches the bar. */
async function grab(tab, id) {
  await tab.evaluate((x) => window.gantt.focusBar(x), id);
  await frames(tab);
  const at = await tab.evaluate((x) => {
    const b = document.querySelector(`.fs-gantt-bar[data-id="${x}"]`)?.getBoundingClientRect();
    const pane = document.querySelector('.fs-gantt-right').getBoundingClientRect();
    if (!b) return undefined;
    const left = Math.max(b.left, pane.left);
    const right = Math.min(b.right, pane.right);
    return right - left < 8 ? undefined : { x: (left + right) / 2, y: (b.top + b.bottom) / 2 };
  }, id);
  assert.ok(at, `the bar of ${id} is on screen`);
  return at;
}

/** The first day `spec` works that falls inside `r`, where a day off pushes the task's end. */
function dayInside(spec, r) {
  const cal = new WorkCalendar(spec);
  for (let d = Math.floor(r.start / DAY) + 1; d * DAY < r.end; d++) if (cal.workBetween(d * DAY, (d + 1) * DAY) > 0) return d;
  return assert.fail(`no working day inside ${r.start}..${r.end}`);
}

test('a holiday entered in the editor moves the bars, and one undo puts the bars and the editor back', { skip }, async () => {
  const tab = await open();
  const before = await outOfStep(tab);
  assert.deepEqual(before.bad, [], 'the bars start in step with the store');
  assert.ok(before.ids.length > 5, `${before.ids.length} task bars drawn`);
  const id = await aTask(tab);
  const was = await record(tab, id);
  const holiday = dayInside((await specs(tab)).start, was);

  await tab.getByRole('button', { name: 'Add exception', exact: true }).click();
  const form = tab.locator('.fs-workcal-form[role=group]');
  const iso = (day) => new Date(day * 86_400_000).toISOString().slice(0, 10);
  await form.locator('input[type=date]').nth(0).fill(iso(holiday));
  await form.locator('input[type=date]').nth(1).fill(iso(holiday));
  const v0 = await version(tab);
  await form.getByRole('button', { name: 'Set', exact: true }).click();
  await frames(tab);

  assert.equal(await version(tab), v0 + 1, 'the schedule wrote one transaction');
  assert.equal(await tab.evaluate(() => window.announced.calls), 1, 'and announced the calendars once');
  const now = await record(tab, id);
  assert.ok(now.end > was.end, `${id} ends later than ${was.end}, got ${now.end}`);
  assert.deepEqual((await outOfStep(tab)).bad, [], 'every bar follows its record');
  assert.ok((await barName(tab, id)).includes(formatMinute(now.end)), `the bar name reads the new end: ${await barName(tab, id)}`);
  await scrollTo(tab, holiday);
  assertShading(await shaded(tab), withHoliday((await specs(tab)).start, holiday), [holiday], 'after the holiday');
  assert.equal(await tab.evaluate(() => window.gantt.recalculate()), 0, 'the Gantt schedules on the new calendar too');

  await tab.locator('.fs-gantt-right').focus();
  await tab.keyboard.press('ControlOrMeta+z');
  await frames(tab);
  assert.deepEqual(await record(tab, id), was, 'one undo puts the dates back');
  assert.equal(await tab.evaluate(() => window.demo.spec().exceptions.length), (await specs(tab)).start.exceptions.length, 'and the editor its rows');
  assert.deepEqual((await outOfStep(tab)).bad, []);
  assertShading(await shaded(tab), (await specs(tab)).start, [], 'after the undo');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('calendar changes mixed with a drag, a cell edit, undo and redo leave the screen and the store in step', { skip }, async () => {
  const tab = await open('resources=3&baselines=2&decimal=d');
  const s = await specs(tab);
  const id = await aTask(tab);
  const holiday = dayInside(s.short, await record(tab, id));
  const dates = () => tab.evaluate(() => Object.fromEntries(window.store.ids().map((x) => [x, `${window.store.get(x).start},${window.store.get(x).end}`])));
  const check = async (why) => {
    await frames(tab);
    assert.deepEqual((await outOfStep(tab)).bad, [], `${why}: bars out of step`);
    assert.equal(await tab.evaluate(() => window.gantt.recalculate()), 0, `${why}: the Gantt would move records the schedule placed`);
  };
  const first = await dates();

  await put(tab, s.short);
  await check('a shorter work day');
  const afterShort = await dates();
  assert.notDeepEqual(afterShort, first, 'half a work day moves tasks');

  // A bar dragged a week to the right, which the schedule writes with whatever it drags along.
  const at = await grab(tab, id);
  // Past the edge of the page Playwright's Firefox reports x 0 and never sends the release, so the drop stays inside it.
  const x = Math.min(at.x, 1280 - 7 * 40 - 10);
  await tab.mouse.move(x, at.y);
  await tab.mouse.down();
  await tab.mouse.move(x + 7 * 40, at.y, { steps: 8 });
  await tab.mouse.up();
  await check('a bar dragged after it');
  const afterDrag = await dates();
  assert.notDeepEqual(afterDrag, afterShort, 'the drag wrote dates');

  // A cell edit: the Work column writes the duration field on the dragged task, and the schedule follows it.
  const col = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt [role=columnheader]')].findIndex((h) => h.textContent.trim() === 'Work') + 1);
  assert.ok(col > 0, 'the Work column is there');
  const cellOf = await tab.evaluate(
    ([x, c]) => {
      const rows = [...document.querySelectorAll('.fs-gantt .fs-grid-body [role=row]:not([hidden])')];
      const row = rows.findIndex((e) => window.store.get(x)?.name === e.querySelector('[role=gridcell]')?.textContent.trim());
      return row < 0 ? null : `[role=row][aria-rowindex="${rows[row].getAttribute('aria-rowindex')}"] [role=gridcell][aria-colindex="${c}"]`;
    },
    [id, col],
  );
  assert.ok(cellOf, 'the dragged task has a row on screen');
  await tab.click(`.fs-gantt .fs-grid-body ${cellOf}`);
  await tab.keyboard.press('F2');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.type(`${(await record(tab, id)).duration / 480 + 4}d`);
  await tab.keyboard.press('Enter');
  await check('a cell edit after that');
  const afterCell = await dates();
  assert.notDeepEqual(afterCell, afterDrag, 'the cell edit wrote dates');

  await put(tab, withHoliday(s.short, holiday));
  await check('a holiday on top of it');
  const afterHoliday = await dates();
  await scrollTo(tab, holiday);
  assertShading(await shaded(tab), withHoliday(s.short, holiday), [holiday], 'the holiday');

  await tab.locator('.fs-gantt-right').focus();
  const undo = async (why) => {
    await tab.keyboard.press('ControlOrMeta+z');
    await check(why);
  };
  await undo('the holiday undone');
  assert.deepEqual(await dates(), afterCell, 'the holiday undo gives the dates before it');
  assert.deepEqual(await tab.evaluate(() => window.demo.spec().exceptions.length), s.short.exceptions.length, 'and the editor loses the row');
  await undo('the cell edit undone');
  assert.deepEqual(await dates(), afterDrag);
  await undo('the drag undone');
  assert.deepEqual(await dates(), afterShort);
  await undo('the shorter work day undone');
  assert.deepEqual(await dates(), first, 'four undos are back at the start');
  assert.deepEqual(await tab.evaluate(() => window.demo.spec().week), s.start.week, 'and the editor shows the calendar it started with');
  assert.deepEqual(await shaded(tab).then((runs) => runs.map(([a, b]) => new WorkCalendar(s.start).workBetween(a, b))), (await shaded(tab)).map(() => 0), 'the shading is the one of that calendar');

  for (const why of ['the work day redone', 'the drag redone', 'the cell edit redone', 'the holiday redone']) {
    await tab.keyboard.press('ControlOrMeta+Shift+z');
    await check(why);
  }
  assert.deepEqual(await dates(), afterHoliday, 'four redos are back at the end');
  await scrollTo(tab, holiday);
  assertShading(await shaded(tab), withHoliday(s.short, holiday), [holiday], 'after the redos');
  assert.deepEqual(await tab.evaluate(() => window.demo.spec().week), s.short.week, 'and the editor shows that calendar');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the load panel, the difference column and the output scene read the calendar in force', { skip }, async () => {
  const tab = await open('resources=3&baselines=2&variance=0');
  const s = await specs(tab);
  const id = await aTask(tab);
  // A baseline on the task, so the difference column has something to count between.
  await tab.evaluate((x) => window.store.transact((d) => d.update(x, (r) => ({ ...r, baseStart: r.start, baseEnd: r.end }))), id);
  await frames(tab);

  const loadLabel = () => tab.$eval('.fs-gantt-bucket', (el) => el.getAttribute('aria-label'));
  const beforeLoad = await loadLabel();
  await put(tab, s.short);
  const afterLoad = await loadLabel();
  assert.notEqual(afterLoad, beforeLoad, `the load bucket says the new availability: ${beforeLoad} -> ${afterLoad}`);
  assert.match(afterLoad, / of 4h/, `half a work day is 4h available: ${afterLoad}`);
  // The difference column counts work minutes between the baseline and the dates, on the calendar in force.
  const cell = await tab.evaluate((x) => {
    const col = [...document.querySelectorAll('.fs-gantt [role=columnheader]')].findIndex((h) => h.textContent.trim() === 'Start variance') + 1;
    const row = [...document.querySelectorAll('.fs-gantt .fs-grid-body [role=row]:not([hidden])')].find((e) => window.store.get(x)?.name === e.querySelector('[role=gridcell]')?.textContent.trim());
    const r = window.store.get(x);
    return { col, text: row?.querySelector(`[role=gridcell][aria-colindex="${col}"]`)?.textContent.trim(), start: r.start, baseStart: r.baseStart };
  }, id);
  assert.ok(cell.col > 0, 'the Start variance column is there');
  assert.ok(cell.text !== undefined, 'the task has a row on screen');
  const cal = new WorkCalendar(s.short);
  const want = cell.start >= cell.baseStart ? cal.workBetween(cell.baseStart, cell.start) : -cal.workBetween(cell.start, cell.baseStart);
  assert.equal(cell.text, want === 0 ? '0m' : formatWorkDuration(want, 480), 'the start difference is counted on the new calendar');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('rows sorted by a difference column take the order of the new calendar', { skip }, async () => {
  // No schedule, so no date is written and only the calendar can move a row.
  const tab = await open('scheduler=0&baselines=2&variance=0');
  const s = await specs(tab);
  const order = () =>
    tab.evaluate(() => [...document.querySelectorAll('.fs-gantt .fs-grid-body [role=row]:not([hidden])')]
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map((e) => e.querySelector('[role=gridcell]')?.textContent.trim())
      .filter((name) => name === 'Midweek' || name === 'Weekend'));
  await tab.evaluate(() => {
    const at = (day) => Date.UTC(2026, 5, day, 9) / 60_000;
    const leaf = [...window.store.ids()].map((id) => window.store.get(id)).filter((r) => typeof r.start === 'number' && ![...window.store.ids()].some((id) => window.store.get(id).parent === r.id));
    const a = leaf[0];
    const b = leaf.find((r) => r !== a && r.parent === a.parent);
    // Monday to Thursday is three work days, and Friday to Tuesday two. Counted around the clock they are three and four.
    window.store.transact((d) => {
      d.update(a.id, (r) => ({ ...r, name: 'Midweek', baseStart: at(1), baseEnd: at(1) + 60, start: at(4), end: at(4) + 60 }));
      d.update(b.id, (r) => ({ ...r, name: 'Weekend', baseStart: at(5), baseEnd: at(5) + 60, start: at(9), end: at(9) + 60 }));
    });
    const state = window.gantt.getColumnState();
    window.gantt.setColumnState({ ...state, sort: [{ col: 'baseline-start', dir: 'asc' }] });
  });
  await frames(tab);
  assert.deepEqual(await order(), ['Weekend', 'Midweek'], 'two work days sort before three');
  await put(tab, s.allDay);
  assert.deepEqual(await order(), ['Midweek', 'Weekend'], 'three days sort before four once every day is worked');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a set equal in contents redraws nothing and keeps an open cell editor and the focus', { skip }, async () => {
  const tab = await open('preds');
  // The Predecessors column is the writable one; a printable key opens its text editor.
  const col = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt [role=columnheader]')].findIndex((h) => h.textContent.trim() === 'Predecessors') + 1);
  assert.ok(col > 0, 'the Predecessors column is there');
  await tab.click(`.fs-gantt .fs-grid-body [role=row]:not([hidden]) [role=gridcell][aria-colindex="${col}"]`);
  await tab.keyboard.type('t1');
  await frames(tab);
  const editing = (t) => t.evaluate(() => {
    const input = document.querySelector('.fs-grid-editor input');
    return { value: input?.value ?? null, focused: document.activeElement === input, selection: input && [input.selectionStart, input.selectionEnd], scroll: document.querySelector('.fs-gantt-right').scrollLeft };
  });
  const open1 = await editing(tab);
  assert.equal(open1.value, 't1', 'a cell editor is open');

  const frames1 = await tab.evaluate(() => {
    const spec = JSON.parse(JSON.stringify(window.ganttOptions.calendar.spec));
    let asked = 0;
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = (cb) => (asked++, raf(cb));
    // The same contents in a new object, as a wrapper builds on every render.
    for (let i = 0; i < 3; i++) window.gantt.setCalendars({ calendar: new window.WorkCalendar(spec), calendars: window.ganttOptions.calendars });
    window.requestAnimationFrame = raf;
    return asked;
  });
  assert.equal(frames1, 0, 'an equal set asks for no frame');
  assert.deepEqual(await editing(tab), open1, 'the cell editor, the caret and the scroll are where they were');
  assert.equal(await tab.evaluate(() => window.announced.calls), 0, 'the view setter does not go back to the schedule');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a calendar with no working time is refused, says so, and leaves the screen alone', { skip }, async () => {
  const tab = await open();
  const s = await specs(tab);
  const before = await tab.evaluate(() => ({ version: window.store.version, bars: [...document.querySelectorAll('.fs-gantt-bar[data-id]')].map((b) => `${b.dataset.id}:${b.style.left}:${b.style.width}`) }));
  await put(tab, s.none);
  const after = await tab.evaluate(() => ({ version: window.store.version, bars: [...document.querySelectorAll('.fs-gantt-bar[data-id]')].map((b) => `${b.dataset.id}:${b.style.left}:${b.style.width}`) }));
  assert.deepEqual(after, before, 'no record and no bar moved');
  assert.match(await tab.evaluate(() => window.demo.status()), /^Not saved: .* would have no working time$/);
  assert.equal(await tab.evaluate(() => document.querySelector('#calendar-status').getAttribute('role')), 'status', 'the refusal is read out');
  assert.equal(await tab.evaluate(() => window.announced.calls), 0, 'a refused change announces nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('without a schedule the Gantt alone takes the calendar: the shading follows and no date moves', { skip }, async () => {
  const tab = await open('scheduler=0&hide');
  const s = await specs(tab);
  const was = await tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id).start])));
  const weekend = await tab.evaluate(() => {
    const t = window.store.get(window.store.ids()[0]).start;
    const day = Math.floor(t / 1440);
    for (let k = 0; k < 14; k++) if (new Date((day + k) * 86_400_000).getUTCDay() === 6) return (day + k) * 1440;
    return day * 1440;
  });
  const folded = await tab.evaluate((t) => window.gantt.xOf(t) === window.gantt.xOf(t + 2 * 1440), weekend);
  assert.equal(folded, true, 'hideNonWorking folds the weekend before the change');

  // The scene the writers and print draw: with no date moved, only the calendar can change it.
  const items = () =>
    tab.evaluate((font) => {
      const scene = window.ganttScene(window.gantt, { fonts: [window.readFont(new Uint8Array(font))] });
      return JSON.stringify({ ...scene, fonts: scene.fonts?.length ?? 0 }).length;
    }, SCENE_FONT);
  const scene = { before: await items(), after: 0 };
  await put(tab, s.allDay);
  scene.after = await items();
  assert.equal(await tab.evaluate(() => window.store.version), 0, 'the view setter writes no record');
  assert.deepEqual(await tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id).start]))), was, 'and no date moved');
  assert.deepEqual(await shaded(tab), [], 'nothing is shaded when every day is worked');
  // No date moved, so only the calendar can have changed what the writers and print draw: the shading and, with
  // hideNonWorking, the days the scale keeps.
  assert.notEqual(scene.after, scene.before, `the output and print scene is drawn on the calendar in force: ${scene.before} bytes`);
  assert.equal(await tab.evaluate((t) => window.gantt.xOf(t) === window.gantt.xOf(t + 2 * 1440), weekend), false, 'and no cell is hidden');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a change during a drag cancels it, and one with an alternative shown keeps the alternative', { skip }, async () => {
  const tab = await open();
  const s = await specs(tab);
  const id = await aTask(tab);
  const at = await grab(tab, id);
  await tab.mouse.move(at.x, at.y);
  await tab.mouse.down();
  await tab.mouse.move(at.x + 120, at.y, { steps: 6 });
  await put(tab, s.short);
  const live = await tab.locator('.fs-gantt-live').textContent();
  assert.match(live, /^Cancelled, /, `the calendar change cancelled the drag: ${live}`);
  const held = await record(tab, id);
  await tab.mouse.up();
  await frames(tab);
  assert.deepEqual(await record(tab, id), held, 'so the release after it writes nothing');
  assert.deepEqual((await outOfStep(tab)).bad, [], 'and the bars are in step');

  await tab.evaluate(() => window.gantt.setAlternative(new Map([...document.querySelectorAll('.fs-gantt-bar[data-id]')].slice(0, 3).map((b) => window.store.get(b.dataset.id)).filter((r) => typeof r.start === 'number').map((r) => [r.id, { start: r.start + 2880, end: r.end + 2880 }]))));
  await frames(tab);
  assert.ok(await tab.evaluate(() => document.querySelectorAll('.fs-gantt [data-alt]').length > 0), 'an alternative is drawn');
  await put(tab, s.start);
  assert.ok(await tab.evaluate(() => document.querySelectorAll('.fs-gantt [data-alt]').length > 0), 'and a calendar change leaves it drawn, as a store change does');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('5,000 tasks: the scroll, the collapsed groups and the focused bar survive the change and the undo', { skip }, async () => {
  const tab = await open('tasks=5000&inherit');
  const s = await specs(tab);
  const id = await aTask(tab);
  // Groups the task is not in, so collapsing them leaves its row and its bar on screen.
  const summaries = await tab.evaluate((x) => {
    const mine = new Set();
    for (let r = window.store.get(x); r; r = window.store.get(r.parent)) mine.add(r.id);
    return window.store.ids().filter((id) => window.store.get(id).kind === 'summary' && !mine.has(id)).slice(-3);
  }, id);
  assert.equal(summaries.length, 3, 'three groups to collapse');
  await tab.evaluate((ids) => ids.forEach((id) => window.gantt.setCollapsed(id, true)), summaries);
  await tab.evaluate(() => (document.querySelector('.fs-gantt-right').scrollTop = 276));
  await frames(tab);
  assert.equal(await tab.evaluate((x) => window.gantt.focusBar(x), id), true, 'the task bar can be focused');
  await frames(tab);
  const before = await tab.evaluate(() => {
    const right = document.querySelector('.fs-gantt-right');
    return { top: right.scrollTop, left: right.scrollLeft, focus: document.activeElement?.dataset.id };
  });
  assert.equal(before.focus, id, 'the bar has focus');

  await put(tab, withHoliday(s.start, dayInside(s.start, await record(tab, id))));
  const after = await tab.evaluate((ids) => {
    const right = document.querySelector('.fs-gantt-right');
    return { top: right.scrollTop, left: right.scrollLeft, focus: document.activeElement?.dataset.id, collapsed: ids.map((i) => window.gantt.isCollapsed(i)) };
  }, summaries);
  assert.deepEqual({ top: after.top, left: after.left, focus: after.focus }, before, 'the scroll and the focused bar stay');
  assert.deepEqual(after.collapsed, [true, true, true], 'and the collapsed groups stay collapsed');
  assert.deepEqual((await outOfStep(tab)).bad, [], 'the bars follow the new dates');

  await tab.keyboard.press('ControlOrMeta+z');
  await frames(tab);
  const undone = await tab.evaluate((ids) => {
    const right = document.querySelector('.fs-gantt-right');
    return { top: right.scrollTop, left: right.scrollLeft, focus: document.activeElement?.dataset.id, collapsed: ids.map((i) => window.gantt.isCollapsed(i)) };
  }, summaries);
  assert.deepEqual({ top: undone.top, left: undone.left, focus: undone.focus }, before, 'the undo keeps them too');
  assert.deepEqual(undone.collapsed, [true, true, true]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('right to left and another zone: the bars stay with their rows and the shading follows', { skip }, async () => {
  for (const query of ['rtl', 'format=iso']) {
    const tab = await open(query);
    const s = await specs(tab);
    const holiday = await tab.evaluate(() => Math.floor(window.gantt.timeAt(0) / 1440) + 12);
    await put(tab, withHoliday(s.start, holiday));
    assertShading(await shaded(tab), withHoliday(s.start, holiday), [], `${query}: after the holiday`);
    assert.equal(await tab.evaluate(() => window.gantt.recalculate()), 0, `${query}: the Gantt schedules on the new calendar`);
    const aligned = await tab.evaluate(() => {
      const rows = [...document.querySelectorAll('.fs-gantt .fs-grid-body [role=row]:not([hidden])')].map((r) => r.getBoundingClientRect());
      const head = document.querySelector('.fs-gantt-scale').getBoundingClientRect().bottom;
      let off = 0;
      for (const b of document.querySelectorAll('.fs-gantt-bar[data-id]')) {
        const box = b.getBoundingClientRect();
        const y = (box.top + box.bottom) / 2;
        if (y < head || y > window.innerHeight - 20) continue;
        if (!rows.some((r) => r.top <= y && y < r.bottom)) off++;
      }
      return off;
    });
    assert.equal(aligned, 0, `${query}: every bar sits in a grid row`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});
