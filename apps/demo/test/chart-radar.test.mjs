// The radar plot on chart-radar.html: six delivery metrics for two quarters, each on its own range (the row's `max`),
// filled, with range values at the radius ticks and a polygon grid. Each drawn vertex, read back through the layout's
// angle and radius, must be its value's share of its metric's range; the range values must sit on the middle ring, clear
// of the spoke labels and the marks; the open table must hold the drawn values; arrow keys must walk metrics and quarters
// and outline the vertex; `?dir=rtl` must mirror the drawing; no text may leave the svg at a narrow width; axe must find
// no serious or critical violation.
// Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const QUARTERS = [
  { key: 'q1', label: 'Quarter 1' },
  { key: 'q2', label: 'Quarter 2' },
];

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

async function open(query = '', viewport = { width: 1280, height: 900 }) {
  const tab = await browser.newPage({ viewport });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-radar.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** The outlines' vertices, the fills, and the range texts, left to right (an rtl drawing mirrored back), with the layout's angles and radius. */
const read = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot svg');
    const width = Number(svg.getAttribute('width'));
    const layout = window.plot.layout();
    const back = (x) => (layout.rtl ? width - x : x);
    const points = (d) => {
      const t = d.split(' ').filter((v) => v !== 'M' && v !== 'L' && v !== 'Z').map(Number);
      return Array.from({ length: t.length / 2 }, (_, i) => [back(t[2 * i]), t[2 * i + 1]]);
    };
    const paths = [...svg.querySelectorAll('path:not(.fs-chart-cursor)')];
    return {
      outlines: paths.filter((p) => p.getAttribute('stroke-width') === '2').map((p) => ({ stroke: p.getAttribute('stroke'), points: points(p.getAttribute('d')) })),
      fills: paths.filter((p) => p.getAttribute('opacity') === '0.2').map((p) => p.getAttribute('fill')),
      texts: [...svg.querySelectorAll('text[font-size="10"]')].map((t) => ({ text: t.textContent, x: back(Number(t.getAttribute('x'))), y: Number(t.getAttribute('y')), raw: Number(t.getAttribute('x')) })),
      center: layout.center,
      outer: layout.radius()(1),
      angles: window.rows.map((r) => layout.rotation()(r.metric)),
      rows: window.rows,
      width,
      rtl: layout.rtl,
    };
  });

const angleOf = ({ x, y }, [px, py]) => ((Math.atan2(px - x, y - py) * 180) / Math.PI + 360) % 360;
const turnApart = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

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

/** Each quarter's drawn values: per metric with a value, the vertex's share of the outer radius times the metric's max. */
function drawnValues(d) {
  return QUARTERS.map((q, k) => {
    const metrics = d.rows.flatMap((r, c) => (r[q.key] === null ? [] : [c]));
    assert.equal(d.outlines[k].points.length, metrics.length, `${q.label}: a vertex per metric with a value`);
    return d.outlines[k].points.map((p, i) => {
      const c = metrics[i];
      assert.ok(turnApart(angleOf(d.center, p), d.angles[c]) <= 0.01, `${q.label} ${d.rows[c].metric}: on its spoke at ${d.angles[c]} degrees`);
      return { c, value: (Math.hypot(p[0] - d.center.x, p[1] - d.center.y) / d.outer) * d.rows[c].max };
    });
  });
}

test('each vertex reads back to its value on its own range', { skip }, async () => {
  const tab = await open();
  const d = await read(tab);
  assert.deepEqual(d.angles, [0, 60, 120, 180, 240, 300], 'six metrics a sixth of a turn apart, the first at 12 o clock');
  drawnValues(d).forEach((list, k) =>
    list.forEach(({ c, value }) => {
      const want = d.rows[c][QUARTERS[k].key];
      // 0.01 px of the outer radius, on the metric's range.
      assert.ok(Math.abs(value - want) <= (0.011 / d.outer) * d.rows[c].max, `${QUARTERS[k].label} ${d.rows[c].metric}: drawn ${value}, data ${want}`);
    }),
  );
  assert.equal(d.fills.length, 2, 'both quarters filled');
  assert.deepEqual(d.fills, d.outlines.map((o) => o.stroke), 'each fill in its outline color');
  const name = await tab.evaluate(() => document.querySelector('.fs-plot svg').getAttribute('aria-label'));
  assert.equal(name, 'Delivery metrics by quarter. Quarter 1: 6 metrics, highest On-time tasks at 82 of 100. Quarter 2: 5 metrics, highest On-time tasks at 91 of 100');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('range values sit on the middle ring of their spokes, none on the outer ring where the spoke labels are', { skip }, async () => {
  const tab = await open();
  const d = await read(tab);
  assert.ok(d.texts.length >= 4, `range values on most spokes: ${d.texts.map((t) => t.text)}`);
  const spokes = new Set();
  for (const t of d.texts) {
    // The spoke the text is beside: the nearest in angle, as it is 4 to 10 px off the spoke at half the outer radius.
    const c = d.angles.map((a, k) => [turnApart(angleOf(d.center, [t.x, t.y]), a), k]).sort((a, b) => a[0] - b[0])[0][1];
    spokes.add(c);
    const radius = Math.hypot(t.x - d.center.x, t.y - d.center.y);
    // 4 px off the spoke, 6 px more where the text is centered above or below it.
    const off = Math.abs(Math.cos((d.angles[c] * Math.PI) / 180)) > 0.3 ? 4 : 10;
    assert.equal(t.text, String(d.rows[c].max / 2), `${d.rows[c].metric}: the middle ring's value`);
    assert.ok(Math.abs(radius - Math.hypot(d.outer / 2, off)) <= 0.02, `${d.rows[c].metric} ${t.text}: on the middle ring`);
  }
  assert.equal(spokes.size, d.texts.length, 'one value a spoke');
  await tab.close();
});

test('no range value touches a spoke label or a mark, ltr and rtl', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const boxes = await tab.evaluate(() => {
      const box = (t) => {
        const b = t.getBBox();
        return { text: t.textContent || 'mark', x: b.x, y: b.y, r: b.x + b.width, b: b.y + b.height };
      };
      const svg = document.querySelector('.fs-plot svg');
      return {
        ticks: [...svg.querySelectorAll('text[font-size="10"]')].map(box),
        labels: [...svg.querySelectorAll('text:not([font-size])')].map(box),
        marks: [...svg.querySelectorAll('path[fill^="var(--fs-chart-surface"]')].map(box),
      };
    });
    assert.equal(boxes.labels.length, 6, `${query}: a label per spoke`);
    assert.equal(boxes.marks.length, 11, `${query}: a mark per value`);
    assert.ok(boxes.ticks.length >= 4, query);
    for (const t of boxes.ticks)
      for (const l of [...boxes.labels, ...boxes.marks]) assert.ok(t.r <= l.x || l.r <= t.x || t.b <= l.y || l.b <= t.y, `${query}: ${t.text} [${t.x}, ${t.y}, ${t.r}, ${t.b}] clears ${l.text} [${l.x}, ${l.y}, ${l.r}, ${l.b}]`);
    await tab.close();
  }
});

test('the open table rows are the drawn values', { skip }, async () => {
  const tab = await open();
  const d = await read(tab);
  const drawn = drawnValues(d);
  const [table, ...rest] = await tables(tab);
  assert.equal(rest.length, 0, 'one wide table');
  assert.deepEqual([table.caption, table.head], ['Delivery metrics by quarter', ['Metric', 'Quarter 1', 'Quarter 2']]);
  assert.equal(table.body.length, d.rows.length);
  table.body.forEach(([metric, ...cells], c) => {
    assert.equal(metric, d.rows[c].metric);
    cells.forEach((cell, k) => {
      const at = drawn[k].find((v) => v.c === c);
      if (!at) return assert.equal(cell, 'No value', `${QUARTERS[k].label} ${metric}`);
      assert.ok(Math.abs(Number(cell) - at.value) <= (0.011 / d.outer) * d.rows[c].max, `${QUARTERS[k].label} ${metric}: ${cell} is the drawn ${at.value}`);
    });
  });
  await tab.close();
});

test('arrow keys walk metrics and quarters and outline the vertex', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const d = await read(tab);
    const [forward, back] = query ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    const press = async (k) => {
      await tab.keyboard.press(k);
      return tab.evaluate(() => {
        const r = document.querySelector('.fs-plot rect.fs-chart-cursor');
        const box = r && [Number(r.getAttribute('x')), Number(r.getAttribute('y')), Number(r.getAttribute('width')), Number(r.getAttribute('height'))];
        return { live: document.querySelector('.fs-plot .fs-chart-live').textContent, box };
      });
    };
    await tab.focus('.fs-plot svg');
    const first = await press(forward);
    assert.equal(first.live, 'On-time tasks, Quarter 1: 82', query);
    const [x, y, w, h] = first.box;
    const vertex = d.outlines[0].points[0];
    assert.ok(Math.abs((d.rtl ? d.width - (x + w / 2) : x + w / 2) - vertex[0]) <= 3 && Math.abs(y + h / 2 - vertex[1]) <= 3, `${query}: the cursor surrounds the vertex`);
    assert.equal((await press(forward)).live, 'Throughput, Quarter 1: 24', query);
    assert.equal((await press('ArrowDown')).live, 'Throughput, Quarter 2: 31', `${query}: the same metric of the next quarter`);
    assert.equal((await press('End')).live, 'Test coverage, Quarter 2: 70', query);
    assert.equal((await press(back)).live, 'Estimate accuracy, Quarter 2: 0.85', `${query}: Releases has no Quarter 2 value and is no stop`);
    assert.equal((await press('ArrowUp')).live, 'Estimate accuracy, Quarter 1: 0.72', query);
    assert.equal((await press('Home')).live, 'On-time tasks, Quarter 1: 82', query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('rtl mirrors every vertex and range value', { skip }, async () => {
  const ltrTab = await open();
  const l = await read(ltrTab);
  await ltrTab.close();
  const rtlTab = await open('?dir=rtl');
  const r = await read(rtlTab);
  await rtlTab.close();
  assert.equal(r.rtl, true);
  // `read` mirrors an rtl drawing back, so a mirror image reads as the same points.
  r.outlines.forEach((o, i) => o.points.forEach((p, k) => assert.ok(Math.abs(p[0] - l.outlines[i].points[k][0]) <= 0.011 && p[1] === l.outlines[i].points[k][1], `outline ${i} vertex ${k}`)));
  r.texts.forEach((t, i) => assert.ok(Math.abs(t.raw - (r.width - l.texts[i].raw)) <= 0.011 && t.y === l.texts[i].y, `${t.text} mirrored`));
});

test('no text leaves the svg at a narrow width', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query, { width: 380, height: 700 });
    const outside = await tab.evaluate(() => {
      const svg = document.querySelector('.fs-plot svg').getBoundingClientRect();
      // Firefox's text boxes run up to about 6 px wider than the glyphs (the canvas measure), so 3 px on a side is box, not ink.
      return [...document.querySelectorAll('.fs-plot svg text')].map((t) => [t.textContent, t.getBoundingClientRect()]).filter(([, b]) => b.left < svg.left - 3 || b.right > svg.right + 3 || b.top < svg.top).map(([t]) => t);
    });
    assert.deepEqual(outside, [], query);
    await tab.close();
  }
});

test('a second row for a metric is refused and the plot stays', { skip }, async () => {
  const tab = await open();
  const state = await tab.evaluate(() => {
    let error;
    try {
      window.plot.setDataset([...window.rows, { metric: 'Throughput', q1: 1, q2: 1, max: 2 }]);
    } catch (e) {
      error = e.message;
    }
    return { error, outlines: document.querySelectorAll('.fs-plot path[stroke-width="2"]').length };
  });
  assert.deepEqual(state, { error: 'radar radar-1 has two rows for metric Throughput', outlines: 2 });
  await tab.close();
});

test('axe finds no serious or critical violation, ltr and rtl, table open', { skip }, async () => {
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
