import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar } from '../../src/kinds/bar.ts';
import { CANVAS_LIMITS, overLimits, plotCanvas } from '../../src/plot/canvas.ts';
import type { Dots, Mark, PlotMark } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';

const dots = (n: number, sized = false): Dots => ({ kind: 'dots', xs: new Float32Array(n), ys: new Float32Array(n), size: sized ? new Float32Array(n).fill(4) : 4, shape: 'circle', fill: 'red' });
const rects = (n: number, item = true): Mark[] =>
  Array.from({ length: n }, (_, i) => ({ kind: 'rect', x: i, y: 0, width: 1, height: 1, fill: 'red', ...(item && { item: { series: 0, index: i } }) }));

test('the canvas limits are the design thresholds: 100,000 bulk points, 10,000 sized ones, 10,000 rects of points', () => {
  assert.deepEqual(CANVAS_LIMITS, { points: 100_000, sizedPoints: 10_000, rects: 10_000 });
  const over = (marks: Mark[]): boolean => overLimits(marks, CANVAS_LIMITS);
  assert.equal(over([dots(60_000), dots(40_000)]), false, 'bulk points summed over the series, at the limit');
  assert.equal(over([dots(60_000), dots(40_001)]), true, 'one past it');
  assert.equal(over([dots(10_000, true)]), false);
  assert.equal(over([dots(10_001, true)]), true, 'sized points have the lower limit');
  assert.equal(over(rects(10_000)), false);
  assert.equal(over(rects(10_001)), true);
  assert.equal(over(rects(20_000, false)), false, 'rects that are not a point each, such as sampled columns, do not count');
  assert.equal(over([{ kind: 'clip', x: 0, y: 0, width: 9, height: 9, items: rects(10_001) as PlotMark[] }]), true, 'rects in a clip count');
  const path: Mark = { kind: 'path', d: ['M', 0, 0, 'L', 1, 1], stroke: 'red', item: { series: 0, index: 0 } };
  assert.equal(over(Array.from({ length: 200_000 }, () => path)), false, 'paths never count: lines are sampled to the plot width');
});

test('plotCanvas takes limits of 0 or more and refuses others', () => {
  assert.doesNotThrow(() => plotCanvas({ rects: 0 }));
  assert.throws(() => plotCanvas({ points: -1 }), /canvas limit points must be 0 or more, not -1/);
  assert.throws(() => plotCanvas({ rects: Number.NaN }), RangeError);
});

test('the series layer range holds exactly the marks the series draw, between the grid and the axes', () => {
  const rows = ['a', 'b', 'c'].map((c, i) => ({ c, v: i + 1 }));
  const p = prepare([bar({ value: 'v' }), bar({ value: 'v', id: 'again' })], rows, { x: [{ field: 'c' }] }, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES);
  for (const rtl of [false, true]) {
    const d = drawPlot(p, { width: 400, height: 200, rtl, measure: () => 10 });
    const [from, to] = d.layer;
    assert.equal(to - from, 6, 'three bars of each series');
    assert.ok(d.marks.slice(from, to).every((m) => m.kind === 'rect' && m.item), 'all of them points');
    assert.ok(d.marks.slice(0, from).every((m) => m.kind === 'line'), 'grid lines below');
    assert.ok(d.marks.slice(to).some((m) => m.kind === 'text'), 'axes and their text above');
  }
  assert.deepEqual(drawPlot(prepare([bar({ value: 'v' })], [], {}, new Intl.NumberFormat('en-US'), DEFAULT_PLOT_MESSAGES), { width: 400, height: 200, rtl: false, measure: () => 10 }).layer, [0, 0], 'no layer without points');
});
