// The sparkline forms on chart-sparkline.html: number arrays at index positions and time points, drawn as a line, a
// filled area and bars. Every line point and bar must read back, through its box, to the value and position it came from;
// a dense bar row must draw one 1 px bar per px column over its values and 0; each name must give the count, first,
// last, lowest and highest value; `?dir=rtl` must mirror every form; axe must find no serious or critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const [H, PAD] = [20, 2];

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

async function open(query) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-sparkline.html${query}`);
  await tab.waitForFunction(() => window.sparks && performance.getEntriesByName('fs:first-render').length > 0);
  tab.errors = errors;
  return tab;
}

/** Each row's input, options, name and drawn marks. */
async function read(query = '') {
  const tab = await open(query);
  const rows = await tab.evaluate(() => {
    const pts = (e) => e?.getAttribute('points').split(' ').map((p) => p.split(',').map(Number));
    return [...document.querySelectorAll('tbody tr, table > tr')].map((tr, i) => {
      const svg = tr.querySelector('svg');
      const s = window.sparks[i];
      const points = typeof s.input[0] === 'number' ? s.input.map((value, at) => ({ at, value })) : s.input;
      return {
        head: tr.querySelector('th').textContent,
        ...s,
        points,
        role: svg.getAttribute('role'),
        label: svg.getAttribute('aria-label'),
        width: Number(svg.getAttribute('width')),
        line: pts(svg.querySelector('polyline')),
        area: pts(svg.querySelector('polygon')),
        bars: [...svg.querySelectorAll('rect')].map((r) => ['x', 'y', 'width', 'height'].map((k) => Number(r.getAttribute(k)))),
      };
    });
  });
  await tab.close();
  assert.deepEqual(tab.errors, []);
  return rows;
}

/** The value at y in a box whose value range is lo..hi. */
const valueAt = (y, lo, hi) => (hi === lo ? lo : hi - ((y - PAD) / (H - 2 * PAD)) * (hi - lo));

function assertLine(r, rtl) {
  const vs = r.points.map((p) => p.value);
  const [lo, hi] = [Math.min(...vs), Math.max(...vs)];
  const [t0, t1] = [r.points[0].at, r.points.at(-1).at];
  assert.equal(r.line.length, r.points.length, `${r.name}: a point per value`);
  r.line.forEach(([x, y], i) => {
    const xl = rtl ? r.width - x : x;
    assert.equal(Math.round(valueAt(y, lo, hi)), vs[i], `${r.name}: point ${i} value`);
    assert.ok(Math.abs(t0 + ((xl - PAD) / (r.width - 2 * PAD)) * (t1 - t0) - r.points[i].at) <= (t1 - t0) / 1000, `${r.name}: point ${i} position`);
  });
  if (r.options.area) {
    const bottom = H - PAD;
    assert.deepEqual(r.area, [...r.line, [r.line.at(-1)[0], bottom], [r.line[0][0], bottom]], `${r.name}: area under the line`);
  } else assert.equal(r.area, undefined, `${r.name}: no area`);
  assert.deepEqual(r.bars, [], `${r.name}: no bars`);
}

function assertBars(r, rtl) {
  const vs = r.points.map((p) => p.value);
  const [lo, hi] = [Math.min(0, ...vs), Math.max(0, ...vs)];
  const inner = r.width - 2 * PAD;
  const slot = inner / vs.length;
  const range = ([, y, , h]) => [valueAt(y + h, lo, hi), valueAt(y, lo, hi)].map((v) => Math.round(v) || 0);
  const left = ([x, , w]) => (rtl ? r.width - x - w : x);
  assert.equal(r.line, undefined, `${r.name}: no line`);
  if (slot >= 2) {
    assert.equal(r.bars.length, vs.length, `${r.name}: one bar per value`);
    r.bars.forEach((b, i) => {
      assert.equal(Math.round((left(b) - PAD) / slot - 0.1) || 0, i, `${r.name}: bar ${i} in slot ${i}`);
      assert.deepEqual(range(b), vs[i] < 0 ? [vs[i], 0] : [0, vs[i]], `${r.name}: bar ${i} from 0 to its value`);
    });
    return;
  }
  const cols = new Map();
  vs.forEach((v, i) => {
    const c = Math.floor((i + 0.5) * slot);
    const [l, h] = cols.get(c) ?? [0, 0];
    cols.set(c, [Math.min(l, v), Math.max(h, v)]);
  });
  const want = [...cols].filter(([, [l, h]]) => l !== h);
  assert.ok(r.bars.length <= inner, `${r.name}: ${r.bars.length} bars in ${inner} px`);
  assert.deepEqual(r.bars.map((b) => [left(b) - PAD, b[2], ...range(b)]), want.map(([c, [l, h]]) => [c, 1, l, h]), `${r.name}: a bar per px column over its values and 0`);
}

function assertRows(rows, rtl) {
  assert.equal(rows.length, 7);
  const f = (v) => v.toLocaleString('en-US');
  for (const r of rows) {
    const vs = r.points.map((p) => p.value);
    assert.equal(r.head, r.name);
    assert.equal(r.role, 'img');
    assert.equal(r.label, `${vs.length} values, first ${f(vs[0])}, last ${f(vs.at(-1))}, lowest ${f(Math.min(...vs))}, highest ${f(Math.max(...vs))}`, `${r.name}: name`);
    if (r.options.shape === 'bar') assertBars(r, rtl);
    else assertLine(r, rtl);
  }
}

test('a number array draws at index positions, as a line, an area and bars', { skip }, async () => {
  assertRows(await read(), false);
});

test('rtl mirrors every form', { skip }, async () => {
  const [ltr, rtl] = [await read(), await read('?dir=rtl')];
  assertRows(rtl, true);
  rtl.forEach((r, i) => {
    const l = ltr[i];
    if (r.line) assert.deepEqual(r.line, l.line.map(([x, y]) => [Math.round((r.width - x) * 100) / 100, y]), `${r.name}: line mirror`);
    assert.deepEqual(r.bars, l.bars.map(([x, y, w, h]) => [Math.round((r.width - x - w) * 100) / 100, y, w, h]), `${r.name}: bar mirror`);
  });
});

test('axe finds no serious or critical violation, ltr and rtl', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    assert.deepEqual(tab.errors, [], query);
    await tab.close();
  }
});
