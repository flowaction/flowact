// A `layout` of the Graph that returns a Promise (`?later`): the page keeps the open ones in `window.answers`, and a test says
// when each answers and how.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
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
async function open(page, ready = () => window.graph && document.querySelector('.fs-graph-node')?.textContent, more = {}) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', ...more });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(ready);
  await frames(tab);
  tab.errors = errors;
  return tab;
}
const node = (id) => `.fs-graph-node[data-id="${id}"]`;
const status = (tab) => tab.$eval('.fs-graph-live', (e) => e.textContent.replace(/\u200B/g, ''));
const focused = (tab) => tab.evaluate(() => document.activeElement.dataset.id ?? document.activeElement.textContent);
const record = (tab, id) => tab.evaluate((i) => window.store.get(i), id);
const press = async (tab, ...keys) => {
  for (const key of keys) await tab.keyboard.press(key);
  await frames(tab);
};
const end = async (tab, errors = []) => {
  assert.deepEqual(tab.errors, errors);
  await tab.close();
};
const waits = () => window.graph && window.answers?.length;
/** Lets the newest layout, or the one at `i`, answer. */
const answer = async (tab, i = -1) => {
  await tab.evaluate((n) => window.answers.splice(n, 1)[0].resolve(), i);
  await frames(tab);
};
const state = (tab) => tab.evaluate(() => ({ busy: document.querySelector('.fs-graph-canvas').getAttribute('aria-busy'), note: document.querySelector('.fs-graph-note')?.textContent ?? null, open: window.answers.length }));
const top = (tab, id) => tab.evaluate((i) => Math.round(parseFloat(document.querySelector(`.fs-graph-node[data-id="${i}"]`).style.top)), id);

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html', 'graph.html?dir=rtl']) {
  test(`${page}: a layout that answers later: nothing shows before the first, then the graph is used at the old places until the next`, { skip }, async () => {
    const tab = await open(`${page}${page.includes('?') ? '&' : '?'}layered&later&edit&insert=one`, waits);
    assert.deepEqual(await state(tab), { busy: 'true', note: null, open: 1 });
    assert.equal(await tab.locator(node(0)).isVisible(), false);
    await tab.waitForFunction(() => document.querySelector('.fs-graph-note'));
    assert.deepEqual([(await state(tab)).note, await status(tab)], ['Arranging the graph…', 'Arranging the graph…']);
    await answer(tab);
    assert.deepEqual([await state(tab), await status(tab), await tab.locator(node(0)).isVisible()], [{ busy: null, note: null, open: 0 }, 'The graph is arranged', true]);
    const was = [await top(tab, 0), await top(tab, 1), await top(tab, 2)];
    assert.ok(was[0] < was[1] && was[1] < was[2]);

    await tab.locator(node(0)).focus();
    await press(tab, ']', 'n');
    assert.deepEqual([await state(tab), await status(tab), await focused(tab)], [{ busy: 'true', note: null, open: 1 }, 'Added Task between Node 0 and Node 1', '300']);
    assert.deepEqual([await top(tab, 0), await top(tab, 1), await top(tab, 300)], [was[0], was[1], Math.round((was[0] + was[1]) / 2)], 'between its two, which stay');
    // It is used meanwhile: the keys go from node to node.
    await press(tab, 'ArrowDown');
    assert.equal(await focused(tab), '1');
    await answer(tab);
    assert.deepEqual([await top(tab, 300), await top(tab, 1), (await state(tab)).busy, await status(tab)], [was[1], was[2], null, 'Added Task between Node 0 and Node 1'], 'a quick one is not told of');
    await end(tab);
  });
}

test('graph.html: a later result wins over an older one, and an older one shows while the newest is awaited', { skip }, async () => {
  const tab = await open('graph.html?layered&groups&later', waits);
  await answer(tab);
  const was = await top(tab, 7);
  await tab.evaluate(() => window.graph.setCollapsed(2, true));
  await frames(tab);
  await tab.evaluate(() => window.graph.setCollapsed(2, false));
  await frames(tab);
  assert.equal((await state(tab)).open, 2);
  // The newest first: the older one then changes nothing.
  await answer(tab, 1);
  assert.deepEqual([await top(tab, 7), (await state(tab)).busy], [was, null]);
  await answer(tab, 0);
  assert.equal(await top(tab, 7), was);

  await tab.evaluate(() => window.graph.setCollapsed(2, true));
  await frames(tab);
  await tab.evaluate(() => window.store.transact((d) => d.update(9, (r) => ({ ...r, title: 'Last' }))));
  await frames(tab);
  await answer(tab, 0);
  const folded = await top(tab, 7);
  assert.ok(folded < was, `${folded} under ${was}`);
  assert.equal((await state(tab)).busy, 'true');
  await answer(tab);
  assert.deepEqual([await top(tab, 7), (await state(tab)).busy], [folded, null]);
  await end(tab);
});

test('graph.html: a failure is shown, read and given to the page, and a press tries again; the first one leaves a graph to use', { skip }, async () => {
  const tab = await open('graph.html?layered&groups&later', waits);
  const fail = async (text) => {
    await tab.evaluate((t) => window.answers.pop().reject(t), text);
    await frames(tab);
  };
  await fail('no engine');
  const text = 'The graph could not be arranged: no engine';
  assert.deepEqual([await state(tab), await status(tab)], [{ busy: null, note: `${text}Retry`, open: 0 }, text]);
  assert.ok((await tab.locator(node(0)).isVisible()) && (await top(tab, 0)) < (await top(tab, 1)), 'the nodes stand in layers');
  const box = await tab.getByRole('button', { name: 'Retry' }).boundingBox();
  assert.ok(box.height >= 24 && box.width >= 24, JSON.stringify(box));
  await tab.getByRole('button', { name: 'Retry' }).press('Enter');
  await frames(tab);
  assert.deepEqual([await state(tab), await tab.evaluate(() => document.activeElement.className)], [{ busy: 'true', note: null, open: 1 }, 'fs-graph']);
  await answer(tab);
  const was = await top(tab, 7);

  await tab.evaluate(() => window.graph.setCollapsed(2, true));
  await frames(tab);
  await fail('again');
  assert.deepEqual([await top(tab, 7), (await state(tab)).note], [was, 'The graph could not be arranged: againRetry'], 'the old places stay');
  // A change asks again by itself.
  await tab.evaluate(() => window.graph.setCollapsed(2, false));
  await frames(tab);
  await answer(tab);
  assert.deepEqual([await state(tab), await top(tab, 7)], [{ busy: null, note: null, open: 0 }, was]);
  await end(tab, ['no engine', 'again']);
});

test('graph.html: the first result is fitted, a saved view waits for it, and a later one keeps the focused node in place', { skip }, async () => {
  let tab = await open('graph.html?layered&later&fit', waits);
  await answer(tab);
  const { zoom, x, y, whole } = await tab.evaluate(() => ({ ...window.graph.getView(), whole: document.querySelector('.fs-graph-canvas').offsetWidth / document.querySelector('.fs-graph').clientWidth }));
  assert.ok(zoom < 0.5 && x === 0 && y === 0 && whole > 0.5 && whole <= 1, JSON.stringify({ zoom, x, y, whole }));
  await end(tab);

  tab = await open('graph.html?layered&later', waits);
  await tab.evaluate(() => window.graph.setView({ zoom: 1.5, x: 0, y: 300 }));
  await answer(tab);
  assert.deepEqual(await tab.evaluate(() => window.graph.getView()), { zoom: 1.5, x: 0, y: 300 });
  await end(tab);

  tab = await open('graph.html?layered&groups&later&animation', waits);
  await answer(tab);
  await tab.locator(node(7)).focus();
  await tab.evaluate(() => { document.querySelector('.fs-graph').scrollTop = 200; });
  await frames(tab);
  const at = () => tab.evaluate((s) => document.querySelector(s).getBoundingClientRect().top, node(7));
  const before = await at();
  await tab.evaluate(() => window.graph.setCollapsed(2, true));
  await frames(tab);
  await tab.evaluate(() => window.answers.pop().resolve());
  const seen = [];
  for (let i = 0; i < 10; i++) {
    await frames(tab);
    seen.push(await at());
  }
  assert.ok(seen.every((t) => Math.abs(t - before) < 200) && Math.abs(seen.at(-1) - before) < 200, `${before}: ${seen}`);
  await tab.evaluate(() => window.demo.unmount());
  await end(tab);
});

test('graph.html: a graph that is gone hears no more of its layout', { skip }, async () => {
  const tab = await open('graph.html?layered&later', waits);
  await tab.evaluate(() => { window.demo.unmount(); window.answers.pop().reject('late'); });
  await frames(tab);
  assert.equal(await tab.locator('.fs-graph, .fs-graph-note').count(), 0);
  await end(tab);
});
