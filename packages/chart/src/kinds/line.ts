import type { WallTime } from '@flowact/time';
import { numberOf, numeric, numericScale, read, series, type AxisInfo, type CartesianOptions, type Field, type Frame, type Kind, type Mark, type PathData, type PlotText, type Series, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { marker, type MarkerShape } from '../plot/shape.ts';
import { stack, type StackOffset, type StackOrder } from '../plot/stacking.ts';
import { fitLabels } from '../plot/ticks.ts';
import { linePoints } from '../sample.ts';
import type { ErrorBars } from './error-bars.ts';
import { curvePath, isCurve, reversed, type LineCurve } from './line-curve.ts';
import { DEFAULT_LINE_MESSAGES, type LineMessages } from './line-messages.ts';

export interface LineOptions<R> extends CartesianOptions {
  /**
   * Each row's value: on a band or point x axis each category's, on a number or time x axis each row's at the x its
   * axis reads. A value that is not a finite number is empty.
   */
  readonly value: Field<R, number>;
  /** How the line runs between points. Default `linear`. */
  readonly curve?: LineCurve;
  /** Marks on the points, drawn while the points are 8 px or more apart on average. Default true. */
  readonly marks?: boolean;
  /** The marks' shape. Default by the series' place in the list: circle, square, diamond, cross, star, triangle, and again. */
  readonly shape?: MarkerShape;
  /** Joins the points on either side of an empty value. Default false: the line breaks there. */
  readonly connectNulls?: boolean;
  /** Fills between the line and `baseline`: solid in a stack, else faint, so what is drawn behind still shows. Default false. */
  readonly area?: boolean;
  /** Where the area ends: a value, `min` the value axis's low end, `max` its high end. Default the stack below, else 0 (`min` on a log axis). */
  readonly baseline?: number | 'min' | 'max';
  /** Line series with the same `stack` text stack on each other, from the bottom in series order unless `stackOrder`. */
  readonly stack?: string;
  /** How the stack sits on the value axis; `expand` makes each x span 1. Only the stack's first series sets it. Default `none`. */
  readonly stackOffset?: StackOffset;
  /** Which series of the stack goes at the bottom. Only the stack's first series sets it. Default `none`. */
  readonly stackOrder?: StackOrder;
  /** Value text above each point, under the marks' spacing rule: `value` writes it with `format`. Labels that would overlap keep every kth one. */
  readonly labels?: 'value' | ((value: number, index: number) => string);
  /** `errorBars()`: a whisker at each point from the low end of what the value may be to the high end. Default none. Not with a `stack`. */
  readonly error?: ErrorBars<R>;
  readonly messages?: Partial<LineMessages>;
}

type Row = Record<string, unknown>;

export interface LineSeries {
  readonly spec: Spec<LineOptions<Row>>;
  readonly x: AxisInfo;
  readonly y: AxisInfo;
  /** A slot per category of a band or point x axis, else per row with an x, in x order: its category index or x value. */
  readonly keys: ArrayLike<number>;
  /** Each slot's row in the plot's `dataset`, -1 for a slot no row names, which is never a point. */
  readonly rows: Int32Array;
  /** Each slot's value, NaN for none. */
  readonly values: Float64Array;
  /** Where each slot is drawn on y: its value, or the top of its band in a stack. */
  readonly tops: ArrayLike<number>;
  /** The bottom of each slot's band in a stack, null outside one. */
  readonly bases: ArrayLike<number> | null;
  /** True for a range area, whose `bases` are values of its own: sampling keeps their lowest and highest too. */
  readonly ranged?: true;
  /** Slots with a value, in x order: the series' points. */
  readonly at: Int32Array;
  readonly min: number;
  readonly max: number;
  readonly curve: LineCurve;
  readonly shape: MarkerShape;
  readonly messages: LineMessages;
  readonly plot: PlotMessages;
  /** Every line series of the plot: the last one draws all lines and marks, above every area. */
  readonly all: readonly LineSeries[];
}

/** One unbroken piece of a line: its points' indices and px, with the px of its area's base at each point in a stack. */
interface Run {
  readonly points: number[];
  readonly xs: number[];
  readonly ys: number[];
  readonly bs: number[] | null;
}

interface Geometry {
  readonly runs: readonly Run[];
  readonly curve: LineCurve;
  /** True when there are more points than 2 per px column and only each column's lowest and highest are drawn. */
  readonly sampled: boolean;
  /** True when the points are 8 px or more apart on average and none were sampled away: marks and labels fit. */
  readonly spaced: boolean;
  /** The area's base in px when it is one value. */
  readonly base: number;
}

const SHAPES: readonly MarkerShape[] = ['circle', 'square', 'diamond', 'cross', 'star', 'triangle'];
const SPACING = 8;
const MARK = 7;
const STROKE = 2;
/** An area outside a stack, as the sparkline's. */
const AREA_OPACITY = 0.2;
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#ffffff))';
const categorical = (x: AxisInfo): boolean => x.scale === 'band' || x.scale === 'point';

/** The x slots of `x` over `n` rows, and the row each slot reads (-1 for none). Throws RangeError for two rows of one category. */
function slotsOf(x: AxisInfo, n: number, id: string): { keys: ArrayLike<number>; rows: Int32Array } {
  if (categorical(x)) {
    const rows = new Int32Array(x.categories.length).fill(-1);
    for (let i = 0; i < n; i++) {
      const c = x.category(i);
      if (c < 0) continue;
      if (rows[c] !== -1) throw new RangeError(`line ${id} has two rows for category ${x.text(x.categories[c]!)}`);
      rows[c] = i;
    }
    return { keys: Int32Array.from(rows, (_, c) => c), rows };
  }
  const xOf = x.scale === 'time' ? x.time : x.value;
  const found = new Int32Array(n);
  const keys = new Float64Array(n);
  let [count, sorted] = [0, true];
  for (let i = 0; i < n; i++) {
    const k = xOf(i);
    if (k === null) continue;
    if (count > 0 && k < keys[count - 1]!) sorted = false;
    found[count] = i;
    keys[count++] = k;
  }
  if (sorted) return { keys: keys.subarray(0, count), rows: found.subarray(0, count) };
  // Stable, so rows at one x keep their order.
  const order = Array.from({ length: count }, (_, j) => j).sort((a, b) => keys[a]! - keys[b]!);
  return { keys: Float64Array.from(order, (j) => keys[j]!), rows: Int32Array.from(order, (j) => found[j]!) };
}

/** px of a slot key on x. */
function keyPx(s: LineSeries, f: Frame): (key: number) => number {
  const xs = f.x(s.x.id);
  const cats = s.x.categories;
  if (xs.type === 'band') return (k) => xs.map(cats[k]!)! + xs.bandwidth / 2;
  if (xs.type === 'point') return (k) => xs.map(cats[k]!)!;
  if (xs.type === 'time') return (k) => xs.map(k as WallTime);
  return (k) => xs.map(k);
}

const yScale = (s: LineSeries, f: Frame) => {
  const ys = f.y(s.y.id);
  if (!numericScale(ys)) throw new TypeError('line axes changed after prepare');
  return ys;
};

/** A line's geometry, kept per draw frame: the area and the strokes of one series are drawn in two calls. */
const drawn = new WeakMap<Frame, Map<LineSeries, Geometry>>();

export function geometry(s: LineSeries, f: Frame): Geometry {
  const cache = drawn.get(f) ?? new Map<LineSeries, Geometry>();
  drawn.set(f, cache);
  const known = cache.get(s);
  if (known) return known;
  const xPx = keyPx(s, f);
  const ys = yScale(s, f);
  const { area } = f;
  // Every point's px in typed arrays, x from the area's left as `linePoints` reads it, and where each run starts.
  const n = s.at.length;
  const [X, Y, B] = [new Float64Array(n), new Float64Array(n), s.bases && new Float64Array(n)];
  const starts: number[] = [];
  for (let i = 0; i < n; i++) {
    const j = s.at[i]!;
    if (i === 0 || (j !== s.at[i - 1]! + 1 && !s.spec.options.connectNulls)) starts.push(i);
    X[i] = xPx(s.keys[j]!) - area.x;
    Y[i] = ys.map(s.tops[j]!);
    if (B) B[i] = ys.map(s.bases![j]!);
  }
  const width = Math.max(1, Math.round(area.width));
  const sampled = n > 2 * width;
  const runs = starts.map((from, r): Run => {
    const to = starts[r + 1] ?? n;
    const desc = to - from > 1 && X[from]! > X[from + 1]!;
    // Typed arrays read as arrays: `linePoints` only indexes them.
    const pick = (V: Float64Array): number[] => linePoints(X.subarray(from, to) as unknown as number[], V.subarray(from, to) as unknown as number[], width, desc).map((k) => from + k);
    const keep = sampled ? (s.ranged ? [...new Set([...pick(Y), ...pick(B!)])].sort((a, b) => a - b) : pick(Y)) : Array.from({ length: to - from }, (_, k) => from + k);
    return { points: keep, xs: keep.map((i) => X[i]! + area.x), ys: keep.map((i) => Y[i]!), bs: B && keep.map((i) => B[i]!) };
  });
  const first = runs[0]?.xs[0] ?? 0;
  const last = runs.at(-1)?.xs.at(-1) ?? 0;
  const [lo, hi] = ys.domain;
  const { baseline } = s.spec.options;
  const baseValue = baseline === 'min' || (baseline === undefined && s.y.scale === 'log') ? lo : baseline === 'max' ? hi : (baseline ?? 0);
  const g: Geometry = {
    runs,
    // Points under half a px apart draw no visible curve; straight segments cost less.
    curve: sampled ? 'linear' : s.curve,
    sampled,
    spaced: !sampled && (s.at.length < 2 || Math.abs(last - first) / (s.at.length - 1) >= SPACING),
    base: ys.map(Math.min(Math.max(baseValue, lo), hi)),
  };
  cache.set(s, g);
  return g;
}

/** The area: per run, its top, then its base back to its start. A stack's base follows the band below unless `baseline` is set. */
export function areaOf(s: LineSeries, f: Frame): Mark[] {
  if (!s.spec.options.area || s.at.length === 0) return [];
  const g = geometry(s, f);
  const own = s.spec.options.baseline === undefined;
  const d = g.runs.flatMap((r) => {
    const top = curvePath(g.curve, r.xs, r.ys);
    const base: PathData = own && r.bs ? reversed(curvePath(g.curve, r.xs, r.bs)) : ['L', r.xs.at(-1)!, g.base, 'L', r.xs[0]!, g.base];
    return [...top, ...base, 'Z'];
  }) as PathData;
  return [{ kind: 'path', d, fill: s.spec.color, ...(s.spec.options.stack === undefined && { opacity: AREA_OPACITY }) }];
}

/** The line, and its marks: on every point while they fit, else on points standing alone between empty values. */
function strokesOf(s: LineSeries, f: Frame): Mark[] {
  if (s.at.length === 0) return [];
  const g = geometry(s, f);
  const d = g.runs.flatMap((r) => (r.xs.length > 1 ? curvePath(g.curve, r.xs, r.ys) : [])) as PathData;
  const marks: Mark[] = d.length > 0 ? [{ kind: 'path', d, stroke: s.spec.color, strokeWidth: STROKE, series: s.spec.slot }] : [];
  const all = g.spaced && s.spec.options.marks !== false;
  for (const r of g.runs) {
    if (!all && (r.xs.length > 1 || g.sampled)) continue;
    r.points.forEach((index, k) =>
      marks.push({ kind: 'path', d: marker(s.shape, r.xs[k]!, r.ys[k]!, MARK), fill: SURFACE, stroke: s.spec.color, strokeWidth: 1.5, item: { series: s.spec.slot, index } }),
    );
  }
  return marks;
}

export const LINE: Kind<LineOptions<Row>, LineSeries> = {
  name: 'line',
  coords: 'cartesian',
  hit: 'x',
  prepare(specs, rows, ctx) {
    const all: LineSeries[] = [];
    const slots = new Map<string, ReturnType<typeof slotsOf>>();
    const read1 = specs.map((spec) => {
      const { options } = spec;
      const x = ctx.axis('x', options.x);
      const y = ctx.axis('y', options.y);
      if (!numeric(y.scale)) throw new RangeError(`line ${spec.id} needs a number y axis`);
      const curve = options.curve ?? 'linear';
      if (!isCurve(curve)) throw new RangeError(`line ${spec.id} has an unknown curve ${String(curve)}`);
      if (typeof options.baseline === 'number' && !Number.isFinite(options.baseline)) throw new RangeError(`line ${spec.id} baseline is not finite: ${options.baseline}`);
      const { keys, rows: from } = slots.get(x.id) ?? slots.set(x.id, slotsOf(x, rows.length, spec.id)).get(x.id)!;
      const values = new Float64Array(from.length);
      for (let j = 0; j < from.length; j++) {
        const r = from[j]!;
        values[j] = r < 0 ? Number.NaN : (numberOf(read(options.value, rows[r] as Row, r)) ?? Number.NaN);
      }
      return { spec, x, y, keys, rows: from, values, curve };
    });
    const bands = new Map<number, { tops: Float64Array; bases: Float64Array }>();
    const stacks = new Map<string, number[]>();
    read1.forEach((s, k) => {
      const name = s.spec.options.stack;
      if (name !== undefined) stacks.set(name, [...(stacks.get(name) ?? []), k]);
    });
    for (const [name, members] of stacks) {
      const head = read1[members[0]!]!;
      for (const k of members) {
        const s = read1[k]!;
        if (s.x.id !== head.x.id || s.y.id !== head.y.id) throw new RangeError(`line ${s.spec.id} is on other axes than line ${head.spec.id} in stack ${name}`);
        for (const option of ['stackOffset', 'stackOrder'] as const) {
          if (s.spec.options[option] !== undefined && s.spec.options[option] !== head.spec.options[option]) throw new RangeError(`line ${s.spec.id} gives stack ${name} another ${option} than line ${head.spec.id}`);
        }
      }
      const { stackOffset, stackOrder } = head.spec.options;
      const stacked = stack(
        members.map((k) => read1[k]!.values as unknown as number[]),
        { ...(stackOffset !== undefined && { offset: stackOffset }), ...(stackOrder !== undefined && { order: stackOrder }) },
      );
      members.forEach((k, m) => {
        const band = stacked.bands[m]!;
        bands.set(k, { tops: Float64Array.from(band, (v) => v[1]), bases: Float64Array.from(band, (v) => v[0]) });
      });
    }
    for (const [k, s] of read1.entries()) {
      const at = new Int32Array(s.values.length);
      let [count, min, max] = [0, Infinity, -Infinity];
      for (let j = 0; j < s.values.length; j++) {
        const v = s.values[j]!;
        if (Number.isNaN(v)) continue;
        at[count++] = j;
        if (v < min) min = v;
        if (v > max) max = v;
      }
      const band = bands.get(k);
      all.push({
        ...s,
        tops: band?.tops ?? s.values,
        bases: band?.bases ?? null,
        at: at.subarray(0, count),
        min,
        max,
        shape: s.spec.options.shape ?? SHAPES[s.spec.slot % SHAPES.length]!,
        messages: { ...DEFAULT_LINE_MESSAGES, ...ctx.parts?.line, ...s.spec.options.messages },
        plot: ctx.messages,
        all,
      });
    }
    return all;
  },
  extent(s, dir) {
    if (s.at.length === 0) return null;
    if (dir === 'x') return numeric(s.x.scale) ? { min: s.keys[s.at[0]!]!, max: s.keys[s.at.at(-1)!]! } : null;
    const { area, baseline } = s.spec.options;
    let [min, max] = [Infinity, -Infinity];
    const add = (v: number): void => {
      if (v < min) min = v;
      if (v > max) max = v;
    };
    for (const j of s.at) add(s.tops[j]!);
    // The area's base is part of what it shows, except a base at the axis's end, which follows the domain.
    if (area && typeof baseline !== 'string' && s.y.scale !== 'log') {
      if (baseline !== undefined) add(baseline);
      else if (s.bases) for (const j of s.at) add(s.bases[j]!);
      else add(0);
    }
    return { min, max };
  },
  draw(s, f) {
    const last = s.all.at(-1) === s;
    return [...areaOf(s, f), ...(last ? s.all.flatMap((o) => strokesOf(o, f)) : [])];
  },
  labels(s, f) {
    const { labels } = s.spec.options;
    if (!labels || s.at.length === 0 || !geometry(s, f).spaced) return [];
    const xPx = keyPx(s, f);
    const ys = yScale(s, f);
    const texts = Array.from(s.at, (j, i): PlotText => {
      const v = s.values[j]!;
      return { kind: 'text', x: xPx(s.keys[j]!), y: ys.map(s.tops[j]!) - MARK, text: labels === 'value' ? s.spec.format(v) : labels(v, i), anchor: 'middle' };
    });
    return fitLabels(texts.map((t) => ({ at: t.x, size: f.measure(t.text) }))).map((i) => texts[i]!);
  },
  points(s, f): SeriesPoints {
    const { spec, x } = s;
    const xPx = keyPx(s, f);
    const { area } = f;
    const label = (i: number): string => {
      const k = s.keys[s.at[i]!]!;
      return x.text(categorical(x) ? x.categories[k]! : k);
    };
    const text = (i: number): string[] => [spec.format(s.values[s.at[i]!]!)];
    return {
      length: s.at.length,
      head: [spec.label],
      label,
      values: (i) => [s.values[s.at[i]!]!],
      text,
      say: (i) => s.plot.point(spec.label, label(i), text(i)),
      box: (i) => ({ x: xPx(s.keys[s.at[i]!]!) - 3, y: area.y, width: 6, height: area.height }),
      ...(categorical(x) ? { category: (i: number) => s.keys[s.at[i]!]! } : { at: (i: number) => (x.scale === 'time' ? { time: s.keys[s.at[i]!]! as WallTime } : s.keys[s.at[i]!]!) }),
      key: (i) => s.at[i]!,
      row: (i) => s.rows[s.at[i]!]!,
    };
  },
  legend: (s) => [{ text: s.spec.label, fill: s.spec.color, ...(!s.spec.options.area && { swatch: 'line' as const }) }],
  describe(s) {
    const n = s.at.length;
    const f = (v: number): string => (n === 0 ? '' : s.spec.format(v));
    return s.messages.describe(s.spec.label, n, f(s.values[s.at[0]!] ?? 0), f(s.values[s.at.at(-1)!] ?? 0), f(s.min), f(s.max));
  },
};

/**
 * A line through each category of a band or point x axis, or through each row's x on a number or time x axis, in x
 * order. With `area` it fills down to its baseline or the stack below; series with one `stack` text stack.
 */
export const line = <R>(options: LineOptions<R>): Series<R> => series(LINE, options as unknown as LineOptions<Row>);
