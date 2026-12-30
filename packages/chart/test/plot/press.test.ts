// What a press reports as its row: `points.row(i)`, the dataset row each point was read from, for every kind that has
// one. Each case gives its rows in an order the drawn points do not follow, so an answer that is just the point index
// cannot pass: categories out of order, a row without a category, an unsorted x, children before their parent.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar, rangeBar } from '../../src/kinds/bar.ts';
import { candlestick } from '../../src/kinds/candlestick.ts';
import { funnel } from '../../src/kinds/funnel.ts';
import { gauge } from '../../src/kinds/gauge.ts';
import { heatmap } from '../../src/kinds/heatmap.ts';
import { line } from '../../src/kinds/line.ts';
import { pie } from '../../src/kinds/pie.ts';
import { radar } from '../../src/kinds/radar.ts';
import { radialBar, radialLine } from '../../src/kinds/radial.ts';
import { sankey } from '../../src/kinds/sankey.ts';
import { scatter } from '../../src/kinds/scatter.ts';
import { treemap } from '../../src/kinds/treemap.ts';
import type { Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';

type Row = Record<string, unknown>;
const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 300, rtl: false, measure: (t: string) => t.length * 6 };
/** Each series' points as `[label, row]`, the pair a press reads to report its row. */
const rowsOf = (list: readonly Series<Row>[], rows: readonly Row[], axes: Parameters<typeof prepare>[2]): (readonly [string, number | undefined])[][] =>
  drawPlot(prepare(list, rows, axes, number, DEFAULT_PLOT_MESSAGES), size).shown.map((s) => Array.from({ length: s.points.length }, (_, i) => [s.points.label(i), s.points.row?.(i)] as const));

/** Q3, a row of no category, Q1, and Q2 with no value: three points, from rows 0, 2 and none. */
const BARS: readonly Row[] = [{ q: 'Q3', a: 3 }, { q: 'nope', a: 9 }, { q: 'Q1', a: 1 }, { q: 'Q2', a: null }];
const BAND = { x: [{ field: 'q', categories: ['Q1', 'Q2', 'Q3'] }], y: [{}] };

test('a bar and a range bar report the row their category was read from', () => {
  assert.deepEqual(rowsOf([bar<Row>({ value: 'a' })], BARS, BAND), [[['Q1', 2], ['Q3', 0]]]);
  const spans: readonly Row[] = [{ q: 'Q2', a: 1, b: 2 }, { q: 'Q1', a: 0, b: 5 }];
  assert.deepEqual(rowsOf([rangeBar<Row>({ start: 'a', end: 'b' })], spans, BAND), [[['Q1', 1], ['Q2', 0]]]);
});

test('a line reports the row of each slot it draws, on a band axis and sorted on a number axis', () => {
  assert.deepEqual(rowsOf([line<Row>({ value: 'a' })], BARS, BAND), [[['Q1', 2], ['Q3', 0]]]);
  const points: readonly Row[] = [{ x: 30, a: 3 }, { x: 10, a: 1 }, { x: 20, a: 2 }];
  assert.deepEqual(rowsOf([line<Row>({ value: 'a' })], points, { x: [{ scale: 'linear' as const, field: 'x' }], y: [{}] }), [[['10', 1], ['20', 2], ['30', 0]]]);
});

test('a scatter reports the row of each point after the sort its hit test needs', () => {
  const points: readonly Row[] = [{ x: 30, y: 3 }, { x: 5, y: 9 }, { x: 10, y: 1 }];
  assert.deepEqual(
    rowsOf([scatter<Row>({ xValue: 'x', yValue: 'y' })], points, { x: [{ scale: 'linear' as const }], y: [{ scale: 'linear' as const }] }).map((s) => s.map(([, r]) => r)),
    [[1, 2, 0]],
  );
});

test('a candlestick reports the row of each candle', () => {
  const days: readonly Row[] = [{ q: 'Q2', s: 1, h: 2, l: 0, e: 2 }, { q: 'Q1', s: 1, h: 3, l: 1, e: 2 }];
  assert.deepEqual(rowsOf([candlestick<Row>({ start: 's', max: 'h', min: 'l', end: 'e' })], days, BAND), [[['Q1', 1], ['Q2', 0]]]);
});

test('a heatmap reports the row of a cell a row names, and none for an empty cell', () => {
  const cells: readonly Row[] = [{ c: 'B', r: 'Y', v: 1 }, { c: 'A', r: 'X', v: 2 }];
  const axes = { x: [{ scale: 'band' as const, field: 'c' }], y: [{ scale: 'band' as const, field: 'r' }] };
  assert.deepEqual(rowsOf([heatmap<Row>({ value: 'v' })], cells, axes).map((s) => s.map(([, r]) => r)), [[0, undefined, undefined, 1]]);
});

test('a pie and a funnel skip the rows without a category', () => {
  const slices: readonly Row[] = [{ v: 1 }, { c: 'A', v: 2 }, { c: 'B', v: 3 }];
  assert.deepEqual(rowsOf([pie<Row>({ category: 'c', value: 'v' })], slices, {}), [[['A', 1], ['B', 2]]]);
  assert.deepEqual(rowsOf([funnel<Row>({ category: 'c', value: 'v' })], slices, {}), [[['A', 1], ['B', 2]]]);
});

test('a radar, a radial bar and a radial line report the row of each metric', () => {
  const metrics: readonly Row[] = [{ m: 'B', v: 1 }, { m: 'junk', v: 7 }, { m: 'A', v: 2 }];
  const polar = { rotation: [{ field: 'm', categories: ['A', 'B'] }], radius: [{}] };
  assert.deepEqual(rowsOf([radar<Row>({ value: 'v' })], metrics, polar), [[['A', 2], ['B', 0]]]);
  assert.deepEqual(rowsOf([radialBar<Row>({ value: 'v' })], metrics, polar), [[['A', 2], ['B', 0]]]);
  assert.deepEqual(rowsOf([radialLine<Row>({ value: 'v' })], metrics, polar), [[['A', 2], ['B', 0]]]);
});

test('a treemap reports the row that declares each node, in preorder', () => {
  const nodes: readonly Row[] = [{ id: 'leaf', up: 'root', v: 5 }, { id: 'root', up: null }, { id: 'other', up: null, v: 2 }];
  assert.deepEqual(rowsOf([treemap<Row>({ node: 'id', parent: 'up', value: 'v' })], nodes, {}).map((s) => s.map(([, r]) => r)), [[1, 0, 2]]);
});

test('a sankey reports a link row, and none for a node, which comes from the links at it', () => {
  const links: readonly Row[] = [{ s: 'a', t: 'b', v: 1 }, { s: 'x' }, { s: 'b', t: 'c', v: 2 }];
  assert.deepEqual(rowsOf([sankey<Row>({ source: 's', target: 't', value: 'v' })], links, {}).map((s) => s.map(([, r]) => r)), [[undefined, undefined, undefined, 0, 2]]);
});

test('a gauge reads its value from its options, so its point has no row', () => {
  assert.deepEqual(rowsOf([gauge({ value: 40 }) as unknown as Series<Row>], [], {}), [[['Series 1', undefined]]]);
});
