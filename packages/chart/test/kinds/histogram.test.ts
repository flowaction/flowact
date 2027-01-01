import assert from 'node:assert/strict';
import { test } from 'node:test';
import { binsOf, histogram, type HistogramOptions } from '../../src/kinds/histogram.ts';
import type { Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 300, rtl: false, measure: (t: string) => t.length * 6 };
type Row = { v: number | null; w?: number };
const draw = (series: readonly Series<never>[], rows: readonly unknown[], x = {}) => drawPlot(prepare(series, rows, { x: [{ scale: 'linear', ...x }] } as never, number, DEFAULT_PLOT_MESSAGES), size);
const hist = (o: Partial<HistogramOptions<Row>> = {}) => histogram<Row>({ value: 'v', label: 'Scores', ...o }) as never;
const rows = (...vs: (number | null)[]): Row[] => vs.map((v) => ({ v }));

test('bins have short edges, by count or by width, and hold every value once', () => {
  assert.deepEqual(binsOf([3, 17, 42], 5, undefined).edges, [0, 10, 20, 30, 40, 50]);
  assert.deepEqual(binsOf([0.1, 0.3, 0.7], undefined, 0.1).edges, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]);
  assert.deepEqual(binsOf([-7, 4], undefined, 5).edges, [-10, -5, 0, 5]);
  assert.deepEqual(binsOf([1, 2, 2, 3, 5], 20, undefined).edges, [1, 2, 3, 4, 5, 6], 'whole numbers get bins no narrower than 1');
  assert.deepEqual(binsOf([8, 8], 6, undefined).edges, [8, 9]);
  for (const [values, count, width] of [[[0.1, 0.2, 0.3, 0.6, 0.7, 0.29, 1.1], undefined, 0.1], [[-0.3, -0.1, 0, 0.3], undefined, 0.1], [[1e9, 1e9 + 0.25], 4, undefined], [[1e-9, 3e-9], 5, undefined], [[5, 5.0001], 1, undefined]] as const) {
    const { edges, of } = binsOf(values, count, width);
    for (const v of values) assert.ok(edges[of(v)]! <= v && v < edges[of(v) + 1]!, `${v} in ${edges[of(v)]} to ${edges[of(v) + 1]}`);
  }
  assert.throws(() => binsOf([0, 1e6], undefined, 0.5), /more than 10000/);
  // Random spans: never a value outside, and about as many bins as asked.
  let seed = 7;
  const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let k = 0; k < 300; k++) {
    const scale = 10 ** Math.floor(random() * 12 - 6);
    const values = Array.from({ length: 20 }, () => (random() - 0.5) * scale);
    const count = 2 + Math.floor(random() * 20);
    const { edges, of } = binsOf(values, count, undefined);
    assert.ok(edges.length - 1 <= count + 1, `${edges.length - 1} bins for ${count}`);
    for (const v of values) assert.ok(edges[of(v)]! <= v && v < edges[of(v) + 1]!);
  }
});

test('the bars, the keys, the table and the name say each bin in words', () => {
  const d = draw([hist({ binWidth: 10 })], rows(5, 12, 13, null, 31), { label: 'Score', format: (v: number) => `${v} pt` });
  const { points, entry } = d.shown[0]!;
  assert.deepEqual([points.length, points.row!(0), points.say(1)], [4, undefined, '10 pt to under 20 pt, Scores: 2']);
  assert.equal(points.say(2), '20 pt to under 30 pt, Scores: 0', 'an empty bin is a bin');
  const [table] = tablesOf(d.shown, 'Plot', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual([table!.rows.head, table!.rows.length, table!.rows.row(3), table!.values(3)], [['Score', 'Scores'], 4, ['30 pt to under 40 pt', '1'], ['30 pt to under 40 pt', 1]]);
  assert.equal(entry.kind.describe(entry.state), 'Scores: 4 values in 4 bins from 0 pt to 40 pt, most from 10 pt to 20 pt: 2');
  const x = d.layout.x();
  const box = points.box(1);
  assert.ok(Math.abs(box.x - x(10) - 0.5) < 0.01 && Math.abs(box.x + box.width - x(20) + 0.5) < 0.01, 'a bar runs from edge to edge, 1 px short');
});

test('histograms on one axis share their bins and stand side by side, or stack', () => {
  const two: Row[] = [{ v: 1, w: 8 }, { v: 2, w: 9 }, { v: 3, w: 9 }];
  const d = draw([hist({ binWidth: 5 }), histogram<Row>({ value: 'w', label: 'After' }) as never], two);
  assert.deepEqual(d.shown.map((s) => [0, 1].map((i) => s.points.values(i)[0])), [[3, 0], [0, 3]]);
  assert.ok(d.shown[1]!.points.box(0).x > d.shown[0]!.points.box(0).x);
  const s = draw([hist({ binWidth: 5, stack: 'a' }), histogram<Row>({ value: 'v', label: 'Again', stack: 'a' }) as never], two);
  assert.equal(s.shown[0]!.points.box(0).x, s.shown[1]!.points.box(0).x);
  assert.throws(() => draw([hist({ binWidth: 5 }), hist({ id: 'b', binWidth: 2 })], two), RangeError);
});

test('no values, and options it cannot take', () => {
  for (const list of [[], rows(null)]) assert.equal(draw([hist()], list).empty, true);
  assert.equal(draw([hist()], rows(4)).shown[0]!.points.length, 1);
  for (const o of [{ bins: 0 }, { bins: 2.5 }, { binWidth: 0 }, { binWidth: Number.NaN }, { bins: 3, binWidth: 1 }]) assert.throws(() => draw([hist(o)], rows(1, 2)), RangeError);
  assert.throws(() => draw([hist()], rows(1, 2), { scale: 'band' }), /linear x axis/);
});
