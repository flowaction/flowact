// The Graph's view as data, its filter, the selection box, and a move of several nodes, on the grid page: node i at
// x = (i % 100) * 240 and y = floor(i / 100) * 120, 160 x 48 each. The wrapper pages run the props that go through a
// setter. Builds the demo first. Needs Chrome for the touch check.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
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

async function open(page, options = {}) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US', ...options });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && errors.push(m.text()));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.graph && document.querySelector('.fs-graph-node'));
  await frames(tab);
  tab.errors = errors;
  return tab;
}

const view = (tab) => tab.evaluate(() => window.graph.getView());
const views = (tab) => tab.evaluate(() => window.views.slice());
const held = (tab) => tab.evaluate(() => [...window.graph.getSelection()]);
const status = (tab) => tab.$eval('.fs-graph-live', (e) => e.textContent);
const at = (tab, id) => tab.evaluate((i) => (({ x, y }) => [x, y])(window.store.get(i)), id);
/** The client point of the layout point (`x`, `y`). */
const point = (tab, x, y) =>
  tab.evaluate(([px, py]) => {
    const s = document.querySelector('.fs-graph-stage').getBoundingClientRect();
    const z = window.graph.getView().zoom;
    return [(document.dir === 'rtl' ? s.right - px * z : s.left + px * z), s.top + py * z];
  }, [x, y]);
/** Whether all of node `id` is in the scrollport. */
const inView = (tab, id) =>
  tab.evaluate((i) => {
    const n = document.querySelector(`.fs-graph-node[data-id="${i}"]`)?.getBoundingClientRect();
    const r = document.querySelector('.fs-graph').getBoundingClientRect();
    return !!n && n.left >= r.left && n.top >= r.top && n.right <= r.right && n.bottom <= r.bottom;
  }, id);
async function drag(tab, from, to) {
  await tab.mouse.move(...from);
  await tab.mouse.down();
  for (let k = 1; k <= 5; k++) await tab.mouse.move(from[0] + ((to[0] - from[0]) * k) / 5, from[1] + ((to[1] - from[1]) * k) / 5);
  await tab.mouse.up();
  await frames(tab);
}

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html', 'graph.html?dir=rtl']) {
  test(`${page}: the view is read, set, heard and followed, and filter hides nodes with their links`, { skip }, async () => {
    const tab = await open(page);
    assert.deepEqual(await view(tab), { zoom: 1, x: 0, y: 0 });
    assert.deepEqual(await views(tab), [], 'creating the graph reports no view');

    // Set and read back, the same numbers and no report.
    await tab.evaluate(() => window.demo.set({ view: { zoom: 0.5, x: 1200, y: 600 } }));
    await frames(tab);
    assert.deepEqual(await view(tab), { zoom: 0.5, x: 1200, y: 600 });
    assert.deepEqual(await views(tab), []);

    // A scroll of the user is heard. The app handing the reported view back, or its old one built again, moves nothing.
    await tab.evaluate(() => (document.querySelector('.fs-graph').scrollTop += 50));
    await frames(tab);
    const now = { zoom: 0.5, x: 1200, y: 700 };
    assert.deepEqual(await views(tab), [now]);
    await tab.evaluate(() => window.demo.set({ view: { ...window.views.at(-1) } }));
    await frames(tab);
    assert.deepEqual([await view(tab), (await views(tab)).length], [now, 1]);

    // Bringing a node into view keeps the zoom; fitting two nodes shows both.
    assert.equal(await tab.evaluate(() => window.graph.scrollToNode(5050)), true);
    await frames(tab);
    assert.ok(await inView(tab, 5050));
    assert.equal((await view(tab)).zoom, 0.5);
    assert.equal(await tab.evaluate(() => window.graph.scrollToNode('nobody')), false);
    await tab.evaluate(() => window.graph.fit([3030, 3233]));
    await frames(tab);
    assert.ok((await inView(tab, 3030)) && (await inView(tab, 3233)));
    assert.deepEqual((await views(tab)).at(-1), await view(tab), 'the app is told where a fit ended');
    assert.equal(await tab.evaluate(() => window.graph.focusNode(1)), true);
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), '1');

    // Odd nodes go, and each link with one: what is left are the vertical links between even nodes.
    await tab.evaluate(() => (window.graph.setSelection([1, 2]), window.demo.set({ filter: (n) => n.id % 2 === 0 })));
    await frames(tab);
    const drawn = await tab.$$eval('.fs-graph-node', (l) => l.map((n) => Number(n.dataset.id)));
    assert.ok(drawn.length > 2 && drawn.every((id) => id % 2 === 0), String(drawn));
    assert.deepEqual(await tab.$$eval('.fs-graph-edges g>path', (l) => [...new Set(l.map((p) => p.dataset.kind))]), ['up']);
    assert.deepEqual(await held(tab), [1, 2], 'a hidden node stays selected');
    assert.equal(await tab.evaluate(() => document.activeElement.className), 'fs-graph', 'the hidden node hands focus to the graph');
    assert.equal(await tab.evaluate(() => window.graph.scrollToNode(1)), false);
    await tab.evaluate(() => window.demo.set({ filter: undefined }));
    await frames(tab);
    assert.equal(await tab.evaluate(() => window.graph.scrollToNode(1)), true);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('a selection box, by mouse and by key, and one undo step for a move of several nodes', { skip }, async () => {
  for (const rtl of ['', '&dir=rtl']) {
    const tab = await open(`graph.html?box&lock=101${rtl}`);
    const p = (x, y) => point(tab, x, y);
    // Without Shift the drag pans; with it a box from the gap under row 1 up to the middle of node 0.
    await tab.keyboard.down('Shift');
    await drag(tab, await p(420, 190), await p(80, 24));
    await tab.keyboard.up('Shift');
    assert.deepEqual(await held(tab), [0, 1, 100, 101]);
    assert.equal(await status(tab), 'Selected, 4 in selection.');
    assert.equal(await tab.locator('.fs-graph-box').count(), 0);

    // Dragging one of them moves all but the locked one, in one undo step.
    await drag(tab, await p(80, 24), await p(110, 64));
    assert.deepEqual([await at(tab, 0), await at(tab, 1), await at(tab, 100), await at(tab, 101)], [[30, 40], [270, 40], [30, 160], [240, 120]]);
    assert.equal(await status(tab), 'Moved 3 nodes to 30, 40');
    assert.deepEqual(await held(tab), [0, 1, 100, 101], 'the drag keeps the selection');
    await tab.evaluate(() => window.store.undo());
    await frames(tab);
    assert.deepEqual([await at(tab, 0), await at(tab, 1), await at(tab, 100)], [[0, 0], [240, 0], [0, 120]]);
    assert.equal(await tab.evaluate(() => window.store.canUndo), false);

    // By key the same move, from a node of the selection. The arrow goes the way it points.
    await tab.evaluate(() => window.graph.focusNode(1));
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowDown');
    assert.equal(await tab.$$eval('.fs-graph-node[data-moving]', (l) => l.length), 3);
    await tab.keyboard.press('Enter');
    await frames(tab);
    assert.deepEqual([await at(tab, 0), await at(tab, 1), await at(tab, 100)], [[0, 10], [240, 10], [0, 130]]);

    // Ctrl/Cmd with Shift adds a box; Escape during one drops it; a click on one of several selects it alone.
    await tab.keyboard.down('Shift');
    await tab.keyboard.down('ControlOrMeta');
    await drag(tab, await p(470, 100), await p(490, 20));
    assert.deepEqual(await held(tab), [0, 1, 100, 101, 2]);
    await tab.keyboard.up('ControlOrMeta');
    await tab.mouse.move(...(await p(420, 190)));
    await tab.mouse.down();
    await tab.mouse.move(...(await p(300, 100)));
    assert.equal(await tab.$$eval('.fs-graph-box', (l) => l.length), 1);
    await tab.keyboard.press('Escape');
    await tab.mouse.up();
    await tab.keyboard.up('Shift');
    assert.deepEqual(await held(tab), [0, 1, 100, 101, 2]);
    await tab.mouse.click(...(await p(300, 30)));
    assert.deepEqual(await held(tab), [1]);

    // Every node and none, by key, and none by a press off the nodes.
    await tab.keyboard.press('ControlOrMeta+a');
    assert.equal((await held(tab)).length, 10000);
    await tab.keyboard.press('Escape');
    assert.deepEqual(await held(tab), []);
    await tab.evaluate(() => window.graph.setSelection([0, 1]));
    await tab.mouse.click(...(await p(200, 90)));
    assert.deepEqual(await held(tab), []);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('without boxSelection a Shift drag pans and Ctrl+A, Escape and a press off the nodes leave the selection', { skip }, async () => {
  const tab = await open('graph.html');
  await tab.evaluate(() => (window.graph.focusNode(1), window.graph.setSelection([0, 1])));
  await tab.keyboard.press('ControlOrMeta+a');
  await tab.keyboard.press('Escape');
  await tab.mouse.click(...(await point(tab, 200, 90)));
  await tab.keyboard.down('Shift');
  await drag(tab, await point(tab, 420, 190), await point(tab, 380, 170));
  await tab.keyboard.up('Shift');
  assert.deepEqual(await held(tab), [0, 1]);
  assert.deepEqual(await view(tab), { zoom: 1, x: 40, y: 20 });
  await tab.close();
});

test('a finger held off the nodes draws a box, and one that moves at once scrolls', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open('graph.html?box', { hasTouch: true });
  const cdp = await tab.context().newCDPSession(tab);
  const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 0 }] : [] });
  const [from, to] = [await point(tab, 420, 190), await point(tab, 300, 130)];
  const swipe = async (wait) => {
    await touch('touchStart', from);
    await tab.waitForTimeout(wait);
    for (let k = 1; k <= 6; k++) await touch('touchMove', [from[0] + ((to[0] - from[0]) * k) / 6, from[1] + ((to[1] - from[1]) * k) / 6]);
    await touch('touchEnd');
    await frames(tab);
  };
  await tab.evaluate(() => window.graph.setSelection([0]));
  await swipe(700);
  assert.deepEqual(await held(tab), [0, 101], 'the box adds to the selection');
  assert.deepEqual(await view(tab), { zoom: 1, x: 0, y: 0 }, 'and does not scroll');
  await swipe(0);
  assert.deepEqual(await held(tab), [0, 101]);
  assert.notDeepEqual(await view(tab), { zoom: 1, x: 0, y: 0 });
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html', 'graph.html?dir=rtl']) {
  test(`${page}: the minimap marks the part in view, and a press and a drag on it move the view`, { skip }, async () => {
    const tab = await open(`${page}${page.includes('?') ? '&' : '?'}minimap`);
    /** The marked part, as shares of the map's picture from its inline start. */
    const mark = () => tab.evaluate(() => {
      const s = document.querySelector('.fs-graph-minimap g').getBoundingClientRect(), r = document.querySelector('.fs-graph-minimap rect').getBoundingClientRect();
      const x = document.dir === 'rtl' ? s.right - r.right : r.left - s.left;
      return { x, y: r.top - s.top, width: s.width, height: s.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    });
    const first = await mark();
    assert.ok(Math.abs(first.x) < 2 && Math.abs(first.y) < 2, JSON.stringify(first));
    assert.equal(await tab.$eval('.fs-graph-minimap', (e) => e.closest('[aria-hidden=true]') === e && !e.querySelector('[tabindex]') && e.tabIndex < 0), true);

    // A press goes there: the middle of the picture is the middle of the graph.
    const box = await tab.$eval('.fs-graph-minimap svg', (e) => (({ x, y, width, height }) => ({ x, y, width, height }))(e.getBoundingClientRect()));
    await tab.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await frames(tab);
    const size = await tab.$eval('.fs-graph-stage', (e) => [e.offsetWidth, e.offsetHeight]);
    const there = await view(tab);
    const port = await tab.$eval('.fs-graph', (e) => [e.clientWidth, e.clientHeight]);
    assert.ok(Math.abs(there.x + port[0] / 2 - size[0] / 2) < 20 && Math.abs(there.y + port[1] / 2 - size[1] / 2) < 20, JSON.stringify({ there, size, port }));
    assert.ok((await views(tab)).length >= 1, 'the app hears the new view');

    // A drag of the marked part moves the view with it.
    const held = await mark(), dir = page.includes('rtl') ? -1 : 1;
    await drag(tab, [held.cx, held.cy], [held.cx + 10 * dir, held.cy + 5]);
    const after = await mark();
    assert.ok(Math.abs(after.x - held.x - 10) < 1.5 && Math.abs(after.y - held.y - 5) < 1.5, JSON.stringify({ held, after }));

    // The last node, focused by key, stands clear of the map at any zoom.
    for (const zoom of [1, 0.5]) {
      await tab.evaluate((z) => window.demo.set({ view: { zoom: z, x: 0, y: 0 } }), zoom);
      await tab.click('.fs-graph-node[data-id="1"]');
      await tab.keyboard.press('End');
      await frames(tab);
      const gap = await tab.evaluate(() => document.querySelector('.fs-graph-minimap').getBoundingClientRect().top - document.activeElement.getBoundingClientRect().bottom);
      assert.ok(gap >= 0, `at zoom ${zoom} the focused node is ${-gap} px under the map`);
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html', 'graph.html?dir=rtl']) {
  test(`${page}: a drag of an edge or a corner resizes the node in one undo step, within the least size and what canResize allows`, { skip }, async () => {
    const tab = await open(`${page}${page.includes('?') ? '&' : '?'}resize`);
    const ID = 102, dir = page.includes('rtl') ? -1 : 1;
    const record = () => tab.evaluate((i) => (({ x, y, w, h }) => ({ x, y, w, h }))(window.store.get(i)), ID);
    const was = await record();
    /** Hovers the node and gives a client point on its handle. */
    const grip = async (x, y) => {
      const b = await tab.$eval(`.fs-graph-node[data-id="${ID}"]`, (e) => (({ x, y, width, height }) => [x + width / 2, y + height / 2])(e.getBoundingClientRect()));
      await tab.mouse.move(...b);
      await frames(tab);
      // A quarter down a side, clear of the connect handle at its middle.
      return tab.$eval(`.fs-graph-resize>[data-x="${x}"][data-y="${y}"]`, (e, k) => (({ x, y, width, height }) => [x + width / 2, y + height * k])(e.getBoundingClientRect()), y ? 0.5 : 0.25);
    };
    const by = async (x, y, dx, dy) => {
      const from = await grip(x, y);
      await drag(tab, from, [from[0] + dx * dir, from[1] + dy]);
    };
    await by(1, 0, 40, 30);
    assert.deepEqual(await record(), { ...was, w: 200, h: 48 }, 'an edge changes one side');
    assert.match(await status(tab), /resized/i);
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), String(ID), 'the node has focus');
    await by(-1, -1, -20, -10);
    assert.deepEqual(await record(), { x: was.x - 20, y: was.y - 10, w: 220, h: 58 }, 'a start corner moves the node too');
    await tab.evaluate(() => window.store.undo());
    await frames(tab);
    assert.deepEqual(await record(), { ...was, w: 200, h: 48 }, 'one undo step');
    await by(-1, 0, 300, 0);
    assert.deepEqual(await record(), { x: was.x + 120, y: was.y, w: 80, h: 48 }, 'no smaller than minNodeSize');
    await by(1, 1, 400, 0);
    assert.equal((await record()).w, 80, 'canResize refused');
    assert.match(await status(tab), /not saved|refused/i);
    // Escape during a drag leaves the node.
    const from = await grip(1, 1);
    await tab.mouse.move(...from);
    await tab.mouse.down();
    await tab.mouse.move(from[0] + 30 * dir, from[1] + 30, { steps: 3 });
    await tab.keyboard.press('Escape');
    await tab.mouse.up();
    await frames(tab);
    assert.deepEqual(await record(), { x: was.x + 120, y: was.y, w: 80, h: 48 });
    // The same limits hold for the keys.
    await tab.keyboard.press('r');
    for (let k = 0; k < 5; k++) await tab.keyboard.press(dir < 0 ? 'ArrowRight' : 'ArrowLeft');
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    await frames(tab);
    assert.deepEqual(await record(), { x: was.x + 120, y: was.y, w: 80, h: 58 });
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('a finger drags the handle of the node it tapped, and a graph without the option has no handles', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open('graph.html?resize', { hasTouch: true, isMobile: true, viewport: { width: 800, height: 900 } });
  const cdp = await tab.context().newCDPSession(tab);
  const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
  await tab.tap('.fs-graph-node[data-id="101"]');
  await frames(tab);
  const from = await tab.$eval('.fs-graph-resize>[data-x="1"][data-y="1"]', (e) => (({ x, y, width, height }) => [x + width / 2, y + height / 2, width])(e.getBoundingClientRect()));
  assert.ok(from[2] >= 24, `the handle is ${from[2]} px`);
  await touch('touchStart', from);
  for (const k of [5, 15, 30]) await touch('touchMove', [from[0] + k, from[1] + k]);
  await touch('touchEnd');
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => (({ w, h }) => [w, h])(window.store.get(101))), [190, 78]);
  await tab.close();
  const plain = await open('graph.html');
  await plain.hover('.fs-graph-node[data-id="101"]');
  assert.equal(await plain.$$eval('.fs-graph-resize', (e) => e.length), 0);
  await plain.close();
});

for (const page of ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-svelte.html', 'graph-angular.html', 'graph.html?dir=rtl']) {
  test(`${page}: a link starts and ends at ports, by pointer and by keys, and is named with them`, { skip }, async () => {
    const tab = await open(`${page}${page.includes('?') ? '&' : '?'}ports`);
    const after = (id) => tab.evaluate((i) => window.store.get(i).after, id);
    const port = (id, name) => tab.evaluate(([i, n]) => {
      const dot = [...document.querySelectorAll('.fs-graph-port')].filter((e) => e.dataset.port === n)
        .map((e) => e.getBoundingClientRect()).map((r) => [r.x + r.width / 2, r.y + r.height / 2]);
      const b = document.querySelector(`.fs-graph-node[data-id="${i}"]`).getBoundingClientRect();
      return dot.find(([x, y]) => x >= b.left - 1 && x <= b.right + 1 && y >= b.top - 1 && y <= b.bottom + 1);
    }, [id, name]);
    const ends = (edge) => tab.evaluate((e) => {
      // From the drawing's own box: getScreenCTM() of WebKit leaves out the CSS transform that mirrors it in rtl.
      const p = document.querySelector(`.fs-graph-edges path[data-id="${e}"]`), m = p.ownerSVGElement.getScreenCTM().inverse().multiply(p.getScreenCTM()), n = p.getTotalLength();
      const r = p.ownerSVGElement.getBoundingClientRect(), rtl = getComputedStyle(p.ownerSVGElement).direction === 'rtl';
      return [p.getPointAtLength(0), p.getPointAtLength(n)].map((q) => [q.x * m.a + q.y * m.c + m.e, q.x * m.b + q.y * m.d + m.f])
        .map(([x, y]) => [rtl ? r.right - x : r.left + x, r.top + y]);
    }, edge);
    // An arrow head stops at the port's circle.
    const near = (a, b, why) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 6, `${why}: ${a} and ${b}`);

    // A drag from a port to a node's body takes the port nearest the drop.
    const body = await tab.$eval('.fs-graph-node[data-id="201"]', (e) => (({ x, y, width, height }) => [x + width * 0.7, y + height * 0.8])(e.getBoundingClientRect()));
    await drag(tab, await port(2, 'else'), page.includes('rtl') ? [2 * (await tab.$eval('.fs-graph-node[data-id="201"]', (e) => (({ x, width }) => x + width / 2)(e.getBoundingClientRect()))) - body[0], body[1]] : body);
    assert.deepEqual((await after(201)).at(-1), { source: 2, kind: 'up', sourcePort: 'else', targetPort: 'else' });
    const made = `201:${(await after(201)).length - 1}`;
    const [from, to] = await ends(made);
    near(from, await port(2, 'else'), 'the line starts at its port');
    near(to, await port(201, 'else'), 'and ends at its port');
    assert.match(await status(tab), /Saved Node 2, Else to Node 201, Else/);
    await tab.evaluate(() => window.store.undo());
    await frames(tab);
    assert.equal((await after(201)).length, 2, 'one undo step');

    // Onto a port.
    await drag(tab, await port(2, 'out'), await port(103, 'in'));
    assert.deepEqual((await after(103)).at(-1), { source: 2, kind: 'up', sourcePort: 'out', targetPort: 'in' });

    // By keys: O cycles the port of the source, then of the target.
    await tab.evaluate(() => window.graph.focusNode(3));
    await tab.keyboard.press('l');
    assert.match(await status(tab), /Connecting from Node 3$/);
    await tab.keyboard.press('o');
    await tab.keyboard.press('o');
    assert.match(await status(tab), /Connecting from Node 3, Out/);
    await tab.keyboard.press('ArrowDown');
    const first = await status(tab);
    assert.match(first, /Node 3, Out to Node 103, (In|Out|Else)/);
    await tab.keyboard.press('o');
    const said = await status(tab);
    assert.notEqual(said, first);
    assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-graph-port[data-target]').length), 2);
    await tab.keyboard.press('Enter');
    await frames(tab);
    const last = (await after(103)).at(-1);
    assert.equal(said, `Node 3, Out to Node 103, ${{ in: 'In', out: 'Out', else: 'Else' }[last.targetPort]}, up`);
    assert.equal(last.sourcePort, 'out');

    // A moved node keeps its links at its ports, while it moves too.
    const at = await tab.$eval('.fs-graph-node[data-id="102"]', (e) => (({ x, y, width, height }) => [x + width / 2, y + height / 2])(e.getBoundingClientRect()));
    await tab.mouse.move(...at);
    await tab.mouse.down();
    await tab.mouse.move(at[0] + 30, at[1] + 20, { steps: 3 });
    await frames(tab);
    near((await ends('102:0'))[1], await port(102, 'in'), 'during the move');
    await tab.mouse.up();
    await frames(tab);
    near((await ends('102:0'))[1], await port(102, 'in'), 'after it');
    assert.equal(await tab.$$eval('.fs-graph-handle', (e) => e.length), 0, 'the ports take the place of the connect handle');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}
