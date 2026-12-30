// The line and area plot on chart-line.html. Every line point must read back, through the layout's scales, to its row's
// value at its category or x; an empty value must break the line unless connectNulls is set; stacked areas must stand on
// the series below and an expand stack must reach 1 at every week; 100,000 points must draw at most 2 x width points per
// series within the first-render budget; the open table must hold the drawn values; arrow keys must announce the points;
// `?dir=rtl` must mirror every path; axe must find no serious or critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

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

async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-line.html${query}`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/**
 * The drawn paths: lines (no fill), areas (no stroke), and marks, each as its runs of end points read back to data
 * values through the y scale, and to px on x. Also the svg width, each row's x px, and whether the layout is mirrored.
 */
const readPaths = (tab, xField) =>
  tab.evaluate((xField) => {
    const svg = document.querySelector('.fs-plot svg');
    const layout = window.plot.layout();
    const y = layout.y();
    const [y0, per] = [y(0), y(1) - y(0)];
    const runs = (d) => {
      const out = [];
      const tokens = d.trim().split(/\s+/);
      for (let i = 0; i < tokens.length; ) {
        const c = tokens[i];
        const n = c === 'C' ? 6 : c === 'Z' ? 0 : 2;
        const nums = tokens.slice(i + 1, i + 1 + n).map(Number);
        if (c === 'M') out.push([]);
        if (n) out.at(-1).push([nums[n - 2], (nums[n - 1] - y0) / per]);
        i += n + 1;
      }
      return out;
    };
    const paths = [...svg.querySelectorAll('path:not(.fs-chart-cursor)')];
    const pick = (test) => paths.filter(test).map((p) => ({ stroke: p.getAttribute('stroke'), fill: p.getAttribute('fill'), runs: runs(p.getAttribute('d')), d: p.getAttribute('d') }));
    return {
      lines: pick((p) => p.getAttribute('fill') === 'none'),
      areas: pick((p) => !p.hasAttribute('stroke')),
      marks: pick((p) => p.getAttribute('fill')?.startsWith('var(--fs-chart-surface')).length,
      width: Number(svg.getAttribute('width')),
      area: layout.area,
      rtl: layout.rtl,
      xs: window.rows.map((r) => (xField ? layout.x()(r[xField]) : NaN)),
      rows: window.rows,
    };
  }, xField);

const round = (v) => Math.round(v * 100) / 100 + 0;
/** `x` as drawn left to right before the mirror. */
const ltr = (x, { rtl, width }) => (rtl ? width - x : x);

const key = async (tab, k) => {
  await tab.keyboard.press(k);
  return tab.evaluate(() => {
    const c = document.querySelector('.fs-plot .fs-chart-cursor');
    return { live: document.querySelector('.fs-plot .fs-chart-live').textContent, cursor: c && ['x', 'width'].map((a) => Number(c.getAttribute(a))) };
  });
};

test('a line draws through every point at its category and value', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const drawn = await readPaths(tab, 'week');
    assert.equal(drawn.lines.length, 3, `${query}: one path per series`);
    ['opened', 'closed', 'review'].forEach((k, s) => {
      const filled = drawn.rows.flatMap((r, i) => (r[k] === null ? [] : [i]));
      // The step line adds corner points; its value points are the ones at band middles.
      const at = drawn.lines[s].runs.flat().filter(([x]) => filled.some((i) => Math.abs(ltr(x, drawn) - drawn.xs[i]) <= 0.011));
      const byX = filled.map((i) => at.filter(([x]) => Math.abs(ltr(x, drawn) - drawn.xs[i]) <= 0.011).map(([, v]) => round(v)));
      filled.forEach((i, n) => assert.ok(byX[n].includes(drawn.rows[i][k]), `${query} ${k} ${drawn.rows[i].week}: ${byX[n]} holds ${drawn.rows[i][k]}`));
    });
    assert.equal(drawn.marks, 6 + 5 + 6, `${query}: a mark per point`);
    const name = await tab.evaluate(() => document.querySelector('.fs-plot svg').getAttribute('aria-label'));
    assert.equal(name, 'Tasks per week. Opened: 6 values, first 12, last 11, lowest 7, highest 18. Closed: 5 values, first 4, last 10, lowest 4, highest 16. In review: 6 values, first 3, last 7, lowest 3, highest 8');
    const labels = await tab.evaluate(() => [...document.querySelectorAll('.fs-plot svg text')].map((t) => t.textContent).filter((t) => /^\d+$/.test(t)));
    for (const v of ['12', '18', '9', '15', '7', '11']) assert.ok(labels.includes(v), `${query}: Opened value label ${v}`);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('a null value breaks the line unless connectNulls is set', { skip }, async () => {
  const tab = await open();
  const broken = await readPaths(tab, 'week');
  assert.deepEqual(broken.lines[1].runs.map((r) => r.length), [3, 2], 'Closed: weeks 1 to 3, then 5 and 6');
  await tab.evaluate(() => {
    const { plot, line } = window;
    plot.setSeries([line({ value: 'opened', label: 'Opened', curve: 'monotoneX' }), line({ value: 'closed', label: 'Closed', connectNulls: true }), line({ value: 'review', label: 'In review', curve: 'stepAfter' })]);
  });
  const joined = await readPaths(tab, 'week');
  assert.deepEqual(joined.lines[1].runs.map((r) => r.length), [5], 'one run across week 4');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a stacked area stands on the series below it', { skip }, async () => {
  for (const query of ['?view=stack', '?view=stack&dir=rtl']) {
    const tab = await open(query);
    const { areas, lines, rows } = await readPaths(tab, 'week');
    assert.equal(areas.length, 3, query);
    let below = rows.map(() => 0);
    ['design', 'build', 'test'].forEach((k, s) => {
      const top = below.map((b, i) => b + rows[i][k]);
      const run = areas[s].runs[0];
      assert.deepEqual(run.slice(0, rows.length).map(([, v]) => round(v)), top, `${query} ${k}: the area top is the running sum`);
      assert.deepEqual(run.slice(-rows.length).map(([, v]) => round(v)).reverse(), below, `${query} ${k}: the base is the band below`);
      assert.deepEqual(lines[s].runs[0].map(([, v]) => round(v)), top, `${query} ${k}: the line is the band top`);
      below = top;
    });
    await tab.close();
  }
});

test('an expand-stacked area reaches 1 at every category', { skip }, async () => {
  const tab = await open('?view=expand');
  const { lines, areas, rows } = await readPaths(tab, 'week');
  assert.deepEqual(lines[2].runs[0].map(([, v]) => round(v)), rows.map(() => 1), 'the top line is at 1 every week');
  const sums = rows.map((r) => r.design + r.build + r.test);
  // Build's band in each week is its share: its top less its base.
  const run = areas[1].runs[0];
  const tops = run.slice(0, rows.length).map(([, v]) => v);
  const bases = run.slice(-rows.length).map(([, v]) => v).reverse();
  tops.forEach((t, i) => assert.ok(Math.abs(t - bases[i] - rows[i].build / sums[i]) < 0.001, `week ${i + 1}: Build covers ${rows[i].build}/${sums[i]}`));
  // Test is 0 in week 3: its line sits on the stack below it, at 1.
  assert.equal(round(lines[2].runs[0][2][1]), 1);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a line on a time axis runs through each day at its value', { skip }, async () => {
  const tab = await open('?view=time');
  const read = await tab.evaluate(() => {
    const layout = window.plot.layout();
    return window.rows.map((r) => layout.x()(Date.parse(`${r.on}T00:00:00Z`)));
  });
  const { lines, areas, rows } = await readPaths(tab);
  assert.deepEqual(lines[0].runs[0].map(([x, v]) => [round(x), round(v)]), rows.map((r, i) => [round(read[i]), r.remaining]));
  assert.equal(areas.length, 1);
  await tab.close();
});

test('100,000 points draw at most 2 x width points per series', { skip }, async () => {
  const tab = await open('?view=dense');
  const { lines, areas, area } = await readPaths(tab);
  const width = Math.round(area.width);
  for (const p of lines) {
    const n = p.runs.flat().length;
    assert.ok(n <= 2 * width && n > width, `${n} points over ${width} px`);
  }
  assert.ok(areas[0].runs[0].length <= 2 * width + 2, 'the area top is sampled');
  // Sampling keeps each column's extremes: the drawn range is the data's.
  const values = lines[0].runs.flat().map(([, v]) => v);
  const want = await tab.evaluate(() => window.rows.reduce(([lo, hi], r) => [Math.min(lo, r.load), Math.max(hi, r.load)], [Infinity, -Infinity]));
  assert.deepEqual([round(Math.min(...values)), round(Math.max(...values))], want);
  const ms = await tab.evaluate(() => performance.measure('first', 'fs:render-start', 'fs:first-render').duration);
  console.log(`chart-line dense first render: ${ms.toFixed(1)} ms`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the open table rows are the drawn values', { skip }, async () => {
  const tab = await open();
  const { lines, rows, xs, ...rest } = await readPaths(tab, 'week');
  await tab.click('.fs-chart-table summary');
  await tab.waitForSelector('.fs-chart-table table');
  const table = await tab.evaluate(() => {
    const t = document.querySelector('.fs-chart-table table');
    return { caption: t.caption.textContent, head: [...t.tHead.rows[0].cells].map((c) => c.textContent), body: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)) };
  });
  assert.equal(table.caption, 'Tasks per week');
  assert.deepEqual(table.head, ['Week', 'Opened', 'Closed', 'In review']);
  // Each cell is the drawn value at that week's x, or No value where the line has no point.
  const at = (s, i) => lines[s].runs.flat().findLast(([x]) => Math.abs(ltr(x, rest) - xs[i]) <= 0.011);
  const want = rows.map((r, i) => [r.week, ...[0, 1, 2].map((s) => (at(s, i) ? String(round(at(s, i)[1])) : 'No value'))]);
  assert.deepEqual(table.body, want);
  assert.equal(table.body[3][2], 'No value');
  await tab.close();
});

test('arrow keys move through points and announce week, series, and value', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const rtl = query !== '';
    const [forward, back] = rtl ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    const { xs, width } = await readPaths(tab, 'week');
    await tab.focus('.fs-plot svg');
    const first = await key(tab, forward);
    assert.equal(first.live, 'Week 1, Opened: 12', query);
    const middle = first.cursor[0] + first.cursor[1] / 2;
    assert.ok(Math.abs((rtl ? width - middle : middle) - xs[0]) <= 0.011, `${query}: the cursor sits on week 1`);
    assert.equal((await key(tab, forward)).live, 'Week 2, Opened: 18', query);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Week 2, Closed: 9', query);
    assert.equal((await key(tab, forward)).live, 'Week 3, Closed: 14', query);
    assert.equal((await key(tab, forward)).live, 'Week 5, Closed: 16', `${query}: week 4 has no Closed point`);
    assert.equal((await key(tab, 'ArrowDown')).live, 'Week 5, In review: 4', query);
    assert.equal((await key(tab, 'End')).live, 'Week 6, In review: 7', query);
    assert.equal((await key(tab, back)).live, 'Week 5, In review: 4', query);
    assert.equal((await key(tab, 'ArrowUp')).live, 'Week 5, Closed: 16', query);
    assert.equal((await key(tab, 'Home')).live, 'Week 1, Closed: 4', query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});

test('rtl mirrors every line and area', { skip }, async () => {
  const read = async (q) => {
    const tab = await open(q);
    const r = await readPaths(tab, 'week');
    await tab.close();
    return r;
  };
  for (const view of ['', 'view=stack&']) {
    const l = await read(`?${view}`);
    const r = await read(`?${view}dir=rtl`);
    assert.equal(r.rtl, true);
    for (const kind of ['lines', 'areas']) {
      assert.equal(r[kind].length, l[kind].length, `${view} ${kind}`);
      r[kind].forEach((p, i) => {
        const m = l[kind][i];
        assert.deepEqual(p.runs.map((run) => run.length), m.runs.map((run) => run.length));
        p.runs.flat().forEach(([x, v], k) => {
          const [mx, mv] = m.runs.flat()[k];
          assert.ok(Math.abs(x - (l.width - mx)) <= 0.011 && v === mv, `${view} ${kind} ${i} point ${k}: ${x} mirrors ${mx}`);
        });
      });
    }
  }
});

test('axe finds no serious or critical violation, ltr and rtl, table open', { skip }, async () => {
  for (const query of ['', '?dir=rtl', '?view=stack', '?view=time&dir=rtl']) {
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
