// Drag gestures of the Scheduler and the Timeline view: a scroll during a drag, the edge auto-scroll, the second
// press that opens the editor, and the text selection a slow touch drag used to start. Builds the demo first. Needs
// Chrome (CHROME_PATH or the macOS default); the touch parts need the Chrome DevTools Protocol.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';

const skip = browserSkip();
const HOUR = 3_600_000;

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

/** Opens `page`, records every later transaction in `window.saved`, and adds `seed`. */
async function open(page, viewport, ready, seed = []) {
  const tab = await browser.newPage({ viewport });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(ready);
  await tab.evaluate((rs) => {
    if (rs.length) window.store.transact((d) => rs.forEach((r) => d.add(r)));
    window.saved = [];
    window.store.subscribe((tx) => window.saved.push(tx.changes.map(({ id, before, after }) => ({ id, before, after }))));
  }, seed);
  await settle(tab);
  return tab;
}

const settle = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

const tlReady = () => document.querySelector('.fs-tl-lane');
const schedReady = () => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0;

// A pane 900 px wide holds 23 px per day of March, under the 32 px floor, so the month scrolls across.
const TL_VIEWPORT = { width: 900, height: 600 };
const TL_TASK = { id: 'a', title: 'Task a', start: '2026-03-10', end: '2026-03-11', who: [{ resource: 'p0' }] };

/** Scrolls the grid `by` px across, whichever way it can go from where it is, and returns how far it moved. */
const scrollGrid = (tab, by) =>
  tab.evaluate((n) => {
    const g = document.querySelector('.fs-tl-grid');
    const was = g.scrollLeft;
    g.scrollLeft += n;
    if (g.scrollLeft === was) g.scrollLeft -= n;
    return g.scrollLeft - was;
  }, by);

const itemPoint = () => {
  const r = document.querySelector('.fs-tl-item[data-key="a"]').getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/**
 * Presses the Timeline view item at its middle, arms the drag, scrolls the grid across, moves the pointer `cells`
 * cells past the content point it pressed, and releases. With `cells` 0 the pointer ends on the content it pressed.
 */
async function tlScrollDrag(tab, by, cells) {
  const from = await tab.evaluate(itemPoint);
  const cell = await tab.evaluate(() => document.querySelector('.fs-tl-tick').getBoundingClientRect().width);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  // Past the 4 px threshold, then back, so the drag runs from the point it was pressed.
  await tab.mouse.move(from.x + 8, from.y);
  await tab.mouse.move(from.x, from.y);
  const moved = await scrollGrid(tab, by);
  assert.ok(Math.abs(moved) > 0, 'the grid scrolls across');
  await settle(tab);
  // The content pressed moved `moved` px; the pointer follows it, then goes `cells` cells past it.
  await tab.mouse.move(from.x - moved + cells * cell, from.y);
  await tab.mouse.up();
  await settle(tab);
  return tab.evaluate(() => window.saved);
}

for (const search of ['?tasks=0&people=2', '?tasks=0&people=2&preset=quarter', '?tasks=0&people=2&dir=rtl']) {
  test(`Timeline view ${search}: a scroll during a drag leaves the item under the pointer`, { skip }, async () => {
    const tab = await open(`timeline-view.html${search}`, TL_VIEWPORT, tlReady, [TL_TASK]);
    const cell = await tab.evaluate(() => document.querySelector('.fs-tl-tick').getBoundingClientRect().width);
    assert.deepEqual(await tlScrollDrag(tab, 4 * cell, 0), [], 'a pointer that followed the scrolled content writes nothing');
    await close(tab);
  });
}

test('Timeline view: a scroll during a drag drops the item on the date under the pointer', { skip }, async () => {
  const tab = await open('timeline-view.html?tasks=0&people=2', TL_VIEWPORT, tlReady, [TL_TASK]);
  const cell = await tab.evaluate(() => document.querySelector('.fs-tl-tick').getBoundingClientRect().width);
  const saved = await tlScrollDrag(tab, 4 * cell, 2);
  assert.equal(saved.length, 1, `two days past the content point moves the item once: ${JSON.stringify(saved)}`);
  assert.deepEqual(
    saved[0].map(({ id, before, after }) => [id, before.start, after.start, after.end]),
    [['a', '2026-03-10', '2026-03-12', '2026-03-13']],
    'the item lands two days on, not two days plus the scroll',
  );
  await close(tab);
});

/** What the last `schedDrag` pressed and dropped, for a failure to name. */
let where = '';
/**
 * Presses the seeded Scheduler event, arms the drag, scrolls the time grid down when `scroll`, and ends `px` below
 * the point the press sat on, which the scroll has moved up. Returns what the release saved, and undoes it.
 */
async function schedDrag(tab, seed, px, scroll) {
  // Where in the event the press sits, so the point it sat on can be found again after the scroll has moved it.
  const top = (rs) => document.querySelector(`[data-key="a@${rs[0].start}"]`).getBoundingClientRect().top;
  const from = await tab.evaluate((rs) => {
    const r = document.querySelector(`[data-key="a@${rs[0].start}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, into: r.height / 2 };
  }, seed);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x, from.y + 8);
  await tab.mouse.move(from.x, from.y);
  if (scroll) {
    const moved = await tab.evaluate(() => {
      const g = document.querySelector('.fs-sched-tg');
      const was = g.scrollTop;
      g.scrollTop += 96;
      return g.scrollTop - was;
    });
    assert.ok(moved > 0, 'the time grid scrolls down');
  }
  await settle(tab);
  // The pressed point as it sits now: the drop is `px` below it, scroll or no scroll.
  const at = (await tab.evaluate(top, seed)) + from.into;
  where = `pressed at ${from.y}, dropped ${px} below ${at}, grid at ${await scrolledTo(tab, '.fs-sched-tg', 'scrollTop')}`;
  await tab.mouse.move(from.x, at + px);
  await tab.mouse.up();
  await settle(tab);
  const saved = await tab.evaluate(() => {
    const s = window.saved;
    window.saved = [];
    return s;
  });
  // Back to the seeded times, so the next drag starts where this one did; the undo itself is not a drag's write.
  if (saved.length)
    await tab.evaluate((rs) => {
      window.store.transact((d) => d.update(rs[0].id, rs[0]));
      window.saved = [];
    }, seed);
  await settle(tab);
  return saved;
}

test('Scheduler: a scroll during a drag leaves the event on the time under the pointer', { skip }, async () => {
  // At noon the press and every drop stay out of the 32 px at an edge that scroll the grid while the pointer rests there.
  const seed = [{ id: 'a', title: 'Planning', start: ANCHOR + 12 * HOUR, end: ANCHOR + 13 * HOUR }];
  const tab = await open('scheduler.html?events=0', { width: 1280, height: 600 }, schedReady, seed);
  // Each drop aims at the middle of a snap: 3 px (3.75 minutes) past two hours sits between the boundary a floor
  // snaps at and the one a round snaps at, so neither run can land a snap away from the other.
  assert.deepEqual(await schedDrag(tab, seed, 3, true), [], `a pointer that followed the scrolled content writes nothing (${where})`);
  const px = 2 * 48 + 3;
  const still = await schedDrag(tab, seed, px, false);
  assert.equal(still.length, 1, `the same drag without a scroll moves the event once: ${JSON.stringify(still)} (${where})`);
  const want = still[0][0].after.start - still[0][0].before.start;
  assert.equal(want, 2 * HOUR, `two hours down the grid is two hours on (${where})`);
  const saved = await schedDrag(tab, seed, px, true);
  assert.equal(saved.length, 1, `the same drag past a scroll moves the event once: ${JSON.stringify(saved)} (${where})`);
  assert.equal(saved[0][0].after.start - saved[0][0].before.start, want, `the same move as without the scroll (${where})`);
  await close(tab);
});

const scrolledTo = (tab, selector, axis) => tab.evaluate(([s, a]) => document.querySelector(s)[a], [selector, axis]);

/** Waits for `selector` to scroll past `from` on `axis`, giving up after a second. */
async function waitScroll(tab, selector, axis, from) {
  for (const deadline = Date.now() + 1000; Date.now() < deadline; ) {
    const at = await scrolledTo(tab, selector, axis);
    if (Math.abs(at - from) > 1) return at;
    await new Promise((r) => setTimeout(r, 16));
  }
  return from;
}

/** The point 4 px inside the grid's trailing edge, and the item's middle. */
const tlEdge = () => {
  const g = document.querySelector('.fs-tl-grid');
  const b = g.getBoundingClientRect();
  const r = document.querySelector('.fs-tl-item[data-key="a"]').getBoundingClientRect();
  return { from: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, edge: b.left + g.clientWidth - 4 };
};

test('Timeline view: a drag held at the grid edge scrolls, and the release stops it', { skip }, async () => {
  const tab = await open('timeline-view.html?tasks=0&people=2', TL_VIEWPORT, tlReady, [TL_TASK]);
  const { from, edge } = await tab.evaluate(tlEdge);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(edge, from.y);
  const at = await waitScroll(tab, '.fs-tl-grid', 'scrollLeft', 0);
  assert.ok(at > 0, `the grid scrolls while the drag holds the trailing edge: scrollLeft ${at}`);
  await tab.mouse.up();
  await settle(tab);
  const stopped = await scrolledTo(tab, '.fs-tl-grid', 'scrollLeft');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await scrolledTo(tab, '.fs-tl-grid', 'scrollLeft'), stopped, 'the release stops the scroll');
  const saved = await tab.evaluate(() => window.saved);
  assert.equal(saved.length, 1, `the drag writes one transaction to undo: ${JSON.stringify(saved)}`);
  assert.ok(saved[0][0].after.start > '2026-03-10', `the item lands past where it started: ${saved[0][0].after.start}`);
  await close(tab);
});

test('Timeline view: Escape during a drag at the edge stops the scroll and writes nothing', { skip }, async () => {
  const tab = await open('timeline-view.html?tasks=0&people=2', TL_VIEWPORT, tlReady, [TL_TASK]);
  const { from, edge } = await tab.evaluate(tlEdge);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(edge, from.y);
  assert.ok((await waitScroll(tab, '.fs-tl-grid', 'scrollLeft', 0)) > 0, 'the grid scrolls');
  await tab.keyboard.press('Escape');
  const stopped = await scrolledTo(tab, '.fs-tl-grid', 'scrollLeft');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await scrolledTo(tab, '.fs-tl-grid', 'scrollLeft'), stopped, 'Escape stops the scroll');
  await tab.mouse.up();
  await settle(tab);
  assert.deepEqual(await tab.evaluate(() => window.saved), [], 'the cancelled drag writes nothing');
  await close(tab);
});

test('Timeline view: a resize handle held at the grid edge scrolls and resizes in one step', { skip }, async () => {
  const tab = await open('timeline-view.html?tasks=0&people=2', TL_VIEWPORT, tlReady, [TL_TASK]);
  const { from, edge } = await tab.evaluate(() => {
    const g = document.querySelector('.fs-tl-grid');
    const b = g.getBoundingClientRect();
    const r = document.querySelector('.fs-tl-item[data-key="a"] .fs-tl-rs[data-edge=end]').getBoundingClientRect();
    return { from: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, edge: b.left + g.clientWidth - 4 };
  });
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(edge, from.y);
  assert.ok((await waitScroll(tab, '.fs-tl-grid', 'scrollLeft', 0)) > 0, 'the grid scrolls while the resize holds the edge');
  await tab.mouse.up();
  await settle(tab);
  const saved = await tab.evaluate(() => window.saved);
  assert.equal(saved.length, 1, `the resize is one transaction: ${JSON.stringify(saved)}`);
  assert.equal(saved[0][0].after.start, '2026-03-10', 'the start stays');
  assert.ok(saved[0][0].after.end > '2026-03-11', `the end grows past the scroll: ${saved[0][0].after.end}`);
  await close(tab);
});

test('Scheduler: a drag held at the pane edge scrolls, and the release stops it', { skip }, async () => {
  const seed = [{ id: 'a', title: 'Planning', start: ANCHOR + 9 * HOUR, end: ANCHOR + 10 * HOUR }];
  const tab = await open('scheduler.html?events=0', { width: 1280, height: 600 }, schedReady, seed);
  const { from, bottom, top } = await tab.evaluate((rs) => {
    const r = document.querySelector(`[data-key="a@${rs[0].start}"]`).getBoundingClientRect();
    const g = document.querySelector('.fs-sched-tg');
    const b = g.getBoundingClientRect();
    return { from: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, bottom: b.top + g.clientHeight - 4, top: g.scrollTop };
  }, seed);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x, bottom);
  const at = await waitScroll(tab, '.fs-sched-tg', 'scrollTop', top);
  assert.ok(at > top, `the time grid scrolls while the drag holds the bottom edge: scrollTop ${top} to ${at}`);
  await tab.mouse.up();
  await settle(tab);
  const stopped = await scrolledTo(tab, '.fs-sched-tg', 'scrollTop');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await scrolledTo(tab, '.fs-sched-tg', 'scrollTop'), stopped, 'the release stops the scroll');
  const saved = await tab.evaluate(() => window.saved);
  assert.equal(saved.length, 1, `the drag writes one transaction to undo: ${JSON.stringify(saved)}`);
  await close(tab);
});

test('Scheduler: a create dragged to the pane edge scrolls and writes one event', { skip }, async () => {
  const tab = await open('scheduler.html?events=0', { width: 1280, height: 600 }, schedReady);
  const { from, bottom, top } = await tab.evaluate(() => {
    const g = document.querySelector('.fs-sched-tg');
    const b = g.getBoundingClientRect();
    const col = document.querySelectorAll('.fs-sched-col')[2].getBoundingClientRect();
    return { from: { x: col.left + col.width / 2, y: b.top + 60 }, bottom: b.top + g.clientHeight - 4, top: g.scrollTop };
  });
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x, bottom);
  assert.ok((await waitScroll(tab, '.fs-sched-tg', 'scrollTop', top)) > top, 'the time grid scrolls while the create holds the bottom edge');
  await tab.mouse.up();
  await settle(tab);
  const saved = await tab.evaluate(() => window.saved);
  assert.equal(saved.length, 1, `the create is one transaction: ${JSON.stringify(saved)}`);
  await close(tab);
});

test('Timeline view: the item and the undated chip stop the text selection a slow touch drag started in WebKit', { skip }, async () => {
  const tab = await open('timeline-view.html?tasks=0&people=2', TL_VIEWPORT, tlReady, [TL_TASK, { id: 'u', title: 'Loose' }]);
  assert.deepEqual(
    await tab.evaluate(() =>
      ['.fs-tl-item', '.fs-tl-ud'].map((s) => {
        const e = document.querySelector(s);
        return [s, e ? getComputedStyle(e).webkitUserSelect : 'missing'];
      }),
    ),
    [
      ['.fs-tl-item', 'none'],
      ['.fs-tl-ud', 'none'],
    ],
  );
  await close(tab);
});

test('Scheduler: a second press on the focused event opens the editor, one mouse click does not', { skip }, async (t) => {
  const seed = [{ id: 'a', title: 'Planning', start: ANCHOR + 9 * HOUR, end: ANCHOR + 10 * HOUR }];
  const tab = await open('scheduler.html?events=0', { width: 1280, height: 600 }, schedReady, seed);
  const at = await tab.evaluate((rs) => {
    const r = document.querySelector(`[data-key="a@${rs[0].start}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, seed);
  const open1 = () => document.querySelectorAll('dialog[open]').length;
  await tab.mouse.click(at.x, at.y);
  await tab.mouse.click(at.x, at.y, { delay: 10 });
  await settle(tab);
  assert.equal(await tab.evaluate(open1), 0, 'two separate mouse clicks do not open the editor');
  // The click a screen reader sends: no pointer behind it, so `detail` is 0.
  assert.equal(
    await tab.evaluate(() => {
      document.querySelector('.fs-sched-ev').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
      return document.querySelectorAll('dialog[open]').length;
    }),
    1,
    "the screen reader's click on the focused event opens the editor",
  );
  await tab.keyboard.press('Escape');
  await settle(tab);
  if (!cdpGate(t)) return;
  const cdp = await tab.context().newCDPSession(tab);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await settle(tab);
  const tap = async () => {
    const p = await tab.evaluate((rs) => {
      const r = document.querySelector(`[data-key="a@${rs[0].start}"]`).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, seed);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settle(tab);
  };
  await tab.evaluate(() => document.activeElement.blur());
  await tap();
  assert.equal(await tab.evaluate(open1), 0, 'the first tap only focuses the event');
  // Past the double tap time, or the browser's own dblclick would open the editor and hide a missing second press.
  await tab.waitForTimeout(900);
  await tap();
  assert.equal(await tab.evaluate(open1), 1, 'the second tap on the focused event opens the editor');
  await close(tab);
});
