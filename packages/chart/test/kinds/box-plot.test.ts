import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxOf, boxPlot } from '../../src/kinds/box-plot.ts';
import type { Mark, Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 400, rtl: false, measure: (t: string) => t.length * 6 };
const plot = <R>(series: Series<R>, rows: readonly R[], axes = {}, at = size) => drawPlot(prepare([series] as never, rows, axes, number, DEFAULT_PLOT_MESSAGES), at);
const cells = (d: ReturnType<typeof plot>) => tablesOf(d.shown, 'Plot', DEFAULT_PLOT_MESSAGES).map(({ caption, rows }) => [caption, ...Array.from({ length: rows.length }, (_, i) => rows.row(i).join(' '))]);
const finite = (marks: readonly Mark[]) => assert.doesNotMatch(JSON.stringify(marks), /null/, 'every coordinate is a number');

test('boxOf: quartiles as QUARTILE.INC gives them, whiskers within 1.5 heights of the box, and the rest outliers', () => {
  assert.deepEqual(boxOf([49, 6, 7, 15, 36, 39, 40, 41, 42, 43, 47]), { five: [6, 25.5, 40, 42.5, 49], outliers: [] });
  assert.deepEqual(boxOf([7, 15, 36, 39, 40, 41]), { five: [7, 20.25, 37.5, 39.75, 41], outliers: [] });
  assert.equal(boxOf([1, 2, 4, 7, 8, 9, 10, 12]).five[1], 3.5);
  assert.deepEqual(boxOf([1, 2, 3, 4, 5, 100, -50]), { five: [1, 1.5, 3, 4.5, 5], outliers: [-50, 100] });
  assert.deepEqual(boxOf([4]), { five: [4, 4, 4, 4, 4], outliers: [] });
  assert.deepEqual(boxOf([3, 3, 3, 3, 3, 9]), { five: [3, 3, 3, 3, 3], outliers: [9] });
});

test('raw values: every row of a category makes one box, a value or a list a row, without what is no number', () => {
  const rows = [{ k: 'a', v: 1 }, { k: 'b', v: null }, { k: 'a', v: [2, null, 3, 4] }, { k: 'a', v: 5 }, { k: 'a', v: 100 }, { k: 'c', v: [-4] }] as { k: string; v: unknown }[];
  const d = plot(boxPlot<(typeof rows)[number]>({ values: (r) => r.v as number, label: 'Wait' }), rows, { x: [{ field: 'k' }] });
  assert.deepEqual(cells(d), [['Wait', 'a 1 2.25 3.5 4.75 5 1', 'c -4 -4 -4 -4 -4 0'], ['Wait: outliers', 'a 100']]);
  const { points, entry } = d.shown[0]!;
  assert.deepEqual([points.row!(0), points.row!(1)], [undefined, 5], 'a box of several rows has no row of its own');
  assert.equal(points.say(0), 'a, Wait: median 3.5, box 2.25 to 4.75, whiskers 1 to 5, outlier 100');
  assert.equal(entry.kind.describe(entry.state), 'Wait: 2 boxes, medians from -4 to 3.5');
  assert.equal(d.marks.filter((m) => m.kind === 'circle').length, 1);
  finite(d.marks);
});

test('five numbers: a box stands between its quartiles, in order whichever way round they come, and an empty one is left out', () => {
  const rows = [
    { k: 'a', low: 0, q1: 2, median: 3, q3: 6, high: 10, out: [14, Number.NaN] },
    { k: 'b', low: 10, q1: 6, median: 3, q3: 2, high: 0 },
    { k: 'c', low: 1, q1: null, median: 3, q3: 4, high: 5 },
  ];
  const five = { low: 'low', q1: 'q1', median: 'median', q3: 'q3', high: 'high', outliers: 'out', label: 'Wait' } as const;
  for (const axes of [{ x: [{ field: 'k' }] }, { x: [{ scale: 'linear' }], y: [{ scale: 'band', field: 'k' }] }]) {
    const d = plot(boxPlot<(typeof rows)[number]>(five as never), rows, axes);
    assert.deepEqual(cells(d)[0]!.slice(1), ['a 0 2 3 6 10 1', 'b 0 2 3 6 10 0']);
    const boxes = d.marks.flatMap((m) => (m.kind === 'rect' && m.item ? [m] : []));
    const long = (b: (typeof boxes)[number]) => ('y' in axes ? b.width : b.height);
    assert.equal(boxes.length, 2);
    assert.equal(long(boxes[0]!), long(boxes[1]!));
    finite(d.marks);
  }
  assert.throws(() => plot(boxPlot<(typeof rows)[number]>(five as never), [rows[0]!, rows[0]!], { x: [{ field: 'k' }] }), /two rows for category a/);
  assert.equal(plot(boxPlot<(typeof rows)[number]>(five as never), []).empty, true);
});

test('boxes side by side share a band, and boxes under a px wide become px columns', () => {
  const rows = Array.from({ length: 2000 }, (_, i) => ({ v: [i, i + 1, i + 5] }));
  const dense = plot(boxPlot<(typeof rows)[number]>({ values: 'v' }), rows);
  assert.ok(dense.marks.filter((m) => m.kind === 'rect').length <= 400);
  const two = drawPlot(prepare([boxPlot({ values: 'v' }), boxPlot({ values: 'v' })] as never, rows.slice(0, 2), {}, number, DEFAULT_PLOT_MESSAGES), size);
  const [a, b] = two.shown.map((s) => s.points.box(0));
  assert.ok(a!.x + a!.width < b!.x);
});
