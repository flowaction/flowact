// Gantt detail checks on gantt.html (10,000 tasks, autoSchedule on the store): what a pointer-made link draws and
// describes, keyboard edits a selection, a milestone, or a summary cannot resize, the splitter keys, zoom at both
// ends, lag and kind words in accessible names, refusals (recalculate over a cycle, row moves while sorted), focus
// leaving a keyboard edit, keyboard scrolling of the load panel, and slack marks while the schedule recomputes. The
// oracle for each save is the same edit applied in Node to a fresh store with its own autoSchedule. Real mouse and
// keyboard input. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createStore } from '../../../packages/data/src/index.ts';
import { shiftWork } from '../../../packages/gantt/src/edit.ts';
import { autoSchedule } from '../../../packages/scheduling/src/index.ts';
import { roundTo, routeLink } from '../../../packages/timeline/src/index.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { calendar, fields, makeTasks, PROJECT_START } from '../src/gantt-scenario.ts';
import { onRoute } from './link-route.mjs';

const skip = browserSkip();

const ROW = 32;
const DAY = { unit: 'day' };
const tasks = makeTasks(10_000);
const byId = new Map(tasks.map((t) => [t.id, t]));
const LINK_WORDS = { FS: 'finish to start', SS: 'start to start', FF: 'finish to finish', SF: 'start to finish' };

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

async function open(search = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html${search}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  return tab;
}

const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
const version = (tab) => tab.evaluate(() => window.store.version);
function oracle(write) {
  const store = createStore({ getId: (r) => r.id, records: makeTasks(10_000) });
  autoSchedule(store, fields, { project: { start: PROJECT_START }, calendar });
  store.transact(write);
  return store.ids().map((id) => store.get(id));
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const live = (tab) => tab.locator('.fs-gantt-live').textContent();
const near = (a, b) => Math.abs(a - b) <= 0.01 + Math.abs(b) * 1e-5;
/** A drawn bar's geometry in timeline content px, its accessible name, and the text of its description. */
const bar = (tab, id) =>
  tab.evaluate((id) => {
    const b = document.querySelector(`.fs-gantt-bar[data-id="${id}"]`);
    if (!b) return null;
    const px = (v) => parseFloat(v);
    return { left: px(b.style.left), top: px(b.style.top), width: px(b.style.width), height: px(b.style.height), label: b.getAttribute('aria-label'), desc: document.getElementById(b.getAttribute('aria-describedby')).textContent };
  }, id);
/** One keyboard nudge from `start`: the next day boundary, forward or back, whose working start differs. */
function nudged(start, dir) {
  let edge = roundTo(DAY, start);
  let next = start;
  while (next === start) next = calendar.next((edge += dir * 1440));
  return next;
}

async function drag(tab, from, to, { steps = 12, hold = false } = {}) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= steps; k++) await tab.mouse.move(from.x + ((to.x - from.x) * k) / steps, from.y + ((to.y - from.y) * k) / steps);
  if (!hold) await tab.mouse.up();
}
/** Drags from the `fromSide` link handle of `from` onto the `toSide` half of `to`. */
async function link(tab, from, fromSide, to, toSide) {
  await tab.evaluate(([a, b]) => {
    const r = document.querySelector('.fs-gantt-right');
    const [x, y] = [window.store.get(a), window.store.get(b)];
    r.scrollLeft = window.gantt.xOf((Math.min(x.start, y.start) + Math.max(x.end, y.end)) / 2) - r.clientWidth / 2;
  }, [from, to]);
  await frames(tab);
  const a = await tab.locator(`.fs-gantt-bar[data-id="${from}"]`).boundingBox();
  await tab.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  const h = await tab.locator(`.fs-gantt-handle[data-side="${fromSide}"]:not([hidden])`).boundingBox();
  const b = await tab.locator(`.fs-gantt-bar[data-id="${to}"]`).boundingBox();
  const inset = Math.min(4, b.width / 4);
  await drag(tab, { x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: toSide === 'start' ? b.x + inset : b.x + b.width - inset, y: b.y + b.height / 2 });
}
/** The drawn route of link `id` in timeline content px, and the route routeLink gives for the two bars as drawn. */
const routes = (tab, id, type, source, target) =>
  tab.evaluate(([id, type, source, target]) => {
    const svg = document.querySelector('.fs-gantt-links svg');
    const d = document.querySelector(`.fs-gantt-links path[data-id="${id}"]`)?.getAttribute('d');
    if (!d) return null;
    const end = (bid) => {
      const b = document.querySelector(`.fs-gantt-bar[data-id="${bid}"]`);
      return { x: parseFloat(b.style.left), width: parseFloat(b.style.width), top: parseFloat(b.style.top) };
    };
    return { got: d.slice(1).split('L').flatMap((pt) => pt.split(',').map(Number)), offset: [parseFloat(svg.style.left), parseFloat(svg.style.top)], source: end(source), target: end(target), type };
  }, [id, type, source, target]);

test('a link made with the pointer is drawn on its route and named in both bars, for each type; undo removes it; all four types are drawn', { skip }, async () => {
  const types = await open().then(async (tab) => {
    const seen = await tab.$$eval('.fs-gantt-links path[data-id]', (ps) => ps.map((p) => p.dataset.id));
    await tab.close();
    return new Set(seen.map((id) => byId.get(id.split(':')[0]).preds[Number(id.split(':')[1])].type ?? 'FS'));
  });
  assert.deepEqual([...types].sort(), ['FF', 'FS', 'SF', 'SS'], 'the first screen draws every link type');
  const source = byId.get('t14');
  const target = byId.get('t10');
  const id = `t10:${target.preds.length}`;
  for (const [fromSide, toSide, type] of [['end', 'start', 'FS'], ['start', 'start', 'SS'], ['end', 'end', 'FF'], ['start', 'end', 'SF']]) {
    const tab = await open();
    await link(tab, 't14', fromSide, 't10', toSide);
    assert.equal(await live(tab), `Linked ${source.name} to ${target.name}, ${LINK_WORDS[type]}`);
    await frames(tab);
    const r = await routes(tab, id, type, 't14', 't10');
    assert.ok(r, `${type}: path ${id} drawn`);
    const rowOf = (e) => ({ x: e.x, width: e.width, rowTop: Math.floor(e.top / ROW) * ROW, rowHeight: ROW });
    const want = routeLink(type, rowOf(r.source), rowOf(r.target));
    const got = r.got.map((v, k) => v + r.offset[k % 2]);
    assert.ok(onRoute(got, want, near), `${type}: drawn ${got} on route ${want}, its runs spread`);
    assert.ok((await bar(tab, 't10')).desc.includes(`${source.name} (${LINK_WORDS[type]})`), `${type}: the target bar describes its new predecessor`);
    const from = (await bar(tab, 't14')).desc;
    assert.ok(/Followed by /.test(from) && from.includes(`${target.name} (${LINK_WORDS[type]})`), `${type}: the source bar describes its new successor`);
    await tab.evaluate(() => window.store.undo());
    await frames(tab);
    assert.equal(await tab.locator(`.fs-gantt-links path[data-id="${id}"]`).count(), 0, `${type}: path gone after undo`);
    assert.ok(!(await bar(tab, 't10')).desc.includes(`${source.name} (`), `${type}: description back after undo`);
    await tab.close();
  }
});

test('names say milestone and summary, and descriptions give each lag; with baselines a bar is half the row high', { skip }, async () => {
  const tab = await open();
  assert.match((await bar(tab, 't5')).label, /^Site safety walk, milestone, \d{4}-\d\d-\d\d \d\d:\d\d/);
  assert.match((await bar(tab, 'p0.0')).label, /^Discovery, summary, start /);
  assert.match((await bar(tab, 't4')).label, /^Order glazing panels, start /);
  // t4 follows t3 start to start after 2 days and t2 finish to finish after 1 day.
  assert.equal((await bar(tab, 't4')).desc, `Depends on Pick vent supplier (start to start, lag 2d), Sign-off and freeze (finish to finish, lag 1d). Followed by Site safety walk (finish to start, lag 2d), Pour foundation (finish to start), Book vehicle rentals (start to start), Collect driver licences (finish to start).`);
  assert.equal((await bar(tab, 't4')).height, ROW / 2);
  await tab.close();
});

test('in keyboard move mode Shift and Alt resize nothing for a multi-selection, a milestone, or a summary; plain arrows still move them', { skip }, async () => {
  const tab = await open();
  const geometry = (ids) => Promise.all(ids.map((id) => bar(tab, id).then((b) => [id, b.left, b.width])));
  // A selection of a task, a milestone (t5), and a task.
  await tab.evaluate(() => window.gantt.focusBar('t4'));
  await tab.keyboard.press(' ');
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Shift+ArrowDown');
  assert.deepEqual(await tab.$$eval('.fs-gantt-bar[data-selected]', (bs) => bs.map((b) => b.dataset.id).sort()), ['t4', 't5', 't6']);
  const v = await version(tab);
  const before = await geometry(['t4', 't5', 't6']);
  await tab.keyboard.press('Enter');
  const moving = await live(tab);
  for (const key of ['Shift+ArrowRight', 'Shift+ArrowLeft', 'Alt+ArrowRight', 'Alt+ArrowLeft']) await tab.keyboard.press(key);
  await frames(tab);
  assert.deepEqual(await geometry(['t4', 't5', 't6']), before, 'no bar of the selection resized');
  assert.equal(await live(tab), moving, 'nothing announced');
  await tab.keyboard.press('Enter');
  assert.equal(await version(tab), v, 'Enter after the ignored keys writes nothing');
  await tab.keyboard.press('Escape');
  assert.equal(await tab.locator('.fs-gantt-bar[data-selected]').count(), 0);

  for (const id of ['t5', 'p0.1']) {
    const t = byId.get(id);
    await tab.evaluate((id) => window.gantt.focusBar(id), id);
    const was = await geometry([id]);
    await tab.keyboard.press('Enter');
    for (const key of ['Shift+ArrowRight', 'Alt+ArrowLeft']) await tab.keyboard.press(key);
    await frames(tab);
    assert.deepEqual(await geometry([id]), was, `${id}: not resized`);
    await tab.keyboard.press('ArrowRight');
    await tab.keyboard.press('Enter');
    const start = nudged(t.start, 1);
    const want =
      id === 't5'
        ? oracle((d) => d.update(id, { start, end: start }))
        : oracle((d) => {
            const work = calendar.workBetween(t.start, start);
            for (const m of tasks.filter((m) => m.id === id || m.parent === id)) d.update(m.id, { start: shiftWork(calendar, m.start, work), end: shiftWork(calendar, m.end, work) });
          });
    assert.deepEqual(await records(tab), want, `${id}: one ArrowRight moved it`);
    assert.match(await live(tab), new RegExp(`^Saved ${t.name.replaceAll('.', '\\.')}, `));
    await tab.evaluate(() => window.store.undo());
    assert.deepEqual(await records(tab), tasks, `${id}: undo`);
  }
  await tab.close();
});

test('splitter keys: arrows move it 16 px, Home and End go to the pane minimums; the grid pane and aria-valuenow follow', { skip }, async () => {
  const tab = await open();
  const state = () =>
    tab.evaluate(() => {
      const s = document.querySelector('.fs-gantt-split');
      return { now: Number(s.getAttribute('aria-valuenow')), max: Number(s.getAttribute('aria-valuemax')), left: document.querySelector('.fs-gantt-left').getBoundingClientRect().width, timeline: document.querySelector('.fs-gantt-right').getBoundingClientRect().left, focused: document.activeElement === s };
    });
  await tab.focus('.fs-gantt-split');
  const first = await state();
  assert.equal(first.now, 460, 'the page asks for a 460 px grid');
  const root = await tab.$eval('.fs-gantt', (r) => r.clientWidth);
  assert.equal(first.max, root - 6 - 80, 'max leaves the timeline its 80 px');
  for (const [key, now] of [['ArrowRight', 476], ['ArrowLeft', 460], ['ArrowLeft', 444], ['Home', 80], ['End', first.max], ['ArrowRight', first.max], ['Home', 80], ['ArrowLeft', 80]]) {
    await tab.keyboard.press(key);
    await frames(tab);
    const s = await state();
    assert.equal(s.now, now, `${key}: aria-valuenow`);
    assert.ok(Math.abs(s.left - now) < 1, `${key}: grid pane ${s.left} px`);
    assert.ok(Math.abs(s.timeline - (s.left + 6)) < 1, `${key}: the timeline starts after the splitter`);
    assert.ok(s.focused, `${key}: focus stays on the splitter`);
  }
  await tab.close();
});

test('zoom stops at both ends: in past the finest level and out past the coarsest change nothing, by API and Ctrl+wheel', { skip }, async () => {
  const tab = await open();
  const state = () => tab.evaluate(() => ({ zoom: window.gantt.getZoom(), ppd: window.gantt.xOf(1440) - window.gantt.xOf(0), left: document.querySelector('.fs-gantt-right').scrollLeft }));
  const box = await tab.locator('.fs-gantt-right').boundingBox();
  await tab.mouse.move(box.x + 300, box.y + 200);
  for (const [level, api, wheel] of [['hour', 'zoomIn', -100], ['year', 'zoomOut', 100]]) {
    await tab.evaluate((level) => window.gantt.setZoom(level), level);
    await frames(tab);
    const at = await state();
    assert.equal(at.zoom, level);
    await tab.evaluate((api) => window.gantt[api](), api);
    await tab.keyboard.down('Control');
    await tab.mouse.wheel(0, wheel);
    await tab.keyboard.up('Control');
    await frames(tab);
    assert.deepEqual(await state(), at, `${level}: unchanged`);
  }
  await tab.close();
});

test('recalculate over a dependency cycle is refused with the cycle in a badge, and writes nothing', { skip }, async () => {
  const tab = await open('?scheduler=0');
  // Without autoSchedule the store takes a link back from t2 to t4, which already follows t2.
  await tab.evaluate(() => window.store.transact((d) => d.update('t2', { preds: [{ source: 't4' }] })));
  await tab.evaluate(() => window.gantt.focusBar('t4'));
  const v = await version(tab);
  assert.equal(await tab.evaluate(() => window.gantt.recalculate()), 0);
  await frames(tab);
  const badge = await tab.locator('.fs-gantt-badge:not([hidden])').textContent();
  assert.match(badge, /^Not saved: dependency cycle ([A-Za-z -]+ > )+[A-Za-z -]+$/);
  for (const name of ['Sign-off and freeze', 'Order glazing panels']) assert.ok(badge.includes(name), `${name} in the cycle`);
  assert.equal(await live(tab), badge);
  assert.equal(await version(tab), v, 'store unchanged');
  await tab.close();
});

test('a keyboard move is cancelled when focus leaves the bar: the bar goes back and the store is unchanged', { skip }, async () => {
  const tab = await open();
  const t = byId.get('t4');
  const v = await version(tab);
  const stored = await tab.evaluate(() => window.gantt.xOf(window.store.get('t4').start));
  await tab.evaluate(() => window.gantt.focusBar('t4'));
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await frames(tab);
  assert.ok((await bar(tab, 't4')).left > stored + 1, 'the bar moved during the edit');
  await tab.locator('.fs-grid-body [role=row] .fs-grid-toggle + span', { hasText: /^Sign-off and freeze$/ }).click();
  await frames(tab);
  assert.equal(await live(tab), `Cancelled, ${t.name} unchanged`);
  assert.ok(near((await bar(tab, 't4')).left, stored), 'the bar is back at its stored start');
  assert.equal(await version(tab), v);
  await tab.keyboard.press('Enter');
  assert.equal(await version(tab), v, 'Enter in the grid does not save the cancelled move');
  await tab.close();
});

test('while the grid is sorted a row drag and Alt+arrows move no row, and no drop marker shows', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.gantt.setColumnState({ ...window.gantt.getColumnState(), sort: [{ col: 'duration', dir: 'desc' }] }));
  await frames(tab);
  const v = await version(tab);
  const row = (name) => tab.locator('.fs-grid-body [role=row]:not([hidden])').filter({ has: tab.locator('.fs-grid-toggle + span', { hasText: new RegExp(`^${name.replaceAll('.', '\\.')}$`) }) });
  const text = await row('Order glazing panels').locator('.fs-grid-toggle + span').boundingBox();
  const dst = await row('Book vehicle rentals').boundingBox();
  const from = { x: text.x + text.width / 2, y: text.y + text.height / 2 };
  await drag(tab, from, { x: from.x, y: dst.y + dst.height * 0.25 }, { hold: true });
  assert.equal(await tab.locator('.fs-gantt-drop:not([hidden])').count(), 0, 'no drop marker');
  await tab.mouse.up();
  assert.equal(await version(tab), v, 'the drag moved nothing');
  await row('Order glazing panels').locator('.fs-grid-toggle + span').click();
  for (const key of ['Alt+ArrowUp', 'Alt+ArrowDown', 'Alt+ArrowLeft']) await tab.keyboard.press(key);
  assert.equal(await version(tab), v, 'Alt+arrows moved nothing');
  assert.doesNotMatch(await live(tab), /^Moved /);
  await tab.evaluate(() => window.gantt.setColumnState({ ...window.gantt.getColumnState(), sort: [] }));
  await row('Order glazing panels').locator('.fs-grid-toggle + span').click();
  await tab.keyboard.press('Alt+ArrowDown');
  assert.equal(await live(tab), 'Moved Order glazing panels after Site safety walk', 'unsorted, the same key moves the row');
  await tab.close();
});

test('the load panel scrolls by keyboard: End shows the last resource, Home the first, and the names follow', { skip }, async () => {
  const tab = await open('?resources=50&preview=sync');
  const view = () =>
    tab.evaluate(() => {
      const pane = document.querySelector('.fs-gantt-load');
      const box = pane.getBoundingClientRect();
      // The panel reuses row elements and appends new ones, so after a long jump DOM order is not row order.
      const shown = (sel, text) =>
        [...document.querySelectorAll(sel)]
          .map((e) => [e, e.getBoundingClientRect()])
          .filter(([, b]) => b.bottom > box.top + 1 && b.top < box.bottom - 1)
          .sort(([, a], [, b]) => a.top - b.top)
          .map(([e]) => text(e));
      return { top: pane.scrollTop, names: document.querySelector('.fs-gantt-names').scrollTop, shown: shown('.fs-gantt-name', (e) => e.textContent), buckets: [...new Set(shown('.fs-gantt-bucket', (e) => e.dataset.resource))] };
    });
  await tab.focus('.fs-gantt-load');
  const first = await view();
  assert.equal(first.top, 0);
  assert.equal(first.shown[0], 'Hana Seo');
  // Keyboard scrolling is animated; each step waits for it to stop. A key pressed while a scroll still runs can be
  // dropped: under 25x CPU throttling End during the ArrowDown scroll left the panel at 40 px.
  const settle = async (done) => {
    await tab.waitForFunction(done);
    await tab.evaluate(() => delete window.lastTop);
    // Two reads 100 ms apart, not two frames: one frame a loaded machine skips would read as stopped.
    await tab.waitForFunction(() => {
      const top = document.querySelector('.fs-gantt-load').scrollTop;
      const still = window.lastTop === top;
      window.lastTop = top;
      return still;
    }, undefined, { polling: 100 });
    await frames(tab);
    return view();
  };
  // PageDown, not ArrowDown: Playwright's WebKit on macOS scrolls no element by arrow keys.
  await tab.keyboard.press('PageDown');
  assert.ok((await settle(() => document.querySelector('.fs-gantt-load').scrollTop > 0)).top > 0, 'PageDown scrolls');
  await tab.keyboard.press('End');
  const end = await settle(() => {
    const p = document.querySelector('.fs-gantt-load');
    return p.scrollTop >= p.scrollHeight - p.clientHeight - 1;
  });
  assert.equal(end.names, end.top, 'the names follow');
  assert.equal(end.shown.at(-1), 'Ola Berg 5');
  assert.ok(end.buckets.length > 0 && end.buckets.every((r) => Number(r.slice(1)) >= 40), `buckets drawn for the rows in view only: ${end.buckets}`);
  await tab.keyboard.press('Home');
  const home = await settle(() => document.querySelector('.fs-gantt-load').scrollTop === 0);
  assert.deepEqual([home.top, home.names, home.shown[0]], [0, 0, 'Hana Seo']);
  await tab.close();
});

const SLACK_COLOR = 'rgb(100, 116, 139)';
/**
 * Elements of the timeline body painted in the slack color, as [data-id, height]: a fill, or a top border (a slack mark
 * draws its line as a border so `--fs-time-slack-style` can dash it).
 */
const slackPainted = (tab) =>
  tab.$$eval(
    '.fs-gantt-body *',
    (els, color) =>
      els
        .filter((e) => {
          const s = getComputedStyle(e);
          return s.backgroundColor === color || (s.borderTopStyle !== 'none' && parseFloat(s.borderTopWidth) > 0 && s.borderTopColor === color);
        })
        .map((e) => [e.dataset.id ?? null, e.getBoundingClientRect().height]),
    SLACK_COLOR,
  );

test('only slack marks paint the slack color: none with slack off, one per mark with it on', { skip }, async () => {
  let tab = await open();
  assert.deepEqual(await slackPainted(tab), [], 'slack off');
  await tab.close();
  tab = await open('?slack');
  const painted = await slackPainted(tab);
  assert.ok(painted.length > 0);
  assert.deepEqual(painted.filter(([id, h]) => id === null || h !== 2), [], 'every painted element is a 2 px mark of a task');
  await tab.close();
});

test('with slack on, a store edit drops the slack marks while the schedule recomputes, then draws them again', { skip }, async () => {
  const tab = await open('?slack');
  await tab.evaluate(() => window.gantt.focusBar('t4'));
  await frames(tab);
  const count = () => tab.locator('.fs-gantt-slack[data-id]').count();
  assert.ok((await count()) > 0, 'slack marks on screen');
  const during = await tab.evaluate(
    () =>
      new Promise((resolve) => {
        window.store.transact((d) => d.update('t4', { start: window.store.get('t4').start + 1440, end: window.store.get('t4').end + 1440 }));
        requestAnimationFrame(() => resolve({ busy: !!document.querySelector('.fs-gantt-right[aria-busy]'), slack: document.querySelectorAll('.fs-gantt-slack[data-id]').length }));
      }),
  );
  assert.deepEqual(during, { busy: true, slack: 0 });
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  await frames(tab);
  assert.ok((await count()) > 0, 'slack marks back after the recompute');
  await tab.close();
});
