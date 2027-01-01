// SchedulerOptions.toolbar and TimelineViewOptions.toolbar, with Scheduler.getRangeTitle, TimelineView.getRangeTitle and
// Scheduler.createEvent: what an app that draws its own toolbar gets. With the option left out the bar is the bar as
// it is today; with `toolbar: false` it draws no control, keeps the range title as the grid's accessible name, keeps
// the load line, takes no height, and leaves the keyboard and the scene alone. The navigation callbacks stay the
// user's, so an app that writes back what it was told does not loop. `getRangeTitle()` follows every call at once, in RTL
// and in another locale, calendar system and week start. The period load line with the toolbar hidden is in
// scheduler-detail.test.mjs, which drives a period server answer by answer.
// Runs on scheduler.html, scheduler-rtl.html, timeline-view.html, their output pages and outside-toolbar.html.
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
/** Any font, so the scene can set its text; the widths are the scene's, not the screen's. */
const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), i ? 500 : 250])), name: 'HideToolbarTest' })];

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

async function open(page, search = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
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
/** The accessible name the grid of `root` takes from the elements its `aria-labelledby` names. */
const gridName = (tab, root) =>
  tab.evaluate(
    (root) =>
      (document.querySelector(`${root} [role=grid]`)?.getAttribute('aria-labelledby') ?? '')
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' '),
    root,
  );
const height = (tab, selector) => tab.$eval(selector, (e) => Math.round(e.getBoundingClientRect().height));
/** The room a bar takes in the column: its box and the margins around it, which the timeline view's bar has. */
const outerHeight = (tab, selector) =>
  tab.$eval(selector, (e) => {
    const css = getComputedStyle(e);
    return Math.round(e.getBoundingClientRect().height + parseFloat(css.marginTop) + parseFloat(css.marginBottom));
  });
const inside = (tab, root) => tab.evaluate((r) => document.querySelector(r).contains(document.activeElement), root);
const add = (tab, record) => tab.evaluate((r) => window.store.transact((d) => d.add(r)), record).then(() => frames(tab));

const EVENT_AT = ANCHOR + DAY + 10 * HOUR;
const EVENT = { id: 'e1', title: 'Review', start: EVENT_AT, end: EVENT_AT + HOUR };

test('scheduler: with the option left out the bar is the bar as it is today', { skip }, async () => {
  const tab = await open('scheduler.html', '?events=0&view=week');
  assert.deepEqual(
    await tab.$eval('.fs-sched-bar', (e) => ({
      role: e.getAttribute('role'),
      off: e.dataset.toolbar ?? null,
      titleHidden: e.querySelector('h2').classList.contains('fs-sched-sr'),
      children: [...e.children].map((c) => c.className),
    })),
    { role: 'toolbar', off: null, titleHidden: false, children: ['fs-group', 'fs-toolbar-title', 'fs-sched-load', 'fs-btn fs-sched-new', 'fs-vsep', 'fs-seg'] },
    'navigation, title, load line, New event and the view switch, as before',
  );
  assert.ok((await height(tab, '.fs-sched-bar')) > 0, 'the bar takes height');
  await close(tab);
});

test('scheduler: toolbar false draws no control, keeps the grid name, takes no height and gives the space to the grid', { skip }, async () => {
  const shown = await open('scheduler.html', '?events=0&view=week');
  const hidden = await open('scheduler.html', '?events=0&view=week&toolbar=0');

  assert.equal(await hidden.$$eval('.fs-sched-bar[role=toolbar]', (els) => els.length), 0, 'no toolbar');
  assert.equal(await hidden.$$eval('.fs-sched-bar :is(button, input, select)', (els) => els.length), 0, 'no control in the bar');
  assert.deepEqual(await hidden.$eval('.fs-sched-bar', (e) => [...e.children].map((c) => c.className)), ['fs-toolbar-title fs-sched-sr', 'fs-sched-load'], 'the range title, hidden, and the load line');
  assert.equal(await height(hidden, '.fs-sched-bar'), 0, 'the bar takes no height');
  assert.equal(await hidden.evaluate(() => document.activeElement === document.body), true, 'making the scheduler took no focus');

  const name = await gridName(shown, '.fs-sched');
  assert.ok(name.trim().length > 0, 'the grid is named');
  assert.equal(await gridName(hidden, '.fs-sched'), name, 'the hidden title still names the grid');
  assert.equal(await hidden.evaluate(() => window.scheduler.getRangeTitle()), name, 'rangeTitle is that title');

  const bar = await height(shown, '.fs-sched-bar');
  assert.equal(await height(hidden, '.fs-sched'), await height(shown, '.fs-sched'), 'the scheduler is the same size');
  assert.equal(await height(hidden, '.fs-sched-main'), (await height(shown, '.fs-sched-main')) + bar, 'the grid takes the bar height');

  // The time grid scrolls over its own content, so its scroll height is the hours it draws, not the pane.
  const scroll = (tab) => tab.$eval('.fs-sched-tg', (e) => ({ scrollHeight: e.scrollHeight, clientHeight: e.clientHeight }));
  const [a, b] = [await scroll(shown), await scroll(hidden)];
  assert.equal(b.scrollHeight, a.scrollHeight, 'the same scroll height');
  assert.equal(b.clientHeight, a.clientHeight + bar, 'the taller pane shows more of it');
  assert.equal(
    await hidden.$eval('.fs-sched-tg', (e) => {
      e.scrollTop = e.scrollHeight;
      return Math.round(e.scrollTop + e.clientHeight) >= e.scrollHeight;
    }),
    true,
    'it scrolls to its end with nothing cut off',
  );
  await close(shown);
  await close(hidden);
});

test('scheduler: toolbar false leaves the keyboard alone, and the first Tab stop is the grid', { skip }, async () => {
  const tab = await open('scheduler.html', '?events=0&view=week&toolbar=0');
  await add(tab, EVENT);

  await tab.evaluate(() => document.querySelector('header .demo-title h1').setAttribute('tabindex', '0'));
  await tab.focus('header .demo-title h1');
  await tab.keyboard.press('Tab');
  assert.equal(await inside(tab, '.fs-sched-main'), true, 'Tab from before the scheduler goes straight into the grid');

  const at = () => tab.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  const first = await at();
  await tab.keyboard.press('ArrowRight');
  const right = await at();
  assert.notEqual(right, first, 'an arrow key moves the slot');
  await tab.keyboard.press('ArrowDown');
  assert.notEqual(await at(), right, 'and so does the next one');

  await tab.click('.fs-sched-ev');
  await tab.keyboard.press('F2');
  assert.equal(await tab.$$eval('.fs-sched-editor[open]', (els) => els.length), 1, 'F2 still opens the editor');
  await tab.keyboard.press('Escape');
  await frames(tab);
  assert.equal(await inside(tab, '.fs-sched'), true, 'Escape puts the focus back in the view, not on the body');
  await close(tab);
});

test('scheduler: toolbar false draws the same scene, so printing and export are unchanged', { skip }, async () => {
  const scene = (tab) => tab.evaluate((font) => JSON.stringify(window.schedulerScene(window.scheduler, { fonts: [window.readFont(new Uint8Array(font))] })), FONT);
  const shown = await open('scheduler-output.html', '?events=40&view=week');
  const hidden = await open('scheduler-output.html', '?events=40&view=week&toolbar=0');
  assert.equal(await scene(hidden), await scene(shown), 'the same scene, title included');
  await close(shown);
  await close(hidden);
});

test('scheduler: no outside call is reported back, and writing the value back does not loop', { skip }, async () => {
  const tab = await open('scheduler.html', '?events=0&view=week&toolbar=0');
  const log = () => tab.evaluate(() => window.navLog.slice());
  await tab.evaluate(() => {
    window.scheduler.setView('month');
    window.scheduler.setDate(window.scheduler.getDate() + 86_400_000);
    window.scheduler.today();
    window.scheduler.next();
    window.scheduler.previous();
  });
  await frames(tab);
  assert.deepEqual(await log(), [], 'no call from outside is reported back');
  await close(tab);

  // An app that writes back what it was told, and one that refuses by writing the old value again. The toolbar is the
  // only way the user changes the view from inside, so this scheduler keeps it.
  const app = await open('scheduler.html', '?events=0&view=week');
  await app.evaluate(() => {
    window.scheduler.destroy();
    window.navLog.length = 0;
    window.told = 0;
    window.refuse = false;
    const made = window.createScheduler(document.getElementById('root'), {
      ...window.options,
      onViewChange: (v) => {
        window.navLog.push(`view ${v}`);
        window.told++;
        made.setView(window.refuse ? 'week' : v);
      },
      onDateChange: (d) => {
        window.navLog.push(`date ${d}`);
        window.told++;
        made.setDate(d);
      },
    });
    window.scheduler = made;
  });
  await frames(app);
  const logged = () => app.evaluate(() => window.navLog.slice());

  await app.click('.fs-sched-bar [data-view=month]');
  await frames(app);
  assert.deepEqual(await logged(), ['view month'], 'the view the user picked is reported once, and the write back is silent');
  assert.equal(await app.evaluate(() => window.scheduler.getView()), 'month', 'writing the same value back leaves it shown');

  await app.evaluate(() => void ((window.refuse = true), (window.navLog.length = 0)));
  await app.click('.fs-sched-bar [data-view=day]');
  await frames(app);
  assert.deepEqual(await logged(), ['view day'], 'an app that refuses the change is told once');
  assert.equal(await app.evaluate(() => window.scheduler.getView()), 'week', 'and the view it wrote back is what shows');

  await app.evaluate(() => void (window.navLog.length = 0));
  await app.click('.fs-sched-bar [aria-label^="Next"]');
  await frames(app);
  assert.deepEqual(
    (await logged()).map((e) => e.split(' ')[0]),
    ['date'],
    'a step is reported once',
  );
  assert.equal(await app.evaluate(() => window.told), 3, 'no write back came round again');
  await close(app);
});

/** One run of outside calls, read back through `getRangeTitle()` after each. */
const CALLS = ['setView month', 'setDate +40d', 'today', 'next', 'previous', 'setView day', 'next', 'setView year', 'previous', 'setView week'];
const call = (tab, step) =>
  tab.evaluate((step) => {
    const s = window.scheduler;
    if (step.startsWith('setView ')) s.setView(step.slice('setView '.length));
    else if (step === 'setDate +40d') s.setDate(s.getDate() + 40 * 86_400_000);
    else s[step]();
  }, step);

for (const [name, page, search] of [
  ['plain', 'scheduler.html', '?events=0&view=week'],
  ['RTL', 'scheduler-rtl.html', '?events=0&view=week'],
  ['another locale, calendar system and week start', 'scheduler.html', '?events=0&view=week&locale=fa-IR&calendarSystem=persian&weekStart=6'],
])
  test(`scheduler: rangeTitle is the toolbar title after every call, ${name}`, { skip }, async () => {
    const shown = await open(page, search);
    const hidden = await open(page, `${search}&toolbar=0`);
    for (const step of CALLS) {
      await call(shown, step);
      await call(hidden, step);
      await frames(hidden);
      const title = await shown.$eval('.fs-sched-bar h2', (e) => e.textContent);
      assert.ok(title.trim().length > 0, `the toolbar has a title after ${step}`);
      assert.equal(await hidden.evaluate(() => window.scheduler.getRangeTitle()), title, `rangeTitle after ${step}`);
    }
    await close(shown);
    await close(hidden);
  });

test('scheduler: outside calls during a move, an open editor and an open list move the title, and an undo does not', { skip }, async () => {
  const tab = await open('scheduler.html', '?events=0&view=week&toolbar=0');
  await add(tab, EVENT);
  const title = () => tab.evaluate(() => window.scheduler.getRangeTitle());
  const start = await title();

  // A keyboard move in progress.
  await tab.click('.fs-sched-ev');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowDown');
  await tab.evaluate(() => window.scheduler.next());
  await frames(tab);
  assert.notEqual(await title(), start, 'the title moved with the range');
  assert.deepEqual(await tab.evaluate(() => [window.store.get('e1').start, window.store.get('e1').end]), [EVENT.start, EVENT.end], 'the move was cancelled, not written');

  // An open editor.
  await tab.evaluate(() => window.scheduler.previous());
  await frames(tab);
  assert.equal(await title(), start, 'back where it was');
  await tab.click('.fs-sched-ev');
  await tab.keyboard.press('F2');
  await tab.evaluate(() => window.scheduler.setView('month'));
  await frames(tab);
  const month = await title();
  assert.notEqual(month, start, 'the title follows the view with the editor open');
  assert.equal(await tab.$$eval('.fs-sched-editor[open]', (els) => els.length), 1, 'the editor is still open');
  await tab.keyboard.press('Escape');
  await frames(tab);

  // An open "+N more" list over a day the view then steps away from.
  for (let i = 0; i < 5; i++) await add(tab, { id: `m${i}`, title: `Item ${i}`, start: EVENT_AT + i * HOUR, end: EVENT_AT + i * HOUR + HOUR / 2 });
  await tab.click('.fs-sched-more');
  await tab.evaluate(() => window.scheduler.next());
  await frames(tab);
  const moved = await title();
  assert.notEqual(moved, month, 'the title follows the step with the list open');

  await tab.evaluate(() => window.store.undo());
  await frames(tab);
  assert.equal(await title(), moved, 'an undo does not move the range');
  await close(tab);
});

test('scheduler: createEvent opens the editor in every view, and says no when it cannot', { skip }, async () => {
  const none = await open('scheduler.html', '?events=0&view=week&toolbar=0&create=none');
  assert.equal(await none.evaluate(() => window.scheduler.createEvent()), false, 'false without a create option');
  assert.equal(await none.$$eval('.fs-sched-editor[open]', (els) => els.length), 0, 'and nothing opens');
  await close(none);

  const tab = await open('scheduler.html', '?events=0&view=week&toolbar=0');
  const open1 = () => tab.$$eval('.fs-sched-editor[open]', (els) => els.length);
  const cancel = async () => {
    await tab.keyboard.press('Escape');
    await frames(tab);
  };

  // A range outside the shown dates opens the editor there and leaves the view where it was.
  const was = await tab.evaluate(() => [window.scheduler.getDate(), window.scheduler.getRange().from, window.scheduler.getRange().to]);
  assert.equal(await tab.evaluate((t) => window.scheduler.createEvent({ start: t, end: t + 3_600_000, allDay: false }), was[2] + 30 * DAY), true, 'a range past the shown dates still opens');
  assert.equal(await open1(), 1, 'the editor is open');
  assert.deepEqual(await tab.evaluate(() => [window.scheduler.getDate(), window.scheduler.getRange().from, window.scheduler.getRange().to]), was, 'the view did not move');
  assert.equal(await tab.evaluate(() => window.txLog.length), 0, 'nothing was written before Save');

  assert.equal(await tab.evaluate(() => window.scheduler.createEvent()), false, 'false while an editor is open');
  assert.equal(await open1(), 1, 'still one editor');
  await cancel();

  for (const view of ['day', 'week', 'month', 'year', 'week-agenda', 'day-timeline', 'agenda']) {
    await tab.evaluate((v) => window.scheduler.setView(v), view);
    await frames(tab);
    assert.equal(await tab.evaluate(() => window.scheduler.createEvent()), true, `createEvent opens in ${view}`);
    assert.equal(await open1(), 1, `one editor in ${view}`);
    await cancel();
  }
  assert.equal(await tab.evaluate(() => window.txLog.length), 0, 'no cancelled create wrote anything');

  // The page numbers its records by calls of `create`: one for the range, seven for the views, none for the refused call.
  await tab.evaluate(() => window.scheduler.createEvent());
  await tab.click('.fs-sched-editor[open] button:text-is("Save")');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => [...window.store.ids()].filter((id) => String(id).startsWith('new'))), ['new8'], 'a call while an editor is open never asks the app for a record');
  await close(tab);
});

test('timeline view: toolbar false draws no control, keeps the grid name and takes no height', { skip }, async () => {
  const shown = await open('timeline-view.html', '?preset=month');
  const hidden = await open('timeline-view.html', '?preset=month&toolbar=0');

  assert.equal(await hidden.$$eval('.fs-tl-bar :is(button, input, select)', (els) => els.length), 0, 'no control in the bar');
  assert.deepEqual(await hidden.$eval('.fs-tl-bar', (e) => [...e.children].map((c) => c.className)), ['fs-toolbar-title fs-tl-sr', 'fs-tl-load'], 'the range title, hidden, and the load line');
  assert.equal(await height(hidden, '.fs-tl-bar'), 0, 'the bar takes no height');

  const name = await gridName(shown, '.fs-tl');
  assert.ok(name.trim().length > 0, 'the grid is named');
  assert.equal(await gridName(hidden, '.fs-tl'), name, 'the hidden title still names the grid');
  assert.equal(await hidden.evaluate(() => window.timeline.getRangeTitle()), name, 'rangeTitle is that title');

  const bar = await outerHeight(shown, '.fs-tl-bar');
  assert.ok(bar > 0, 'the shown bar takes height');
  assert.equal(await outerHeight(hidden, '.fs-tl-bar'), 0, 'the hidden one takes none, margins included');
  assert.equal(await height(hidden, '.fs-tl-grid'), (await height(shown, '.fs-tl-grid')) + bar, 'the grid takes the room the bar had');
  await close(shown);
  await close(hidden);
});

test('timeline view: toolbar false keeps the preset keys and their callback, and no outside call is reported back', { skip }, async () => {
  const tab = await open('timeline-view.html', '?preset=month&toolbar=0');
  await tab.evaluate(() => void (window.changes.length = 0));
  await tab.evaluate(() => {
    window.timeline.setPreset('week');
    window.timeline.setDate(window.timeline.getDate() + 7 * 86_400_000);
    window.timeline.today();
    window.timeline.next();
    window.timeline.previous();
  });
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => window.changes.slice()), [], 'no call from outside is reported back');

  const before = await tab.evaluate(() => [window.timeline.getPreset(), window.timeline.getRangeTitle()]);
  await tab.$eval('.fs-tl-grid', (e) => e.focus());
  await tab.keyboard.press('-');
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.changes.filter(([k]) => k === 'preset').length), 1, 'the preset key the user pressed is reported once');
  const now = await tab.evaluate(() => [window.timeline.getPreset(), window.timeline.getRangeTitle()]);
  assert.notEqual(now[0], before[0], 'the preset changed');
  assert.notEqual(now[1], before[1], 'and rangeTitle followed it');
  await close(tab);
});

test('timeline view: toolbar false draws the same scene, so printing and export are unchanged', { skip }, async () => {
  const draw = (tab) => tab.evaluate((font) => window.output.draw(new Uint8Array(font)).then((r) => JSON.stringify(r.scene)), FONT);
  const shown = await open('timeline-view-output.html', '?preset=month');
  const hidden = await open('timeline-view-output.html', '?preset=month&toolbar=0');
  assert.equal(await draw(hidden), await draw(shown), 'the same scene, title included');
  await close(shown);
  await close(hidden);
});

test('outside-toolbar.html: the page toolbar drives both components and reads their titles back', { skip }, async () => {
  const tab = await open('outside-toolbar.html');
  assert.equal(await tab.$$eval('#root :is(.fs-sched-bar, .fs-tl-bar)[role=toolbar]', (els) => els.length), 0, 'neither component draws one');

  const title = () => tab.$eval('#sched-title', (e) => e.textContent);
  const first = await title();
  assert.equal(first, await tab.evaluate(() => window.scheduler.getRangeTitle()), 'the page shows the range title');

  await tab.click('#sched-next');
  assert.notEqual(await title(), first, 'Next moves it');
  await tab.click('#sched-previous');
  assert.equal(await title(), first, 'Previous brings it back');
  await tab.click('#sched-today');
  assert.equal(await title(), first, 'Today is in the shown range');

  await tab.selectOption('#sched-view', 'month');
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.scheduler.getView()), 'month', 'the select changes the view');
  assert.equal(await title(), await tab.evaluate(() => window.scheduler.getRangeTitle()), 'and the title follows');

  await tab.click('#sched-new');
  await frames(tab);
  assert.equal(await tab.$$eval('.fs-sched-editor[open]', (els) => els.length), 1, 'New event opens the editor');
  await tab.keyboard.press('Escape');
  await frames(tab);

  const tl = () => tab.$eval('#tl-title', (e) => e.textContent);
  const tlFirst = await tl();
  assert.equal(tlFirst, await tab.evaluate(() => window.timeline.getRangeTitle()), 'the page shows the view range title');
  await tab.click('#tl-next');
  assert.notEqual(await tl(), tlFirst, 'Next moves it');
  await tab.selectOption('#tl-preset', 'week');
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.timeline.getPreset()), 'week', 'the select changes the preset');
  assert.equal(await tl(), await tab.evaluate(() => window.timeline.getRangeTitle()), 'and the title follows');
  await close(tab);
});

/** The Gantt page, waited for its first paint. The Gantt has no built-in toolbar, so only the zoom and scroll half of L3 applies. */
async function openGantt(search = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  tab.errors = errors;
  await tab.goto(`${base}/gantt.html${search}`);
  await tab.waitForFunction(() => window.gantt);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  await frames(tab);
  return tab;
}

const zooms = (tab) => tab.evaluate(() => window.zooms.slice());
const zoom = (tab) => tab.evaluate(() => window.gantt.getZoom());

test('Gantt: the zoom keys and Ctrl and the wheel report the level once, the zoom methods report nothing, and an end reports nothing', { skip }, async () => {
  const tab = await openGantt();
  const first = await zoom(tab);
  assert.deepEqual(await zooms(tab), [], 'nothing is reported before the user touches it');

  await tab.focus('.fs-gantt-right');
  await tab.keyboard.press('-');
  await frames(tab);
  const out = await zoom(tab);
  assert.notEqual(out, first, 'one press moves one level');
  assert.deepEqual(await zooms(tab), [out], 'and reports that level once');

  await tab.keyboard.press('+');
  await frames(tab);
  assert.equal(await zoom(tab), first, 'the other key moves back');
  assert.deepEqual(await zooms(tab), [out, first], 'reported once more');

  // Ctrl and the wheel over the timeline, the other user path.
  const box = await tab.locator('.fs-gantt-right').boundingBox();
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tab.keyboard.down('Control');
  await tab.mouse.wheel(0, 120);
  await tab.keyboard.up('Control');
  await frames(tab);
  assert.deepEqual(await zooms(tab), [out, first, out], 'the wheel reports the level it lands on');

  const told = (await zooms(tab)).length;
  await tab.evaluate(() => {
    window.gantt.setZoom('week');
    window.gantt.zoomIn();
    window.gantt.zoomOut();
  });
  await frames(tab);
  assert.equal((await zooms(tab)).length, told, 'setZoom, zoomIn and zoomOut report nothing: the caller knows');

  // At an end the zoom does not move, so there is nothing to report.
  const levels = await tab.evaluate(() => window.ganttOptions.zoomLevels?.length ?? 5);
  for (let i = 0; i < levels + 1; i++) await tab.keyboard.press('-');
  await frames(tab);
  const atEnd = await zoom(tab);
  const all = await zooms(tab);
  assert.equal(all.at(-1), atEnd, 'the last report is the coarsest level');
  assert.equal(all.filter((z) => z === atEnd).length, 1, 'and it is reported once, not on every press past the end');

  await tab.keyboard.press('-');
  await frames(tab);
  assert.deepEqual(await zooms(tab), all, 'a press at the end reports nothing');
  await close(tab);
});

test('Gantt: scrollToTime puts the time at the left edge and holds it inside the scale', { skip }, async () => {
  const tab = await openGantt();
  const at = (tab) => tab.evaluate(() => Math.round(window.gantt.timeAt(document.querySelector('.fs-gantt-right').scrollLeft)));
  const left = (tab) => tab.$eval('.fs-gantt-right', (e) => e.scrollLeft);

  const t = await tab.evaluate(() => window.gantt.timeAt(0) + 60 * 24 * 40);
  await tab.evaluate((t) => window.gantt.scrollToTime(t), t);
  await frames(tab);
  assert.equal(await at(tab), Math.round(t), 'the time asked for is the time at the left edge');
  assert.ok((await left(tab)) > 0, 'and the timeline scrolled to it');

  await tab.evaluate(() => window.gantt.scrollToTime(window.gantt.timeAt(0) - 60 * 24 * 400));
  await frames(tab);
  assert.equal(await left(tab), 0, 'a time before the scale clamps to its start');

  const end = await tab.evaluate(() => {
    const r = document.querySelector('.fs-gantt-right');
    window.gantt.scrollToTime(window.gantt.timeAt(0) + 60 * 24 * 4000);
    return { left: r.scrollLeft, max: r.scrollWidth - r.clientWidth };
  });
  assert.equal(end.left, end.max, 'a time past the scale clamps to its end');
  await close(tab);
});
