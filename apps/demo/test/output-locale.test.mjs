// Locale and the PDF RTL path of the seven component scenes, on their output pages. With `locale=es-ES`,
// `calendarSystem=persian` and `hourCycle=h12` in each page's query, every date, time and number text the screen shows
// must be drawn by the scene as the screen writes it, and the page heading must be the scene's title or a group name.
// es-ES writes no date, time or number as en-US does, and its own clock is 24-hour, so a scene that formats in a fixed
// locale, in the Gregorian calendar or in the locale's hour cycle draws other text. A fa-IR grid (Persian digits and
// calendar) must draw the screen's cell text in its scene and its SVG, the PDF writer lays it out in an RTL and an LTR
// host, and the RTL page also goes out through PNG and the print helper. Builds the demo into a temp dir. Runs in each
// browser; only the print PDF's pdftotext step needs Chromium.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
// Latin, Arabic, punctuation and the spaces Intl writes. Narrow, so no scene text is cut where the screen's is not.
const RANGES = [[0x20, 0x7e], [0xa0, 0x24f], [0x600, 0x6ff], [0x2000, 0x206f], [0xfb50, 0xfeff]];
const FONT = [...testFont({ widths: Object.fromEntries(RANGES.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => [String.fromCodePoint(a + i), 200]))), name: 'LocaleTest' })];
const LOCALE = 'locale=es-ES&calendarSystem=persian&hourCycle=h12';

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

async function open(page, query) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US' });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' || r.request().url().startsWith('blob:') ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}.html?${query}`);
  await tab.waitForLoadState('networkidle');
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return { tab, context, errors };
}

/**
 * Each page, the query its scene is read with, and how the page gives the scene: `scene` returns it from the font
 * bytes; without it the page writes its SVG into `#preview` from the `useFont` font. `pick` selects the screen's date,
 * time and number text; `heading` the screen text that names the whole view; `open` a closed `details` the text is in;
 * `clock: false` a view that shows no time of day; `named` a view whose picked text is its accessible text, the
 * aria-hidden text left out. Gantt's week zoom shows months with their year on the upper axis,
 * where the hour zoom shows bare day numbers that read the same in the Gregorian calendar (at the day zoom the one
 * month cell starts before the pane and its label is cut). The Gantt scenes keep the time in view (`visible`), as the
 * screen's axis runs past the tasks.
 */
const PAGES = [
  { name: 'Grid', page: 'grid-output', query: 'time&sum&cols=4&rows=60', pick: '.fs-grid [role=gridcell]', scene: (f) => window.output.gridScene(window.grid, { fonts: [window.output.readFont(f)] }) },
  { name: 'Gantt', page: 'gantt-output', query: 'tasks=8&zoom=hour', pick: '.fs-grid [role=gridcell], .fs-gantt-cell', scene: (f) => window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(f)], visible: true }) },
  { name: 'Gantt week zoom', page: 'gantt-output', query: 'tasks=8&zoom=week', clock: false, pick: '.fs-grid [role=gridcell], .fs-gantt-cell', scene: (f) => window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(f)], visible: true }) },
  { name: 'Scheduler', page: 'scheduler-output', query: 'view=week', pick: '.fs-sched-dayhead, .fs-sched-hour', heading: '.fs-sched-bar h2' },
  { name: 'Kanban', page: 'kanban-output', query: 'dates=1&rows=12', pick: '.fs-kb-date' },
  { name: 'Timeline view', page: 'timeline-view-output', query: 'preset=day', pick: '.fs-tl-tick, .fs-tl-band', heading: '[id^=fs-tl-title]', scene: async (f) => (await window.output.draw(f)).scene },
  { name: 'chart', page: 'chart-output', query: '', pick: '.fs-chart-tick, .fs-chart-period, table th, table td', scene: async (f) => (await window.output.draw(f, false)).scene },
  // The PERT card's badge and start and end line are aria-hidden shortenings of its name and values text, which
  // the scene draws as the node's lines.
  { name: 'graph', page: 'graph-output', query: 'pert', open: '.fs-graph-table', pick: '.fs-graph-node, .fs-graph-table th, .fs-graph-table td', named: true, scene: async (f) => (await window.output.draw(f, { paged: false })).scene },
];

/**
 * In the page: the scene's drawn texts (each text item, and the texts of one group or clip joined by a space, as a
 * screen element's lines are), its group names and title, and the picked screen texts that hold a digit, each element's
 * shown text nodes joined by a space.
 */
async function read({ font, scene: make, pick, heading, open, named }) {
  if (open) {
    document.querySelector(open).open = true;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const drawn = new Set();
  const names = new Set();
  const bytes = new Uint8Array(font);
  if (make) {
    const scene = await (0, eval)(`(${make})`)(bytes);
    names.add(norm(scene.title));
    const walk = (items) => {
      const own = items.filter((i) => i.kind === 'text').map((i) => norm(i.text));
      if (own.length) drawn.add(own.join(' '));
      for (const i of items) {
        if (i.kind === 'text') drawn.add(norm(i.text));
        if (i.name) names.add(norm(i.name));
        if (i.items) walk(i.items);
      }
    };
    walk(scene.items);
  } else {
    window.useFont(bytes);
    document.getElementById('svg').click();
    const svg = document.querySelector('#preview svg');
    for (const t of svg.querySelectorAll('text')) drawn.add(norm(t.textContent));
    for (const g of svg.querySelectorAll('g')) {
      const own = [...g.children].filter((c) => c.localName === 'text').map((c) => norm(c.textContent));
      if (own.length) drawn.add(own.join(' '));
      if (g.hasAttribute('aria-label')) names.add(norm(g.getAttribute('aria-label')));
    }
    for (const t of svg.querySelectorAll('title')) names.add(norm(t.textContent));
  }
  // A text node scrolled or clipped wholly out of a box that clips its overflow shows nowhere, so no scene draws it.
  const inView = (n) => {
    const range = document.createRange();
    range.selectNodeContents(n);
    const t = range.getBoundingClientRect();
    for (let e = n.parentElement; e; e = e.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(e);
      const c = e.getBoundingClientRect();
      if (overflowX !== 'visible' && (t.right <= c.left || t.left >= c.right)) return false;
      if (overflowY !== 'visible' && (t.bottom <= c.top || t.top >= c.bottom)) return false;
    }
    return true;
  };
  const textOf = (el) => {
    const out = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode()); ) if (norm(n.textContent) && n.parentElement.checkVisibility() && inView(n) && !(named && n.parentElement.closest('[aria-hidden=true]'))) out.push(norm(n.textContent));
    return out.join(' ');
  };
  const screen = [...document.querySelectorAll(pick)].filter((e) => e.checkVisibility()).map(textOf).filter((t) => /\p{Nd}/u.test(t));
  return { screen: [...new Set(screen)], drawn: [...drawn], names: [...names], heading: heading ? norm(document.querySelector(heading).textContent) : null };
}

for (const p of PAGES) {
  test(`${p.name}: scene text equals screen text for locale, calendarSystem and hourCycle`, { skip, timeout: 180_000 }, async () => {
    const { tab, context, errors } = await open(p.page, `${p.query}&${LOCALE}`);
    const got = await tab.evaluate(read, { font: FONT, scene: p.scene?.toString(), pick: p.pick, heading: p.heading, open: p.open, named: p.named });
    assert.ok(got.screen.length >= 5, `${p.name} shows date, time or number text: ${got.screen.length}`);
    const shown = [...got.screen, got.heading ?? ''];
    assert.ok(shown.some((t) => /\bAP\b/.test(t)), `${p.name} shows a date in the Persian calendar`);
    if (p.clock !== false) assert.ok(shown.some((t) => /[ap]\.\s?m\./.test(t)), `${p.name} shows a 12-hour time in es-ES`);
    const drawn = new Set(got.drawn);
    const missing = got.screen.filter((t) => !drawn.has(t));
    assert.deepEqual(missing, [], `${p.name}: every date, time and number text of the screen is drawn in the scene`);
    if (got.heading) assert.ok(got.names.includes(got.heading), `${p.name}: the heading "${got.heading}" names the scene or one of its groups`);
    assert.deepEqual(errors, []);
    await context.close();
  });
}

/** In the page: the scene of the fa-IR grid by rows of cell texts, the same scene's SVG texts, and the screen's rows. */
async function faGrid(font) {
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const scene = window.output.gridScene(window.grid, { fonts: [window.output.readFont(new Uint8Array(font))] });
  const textsOf = (item) => (item.kind === 'text' ? [norm(item.text)] : item.items ? item.items.flatMap(textsOf) : []);
  const table = scene.items.find((i) => i.role === 'table');
  const rows = table.items.map((row) => row.items.map((cell) => textsOf(cell).join(' ')));
  const svg = new DOMParser().parseFromString(window.output.toSvg(scene), 'image/svg+xml');
  const cellOf = (c) => {
    const out = [];
    const walker = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode()); ) if (norm(n.textContent) && n.parentElement.checkVisibility()) out.push(norm(n.textContent));
    return out.join(' ');
  };
  const screen = [...document.querySelectorAll('.fs-grid [role=row]:not([hidden])')]
    .filter((r) => r.querySelector('[role=gridcell]') && r.hasAttribute('aria-rowindex'))
    .map((r) => ({ index: +r.getAttribute('aria-rowindex'), cells: [...r.querySelectorAll('[role=gridcell], [role=rowheader]')].map((c) => [+c.getAttribute('aria-colindex'), cellOf(c)]) }));
  return { rows, svg: [...svg.querySelectorAll('text')].map((t) => norm(t.textContent)), runs: textsOf({ items: scene.items }), screen, direction: scene.direction, svgDirection: svg.documentElement.getAttribute('direction') };
}

for (const [what, query] of [
  ['date, time and number cells with a sum', 'time&sum&cols=4&rows=40'],
  ['pivot month headers and sums', 'pivot&rows=400'],
]) {
  test(`fa-IR grid SVG text equals the screen text: ${what}`, { skip, timeout: 180_000 }, async () => {
    const { tab, context, errors } = await open('grid-output', `${query}&locale=fa-IR&rtl`);
    const got = await tab.evaluate(faGrid, FONT);
    assert.equal(got.direction, 'rtl');
    assert.equal(got.svgDirection, 'rtl');
    assert.deepEqual(got.svg, got.runs, 'the SVG writes the scene texts in scene order');
    assert.ok(got.screen.length > 5, `rows on screen: ${got.screen.length}`);
    const cells = got.screen.flatMap((r) => r.cells.map(([, t]) => t));
    assert.ok(cells.some((c) => /[۰-۹]/.test(c)), 'the screen writes Persian digits');
    assert.ok(cells.every((c) => !/[0-9]/.test(c) || /^r\d+c\d+$/.test(c)), 'no Latin digit outside the generated text cells');
    // aria-rowindex counts from 1 over the header rows, the body and the summary row, as the scene's table rows run.
    // The screen mounts the columns in view; aria-colindex counts the scene row's cells from 1 the same way.
    for (const r of got.screen) for (const [col, text] of r.cells) assert.equal(got.rows[r.index - 1][col - 1], text, `row ${r.index} column ${col} reads in the scene as on screen`);
    const svg = new Set(got.svg);
    for (const c of cells) for (const part of c.split(' ')) assert.ok(svg.has(part) || got.svg.some((t) => t.includes(part)), `"${part}" is in the SVG`);
    assert.deepEqual(errors, []);
    await context.close();
  });
}

test('the PDF writer lays out the fa-IR grid in an RTL and an LTR host', { skip, timeout: 180_000 }, async () => {
  const write = (font) =>
    window.output.toPdf(window.output.paginate(window.output.gridScene(window.grid, { fonts: [window.output.readFont(new Uint8Array(font))] }))).then(
      (bytes) => ['written', bytes.length],
      (e) => [e.name, e.code, e.lines.length, e.lines[0]?.text ?? null],
    );
  for (const query of ['time&sum&cols=4&rows=40&locale=fa-IR&rtl', 'time&sum&cols=4&rows=40&locale=fa-IR', 'time&sum&cols=4&rows=40&locale=es-ES']) {
    const { tab, context } = await open('grid-output', query);
    const [result, size] = await tab.evaluate(write, FONT);
    assert.equal(result, 'written', `${query}: ${size}`);
    await context.close();
  }
});

test('the fa-IR RTL page goes out as PNG and through the print helper', { skip, timeout: 180_000 }, async () => {
  const { tab, context, errors } = await open('grid-output', 'time&sum&cols=4&rows=40&locale=fa-IR&rtl');
  const got = await tab.evaluate(async (font) => {
    const pages = window.output.paginate(window.output.gridScene(window.grid, { fonts: [window.output.readFont(new Uint8Array(font))] }));
    const bitmap = await createImageBitmap(await window.output.toPng(pages[0], { scale: 1 }));
    window.print = () => dispatchEvent(new Event('beforeprint'));
    window.printed = window.output.printPages(pages);
    return { size: [bitmap.width, bitmap.height], page: [pages[0].width, pages[0].height].map(Math.ceil), pages: pages.length, cells: [...document.querySelectorAll('.fs-grid [role=gridcell]')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).filter((t) => /[۰-۹]/.test(t)) };
  }, FONT);
  assert.deepEqual(got.size, got.page, 'the PNG is the page at scale 1');
  await tab.emulateMedia({ media: 'print' });
  const sheets = await tab.evaluate(() => [...document.querySelectorAll('.fs-print > div > svg')].map((s) => [s.getAttribute('direction'), [...s.querySelectorAll('text')].map((t) => t.textContent.replace(/\s+/g, ' ').trim())]));
  assert.equal(sheets.length, got.pages, 'a print sheet per page');
  assert.ok(sheets.every(([d]) => d === 'rtl'), 'each sheet is an RTL SVG');
  const printed = new Set(sheets.flatMap(([, t]) => t));
  for (const c of got.cells.slice(0, 20)) for (const part of c.split(' ')) assert.ok([...printed].some((t) => t.includes(part)), `"${part}" is on a print sheet`);
  // The print helper's PDF as Chrome saves it; its pdftotext lines go in the PR.
  if (browserName() === 'chromium') {
    const dir = mkdtempSync(join(tmpdir(), 'fs-locale-'));
    try {
      const file = join(dir, 'print.pdf');
      writeFileSync(file, await tab.pdf({ preferCSSPageSize: true }));
      let text = null;
      try {
        text = execFileSync('pdftotext', ['-enc', 'UTF-8', file, '-'], { encoding: 'utf8', timeout: 30_000 });
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
      if (text !== null) {
        if (process.env.FLOWACT_PRINT_TEXT) writeFileSync(process.env.FLOWACT_PRINT_TEXT, text);
        assert.ok(/[۰-۹]/.test(text), 'the saved PDF holds Persian digits as text');
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  await tab.evaluate(() => dispatchEvent(new Event('afterprint')));
  await tab.evaluate(() => window.printed);
  assert.deepEqual(errors, []);
  await context.close();
});
