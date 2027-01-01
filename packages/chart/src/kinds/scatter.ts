import { colorLegend } from '../parts/legend.ts';
import { colorScale, type ColorMap } from '../plot/color.ts';
import { numberOf, numeric, numericScale, read, series, type AxisInfo, type Box, type CartesianOptions, type Field, type Frame, type Kind, type PlotLegendEntry, type Mark, type Series, type SeriesPoints, type Spec, type Table } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { marker, type MarkerShape } from '../plot/shape.ts';
import { indices, sortBy } from '../plot/sort.ts';
import type { ErrorBars } from './error-bars.ts';
import { DEFAULT_SCATTER_MESSAGES, type ScatterMessages } from './scatter-messages.ts';

/** How a bubble's `z` maps to its diameter: `area` keeps its area in proportion to `z`, `log` and `linear` spread `z` from `min` to `max`. */
export type ScatterSizeScale = 'area' | 'log' | 'linear';

/** The diameters, in px, that `z` maps to. */
export interface ScatterSize {
  /** The smallest diameter, and the diameter of a point without a `z`. Default 4. */
  readonly min?: number;
  /** The diameter of the largest `z`. Default 32. */
  readonly max?: number;
  /** Default `area`. */
  readonly scale?: ScatterSizeScale;
}

export interface ScatterOptions<R> extends CartesianOptions {
  /** Each row's x. A row without a finite x or y draws no point. */
  readonly xValue: Field<R, number>;
  /** Each row's y. */
  readonly yValue: Field<R, number>;
  /** Each row's bubble value: the point's size under `size`. Without it every point is one size. */
  readonly z?: Field<R, number>;
  /** Each row's value under `colorMap`. Default `z`, else `yValue`. */
  readonly colorValue?: Field<R, number | string>;
  /** The points' shape. Past 10,000 points over the plot's scatter series they draw in bulk, where every shape but `square` is a circle. Default `circle`. */
  readonly marker?: MarkerShape;
  /** A diameter in px for every point, or how `z` maps to diameters. Default 8 px without `z`, `{ min: 4, max: 32, scale: 'area' }` with it. */
  readonly size?: number | ScatterSize;
  /** Each point's color from its `colorValue`. A value the map does not name takes the map's `unknown`, else the series color. */
  readonly colorMap?: ColorMap<number | string>;
  /** px from a point's center that a pointer still finds it at. Default the point's radius plus 8. */
  readonly hitRadius?: number;
  /** `errorBars()`: a whisker at each point from the low end of what y may be to the high end. Default none. They are of the y value. */
  readonly error?: ErrorBars<R>;
  readonly messages?: Partial<ScatterMessages>;
}

type Row = Record<string, unknown>;

interface ScatterSeries {
  readonly spec: Spec<ScatterOptions<Row>>;
  readonly x: AxisInfo;
  readonly y: AxisInfo;
  /** The points in x order, then y: each point's x and y. */
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  /** Each point's row in the plot's `dataset`. */
  readonly rows: Int32Array;
  /** Each point's `z`, NaN for none; null without `z`. */
  readonly zs: Float64Array | null;
  /** Each point's `colorValue`; null without it. */
  readonly tones: readonly (number | string | null)[] | null;
  /** A number `colorValue` as text, in the plot's locale. */
  readonly toneText: (v: number) => string;
  /** Each point's diameter when they differ; null when all are `size`. */
  readonly sizes: Float32Array | null;
  readonly size: number;
  /** Each point's color under `colorMap`; null without one. */
  readonly fills: readonly string[] | null;
  readonly shape: MarkerShape;
  /** True when the plot's scatter series hold more than `BULK` points. */
  readonly bulk: boolean;
  readonly yLow: number;
  readonly yHigh: number;
  readonly legend: readonly PlotLegendEntry[];
  readonly messages: ScatterMessages;
  readonly plot: PlotMessages;
}

/** Past this many points over the plot's scatter series, each series draws in bulk, one `dots` mark per color, and its points carry no `item`. */
const BULK = 10_000;
const DOT = 8;
const [MIN, MAX] = [4, 32];
/** Overlapping bubbles show through each other. */
const BUBBLE = 0.7;
// Limit: past BULK a continuous color map takes 16 steps, since each `dots` color is one full-canvas pass; per-point colors in `Dots` if finer steps matter.
const STEPS = 16;
const SCALES: readonly ScatterSizeScale[] = ['area', 'log', 'linear'];

/** The size map of `size` with its defaults. Throws RangeError for one it cannot draw. */
function sizeOf(size: ScatterSize, id: string): Required<ScatterSize> {
  const { min = MIN, max = MAX, scale = 'area' } = size;
  if (!(min >= 0 && max >= min && Number.isFinite(max))) throw new RangeError(`scatter ${id} size needs 0 <= min <= max, not ${min} and ${max}`);
  if (!SCALES.includes(scale)) throw new RangeError(`scatter ${id} has an unknown size scale ${String(scale)}`);
  return { min, max, scale };
}

/**
 * The diameter of each `z` under `size`, for `z` from `lo` to `hi` over the plot's series sized on the same scale.
 * Throws RangeError when the series' own lowest `z`, `own`, is one its scale cannot hold.
 */
function sizer({ min, max, scale }: Required<ScatterSize>, own: number, lo: number, hi: number, id: string): (z: number) => number {
  if (scale === 'area') {
    if (own < 0) throw new RangeError(`scatter ${id} sizes bubbles by area, which needs z of 0 or more, not ${own}; use size scale linear`);
    // Area in proportion to z: the diameter grows with its square root, from 0.
    return (z) => (Number.isNaN(z) || hi <= 0 ? min : Math.max(min, max * Math.sqrt(z / hi)));
  }
  if (scale === 'log' && own <= 0) throw new RangeError(`scatter ${id} sizes bubbles on a log scale, which needs z above 0, not ${own}`);
  const to = scale === 'log' ? Math.log : (v: number) => v;
  const [a, b] = [to(lo), to(hi)];
  return (z) => (Number.isNaN(z) ? min : min + (max - min) * (b === a ? 1 : (to(z) - a) / (b - a)));
}

/** The px scales of `s` in `f`. */
function scales(s: ScatterSeries, f: Frame) {
  const [xs, ys] = [f.x(s.x.id), f.y(s.y.id)];
  if (!numericScale(xs) || !numericScale(ys)) throw new TypeError('scatter axes changed after prepare');
  return [xs, ys] as const;
}

const diameter = (s: ScatterSeries, i: number): number => (s.sizes ? s.sizes[i]! : s.size);

/** The column heads after x, and point `i`'s values and texts under them: y, then `z` and `colorValue` when given. */
function columns(s: ScatterSeries) {
  const { spec, messages, plot } = s;
  const head = [s.y.label ?? messages.y, ...(s.zs ? [messages.z] : []), ...(s.tones ? [messages.color] : [])];
  const values = (i: number): (number | null)[] => {
    const out: (number | null)[] = [s.ys[i]!];
    if (s.zs) out.push(Number.isNaN(s.zs[i]!) ? null : s.zs[i]!);
    if (s.tones) out.push(typeof s.tones[i] === 'number' ? (s.tones[i] as number) : null);
    return out;
  };
  const text = (i: number): string[] => {
    const out = [s.y.text(s.ys[i]!)];
    if (s.zs) out.push(Number.isNaN(s.zs[i]!) ? plot.noValue : spec.format(s.zs[i]!));
    if (s.tones) {
      const t = s.tones[i]!;
      out.push(t === null ? plot.noValue : typeof t === 'number' ? s.toneText(t) : t);
    }
    return out;
  };
  return { xHead: s.x.label ?? messages.x, head, label: (i: number) => s.x.text(s.xs[i]!), values, text };
}

const SCATTER: Kind<ScatterOptions<Row>, ScatterSeries> = {
  name: 'scatter',
  coords: 'cartesian',
  hit: 'nearest',
  prepare(specs, rows, ctx) {
    const read1 = specs.map((spec) => {
      const o = spec.options;
      const x = ctx.axis('x', o.x);
      const y = ctx.axis('y', o.y);
      if (!numeric(x.scale) || !numeric(y.scale)) throw new RangeError(`scatter ${spec.id} needs number x and y axes, such as x: [{ scale: 'linear' }]`);
      if (typeof o.size === 'number' && !(o.size > 0 && Number.isFinite(o.size))) throw new RangeError(`scatter ${spec.id} size must be a number above 0, not ${o.size}`);
      if (o.hitRadius !== undefined && !(o.hitRadius >= 0 && Number.isFinite(o.hitRadius))) throw new RangeError(`scatter ${spec.id} hitRadius must be 0 or more, not ${o.hitRadius}`);
      const [found, X, Y] = [new Int32Array(rows.length), new Float64Array(rows.length), new Float64Array(rows.length)];
      let [n, sorted] = [0, true];
      rows.forEach((row, i) => {
        const [xv, yv] = [numberOf(read(o.xValue, row as Row, i)), numberOf(read(o.yValue, row as Row, i))];
        if (xv === null || yv === null) return;
        if (n > 0 && (xv < X[n - 1]! || (xv === X[n - 1]! && yv < Y[n - 1]!))) sorted = false;
        [found[n], X[n], Y[n]] = [i, xv, yv];
        n++;
      });
      // x order, then y; stable, so points at one place keep data order.
      const order = sorted ? null : sortBy(sortBy(indices(n), Y), X);
      // Loops, not `from` with a map function: a call a point took 2 ms a series of 50,000.
      const pick = <A extends Float64Array | Int32Array>(a: A, to: A): A => {
        if (!order) return a.subarray(0, n) as A;
        for (let j = 0; j < n; j++) to[j] = a[order[j]!]!;
        return to;
      };
      const at = pick(found, new Int32Array(n));
      const zs = o.z === undefined ? null : Float64Array.from(at, (r) => numberOf(read(o.z!, rows[r] as Row, r)) ?? Number.NaN);
      const tones =
        o.colorValue === undefined
          ? null
          : Array.from(at, (r) => {
              const v = read(o.colorValue!, rows[r] as Row, r);
              return typeof v === 'string' ? v : numberOf(v);
            });
      return { spec, x, y, xs: pick(X, new Float64Array(n)), ys: pick(Y, new Float64Array(n)), rows: at, zs, tones, map: zs && typeof o.size !== 'number' ? sizeOf(o.size ?? {}, spec.id) : null };
    });

    const tone = new Intl.NumberFormat(ctx.locale);
    const bulk = read1.reduce((sum, r) => sum + r.xs.length, 0) > BULK;
    // One z domain per size scale, over the series that size points by z, so bubbles compare across series.
    const domains = new Map<ScatterSizeScale, [number, number]>();
    const owns = read1.map((r) => {
      if (!r.map || !r.zs) return null;
      let [lo, hi] = [Infinity, -Infinity];
      for (const z of r.zs) if (!Number.isNaN(z)) [lo, hi] = [Math.min(lo, z), Math.max(hi, z)];
      const d = domains.get(r.map.scale) ?? [Infinity, -Infinity];
      domains.set(r.map.scale, [Math.min(d[0], lo), Math.max(d[1], hi)]);
      return lo;
    });
    return read1.map(({ map: sizes0, ...r }, k): ScatterSeries => {
      const o = r.spec.options;
      const messages = { ...DEFAULT_SCATTER_MESSAGES, ...ctx.parts?.scatter, ...o.messages };
      const n = r.xs.length;
      const size = typeof o.size === 'number' ? o.size : r.zs ? (o.size?.min ?? MIN) : DOT;
      const own = owns[k] ?? Infinity;
      const map = sizes0 && Number.isFinite(own) ? sizer(sizes0, own, ...domains.get(sizes0.scale)!, r.spec.id) : null;
      const sizes = map && Float32Array.from(r.zs!, map);
      let fills: string[] | null = null;
      let legend: PlotLegendEntry[] = [{ text: r.spec.label, fill: r.spec.color }];
      if (o.colorMap) {
        const cm = o.colorMap;
        const color = (cm.type === 'ordinal' ? colorScale(cm) : colorScale(cm)) as (v: number | string) => string | undefined;
        const snap = cm.type === 'continuous' && bulk && cm.max !== cm.min ? (t: number) => cm.min + Math.round(((t - cm.min) * (STEPS - 1)) / (cm.max - cm.min)) * ((cm.max - cm.min) / (STEPS - 1)) : (t: number) => t;
        fills = Array.from({ length: n }, (_, i) => {
          const t = r.tones ? r.tones[i]! : r.zs ? r.zs[i]! : r.ys[i]!;
          return (cm.type === 'ordinal' ? color(t as number | string) : color(typeof t === 'number' ? snap(t) : Number.NaN)) ?? r.spec.color;
        });
        // Legend values are written as the table writes the values the map reads.
        legend = colorLegend(cm, color, r.tones ? (v) => tone.format(v) : r.zs ? r.spec.format : (v) => r.y.text(v), messages);
      }
      let [yLow, yHigh] = [Infinity, -Infinity];
      for (const v of r.ys) [yLow, yHigh] = [Math.min(yLow, v), Math.max(yHigh, v)];
      return { ...r, toneText: (v) => tone.format(v), sizes, size, fills, shape: o.marker ?? 'circle', bulk, yLow, yHigh, legend, messages, plot: ctx.messages };
    });
  },
  extent(s, dir) {
    if (s.xs.length === 0) return null;
    return dir === 'x' ? { min: s.xs[0]!, max: s.xs.at(-1)! } : dir === 'y' ? { min: s.yLow, max: s.yHigh } : null;
  },
  draw(s, f) {
    const n = s.xs.length;
    if (n === 0) return [];
    const [xs, ys] = scales(s, f);
    const fade = s.sizes ? { opacity: BUBBLE } : {};
    if (!s.bulk) {
      const marks: Mark[] = [];
      for (let i = 0; i < n; i++) {
        const [cx, cy, d] = [xs.map(s.xs[i]!), ys.map(s.ys[i]!), diameter(s, i)];
        const paint = { fill: s.fills?.[i] ?? s.spec.color, ...fade, item: { series: s.spec.slot, index: i } };
        marks.push(s.shape === 'circle' ? { kind: 'circle', cx, cy, r: d / 2, ...paint } : { kind: 'path', d: marker(s.shape, cx, cy, d), ...paint });
      }
      return marks;
    }
    const groups = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      const fill = s.fills?.[i] ?? s.spec.color;
      const g = groups.get(fill);
      if (g) g.push(i);
      else groups.set(fill, [i]);
    }
    return Array.from(groups, ([fill, at]): Mark => ({
      kind: 'dots',
      xs: Float32Array.from(at, (i) => xs.map(s.xs[i]!)),
      ys: Float32Array.from(at, (i) => ys.map(s.ys[i]!)),
      size: s.sizes ? Float32Array.from(at, (i) => s.sizes![i]!) : s.size,
      shape: s.shape === 'square' ? 'square' : 'circle',
      fill,
      ...fade,
    }));
  },
  labels: () => [],
  points(s, f): SeriesPoints {
    const [xs, ys] = scales(s, f);
    const { xHead, head, label, values, text } = columns(s);
    return {
      length: s.xs.length,
      head,
      label,
      values,
      text,
      say: (i) => s.messages.point(s.spec.label, [[xHead, label(i)], ...text(i).map((t, k) => [head[k]!, t] as const)]),
      box: (i): Box => {
        const d = diameter(s, i);
        return { x: xs.map(s.xs[i]!) - d / 2, y: ys.map(s.ys[i]!) - d / 2, width: d, height: d };
      },
      // Point order: after new rows the cursor takes the point at its old place, or the last.
      key: (i) => i,
      row: (i) => s.rows[i]!,
      ...(s.spec.options.hitRadius !== undefined && { radius: s.spec.options.hitRadius }),
    };
  },
  tables(s): Table[] {
    const { xHead, head, label, values, text } = columns(s);
    // A category tone is text on the sheet, where the points' values have no number for it.
    const tone = (i: number) => (s.tones ? [s.tones[i]!] : []);
    return [{ caption: s.spec.label, rows: { head: [xHead, ...head], length: s.xs.length, row: (i) => [label(i), ...text(i)] }, values: (i) => [s.xs[i]!, ...values(i).slice(0, s.zs ? 2 : 1), ...tone(i)] }];
  },
  legend: (s) => s.legend,
  describe(s) {
    const n = s.xs.length;
    const [x, y] = [(v: number) => (n ? s.x.text(v) : ''), (v: number) => (n ? s.y.text(v) : '')];
    return s.messages.describe(s.spec.label, n, x(s.xs[0] ?? 0), x(s.xs.at(-1) ?? 0), y(s.yLow), y(s.yHigh));
  },
};

/**
 * Points at each row's x and y on number axes; with `z`, bubbles sized by it. Up to 10,000 points over the plot's
 * scatter series each point is its own svg element, past that each series draws one bulk mark per color, which a
 * `plotCanvas` renderer puts on a canvas past 100,000 points, or past 10,000 bubbles.
 */
export const scatter = <R>(options: ScatterOptions<R>): Series<R> => series(SCATTER, options as unknown as ScatterOptions<Row>);
