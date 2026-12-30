// Plot output on chart-plot-output.html: `plotScene` of a plot of every kind must draw what its screen svg
// draws, item for item (the same boxes, lines, path points, circles and bulk points as scene shapes, texts at the same
// places, and the same computed paint) at the image's place in the scene, in an ltr and an rtl host. The screen draws
// its text in the scene's font, so both lay out text alike. A canvas plot's scene must equal its svg twin's. The table
// alternatives follow the figure with the screen tables' cells. A `plotLegend` legend goes into the scene as
// the screen shows it: line and square swatches, hidden items' hollow swatches and struck text, a continuous color
// map's ramp in the screen ramp's colors with its ticks, in reading order. Each scene must go out as SVG with its font embedded,
// as a tagged A4 PDF with its text, font, and tables, as a PNG with the scene's colors, and through the print helper.
// The page passes a test font made by packages/export/test/test-font.ts. Builds the demo into a temp dir. Runs in each
// browser of tools/browser-gate.mjs.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { dict, embedded, pages as pdfPages, readPdf, shown } from '../../../packages/export/test/pdf-read.ts';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
// Latin, Hebrew, and the spaces and punctuation Intl writes.
const RANGES = [[0x20, 0x7e], [0xa0, 0xff], [0x590, 0x5ff], [0x2000, 0x206f]];
const FONT = [...testFont({ widths: Object.fromEntries(RANGES.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => [String.fromCodePoint(a + i), 560]))), name: 'PlotOutputTest' })];
const KINDS = ['bar', 'stack', 'line', 'pie', 'gauge', 'heatmap', 'candlestick', 'funnel', 'treemap', 'sankey', 'radar', 'radialBar', 'radialLine', 'scatter', 'dots'];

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

async function open(search = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  // WebKit routes the blob: URL toPng loads its SVG from, too.
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' || r.request().url().startsWith('blob:') ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/chart-plot-output.html?${search}`);
  await tab.waitForFunction(() => window.output && performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 60_000 });
  await tab.evaluate((font) => window.output.font(new Uint8Array(font)), FONT);
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  tab.errors = errors;
  return tab;
}

/**
 * In the page: plot `name`'s screen svg and its scene, each as a list of shapes in image px (2 decimals) with computed
 * paint, its texts, its legend, and its tables' cells beside the screen's.
 */
function read(name) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const rgb = (c) => {
    const m = c && /^#(..)(..)(..)$/.exec(c);
    return m ? `rgb(${m.slice(1).map((h) => parseInt(h, 16)).join(', ')})` : (c ?? 'none');
  };
  const scene = window.output.scene(name);
  const svg = window.plots[name] && document.querySelector(`#${name}-title + div .fs-chart-svg`);
  const W = Number(svg.getAttribute('width'));
  const groups = scene.items.filter((i) => i.kind === 'group');
  const legend = groups[0].role === 'paragraph' ? groups[0] : undefined;
  const figure = groups.find((g) => g.role === 'figure');
  const top = legend ? scene.bands.rows[0] : 0;
  const dx = scene.direction === 'rtl' ? scene.width - W : 0;
  const pairs = (ns) => ns.flatMap((n, j) => (j % 2 ? [] : [[n, ns[j + 1]]]));
  const shape = (kind, geometry, fill, stroke, width, opacity) => ({ kind, geometry: geometry.map(r2), fill, stroke, width: stroke === 'none' ? 0 : width, opacity: opacity ?? 1 });
  const circle = (cx, cy, r, fill, stroke, width, opacity) => shape('circle', [cx, cy, r], fill, stroke, width, opacity);
  // A closed path of four curves is a circle to the scene, which has no circle: both sides read it by its box.
  const path = (d, ns, ...paint) => {
    if (d.replace(/[^MLCZ]/g, '') !== 'MCCCCZ') return shape('path', ns, ...paint);
    const [xs, ys] = [ns.filter((_, j) => j % 2 === 0), ns.filter((_, j) => j % 2)];
    return circle((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, (Math.max(...xs) - Math.min(...xs)) / 2, ...paint);
  };

  const screen = [];
  const screenTexts = [];
  const walk = (parent) => {
    for (const e of parent.children) {
      const cls = e.getAttribute('class') ?? '';
      if (cls.includes('fs-chart-cursor')) continue;
      const a = (k) => Number(e.getAttribute(k));
      const cs = getComputedStyle(e);
      const [fill, stroke, width, opacity] = [cs.fill, cs.stroke, parseFloat(cs.strokeWidth), e.hasAttribute('opacity') ? a('opacity') : undefined];
      if (e.tagName === 'svg') {
        screen.push(shape('clip', [a('x'), a('y'), a('width'), a('height')], 'none', 'none', 0));
        walk(e);
      } else if (e.tagName === 'g') {
        for (const c of e.children) screen.push(circle(Number(c.getAttribute('cx')), Number(c.getAttribute('cy')), Number(c.getAttribute('r')), fill, 'none', 0, opacity));
      } else if (e.tagName === 'text') screenTexts.push({ text: e.textContent, x: a('x'), y: a('y'), anchor: e.getAttribute('text-anchor'), central: e.hasAttribute('dominant-baseline') });
      else if (e.tagName === 'rect') screen.push(shape('rect', [a('x'), a('y'), a('width'), a('height')], fill, stroke, width, opacity));
      else if (e.tagName === 'line') screen.push(shape('line', [a('x1'), a('y1'), a('x2'), a('y2')], 'none', stroke, width, opacity));
      else if (e.tagName === 'circle') screen.push(circle(a('cx'), a('cy'), a('r'), fill, stroke, width, opacity));
      else if (e.tagName === 'path') {
        const d = e.getAttribute('d');
        const ns = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
        // Bulk points: zero-length round-capped segments, or filled squares.
        if (/h0/.test(d)) for (const [x, y] of pairs(ns.filter((_, j) => j % 3 !== 2))) screen.push(circle(x, y, width / 2, stroke, 'none', 0, opacity));
        else if (/v/.test(d)) for (let j = 0; j < ns.length; j += 5) screen.push(shape('rect', [ns[j], ns[j + 1], ns[j + 2], ns[j + 3]], fill, 'none', 0, opacity));
        else screen.push(path(d, ns, fill, stroke, width, opacity));
      }
    }
  };
  walk(svg);

  const drawn = [];
  const texts = [];
  const items = (list) => {
    for (const i of list) {
      const paint = [i.fill ? rgb(i.fill) : 'none', i.stroke ? rgb(i.stroke) : 'none', i.stroke ? (i.strokeWidth ?? 1) : 0, i.opacity];
      const x = (v) => v - dx;
      const y = (v) => v - top;
      if (i.kind === 'clip') {
        drawn.push(shape('clip', [x(i.x), y(i.y), i.width, i.height], 'none', 'none', 0));
        items(i.items);
      } else if (i.kind === 'text') texts.push({ text: i.text, x: x(i.x), y: y(i.y), anchor: i.anchor });
      else if (i.kind === 'rect') drawn.push(shape('rect', [x(i.x), y(i.y), i.width, i.height], ...paint));
      else if (i.kind === 'line') drawn.push(shape('line', [x(i.x1), y(i.y1), x(i.x2), y(i.y2)], 'none', rgb(i.stroke), i.strokeWidth, i.opacity));
      else if (i.kind === 'path') {
        drawn.push(path(i.d, (i.d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number).map((n, j) => (j % 2 ? y(n) : x(n))), ...paint));
      }
    }
  };
  items(figure.items);
  const textOf = (g) => (g.kind === 'text' ? g.text : g.items ? g.items.map(textOf).join('') : '');
  const textsOf = (g) => (g.kind === 'text' ? [g.text] : (g.items ?? []).flatMap(textsOf));
  const tables = [];
  for (let k = groups.indexOf(figure) + 1; k < groups.length; k += 2) tables.push({ caption: textOf(groups[k]), rows: groups[k + 1].items.map((row) => row.items.filter((c) => c.role !== 'artifact').map(textOf)) });
  return {
    direction: scene.direction,
    figureName: figure.name,
    screenName: svg.getAttribute('aria-label'),
    screen,
    drawn,
    screenTexts,
    texts,
    legend: legend ? textsOf(legend) : [],
    screenLegend: [...svg.closest('.fs-plot').querySelectorAll('.fs-chart-legend span[dir]')].map((e) => e.textContent),
    tables,
    tableRoot: svg.closest('.fs-plot').nextElementSibling.matches('details.fs-chart-table'),
    missing: scene.missing.map((m) => m.char),
  };
}

/**
 * In the page: how plot `name`'s screen legend and its scene's legend look. Each swatch's size, fill, and border color,
 * the struck texts, the ramp's colors left to right, and the ramp's ticks left to right.
 */
function legendLook(name) {
  const rgb = (c) => {
    const m = c && /^#(..)(..)(..)$/.exec(c);
    return m ? `rgb(${m.slice(1).map((h) => parseInt(h, 16)).join(', ')})` : (c ?? 'none');
  };
  const list = document.querySelector(`#${name}-title + div .fs-chart-legend`);
  const colorIn = (s) => s.match(/rgba?\([^)]*\)/)?.[0] ?? 'none';
  const clear = (c) => (c === 'rgba(0, 0, 0, 0)' || c === 'transparent' ? 'none' : c);
  const swatches = [...list.querySelectorAll('.fs-chart-swatch')].map((e) => {
    const [cs, box] = [getComputedStyle(e), e.getBoundingClientRect()];
    return [box.width, box.height, clear(cs.backgroundColor), cs.boxShadow === 'none' ? 'none' : colorIn(cs.boxShadow)];
  });
  const labels = [...list.querySelectorAll('span[dir]')];
  const bar = list.querySelector('.fs-plot-ramp');
  const gradient = bar ? getComputedStyle(bar).backgroundImage : '';
  const stops = gradient.match(/rgba?\([^)]*\)/g) ?? [];
  const leftOf = (e) => e.getBoundingClientRect().left;
  const screen = {
    swatches,
    struck: labels.filter((e) => getComputedStyle(e).textDecorationLine.includes('line-through')).map((e) => e.textContent),
    ramp: /270deg/.test(gradient) ? stops.reverse() : stops,
    ticks: [...list.querySelectorAll('.fs-plot-ticks span')].sort((a, b) => leftOf(a) - leftOf(b)).map((e) => e.textContent),
  };

  const items = window.output.scene(name).items[0].items;
  const texts = items.filter((i) => i.kind === 'text');
  const lines = items.filter((i) => i.kind === 'line');
  const ramp = items.find((i) => i.kind === 'group');
  const left = (t) => (t.anchor === 'start') === (document.getElementById('root').dir === 'rtl') ? t.x - t.width : t.x;
  const scene = {
    swatches: items.filter((i) => i.kind === 'rect').map((r) => [r.width, r.height, r.fill ? rgb(r.fill) : 'none', r.stroke ? rgb(r.stroke) : 'none']),
    struck: texts.filter((t) => lines.some((l) => l.y1 < t.y && l.y1 > t.y - t.size && Math.abs(Math.min(l.x1, l.x2) - left(t)) < 0.01 && Math.abs(Math.abs(l.x2 - l.x1) - t.width) < 0.01)).map((t) => t.text),
    ramp: ramp ? ramp.items.toSorted((a, b) => a.x - b.x).map((r) => rgb(r.fill)) : [],
    ticks: ramp ? texts.filter((t) => t.size === 11).toSorted((a, b) => left(a) - left(b)).map((t) => t.text) : [],
  };
  return { screen, scene };
}

/** In the page: plot `name`'s screen tables, opened. */
async function screenTables(name) {
  const details = document.querySelector(`#${name}-title + div details.fs-chart-table`);
  if (!details.open) {
    const toggled = new Promise((r) => details.addEventListener('toggle', r, { once: true }));
    details.open = true;
    await toggled;
  }
  return [...details.querySelectorAll('table')].map((t) => ({ caption: t.caption.textContent, rows: [...t.rows].map((tr) => [...tr.cells].map((c) => c.textContent)) }));
}

function assertMatches(c, what) {
  assert.equal(c.figureName, c.screenName, `${what}: the figure is named as the screen image`);
  assert.ok(c.screen.length > 1, `${what}: ${c.screen.length} screen shapes`);
  assert.equal(c.drawn.length, c.screen.length, `${what}: as many shapes`);
  for (const [i, s] of c.screen.entries()) assert.deepEqual(c.drawn[i], s, `${what}: shape ${i}`);
  assert.equal(c.texts.length, c.screenTexts.length, `${what}: as many texts`);
  for (const [i, t] of c.screenTexts.entries()) {
    const s = c.texts[i];
    assert.equal(s.text, t.text, `${what}: text ${i}`);
    // Firefox's canvas measures the font's advances up to 0.04 px off its hmtx, which moves an edge label kept inside the plot that much.
    assert.ok(Math.abs(s.x - t.x) < 0.05 && (t.central || Math.abs(s.y - t.y) < 0.01), `${what}: "${t.text}" at ${t.x},${t.y}, scene ${s.x},${s.y}`);
    // The screen svg is always left to right, so its anchors are the draw list's; an rtl scene's start is its right edge.
    const visual = c.direction === 'rtl' && s.anchor !== 'middle' ? (s.anchor === 'start' ? 'end' : 'start') : s.anchor;
    assert.equal(visual, t.anchor ?? 'start', `${what}: "${t.text}" anchor`);
  }
  assert.deepEqual(c.legend, c.screenLegend, `${what}: legend entries`);
  assert.deepEqual(c.missing, [], `${what}: the font has every character`);
}

for (const dir of ['ltr', 'rtl'])
  test(`every kind's scene equals its screen svg item by item, ${dir}`, { skip, timeout: 300_000 }, async () => {
    const tab = await open(dir === 'rtl' ? 'dir=rtl' : '');
    for (const kind of KINDS) {
      const c = await tab.evaluate(read, kind);
      assert.equal(c.direction, dir, kind);
      assertMatches(c, `${kind} ${dir}`);
      if (kind !== 'dots') assert.deepEqual(c.tables, await tab.evaluate(screenTables, kind), `${kind} ${dir}: the tables after the figure are the screen's`);
    }
    if (dir === 'rtl') assert.deepEqual((await tab.evaluate(read, 'bar')).legend, ['עיצוב', 'בנייה'], 'the rtl bar series are named in Hebrew');
    const twin = await tab.evaluate(() => [window.output.scene('canvas'), window.output.scene('twin')].map((s) => JSON.stringify(s.items.filter((i) => i.role !== 'paragraph' && i.role !== 'table'))));
    assert.ok(await tab.evaluate(() => document.querySelector('#canvas-title + div canvas.fs-plot-canvas') !== null), 'the canvas plot draws its bars on a canvas');
    assert.equal(twin[0], twin[1], `${dir}: the canvas plot's figure is its svg twin's`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

for (const dir of ['ltr', 'rtl'])
  test(`a plotLegend legend goes into the scene as the screen shows it: hidden items a hollow ring and not struck, the ramp in its colors, ${dir}`, { skip, timeout: 120_000 }, async () => {
    const tab = await open(dir === 'rtl' ? 'dir=rtl' : '');
    const want = { toggled: [], slices: [], ramp: [] };
    for (const [name, struck] of Object.entries(want)) {
      const c = await tab.evaluate(read, name);
      assertMatches(c, `${name} ${dir}`);
      const { screen, scene } = await tab.evaluate(legendLook, name);
      assert.deepEqual(screen.struck, struck, `${name} ${dir}: a hidden item is not struck`);
      assert.deepEqual(scene, screen, `${name} ${dir}: the scene legend looks as the screen's`);
      if (name === 'ramp') assert.equal(screen.ramp.length, 9, `${name} ${dir}: the screen ramp runs through 9 colors`);
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

/** The PDF's page count, the text its pages show through their fonts' ToUnicode, whether each font is embedded, and its structure types. */
function pdfOf(bytes) {
  const pdf = readPdf(bytes);
  const list = pdfPages(pdf);
  const fontsOf = (page) => [...dict(pdf, dict(pdf, page.get('Resources')).get('Font'))].map(([k, ref]) => [Number(k.slice(1)), embedded(pdf, ref.ref)]);
  const text = list.map((page) => {
    const maps = new Map(fontsOf(page));
    return shown(pdf, page).map((r) => r.cids.map((c) => maps.get(r.font).toUnicode.get(c) ?? '').join('')).join(' ');
  });
  const types = [];
  const walk = (d) => {
    const s = d.get('S');
    if (s?.name) types.push(s.name);
    const k = d.get('K');
    for (const kid of Array.isArray(k) ? k : k === undefined ? [] : [k]) if (kid?.ref !== undefined) walk(dict(pdf, kid));
  };
  walk(dict(pdf, dict(pdf, pdf.trailer.get('Root')).get('StructTreeRoot')));
  return { pages: list.length, text: text.join(' '), embedded: list.flatMap((p) => fontsOf(p).map(([, f]) => f.descriptor.has('FontFile2'))), types };
}

for (const dir of ['ltr', 'rtl'])
  test(`every kind goes out as SVG, a tagged A4 PDF, and PNG with its text, colors, and font, ${dir}`, { skip, timeout: 300_000 }, async () => {
    const tab = await open(dir === 'rtl' ? 'dir=rtl' : '');
    for (const kind of [...KINDS, 'canvas', 'toggled', 'slices', 'ramp']) {
      const out = await tab.evaluate(async (name) => {
        const s = window.output.scene(name);
        const f = await window.output.files(name);
        const bitmap = await createImageBitmap(new Blob([f.png], { type: 'image/png' }));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        const figure = s.items.find((i) => i.role === 'figure');
        // The last filled rect of the figure at least 6 px a side, which nothing drawn later covers, and the PNG's pixel at its middle.
        const rect = figure.items.filter((i) => i.kind === 'rect' && i.fill && !i.opacity && i.width >= 6 && i.height >= 6).at(-1);
        const pixel = rect && f.whole ? [...ctx.getImageData(Math.floor(rect.x + rect.width / 2), Math.floor(rect.y + rect.height / 2), 1, 1).data].slice(0, 3) : null;
        const texts = (items) => items.flatMap((i) => (i.kind === 'text' ? [i.text] : i.items ? texts(i.items) : []));
        const doc = new DOMParser().parseFromString(f.svg, 'image/svg+xml');
        return {
          size: [bitmap.width, bitmap.height],
          sceneSize: f.whole ? [s.width, s.height].map(Math.ceil) : null,
          type: f.type,
          fill: rect?.fill,
          pixel,
          pages: f.pages,
          pdf: [...f.pdf],
          texts: texts(s.items),
          svgTexts: [...doc.querySelectorAll('text')].map((t) => t.textContent),
          svgFace: f.svg.includes('@font-face') && f.svg.includes('base64'),
          unresolved: f.svg.includes('var('),
          direction: doc.documentElement.getAttribute('direction'),
        };
      }, kind);
      const what = `${kind} ${dir}`;
      assert.equal(out.type, 'image/png', `${what}: PNG`);
      if (out.sceneSize) assert.deepEqual(out.size, out.sceneSize, `${what}: the PNG is the scene at scale 1`);
      if (out.pixel) assert.deepEqual(out.pixel, [1, 3, 5].map((k) => parseInt(out.fill.slice(k, k + 2), 16)), `${what}: the PNG paints ${out.fill}`);
      assert.ok(out.svgFace, `${what}: the SVG embeds its font`);
      assert.ok(!out.unresolved, `${what}: no CSS variable left in the SVG`);
      assert.deepEqual(out.svgTexts, out.texts, `${what}: the SVG writes the scene texts`);
      assert.equal(out.direction, dir === 'rtl' ? 'rtl' : null, `${what}: the SVG direction`);
      const pdf = pdfOf(Uint8Array.from(out.pdf));
      assert.equal(pdf.pages, out.pages, `${what}: ${out.pages} A4 pages`);
      assert.ok(pdf.embedded.length > 0 && pdf.embedded.every(Boolean), `${what}: the PDF embeds its font`);
      const flat = pdf.text.replace(/\s/g, '');
      // A line's words, which an rtl page may show in bidi order.
      for (const t of out.texts.slice(0, 60)) for (const word of t.split(/\s+/).filter(Boolean)) assert.ok(flat.includes(word) || flat.includes([...word].reverse().join('')), `${what}: "${word}" of "${t}" is PDF text`);
      for (const type of ['Figure', 'Table', 'TR', 'TH', 'TD', 'P']) assert.ok(pdf.types.includes(type), `${what}: a ${type} tag`);
      if (kind === 'dots') assert.ok(out.pages > 20, `${what}: the 12,001 row table runs over ${out.pages} A4 pages`);
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('a scene goes through the print helper, a sheet per A4 page', { skip }, async () => {
  const tab = await open('dir=rtl');
  const want = await tab.evaluate(() => {
    window.print = () => dispatchEvent(new Event('beforeprint'));
    window.printed = window.output.print('candlestick');
    return window.output.files('candlestick').then((f) => f.pages);
  });
  await tab.emulateMedia({ media: 'print' });
  const sheets = await tab.evaluate(() => [...document.querySelectorAll('.fs-print > div > svg')].map((s) => [s.getAttribute('direction'), s.querySelectorAll('text').length]));
  await tab.evaluate(() => (dispatchEvent(new Event('afterprint')), window.printed));
  assert.equal(sheets.length, want, 'a print sheet per page');
  assert.ok(sheets.every(([d, n]) => d === 'rtl' && n > 0), `each sheet is an rtl SVG with text: ${JSON.stringify(sheets)}`);
  await tab.close();
});
