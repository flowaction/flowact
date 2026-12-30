import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldChange } from '@flowact/data';
import type { Instant } from '@flowact/recurrence';
import { historyPoints, sparkBars, sparkCoords, sparkline, sparklineColumn, type SparklineOptions, type SparkPoint } from '../src/sparkline.ts';

const change = (id: number, field: string, at: number, after: unknown, before?: unknown): FieldChange => ({ id, field, at: at as Instant, after, ...(before !== undefined && { before }) });

test('history points are the numeric afters of the field, per record, in list order', () => {
  const points = historyPoints(
    [
      change(1, 'est', 10, 4, 2),
      change(2, 'est', 20, 7),
      change(1, 'status', 30, 'done', 'open'),
      change(1, 'est', 40, null, 4),
      change(1, 'est', 50, 6, null),
      change(2, 'est', 60, '8', 7),
      change(2, 'est', 70, undefined, 7),
      change(1, 'est', 80, Number.NaN, 6),
    ],
    'est',
  );
  assert.deepEqual([...points], [
    [1, [{ at: 10, value: 4 }, { at: 50, value: 6 }]],
    [2, [{ at: 20, value: 7 }]],
  ]);
});

test('coords place time on x and value on y inside a 2 px margin, highest at the top', () => {
  const points: SparkPoint[] = [
    { at: 0, value: 10 },
    { at: 25, value: 30 },
    { at: 100, value: 20 },
  ];
  assert.deepEqual(sparkCoords(points, 104, 24), [
    [2, 22],
    [27, 2],
    [102, 12],
  ]);
  assert.deepEqual(sparkCoords(points, 104, 24, true), [
    [102, 22],
    [77, 2],
    [2, 12],
  ]);
});

test('one time or one value sits in the middle, no points give none', () => {
  assert.deepEqual(sparkCoords([{ at: 5, value: 3 }], 96, 20), [[48, 10]]);
  assert.deepEqual(sparkCoords([{ at: 0, value: 3 }, { at: 10, value: 3 }], 96, 20), [[2, 10], [94, 10]]);
  assert.deepEqual(sparkCoords([], 96, 20), []);
});

test('more than two points a px keep each column lowest and highest, and the last point', () => {
  const points = Array.from({ length: 1000 }, (_, i) => ({ at: i, value: i % 7 }));
  const xy = sparkCoords(points, 20, 20);
  assert.ok(xy.length <= 41, `${xy.length} coords`);
  assert.deepEqual(new Set(xy.slice(0, -1).map(([, y]) => y)), new Set([18, 2]));
  assert.deepEqual(xy.at(-1), [18, 4.67], 'the last point, value 5');
  const end = [0, 6, 3].map((value) => ({ at: 999, value }));
  assert.deepEqual(sparkCoords([...points.slice(0, 997), ...end], 20, 20).slice(-3), [[18, 18], [18, 2], [18, 10]], 'a last value between its column extremes');
});

test('the column value is the last point, sized for the cell padding', () => {
  const col = sparklineColumn<{ readonly p: SparkPoint[] }>({ id: 't', header: 'Trend', points: (r) => r.p, width: 80 });
  assert.equal(col.minWidth, 96);
  assert.equal('width' in col, false, 'the grid fits the column to its header');
  assert.equal(col.value({ p: [{ at: 1, value: 3 }, { at: 2, value: 5 }] }), 5);
  assert.equal(col.value({ p: [] }), null);
});

test('points with a time or value that is not a finite number, or out of time order, throw RangeError', () => {
  for (const bad of [Number.NaN, Infinity, -Infinity]) {
    assert.throws(() => sparkCoords([{ at: 0, value: 1 }, { at: 1, value: bad }], 96, 20), RangeError, `value ${bad}`);
    assert.throws(() => sparkCoords([{ at: bad, value: 1 }], 96, 20), RangeError, `at ${bad}`);
  }
  assert.throws(() => sparkCoords([{ at: 10, value: 1 }, { at: 5, value: 2 }], 96, 20), /in at order/);
  assert.equal(sparkCoords([{ at: 5, value: 1 }, { at: 5, value: 2 }], 96, 20).length, 2, 'equal times are in order');
});

/** A node of the minimal document `draw` gives `sparkline`. */
interface Node {
  readonly tag: string;
  readonly attrs: Record<string, string>;
  readonly children: Node[];
}

/** Draws a sparkline into a minimal document whose host has the CSS `direction` `dir`; returns the svg node. */
function draw(input: readonly SparkPoint[] | readonly number[], options: SparklineOptions = {}, dir = 'ltr'): Node {
  const node = (tag: string): Node & { style: object; setAttribute(k: string, v: string): void; append(...c: Node[]): void } => {
    const n = { tag, attrs: {} as Record<string, string>, children: [] as Node[] };
    return { ...n, style: {}, setAttribute: (k, v) => void (n.attrs[k] = v), append: (...c) => void n.children.push(...c) };
  };
  let svg: Node | undefined;
  const el = { ownerDocument: { createElementNS: (_: string, tag: string) => node(tag), defaultView: { getComputedStyle: () => ({ direction: dir }) } }, replaceChildren: (n: Node) => void (svg = n) };
  if (Array.isArray(input) && typeof input[0] === 'number') sparkline(el as unknown as Element, input as readonly number[], options);
  else sparkline(el as unknown as Element, input as readonly SparkPoint[], options);
  return svg!;
}
const find = (svg: Node, tag: string): Node[] => svg.children.flatMap((c) => (c.tag === tag ? [c] : find(c, tag)));
const coords = (n: Node): number[][] => n.attrs.points!.split(' ').map((p) => p.split(',').map(Number));
const rects = (svg: Node): number[][] => find(svg, 'rect').map(({ attrs: a }) => [a.x, a.y, a.width, a.height].map(Number));

test('a number array draws at index positions', () => {
  const svg = draw([10, 30, 20], { width: 104, height: 24, locale: 'en-US' });
  assert.deepEqual(coords(find(svg, 'polyline')[0]!), [[2, 22], [52, 2], [102, 12]]);
  assert.deepEqual(find(svg, 'circle').map((c) => [c.attrs.cx, c.attrs.cy]), [['102', '12']], 'the dot on the last value');
  assert.equal(svg.attrs['aria-label'], '3 values, first 10, last 20, lowest 10, highest 30');
  assert.deepEqual(coords(find(draw([10, 30, 20], { width: 104, height: 24 }, 'rtl'), 'polyline')[0]!), [[102, 22], [52, 2], [2, 12]], 'rtl');
  assert.equal(draw([]).attrs['aria-label'], 'No value');
  assert.throws(() => draw([1, Number.NaN]), RangeError);
});

test('the bar sparkline draws one bar per value', () => {
  const points = [2, -1, 4].map((value, at) => ({ at, value }));
  // inner 30 px, slot 10 px, bar 8 px; values -1..4, so y(4) = 2, y(0) = 18, y(-1) = 22.
  assert.deepEqual(sparkBars(points, 34, 24), [[3, 10, 8, 8], [13, 18, 8, 4], [23, 2, 8, 16]]);
  assert.deepEqual(sparkBars(points, 34, 24, true), [[23, 10, 8, 8], [13, 18, 8, 4], [3, 2, 8, 16]], 'rtl runs right to left');
  const svg = draw([2, -1, 4], { shape: 'bar', width: 34, height: 24, area: true });
  assert.deepEqual(rects(svg), sparkBars(points, 34, 24));
  assert.deepEqual([find(svg, 'polyline').length, find(svg, 'polygon').length, find(svg, 'circle').length], [0, 0, 0], 'no line, area or dot');
  assert.equal(svg.attrs['aria-label'], '3 values, first 2, last 4, lowest -1, highest 4');
  assert.deepEqual(sparkBars([{ at: 0, value: 1 }, { at: 9, value: 3 }], 24, 20), [[3, 12.67, 8, 5.33], [13, 2, 8, 16]], 'positive bars rise from the bottom, at only orders');
  assert.deepEqual(sparkBars([{ at: 0, value: 0 }], 24, 20), [[4, 10, 16, 0]], 'all zero sits in the middle');
  assert.deepEqual(sparkBars([], 24, 20), []);
  assert.throws(() => sparkBars([{ at: 1, value: 1 }, { at: 0, value: 1 }], 24, 20), /in at order/);
});

test('bars narrower than 2 px draw one 1 px bar per px column over its values and 0', () => {
  const points = Array.from({ length: 1000 }, (_, i) => ({ at: i, value: i < 500 ? 0 : (i % 7) - 2 }));
  const bars = sparkBars(points, 20, 20);
  assert.deepEqual(bars.map(([x]) => x), [10, 11, 12, 13, 14, 15, 16, 17], 'one bar per px column, none where all are 0');
  assert.ok(bars.every(([, y, w, h]) => w === 1 && y === 2 && h === 16), 'each column spans -2..4');
  assert.deepEqual(sparkBars(points, 20, 20, true).map(([x]) => x), bars.map(([x]) => 20 - x - 1), 'rtl is the mirror');
});

test('area fills under the line down to the lowest value', () => {
  const svg = draw([10, 30, 20], { width: 104, height: 24, area: true });
  const line = coords(find(svg, 'polyline')[0]!);
  assert.deepEqual(coords(find(svg, 'polygon')[0]!), [...line, [102, 22], [2, 22]]);
  assert.equal(svg.children[0]!.tag, 'polygon', 'under the line');
  assert.equal(find(draw([10, 30, 20]), 'polygon').length, 0, 'no area by default');
});
