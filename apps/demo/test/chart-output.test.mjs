// Chart output on chart-output.html: `chartScene` of a chart must draw what its screen svg draws, mark for mark
// (the same lines, boxes, line and band points, and paint) at the same plot place, for records with areas and a today
// line, stacked areas, bars, lines, a histogram, a calendar heatmap and value lines, zoomed in and with a range button
// pressed, and in an rtl host; each count number sits on a surface box drawn after the marks, in place of the screen's
// halo. On the 100,000 day buckets of chart-perf-data.ts the scene must keep the points sampling
// keeps on screen. The legend entries are the screen's, and the table alternative follows the figure with the screen
// table's cells. `sparklineScene` must put its points and dot where `sparkline` draws them. The page passes a test font
// made by packages/export/test/test-font.ts. `chartSheet` of each chart, with the `toPng` of its scene the page
// passes it, must read back with the screen table's values and those PNG bytes. Builds the demo into a temp dir. Needs
// Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { readXlsx } from '../../../packages/export/src/index.ts';
import { DEFAULT_MESSAGES } from '../../../packages/chart/src/messages.ts';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const CHARS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ' ', ' ', '–', '…', ' '];
const FONT = [...testFont({ widths: Object.fromEntries(CHARS.map((c) => [c, 560])) })];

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

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(search) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  // WebKit routes the blob: URL toPng loads its SVG from, too.
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' || r.request().url().startsWith('blob:') ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/chart-output.html?${search}`);
  await tab.waitForFunction(() => window.output && performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 60_000 });
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/**
 * The scene of the chart now next to its screen: every non-text mark of each, in drawing order, as its kind, its
 * geometry in plot px (2 decimals) and its paint as computed colors; the texts of each; the legend entries; the table
 * cells (the screen's once its table is opened, with `table`); and the sparkline's points and dot.
 */
const compare = (tab, table = true, paged = true) =>
  tab.evaluate(
    async ({ font, table, paged }) => {
      const { scene, spark, pages, pdf } = await window.output.draw(new Uint8Array(font), paged);
      const svg = document.querySelector('.fs-chart-svg');
      const [W, H] = [Number(svg.getAttribute('width')), Number(svg.getAttribute('height'))];
      const top = scene.bands.rows[0] - H;
      // The count numbers' gutter beside the svg, at its inline start, as the screen lays it out.
      const gutter = svg.parentElement.clientWidth - W;
      const dx = scene.direction === 'rtl' ? scene.width - W - gutter : gutter;
      const r2 = (n) => Math.round(n * 100) / 100;
      const rgb = (c) => {
        const m = c && /^#(..)(..)(..)$/.exec(c);
        return m ? `rgb(${m.slice(1).map((h) => parseInt(h, 16)).join(', ')})` : (c ?? 'none');
      };
      const screen = [...svg.children]
        .filter((e) => e.tagName !== 'text' && !/fs-chart-(brush|cursor)/.test(e.getAttribute('class') ?? '') && !(e.points && e.points.numberOfItems === 0))
        .map((e) => {
          const a = (k) => Number(e.getAttribute(k));
          const cs = getComputedStyle(e);
          const stroke = cs.stroke === 'none' ? 'none' : cs.stroke;
          const geometry =
            e.tagName === 'line' ? [a('x1'), a('y1'), a('x2'), a('y2')]
            : e.tagName === 'rect' ? [a('x'), a('y'), a('width'), a('height')]
            : e.tagName === 'circle' ? [a('cx') - a('r'), a('cy') - a('r'), 2 * a('r'), 2 * a('r')]
            : [...e.points].flatMap((p) => [p.x, p.y]);
          return { kind: e.tagName === 'line' ? 'line' : e.points ? 'path' : 'rect', geometry: geometry.map(r2), fill: e.tagName === 'line' ? 'none' : cs.fill, stroke, width: stroke === 'none' ? 0 : parseFloat(cs.strokeWidth) };
        });
      const [figure, caption, tableGroup] = scene.items;
      const plotted = figure.items.filter((i) => i.kind !== 'text' && (i.kind === 'line' ? i.y1 : i.kind === 'path' ? Number(i.d.split(' ')[2]) : i.y) >= top);
      const drawn = plotted.map((i) => {
        const xy = (x, y) => [r2(x - dx), r2(y - top)];
        const geometry =
          i.kind === 'line' ? [...xy(i.x1, i.y1), ...xy(i.x2, i.y2)]
          : i.kind === 'rect' ? [...xy(i.x, i.y), r2(i.width), r2(i.height)]
          : i.d.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number).flatMap((n, j, all) => (j % 2 ? [] : xy(n, all[j + 1])));
        return { kind: i.kind, geometry, fill: i.kind === 'line' ? 'none' : rgb(i.fill), stroke: rgb(i.stroke), width: i.stroke ? i.strokeWidth : 0 };
      });
      const texts = figure.items.filter((i) => i.kind === 'text');
      const details = document.querySelector('.fs-chart-table');
      if (table && !details.open) {
        const toggled = new Promise((r) => details.addEventListener('toggle', r, { once: true }));
        details.open = true;
        await toggled;
      }
      const cellText = (g) => g.items.map((i) => i.items[0]?.text ?? '');
      const sparkLine = document.querySelector('.spark polyline');
      const dot = document.querySelector('.spark circle');
      return {
        direction: scene.direction,
        pages,
        pdf,
        roles: scene.items.map((i) => i.role),
        figureName: figure.name,
        screenName: svg.getAttribute('aria-label'),
        screen,
        drawn,
        screenTexts: [...svg.querySelectorAll('text')].map((e) => ({ text: e.textContent, x: Number(e.getAttribute('x')), y: Number(e.getAttribute('y')), central: e.hasAttribute('dominant-baseline') })),
        texts: texts.filter((t) => t.y >= top).map((t) => ({ text: t.text, x: r2(t.x - dx), y: r2(t.y - top) })),
        legend: texts.filter((t) => t.y < top).map((t) => [t.text, t.x]),
        screenLegend: [...document.querySelectorAll('.fs-chart-legend li')].map((e) => e.textContent),
        caption: caption?.items[0]?.text,
        name: details.querySelector('caption')?.textContent,
        rows: tableGroup ? tableGroup.items.map((row) => cellText(row).slice(0, -1)) : [],
        rowRoles: tableGroup ? tableGroup.items.slice(0, 2).map((row) => row.items.slice(0, -1).map((c) => c.role)) : [],
        firstCellsX: tableGroup ? tableGroup.items[1]?.items.slice(0, -1).map((c) => c.items[0]?.x) : [],
        screenRows: table ? [...details.querySelectorAll('tr')].map((tr) => [...tr.cells].map((c) => c.textContent)) : [],
        sceneWidth: scene.width,
        plotWidth: W,
        spark: {
          screen: [...sparkLine.points].map((p) => [r2(p.x), r2(p.y)]),
          scene: spark[0].items[0].d.match(/-?[\d.]+/g).map(Number).flatMap((n, j, all) => (j % 2 ? [] : [[r2(n - window.output.box.x), r2(all[j + 1] - window.output.box.y)]])),
          dot: [r2(Number(dot.getAttribute('cx'))), r2(Number(dot.getAttribute('cy')))],
          sceneDot: [r2(spark[0].items[1].x + spark[0].items[1].width / 2), r2(spark[0].items[1].y + spark[0].items[1].height / 2)],
          name: spark[0].name,
          screenName: document.querySelector('.spark svg').getAttribute('aria-label'),
        },
      };
    },
    { font: FONT, table, paged },
  );

/** Asserts that the scene draws the screen's marks and the texts both keep at the same places, and the same legend. */
function assertMatches(c, what) {
  assert.ok(c.screen.length > 5, `${what}: ${c.screen.length} screen marks`);
  assert.equal(c.drawn.length, c.screen.length, `${what}: as many marks`);
  for (const [i, s] of c.screen.entries()) assert.deepEqual(c.drawn[i], s, `${what}: mark ${i}`);
  assert.equal(c.figureName, c.screenName, `${what}: the figure is named as the screen image`);
  assert.ok(c.texts.length > 0, `${what}: the scene has plot text`);
  let same = 0;
  for (const t of c.screenTexts) {
    const kept = c.texts.filter((s) => s.text === t.text);
    if (kept.length === 0) continue;
    same++;
    assert.ok(kept.some((s) => Math.abs(s.x - t.x) < 0.01 && (t.central || Math.abs(s.y - t.y) < 0.01)), `${what}: "${t.text}" at ${t.x},${t.y}, scene ${JSON.stringify(kept)}`);
  }
  assert.ok(same > 0, `${what}: texts on both`);
  assert.deepEqual(c.legend.map(([t]) => t), c.screenLegend, `${what}: legend entries`);
  if (c.pages === undefined) return;
  assert.ok(c.pages >= 1, `${what}: ${c.pages} A4 pages`);
  assert.ok(c.pdf > 0, `${what}: a ${c.pdf} B PDF`);
}

/** Asserts the table alternative: after the figure, named and captioned as the screen table, with its cells. */
function assertTable(c, what) {
  assert.deepEqual(c.roles, ['figure', 'paragraph', 'table'], `${what}: the table follows the figure`);
  assert.equal(c.caption, c.name, `${what}: caption`);
  assert.ok(c.rows.length > 1, `${what}: ${c.rows.length} rows`);
  assert.deepEqual(c.rows, c.screenRows, `${what}: the table's cells`);
}

const PAGES = [
  ['records with the today line and areas', 'marks'],
  ['stacked areas with a legend', 'recipe=flow'],
  ['bars', 'recipe=throughput'],
  ['lines', 'recipe=burn'],
  ['a histogram', 'recipe=lead-time'],
  ['a calendar heatmap', 'recipe=heatmap'],
  ['value lines and dots', 'values'],
  ['server buckets', 'recipe=server'],
];

test('drawn points and bands match the screen SVG, for every shape, zoomed, with a range pressed, and in an rtl host', { skip }, async () => {
  for (const [what, search] of PAGES) {
    for (const dir of ['', '&dir=rtl']) {
      const tab = await open(search + dir);
      const c = await compare(tab);
      assert.equal(c.direction, dir ? 'rtl' : 'ltr', what);
      assertMatches(c, `${what}${dir}`);
      assertTable(c, `${what}${dir}`);
      const buttons = await tab.locator('.fs-chart-ranges button').count();
      if (buttons > 0) {
        await tab.locator('.fs-chart-ranges button').nth(buttons - 1).click();
        await frames(tab);
        assertMatches(await compare(tab, false), `${what}${dir}, range button ${buttons} pressed`);
      }
      assert.deepEqual(tab.errors, [], what);
      await tab.close();
    }
  }
});

test('the scene draws the zoomed part the screen shows', { skip }, async () => {
  for (const dir of ['', '&dir=rtl']) {
    const tab = await open(`values&zoom${dir}`);
    const whole = await compare(tab, false);
    await tab.locator('.fs-chart svg').focus();
    await tab.keyboard.press('+');
    await tab.keyboard.press('+');
    await frames(tab);
    const zoomed = await compare(tab, false);
    assertMatches(zoomed, `zoomed${dir}`);
    assert.notDeepEqual(zoomed.drawn, whole.drawn, `zoomed${dir}: the marks change with the zoom`);
    assert.ok(zoomed.rows.length < whole.rows.length, `zoomed${dir}: the table holds the values shown, ${zoomed.rows.length} of ${whole.rows.length} rows`);
    await tab.close();
  }
});

test('sampling result equals the screen on 100,000 day buckets', { skip }, async () => {
  // Sampling is the chart's own code: every shape in Chrome, the line in Firefox and WebKit.
  for (const shape of browserName() === 'chromium' ? ['line', 'area', 'bar'] : ['line']) {
    for (const dir of ['', '&dir=rtl']) {
      const tab = await open(`perf&shape=${shape}${dir}`);
      const c = await compare(tab, false, false);
      assertMatches(c, `${shape}${dir}`);
      // Two series: a line or band keeps at most 2 points a px column, a bar series a bar a column.
      for (const d of c.drawn.filter((d) => d.kind === 'path')) assert.ok(d.geometry.length / 2 <= 2 * c.plotWidth, `${shape}${dir}: ${d.geometry.length / 2} points on a ${c.plotWidth} px plot`);
      const bars = c.drawn.filter((d) => d.kind === 'rect').length;
      assert.ok(bars <= 2 * c.plotWidth, `${shape}${dir}: ${bars} bars on a ${c.plotWidth} px plot`);
      assert.ok(c.drawn.length > 2, `${shape}${dir}: marks drawn`);
      assert.equal(c.rows.length, shape === 'line' ? 100_002 : 100_001, `${shape}${dir}: a table row per value`);
      await tab.close();
    }
  }
});

test('the rtl scene mirrors like the screen: table columns and the legend run right to left', { skip }, async () => {
  const [ltr, rtl] = [await open('recipe=flow'), await open('recipe=flow&dir=rtl')];
  const [a, b] = [await compare(ltr, false), await compare(rtl, false)];
  assert.equal(b.sceneWidth, a.sceneWidth);
  assert.ok(a.firstCellsX[0] < a.firstCellsX.at(-1), `ltr: first column left of the last, ${a.firstCellsX}`);
  assert.ok(b.firstCellsX[0] > b.firstCellsX.at(-1), `rtl: first column right of the last, ${b.firstCellsX}`);
  for (const [i, x] of a.firstCellsX.entries()) assert.ok(Math.abs(b.firstCellsX[i] - (a.sceneWidth - x)) < 0.01, `cell ${i} mirrored`);
  for (const [i, [, x]] of a.legend.entries()) assert.ok(Math.abs(b.legend[i][1] - (a.sceneWidth - x)) < 0.01, `legend ${i} mirrored`);
  assert.deepEqual(b.rowRoles[1].slice(0, 1), ['header'], 'a row starts with its header cell');
  await ltr.close();
  await rtl.close();
});

test('each count number sits in the gutter beside the plot, clear of the marks, with no box under it, as on screen', { skip }, async () => {
  for (const search of ['recipe=flow', 'recipe=flow&dir=rtl', 'values', 'recipe=throughput&dir=rtl']) {
    const tab = await open(search);
    const got = await tab.evaluate(async (font) => {
      const { scene } = await window.output.draw(new Uint8Array(font), false);
      const rtl = scene.direction === 'rtl';
      const items = scene.items[0].items;
      const svg = document.querySelector('.fs-chart-svg');
      const W = Number(svg.getAttribute('width'));
      const gutter = svg.parentElement.clientWidth - W;
      // The plot's edges in the scene, from its base line, which spans the svg.
      const base = items.find((i) => i.kind === 'line' && i.y1 === i.y2 && i.x2 - i.x1 === W);
      const numbers = new Set([...document.querySelectorAll('.fs-chart-value')].map((e) => e.textContent));
      const screen = [...document.querySelectorAll('.fs-chart-value')].map((e) => e.getBoundingClientRect());
      const plot = svg.getBoundingClientRect();
      return {
        gutter,
        onScreen: screen.length > 0 && screen.every((b) => (rtl ? b.left >= plot.right : b.right <= plot.left)),
        boxes: items.filter((i) => i.kind === 'group' && i.role === 'artifact').length,
        numbers: [...items.entries()]
          .filter(([, i]) => i.kind === 'text' && numbers.has(i.text) && i.anchor === 'end')
          .map(([, t]) => {
            const [l, r] = rtl ? [t.x, t.x + t.width] : [t.x - t.width, t.x];
            return { text: t.text, outside: rtl ? l >= base.x2 && r <= base.x2 + gutter : r <= base.x1 && l >= base.x1 - gutter };
          }),
      };
    }, FONT);
    assert.ok(got.gutter > 8 && got.onScreen, `${search}: a ${got.gutter} px gutter holds the screen's numbers`);
    assert.equal(got.boxes, 0, `${search}: no box under a number`);
    assert.ok(got.numbers.length > 0, `${search}: count numbers in the scene: ${got.numbers.length}`);
    for (const n of got.numbers) assert.deepEqual(n, { text: n.text, outside: true }, `${search}: "${n.text}" in the gutter`);
    await tab.close();
  }
});

test('missing glyphs count each dropped label once', { skip }, async () => {
  // A font without "2": every table row's year has it, and labels too wide for their room are dropped.
  const has = new Set(CHARS.filter((c) => c !== '2'));
  const font = [...testFont({ widths: Object.fromEntries([...has].map((c) => [c, 560])) })];
  for (const search of ['values', 'perf&shape=bar']) {
    const tab = await open(search);
    const got = await tab.evaluate(async (font) => {
      const { scene } = await window.output.draw(new Uint8Array(font), false);
      const texts = (items) => items.flatMap((i) => (i.kind === 'text' ? [i.text] : i.items ? texts(i.items) : []));
      return { missing: scene.missing.map((m) => m.char), drawn: texts(scene.items).join('') };
    }, font);
    const want = [...new Set(got.drawn)].filter((c) => !has.has(c));
    assert.ok(want.includes('2'), `${search}: the scene draws a 2`);
    assert.deepEqual(got.missing.toSorted(), want.toSorted(), `${search}: each character no font has, once, and only from text drawn`);
    await tab.close();
  }
});

test('sparkline points sit where the screen sparkline draws them', { skip }, async () => {
  for (const dir of ['', '&dir=rtl']) {
    const tab = await open(`values${dir}`);
    const { spark } = await compare(tab, false);
    assert.ok(spark.screen.length > 10, `${spark.screen.length} points`);
    assert.deepEqual(spark.scene, spark.screen, `points${dir}`);
    assert.deepEqual(spark.sceneDot, spark.dot, `last point's dot${dir}`);
    assert.equal(spark.name, spark.screenName, `name${dir}`);
    if (dir) assert.ok(spark.screen[0][0] > spark.screen.at(-1)[0], 'rtl: time runs right to left');
    await tab.close();
  }
});

const count = new Intl.NumberFormat('en-US');
/**
 * Time cells as the screen table writes their start, a date cell as a day and a date-time serial as a day and time, in
 * the page: WebKit's `Intl` joins them with " at ", Node's with ", ".
 */
const timeTexts = (tab, cells) =>
  tab.evaluate((cells) => {
    const UTC = { timeZone: 'UTC', dateStyle: 'medium' };
    const day = new Intl.DateTimeFormat('en-US', UTC);
    const dayTime = new Intl.DateTimeFormat('en-US', { ...UTC, timeStyle: 'short' });
    return cells.map((v) => (typeof v === 'string' ? v : typeof v === 'number' ? dayTime.format(Math.round(((v - 25_569) * 86_400_000) / 60_000) * 60_000) : day.format(Date.UTC(v.y, v.m - 1, v.d))));
  }, cells);

test('chart sheet values equal the table alternative, with the helper PNG it was given', { skip }, async () => {
  for (const [what, search] of PAGES) {
    const tab = await open(search);
    const out = await tab.evaluate(async (font) => {
      const { png, xlsx, width, height } = await window.output.sheet(new Uint8Array(font));
      const details = document.querySelector('.fs-chart-table');
      const toggled = new Promise((r) => details.addEventListener('toggle', r, { once: true }));
      details.open = true;
      await toggled;
      return {
        png: [...png],
        xlsx: [...xlsx],
        width,
        height,
        name: document.querySelector('.fs-chart-svg').getAttribute('aria-label'),
        rows: [...details.querySelectorAll('tr')].map((tr) => [...tr.cells].map((c) => c.textContent)),
      };
    }, FONT);
    const [sheet] = (await readXlsx(new Uint8Array(out.xlsx))).sheets;
    const rows = sheet.rows.map((r) => ('cells' in r ? r.cells : r).map((c) => (c !== null && typeof c === 'object' && 'value' in c ? c.value : c)));
    assert.deepEqual(rows[0], out.rows[0], `${what}: head`);
    assert.equal(rows.length, out.rows.length, `${what}: a row per table row`);
    assert.ok(rows.length > 1, `${what}: ${rows.length} rows`);
    const texts = await timeTexts(tab, rows.map((r) => r[0]));
    for (const [i, [at, ...values]] of rows.entries()) {
      if (i === 0) continue;
      const [screenAt, ...screenValues] = out.rows[i];
      assert.ok(screenAt.startsWith(texts[i]), `${what} row ${i}: ${JSON.stringify(at)} starts "${screenAt}"`);
      const padded = screenValues.map((_, s) => values[s] ?? null);
      assert.deepEqual(padded.map((v) => (v === null ? DEFAULT_MESSAGES.noValue : count.format(v))), screenValues, `${what} row ${i}: values`);
    }
    const [image, ...more] = sheet.images ?? [];
    assert.equal(more.length, 0, `${what}: one picture`);
    assert.deepEqual([...image.png], out.png, `${what}: the PNG bytes toPng made`);
    assert.deepEqual([...image.png.slice(1, 4)].map((b) => String.fromCharCode(b)).join(''), 'PNG', `${what}: a PNG`);
    assert.deepEqual([image.row, image.col, image.width, image.height, image.alt], [1, rows[0].length + 1, out.width, out.height, out.name], `${what}: right of the table below its frozen head, at the scene's size, named as the chart`);
    assert.deepEqual(tab.errors, [], what);
    await tab.close();
  }
});
