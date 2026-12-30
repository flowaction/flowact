// The graph view pages graph.html (10,000 nodes with position values) and graph.html?layered (300 nodes `layered`
// places): which nodes and edges are in the DOM, node template views created and destroyed, store changes, and the
// edge SVG layer. Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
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

async function open(query = '', page = 'graph.html') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}${query}`);
  await tab.waitForFunction(() => window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Whether nothing matches `sel`. A failing assert on an element handle walks Playwright's object graph for minutes. */
const none = async (tab, sel) => (await tab.$(sel)) === null;

/**
 * The drawn nodes and edges against the store: the node ids whose 160 x 48 box meets the scrollport grown by 400px on
 * each side, the edges whose two end boxes together meet the scrollport, and what the DOM holds.
 */
const census = (tab) =>
  tab.evaluate(() => {
    const root = document.querySelector('.fs-graph');
    const z = new DOMMatrix(getComputedStyle(root.querySelector('.fs-graph-stage')).transform).a;
    // From the inline start: CSSOM scrollLeft is negative leftward in rtl.
    const view = { x: Math.abs(root.scrollLeft) / z, y: root.scrollTop / z, w: root.clientWidth / z, h: root.clientHeight / z };
    const meets = (x0, y0, x1, y1, pad) => x0 < view.x + view.w + pad && x1 >= view.x - pad && y0 < view.y + view.h + pad && y1 >= view.y - pad;
    const box = (n) => [n.x, n.y, n.x + 160, n.y + 48];
    const want = [];
    let edgeBound = 0;
    for (const id of window.store.ids()) {
      const n = window.store.get(id);
      if (meets(...box(n), 400 / z)) want.push(String(id));
      for (const rel of n.after) {
        const s = window.store.get(rel.source);
        if (!s) continue;
        if (meets(Math.min(s.x, n.x), Math.min(s.y, n.y), Math.max(s.x, n.x) + 160, Math.max(s.y, n.y) + 48, 0)) edgeBound++;
      }
    }
    const nodes = [...root.querySelectorAll('.fs-graph-node')];
    return {
      want: want.sort().join(),
      ids: nodes.map((e) => e.dataset.id).sort().join(),
      nodes: nodes.length,
      paths: root.querySelectorAll('.fs-graph-edges path[d]').length,
      edgeBound,
      alive: window.log.created - window.log.destroyed,
      stale: nodes.filter((e) => e.textContent !== window.store.get(Number(e.dataset.id)).title).length,
    };
  });

test('10,000 nodes render DOM proportional to the viewport', { skip }, async () => {
  const tab = await open();
  assert.equal(await tab.evaluate(() => window.store.ids().length), 10_000);
  for (const [x, y] of [[0, 0], [12_000, 6_000], [23_000, 11_500]]) {
    await tab.$eval('.fs-graph', (e, [x, y]) => e.scrollTo(x, y), [x, y]);
    await frames(tab);
    const c = await census(tab);
    assert.equal(c.ids, c.want, `at ${x},${y}: the nodes in the scrollport and overscan, no other`);
    assert.ok(c.nodes > 0 && c.nodes < 200, `at ${x},${y}: ${c.nodes} node elements`);
    assert.ok(c.paths > 0 && c.paths <= c.edgeBound, `at ${x},${y}: ${c.paths} edge paths, at most the ${c.edgeBound} whose end boxes meet the scrollport`);
    assert.deepEqual([c.alive, c.stale], [c.nodes, 0], `at ${x},${y}: one template view per drawn node, each showing its record`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('every drawn edge segment is horizontal or vertical', { skip }, async () => {
  for (const query of ['', '?pert', '?pert&summaries', '?pert&axis=day&summaries', '?layered&groups&containers', '?layered&lanes']) {
    const tab = await open(query);
    // Zoomed out to the whole network, every edge of the smaller pages is drawn.
    if (query) await tab.evaluate(() => window.graph.fit());
    await frames(tab);
    const found = await tab.evaluate(() => {
      const bad = [];
      let segments = 0;
      for (const path of document.querySelectorAll('.fs-graph-edges path[data-id]')) {
        const pts = [...path.getAttribute('d').matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [+x, +y]);
        for (let k = 1; k < pts.length; k++, segments++) if (pts[k][0] !== pts[k - 1][0] && pts[k][1] !== pts[k - 1][1]) bad.push(path.dataset.id);
      }
      return { segments, bad: [...new Set(bad)].slice(0, 10) };
    });
    assert.ok(found.segments > 20, `${query || 'grid'}: ${found.segments} segments drawn`);
    assert.deepEqual(found.bad, [], `${query || 'grid'}: edges with a diagonal segment`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('edges are paths of one SVG layer with data-kind and a CSS marker-end arrow; nodes are HTML over it', { skip }, async () => {
  const tab = await open();
  const layer = await tab.evaluate(() => {
    const svg = document.querySelectorAll('.fs-graph svg');
    const paths = [...document.querySelectorAll('.fs-graph-edges path[data-id]')];
    const up = paths.filter((p) => p.dataset.kind === 'up');
    const marker = getComputedStyle(paths[0]).markerEnd;
    return {
      layers: svg.length,
      hidden: svg[0].getAttribute('aria-hidden'),
      kinds: [...new Set(paths.map((p) => p.getAttribute('data-kind')))].sort(),
      vertical: up.every((p) => /^M(\S+) \S+L\1 \S+$/.test(p.getAttribute('d'))),
      marker: /^url\("?#fs-graph\d+-arrow"?\)$/.test(marker) && document.querySelector(marker.slice(4, -1).replaceAll('"', '')) instanceof SVGMarkerElement,
      above: document.querySelector('.fs-graph-node').compareDocumentPosition(svg[0]) & Node.DOCUMENT_POSITION_PRECEDING,
    };
  });
  assert.deepEqual(layer, { layers: 1, hidden: 'true', kinds: [null, 'up'], vertical: true, marker: true, above: 2 });
  await tab.addStyleTag({ content: '.fs-graph-edges path[data-kind=up]{marker-end:none}' });
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-graph-edges path[data-kind=up]')].map((p) => getComputedStyle(p).markerEnd).every((m) => m === 'none')), true, 'consumer CSS removes the arrow of a kind');
  await tab.close();
});

test('store and edge writes redraw: an added node mounts, a removed one unmounts, a connect draws its edge; destroy leaves nothing', { skip }, async () => {
  const tab = await open();
  const step = async (run) => {
    await tab.evaluate(run);
    await frames(tab);
    return census(tab);
  };
  let c = await step(() => window.store.transact((d) => d.add({ id: 10_000, title: 'Added', x: 400, y: 60, after: [] })));
  assert.ok(c.ids.split(',').includes('10000'), 'the added node is drawn');
  assert.equal(await tab.$eval('.fs-graph-node[data-id="10000"]', (e) => e.textContent), 'Added');
  const paths = c.paths;
  c = await step(() => window.store.transact((d) => d.update(10_000, (n) => ({ ...n, title: 'Renamed', after: [{ source: 0 }] }))));
  assert.equal(await tab.$eval('.fs-graph-node[data-id="10000"]', (e) => e.textContent), 'Renamed', 'a changed record updates its view');
  assert.equal(c.paths, paths + 1, 'the new edge is drawn');
  const destroyed = await tab.evaluate(() => window.log.destroyed);
  c = await step(() => window.store.transact((d) => d.remove(1)));
  assert.ok(await none(tab, '.fs-graph-node[data-id="1"]'), 'the removed node is gone');
  assert.equal(await tab.evaluate(() => window.log.destroyed), destroyed + 1, 'its view is destroyed once');
  assert.deepEqual([c.alive, c.stale], [c.nodes, 0]);
  await tab.evaluate(() => window.demo.unmount());
  assert.deepEqual(await tab.evaluate(() => [document.querySelectorAll('.fs-graph').length, window.log.created - window.log.destroyed]), [0, 0]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('nodes without position values are placed by layered without overlap', { skip }, async () => {
  const tab = await open('?layered');
  const r = await tab.evaluate(() => {
    const boxes = [...document.querySelectorAll('.fs-graph-node')].map((e) => e.getBoundingClientRect());
    let overlaps = 0;
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) overlaps++;
    }
    return { nodes: boxes.length, overlaps, paths: document.querySelectorAll('.fs-graph-edges path[d]').length };
  });
  assert.ok(r.nodes > 10 && r.paths > 0, `${r.nodes} nodes and ${r.paths} edges drawn`);
  assert.equal(r.overlaps, 0);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a consumer node template draws its own shape in place of the default rectangle, focus ring included', { skip }, async () => {
  const look = (tab) =>
    tab.evaluate(() =>
      [...document.querySelectorAll('.fs-graph-node')].map((n) => {
        const s = getComputedStyle(n);
        return { kind: n.dataset.kind ?? null, border: s.borderTopWidth, background: s.backgroundColor, shape: n.querySelector('.shape')?.tagName ?? null };
      }),
    );
  const plain = await open();
  assert.deepEqual((await look(plain))[0], { kind: null, border: '1px', background: 'rgb(253, 253, 253)', shape: null }, 'the default node is a bordered card');
  await plain.close();

  const tab = await open('', 'graph-shapes.html');
  const SHAPE = { terminal: 'rect', process: 'rect', decision: 'polygon', io: 'polygon' };
  const nodes = await look(tab);
  assert.deepEqual(nodes.map((n) => n.kind).sort(), ['decision', 'decision', 'io', 'process', 'process', 'terminal', 'terminal']);
  for (const n of nodes) assert.deepEqual(n, { kind: n.kind, border: '0px', background: 'rgba(0, 0, 0, 0)', shape: SHAPE[n.kind] }, `${n.kind} shows only its template shape`);
  assert.equal(await tab.evaluate(() => window.log.created - window.log.destroyed), nodes.length, 'one template mount per drawn node');
  await tab.focus('.fs-graph');
  await tab.keyboard.press('Home');
  await frames(tab);
  const ring = await tab.evaluate(() => {
    const a = document.activeElement;
    return { kind: a.dataset.kind, outline: getComputedStyle(a).outlineStyle, stroke: getComputedStyle(a.querySelector('.shape')).stroke };
  });
  assert.deepEqual(ring, { kind: 'terminal', outline: 'none', stroke: 'rgb(107, 148, 215)' }, 'the focused node rings its shape, not its box');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** The focused element: a node's id, or an edge's two end node ids and its name, and whether it is in view. */
const focused = (tab) =>
  tab.evaluate(() => {
    const root = document.querySelector('.fs-graph');
    const a = document.activeElement;
    const o = root.getBoundingClientRect();
    const r = a.getBoundingClientRect();
    const inView = r.left >= o.left && r.top >= o.top && r.right <= o.left + root.clientWidth + root.clientLeft && r.bottom <= o.top + root.clientHeight + root.clientTop;
    if (a.classList.contains('fs-graph-node')) return { node: a.dataset.id, role: a.getAttribute('role'), inView };
    if (a.classList.contains('fs-graph-edge')) {
      const name = a.getAttribute('aria-label');
      return { edge: name.match(/^Node (\d+) to Node (\d+)/).slice(1).join('>'), name, role: a.getAttribute('role'), inView };
    }
    return { other: a.className };
  });

const PAGES = ['graph.html', 'graph-react.html', 'graph-vue.html', 'graph-angular.html', 'graph-svelte.html'];
/** graph.html's data and view in a right-to-left host, which draws the grid mirrored. */
const RTL = 'graph-rtl.html';
/** The key that reaches, on `page`, the node `key` reaches on graph.html. */
const mirrored = (page, key) => (page !== RTL ? key : key === 'ArrowLeft' ? 'ArrowRight' : key === 'ArrowRight' ? 'ArrowLeft' : key);
/** Scrolls the graph to `x`, `y` from its inline start. */
const scrollFromStart = (tab, x, y) => tab.$eval('.fs-graph', (e, [x, y]) => e.scrollTo(getComputedStyle(e).direction === 'rtl' ? -x : x, y), [x, y]);
/** The zoom, the live region text, and whether `el`'s box is inside the scrollport's client box. */
const zoomState = (tab, id) =>
  tab.evaluate((id) => {
    const root = document.querySelector('.fs-graph');
    const o = root.getBoundingClientRect();
    const left = o.left + root.clientLeft;
    const top = o.top + root.clientTop;
    const r = document.querySelector(`.fs-graph-node[data-id="${id}"]`)?.getBoundingClientRect();
    return {
      zoom: new DOMMatrix(getComputedStyle(root.querySelector('.fs-graph-stage')).transform).a,
      said: root.querySelector('[role=status]').textContent,
      inView: !!r && r.left >= left && r.top >= top && r.right <= left + root.clientWidth && r.bottom <= top + root.clientHeight,
      focused: document.activeElement?.dataset.id === id,
    };
  }, id);
const percent = (z) => `Zoom ${new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 0 }).format(z)}`;

for (const page of [...PAGES, RTL]) {
  test(`${page}: keyboard zoom keeps the focused node in view and announces the level`, { skip }, async () => {
    const tab = await open('', page);
    await scrollFromStart(tab, 12_000, 6_000);
    await frames(tab);
    // The node nearest the scrollport's top left corner takes focus, as a click would give it.
    const id = await tab.evaluate(() => {
      const o = document.querySelector('.fs-graph').getBoundingClientRect();
      const nodes = [...document.querySelectorAll('.fs-graph-node')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.left >= o.left + 150 && r.top >= o.top + 100;
      });
      const d = (e) => Math.hypot(e.getBoundingClientRect().left - o.left - 150, e.getBoundingClientRect().top - o.top - 100);
      const el = nodes.sort((a, b) => d(a) - d(b))[0];
      el.focus();
      return el.dataset.id;
    });
    let z = 1;
    for (const [key, factor] of [['+', 1.25], ['=', 1.25], ['+', 1.25], ['+', 1.25], ['-', 0.8], ['-', 0.8], ['-', 0.8], ['-', 0.8], ['-', 0.8], ['-', 0.8], ['-', 0.8]]) {
      await tab.keyboard.press(key);
      await frames(tab);
      z *= factor;
      const s = await zoomState(tab, id);
      assert.ok(Math.abs(s.zoom / z - 1) < 1e-5, `${key}: zoom ${s.zoom}, want ${z}`);
      assert.deepEqual([s.said, s.inView, s.focused], [percent(z), true, true], `${key} to ${percent(z)}: announced, the focused node in view and focused`);
      const c = await census(tab);
      assert.equal(c.ids, c.want, `at ${percent(z)}: the nodes in the scrollport and 400 screen px of overscan, no other`);
      assert.deepEqual([c.alive, c.stale], [c.nodes, 0], `at ${percent(z)}: one template view per drawn node`);
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test(`${page}: APG keyboard scenario moves between nodes by arrow keys, follows edges, and mounts a far node`, { skip }, async () => {
    const tab = await open('', page);
    // Grid node i is at column i % 100, row i / 100; it has edges from i - 1 and, of kind up, from i - 100.
    await tab.keyboard.press('Tab');
    assert.equal(await tab.evaluate(() => document.activeElement.className), 'fs-graph', 'Tab reaches the scrollport, the graph\'s one Tab stop');
    const steps = [
      ['ArrowRight', { node: '0', role: 'button', inView: true }, 'a key from the scrollport enters at the first node in view'],
      ['ArrowRight', { node: '1', role: 'button', inView: true }],
      ['ArrowDown', { node: '101', role: 'button', inView: true }],
      ['ArrowLeft', { node: '100', role: 'button', inView: true }],
      ['ArrowUp', { node: '0', role: 'button', inView: true }],
      ['ArrowUp', { node: '0', role: 'button', inView: true }, 'no node above: focus stays'],
      ['ArrowDown', { node: '100', role: 'button', inView: true }],
      ['ArrowRight', { node: '101', role: 'button', inView: true }],
      [']', { edge: '101>102', name: 'Node 101 to Node 102', role: 'button', inView: true }, '] focuses the first outgoing edge'],
      [']', { edge: '101>201', name: 'Node 101 to Node 201, up', role: 'button', inView: true }, 'again: the next outgoing edge'],
      [']', { edge: '101>102', name: 'Node 101 to Node 102', role: 'button', inView: true }, 'and around'],
      ['Escape', { node: '101', role: 'button', inView: true }, 'Escape returns to the node the edge was reached from'],
      ['[', { edge: '100>101', name: 'Node 100 to Node 101', role: 'button', inView: true }, '[ focuses the first incoming edge'],
      ['[', { edge: '1>101', name: 'Node 1 to Node 101, up', role: 'button', inView: true }],
      ['Enter', { node: '1', role: 'button', inView: true }, 'Enter on an incoming edge goes to its source'],
      [']', { edge: '1>2', name: 'Node 1 to Node 2', role: 'button', inView: true }],
      ['Enter', { node: '2', role: 'button', inView: true }, 'Enter on an outgoing edge goes to its target'],
      ['End', { node: '9999', role: 'button', inView: true }, 'End mounts the last node in reading order, far off screen, and scrolls it into view'],
      ['[', { edge: '9998>9999', name: 'Node 9998 to Node 9999', role: 'button', inView: true }],
      ['Escape', { node: '9999', role: 'button', inView: true }],
      ['Home', { node: '0', role: 'button', inView: true }, 'Home goes back to the first node'],
    ];
    for (const [key, want, why] of steps) {
      await tab.keyboard.press(mirrored(page, key));
      await frames(tab);
      assert.deepEqual(await focused(tab), want, `${key}: ${why ?? ''}`);
      const c = await census(tab);
      assert.deepEqual([c.alive, c.stale], [c.nodes, 0], `${key}: one template view per drawn node`);
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test(`${page}: after fit-to-view all nodes are inside the viewport`, { skip }, async () => {
    const tab = await open('', page);
    await scrollFromStart(tab, 12_000, 6_000);
    await tab.evaluate(() => window.graph.fit());
    await frames(tab);
    const r = await tab.evaluate(() => {
      const root = document.querySelector('.fs-graph');
      const o = root.getBoundingClientRect();
      const left = o.left + root.clientLeft;
      const top = o.top + root.clientTop;
      const outside = [...root.querySelectorAll('.fs-graph-node')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.left < left || r.top < top || r.right > left + root.clientWidth || r.bottom > top + root.clientHeight;
      }).length;
      return { drawn: root.querySelectorAll('.fs-graph-node').length, outside, scrolls: root.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight, said: root.querySelector('[role=status]').textContent };
    });
    assert.deepEqual(r, { drawn: 10_000, outside: 0, scrolls: false, said: r.said });
    assert.match(r.said, /^Zoom \d+%$/);
    const c = await census(tab);
    assert.deepEqual([c.alive, c.stale], [c.nodes, 0]);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('ctrl+wheel zooms around the pointer; a drag off the nodes pans', { skip }, async () => {
  const tab = await open();
  const at = () => tab.evaluate(() => {
    const root = document.querySelector('.fs-graph');
    return { x: root.scrollLeft, y: root.scrollTop, zoom: new DOMMatrix(getComputedStyle(root.querySelector('.fs-graph-stage')).transform).a };
  });
  const o = await tab.$eval('.fs-graph', (e) => e.getBoundingClientRect().toJSON());
  // Graph grid point 2,2 is the space between nodes at layout (440, 220) + (20, 20).
  await tab.mouse.move(o.x + 460, o.y + 240);
  await tab.keyboard.down('Control');
  await tab.mouse.wheel(0, -100);
  await tab.keyboard.up('Control');
  await frames(tab);
  const w = await at();
  assert.equal(w.zoom, 2);
  assert.deepEqual([Math.round(460 * 2 - w.x), Math.round(240 * 2 - w.y)], [460, 240], 'the layout point under the pointer stays under it');
  await tab.mouse.down();
  await tab.mouse.move(o.x + 360, o.y + 190, { steps: 5 });
  await tab.mouse.up();
  await frames(tab);
  const p = await at();
  assert.deepEqual([Math.round(p.x - w.x), Math.round(p.y - w.y)], [100, 50], 'dragging left and up by 100, 50 scrolls right and down by as much');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('axe finds no serious or critical violation after a keyboard zoom, with an edge focused', { skip }, async () => {
  const tab = await open();
  await tab.focus('.fs-graph');
  await tab.keyboard.press('-');
  await frames(tab);
  assert.equal(await tab.$eval('.fs-graph [role=status]', (e) => e.textContent.replaceAll('\u200B', '')), 'Zoom 80%');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press(']');
  assert.equal((await focused(tab)).edge, '0>1');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});

test(`${RTL}: the first node is drawn in view at the inline start, and each arrow key reaches the node drawn on its side`, { skip }, async () => {
  const tab = await open('', RTL);
  const at = (id) => tab.evaluate((id) => {
    const root = document.querySelector('.fs-graph');
    const o = root.getBoundingClientRect();
    const r = document.querySelector(`.fs-graph-node[data-id="${id}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, fromStart: o.left + root.clientLeft + root.clientWidth - r.right, inView: r.left >= o.left + root.clientLeft && r.right <= o.left + root.clientLeft + root.clientWidth };
  }, id);
  const first = await at(0);
  assert.deepEqual([first.fromStart, first.inView], [0, true], 'node 0, at layout x 0, touches the scrollport\'s right edge');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ArrowLeft');
  assert.equal((await focused(tab)).node, '0');
  // Each key's step on screen: x grows rightward, y downward.
  for (const [key, id, dx, dy] of [['ArrowLeft', '1', -1, 0], ['ArrowDown', '101', 0, 1], ['ArrowRight', '100', 1, 0], ['ArrowUp', '0', 0, -1]]) {
    const from = await at((await focused(tab)).node);
    await tab.keyboard.press(key);
    await frames(tab);
    assert.equal((await focused(tab)).node, id, key);
    const to = await at(id);
    const sign = (v) => (v > 0.5 ? 1 : v < -0.5 ? -1 : 0);
    assert.deepEqual([sign(to.x - from.x), sign(to.y - from.y)], [dx, dy], `${key}: node ${id} is drawn on that side`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test(`${RTL}: ctrl+wheel keeps the point under the pointer`, { skip }, async () => {
  const tab = await open('', RTL);
  const center = () => nodeCenter(tab, 1);
  const c = await center();
  await tab.mouse.move(c.x, c.y);
  await tab.keyboard.down('Control');
  await tab.mouse.wheel(0, -100);
  await tab.keyboard.up('Control');
  await frames(tab);
  assert.equal(await tab.$eval('.fs-graph [role=status]', (e) => e.textContent.replaceAll('\u200B', '')), 'Zoom 200%');
  const z = await center();
  assert.ok(Math.abs(z.x - c.x) < 1 && Math.abs(z.y - c.y) < 1, `node 1's center stays under the pointer: ${z.x},${z.y} vs ${c.x},${c.y}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test(`${RTL}: axe finds no serious or critical violation with an edge focused and in connect mode`, { skip }, async () => {
  const tab = await open('', RTL);
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const serious = () => tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press(']');
  assert.equal((await focused(tab)).edge, '0>1');
  assert.deepEqual(await serious(), [], 'edge focused');
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('l');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await said(tab), 'Node 0 to Node 1, up');
  assert.deepEqual(await serious(), [], 'connect mode');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('every node and edge is reachable by keyboard', { skip }, async () => {
  const tab = await open('?layered');
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  // A walk from Home over the key graph: each node reached is left by every arrow key, and by ] and [ through each of
  // its edges in turn, Enter crossing each edge. Keys go to the focused element as the browser would send them.
  const r = await tab.evaluate(() => {
    const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
    const at = (id) => document.querySelector(`.fs-graph-node[data-id="${id}"]`).focus();
    const edgeOf = (a) => a.getAttribute('aria-label').match(/^Node (\d+) to Node (\d+)$/).slice(1).join('>');
    document.querySelector('.fs-graph').focus();
    press('Home');
    const nodes = new Set([document.activeElement.dataset.id]);
    const edges = new Set();
    const queue = [...nodes];
    const reach = () => {
      const id = document.activeElement.dataset.id;
      if (id !== undefined && !nodes.has(id)) nodes.add(id), queue.push(id);
    };
    while (queue.length) {
      const id = queue.shift();
      for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End']) at(id), press(key), reach();
      for (const dir of [']', '[']) {
        for (let k = 1; ; k++) {
          at(id);
          for (let i = 0; i < k; i++) press(dir);
          if (!document.activeElement.classList.contains('fs-graph-edge')) break;
          const e = edgeOf(document.activeElement);
          if (edges.has(`${dir}${e}`)) break;
          edges.add(`${dir}${e}`);
          press('Enter');
          reach();
        }
      }
    }
    const want = new Set();
    for (const id of window.store.ids()) for (const rel of window.store.get(id).after) want.add(`${rel.source}>${id}`);
    const got = new Set([...edges].map((e) => e.slice(1)));
    return { nodes: nodes.size, all: window.store.ids().length, edges: got.size, missing: [...want].filter((e) => !got.has(e)).length, want: want.size };
  });
  assert.deepEqual(r, { nodes: r.all, all: 300, edges: r.want, missing: 0, want: 270 });
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** Every record by id, to diff the store before and after an edit. */
const records = (tab) => tab.evaluate(() => Object.fromEntries(window.store.ids().map((id) => [id, window.store.get(id)])));
/** The `id.key` pairs whose value differs between two `records` results. */
const diff = (a, b) => {
  const out = [];
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    for (const k of new Set([...Object.keys(a[id] ?? {}), ...Object.keys(b[id] ?? {})])) if (JSON.stringify(a[id]?.[k]) !== JSON.stringify(b[id]?.[k])) out.push(`${id}.${k}`);
  }
  return out;
};
/** Counts store transactions from now on. */
const countWrites = (tab) => tab.evaluate(() => {
  window.writes = 0;
  window.store.subscribe(() => window.writes++);
});
const said = (tab) => tab.$eval('.fs-graph [role=status]', (e) => e.textContent.replaceAll('\u200B', ''));
/** Drags from `from` to `to`, client points, in steps, as a mouse would. */
async function dragTo(tab, from, to) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  await tab.mouse.up();
  await frames(tab);
}
/** The client point of node `id`'s center, and of its connect handle once the pointer is over it. */
const nodeCenter = (tab, id) => tab.$eval(`.fs-graph-node[data-id="${id}"]`, (e) => {
  const r = e.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
async function handleOf(tab, id) {
  const c = await nodeCenter(tab, id);
  await tab.mouse.move(c.x, c.y);
  return tab.$eval('.fs-graph-handle', (e) => {
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
}

for (const page of [...PAGES, RTL]) {
  test(`${page}: keyboard connect, kind and delete each save one write to the edge field only`, { skip }, async () => {
    const tab = await open('', page);
    await countWrites(tab);
    const start = await records(tab);
    let last = start;
    await tab.keyboard.press('Tab');
    await tab.keyboard.press(mirrored(page, 'ArrowRight'));
    // Demo kinds are ['up', 'next']; grid node 101 has edges from 100 and, of kind up, from 1.
    const steps = [
      ['l', { node: '0' }, 'Connecting from Node 0', []],
      ['ArrowRight', { node: '1' }, 'Node 0 to Node 1, up', [], 'an arrow chooses the target; focus follows it'],
      ['ArrowDown', { node: '101' }, 'Node 0 to Node 101, up', []],
      ['k', { node: '101' }, 'Node 0 to Node 101, next', [], 'K moves the pending kind'],
      ['Enter', { node: '0' }, 'Saved Node 0 to Node 101, next', ['101.after'], 'Enter connects; focus returns to the source'],
      [']', { edge: '0>1' }, 'Saved Node 0 to Node 101, next', []],
      [']', { edge: '0>100' }, 'Saved Node 0 to Node 101, next', []],
      [']', { edge: '0>101' }, 'Saved Node 0 to Node 101, next', [], 'the new edge is reachable by keyboard'],
      ['k', { edge: '0>101' }, 'Saved Node 0 to Node 101, up', ['101.after'], 'K on an edge saves the next kind'],
      ['Delete', { node: '0' }, 'Deleted Node 0 to Node 101, up', ['101.after'], 'Delete removes the edge; focus goes to the node it was reached from'],
      ['l', { node: '0' }, 'Connecting from Node 0', []],
      ['ArrowRight', { node: '1' }, 'Node 0 to Node 1, up', []],
      ['Escape', { node: '0' }, 'Connection cancelled', [], 'Escape cancels and returns to the source'],
    ];
    for (const [key, want, announced, changed, why] of steps) {
      await tab.keyboard.press(mirrored(page, key));
      await frames(tab);
      const f = await focused(tab);
      assert.deepEqual('node' in want ? { node: f.node } : { edge: f.edge }, want, `${key}: ${why ?? ''}`);
      assert.equal(await said(tab), announced, `${key}: announced`);
      const now = await records(tab);
      assert.deepEqual(diff(last, now), changed, `${key}: the fields the step wrote`);
      last = now;
    }
    assert.equal(await tab.evaluate(() => window.writes), 3, 'connect, kind and delete are one transaction each');
    assert.deepEqual(diff(start, last), [], 'connect, kind change and delete leave the records as they were');
    assert.equal(await tab.evaluate(() => (window.store.undo(), window.store.undo(), window.store.get(101).after.length)), 3, 'two undos take back the delete and the kind change');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test(`${page}: a drag from the node handle connects with the first kind; a duplicate drop is refused and marked`, { skip }, async () => {
    const tab = await open('', page);
    await countWrites(tab);
    const start = await records(tab);
    await dragTo(tab, await handleOf(tab, 0), await nodeCenter(tab, 101));
    assert.equal(await said(tab), 'Saved Node 0 to Node 101, up');
    const once = await records(tab);
    assert.deepEqual(diff(start, once), ['101.after']);
    assert.deepEqual(once[101].after.at(-1), { source: 0, kind: 'up' }, 'the drop adds one entry with the first kind');
    // Node 100 already waits on node 0 with kind up.
    await dragTo(tab, await handleOf(tab, 0), await nodeCenter(tab, 100));
    assert.equal(await said(tab), 'Not saved, that edge already exists: Node 0 to Node 100, up');
    assert.equal(await tab.$eval('.fs-graph-node[data-id="100"]', (e) => e.hasAttribute('data-refused')), true, 'the refused drop target is marked');
    const c = await nodeCenter(tab, 0);
    await dragTo(tab, await handleOf(tab, 0), { x: c.x + (page === RTL ? -200 : 200), y: c.y + 60 });
    assert.equal(await said(tab), 'Connection cancelled', 'a drop off the nodes cancels');
    assert.equal(await tab.evaluate(() => window.writes), 1);
    assert.deepEqual(diff(once, await records(tab)), []);
    assert.ok(await none(tab, '.fs-graph-edges line'), 'no preview is left');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('a beforeCommit refusal writes nothing and is announced, by keyboard and by drag', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.store.beforeCommit(() => {
    throw new Error('refused by the consumer');
  }));
  await countWrites(tab);
  const start = await records(tab);
  await tab.keyboard.press('Tab');
  for (const key of ['ArrowRight', 'l', 'ArrowRight', 'ArrowDown', 'Enter']) await tab.keyboard.press(key);
  await frames(tab);
  assert.equal(await said(tab), 'Not saved, the change was refused: Node 0 to Node 101, up');
  assert.equal((await focused(tab)).node, '0', 'focus stays where the gesture started');
  await tab.keyboard.press(']');
  await tab.keyboard.press('Delete');
  await frames(tab);
  assert.equal(await said(tab), 'Not saved, the change was refused: Node 0 to Node 1');
  assert.equal((await focused(tab)).edge, '0>1', 'a refused delete keeps the edge focused');
  await tab.keyboard.press('k');
  await frames(tab);
  assert.equal(await said(tab), 'Not saved, the change was refused: Node 0 to Node 1, up');
  await dragTo(tab, await handleOf(tab, 1), await nodeCenter(tab, 102));
  assert.equal(await said(tab), 'Not saved, the change was refused: Node 1 to Node 102, up');
  assert.equal(await tab.$eval('.fs-graph-node[data-id="102"]', (e) => e.hasAttribute('data-refused')), true);
  assert.equal(await tab.evaluate(() => window.writes), 0, 'no transaction');
  assert.deepEqual(diff(start, await records(tab)), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

const gestureLeft = (tab) => tab.evaluate(() => [!!document.querySelector('.fs-graph-edges line'), document.querySelectorAll('[data-target]').length]);

test('Escape during a pointer drag cancels without page errors', { skip }, async () => {
  const tab = await open();
  await countWrites(tab);
  const start = await records(tab);
  const from = await handleOf(tab, 0);
  const to = await nodeCenter(tab, 101);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  await tab.keyboard.press('Escape');
  await frames(tab);
  assert.equal(await said(tab), 'Connection cancelled');
  assert.deepEqual(await gestureLeft(tab), [false, 0], 'no preview and no marked target after Escape');
  await tab.mouse.move(to.x + 100, to.y + 40, { steps: 8 });
  await tab.mouse.up();
  await frames(tab);
  assert.deepEqual(tab.errors, [], 'moves and the release after the cancel throw nothing');
  assert.equal(await tab.evaluate(() => window.writes), 0);
  assert.deepEqual(diff(start, await records(tab)), []);
  await dragTo(tab, await handleOf(tab, 0), await nodeCenter(tab, 101));
  assert.equal(await said(tab), 'Saved Node 0 to Node 101, up', 'the next drag connects');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a store write during a pointer drag leaves the drop working and no preview behind', { skip }, async () => {
  const tab = await open();
  await countWrites(tab);
  const from = await handleOf(tab, 0);
  const to = await nodeCenter(tab, 101);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(to.x, to.y, { steps: 4 });
  await tab.evaluate(() => window.store.transact((d) => d.update(2, (n) => ({ ...n, title: 'Node 2 renamed' }))));
  await frames(tab);
  const written = await records(tab);
  const other = await nodeCenter(tab, 1);
  await tab.$eval('.fs-graph', (root, p) => root.dispatchEvent(new PointerEvent('pointermove', { pointerId: 7, clientX: p.x, clientY: p.y, bubbles: true })), other);
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('[data-target]')].map((e) => e.dataset.id)), ['101'], "a second pointer's move does not steer the drag");
  await tab.mouse.move(to.x + 2, to.y + 2, { steps: 4 });
  await tab.mouse.up();
  await frames(tab);
  // The write kept both ends, so the gesture goes on and the drop saves; only a write removing an end cancels it.
  assert.equal(await said(tab), 'Saved Node 0 to Node 101, up');
  assert.deepEqual(diff(written, await records(tab)), ['101.after'], 'the drop writes the edge field only');
  assert.equal(await tab.evaluate(() => window.writes), 2, 'the outside write and the connect');
  assert.deepEqual(await gestureLeft(tab), [false, 0]);
  const c = await nodeCenter(tab, 1);
  const again = await handleOf(tab, 0);
  await tab.mouse.move(again.x, again.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x, c.y, { steps: 4 });
  await tab.evaluate(() => window.store.transact((d) => d.remove(0)));
  await frames(tab);
  assert.equal(await said(tab), 'Connection cancelled', 'a write removing the source ends the gesture and says so');
  assert.deepEqual(await gestureLeft(tab), [false, 0]);
  await tab.mouse.move(c.x + 2, c.y + 2, { steps: 4 });
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.writes), 3, 'the release after the cancel writes nothing');
  await dragTo(tab, await handleOf(tab, 1), await nodeCenter(tab, 102));
  assert.equal(await said(tab), 'Saved Node 1 to Node 102, up', 'a drag from the reused handle connects once');
  assert.equal(await tab.evaluate(() => window.writes), 4);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a press on another node during keyboard connect makes it the pending target; focus leaving cancels', { skip }, async () => {
  const tab = await open();
  await tab.keyboard.press('Tab');
  for (const key of ['ArrowRight', 'l']) await tab.keyboard.press(key);
  const c = await nodeCenter(tab, 101);
  await tab.mouse.click(c.x, c.y);
  await frames(tab);
  assert.equal(await said(tab), 'Node 0 to Node 101, up');
  assert.equal(await tab.$eval('.fs-graph-node[data-id="101"]', (e) => e.hasAttribute('data-target')), true);
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal(await said(tab), 'Saved Node 0 to Node 101, up');
  await tab.keyboard.press('l');
  await tab.keyboard.press('ArrowRight');
  await tab.evaluate(() => document.activeElement.blur());
  await frames(tab);
  assert.equal(await said(tab), 'Connection cancelled', 'focus leaving the nodes ends keyboard connect and says so');
  assert.deepEqual(await gestureLeft(tab), [false, 0]);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a focused edge the store removes, or whose list id moves to another edge, hands focus to the node it came from', { skip }, async () => {
  const tab = await open();
  await tab.keyboard.press('Tab');
  for (const key of ['ArrowRight', 'ArrowDown', 'ArrowRight', ']']) await tab.keyboard.press(key);
  assert.equal((await focused(tab)).edge, '101>102');
  await tab.evaluate(() => window.store.transact((d) => d.update(102, (n) => ({ ...n, after: n.after.filter((r) => r.source !== 101) }))));
  await frames(tab);
  assert.equal((await focused(tab)).node, '101', 'the removed edge gives focus back to node 101');
  await tab.keyboard.press('[');
  assert.equal((await focused(tab)).edge, '100>101');
  // Edge 101:0 is 100 -> 101; removing that entry gives id 101:0 to the edge from 1.
  await tab.evaluate(() => window.store.transact((d) => d.update(101, (n) => ({ ...n, after: n.after.slice(1) }))));
  await frames(tab);
  assert.equal((await focused(tab)).node, '101', 'an id now naming another edge is not kept as focus');
  await tab.keyboard.press('[');
  assert.deepEqual((await focused(tab)).edge, '1>101', 'keys work again from the node');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a press on an edge path focuses that edge; axe passes in connect mode, and Shift+Tab ends it', { skip }, async () => {
  const tab = await open();
  // Grid nodes 0 and 1 are 160 x 48 at x 0 and 240: their edge runs along y 24 from x 160 to 240.
  const o = await tab.$eval('.fs-graph', (e) => e.getBoundingClientRect().toJSON());
  await tab.mouse.click(o.x + 200, o.y + 24);
  await frames(tab);
  assert.deepEqual(await focused(tab), { edge: '0>1', name: 'Node 0 to Node 1', role: 'button', inView: true });
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('l');
  await tab.keyboard.press('ArrowDown');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.keyboard.press('Shift+Tab');
  assert.deepEqual(await tab.evaluate(() => [document.activeElement.className, !!document.querySelector('.fs-graph-edges line')]), ['fs-graph', false], 'Shift+Tab goes to the root and ends connect mode');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a keyboard connect on the layered page keeps the chains it did not join in place', { skip }, async () => {
  const tab = await open('?layered');
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  const boxes = () => tab.evaluate(() => Object.fromEntries([...document.querySelectorAll('.fs-graph-node')].map((e) => [e.dataset.id, `${e.style.left},${e.style.top}`])));
  const before = await boxes();
  await tab.focus('.fs-graph');
  for (const key of ['Home', 'l', 'ArrowRight', 'Enter']) await tab.keyboard.press(key);
  await frames(tab);
  const text = await said(tab);
  const [, a, b] = text.match(/^Saved Node (\d+) to Node (\d+)/);
  const joined = new Set([Math.floor(a / 10), Math.floor(b / 10)]);
  assert.equal(joined.size, 2, `${text}: two chains joined`);
  const after = await boxes();
  const moved = Object.keys(before).filter((id) => !joined.has(Math.floor(id / 10)) && before[id] !== after[id]);
  assert.deepEqual([Object.keys(before).length, moved], [300, []], 'no node of the other 28 chains moves');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

const box = (tab, id) => tab.$eval(`.fs-graph-node[data-id="${id}"]`, (e) => `${e.style.left},${e.style.top}`);

test('a node moves by keyboard and by drag, each one write to the position field only; undo puts it back', { skip }, async () => {
  const tab = await open();
  await countWrites(tab);
  const start = await records(tab);
  let last = start;
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ArrowRight');
  const steps = [
    ['Enter', 'Moving Node 0, 0, 0', []],
    ['ArrowRight', 'Moving Node 0, 10, 0', []],
    ['ArrowRight', 'Moving Node 0, 20, 0', []],
    ['ArrowDown', 'Moving Node 0, 20, 10', [], 'the node is drawn where it goes before any write'],
    ['Enter', 'Moved Node 0 to 20, 10', ['0.x', '0.y'], 'Enter saves the position field alone'],
    ['Enter', 'Moving Node 0, 20, 10', []],
    ['ArrowLeft', 'Moving Node 0, 10, 10', []],
    ['Escape', 'Move cancelled', [], 'Escape writes nothing'],
  ];
  for (const [key, announced, changed, why] of steps) {
    await tab.keyboard.press(key);
    await frames(tab);
    assert.equal(await said(tab), announced, `${key}: ${why ?? ''}`);
    assert.equal((await focused(tab)).node, '0', `${key}: focus stays on the node`);
    const now = await records(tab);
    assert.deepEqual(diff(last, now), changed, `${key}: the fields the step wrote`);
    last = now;
  }
  assert.equal(await box(tab, 0), '20px,10px', 'a cancelled move puts the node back where it was saved');
  // Grid node 101 is at 240, 120.
  const c = await nodeCenter(tab, 101);
  await dragTo(tab, c, { x: c.x + 50, y: c.y + 30 });
  assert.equal(await said(tab), 'Moved Node 101 to 290, 150');
  assert.deepEqual(diff(last, await records(tab)), ['101.x', '101.y'], 'a drag writes the position field alone');
  assert.equal(await box(tab, 101), '290px,150px');
  const d = await tab.$eval('.fs-graph-edges path[data-id="101:0"]', (p) => p.getAttribute('d'));
  assert.equal(d, 'M160 144L225 144L225 174L290 174', 'the edge from node 100 leaves its right side, turns halfway and enters the moved node\'s left side');
  last = await records(tab);
  const n = await nodeCenter(tab, 102);
  await tab.mouse.click(n.x, n.y);
  await frames(tab);
  assert.equal((await focused(tab)).node, '102', 'a press without a drag focuses the node');
  await tab.mouse.move(n.x, n.y);
  await tab.mouse.down();
  await tab.mouse.move(n.x + 80, n.y + 40, { steps: 8 });
  await tab.keyboard.press('Escape');
  await tab.mouse.move(n.x + 120, n.y + 60, { steps: 4 });
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await said(tab), 'Move cancelled', 'Escape cancels a drag; the moves and release after it do nothing');
  assert.equal(await box(tab, 102), '480px,120px');
  assert.deepEqual(diff(last, await records(tab)), []);
  assert.equal(await tab.evaluate(() => window.writes), 2, 'one transaction per saved move');
  await tab.evaluate(() => (window.store.undo(), window.store.undo()));
  assert.deepEqual(diff(start, await records(tab)), [], 'two undos take back both moves');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

for (const [query, name] of [
  ['?pert', 'nodes without a position field are not draggable'],
  ['?pert&axis=day', 'on the PERT time axis, whose position field writes nothing, nodes are not draggable'],
]) {
  test(name, { skip }, async () => {
    const tab = await open(query);
    await countWrites(tab);
    const start = await records(tab);
    const id = await tab.$eval('.fs-graph-node', (e) => e.dataset.id);
    const was = await box(tab, id);
    const c = await nodeCenter(tab, id);
    const quiet = await said(tab);
    await tab.mouse.move(c.x, c.y);
    await tab.mouse.down();
    await tab.mouse.move(c.x + 80, c.y + 40, { steps: 8 });
    assert.deepEqual([await box(tab, id), await none(tab, '[data-moving]')], [was, true], 'mid-drag the node has not moved');
    await tab.mouse.up();
    await frames(tab);
    assert.equal(await box(tab, id), was, 'the node stays where the layout put it');
    assert.equal(await said(tab), quiet, 'the drop announces nothing');
    for (const key of ['Enter', 'ArrowRight', 'Enter']) {
      await tab.keyboard.press(key);
      await frames(tab);
      assert.doesNotMatch(await said(tab), /Mov/, `${key}: no move starts or runs`);
      assert.ok(await none(tab, '[data-moving]'), `${key}: no node is moving`);
    }
    assert.equal(await tab.evaluate(() => window.writes), 0);
    assert.deepEqual(diff(start, await records(tab)), []);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

test('on an RTL page a move goes the way the key or pointer goes and saves the LTR diff', { skip }, async () => {
  const tab = await open('?dir=rtl');
  await countWrites(tab);
  const start = await records(tab);
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('Home');
  const left = () => tab.$eval('.fs-graph-node[data-id="0"]', (e) => e.getBoundingClientRect().left);
  const was = await left();
  for (const key of ['Enter', 'ArrowLeft']) await tab.keyboard.press(key);
  await frames(tab);
  assert.equal(await left(), was - 10, 'ArrowLeft draws the node 10px to the left');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal(await said(tab), 'Moved Node 0 to 10, 0', 'the saved x is the LTR value, as ArrowRight saves on an LTR page');
  assert.deepEqual(diff(start, await records(tab)), ['0.x']);
  const mid = await records(tab);
  const c = await nodeCenter(tab, 101);
  await dragTo(tab, c, { x: c.x - 50, y: c.y });
  assert.equal(await said(tab), 'Moved Node 101 to 290, 120', 'a drag 50px left saves x + 50, as a drag right does on an LTR page');
  assert.deepEqual(diff(mid, await records(tab)), ['101.x']);
  assert.equal(await tab.evaluate(() => window.writes), 2);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a drag on the layered page fixes the dropped node and keeps the chains it did not touch in place', { skip }, async () => {
  const tab = await open('?layered');
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  await countWrites(tab);
  const start = await records(tab);
  const boxes = () => tab.evaluate(() => Object.fromEntries([...document.querySelectorAll('.fs-graph-node')].map((e) => [e.dataset.id, `${e.style.left},${e.style.top}`])));
  const before = await boxes();
  const c = await nodeCenter(tab, 15);
  const root = await tab.$eval('.fs-graph', (e) => e.getBoundingClientRect().bottom);
  await dragTo(tab, c, { x: c.x, y: root - 40 });
  assert.match(await said(tab), /^Moved Node 15 to /);
  assert.deepEqual(diff(start, await records(tab)), ['15.x', '15.y'], 'the dropped node gets a position value, nothing else is written');
  const after = await boxes();
  const p = await tab.evaluate(() => window.store.get(15));
  assert.equal(after[15], `${p.x}px,${p.y}px`, 'the node is drawn at its saved position');
  const moved = Object.keys(before).filter((id) => Math.floor(id / 10) !== 1 && before[id] !== after[id]);
  assert.deepEqual([Object.keys(after).length, moved], [300, []], 'no node of the other 29 chains moves');
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/**
 * Node 0's box, the write count and the records after a press on node 0 jumped out of the graph and was released there.
 * Leaving with the button held, the root takes the capture; Chrome sends the jump to the page before that, Firefox to
 * the root after it, so there the jump drags and the release saves node 0's position. Either way the release ends it.
 */
async function releasedOutside(tab, start) {
  const released = { box: await box(tab, 0), writes: await tab.evaluate(() => window.writes), records: await records(tab) };
  assert.ok(released.writes <= 1, 'the release writes at most once');
  assert.deepEqual(diff(start, released.records).filter((k) => !['0.x', '0.y'].includes(k)), [], 'and only the position of node 0');
  return released;
}

test('a press released outside the graph ends there; hovering back with no button held moves nothing', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => Object.assign(document.querySelector('.fs-graph').style, { width: '600px', height: '400px', flex: 'none' }));
  await frames(tab);
  await countWrites(tab);
  const start = await records(tab);
  const right = await tab.$eval('.fs-graph', (e) => e.getBoundingClientRect().right);
  const c = await nodeCenter(tab, 0);
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(right + 40, c.y, { steps: 1 });
  await tab.mouse.up();
  await frames(tab);
  const released = await releasedOutside(tab, start);
  await tab.mouse.move(c.x + 200, c.y + 150, { steps: 5 });
  await frames(tab);
  assert.ok(await none(tab, '[data-moving]'), 'the node does not follow a pointer with no button held');
  assert.equal(await box(tab, 0), released.box);
  await tab.mouse.click(c.x + 200, c.y + 150);
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.writes), released.writes, 'the next click writes nothing');
  assert.deepEqual(diff(released.records, await records(tab)), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a press released outside the graph ends there; a later press outside dragged across the graph moves nothing', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => Object.assign(document.querySelector('.fs-graph').style, { width: '600px', height: '400px', flex: 'none' }));
  await frames(tab);
  await countWrites(tab);
  const start = await records(tab);
  const right = await tab.$eval('.fs-graph', (e) => e.getBoundingClientRect().right);
  const c = await nodeCenter(tab, 0);
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(right + 40, c.y, { steps: 1 });
  await tab.mouse.up();
  await frames(tab);
  const released = await releasedOutside(tab, start);
  await tab.mouse.move(right + 60, c.y + 20, { steps: 1 });
  await tab.mouse.down();
  await tab.mouse.move(c.x + 200, c.y + 150, { steps: 6 });
  await frames(tab);
  assert.ok(await none(tab, '[data-moving]'), 'a drag pressed outside the graph does not move the node');
  assert.equal(await box(tab, 0), released.box);
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.writes), released.writes, 'its release over the graph writes nothing');
  assert.deepEqual(diff(released.records, await records(tab)), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a press released on a node template that stops its events ends there; a later drag out and back moves nothing', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => Object.assign(document.querySelector('.fs-graph').style, { width: '600px', height: '400px', flex: 'none' }));
  await frames(tab);
  await tab.$eval('.fs-graph-node[data-id="0"]', (node) => {
    const widget = node.appendChild(document.createElement('span'));
    Object.assign(widget.style, { position: 'absolute', right: '0', top: '0', width: '50%', height: '100%' });
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) widget.addEventListener(type, (e) => e.stopPropagation());
  });
  await countWrites(tab);
  const start = await records(tab);
  const right = await tab.$eval('.fs-graph', (e) => e.getBoundingClientRect().right);
  const c = await nodeCenter(tab, 0);
  await tab.mouse.move(c.x - 40, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x + 40, c.y, { steps: 1 });
  await tab.mouse.up();
  await tab.mouse.down();
  await tab.mouse.move(right + 40, c.y, { steps: 1 });
  await tab.mouse.move(c.x + 200, c.y + 150, { steps: 6 });
  await frames(tab);
  assert.ok(await none(tab, '[data-moving]'), 'a drag pressed on the template does not move the node');
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.writes), 0, 'its release over the graph writes nothing');
  assert.deepEqual(diff(start, await records(tab)), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a focused node, or a moving one, that the store removes hands focus to the graph root', { skip }, async () => {
  const tab = await open();
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ArrowRight');
  await tab.evaluate(() => window.store.transact((d) => d.remove(0)));
  await frames(tab);
  assert.deepEqual(await focused(tab), { other: 'fs-graph' }, 'focus is on the root, not the page body');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  const id = (await focused(tab)).node;
  await tab.evaluate((id) => window.store.transact((d) => d.remove(Number(id))), id);
  await frames(tab);
  assert.equal(await said(tab), 'Move cancelled');
  assert.deepEqual(await focused(tab), { other: 'fs-graph' });
  assert.ok(await none(tab, '[data-moving]'));
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** The zoom of the stage. */
// Rounded: Firefox keeps a computed transform in single precision, so 0.1 reads 0.10000000149.
const zoomOf = (tab) => tab.$eval('.fs-graph-stage', (e) => Math.round(new DOMMatrix(getComputedStyle(e).transform).a * 1e6) / 1e6);

test('a second pointer neither pans nor moves the node dragged by the first', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open();
  await countWrites(tab);
  const start = await records(tab);
  // A consumer that pans by touch in script, so the touch reaches the view rather than the browser's scroll.
  await tab.$eval('.fs-graph', (e) => (e.style.touchAction = 'none'));
  const cdp = await tab.context().newCDPSession(tab);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 0 }] });
  const scroll = () => tab.$eval('.fs-graph', (e) => [e.scrollLeft, e.scrollTop]);
  const o = await tab.$eval('.fs-graph', (e) => e.getBoundingClientRect().toJSON());
  // Grid node 101 is at 240, 120; layout point 200, 300 lies between nodes and edges.
  const c = await nodeCenter(tab, 101);
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x + 50, c.y + 30, { steps: 5 });
  const p = { x: o.x + 200, y: o.y + 300 };
  await touch('touchStart', p.x, p.y);
  for (let i = 1; i <= 5; i++) await touch('touchMove', p.x - 20 * i, p.y - 10 * i);
  await frames(tab);
  assert.deepEqual(await scroll(), [100, 50], 'the touch pans by its own moves');
  await tab.mouse.move(c.x + 60, c.y + 40, { steps: 2 });
  await frames(tab);
  assert.deepEqual(await scroll(), [100, 50], 'the mouse dragging the node does not pan');
  const n = await nodeCenter(tab, 101);
  assert.deepEqual([Math.round(n.x - c.x), Math.round(n.y - c.y)], [60, 40], 'the node stays under the mouse');
  await touch('touchEnd');
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await said(tab), 'Moved Node 101 to 400, 210', 'the drop saves the layout point under the mouse');
  assert.deepEqual(diff(start, await records(tab)), ['101.x', '101.y']);
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a touch drag on a node pans by default; with touch-action none from consumer CSS it moves the node and saves where it is let go', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open();
  await countWrites(tab);
  const start = await records(tab);
  const cdp = await tab.context().newCDPSession(tab);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 0 }] });
  const scroll = () => tab.$eval('.fs-graph', (e) => [e.scrollLeft, e.scrollTop]);
  const drag = async (id, dx, dy) => {
    const c = await nodeCenter(tab, id);
    await touch('touchStart', c.x, c.y);
    for (let i = 1; i <= 6; i++) await touch('touchMove', c.x + (dx * i) / 6, c.y + (dy * i) / 6);
    await frames(tab);
    return c;
  };
  // Default: the browser takes the touch as a scroll, and the cancelled press writes nothing. The finger rests before
  // it lifts so the scroll does not fling on, and the test waits for the scroll to settle.
  await drag(101, -60, -30);
  await tab.waitForTimeout(200);
  await touch('touchEnd');
  await tab.waitForFunction(() => new Promise((r) => {
    const e = document.querySelector('.fs-graph');
    const at = [e.scrollLeft, e.scrollTop].join();
    setTimeout(() => r([e.scrollLeft, e.scrollTop].join() === at), 200);
  }));
  // The browser may lock a touch scroll to one axis.
  const panned = await scroll();
  assert.ok(panned[0] > 30 || panned[1] > 15, `the touch scrolls the scrollport: ${panned}`);
  assert.equal(await tab.evaluate(() => window.writes), 0);
  // A consumer that moves nodes by touch turns the browser's touch scroll off on them.
  await tab.addStyleTag({ content: '.fs-graph-node{touch-action:none}' });
  const c = await drag(101, 60, 30);
  const n = await nodeCenter(tab, 101);
  assert.deepEqual([Math.round(n.x - c.x), Math.round(n.y - c.y)], [60, 30], 'the node follows the finger');
  assert.deepEqual(await scroll(), panned, 'the drag does not pan');
  await touch('touchEnd');
  await frames(tab);
  assert.match(await said(tab), /^Moved Node 101 to /);
  assert.deepEqual(diff(start, await records(tab)), ['101.x', '101.y']);
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a wheel scroll during a node drag keeps the node under the pointer', { skip }, async () => {
  const tab = await open();
  await countWrites(tab);
  const c = await nodeCenter(tab, 101);
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x + 50, c.y + 30, { steps: 5 });
  await tab.mouse.wheel(0, 120);
  await tab.waitForFunction(() => document.querySelector('.fs-graph').scrollTop === 120);
  await frames(tab);
  const n = await nodeCenter(tab, 101);
  assert.deepEqual([Math.round(n.x - c.x), Math.round(n.y - c.y)], [50, 30], 'the node stays under the pointer as the graph scrolls');
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await said(tab), 'Moved Node 101 to 290, 270', 'the drop saves the layout point under the pointer');
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a pending press under 4 px leaves the pressed node\'s edge paths as drawn', { skip }, async () => {
  const tab = await open('?layered');
  // An edge from node 3 to node 5 of the first chain, two layers long beside node 4, which layered draws with a bend.
  await tab.evaluate(() => window.store.transact((d) => d.update(5, (r) => ({ ...r, after: [...r.after, { source: 3 }] }))));
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  const start = await records(tab);
  const edgesOf5 = () => tab.evaluate(() => Object.fromEntries([...document.querySelectorAll('.fs-graph-edges path')].filter((p) => /^[56]:/.test(p.dataset.id)).map((p) => [p.dataset.id, p.getAttribute('d')])));
  const was = await edgesOf5();
  assert.ok(was['5:1'].split('L').length > 2, `the edge from node 3 bends: ${was['5:1']}`);
  const c = await nodeCenter(tab, 5);
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x + 2, c.y + 1);
  // A redraw while the press is pending: another user's write.
  await tab.evaluate(() => window.store.transact((d) => d.update(0, (r) => ({ ...r, title: 'Zero' }))));
  await frames(tab);
  assert.ok(await none(tab, '[data-moving]'));
  assert.deepEqual(await edgesOf5(), was, 'the edges keep the layout\'s paths');
  await tab.mouse.up();
  await frames(tab);
  assert.deepEqual(diff(start, await records(tab)), ['0.title'], 'the press writes nothing');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('L during a pending pointer press starts no connect', { skip }, async () => {
  const tab = await open();
  await countWrites(tab);
  const start = await records(tab);
  const c = await nodeCenter(tab, 101);
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x + 2, c.y + 1);
  await tab.keyboard.press('l');
  await tab.keyboard.press('F2');
  await frames(tab);
  assert.ok(await none(tab, '.fs-graph-edges line'), 'no connect preview');
  assert.ok(await none(tab, 'dialog'), 'no editor opens over the pending press');
  await tab.mouse.move(c.x + 50, c.y + 30, { steps: 5 });
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await said(tab), 'Moved Node 101 to 290, 150', 'the press goes on as a drag');
  assert.ok(await none(tab, '.fs-graph-edges line'), 'no connect left after the drop');
  assert.deepEqual(diff(start, await records(tab)), ['101.x', '101.y']);
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a pending press stays a press across a wheel scroll; a drag after one moves the node by the pointer\'s own travel', { skip }, async () => {
  const tab = await open();
  await countWrites(tab);
  const press = async (dx, dy) => {
    const c = await nodeCenter(tab, 301);
    const top = await tab.$eval('.fs-graph', (e) => e.scrollTop);
    await tab.mouse.move(c.x, c.y);
    await tab.mouse.down();
    await tab.mouse.wheel(0, 120);
    await tab.waitForFunction((t) => document.querySelector('.fs-graph').scrollTop === t, top + 120);
    await tab.mouse.move(c.x + dx, c.y + dy, { steps: 5 });
    await frames(tab);
  };
  await press(1, 0);
  assert.ok(await none(tab, '[data-moving]'), 'a scroll under the press is no drag');
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.writes), 0, 'the release saves nothing');
  // Grid node 301 is at 240, 360: after two wheel scrolls it is still clear of the edge band where a held drag scrolls.
  await press(50, 30);
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await said(tab), 'Moved Node 301 to 290, 390', 'the drag moves the node by the pointer\'s 50, 30, not the scroll');
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('after a release the page never received, a press outside dragged across the graph moves nothing', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open();
  await tab.evaluate(() => Object.assign(document.querySelector('.fs-graph').style, { width: '600px', height: '400px', flex: 'none' }));
  await frames(tab);
  await countWrites(tab);
  const start = await records(tab);
  const cdp = await tab.context().newCDPSession(tab);
  /** A CDP mouse event with the primary button held, or a release, so a press can go without its release. */
  const mouse = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const right = await tab.$eval('.fs-graph', (e) => e.getBoundingClientRect().right);
  const c = await nodeCenter(tab, 0);
  await tab.mouse.move(c.x, c.y);
  await mouse('mousePressed', c.x, c.y);
  // No release reaches the page, as when an OS dialog takes the input; the next press is outside the graph.
  await mouse('mousePressed', right + 60, c.y + 20);
  for (let i = 1; i <= 6; i++) await mouse('mouseMoved', right + 60 + ((c.x + 200 - right - 60) * i) / 6, c.y + 20 + (130 * i) / 6);
  await frames(tab);
  assert.ok(await none(tab, '[data-moving]'), 'the drag pressed outside the graph does not move the node');
  assert.equal(await box(tab, 0), '0px,0px');
  await mouse('mouseReleased', c.x + 200, c.y + 150);
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.writes), 0, 'its release over the graph writes nothing');
  assert.deepEqual(diff(start, await records(tab)), []);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a positioned node with a self loop keeps its loop while dragged', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.store.transact((d) => d.update(101, (r) => ({ ...r, after: [...r.after, { source: 101 }] }))));
  await frames(tab);
  const loop = () => tab.$eval('.fs-graph-edges path[data-id="101:2"]', (p) => {
    const b = p.getBBox();
    return { points: p.getAttribute('d').split(/[ML]/).length - 1, x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) };
  });
  const was = await loop();
  assert.ok(was.points > 2 && was.width > 0 && was.height > 0, `a loop is drawn: ${JSON.stringify(was)}`);
  const c = await nodeCenter(tab, 101);
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x + 50, c.y + 30, { steps: 5 });
  await frames(tab);
  assert.deepEqual(await loop(), { ...was, x: was.x + 50, y: was.y + 30 }, 'mid-drag the loop goes with the node, same shape');
  await tab.mouse.up();
  await frames(tab);
  assert.deepEqual(await loop(), { ...was, x: was.x + 50, y: was.y + 30 }, 'after the drop the loop is drawn at the saved position');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('fit: the graph fits its box on the first draw and on a resize, until the user zooms', { skip }, async () => {
  /** The nodes outside the scrollport, the scroll range the fit leaves, and the zoom. */
  const state = (tab) =>
    tab.evaluate(() => {
      const root = document.querySelector('.fs-graph');
      const o = root.getBoundingClientRect();
      const [left, top] = [o.left + root.clientLeft, o.top + root.clientTop];
      return {
        outside: [...root.querySelectorAll('.fs-graph-node')].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.left < left || r.top < top || r.right > left + root.clientWidth || r.bottom > top + root.clientHeight;
        }).length,
        drawn: root.querySelectorAll('.fs-graph-node').length,
        scrolls: root.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight,
        zoom: new DOMMatrix(getComputedStyle(root.querySelector('.fs-graph-stage')).transform).a,
      };
    });
  const late = await open('?layered&fit&late');
  assert.equal((await state(late)).drawn, 0, 'the page starts with no records');
  await late.evaluate(() => window.arrive());
  await frames(late);
  const loaded = await state(late);
  assert.deepEqual([loaded.drawn, loaded.outside, loaded.scrolls], [300, 0, false], 'records that load after the view are fitted too');
  await late.close();

  const tab = await open('?layered&fit');
  const first = await state(tab);
  assert.deepEqual([first.drawn, first.outside, first.scrolls], [300, 0, false], 'the first draw fits every node, with no scroll range left');
  assert.ok(first.zoom < 1, `the fit zoomed out, to ${first.zoom}`);

  await tab.setViewportSize({ width: 700, height: 520 });
  await frames(tab);
  const smaller = await state(tab);
  assert.deepEqual([smaller.drawn, smaller.outside, smaller.scrolls], [300, 0, false], 'a smaller box fits again');
  assert.ok(smaller.zoom < first.zoom, `the smaller box zoomed further out, ${smaller.zoom} from ${first.zoom}`);

  // A user who zooms is looking at something: the next resize leaves their view alone.
  await tab.focus('.fs-graph');
  await tab.keyboard.press('+');
  await frames(tab);
  const zoomed = (await state(tab)).zoom;
  assert.ok(zoomed > smaller.zoom, 'the key zoomed in');
  await tab.setViewportSize({ width: 1000, height: 650 });
  await frames(tab);
  assert.equal((await state(tab)).zoom, zoomed, 'and the resize keeps that zoom');
  assert.deepEqual(tab.errors, []);
  await tab.close();

  const off = await open('?layered');
  const plain = await state(off);
  assert.deepEqual([plain.zoom, plain.scrolls], [1, true], 'without the option the first draw is unchanged');
  assert.ok(plain.outside > 0, 'and the graph runs off the box');
  assert.deepEqual(off.errors, []);
  await off.close();
});

test('a node text too long for its box is cut with an ellipsis, in the title and the name whole', { skip }, async () => {
  const LONG = 'Director of Platform Engineering and Developer Experience, EMEA';
  const tab = await open('?layered');
  const at = '.fs-graph-node[data-id="1"]';
  const read = () =>
    tab.$eval(at, (el) => ({ box: [el.clientWidth, el.clientHeight], content: [el.scrollWidth, el.scrollHeight], title: el.getAttribute('title'), name: el.textContent, ellipsis: getComputedStyle(el).textOverflow }));
  const hover = async (sel) => {
    const b = await tab.locator(sel).boundingBox();
    await tab.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await frames(tab);
  };
  await tab.evaluate((long) => window.store.transact((d) => d.update(1, (r) => ({ ...r, title: long }))), LONG);
  await frames(tab);
  await hover(at);
  const cut = await read();
  assert.equal(cut.name, LONG, 'the whole text is the node\'s accessible name');
  assert.equal(cut.title, LONG, 'and its tooltip');
  assert.equal(cut.ellipsis, 'ellipsis', 'the box ends the line with an ellipsis');
  assert.equal(cut.content[1], cut.box[1], `one line, not lines cut in half by the box: ${cut.content[1]} in ${cut.box[1]}`);
  assert.ok(cut.content[0] > cut.box[0], 'with more text than the line shows');
  await hover('.fs-graph-node[data-id="2"]');
  assert.equal(await tab.$eval('.fs-graph-node[data-id="2"]', (el) => el.getAttribute('title')), null, 'a node its box holds has no tooltip');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('fit() in a zero-size root keeps the zoom', { skip }, async () => {
  const tab = await open();
  const quiet = await said(tab);
  await tab.evaluate(() => {
    const host = document.getElementById('root');
    host.style.display = 'none';
    window.graph.fit();
    host.style.display = '';
  });
  await frames(tab);
  assert.equal(await zoomOf(tab), 1, 'a hidden root has no size to fit');
  assert.equal(await said(tab), quiet, 'nothing is announced');
  assert.ok((await census(tab)).nodes > 0, 'the nodes in view are drawn once the root shows');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('fit() on a detached graph changes neither zoom nor scroll', { skip }, async () => {
  const tab = await open();
  const quiet = await said(tab);
  const range = () => tab.$eval('.fs-graph', (e) => [e.scrollWidth, e.scrollHeight]);
  const was = await range();
  await tab.evaluate(() => {
    const host = document.getElementById('root');
    const [parent, next] = [host.parentNode, host.nextSibling];
    host.remove();
    window.graph.fit();
    parent.insertBefore(host, next);
  });
  await frames(tab);
  assert.equal(await said(tab), quiet, 'nothing is announced');
  assert.equal(await zoomOf(tab), 1, 'a detached root has no size to fit');
  assert.deepEqual(await range(), was, 'the scroll range stays');
  await tab.$eval('.fs-graph', (e) => e.scrollTo(400, 300));
  await frames(tab);
  const c = await census(tab);
  assert.ok(c.nodes > 0, 'the nodes in view are drawn once the root is back');
  assert.equal(c.ids, c.want);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('ctrl+wheel with deltaMode 1 zooms as far as the same distance in pixels', { skip }, async () => {
  const tab = await open();
  /** Dispatches one ctrl+wheel over the scrollport and returns how far it multiplied the zoom. */
  const wheel = (init) => tab.evaluate((init) => {
    const root = document.querySelector('.fs-graph');
    const stage = root.querySelector('.fs-graph-stage');
    const z = () => new DOMMatrix(getComputedStyle(stage).transform).a;
    const was = z();
    const o = root.getBoundingClientRect();
    root.dispatchEvent(new WheelEvent('wheel', { ...init, ctrlKey: true, clientX: o.x + 200, clientY: o.y + 200, bubbles: true, cancelable: true }));
    return z() / was;
  }, init);
  const height = await tab.$eval('.fs-graph', (e) => e.clientHeight);
  const px = await wheel({ deltaY: -48 });
  assert.ok(Math.abs(px - 2 ** 0.48) < 1e-4, `48 px zooms by 2^0.48: ${px}`);
  const line = await wheel({ deltaY: -3, deltaMode: 1 });
  assert.ok(Math.abs(line - px) < 1e-4, `3 lines (16 px each) zoom as far as 48 px: ${line}`);
  const page = await wheel({ deltaY: -0.05, deltaMode: 2 });
  assert.ok(Math.abs(page - 2 ** ((0.05 * height) / 100)) < 1e-4, `deltaMode 2 is a scrollport height per page: ${page}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('zoom stops at 400% and at 10%, by key and by ctrl+wheel', { skip }, async () => {
  const tab = await open('?layered');
  await tab.focus('.fs-graph');
  const zoomBy = async (key, times) => {
    for (let i = 0; i < times; i++) await tab.keyboard.press(key);
    await frames(tab);
    return [await zoomOf(tab), await said(tab)];
  };
  assert.deepEqual(await zoomBy('+', 7), [4, 'Zoom 400%'], 'seven presses pass 1.25^7 = 4.77 and stop at 4');
  assert.deepEqual(await zoomBy('+', 1), [4, 'Zoom 400%'], 'another stays at 4');
  assert.deepEqual(await zoomBy('-', 17), [0.1, 'Zoom 10%'], '4 x 0.8^17 = 0.09 stops at 0.1');
  assert.deepEqual(await zoomBy('-', 1), [0.1, 'Zoom 10%'], 'another stays at 0.1');
  const wheel = (deltaY) => tab.evaluate((deltaY) => {
    const root = document.querySelector('.fs-graph');
    const o = root.getBoundingClientRect();
    root.dispatchEvent(new WheelEvent('wheel', { deltaY, ctrlKey: true, clientX: o.x + 200, clientY: o.y + 200, bubbles: true, cancelable: true }));
  }, deltaY);
  await wheel(-1000);
  assert.deepEqual([await zoomOf(tab), await said(tab)], [4, 'Zoom 400%'], 'ctrl+wheel 2^10 times in stops at 4');
  await wheel(1000);
  assert.deepEqual([await zoomOf(tab), await said(tab)], [0.1, 'Zoom 10%'], 'and 2^10 times out at 0.1');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('keys typed into an input in a node template\'s shadow root stay in the input', { skip }, async () => {
  const tab = await open();
  await countWrites(tab);
  await tab.evaluate(() => {
    const host = document.createElement('span');
    host.attachShadow({ mode: 'open' }).innerHTML = '<input aria-label="Note">';
    document.querySelector('.fs-graph-node[data-id="101"]').append(host);
    host.shadowRoot.querySelector('input').focus();
  });
  const quiet = await said(tab);
  // The keydown's target is the shadow host, a span; only its composed path starts at the input.
  for (const key of ['+', '-', 'n', 'l', 'r', ']', 'ArrowRight', 'Home', 'End', 'Enter', 'F2']) await tab.keyboard.press(key);
  await frames(tab);
  const s = await tab.evaluate(() => {
    const host = document.querySelector('.fs-graph-node[data-id="101"] > span');
    const input = host.shadowRoot.querySelector('input');
    return { value: input.value, focused: document.activeElement === host && host.shadowRoot.activeElement === input };
  });
  assert.deepEqual(s, { value: '+-nlr]', focused: true }, 'the input takes every key and keeps focus');
  assert.equal(await zoomOf(tab), 1, 'no zoom');
  assert.equal(await said(tab), quiet, 'nothing announced');
  for (const sel of ['dialog', '[data-moving]', '.fs-graph-edges line', '.fs-graph-edge']) assert.ok(await none(tab, sel), `no ${sel}`);
  assert.equal(await tab.evaluate(() => window.writes), 0);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a focused edge keeps its element, name and both ends across scrolls that change the node window', { skip }, async () => {
  const tab = await open();
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press(']');
  assert.equal((await focused(tab)).edge, '0>1');
  const held = () => tab.evaluate(() => {
    const a = document.activeElement;
    return { edge: a.classList.contains('fs-graph-edge') && a.isConnected, name: a.getAttribute('aria-label'), ends: ['0', '1'].map((id) => !!document.querySelector(`.fs-graph-node[data-id="${id}"]`)) };
  });
  for (const [x, y] of [[6_000, 3_000], [12_000, 6_000], [0, 0]]) {
    await scrollFromStart(tab, x, y);
    await frames(tab);
    const c = await census(tab);
    const want = c.want.split(',');
    if (x) assert.ok(!want.includes('0') && !want.includes('1'), `at ${x},${y}: the window has moved off both ends`);
    assert.deepEqual(c.ids.split(',').sort(), [...new Set([...want, '0', '1'])].sort(), `at ${x},${y}: the window's nodes and the two ends`);
    assert.deepEqual(await held(), { edge: true, name: 'Node 0 to Node 1', ends: [true, true] }, `at ${x},${y}: the edge element keeps focus and its name`);
  }
  await tab.keyboard.press('Enter');
  assert.equal((await focused(tab)).node, '1', 'Enter still follows the edge');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a node drag under zoom and scroll saves the same diff on the LTR and the RTL page', { skip }, async () => {
  const saved = [];
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    await countWrites(tab);
    const start = await records(tab);
    await tab.focus('.fs-graph');
    await tab.keyboard.press('+');
    await scrollFromStart(tab, 200, 100);
    await frames(tab);
    assert.equal(await zoomOf(tab), 1.25);
    // Grid node 101 is at 240, 120. The drag goes 50 px the inline end's way and 30 down, then a wheel scrolls 120.
    const c = await nodeCenter(tab, 101);
    const dx = query ? -50 : 50;
    await tab.mouse.move(c.x, c.y);
    await tab.mouse.down();
    await tab.mouse.move(c.x + dx, c.y + 30, { steps: 8 });
    await tab.mouse.wheel(0, 120);
    await tab.waitForFunction(() => document.querySelector('.fs-graph').scrollTop === 220);
    await frames(tab);
    const n = await nodeCenter(tab, 101);
    assert.deepEqual([Math.round(n.x - c.x), Math.round(n.y - c.y)], [dx, 30], `${query}: the node stays under the pointer`);
    await tab.mouse.up();
    await frames(tab);
    saved.push([await said(tab), diff(start, await records(tab)), await tab.evaluate(() => window.writes)]);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
  assert.deepEqual(saved, Array(2).fill(['Moved Node 101 to 280, 240', ['101.x', '101.y'], 1]), 'x + 50 / 1.25, y + (30 + 120) / 1.25 on both pages');
});

test('ctrl+wheel during a node drag keeps the node under the pointer', { skip }, async () => {
  const tab = await open();
  await countWrites(tab);
  const c = await nodeCenter(tab, 101);
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x + 50, c.y + 30, { steps: 5 });
  await tab.keyboard.down('Control');
  await tab.mouse.wheel(0, -100);
  await tab.keyboard.up('Control');
  await frames(tab);
  assert.equal(await zoomOf(tab), 2);
  let n = await nodeCenter(tab, 101);
  assert.deepEqual([Math.round(n.x - c.x), Math.round(n.y - c.y)], [50, 30], 'the zoom keeps the node under the pointer');
  await tab.mouse.move(c.x + 70, c.y + 40, { steps: 2 });
  await frames(tab);
  n = await nodeCenter(tab, 101);
  assert.deepEqual([Math.round(n.x - c.x), Math.round(n.y - c.y)], [70, 40], 'and it follows the pointer at the new zoom');
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await said(tab), 'Moved Node 101 to 300, 155', 'the drop saves 50, 30 at zoom 1 and 20, 10 at zoom 2');
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** The client point of the connect preview line's free end. */
const previewEnd = (tab) => tab.evaluate(() => {
  const line = document.querySelector('.fs-graph-edges line');
  const o = document.querySelector('.fs-graph-canvas').getBoundingClientRect();
  const z = new DOMMatrix(getComputedStyle(document.querySelector('.fs-graph-stage')).transform).a;
  return { x: o.left + Number(line.getAttribute('x2')) * z, y: o.top + Number(line.getAttribute('y2')) * z };
});

test('the connect preview line follows a wheel scroll without pointer moves', { skip }, async () => {
  const tab = await open();
  await countWrites(tab);
  const start = await records(tab);
  const o = await tab.$eval('.fs-graph', (e) => e.getBoundingClientRect().toJSON());
  // Layout point 300, 100 lies between grid rows 0 and 1; 120 px further down is the gap under row 1, and 60 px up from
  // there is node 101 (240, 120).
  const p = { x: o.x + 300, y: o.y + 100 };
  const from = await handleOf(tab, 0);
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(p.x, p.y, { steps: 8 });
  await tab.mouse.wheel(0, 120);
  await tab.waitForFunction(() => document.querySelector('.fs-graph').scrollTop === 120);
  await frames(tab);
  const end = await previewEnd(tab);
  assert.deepEqual([Math.round(end.x - p.x), Math.round(end.y - p.y)], [0, 0], 'the line ends at the pointer after the scroll');
  assert.ok(await none(tab, '[data-target]'), 'no node is under the pointer');
  await tab.mouse.wheel(0, -60);
  await tab.waitForFunction(() => document.querySelector('.fs-graph').scrollTop === 60);
  await frames(tab);
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('[data-target]')].map((e) => e.dataset.id)), ['101'], 'the node the scroll brought under the pointer is the target');
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await said(tab), 'Saved Node 0 to Node 101, up');
  assert.deepEqual(diff(start, await records(tab)), ['101.after']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a drag whose release never reached the page does not stay active', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open();
  await countWrites(tab);
  const start = await records(tab);
  const cdp = await tab.context().newCDPSession(tab);
  /** A CDP mouse event whose `buttons` say whether the primary button is held, so a release can go missing. */
  const mouse = (type, x, y, buttons) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: 1 });
  const drag = async (a, b, buttons = 1) => {
    await mouse('mouseMoved', a.x, a.y, 0);
    await mouse('mousePressed', a.x, a.y, 1);
    for (let i = 1; i <= 6; i++) await mouse('mouseMoved', a.x + ((b.x - a.x) * i) / 6, a.y + ((b.y - a.y) * i) / 6, buttons);
    await frames(tab);
  };
  const c = await nodeCenter(tab, 101);
  // A node drag whose release went to another window: the next move comes with no button held.
  await drag(c, { x: c.x + 50, y: c.y + 30 });
  assert.equal(await box(tab, 101), '290px,150px', 'the node drags');
  await mouse('mouseMoved', c.x + 90, c.y + 60, 0);
  await frames(tab);
  assert.ok(await none(tab, '[data-moving]'), 'a move with no button held ends the drag');
  assert.equal(await box(tab, 101), '240px,120px', 'and puts the node back, as Escape does');
  assert.equal(await said(tab), 'Move cancelled');
  await mouse('mouseMoved', c.x + 120, c.y + 80, 0);
  await frames(tab);
  assert.equal(await box(tab, 101), '240px,120px', 'hovering moves nothing');
  // A node drag whose release never came, then a press with no move between.
  await drag(c, { x: c.x + 50, y: c.y + 30 });
  await mouse('mousePressed', c.x + 50, c.y + 30, 1);
  await frames(tab);
  assert.ok(await none(tab, '[data-moving]'), 'a second press of the pointer ends the drag');
  assert.equal(await box(tab, 101), '240px,120px');
  await mouse('mouseReleased', c.x + 50, c.y + 30, 0);
  // A connect drag whose release went to another window.
  const to = await nodeCenter(tab, 102);
  const from = await handleOf(tab, 0);
  await drag(from, to);
  assert.deepEqual(await gestureLeft(tab), [true, 1], 'the connect drag shows its preview and target');
  await mouse('mouseMoved', to.x + 10, to.y + 10, 0);
  await frames(tab);
  assert.deepEqual(await gestureLeft(tab), [false, 0], 'a move with no button held ends it');
  assert.equal(await said(tab), 'Connection cancelled');
  assert.equal(await tab.evaluate(() => window.writes), 0, 'no lost release writes anything');
  assert.deepEqual(diff(start, await records(tab)), []);
  // A pan off the nodes whose release went to another window; layout point 200, 300 lies between nodes and edges.
  const scroll = () => tab.$eval('.fs-graph', (e) => [e.scrollLeft, e.scrollTop]);
  const o = await tab.$eval('.fs-graph', (e) => e.getBoundingClientRect().toJSON());
  const p = { x: o.x + 200, y: o.y + 300 };
  await drag(p, { x: p.x - 60, y: p.y - 30 });
  assert.deepEqual(await scroll(), [60, 30], 'the pan scrolls');
  await mouse('mouseMoved', p.x - 120, p.y - 60, 0);
  await mouse('mouseMoved', p.x - 180, p.y - 90, 0);
  await frames(tab);
  assert.deepEqual(await scroll(), [60, 30], 'moves with no button held do not pan');
  await drag(p, { x: p.x - 60, y: p.y - 30 });
  await mouse('mousePressed', p.x - 60, p.y - 30, 1);
  await mouse('mouseMoved', p.x - 120, p.y - 60, 1);
  await frames(tab);
  assert.deepEqual(await scroll(), [120, 60], 'a second press of the pointer ends the pan');
  await mouse('mouseReleased', p.x - 120, p.y - 60, 0);
  await tab.evaluate(() => document.querySelector('.fs-graph').scrollTo(0, 0));
  await frames(tab);
  await dragTo(tab, c, { x: c.x + 50, y: c.y + 30 });
  assert.equal(await said(tab), 'Moved Node 101 to 290, 150', 'the next drag moves and saves');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a held drag that leaves the viewport and comes back still moves the node', { skip }, async () => {
  const tab = await open();
  await countWrites(tab);
  const c = await nodeCenter(tab, 101);
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x + 30, c.y + 20, { steps: 4 });
  // Past the 720 px viewport's bottom edge, then on past its left one, with the button held all the way.
  await tab.mouse.move(c.x + 30, 780, { steps: 4 });
  await tab.mouse.move(-60, 780, { steps: 4 });
  await tab.mouse.move(c.x + 60, c.y + 40, { steps: 4 });
  await frames(tab);
  // Held past the edges, the drag scrolled the view toward them; the node is under the pointer at that scroll.
  const [x, y] = await tab.$eval('.fs-graph', (e) => [300 + e.scrollLeft, 160 + e.scrollTop]);
  assert.equal(await box(tab, 101), `${x}px,${y}px`, 'the node is under the pointer again');
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await said(tab), `Moved Node 101 to ${x}, ${y}`);
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('zooming while dragging a node at the canvas edge keeps the node under the pointer', { skip }, async () => {
  const tab = await open();
  await countWrites(tab);
  const c = await nodeCenter(tab, 101);
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x + 50, c.y + 30, { steps: 5 });
  // At scroll 0 a zoom out around the pointer would scroll before the canvas start, so the scroll stops at 0.
  await tab.keyboard.down('Control');
  await tab.mouse.wheel(0, 100);
  await tab.keyboard.up('Control');
  await frames(tab);
  assert.equal(await zoomOf(tab), 0.5);
  assert.deepEqual(await tab.$eval('.fs-graph', (e) => [e.scrollLeft, e.scrollTop]), [0, 0]);
  let n = await nodeCenter(tab, 101);
  assert.deepEqual([Math.round(n.x - c.x), Math.round(n.y - c.y)], [50, 30], 'the zoom keeps the node under the pointer');
  await tab.mouse.move(c.x + 60, c.y + 40, { steps: 2 });
  await frames(tab);
  n = await nodeCenter(tab, 101);
  assert.deepEqual([Math.round(n.x - c.x), Math.round(n.y - c.y)], [60, 40], 'and it follows the pointer at the new zoom');
  await tab.mouse.up();
  await frames(tab);
  // The pointer is at layout 380, 184 at zoom 1; at zoom 0.5 and scroll 0 it is at 760, 368, the node's center.
  assert.equal(await said(tab), 'Moved Node 101 to 680, 344', 'the drop saves the box under the pointer');
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

/** The layout point under client point (`x`, `y`), read from where the canvas is drawn, and the zoom. */
const layoutAt = (tab, x, y) =>
  tab.evaluate(([x, y]) => {
    const c = document.querySelector('.fs-graph-canvas').getBoundingClientRect();
    const z = new DOMMatrix(getComputedStyle(document.querySelector('.fs-graph-stage')).transform).a;
    const rtl = getComputedStyle(document.querySelector('.fs-graph')).direction === 'rtl';
    return { x: (rtl ? c.right - x : x - c.left) / z, y: (y - c.top) / z, z };
  }, [x, y]);

test('zoomTo keeps the anchor with canvas margin and root padding', { skip }, async () => {
  for (const page of ['graph.html', RTL]) {
    const tab = await open('', page);
    await tab.addStyleTag({ content: '.fs-graph{padding:20px 12px !important}.fs-graph-canvas{margin:16px 30px !important}' });
    await scrollFromStart(tab, 600, 400);
    await frames(tab);
    const o = await tab.$eval('.fs-graph', (e) => e.getBoundingClientRect().toJSON());
    // 460 px from the inline start, so a zoom out from scroll 600 does not reach the canvas start.
    const p = { x: page === RTL ? o.right - 460 : o.x + 460, y: o.y + 240 };
    await tab.mouse.move(p.x, p.y);
    for (const [dy, zoom] of [[-100, 2], [100, 1], [100, 0.5]]) {
      const was = await layoutAt(tab, p.x, p.y);
      await tab.keyboard.down('Control');
      await tab.mouse.wheel(0, dy);
      await tab.keyboard.up('Control');
      await frames(tab);
      const now = await layoutAt(tab, p.x, p.y);
      assert.equal(now.z, zoom);
      const drift = [(now.x - was.x) * zoom, (now.y - was.y) * zoom];
      assert.ok(Math.abs(drift[0]) <= 1 && Math.abs(drift[1]) <= 1, `${page} zoom ${was.z} to ${zoom}: the point under the pointer moves ${drift} screen px`);
    }
    // `+` keeps the scrollport's center by the same rule.
    await tab.focus('.fs-graph');
    const mid = await tab.$eval('.fs-graph', (e) => {
      const r = e.getBoundingClientRect();
      return { x: r.left + e.clientLeft + e.clientWidth / 2, y: r.top + e.clientTop + e.clientHeight / 2 };
    });
    const was = await layoutAt(tab, mid.x, mid.y);
    await tab.keyboard.press('+');
    await frames(tab);
    const now = await layoutAt(tab, mid.x, mid.y);
    assert.equal(now.z, 0.625);
    assert.ok(Math.abs((now.x - was.x) * now.z) <= 1 && Math.abs((now.y - was.y) * now.z) <= 1, `${page} +: the center moves ${[(now.x - was.x) * now.z, (now.y - was.y) * now.z]} screen px`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('a page scroll during a node drag keeps the node under the pointer', { skip }, async () => {
  const tab = await open();
  await tab.addStyleTag({ content: 'body{min-height:3000px}' });
  await countWrites(tab);
  const c = await nodeCenter(tab, 101);
  await tab.mouse.move(c.x, c.y);
  await tab.mouse.down();
  await tab.mouse.move(c.x + 50, c.y + 30, { steps: 5 });
  await tab.evaluate(() => window.scrollBy(0, 40));
  await tab.waitForFunction(() => window.scrollY === 40);
  await frames(tab);
  const n = await nodeCenter(tab, 101);
  assert.deepEqual([Math.round(n.x - c.x), Math.round(n.y - c.y)], [50, 30], 'the node stays under the pointer as the page scrolls, before any pointer move');
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await said(tab), 'Moved Node 101 to 290, 190', 'the drop saves the layout point under the pointer');
  assert.equal(await tab.evaluate(() => window.writes), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

// A fault in the consumer's own code during an edit must not be read as a refusal and dropped: the user still hears
// that nothing was saved, and the fault behind it reaches the page so a reporter sees it.
test('a TypeError from the consumer during an edit is refused on screen and reaches the page as one error event', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => {
    window.faults = [];
    addEventListener('error', (e) => window.faults.push(e.message));
    window.store.beforeCommit(() => {
      throw new TypeError('consumer bug');
    });
  });
  await countWrites(tab);
  await tab.focus('.fs-graph');
  for (const key of ['Home', ']', 'Delete']) await tab.keyboard.press(key);
  await frames(tab);
  assert.equal(await said(tab), 'Not saved, the change was refused: Node 0 to Node 1', 'the user still hears the edit was refused');
  assert.equal(await tab.evaluate(() => window.writes), 0, 'no transaction');
  assert.deepEqual(await tab.evaluate(() => [window.faults.length, window.faults.some((m) => m.includes('consumer bug'))]), [1, true], 'one window error event carrying the fault');
  tab.errors.length = 0;
  await tab.close();
});
