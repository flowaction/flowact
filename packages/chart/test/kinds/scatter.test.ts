import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scatter, type ScatterOptions } from '../../src/kinds/scatter.ts';
import { CANVAS_LIMITS, overLimits } from '../../src/plot/canvas.ts';
import type { Mark } from '../../src/plot/draw.ts';
import { hitIndex } from '../../src/plot/hit.ts';
import { drawPlot, prepare, type PlotAxes } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { keepAt, tablesOf } from '../../src/plot/points.ts';
import { marker } from '../../src/plot/shape.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 200, rtl: false, measure: (t: string) => t.length * 6 };
interface Row {
  readonly x: number | null;
  readonly y: number;
  readonly z?: number | null;
  readonly kind?: string;
}
// Both axes 0 to 10, strict: the area is 48 to 392 px across (y axis 48 px, 8 px pad) and 8 to 172 down (x axis 28 px).
const AXES = { x: [{ scale: 'linear', min: 0, max: 10, domainLimit: 'strict' }], y: [{ scale: 'linear', min: 0, max: 10, domainLimit: 'strict' }] } as never as PlotAxes<never>;
const px = (x: number, y: number): [number, number] => [48 + (344 * x) / 10, 172 - (164 * y) / 10];
const plot = (list: readonly ScatterOptions<Row>[], rows: readonly Row[], axes: PlotAxes<never> = AXES, o: Partial<typeof size> = {}) =>
  drawPlot(prepare(list.map((s) => scatter<Row>(s)), rows, axes, number, DEFAULT_PLOT_MESSAGES), { ...size, ...o });
const series = (marks: readonly Mark[]) => marks.filter((m) => m.kind === 'circle' || m.kind === 'path' || m.kind === 'dots').filter((m) => m.kind !== 'path' || m.item);
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;

test('each point sits at its x and y, in x order then y', () => {
  const rows: Row[] = [
    { x: 6, y: 2 },
    { x: 1, y: 9 },
    { x: null, y: 4 },
    { x: 6, y: 1 },
    { x: 3, y: 5 },
  ];
  const d = plot([{ xValue: 'x', yValue: 'y', label: 'Tasks' }], rows);
  const marks = series(d.marks);
  assert.deepEqual(
    marks.map((m) => (m.kind === 'circle' ? [m.cx, m.cy, m.r, m.item!.index] : [])),
    [[...px(1, 9), 4, 0], [...px(3, 5), 4, 1], [...px(6, 1), 4, 2], [...px(6, 2), 4, 3]],
    'a circle of 8 px across per row with an x and a y, x ascending, then y',
  );
  const p = d.shown[0]!.points;
  assert.equal(p.length, 4);
  assert.deepEqual([0, 1, 2, 3].map((i) => p.key!(i)), [0, 1, 2, 3], 'keys rise with the point order');
  assert.deepEqual(keepAt({ series: 0, index: 3 }, d.shown, plot([{ xValue: 'x', yValue: 'y', label: 'Tasks' }], rows).shown), { series: 0, index: 3 }, 'a redraw keeps the cursor on its point');
  assert.deepEqual(p.box(0), { x: px(1, 9)[0] - 4, y: px(1, 9)[1] - 4, width: 8, height: 8 }, 'the box is the marker');
  assert.equal(p.say(2), 'Tasks: X 6, Y 1');
  const [table] = tablesOf(d.shown, 'Plot', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(table!.rows.head, ['X', 'Y']);
  assert.deepEqual(Array.from({ length: 4 }, (_, i) => table!.rows.row(i)), [['1', '9'], ['3', '5'], ['6', '1'], ['6', '2']]);
  assert.equal(d.shown[0]!.entry.kind.describe(d.shown[0]!.entry.state), 'Tasks: 4 points, x from 1 to 6, y from 1 to 9');
});

test('marker shapes draw the shared marker outline', () => {
  for (const shape of ['square', 'diamond', 'triangle', 'cross', 'star'] as const) {
    const [m] = series(plot([{ xValue: 'x', yValue: 'y', marker: shape, size: 10 }], [{ x: 5, y: 5 }]).marks);
    assert.equal(m!.kind, 'path', shape);
    assert.deepEqual(m!.kind === 'path' && m!.d, marker(shape, ...px(5, 5), 10), shape);
  }
});

test('a bubble radius grows with the square root of its value by default', () => {
  const rows: Row[] = [
    { x: 1, y: 1, z: 1 },
    { x: 2, y: 2, z: 4 },
    { x: 3, y: 3, z: 16 },
    { x: 4, y: 4, z: 0 },
    { x: 5, y: 5, z: null },
  ];
  const radii = (o: Partial<ScatterOptions<Row>>) =>
    series(plot([{ xValue: 'x', yValue: 'y', z: 'z', ...o }], rows).marks).map((m) => (m.kind === 'circle' ? Math.round(m.r * 1000) / 1000 : NaN));
  // Diameter 32 * sqrt(z / 16): area in proportion to z, down to the 4 px floor.
  assert.deepEqual(radii({}), [4, 8, 16, 2, 2], 'area: 1, 4, 16 give radii 4, 8, 16; 0 and no z sit at the floor');
  // z runs 0 to 16 here: linear spreads it from 2 to 30 px across.
  assert.deepEqual(radii({ size: { min: 2, max: 30, scale: 'linear' } }), [1.875, 4.5, 15, 1, 1]);
  assert.throws(() => radii({ size: { scale: 'log' } }), /log scale, which needs z above 0, not 0/);
  const log = series(plot([{ xValue: 'x', yValue: 'y', z: 'z', size: { min: 4, max: 32, scale: 'log' } }], rows.slice(0, 3)).marks).map((m) => (m.kind === 'circle' ? m.r * 2 : NaN));
  [4, 18, 32].forEach((d, i) => assert.ok(near(log[i]!, d), `log: z ${[1, 4, 16][i]} is ${d} px across, not ${log[i]}`));
  assert.ok(series(plot([{ xValue: 'x', yValue: 'y', z: 'z' }], rows).marks).every((m) => m.kind === 'circle' && m.opacity === 0.7), 'bubbles show through each other');
  assert.equal(series(plot([{ xValue: 'x', yValue: 'y', z: 'z', size: 6 }], rows).marks).filter((m) => m.kind === 'circle' && m.r === 3).length, 5, 'a number size is every point');
  // One z domain over the scatter series sized on one scale.
  const two = plot([{ xValue: 'x', yValue: 'y', z: 'z' }, { xValue: 'x', yValue: 'y', z: () => 64 }], rows.slice(0, 1));
  assert.deepEqual(series(two.marks).map((m) => m.kind === 'circle' && m.r), [2, 16], 'z 1 against z 64 is an eighth of the diameter');
  const mixed = plot([{ xValue: 'x', yValue: 'y', z: () => -5, size: { scale: 'linear' } }, { xValue: 'x', yValue: 'y', z: 'z' }], rows.slice(0, 3));
  assert.deepEqual(series(mixed.marks).slice(3).map((m) => m.kind === 'circle' && m.r), [4, 8, 16], 'a linear series with negative z neither stops nor shrinks an area series');
  const fixed = plot([{ xValue: 'x', yValue: 'y', z: () => 1000, size: 6 }, { xValue: 'x', yValue: 'y', z: 'z' }], rows.slice(0, 3));
  assert.deepEqual(series(fixed.marks).slice(3).map((m) => m.kind === 'circle' && m.r), [4, 8, 16], 'a series of one size adds no z to the domain');
  const p = plot([{ xValue: 'x', yValue: 'y', z: 'z', label: 'B' }], rows).shown[0]!.points;
  assert.deepEqual([p.head, p.text(4), p.values(4)], [['Y', 'Size'], ['5', 'No value'], [5, null]]);
});

test('the nearest point within the hit radius is focused', () => {
  const rows: Row[] = [
    { x: 2, y: 5 },
    { x: 3, y: 5 },
    { x: 8, y: 5 },
  ];
  const find = (o: Partial<ScatterOptions<Row>>, x: number, y: number) => {
    const d = plot([{ xValue: 'x', yValue: 'y', ...o }], rows);
    return hitIndex(d.shown.map((s) => ({ points: s.points, hit: s.entry.kind.hit })), size.width, false).find(x, y);
  };
  const [x2, y5] = px(2, 5);
  const x3 = px(3, 5)[0];
  assert.deepEqual(find({}, x2 + 5, y5), { series: 0, index: 0 }, 'the closer of two points');
  assert.deepEqual(find({}, x3 - 5, y5 + 3), { series: 0, index: 1 });
  assert.deepEqual(find({}, x2, y5 + 11.9), { series: 0, index: 0 }, 'the default radius: 4 px of marker and 8 more');
  assert.equal(find({}, x2, y5 + 12.1), null, 'just past it');
  assert.deepEqual(find({ hitRadius: 30 }, x2, y5 + 29), { series: 0, index: 0 }, 'hitRadius replaces the default');
  assert.equal(find({ hitRadius: 30 }, x2, y5 + 31), null);
  // A bubble answers within its own radius plus 8.
  assert.deepEqual(find({ z: () => 1, size: { min: 4, max: 40 } }, x2, y5 + 27.9), { series: 0, index: 0 });
  // Mirrored as drawn in rtl.
  const d = plot([{ xValue: 'x', yValue: 'y' }], rows, AXES, { rtl: true });
  assert.deepEqual(hitIndex(d.shown.map((s) => ({ points: s.points, hit: 'nearest' as const })), size.width, true).find(size.width - x2, y5), { series: 0, index: 0 });
});

test('past 10,000 points the series draw one bulk mark per color, and a canvas renderer takes 100,000', () => {
  const rows = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ x: (i % 1000) / 100, y: Math.floor(i / 1000) / 10, z: i % 7, kind: i % 3 ? 'a' : 'b' }));
  const each = plot([{ xValue: 'x', yValue: 'y' }], rows(10_000)).marks.filter((m) => m.item);
  assert.equal(each.length, 10_000, '10,000 points: a circle each');
  const split = plot([{ xValue: 'x', yValue: (r) => (r.kind === 'a' ? r.y : null) }, { xValue: 'x', yValue: (r) => (r.kind === 'b' ? r.y : null) }], rows(10_001)).marks;
  assert.deepEqual(series(split).map((m) => m.kind === 'dots' && m.xs.length), [6667, 3334], 'the 10,000 count is over every scatter series of the plot');
  const bulk = series(plot([{ xValue: 'x', yValue: 'y', marker: 'square' }], rows(10_001)).marks);
  assert.equal(bulk.length, 1, '10,001: one mark');
  const dots = bulk[0]!;
  assert.ok(dots.kind === 'dots' && dots.xs.length === 10_001 && dots.size === 8 && dots.shape === 'square' && !dots.item);
  assert.ok(dots.kind === 'dots' && Math.abs(dots.xs.at(-1)! - px(9.99, 0.9)[0]) < 1e-3 && Math.abs(dots.ys.at(-1)! - px(9.99, 0.9)[1]) < 1e-3, 'bulk px are the scale px, in x order');
  const star = series(plot([{ xValue: 'x', yValue: 'y', marker: 'star' }], rows(10_001)).marks)[0]!;
  assert.ok(star.kind === 'dots' && star.shape === 'circle', 'other shapes draw as circles in bulk');

  const colored = series(plot([{ xValue: 'x', yValue: 'y', colorValue: 'kind', colorMap: { type: 'ordinal', values: ['a', 'b'], colors: ['#ff0000', '#0000ff'] } }], rows(10_001)).marks);
  assert.deepEqual(colored.map((m) => m.kind === 'dots' && [m.fill, m.xs.length]), [['#0000ff', 3334], ['#ff0000', 6667]], 'one mark per color');
  const ramp = series(plot([{ xValue: 'x', yValue: 'y', colorMap: { type: 'continuous', min: 0, max: 1, colors: ['#000000', '#ffffff'] } }], rows(20_000)).marks);
  assert.ok(ramp.length <= 16 && ramp.length > 8, `a continuous map takes at most 16 steps in bulk, not ${ramp.length}`);

  const bubbles = series(plot([{ xValue: 'x', yValue: 'y', z: 'z' }], rows(10_001)).marks)[0]!;
  assert.ok(bubbles.kind === 'dots' && bubbles.size instanceof Float32Array && bubbles.opacity === 0.7, 'bubbles in bulk carry a size each');
  const over = (n: number, o: Partial<ScatterOptions<Row>> = {}) => {
    const d = plot([{ xValue: 'x', yValue: 'y', ...o }], rows(n));
    return overLimits(d.marks.slice(...d.layer), CANVAS_LIMITS);
  };
  assert.equal(over(100_000), false, '100,000 points stay svg');
  assert.equal(over(100_001), true, '100,001 go to the canvas');
  assert.equal(over(10_001, { z: 'z' }), true, '10,001 bubbles go to the canvas');
  assert.equal(over(10_000, { z: 'z' }), false);
});

test('a color map colors each point and makes the legend', () => {
  const rows: Row[] = [
    { x: 1, y: 1, z: 5, kind: 'a' },
    { x: 2, y: 8, z: 50, kind: 'b' },
    { x: 3, y: 4, z: 500, kind: 'c' },
  ];
  const piecewise = { type: 'piecewise', thresholds: [-Infinity, 3, 6, Infinity], colors: ['#111111', '#222222', '#333333'] } as const;
  const d = plot([{ xValue: 'x', yValue: 'y', colorMap: piecewise, label: 'P' }], rows);
  assert.deepEqual(series(d.marks).map((m) => m.kind === 'circle' && m.fill), ['#111111', '#333333', '#222222'], 'by y without z or colorValue');
  assert.deepEqual(d.shown[0]!.entry.kind.legend(d.shown[0]!.entry.state), [
    { text: 'Below 3', fill: '#111111', fixed: true },
    { text: '3 to 6', fill: '#222222', fixed: true },
    { text: '6 and above', fill: '#333333', fixed: true },
  ]);
  const byZ = plot([{ xValue: 'x', yValue: 'y', z: 'z', colorMap: { type: 'piecewise', thresholds: [0, 10, 100], colors: ['#aaaaaa', '#bbbbbb'], unknown: '#cccccc' } }], rows);
  assert.deepEqual(series(byZ.marks).map((m) => m.kind === 'circle' && m.fill), ['#aaaaaa', '#bbbbbb', '#cccccc'], 'by z, the unknown color past the map');
  const ordinal = plot([{ xValue: 'x', yValue: 'y', colorValue: 'kind', colorMap: { type: 'ordinal', values: ['a', 'b'], colors: ['#ff0000', '#00ff00'] } }], rows);
  assert.deepEqual(series(ordinal.marks).map((m) => m.kind === 'circle' && m.fill), ['#ff0000', '#00ff00', 'var(--fs-chart-series-1,var(--fs-chart-1,#257de0))'], 'a value the map does not name keeps the series color');
  const p = ordinal.shown[0]!.points;
  assert.deepEqual([p.head, p.text(2), p.values(2)], [['Y', 'Color value'], ['4', 'c'], [4, null]]);
  assert.deepEqual(ordinal.shown[0]!.entry.kind.legend(ordinal.shown[0]!.entry.state), [{ text: 'a', fill: '#ff0000', fixed: true }, { text: 'b', fill: '#00ff00', fixed: true }]);
  const plain = plot([{ xValue: 'x', yValue: 'y', label: 'S' }], rows);
  assert.deepEqual(plain.shown[0]!.entry.kind.legend(plain.shown[0]!.entry.state), [{ text: 'S', fill: 'var(--fs-chart-series-1,var(--fs-chart-1,#257de0))' }]);
});

test('rtl mirrors every point, and points past a set domain draw where they fall', () => {
  const rows: Row[] = [
    { x: 1, y: 1 },
    { x: 4, y: 7 },
    { x: 12, y: 3 },
  ];
  const l = series(plot([{ xValue: 'x', yValue: 'y' }], rows).marks);
  const r = series(plot([{ xValue: 'x', yValue: 'y' }], rows, AXES, { rtl: true }).marks);
  assert.equal(l.length, 3, 'x 12, past the x axis max 10, still draws, as a line point does');
  r.forEach((m, i) => {
    const o = l[i]!;
    assert.ok(m.kind === 'circle' && o.kind === 'circle' && near(m.cx, size.width - o.cx) && m.cy === o.cy, `point ${i}`);
  });
});

test('scatter refuses axes and values it cannot draw', () => {
  const rows: Row[] = [{ x: 1, y: 1, z: -2 }];
  assert.throws(() => plot([{ xValue: 'x', yValue: 'y' }], rows, {} as never), /scatter scatter-1 needs number x and y axes/);
  assert.throws(() => plot([{ xValue: 'x', yValue: 'y', z: 'z' }], rows), /needs z of 0 or more, not -2/);
  assert.doesNotThrow(() => plot([{ xValue: 'x', yValue: 'y', z: 'z', size: { scale: 'linear' } }], rows));
  assert.throws(() => plot([{ xValue: 'x', yValue: 'y', size: 0 }], rows), /size must be a number above 0/);
  assert.throws(() => plot([{ xValue: 'x', yValue: 'y', z: 'z', size: { min: 10, max: 5, scale: 'linear' } }], rows), /0 <= min <= max/);
  assert.throws(() => plot([{ xValue: 'x', yValue: 'y', z: 'z', size: { scale: 'cubic' as never } }], rows), /unknown size scale cubic/);
  assert.throws(() => plot([{ xValue: 'x', yValue: 'y', z: 'z', size: { min: 10, max: 2 } }], [{ x: 1, y: 1, z: null }]), /0 <= min <= max/, 'checked with no z to map');
  assert.throws(() => plot([{ xValue: 'x', yValue: 'y', hitRadius: -1 }], rows), /hitRadius must be 0 or more/);
  const empty = plot([{ xValue: 'x', yValue: 'y', label: 'E' }], [{ x: null, y: 1 }]);
  assert.equal(empty.empty, true);
  assert.equal(empty.shown[0]!.entry.kind.describe(empty.shown[0]!.entry.state), 'E: no points');
});
