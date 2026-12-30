// The scatter and bubble plot on chart-scatter.html. Every drawn point must read back, through the layout's scales, to
// its row's x and y; a bubble's radius must follow the square root of its value and its fill the color map; the open
// table must hold the drawn values and arrow keys must announce them; `?dir=rtl` must mirror every point. In the dense
// view 1,000 points must draw a circle each, 100,000 one svg path per series, and past 100,000 (or past 10,000 bubbles)
// one canvas whose painted px sit at the rows' places. axe must find no serious or critical violation. Builds the demo
// into a temp dir.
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

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-scatter.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/**
 * The drawn point marks, in draw order: circles and marker paths with their center, radius (half the width), and fill,
 * each center read back to data values through the layout's scales (left to right first, in rtl). Also the svg width.
 */
const readPoints = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-plot .fs-chart-svg');
    const layout = window.plot.layout();
    const width = Number(svg.getAttribute('width'));
    const [x, y] = [layout.x(), layout.y()];
    const value = (f, px) => (px - f(0)) / (f(1) - f(0));
    const read = (cx, cy, r, fill) => ({ cx, cy, r, fill, x: value(x, layout.rtl ? width - cx : cx), y: value(y, cy) });
    const marks = [...svg.querySelectorAll(':scope > circle, :scope > path[fill]:not(.fs-chart-cursor):not([fill="none"])')].map((e) => {
      if (e.tagName === 'circle') return read(...['cx', 'cy', 'r'].map((a) => Number(e.getAttribute(a))), e.getAttribute('fill'));
      // A marker outline's vertices average to its center.
      const nums = e.getAttribute('d').match(/-?[\d.]+/g).map(Number);
      const [xs, ys] = [nums.filter((_, k) => k % 2 === 0), nums.filter((_, k) => k % 2 === 1)];
      const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
      return read(avg(xs), avg(ys), (Math.max(...xs) - Math.min(...xs)) / 2, e.getAttribute('fill'));
    });
    return { marks, width, rtl: layout.rtl, rows: window.rows };
  });

const round = (v) => Math.round(v * 100) / 100 + 0;
/** Each team's rows with an x and a y, in x order, then y: the order the points draw. */
const team = (rows, name) =>
  rows
    .filter((r) => r.team === name && r.logged !== null)
    .map((r) => [r.estimate, r.logged])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);

const key = async (tab, k) => {
  await tab.keyboard.press(k);
  return tab.evaluate(() => document.querySelector('.fs-plot .fs-chart-live').textContent);
};

test('each point draws at its row x and y', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const { marks, rows } = await readPoints(tab);
    const [platform, mobile] = [team(rows, 'Platform'), team(rows, 'Mobile')];
    assert.equal(marks.length, platform.length + mobile.length, `${query}: a mark per row with a logged value`);
    assert.deepEqual(marks.map((m) => [round(m.x), round(m.y)]), [...platform, ...mobile], `${query}: centers read back to the rows`);
    assert.ok(marks.slice(0, platform.length).every((m) => round(m.r) === 4), 'Platform: circles 8 px across');
    assert.ok(marks.slice(platform.length).every((m) => round(m.r) === 5), 'Mobile: diamonds 10 px across');
    const name = await tab.evaluate(() => document.querySelector('.fs-plot svg').getAttribute('aria-label'));
    assert.match(name, /^Estimated and logged hours per task\. Platform: 20 points, x from \d+ to \d+, y from \d+ to \d+\. Mobile: 19 points, x from/);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('the open table rows are the drawn values', { skip }, async () => {
  const tab = await open();
  const { marks } = await readPoints(tab);
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  const tables = await tab.evaluate(() =>
    [...document.querySelectorAll('.fs-chart-table table')].map((t) => ({ caption: t.caption.textContent, head: [...t.tHead.rows[0].cells].map((c) => c.textContent), body: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)) })),
  );
  assert.deepEqual(tables.map((t) => [t.caption, t.head]), [['Platform', ['Estimate (h)', 'Logged (h)']], ['Mobile', ['Estimate (h)', 'Logged (h)']]], 'a table per series, headed by the axis titles');
  assert.deepEqual([...tables[0].body, ...tables[1].body], marks.map((m) => [String(round(m.x)), String(round(m.y))]));
  await tab.close();
});

test('arrow keys move through points in x order and announce series, x, and y', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const { rows } = await readPoints(tab);
    const [platform, mobile] = [team(rows, 'Platform'), team(rows, 'Mobile')];
    const say = (s, [x, y]) => `${s}: Estimate (h) ${x}, Logged (h) ${y}`;
    const [forward, back] = query ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    await tab.focus('.fs-plot svg');
    assert.equal(await key(tab, forward), say('Platform', platform[0]), query);
    assert.equal(await key(tab, forward), say('Platform', platform[1]), query);
    assert.equal(await key(tab, 'End'), say('Platform', platform.at(-1)), query);
    assert.equal(await key(tab, 'ArrowDown'), say('Mobile', mobile.at(-1)), query);
    assert.equal(await key(tab, back), say('Mobile', mobile.at(-2)), query);
    assert.equal(await key(tab, 'Home'), say('Mobile', mobile[0]), query);
    const cursor = await tab.evaluate(() => ['x', 'y', 'width'].map((a) => Number(document.querySelector('.fs-plot .fs-chart-cursor').getAttribute(a))));
    assert.equal(cursor[2], 10, `${query}: the cursor outlines the 10 px diamond`);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('a bubble radius grows with the square root of its value by default', { skip }, async () => {
  const tab = await open('?view=bubble');
  const { marks, rows } = await readPoints(tab);
  const sorted = [...rows].sort((a, b) => a.planned - b.planned || a.late - b.late);
  const most = Math.max(...rows.map((r) => r.tasks));
  assert.deepEqual(marks.map((m) => [round(m.x), round(m.y)]), sorted.map((r) => [r.planned, r.late]));
  // 32 px across for the most tasks, down to the 4 px floor: area in proportion to tasks.
  marks.forEach((m, i) => assert.ok(Math.abs(m.r - Math.max(2, 16 * Math.sqrt(sorted[i].tasks / most))) <= 0.006, `${sorted[i].name}: r ${m.r}`));
  const color = (late) => (late < 5 ? '#2f8a4b' : late < 14 ? '#d9822b' : '#c23030');
  assert.deepEqual(marks.map((m) => m.fill), sorted.map((r) => color(r.late)), 'the color map by days late');
  const legend = await tab.evaluate(() => [...document.querySelectorAll('.fs-plot .fs-chart-legend li')].map((li) => li.textContent));
  assert.deepEqual(legend, ['Below 5', '5 to 14', '14 and above']);
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  const head = await tab.evaluate(() => [...document.querySelector('.fs-chart-table thead').rows[0].cells].map((c) => c.textContent));
  assert.deepEqual(head, ['Planned days', 'Days late', 'Size', 'Color value']);
  const live = await (async () => {
    await tab.focus('.fs-plot svg');
    return key(tab, 'ArrowRight');
  })();
  assert.equal(live, `Projects: Planned days ${sorted[0].planned}, Days late ${sorted[0].late}, Size ${sorted[0].tasks} tasks, Color value ${sorted[0].late}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('rtl mirrors every point', { skip }, async () => {
  for (const view of ['', 'view=bubble&']) {
    const read = async (q) => {
      const tab = await open(q);
      const r = await readPoints(tab);
      await tab.close();
      return r;
    };
    const [l, r] = [await read(`?${view}`), await read(`?${view}dir=rtl`)];
    assert.equal(r.rtl, true);
    assert.equal(r.marks.length, l.marks.length);
    r.marks.forEach((m, i) => assert.ok(Math.abs(m.cx - (l.width - l.marks[i].cx)) <= 0.011 && Math.abs(m.cy - l.marks[i].cy) <= 0.011 && Math.abs(m.r - l.marks[i].r) <= 0.011, `${view} point ${i}`));
  }
});

/** What the dense plot drew: svg circles, svg bulk paths and their point count, and the canvas with its painted px. */
const layers = (tab) =>
  tab.evaluate(() => {
    const box = document.querySelector('.fs-plot-box');
    const canvas = box.querySelector('canvas');
    let painted = 0;
    if (canvas) {
      const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 0) painted++;
    }
    const bulk = [...box.querySelectorAll('.fs-chart-svg path[stroke-linecap="round"]')];
    return {
      circles: box.querySelectorAll('.fs-chart-svg circle').length,
      bulk: bulk.map((p) => p.getAttribute('d').split('M').length - 1),
      canvas: canvas && { hidden: canvas.getAttribute('aria-hidden'), painted },
      ms: performance.measure('first', 'fs:render-start', 'fs:first-render').duration,
    };
  });

test('past 100,000 points the plot draws on canvas and the table reads data values', { skip }, async () => {
  const small = await open('?view=dense&points=1000');
  const s = await layers(small);
  assert.deepEqual([s.circles, s.bulk.length, s.canvas], [1000, 0, null], '1,000 points: a circle each');
  await small.close();

  const mid = await open('?view=dense&points=100000');
  const m = await layers(mid);
  assert.deepEqual([m.circles, m.canvas], [0, null], '100,000 points stay svg');
  assert.deepEqual(m.bulk.reduce((a, b) => a + b, 0), 100_000, 'one path per series holds every point');
  // A sample of bulk points read back to their rows: each path's points are its team's rows in x order.
  const back = await mid.evaluate(() => {
    const layout = window.plot.layout();
    const value = (f, px) => (px - f(0)) / (f(1) - f(0));
    const d = document.querySelector('.fs-chart-svg path[stroke-linecap="round"]').getAttribute('d');
    const pts = d.split('M').slice(1).map((p) => p.split('h')[0].trim().split(/\s+/).map(Number));
    const rows = window.rows.filter((r) => r.team === 0).sort((a, b) => a.t - b.t || a.hours - b.hours);
    return [0, 1, 777, 25_000, pts.length - 1].map((k) => [value(layout.x(), pts[k][0]) - rows[k].t, value(layout.y(), pts[k][1]) - rows[k].hours]);
  });
  back.forEach(([dx, dy], k) => assert.ok(Math.abs(dx) < 0.01 && Math.abs(dy) < 0.05, `bulk point ${k} reads back: ${dx}, ${dy}`));
  await mid.close();

  for (const query of ['?view=dense', '?view=dense&dir=rtl']) {
    const tab = await open(query);
    const c = await layers(tab);
    assert.deepEqual([c.circles, c.bulk.length, c.canvas?.hidden], [0, 0, 'true'], `${query}: 120,000 points go to one hidden canvas`);
    assert.ok(c.canvas.painted > 10_000, `${query}: ${c.canvas.painted} painted px`);
    // Every sampled row has painted px at its center, mirrored in rtl.
    const unpainted = await tab.evaluate(() => {
      const layout = window.plot.layout();
      const canvas = document.querySelector('.fs-plot-box canvas');
      const width = Number(canvas.style.width.slice(0, -2));
      const ratio = canvas.width / width;
      const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return window.rows.filter((_, i) => i % 997 === 0).filter((r) => {
        const x = layout.x()(r.t);
        const [col, row] = [Math.floor((layout.rtl ? width - x : x) * ratio), Math.floor(layout.y()(r.hours) * ratio)];
        return px[(row * canvas.width + col) * 4 + 3] === 0;
      }).length;
    });
    assert.equal(unpainted, 0, `${query}: every sampled row is painted where it lies`);
    await tab.click('.fs-chart-table summary');
    await tab.waitForSelector('.fs-chart-table table');
    const table = await tab.evaluate(() => {
      const t = [...document.querySelectorAll('.fs-chart-table table')];
      const rows = window.rows.filter((r) => r.team === 0).sort((a, b) => a.t - b.t || a.hours - b.hours);
      const cells = (r) => [...r.cells].map((c) => c.textContent);
      const fmt = new Intl.NumberFormat();
      return { lengths: t.map((x) => x.tBodies[0].rows.length), first: cells(t[0].tBodies[0].rows[0]), last: cells([...t[0].tBodies[0].rows].at(-1)), want: [rows[0], rows.at(-1)].map((r) => [fmt.format(r.t), fmt.format(r.hours)]) };
    });
    assert.deepEqual(table.lengths, [60_000, 60_000], `${query}: a row per point`);
    assert.deepEqual([table.first, table.last], table.want, `${query}: the table is the data, in x order`);
    console.log(`chart-scatter dense first render${query.includes('rtl') ? ' rtl' : ''}: 1,000 ${s.ms.toFixed(1)} ms, 100,000 svg ${m.ms.toFixed(1)} ms, 120,000 canvas ${c.ms.toFixed(1)} ms`);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }

  const bubbles = await open('?view=dense&points=20000&bubbles');
  const b = await layers(bubbles);
  assert.deepEqual([b.circles, b.bulk.length, b.canvas?.hidden], [0, 0, 'true'], '20,000 bubbles, past 10,000 sized points, go to the canvas');
  assert.ok(b.canvas.painted > 10_000);
  assert.deepEqual(bubbles.errors, []);
  await bubbles.close();
});

test('axe finds no serious or critical violation, ltr and rtl, table open', { skip }, async () => {
  for (const query of ['', '?dir=rtl', '?view=bubble', '?view=bubble&dir=rtl']) {
    const tab = await open(query);
    await tab.click('.fs-chart-table summary');
    await tab.waitForSelector('.fs-chart-table table');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});
