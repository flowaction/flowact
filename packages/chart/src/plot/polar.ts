/**
 * Polar coordinates: rotation and radius axes read against the rows, their scales at a size, the grid and axis marks,
 * and the point under a pointer. Angles are degrees, 0 at 12 o'clock, clockwise, as `shape.ts` `polar` takes them. The
 * plot's center is the svg's middle, so the container's one rtl mirror turns every angle the other way.
 */
import { AXIS, readAxes, RULE, scaleOf, TEXT, ticksOf, type AxisModel } from './axes.ts';
import { numericScale, type AxisScale, type AxisScaleType, type Box, type Category, type Extent, type Field, type Mark, type PathData } from './draw.ts';
import type { Drawn } from './layout.ts';
import type { At } from './points.ts';
import { bandScale, pointScale } from './scale.ts';
import { arc, polar } from './shape.ts';
import { fitLabels } from './ticks.ts';

/** What rotation and radius axes share. */
export interface PolarAxis<R> {
  /** Series name their axis by id. Default `rotation` or `radius` for the first axis of a list; required for the others. */
  readonly id?: string;
  /** Default `band` for rotation and `linear` for radius. */
  readonly scale?: AxisScaleType;
  /** A band or point axis's category of each row, a number axis's position of each row. Default for a band or point axis: the row's place, from 1. */
  readonly field?: Field<R, Category>;
  /** A band or point axis's categories and their order, instead of the field's values in order of first appearance. Rows of other categories are not drawn. */
  readonly categories?: readonly Category[];
  /** A number axis's ends, instead of the ends of its series' values. */
  readonly min?: number;
  readonly max?: number;
  /** `nice` widens a number axis to its outer ticks, `strict` keeps the ends. Default `nice`. */
  readonly domainLimit?: 'nice' | 'strict';
  /** At most this many tick intervals. Default one per 50 px of radius, or per 50 degrees of rotation. */
  readonly tickCount?: number;
  /** Ticks at multiples of this, on a `linear` or `sqrt` axis. */
  readonly tickInterval?: number;
  /** Runs the axis the other way: rotation from `end` to `start`, radius from outside in. */
  readonly reverse?: boolean;
  /** `none` draws no axis line, ticks, or labels, but keeps the scale and the grid. */
  readonly position?: 'none';
  /** The table's first column head for a category axis. Not drawn. */
  readonly label?: string;
  /** Tick, table, and announced text of a value. */
  readonly format?: (value: Category) => string;
}

/** An axis around the circle. */
export interface RotationAxis<R> extends PolarAxis<R> {
  /** Degrees where the axis starts, 0 at 12 o'clock, clockwise. Default 0. */
  readonly start?: number;
  /** Degrees where it ends, other than `start` and at most a turn from it. Default `start` + 360. */
  readonly end?: number;
}

/** An axis from the center out. */
export interface RadiusAxis<R> extends PolarAxis<R> {
  /** Where the axis starts, as a share of the plot's outer radius. Default 0. */
  readonly inner?: number;
  /** Where it ends, as a share of the outer radius, above `inner` and at most 1. Default 1. */
  readonly outer?: number;
  /** The first radius axis's grid at its ticks: circles, or polygons through the first rotation axis's categories. Default `circle`. */
  readonly grid?: 'circle' | 'polygon';
}

type PolarOption = RotationAxis<never> & RadiusAxis<never>;
const optionOf = (a: AxisModel): PolarOption => a.option as PolarOption;

/** px from the plot's edge to its outer circle, for the rotation labels, when no label needs more. */
const ROOM = 24;
const TICK = 4;
const GAP = 2;
/** px of one 11 px line of text. */
const LINE = 13;
/** A label whose direction from its anchor is more sideways than this (sine of the angle) sits beside it. */
const SIDE = 0.3;
const BAND_GAP = 0.2;
/** The surface color: a stroke of it under the outer circle keeps a mark that reaches the circle a px off it. */
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#ffffff))';

const rad = (deg: number): number => (deg * Math.PI) / 180;
const turn = (deg: number): number => ((deg % 360) + 360) % 360;
/** Degrees between two angles, the short way round. */
const apart = (a: number, b: number): number => Math.min(turn(a - b), 360 - turn(a - b));
/** The angle of svg px (x, y) seen from `center`, in [0, 360). */
const angleAt = (center: { x: number; y: number }, x: number, y: number): number => turn((Math.atan2(x - center.x, center.y - y) * 180) / Math.PI);
const categorical = (a: AxisModel): boolean => a.info.scale === 'band' || a.info.scale === 'point';

const ends = (a: AxisModel): [number, number] => {
  const start = optionOf(a).start ?? 0;
  return [start, optionOf(a).end ?? start + 360];
};
const whole = ([start, end]: [number, number]): boolean => Math.abs(end - start) >= 360 - 1e-9;
/** The top and bottom y, down from the center, of a unit circle's arc from `start` to `end` and of the center. */
function rise([start, end]: [number, number]): [number, number] {
  const [lo, hi] = [Math.min(start, end), Math.max(start, end)];
  const ys = [0, -Math.cos(rad(lo)), -Math.cos(rad(hi))];
  // 12 o'clock is the top at each even multiple of 180 degrees, 6 o'clock the bottom at each odd one.
  for (let k = Math.ceil(lo / 180); k * 180 <= hi; k++) ys.push(k % 2 === 0 ? -1 : 1);
  return [Math.min(...ys), Math.max(...ys)];
}

/**
 * The rotation and radius axes, read against `rows`. Throws RangeError for what `readAxes` refuses, a rotation axis
 * that does not span part of one turn, radius shares outside 0 to 1, and a polygon grid without a band or point
 * rotation axis.
 */
export function readPolarAxes(
  rotation: readonly RotationAxis<never>[] | undefined,
  radius: readonly RadiusAxis<never>[] | undefined,
  rows: readonly unknown[],
  number: Intl.NumberFormat,
): AxisModel[] {
  const rotations = readAxes('rotation', rotation, rows, number);
  const radii = readAxes('radius', radius, rows, number);
  for (const a of rotations) {
    const [start, end] = ends(a);
    if (!(Number.isFinite(start) && Number.isFinite(end) && start !== end && Math.abs(end - start) <= 360)) throw new RangeError(`rotation axis ${a.info.id} goes from ${start} to ${end} degrees, not part of one turn`);
  }
  for (const a of radii) {
    const { inner = 0, outer = 1, grid = 'circle' } = optionOf(a);
    if (!(inner >= 0 && inner < outer && outer <= 1)) throw new RangeError(`radius axis ${a.info.id} needs 0 <= inner < outer <= 1, not ${inner} and ${outer}`);
    if (grid !== 'circle' && grid !== 'polygon') throw new RangeError(`radius axis ${a.info.id} has an unknown grid ${String(grid)}`);
    if (grid === 'polygon' && !categorical(rotations[0]!)) throw new RangeError(`the polygon grid of radius axis ${a.info.id} needs a band or point rotation axis`);
  }
  return [...rotations, ...radii];
}

/**
 * Rotation axis `a`'s scale, in degrees. Band axes leave a gap between neighbours and half one at each end, so the
 * bands of a whole turn are even. A point axis over a whole turn leaves its last step open, so its last point does not
 * fall on its first.
 */
function rotationScale(a: AxisModel, domain: Extent | undefined): AxisScale {
  const [start, end] = ends(a);
  const [from, to] = a.option.reverse ? [end, start] : [start, end];
  const { categories, scale } = a.info;
  const step = categories.length > 0 ? (to - from) / categories.length : 0;
  if (scale === 'band') return bandScale({ domain: categories, range: [from - (BAND_GAP * step) / 2, to + (BAND_GAP * step) / 2], gap: BAND_GAP });
  if (scale === 'point') return pointScale({ domain: categories, range: [from, whole([start, end]) ? to - step : to] });
  return scaleOf(a, [start, end], domain);
}

/** Tick angles of rotation axis `a` and their text. A whole turn's last tick is dropped where it falls on the first. */
function anglesOf(a: AxisModel, s: AxisScale): { at: number; text: string }[] {
  const ticks = ticksOf(a, s);
  return whole(ends(a)) ? ticks.filter((t, i) => i === 0 || apart(t.at, ticks[0]!.at) > 1e-6) : ticks;
}

export interface PolarPlace {
  /** The square around the outer circle; its middle is the center. */
  readonly area: Box;
  readonly scales: ReadonlyMap<AxisModel, AxisScale>;
  /** Rings at the first radius axis's ticks and spokes at the first rotation axis's ticks, drawn under the series. */
  readonly grid: readonly Mark[];
  /** Axis lines, ticks, and labels, drawn over the series. */
  readonly marks: readonly Mark[];
}

/**
 * The polar axes of a plot `width` x `height` px. The center is midway across. The rotation axes' arcs and the center
 * take the height between `ROOM` px at the top and at the bottom, centered, and the width less `ROOM` at each side:
 * the outer radius is the most that fits, less where a rotation label would cross a side edge. Rotation labels sit
 * outside the circle and keep every kth one where they would overlap. Radius labels run along the first rotation
 * axis's start, on its counter-clockwise side. A number axis without a domain and a category axis without categories
 * draw nothing.
 */
export function placePolar(axes: readonly AxisModel[], domain: (a: AxisModel) => Extent | undefined, width: number, height: number, measure: (text: string) => number): PolarPlace {
  const has = (a: AxisModel): boolean => (categorical(a) ? a.info.categories.length > 0 : domain(a) !== undefined);
  const rotations = axes.filter((a) => a.dir === 'rotation');
  const radii = axes.filter((a) => a.dir === 'radius');
  const scales = new Map<AxisModel, AxisScale>(rotations.map((a) => [a, rotationScale(a, domain(a))]));
  const labelled = rotations.filter((a) => a.position !== 'none' && has(a)).map((a) => ({ a, ticks: anglesOf(a, scales.get(a)!).map((t) => ({ ...t, width: measure(t.text) })) }));
  const [top, bottom] = rotations.map((a) => rise(ends(a))).reduce(([t, b], [t2, b2]) => [Math.min(t, t2), Math.max(b, b2)], [0, 0]);
  const most = Math.min(width / 2 - ROOM, (height - 2 * ROOM) / (bottom - top));
  let fit = most;
  for (const { ticks } of labelled) {
    for (const t of ticks) {
      const s = Math.abs(Math.sin(rad(t.at)));
      // A label beside its anchor reaches its full width sideways, one above or below it half.
      if (s > 1e-9) fit = Math.min(fit, (width / 2 - GAP - t.width * (s > SIDE ? 1 : 0.5)) / s - TICK - GAP);
    }
  }
  // Limit: below half the most radius labels win no more room and are cut at the svg edge; wrap them if a page needs it.
  const R = Math.max(0, fit, most / 2);
  const center = { x: width / 2, y: height / 2 - ((top + bottom) / 2) * R };
  for (const a of radii) {
    const { inner = 0, outer = 1 } = optionOf(a);
    scales.set(a, scaleOf(a, [inner * R, outer * R], domain(a)));
  }
  const at = (r: number, angle: number): [number, number] => polar(center.x, center.y, r, angle);
  const [rot0, rad0] = [rotations[0]!, radii[0]!];
  const polygon = optionOf(rad0).grid === 'polygon' && has(rot0) ? anglesOf(rot0, scales.get(rot0)!).map((t) => t.at) : undefined;
  const ring = (a: AxisModel, r: number): PathData => {
    const [start, end] = ends(a);
    const close = whole([start, end]) ? (['Z'] as const) : [];
    return a === rot0 && polygon ? [...polygon.flatMap((v, i) => [i === 0 ? 'M' : 'L', ...at(r, v)] as const), ...close] : [...arc(center.x, center.y, r, start, end), ...close];
  };

  const grid: Mark[] = [];
  const r0 = scales.get(rad0)!;
  if (has(rad0) && numericScale(r0)) for (const t of ticksOf(rad0, r0)) if (t.at > 0.5) grid.push({ kind: 'path', d: ring(rot0, t.at), stroke: RULE, strokeWidth: 1 });
  if (has(rot0)) {
    const from = Math.min(...r0.range);
    for (const t of anglesOf(rot0, scales.get(rot0)!)) {
      const [[x1, y1], [x2, y2]] = [at(from, t.at), at(R, t.at)];
      grid.push({ kind: 'line', x1, y1, x2, y2, stroke: RULE, strokeWidth: 1 });
    }
  }

  const marks: Mark[] = [];
  for (const { a, ticks } of labelled) {
    // A bar at the axis's end reaches the circle: the surface ring under it keeps the circle whole and the bar's edge clear.
    marks.push({ kind: 'path', d: ring(a, R), stroke: SURFACE, strokeWidth: 3 }, { kind: 'path', d: ring(a, R), stroke: AXIS, strokeWidth: 1 });
    const along = rad(1) * (R + TICK + GAP);
    const kept = fitLabels(ticks.map((t) => ({ at: t.at * along, size: Math.abs(Math.cos(rad(t.at))) * t.width + Math.abs(Math.sin(rad(t.at))) * LINE })));
    for (const i of kept) {
      const t = ticks[i]!;
      const [s, c] = [Math.sin(rad(t.at)), Math.cos(rad(t.at))];
      const [[x1, y1], [x2, y2], [x, y]] = [at(R, t.at), at(R + TICK, t.at), at(R + TICK + GAP, t.at)];
      marks.push(
        { kind: 'line', x1, y1, x2, y2, stroke: AXIS, strokeWidth: 1 },
        // Above the circle the text's bottom touches its anchor, below it its top, beside it its middle.
        { kind: 'text', x, y: y - (c * LINE) / 2, text: t.text, anchor: Math.abs(s) <= SIDE ? 'middle' : s > 0 ? 'start' : 'end', baseline: 'central', fill: TEXT },
      );
    }
  }
  const theta = ends(rot0)[0];
  // Toward counter-clockwise from the start spoke: outside the arc of a rotation axis that spans less than a turn.
  const [nx, ny] = [-Math.cos(rad(theta)), -Math.sin(rad(theta))];
  const anchor = nx < -SIDE ? 'end' : nx > SIDE ? 'start' : 'middle';
  for (const a of radii) {
    if (a.position === 'none' || !has(a)) continue;
    const s = scales.get(a)!;
    const [[x1, y1], [x2, y2]] = [at(Math.min(...s.range), theta), at(Math.max(...s.range), theta)];
    marks.push({ kind: 'line', x1, y1, x2, y2, stroke: AXIS, strokeWidth: 1 });
    const ticks = ticksOf(a, s);
    const kept = fitLabels(ticks.map((t) => ({ at: t.at, size: Math.abs(Math.sin(rad(theta))) * measure(t.text) + Math.abs(Math.cos(rad(theta))) * LINE })));
    const off = TICK + GAP + (anchor === 'middle' ? LINE / 2 : 0);
    for (const i of kept) {
      const [x, y] = at(ticks[i]!.at, theta);
      marks.push(
        { kind: 'line', x1: x, y1: y, x2: x + nx * TICK, y2: y + ny * TICK, stroke: AXIS, strokeWidth: 1 },
        { kind: 'text', x: x + nx * off, y: y + ny * off, text: ticks[i]!.text, anchor, baseline: 'central', fill: TEXT, halo: true },
      );
    }
  }
  return { area: { x: center.x - R, y: center.y - R, width: 2 * R, height: 2 * R }, scales, grid, marks };
}

/** The polar coordinate system, as a polar kind's `coords`. */
export interface PolarSystem {
  readonly name: 'polar';
  read: typeof readPolarAxes;
  place: typeof placePolar;
  hit: typeof polarHit;
}

/**
 * The shown point a pointer at svg px (x, y) finds in the polar plot `d`; undefined outside the outer circle or
 * without points. When the points have categories, the category nearest the pointer's angle is found first, then the
 * point of that category nearest the pointer. Without categories each series offers its point nearest the pointer's
 * angle, and the one nearest the pointer's radius is found.
 */
export function polarHit(d: Drawn, x: number, y: number): At | undefined {
  const { area, center, rtl } = d.layout;
  // The drawn plot is mirrored about its center for a right-to-left host; point boxes are left to right.
  const px = rtl ? 2 * center.x - x : x;
  const radius = Math.hypot(px - center.x, y - center.y);
  if (radius > area.width / 2) return undefined;
  const angle = angleAt(center, px, y);
  const points = d.shown.flatMap((s, series) =>
    Array.from({ length: s.points.length }, (_, index) => {
      const b = s.points.box(index);
      const [bx, by] = [b.x + b.width / 2, b.y + b.height / 2];
      return { series, index, axis: s.axis?.id, category: s.points.category?.(index), apart: apart(angleAt(center, bx, by), angle), radius: Math.hypot(bx - center.x, by - center.y), far: Math.hypot(bx - px, by - y) };
    }),
  );
  type P = (typeof points)[number];
  const least = (list: readonly P[], by: (p: P) => number): P | undefined => list.reduce<P | undefined>((best, p) => (best === undefined || by(p) < by(best) ? p : best), undefined);
  const first = least(points, (p) => p.apart);
  if (!first) return undefined;
  const found =
    first.category === undefined
      ? least(d.shown.flatMap((_, s) => least(points.filter((p) => p.series === s), (p) => p.apart) ?? []), (p) => Math.abs(p.radius - radius))
      : least(points.filter((p) => p.axis === first.axis && p.category === first.category), (p) => p.far);
  return found && { series: found.series, index: found.index };
}

export const POLAR: PolarSystem = { name: 'polar', read: readPolarAxes, place: placePolar, hit: polarHit };
