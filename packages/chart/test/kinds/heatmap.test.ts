import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heatmap, type HeatmapOptions } from '../../src/kinds/heatmap.ts';
import { colorScale } from '../../src/plot/color.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { keepAt, tablesOf } from '../../src/plot/points.ts';
import { bandScale } from '../../src/plot/scale.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 200, rtl: false, measure: (t: string) => t.length * 6 };
interface Row {
  readonly day: string;
  readonly hour: string;
  readonly load: number | null;
}
// Mon 10 has no value and Tue 10 has no row: both are cells without a value.
const rows: Row[] = [
  { day: 'Mon', hour: '9', load: 0 },
  { day: 'Tue', hour: '9', load: 4 },
  { day: 'Wed', hour: '9', load: 8 },
  { day: 'Mon', hour: '10', load: null },
  { day: 'Wed', hour: '10', load: 2 },
];
const axes = (y: object = {}) => ({ x: [{ field: 'day', label: 'Day' }], y: [{ scale: 'band' as const, field: 'hour', label: 'Hour', ...y }] });
const plot = (o: Partial<HeatmapOptions<Row>> = {}, r: readonly Row[] = rows, y: object = {}) =>
  drawPlot(prepare([heatmap<Row>({ value: 'load', label: 'Load', ...o })], r, axes(y), number, DEFAULT_PLOT_MESSAGES), size);
const rects = (d: ReturnType<typeof plot>) => d.marks.flatMap((m) => (m.kind === 'rect' && m.item ? [m] : []));

test('cells fill the full band steps of both axes, a pixel apart, row by row', () => {
  const d = plot();
  const { area } = d.layout;
  const xs = bandScale({ domain: ['Mon', 'Tue', 'Wed'], range: [area.x, area.x + area.width] });
  const ys = bandScale({ domain: ['9', '10'], range: [area.y + area.height, area.y] });
  const cells = rects(d);
  assert.equal(cells.length, 6, '3 days x 2 hours, empty cells included');
  cells.forEach((c, i) => {
    const [day, hour] = [['Mon', 'Tue', 'Wed'][i % 3]!, ['9', '10'][Math.floor(i / 3)]!];
    assert.deepEqual(c.item, { series: 0, index: i });
    assert.ok(Math.abs(c.x - (xs.map(day)! + xs.bandwidth / 2 - xs.step / 2 + 0.5)) < 1e-9, `${day} ${hour}: x`);
    assert.ok(Math.abs(c.width - (xs.step - 1)) < 1e-9, `${day} ${hour}: width`);
    assert.ok(Math.abs(c.y - (ys.map(hour)! + ys.bandwidth / 2 + ys.step / 2 + 0.5)) < 1e-9, `${day} ${hour}: y`);
    assert.ok(Math.abs(c.height - (-ys.step - 1)) < 1e-9, `${day} ${hour}: height`);
  });
  assert.ok(cells[3]!.y < cells[0]!.y, 'the second hour sits above the first on a y axis that runs up');
});

test('each cell fills the color map value of its number', () => {
  const continuous = { type: 'continuous' as const, min: 0, max: 8, colors: ['#ffffff', '#0000ff'] };
  const c = colorScale(continuous);
  const fills = rects(plot({ colorMap: continuous })).map((r) => r.fill);
  assert.deepEqual(fills, [c(0), c(4), c(8), 'var(--fs-chart-surface,var(--fs-bg,#fff))', 'var(--fs-chart-surface,var(--fs-bg,#fff))', c(2)]);
  const piecewise = { type: 'piecewise' as const, thresholds: [0, 3, 9], colors: ['#eee', 'var(--hot, #f00)'] };
  assert.deepEqual(rects(plot({ colorMap: piecewise })).map((r) => r.fill).filter((f, i) => i !== 3 && i !== 4), ['#eee', 'var(--hot, #f00)', 'var(--hot, #f00)', '#eee']);
  const narrow = { type: 'piecewise' as const, thresholds: [0, 3], colors: ['#eee'] };
  assert.deepEqual(rects(plot({ colorMap: narrow, color: '#123456' })).map((r) => r.fill).filter((f, i) => i !== 3 && i !== 4), ['#eee', '#123456', '#123456', '#eee'], 'a value outside the map without an unknown color takes the series color');
  const heat = rects(plot()).map((r) => r.fill);
  assert.deepEqual(heat.filter((f, i) => i !== 3 && i !== 4), ['var(--fs-chart-heat-1,var(--fs-seq-3,#c8e1fb))', 'var(--fs-chart-heat-3,var(--fs-seq-7,#3f83cb))', 'var(--fs-chart-heat-4,var(--fs-seq-9,#135298))', 'var(--fs-chart-heat-2,var(--fs-seq-5,#85b6e9))'], 'default: four steps from the lowest to the highest value');
});

test('a missing value draws the no-value cell and reads as empty in the table', () => {
  const d = plot();
  const cells = rects(d);
  for (const i of [3, 4]) assert.deepEqual([cells[i]!.fill, cells[i]!.stroke, cells[i]!.strokeWidth], ['var(--fs-chart-surface,var(--fs-bg,#fff))', 'var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))', 1], `cell ${i}`);
  const points = d.shown[0]!.points;
  assert.deepEqual([points.length, points.label(3), points.values(3), points.text(3), points.say(3)], [6, '10, Mon', [null], ['No value'], '10, Mon, Load: No value']);
  assert.equal(points.say(2), '9, Wed, Load: 8');
  const [table, more] = tablesOf(d.shown, 'Load by hour', DEFAULT_PLOT_MESSAGES);
  assert.equal(more, undefined, 'one matrix table');
  assert.equal(table!.caption, 'Load');
  assert.deepEqual(table!.rows.head, ['Hour', 'Mon', 'Tue', 'Wed']);
  assert.deepEqual(
    Array.from({ length: table!.rows.length }, (_, r) => table!.rows.row(r)),
    [
      ['9', '0', '4', '8'],
      ['10', 'No value', 'No value', '2'],
    ],
  );
  assert.equal(d.shown[0]!.entry.kind.describe(d.shown[0]!.entry.state), 'Load: 6 cells, 4 with values, lowest 0, highest 8');
});

test('the legend gives one step per color with its range, and the no-value cell, none of them a toggle', () => {
  const legend = (o: Partial<HeatmapOptions<Row>>, r: readonly Row[] = rows) => {
    const e = prepare([heatmap<Row>({ value: 'load', ...o })], r, axes(), number, DEFAULT_PLOT_MESSAGES).entries[0]!;
    return e.kind.legend(e.state);
  };
  assert.deepEqual(legend({}), [
    { text: '0 to 2', fill: 'var(--fs-chart-heat-1,var(--fs-seq-3,#c8e1fb))', fixed: true },
    { text: '2 to 4', fill: 'var(--fs-chart-heat-2,var(--fs-seq-5,#85b6e9))', fixed: true },
    { text: '4 to 6', fill: 'var(--fs-chart-heat-3,var(--fs-seq-7,#3f83cb))', fixed: true },
    { text: '6 to 8', fill: 'var(--fs-chart-heat-4,var(--fs-seq-9,#135298))', fixed: true },
    { text: 'No value', fixed: true },
  ]);
  assert.deepEqual(legend({ colorMap: { type: 'piecewise', thresholds: [-Infinity, 3, Infinity], colors: ['#eee', '#f00'] } }).map((e) => e.text), ['Below 3', '3 and above', 'No value']);
  const c = colorScale({ type: 'continuous', min: 0, max: 8, colors: ['#ffffff', '#0000ff'] });
  const [ramp] = legend({ colorMap: { type: 'continuous', min: 0, max: 8, colors: ['#ffffff', '#0000ff'] } });
  assert.deepEqual(ramp, { text: '0 to 8', fixed: true, ramp: { colors: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((v) => c(v)), ticks: ['0', '8'] } }, 'a continuous map is one ramp sampled along its blend');
  const full = [
    { day: 'Mon', hour: '9', load: 1 },
    { day: 'Mon', hour: '10', load: 3 },
  ];
  assert.deepEqual(legend({}, full).map((e) => e.text), ['1 to 1.5', '1.5 to 2', '2 to 2.5', '2.5 to 3'], 'no no-value entry when every cell has a value');
});

test('arrow keys move by cell: left and right through x, up and down as drawn, stopping at the edges', () => {
  const d = plot();
  const { entry } = d.shown[0]!;
  const move = (from: number, key: string) => entry.kind.move!(entry.state, from, key);
  assert.deepEqual([move(0, 'ArrowRight'), move(2, 'ArrowRight'), move(1, 'ArrowLeft'), move(0, 'ArrowLeft')], [1, 2, 0, 0]);
  assert.deepEqual([move(1, 'ArrowUp'), move(4, 'ArrowUp'), move(4, 'ArrowDown'), move(1, 'ArrowDown')], [4, 4, 1, 1], 'up goes to the hour drawn above');
  assert.equal(move(0, 'Home'), undefined, 'other keys keep the default moves');
  const reversed = plot({}, rows, { reverse: true });
  const r = reversed.shown[0]!.entry;
  assert.equal(r.kind.move!(r.state, 1, 'ArrowDown'), 4, 'a reversed y axis draws the second hour below');
});

test('labels write each value centered in its cell in black or white, and skip cells they do not fit', () => {
  const texts = (o: Partial<HeatmapOptions<Row>>, w = 400) =>
    drawPlot(prepare([heatmap<Row>({ value: 'load', labels: true, ...o })], rows, axes(), number, DEFAULT_PLOT_MESSAGES), { ...size, width: w }).marks.flatMap((m) => (m.kind === 'text' && m.baseline === 'central' && m.anchor === 'middle' ? [m] : []));
  const t = texts({});
  assert.deepEqual(t.map((m) => [m.text, m.fill]), [['0', '#000'], ['4', '#000'], ['8', '#fff'], ['2', '#000']]);
  const d = plot();
  const c = rects(d)[0]!;
  assert.deepEqual([t[0]!.x, t[0]!.y, t[0]!.anchor], [c.x + c.width / 2, c.y + c.height / 2, 'middle']);
  assert.deepEqual(texts({ format: (v) => `${v} requests per hour` }), [], 'too wide for the cells');
  assert.deepEqual(plot().marks.filter((m) => m.kind === 'text' && m.baseline === 'central' && m.anchor === 'middle'), [], 'off by default');
});

test('a heatmap needs band x and y axes and one row per cell; no categories draws nothing', () => {
  assert.throws(() => drawPlot(prepare([heatmap<Row>({ value: 'load' })], rows, { x: [{ field: 'day' }] }, number, DEFAULT_PLOT_MESSAGES), size), /heatmap heatmap-1 needs band x and y axes/);
  assert.throws(() => plot({}, [...rows, { day: 'Wed', hour: '10', load: 1 }]), /heatmap heatmap-1 has two rows for cell Wed, 10/);
  assert.throws(() => plot({ colorMap: { type: 'continuous', min: 0, max: 1, colors: ['red', 'blue'] } }), RangeError, 'a continuous map takes hex colors only');
  const empty = plot({}, []);
  assert.deepEqual([empty.empty, empty.marks.length], [true, 0]);
  const same = rects(plot({}, [{ day: 'Mon', hour: '9', load: 5 }]));
  assert.deepEqual(same.map((r) => r.fill), ['var(--fs-chart-heat-4,var(--fs-seq-9,#135298))'], 'one value takes the top step');
});

test('a 100 x 100 grid draws 10,000 cell rects, each naming its point for the renderer switch', () => {
  const big = Array.from({ length: 10_000 }, (_, i) => ({ day: `d${i % 100}`, hour: `h${Math.floor(i / 100)}`, load: i % 7 }));
  const cells = rects(plot({}, big));
  assert.equal(cells.length, 10_000);
  assert.deepEqual(cells[9_999]!.item, { series: 0, index: 9_999 });
});

test('the cursor stays on its cell when new rows reorder the categories', () => {
  const before = plot();
  const now = plot({}, [...rows].reverse());
  const label = (d: ReturnType<typeof plot>, i: number) => d.shown[0]!.points.label(i);
  const kept = keepAt({ series: 0, index: 1 }, before.shown, now.shown)!;
  assert.notEqual(kept.index, 1, 'the reversed rows put Wed and 10 first');
  assert.equal(label(now, kept.index), label(before, 1), 'the cursor is on the same day and hour');
});
