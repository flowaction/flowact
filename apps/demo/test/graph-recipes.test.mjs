// The diagram recipe pages graph-flowchart.html, graph-org-chart.html and graph-mind-map.html (src/graph-recipes.ts,
// the fixtures/graph diagram fixtures): what each draws, a keyboard path on each, axe, and room at the scrollport's
// start. Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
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

async function open(page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && errors.push(m.text()));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  await tab.evaluate(() => {
    window.writes = 0;
    window.store.subscribe(() => window.writes++);
  });
  tab.errors = errors;
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Whether nothing matches `sel`. A failing assert on an element handle walks Playwright's object graph for minutes. */
const none = async (tab, sel) => (await tab.$(sel)) === null;
const status = (tab) => tab.$eval('.fs-graph [role=status]', (e) => e.textContent);
const active = (tab) => tab.evaluate(() => document.activeElement.dataset.id);
const record = (tab, id) => tab.evaluate((id) => window.store.get(id), id);
/** Each drawn node's box in canvas px, by id. */
const boxes = (tab) =>
  tab.$$eval('.fs-graph-node', (l) => Object.fromEntries(l.map((e) => [e.dataset.id, { x: parseFloat(e.style.left), y: parseFloat(e.style.top), width: parseFloat(e.style.width), height: parseFloat(e.style.height), container: e.dataset.container ?? null }])));
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
/** The drawn edge paths: id to kind and first point. */
const edges = (tab) =>
  tab.$$eval('.fs-graph-edges path[data-id]', (l) =>
    Object.fromEntries(
      l.map((p) => {
        const [x, y] = p.getAttribute('d').match(/-?[\d.]+/g).map(Number);
        return [p.dataset.id, { kind: p.dataset.kind ?? null, first: { x, y } }];
      }),
    ),
  );
/** Each drawn edge path's points, by id. */
const paths = (tab) => tab.$$eval('.fs-graph-edges path[data-id]', (l) => Object.fromEntries(l.map((p) => [p.dataset.id, p.getAttribute('d').match(/-?[\d.]+/g).map(Number)])));
/** Whether segment `a`-`b` meets the inside of box `q` shrunk by half a px (Liang-Barsky clipping). */
const crosses = (a, b, q) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let lo = 0;
  let hi = 1;
  for (const [p, r] of [[-dx, a.x - q.x - 0.5], [dx, q.x + q.width - 0.5 - a.x], [-dy, a.y - q.y - 0.5], [dy, q.y + q.height - 0.5 - a.y]]) {
    if (p === 0) {
      if (r < 0) return false;
    } else if (p < 0) lo = Math.max(lo, r / p);
    else hi = Math.min(hi, r / p);
  }
  return lo <= hi;
};
/** `edge x node` for each drawn edge that passes through a box other than the two its ends lie on; a container holds edges. */
async function crossings(tab) {
  const all = await boxes(tab);
  const out = [];
  for (const [id, xy] of Object.entries(await paths(tab))) {
    const points = [];
    for (let k = 0; k < xy.length; k += 2) points.push({ x: xy[k], y: xy[k + 1] });
    const ends = Object.keys(all).filter((n) => onBorder(points[0], all[n]) || onBorder(points.at(-1), all[n]));
    for (let k = 1; k < points.length; k++) for (const [n, b] of Object.entries(all)) if (!b.container && !ends.includes(n) && crosses(points[k - 1], points[k], b)) out.push(`${id} x ${n}`);
  }
  return [...new Set(out)];
}
const onBorder = (p, b) => {
  const near = (a, c) => Math.abs(a - c) < 0.5;
  const within = p.x > b.x - 0.5 && p.x < b.x + b.width + 0.5 && p.y > b.y - 0.5 && p.y < b.y + b.height + 0.5;
  return within && (near(p.x, b.x) || near(p.x, b.x + b.width) || near(p.y, b.y) || near(p.y, b.y + b.height));
};

/**
 * Every recipe page: scrolled to its start, the focused node at the layout's left edge has its focus ring inside the
 * scrollport and not cut by the canvas; axe finds no serious or critical violation; no page error.
 */
async function common(tab, corner) {
  await tab.focus(`.fs-graph-node[data-id="${corner}"]`);
  const room = await tab.evaluate((id) => {
    document.querySelector('.fs-graph').scrollTo(0, 0);
    const root = document.querySelector('.fs-graph').getBoundingClientRect();
    const node = document.querySelector(`.fs-graph-node[data-id="${id}"]`).getBoundingClientRect();
    return { left: node.left - root.left, top: node.top - root.top, clip: getComputedStyle(document.querySelector('.fs-graph-canvas')).overflowX };
  }, String(corner));
  assert.ok(room.left >= 8 && room.top >= 8, `the graph keeps off the scrollport's edge: ${JSON.stringify(room)}`);
  assert.equal(room.clip, 'visible', 'the canvas does not cut a focus ring or a stroke at the layout edge');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  assert.deepEqual(tab.errors, []);
}

test('flowchart recipe: lanes chosen by kind hold their steps, the flow goes down, each step draws its symbol; P moves a step to the other lane in one write', { skip }, async () => {
  const tab = await open('graph-flowchart.html');
  const all = await boxes(tab);
  assert.deepEqual([all['lane-a'].container, all['lane-b'].container], ['lane', 'lane']);
  assert.equal(all['lane-b'].x, all['lane-a'].x + all['lane-a'].width, 'the lanes are bands side by side');
  for (const id of ['n1', 'n2', 'n3', 'n7']) assert.ok(inside(all[id], all['lane-a']), `${id} in the Requester lane`);
  for (const id of ['n4', 'n5', 'n6']) assert.ok(inside(all[id], all['lane-b']), `${id} in the Reviewer lane`);
  const path = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'];
  for (let k = 1; k < path.length; k++) assert.ok(all[path[k]].y > all[path[k - 1]].y, `${path[k]} below ${path[k - 1]}: the layout runs down`);
  const symbols = await tab.$$eval('.fs-graph-node', (l) => Object.fromEntries(l.map((e) => [e.dataset.id, e.querySelector('.shape')?.tagName ?? null])));
  assert.deepEqual(symbols, { 'lane-a': null, 'lane-b': null, n1: 'rect', n2: 'rect', n3: 'polygon', n4: 'rect', n5: 'polygon', n6: 'polygon', n7: 'rect' });
  const drawn = await edges(tab);
  assert.deepEqual(Object.keys(drawn).sort(), ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8'], 'the edge to a missing step and the edge without a source are not drawn');
  assert.deepEqual(['e3', 'e4'].map((id) => drawn[id].kind), ['no', 'yes'], 'the edge label is the edge kind');

  const before4 = await record(tab, 'n4');
  await tab.focus('.fs-graph-node[data-id="n4"]');
  await tab.keyboard.press('p');
  await tab.focus('.fs-graph-node[data-id="lane-a"]');
  await tab.keyboard.press('Enter');
  assert.equal(await status(tab), 'Saved Check the request inside Requester');
  assert.deepEqual([await tab.evaluate(() => window.writes), await record(tab, 'n4')], [1, { ...before4, lane: 'lane-a' }], 'one write, the lane field alone');
  await frames(tab);
  const moved = await boxes(tab);
  assert.ok(inside(moved.n4, moved['lane-a']), 'the step is drawn in its new lane');
  await common(tab, 'lane-a');
  await tab.close();
});

test('org chart recipe: tree puts each report below the manager and the assistant beside the stem, the dotted line is an edge; P changes the manager in one write and the tree follows', { skip }, async () => {
  const tab = await open('graph-org-chart.html');
  const all = await boxes(tab);
  for (const [child, manager] of [[3, 1], [4, 1], [5, 3], [6, 3], [7, 4], [8, 4]]) assert.ok(all[child].y >= all[manager].y + all[manager].height, `${child} below its manager ${manager}`);
  const [avery, blake, casey] = [all[1], all[2], all[3]];
  assert.ok(blake.y > avery.y && blake.y < casey.y, 'the assistant sits one layer below the head, the leads one further');
  assert.ok(blake.x >= avery.x + avery.width / 2, 'the assistant is after the stem');
  const bottom = Math.max(...[1, 2, 3, 4, 5, 6, 7, 8].map((id) => all[id].y + all[id].height));
  for (const id of [9, 10, 11]) assert.ok(all[id].y > bottom, `${id} is a root, its manager missing or on a cycle: drawn in a row under the chart`);
  assert.deepEqual(await tab.$$eval('.fs-graph-node[data-unresolved]', (l) => l.map((e) => e.dataset.id).sort()), ['10', '11', '9'], 'and marked unresolved');
  const drawn = await edges(tab);
  assert.deepEqual(Object.keys(drawn).sort(), ['7:0', 'line:2', 'line:3', 'line:4', 'line:5', 'line:6', 'line:7', 'line:8']);
  assert.equal(drawn['7:0'].kind, 'dotted');
  assert.ok(onBorder(drawn['line:7'].first, all[4]), 'Gray reports to Devon');
  const devon = (await paths(tab))['line:4'];
  assert.ok(onBorder({ x: devon[0], y: devon[1] }, avery) && onBorder({ x: devon.at(-2), y: devon.at(-1) }, all[4]), 'the line to Devon runs from Avery to Devon');
  assert.deepEqual(await crossings(tab), [], 'no line passes through a box but the two it joins, the assistant beside the stem included');

  const before7 = await record(tab, 7);
  await tab.focus('.fs-graph-node[data-id="7"]');
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.evaluate(() => window.writes), 0, 'a node placed by the tree does not move');
  await tab.focus('.fs-graph-node[data-id="7"]');
  await tab.keyboard.press('p');
  await tab.focus('.fs-graph-node[data-id="3"]');
  await tab.keyboard.press('Enter');
  assert.equal(await status(tab), 'Saved Gray inside Casey');
  assert.deepEqual([await tab.evaluate(() => window.writes), await record(tab, 7)], [1, { ...before7, reportsTo: 3 }], 'one write, the manager field alone');
  await frames(tab);
  const moved = await boxes(tab);
  assert.ok(onBorder((await edges(tab))['line:7'].first, moved[3]), 'the line to Gray now leaves Casey');
  assert.ok(moved[7].y >= moved[3].y + moved[3].height && moved[7].x < moved[4].x, 'the tree lays Gray out under Casey');
  assert.deepEqual(await crossings(tab), [], 'after the change no line passes through a box');
  await tab.focus('.fs-graph-node[data-id="3"]');
  await tab.keyboard.press(' ');
  await frames(tab);
  const shut = await boxes(tab);
  assert.equal(shut[4].x - (shut[3].x + shut[3].width), 24, 'the collapsed lead takes one box of room: the next lead is one node gap away');
  await tab.keyboard.press(' ');
  await frames(tab);
  await common(tab, 5);
  await tab.close();
});

test('a hierarchy with no edge accessor draws the same lines, read only, and a stored edge on a pair keeps its own', { skip }, async () => {
  // ?plain gives the view the parent field alone, as records that hold only a hierarchy do.
  const tab = await open('graph-org-chart.html?plain');
  const drawn = await edges(tab);
  assert.deepEqual(Object.keys(drawn).sort(), ['7:0', 'line:2', 'line:3', 'line:4', 'line:5', 'line:6', 'line:7', 'line:8'], 'the lines the page used to build are the view\'s own, and the dotted edge is still the page\'s');
  const all = await boxes(tab);
  assert.ok(onBorder(drawn['line:7'].first, all[4]), 'each line runs from the manager');
  assert.deepEqual(await crossings(tab), [], 'no line passes through a box but the two it joins');
  assert.deepEqual(await tab.$$eval('.fs-graph-edges path[data-id^="line:"]', (l) => [...new Set(l.map((p) => getComputedStyle(p).markerEnd))]), ['none'], 'a hierarchy line has no arrow head');

  // A line is the layout's own: the keyboard reaches it, and no key on it writes.
  await tab.focus('.fs-graph-node[data-id="1"]');
  await tab.keyboard.press(']');
  assert.match(await tab.evaluate(() => document.activeElement.getAttribute('aria-label') ?? ''), /Avery to Blake/, 'the first line of the head is reachable');
  for (const key of ['Delete', 'F2', 'k']) {
    await tab.keyboard.press(key);
    await frames(tab);
  }
  assert.equal(await tab.evaluate(() => window.writes), 0, 'Delete, the editor and the kind key write nothing');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('dialog[open]').length), 0, 'and open no editor');
  await tab.click('.fs-graph-table summary');
  await frames(tab);
  const row = await tab.$eval('.fs-graph-table tbody tr', (r) => [...r.cells].map((c) => c.textContent));
  assert.deepEqual(row.slice(2), ['', 'Blake, Casey, Devon'], 'the table alternative lists the lines as the head\'s outgoing edges');
  await common(tab, 5);
  await tab.close();
});

test('mind map recipe: tree grows the root branches on both sides, arrow keys follow the sides, Space collapses a branch', { skip }, async () => {
  const tab = await open('graph-mind-map.html');
  const all = await boxes(tab);
  const root = all.root;
  assert.deepEqual([root.width, root.height], [200, 72], 'the root has its own size');
  for (const id of ['a', 'a1', 'a2', 'c', 'c1', 'c2']) assert.ok(all[id].x >= root.x + root.width, `${id} right of the root`);
  for (const id of ['b', 'b1', 'b2']) assert.ok(all[id].x + all[id].width <= root.x, `${id} left of the root`);
  assert.ok(all.a1.x > all.a.x && all.b1.x < all.b.x, 'each depth grows away from the root');
  const drawn = await edges(tab);
  assert.deepEqual(Object.keys(drawn).sort(), ['a2:0', 'b1:0', ...['a', 'a1', 'a2', 'b', 'b1', 'b2', 'c', 'c1', 'c2'].map((id) => `line:${id}`)].sort(), 'the link to a missing topic is not drawn');
  assert.equal(drawn['a2:0'].kind, 'related');
  assert.deepEqual(await crossings(tab), [], 'no line passes through a box but the two it joins');
  const look = await tab.$$eval('.fs-graph-edges path[data-id]', (l) => Object.fromEntries(l.map((p) => [p.dataset.id, [getComputedStyle(p).strokeDasharray, getComputedStyle(p).stroke, p.hasAttribute('data-cross-link')]])));
  for (const id of ['a2:0', 'b1:0']) {
    assert.equal(look[id][2], true, `${id} is marked a cross link`);
    assert.notEqual(look[id][0], look['line:a'][0], `${id} is dashed, unlike a parent line`);
    assert.notEqual(look[id][1], look['line:a'][1], `${id} has its own color`);
  }
  assert.deepEqual([look['line:a'][0], look['line:a'][2]], ['none', false], 'a parent line is solid and unmarked');

  await tab.focus('.fs-graph-node[data-id="root"]');
  await tab.keyboard.press('ArrowLeft');
  assert.equal(await active(tab), 'b', 'ArrowLeft from the root goes to the left branch');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  assert.equal(await active(tab), 'a', 'ArrowRight goes back through the root to the right branch');
  await tab.focus('.fs-graph-node[data-id="b"]');
  await tab.keyboard.press(' ');
  await frames(tab);
  assert.equal(await status(tab), 'Collapsed Risks, 2 nodes inside');
  assert.ok((await none(tab, '.fs-graph-node[data-id="b1"]')) && (await none(tab, '.fs-graph-node[data-id="b2"]')), 'the branch topics are hidden');
  assert.ok(onBorder((await edges(tab))['b1:0'].first, (await boxes(tab)).b), 'the link from a hidden topic leaves the collapsed branch');
  await tab.keyboard.press(' ');
  await frames(tab);
  assert.equal(await none(tab, '.fs-graph-node[data-id="b1"]'), false, 'Space expands it again');
  assert.equal(await tab.evaluate(() => window.writes), 0, 'collapse writes nothing');
  await common(tab, 'b1');
  await tab.close();
});

test('fit() leaves a recipe larger than the scrollport unscrolled', { skip }, async () => {
  for (const page of ['graph-flowchart.html', 'graph-org-chart.html', 'graph-mind-map.html']) {
    const tab = await open(page);
    // A scrollport smaller than each recipe's layout, so fit() zooms out.
    await tab.$eval('.fs-graph', (e) => Object.assign(e.style, { width: '300px', height: '200px', flex: 'none' }));
    await frames(tab);
    await tab.evaluate(() => window.graph.fit());
    await frames(tab);
    const range = await tab.$eval('.fs-graph', (e) => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight]);
    assert.deepEqual(range, [0, 0], `${page}: no scroll range is left after fit()`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('graph pages: no two edges share an end point but the lines a parent sends its children; hierarchy lines draw no arrow; flowchart and PERT edges are orthogonal', { skip }, async () => {
  for (const page of ['graph-mind-map.html', 'graph-org-chart.html', 'graph-flowchart.html', 'graph.html?pert&tasks=14']) {
    const tab = await open(page);
    const drawn = await tab.$$eval('.fs-graph-edges path[data-id]', (l) => l.map((p) => ({ id: p.dataset.id, xy: p.getAttribute('d').match(/-?[\d.]+/g).map(Number), marker: getComputedStyle(p).markerEnd })));
    const at = new Map();
    for (const e of drawn) {
      const n = e.xy.length;
      for (const [end, x, y] of [['first', e.xy[0], e.xy[1]], ['last', e.xy[n - 2], e.xy[n - 1]]]) {
        const k = `${Math.round(x)},${Math.round(y)}`;
        at.set(k, [...(at.get(k) ?? []), { id: e.id, end }]);
      }
    }
    // A trunk: the lines from one parent leave by one point on purpose.
    const shared = [...at].filter(([, l]) => l.length > 1 && !l.every((x) => x.id.startsWith('line:') && x.end === 'first')).map(([k, l]) => `${k} ${l.map((x) => x.id).join('|')}`);
    assert.deepEqual(shared, [], `${page}: no shared end point`);
    if (!page.includes('flowchart') && !page.includes('pert')) {
      const arrows = drawn.filter((e) => (e.id.startsWith('line:') || page.includes('org-chart')) && e.marker !== 'none').map((e) => e.id);
      assert.deepEqual(arrows, [], `${page}: hierarchy lines draw no arrow`);
    } else {
      const diagonal = drawn.filter((e) => e.xy.some((_, k) => k >= 2 && k % 2 === 0 && e.xy[k] !== e.xy[k - 2] && e.xy[k + 1] !== e.xy[k - 1])).map((e) => e.id);
      assert.deepEqual(diagonal, [], `${page}: every segment horizontal or vertical`);
      assert.ok(drawn.every((e) => e.marker !== 'none'), `${page}: directed edges keep their arrow`);
    }
    if (page.includes('mind-map')) assert.ok(drawn.filter((e) => e.id.includes(':') && !e.id.startsWith('line:')).every((e) => e.marker !== 'none'), 'a cross link keeps its arrow');
    assert.deepEqual(await crossings(tab), [], `${page}: no edge passes through a box but its two`);
    if (page.includes('flowchart')) assert.deepEqual(await tab.$$eval('.fs-graph-edges text', (l) => l.map((t) => t.textContent).sort()), ['no', 'no', 'yes', 'yes'], 'the branch labels are drawn');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('recipe geometry: lane steps share a center line, routes keep off lane borders, buses sit halfway, cross links cross no branch and keep within a margin of the node hull, the diagram is centered', { skip }, async () => {
  for (const page of ['graph-flowchart.html', 'graph-org-chart.html', 'graph-mind-map.html']) {
    const tab = await open(page);
    const all = await boxes(tab);
    const drawn = Object.entries(await paths(tab)).map(([id, xy]) => [id, Array.from({ length: xy.length / 2 }, (_, k) => ({ x: xy[2 * k], y: xy[2 * k + 1] }))]);
    const margins = await tab.evaluate(() => {
      const root = document.querySelector('.fs-graph'), r = root.getBoundingClientRect(), c = root.querySelector('.fs-graph-canvas').getBoundingClientRect();
      return [c.left - r.left - root.clientLeft, r.left + root.clientLeft + root.clientWidth - c.right];
    });
    assert.ok(Math.abs(margins[0] - margins[1]) <= 2, `${page}: centered in the scrollport, left and right room ${margins}`);
    if (page.includes('flowchart')) {
      for (const lane of [['n1', 'n2', 'n3', 'n7'], ['n4', 'n5', 'n6']]) assert.equal(new Set(lane.map((id) => all[id].x + all[id].width / 2)).size, 1, `${lane} share a center line`);
      const borders = Object.values(all).filter((b) => b.container).flatMap((b) => [
        { v: true, at: b.x, lo: b.y, hi: b.y + b.height }, { v: true, at: b.x + b.width, lo: b.y, hi: b.y + b.height },
        { v: false, at: b.y, lo: b.x, hi: b.x + b.width }, { v: false, at: b.y + b.height, lo: b.x, hi: b.x + b.width },
      ]);
      const along = [];
      for (const [id, pts] of drawn) for (let k = 1; k < pts.length; k++) {
        const [p, q] = [pts[k - 1], pts[k]], v = p.x === q.x;
        const [at, lo, hi] = v ? [p.x, Math.min(p.y, q.y), Math.max(p.y, q.y)] : [p.y, Math.min(p.x, q.x), Math.max(p.x, q.x)];
        for (const s of borders) if (s.v === v && Math.abs(s.at - at) < 8 && Math.min(hi, s.hi) > Math.max(lo, s.lo)) along.push(`${id} ${Math.abs(s.at - at)}px`);
      }
      assert.deepEqual(along, [], 'no route runs within 8 px along a lane border; crossing one is fine');
    } else {
      // Z shaped parent lines: out of the parent, across on the bus, on into the child. The lines from one parent share
      // the bus, as far from the parent as from the nearest child.
      const trunks = new Map();
      for (const [id, pts] of drawn.filter(([id, pts]) => id.startsWith('line:') && pts.length === 4)) {
        const k = `${pts[0].x},${pts[0].y}`;
        trunks.set(k, [...(trunks.get(k) ?? []), [id, pts]]);
      }
      assert.ok(trunks.size >= 3, `${page}: parents with Z lines`);
      for (const lines of trunks.values()) {
        const n = lines[0][1][0].x !== lines[0][1][1].x ? 'x' : 'y', p0 = lines[0][1][0][n], bus = lines[0][1][1][n];
        const near = lines.map(([, pts]) => pts[3][n]).reduce((m, v) => (Math.abs(v - p0) < Math.abs(m - p0) ? v : m));
        assert.ok(lines.every(([, pts]) => pts[1][n] === bus), `${page}: ${lines.map(([id]) => id)} share one bus`);
        assert.ok(Math.abs(bus - p0 - (near - bus)) <= 1, `${page}: ${lines.map(([id]) => id)} bus halfway, ${p0} ${bus} ${near}`);
      }
      const solid = Object.values(all).filter((b) => !b.container);
      const hull = { x0: Math.min(...solid.map((b) => b.x)), y0: Math.min(...solid.map((b) => b.y)), x1: Math.max(...solid.map((b) => b.x + b.width)), y1: Math.max(...solid.map((b) => b.y + b.height)) };
      const cross = await tab.$$eval('.fs-graph-edges path[data-cross-link]', (l) => l.map((p) => p.dataset.id));
      if (page.includes('mind-map')) assert.deepEqual(cross.sort(), ['a2:0', 'b1:0']);
      // A cross link crosses no tree branch (a `line:` segment) and, out of the hull, keeps within 16 px of it, the
      // straight run before an arrowhead.
      const segs = (pts) => pts.slice(1).map((q, k) => ({ x0: Math.min(pts[k].x, q.x), x1: Math.max(pts[k].x, q.x), y0: Math.min(pts[k].y, q.y), y1: Math.max(pts[k].y, q.y) }));
      const branches = drawn.filter(([id]) => id.startsWith('line:')).flatMap(([, pts]) => segs(pts));
      const meets = (s, t) => s.x0 === s.x1 && t.y0 === t.y1 && t.x0 < s.x0 && s.x0 < t.x1 && s.y0 < t.y0 && t.y0 < s.y1;
      for (const [id, pts] of drawn.filter(([id]) => cross.includes(id))) {
        const hits = segs(pts).flatMap((s) => branches.filter((t) => meets(s, t) || meets(t, s)));
        assert.deepEqual(hits, [], `${id} crosses no branch: ${JSON.stringify(pts)}`);
        assert.ok(pts.every((p) => p.x >= hull.x0 - 17 && p.x <= hull.x1 + 17 && p.y >= hull.y0 - 17 && p.y <= hull.y1 + 17), `${id} keeps within a margin of the node hull: ${JSON.stringify(pts)}`);
      }
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

/**
 * The crisp line rule: edges draw 1.5 px wide (2.5 critical) and nodes sit on whole px, so a horizontal or vertical
 * segment on a whole px draws as every line does at density 1, and one on a half px lands across a pixel row and reads
 * soft beside it. So every horizontal segment's y and every vertical segment's x is a whole px, under every density.
 * The off-tree lines (the org chart's dotted line, the mind map's cross links) cross no hierarchy line, and on the tree
 * recipes the preset's density is there on the first render: `fs:first-render` sees the node heights it asks for.
 */
test('recipe lines under every density: on whole px, off-tree lines cross no branch, the density there on first render', { skip }, async () => {
  const presets = [['', 1], ['theme=soft', 1.15], ['theme=touch&density=spacious', 1.3], ['theme=dense&density=compact', 0.8]];
  for (const page of ['graph-org-chart.html', 'graph-mind-map.html', 'graph-flowchart.html', 'graph.html']) {
    for (const [query, density] of presets) {
      if (page === 'graph.html' && !query) continue;
      const url = query ? `${page}?${query}` : page;
      const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
      await tab.addInitScript(() => {
        const mark = performance.mark.bind(performance);
        performance.mark = (name, ...rest) => {
          if (name === 'fs:first-render') window.firstHeights = [...document.querySelectorAll('.fs-graph-node:not([data-container])')].map((e) => [e.dataset.id, parseFloat(e.style.height)]);
          return mark(name, ...rest);
        };
      });
      await tab.goto(`${base}/${url}`);
      await tab.waitForFunction(() => window.demo && window.firstHeights);
      await frames(tab);
      const height = 2 * Math.round(24 * density);
      // The recipe module waits for the theme; `graph.html` draws first and lays out again on `fs-themechange`.
      if (page.includes('org-chart') || page.includes('mind-map')) {
        const first = (await tab.evaluate(() => window.firstHeights)).filter(([id]) => id !== 'root');
        assert.ok(first.length && first.every(([, h]) => h === height), `${url}: first render node heights ${height}: ${JSON.stringify(first.slice(0, 3))}`);
      }
      const drawn = Object.entries(await paths(tab)).map(([id, xy]) => [id, Array.from({ length: xy.length / 2 }, (_, k) => ({ x: xy[2 * k], y: xy[2 * k + 1] }))]);
      const soft = [];
      for (const [id, pts] of drawn) for (let k = 1; k < pts.length; k++) {
        const [p, q] = [pts[k - 1], pts[k]];
        if ((p.y === q.y && !Number.isInteger(p.y)) || (p.x === q.x && !Number.isInteger(p.x))) soft.push(`${id} (${p.x},${p.y})-(${q.x},${q.y})`);
      }
      assert.deepEqual(soft, [], `${url}: every horizontal and vertical segment on a whole px`);
      if (!page.includes('flowchart') && page !== 'graph.html') {
        const segs = (pts) => pts.slice(1).map((q, k) => ({ x0: Math.min(pts[k].x, q.x), x1: Math.max(pts[k].x, q.x), y0: Math.min(pts[k].y, q.y), y1: Math.max(pts[k].y, q.y) }));
        const branches = drawn.filter(([id]) => id.startsWith('line:')).flatMap(([, pts]) => segs(pts));
        const meets = (s, t) => s.x0 === s.x1 && t.y0 === t.y1 && t.x0 < s.x0 && s.x0 < t.x1 && s.y0 < t.y0 && t.y0 < s.y1;
        const off = drawn.filter(([id]) => !id.startsWith('line:'));
        assert.ok(off.length, `${url}: off-tree lines drawn`);
        for (const [id, pts] of off) assert.deepEqual(segs(pts).flatMap((s) => branches.filter((t) => meets(s, t) || meets(t, s))), [], `${url}: ${id} crosses no branch: ${JSON.stringify(pts)}`);
      }
      await tab.close();
    }
  }
});
