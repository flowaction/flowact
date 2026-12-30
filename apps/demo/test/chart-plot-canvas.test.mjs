// The canvas renderer on chart-plot-canvas.html, and the canvas writer against the svg writer. The day plot's 360 bars
// pass its limit of 300, so they must go on one canvas between a grid svg and the plot svg, each bar's painted top must
// read back to its row's value, and the table, the keyboard path, and the name must stay as in svg. The week plots draw
// the same rows in svg and on canvas: their screenshots must match within 1 px at pixel ratio 1 and 2. A page built from
// the package source by esbuild (vite's) draws one draw list of every mark kind through both writers, to the same test.
// The canvas must paint again on a color scheme or forced colors change and at the pixel ratio of each draw; under its limit the plot must go
// back to svg; axe must find no serious or critical violation. Builds the demo into a temp dir.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const repo = new URL('../../../', import.meta.url).pathname;
const skip = browserSkip();
const KEYS = ['design', 'build', 'test'];

let server, browser, base, bundle;
before(async () => {
  if (skip) return;
  const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
  const entry = ["export { plotCanvas } from './packages/chart/src/plot/canvas.ts';", "export { svgMarks } from './packages/chart/src/plot/svg.ts';"].join('\n');
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'ts' }, bundle: true, format: 'iife', globalName: 'FS', write: false, logLevel: 'error' });
  bundle = out.outputFiles[0].text;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '', scale = 1) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: scale });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/chart-plot-canvas.html${query}`);
  await tab.waitForFunction(() => window.plots && performance.getEntriesByName('fs:first-render').length > 0);
  // The svg plots fade in on their first draw (`animation`); the pixel comparisons read the final frame.
  await tab.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

/** What the plot in section `id` drew where: the canvas and grid svg if any, the bars in its svg, and the canvas's painted px. */
const layers = (tab, id) =>
  tab.evaluate((id) => {
    const box = document.querySelector(`#${id} .fs-plot-box`);
    const canvas = box.querySelector('canvas');
    let painted = 0;
    if (canvas) {
      const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 0) painted++;
    }
    return {
      order: [...box.children].map((e) => e.getAttribute('class')),
      canvas: canvas && { width: canvas.width, height: canvas.height, css: canvas.style.width, hidden: canvas.getAttribute('aria-hidden') },
      gridLines: box.querySelectorAll('.fs-plot-under line').length,
      svgBars: box.querySelectorAll('.fs-chart-svg rect:not(.fs-chart-cursor)').length,
      painted,
    };
  }, id);

/**
 * The value each day's Build bar reads back to on the canvas: the column under the bar's middle (the band's middle, as
 * Build is the middle of three) scanned from the top for the first painted px, through the y scale. Mirrored in rtl.
 */
const readTops = (tab) =>
  tab.evaluate(() => {
    const plot = window.plots.days;
    const layout = plot.layout();
    const canvas = document.querySelector('#days canvas');
    const ratio = canvas.width / Number(canvas.style.width.slice(0, -2));
    const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const y = layout.y();
    const width = Number(canvas.style.width.slice(0, -2));
    return window.days.map((d) => {
      const mid = layout.x()(d.day);
      const col = Math.floor((layout.rtl ? width - mid : mid) * ratio);
      for (let row = 0; row < canvas.height; row++) {
        const p = (row * canvas.width + col) * 4;
        // A covered half or more: the bar's antialiased top edge.
        if (px[p + 3] >= 128) return Math.round(((row + 0.5) / ratio - y(0)) / (y(1) - y(0)));
      }
      return null;
    });
  });

test('above the renderer threshold a series draws on one canvas and keeps its table and keyboard points', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    const days = await layers(tab, 'days');
    assert.deepEqual(days.order, ['fs-plot-under', 'fs-plot-canvas', 'fs-chart-svg', 'fs-plot-note'], `${query}: grid svg, canvas, plot svg, bottom to top`);
    assert.equal(days.canvas.hidden, 'true', 'the canvas is hidden from assistive technology');
    assert.equal(days.svgBars, 0, `${query}: no bar left in the svg`);
    assert.ok(days.gridLines > 0, `${query}: the grid stays svg, under the canvas`);
    assert.ok(days.painted > 1000, `${query}: the canvas read back has ${days.painted} painted px`);
    const rows = await tab.evaluate(() => window.days);
    assert.deepEqual(await readTops(tab), rows.map((r) => r.build), `${query}: each Build bar's painted top reads back to its hours`);

    const name = await tab.evaluate(() => document.querySelector('#days .fs-chart-svg').getAttribute('aria-label'));
    assert.match(name, /^Hours logged per working day\. Design: 120 values, first \d+, last \d+, lowest \d+, highest \d+\. Build: 120 values/);
    await tab.click('#days .fs-chart-table summary');
    await tab.waitForSelector('#days .fs-chart-table table');
    const table = await tab.evaluate(() => [...document.querySelector('#days .fs-chart-table table').tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent)));
    assert.deepEqual(table, rows.map((r) => [r.day, ...KEYS.map((k) => String(r[k]))]), `${query}: the open table is the data`);

    await tab.focus('#days .fs-chart-svg');
    const key = async (k) => {
      await tab.keyboard.press(k);
      return tab.evaluate(() => [document.querySelector('#days .fs-chart-live').textContent, document.querySelectorAll('#days .fs-chart-svg .fs-chart-cursor').length]);
    };
    const forward = query ? 'ArrowLeft' : 'ArrowRight';
    assert.deepEqual(await key(forward), [`Day 1, Design: ${rows[0].design}`, 1], `${query}: the cursor is in the plot svg`);
    assert.deepEqual(await key('End'), [`Day 120, Design: ${rows[119].design}`, 1]);
    assert.deepEqual(await key('ArrowDown'), [`Day 120, Build: ${rows[119].build}`, 1]);
    assert.deepEqual(tab.errors, [], query);
    await tab.done();
  }
});

test('under its limit the plot draws svg again, and over it a canvas again', { skip }, async () => {
  const tab = await open();
  const counts = await tab.evaluate(() => {
    const { plots, days } = window;
    const read = () => [document.querySelectorAll('#days canvas, #days .fs-plot-under').length, document.querySelectorAll('#days .fs-chart-svg rect:not(.fs-chart-cursor)').length];
    plots.days.setDataset(days.slice(0, 100));
    const svg = read();
    plots.days.setDataset(days);
    return { svg, canvas: read() };
  });
  assert.deepEqual(counts, { svg: [0, 300], canvas: [2, 0] }, '300 bars are not past 300; 360 are');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

/**
 * Two PNG screenshots compared in the page, within `reach` device px. Each inked px (any channel off white) of one needs
 * an inked px of the other within reach, so shapes match within 1 px whatever the antialiasing. Each solid px (inked,
 * with its 8 neighbours inked) needs a px of the other within reach whose channels are each within `tolerance`, so the
 * colors match. Returns the px that fail, both ways, with their colors, and how many px were inked.
 */
async function compare(tab, a, b, reach, tolerance = 32) {
  return tab.evaluate(
    async ([a, b, reach, tolerance]) => {
      const read = async (b64) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const c = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
        c.drawImage(bitmap, 0, 0);
        return c.getImageData(0, 0, bitmap.width, bitmap.height);
      };
      const [p, q] = [await read(a), await read(b)];
      if (p.width !== q.width || p.height !== q.height) return { size: [p.width, p.height, q.width, q.height] };
      const { width: w, height: h } = p;
      const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : (y * w + x) * 4);
      const inked = (d, i) => i >= 0 && d[i] + d[i + 1] + d[i + 2] < 735;
      const near = (to, x, y, ok) => {
        for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) if (at(x + dx, y + dy) >= 0 && ok(at(x + dx, y + dy))) return true;
        return false;
      };
      const miss = (from, to) => {
        const out = [];
        let ink = 0;
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const i = at(x, y);
            if (!inked(from.data, i)) continue;
            ink++;
            const solid = [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => inked(from.data, at(x + dx, y + dy))));
            const ok = solid ? (j) => [0, 1, 2].every((k) => Math.abs(from.data[i + k] - to.data[j + k]) <= tolerance) : (j) => inked(to.data, j);
            if (!near(to, x, y, ok)) out.push([x, y, solid, [...from.data.slice(i, i + 3)].join(' '), [...to.data.slice(i, i + 3)].join(' ')]);
          }
        return { out, ink };
      };
      const [ab, ba] = [miss(p, q), miss(q, p)];
      return { misses: ab.out.length + ba.out.length, first: [...ab.out, ...ba.out].slice(0, 5), painted: ab.ink };
    },
    [a.toString('base64'), b.toString('base64'), reach, tolerance],
  );
}

test('a small series drawn on canvas matches its svg pixels within 1 px', { skip }, async () => {
  for (const scale of [1, 2]) {
    for (const query of ['', '?dir=rtl']) {
      const tab = await open(query, scale);
      const [svg, canvas] = [await layers(tab, 'svg'), await layers(tab, 'canvas')];
      assert.equal(svg.canvas, null, 'the svg plot has no canvas');
      assert.equal(svg.svgBars, 14);
      assert.equal(canvas.svgBars, 0, 'the canvas plot has no bar in its svg');
      assert.deepEqual([canvas.canvas.width, canvas.canvas.css], [Math.round(Number(canvas.canvas.css.slice(0, -2)) * scale), canvas.canvas.css], `x${scale}: the canvas has ${scale} px per css px`);
      assert.ok(canvas.painted > 14 * 100 * scale * scale, `x${scale}${query}: ${canvas.painted} painted px read back`);
      const shots = await Promise.all(['#svg .fs-plot-box', '#canvas .fs-plot-box'].map((s) => tab.locator(s).screenshot()));
      const r = await compare(tab, shots[0], shots[1], scale);
      assert.equal(r.misses, 0, `x${scale}${query}: ${JSON.stringify(r)}`);
      assert.ok(r.painted > 14 * 100 * scale * scale, 'the comparison saw the bars');
      await tab.done();
    }
  }
});

/** One draw list of every mark kind and paint, in px of a 320 x 200 plot. */
const MARKS = `[
  { kind: 'rect', x: 10.3, y: 20.6, width: 40, height: 60, fill: 'var(--fs-chart-series-1,var(--fs-chart-1,#257de0))', item: { series: 0, index: 0 } },
  { kind: 'rect', x: 60, y: 20, width: 50, height: 40, radius: 6, fill: '#f47230', stroke: '#44546f', strokeWidth: 2 },
  { kind: 'line', x1: 10, y1: 120, x2: 140, y2: 150, stroke: 'rgb(0, 184, 148)', strokeWidth: 3, dash: [6, 3] },
  { kind: 'path', d: ['M', 160, 20, 'C', 220, 0, 260, 60, 290, 100, 'L', 170, 110, 'Z'], fill: '#f2a600', stroke: '#6a4ce2', strokeWidth: 2, opacity: 0.6 },
  { kind: 'circle', cx: 200, cy: 150, r: 18, fill: '#ee7fac' },
  { kind: 'clip', x: 240, y: 130, width: 40, height: 40, items: [{ kind: 'rect', x: 225, y: 120, width: 80, height: 80, fill: '#008a17' }] },
  { kind: 'text', x: 20, y: 105, text: 'kept in svg', anchor: 'start' },
  { kind: 'dots', xs: Float32Array.of(20, 40, 60, 80), ys: Float32Array.of(180, 182, 178, 185), size: 6, shape: 'circle', fill: '#ec4647' },
  { kind: 'dots', xs: Float32Array.of(110, 130, 133), ys: Float32Array.of(180, 180, 183), size: 7, shape: 'square', fill: 'var(--fs-chart-series-1,var(--fs-chart-1,#257de0))', opacity: 0.5 },
  { kind: 'dots', xs: Float32Array.of(160, 190, 225), ys: Float32Array.of(185, 185, 185), size: Float32Array.of(4, 8, 12), shape: 'circle', fill: '#6a4ce2' },
  { kind: 'dots', xs: Float32Array.of(300, 304.3), ys: Float32Array.of(130, 152.6), size: Float32Array.of(6, 10.5), shape: 'square', fill: '#00b894' },
]`;

test('the canvas writer paints every mark kind as the svg writer does within 1 px', { skip }, async () => {
  for (const scale of [1, 2]) {
    const context = await browser.newContext({ viewport: { width: 800, height: 400 }, deviceScaleFactor: scale });
    const tab = await context.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.setContent('<!doctype html><style>body{margin:0;display:flex;gap:20px;padding:10px}div{position:relative;width:320px;height:200px;background:#fff}svg{position:absolute;left:0;top:0;font:11px system-ui,sans-serif}</style><div id="a"></div><div id="b"></div>');
    await tab.addScriptTag({ content: bundle });
    const state = await tab.evaluate((list) => {
      const marks = new Function(`return ${list}`)();
      const svg = (id) => {
        const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        s.setAttribute('width', '320');
        s.setAttribute('height', '200');
        document.getElementById(id).append(s);
        return s;
      };
      svg('a').append(...window.FS.svgMarks(document, marks, false));
      const plotSvg = svg('b');
      const layer = window.FS.plotCanvas({ rects: 0 }).mount(plotSvg, false);
      const rest = layer.draw(marks, [0, marks.length], 320, 200);
      plotSvg.append(...window.FS.svgMarks(document, rest, false));
      return { rest: rest.map((m) => m.kind), order: [...document.getElementById('b').children].map((e) => e.getAttribute('class')) };
    }, MARKS);
    assert.deepEqual(state.rest, ['text'], 'text stays in the svg');
    assert.deepEqual(state.order, ['fs-plot-under', 'fs-plot-canvas', null]);
    const shots = await Promise.all(['#a', '#b'].map((s) => tab.locator(s).screenshot()));
    const r = await compare(tab, shots[0], shots[1], scale);
    assert.equal(r.misses, 0, `x${scale}: ${JSON.stringify(r)}`);
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test('a path of 1,000,000 subpaths paints, cut into fills of 10,000', { skip, timeout: 60_000 }, async () => {
  // One Path2D of 1,000,000 subpaths keeps Chrome's renderer busy for minutes (measured: stopped after 3.5 min).
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const tab = await context.newPage();
  await tab.setContent('<div style="position:relative;width:800px;height:600px"><svg width="800" height="600"></svg></div>');
  await tab.addScriptTag({ content: bundle });
  const painted = await tab.evaluate(() => {
    const d = [];
    for (let i = 0; i < 1_000_000; i++) {
      const [x, y] = [(i % 1000) * 0.8, Math.floor(i / 1000) * 0.6];
      d.push('M', x, y, 'L', x + 0.6, y, 'L', x + 0.6, y + 0.5, 'Z');
    }
    const marks = [{ kind: 'path', d, fill: '#000' }, { kind: 'rect', x: 0, y: 0, width: 0, height: 0, item: { series: 0, index: 0 } }];
    window.FS.plotCanvas({ rects: 0 }).mount(document.querySelector('svg'), false).draw(marks, [0, 2], 800, 600);
    const canvas = document.querySelector('canvas');
    const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] > 0) n++;
    return n;
  });
  assert.ok(painted > 0.7 * 800 * 600, `${painted} of ${800 * 600} px painted`);
  await context.close();
});

test('the canvas paints again on a color scheme or forced colors change', { skip }, async (t) => {
  const tab = await open();
  await tab.addStyleTag({ content: '@media (prefers-color-scheme: dark){#canvas{--fs-chart-series-1:#ff0000}} @media (forced-colors: active){#canvas{--fs-chart-series-1:#00ff00}}' });
  /** The canvas px at the middle of the first Design bar (Week 1, 0 to 12 hours), after the frame that reports media changes. */
  const first = () =>
    tab.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const canvas = document.querySelector('#canvas canvas');
      const layout = window.plots.canvas.layout();
      const ratio = canvas.width / Number(canvas.style.width.slice(0, -2));
      // Design is the first of three bars in the band: its middle is 1.1 bar widths left of the band's middle.
      const [mid, step] = [layout.x()('Week 1'), layout.x()('Week 2') - layout.x()('Week 1')];
      const bar = (step * 0.8) / 3.2;
      const [x, y] = [mid - 1.1 * bar, layout.y()(6)];
      return [...canvas.getContext('2d').getImageData(Math.floor(x * ratio), Math.floor(y * ratio), 1, 1).data].join(',');
    });
  assert.equal(await first(), '37,125,224,255', 'the light theme slot color');
  await tab.emulateMedia({ colorScheme: 'dark' });
  await tab.waitForFunction(() => matchMedia('(prefers-color-scheme: dark)').matches);
  assert.equal(await first(), '255,0,0,255', 'painted again with the dark value');
  await tab.emulateMedia({ colorScheme: 'light', forcedColors: 'active' });
  if (await tab.evaluate(() => matchMedia('(forced-colors: active)').matches)) assert.equal(await first(), '0,255,0,255', 'painted again with the forced colors value');
  else t.diagnostic(`${browserName()} does not emulate forced colors; that step did not run`);
  await tab.emulateMedia({ colorScheme: 'light', forcedColors: 'none' });
  assert.equal(await first(), '37,125,224,255');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('the canvas paints at the pixel ratio of its draw', { skip }, async (t) => {
  const tab = await open();
  if (cdpGate(t)) {
    const before = await layers(tab, 'canvas');
    const cdp = await tab.context().newCDPSession(tab);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 900, deviceScaleFactor: 2, mobile: false });
    await tab.waitForFunction(() => devicePixelRatio === 2);
    // This override fires no resolution change event (measured), so a redraw stands in for one.
    await tab.evaluate(() => window.plots.canvas.setDataset(window.weeks));
    const after = await layers(tab, 'canvas');
    assert.deepEqual([after.canvas.css, after.canvas.width], [before.canvas.css, before.canvas.width * 2], 'the same css size at twice the px');
    assert.ok(Math.abs(after.painted - 4 * before.painted) < 0.1 * before.painted * 4, `four times the painted px: ${before.painted} then ${after.painted}`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('axe finds no serious or critical violation, ltr and rtl, tables open', { skip }, async () => {
  for (const query of ['', '?dir=rtl']) {
    const tab = await open(query);
    for (const s of await tab.$$('.fs-chart-table summary')) await s.click();
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], query);
    assert.deepEqual(tab.errors, [], query);
    await tab.done();
  }
});
