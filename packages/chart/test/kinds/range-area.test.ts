import assert from 'node:assert/strict';
import { test } from 'node:test';
import { line } from '../../src/kinds/line.ts';
import { rangeArea } from '../../src/kinds/range-area.ts';
import type { PathData, Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 300, rtl: false, measure: (t: string) => t.length * 6 };
type Row = { k: string; v: number | null; lo: number | null; hi: number | null };
const draw = (series: readonly Series<never>[], rows: readonly unknown[], axes = {}) => drawPlot(prepare(series, rows, axes, number, DEFAULT_PLOT_MESSAGES), size);
const band = (o = {}) => rangeArea<Row>({ low: 'lo', high: 'hi', label: 'Range', ...o }) as never;
const paths = (d: ReturnType<typeof draw>) => d.marks.flatMap((m) => (m.kind === 'path' ? [m] : []));
const ys = (d: PathData) => d.filter((v) => typeof v === 'number').filter((_, i) => i % 2 === 1);

test('the band runs between its two values and starts the axis at them, not at 0', () => {
  const rows: Row[] = [{ k: 'a', v: 110, lo: 100, hi: 120 }, { k: 'b', v: 125, lo: 120, hi: 130 }];
  const d = draw([band(), line({ value: 'v', label: 'Mid' }) as never], rows, { x: [{ field: 'k' }] });
  assert.deepEqual(d.frame.y('y').domain, [100, 130]);
  const [fill, edges, mid] = paths(d);
  const y = (v: number) => d.layout.y()(v);
  assert.deepEqual(ys(fill!.d), [120, 130, 120, 100].map(y));
  assert.equal(edges!.fill, undefined);
  assert.ok(mid!.stroke !== edges!.stroke, 'the line is drawn over the band');
  const [table] = tablesOf(d.shown, 'Plot', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual([table!.rows.head, table!.rows.row(0)], [['Category', 'Range: Low', 'Range: High', 'Mid'], ['a', '100', '120', '110']]);
  assert.equal(d.shown[0]!.points.say(1), 'b, Range: 120 to 130');
});

test('empty, single, negative and reversed ranges', () => {
  const rows: Row[] = [{ k: 'a', v: 0, lo: 5, hi: -5 }, { k: 'b', v: 0, lo: 1, hi: null }, { k: 'c', v: 0, lo: -2, hi: 4 }, { k: 'd', v: 0, lo: 3, hi: 3 }];
  const d = draw([band()], rows, { x: [{ field: 'k' }] });
  const { points, entry } = d.shown[0]!;
  assert.deepEqual([points.length, points.values(0)], [3, [-5, 5]]);
  assert.equal(entry.kind.describe(entry.state), 'Range: 3 ranges, lowest -5, highest 5');
  const alone = paths(d)[1]!.d.slice(0, 6);
  assert.deepEqual(alone, ['M', alone[1], d.layout.y()(5), 'L', alone[1], d.layout.y()(-5)], 'a range on its own is an upright line');
  assert.equal(draw([band()], []).empty, true);
  assert.equal(draw([band()], [rows[1]]).empty, true);
});

test('a log axis starts at the lowest low, and sampling keeps the lowest and highest of both edges', () => {
  const rows: Row[] = [{ k: 'a', v: 1, lo: 1, hi: 100 }, { k: 'b', v: 1, lo: 10, hi: 1000 }];
  assert.deepEqual(draw([band()], rows, { y: [{ scale: 'log' }] }).frame.y('y').domain, [1, 1000]);
  const many = Array.from({ length: 5000 }, (_, i) => ({ k: String(i), v: 0, lo: i === 2501 ? -50 : 0, hi: i === 2503 ? 50 : 10 }));
  const d = draw([band()], many);
  const all = ys(paths(d)[0]!.d);
  assert.deepEqual([Math.min(...all), Math.max(...all)], [d.layout.y()(50), d.layout.y()(-50)]);
  assert.ok(all.length < 5000);
});
