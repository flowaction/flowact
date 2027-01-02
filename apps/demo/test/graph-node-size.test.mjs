// Nodes as large as what they hold (`?size=auto`, `?size=both`) in the Graph. `?long` gives every third node a text of
// several lines. `?layered` lays out 300 nodes in 30 chains of ten; the other pages have 10,000 nodes with positions.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const FONT = [...testFont({ widths: Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), 560])) })];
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
async function open(page, init) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  // A resize observer that changes what it watches says so here and not as an exception.
  await tab.addInitScript(() => addEventListener('error', (e) => { (window.faults ??= []).push(e.message); }));
  if (init) await tab.addInitScript(init);
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.graph && document.querySelector('.fs-graph-node')?.textContent);
  await frames(tab);
  tab.errors = errors;
  return tab;
}
const node = (id) => `.fs-graph-node[data-id="${id}"]`;
const status = (tab) => tab.$eval('.fs-graph-live', (e) => e.textContent.replace(/\u200B/g, ''));
const box = (tab, id) => tab.locator(node(id)).boundingBox();
const end = async (tab) => {
  assert.deepEqual([tab.errors, await tab.evaluate(() => window.faults ?? [])], [[], []]);
  await tab.close();
};
/** What is wrong in the drawing: text cut, nodes over each other, a line end off the border of its node. */
const faults = (tab) =>
  tab.evaluate(() => {
    const out = [];
    const all = [...document.querySelectorAll('.fs-graph-node')].map((el) => ({ id: el.dataset.id, el, r: el.getBoundingClientRect() }));
    for (const a of all) {
      if (a.el.scrollHeight > a.el.clientHeight || a.el.scrollWidth > a.el.clientWidth) out.push(`${a.id} is cut`);
      for (const b of all) if (a.id < b.id && a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) out.push(`${a.id} over ${b.id}`);
    }
    for (const p of document.querySelectorAll('.fs-graph-edges path[data-id]')) {
      const m = p.getScreenCTM(), n = p.getTotalLength();
      for (const at of [0, n]) {
        const q = p.getPointAtLength(at).matrixTransform(m);
        const near = all.some(({ r }) => q.x >= r.left - 1.1 && q.x <= r.right + 1.1 && q.y >= r.top - 1.1 && q.y <= r.bottom + 1.1);
        if (q.x > 0 && q.x < innerWidth && q.y > 0 && q.y < innerHeight && !near) out.push(`an end of ${p.dataset.id} is off its node`);
      }
    }
    return out;
  });

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html', 'graph.html?dir=rtl']) {
  test(`${page}: a node is as tall as its text from the first painted frame, and a longer text moves the others without moving the focused node`, { skip }, async () => {
    // Where node 1 and node 2 are in every frame the page paints.
    const tab = await open(`${page}${page.includes('?') ? '&' : '?'}layered&size=auto&long`, () => {
      window.seen = [];
      const look = () => {
        const [a, b] = [1, 2].map((id) => document.querySelector(`.fs-graph-node[data-id="${id}"]`)?.getBoundingClientRect());
        if (a && b) window.seen.push(`${Math.round(a.height)} ${Math.round(b.top)}`);
      };
      // The graph measures in a resize observer, just before the paint. A timer could look earlier, so this looks in the
      // round of observers after the graph's: one on a deeper element, made while the first round runs.
      const once = (el, run) => new ResizeObserver((_, o) => { o.disconnect(); run(); }).observe(el);
      const frame = () => {
        if (document.body) once(document.documentElement, () => once(document.body, look));
        if (!window.stopped) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    assert.deepEqual(await faults(tab), []);
    const [short, tall] = [await box(tab, 2), await box(tab, 1)];
    assert.ok(short.height < 44 && tall.height > short.height * 1.8, `${short.height} and ${tall.height}`);
    assert.equal(tall.width, 160);
    assert.equal(new Set(await tab.evaluate(() => window.seen)).size, 1, 'no frame had another size or place');

    await tab.evaluate(() => { window.stopped = true; window.graph.focusNode(6); });
    await frames(tab);
    const was = await box(tab, 6);
    const said = await status(tab);
    await tab.evaluate(() => {
      window.seen = [];
      const look = () => {
        window.seen.push(Math.round(document.querySelector('.fs-graph-node[data-id="6"]').getBoundingClientRect().top));
        if (window.seen.length < 6) requestAnimationFrame(() => setTimeout(look));
      };
      window.store.transact((d) => d.update(3, (r) => ({ ...r, title: 'Node 3 with words '.repeat(12) })));
      requestAnimationFrame(() => setTimeout(look));
    });
    await tab.waitForFunction(() => window.seen.length > 5);
    assert.ok((await box(tab, 3)).height > 100);
    assert.deepEqual([...new Set(await tab.evaluate(() => window.seen))], [Math.round(was.y)], 'the focused node stays where it is');
    assert.equal(Math.round((await box(tab, 6)).x), Math.round(was.x));
    assert.equal(await status(tab), said, 'nothing is announced');
    assert.deepEqual(await faults(tab), []);
    await end(tab);
  });
}

test('both sides automatic: as wide as the text up to the limit, and maxNodeSize cuts', { skip }, async () => {
  const tab = await open('graph.html?layered&size=both&long');
  assert.deepEqual(await faults(tab), []);
  const [short, long] = [await box(tab, 2), await box(tab, 1)];
  assert.ok(short.width < 100 && long.width <= 320 && long.width > 250, `${short.width} and ${long.width}`);
  await end(tab);
  const cut = await open('graph.html?layered&size=auto&long&most=40');
  assert.equal((await box(cut, 1)).height, 40);
  await cut.hover(node(1));
  assert.match(await cut.getAttribute(node(1), 'title'), /to be read whole$/, 'the rest is in the tooltip');
  await end(cut);
});

test('a size in the record wins, a resize gives one, and an open container is its own box', { skip }, async () => {
  const tab = await open('graph.html?size=auto&long&resize');
  const before = (await box(tab, 101)).height;
  await tab.evaluate(() => window.store.transact((d) => d.update(101, (r) => ({ ...r, w: 200, h: 90 }))));
  await frames(tab);
  assert.deepEqual([(await box(tab, 101)).width, (await box(tab, 101)).height], [200, 90]);
  await tab.focus(node(102));
  await tab.keyboard.press('r');
  await tab.keyboard.press('ArrowDown');
  await frames(tab);
  assert.equal((await box(tab, 102)).height, before + 10, 'from the measured size');
  await tab.keyboard.press('Escape');
  await frames(tab);
  assert.equal((await box(tab, 102)).height, before);
  await tab.keyboard.press('r');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => (({ w, h }) => [w, h])(window.store.get(102))), [160, before + 10]);
  await end(tab);

  const groups = await open('graph.html?layered&size=auto&long&groups&containers');
  const open1 = await box(groups, 2);
  assert.ok(open1.height > 200);
  await groups.focus(node(2));
  await groups.keyboard.press('Space');
  await frames(groups);
  assert.ok((await box(groups, 2)).height < 50);
  await groups.keyboard.press('Space');
  await frames(groups);
  assert.deepEqual(Object.values(await box(groups, 2)).slice(2), Object.values(open1).slice(2), 'open again as it was');
  await end(groups);
});

test('a view, a fit and a scroll to a node hold while nodes are measured, and a saved view comes back', { skip }, async () => {
  const tab = await open('graph.html?layered&size=auto&long&fit');
  const fits = () => tab.evaluate(() => { const r = document.querySelector('.fs-graph'); return [r.scrollWidth - r.clientWidth, r.scrollHeight - r.clientHeight]; });
  assert.deepEqual(await fits(), [0, 0]);
  await tab.evaluate(() => { window.graph.setView({ zoom: 1, x: 300, y: 200 }); });
  await frames(tab);
  const saved = await tab.evaluate(() => window.graph.getView());
  assert.deepEqual(saved, { zoom: 1, x: 300, y: 200 });
  const shown = () => tab.evaluate(() => [...document.querySelectorAll('.fs-graph-node')].map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.id, Math.round(r.x), Math.round(r.y)]; }).filter(([, x, y]) => x > 0 && y > 0 && x < 1280 && y < 720).sort());
  const was = await shown();
  await tab.evaluate((v) => { window.graph.setView({ zoom: 0.5, x: 0, y: 0 }); window.graph.setView(v); }, saved);
  await frames(tab);
  assert.deepEqual(await shown(), was);
  // Every step of a walk to nodes not drawn before ends with the node whole in view.
  for (const id of [299, 155, 9]) {
    await tab.evaluate((i) => window.graph.scrollToNode(i), id);
    await frames(tab);
    await frames(tab);
    const [b, r] = [await box(tab, id), await tab.locator('.fs-graph').boundingBox()];
    assert.ok(b.x >= r.x && b.y >= r.y && b.x + b.width <= r.x + r.width + 1 && b.y + b.height <= r.y + r.height + 1, `${id}`);
  }
  assert.deepEqual(await faults(tab), []);
  await end(tab);
});

for (const page of ['graph-output.html', 'graph-output.html?dir=rtl']) {
  test(`${page}: a picture has every node at its size, those never drawn too`, { skip }, async () => {
    const tab = await open(`${page}${page.includes('?') ? '&' : '?'}layered&size=auto&long`);
    const got = await tab.evaluate(async (font) => {
      const before = [...document.querySelectorAll('.fs-graph-node')].length;
      const { scene } = await window.output.draw(new Uint8Array(font), { paged: false });
      const figure = scene.items[0].items;
      return { before, after: document.querySelectorAll('.fs-graph-node').length, heights: figure.filter((i) => i.kind === 'rect').map((i) => i.height + i.strokeWidth), text: figure.filter((i) => i.kind === 'clip').map((c) => c.items.filter((t) => t.kind === 'text').map((t) => t.text).join(' ')) };
    }, FONT);
    const tall = (await box(tab, 1)).height, short = (await box(tab, 2)).height;
    assert.ok(got.before < 300, 'some nodes are not drawn');
    assert.equal(got.heights.length, 300);
    got.heights.forEach((h, i) => assert.ok(Math.abs(h - (i % 3 === 1 ? tall : short)) < 1 || (i % 3 === 1 && h > short * 1.8), `node ${i} is ${h} high`));
    got.text.forEach((t, i) => assert.ok(i % 3 !== 1 || t.replace(/\s+/g, ' ').endsWith('to be read whole'), t));
    await end(tab);
  });
}
