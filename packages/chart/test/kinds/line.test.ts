import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isoDate, keyField } from '@flowact/time';
import { curvePath, reversed, type LineCurve } from '../../src/kinds/line-curve.ts';
import { line, type LineOptions } from '../../src/kinds/line.ts';
import type { Mark, PathData } from '../../src/plot/draw.ts';
import { drawPlot, prepare, type PlotAxes } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';
import { marker } from '../../src/plot/shape.ts';
import { timeAxis } from '../../src/plot/time-axis.ts';

const number = new Intl.NumberFormat('en-US');
const size = { width: 400, height: 200, rtl: false, measure: (t: string) => t.length * 6 };
interface Row {
  readonly m: string;
  readonly a: number | null;
  readonly b: number;
  readonly c?: number;
}
const rows: Row[] = [
  { m: 'Jan', a: 4, b: 2, c: 1 },
  { m: 'Feb', a: 6, b: 3, c: 1 },
  { m: 'Mar', a: null, b: 5, c: 2 },
  { m: 'Apr', a: 3, b: 4, c: 0 },
  { m: 'May', a: 8, b: 6, c: 3 },
];
const plot = (list: readonly LineOptions<Row>[], r: readonly Row[] = rows, axes: PlotAxes<never> = { x: [{ field: 'm' }] } as never) =>
  drawPlot(prepare(list.map((o) => line<Row>(o)), r, axes, number, DEFAULT_PLOT_MESSAGES), size);

type Command = { c: 'M' | 'L' | 'C'; n: number[] };
const commands = (d: PathData): Command[] => {
  const out: Command[] = [];
  for (const v of d) if (typeof v === 'string') out.push({ c: v as Command['c'], n: [] });
  else out.at(-1)!.n.push(v);
  return out.filter((c) => (c.c as string) !== 'Z');
};
/** The end point of each command. */
const ends = (d: PathData): [number, number][] => commands(d).map(({ n }) => [n.at(-2)!, n.at(-1)!]);
const paths = (marks: readonly Mark[]) => marks.flatMap((m) => (m.kind === 'path' ? [m] : []));
const strokes = (marks: readonly Mark[]) => paths(marks).filter((p) => p.stroke !== undefined && p.item === undefined);
const fills = (marks: readonly Mark[]) => paths(marks).filter((p) => p.fill !== undefined && p.stroke === undefined);
const near = (a: number, b: number, eps = 1e-9): boolean => Math.abs(a - b) <= eps;

/** Point `t` of the cubic from p0 with controls p1, p2 to p3, one coordinate. */
const cubic = (p0: number, p1: number, p2: number, p3: number, t: number): number => (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3;

test('a monotone curve never overshoots between two points', () => {
  const xs = [0, 10, 12, 40, 41, 60, 90, 100];
  const ys = [50, 10, 10, 80, 20, 20, 75, 0];
  const d = curvePath('monotoneX', xs, ys);
  assert.deepEqual(ends(d), xs.map((x, i) => [x, ys[i]]), 'through every point');
  const segments = commands(d).slice(1);
  segments.forEach(({ c, n }, i) => {
    assert.equal(c, 'C');
    for (let t = 0; t <= 1; t += 0.01) {
      const y = cubic(ys[i]!, n[1]!, n[3]!, ys[i + 1]!, t);
      const x = cubic(xs[i]!, n[0]!, n[2]!, xs[i + 1]!, t);
      assert.ok(y >= Math.min(ys[i]!, ys[i + 1]!) - 1e-9 && y <= Math.max(ys[i]!, ys[i + 1]!) + 1e-9, `segment ${i} at t ${t.toFixed(2)}: y ${y}`);
      assert.ok(x >= xs[i]! - 1e-9 && x <= xs[i + 1]! + 1e-9, `segment ${i} stays between its xs`);
    }
  });
  // A flat stretch stays flat, and a peak has a flat tangent.
  assert.deepEqual(segments[1]!.n.slice(0, 4).filter((_, k) => k % 2 === 1), [10, 10], 'flat between two equal values');
  assert.equal(segments[2]!.n[3], 80, 'the curve arrives level at the peak');
  assert.equal(segments[3]!.n[1], 80, 'and leaves it level');
  // Running right to left, as a reversed axis draws, gives the same curve mirrored.
  const back = curvePath('monotoneX', xs.map((x) => 100 - x), ys);
  assert.deepEqual(commands(back).map(({ n }) => n.map((v, k) => (k % 2 === 0 ? 100 - v : v))).map((n) => n.map((v) => Math.round(v * 1e9) / 1e9)), commands(d).map(({ n }) => n.map((v) => Math.round(v * 1e9) / 1e9)));
  assert.deepEqual(curvePath('monotoneX', [0, 10], [5, 7]), ['M', 0, 5, 'L', 10, 7], 'two points are a straight line');
});

test('step curves rise in the middle, before, or after, from the first point to the last', () => {
  const xs = [0, 10, 30];
  const ys = [5, 8, 2];
  const cases: [LineCurve, PathData][] = [
    ['step', ['M', 0, 5, 'L', 5, 5, 'L', 5, 8, 'L', 10, 8, 'L', 20, 8, 'L', 20, 2, 'L', 30, 2]],
    ['stepBefore', ['M', 0, 5, 'L', 0, 8, 'L', 10, 8, 'L', 10, 2, 'L', 30, 2]],
    ['stepAfter', ['M', 0, 5, 'L', 10, 5, 'L', 10, 8, 'L', 30, 8, 'L', 30, 2]],
    ['linear', ['M', 0, 5, 'L', 10, 8, 'L', 30, 2]],
  ];
  for (const [curve, want] of cases) assert.deepEqual(curvePath(curve, xs, ys), want, curve);
});

test('a natural spline passes through every point with matching tangents and straight ends', () => {
  const xs = [0, 20, 30, 70, 100];
  const ys = [10, 40, 25, 60, 30];
  const d = curvePath('natural', xs, ys);
  assert.deepEqual(ends(d), xs.map((x, i) => [x, ys[i]]), 'through every point');
  const s = commands(d).slice(1).map(({ n }) => n);
  const pts = xs.map((x, i) => [x, ys[i]!]);
  for (let i = 1; i < s.length; i++) {
    for (const k of [0, 1]) {
      // First derivative: the control before a point and the one after it are mirror images through it.
      assert.ok(near(pts[i]![k]! - s[i - 1]![2 + k]!, s[i]![k]! - pts[i]![k]!), `C1 at point ${i}`);
      // Second derivative: p0 - 2 c1 + c2 of the segment after equals c1 - 2 c2 + p3 of the one before.
      assert.ok(near(s[i - 1]![k]! - 2 * s[i - 1]![2 + k]! + pts[i]![k]!, pts[i]![k]! - 2 * s[i]![k]! + s[i]![2 + k]!), `C2 at point ${i}`);
    }
  }
  for (const k of [0, 1]) {
    assert.ok(near(pts[0]![k]! - 2 * s[0]![k]! + s[0]![2 + k]!, 0), 'no bend at the start');
    const l = s.length - 1;
    assert.ok(near(s[l]![k]! - 2 * s[l]![2 + k]! + pts.at(-1)![k]!, 0), 'no bend at the end');
  }
});

test('a reversed run draws the same segments from its end back to its start', () => {
  assert.deepEqual(reversed(['M', 0, 0, 'L', 10, 5, 'C', 12, 6, 18, 9, 20, 10]), ['L', 20, 10, 'C', 18, 9, 12, 6, 10, 5, 'L', 0, 0]);
  assert.deepEqual(reversed(['M', 3, 4]), ['L', 3, 4]);
});

test('a null value breaks the line unless connectNulls is set', () => {
  const broken = strokes(plot([{ value: 'a' }]).marks);
  assert.equal(broken.length, 1, 'one path a series');
  const runs = commands(broken[0]!.d).filter((c) => c.c === 'M');
  assert.equal(runs.length, 2, 'Jan to Feb, then Apr to May');
  const d = plot([{ value: 'a' }]);
  const x = d.layout.x();
  assert.deepEqual(ends(broken[0]!.d).map(([px]) => px), ['Jan', 'Feb', 'Apr', 'May'].map((m) => x(m)), 'points at band middles');
  const joined = strokes(plot([{ value: 'a', connectNulls: true }]).marks);
  assert.equal(commands(joined[0]!.d).filter((c) => c.c === 'M').length, 1, 'one run across the empty month');
  // An area breaks the same way: one closed piece per run.
  const area = fills(plot([{ value: 'a', area: true }]).marks);
  assert.equal(area[0]!.d.filter((v) => v === 'Z').length, 2);
});

test('an expand-stacked area reaches 1 at every category', () => {
  const list: LineOptions<Row>[] = ['a', 'b', 'c'].map((k) => ({ value: k as 'a', area: true, stack: 'all', stackOffset: 'expand' as const }));
  const d = plot(list.map((o, i) => (i === 0 ? o : { ...o, stackOffset: undefined as never })));
  const y = d.layout.y();
  const areas = fills(d.marks);
  assert.equal(areas.length, 3);
  // The top series' line is the top of the stack: at y(1) on every category, Mar included where `a` is empty.
  const top = strokes(d.marks)[2]!;
  assert.deepEqual(ends(top.d).map(([, py]) => Math.round(py * 1e6) / 1e6), rows.map(() => Math.round(y(1) * 1e6) / 1e6));
  const extent = (i: number) => d.shown[i]!.entry.kind.extent(d.shown[i]!.entry.state, 'y')!;
  assert.ok(extent(0).min === 0 && near(extent(2).max, 1, 1e-12), 'the stack spans 0 to 1');
  // Each band's height is the series' share of the category: b in Jan is 2 of 7.
  const [, bArea] = areas;
  const bandAt = (path: PathData, px: number): number[] => ends(path).filter(([ex]) => near(ex, px, 1e-6)).map(([, ey]) => ey);
  const [hi, lo] = bandAt(bArea!.d, d.layout.x()('Jan'));
  assert.ok(near((lo! - hi!) / (y(0) - y(1)), 2 / 7, 1e-9), 'b covers 2/7 of January');
  // The table keeps the series' own values.
  assert.deepEqual(d.shown[1]!.points.values(0), [2]);
});

test('a stacked area stands on the series below it and its line is the band top', () => {
  const d = plot([{ value: 'b', area: true, stack: 's' }, { value: 'c', area: true, stack: 's' }]);
  const y = d.layout.y();
  const [lower, upper] = fills(d.marks);
  const x = d.layout.x();
  const top = (path: PathData) => ends(path).slice(0, rows.length);
  assert.deepEqual(top(lower!.d), rows.map((r) => [x(r.m), y(r.b)]));
  assert.deepEqual(top(upper!.d), rows.map((r) => [x(r.m), y(r.b + r.c!)]));
  // The upper area's base runs back along the lower series' tops.
  assert.deepEqual(ends(upper!.d).slice(rows.length), [...rows].reverse().map((r) => [x(r.m), y(r.b)]));
  // Lines go above every area: both areas first, then both lines.
  assert.deepEqual(paths(d.marks).filter((p) => p.item === undefined).map((p) => (p.stroke ? 'line' : 'area')), ['area', 'area', 'line', 'line']);
});

test('an area ends at a value, the axis low end, or its high end', () => {
  for (const baseline of [2, 'min', 'max', undefined] as const) {
    const d = plot([{ value: 'b', area: true, ...(baseline !== undefined && { baseline }) }]);
    const { area: box } = d.layout;
    const want = baseline === 'min' ? box.y + box.height : baseline === 'max' ? box.y : d.layout.y()(baseline ?? 0);
    const base = ends(fills(d.marks)[0]!.d).slice(rows.length);
    assert.deepEqual(base.map(([, by]) => by), [want, want], `${String(baseline)}: at ${want}`);
  }
  const extent = (baseline?: number | 'min') => {
    const d = plot([{ value: 'b', area: true, ...(baseline !== undefined && { baseline }) }]);
    return d.shown[0]!.entry.kind.extent(d.shown[0]!.entry.state, 'y');
  };
  assert.deepEqual(extent(), { min: 0, max: 6 }, 'the default base 0 is in the domain');
  assert.deepEqual(extent(10), { min: 2, max: 10 }, 'a value base is in the domain');
  assert.deepEqual(extent('min'), { min: 2, max: 6 }, 'min follows the domain');
});

test('an area is faint on its own and solid in a stack', () => {
  const [alone] = fills(plot([{ value: 'b', area: true }]).marks);
  assert.ok(alone!.opacity! > 0 && alone!.opacity! < 0.5, `opacity ${alone!.opacity}`);
  const [stacked] = fills(plot([{ value: 'b', area: true, stack: 's' }]).marks);
  assert.equal(stacked!.opacity, undefined);
});

test('100,000 points draw at most 2 x width points per series', () => {
  const many = Array.from({ length: 100_000 }, (_, i) => ({ t: i, v: Math.sin(i / 50) * 100 + (i % 7), w: i % 1000 }));
  const d = drawPlot(prepare([line({ value: 'v' }), line({ value: 'w', area: true })], many, { x: [{ scale: 'linear', field: 't' }] }, number, DEFAULT_PLOT_MESSAGES), size);
  const width = d.layout.area.width;
  for (const s of strokes(d.marks)) assert.ok(ends(s.d).length <= 2 * width, `${ends(s.d).length} points over ${width} px`);
  const [area] = fills(d.marks);
  assert.ok(ends(area!.d).length <= 2 * width + 2, 'the area top is sampled too');
  assert.equal(paths(d.marks).filter((p) => p.item).length, 0, 'no marks on dense points');
  // Sampling keeps each column's lowest and highest: the drawn extremes are the data's.
  const y = d.layout.y();
  const drawn = ends(strokes(d.marks)[0]!.d).map(([, py]) => py);
  const values = many.map((r) => y(r.v));
  assert.equal(Math.min(...drawn), values.reduce((a, b) => Math.min(a, b)));
  assert.equal(Math.max(...drawn), values.reduce((a, b) => Math.max(a, b)));
  assert.equal(d.shown[0]!.points.length, 100_000, 'the keyboard and table keep every point');
});

test('marks show while points are 8 px apart, in a shape per series, and on a point standing alone', () => {
  const d = plot([{ value: 'a' }, { value: 'b', shape: 'star' }]);
  const marks = paths(d.marks).filter((p) => p.item);
  const x = d.layout.x();
  const y = d.layout.y();
  assert.deepEqual(marks.filter((m) => m.item!.series === 0).map((m) => m.d), [['Jan', 4], ['Feb', 6], ['Apr', 3], ['May', 8]].map(([m, v]) => marker('circle', x(m!), y(v as number), 7)));
  assert.deepEqual(marks.filter((m) => m.item!.series === 1).map((m) => m.item!.index), [0, 1, 2, 3, 4]);
  assert.deepEqual(marks[4]!.d, marker('star', x('Jan'), y(2), 7));
  const off = paths(plot([{ value: 'a', marks: false }]).marks).filter((p) => p.item);
  assert.equal(off.length, 0);
  const alone = paths(plot([{ value: 'a', marks: false }], [rows[0]!, { m: 'Feb', a: null, b: 0 }, { m: 'Mar', a: 5, b: 0 }, { m: 'Apr', a: null, b: 0 }]).marks).filter((p) => p.item);
  assert.deepEqual(alone.map((m) => m.item!.index), [0, 1], 'points with no neighbour still show');
});

test('line points read the values in x order for the table, the keyboard, and the name', () => {
  const d = plot([{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]);
  const [a, b] = d.shown.map((s) => s.points);
  assert.deepEqual([a!.length, a!.label(2), a!.values(2), a!.text(2), a!.category!(2), a!.key!(2)], [4, 'Apr', [3], ['3'], 3, 3]);
  assert.equal(b!.say(2), 'Mar, B: 5');
  const box = a!.box(0);
  assert.deepEqual(box, { x: d.layout.x()('Jan') - 3, y: d.layout.area.y, width: 6, height: d.layout.area.height });
  const [table] = tablesOf(d.shown, 'Tasks', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(Array.from({ length: table!.rows.length }, (_, i) => table!.rows.row(i)), [
    ['Jan', '4', '2'],
    ['Feb', '6', '3'],
    ['Mar', 'No value', '5'],
    ['Apr', '3', '4'],
    ['May', '8', '6'],
  ]);
  assert.equal(d.shown[0]!.entry.kind.describe(d.shown[0]!.entry.state), 'A: 4 values, first 4, last 8, lowest 3, highest 8');
  // A number x axis: rows in x order whatever their order in the data, one table per series.
  const n = drawPlot(prepare([line({ value: 'v', label: 'V' })], [{ t: 3, v: 30 }, { t: 1, v: 10 }, { t: 2, v: null }], { x: [{ scale: 'linear', field: 't' }] }, number, DEFAULT_PLOT_MESSAGES), size);
  const p = n.shown[0]!.points;
  assert.deepEqual([p.length, p.label(0), p.label(1), p.category], [2, '1', '3', undefined]);
  assert.deepEqual(n.shown[0]!.entry.kind.extent(n.shown[0]!.entry.state, 'x'), { min: 1, max: 3 });
  assert.deepEqual(tablesOf(n.shown, 'T', DEFAULT_PLOT_MESSAGES).map((t) => t.caption), ['V']);
});

test('a line on a time axis runs through each row at its wall time', () => {
  const days = [{ on: '2026-03-04', v: 3 }, { on: '2026-03-02', v: 1 }, { on: null, v: 9 }, { on: '2026-03-03', v: 2 }];
  const d = drawPlot(prepare([line({ value: 'v' })], days, { x: [timeAxis({ time: keyField<(typeof days)[number]>('on', isoDate), zone: 'UTC' })] as never }, number, DEFAULT_PLOT_MESSAGES), size);
  const x = d.layout.x();
  const y = d.layout.y();
  const day = Date.UTC(2026, 2, 2);
  assert.deepEqual(ends(strokes(d.marks)[0]!.d), [0, 1, 2].map((k) => [x(day + k * 86_400_000), y(k + 1)]));
  assert.equal(d.shown[0]!.points.label(0), 'Mar 2, 2026');
});

test('value labels sit above the points and drop every other one when they would overlap', () => {
  const d = plot([{ value: 'b', labels: 'value', format: (v) => `${v} h` }]);
  const texts = d.marks.flatMap((m) => (m.kind === 'text' && m.text.endsWith(' h') ? [m] : []));
  assert.deepEqual(texts.map((t) => [t.text, t.x, t.y]), rows.map((r) => [`${r.b} h`, d.layout.x()(r.m), d.layout.y()(r.b) - 7]));
  const wide = plot([{ value: 'b', labels: (v, i) => `point ${i} is ${v} hours long`.repeat(2) }]);
  const kept = wide.marks.flatMap((m) => (m.kind === 'text' && m.text.startsWith('point') ? [m.text] : []));
  assert.ok(kept.length < rows.length && kept[0]!.startsWith('point 0'), `kept ${kept.length}`);
});

test('a line series needs a number y axis, one row per category, a known curve, and one stack setting', () => {
  assert.throws(() => plot([{ value: 'b' }], rows, { x: [{ field: 'm' }], y: [{ scale: 'band', field: 'm' }] } as never), /line line-1 needs a number y axis/);
  assert.throws(() => plot([{ value: 'b' }], [...rows, rows[0]!]), /line line-1 has two rows for category Jan/);
  assert.throws(() => plot([{ value: 'b', curve: 'bumpX' as never }]), /line line-1 has an unknown curve bumpX/);
  assert.throws(() => plot([{ value: 'b', stack: 's' }, { value: 'c', stack: 's', stackOffset: 'expand' }]), /line line-2 gives stack s another stackOffset than line line-1/);
  assert.throws(() => plot([{ value: 'b', baseline: Number.NaN }]), /line line-1 baseline is not finite/);
});
