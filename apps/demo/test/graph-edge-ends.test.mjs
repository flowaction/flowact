// Edge ends on every graph page: on a node side only ends alike share a point, alike
// being the same direction and marks; an arrow head keeps clear of another kind of end, of the connect handle and
// of edge text; ends merged into one point draw one head. Chrome walks every page, Firefox and WebKit the PERT pages
// and the server page. Builds the demo first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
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

const ALL = [
  'graph.html', 'graph.html?dir=rtl', 'graph.html?layered', 'graph.html?layered&groups&containers', 'graph.html?layered&lanes',
  'graph.html?pert', 'graph.html?pert&summaries', 'graph.html?pert&axis=day', 'graph.html?pert&axis=day&summaries', 'graph.html?pert&summaries&dir=rtl',
  'graph-layered.html', 'graph-tree.html?case=radial', 'graph-server.html', 'graph-flowchart.html', 'graph-mind-map.html', 'graph-org-chart.html',
  'graph-shapes.html', 'graph-rtl.html', 'graph-output.html?layered', 'graph-scale-s.html', 'graph-pert-large.html', 'graph-react.html',
];
const PAGES = browserName() === 'chromium' ? ALL : ['graph.html?pert&summaries', 'graph.html?pert&axis=day', 'graph-server.html'];

async function open(page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => document.querySelector('.fs-graph-node, svg polyline'), null, { timeout: 60_000 });
  // Zoomed out to the whole graph, every edge of the smaller pages is drawn.
  await tab.evaluate(() => window.graph?.fit?.());
  await tab.waitForFunction(() => document.querySelector('.fs-graph-edges path[data-id], svg polyline'));
  tab.errors = errors;
  return tab;
}

/** Each drawn edge: its points, whether it draws a head, and its look (marks). */
const drawn = () => {
  const view = [...document.querySelectorAll('.fs-graph-edges path[data-id]')];
  const plain = view.length ? [] : [...document.querySelectorAll('svg polyline')];
  return [...view, ...plain].map((e) => {
    const d = e.getAttribute('d') ?? e.getAttribute('points').replace(/(-?[\d.]+),(-?[\d.]+)/g, 'L$1 $2');
    const marker = getComputedStyle(e).markerEnd;
    return {
      id: e.dataset.id ?? e.dataset.edge,
      points: [...d.matchAll(/[ML]\s*(-?[\d.e+-]+)[ ,](-?[\d.e+-]+)/g)].map(([, x, y]) => [+x, +y]),
      head: marker !== '' && marker !== 'none',
      // The marks, `data-` names the view sets beside its own: the kind alone draws no differently on these pages.
      look: Object.keys(e.dataset).filter((k) => !['id', 'kind', 'joined', 'edge'].includes(k)).sort().join(' '),
    };
  });
};

test('on every graph page, ends of two kinds are a head apart and ends merged into one point draw one head', { skip }, async () => {
  for (const page of PAGES) {
    const tab = await open(page);
    const edges = await tab.evaluate(drawn);
    assert.ok(edges.length > 5, `${page}: ${edges.length} edges drawn`);
    // An end: where it is, out of a node or into it, and its look. Two kinds clash closer than the 8 px head when one
    // of them draws a head or their looks differ; a line out and a line in of one look, no head, only meet.
    const ends = edges.flatMap((e) => [
      { id: e.id, at: e.points[0], dir: 'out', look: e.look, head: false },
      { id: e.id, at: e.points.at(-1), dir: 'in', look: e.look, head: e.head },
    ]);
    const cells = new Map();
    for (const end of ends) {
      const key = `${Math.floor(end.at[0] / 16)} ${Math.floor(end.at[1] / 16)}`;
      cells.set(key, [...(cells.get(key) ?? []), end]);
    }
    const clashes = [], heads = new Map();
    for (const a of ends) {
      if (a.head) {
        const key = `${a.at[0]} ${a.at[1]} ${a.look}`;
        heads.set(key, (heads.get(key) ?? 0) + 1);
      }
      const [cx, cy] = [Math.floor(a.at[0] / 16), Math.floor(a.at[1] / 16)];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const b of cells.get(`${cx + dx} ${cy + dy}`) ?? []) {
        if (b === a || (a.dir === b.dir && a.look === b.look) || !(a.head || b.head || a.look !== b.look)) continue;
        if (Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < 8) clashes.push(`${a.dir} ${a.id} / ${b.dir} ${b.id}`);
      }
    }
    assert.deepEqual(clashes.slice(0, 6), [], `${page}: ends of two kinds closer than a head (${clashes.length / 2} pairs)`);
    assert.deepEqual([...heads].filter(([, n]) => n > 1).slice(0, 6), [], `${page}: ends merged into one point drawing more than one head`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});

test('the connect handle keeps clear of the arrow heads on its node side', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.goto(`${base}/graph.html?pert`);
  await tab.waitForFunction(() => document.querySelector('.fs-graph-node'));
  // At zoom 1, scrolled until nodes in view have a head on their trailing side, as `orthogonal` routes some edges there.
  const find = () => {
    const out = [];
    const tips = [...document.querySelectorAll('.fs-graph-edges path[data-id]:not([data-joined])')].map((p) => new DOMPoint(p.getPointAtLength(p.getTotalLength()).x, p.getPointAtLength(p.getTotalLength()).y).matrixTransform(p.getScreenCTM()));
    for (const n of document.querySelectorAll('.fs-graph-node')) {
      const r = n.getBoundingClientRect();
      if (r.left < 0 || r.right > innerWidth - 20 || r.bottom > innerHeight - 40 || r.top < 80) continue;
      const heads = tips.filter((s) => Math.abs(s.x - r.right) < 1 && s.y > r.top && s.y < r.bottom).map((s) => s.y);
      if (heads.length) out.push({ id: n.dataset.id, x: r.left + 20, y: r.top + 10, heads });
    }
    return out.slice(0, 4);
  };
  let targets = [];
  for (let k = 0; k < 40 && !targets.length; k++) {
    await tab.evaluate((k) => { const el = document.querySelector('.fs-graph'); el.scrollTo((k % 8) * 1000, Math.floor(k / 8) * 600); }, k);
    await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    targets = await tab.evaluate(find);
  }
  assert.ok(targets.length > 0, 'a node in view has a head on its trailing side');
  for (const t of targets) {
    await tab.mouse.move(t.x, t.y);
    const handle = await tab.evaluate(() => { const r = document.querySelector('.fs-graph-handle')?.getBoundingClientRect(); return r && r.top + r.height / 2; });
    assert.ok(handle !== undefined, `node ${t.id}: the handle shows`);
    for (const h of t.heads) assert.ok(Math.abs(handle - h) >= 14 - 0.5, `node ${t.id}: the handle at ${handle} clears the head at ${h}`);
  }
  await tab.close();
});

test('edge text keeps off the arrow heads', { skip }, async () => {
  const tab = await open('graph-flowchart.html');
  const over = await tab.evaluate(() => {
    const tips = [...document.querySelectorAll('.fs-graph-edges path[data-id]')].map((p) => p.getPointAtLength(p.getTotalLength()));
    const bad = [];
    for (const t of document.querySelectorAll('.fs-graph-edges text')) {
      const b = t.getBBox();
      for (const q of tips) if (q.x > b.x - 4 && q.x < b.x + b.width + 4 && q.y > b.y - 4 && q.y < b.y + b.height + 4) bad.push(t.textContent);
    }
    return { labels: document.querySelectorAll('.fs-graph-edges text').length, bad };
  });
  assert.ok(over.labels > 0, 'the flowchart draws edge text');
  assert.deepEqual(over.bad, []);
  await tab.close();
});
