/**
 * First render and 4x CPU scroll of the year, units, grid, week agenda, day timeline, and period views on
 * scheduler.html with 10,000 events. The first render median of 3 runs of each view stays under the Gantt's 107 ms, the
 * start value, and the time from render start to the first contentful paint is logged beside it. The units view
 * has 10 people, so its events fall in the anchor week (scheduler-scenario.ts `assign`). The year and day timeline views
 * fit the 720 px root, so their scroll gate shrinks the root to 360 px (and the year page to 480 px wide, two months a row)
 * and wheels the view's own scroller. The persian year is the year view on the months of `calendarSystem: 'persian'`,
 * at 1405 (2026-03-21 to 2027-03-21), which the weekly series fill as they fill 2026.
 * Builds the demo first. Needs Chrome.
 *
 * The week agenda lists each day box's events in a virtual list, so a box draws only its scroll window, and its
 * first contentful paint median is held to the same 107 ms. The first render mark comes before style and layout, which
 * drawing all 2,533 events of the anchor week pushed to about 110 ms after render start; with the lists it is about 45 ms.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';

const skip = browserSkip();
const BUDGET_MS = 107;
const N = 10_000;

/** `drawn` matches what the view draws for events; `scroller` is the element the scroll gate wheels, `root` its root height there. */
const VIEWS = [
  { view: 'year', search: '', drawn: '.fs-sched-ycell[data-count]', scroller: '.fs-sched-year', root: 360, width: 480 },
  { name: 'persian year', view: 'year', search: '&calendarSystem=persian&hourCycle=h23&date=2026-06-01', drawn: '.fs-sched-ycell[data-count]', scroller: '.fs-sched-year', root: 360, width: 480 },
  { view: 'units', search: '&resources=10', drawn: '.fs-sched-ev', scroller: '.fs-sched-tg' },
  { view: 'grid', search: '&grid', drawn: '.fs-grid [role=row]', scroller: '.fs-grid' },
  { view: 'week-agenda', search: '', drawn: '.fs-sched-ev', scroller: '.fs-sched-wa .fs-sched-cell:nth-child(4) [style*=overflow]', paints: true },
  { view: 'day-timeline', search: '', drawn: '.fs-sched-ev', scroller: '.fs-sched-main [role=grid]', root: 360 },
  { view: 'period', search: '&period=14', drawn: '.fs-sched-ev', scroller: '.fs-sched-tg' },
];
const url = ({ view, search }) => `scheduler.html?view=${view}&events=${N}${search}`;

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

async function open(context) {
  await context.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const tab = await context.newPage();
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  return tab;
}

async function load(tab, v) {
  await tab.goto(`${base}/${url(v)}`);
  await tab.waitForFunction(() => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0);
  const state = await tab.evaluate((drawn) => ({ view: window.scheduler.getView(), store: window.store.ids().length, drawn: document.querySelectorAll(drawn).length }), v.drawn);
  assert.deepEqual({ view: state.view, store: state.store }, { view: v.view, store: N });
  assert.ok(state.drawn > 0, `${v.view}: ${state.drawn} drawn`);
  if (v.view === 'week-agenda') {
    // A 20 px item per event on each box's list canvas; the list draws its window and 400 px of overscan below it.
    const boxes = await tab.evaluate(() =>
      [...document.querySelectorAll('.fs-sched-wa .fs-sched-cell [style*=overflow]')].map((s) => ({ drawn: s.querySelectorAll('.fs-sched-ev').length, window: Math.ceil((s.clientHeight + 400) / 20), events: s.firstElementChild.offsetHeight / 20 })),
    );
    assert.equal(boxes.length, 7, 'a list per day box');
    for (const b of boxes) assert.ok(b.drawn === Math.min(b.events, b.window), `box draws its window: ${JSON.stringify(b)}`);
    assert.ok(boxes.reduce((n, b) => n + b.events, 0) > state.drawn, 'fewer drawn than listed');
  }
  return state.drawn;
}

const median = (xs) => [...xs].sort((a, b) => a - b)[1];
const ms = (xs) => `${xs.map((x) => x.toFixed(1)).join(', ')} ms, median ${median(xs).toFixed(1)} ms`;

for (const v of VIEWS)
test(`${v.name ?? v.view} view of 10,000 events, first render median of 3 under ${BUDGET_MS} ms`, { skip }, async (t) => {
  await timingGate(t, `${v.name ?? v.view} first render`, async () => {
    const first = [];
    const paint = [];
    let drawn;
    for (let k = 0; k < 3; k++) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      try {
        const tab = await open(context);
        drawn = await load(tab, v);
        await tab.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0);
        const m = await tab.evaluate(() => {
          const start = performance.getEntriesByName('fs:render-start')[0].startTime;
          return { first: performance.getEntriesByName('fs:first-render')[0].startTime - start, paint: performance.getEntriesByName('first-contentful-paint')[0].startTime - start };
        });
        first.push(m.first);
        paint.push(m.paint);
        assert.deepEqual(tab.errors, [], 'page errors');
      } finally {
        await context.close();
      }
    }
    t.diagnostic(`${url(v)}: first render ${ms(first)}; render start to first contentful paint ${ms(paint)}; ${drawn} drawn`);
    timing.ok(median(first) < BUDGET_MS, `${v.view} median ${median(first)} ms`);
    if (v.paints) timing.ok(median(paint) < BUDGET_MS, `${v.view} first contentful paint median ${median(paint)} ms`);
  });
});

for (const v of VIEWS)
test(`4x CPU wheel scroll of the ${v.name ?? v.view} view of 10,000 events has no long task, no slow page frame`, { skip }, async (t) => {
  await timingGate(t, `${v.name ?? v.view} 4x CPU scroll`, async () => {
    const context = await browser.newContext({ viewport: { width: v.width ?? 1280, height: 720 } });
    try {
      const tab = await open(context);
      await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const drawn = await load(tab, v);
      if (v.root) await tab.addStyleTag({ content: `#root{height:${v.root}px}` });
      const point = await tab.evaluate((s) => {
        const g = document.querySelector(s);
        if (g.scrollHeight <= g.clientHeight) throw new Error(`${s} does not scroll`);
        const r = g.getBoundingClientRect();
        return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
      }, v.scroller);
      await watchFrames(tab, ...point);
      await tab.evaluate((s) => {
        const g = document.querySelector(s);
        window.__travel = 0;
        let last = g.scrollTop;
        g.addEventListener('scroll', () => {
          window.__travel += Math.abs(g.scrollTop - last);
          last = g.scrollTop;
        });
      }, v.scroller);
      for (let i = 0; i < 60; i++) {
        await tab.mouse.wheel(0, Math.floor(i / 3) % 2 ? -400 : 400);
        await tab.waitForTimeout(16);
      }
      await tab.waitForTimeout(500);
      const f = frameVerdict(await stopFrames(tab));
      const travel = await tab.evaluate(() => window.__travel);
      t.diagnostic(`${url(v)} 4x CPU: ${drawn} drawn, ${f.frames} frames, p95 ${f.p95.toFixed(1)} ms, max ${f.max.toFixed(1)} ms, long tasks ${f.longTasks}, page frames over 50 ms ${f.ours.length}, host stalls ${JSON.stringify(f.stalls)}, scrolled ${travel}px in total`);
      assert.ok(travel >= 5000, `scrolled ${travel}`);
      timing.equal(f.longTasks, 0, 'long tasks');
      timing.deepEqual(f.ours, [], 'frames over 50 ms with page work over 50 ms');
      timing.ok(f.stalls.length <= 1, `host stalls ${JSON.stringify(f.stalls)}`);
      assert.deepEqual(tab.errors, [], 'page errors');
    } finally {
      await context.close();
    }
  });
});

/** Where focus is in the week agenda: a box's item by its place on the list canvas, or a box by its name. */
const focused = (tab) =>
  tab.evaluate(() => {
    const a = document.activeElement;
    const canvas = a.closest('[style*=overflow]')?.firstElementChild;
    if (!canvas) return { box: a.querySelector('.fs-sched-sr')?.textContent };
    const box = [...document.querySelectorAll('.fs-sched-wa .fs-sched-cell')].indexOf(a.closest('.fs-sched-cell'));
    return { box, item: Math.round((a.getBoundingClientRect().top - canvas.getBoundingClientRect().top) / 20), of: canvas.offsetHeight / 20, drawn: !a.closest('[hidden]') };
  });

test('week agenda keys reach items a day box has not drawn, and the focused item survives scrolling its box away', { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    const tab = await open(context);
    await load(tab, VIEWS.find((v) => v.view === 'week-agenda'));
    const at = () => focused(tab);
    const walk = [];
    await tab.focus('.fs-sched-wa .fs-sched-cell:nth-child(5)');
    for (const k of ['Shift+E', 'ArrowUp']) {
      await tab.keyboard.press(k);
      walk.push(await at());
    }
    await tab.evaluate(() => {
      const s = document.activeElement.closest('[style*=overflow]');
      s.scrollTop = 0;
      s.dispatchEvent(new Event('scroll'));
    });
    walk.push(await at());
    for (const k of ['ArrowDown', 'Escape', 'e']) {
      await tab.keyboard.press(k);
      walk.push(await at());
    }
    const n = walk[0].of;
    assert.ok(n > 100, `Thursday lists ${n} events`);
    assert.match(walk[4].box, /^Thursday/, 'Escape goes to the box');
    assert.deepEqual(walk, [
      { box: 3, item: n - 1, of: n, drawn: true },
      { box: 3, item: n - 2, of: n, drawn: true },
      { box: 3, item: n - 2, of: n, drawn: true },
      { box: 3, item: n - 1, of: n, drawn: true },
      { box: walk[4].box },
      { box: 3, item: 0, of: n, drawn: true },
    ]);
    assert.deepEqual(tab.errors, [], 'page errors');
  } finally {
    await context.close();
  }
});

const boxScroll = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-wa .fs-sched-cell [style*=overflow]')].map((s) => s.scrollTop));

test('a store change keeps each week agenda box scrolled where it was, with focus on the item scrolled out of sight', { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    const tab = await open(context);
    await load(tab, VIEWS.find((v) => v.view === 'week-agenda'));
    await tab.focus('.fs-sched-wa .fs-sched-cell:nth-child(4)');
    await tab.keyboard.press('e');
    const item = await tab.evaluate(() => ({ nav: document.activeElement.dataset.nav, id: document.activeElement.dataset.key.split('@')[0] }));
    await tab.evaluate(() => {
      const lists = [...document.querySelectorAll('.fs-sched-wa .fs-sched-cell [style*=overflow]')];
      for (const [i, top] of [[0, 1000], [3, 3000]]) {
        lists[i].scrollTop = top;
        lists[i].dispatchEvent(new Event('scroll'));
      }
    });
    const before = await boxScroll(tab);
    assert.deepEqual([before[0], before[3]], [1000, 3000], 'boxes scrolled');
    const n = (await focused(tab)).of;
    for (const id of [await tab.evaluate(() => window.store.ids()[0]), item.id]) {
      await tab.evaluate((id) => window.store.transact((d) => d.update(id, { title: `Renamed ${id}` })), id);
      await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      assert.deepEqual(await boxScroll(tab), before, `boxes keep their scroll after ${id} changed`);
      assert.deepEqual(await focused(tab), { box: 3, item: 0, of: n, drawn: true }, `focus stays on Thursday's first item after ${id} changed`);
      assert.equal(await tab.evaluate(() => document.activeElement.dataset.nav), item.nav, 'the same item');
    }
    assert.match(await tab.evaluate(() => document.activeElement.textContent), new RegExp(`Renamed ${item.id}`), 'the item shows its new title');
    assert.deepEqual(tab.errors, [], 'page errors');
  } finally {
    await context.close();
  }
});

test('week agenda items name their place in the day box list',{ skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    const tab = await open(context);
    await load(tab, VIEWS.find((v) => v.view === 'week-agenda'));
    const places = await tab.evaluate(() =>
      [...document.querySelectorAll('.fs-sched-wa .fs-sched-cell [style*=overflow]')].map((s) => ({
        list: s.getAttribute('role'),
        items: [...s.querySelectorAll('.fs-sched-ev')]
          .filter((b) => !b.closest('[hidden]'))
          .map((b) => {
            const li = b.closest('[role=listitem]');
            const want = { posinset: Math.round((b.getBoundingClientRect().top - s.firstElementChild.getBoundingClientRect().top) / 20) + 1, setsize: s.firstElementChild.offsetHeight / 20 };
            return { want, got: li && { posinset: Number(li.getAttribute('aria-posinset')), setsize: Number(li.getAttribute('aria-setsize')) } };
          }),
      })),
    );
    for (const [d, box] of places.entries()) {
      assert.equal(box.list, 'list', `box ${d} is a list`);
      assert.ok(box.items.length > 0, `box ${d} draws items`);
      for (const { want, got } of box.items) assert.deepEqual(got, want, `box ${d} item ${want.posinset}`);
    }
    assert.deepEqual(tab.errors, [], 'page errors');
  } finally {
    await context.close();
  }
});

test('Home and End on a week agenda item go to the first and last item of its day box', { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    const tab = await open(context);
    await load(tab, VIEWS.find((v) => v.view === 'week-agenda'));
    await tab.focus('.fs-sched-wa .fs-sched-cell:nth-child(4)');
    const walk = [];
    for (const k of ['e', 'End', 'Home', 'End', 'ArrowUp']) {
      await tab.keyboard.press(k);
      walk.push(await focused(tab));
    }
    const n = walk[0].of;
    assert.ok(n > 100, `Thursday lists ${n} events`);
    assert.deepEqual(walk, [0, n - 1, 0, n - 1, n - 2].map((item) => ({ box: 3, item, of: n, drawn: true })));
    assert.deepEqual(tab.errors, [], 'page errors');
  } finally {
    await context.close();
  }
});
