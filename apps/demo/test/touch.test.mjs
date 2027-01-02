// Touch input: the same drag on Scheduler, Gantt, Timeline view, and Kanban, once with the
// mouse and once as a touch through Chrome touch emulation (CDP Emulation.setTouchEmulationEnabled and
// Input.dispatchTouchEvent), must save the same diff: the same transactions with the same before and after records.
// Kanban cards, Scheduler events and creates, and Timeline view items start a touch drag only after a long press, so
// their touch case holds the press until the drag starts, and a touch swipe that starts on one of them scrolls. The
// Kanban and Gantt drags mirrored on the right-to-left pages save the LTR diff. Builds the demo first. Needs Chrome
// (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { LONG_PRESS_MS } from '@flowact/dom/internal';
import { ANCHOR } from '../src/scheduler-scenario.ts';

const skip = browserSkip();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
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

const ready = () => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0;
/** A held touch on the Scheduler draws the ghost of what the drag will move; records how long after the press it showed. */
const ghostShown = () => document.querySelector('.fs-sched-ghost') && (window.liftMs ??= performance.now() - window.pressedAt);
/** A held touch on a Timeline view item or undated chip marks it, as a dragged one is; records the same. */
const boxHeld = () => document.querySelector('.fs-tl-item[data-drag], .fs-tl-ud[data-drag]') && (window.liftMs ??= performance.now() - window.pressedAt);
/** A held touch on a Gantt bar outlines it as an edit does; records the same. */
const barHeld = () => document.querySelector('.fs-gantt-bar[data-editing]') && (window.liftMs ??= performance.now() - window.pressedAt);

/**
 * Per component: the page, when it is ready, records added before the drag, and the drag's press and drop points. A
 * `held` case's touch stays still until `held` holds in the page.
 */
const cases = {
  Scheduler: {
    page: 'scheduler.html?events=0',
    ready: () => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0,
    seed: [{ id: 'a', title: 'Planning', start: ANCHOR + 9 * HOUR, end: ANCHOR + 10 * HOUR }],
    held: ghostShown,
    points: (seed) => {
      const r = document.querySelector(`[data-key="a@${seed[0].start}"]`).getBoundingClientRect();
      const col = document.querySelectorAll('.fs-sched-col')[2].getBoundingClientRect();
      const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return [from, { x: col.left + col.width / 2, y: from.y + 2.25 * 48 }];
    },
  },
  'Scheduler resize': {
    page: 'scheduler.html?events=0',
    ready: () => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0,
    seed: [{ id: 'a', title: 'Planning', start: ANCHOR + 9 * HOUR, end: ANCHOR + 10 * HOUR }],
    held: ghostShown,
    points: (seed) => {
      const r = document.querySelector(`[data-key="a@${seed[0].start}"] .fs-sched-rs[data-edge=end]`).getBoundingClientRect();
      const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return [from, { x: from.x, y: from.y + 1.5 * 48 }];
    },
  },
  'Scheduler month': {
    page: 'scheduler.html?events=0&view=month',
    ready: () => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0,
    seed: [{ id: 'a', title: 'Planning', start: ANCHOR + 9 * HOUR, end: ANCHOR + 10 * HOUR }],
    held: ghostShown,
    points: (seed) => {
      const r = document.querySelector(`[data-key="a@${seed[0].start}"]`).getBoundingClientRect();
      const day = document.querySelector('.fs-sched-cell').getBoundingClientRect().width;
      const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return [from, { x: from.x + 2 * day, y: from.y }];
    },
  },
  /** The month bar's end handle, measured on the layout of the dragging pointer, dragged one day right. */
  'Scheduler month resize': {
    page: 'scheduler.html?events=0&view=month',
    ready: () => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0,
    seed: [{ id: 'a', title: 'Planning', start: ANCHOR + 9 * HOUR, end: ANCHOR + 10 * HOUR }],
    held: ghostShown,
    points: (seed) => {
      const r = document.querySelector(`[data-key="a@${seed[0].start}"] .fs-sched-rs[data-edge=end]`).getBoundingClientRect();
      const day = document.querySelector('.fs-sched-cell').getBoundingClientRect().width;
      const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return [from, { x: from.x + day, y: from.y }];
    },
  },
  /** A 15 minute week event, drawn at the 22px minimum height, pressed at its middle between the two handles. */
  'Scheduler short event': {
    page: 'scheduler.html?events=0',
    ready: () => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0,
    seed: [{ id: 'a', title: 'Standup', start: ANCHOR + 9 * HOUR, end: ANCHOR + 9.25 * HOUR }],
    held: ghostShown,
    points: (seed) => {
      const r = document.querySelector(`[data-key="a@${seed[0].start}"]`).getBoundingClientRect();
      const col = document.querySelectorAll('.fs-sched-col')[2].getBoundingClientRect();
      const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return [from, { x: col.left + col.width / 2, y: from.y + 2.25 * 48 }];
    },
  },
  Gantt: {
    page: 'gantt.html',
    ready: () => window.gantt && performance.getEntriesByName('fs:first-render').length > 0 && !document.querySelector('.fs-gantt-right[aria-busy]'),
    seed: [],
    held: barHeld,
    points: () => {
      const r = document.querySelector('.fs-gantt-bar[data-id="t4"]').getBoundingClientRect();
      const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return [from, { x: from.x + 2 * 40, y: from.y }];
    },
  },
  'Timeline view': {
    page: 'timeline-view.html?tasks=0&people=2',
    ready: () => document.querySelector('.fs-tl-lane'),
    seed: [{ id: 'a', title: 'Task a', start: '2026-03-05', end: '2026-03-06', who: [{ resource: 'p0' }] }],
    held: boxHeld,
    points: () => {
      const r = document.querySelector('.fs-tl-item[data-key="a"]').getBoundingClientRect();
      const day = document.querySelector('.fs-tl-tick').getBoundingClientRect().width;
      const lane = [...document.querySelectorAll('.fs-tl-row')].find((e) => e.querySelector('[role=rowheader]')?.textContent === 'Ola Berg').getBoundingClientRect();
      const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return [from, { x: from.x + 2.3 * day, y: lane.top + lane.height / 2 }];
    },
  },
  Kanban: {
    page: 'kanban.html',
    ready: () => window.kanban && document.querySelector('.fs-kb-card'),
    seed: [],
    held: () => window.liftMs !== undefined,
    points: () => {
      const a = document.querySelector('.fs-kb-card[data-id="1"]').getBoundingClientRect();
      const b = document.querySelector('.fs-kb-card[data-id="4502"]').getBoundingClientRect();
      return [{ x: a.left + 30, y: a.top + 20 }, { x: b.left + 40, y: b.top + 6 }];
    },
  },
  'Scheduler create': {
    page: 'scheduler.html?events=0',
    ready,
    seed: [],
    held: ghostShown,
    points: () => {
      const col = document.querySelectorAll('.fs-sched-col')[2].getBoundingClientRect();
      const x = col.left + col.width / 2;
      return [{ x, y: col.top + 9.4 * 48 }, { x, y: col.top + 11.6 * 48 }];
    },
  },
  'Scheduler create month': {
    page: 'scheduler.html?events=0&view=month',
    ready,
    seed: [],
    held: ghostShown,
    points: () => {
      const cells = document.querySelectorAll('.fs-sched-cell');
      const at = (i) => {
        const r = cells[i].getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      };
      return [at(9), at(11)];
    },
  },
  'Scheduler create resource timeline': {
    page: 'scheduler.html?events=0&view=resource-day&resources=3',
    ready,
    seed: [],
    held: ghostShown,
    points: () => {
      const r = document.querySelector('.fs-sched-lane[data-row="2"]').getBoundingClientRect();
      const y = r.top + r.height / 2;
      return [{ x: r.left + r.width * 0.3, y }, { x: r.left + r.width * 0.45, y }];
    },
  },
  'Scheduler create week agenda': {
    page: 'scheduler.html?events=0&view=week-agenda',
    ready,
    seed: [],
    held: ghostShown,
    points: () => {
      const cells = document.querySelectorAll('.fs-sched-cell');
      const at = (i) => {
        const r = cells[i].getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      };
      return [at(1), at(3)];
    },
    // A week agenda create opens the editor on the new event, and only its Save writes.
    result: () => {
      [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent === 'Save').click();
      return window.saved;
    },
  },
};
cases['Scheduler create day timeline'] = {
  ...cases['Scheduler create resource timeline'],
  page: 'scheduler.html?events=0&view=day-timeline',
  points: () => {
    const r = document.querySelector('.fs-sched-lane[data-row="2"]').getBoundingClientRect();
    const y = r.top + r.height / 2;
    return [{ x: r.left + r.width * 0.3, y }, { x: r.left + r.width * 0.45, y }];
  },
};
/** The Kanban drag mirrored on the right-to-left page: pressed and dropped as far in from each card's right edge. */
cases['Kanban RTL'] = {
  ...cases.Kanban,
  page: 'kanban-rtl.html',
  points: () => {
    const a = document.querySelector('.fs-kb-card[data-id="1"]').getBoundingClientRect();
    const b = document.querySelector('.fs-kb-card[data-id="4502"]').getBoundingClientRect();
    return [{ x: a.right - 30, y: a.top + 20 }, { x: b.right - 40, y: b.top + 6 }];
  },
};

/** The Gantt drag mirrored on the right-to-left page: the same 2 days (80 px) from the bar middle, leftward. */
cases['Gantt RTL'] = {
  ...cases.Gantt,
  page: 'gantt-rtl.html',
  points: () => {
    const r = document.querySelector('.fs-gantt-bar[data-id="t4"]').getBoundingClientRect();
    const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return [from, { x: from.x - 2 * 40, y: from.y }];
  },
};

/** The end of the same bar dragged 2 days (80 px) right: a resize, at a point a finger and a mouse both read as the end zone. */
cases['Gantt resize'] = {
  ...cases.Gantt,
  points: () => {
    const r = document.querySelector('.fs-gantt-bar[data-id="t4"]').getBoundingClientRect();
    const from = { x: r.right - 3, y: r.top + r.height / 2 };
    return [from, { x: from.x + 2 * 40, y: from.y }];
  },
};

/** The Timeline view drag mirrored on the right-to-left page: the same 2.3 days from the item middle, leftward, onto Ola Berg. */
cases['Timeline view RTL'] = {
  ...cases['Timeline view'],
  page: 'timeline-view.html?tasks=0&people=2&dir=rtl',
  points: () => {
    const r = document.querySelector('.fs-tl-item[data-key="a"]').getBoundingClientRect();
    const day = document.querySelector('.fs-tl-tick').getBoundingClientRect().width;
    const lane = [...document.querySelectorAll('.fs-tl-row')].find((e) => e.querySelector('[role=rowheader]')?.textContent === 'Ola Berg').getBoundingClientRect();
    const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return [from, { x: from.x - 2.3 * day, y: lane.top + lane.height / 2 }];
  },
};

const STEPS = 10;

/**
 * Polls `fn` in the page. Not `waitForFunction`: after Playwright's own page script runs (`waitForFunction`,
 * `evaluateHandle`), Chrome sends a touch's first touchmove as cancelable, as if a non-passive listener were under it, so
 * a test could not see what the page's own listeners do to a touch.
 */
async function until(tab, fn, ms = Infinity) {
  for (const end = Date.now() + ms; !(await tab.evaluate(fn)); ) {
    if (Date.now() > end) throw new Error(`waited ${ms}ms for ${fn}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

/** The page's non-passive touchmove listeners, on any node or on window. */
async function touchmoveBlockers(cdp) {
  const found = [];
  for (const expression of ['document', 'window']) {
    const { result } = await cdp.send('Runtime.evaluate', { expression });
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId, depth: -1, pierce: true });
    found.push(...listeners.filter((l) => l.type === 'touchmove' && !l.passive).map((l) => `${expression} node ${l.backendNodeId ?? '-'}`));
  }
  return found;
}

/** Turns on Chrome touch emulation, which also makes the page's `(pointer: coarse)` match, and returns the CDP session. */
async function coarse(tab, maxTouchPoints = 1) {
  const cdp = await tab.context().newCDPSession(tab);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints });
  return cdp;
}

/**
 * Opens the case's page, seeds it, records every later transaction, drags with `input`, and returns the saved diff, or
 * `c.result` run in the page. A `held` case keeps a touch still until its long press shows.
 * A `tap` case taps the press point once before the touch. A `wobble` case releases that many px below the press.
 * `c.touching` runs with the CDP session after the touch moves, before it lifts. A `first` case first long-presses a
 * finger at that point and cancels it with Escape; it stays down while the touch presses and lifts once `held` holds,
 * or after `liftAt` moves. A `firstDrag` case drags that finger 60px down before the Escape, so the finger holds pointer
 * capture through its cancel. A `tapAt` case taps a finger at `c.tapAt.point` after `c.tapAt.move` moves.
 */
async function savedDiff(c, input) {
  const tab = await browser.newPage({ viewport: c.viewport ?? { width: 1280, height: 720 } });
  try {
    await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/${c.page}`);
    await until(tab, c.ready);
    await tab.evaluate((rs) => {
      if (rs.length) window.store.transact((d) => rs.forEach((r) => d.add(r)));
      window.saved = [];
      addEventListener('pointerdown', () => (window.pressedAt = performance.now()), { capture: true });
      addEventListener('touchmove', (e) => (window.firstMoveCancelable ??= e.cancelable), { capture: true, passive: true });
      // The board's page lists its events as they come.
      const heard = window.kanban && window.events;
      if (heard) heard.push = (e) => (e[0] === 'dragStart' && (window.liftMs = performance.now() - window.pressedAt), Array.prototype.push.call(heard, e));
      window.store.subscribe((tx) => window.saved.push(tx.changes.map(({ id, before, after }) => ({ id, before, after }))));
    }, c.seed);
    // Touch emulation makes the page's pointer coarse, so a touch press point is measured on the coarse layout.
    const cdp = input === 'touch' && (await coarse(tab, 1 + !!c.first + !!c.tapAt));
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const [from, drop] = await tab.evaluate(c.points, c.seed);
    const to = c.wobble === undefined ? drop : { x: from.x, y: from.y + c.wobble };
    const path = Array.from({ length: STEPS }, (_, k) => ({ x: from.x + ((to.x - from.x) * (k + 1)) / STEPS, y: from.y + ((to.y - from.y) * (k + 1)) / STEPS }));
    if (input === 'touch') {
      if (c.tap) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      let first = [];
      if (c.first) {
        first = [{ ...(await tab.evaluate(c.first)), id: 1 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: first });
        await until(tab, ghostShown);
        if (c.firstDrag) {
          await tab.evaluate(() => (window.heldGhost = document.querySelector('.fs-sched-ghost').getBoundingClientRect().height));
          first = [{ ...first[0], y: first[0].y + 60 }];
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: first });
          await until(tab, () => document.querySelector('.fs-sched-ghost').getBoundingClientRect().height > window.heldGhost);
        }
        await tab.keyboard.press('Escape');
        await until(tab, () => !document.querySelector('.fs-sched-ghost'));
        await tab.evaluate(() => delete window.liftMs);
      }
      const finger = c.first || c.tapAt ? { id: 2 } : {};
      const tap = c.tapAt && { ...(await tab.evaluate(c.tapAt.point)), id: 3 };
      // Without a hold, the first move follows the press unawaited (CDP keeps the order), so a loaded machine cannot turn a swipe into a long press.
      const start = cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...first, { ...from, ...finger }] });
      if (c.held) await start.then(() => until(tab, c.held));
      for (const [k, p] of path.entries()) {
        // A CDP touchEnd that names points lifts only those.
        if (first.length && k === (c.liftAt ?? 0)) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: first });
          first = [];
        }
        if (k === c.tapAt?.move) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...first, { ...path[k - 1], ...finger }, tap] });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [tap] });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [...first, { ...p, ...finger }] });
      }
      await start;
      await c.touching?.(cdp);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else if (input === 'pen') {
      const cdp = await tab.context().newCDPSession(tab);
      const pen = (type, p, extra) => cdp.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, pointerType: 'pen', button: 'left', buttons: 1, ...extra });
      await pen('mousePressed', from, { clickCount: 1 });
      for (const p of path) await pen('mouseMoved', p);
      await pen('mouseReleased', to, { buttons: 0, clickCount: 1 });
    } else {
      await tab.mouse.move(from.x, from.y);
      await tab.mouse.down();
      for (const p of path) await tab.mouse.move(p.x, p.y);
      await tab.mouse.up();
    }
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.deepEqual(errors, [], `${input} page errors`);
    return await tab.evaluate(c.result ?? (() => window.saved));
  } finally {
    await tab.close();
  }
}

for (const [name, c] of Object.entries(cases)) {
  test(`${name}: a touch drag saves the same diff as a pointer drag`, { skip: skip || c.skip }, async (t) => {
    const pointer = await savedDiff(c, 'pointer');
    assert.equal(pointer.length, 1, `the pointer drag saves one transaction: ${JSON.stringify(pointer)}`);
    if (!cdpGate(t)) return;
    assert.deepEqual(await savedDiff(c, 'touch'), pointer);
  });
}

test('Scheduler short event: a touch at its middle moves it', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const [[{ before, after }]] = await savedDiff(cases['Scheduler short event'], 'touch');
  assert.ok(after.start !== before.start && after.end - after.start === before.end - before.start, `moved, not resized: ${JSON.stringify({ before, after })}`);
});

/** Week events of 15 minutes (drawn at the 22px minimum), 1 hour, and 3 hours, and a two-day all-day bar. */
const sized = [
  { id: 'q', title: 'Standup', start: ANCHOR + 9 * HOUR, end: ANCHOR + 9.25 * HOUR },
  { id: 'h', title: 'Planning', start: ANCHOR + DAY + 9 * HOUR, end: ANCHOR + DAY + 10 * HOUR },
  { id: 't', title: 'Workshop', start: ANCHOR + 2 * DAY + 9 * HOUR, end: ANCHOR + 2 * DAY + 12 * HOUR },
  { id: 'd', title: 'Offsite', start: ANCHOR + 3 * DAY, end: ANCHOR + 5 * DAY, allDay: true },
];

/** Each `sized` event's resize handle lengths (height in the time grid, width on the all-day bar) and the page's axe serious and critical violations. */
async function handles(touch, css = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  try {
    await tab.goto(`${base}/scheduler.html?events=0`);
    await tab.waitForFunction(ready);
    if (touch) await coarse(tab);
    if (css) await tab.addStyleTag({ content: css });
    await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), sized);
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const sizes = await tab.evaluate(
      (rs) => ({
        coarse: matchMedia('(pointer: coarse)').matches,
        ...Object.fromEntries(rs.map((r) => [r.title, [...document.querySelectorAll(`[data-key="${r.id}@${r.start}"] .fs-sched-rs`)].map((h) => getComputedStyle(h)[r.allDay ? 'width' : 'height'])])),
      }),
      sized,
    );
    await tab.addScriptTag({ content: axeSource });
    const axe = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
    return { sizes, axe: axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`) };
  } finally {
    await tab.close();
  }
}

test('Scheduler: resize handles grow to a quarter of the event, up to 24px, under a coarse pointer only', { skip }, async (t) => {
  const both = (px) => [px, px];
  assert.deepEqual(await handles(false), { sizes: { coarse: false, Standup: both('6px'), Planning: both('6px'), Workshop: both('6px'), Offsite: both('6px') }, axe: [] });
  if (!cdpGate(t)) return;
  assert.deepEqual(await handles(true), { sizes: { coarse: true, Standup: both('6px'), Planning: both('12px'), Workshop: both('24px'), Offsite: both('24px') }, axe: [] });
  const custom = await handles(true, '.fs-sched{--fs-sched-rs-coarse:16px}');
  assert.deepEqual(custom.sizes, { coarse: true, Standup: both('6px'), Planning: both('12px'), Workshop: both('16px'), Offsite: both('16px') });
});

test('Scheduler day timeline: bar resize handles grow to a quarter of the bar, up to 24px, under a coarse pointer only', { skip }, async (t) => {
  // Bars of 15 minutes, 1 hour, and 3 hours on the anchor day; an hour is 46px wide at this viewport.
  const bars = [0.25, 1, 3].map((h, i) => ({ id: `b${i}`, title: `Bar ${i}`, start: ANCHOR + (8 + 4 * i) * HOUR, end: ANCHOR + (8 + 4 * i + h) * HOUR }));
  const widths = async (touch) => {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    try {
      await tab.goto(`${base}/scheduler.html?events=0&view=day-timeline`);
      await until(tab, ready);
      if (touch) await coarse(tab);
      await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), bars);
      await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      return await tab.evaluate(
        (rs) => ({
          coarse: matchMedia('(pointer: coarse)').matches,
          ...Object.fromEntries(rs.map((r) => [r.title, [...document.querySelectorAll(`[data-key="${r.id}@${r.start}"][data-surface=timeline] .fs-sched-rs`)].map((h) => getComputedStyle(h).width)])),
        }),
        bars,
      );
    } finally {
      await tab.close();
    }
  };
  const both = (px) => [px, px];
  assert.deepEqual(await widths(false), { coarse: false, 'Bar 0': both('3px'), 'Bar 1': both('6px'), 'Bar 2': both('6px') });
  if (!cdpGate(t)) return;
  // A quarter of the 1 hour bar's 46px padding box is 11.5px (its start bar an inset shadow, not a 3px border).
  assert.deepEqual(await widths(true), { coarse: true, 'Bar 0': both('3px'), 'Bar 1': both('11.5px'), 'Bar 2': both('24px') });
});

test('Kanban: the touch drag starts after the long press, and a pen drag starts at once', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const lift = await savedDiff({ ...cases.Kanban, result: () => window.liftMs }, 'touch');
  assert.ok(lift >= LONG_PRESS_MS, `the touch drag starts ${lift}ms after the press, not before ${LONG_PRESS_MS}ms`);
  const pen = await savedDiff({ ...cases.Kanban, result: () => ({ saved: window.saved, lift: window.liftMs }) }, 'pen');
  assert.ok(pen.lift < LONG_PRESS_MS, `the pen drag starts ${pen.lift}ms after the press`);
  assert.deepEqual(pen.saved, await savedDiff(cases.Kanban, 'pointer'));
});

test('Scheduler: a touch create starts after the long press', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const lift = await savedDiff({ ...cases['Scheduler create'], result: () => window.liftMs }, 'touch');
  assert.ok(lift >= LONG_PRESS_MS, `the slot shows ${lift}ms after the press, not before ${LONG_PRESS_MS}ms`);
});

for (const name of ['Scheduler', 'Timeline view', 'Gantt', 'Gantt resize']) {
  test(`${name}: the touch drag of an item starts after the long press, and a pen drag starts at once`, { skip }, async (t) => {
    if (!cdpGate(t)) return;
    const lift = await savedDiff({ ...cases[name], result: () => window.liftMs }, 'touch');
    assert.ok(lift >= LONG_PRESS_MS, `the touch drag starts ${lift}ms after the press, not before ${LONG_PRESS_MS}ms`);
    // The pen case never holds still, so saving the same diff shows it did not wait for a long press.
    assert.deepEqual(await savedDiff({ ...cases[name], held: undefined }, 'pen'), await savedDiff({ ...cases[name], held: undefined }, 'pointer'));
  });
}

/** Empty grid two days right of the Scheduler drag's drop, at 9:24. */
const otherFinger = () => {
  const col = document.querySelectorAll('.fs-sched-col')[4].getBoundingClientRect();
  return { x: col.left + col.width / 2, y: col.top + 9.4 * 48 };
};

test("Scheduler create: a second finger's long-press drag keeps its hold when the first finger lifts after its cancel", { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const c = cases['Scheduler create'];
  const alone = await savedDiff(c, 'touch');
  assert.equal(alone.length, 1, `one finger's long-press drag creates: ${JSON.stringify(alone)}`);
  assert.deepEqual(await savedDiff({ ...c, first: otherFinger }, 'touch'), alone);
});

// No `liftAt` here, as in the create case above: a touch sequence whose first move comes with two fingers down and
// nothing prevented before it is a pan to Chrome, which sends the page `pointercancel` for both (see known limits).
test("Scheduler: a second finger's event drag keeps its own position when the first finger lifts after its cancel", { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const alone = await savedDiff(cases.Scheduler, 'touch');
  assert.equal(alone.length, 1, `one finger's event drag moves the event: ${JSON.stringify(alone)}`);
  assert.deepEqual(await savedDiff({ ...cases.Scheduler, first: otherFinger }, 'touch'), alone);
});

test("Scheduler: a second finger's event drag keeps its own position when the first finger lifts during it after its drag's cancel", { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const alone = await savedDiff(cases.Scheduler, 'touch');
  assert.equal(alone.length, 1, `one finger's event drag moves the event: ${JSON.stringify(alone)}`);
  assert.deepEqual(await savedDiff({ ...cases.Scheduler, first: otherFinger, firstDrag: true, liftAt: STEPS / 2 }, 'touch'), alone);
});

test("Scheduler create: a second finger's long-press drag keeps its hold when the first finger lifts during it after its drag's cancel", { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const c = cases['Scheduler create'];
  const alone = await savedDiff(c, 'touch');
  assert.equal(alone.length, 1, `one finger's long-press drag creates: ${JSON.stringify(alone)}`);
  assert.deepEqual(await savedDiff({ ...c, first: otherFinger, firstDrag: true, liftAt: STEPS / 2 }, 'touch'), alone);
});

test('Scheduler: an event drag keeps its own position when another finger taps during it', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const alone = await savedDiff(cases.Scheduler, 'touch');
  assert.deepEqual(await savedDiff({ ...cases.Scheduler, tapAt: { move: STEPS / 2, point: otherFinger } }, 'touch'), alone);
});

/** Opens a Scheduler page with `seed` added, every pointerdown time in `window.downs`, and touch emulation for `fingers`. */
async function schedulerTouch(page, seed, fingers) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await until(tab, ready);
  await tab.evaluate((rs) => {
    window.store.transact((d) => rs.forEach((r) => d.add(r)));
    window.saved = [];
    window.downs = [];
    addEventListener('pointerdown', () => window.downs.push(performance.now()), { capture: true });
    window.store.subscribe((tx) => window.saved.push(tx.changes.map(({ id, before, after }) => ({ id, before, after }))));
  }, seed);
  const cdp = await coarse(tab, fingers);
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  tab.errors = errors;
  return { tab, cdp };
}

test('Scheduler: Enter in the +K popover during a touch hold leaves no hold timer', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const day = Array.from({ length: 5 }, (_, i) => ({ id: `m${i}`, title: `Item ${i}`, start: ANCHOR + DAY + (8 + i) * HOUR, end: ANCHOR + DAY + (8.5 + i) * HOUR }));
  const { tab, cdp } = await schedulerTouch('scheduler.html?events=0&view=month', day, 2);
  try {
    await tab.focus('.fs-sched-more');
    await tab.keyboard.press('Enter');
    await tab.focus('.fs-sched-pop button');
    // The first ghost after `window.ghostAt` is deleted: the slot a long press draws.
    await tab.evaluate(() => new MutationObserver(() => document.querySelector('.fs-sched-ghost') && (window.ghostAt ??= performance.now())).observe(document.body, { childList: true, subtree: true }));
    const [first, second] = await tab.evaluate(() =>
      [9, 11].map((i) => {
        const r = document.querySelectorAll('.fs-sched-cell')[i].getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }),
    );
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...first, id: 1 }] });
    await tab.keyboard.press('Enter');
    assert.equal(await tab.evaluate(() => document.querySelector('.fs-sched-pop').matches(':popover-open')), false, 'Enter closes the list');
    await tab.keyboard.press('Escape');
    await tab.evaluate(() => delete window.ghostAt);
    // A gap, so a timer left from the first finger would show the second finger's slot clearly early.
    await new Promise((r) => setTimeout(r, 150));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...first, id: 1 }, { ...second, id: 2 }] });
    const [down1, down2] = await tab.evaluate(() => window.downs);
    assert.ok(down2 - down1 < LONG_PRESS_MS, `precondition: the second finger pressed ${(down2 - down1).toFixed(0)}ms after the first, inside its hold`);
    for (const end = Date.now() + 5000; Date.now() < end && !(await tab.evaluate(() => window.ghostAt)); ) await new Promise((r) => setTimeout(r, 10));
    const lift = await tab.evaluate(() => window.ghostAt - window.downs[1]);
    assert.ok(lift >= LONG_PRESS_MS, `the second finger's slot shows ${lift.toFixed(0)}ms after its press, not before ${LONG_PRESS_MS}ms`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.deepEqual(await tab.evaluate(() => window.saved), [], 'a long press released in place saves nothing');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('Scheduler: a pointercancel of another pointer does not end a keyboard move', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const seed = cases.Scheduler.seed;
  const { tab, cdp } = await schedulerTouch('scheduler.html?events=0', seed, 1);
  try {
    await tab.focus(`[data-key="a@${seed[0].start}"]`);
    await tab.keyboard.press('Enter');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await tab.evaluate(otherFinger)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    assert.equal(await tab.evaluate(() => window.downs.length), 1, 'precondition: the touch pressed');
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    const saved = await tab.evaluate(() => window.saved);
    assert.equal(saved.length, 1, `the keyboard move saves once: ${JSON.stringify(saved)}`);
    assert.equal(saved[0][0].after.start - seed[0].start, 15 * 60_000, 'one snap step later');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

/**
 * Scheduler empty grid held, then released 8px below the press, a finger's wobble inside LONG_PRESS_TOLERANCE_PX. The
 * week press is at 9:24, so a drag to that release would round to 9:30 and create 9:15 to 9:30.
 */
const stillCreate = (c) => ({
  ...c,
  wobble: 8,
  result: () => ({ saved: window.saved, editor: document.querySelector('dialog[open]') !== null, ghosts: document.querySelectorAll('.fs-sched-ghost').length }),
});

for (const name of ['Scheduler create', 'Scheduler create month', 'Scheduler create resource timeline']) {
  test(`${name}: a long press released within the tolerance creates nothing and leaves no preview`, { skip }, async (t) => {
    if (!cdpGate(t)) return;
    assert.deepEqual(await savedDiff(stillCreate(cases[name]), 'touch'), { saved: [], editor: false, ghosts: 0 });
  });
}

test('Scheduler create week agenda: a tap, then a long press released within the tolerance, opens no editor and saves nothing', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  assert.deepEqual(await savedDiff({ ...stillCreate(cases['Scheduler create week agenda']), tap: true }, 'touch'), { saved: [], editor: false, ghosts: 0 });
});

test('Kanban RTL: the mirrored pointer drag saves the LTR diff, so the mirrored touch long-press drag does too', { skip }, async () => {
  assert.deepEqual(await savedDiff(cases['Kanban RTL'], 'pointer'), await savedDiff(cases.Kanban, 'pointer'));
});

test('Gantt RTL: the mirrored pointer drag saves the LTR diff, so the mirrored touch drag does too', { skip }, async () => {
  assert.deepEqual(await savedDiff(cases['Gantt RTL'], 'pointer'), await savedDiff(cases.Gantt, 'pointer'));
});

test('Timeline view RTL: the mirrored pointer drag saves the LTR diff, so the mirrored touch drag does too', { skip }, async () => {
  assert.deepEqual(await savedDiff(cases['Timeline view RTL'], 'pointer'), await savedDiff(cases['Timeline view'], 'pointer'));
});

/** Kanban card 1 pressed low, below its middle, and released where it was pressed. */
const stillPress = {
  ...cases.Kanban,
  points: () => {
    const r = document.querySelector('.fs-kb-card[data-id="1"]').getBoundingClientRect();
    const at = { x: r.left + 30, y: r.bottom - 8 };
    return [at, at];
  },
};
const selectionAndEditor = () => ({ saved: window.saved, selection: window.kanban.getSelection(), editor: document.querySelector('dialog[open]') !== null });

test('Kanban: a long press released where it was pressed saves nothing and selects nothing', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  assert.deepEqual(await savedDiff({ ...stillPress, result: selectionAndEditor }, 'touch'), { saved: [], selection: [], editor: false });
});

test('Kanban: a tap, then a long press released in place, keeps the tap selection and opens no editor', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  assert.deepEqual(await savedDiff({ ...stillPress, tap: true, result: selectionAndEditor }, 'touch'), { saved: [], selection: [1], editor: false });
});

test('Kanban: a touch drop selects nothing, and a later click without a press still selects', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const result = () => {
    const dropped = [...window.kanban.getSelection()];
    document.querySelector('.fs-kb-card[data-id="4502"]').click();
    return { dropped, clicked: [...window.kanban.getSelection()] };
  };
  assert.deepEqual(await savedDiff({ ...cases.Kanban, result }, 'touch'), { dropped: [], clicked: [4502] });
});

/** Touch swipes that start off any draggable item: each marks the element that should scroll and returns the press and lift points. */
const swipes = {
  'Kanban lane header': {
    ...cases.Kanban,
    points: () => {
      window.scroller = document.querySelector('.fs-kb');
      window.top0 = window.scroller.scrollTop;
      const r = document.querySelectorAll('.fs-kb-lanehead')[1].getBoundingClientRect();
      const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return [from, { x: from.x, y: from.y - 150 }];
    },
  },
  'Kanban card in a full cell': {
    ...cases.Kanban,
    points: () => {
      const card = document.querySelector('.fs-kb-card[data-id="1"]');
      window.scroller = card.closest('.fs-kb-cell');
      window.top0 = window.scroller.scrollTop;
      const r = card.getBoundingClientRect();
      const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return [from, { x: from.x, y: from.y - 300 }];
    },
  },
  'Scheduler empty week grid': {
    ...cases.Scheduler,
    seed: [],
    points: () => {
      window.scroller = document.querySelector('.fs-sched-tg');
      window.top0 = window.scroller.scrollTop;
      const tg = window.scroller.getBoundingClientRect();
      const col = document.querySelectorAll('.fs-sched-col')[3].getBoundingClientRect();
      const from = { x: col.left + col.width / 2, y: tg.top + tg.height / 2 };
      return [from, { x: from.x, y: from.y - 150 }];
    },
  },
  'Scheduler empty resource timeline row': {
    ...cases['Scheduler create resource timeline'],
    page: 'scheduler.html?events=0&view=resource-day&resources=40',
    points: () => {
      const lane = document.querySelector('.fs-sched-lane[data-row="4"]');
      let s = lane;
      while (s && !(s.scrollHeight > s.clientHeight && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
      window.scroller = s;
      window.top0 = s.scrollTop;
      const r = lane.getBoundingClientRect();
      const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return [from, { x: from.x, y: from.y - 150 }];
    },
  },
  'Scheduler empty month cell': {
    ...cases['Scheduler month'],
    seed: [],
    viewport: { width: 700, height: 500 },
    points: () => {
      // The page scrolls: the scheduler is taller than the 500 px window, as it was before it filled the window.
      document.getElementById('root').style.height = '720px';
      window.scroller = document.scrollingElement;
      window.top0 = window.scroller.scrollTop;
      const cell = document.querySelectorAll('.fs-sched-cell')[3].getBoundingClientRect();
      const from = { x: cell.left + cell.width / 2, y: innerHeight / 2 };
      return [from, { x: from.x, y: from.y - 150 }];
    },
  },
  'Scheduler empty week agenda day cell': {
    ...cases['Scheduler create week agenda'],
    viewport: { width: 700, height: 500 },
    points: () => {
      // The page scrolls: the scheduler is taller than the 500 px window, as it was before it filled the window.
      document.getElementById('root').style.height = '720px';
      window.scroller = document.scrollingElement;
      window.top0 = window.scroller.scrollTop;
      const cell = document.querySelectorAll('.fs-sched-cell')[3].getBoundingClientRect();
      const from = { x: cell.left + cell.width / 2, y: innerHeight / 2 };
      return [from, { x: from.x, y: from.y - 150 }];
    },
  },
};

/** The same swipe, but starting on a draggable event or item: the long press means these scroll too. */
swipes['Scheduler week event'] = {
  ...cases.Scheduler,
  held: undefined,
  points: () => {
    window.scroller = document.querySelector('.fs-sched-tg');
    window.top0 = window.scroller.scrollTop;
    const r = document.querySelector('.fs-sched-ev').getBoundingClientRect();
    const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return [from, { x: from.x, y: from.y - 150 }];
  },
};
swipes['Timeline view item'] = {
  ...cases['Timeline view'],
  held: undefined,
  page: 'timeline-view.html?tasks=0&people=40',
  seed: [{ id: 'a', title: 'Task a', start: '2026-03-10', end: '2026-03-11', who: [{ resource: 'p8' }] }],
  points: () => {
    window.scroller = document.querySelector('.fs-tl-grid');
    window.top0 = window.scroller.scrollTop;
    const r = document.querySelector('.fs-tl-item[data-key="a"]').getBoundingClientRect();
    const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return [from, { x: from.x, y: from.y - 150 }];
  },
};
/** The widest bar nearest the middle of the Gantt timeline, so the swipe has a pane to scroll above and below it. */
const middleBar = () => {
  const pane = document.querySelector('.fs-gantt-right');
  window.scroller = pane;
  window.top0 = pane.scrollTop;
  const box = pane.getBoundingClientRect();
  const mid = box.top + pane.clientHeight / 2;
  // Whole bars only: the middle of one running past the pane's edge is a point no finger can reach.
  const r = [...document.querySelectorAll('.fs-gantt-bar[data-kind=task]')]
    .map((b) => b.getBoundingClientRect())
    .filter((b) => b.width > 24 && b.left > box.left && b.right < box.right)
    .sort((a, z) => Math.abs(a.top - mid) - Math.abs(z.top - mid))[0];
  const from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  return [from, { x: from.x, y: from.y - 150 }];
};
swipes['Gantt bar'] = { ...cases.Gantt, held: undefined, points: middleBar };
// A read-only Gantt takes no drag at all, so its bars must never hold a touch back either.
swipes['Gantt read-only bar'] = { ...swipes['Gantt bar'], page: 'gantt.html?readonly' };

for (const [name, c] of Object.entries(swipes)) {
  test(`${name}: a vertical touch swipe scrolls and saves nothing`, { skip }, async (t) => {
    if (!cdpGate(t)) return;
    const { saved, top0, top } = await savedDiff({ ...c, held: undefined, result: () => ({ saved: window.saved, top0: window.top0, top: window.scroller.scrollTop }) }, 'touch');
    assert.deepEqual(saved, []);
    assert.ok(top > top0, `scrolls: scrollTop ${top0} to ${top}`);
  });
  // A non-passive touchmove listener under a touch makes Chrome hold the touch's first move, and so the scroll, until the
  // page's main thread has run the listener.
  test(`${name}: a touch swipe has no non-passive touchmove listener under it, so its first move does not wait for the page`, { skip }, async (t) => {
    if (!cdpGate(t)) return;
    let blockers;
    const firstMoveCancelable = await savedDiff({ ...c, held: undefined, touching: async (cdp) => (blockers = await touchmoveBlockers(cdp)), result: () => window.firstMoveCancelable }, 'touch');
    assert.deepEqual({ blockers, firstMoveCancelable }, { blockers: [], firstMoveCancelable: false });
  });
}

/** Opens a Gantt page with every transaction in `window.saved` and, for a touch, the coarse pointer its layout needs. */
async function ganttPage(touch, page = 'gantt.html', fingers = 1) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await until(tab, cases.Gantt.ready);
  await tab.evaluate(() => {
    window.saved = [];
    addEventListener('pointerdown', () => (window.pressedAt = performance.now()), { capture: true });
    window.store.subscribe((tx) => window.saved.push(tx.changes.map(({ id, before, after }) => ({ id, before, after }))));
  });
  const cdp = touch ? await coarse(tab, fingers) : null;
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  tab.errors = errors;
  return { tab, cdp };
}

/** Scrolls the timeline so every named task sits in the middle of the pane, whole and far from its edges. */
async function centre(tab, ...ids) {
  await tab.evaluate((xs) => {
    const r = document.querySelector('.fs-gantt-right');
    const rs = xs.map((i) => window.store.get(i));
    r.scrollLeft = window.gantt.xOf((Math.min(...rs.map((x) => x.start)) + Math.max(...rs.map((x) => x.end))) / 2) - r.clientWidth / 2;
  }, ids);
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** The middle of bar `id`. */
const barAt = (tab, id) =>
  tab.evaluate((x) => {
    const r = document.querySelector(`.fs-gantt-bar[data-id="${x}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, width: r.width };
  }, id);

/** Taps bar `id`, which selects it, so a coarse pointer gets its link handles and progress grip. */
async function tapBar(tab, cdp, id) {
  const at = await barAt(tab, id);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return at;
}

/** Presses `from`, waits out the long press, drags to `to` in STEPS steps, and lifts. */
async function heldDrag(tab, cdp, from, to) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  await until(tab, barHeld, 20_000);
  for (let k = 1; k <= STEPS; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * k) / STEPS, y: from.y + ((to.y - from.y) * k) / STEPS }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** The size of every shown link handle and progress grip, as `width x height`. */
const markSizes = () => {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return `${r.width}x${r.height}`;
  };
  return {
    handles: [...document.querySelectorAll('.fs-gantt-handle:not([hidden])')].map(box),
    grip: [...document.querySelectorAll('.fs-gantt-grip:not([hidden])')].map(box),
  };
};

test('Gantt: the link handles and the progress grip grow to 24px on the selected bar, under a coarse pointer only', { skip }, async (t) => {
  const fine = await ganttPage(false);
  try {
    assert.deepEqual(await fine.tab.evaluate(markSizes), { handles: [], grip: [] }, 'nothing before the pointer is over a bar');
    const at = await barAt(fine.tab, 't6');
    await fine.tab.mouse.move(at.x, at.y);
    await fine.tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.deepEqual(await fine.tab.evaluate(markSizes), { handles: ['10x10', '10x10'], grip: ['10x5'] }, 'a mouse keeps the small marks on the hovered bar');
  } finally {
    await fine.tab.close();
  }
  if (!cdpGate(t)) return;
  const { tab, cdp } = await ganttPage(true);
  try {
    assert.deepEqual(await tab.evaluate(markSizes), { handles: [], grip: [] }, 'nothing before a bar is selected');
    await tapBar(tab, cdp, 't6');
    assert.deepEqual(await tab.evaluate(markSizes), { handles: ['24x24', '24x24'], grip: ['24x24'] }, 'the tap puts targets a finger can hit on the bar it selected');
    assert.deepEqual(await tab.evaluate(() => window.saved), [], 'a tap saves nothing');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('Gantt: a finger long-presses the progress grip to drag the progress', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const { tab, cdp } = await ganttPage(true);
  try {
    const bar = await tapBar(tab, cdp, 't6');
    const g = await tab.locator('.fs-gantt-grip:not([hidden])').boundingBox();
    assert.ok(g, 'the tap shows the grip');
    await heldDrag(tab, cdp, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, { x: bar.left + bar.width * 0.75, y: bar.y });
    const saved = await tab.evaluate(() => window.saved);
    assert.equal(saved.length, 1, `one transaction: ${JSON.stringify(saved)}`);
    assert.equal(saved[0][0].after.progress, 0.75);
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('Gantt: a finger long-presses a link handle to make a link', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const { tab, cdp } = await ganttPage(true);
  try {
    // Both bars well inside the pane, so the drag does not auto-scroll.
    await centre(tab, 't14', 't10');
    await tapBar(tab, cdp, 't14');
    const h = await tab.locator('.fs-gantt-handle[data-side="end"]:not([hidden])').boundingBox();
    assert.ok(h, 'the tap shows the end handle');
    const to = await barAt(tab, 't10');
    await heldDrag(tab, cdp, { x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: to.left + Math.min(4, to.width / 4), y: to.y });
    const saved = await tab.evaluate(() => window.saved);
    assert.equal(saved.length, 1, `one transaction: ${JSON.stringify(saved)}`);
    assert.deepEqual(
      saved[0].find((c) => c.id === 't10').after.preds.at(-1),
      { source: 't14', type: 'FS' },
      'a finish to start link from the bar the handle sits on',
    );
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});


/** The ids of the bars drawn as selected. */
const selectedBars = () => [...document.querySelectorAll('.fs-gantt-bar[data-selected]')].map((b) => b.dataset.id);

test('Gantt: a long press drags the task from where the store has it then, not from where it was at the press', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  // The same store change and the same drag, once before the finger lands and once while the press waits. The bar is
  // five days wide, so the press point stays on it either way and the drag stays a move. No engine: only the drag writes.
  const dragAfterMove = async (when) => {
    const { tab, cdp } = await ganttPage(true, 'gantt.html?scheduler=0');
    try {
      await centre(tab, 't10');
      const back = () =>
        tab.evaluate(() => {
          window.store.transact((d) => d.update('t10', (r) => ({ ...r, start: r.start - 1440, end: r.end - 1440 })));
          window.saved = [];
        });
      // Where the bar is once the store has moved it: the finger must land on the same point in both runs.
      if (when === 'before') await back();
      const at = await barAt(tab, 't10');
      assert.ok(at.left > 0 && at.left + at.width < 1280, `the whole bar is in the window: ${JSON.stringify(at)}`);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] });
      if (when === 'during') await back();
      await until(tab, barHeld, 20_000);
      for (let k = 1; k <= STEPS; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x + (2 * 40 * k) / STEPS, y: at.y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const saved = await tab.evaluate(() => window.saved);
      const change = saved.at(-1)?.find((c) => c.id === 't10');
      assert.ok(change, `the drag saved t10: ${JSON.stringify(saved)}`);
      assert.deepEqual(tab.errors, []);
      return { start: change.after.start, end: change.after.end };
    } finally {
      await tab.close();
    }
  };
  assert.deepEqual(await dragAfterMove('during'), await dragAfterMove('before'), 'the drag reads the task the store holds when it starts, not the one the press saw');
});

test('Gantt: a long press let go inside the tolerance it allowed saves nothing', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const { tab, cdp } = await ganttPage(true);
  try {
    await tapBar(tab, cdp, 't6');
    const g = await tab.locator('.fs-gantt-grip:not([hidden])').boundingBox();
    const at = { x: g.x + g.width / 2, y: g.y + g.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await until(tab, barHeld, 20_000);
    // A finger holding still is never quite still; 10px is inside LONG_PRESS_TOLERANCE_PX, so the drag must not start.
    for (const dx of [4, 7, 10]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x + dx, y: at.y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.deepEqual(await tab.evaluate(() => window.saved), [], 'the progress a held grip never dragged');
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('Gantt: a swipe that starts on a bar leaves the selection, and the marks on it, alone', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const { tab, cdp } = await ganttPage(true);
  try {
    await tapBar(tab, cdp, 't4');
    assert.deepEqual(await tab.evaluate(selectedBars), ['t4'], 'the tap selected the bar it landed on');
    const marks = await tab.evaluate(markSizes);
    const at = await barAt(tab, 't6');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] });
    for (let k = 1; k <= STEPS; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: at.y - 15 * k }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.deepEqual(await tab.evaluate(selectedBars), ['t4'], 'the swipe over another bar did not take the selection');
    assert.deepEqual(await tab.evaluate(markSizes), marks, 'and left the marks the size and place the selection gave them');
    assert.deepEqual(await tab.evaluate(() => window.saved), []);
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('Gantt: a press whose bar a redraw takes away, then cancelled, leaves no drag behind', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const { tab, cdp } = await ganttPage(true);
  try {
    const at = await barAt(tab, 't4');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] });
    await tab.evaluate(() => document.querySelector('.fs-gantt-bar[data-id="t4"]').remove());
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await new Promise((r) => setTimeout(r, LONG_PRESS_MS + 200));
    assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-gantt-bar[data-editing]').length), 0, 'the timer did not pick a drag up for a finger that is gone');
    assert.deepEqual(await tab.evaluate(() => window.saved), []);
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('Gantt: a held drag that comes back to where it started saves nothing', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const { tab, cdp } = await ganttPage(true);
  try {
    await tapBar(tab, cdp, 't6');
    const g = await tab.locator('.fs-gantt-grip:not([hidden])').boundingBox();
    const at = { x: g.x + g.width / 2, y: g.y + g.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await until(tab, barHeld, 20_000);
    for (const dx of [20, 40, 20, 0]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x + dx, y: at.y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.deepEqual(await tab.evaluate(() => window.saved), []);
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

/** A point of the timeline with no bar or mark under it. */
const emptyPoint = () => {
  const b = document.querySelector('.fs-gantt-right').getBoundingClientRect();
  for (let y = b.top + 80; y < b.bottom - 20; y += 8)
    for (let x = b.left + 20; x < b.right - 20; x += 20) if (!document.elementFromPoint(x, y).closest('.fs-gantt-bar,.fs-gantt-segment,.fs-gantt-handle,.fs-gantt-grip')) return { x, y };
  throw new Error('no empty point');
};

for (const place of ['on another bar', 'on the empty timeline'])
test(`Gantt: a second finger ${place} during the long press drops it, since two fingers are a pinch`, { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const { tab, cdp } = await ganttPage(true, 'gantt.html', 2);
  try {
    const [one, two] = [await barAt(tab, 't4'), place === 'on another bar' ? await barAt(tab, 't6') : await tab.evaluate(emptyPoint)];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: one.x, y: one.y, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: one.x, y: one.y, id: 1 }, { x: two.x, y: two.y, id: 2 }] });
    await new Promise((r) => setTimeout(r, LONG_PRESS_MS + 200));
    assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-gantt-bar[data-editing]').length), 0, 'neither finger picked a drag up');
    // And nothing is holding the first finger: two days of travel move no task.
    for (let k = 1; k <= STEPS; k++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: one.x + (2 * 40 * k) / STEPS, y: one.y, id: 1 }, { x: two.x, y: two.y, id: 2 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.deepEqual(await tab.evaluate(() => window.saved), []);
    assert.deepEqual(tab.errors, []);
  } finally {
    await tab.close();
  }
});

test('Kanban: a swipe over a column that is at its end scrolls the page', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await browser.newPage({ viewport: { width: 412, height: 800 } });
  await tab.goto(`${base}/kanban.html`);
  await until(tab, () => window.kanban && document.querySelector('.fs-kb-card'));
  const cdp = await coarse(tab);
  await tab.addStyleTag({ content: 'html,body{height:auto;overflow:visible}body{display:block;min-height:3000px}#board{height:500px}' });
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const at = await tab.evaluate(() => {
    const root = document.querySelector('.fs-kb');
    root.scrollTop = root.scrollHeight;
    for (const c of document.querySelectorAll('.fs-kb-cell')) c.scrollTop = c.scrollHeight;
    const [b, r] = [root.getBoundingClientRect(), [...document.querySelectorAll('.fs-kb-cell')].at(-1).getBoundingClientRect()];
    const x = Math.min(b.right, 400) - 60;
    const y = Math.min(r.bottom, b.bottom) - 30;
    return { x, y, over: document.elementFromPoint(x, y)?.closest('.fs-kb-cell') !== null };
  });
  assert.ok(at.over, 'the finger lands on a column');
  await cdp.send('Input.synthesizeScrollGesture', { x: at.x, y: at.y, yDistance: -300, gestureSourceType: 'touch', preventFling: true });
  await until(tab, () => scrollY > 100, 5000);
  await tab.close();
});
