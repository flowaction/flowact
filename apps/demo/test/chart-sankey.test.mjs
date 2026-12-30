// The sankey plot on chart-sankey.html: hours from two projects through three teams to three kinds of work. Each node,
// read back from its drawn rect, must be as tall as the larger of its totals in and out, and each link band as thick as
// its value at both ends, on one scale; the links of a node must stack without overlap; the open node and link tables
// must hold the drawn values; arrow keys must step through the nodes, then the links, announcing names and values with
// the cursor on each shape; `?dir=rtl` must mirror the plot; a cycle must be refused with the plot kept; axe must find
// no serious or critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
/** The page's links, and each node's totals in and out counted by hand from them. */
const LINKS = [
  ['Atlas', 'Design', 20],
  ['Atlas', 'Build', 40],
  ['Atlas', 'Test', 10],
  ['Beacon', 'Build', 30],
  ['Beacon', 'Test', 15],
  ['Beacon', 'Upkeep', 12],
  ['Design', 'Features', 18],
  ['Design', 'Fixes', 2],
  ['Build', 'Features', 45],
  ['Build', 'Fixes', 15],
  ['Build', 'Upkeep', 10],
  ['Test', 'Fixes', 22],
  ['Test', 'Upkeep', 8],
];
const FLOWS = { Atlas: [0, 70], Beacon: [0, 57], Design: [20, 20], Build: [70, 70], Test: [25, 30], Features: [63, 0], Fixes: [39, 0], Upkeep: [30, 0] };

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

async function open(query = '', viewport = { width: 1280, height: 900 }) {
  const tab = await browser.newPage({ viewport });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-sankey.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

async function tables(tab) {
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  return tab.evaluate(() =>
    [...document.querySelectorAll('.fs-chart-table table')].map((t) => ({
      caption: t.caption.textContent,
      head: [...t.tHead.rows[0].cells].map((c) => c.textContent),
      body: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)),
    })),
  );
}

/**
 * The drawn plot, left to right (an rtl drawing mirrored back): the link bands, each as its top edge's on-curve points
 * and the bottom edge's, back to front; the node rects; and the labels. Bands come in link table order, then rects in
 * node table order.
 */
const read = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot svg');
    const width = Number(svg.getAttribute('width'));
    const rtl = window.plot.layout().rtl;
    const back = (x) => (rtl ? width - x : x);
    const points = (d) => {
      const t = d.split(' ');
      const out = [];
      for (let i = 0; i < t.length; ) {
        const n = t[i] === 'C' ? 6 : t[i] === 'Z' ? 0 : 2;
        if (n) out.push([back(Number(t[i + n - 1])), Number(t[i + n])]);
        i += n + 1;
      }
      return out;
    };
    const bands = [...svg.querySelectorAll('path:not(.fs-chart-cursor)')].map((p) => {
      const v = points(p.getAttribute('d'));
      return { d: p.getAttribute('d'), fill: p.getAttribute('fill'), raw: v, top: v.slice(0, v.length / 2), bottom: v.slice(v.length / 2).reverse() };
    });
    const nodes = [...svg.querySelectorAll('rect:not(.fs-chart-cursor)')].map((r) => {
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(r.getAttribute(k)));
      return { x: rtl ? width - x - w : x, y, width: w, height: h, fill: r.getAttribute('fill') };
    });
    const texts = [...svg.querySelectorAll('text')].map((t) => ({ text: t.textContent, x: back(Number(t.getAttribute('x'))), raw: Number(t.getAttribute('x')), y: Number(t.getAttribute('y')) }));
    return { bands, nodes, texts, width, rtl };
  });

const key = async (tab, k) => {
  await tab.keyboard.press(k);
  return tab.evaluate(() => {
    const cursor = document.querySelector('.fs-plot path.fs-chart-cursor');
    return { live: document.querySelector('.fs-plot .fs-chart-live').textContent.replaceAll('\u200B', ''), cursor: cursor?.isConnected ? cursor.getAttribute('d') : null };
  });
};

test('nodes are as tall as the larger of their totals and links as thick as their values, on one scale', { skip }, async () => {
  const tab = await open();
  const drawn = await read(tab);
  const [nodeTable, linkTable] = await tables(tab);
  const names = nodeTable.body.map((r) => r[0]);
  assert.deepEqual([...names].sort(), Object.keys(FLOWS).sort());
  const scale = drawn.nodes[0].height / Math.max(...FLOWS[names[0]]);
  drawn.nodes.forEach((r, i) => assert.ok(Math.abs(r.height - Math.max(...FLOWS[names[i]]) * scale) <= 0.02, `${names[i]}: ${r.height} px`));
  assert.equal(drawn.bands.length, 13);
  linkTable.body.forEach(([from, to], k) => {
    const value = LINKS.find(([f, t]) => f === from && t === to)[2];
    const { top, bottom } = drawn.bands[k];
    for (const end of [0, top.length - 1]) assert.ok(Math.abs(bottom[end][1] - top[end][1] - value * scale) <= 0.02, `${from} to ${to}: ${value} thick at ${end ? 'its target' : 'its source'}`);
    const [source, target] = [drawn.nodes[names.indexOf(from)], drawn.nodes[names.indexOf(to)]];
    assert.ok(Math.abs(top[0][0] - (source.x + source.width)) <= 0.02 && Math.abs(top.at(-1)[0] - target.x) <= 0.02, `${from} to ${to} joins the node edges`);
    assert.ok(top[0][1] >= source.y - 0.02 && bottom[0][1] <= source.y + source.height + 0.02, `${from} to ${to} leaves inside ${from}`);
    assert.ok(top.at(-1)[1] >= target.y - 0.02 && bottom.at(-1)[1] <= target.y + target.height + 0.02, `${from} to ${to} arrives inside ${to}`);
  });
  for (const name of names) {
    const out = linkTable.body.flatMap(([from], k) => (from === name ? [drawn.bands[k]] : [])).map((b) => [b.top[0][1], b.bottom[0][1]]).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < out.length; i++) assert.ok(out[i][0] >= out[i - 1][1] - 0.02, `${name}: links ${i - 1} and ${i} do not overlap`);
  }
  assert.deepEqual(drawn.texts.map((t) => t.text).sort(), names.map((n) => `${n} ${Math.max(...FLOWS[n])}`).sort(), 'labels give names and values');
  const name = await tab.evaluate(() => document.querySelector('.fs-plot svg').getAttribute('aria-label'));
  assert.equal(name, 'Hours by project, team, and work. Hours: 8 nodes, 13 links, total flow 127');
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-chart-legend').hidden), true, 'no legend');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the open tables are the drawn nodes and links', { skip }, async () => {
  const tab = await open();
  const drawn = await read(tab);
  const got = await tables(tab);
  assert.deepEqual(got.map((t) => [t.caption, t.head]), [['Hours: nodes', ['Node', 'In', 'Out']], ['Hours: links', ['Source', 'Target', 'Hours']]]);
  const [nodeTable, linkTable] = got;
  for (const [name, inOut] of nodeTable.body.map((r) => [r[0], r.slice(1).map(Number)])) assert.deepEqual(inOut, FLOWS[name], name);
  assert.deepEqual(linkTable.body.map(([f, t, v]) => [f, t, Number(v)]).sort(), [...LINKS].sort());
  const scale = drawn.nodes[0].height / Math.max(...FLOWS[nodeTable.body[0][0]]);
  linkTable.body.forEach(([from, to, value], k) => assert.ok(Math.abs((drawn.bands[k].bottom[0][1] - drawn.bands[k].top[0][1]) / scale - Number(value)) <= 0.01, `${from} to ${to}: the row is the drawn ${value}`));
  await tab.close();
});

test('arrow keys step through the nodes, then the links, and announce names and values', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const { bands } = await tab.evaluate(() => ({ bands: [...document.querySelectorAll('.fs-plot svg path:not(.fs-chart-cursor)')].map((p) => p.getAttribute('d')) }));
    const [nodeTable, linkTable] = await tables(tab);
    const [forward, back] = query ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    await tab.focus('.fs-plot svg');
    const said = [];
    for (let i = 0; i < 21; i++) said.push(await key(tab, forward));
    nodeTable.body.forEach(([name, incoming, outgoing], i) => {
      assert.equal(said[i].live, `${name}, Hours: in ${incoming}, out ${outgoing}`, `${query} node ${i}`);
      assert.match(said[i].cursor ?? 'rect', /^M [\d.]+ [\d.]+ L/, `${query} node ${i}: the cursor outlines the node`);
    });
    linkTable.body.forEach(([from, to, value], k) => {
      assert.equal(said[8 + k].live, `${from} to ${to}, Hours: ${value}`, `${query} link ${k}`);
      assert.equal(said[8 + k].cursor, bands[k], `${query} link ${k}: the cursor outlines the band`);
    });
    assert.equal((await key(tab, forward)).live, said[20].live, `${query}: the last link stays`);
    assert.equal((await key(tab, 'Home')).live, said[0].live, query);
    assert.equal((await key(tab, back)).live, said[0].live, `${query}: the first node stays`);
    assert.equal((await key(tab, 'End')).live, said[20].live, query);
    assert.equal((await key(tab, back)).live, said[19].live, query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('rtl mirrors every node, link, and label', { skip }, async () => {
  const ltrTab = await open();
  const l = await read(ltrTab);
  await ltrTab.close();
  const rtlTab = await open('?dir=rtl');
  const r = await read(rtlTab);
  await rtlTab.close();
  assert.equal(r.rtl, true);
  // `read` mirrors an rtl drawing back, so a mirror image reads as the same points.
  assert.equal(r.nodes.length, l.nodes.length);
  r.nodes.forEach((n, i) => assert.ok(['x', 'y', 'width', 'height'].every((k) => Math.abs(n[k] - l.nodes[i][k]) <= 0.011) && n.fill === l.nodes[i].fill, `node ${i}`));
  assert.equal(r.bands.length, l.bands.length);
  r.bands.forEach((b, i) => b.raw.forEach((p, k) => assert.ok(Math.abs(p[0] - l.bands[i].raw[k][0]) <= 0.011 && p[1] === l.bands[i].raw[k][1], `band ${i} point ${k}`)));
  assert.equal(r.texts.length, l.texts.length);
  r.texts.forEach((t, i) => assert.ok(t.text === l.texts[i].text && Math.abs(t.x - l.texts[i].x) <= 0.011 && t.y === l.texts[i].y && Math.abs(t.raw - (r.width - l.texts[i].raw)) <= 0.011, `${t.text} mirrored`));
});

test('series setters redraw: link colors follow the target, node width', { skip }, async () => {
  const tab = await open();
  await tab.evaluate(() => window.plot.setSeries([window.sankey({ ...window.flow, linkColor: 'target', nodeWidth: 24 })]));
  const drawn = await read(tab);
  const [nodeTable, linkTable] = await tables(tab);
  const names = nodeTable.body.map((r) => r[0]);
  assert.ok(drawn.nodes.every((n) => n.width === 24));
  linkTable.body.forEach(([, to], k) => assert.equal(drawn.bands[k].fill, drawn.nodes[names.indexOf(to)].fill, `link ${k} takes ${to}'s color`));
  await tab.close();
});

test('a cycle is refused with a RangeError and the plot stays', { skip }, async () => {
  const tab = await open();
  const state = await tab.evaluate(() => {
    const count = () => document.querySelectorAll('.fs-plot path:not(.fs-chart-cursor)').length;
    let error;
    try {
      window.plot.setDataset([...window.rows, { from: 'Upkeep', to: 'Beacon', hours: 1 }]);
    } catch (e) {
      error = `${e.constructor.name}: ${e.message}`;
    }
    return { error, count: count() };
  });
  assert.deepEqual(state, { error: 'RangeError: sankey sankey-1 has a cycle: Beacon -> Upkeep -> Beacon', count: 13 });
  await tab.close();
});

test('axe finds no serious or critical violation, ltr and rtl, tables open', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    await tables(tab);
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});
