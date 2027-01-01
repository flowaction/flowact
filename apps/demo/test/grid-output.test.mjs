// gridScene on grid-output.html, with a test font made in test code: the scene holds every sorted and filtered row
// with the screen's text, pages repeat the header rows and the pinned column, a pivot's header bands sit over the
// columns they merge, and a right-to-left grid's scene mirrors as the screen does. The PDF text, PNG, and print paths
// run once `toPdf` draws text and `@flowact/dom` has `toPng` and `printPages`; until then they skip.
// Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { content, dict, pages as pdfPages, readPdf, streamData } from '../../../packages/export/test/pdf-read.ts';

const skip = browserSkip();
const CHARS = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+▲▼▾▸◂…';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c, i) => [c, 400 + (i % 7) * 50])), name: 'GridOutputTest' })];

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

async function open(query, viewport = { width: 1400, height: 900 }) {
  const context = await browser.newContext({ viewport, locale: 'en-US' });
  const tab = await context.newPage();
  const external = [];
  await tab.route('**/*', (r) => {
    const url = r.request().url();
    // WebKit routes the blob: URL `toPng` draws from.
    if (new URL(url).hostname === '127.0.0.1' || url.startsWith('blob:')) return r.continue();
    external.push(url);
    return r.abort();
  });
  await tab.goto(`${base}/grid-output.html?${query}`);
  await tab.waitForFunction(() => window.grid && window.output);
  await tab.evaluate((bytes) => {
    window.fonts = [window.output.readFont(new Uint8Array(bytes))];
  }, FONT);
  return { tab, context, external };
}

/** In the page: the scene's table as rows of cells, each cell its texts in order, plus each row's role list. */
const TABLE = () => {
  window.tableOf = (scene) => {
    const table = scene.items.find((i) => i.kind === 'group' && i.role === 'table');
    const textsOf = (item) => (item.kind === 'text' ? [item] : item.items ? item.items.flatMap(textsOf) : []);
    return table.items.map((row) => row.items.map((cell) => ({ role: cell.role, texts: textsOf(cell) })));
  };
};

/** A sheet cell as text: a styled cell's value, a number as its digits, null as ''. */
const cellText = (cell) => {
  const v = cell !== null && typeof cell === 'object' && 'value' in cell ? cell.value : cell;
  return v === null || v === undefined ? '' : String(v);
};
const sheetRows = (sheet) => sheet.rows.map((r) => (Array.isArray(r) ? r : r.cells).map(cellText));

test('the scene holds every sorted and filtered row with the text the grid shows', { skip, timeout: 180_000 }, async () => {
  const { tab, context, external } = await open('rows=2000&cols=8&sum');
  await tab.evaluate(TABLE);
  await tab.evaluate(() => {
    const s = window.grid.getColumnState();
    window.grid.setColumnState({ ...s, sort: [{ col: 'c2', dir: 'desc' }], filters: { c3: { kind: 'text', op: 'contains', value: '7' } } });
  });
  const { rows, sheet, screen, title, visible, firstShown, themes } = await tab.evaluate(() => {
    const scene = window.output.gridScene(window.grid, { fonts: window.fonts });
    const g = document.querySelector('.fs-grid');
    const byCol = (cells) => [...cells].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex'));
    const screen = [...g.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
      .sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'))
      .map((r) => byCol(r.querySelectorAll('[role=gridcell]')).map((c) => c.textContent));
    screen.push(byCol(g.querySelectorAll('.fs-grid-foot [role=gridcell]')).map((c) => c.textContent));
    g.scrollTop = 32 * 300;
    return new Promise((done) =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const visible = window.tableOf(window.output.gridScene(window.grid, { fonts: window.fonts, visible: true }));
          const firstShown = [...g.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')]
            .filter((r) => r.getBoundingClientRect().bottom > g.querySelector('.fs-grid-head').getBoundingClientRect().bottom)
            .sort((a, b) => a.getAttribute('aria-rowindex') - b.getAttribute('aria-rowindex'))[0]
            .querySelector('[role=gridcell]').textContent;
          const backOf = (theme) => window.output.gridScene(window.grid, { fonts: window.fonts, theme, rows: { from: 0, to: 3 } });
          const dark = backOf((name) => (name === '--fs-grid-bg' ? '#000000' : undefined));
          const themes = { dark: dark.items[0].items[0].fill, head: dark.items[0].items[1].fill, plain: backOf('default').items[0].items[0].fill, rows: window.tableOf(dark).length };
          done({ rows: window.tableOf(scene), sheet: window.gridSheet(window.grid, { format: 'csv' }), screen, title: scene.title, visible, firstShown, themes });
        }),
      ),
    );
  });
  const text = (row) => row.map((c) => c.texts.map((t) => t.text).join(''));
  const want = sheetRows(sheet);
  assert.ok(want.length > 100 && want.length < 2002, `the filter keeps part of the rows: ${want.length}`);
  assert.equal(rows.length, want.length, 'a scene row per sheet row');
  assert.deepEqual(rows[0].map((c) => c.texts[0].text), want[0], 'header labels');
  assert.equal(rows[0][2].texts.at(-1).text, '▼', 'the sort mark sits at the end of the sorted header');
  for (let i = 1; i < want.length - 1; i++) assert.deepEqual(text(rows[i]), want[i], `body row ${i}`);
  assert.deepEqual(text(rows.at(-1)), screen.at(-1), 'the summary row reads as on screen');
  assert.equal(text(rows.at(-1))[0], 'Total');
  for (const r of screen.slice(0, -1)) assert.ok(rows.some((s) => JSON.stringify(text(s)) === JSON.stringify(r)), `mounted screen row ${r[0]} is in the scene`);
  assert.equal(title, 'Generated table');
  assert.equal(text(visible[1])[0], firstShown, 'a visible scene starts at the first row in view');
  assert.ok(visible.length < 40, `a visible scene holds the rows in view: ${visible.length}`);
  assert.deepEqual(themes, { dark: '#000000', head: '#f4f4f5', plain: '#ffffff', rows: 5 }, 'a theme function overrides one colour; rows 0 to 3 with the header and summary rows');
  assert.deepEqual(external, []);
  await context.close();
});

test('group rows hold the group text and collapse as on screen', { skip, timeout: 180_000 }, async () => {
  const { tab, context } = await open('group&rows=300&cols=4&sum');
  await tab.evaluate(TABLE);
  const { rows, sheet, screen } = await tab.evaluate(() => {
    const first = window.grid.getRows().rows.find((r) => r.kind === 'group');
    window.grid.setQuery({ groupBy: [{ value: (r) => `g${r.id % 3}` }], collapsedGroups: new Set([first.key]) });
    const g = document.querySelector('.fs-grid');
    const scene = window.output.gridScene(window.grid, { fonts: window.fonts });
    return { rows: window.tableOf(scene), sheet: window.gridSheet(window.grid, { format: 'csv' }), screen: [...g.querySelectorAll('.fs-grid-group')].map((c) => c.textContent) };
  });
  const want = sheetRows(sheet);
  assert.equal(rows.length, want.length);
  const groups = rows.flatMap((r, i) => (r.length === 1 && i > 0 && i < rows.length - 1 ? [[i, r[0].texts.map((t) => t.text)]] : []));
  assert.equal(groups.length, 3, 'a row per group');
  for (const [i, [, label]] of groups) assert.equal(label.split(' · ')[0], want[i][0], `group row ${i} starts with the sheet's group cell`);
  assert.ok(screen.length > 0);
  // The scene writes the toggle as a glyph; the screen draws it as an icon.
  for (const s of screen) assert.ok(groups.some(([, t]) => t.join('').replace(/^[▸▾◂]/, '') === s), `mounted group row "${s}" reads the same in the scene`);
  assert.equal(groups[0][1][0], '▸', 'the collapsed group shows the collapsed toggle');
  assert.equal(groups[1][0] - groups[0][0], 1, 'the collapsed group has no rows under it');
  await context.close();
});

/** Texts of one SVG page, in document order. */
const svgTexts = (svg) =>
  [...svg.matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'));

/**
 * The page's texts against the sheet: the header labels of the columns it shows and, for the body rows it shows, the
 * sheet cells of those columns. Rows are found by their pinned first cell (`r<id>c0`), columns by their header label.
 */
function checkPage(texts, want, label) {
  const header = want[0];
  const cols = header.flatMap((h, j) => (texts.includes(h) ? [j] : []));
  const at = new Map(want.slice(1).map((r, i) => [r[0], i + 1]));
  const rows = texts.flatMap((t) => (at.has(t) ? [at.get(t)] : []));
  assert.ok(cols.includes(0), `${label}: the pinned column repeats`);
  assert.ok(rows.length > 0, `${label}: body rows`);
  assert.deepEqual(rows, Array.from({ length: rows.length }, (_, k) => rows[0] + k), `${label}: rows in sheet order without gaps`);
  const expected = [...cols.map((j) => header[j]), ...rows.flatMap((i) => cols.map((j) => want[i][j]))].filter((t) => t !== '');
  // Sort marks are screen header glyphs the sheet does not hold.
  assert.deepEqual(texts.filter((t) => !/^[▲▼]\d*$/.test(t)).sort(), expected.sort(), `${label}: text equals the sheet cells`);
  return { rows, cols };
}

/** The 10,000 by 30 grid sorted by two columns, paged on A4 in the page as `window.pages`. */
async function tenThousand() {
  const opened = await open('rows=10000&cols=30');
  const got = await opened.tab.evaluate(() => {
    const s = window.grid.getColumnState();
    window.grid.setColumnState({ ...s, sort: [{ col: 'c29', dir: 'asc' }, { col: 'c0', dir: 'desc' }] });
    const t0 = performance.now();
    const scene = window.output.gridScene(window.grid, { fonts: window.fonts });
    const t1 = performance.now();
    window.pages = window.output.paginate(scene);
    const t2 = performance.now();
    return { count: window.pages.length, repeat: scene.repeat, columns: scene.bands.columns.length, sheet: window.gridSheet(window.grid, { format: 'csv' }), ms: { scene: t1 - t0, paginate: t2 - t1 } };
  });
  console.log(`# 10,000 x 30: ${got.count} pages, scene ${Math.round(got.ms.scene)} ms, paginate ${Math.round(got.ms.paginate)} ms`);
  return { ...opened, ...got, want: sheetRows(got.sheet) };
}

/** First and last page: rows from the top and to the end, the pinned column on both, the last column band last. */
function checkEnds(firstTexts, lastTexts, want, label) {
  const first = checkPage(firstTexts, want, `${label} first page`);
  assert.equal(first.rows[0], 1, 'the first page starts at the first row');
  const last = checkPage(lastTexts, want, `${label} last page`);
  assert.equal(last.rows.at(-1), 10_000, 'the last page ends at the last row');
  assert.ok(last.cols.includes(29) && !last.cols.includes(1), 'the last page is the last column band');
}

test('a cells template draws [] as a blank cell, its items in a clip, and undefined as the grid text', { skip, timeout: 180_000 }, async () => {
  const { tab, context } = await open('rows=20&cols=4');
  await tab.evaluate(TABLE);
  const got = await tab.evaluate(() => {
    const scene = (cells) => window.output.gridScene(window.grid, { fonts: window.fonts, ...(cells && { cells }) });
    const odd = (row) => Number(row.id) % 2 === 1;
    const mark = (row, record, box) => (odd(row) ? [{ kind: 'rect', ...box, fill: '#ff0000' }] : row.id === 0 ? [] : undefined);
    const clips = (s) => window.tableOf(s).slice(1).map((r) => r.map((c) => c.texts.map((t) => t.text).join('')));
    const marked = scene({ c1: mark });
    const table = marked.items.find((i) => i.kind === 'group' && i.role === 'table');
    const clipOf = (r, k) => table.items[r].items[k].items[0];
    return {
      same: JSON.stringify(scene({ c1: () => undefined })) === JSON.stringify(scene()),
      plain: clips(scene()),
      marked: clips(marked),
      blank: clipOf(1, 1),
      odd: clipOf(2, 1),
    };
  });
  assert.ok(got.same, 'a template that returns undefined gives the scene with no template');
  // Record ids run 0 to 19 in display order.
  got.marked.forEach((row, id) => {
    const want = id % 2 === 1 || id === 0 ? [got.plain[id][0], '', ...got.plain[id].slice(2)] : got.plain[id];
    assert.deepEqual(row, want, `row ${id}: only the templated cells lose the grid text`);
  });
  assert.equal(got.plain[0][1], 'r0c1', 'the grid text the template replaces');
  assert.deepEqual([got.blank.kind, got.blank.items], ['clip', []], '[] is an empty clip: a blank cell');
  assert.deepEqual([got.odd.kind, got.odd.items.map((i) => [i.kind, i.fill])], ['clip', [['rect', '#ff0000']]], 'items sit in the cell clip');
  await context.close();
});

test('10,000 rows by 30 columns paged SVG first and last page text equals the gridSheet cells', { skip, timeout: 600_000 }, async () => {
  const { tab, context, repeat, columns, want } = await tenThousand();
  assert.equal(want.length, 10_001);
  assert.deepEqual(repeat, { top: 32, start: 120 }, 'the header row and the pinned column repeat');
  assert.equal(columns, 30, 'pages may cut at each column edge');
  const [first, last] = await tab.evaluate(() => [window.output.toSvg(window.pages[0]), window.output.toSvg(window.pages.at(-1))]);
  checkEnds(svgTexts(first), svgTexts(last), want, 'SVG');
  await context.close();
});

test('10,000 rows by 30 columns PDF first and last page text equals the gridSheet cells', { skip, timeout: 600_000 }, async (t) => {
  const { tab, context, count, want } = await tenThousand();
  const base64 = await tab.evaluate(async () => {
    const bytes = await window.output.toPdf(window.pages);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  });
  await context.close();
  const pdf = readPdf(Uint8Array.from(Buffer.from(base64, 'base64')));
  const pages = pdfPages(pdf);
  assert.equal(pages.length, count, 'a PDF page per scene page');
  if (!pages.some((p) => dict(pdf, p.get('Resources')).has('Font'))) {
    t.skip('toPdf draws no text yet');
    return;
  }
  checkEnds(pdfText(pdf, pages[0]), pdfText(pdf, pages.at(-1)), want, 'PDF');
});

/** A PDF page's text, one string per text show operator, through each font's ToUnicode CMap. */
function pdfText(pdf, page) {
  const fonts = dict(pdf, dict(pdf, page.get('Resources')).get('Font'));
  const maps = new Map();
  for (const [name, ref] of fonts) {
    const cmap = Buffer.from(streamData(pdf, dict(pdf, ref).get('ToUnicode'))).toString('latin1');
    const map = new Map();
    const hex = (h) => Buffer.from(h, 'hex').swap16().toString('utf16le');
    for (const [, block] of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const [, src, dst] of block.matchAll(/<(\w+)>\s*<(\w+)>/g)) map.set(parseInt(src, 16), hex(dst));
    for (const [, block] of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
      for (const [, lo, hi, dst] of block.matchAll(/<(\w+)>\s*<(\w+)>\s*<(\w+)>/g)) {
        for (let c = parseInt(lo, 16); c <= parseInt(hi, 16); c++) map.set(c, String.fromCodePoint(parseInt(dst, 16) + c - parseInt(lo, 16)));
      }
    }
    maps.set(name, map);
  }
  const out = [];
  let map;
  const decode = (h) => Array.from({ length: h.length / 4 }, (_, k) => map.get(parseInt(h.slice(4 * k, 4 * k + 4), 16)) ?? '').join('');
  for (const [, font, show] of content(pdf, page).matchAll(/\/(\S+)\s+[\d.]+\s+Tf|(\[[^\]]*\]\s*TJ|<[0-9A-Fa-f]*>\s*Tj)/g)) {
    if (font) map = maps.get(font);
    else out.push([...show.matchAll(/<([0-9A-Fa-f]*)>/g)].map((m) => decode(m[1])).join(''));
  }
  return out;
}

test('visible on a hidden grid is a RangeError', { skip, timeout: 180_000 }, async () => {
  const { tab, context } = await open('rows=40&cols=6');
  const got = await tab.evaluate(() => {
    const host = document.getElementById('root');
    const call = (visible) => {
      try {
        return window.output.gridScene(window.grid, { fonts: window.fonts, ...(visible && { visible }) }).bands.rows.length;
      } catch (e) {
        return e.name;
      }
    };
    const shown = [call(true) < call(false), call(false)];
    host.style.display = 'none';
    const hidden = [call(true), call(false)];
    host.style.display = '';
    host.remove();
    return { shown, hidden, detached: [call(true), call(false)] };
  });
  const [, rows] = got.shown;
  assert.ok(got.shown[0], 'a shown grid gives the rows in view');
  assert.deepEqual(got.hidden, ['RangeError', rows], 'display:none: visible is refused, the default scene has every row');
  assert.deepEqual(got.detached, ['RangeError', rows], 'detached: the same');
  await context.close();
});

/**
 * The header bands of a page in the scene: a band row per level above the header row, each merged band one label
 * over the columns the sheet merges, with the start border the screen draws. `why` names what the rows end with.
 */
async function bandScene(query, why) {
  const { tab, context } = await open(query);
  await tab.evaluate(TABLE);
  const { rows, sheet, lines, edges } = await tab.evaluate(() => {
    const scene = window.output.gridScene(window.grid, { fonts: window.fonts });
    const art = scene.items.find((i) => i.role === 'artifact').items;
    return { rows: window.tableOf(scene), sheet: window.gridSheet(window.grid, { format: 'csv' }), lines: art.filter((i) => i.kind === 'line' && i.x1 === i.x2).map((l) => [l.x1, l.y1]), edges: scene.bands.columns };
  });
  const want = sheetRows(sheet);
  const bands = sheet.freeze.rows - 1;
  assert.equal(rows.length, want.length, why);
  assert.ok(bands >= 1 && sheet.merges?.length > 0, 'the sheet merges band cells');
  const header = rows[bands];
  assert.deepEqual(header.map((c) => c.texts.map((t) => t.text).join('')), want[bands], 'value headers');
  for (let r = 0; r < bands; r++) assert.deepEqual(rows[r].flatMap((c) => c.texts.map((t) => t.text)), want[r].filter((t) => t !== ''), `band row ${r} labels in order`);
  for (const m of sheet.merges) {
    const label = want[m.row][m.col];
    const start = m.col === 0 ? 0 : edges[m.col - 1];
    const cell = rows[m.row].find((c) => c.texts[0]?.text === label);
    assert.ok(cell, `band "${label}"`);
    assert.equal(cell.texts[0].x, start + 1 + 8, `band "${label}" starts over column ${m.col}, past its border`);
    assert.ok(lines.some(([x, y]) => x === start + 0.5 && y === m.row * 32), `band "${label}" has its start border`);
  }
  await context.close();
}

test('pivot header merges appear in the scene', { skip, timeout: 180_000 }, () => bandScene('pivot&rows=2000', 'band rows, header row, body lines, and total line'));

test('headerBands merges appear in the scene of a plain grid', { skip, timeout: 180_000 }, () => bandScene('bands&rows=200&cols=8', 'the band row, the header row, and the body rows'));

test('every paged SVG and PDF page of a grid with bands repeats its band row, and print takes the pages', { skip, timeout: 180_000 }, async (t) => {
  const { tab, context } = await open('bands&rows=200&cols=8');
  const svg = await tab.evaluate(() => {
    window.pages = window.output.paginate(window.output.gridScene(window.grid, { fonts: window.fonts }), { orientation: 'landscape' });
    return window.pages.map((p) => window.output.toSvg(p));
  });
  assert.ok(svg.length >= 2, `${svg.length} pages`);
  for (const [i, page] of svg.entries()) assert.ok(svgTexts(page).includes('Plan'), `SVG page ${i + 1} repeats the band row`);
  const base64 = await tab.evaluate(async () => {
    const bytes = await window.output.toPdf(window.pages);
    let out = '';
    for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(out);
  });
  const printed = await tab.evaluate(async () => {
    if (typeof window.output.printPages !== 'function') return null;
    let n = 0;
    window.print = () => {
      n++;
      dispatchEvent(new Event('beforeprint'));
      setTimeout(() => dispatchEvent(new Event('afterprint')));
    };
    await window.output.printPages(window.pages);
    return n;
  });
  await context.close();
  const pdf = readPdf(Uint8Array.from(Buffer.from(base64, 'base64')));
  const pdfPageList = pdfPages(pdf);
  assert.equal(pdfPageList.length, svg.length, 'a PDF page per scene page');
  if (!pdfPageList.some((p) => dict(pdf, p.get('Resources')).has('Font'))) t.diagnostic('toPdf draws no text yet: the PDF band text is not read');
  else for (const [i, page] of pdfPageList.entries()) assert.ok(pdfText(pdf, page).includes('Plan'), `PDF page ${i + 1} repeats the band row`);
  if (printed === null) t.diagnostic('@flowact/dom has no printPages yet');
  else assert.equal(printed, 1, 'printPages prints the paged scene once');
});

/**
 * The scene and, for each text the screen shows once, where the screen puts it: its text range's left and right edges
 * and its row's top, from the header row's top left. Where a text starts or ends does not depend on the font.
 */
async function againstScreen(tab) {
  return tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    const scene = window.output.gridScene(window.grid, { fonts: window.fonts });
    const head = g.querySelector('.fs-grid-head').getBoundingClientRect();
    const range = document.createRange();
    // Texts shown once, so each scene text has one place on screen to compare with. A tree cell's text is in its label span.
    const screen = {};
    const seen = new Set();
    for (const el of g.querySelectorAll('.fs-grid-label, .fs-grid-body [role=gridcell], .fs-grid-body [role=gridcell] > span, .fs-grid-foot span')) {
      const node = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent);
      if (!node) continue;
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      const key = node.textContent;
      if (seen.has(key)) delete screen[key];
      else screen[key] = { left: r.left - head.left, right: r.right - head.left, top: el.closest('[role=row]').getBoundingClientRect().top - head.top };
      seen.add(key);
    }
    return { rows: window.tableOf(scene), width: scene.width, direction: scene.direction, columns: scene.bands.columns, screen, rowWidth: head.width };
  });
}

test('the RTL grid scene mirrors like the screen', { skip, timeout: 180_000 }, async () => {
  const rtl = await open('rtl&rows=40&cols=6&sum');
  const ltr = await open('rows=40&cols=6&sum');
  await rtl.tab.evaluate(TABLE);
  await ltr.tab.evaluate(TABLE);
  const got = await againstScreen(rtl.tab);
  const mirror = await againstScreen(ltr.tab);
  assert.equal(got.direction, 'rtl');
  assert.equal(got.width, got.rowWidth, 'scene width is the header row width');
  let checked = 0;
  for (const [i, row] of got.rows.entries()) {
    for (const cell of row) {
      for (const t of cell.texts) {
        const s = got.screen[t.text];
        // The screen puts the column menu button after a header label, the scene leaves it out.
        if (!s || (cell.role === 'header' && t.anchor !== 'start')) continue;
        // In RTL, 'start' is the right edge of the text and 'end' its left edge.
        const edge = t.anchor === 'start' ? s.right : t.anchor === 'end' ? s.left : (s.left + s.right) / 2;
        assert.ok(Math.abs(t.x - edge) <= 1, `"${t.text}" ${t.anchor} edge: scene ${t.x}, screen ${edge}`);
        // The test font's ascent is 0.8 em and its height 1 em, centred in the 31 px line box of a 32 px row.
        const top = t.y - 0.8 * t.size - (31 - t.size) / 2;
        // The screen keeps the summary row at the bottom of the view; the scene puts it under the last row.
        if (i < got.rows.length - 1) assert.ok(Math.abs(top - s.top) <= 1, `"${t.text}" row top: scene ${top}, screen ${s.top}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 100, `texts compared with the screen: ${checked}`);
  assert.deepEqual(got.columns, mirror.columns.map((x) => got.width - x), 'column edges mirror');
  const flat = (rows) => rows.flatMap((r) => r.flatMap((c) => c.texts));
  const left = flat(mirror.rows);
  flat(got.rows).forEach((t, i) => {
    assert.equal(t.text, left[i].text);
    assert.equal(t.x, got.width - left[i].x, `"${t.text}" sits at the mirrored x`);
  });
  const pdf = await rtl.tab.evaluate(() => window.output.toPdf(window.output.paginate(window.output.gridScene(window.grid, { fonts: window.fonts }))).then((b) => b.length, (e) => [e.name, e.code]));
  assert.ok(pdf > 0, `the PDF writer lays out the RTL scene: ${pdf}`);
  await rtl.context.close();
  await ltr.context.close();
});

/** Too long for any column, in a left-to-right and a right-to-left script. */
const LONG = { ltr: 'Quarterly planning review with every regional team lead', rtl: 'סקירת תכנון רבעונית עם כל ראשי הצוותים האזוריים' };

/**
 * Where the long text `?text=` puts in a cell lines up, from the header row's top left: on screen the edge its text
 * lines up at (its text-align side or, when it overflows, the start of its own direction, where its dir=auto box starts
 * a line too long for it), in the scene its text's anchor x.
 */
const cutEdge = (text) => {
  const g = document.querySelector('.fs-grid');
  const head = g.querySelector('.fs-grid-head').getBoundingClientRect();
  const e = [...g.querySelectorAll('.fs-grid-text')].find((x) => x.textContent === text);
  const range = document.createRange();
  range.selectNodeContents(e.firstChild);
  const r = range.getBoundingClientRect();
  const s = getComputedStyle(e);
  const overflow = e.scrollWidth > e.clientWidth;
  const right = overflow ? s.direction === 'rtl' : s.textAlign === 'right';
  const texts = (items) => items.flatMap((i) => (i.kind === 'text' ? [i] : i.items ? texts(i.items) : []));
  const t = texts(window.output.gridScene(window.grid, { fonts: window.fonts }).items).find((x) => x.text.startsWith(text.slice(0, 4)));
  return { overflow, cut: t.text.endsWith('…'), screen: (right ? r.right : r.left) - head.left, scene: t.x };
};

test('a cell text cut with an ellipsis starts at the start of its own direction like the screen', { skip, timeout: 180_000 }, async () => {
  const cases = [
    ['rtl&rows=20&cols=4', LONG.ltr],
    ['rows=20&cols=4', LONG.rtl],
  ];
  const got = [];
  for (const [query, text] of cases) {
    const { tab, context } = await open(`${query}&text=${encodeURIComponent(text)}`);
    got.push(await tab.evaluate(cutEdge, text));
    await context.close();
  }
  for (const [i, [query]] of cases.entries()) assert.ok(got[i].overflow && got[i].cut, `${query}: the screen and the scene both cut the text: ${JSON.stringify(got[i])}`);
  assert.deepEqual(
    got.map((g, i) => `${cases[i][0]}: ${Math.abs(g.scene - g.screen) <= 1 ? 'same edge' : `scene ${g.scene}, screen ${g.screen}`}`),
    cases.map(([query]) => `${query}: same edge`),
  );
});

test('PNG and print helpers take the paged scene', { skip, timeout: 180_000 }, async (t) => {
  const { tab, context } = await open('rows=200&cols=8');
  const has = await tab.evaluate(() => typeof window.output.toPng === 'function' && typeof window.output.printPages === 'function');
  if (!has) {
    t.skip('@flowact/dom has no toPng and printPages yet');
    await context.close();
    return;
  }
  const got = await tab.evaluate(async () => {
    const pages = window.output.paginate(window.output.gridScene(window.grid, { fonts: window.fonts }));
    const blob = await window.output.toPng(pages[0], { scale: 1 });
    const bitmap = await createImageBitmap(blob);
    let printed = 0;
    window.print = () => {
      printed++;
      dispatchEvent(new Event('beforeprint'));
      setTimeout(() => dispatchEvent(new Event('afterprint')));
    };
    await window.output.printPages(pages);
    return { type: blob.type, width: bitmap.width, height: bitmap.height, page: [pages[0].width, pages[0].height], printed, left: document.querySelectorAll('.fs-print').length };
  });
  assert.equal(got.type, 'image/png');
  assert.deepEqual([got.width, got.height], got.page.map(Math.round), 'PNG is the page size at scale 1');
  assert.equal(got.printed, 1, 'printPages prints once');
  assert.equal(got.left, 0, 'the print root is removed after printing');
  await context.close();
});

test('a grid with pages and merged cells gives every row its value, and `rows` the page shown', { skip }, async () => {
  const { tab, context } = await open('rows=25&cols=3&page=10&merge');
  await tab.evaluate(TABLE);
  const got = await tab.evaluate(async () => {
    const read = (options) => window.tableOf(window.output.gridScene(window.grid, { fonts: window.fonts, ...options })).slice(1).map((row) => row.slice(0, 2).map((c) => c.texts.map((t) => t.text).join('')).join(' '));
    window.grid.setPage({ page: 2, size: 10 });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    return [read({}), read({ rows: { from: 0, to: 2 } })];
  });
  const row = (id) => `r${id}c0 g${Math.floor(id / 3)}`;
  assert.deepEqual(got, [Array.from({ length: 25 }, (_, id) => row(id)), [row(10), row(11)]]);
  await context.close();
});
