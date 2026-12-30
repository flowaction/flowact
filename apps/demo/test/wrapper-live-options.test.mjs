// Live options on the four wrapper pages (gantt-<fw>.html?live): toggling an option the `options.ts` table marks
// `update`, and handing over a new inline function for one it marks `live`, keep the Gantt the user has. The page is
// scrolled, a bar is selected, a summary is collapsed and the timeline holds the focus first; after each change the
// root element, the scroll, the selection, the collapsed rows and the focused element must be the ones from before,
// no second root may appear, and what the change asks for must be drawn. `readOnly` is both: a function on an
// `update` key, so a new one every render goes through `update()` and must still cost a draw, not a new Gantt. Last,
// a run of parent renders that change nothing but the inline functions must cost at most one draw each.
// Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];
/** Parent renders of the bounded-work step. */
const BUMPS = 20;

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
const ganttIdle = (tab) => tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));

async function open(fw) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/gantt-${fw}.html?live`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Counts Gantt roots added from now on and remembers the one on the page. */
const watch = (tab) =>
  tab.evaluate(() => {
    window.live = { root: document.querySelector('.fs-gantt'), added: 0 };
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) if (n instanceof Element && (n.matches('.fs-gantt') || n.querySelector('.fs-gantt'))) window.live.added++;
    }).observe(document.body, { subtree: true, childList: true });
  });

/**
 * What a change must leave alone: the root element, both panes' scroll, the selected bars, the collapsed summaries,
 * and the focused element with its task.
 */
const state = (tab) =>
  tab.evaluate(() => {
    const right = document.querySelector('.fs-gantt-right');
    const grid = document.querySelector('.fs-gantt-left .fs-grid');
    const active = document.activeElement;
    return {
      sameRoot: document.querySelector('.fs-gantt') === window.live.root,
      added: window.live.added,
      scroll: [right.scrollTop, right.scrollLeft, grid.scrollTop],
      selected: [...document.querySelectorAll('.fs-gantt-bar[data-selected]')].map((b) => b.dataset.id).sort(),
      collapsed: window.store.ids().filter((id) => window.gantt.isCollapsed(id)),
      focus: [active?.className ?? null, active?.dataset?.id ?? null],
    };
  });

/** Bars drawn now and how many of them carry a `barColor`, with the colour the first one took. */
const colors = (tab) =>
  tab.evaluate(() => {
    const bars = [...document.querySelectorAll('.fs-gantt-bar')];
    const painted = bars.filter((b) => b.hasAttribute('data-color'));
    return { bars: bars.length, painted: painted.length, color: painted[0]?.style.getPropertyValue('--fs-gantt-color') ?? '' };
  });

for (const fw of WRAPPERS) {
  test(`${fw} Gantt: an option toggled and a new inline function keep the Gantt, its scroll, selection, collapsed rows and focus, and are drawn`, { skip }, async () => {
    const tab = await open(fw);

    // The state the user built: one summary collapsed, then a task well down the list scrolled to and focused, and
    // selected by a click on the bar that is now in view, which scrolls nothing.
    await tab.evaluate(() => window.gantt.setCollapsed(window.store.ids().filter((i) => window.store.get(i).kind === 'summary')[1], true));
    await ganttIdle(tab);
    await frames(tab);
    // To a window that draws a critical bar, so turning the critical path off and on is seen without scrolling. The
    // critical path runs through the last tasks, so the walk starts at the end of the list.
    await tab.evaluate(async () => {
      for (const id of [...window.store.ids()].reverse()) {
        if (document.querySelector('.fs-gantt-bar[data-critical][data-kind=task]')) return;
        window.gantt.focusBar(id);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
    });
    await frames(tab);
    // A bar near the middle of the timeline, so pressing it scrolls nothing.
    const id = await tab.evaluate(() => {
      const right = document.querySelector('.fs-gantt-right');
      const middle = right.scrollTop + right.clientHeight / 2;
      const bars = [...document.querySelectorAll('.fs-gantt-bar[data-kind=task]')];
      return bars.sort((a, b) => Math.abs(a.offsetTop - middle) - Math.abs(b.offsetTop - middle))[0]?.dataset.id;
    });
    assert.ok(id, 'a task bar is drawn in the middle of the scrolled timeline');
    await (await tab.$(`.fs-gantt-bar[data-id="${id}"]`)).click();
    await tab.evaluate((i) => document.querySelector(`.fs-gantt-bar[data-id="${i}"]`).focus(), id);
    // Half way along the timeline, away from both ends: a scroll clamped at an end loses where it was, and hiding the
    // non-working time shortens the timeline.
    await tab.evaluate(() => {
      const right = document.querySelector('.fs-gantt-right');
      right.scrollLeft = Math.round((right.scrollWidth - right.clientWidth) / 2);
    });
    await frames(tab);
    await watch(tab);
    const before = await state(tab);
    assert.ok(before.selected.length > 0, 'a bar is selected before the change');
    assert.ok(before.collapsed.length > 0, 'a summary is collapsed before the change');
    assert.equal(before.focus[0], 'fs-gantt-bar', 'the selected bar holds the focus before the change');
    assert.ok(before.scroll[0] > 0, 'the timeline is scrolled before the change');

    // (1) An `update` option: the critical path goes off and back on. The page starts with it on (`?critical=0` turns
    // it off), so both ways are seen on the bars drawn now.
    const criticalBars = () => tab.$$eval('.fs-gantt-bar[data-critical]', (b) => b.length);
    const criticalClass = () => tab.$eval('.fs-gantt', (r) => r.classList.contains('fs-gantt-critical'));
    assert.ok((await criticalBars()) > 0 && (await criticalClass()), 'critical bars are marked before the change');
    await tab.evaluate(() => window.demo.critical(false));
    await frames(tab);
    assert.deepEqual(await state(tab), before, 'dropping the critical path keeps the Gantt the user has');
    assert.deepEqual([await criticalBars(), await criticalClass()], [0, false], 'no bar is marked and the root drops the critical class');
    await tab.evaluate(() => window.demo.critical(true));
    await ganttIdle(tab);
    await frames(tab);
    assert.deepEqual(await state(tab), before, 'and putting it back keeps the Gantt the user has');
    assert.ok((await criticalBars()) > 0 && (await criticalClass()), 'the bars are marked again');

    // (2) A second `update` option: the non-working time is hidden, which rescales the timeline.
    const width = await tab.$eval('.fs-gantt-body', (b) => b.offsetWidth);
    await tab.evaluate(() => window.demo.hideNonWorking(true));
    await frames(tab);
    const after = await state(tab);
    assert.deepEqual([after.sameRoot, after.added, after.scroll[0], after.scroll[2], after.selected, after.collapsed, after.focus], [true, 0, before.scroll[0], before.scroll[2], before.selected, before.collapsed, before.focus], 'hiding the non-working time keeps the Gantt the user has');
    assert.ok((await tab.$eval('.fs-gantt-body', (b) => b.offsetWidth)) < width, 'the timeline is narrower without the non-working time');
    await tab.evaluate(() => window.demo.hideNonWorking(false));
    await frames(tab);
    const back = await state(tab);
    assert.deepEqual([back.sameRoot, back.added, back.scroll[0], back.scroll[2], back.selected, back.collapsed, back.focus], [true, 0, before.scroll[0], before.scroll[2], before.selected, before.collapsed, before.focus], 'and putting it back keeps it too');
    // The timeline keeps the time at its middle over a rescale, as a zoom does, so it lands back where it was.
    assert.ok(Math.abs(back.scroll[1] - before.scroll[1]) <= 2, `the timeline is back at ${before.scroll[1]}, not ${back.scroll[1]}`);

    // (3) A `live` function option: a new inline `barColor` that answers differently.
    const painted = await colors(tab);
    assert.ok(painted.painted === painted.bars && painted.bars > 0, 'every bar took the first colour');
    assert.equal(painted.color, 'var(--fs-item-teal,teal)');
    await tab.evaluate(() => window.demo.barColor('violet'));
    await frames(tab);
    assert.deepEqual(await state(tab), before, 'a new inline barColor keeps the Gantt the user has');
    assert.equal((await colors(tab)).color, 'var(--fs-item-violet,violet)', 'the new function is what the bars are drawn from');

    // (4) Parent renders that change nothing but the inline functions: at most one draw each, no new Gantt.
    const drawn = (await colors(tab)).bars;
    await tab.evaluate(() => (window.liveLog.colors = 0));
    for (let i = 0; i < BUMPS; i++) await tab.evaluate(() => window.demo.bump());
    await frames(tab);
    const calls = await tab.evaluate(() => window.liveLog.colors);
    assert.deepEqual(await state(tab), before, `${BUMPS} parent renders keep the Gantt the user has`);
    assert.ok(calls <= (BUMPS + 1) * drawn, `${BUMPS} renders cost at most one draw each: ${calls} barColor calls for ${drawn} bars`);

    // (5) `readOnly` as an inline function: an `update` key, so a new function every render goes through the engine's
    // `update()`. It must lock what the new function locks, cost at most one draw, and never make a second Gantt.
    const grips = () => tab.$$eval('.fs-gantt-bar[data-locked]', (b) => b.map((x) => x.dataset.id).sort());
    assert.deepEqual(await grips(), [], 'no bar is locked before the change');
    const lock = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bar[data-kind=task]')].slice(0, 2).map((b) => b.dataset.id).sort());
    await tab.evaluate((ids) => window.demo.readOnly(ids), lock);
    await frames(tab);
    assert.deepEqual(await state(tab), before, 'a new inline readOnly keeps the Gantt the user has');
    assert.deepEqual(await grips(), lock, 'the bars the new function locks are the locked ones');
    await tab.evaluate(() => (window.liveLog.locks = 0));
    for (let i = 0; i < BUMPS; i++) await tab.evaluate(() => window.demo.bump());
    await frames(tab);
    const asks = await tab.evaluate(() => window.liveLog.locks);
    assert.deepEqual(await state(tab), before, `${BUMPS} parent renders with a new inline readOnly keep the Gantt the user has`);
    assert.deepEqual(await grips(), lock, 'and the same bars stay locked');
    assert.ok(asks <= (BUMPS + 1) * drawn * 2, `${BUMPS} renders cost at most one draw each: ${asks} readOnly calls for ${drawn} bars`);
    await tab.evaluate(() => window.demo.readOnly([]));
    await frames(tab);
    assert.deepEqual(await grips(), [], 'and a function that locks nothing unlocks them');

    assert.deepEqual(tab.errors, [], 'page errors');
    await tab.close();
  });
}
