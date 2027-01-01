// Graph output on graph-output.html: `graphScene` of a graph view must draw each node the screen draws at the
// same box within 1 px, with the same fill, border and corner, and the same text (less what is hidden from the node's
// name, as the PERT card's badge and dates, which shorten its name and values text the scene draws); each drawn edge with the same
// points and stroke, and its arrow head as long as the screen marker and in its color; for layered chains, groups as containers, a collapsed
// group, swimlanes, a PERT network with its critical path and a PERT time axis, each in an ltr and an rtl host. The rtl
// scene must mirror the ltr one item by item. The table alternative follows the figure with the screen table's cells.
// On 10,000 nodes that `layered` places, the scene must hold every node and edge at the layout's boxes and points.
// The page passes a test font made by packages/export/test/test-font.ts. Builds the demo into a temp dir. Needs Chrome
// (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const CHARS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ' ', ' ', '–', '…', ' '];
const FONT = [...testFont({ widths: Object.fromEntries(CHARS.map((c) => [c, 560])) })];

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

async function open(search, fit = true) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/graph-output.html?${search}`);
  await tab.waitForFunction(() => window.output && performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 120_000 });
  // Zoomed to the whole graph, so the screen mounts nodes and edges from every part of it.
  if (fit) await tab.evaluate(() => window.graph.fit());
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/**
 * The scene of the graph now next to its screen: for each mounted node and edge, what the scene draws there and how
 * the screen paints it, as computed colors; the table cells of both; the roles and names.
 */
const compare = (tab) =>
  tab.evaluate(
    async ({ font }) => {
      const { scene, pages, pdf } = await window.output.draw(new Uint8Array(font));
      const probe = document.body.appendChild(document.createElement('i'));
      const norm = (c) => {
        probe.style.color = '';
        probe.style.color = c;
        return getComputedStyle(probe).color;
      };
      const stage = document.querySelector('.fs-graph-stage');
      const s = stage.getBoundingClientRect();
      const zoom = Number(/scale\(([\d.e-]+)\)/.exec(stage.style.transform)?.[1] ?? 1);
      const stageWidth = parseFloat(stage.style.width);
      const dx = scene.direction === 'rtl' ? scene.width - stageWidth : 0;
      const [figure] = scene.items;
      const near = (a, b) => Math.abs(a - b) <= 1;
      const rects = figure.items.filter((i) => i.kind === 'rect');
      const outer = (r) => ({ x: r.x - r.strokeWidth / 2 - dx, y: r.y - r.strokeWidth / 2, width: r.width + r.strokeWidth, height: r.height + r.strokeWidth });
      const at = (r, b) => near(r.x, b.x) && near(r.y, b.y) && near(r.width, b.width) && near(r.height, b.height);
      /** A node's text without its `aria-hidden` parts. */
      const named = (el) => {
        const c = el.cloneNode(true);
        for (const h of c.querySelectorAll('[aria-hidden]')) h.remove();
        return c.textContent;
      };
      const nodes = [...document.querySelectorAll('.fs-graph-node')].map((el) => {
        const e = el.getBoundingClientRect();
        const b = { x: (e.left - s.left) / zoom, y: (e.top - s.top) / zoom, width: e.width / zoom, height: e.height / zoom };
        const cs = getComputedStyle(el);
        const i = figure.items.findIndex((r) => r.kind === 'rect' && at(outer(r), b));
        const r = figure.items[i];
        const clip = figure.items[i + 1]?.kind === 'clip' ? figure.items[i + 1] : undefined;
        const stacked = rects.some((q) => at(outer(q), { ...b, x: b.x + 3, y: b.y + 3 }));
        return {
          id: el.dataset.id,
          found: i >= 0,
          screen: { fill: cs.backgroundColor, stroke: cs.borderTopColor, width: parseFloat(cs.borderTopWidth), radius: parseFloat(cs.borderTopLeftRadius), collapsed: el.getAttribute('aria-expanded') === 'false', text: named(el).replace(/\s/g, '') },
          scene: r && { fill: norm(r.fill), stroke: norm(r.stroke), width: r.strokeWidth, radius: (r.radius ?? 0) + (r.radius ? r.strokeWidth / 2 : 0), collapsed: stacked, text: (clip?.items ?? []).map((t) => t.text).join('').replace(/\s/g, ''), bar: (clip?.items ?? []).some((t) => t.kind === 'rect') },
          critical: el.hasAttribute('data-critical'),
        };
      });
      for (const n of nodes) n.screen.bar = getComputedStyle(document.querySelector(`.fs-graph-node[data-id="${n.id}"]`), '::before').content !== 'none';
      /** The marker a path ends in, from its computed `marker-end: url("#id")`; none on an end merged into another's head. */
      const headOf = (cs) => {
        const id = /#([^")]+)/.exec(cs.markerEnd)?.[1];
        if (!id) return { size: 0, fill: null };
        const marker = document.getElementById(id);
        return { size: Number(marker.getAttribute('markerWidth')), fill: getComputedStyle(marker).fill };
      };
      const numbers = (d) => d.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number);
      const pairs = (n) => n.flatMap((v, j) => (j % 2 ? [] : [[v, n[j + 1]]]));
      const paths = figure.items.flatMap((p) => (p.kind === 'path' && p.stroke ? [{ p, points: pairs(numbers(p.d)).map(([x, y]) => [x - dx, y]) }] : []));
      // Ends merged into one point draw one head there, in the scene as on screen.
      const heads = figure.items.flatMap((p) => (p.kind === 'path' && !p.stroke ? [{ p, tip: pairs(numbers(p.d)) }] : []));
      const edges = [...document.querySelectorAll('.fs-graph-edges path[data-id]')].map((el) => {
        const points = pairs(numbers(el.getAttribute('d'))).map(([x, y]) => [scene.direction === 'rtl' ? stageWidth - x : x, y]);
        const cs = getComputedStyle(el);
        const head = headOf(cs);
        const hit = paths.find((q) => q.points.length === points.length && q.points.every(([x, y], k) => near(x, points[k][0]) && near(y, points[k][1])));
        const end = hit?.points.at(-1), drawn = head.size ? heads.find((h) => near(h.tip[1][0] - dx, end?.[0]) && near(h.tip[1][1], end?.[1]) && norm(h.p.fill) === head.fill) : undefined;
        const tip = drawn?.tip;
        return {
          id: el.dataset.id,
          found: hit !== undefined,
          critical: el.hasAttribute('data-critical'),
          screen: { stroke: cs.stroke, width: parseFloat(cs.strokeWidth), head: head.size, headFill: head.fill },
          scene: hit && { stroke: norm(hit.p.stroke), width: hit.p.strokeWidth, head: tip ? Math.hypot(tip[1][0] - (tip[0][0] + tip[2][0]) / 2, tip[1][1] - (tip[0][1] + tip[2][1]) / 2) : 0, headFill: drawn ? norm(drawn.p.fill) : null },
        };
      });
      const details = document.querySelector('.fs-graph-table');
      if (!details.open) {
        const toggled = new Promise((r) => details.addEventListener('toggle', r, { once: true }));
        details.open = true;
        await toggled;
      }
      const table = scene.items.at(-1);
      probe.remove();
      return {
        direction: scene.direction,
        pages,
        pdf,
        roles: scene.items.map((i) => i.role),
        figureName: figure.name,
        screenName: document.querySelector('.fs-graph').getAttribute('aria-label'),
        caption: scene.items[1].items?.[0]?.text,
        screenCaption: details.querySelector('caption')?.textContent,
        nodes,
        edges,
        rows: table.items.map((row) => row.items.slice(0, -1).map((c) => c.items[0]?.text ?? '')),
        screenRows: [...details.querySelectorAll('tr')].map((tr) => [...tr.cells].map((c) => c.textContent.replace(/\s+/g, ' ').trim())),
      };
    },
    { font: FONT },
  );

/** Asserts that every mounted node and edge is in the scene where and as the screen draws it, and the table and roles. */
function assertMatches(c, what) {
  assert.ok(c.nodes.length >= 5, `${what}: ${c.nodes.length} nodes on screen`);
  for (const n of c.nodes) {
    assert.ok(n.found, `${what}: node ${n.id} drawn at its screen box`);
    assert.deepEqual(n.scene, n.screen, `${what}: node ${n.id}`);
  }
  assert.ok(c.edges.length >= 4, `${what}: ${c.edges.length} edges on screen`);
  for (const e of c.edges) {
    assert.ok(e.found, `${what}: edge ${e.id} drawn at its screen points`);
    assert.equal(e.scene.stroke, e.screen.stroke, `${what}: edge ${e.id} stroke`);
    assert.equal(e.scene.width, e.screen.width, `${what}: edge ${e.id} width`);
    assert.ok(Math.abs(e.scene.head - e.screen.head) < 0.01, `${what}: edge ${e.id} head ${e.scene.head} as the marker's ${e.screen.head}`);
    assert.equal(e.scene.headFill, e.screen.headFill, `${what}: edge ${e.id} head fill`);
  }
  assert.equal(c.figureName, c.screenName, `${what}: the figure is named as the graph`);
  assert.deepEqual(c.roles, ['figure', 'paragraph', 'table'], `${what}: the table follows the figure`);
  assert.equal(c.caption, c.screenCaption, `${what}: caption`);
  assert.deepEqual(c.rows, c.screenRows, `${what}: the table's cells`);
  assert.ok(c.pages >= 1, `${what}: ${c.pages} A4 pages`);
  assert.ok(c.pdf > 0, `${what}: a ${c.pdf} B PDF`);
}

const PAGES = [
  ['layered chains', 'layered'],
  ['groups as containers', 'layered&groups&containers'],
  ['swimlanes', 'layered&lanes'],
  ['a PERT network', 'pert'],
  ['a PERT time axis', 'pert&axis=day'],
  ['PERT summary containers', 'pert&summaries'],
  ['ports', 'layered&ports'],
  ['PERT summary containers on a time axis', 'pert&axis=day&summaries'],
];

test('nodes and edges match the screen within 1 px, for layered, containers, lanes and PERT, in an ltr and an rtl host', { skip }, async () => {
  for (const [what, search] of PAGES) {
    for (const dir of ['', '&dir=rtl']) {
      const tab = await open(search + dir);
      const c = await compare(tab);
      assert.equal(c.direction, dir ? 'rtl' : 'ltr', what);
      assertMatches(c, `${what}${dir}`);
      if (search.includes('containers') || search.includes('summaries')) assert.ok(c.nodes.some((n) => n.screen.fill !== 'rgb(255, 255, 255)'), `${what}: a container on screen`);
      if (search.includes('lanes')) assert.ok(c.nodes.some((n) => n.screen.radius === 0), `${what}: a lane band`);
      if (search.startsWith('pert')) {
        assert.ok(c.nodes.some((n) => n.critical), `${what}: a critical node on screen`);
        assert.ok(c.edges.some((e) => e.critical) && c.edges.some((e) => !e.critical), `${what}: critical and other edges on screen`);
      }
      assert.deepEqual(tab.errors, [], what);
      await tab.close();
    }
  }
});

test('theme tokens on an ancestor restyle the screen and the scene; density sets only the default node height', { skip }, async () => {
  const TOKENS = { '--fs-bg': '#101820', '--fs-card-bg': '#101820', '--fs-fg': '#e8eaed', '--fs-muted': '#1c2633', '--fs-border': '#7a8699', '--fs-time-dependency': '#9aa5b8', '--fs-time-critical': '#ff6b5e', '--fs-primary': '#4c8dff', '--fs-radius-card': '10px', '--fs-font': 'monospace', '--fs-density': '1.5' };
  const apply = (tab) =>
    tab.evaluate(async (tokens) => {
      for (const [k, v] of Object.entries(tokens)) document.body.style.setProperty(k, v);
      document.body.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
      window.graph.fit();
    }, TOKENS);
  const look = (tab) =>
    tab.evaluate(() => {
      const root = getComputedStyle(document.querySelector('.fs-graph'));
      return { color: root.color, font: root.fontFamily, height: document.querySelector('.fs-graph-node:not([data-container])').offsetHeight };
    });

  const tab = await open('layered');
  let c = await compare(tab);
  // Without a preset the ui-css default tokens (interface style clean) give the card its fill, border and corner.
  assert.deepEqual(c.nodes[0].screen.fill, 'rgb(253, 253, 253)', 'no theme: card fill');
  assert.deepEqual([c.nodes[0].screen.stroke, c.nodes[0].screen.radius], ['rgb(217, 217, 217)', 12], 'no theme: card border and corner');
  assert.equal(c.edges[0].screen.stroke, 'rgb(98, 111, 134)', 'no theme: edge stroke as before');
  assert.deepEqual(await look(tab), { color: 'rgb(38, 38, 38)', font: 'system-ui, sans-serif', height: 48 }, 'no theme: text and node height');
  await apply(tab);
  await frames(tab);
  c = await compare(tab);
  assertMatches(c, 'themed layered');
  assert.deepEqual([c.nodes[0].screen.fill, c.nodes[0].screen.stroke, c.nodes[0].screen.radius], ['rgb(16, 24, 32)', 'rgb(122, 134, 153)', 10], 'themed: node fill, border, corner');
  assert.equal(c.edges[0].screen.stroke, 'rgb(154, 165, 184)', 'themed: edge stroke');
  assert.deepEqual(await look(tab), { color: 'rgb(232, 234, 237)', font: 'monospace', height: 72 }, 'themed: text, font, node height 48 x density');
  assert.deepEqual(tab.errors, []);
  await tab.close();

  const groups = await open('layered&groups&containers');
  await apply(groups);
  await frames(groups);
  c = await compare(groups);
  assertMatches(c, 'themed containers');
  assert.ok(c.nodes.some((n) => n.screen.fill === 'rgb(28, 38, 51)'), 'themed: a container takes --fs-muted');
  await groups.close();

  // PERT passes nodeSize, which wins over the density; its critical path takes --fs-time-critical.
  const pert = await open('pert');
  await apply(pert);
  await frames(pert);
  c = await compare(pert);
  assertMatches(c, 'themed PERT');
  assert.equal((await look(pert)).height, 72, 'an explicit nodeSize wins over the density');
  assert.ok(c.nodes.every((n) => n.screen.bar === n.critical && n.screen.stroke === 'rgb(122, 134, 153)'), 'themed: a critical node has the leading bar and the card border');
  assert.ok(c.edges.some((e) => e.critical && e.screen.stroke === 'rgb(255, 107, 94)'), 'themed: critical edge');
  await pert.close();
});

test('a collapsed group is drawn collapsed, its members only in its place', { skip }, async () => {
  for (const dir of ['', '&dir=rtl']) {
    const tab = await open(`layered&groups${dir}`);
    await tab.focus('.fs-graph-node[data-id="2"]');
    await tab.keyboard.press(' ');
    await frames(tab);
    const c = await compare(tab);
    assertMatches(c, `collapsed${dir}`);
    assert.ok(c.nodes.some((n) => n.id === '2' && n.scene.collapsed), `collapsed${dir}: the group's stacked outline`);
    assert.ok(!c.rows.some((r) => r[0] === 'Node 3'), `collapsed${dir}: a hidden member has no row, as on screen`);
    await tab.close();
  }
});

test('the rtl scene mirrors the ltr scene item by item', { skip }, async () => {
  for (const search of ['layered&lanes', 'pert&axis=day', 'pert&summaries']) {
    const scenes = [];
    for (const dir of ['', '&dir=rtl']) {
      const tab = await open(search + dir);
      scenes.push(
        await tab.evaluate(async (font) => {
          const { scene } = await window.output.draw(new Uint8Array(font), { paged: false });
          const flat = (items) => items.flatMap((i) => (i.kind === 'group' || i.kind === 'clip' ? [i, ...flat(i.items)] : [i]));
          return { width: scene.width, items: flat(scene.items).map((i) => ({ kind: i.kind, x: i.x, width: i.width, anchor: i.anchor, x1: i.x1, x2: i.x2, d: i.d, text: i.text })) };
        }, FONT),
      );
      await tab.close();
    }
    const [ltr, rtl] = scenes;
    assert.equal(rtl.width, ltr.width, search);
    assert.equal(rtl.items.length, ltr.items.length, search);
    const W = ltr.width;
    const close = (a, b, what) => assert.ok(Math.abs(a - b) < 0.02, `${search}: ${what}, ${a} and ${b}`);
    let mirrored = 0;
    for (const [k, a] of ltr.items.entries()) {
      const b = rtl.items[k];
      assert.equal(b.kind, a.kind, `${search}: item ${k}`);
      if (a.kind === 'rect' || a.kind === 'clip') close(b.x, W - a.x - a.width, `${a.kind} ${k} mirrored`);
      else if (a.kind === 'line') close(Math.min(b.x1, b.x2), W - Math.max(a.x1, a.x2), `line ${k} mirrored`);
      else if (a.kind === 'path') {
        const xs = (d) => d.match(/-?[\d.]+/g).map(Number).filter((_, j) => j % 2 === 0).sort((m, n) => m - n);
        // A head's corners swap sides in the mirror, so the x values are compared as sorted sets.
        const [p, q] = [xs(a.d).map((x) => W - x).reverse(), xs(b.d)];
        for (const [j, x] of p.entries()) close(q[j], x, `path ${k} x ${j} mirrored`);
      } else if (a.kind === 'text') {
        assert.equal(b.text, a.text, `${search}: text ${k}`);
        // A start-anchored line starts at the box's other side.
        if (a.anchor === 'start') close(b.x, W - a.x, `text ${k} start mirrored`);
      } else continue;
      mirrored++;
    }
    assert.ok(mirrored > 100, `${search}: ${mirrored} items mirrored`);
  }
});

test('10,000-node graph output has the store node and edge counts and the layout coordinates', { skip }, async () => {
  const tab = await open('scale', false);
  const c = await tab.evaluate(async (font) => {
    const { scene } = await window.output.draw(new Uint8Array(font), { paged: false, svg: false });
    const want = window.expected();
    const [figure] = scene.items;
    const rects = figure.items.filter((i) => i.kind === 'rect');
    const paths = figure.items.filter((i) => i.kind === 'path' && i.stroke);
    const r2 = (n) => Math.round(n * 100) / 100;
    let minX = 0;
    let minY = 0;
    for (const [, b] of want.nodes) [minX, minY] = [Math.min(minX, b.x), Math.min(minY, b.y)];
    const off = want.nodes.filter(([, b], k) => {
      const r = rects[k];
      return !r || r2(r.x - r.strokeWidth / 2) !== r2(b.x - minX) || r2(r.y - r.strokeWidth / 2) !== r2(b.y - minY) || r2(r.width + r.strokeWidth) !== b.width || r2(r.height + r.strokeWidth) !== b.height;
    });
    const key = (pts) => pts.map(([x, y]) => `${x} ${y}`).join(',');
    const sceneEdges = paths.map((p) => key(p.d.match(/-?[\d.]+/g).map(Number).flatMap((v, j, a) => (j % 2 ? [] : [[v, a[j + 1]]])))).sort();
    const wantEdges = want.edges.map(([, pts]) => key(pts.map((p) => [r2(p.x - minX), r2(p.y - minY)]))).sort();
    return {
      nodes: rects.length,
      edges: paths.length,
      store: { nodes: window.store.ids().length, edges: want.edges.length },
      off: off.length,
      firstOff: off[0],
      sameEdges: sceneEdges.every((k, j) => k === wantEdges[j]),
      rows: scene.items.at(-1).items.length,
      shown: document.querySelectorAll('.fs-graph-node').length,
    };
  }, FONT);
  assert.equal(c.store.nodes, 10_000);
  assert.equal(c.store.edges, 20_000);
  assert.equal(c.nodes, c.store.nodes, 'a box per store node');
  assert.equal(c.edges, c.store.edges, 'a path per stored edge');
  assert.ok(c.shown < c.nodes / 10, `the screen mounts ${c.shown} of them; the scene has the nodes off screen too`);
  assert.equal(c.off, 0, `node boxes equal the layout's: ${JSON.stringify(c.firstOff)}`);
  assert.ok(c.sameEdges, 'edge points equal the layout paths');
  assert.equal(c.rows, c.store.nodes + 1, 'a table row per node under its head');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
