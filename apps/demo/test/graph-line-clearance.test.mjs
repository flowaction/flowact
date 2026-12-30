// Line clearance on the graph pages: the drawn edge paths read back from the DOM, after fit, against the drawn boxes.
// Per page it counts (a) segments running less than 8 px off the border of a card or container that is not one of
// their ends, (b) pairs of parallel segments of different edges less than 8 px apart along a common stretch, (c) pairs
// of segments of different edges on one line along a common stretch, unless they run one way and share a source or a
// target (edges alike may share a line), (d) segments through the inside of a card that is not one of their ends, and
// (e) bent edges with less than 16 px after the last turn, where the arrowhead would cover the turn. Border, through and
// stub are 0 but for one page with boxes on a time axis, where a milestone sits right at the end of the work before it. Gaps do not grow with the lines in them, so where more unlike
// lines meet than a gap holds 8 px apart they run closer or, last, on one line: parallel and shared are at most the
// count measured when the bound was set. The tree pages are not here: their parent lines are not routed this way.
// Firefox and WebKit run the four pages marked `every`. Builds the demo first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const CLEAR = 8;
const PAGES = [
  ['graph.html?layered', {}],
  ['graph.html?layered&groups&containers', {}],
  ['graph.html?layered&lanes', { parallel: 53, shared: 245 }, 'every'],
  ['graph.html?pert', { parallel: 15, shared: 9 }],
  ['graph.html?pert&summaries', { parallel: 205, shared: 155 }, 'every'],
  ['graph.html?pert&axis=day', { parallel: 53 }],
  ['graph.html?pert&axis=day&summaries', { border: 4, parallel: 3 }],
  ['graph-layered.html', { parallel: 2051, shared: 6 }, 'every'],
  ['graph-layered.html?acyclic', { parallel: 2241, shared: 4 }],
  ['graph-pert-large.html', { parallel: 126, shared: 9 }],
  ['graph-scale-s.html', { parallel: 66_022, shared: 24 }],
  ['graph-server.html', { parallel: 224, shared: 78 }, 'every'],
  ['graph-flowchart.html', {}],
  ['graph-mind-map.html', {}],
  ['graph-org-chart.html', {}],
  ['graph-shapes.html', {}],
];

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

/** The page's edge paths and node boxes after `fit`, in layout coordinates; on the layered layout page, its result. */
async function drawn(page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => document.querySelector('.fs-graph-node') || window.layout, null, { timeout: 120_000 });
  const laid = await tab.evaluate(() => window.layout && {
    paths: [...window.layout.edges.values()].map((p) => p.points.map((q) => [q.x, q.y])),
    nodes: [...window.layout.nodes.values()].map((b) => ({ x: b.x, y: b.y, w: b.width, h: b.height, container: false })),
  });
  if (laid) {
    await tab.close();
    return laid;
  }
  await tab.evaluate(() => window.graph?.fit?.());
  await tab.waitForFunction(() => document.querySelector('.fs-graph-edges path[data-id]'));
  const out = await tab.evaluate(() => {
    const points = (d) => [...d.matchAll(/[ML]\s*(-?[\d.e+-]+)[ ,](-?[\d.e+-]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    return {
      paths: [...document.querySelectorAll('.fs-graph-edges path[data-id]')].map((e) => points(e.getAttribute('d'))),
      nodes: [...document.querySelectorAll('.fs-graph-node')].map((n) => ({ x: parseFloat(n.style.left || n.style.right), y: parseFloat(n.style.top), w: parseFloat(n.style.width), h: parseFloat(n.style.height), container: n.hasAttribute('data-container') })),
    };
  });
  await tab.close();
  return out;
}

/** The four counts for `paths` among `nodes`. */
function counts({ paths, nodes }) {
  const G = 128, grid = new Map();
  const cells = (x0, y0, x1, y1, f) => { for (let i = Math.floor((x0 - CLEAR) / G); i <= Math.floor((x1 + CLEAR) / G); i++) for (let j = Math.floor((y0 - CLEAR) / G); j <= Math.floor((y1 + CLEAR) / G); j++) f(`${i},${j}`); };
  nodes.forEach((n, k) => cells(n.x, n.y, n.x + n.w, n.y + n.h, (c) => (grid.get(c) ?? grid.set(c, []).get(c)).push(k)));
  const near = (x0, y0, x1, y1) => { const s = new Set(); cells(x0, y0, x1, y1, (c) => grid.get(c)?.forEach((k) => s.add(k))); return s; };
  const onBorder = (n, [x, y]) => x >= n.x - 0.5 && x <= n.x + n.w + 0.5 && y >= n.y - 0.5 && y <= n.y + n.h + 0.5 && [x - n.x, n.x + n.w - x, y - n.y, n.y + n.h - y].some((d) => Math.abs(d) < 0.5);
  // The boxes each end lies on: its node, and the containers whose border it is on.
  const ends = paths.map((p) => [p[0], p.at(-1)].map((q) => [...near(q[0], q[1], q[0], q[1])].filter((k) => onBorder(nodes[k], q))));
  const segs = [];
  paths.forEach((p, e) => {
    for (let k = 1; k < p.length; k++) {
      const [[x0, y0], [x1, y1]] = [p[k - 1], p[k]];
      if (x0 === x1 && y0 === y1) continue;
      const h = Math.abs(y0 - y1) < 1e-6;
      segs.push({ e, h, at: h ? y0 : x0, a: Math.min(h ? x0 : y0, h ? x1 : y1), b: Math.max(h ? x0 : y0, h ? x1 : y1), dir: Math.sign(h ? x1 - x0 : y1 - y0) });
    }
  });
  let border = 0, parallel = 0, shared = 0, through = 0;
  for (const s of segs) {
    const own = new Set(ends[s.e].flat());
    for (const k of s.h ? near(s.a, s.at, s.b, s.at) : near(s.at, s.a, s.at, s.b)) {
      if (own.has(k)) continue;
      const n = nodes[k], [lo, hi, c0, c1] = s.h ? [n.x, n.x + n.w, n.y, n.y + n.h] : [n.y, n.y + n.h, n.x, n.x + n.w];
      if (Math.min(s.b, hi) - Math.max(s.a, lo) <= 1) continue;
      if (!n.container && s.at > c0 + 0.5 && s.at < c1 - 0.5) through++;
      else if (Math.abs(s.at - c0) < CLEAR - 1e-6 || Math.abs(s.at - c1) < CLEAR - 1e-6) border++;
    }
  }
  const alike = (p, q) => p.dir === q.dir && [0, 1].some((t) => ends[p.e][t].some((k) => ends[q.e][t].includes(k)));
  for (const h of [true, false]) {
    const line = segs.filter((s) => s.h === h).sort((p, q) => p.at - q.at);
    for (let i = 0; i < line.length; i++) {
      for (let j = i + 1; j < line.length && line[j].at - line[i].at < CLEAR - 1e-6; j++) {
        const [p, q] = [line[i], line[j]];
        if (p.e === q.e || Math.min(p.b, q.b) - Math.max(p.a, q.a) <= 1) continue;
        if (Math.abs(p.at - q.at) > 1e-6) parallel++;
        else if (!alike(p, q)) shared++;
      }
    }
  }
  // Less than 8 px of line shows between the last turn and the 8 px arrowhead.
  const stub = paths.filter((p) => p.length > 2 && Math.hypot(p.at(-1)[0] - p.at(-2)[0], p.at(-1)[1] - p.at(-2)[1]) < 16 - 1e-6).length;
  return { border, parallel, shared, through, stub };
}

for (const [page, bound, every] of PAGES) {
  const off = browserName() !== 'chromium' && !every;
  test(`${page}: lines keep 8 px off the boxes they pass, turn clear of the arrowhead, and only edges alike share lines, up to the page's bound`, { skip: skip || (off && 'Chrome only') }, async () => {
    const c = counts(await drawn(page));
    for (const key of ['border', 'parallel', 'shared', 'through', 'stub']) assert.ok(c[key] <= (bound[key] ?? 0), `${page}: ${key} ${c[key]}, bound ${bound[key] ?? 0} (${JSON.stringify(c)})`);
  });
}
