// Chart RTL: the chart in a dir="rtl" host (chart-rtl.html, and `?dir=rtl` on every chart page). Every shape must
// draw the mirror image of its LTR page: records, stacked areas, bars, lines, the histogram and the calendar heatmap,
// with the today line, the reference areas, the range buttons and the legend. Time runs right to left, so tick order on
// screen is reversed. A left-right mirrored brush drag, slider drag, wheel, and arrow key must report the same brush
// ranges, parts shown and announcements as the LTR gesture. The cumulative flow pages of the React, Vue, Angular, and
// Svelte wrappers must pick up the host's direction the same way, and axe must find no serious or critical violation on
// the RTL pages. Value lines (`kind: 'values'`, grid-chart.html) must draw and take the same gestures mirrored too. A
// dense path (chart-perf.html, 100,000 day buckets, more than two a px) must keep in each px column the mirror points of
// the LTR column, so its line, bands and bars are the mirror image of LTR as well. Builds the demo into a temp dir.
// Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { intlText } from './browser-intl.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const FRAMEWORKS = ['vanilla', 'react', 'vue', 'angular', 'svelte'];
const WIDTH = 1280;

let server, browser, base;
/** Chrome's date-time text as the browser under test writes it (browser-intl.mjs). */
let local;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  local = await intlText(browser);
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(page) {
  const tab = await browser.newPage({ viewport: { width: WIDTH, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.chart && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** `page` with `search` and, for `rtl`, `dir=rtl`. */
const pageOf = (page, search, rtl) => `${page}?${[search, rtl && 'dir=rtl'].filter(Boolean).join('&')}`;

/**
 * What is drawn, each box as [left, width, top, height] from the chart root's left edge: every svg child in document
 * order with its class, text, box and polygon or polyline points (from the root's left edge too: the svg starts after
 * the count numbers' gutter in LTR), the range buttons, the legend entries, and the zoom slider's window. Hidden
 * children (the unfocused cursor) are left out.
 */
const drawn = (tab) =>
  tab.evaluate(() => {
    const root = document.querySelector('.fs-chart').getBoundingClientRect();
    const svg = document.querySelector('.fs-chart svg');
    const left = svg.getBoundingClientRect().left - root.left;
    const box = (e) => {
      const b = e.getBoundingClientRect();
      return [b.left - root.left, b.width, b.top - root.top, b.height];
    };
    return {
      width: root.width,
      svg: [...svg.children]
        .filter((e) => getComputedStyle(e).display !== 'none')
        .map((e) => ({ class: e.getAttribute('class'), text: e.textContent, box: box(e), ...(e.points && { points: [...e.points].map((p) => [left + p.x, p.y]) }) })),
      html: [...document.querySelectorAll('.fs-chart-ranges button, .fs-chart-legend li, .fs-chart-zoom:not([hidden]) .fs-chart-zoom-window')].map((e) => ({ text: e.textContent, box: box(e) })),
    };
  });

const near = (a, b) => Math.abs(a - b) < 0.5;

/** Asserts that `rtl` draws the mirror image of `ltr`: the same elements in the same order, each at width minus its LTR right edge. */
function assertMirrored(ltr, rtl, what) {
  assert.equal(rtl.width, ltr.width, what);
  for (const part of ['svg', 'html']) {
    assert.deepEqual(rtl[part].map((e) => [e.class, e.text]), ltr[part].map((e) => [e.class, e.text]), `${what}: the same ${part} elements in the same order`);
    for (const [i, l] of ltr[part].entries()) {
      const r = rtl[part][i];
      const [x, w, y, h] = l.box;
      assert.ok(near(r.box[0], ltr.width - x - w) && near(r.box[1], w) && near(r.box[2], y) && near(r.box[3], h), `${what}: ${l.class ?? 'html'} "${l.text}" mirrored: LTR ${l.box}, RTL ${r.box}`);
      for (const [j, [px, py]] of (l.points ?? []).entries()) assert.ok(near(r.points[j][0], ltr.width - px) && near(r.points[j][1], py), `${what}: ${l.class} point ${j} mirrored`);
    }
  }
}

/** The minor tick labels as read on screen from left to right. */
const ticksOnScreen = (d) => d.svg.filter((e) => e.class === 'fs-chart-tick').sort((a, b) => a.box[0] - b.box[0]).map((e) => e.text);

const SHAPES = [
  ['records with the today line, areas and range buttons', 'chart.html', 'marks'],
  ['stacked areas with sprint areas, buttons and a legend', 'chart-flow.html', ''],
  ['bars', 'chart-throughput.html', ''],
  ['lines', 'chart-burn.html', ''],
  ['a histogram', 'chart-lead-time.html', ''],
  ['a calendar heatmap', 'chart-heatmap.html', ''],
];

test('every shape draws the mirror image of its LTR page in an rtl host, ticks read right to left, and so does a pressed range button', { skip }, async () => {
  for (const [what, page, search] of SHAPES) {
    const ltr = await open(pageOf(page, search, false));
    const rtl = await open(pageOf(page, search, true));
    const [a, b] = [await drawn(ltr), await drawn(rtl)];
    assert.ok(a.svg.length > 20, `${what}: ${a.svg.length} svg elements compared`);
    assertMirrored(a, b, what);
    const ticks = ticksOnScreen(a);
    if (page !== 'chart-heatmap.html' && page !== 'chart-lead-time.html') assert.ok(ticks.length > 3, `${what}: ${ticks}`);
    assert.deepEqual(ticksOnScreen(b), ticks.reverse(), `${what}: tick order on screen is reversed`);
    const button = (await ltr.locator('.fs-chart-ranges button').count()) > 1 ? 1 : null;
    if (button !== null) {
      for (const tab of [ltr, rtl]) {
        await tab.locator('.fs-chart-ranges button').nth(button).click();
        await frames(tab);
      }
      assertMirrored(await drawn(ltr), await drawn(rtl), `${what}, range button ${button + 1} pressed`);
    }
    assert.deepEqual([...ltr.errors, ...rtl.errors], [], what);
    await ltr.close();
    await rtl.close();
  }
  const [page, query] = [await open('chart-rtl.html'), await open('chart-flow.html?dir=rtl')];
  assert.deepEqual(await drawn(page), await drawn(query), 'chart-rtl.html is chart-flow.html in an rtl host');
  await page.close();
  await query.close();
});

/** Drags over the plot from x `from` to x `to`, plot px. */
async function drag(tab, from, to) {
  const box = await tab.locator('.fs-chart svg').boundingBox();
  const y = box.y + 60;
  await tab.mouse.move(box.x + from, y);
  await tab.mouse.down();
  await tab.mouse.move(box.x + to, y, { steps: 5 });
  await tab.mouse.up();
  await frames(tab);
}

/** Drags the middle of `selector` by `dx` px. */
async function dragBy(tab, selector, dx) {
  const box = await tab.locator(selector).boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await tab.mouse.move(x, y);
  await tab.mouse.down();
  await tab.mouse.move(x + dx, y, { steps: 5 });
  await tab.mouse.up();
  await frames(tab);
}

/** A wheel over the plot at plot x `x`. */
const wheel = async (tab, x, init) => {
  await tab.evaluate(
    ([x, init]) => {
      const svg = document.querySelector('.fs-chart svg');
      const b = svg.getBoundingClientRect();
      svg.dispatchEvent(new WheelEvent('wheel', { ...init, clientX: b.left + x, clientY: b.top + 60, bubbles: true, cancelable: true }));
    },
    [x, init],
  );
  await frames(tab);
};

const press = async (tab, selector, key) => {
  await tab.focus(selector);
  await tab.keyboard.press(key);
  await frames(tab);
};

/** What the reader is told: the brushes reported, the live text, and the slider's value text. */
const told = (tab) =>
  tab.evaluate(() => {
    const iso = (t) => new Date(t).toISOString().slice(0, 16);
    return {
      brushes: window.brushes.map((r) => r && [iso(r.from), iso(r.to)]),
      live: document.querySelector('.fs-chart-live').textContent,
      slider: document.querySelector('.fs-chart-zoom:not([hidden]) .fs-chart-zoom-window')?.getAttribute('aria-valuetext') ?? null,
    };
  });

/** The svg's width: the page's, less the count numbers' gutter when the chart has one. */
const svgWidth = (tab) => tab.evaluate(() => Number(document.querySelector('.fs-chart svg').getAttribute('width')));

/** `ltr` plot x mirrored for `rtl` in an svg `width` px wide, and the arrow key that points the same way on screen. */
const mirror = (rtl, width = WIDTH) => ({ x: (x) => (rtl ? width - x : x), dx: (dx) => (rtl ? -dx : dx), key: (k) => (rtl ? k.replace(/Left|Right/, (s) => (s === 'Left' ? 'Right' : 'Left')) : k) });

/** Brush, zoom, slider, wheel and keyboard gestures on cumulative flow with `?zoom&brush`, mirrored in `rtl`. */
async function flowGestures(rtl) {
  const tab = await open(pageOf('chart-flow.html', 'zoom&brush', rtl));
  const m = mirror(rtl, await svgWidth(tab));
  const steps = {};
  const step = async (name, act) => {
    await act();
    steps[name] = await told(tab);
  };
  await step('drag', () => drag(tab, m.x(560), m.x(880)));
  await step('+', () => press(tab, '.fs-chart svg', '+'));
  await step('slider key', () => press(tab, '.fs-chart-zoom-window', m.key('ArrowRight')));
  await step('slider drag', () => dragBy(tab, '.fs-chart-zoom-window', m.dx(WIDTH / 8)));
  await step('end grip', () => dragBy(tab, '.fs-chart-zoom-grip:last-child', m.dx(-WIDTH / 16)));
  await step('start grip', () => dragBy(tab, '.fs-chart-zoom-grip:first-child', m.dx(-WIDTH / 16)));
  await step('ctrl wheel', () => wheel(tab, m.x(300), { deltaY: -100, ctrlKey: true }));
  await step('wheel pan', () => wheel(tab, m.x(300), { deltaX: m.dx(200) }));
  await step('Escape', () => press(tab, '.fs-chart svg', 'Escape'));
  for (const [name, key] of [['arrow', 'ArrowRight'], ['arrow 2', 'ArrowRight'], ['back', 'ArrowLeft'], ['shift', 'Shift+ArrowRight'], ['shift 2', 'Shift+ArrowRight']]) await step(name, () => press(tab, '.fs-chart svg', m.key(key)));
  const end = await drawn(tab);
  assert.deepEqual(tab.errors, []);
  await tab.close();
  return { steps, end };
}

test('a mirrored brush, zoom, slider, wheel and arrow key report the same ranges and announcements as in LTR', { skip }, async () => {
  const ltr = await flowGestures(false);
  const rtl = await flowGestures(true);
  for (const [name, s] of Object.entries(ltr.steps)) assert.deepEqual(rtl.steps[name], s, name);
  const s = ltr.steps;
  assert.deepEqual(s.drag.brushes, [['2026-10-19T00:00', '2026-11-09T00:00']], 'the drag of chart-zoom.test.mjs: three whole weeks');
  assert.equal(s['+'].live, 'Oct 12, 2026 to Nov 8, 2026');
  const sliders = ['+', 'slider key', 'slider drag', 'end grip', 'start grip', 'ctrl wheel', 'wheel pan'].map((n) => s[n].slider);
  assert.equal(new Set(sliders).size, sliders.length, `each slider and wheel gesture changes the part shown: ${sliders.join(' | ')}`);
  assert.equal(s.Escape.brushes.at(-1), null, 'Escape cleared the drag');
  assert.ok(s['shift 2'].brushes.length >= 4, `Shift+arrow brushes: ${JSON.stringify(s['shift 2'].brushes)}`);
  assertMirrored(ltr.end, rtl.end, 'the brush, the cursor and the slider window after the gestures');
});

test('a mirrored drag over records snaps to the same DST hour cells, and the calendar, histogram and line cursors follow the visible arrows', { skip }, async () => {
  const hour = WIDTH / 24;
  const runs = {};
  for (const rtl of [false, true]) {
    const m = mirror(rtl);
    const run = {};
    const records = await open(pageOf('chart.html', 'brush', rtl));
    await drag(records, m.x(1.33 * hour), m.x(3.17 * hour));
    run.records = [await told(records), await drawn(records)];
    for (const [page, keys] of [
      ['chart-heatmap.html', ['ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowUp']],
      ['chart-lead-time.html', ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft']],
      ['chart-burn.html', ['ArrowRight', 'ArrowRight', 'End', 'ArrowLeft']],
    ]) {
      const tab = await open(pageOf(page, '', rtl));
      run[page] = [];
      for (const k of keys) {
        await press(tab, '.fs-chart svg', m.key(k));
        run[page].push([(await told(tab)).live, await drawn(tab)]);
      }
      assert.deepEqual(tab.errors, [], page);
      await tab.close();
    }
    assert.deepEqual(records.errors, []);
    await records.close();
    runs[rtl] = run;
  }
  const [ltr, rtl] = [runs[false], runs[true]];
  assert.deepEqual(rtl.records[0], ltr.records[0]);
  assert.deepEqual(ltr.records[0].brushes, [['2026-03-08T01:00', '2026-03-08T04:00']], 'the 1, 2 and 3 AM cells, as in chart-zoom.test.mjs');
  assertMirrored(ltr.records[1], rtl.records[1], 'records brush');
  for (const page of ['chart-heatmap.html', 'chart-lead-time.html', 'chart-burn.html']) {
    assert.deepEqual(rtl[page].map(([live]) => live), ltr[page].map(([live]) => live), `${page}: the same points announced`);
    assert.equal(new Set(ltr[page].map(([live]) => live)).size > 2, true, page);
    for (const [i, [, d]] of ltr[page].entries()) assertMirrored(d, rtl[page][i][1], `${page} key ${i + 1}: the cursor`);
  }
});

test('every wrapper page picks up the rtl host and draws, brushes and moves as the vanilla rtl page does', { skip }, async () => {
  const runs = {};
  for (const fw of FRAMEWORKS) {
    const tab = await open(pageOf(fw === 'vanilla' ? 'chart-rtl.html' : `chart-flow-${fw}.html`, `brush${fw === 'vanilla' ? '' : '&dir=rtl'}`, false));
    const run = { start: await drawn(tab) };
    const w = await svgWidth(tab);
    await drag(tab, w - 560, w - 880);
    for (const k of ['ArrowLeft', 'ArrowLeft', 'Shift+ArrowLeft']) await press(tab, '.fs-chart svg', k);
    run.told = await told(tab);
    run.end = await drawn(tab);
    assert.deepEqual(tab.errors, [], fw);
    runs[fw] = run;
    await tab.close();
  }
  for (const fw of FRAMEWORKS.slice(1)) assert.deepEqual(runs[fw], runs.vanilla, fw);
  const ltr = await open('chart-flow.html?brush');
  assertMirrored(await drawn(ltr), runs.vanilla.start, 'chart-rtl.html');
  await ltr.close();
  assert.deepEqual(runs.vanilla.told.brushes, [['2026-10-19T00:00', '2026-11-09T00:00'], ['2026-10-05T00:00', '2026-10-19T00:00']], 'the mirrored drag, then the second and third weeks from ArrowLeft twice and Shift+ArrowLeft');
});

test('axe finds no serious or critical violation on the rtl pages, with a brush, a zoom, the cursor and the table open', { skip }, async () => {
  const pages = ['chart-rtl.html?zoom&brush', ...SHAPES.map(([, page, search]) => pageOf(page, search, true))];
  for (const page of pages) {
    const tab = await open(page);
    await drag(tab, 900, 500);
    await press(tab, '.fs-chart svg', 'ArrowLeft');
    if (page.includes('zoom')) await press(tab, '.fs-chart svg', '+');
    await press(tab, '.fs-chart-table summary', 'Enter');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, [], page);
    assert.deepEqual(tab.errors, [], page);
    await tab.close();
  }
});

/** Value lines on grid-chart.html: A has a value each day from Oct 2 to Oct 8, B on Oct 2, 4 and 8. */
const setValues = (tab) =>
  tab.evaluate(() => {
    const rows = [['02', 1, 5], ['03', 4, null], ['04', 2, 3], ['05', 6, null], ['06', 3, null], ['07', 8, null], ['08', 5, 2]];
    window.chart.setData({
      kind: 'values',
      records: rows.map(([d, a, b]) => ({ d, a, b })),
      time: { read: (r) => ({ wall: Date.parse(`2026-10-${r.d}T00:00:00Z`), dateOnly: true }) },
      series: [
        { label: 'A', value: (r) => r.a },
        { label: 'B', value: (r) => r.b },
      ],
    });
  });

test('value lines draw the mirror image of LTR in an rtl host, and a mirrored brush, zoom, slider and arrow key report the same', { skip }, async () => {
  const runs = {};
  for (const rtl of [false, true]) {
    const tab = await open(pageOf('grid-chart.html', 'zoom&brush&ranges', rtl));
    await setValues(tab);
    await frames(tab);
    const m = mirror(rtl, await svgWidth(tab));
    const run = { start: await drawn(tab), steps: {} };
    const step = async (name, act) => {
      await act();
      run.steps[name] = await told(tab);
    };
    await step('drag', () => drag(tab, m.x(1.3 * (WIDTH / 7)), m.x(3.6 * (WIDTH / 7))));
    await step('+', () => press(tab, '.fs-chart svg', '+'));
    await step('slider key', () => press(tab, '.fs-chart-zoom-window', m.key('ArrowRight')));
    await step('Escape', () => press(tab, '.fs-chart svg', 'Escape'));
    for (const [name, key] of [['arrow', 'ArrowRight'], ['arrow 2', 'ArrowRight'], ['shift', 'Shift+ArrowRight']]) await step(name, () => press(tab, '.fs-chart svg', m.key(key)));
    run.end = await drawn(tab);
    await tab.getByRole('button', { name: 'Oct 2 to 4' }).click();
    await frames(tab);
    run.pressed = await drawn(tab);
    assert.deepEqual(tab.errors, []);
    await tab.close();
    runs[rtl] = run;
  }
  const [ltr, rtl] = [runs[false], runs[true]];
  assert.ok(ltr.start.svg.some((e) => e.class === 'fs-chart-line' && e.points.length === 7), 'line A has its 7 points');
  assertMirrored(ltr.start, rtl.start, 'value lines, legend and range buttons');
  for (const [name, s] of Object.entries(ltr.steps)) assert.deepEqual(rtl.steps[name], s, name);
  assert.deepEqual(ltr.steps.drag.brushes, [['2026-10-03T00:00', '2026-10-06T00:00']], 'the drag of chart-zoom.test.mjs: three whole day cells');
  assert.equal(ltr.steps['+'].live, local('Oct 3, 2026, 6:00 PM to Oct 7, 2026, 6:00 AM'), 'half of the 7 days around Oct 5 12:00');
  assert.notEqual(ltr.steps['slider key'].slider, ltr.steps['+'].slider, 'the slider key pans');
  assert.ok(ltr.steps.shift.brushes.length >= 3, `Shift+arrow brushes: ${JSON.stringify(ltr.steps.shift.brushes)}`);
  // B has no point in the part shown at the end: its empty line has no box to mirror.
  const drawnOnly = (d) => ({ ...d, svg: d.svg.filter((e) => e.box[1] > 0 || e.box[3] > 0) });
  assertMirrored(drawnOnly(ltr.end), drawnOnly(rtl.end), 'the brush, the cursor and the slider window after the gestures');
  assertMirrored(ltr.pressed, rtl.pressed, 'range button Oct 2 to 4 pressed');
});

/** Each series' drawn points: a line's or a band's vertices, or a bar series' rects as [x, y, height]. */
const dense = (tab) =>
  tab.evaluate(() => {
    const svg = document.querySelector('.fs-chart-svg');
    const bars = new Map();
    for (const r of svg.querySelectorAll('rect.fs-chart-band')) bars.set(r.getAttribute('fill'), [...(bars.get(r.getAttribute('fill')) ?? []), ['x', 'y', 'height'].map((a) => Number(r.getAttribute(a)))]);
    return {
      width: Number(svg.getAttribute('width')),
      paths: [...svg.querySelectorAll('polyline.fs-chart-line, polygon.fs-chart-band')].map((e) => e.getAttribute('points').split(' ').map((p) => p.split(',').map(Number))),
      bars: [...bars.values()],
    };
  });

test('a dense path in rtl keeps the mirror points of each LTR px column: lines, bands and bars of 100,000 day buckets', { skip }, async () => {
  for (const shape of ['line', 'area', 'bar']) {
    const [ltrTab, rtlTab] = [await open(pageOf('chart-perf.html', `shape=${shape}`, false)), await open(pageOf('chart-perf.html', `shape=${shape}`, true))];
    const [ltr, rtl] = [await dense(ltrTab), await dense(rtlTab)];
    const w = ltr.width;
    assert.equal(rtl.width, w, shape);
    const series = shape === 'bar' ? ltr.bars : ltr.paths;
    assert.equal(series.length, 2, `${shape}: two series`);
    for (const [s, points] of series.entries()) {
      assert.ok(points.length >= w, `${shape} series ${s}: ${points.length} points, a point or a bar in each px column at least`);
      const got = shape === 'bar' ? rtl.bars[s] : rtl.paths[s];
      // A line vertex mirrors to w - x, a band vertex at column c + 0.5 to w - 1 - c + 0.5, and a 1 px bar at c to w - 1 - c.
      const want = points.map(([x, ...rest]) => [shape === 'bar' ? w - 1 - x : w - x, ...rest]);
      const off = want.filter((p, i) => !got[i] || Math.abs(got[i][0] - p[0]) > 0.011 || got[i].slice(1).some((v, j) => v !== p[j + 1]));
      assert.equal(got.length, want.length, `${shape} series ${s}: the same number of points`);
      assert.equal(off.length, 0, `${shape} series ${s}: ${off.length} of ${want.length} points are not the mirror of LTR`);
    }
    assert.deepEqual([...ltrTab.errors, ...rtlTab.errors], [], shape);
    await ltrTab.close();
    await rtlTab.close();
  }
});
