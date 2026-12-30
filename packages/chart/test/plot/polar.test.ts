import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bar } from '../../src/kinds/bar.ts';
import { AXIS, RULE } from '../../src/plot/axes.ts';
import { numberOf, numeric, numericScale, read, series, type AxisInfo, type Field, type Frame, type Kind, type Mark, type PolarOptions, type Series, type Spec } from '../../src/plot/draw.ts';
import { drawPlot, prepare, type Drawn, type PlotAxes } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES, type PlotMessages } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';
import { POLAR, polarHit } from '../../src/plot/polar.ts';
import { polar } from '../../src/plot/shape.ts';
import { timeAxis } from '../../src/plot/time-axis.ts';

// --- The README's polar kind example: a dot per category of a band or point rotation axis, at its value on the radius axis.
interface SpokeOptions<R> extends PolarOptions {
  readonly value: Field<R, number>;
}

interface SpokeSeries {
  readonly spec: Spec<SpokeOptions<unknown>>;
  readonly rotation: AxisInfo;
  readonly radius: AxisInfo;
  /** Each dot's category index and value, in category order. */
  readonly at: readonly number[];
  readonly values: readonly number[];
  readonly plot: PlotMessages;
}

const R = 4;

/** Dot i's center: its category's angle on the rotation scale, its value's px on the radius scale, around `f.center`. */
function centers(s: SpokeSeries, f: Frame): (i: number) => [number, number] {
  const [a, r] = [f.rotation(s.rotation.id), f.radius(s.radius.id)];
  if ((a.type !== 'band' && a.type !== 'point') || !numericScale(r)) throw new TypeError('spoke axes changed after prepare');
  const angle = (c: number): number => a.map(s.rotation.categories[c]!)! + (a.type === 'band' ? a.bandwidth / 2 : 0);
  return (i) => polar(f.center.x, f.center.y, r.map(s.values[i]!), angle(s.at[i]!));
}

const SPOKE: Kind<SpokeOptions<unknown>, SpokeSeries> = {
  name: 'spoke',
  coords: POLAR,
  hit: 'nearest',
  prepare: (specs, rows, ctx) =>
    specs.map((spec) => {
      const rotation = ctx.axis('rotation', spec.options.rotation);
      const radius = ctx.axis('radius', spec.options.radius);
      if ((rotation.scale !== 'band' && rotation.scale !== 'point') || !numeric(radius.scale)) throw new RangeError(`spoke ${spec.id} needs a band or point rotation axis and a number radius axis`);
      const points = rows.flatMap((row, i) => {
        const v = numberOf(read(spec.options.value, row, i));
        return v === null || rotation.category(i) < 0 ? [] : [[rotation.category(i), v] as const];
      });
      points.sort((a, b) => a[0] - b[0]);
      return { spec, rotation, radius, at: points.map((p) => p[0]), values: points.map((p) => p[1]), plot: ctx.messages };
    }),
  extent: (s, dir) => (dir === 'radius' && s.values.length > 0 ? { min: Math.min(0, ...s.values), max: Math.max(...s.values) } : null),
  draw: (s, f) => {
    const at = centers(s, f);
    return s.values.map((_, i) => ({ kind: 'circle', cx: at(i)[0], cy: at(i)[1], r: R, fill: s.spec.color, item: { series: s.spec.slot, index: i } }));
  },
  labels: () => [],
  points: (s, f) => {
    const at = centers(s, f);
    const label = (i: number): string => s.rotation.text(s.rotation.categories[s.at[i]!]!);
    const text = (i: number): string[] => [s.spec.format(s.values[i]!)];
    return {
      length: s.values.length,
      head: [s.spec.label],
      label,
      values: (i) => [s.values[i]!],
      text,
      say: (i) => s.plot.point(s.spec.label, label(i), text(i)),
      box: (i) => ({ x: at(i)[0] - R, y: at(i)[1] - R, width: 2 * R, height: 2 * R }),
      category: (i) => s.at[i]!,
      key: (i) => s.at[i]!,
    };
  },
  legend: (s) => [{ text: s.spec.label, fill: s.spec.color }],
  describe: (s) => `${s.spec.label}: ${s.values.length}`,
};

const spoke = <R>(options: SpokeOptions<R>): Series<R> => series(SPOKE, options as SpokeOptions<unknown>);
// --- end of the example

const number = new Intl.NumberFormat('en-US');
const measure = (text: string): number => text.length * 6;
const rows = [
  { k: 'A', v: 10, w: 30 },
  { k: 'B', v: 20, w: 10 },
  { k: 'C', v: 30, w: 20 },
  { k: 'D', v: 40, w: 40 },
];
type Row = (typeof rows)[number];
const draw = (list: readonly Series<Row>[], axes: PlotAxes<Row>, rtl = false): Drawn =>
  drawPlot(prepare(list as readonly Series<never>[], rows, axes as unknown as PlotAxes<never>, number, DEFAULT_PLOT_MESSAGES), { width: 400, height: 200, rtl, measure });
// A 400 x 200 svg: center (200, 100), outer radius 100 - 24 = 76 px. The labels are 6 px wide, so none needs more room.
const [CX, CY, OUTER] = [200, 100, 76];
/** The svg point `r` px from the center at `deg` degrees clockwise from 12 o'clock. */
const at = (r: number, deg: number): [number, number] => [CX + r * Math.sin((deg * Math.PI) / 180), CY - r * Math.cos((deg * Math.PI) / 180)];
const angleOf = (x: number, y: number): number => (((Math.atan2(x - CX, CY - y) * 180) / Math.PI) % 360 + 360) % 360;
const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) < eps;
const circles = (marks: readonly Mark[]) => marks.flatMap((m) => (m.kind === 'circle' ? [[m.cx, m.cy] as const] : []));
/** The points a path passes through: each `M` and `L` point and each `C` end, not its control points. */
const pairs = (d: readonly (number | string)[]): [number, number][] =>
  d.flatMap((v, i) => (v === 'M' || v === 'L' ? [[d[i + 1], d[i + 2]] as [number, number]] : v === 'C' ? [[d[i + 5], d[i + 6]] as [number, number]] : []));

test('the rotation scale maps band categories to angles clockwise from the start angle', () => {
  // Four bands share the turn from 90 degrees: 90 degrees each, with a 0.2 gap between neighbours and half one at each end.
  const d = draw([spoke({ value: 'v' })], { rotation: [{ field: 'k', start: 90 }], radius: [{ max: 40, domainLimit: 'strict' }] });
  assert.deepEqual(d.layout.area, { x: CX - OUTER, y: CY - OUTER, width: 2 * OUTER, height: 2 * OUTER }, 'the area is the square around the outer circle');
  assert.deepEqual(d.layout.center, { x: CX, y: CY });
  const angle = d.layout.rotation();
  assert.deepEqual(['A', 'B', 'C', 'D'].map((c) => Math.round(angle(c) * 1e9) / 1e9), [135, 225, 315, 405], 'band middles a quarter turn apart, the first half a band past the start');
  const drawn = circles(d.marks);
  [10, 20, 30, 40].forEach((v, i) => {
    const [x, y] = at((v / 40) * OUTER, 135 + 90 * i);
    assert.ok(near(drawn[i]![0], x) && near(drawn[i]![1], y), `${rows[i]!.k} at ${135 + 90 * i} degrees and ${v} of 40 on the radius`);
  });
  const back = draw([spoke({ value: 'v' })], { rotation: [{ field: 'k', start: 0, end: -360 }] }).layout.rotation();
  assert.ok(near(back('A'), -45) && near(back('B'), -135), 'an end below the start runs counter-clockwise');
  const point = draw([spoke({ value: 'v' })], { rotation: [{ field: 'k', scale: 'point' }] }).layout.rotation();
  assert.deepEqual(['A', 'B', 'C', 'D'].map(point), [0, 90, 180, 270], 'points over a whole turn start at the start angle and do not repeat it');
  const half = draw([spoke({ value: 'v' })], { rotation: [{ field: 'k', scale: 'point', start: -90, end: 90 }] }).layout.rotation();
  assert.deepEqual(['A', 'B', 'C', 'D'].map(half), [-90, -30, 30, 90], 'points over part of a turn reach both ends');
});

test('a rotation axis over part of a turn fits its arc and the center to the height', () => {
  const placed = (start: number, end: number): number[] => {
    const { center, area } = draw([spoke({ value: 'v' })], { rotation: [{ field: 'k', scale: 'point', start, end }] }).layout;
    return [center.x, center.y, area.width].map((v) => Math.round(v * 1e9) / 1e9);
  };
  // The upper half needs R px of height: 200 less 24 px at each end gives 152, under the width's 200 - 24.
  assert.deepEqual(placed(-90, 90), [CX, 24 + 152, 2 * 152], 'the upper half stands on the bottom');
  assert.deepEqual(placed(90, 270), [CX, 24, 2 * 152], 'the lower half hangs from the top');
});

test('rtl mirrors every angle', () => {
  const axes: PlotAxes<Row> = { rotation: [{ field: 'k' }], radius: [{ max: 40 }] };
  const ltr = draw([spoke({ value: 'v' }), spoke({ value: 'w' })], axes);
  const rtl = draw([spoke({ value: 'v' }), spoke({ value: 'w' })], axes, true);
  assert.equal(rtl.marks.length, ltr.marks.length);
  const placed = (m: Mark): [number, number] | undefined => (m.kind === 'circle' ? [m.cx, m.cy] : m.kind === 'text' ? [m.x, m.y] : undefined);
  let seen = 0;
  ltr.marks.forEach((m, i) => {
    const [a, b] = [placed(m), placed(rtl.marks[i]!)];
    if (!a || !b) return;
    seen++;
    const turned = (360 - angleOf(...a)) % 360;
    assert.ok(Math.min(Math.abs(angleOf(...b) - turned), 360 - Math.abs(angleOf(...b) - turned)) < 1e-6, `${m.kind} ${i} at ${angleOf(...a)} degrees is at ${turned} in rtl`);
    assert.ok(near(Math.hypot(b[0] - CX, b[1] - CY), Math.hypot(a[0] - CX, a[1] - CY)), `${m.kind} ${i} keeps its distance from the center`);
  });
  assert.ok(seen >= 8 + 4, 'every dot and every rotation label was compared');
  // C's band middle is at 225 degrees, left of the center.
  const anchor = (d: Drawn) => d.marks.flatMap((m) => (m.kind === 'text' && m.text === 'C' ? [m.anchor] : []));
  assert.deepEqual([...anchor(ltr), ...anchor(rtl)], ['end', 'start'], 'a label left of the circle moves right of it');
  assert.equal(rtl.layout.rotation()('B'), ltr.layout.rotation()('B'), 'layout() gives the left-to-right angle');
});

test('radial grid circles sit at radius ticks', () => {
  const d = draw([spoke({ value: 'v' })], { rotation: [{ field: 'k', scale: 'point' }], radius: [{ max: 40, tickCount: 4 }] });
  const rings = d.marks.flatMap((m) => (m.kind === 'path' && m.stroke === RULE ? [m.d] : []));
  const radii = rings.map((ring) => {
    const rs = pairs(ring).map(([x, y]) => Math.hypot(x - CX, y - CY));
    assert.ok(rs.every((r) => near(r, rs[0]!, 0.03)), 'each ring is a circle around the center');
    assert.equal(ring.at(-1), 'Z', 'a whole turn closes');
    return Math.round(rs[0]! * 100) / 100;
  });
  assert.deepEqual(radii, [19, 38, 57, 76], 'ticks 10, 20, 30, 40 of 0 to 40 on 76 px; none at 0');
  const spokes = d.marks.flatMap((m) => (m.kind === 'line' && m.stroke === RULE ? [m] : []));
  assert.deepEqual(spokes.map((l) => Math.round(angleOf(l.x2, l.y2))), [0, 90, 180, 270], 'a spoke at each category');
  assert.ok(spokes.every((l) => near(l.x1, CX) && near(l.y1, CY) && near(Math.hypot(l.x2 - CX, l.y2 - CY), OUTER)), 'spokes run from the center to the outer circle');
  const labels = d.marks.flatMap((m) => (m.kind === 'text' && /^\d+$/.test(m.text) ? [m] : []));
  assert.deepEqual(labels.map((t) => [t.text, Math.round((CY - t.y) * 100) / 100]), [['0', 0], ['10', 19], ['20', 38], ['30', 57], ['40', 76]], 'radius labels at their ticks along the start spoke');
  assert.ok(labels.every((t) => t.anchor === 'end' && near(t.x, CX - 6)), 'ending 6 px left of the 12 o\'clock spoke, its counter-clockwise side');

  const sharp = draw([spoke({ value: 'v' })], { rotation: [{ field: 'k', scale: 'point' }], radius: [{ max: 40, tickCount: 4, grid: 'polygon' }] });
  const polygons = sharp.marks.flatMap((m) => (m.kind === 'path' && m.stroke === RULE ? [m.d] : []));
  assert.equal(polygons.length, 4);
  for (const [k, p] of polygons.entries()) {
    assert.deepEqual(p.filter((v) => typeof v === 'string'), ['M', 'L', 'L', 'L', 'Z'], 'a polygon through the four categories');
    pairs(p).forEach(([x, y], i) => {
      const [ex, ey] = at(19 * (k + 1), 90 * i);
      assert.ok(near(x, ex) && near(y, ey), `ring ${k + 1} vertex ${i} at ${90 * i} degrees`);
    });
  }
  const outline = sharp.marks.find((m) => m.kind === 'path' && m.stroke === AXIS);
  const hidden = draw([spoke({ value: 'v' })], { rotation: [{ field: 'k', position: 'none' }], radius: [{ max: 40, tickCount: 4, position: 'none' }] });
  assert.deepEqual([hidden.marks.filter((m) => m.kind === 'text').length, hidden.marks.filter((m) => m.kind === 'path' && m.stroke === RULE).length], [0, 4], 'position none hides the axes and keeps the grid');
  assert.deepEqual(outline?.kind === 'path' && outline.d.filter((v) => typeof v === 'string'), ['M', 'L', 'L', 'L', 'Z'], 'the rotation axis line follows the polygon');
});

test('a point hit in polar space returns the nearest category and series', () => {
  const list = [spoke({ value: 'v' }), spoke({ value: 'w' })];
  const axes: PlotAxes<Row> = { rotation: [{ field: 'k' }], radius: [{ max: 40, domainLimit: 'strict' }] };
  for (const rtl of [false, true]) {
    const d = draw(list, axes, rtl);
    const pointer = (r: number, deg: number): [number, number] => {
      const [x, y] = at(r, deg);
      return [rtl ? 2 * CX - x : x, y];
    };
    // Category B's band middle is at 135 degrees; B is 20 (38 px) in series v and 10 (19 px) in series w.
    assert.deepEqual(polarHit(d, ...pointer(22, 150)), { series: 1, index: 1 }, `rtl ${rtl}: near w's B`);
    assert.deepEqual(polarHit(d, ...pointer(34, 120)), { series: 0, index: 1 }, `rtl ${rtl}: near v's B`);
    assert.deepEqual(polarHit(d, ...pointer(5, 80)), { series: 0, index: 0 }, `rtl ${rtl}: the angle picks A, its nearest dot is v's 10`);
    assert.equal(polarHit(d, ...pointer(OUTER + 1, 135)), undefined, `rtl ${rtl}: outside the outer circle`);
  }
  const shown = (boxes: readonly (readonly [number, number])[][]): Drawn =>
    ({
      layout: { area: { x: CX - OUTER, y: CY - OUTER, width: 2 * OUTER, height: 2 * OUTER }, center: { x: CX, y: CY }, rtl: false },
      shown: boxes.map((points) => ({ axis: undefined, points: { length: points.length, box: (i: number) => ({ x: points[i]![0], y: points[i]![1], width: 0, height: 0 }) } })),
    }) as unknown as Drawn;
  const lines = shown([
    [at(50, 0), at(50, 90)],
    [at(20, 10), at(20, 100)],
  ]);
  assert.deepEqual(polarHit(lines, ...at(25, 80)), { series: 1, index: 1 }, 'without categories each series offers its point nearest in angle, and the nearest radius wins');
  assert.deepEqual(polarHit(lines, ...at(45, 80)), { series: 0, index: 1 });
});

test('polar series on one category axis share a wide table', () => {
  const d = draw([spoke({ value: 'v', label: 'V' }), spoke({ value: 'w', label: 'W' })], { rotation: [{ field: 'k', label: 'Metric' }] });
  const [table] = tablesOf(d.shown, 'Chart', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(table?.rows.head, ['Metric', 'V', 'W']);
  assert.deepEqual(table?.rows.row(1), ['B', '20', '10']);
});

test('polar options a plot cannot draw throw before drawing', () => {
  const s = [spoke<Row>({ value: 'v' })] as readonly Series<never>[];
  const bad = (axes: PlotAxes<Row>): (() => unknown) => () => prepare(s, rows, axes as unknown as PlotAxes<never>, number, DEFAULT_PLOT_MESSAGES);
  assert.throws(bad({ rotation: [{ start: 10, end: 10 }] }), /rotation axis rotation goes from 10 to 10 degrees/);
  assert.throws(bad({ rotation: [{ start: 0, end: 400 }] }), RangeError);
  assert.throws(bad({ rotation: [{ start: Number.NaN }] }), RangeError);
  assert.throws(bad({ radius: [{ inner: 0.5, outer: 0.5 }] }), /needs 0 <= inner < outer <= 1/);
  assert.throws(bad({ radius: [{ outer: 1.5 }] }), RangeError);
  assert.throws(bad({ rotation: [{ scale: 'linear' }], radius: [{ grid: 'polygon' }] }), /polygon grid of radius axis radius needs a band or point rotation axis/);
  assert.throws(bad({ rotation: [{}, {}] }), /rotation axis 2 needs an id/);
  assert.throws(bad({ rotation: [timeAxis({ time: { read: () => null } }) as never] }), /goes in the x list/);
  assert.throws(() => prepare([spoke({ value: 'v', radius: 'outer' })] as readonly Series<never>[], rows, {}, number, DEFAULT_PLOT_MESSAGES), /no radius axis outer/);
  assert.throws(() => prepare([spoke({ value: 'v' }), bar({ value: 'v' })] as readonly Series<never>[], rows, {}, number, DEFAULT_PLOT_MESSAGES), /series on polar and cartesian coordinates cannot share a plot/);
});
