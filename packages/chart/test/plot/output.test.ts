// plotScene without a browser: for each kind, the figure's scene items are the plot's draw list at the scene's
// text widths, item for item with the same geometry and resolved paint, in an ltr and an rtl plot; the legend and every
// data table follow, every color is one the PDF writer reads, and a long table breaks across A4 pages on row bounds.
// A `plotLegend` legend's hidden entries and continuous ramp go out as its screen draws them.
// The PDF, SVG, PNG, and print output of each kind is checked in a browser by apps/demo/test/chart-plot-output.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutText, paginate, type Font, type Scene, type SceneItem, type SceneText } from '@flowact/export';
import { bar } from '../../src/kinds/bar.ts';
import { candlestick } from '../../src/kinds/candlestick.ts';
import { errorBars } from '../../src/kinds/error-bars.ts';
import { funnel } from '../../src/kinds/funnel.ts';
import { gauge } from '../../src/kinds/gauge.ts';
import { heatmap } from '../../src/kinds/heatmap.ts';
import { histogram } from '../../src/kinds/histogram.ts';
import { line } from '../../src/kinds/line.ts';
import { pie } from '../../src/kinds/pie.ts';
import { radar } from '../../src/kinds/radar.ts';
import { radialBar, radialLine } from '../../src/kinds/radial.ts';
import { rangeArea } from '../../src/kinds/range-area.ts';
import { sankey } from '../../src/kinds/sankey.ts';
import { scatter } from '../../src/kinds/scatter.ts';
import { boxPlot } from '../../src/kinds/box-plot.ts';
import { bullet } from '../../src/kinds/bullet.ts';
import { sunburst } from '../../src/kinds/sunburst.ts';
import { trendLine } from '../../src/kinds/trend-line.ts';
import { treemap } from '../../src/kinds/treemap.ts';
import { waterfall } from '../../src/kinds/waterfall.ts';
import { colors, seriesColor } from '../../src/parts/color.ts';
import { at2, type Mark, type PlotMark, type Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare, type PlotAxes } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { stateScene } from '../../src/plot/output.ts';
import { tablesOf } from '../../src/plot/points.ts';
import type { PlotState } from '../../src/plot/state.ts';
import { sparklineScene } from '../../src/output.ts';
import { sparkBars, sparkCoords } from '../../src/sparkline.ts';

/** A font of printable ASCII, each 0.56 em wide: what `layoutText` reads of a font. */
const FONT: Font = {
  bytes: new Uint8Array(),
  face: 0,
  name: 'Test',
  outline: 'glyf',
  unitsPerEm: 1000,
  ascent: 800,
  descent: -200,
  glyphCount: 96,
  glyph: (cp) => (cp >= 32 && cp < 127 ? cp - 31 : 0),
  advance: (g) => (g === 0 ? 500 : 560),
};
const fonts = [FONT];
const measure = (s: string, size = 11): number => layoutText(s, fonts, { size, locale: 'en-US' }).lines[0]?.width ?? 0;
const color = colors('default');
const hex = (c: string): string => c.replace(/^#([\da-f])([\da-f])([\da-f])$/i, '#$1$1$2$2$3$3');

type Row = Record<string, string | number | null>;
const weeks: Row[] = ['W1', 'W2', 'W3', 'W4', 'W5'].map((k, i) => ({ k, a: 3 + i * 2, b: 9 - i, c: i % 2 ? null : 4 + i, o: 10 + i, h: 14 + i, l: 8 + i, e: 10 + i + (i % 2 ? 2 : -1) }));
const cells: Row[] = ['Mon', 'Tue', 'Wed'].flatMap((k, i) => ['Design', 'Build'].map((g, j) => ({ k, g, v: 2 + i * 3 + j * 5 })));
const tree: Row[] = [
  { id: 'p', up: null, name: 'Plan', h: null },
  { id: 'b', up: null, name: 'Build', h: null },
  { id: 'p1', up: 'p', name: 'Scope', h: 6 },
  { id: 'p2', up: 'p', name: 'Specs', h: 10 },
  { id: 'b1', up: 'b', name: 'Core', h: 24 },
  { id: 'b2', up: 'b', name: 'UI', h: 14 },
];
const flows: Row[] = [
  { from: 'Atlas', to: 'Web', h: 20 },
  { from: 'Atlas', to: 'Ops', h: 8 },
  { from: 'Beacon', to: 'Web', h: 12 },
  { from: 'Web', to: 'Build', h: 26 },
  { from: 'Ops', to: 'Fix', h: 8 },
];
const many: Row[] = Array.from({ length: 12_000 }, (_, i) => ({ t: (i * 7919) % 1000, v: (i * 104_729) % 997 }));

/** Each kind's series, rows, and axes: a small plot of every draw list mark kind among them. */
const KINDS: Readonly<Record<string, readonly [readonly Series<never>[], readonly Row[], PlotAxes<never>]>> = {
  bar: [[bar({ value: 'a', label: 'A', labels: 'value' }), bar({ value: 'c', label: 'C' })], weeks, {}],
  stack: [[bar({ value: 'a', label: 'A', stack: 's', radius: 3 }), bar({ value: 'b', label: 'B', stack: 's', radius: 3 })], weeks, {}],
  line: [[line({ value: 'a', label: 'A', area: true, labels: 'value' }), line({ value: 'c', label: 'C', curve: 'monotoneX' })], weeks, { y: [{ label: 'Hours' }] } as never],
  pie: [[pie({ category: 'k', value: 'a', label: 'A', labels: 'percent', innerRadius: '40%', padAngle: 2, cornerRadius: 3 })], weeks, {}],
  gauge: [[gauge({ value: 72, label: 'Done' })], [], {}],
  heatmap: [[heatmap({ value: 'v', label: 'Hours', labels: true })], cells, { x: [{ field: 'k' }], y: [{ scale: 'band', field: 'g' }] } as never],
  candlestick: [[candlestick({ start: 'o', max: 'h', min: 'l', end: 'e', label: 'Price' })], weeks, { x: [{ field: 'k' }], y: [{}] } as never],
  funnel: [[funnel({ category: 'k', value: 'a', label: 'Items' })], weeks, {}],
  sunburst: [[sunburst({ node: 'id', parent: 'up', value: 'h', category: 'name', label: 'Hours' })], tree, {}],
  waterfall: [[waterfall({ value: 'a', label: 'A', labels: 'value' })], weeks, {}],
  bullet: [[bullet({ value: 'a', target: 'b', ranges: [{ to: 'c', label: 'Fair' }], label: 'A' })], weeks, {}],
  boxPlot: [[boxPlot({ low: 'l', q1: 'o', median: 'e', q3: 'h', high: (r: Row) => Number(r.h) + 2, outliers: () => [1, 30.5], label: 'Spread' } as never)], weeks, { x: [{ field: 'k' }] } as never],
  rangeArea: [[rangeArea({ low: 'l', high: 'h', label: 'Range' }), line({ value: 'e', label: 'End' })], weeks, {}],
  trendLine: [[line({ value: 'c', label: 'C' }), trendLine({ value: 'c', label: 'Trend' }), trendLine({ value: 'a', label: 'Mean', window: 2 })], weeks, {}],
  histogram: [[histogram({ value: 'a', label: 'A', bins: 4, labels: 'value' }), histogram({ value: 'b', label: 'B' })], weeks, { x: [{ scale: 'linear' }] } as never],
  errorBar: [[bar({ value: 'a', label: 'A', error: errorBars({ margin: 'b' }) }), line({ value: 'e', label: 'End', error: errorBars({ low: 'l', high: 'c' }) })], weeks, {}],
  errorScatter: [[scatter({ xValue: 'a', yValue: 'b', label: 'A', error: errorBars({ low: 'l', high: 'c' }) })], weeks, { x: [{ scale: 'linear' }], y: [{}] } as never],
  treemap: [[treemap({ node: 'id', parent: 'up', value: 'h', category: 'name', label: 'Hours' })], tree, {}],
  sankey: [[sankey({ source: 'from', target: 'to', value: 'h', label: 'Hours' })], flows, {}],
  radar: [[radar({ value: 'a', label: 'A' }), radar({ value: 'b', label: 'B' })], weeks, { rotation: [{ field: 'k', scale: 'point' }], radius: [{ grid: 'polygon' }] } as never],
  radialBar: [[radialBar({ value: 'a', label: 'A', stack: 's' }), radialBar({ value: 'b', label: 'B', stack: 's' })], weeks, { rotation: [{ field: 'k' }] } as never],
  radialLine: [[radialLine({ value: 'a', label: 'A', closed: true, area: true })], weeks, { rotation: [{ field: 'k', scale: 'point' }] } as never],
  scatter: [[scatter({ xValue: 'a', yValue: 'b', label: 'A' }), scatter({ xValue: 'b', yValue: 'a', label: 'B', marker: 'diamond' })], weeks, { x: [{ scale: 'linear' }], y: [{}] } as never],
  dots: [[scatter({ xValue: 't', yValue: 'v', label: 'Dense', size: 3 })], many, { x: [{ scale: 'linear' }], y: [{}] } as never],
};

const number = new Intl.NumberFormat('en-US');
const overlay = (): readonly PlotMark[] => [{ kind: 'line', x1: 10, y1: 10, x2: 60, y2: 10, stroke: 'var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))', dash: [4, 2] }];

/** The state `createPlot` registers, for a plot of `kind` drawn at 480 x 300. */
function stateOf(kind: string, rtl = false, size = { width: 480, height: 300 }): PlotState {
  const [list, rows, axes] = KINDS[kind]!;
  const p = prepare(list, rows, axes, number, DEFAULT_PLOT_MESSAGES);
  const draw = (m: (text: string, size?: number) => number, color?: (value: string) => string) => drawPlot(p, { ...size, rtl, measure: m, color, overlay });
  return {
    ...size,
    rtl,
    name: `${kind} plot`,
    summary: `${kind} summary`,
    locale: 'en-US',
    root: undefined as never,
    legend: p.legend,
    draw,
    tables: () => tablesOf(draw((t) => t.length * 6).shown, `${kind} plot`, DEFAULT_PLOT_MESSAGES),
  };
}

/** Marks as the scene draws them: clips opened, bulk points one mark each. */
const flat = (marks: readonly Mark[]): Mark[] =>
  marks.flatMap((m): Mark[] => {
    if (m.kind === 'clip') return [{ ...m, items: [] }, ...flat(m.items)];
    if (m.kind !== 'dots') return [m];
    return Array.from(m.xs, (x, i): Mark => {
      const s = typeof m.size === 'number' ? m.size : m.size[i]!;
      return m.shape === 'square' ? { kind: 'rect', x: x - s / 2, y: m.ys[i]! - s / 2, width: s, height: s, fill: m.fill } : { kind: 'circle', cx: x, cy: m.ys[i]!, r: s / 2, fill: m.fill };
    });
  });
const sceneFlat = (items: readonly SceneItem[]): SceneItem[] => items.flatMap((i) => (i.kind === 'clip' ? [{ ...i, items: [] }, ...sceneFlat(i.items)] : [i]));
const numbers = (d: string): number[] => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 0.011, `${what}: ${a} is not ${b}`);

/** Asserts that scene item `i` draws mark `m` at the same place, `dx` and `dy` across, with the same resolved paint. */
function assertSame(m: Mark, i: SceneItem, dx: number, dy: number, rtl: boolean, what: string): void {
  const paint = (k: 'fill' | 'stroke') => {
    const want = (m as unknown as Record<string, unknown>)[k];
    const got = (i as unknown as Record<string, unknown>)[k];
    assert.equal(got, want === undefined ? undefined : hex(color(want as string)), `${what}: ${k}`);
  };
  switch (m.kind) {
    case 'rect':
      assert.equal(i.kind, 'rect', what);
      if (i.kind !== 'rect') return;
      [i.x - dx, i.y - dy, i.width, i.height].forEach((v, k) => near(v, [m.x, m.y, m.width, m.height].map(at2)[k]!, `${what} rect ${k}`));
      paint('fill');
      paint('stroke');
      return;
    case 'line':
      assert.equal(i.kind, 'line', what);
      if (i.kind !== 'line') return;
      [i.x1 - dx, i.y1 - dy, i.x2 - dx, i.y2 - dy].forEach((v, k) => near(v, [m.x1, m.y1, m.x2, m.y2].map(at2)[k]!, `${what} line ${k}`));
      assert.deepEqual(i.dash, m.dash, `${what}: dash`);
      paint('stroke');
      return;
    case 'path': {
      assert.equal(i.kind, 'path', what);
      if (i.kind !== 'path') return;
      assert.equal(i.d.replace(/[^MLCZ]/g, ''), m.d.filter((v) => typeof v === 'string').join(''), `${what}: commands`);
      const want = m.d.filter((v) => typeof v === 'number');
      numbers(i.d).forEach((v, k) => near(v - (k % 2 ? dy : dx), at2(want[k]!), `${what} path ${k}`));
      paint('fill');
      paint('stroke');
      return;
    }
    case 'circle': {
      assert.equal(i.kind, 'path', what);
      if (i.kind !== 'path') return;
      assert.equal(i.d.replace(/[^MLCZ]/g, ''), 'MCCCCZ', `${what}: a circle is four curves`);
      const xs = numbers(i.d).filter((_, k) => k % 2 === 0);
      const ys = numbers(i.d).filter((_, k) => k % 2 === 1);
      near((Math.min(...xs) + Math.max(...xs)) / 2 - dx, at2(m.cx), `${what} cx`);
      near((Math.min(...ys) + Math.max(...ys)) / 2 - dy, at2(m.cy), `${what} cy`);
      near((Math.max(...xs) - Math.min(...xs)) / 2, at2(m.r), `${what} r`);
      paint('fill');
      paint('stroke');
      return;
    }
    case 'text': {
      assert.equal(i.kind, 'text', what);
      if (i.kind !== 'text') return;
      assert.equal(i.text, m.text, what);
      near(i.x - dx, at2(m.x), `${what} x`);
      if (m.baseline !== 'central') near(i.y - dy, at2(m.y), `${what} y`);
      const anchor = rtl && m.anchor !== 'middle' ? (m.anchor === 'start' ? 'end' : 'start') : m.anchor;
      assert.equal(i.anchor, anchor, `${what}: anchor`);
      assert.equal(i.size, m.size ?? 11, `${what}: size`);
      assert.equal(i.fill, hex(color(m.fill ?? 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))')), `${what}: fill`);
      return;
    }
    case 'clip':
      assert.equal(i.kind, 'clip', what);
      if (i.kind === 'clip') [i.x - dx, i.y - dy, i.width, i.height].forEach((v, k) => near(v, [m.x, m.y, m.width, m.height].map(at2)[k]!, `${what} clip ${k}`));
      return;
  }
}

const texts = (items: readonly SceneItem[]): SceneText[] => items.flatMap((i) => (i.kind === 'text' ? [i] : i.kind === 'group' || i.kind === 'clip' ? texts(i.items) : []));

for (const kind of Object.keys(KINDS))
  test(`${kind}: the scene draws the draw list at the scene's text widths, item for item, in ltr and rtl`, () => {
    for (const rtl of [false, true]) {
      const state = stateOf(kind, rtl);
      const scene = stateScene(state, { fonts, theme: 'default' });
      const marks = flat(state.draw(measure)!.marks);
      const first = scene.items[0]!;
      const legend = first.kind === 'group' && first.role === 'paragraph' ? first : undefined;
      const figure = scene.items[legend ? 1 : 0]!;
      assert.ok(figure.kind === 'group' && figure.role === 'figure' && figure.name === `${kind} summary`, `${kind}: the figure is named as the image`);
      const items = sceneFlat(figure.kind === 'group' ? figure.items : []);
      const top = scene.bands.rows[0] === state.height ? 0 : scene.bands.rows[0]!;
      const dx = rtl ? scene.width - state.width : 0;
      // A line without stroke draws nothing on screen and is not in the scene.
      const drawn = marks.filter((m) => m.kind !== 'line' || m.stroke !== undefined);
      assert.ok(drawn.length > 3, `${kind}: ${drawn.length} marks`);
      assert.equal(items.length, drawn.length, `${kind}${rtl ? ' rtl' : ''}: an item per mark`);
      drawn.forEach((m, k) => assertSame(m, items[k]!, dx, top, rtl, `${kind}${rtl ? ' rtl' : ''} mark ${k} (${m.kind})`));
      assert.equal(scene.direction, rtl ? 'rtl' : 'ltr');

      assert.deepEqual(texts(legend ? [legend] : []).map((t) => t.text), state.legend.map((e) => e.entry.text), `${kind}: the legend entries`);
      const tables = state.tables();
      const groups = scene.items.slice(legend ? 2 : 1);
      assert.deepEqual(groups.map((g) => g.kind === 'group' && g.role), tables.flatMap(() => ['paragraph', 'table']), `${kind}: each table after the figure, captioned`);
      tables.forEach((t, k) => {
        const g = groups[2 * k + 1]!;
        assert.ok(g.kind === 'group');
        const rows = g.items.map((r) => (r.kind === 'group' ? r.items.filter((c) => c.kind === 'group' && c.role !== 'artifact').map((c) => texts([c]).map((x) => x.text).join('')) : []));
        assert.deepEqual(rows, [t.rows.head, ...Array.from({ length: t.rows.length }, (_, i) => t.rows.row(i))], `${kind}: table ${k} cells`);
        assert.equal(texts([groups[2 * k]!])[0]?.text, t.caption, `${kind}: table ${k} caption`);
      });
    }
  });

/** Every color a scene item paints with. */
const paints = (items: readonly SceneItem[]): string[] =>
  items.flatMap((i): string[] => (i.kind === 'group' || i.kind === 'clip' ? paints(i.items) : [i.kind !== 'image' && 'fill' in i ? i.fill : undefined, 'stroke' in i ? i.stroke : undefined].filter((c): c is string => c !== undefined)));

for (const kind of Object.keys(KINDS))
  test(`${kind}: every color of the scene is #rrggbb, as the PDF writer reads`, () => {
    const scene: Scene = stateScene(stateOf(kind, kind === 'radar'), { fonts, theme: 'default' });
    const used = paints(scene.items);
    assert.ok(used.length > 0 && used.every((c) => /^#[\da-f]{6}$/i.test(c)), `${kind}: ${[...new Set(used)].filter((c) => !/^#[\da-f]{6}$/i.test(c))}`);
  });

test('a long table breaks across A4 pages, its rows whole, and the dense scatter draws a scene item per point', async () => {
  const state = stateOf('dots');
  const scene = stateScene(state, { fonts, theme: 'default' });
  const figure = scene.items.find((i) => i.kind === 'group' && i.role === 'figure');
  assert.ok(figure?.kind === 'group');
  const dots = state.draw(measure)!.marks.find((m) => m.kind === 'dots');
  assert.ok(dots?.kind === 'dots' && dots.xs.length === 12_000, 'the plot draws bulk points');
  assert.equal(figure.items.filter((i) => i.kind === 'path' && i.d.split('C').length === 5).length, 12_000, 'a circle item per point');
  const paged = paginate(scene);
  assert.ok(paged.length > 20, `${paged.length} A4 pages`);
  const rowCount = (items: readonly SceneItem[]): number => items.reduce((n, i) => n + (i.kind === 'group' && i.role === 'row' ? Math.min(1, texts([i]).length) : i.kind === 'group' || i.kind === 'clip' ? rowCount(i.items) : 0), 0);
  assert.equal(paged.reduce((n, p) => n + rowCount(p.items), 0), 12_001, "every row's text on one page: the head and a row per point");
});

test('a table wider than an rtl plot puts the figure at the scene\'s right edge', () => {
  const state = stateOf('candlestick', true, { width: 150, height: 200 });
  const scene = stateScene(state, { fonts, theme: 'default' });
  const dx = scene.width - state.width;
  assert.ok(dx > 0, `the table is ${dx} px wider than the plot`);
  const figure = scene.items.find((i) => i.kind === 'group' && i.role === 'figure');
  const items = sceneFlat(figure?.kind === 'group' ? figure.items : []);
  const marks = flat(state.draw(measure)!.marks).filter((m) => m.kind !== 'line' || m.stroke !== undefined);
  assert.equal(items.length, marks.length);
  marks.forEach((m, k) => assertSame(m, items[k]!, dx, scene.bands.rows[0]!, true, `mark ${k}`));
});

test('a plot drawn at size 0 gives its legend and tables only; a loading plot gives an empty figure', () => {
  const hidden = stateScene(stateOf('bar', false, { width: 0, height: 0 }), { fonts, theme: 'default' });
  assert.deepEqual(hidden.items.map((i) => i.kind === 'group' && [i.role, i.items.length > 0]), [['paragraph', true], ['figure', false], ['paragraph', true], ['table', true]]);
  const loading = stateScene({ ...stateOf('bar'), legend: [], draw: () => undefined, tables: () => [] }, { fonts, theme: 'default' });
  assert.deepEqual(loading.items.map((i) => i.kind === 'group' && [i.role, i.items.length]), [['figure', 0]]);
});

/** The items of a scene's legend paragraph. */
const legendItems = (scene: Scene): readonly SceneItem[] => {
  const first = scene.items[0];
  return first?.kind === 'group' && first.role === 'paragraph' ? first.items : [];
};

test('a hidden series keeps its legend entry in the scene with a hollow ring in its color and no strike', () => {
  const [list, rows, axes] = KINDS.line!;
  const legend = prepare(list, rows, axes, number, DEFAULT_PLOT_MESSAGES, ['line-2']).legend;
  for (const rtl of [false, true]) {
    const at = (legendPlug?: { toggle: boolean }): readonly SceneItem[] => legendItems(stateScene({ ...stateOf('line', rtl), legend, legendPlug } as never as PlotState, { fonts, theme: 'default' }));
    const items = at({ toggle: true });
    assert.deepEqual(
      items.flatMap((i) => (i.kind === 'rect' ? [[i.width, i.height, i.fill, i.stroke]] : [])),
      [[10, 10, hex(color('var(--fs-chart-series-1,var(--fs-chart-1,#257de0))')), undefined], [14, 2, undefined, hex(color('var(--fs-chart-series-2,var(--fs-chart-2,#f47230))'))]],
      `${rtl ? 'rtl' : 'ltr'}: a filled dot for the shown area series and a hollow line one in its own color for the hidden line series`,
    );
    const [, c] = texts(items);
    assert.equal(c?.text, 'C');
    assert.equal(items.filter((i) => i.kind === 'line').length, 0, 'no entry is struck');
    // A legend without toggles draws the hidden series as it draws the others, as the screen does.
    assert.deepEqual(at({ toggle: false }).filter((i) => i.kind === 'line' || (i.kind === 'rect' && i.fill === undefined)), [], 'no strike or hollow swatch without toggles');
    const plain = at();
    assert.deepEqual(plain.flatMap((i): unknown[] => (i.kind === 'rect' ? [[i.width, i.height]] : i.kind === 'line' ? ['line'] : [])), [[10, 10], [10, 10]], 'the plain list draws square swatches only');
  }
});

test('a continuous legend ramp goes out as the screen ramp colors and ticks', () => {
  const series = [heatmap({ value: 'v', label: 'Hours', colorMap: { type: 'continuous', min: 0, max: 30, colors: ['#eff6ff', '#60a5fa', '#1e3a8a'] } })] as readonly Series<never>[];
  const [, rows, axes] = KINDS.heatmap!;
  const legend = prepare(series, rows, axes, number, DEFAULT_PLOT_MESSAGES).legend;
  const ramp = legend[0]!.entry.ramp!;
  assert.equal(ramp.colors.length, 9, 'the color map read at 9 places');
  for (const rtl of [false, true]) {
    const what = rtl ? 'rtl' : 'ltr';
    const items = legendItems(stateScene({ ...stateOf('heatmap', rtl), legend, legendPlug: { toggle: false } } as never as PlotState, { fonts, theme: 'default' }));
    const bar = items.find((i) => i.kind === 'group');
    assert.ok(bar?.kind === 'group' && bar.role === 'figure' && bar.name === '0 to 30', `${what}: the ramp is a figure named as the screen's ramp image`);
    const steps = bar.items.filter((i) => i.kind === 'rect').sort((a, b) => a.x - b.x);
    assert.deepEqual(steps.map((r) => r.fill), (rtl ? [...ramp.colors].reverse() : ramp.colors).map(hex), `${what}: a step per sampled color, low to high in reading order`);
    steps.slice(1).forEach((r, k) => near(r.x, steps[k]!.x + steps[k]!.width, `${what}: step ${k + 1} follows step ${k}`));
    const [x0, x1] = [steps[0]!.x, steps.at(-1)!.x + steps.at(-1)!.width];
    assert.ok(x1 - x0 >= 120, `${what}: the ramp is at least the screen's 120 px: ${x1 - x0}`);
    const ticks = texts(items);
    assert.deepEqual(ticks.map((t) => t.text), ramp.ticks, `${what}: the ticks under the ramp`);
    assert.ok(ticks.every((t) => t.y > steps[0]!.y + steps[0]!.height && t.size === 11), `${what}: ticks below the ramp at 11 px`);
    // A start-anchored text's x is its right edge in rtl.
    const [first, last] = [ticks[0]!, ticks.at(-1)!];
    near(first.x, rtl ? x1 : x0, `${what}: the first tick starts at the ramp's start`);
    near(rtl ? last.x - last.width : last.x + last.width, rtl ? x0 : x1, `${what}: the last tick ends at the ramp's end`);
    // The plain list writes the ramp entry as its text beside an empty swatch, as fillLegend does.
    const plain = legendItems(stateScene({ ...stateOf('heatmap', rtl), legend } as never as PlotState, { fonts, theme: 'default' }));
    assert.deepEqual(plain.map((i) => i.kind), ['rect', 'text'], `${what}: plain list`);
    assert.equal(texts(plain)[0]?.text, '0 to 30');
  }
});

test('theme reads the CSS variables and any CSS color goes out as #rrggbb', () => {
  const scene = stateScene(stateOf('bar'), { fonts, theme: (name) => (name === '--fs-chart-series-1' ? '#0a0' : undefined) });
  assert.ok(paints(scene.items).includes('#00aa00'), 'a #rgb theme value spelled out');
  assert.ok(!paints(scene.items).includes('#257de0'), 'the theme replaces the default');
});

test('a heatmap label is black or white by the theme color of its cell, not the default under it', () => {
  const labels = (seq: string): string[] => {
    const scene = stateScene(stateOf('heatmap'), { fonts, theme: (name) => (name.startsWith('--fs-seq-') ? seq : undefined) });
    const texts = (items: readonly SceneItem[]): SceneText[] => items.flatMap((i) => (i.kind === 'group' || i.kind === 'clip' ? texts(i.items) : i.kind === 'text' ? [i] : []));
    const figure = scene.items.find((i) => i.kind === 'group' && i.role === 'figure');
    return [...new Set(texts(figure?.kind === 'group' ? figure.items : []).filter((t) => /^\d+$/.test(t.text)).map((t) => t.fill))];
  };
  assert.deepEqual(labels('#30123b'), ['#ffffff'], 'white on dark cells');
  assert.deepEqual(labels('#f4f0a0'), ['#000000'], 'black on light cells');
});

test('sparklineScene draws the bar and area forms sparkline draws', () => {
  const points = [3, 8, 2, 6].map((value, at) => ({ at, value }));
  const box = { x: 10, y: 4, width: 60, height: 20 };
  const [bars] = sparklineScene(points, box, { shape: 'bar' });
  assert.ok(bars?.kind === 'group');
  assert.deepEqual(
    bars.items.map((i) => i.kind === 'rect' && [i.x - box.x, i.y - box.y, i.width, i.height].map(at2)),
    sparkBars(points, box.width, box.height),
    'one rect per bar at sparkBars',
  );
  const [area] = sparklineScene(points, box, { area: true, direction: 'rtl' });
  assert.ok(area?.kind === 'group');
  const [fill, path] = area.items;
  assert.ok(fill?.kind === 'path' && fill.opacity === 0.2 && fill.d.endsWith('Z') && !fill.stroke, 'a closed area at 0.2 opacity under the line');
  const xy = sparkCoords(points, box.width, box.height, true);
  assert.ok(path?.kind === 'path');
  assert.deepEqual(numbers(fill.d).slice(0, 2 * xy.length), numbers(path.d), 'the area runs along the line');
  assert.deepEqual(numbers(fill.d).slice(-4), [xy.at(-1)![0] + box.x, box.y + box.height - 2, xy[0]![0] + box.x, box.y + box.height - 2], 'down to the floor and back');
  const [plain] = sparklineScene(points, box);
  assert.ok(plain?.kind === 'group' && plain.items.length === 2, 'the line form is a line and a dot');
});

test('a scene color reads a component variable, then the theme token under it, then the code default', () => {
  const theme = (vars: Record<string, string>) => colors((name) => vars[name]);
  assert.equal(theme({})(seriesColor(0)), '#257de0');
  assert.equal(theme({ '--fs-chart-1': '#112233' })(seriesColor(0)), '#112233');
  assert.equal(theme({ '--fs-chart-1': '#112233', '--fs-chart-series-1': '#445566' })(seriesColor(0)), '#445566');
});
