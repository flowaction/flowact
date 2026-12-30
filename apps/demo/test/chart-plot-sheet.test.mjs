// Plot sheet on chart-plot-output.html: `plotSheet` of a plot of every kind, given the `toPng` of its scene,
// goes out through `toXlsx` and reads back with `readXlsx`: each data table the screen opens is on the sheet with its
// caption (when there are several), its head, and a row per screen row, a number cell where the screen writes a number
// (en-US grouped, a percent, or with a unit after it) and text where it writes text, and the picture is the PNG bytes
// the page made, right of the tables, named as the plot's image. The page passes a test font made by
// packages/export/test/test-font.ts. Builds the demo into a temp dir. Runs in each browser of tools/browser-gate.mjs.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readXlsx } from '../../../packages/export/src/index.ts';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const RANGES = [[0x20, 0x7e], [0xa0, 0xff], [0x2000, 0x206f]];
const FONT = [...testFont({ widths: Object.fromEntries(RANGES.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => [String.fromCodePoint(a + i), 560]))), name: 'PlotSheetTest' })];
const KINDS = ['bar', 'stack', 'line', 'pie', 'gauge', 'heatmap', 'candlestick', 'funnel', 'treemap', 'sankey', 'radar', 'radialBar', 'radialLine', 'scatter', 'dots'];
const NO_VALUE = 'No value';
const grouped = new Intl.NumberFormat('en-US');
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });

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

/** Whether sheet cell `v` is what the screen writes as `text`: a number the screen writes is a number cell, not text. */
function same(v, text) {
  if (v === null || v === undefined) return text === NO_VALUE;
  if (typeof v === 'string') return v === text && Number.isNaN(Number(text.replace(/[,%]/g, '')));
  return typeof v === 'number' && [grouped.format(v), percent.format(v)].some((t) => text === t || text.startsWith(`${t} `));
}

test('the picture bytes come back unchanged, and the sheet holds every table of every kind', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  // WebKit routes the blob: URL toPng loads its SVG from, too.
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' || r.request().url().startsWith('blob:') ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/chart-plot-output.html`);
  await tab.waitForFunction(() => window.output && performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 60_000 });
  await tab.evaluate((font) => window.output.font(new Uint8Array(font)), FONT);
  for (const name of KINDS) {
    const out = await tab.evaluate(async (name) => {
      const { png, xlsx, width, height } = await window.output.sheet(name);
      const details = document.querySelector(`#${name}-title + div .fs-chart-table`);
      const toggled = new Promise((r) => details.addEventListener('toggle', r, { once: true }));
      details.open = true;
      await toggled;
      const tables = [...details.querySelectorAll('table')].map((t) => ({ caption: t.caption.textContent, rows: [...t.rows].map((tr) => [...tr.cells].map((c) => c.textContent)) }));
      details.open = false;
      return { png: [...png], xlsx: [...xlsx], width, height, tables, alt: document.querySelector(`#${name}-title + div .fs-chart-svg`).getAttribute('aria-label') };
    }, name);
    const [sheet, ...others] = (await readXlsx(new Uint8Array(out.xlsx))).sheets;
    assert.equal(others.length, 0, `${name}: one sheet`);
    const rows = sheet.rows.map((r) => ('cells' in r ? r.cells : r).map((c) => (c !== null && typeof c === 'object' && 'value' in c ? c.value : c)));
    assert.ok(out.tables.length > 0, `${name}: the screen has tables`);
    let r = 0;
    for (const t of out.tables) {
      if (out.tables.length > 1) {
        if (r > 0) assert.deepEqual(rows[r++], [], `${name}: an empty row between tables`);
        assert.deepEqual(rows[r++], [t.caption], `${name}: the caption row`);
      }
      for (const [i, screen] of t.rows.entries()) {
        const got = rows[r++];
        assert.ok(got && got.length <= screen.length, `${name} ${t.caption} row ${i}: no cells past the screen's`);
        screen.forEach((text, c) => assert.ok(same(got[c], text), `${name} ${t.caption} row ${i} cell ${c}: ${JSON.stringify(got[c])} is the screen's "${text}"`));
      }
    }
    assert.equal(rows.length, r, `${name}: no rows past the tables`);
    const [image, ...more] = sheet.images ?? [];
    assert.equal(more.length, 0, `${name}: one picture`);
    assert.deepEqual([...image.png], out.png, `${name}: the PNG bytes toPng made`);
    assert.equal(String.fromCharCode(...image.png.slice(1, 4)), 'PNG', `${name}: a PNG`);
    const width = Math.max(...out.tables.map((t) => t.rows[0].length));
    assert.deepEqual([image.row, image.col, image.width, image.height, image.alt], [1, width + 1, out.width, out.height, out.alt], `${name}: right of the tables, at the picture's size, named as the plot's image`);
  }
  assert.deepEqual(errors, []);
  await tab.close();
});
