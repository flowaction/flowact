// Gantt consumer layers on gantt.html?layer: the layer element sits right
// after the built-in layer it names; its render gets, attached and sized as the timeline body, the tasks of the drawn
// rows and window with the drawn bars' boxes and row tops, and the window's times; it runs again after vertical and
// horizontal scroll past the drawn window, zoom, and a store change, not after a scroll inside the window; a `layers`
// prop change goes through the setter, and a dropped layer leaves no element and no call. Builds the demo into a temp
// dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const ROW = 32;

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`}?layer&tasks=500`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Built-in layer names of the timeline body's children in DOM order, `user` for a consumer layer. */
const order = (tab) => tab.evaluate(() => [...document.querySelector('.fs-gantt-body').children].map((c) => c.dataset.layer ?? 'user'));
const calls = (tab) => tab.evaluate(() => window.layerCalls.length);

/** The last call's tasks are the drawn bars, with their boxes; its range holds the viewport's times. */
async function assertLastCall(tab, why) {
  const v = await tab.evaluate(() => {
    const r = document.querySelector('.fs-gantt-right');
    const call = window.layerCalls.at(-1);
    const bars = Object.fromEntries(
      [...document.querySelectorAll('.fs-gantt-bars .fs-gantt-bar[data-id]')].map((b) => [b.dataset.id, [b.style.left, b.style.top, b.style.width, b.style.height].map(parseFloat)]),
    );
    return {
      call,
      bars,
      view: [window.gantt.timeAt(r.scrollLeft), window.gantt.timeAt(r.scrollLeft + r.clientWidth)],
      scrollTop: r.scrollTop,
      viewH: r.clientHeight,
    };
  });
  const { call, bars } = v;
  assert.ok(call.attached, `${why}: element attached when render runs`);
  assert.ok(call.tasks.length > 0 && call.tasks.length <= 60, `${why}: ${call.tasks.length} tasks, the drawn rows only`);
  assert.deepEqual(call.tasks.map((t) => String(t.id)).sort(), Object.keys(bars).sort(), `${why}: tasks are the drawn bars`);
  for (const t of call.tasks) {
    const [left, top, width, height] = bars[t.id];
    assert.ok(Math.abs(t.x - left) <= 0.5 && Math.abs(t.width - width) <= 0.5 && Math.abs(t.barTop - top) <= 0.5 && Math.abs(t.barHeight - height) <= 0.5, `${why}: ${t.id} box ${[t.x, t.barTop, t.width, t.barHeight]} vs bar ${bars[t.id]}`);
    assert.ok(t.rowTop % ROW === 0 && t.rowTop <= t.barTop && t.barTop + t.barHeight <= t.rowTop + ROW, `${why}: ${t.id} row top ${t.rowTop}, bar ${t.barTop}+${t.barHeight}`);
    assert.ok(t.rowTop + ROW > v.scrollTop - 500 && t.rowTop < v.scrollTop + v.viewH + 500, `${why}: ${t.id} row ${t.rowTop} near the viewport at ${v.scrollTop}`);
  }
  assert.ok(call.range.from <= v.view[0] && call.range.to >= v.view[1], `${why}: range ${call.range.from}..${call.range.to} holds the viewport ${v.view}`);
  return call;
}

for (const fw of FRAMEWORKS)
  test(`${fw}: a layer gets the drawn tasks and range, runs again after scroll, zoom and store change, and stacks where named`, { skip }, async () => {
    const tab = await open(fw);
    assert.deepEqual(await order(tab), ['shading', 'lines', 'user', 'baselines', 'slacks', 'bars', 'deadlines', 'edit', 'links', 'markers'], 'after: lines');
    const first = await tab.evaluate(() => {
      const body = document.querySelector('.fs-gantt-body');
      return { size: window.layerCalls[0].size, body: [body.offsetWidth, body.offsetHeight], boxes: document.querySelectorAll('.demo-layer-box').length };
    });
    assert.ok(first.size[0] > 0 && first.size[1] > 0, `first call sized ${first.size}`);
    assert.deepEqual(first.size, first.body, 'the element covers the timeline body');
    await assertLastCall(tab, 'first frame');
    assert.ok(first.boxes > 0, 'the layer drew');

    let n = await calls(tab);
    await tab.evaluate(() => (document.querySelector('.fs-gantt-right').scrollTop = 3000));
    await frames(tab);
    assert.ok((await calls(tab)) > n, 'called after vertical scroll');
    const down = await assertLastCall(tab, 'vertical scroll');
    assert.ok(Math.min(...down.tasks.map((t) => t.rowTop)) >= 3000 - 500, 'new rows after vertical scroll');

    // A scroll inside the drawn window: both window edges stay on their 200 px steps.
    await tab.evaluate(() => {
      const r = document.querySelector('.fs-gantt-right');
      const c = r.clientWidth % 200;
      let d = 0;
      while ((c + d) % 200 < 20 || (c + d) % 200 > 180) d++;
      r.scrollLeft = 1000 + d;
    });
    await frames(tab);
    n = await calls(tab);
    await tab.evaluate(() => (document.querySelector('.fs-gantt-right').scrollLeft += 10));
    await frames(tab);
    assert.equal(await calls(tab), n, 'no call for a scroll inside the drawn window');
    const before = await assertLastCall(tab, 'inside the window');
    await tab.evaluate(() => (document.querySelector('.fs-gantt-right').scrollLeft += 1000));
    await frames(tab);
    assert.ok((await calls(tab)) > n, 'called after horizontal scroll past the window');
    const across = await assertLastCall(tab, 'horizontal scroll');
    assert.ok(across.range.from > before.range.from, `range moved: ${before.range.from} to ${across.range.from}`);

    const root = await tab.evaluate(() => (window.firstRoot = document.querySelector('.fs-gantt')) !== null);
    assert.ok(root);
    n = await calls(tab);
    await tab.evaluate(() => window.demo.zoom('week'));
    await frames(tab);
    assert.ok((await calls(tab)) > n, 'called after zoom');
    const week = await assertLastCall(tab, 'week zoom');
    assert.ok(week.range.to - week.range.from > across.range.to - across.range.from, 'a week zoom window spans more time');

    n = await calls(tab);
    const moved = await tab.evaluate(() => {
      const id = window.layerCalls.at(-1).tasks[0].id;
      window.store.transact((d) => d.update(id, (r) => ({ ...r, name: `${r.name} renamed` })));
      return id;
    });
    await frames(tab);
    assert.ok((await calls(tab)) > n, `called after a store change of ${moved}`);
    await assertLastCall(tab, 'store change');

    await tab.evaluate(() => window.demo.layers([window.demoLayer('links'), window.demoLayer('bars'), window.demoLayer('links')]));
    await frames(tab);
    assert.deepEqual(await order(tab), ['shading', 'lines', 'baselines', 'slacks', 'bars', 'user', 'deadlines', 'edit', 'links', 'user', 'user', 'markers'], 'after: links, bars, links');
    const afters = await tab.evaluate(() => window.layerCalls.slice(-3).map((c) => c.after));
    assert.deepEqual(afters, ['links', 'bars', 'links'], 'each layer renders in list order');
    assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt') === window.firstRoot), true, 'the setter keeps the Gantt');

    await tab.evaluate(() => window.demo.layers([]));
    await frames(tab);
    assert.deepEqual(await order(tab), ['shading', 'lines', 'baselines', 'slacks', 'bars', 'deadlines', 'edit', 'links', 'markers'], 'no consumer layer left');
    assert.equal(await tab.evaluate(() => document.querySelectorAll('.demo-layer-box').length), 0, 'its boxes are gone');
    n = await calls(tab);
    await tab.evaluate(() => (document.querySelector('.fs-gantt-right').scrollTop = 0));
    await frames(tab);
    assert.equal(await calls(tab), n, 'a dropped layer is not called');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
