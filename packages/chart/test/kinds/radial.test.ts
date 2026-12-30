import assert from 'node:assert/strict';
import { test } from 'node:test';
import { radialBar, radialLine } from '../../src/kinds/radial.ts';
import { mirrorPath, type Mark, type PathData, type Series } from '../../src/plot/draw.ts';
import { drawPlot, prepare, type Drawn, type PlotAxes } from '../../src/plot/layout.ts';
import { DEFAULT_PLOT_MESSAGES } from '../../src/plot/messages.ts';
import { tablesOf } from '../../src/plot/points.ts';
import { polarHit } from '../../src/plot/polar.ts';

const number = new Intl.NumberFormat('en-US');
const measure = (text: string): number => text.length * 6;
interface Row {
  readonly k: string;
  readonly v: number | null;
  readonly w: number;
}
const rows: Row[] = [
  { k: 'A', v: 10, w: 30 },
  { k: 'B', v: 20, w: 10 },
  { k: 'C', v: 30, w: 20 },
  { k: 'D', v: 40, w: 40 },
];
const draw = (list: readonly Series<Row>[], axes: PlotAxes<Row>, data: readonly Row[] = rows, rtl = false): Drawn =>
  drawPlot(prepare(list as readonly Series<never>[], data, axes as unknown as PlotAxes<never>, number, DEFAULT_PLOT_MESSAGES), { width: 400, height: 200, rtl, measure });
// A 400 x 200 svg: center (200, 100), outer radius 100 - 24 = 76 px; no label here needs more room.
const [CX, CY, OUTER] = [200, 100, 76];
const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) < eps;
const angleOf = ([x, y]: readonly [number, number]): number => ((((Math.atan2(x - CX, CY - y) * 180) / Math.PI) % 360) + 360) % 360;
const radiusOf = ([x, y]: readonly [number, number]): number => Math.hypot(x - CX, y - CY);
const at = (r: number, deg: number): [number, number] => [CX + r * Math.sin((deg * Math.PI) / 180), CY - r * Math.cos((deg * Math.PI) / 180)];
/** The points a path passes through: each `M` and `L` point and each `C` end, not its control points. */
const pairs = (d: PathData): [number, number][] =>
  d.flatMap((v, i) => (v === 'M' || v === 'L' ? [[d[i + 1], d[i + 2]] as [number, number]] : v === 'C' ? [[d[i + 5], d[i + 6]] as [number, number]] : []));
const commands = (d: PathData): string[] => d.filter((v): v is 'M' | 'L' | 'C' | 'Z' => typeof v === 'string');
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#ffffff))';
/** The filled sectors of a radial bar plot, in draw order. */
const sectors = (d: Drawn) => d.marks.flatMap((m) => (m.kind === 'path' && m.item ? [m] : []));
/** Where a sector reaches: its lowest and highest radius and angle, from its on-curve points. Angles near 360 read as negative where the sector crosses 12 o'clock. */
function reach(d: PathData, wrap = false) {
  const ps = pairs(d);
  const rs = ps.map(radiusOf);
  const as = ps.filter((p) => radiusOf(p) > 1e-6).map((p) => (wrap && angleOf(p) > 180 ? angleOf(p) - 360 : angleOf(p)));
  return { inner: Math.min(...rs), outer: Math.max(...rs), a0: Math.min(...as), a1: Math.max(...as) };
}
const close = (got: ReturnType<typeof reach>, want: [number, number, number, number], what: string, eps = 1e-6): void => {
  const g = [got.inner, got.outer, got.a0, got.a1];
  assert.ok(g.every((v, i) => near(v, want[i]!, eps)), `${what}: ${g.map((v) => v.toFixed(4)).join(', ')} is ${want.join(', ')}`);
};

// A band rotation axis from 0: bands a quarter turn apart, 72 degrees wide, the first from 9 to 81 (0.2 of a step between bands, half that at each end).
const BAND: PlotAxes<Row> = { rotation: [{ field: 'k' }], radius: [{ max: 40, domainLimit: 'strict' }] };

test('a radial bar spans its value on the radius axis', () => {
  const d = draw([radialBar({ value: 'v' })], BAND);
  const drawn = sectors(d);
  assert.equal(drawn.length, 4);
  [10, 20, 30, 40].forEach((v, i) => close(reach(drawn[i]!.d), [0, (v / 40) * OUTER, 9 + 90 * i, 81 + 90 * i], `${rows[i]!.k} from the center to ${v} of 40`));
  assert.deepEqual(drawn.map((m) => m.item), [0, 1, 2, 3].map((index) => ({ series: 0, index })));
});

test('a radial bar on a band radius axis spans its value as an angle', () => {
  const d = draw([radialBar({ value: 'v' })], { rotation: [{ scale: 'linear', max: 100, domainLimit: 'strict', position: 'none' }], radius: [{ field: 'k', scale: 'band' }] });
  // Four rings on 76 px: a step of 76 / 4.2 px, each ring 0.8 of it, the first 0.2 of a step out.
  const step = OUTER / 4.2;
  sectors(d).forEach((m, i) => close(reach(m.d), [step * (i + 0.2), step * (i + 1), 0, ((10 + 10 * i) / 100) * 360], `${rows[i]!.k}: ring ${i + 1} from 0 to ${10 + 10 * i} of 100`, 1e-3));
});

test('stacked radial bars follow the stack offset', () => {
  const stacked = (offset: 'diverging' | 'none' | 'expand' | undefined, data: readonly Row[], radius: { min?: number; max: number }) =>
    sectors(draw([radialBar({ value: 'v', stack: 's', ...(offset && { stackOffset: offset }) }), radialBar({ value: 'w', stack: 's' })], { rotation: [{ field: 'k' }], radius: [{ ...radius, domainLimit: 'strict' }] }, data));
  // Default diverging: w stands on v. A is 10 then 30, so v spans 0 to 10 and w 10 to 40, in one slot.
  const up = stacked(undefined, rows, { max: 80 });
  const px = (v: number): number => (v / 80) * OUTER;
  close(reach(up[0]!.d), [0, px(10), 9, 81], 'v at A');
  close(reach(up[4]!.d), [px(10), px(40), 9, 81], 'w at A on top of v, in the same slot');
  close(reach(up[5]!.d), [px(20), px(30), 99, 171], 'w at B on top of v');

  // A negative w steps down from 0 under diverging, back down from v's end under none. -10 to 30 maps to 0 to 76 px.
  const signed = rows.map((r, i) => (i === 0 ? { ...r, w: -5 } : r));
  const s = (v: number): number => ((v + 10) / 40) * OUTER;
  close(reach(stacked('diverging', signed, { min: -10, max: 30 })[4]!.d), [s(-5), s(0), 9, 81], 'diverging: from 0 down to -5');
  close(reach(stacked('none', signed, { min: -10, max: 30 })[4]!.d), [s(5), s(10), 9, 81], 'none: from 10 back to 5');

  // expand: each category spans 1. B is 20 then 10: v takes 2/3 of it.
  const share = stacked('expand', rows, { max: 1 });
  close(reach(share[1]!.d), [0, (2 / 3) * OUTER, 99, 171], 'v at B, two thirds');
  close(reach(share[5]!.d), [(2 / 3) * OUTER, OUTER, 99, 171], 'w at B, the last third');
});

test('radial bars of one category sit side by side with the gap between them', () => {
  const pair = (gap?: number) => sectors(draw([radialBar({ value: 'v', ...(gap !== undefined && { gap }) }), radialBar({ value: 'w' })], BAND));
  // Two slots in a 72 degree band: each 72 / 2.1 wide, 0.1 of that apart.
  const w = 72 / 2.1;
  const [a, , , , b] = pair();
  close(reach(a!.d), [0, 19, 9, 9 + w], 'v at A, the first slot');
  close(reach(b!.d), [0, 57, 9 + 1.1 * w, 81], 'w at A, the second slot');
  const wide = pair(0.5);
  close(reach(wide[4]!.d), [0, 57, 9 + 1.5 * 28.8, 81], 'a gap of 0.5: slots 72 / 2.5 = 28.8 degrees wide');
  assert.throws(() => pair(1), /radialBar radialBar-1 gap 1 is not from 0 up to 1/);
  assert.throws(() => draw([radialBar({ value: 'v' }), radialBar({ value: 'w', gap: 0.3 })], BAND), /another gap than its first radial bar/);
});

test('corner radius rounds a bar inside its sector', () => {
  const [plain, round] = [{}, { cornerRadius: 6 }].map((o) => sectors(draw([radialBar({ value: 'v', ...o })], BAND))[0]!.d);
  assert.ok(commands(round!).filter((c) => c === 'C').length > commands(plain!).filter((c) => c === 'C').length, 'corners add curves');
  const r = reach(round!);
  assert.ok(r.outer <= 19 + 1e-6 && r.a0 >= 9 - 1e-9 && r.a1 <= 81 + 1e-9, 'and stay inside the sector');
});

// A point rotation axis over a whole turn: A to D at 0, 90, 180, 270 degrees.
const POINT: PlotAxes<Row> = { rotation: [{ field: 'k', scale: 'point' }], radius: [{ min: 0, max: 40, domainLimit: 'strict' }] };
const strokes = (d: Drawn) => d.marks.flatMap((m) => (m.kind === 'path' && m.strokeWidth === 2 ? [m.d] : []));
const markers = (d: Drawn) => d.marks.flatMap((m) => (m.kind === 'path' && m.fill === SURFACE ? [m] : []));
const areas = (d: Drawn) => d.marks.flatMap((m) => (m.kind === 'path' && m.opacity !== undefined ? [m] : []));

test('a closed radial line joins the last point to the first', () => {
  const [line] = strokes(draw([radialLine({ value: 'v', closed: true })], POINT));
  assert.deepEqual(commands(line!), ['M', 'L', 'L', 'L', 'Z']);
  pairs(line!).forEach((p, i) => assert.ok(near(radiusOf(p), 19 * (i + 1)) && near(angleOf(p), 90 * i), `point ${i} at ${90 * i} degrees, ${19 * (i + 1)} px`));
  assert.deepEqual(commands(strokes(draw([radialLine({ value: 'v' })], POINT))[0]!), ['M', 'L', 'L', 'L'], 'an open line ends at its last point');

  const gap = rows.map((r) => (r.k === 'C' ? { ...r, v: null } : r));
  const broken = draw([radialLine({ value: 'v', closed: true })], POINT, gap);
  assert.deepEqual(strokes(broken).map(commands), [['M', 'L']], 'an empty value breaks it and it does not close');
  assert.equal(markers(broken).length, 3, 'D stands alone and keeps its mark');

  const [smooth] = strokes(draw([radialLine({ value: 'v', closed: true, curve: 'natural' })], POINT));
  assert.deepEqual(commands(smooth!), ['M', 'C', 'C', 'C', 'C', 'Z']);
  const ends = pairs(smooth!);
  ends.forEach((p, i) => assert.ok(near(angleOf(p), (90 * i) % 360, 1e-6), `the curve passes point ${i % 4}`));
  // Where the loop meets itself the tangents line up: the last control before the first point and the first after it.
  const [x0, y0] = ends[0]!;
  const [inX, inY] = [smooth!.at(-5) as number, smooth!.at(-4) as number];
  const [outX, outY] = [smooth![4] as number, smooth![5] as number];
  const [ax, ay, bx, by] = [x0 - inX, y0 - inY, outX - x0, outY - y0];
  assert.ok(Math.abs(ax * by - ay * bx) < 1e-6 * Math.hypot(ax, ay) * Math.hypot(bx, by) && ax * bx + ay * by > 0, 'no corner at the first point');
});

test('a radial line area fills down to the radius of 0', () => {
  const [loop] = areas(draw([radialLine({ value: 'v', closed: true, area: true })], POINT));
  assert.deepEqual(commands(loop!.d), ['M', 'L', 'L', 'L', 'Z'], 'a closed area around the center is the loop');
  assert.equal(loop!.opacity, 0.4);
  const [open] = areas(draw([radialLine({ value: 'v', area: true })], POINT));
  assert.deepEqual(pairs(open!.d).at(-1), [CX, CY], 'an open area runs back through the center');

  // Inner 0.5: 0 sits 38 px out, so the area is a band between the line and that circle.
  const ring: PlotAxes<Row> = { rotation: POINT.rotation, radius: [{ min: 0, max: 40, domainLimit: 'strict', inner: 0.5 }] };
  const [band] = areas(draw([radialLine({ value: 'v', closed: true, area: true })], ring));
  const hole = pairs(band!.d).slice(4);
  assert.ok(hole.every((p) => near(radiusOf(p), 38, 0.02)), 'the loop less the circle at 38 px');
  assert.ok(near(angleOf(hole[1]!), 270, 1e-6), 'which runs against the line, so the fill leaves it out');
  const [openBand] = areas(draw([radialLine({ value: 'v', area: true })], ring));
  const back = pairs(openBand!.d).slice(4);
  assert.ok(near(radiusOf(back[0]!), 38, 1e-6) && near(angleOf(back[0]!), 270, 1e-6) && near(angleOf(back.at(-1)!), 0, 1e-6), 'an open band returns along the circle from the last angle to the first');
});

test('radial line marks sit on every point unless turned off', () => {
  const d = draw([radialLine({ value: 'v' }), radialLine({ value: 'w', shape: 'diamond' })], POINT);
  const m = markers(d);
  assert.deepEqual(m.map((x) => x.item), [0, 1, 2, 3].flatMap((index) => [{ series: 0, index }]).concat([0, 1, 2, 3].map((index) => ({ series: 1, index }))));
  assert.equal(commands(m[4]!.d).join(''), 'MLLLZ', 'a diamond on the second series');
  assert.equal(markers(draw([radialLine({ value: 'v', marks: false })], POINT)).length, 0);
});

test('radial points read the data, share a wide table, and are found by polar hit', () => {
  const d = draw([radialBar({ value: 'v', label: 'Bars' }), radialLine({ value: 'w', label: 'Line' })], { rotation: [{ field: 'k', label: 'Metric' }], radius: [{ max: 40, domainLimit: 'strict' }] });
  const [table] = tablesOf(d.shown, 'Chart', DEFAULT_PLOT_MESSAGES);
  assert.deepEqual(table?.rows.head, ['Metric', 'Bars', 'Line']);
  assert.deepEqual(table?.rows.row(1), ['B', '20', '10']);
  const [bars, line] = d.shown;
  assert.equal(bars!.points.say(1), 'B, Bars: 20');
  const box = bars!.points.box(1);
  const [mx, my] = at(19, 135);
  assert.ok(near(box.x + box.width / 2, mx) && near(box.y + box.height / 2, my), "B's box sits at its bar's middle angle and radius");
  assert.deepEqual(bars!.points.shape!(1), sectors(d)[1]!.d, 'the cursor outlines the bar');
  const lb = line!.points.box(2);
  const [lx, ly] = at(38, 225);
  assert.ok(near(lb.x + 3, lx) && near(lb.y + 3, ly), "the line's C at its point");
  assert.deepEqual(polarHit(d, ...at(12, 120)), { series: 0, index: 1 }, 'near B, the bar is nearest');
  assert.equal(bars!.entry.kind.describe(bars!.entry.state), 'Bars: 4 values, first 10, last 40, lowest 10, highest 40');
  assert.equal(line!.entry.kind.describe(line!.entry.state), 'Line: 4 values, first 30, last 40, lowest 10, highest 40');
});

test('a bar of value 0 draws nothing and its cursor is its base', () => {
  const zero = rows.map((r) => (r.k === 'B' ? { ...r, v: 0 } : r));
  const d = draw([radialBar({ value: 'v' })], BAND, zero);
  assert.equal(sectors(d).length, 3);
  const base = d.shown[0]!.points.shape!(1);
  assert.ok(pairs(base).every((p) => near(radiusOf(p), 0)), 'on a band rotation axis it is the arc at 0, here the center');
});

test('rtl mirrors the bars and lines', () => {
  const list = [radialBar({ value: 'v' }), radialLine({ value: 'w', closed: true })];
  const [ltr, rtl] = [false, true].map((r) => draw(list, BAND, rows, r));
  const paths = (d: Drawn) => d.marks.flatMap((m: Mark) => (m.kind === 'path' && (m.item || m.stroke) ? [m.d] : []));
  assert.deepEqual(paths(rtl!), paths(ltr!).map((p) => mirrorPath(p, 400)));
});

test('radial options a plot cannot draw throw before drawing', () => {
  const bad = (list: readonly Series<Row>[], axes: PlotAxes<Row> = {}, data: readonly Row[] = rows) => () => prepare(list as readonly Series<never>[], data, axes as unknown as PlotAxes<never>, number, DEFAULT_PLOT_MESSAGES);
  assert.throws(bad([radialBar({ value: 'v' })], { rotation: [{ field: 'k', scale: 'point' }] }), /radialBar radialBar-1 needs a band axis and a number axis/);
  assert.throws(bad([radialBar({ value: 'v' })], { rotation: [{ scale: 'linear' }] }), /needs a band axis and a number axis/);
  assert.throws(bad([radialBar({ value: 'v' })], { rotation: [{ field: 'k' }] }, [...rows, rows[0]!]), /radialBar radialBar-1 has two rows for category A/);
  assert.throws(bad([radialBar({ value: 'v', stack: 's' }), radialBar({ value: 'w', stack: 's', stackOffset: 'expand' })], { rotation: [{ field: 'k' }] }), /another offset or order/);
  assert.throws(bad([radialLine({ value: 'v' })], { rotation: [{ scale: 'linear' }] }), /radialLine radialLine-1 needs a band or point rotation axis and a number radius axis/);
  assert.throws(bad([radialLine({ value: 'v', curve: 'step' as never })], { rotation: [{ field: 'k' }] }), /unknown curve step/);
});
