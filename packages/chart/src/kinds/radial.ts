import { numberOf, numeric, numericScale, read, series, type AxisInfo, type Box, type Extent, type Field, type Frame, type Kind, type Mark, type PathData, type PolarOptions, type Series, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { POLAR } from '../plot/polar.ts';
import { arc, marker, polar, roundedSector, type MarkerShape } from '../plot/shape.ts';
import { stack, type StackOffset, type StackOrder } from '../plot/stacking.ts';
import { curvePath } from './line-curve.ts';
import { DEFAULT_RADIAL_MESSAGES, type RadialMessages } from './radial-messages.ts';

export interface RadialBarOptions<R> extends PolarOptions {
  /** Each row's value. A row whose value is not a finite number draws no bar. */
  readonly value: Field<R, number>;
  readonly messages?: Partial<RadialMessages>;
  /** Radial bar series on one band axis with the same `stack` share one slot, stacked. */
  readonly stack?: string;
  /** How the stack sits on the value axis. Set by the stack's first series; another value on a later one is a RangeError. Default `diverging`. */
  readonly stackOffset?: StackOffset;
  /** Which series of the stack is at its base. Set like `stackOffset`. Default `none`, series order. */
  readonly stackOrder?: StackOrder;
  /**
   * The space between neighbouring bars of one category, as a share of a bar's width, from 0 up to but not 1. Set by
   * the first radial bar series on its band axis; another value on a later one is a RangeError. Default 0.1.
   */
  readonly gap?: number;
  /** px radius of each bar's four corners, shrunk until it fits. Default 0. */
  readonly cornerRadius?: number;
}

export interface RadialLineOptions<R> extends PolarOptions {
  /** Each category's value on the radius axis. A value that is not a finite number is empty and breaks the line. */
  readonly value: Field<R, number>;
  readonly messages?: Partial<RadialMessages>;
  /** Joins the last point to the first when no category is empty. Default false. */
  readonly closed?: boolean;
  /** Fills between the line and the radius of value 0 (the axis's low end when 0 is outside it). Default false. */
  readonly area?: boolean;
  /** `linear`: straight between points. `natural`: a natural cubic spline through every point; a closed line's spline also runs smooth through its first point. Default `linear`. */
  readonly curve?: 'linear' | 'natural';
  /** Marks on the points. Default true. */
  readonly marks?: boolean;
  /** The marks' shape. Default by the series' place in the list: circle, square, diamond, cross, star, triangle, and again. */
  readonly shape?: MarkerShape;
}

type Row = Record<string, unknown>;

/** The categories of `band` with a value, in category order, those values, and the row each was read from. Throws RangeError for two rows of one category. */
function cells(kind: string, spec: Spec<{ readonly value: Field<Row, number> }>, band: AxisInfo, rows: readonly unknown[]): { at: number[]; values: number[]; rows: number[] } {
  const found = new Array<number | null | undefined>(band.categories.length);
  const rowOf = new Array<number>(band.categories.length);
  rows.forEach((row, i) => {
    const c = band.category(i);
    if (c < 0) return;
    if (found[c] !== undefined) throw new RangeError(`${kind} ${spec.id} has two rows for category ${band.text(band.categories[c]!)}`);
    rowOf[c] = i;
    found[c] = numberOf(read(spec.options.value, row as Row, i));
  });
  const [at, values, from]: [number[], number[], number[]] = [[], [], []];
  found.forEach((v, c) => {
    if (v === null || v === undefined) return;
    at.push(c);
    values.push(v);
    from.push(rowOf[c]!);
  });
  return { at, values, rows: from };
}

const low = (values: readonly number[]): number => values.reduce((a, b) => Math.min(a, b), Infinity);
const high = (values: readonly number[]): number => values.reduce((a, b) => Math.max(a, b), -Infinity);
/** A 6 px box around a point: what the cursor falls back on and where polar hit tests measure from. */
const dotBox = ([x, y]: readonly [number, number]): Box => ({ x: x - 3, y: y - 3, width: 6, height: 6 });

interface BarSeries {
  readonly spec: Spec<RadialBarOptions<Row>>;
  readonly band: AxisInfo;
  readonly value: AxisInfo;
  /** True on a band radius axis and a number rotation axis: each bar is a ring whose angle is its value. */
  readonly angular: boolean;
  readonly at: readonly number[];
  readonly values: readonly number[];
  /** Each bar's row in the plot's `dataset`. */
  readonly rows: readonly number[];
  /** Each bar's value-axis ends: its base and its value end, which a stack moves. */
  readonly from: readonly number[];
  readonly to: readonly number[];
  readonly extent: Extent | null;
  /** The series' slot among the radial bars on its band axis, how many slots there are, and the gap between them. */
  readonly group: number;
  readonly of: number;
  readonly gap: number;
  readonly messages: RadialMessages;
  readonly plot: PlotMessages;
}

/** A bar as an annular sector: radii and angles. */
interface Sector {
  readonly inner: number;
  readonly outer: number;
  readonly a0: number;
  readonly a1: number;
}

const GAP = 0.1;

/** Where `s` draws each bar: in its slot of its category's band, from its base to its value end on the value axis. */
function sectors(s: BarSeries, f: Frame): Sector[] {
  const [bs, vs] = s.angular ? [f.radius(s.band.id), f.rotation(s.value.id)] : [f.rotation(s.band.id), f.radius(s.value.id)];
  if (bs.type !== 'band' || !numericScale(vs)) throw new TypeError('radialBar axes changed after prepare');
  const width = bs.bandwidth / (s.of + (s.of - 1) * s.gap);
  const offset = s.group * width * (1 + s.gap);
  const [lo, hi] = vs.domain;
  // Values past the domain, such as 0 on a log axis or a value over a given `max`, stop at its end.
  const px = (v: number): number => vs.map(Math.min(Math.max(v, lo), hi));
  return s.at.map((c, i) => {
    const start = bs.map(s.band.categories[c]!)! + offset;
    const [p, q] = [px(s.from[i]!), px(s.to[i]!)];
    return s.angular ? { inner: start, outer: start + width, a0: p, a1: q } : { inner: Math.min(p, q), outer: Math.max(p, q), a0: start, a1: start + width };
  });
}

const RADIAL_BAR: Kind<RadialBarOptions<Row>, BarSeries> = {
  name: 'radialBar',
  coords: POLAR,
  hit: 'shape',
  prepare(specs, rows, ctx) {
    const read1 = specs.map((spec) => {
      const o = spec.options;
      const rotation = ctx.axis('rotation', o.rotation);
      const radius = ctx.axis('radius', o.radius);
      const angular = radius.scale === 'band' && numeric(rotation.scale);
      if (!angular && !(rotation.scale === 'band' && numeric(radius.scale))) throw new RangeError(`radialBar ${spec.id} needs a band axis and a number axis`);
      if (o.gap !== undefined && !(o.gap >= 0 && o.gap < 1)) throw new RangeError(`radialBar ${spec.id} gap ${o.gap} is not from 0 up to 1`);
      const [band, value] = angular ? [radius, rotation] : [rotation, radius];
      return { spec, band, value, angular, key: `${angular ? 'radius' : 'rotation'} ${band.id}`, ...cells('radialBar', spec, band, rows) };
    });
    const from = read1.map((r) => r.values.map(() => 0));
    const to = read1.map((r) => [...r.values]);
    const slots = new Map<string, { gap: number; names: Map<string, number> }>();
    const stacks = new Map<string, { offset: StackOffset; order: StackOrder; value: string; members: number[] }>();
    const group = read1.map((r, k) => {
      const o = r.spec.options;
      const name = o.stack === undefined ? `series:${r.spec.id}` : `stack:${o.stack}`;
      const band = slots.get(r.key) ?? slots.set(r.key, { gap: o.gap ?? GAP, names: new Map() }).get(r.key)!;
      if ((o.gap ?? band.gap) !== band.gap) throw new RangeError(`radialBar ${r.spec.id} gives its band axis another gap than its first radial bar`);
      if (o.stack !== undefined) {
        const s = stacks.get(`${r.key} ${name}`);
        if (!s) stacks.set(`${r.key} ${name}`, { offset: o.stackOffset ?? 'diverging', order: o.stackOrder ?? 'none', value: r.value.id, members: [k] });
        else {
          if ((o.stackOffset ?? s.offset) !== s.offset || (o.stackOrder ?? s.order) !== s.order) throw new RangeError(`radialBar ${r.spec.id} gives stack ${o.stack} another offset or order than its first series`);
          if (r.value.id !== s.value) throw new RangeError(`radialBar ${r.spec.id} stacks on another value axis than stack ${o.stack}`);
          s.members.push(k);
        }
      }
      if (!band.names.has(name)) band.names.set(name, band.names.size);
      return band.names.get(name)!;
    });
    for (const s of stacks.values()) {
      const n = read1[s.members[0]!]!.band.categories.length;
      const full = s.members.map((k) => {
        const values = new Array<number>(n).fill(Number.NaN);
        read1[k]!.at.forEach((c, i) => (values[c] = read1[k]!.values[i]!));
        return values;
      });
      const { bands } = stack(full, { offset: s.offset, order: s.order });
      s.members.forEach((k, m) => read1[k]!.at.forEach((c, i) => ([from[k]![i], to[k]![i]] = bands[m]![c]!)));
    }
    return read1.map((r, k) => {
      const o = r.spec.options;
      // A bar stands on 0, which a log axis cannot hold: there it stands on the axis's low end.
      const ends = r.values.flatMap((_, i) => (r.value.scale === 'log' && from[k]![i] === 0 ? [to[k]![i]!] : [from[k]![i]!, to[k]![i]!]));
      const band = slots.get(r.key)!;
      return {
        spec: r.spec,
        band: r.band,
        value: r.value,
        angular: r.angular,
        at: r.at,
        values: r.values,
        rows: r.rows,
        from: from[k]!,
        to: to[k]!,
        extent: ends.length > 0 ? { min: low(ends), max: high(ends) } : null,
        group: group[k]!,
        of: band.names.size,
        gap: band.gap,
        messages: { ...DEFAULT_RADIAL_MESSAGES, ...ctx.parts?.radial, ...o.messages },
        plot: ctx.messages,
      };
    });
  },
  extent: (s, dir) => (dir === (s.angular ? 'rotation' : 'radius') ? s.extent : null),
  draw(s, f) {
    const corner = Math.max(0, s.spec.options.cornerRadius ?? 0);
    return sectors(s, f).flatMap((b, i): Mark[] => {
      const d = roundedSector(f.center.x, f.center.y, b.inner, b.outer, b.a0, b.a1, corner);
      return d.length > 0 ? [{ kind: 'path', d, fill: s.spec.color, item: { series: s.spec.slot, index: i } }] : [];
    });
  },
  labels: () => [],
  points(s, f): SeriesPoints {
    const { spec } = s;
    const { x: cx, y: cy } = f.center;
    const drawn = sectors(s, f);
    const corner = Math.max(0, spec.options.cornerRadius ?? 0);
    const label = (i: number): string => s.band.text(s.band.categories[s.at[i]!]!);
    const text = (i: number): string[] => [spec.format(s.values[i]!)];
    return {
      length: s.values.length,
      head: [spec.label],
      label,
      values: (i) => [s.values[i]!],
      text,
      say: (i) => s.plot.point(spec.label, label(i), text(i)),
      box: (i) => {
        const b = drawn[i]!;
        return dotBox(polar(cx, cy, (b.inner + b.outer) / 2, (b.a0 + b.a1) / 2));
      },
      // A bar of no length is outlined by its base: the arc it stands on, or the spoke a ring starts at.
      shape: (i) => {
        const b = drawn[i]!;
        const d = roundedSector(cx, cy, b.inner, b.outer, b.a0, b.a1, corner);
        if (d.length > 0) return d;
        return s.angular ? ['M', ...polar(cx, cy, b.inner, b.a0), 'L', ...polar(cx, cy, b.outer, b.a0)] : arc(cx, cy, b.inner, b.a0, b.a1);
      },
      category: (i) => s.at[i]!,
      key: (i) => s.at[i]!,
      row: (i) => s.rows[i]!,
    };
  },
  legend: (s) => [{ text: s.spec.label, fill: s.spec.color }],
  describe(s) {
    const f = (v: number): string => (s.values.length ? s.spec.format(v) : '');
    return s.messages.describe(s.spec.label, s.values.length, f(s.values[0]!), f(s.values.at(-1)!), f(low(s.values)), f(high(s.values)));
  },
};

interface LineSeries {
  readonly spec: Spec<RadialLineOptions<Row>>;
  readonly rotation: AxisInfo;
  readonly radius: AxisInfo;
  readonly at: readonly number[];
  readonly values: readonly number[];
  /** Each point's row in the plot's `dataset`. */
  readonly rows: readonly number[];
  readonly shape: MarkerShape;
  readonly messages: RadialMessages;
  readonly plot: PlotMessages;
}

const SHAPES: readonly MarkerShape[] = ['circle', 'square', 'diamond', 'cross', 'star', 'triangle'];
const MARK = 7;
const STROKE = 2;
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#ffffff))';
/** Areas of a closed line usually overlap whole, so each lets the ones under it show. */
const AREA_OPACITY = 0.4;

/** Each point's px and angle, and the px radius of value 0 clamped into the radius domain. */
function spots(s: LineSeries, f: Frame): { points: [number, number][]; angles: number[]; base: number } {
  const [a, r] = [f.rotation(s.rotation.id), f.radius(s.radius.id)];
  if ((a.type !== 'band' && a.type !== 'point') || !numericScale(r)) throw new TypeError('radialLine axes changed after prepare');
  const [lo, hi] = r.domain;
  const px = (v: number): number => r.map(Math.min(Math.max(v, lo), hi));
  const angles = s.at.map((c) => a.map(s.rotation.categories[c]!)! + (a.type === 'band' ? a.bandwidth / 2 : 0));
  return { points: s.values.map((v, i) => polar(f.center.x, f.center.y, px(v), angles[i]!)), angles, base: px(0) };
}

/** True when the line closes: `closed`, and every category has a value. */
const loops = (s: LineSeries): boolean => s.spec.options.closed === true && s.at.length >= 2 && s.at.length === s.rotation.categories.length;

/** Runs of neighbouring categories with values, as point indices: an empty value breaks the line. */
function runsOf(s: LineSeries): number[][] {
  const runs: number[][] = [];
  s.at.forEach((c, i) => (i > 0 && c === s.at[i - 1]! + 1 ? runs.at(-1)!.push(i) : runs.push([i])));
  return runs;
}

/**
 * The first and second control of each segment of a closed cubic spline through `k`, one coordinate at a time, whose
 * first and second derivatives meet at every point: `a[i - 1] + 4 a[i] + a[i + 1] = 4 k[i] + 2 k[i + 1]` around the
 * loop and `b[i] = 2 k[i + 1] - a[i + 1]`. Gauss-Seidel sweeps solve it: the 4 outweighs the two 1s, so each sweep at
 * least halves the error and 60 reach float precision.
 */
function loopControls(k: readonly number[]): [number[], number[]] {
  const n = k.length;
  const a = [...k];
  for (let sweep = 0; sweep < 60; sweep++) for (let i = 0; i < n; i++) a[i] = (4 * k[i]! + 2 * k[(i + 1) % n]! - a[(i + n - 1) % n]! - a[(i + 1) % n]!) / 4;
  return [a, k.map((_, i) => 2 * k[(i + 1) % n]! - a[(i + 1) % n]!)];
}

/** The path through `points`, closed back to its start when `loop`. */
function linePath(curve: 'linear' | 'natural', points: readonly (readonly [number, number])[], loop: boolean): PathData {
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const n = points.length;
  if (!loop) return curvePath(curve, xs, ys);
  if (curve === 'linear' || n < 3) return [...curvePath('linear', xs, ys), 'Z'];
  const [[ax, bx], [ay, by]] = [loopControls(xs), loopControls(ys)];
  return ['M', xs[0]!, ys[0]!, ...xs.flatMap((_, i) => ['C', ax[i]!, ay[i]!, bx[i]!, by[i]!, xs[(i + 1) % n]!, ys[(i + 1) % n]!] as const), 'Z'];
}

const RADIAL_LINE: Kind<RadialLineOptions<Row>, LineSeries> = {
  name: 'radialLine',
  coords: POLAR,
  hit: 'x',
  prepare: (specs, rows, ctx) =>
    specs.map((spec) => {
      const o = spec.options;
      const rotation = ctx.axis('rotation', o.rotation);
      const radius = ctx.axis('radius', o.radius);
      if ((rotation.scale !== 'band' && rotation.scale !== 'point') || !numeric(radius.scale)) throw new RangeError(`radialLine ${spec.id} needs a band or point rotation axis and a number radius axis`);
      if (o.curve !== undefined && o.curve !== 'linear' && o.curve !== 'natural') throw new RangeError(`radialLine ${spec.id} has an unknown curve ${String(o.curve)}`);
      return {
        spec,
        rotation,
        radius,
        ...cells('radialLine', spec, rotation, rows),
        shape: o.shape ?? SHAPES[spec.slot % SHAPES.length]!,
        messages: { ...DEFAULT_RADIAL_MESSAGES, ...ctx.parts?.radial, ...o.messages },
        plot: ctx.messages,
      };
    }),
  extent(s, dir) {
    if (dir !== 'radius' || s.values.length === 0) return null;
    // The area's base is part of what it shows, except on a log axis, where it follows the domain.
    const ends = s.spec.options.area && s.radius.scale !== 'log' ? [...s.values, 0] : s.values;
    return { min: low(ends), max: high(ends) };
  },
  draw(s, f) {
    if (s.values.length === 0) return [];
    const { color, slot, options: o } = s.spec;
    const { x: cx, y: cy } = f.center;
    const { points, angles, base } = spots(s, f);
    const curve = o.curve ?? 'linear';
    const loop = loops(s);
    const runs = loop ? [points.map((_, i) => i)] : runsOf(s);
    const marks: Mark[] = [];
    const centered = base < 0.5;
    if (o.area) {
      const d = runs.flatMap((run): PathData => {
        if (run.length < 2) return [];
        const top = linePath(curve, run.map((i) => points[i]!), loop);
        if (loop) {
          // The base circle runs against the line, so the nonzero fill leaves it out.
          const turn = Math.sign(angles[1]! - angles[0]!) * 360;
          return centered ? top : [...top, ...arc(cx, cy, base, angles[0]!, angles[0]! - turn), 'Z'];
        }
        const [first, last] = [angles[run[0]!]!, angles[run.at(-1)!]!];
        return [...top, ...(centered ? ['L', cx, cy] : ['L', ...polar(cx, cy, base, last), ...arc(cx, cy, base, last, first).slice(3)]), 'Z'] as PathData;
      });
      if (d.length > 0) marks.push({ kind: 'path', d, fill: color, opacity: AREA_OPACITY });
    }
    const d = runs.flatMap((run) => (run.length > 1 ? [...linePath(curve, run.map((i) => points[i]!), loop)] : []));
    if (d.length > 0) marks.push({ kind: 'path', d, stroke: color, strokeWidth: STROKE });
    for (const run of runs) {
      if (o.marks === false && run.length > 1) continue;
      for (const i of run) marks.push({ kind: 'path', d: marker(s.shape, points[i]![0], points[i]![1], MARK), fill: SURFACE, stroke: color, strokeWidth: 1.5, item: { series: slot, index: i } });
    }
    return marks;
  },
  labels: () => [],
  points(s, f): SeriesPoints {
    const { spec } = s;
    const { points } = spots(s, f);
    const label = (i: number): string => s.rotation.text(s.rotation.categories[s.at[i]!]!);
    const text = (i: number): string[] => [spec.format(s.values[i]!)];
    return {
      length: s.values.length,
      head: [spec.label],
      label,
      values: (i) => [s.values[i]!],
      text,
      say: (i) => s.plot.point(spec.label, label(i), text(i)),
      box: (i) => dotBox(points[i]!),
      category: (i) => s.at[i]!,
      key: (i) => s.at[i]!,
      row: (i) => s.rows[i]!,
    };
  },
  legend: (s) => [{ text: s.spec.label, fill: s.spec.color, swatch: 'line' }],
  describe(s) {
    const f = (v: number): string => (s.values.length ? s.spec.format(v) : '');
    return s.messages.describe(s.spec.label, s.values.length, f(s.values[0]!), f(s.values.at(-1)!), f(low(s.values)), f(high(s.values)));
  },
};

/**
 * Bars around a circle, one per category of a band axis. On a band rotation axis each bar spans its category's angle
 * and its value on the radius axis; on a band radius axis each is a ring at its category's radius whose angle is its
 * value on a number rotation axis. Series on one band axis sit side by side, those of one `stack` stacked.
 */
export const radialBar = <R>(options: RadialBarOptions<R>): Series<R> => series(RADIAL_BAR, options as unknown as RadialBarOptions<Row>);

/** A line through each category of a band or point rotation axis at its value on the radius axis, closed with `closed`, filled with `area`. */
export const radialLine = <R>(options: RadialLineOptions<R>): Series<R> => series(RADIAL_LINE, options as unknown as RadialLineOptions<Row>);
