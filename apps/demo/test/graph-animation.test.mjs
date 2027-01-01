// The movement from one layout of the Graph to the next (`?animation`, `graphAnimation`): read frame by frame from the page.
// With `?layered&groups` the 300 nodes stand in chains of ten that `layered` places, and node 2 is the group of 3 to 6.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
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
async function open(page, more = {}, ready = () => window.graph && document.querySelector('.fs-graph-node')?.textContent) {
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
const press = async (tab, ...keys) => {
  for (const key of keys) await tab.keyboard.press(key);
};
const end = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};
/**
 * Runs `act` in the page and then reads, in every frame for `ms`, where each drawn node is on the screen and where each
 * drawn edge starts and ends against the boxes it joins.
 */
const watch = (tab, act, ms = 600) => tab.evaluate(async ([source, time]) => {
  const samples = [];
  const ends = (id) => { const [to, i] = id.split(':'); return [String(window.store.get(Number(to)).after[i].source), to]; };
  const read = () => {
    const nodes = {}, boxes = {};
    for (const el of document.querySelectorAll('.fs-graph-node')) {
      const b = el.getBoundingClientRect();
      nodes[el.dataset.id] = [b.left, b.top, Number(getComputedStyle(el).opacity)];
      boxes[el.dataset.id] = b;
    }
    let loose = 0;
    for (const p of document.querySelectorAll('.fs-graph-edges path[data-id]')) {
      const [from, to] = ends(p.dataset.id), [a, b] = [boxes[from], boxes[to]];
      if (!a || !b) continue;
      const m = p.getScreenCTM(), b0 = p.getBBox(), r0 = p.getBoundingClientRect();
      // By where the edge is painted: WebKit gives another place for an svg that scrolls right to left.
      const by = r0.left + r0.width / 2 - new DOMPoint(b0.x + b0.width / 2, b0.y).matrixTransform(m).x;
      const off = (q, r) => { const s = new DOMPoint(q.x, q.y).matrixTransform(m); s.x += by; return Math.max(r.left - s.x, s.x - r.right, r.top - s.y, s.y - r.bottom, 0); };
      loose = Math.max(loose, off(p.getPointAtLength(0), a), off(p.getPointAtLength(p.getTotalLength()), b));
    }
    const r = document.querySelector('.fs-graph').getBoundingClientRect(), f = document.activeElement.getBoundingClientRect();
    samples.push({ nodes, loose, seen: document.activeElement.matches('.fs-graph-node') ? f.left >= r.left - 1 && f.right <= r.right + 1 && f.top >= r.top - 1 && f.bottom <= r.bottom + 1 : null });
  };
  read();
  await new Function(`return (${source})()`)();
  // The change is drawn in a microtask, before the next frame.
  await Promise.resolve();
  const start = performance.now();
  while (performance.now() - start < time) {
    await new Promise((done) => requestAnimationFrame(done));
    read();
  }
  return samples;
}, [String(act), ms]);
/** The places of node `id` in the samples, one by one and without repeats. */
const way = (samples, id) => samples.map((s) => s.nodes[id]).filter(Boolean).filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.01);
const far = ([a, b], [c, d]) => Math.hypot(a - c, b - d);
/** A way that starts where the node was, ends where it stays, and goes there without a jump. */
const slides = (samples, id) => {
  const all = way(samples, id), whole = far(all[0], all.at(-1));
  assert.ok(whole > 20, `node ${id} moved ${whole} px`);
  assert.ok(all.length > 5, `node ${id} was in ${all.length} places`);
  let left = whole;
  for (let i = 1; i < all.length; i++) {
    const now = far(all[i], all.at(-1));
    assert.ok(now <= left + 0.5, `node ${id} went back at ${i}`);
    left = now;
  }
  assert.ok(far(all[0], all[1]) < whole * 0.6, `node ${id} jumped ${far(all[0], all[1])} of ${whole} px`);
};
const still = (samples, id) => assert.ok(way(samples, id).length <= 2, `node ${id} was in ${way(samples, id).length} places`);

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html', 'graph.html?dir=rtl']) {
  test(`${page}: a layout moves nodes and edges to their new places`, { skip }, async () => {
    const tab = await open(`${page}${page.includes('?') ? '&' : '?'}layered&groups&edit&insert=one&animation`);
    await tab.locator(node(0)).focus();
    await press(tab, ']');
    await frames(tab);
    // A node goes in between 0 and 1: 1 and what is under it make room, and the edges stay on their nodes all along.
    const samples = await watch(tab, () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true, cancelable: true })));
    slides(samples, 1);
    slides(samples, 2);
    still(samples, 0);
    still(samples, 300);
    assert.ok(samples.every((s) => s.loose < 1.5), `an edge was ${Math.max(...samples.map((s) => s.loose))} px off its node`);
    const fade = samples.map((s) => s.nodes[300]?.[2]).filter((o) => o !== undefined);
    assert.ok(fade[0] < 0.5 && fade.at(-1) === 1, `the new node shows at ${fade[0]} and ends at ${fade.at(-1)}`);
    await end(tab);
  });
}

test('graph.html: nothing slides with reduced motion, without the option, on the first draw, or where the theme has no motion', { skip }, async () => {
  const act = () => window.graph.setCollapsed(2, true);
  for (const [query, more, set] of [['', { reducedMotion: 'reduce' }], [null, {}], ['', {}, () => document.documentElement.style.setProperty('--fs-motion', '0')]]) {
    const tab = await open(`graph.html?layered&groups${query === null ? '' : '&animation'}`, more);
    if (set) await tab.evaluate(set);
    still(await watch(tab, act), 7);
    await end(tab);
  }
  const tab = await open('graph.html?late&animation', {}, () => window.arrive && window.graph);
  const samples = await watch(tab, () => window.arrive());
  still(samples, 0);
  assert.equal(samples.at(-1).nodes[0][2], 1);
  assert.ok(samples.every((s) => !s.nodes[0] || s.nodes[0][2] === 1), 'nor does it fade in');
  await end(tab);
});

test('graph.html: a dragged node follows the pointer and stays where it is let go', { skip }, async () => {
  const tab = await open('graph.html?animation');
  const b = await tab.locator(node(102)).boundingBox();
  await tab.mouse.move(b.x + 20, b.y + 20);
  await tab.mouse.down();
  await tab.mouse.move(b.x + 60, b.y + 60);
  await tab.mouse.move(b.x + 120, b.y + 70);
  await frames(tab);
  const at = await tab.locator(node(102)).boundingBox();
  assert.deepEqual([at.x - b.x, at.y - b.y], [100, 50]);
  const up = watch(tab, () => {});
  await tab.mouse.up();
  still(await up, 102);
  await end(tab);
});

test('graph.html: a layout during the movement starts from where things are, and a drag ends it', { skip }, async () => {
  const tab = await open('graph.html?layered&groups&animation');
  const samples = await watch(tab, async () => {
    window.graph.setCollapsed(2, true);
    await new Promise((r) => setTimeout(r, 90));
    window.graph.setCollapsed(2, false);
  });
  // Sampling starts after the turn: node 7 is between its two places and goes back to the first.
  const all = way(samples, 7);
  assert.ok(far(all[0], all.at(-1)) < 1, 'it is back');
  const turn = far(all[1], all[0]);
  assert.ok(turn > 5 && all.slice(2).every((p, i) => far(p, all[0]) <= far(all[i + 1], all[0]) + 0.5), `it turned ${turn} px away and came back step by step`);

  const cut = await watch(tab, async () => {
    window.graph.setCollapsed(2, true);
    await new Promise((r) => setTimeout(r, 60));
    document.querySelector('.fs-graph-node[data-id="0"]').focus();
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', bubbles: true, cancelable: true }));
  });
  still(cut.slice(1), 7);
  await end(tab);
});

test('graph.html: the focused node stays in sight while it moves', { skip }, async () => {
  const tab = await open('graph.html?layered&groups&collapsed=2&animation', { viewport: { width: 1280, height: 420 } });
  await tab.locator(node(7)).focus();
  await frames(tab);
  const samples = await watch(tab, () => window.graph.setCollapsed(2, false));
  slides(samples, 2);
  assert.ok(samples.length > 20 && samples.every((s) => s.seen), samples.map((s) => (s.seen ? '.' : 'x')).join(''));
  await end(tab);
});

test('graph-output.html: an export during the movement is of the layout, and so is a print', { skip }, async () => {
  const tab = await open('graph-output.html?layered&groups&animation');
  await tab.waitForFunction(() => window.output);
  const font = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), 560])) })];
  const [during, later, moving, printed] = await tab.evaluate(async (bytes) => {
    const draw = async () => JSON.stringify((await window.output.draw(new Uint8Array(bytes), { paged: false, svg: false })).scene.items[0]);
    const top = () => document.querySelector('.fs-graph-node[data-id="7"]').getBoundingClientRect().top;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    window.graph.setCollapsed(2, true);
    await wait(50);
    const [a, y] = [await draw(), top()];
    await wait(500);
    const [b, z] = [await draw(), top()];
    window.graph.setCollapsed(2, false);
    await wait(50);
    window.dispatchEvent(new Event('beforeprint'));
    const p = top();
    await wait(500);
    return [a, b, Math.abs(y - z) > 5, Math.abs(p - top())];
  }, font);
  assert.equal(moving, true, 'it was taken on the way');
  assert.equal(during, later);
  assert.ok(printed < 0.5, `${printed} px`);
  await end(tab);
});
