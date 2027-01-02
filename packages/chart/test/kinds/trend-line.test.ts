import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isoDate, keyField } from '@flowact/time';
import { bar } from '../../src/kinds/bar.ts';
import { trendLine, type TrendLineOptions } from '../../src/kinds/trend-line.ts';
import type { Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';
import { timeAxis } from '../../src/plot/time-axis.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 300, rtl: false, measure: (t: string) => t.length * 6 };
const draw = (series: readonly Series<never>[], rows: readonly unknown[], axes = {}) => drawPlot(prepare(series, rows, axes as never, number, DEFAULT_PLOT_MESSAGES), size);
type Row = { k: string; v: number | null; x?: number; on?: string };
const trend = (o: Partial<TrendLineOptions<Row>> = {}) => trendLine<Row>({ value: 'v', label: 'Trend', ...o }) as never;
const values = (d: ReturnType<typeof draw>, n = 0) => Array.from({ length: d.shown[n]!.points.length }, (_, i) => Math.round(d.shown[n]!.points.values(i)[0]! * 1e6) / 1e6);
const rows = (...vs: (number | null)[]): Row[] => vs.map((v, i) => ({ k: `W${i + 1}`, v }));

test('the trend is the least squares line, with the keys, the table and the legend of a line', () => {
  const d = draw([bar({ value: 'v', label: 'Sold' }) as never, trend()], rows(1, 2, 6, 7), { x: [{ field: 'k' }] });
  assert.deepEqual(values(d, 1), [0.7, 2.9, 5.1, 7.3]);
  const { points } = d.shown[1]!;
  assert.equal(points.say(0), 'W1, Trend: 0.7');
  assert.equal(points.row!(0), undefined, 'a press on it names no row');
  const [table, ...more] = tablesOf(d.shown, 'Plot', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual([more.length, table!.rows.head, table!.rows.row(3)], [0, ['Category', 'Sold', 'Trend'], ['W4', '7', '7.3']]);
  const path = d.marks.find((m) => m.kind === 'path' && m.stroke);
  assert.deepEqual(path && 'dash' in path ? path.dash : undefined, [6, 4]);
  const item = prepare([trend()], rows(1, 2), { x: [{ field: 'k' }] } as never, number, DEFAULT_PLOT_MESSAGES).legend[0]!;
  assert.deepEqual([item.entry.text, item.entry.swatch], ['Trend', 'line']);
});

test('a moving average is the mean of the last places, and gaps stay gaps', () => {
  const axes = { x: [{ field: 'k' }] };
  const d = draw([trend({ window: 3 })], rows(3, 6, 9, null, 12, 0), axes);
  // W4 has no value and so no point; the windows over it take the mean of the two values they hold.
  assert.deepEqual(values(d), [6, 10.5, 6]);
  assert.deepEqual([0, 1, 2].map((i) => d.shown[0]!.points.label(i)), ['W3', 'W5', 'W6']);
  const runs = (o = {}) => draw([trend({ window: 3, ...o })], rows(3, 6, 9, null, 12, 0), axes).marks.filter((m) => m.kind === 'path');
  assert.equal(runs().length, 2, 'the line after the gap and the point alone before it');
  assert.equal(runs({ connectNulls: true }).length, 1);
  assert.deepEqual(values(draw([trend()], rows(1, null, 3), axes)), [1, 3], 'a trend leaves the gap too');
  for (const window of [0, 1, 1.5, Number.NaN]) assert.throws(() => draw([trend({ window })], rows(1, 2), axes), RangeError);
});

test('it follows the x of a number or a time axis, rows in any order', () => {
  const at = [{ k: 'b', v: 30, x: 10 }, { k: 'a', v: 10, x: 0 }, { k: 'c', v: 90, x: 40 }];
  assert.deepEqual(values(draw([trend()], at, { x: [{ scale: 'linear', field: 'x' }] })), [10, 30, 90]);
  const days = [{ k: 'a', v: 1, on: '2026-05-01' }, { k: 'b', v: 2, on: '2026-05-02' }, { k: 'c', v: 7, on: '2026-05-07' }];
  assert.deepEqual(values(draw([trend()], days, { x: [timeAxis({ time: keyField<Row>('on', isoDate), zone: 'UTC' })] })), [1, 2, 7]);
});

test('too few values have no trend, and a log axis leaves out what falls to 0', () => {
  const axes = { x: [{ field: 'k' }] };
  for (const list of [rows(), rows(4), rows(null, null)]) assert.equal(draw([trend()], list, axes).empty, true);
  assert.deepEqual(values(draw([trend()], rows(100, 10, 1), { ...axes, y: [{ scale: 'log' }] })), [86.5, 37]);
});
