import { ink, seriesColor } from '../parts/color.ts';
import { numberOf, read, series, type Box, type Category, type Field, type Frame, type Kind, type PathData, type PlotLegendEntry, type PlotText, type Series, type SeriesOptions, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { polar, roundedSector } from '../plot/shape.ts';
import { DEFAULT_PIE_MESSAGES, type PieMessages } from './pie-messages.ts';

/** px, or a share of the largest radius that fits the plot area, such as `'50%'`. */
export type PieRadius = number | `${number}%`;

/** What a `labels` function reads of a slice. */
export interface PieSlice {
  readonly category: Category;
  readonly value: number;
  /** The value's share of the series' total, from 0 to 1. */
  readonly share: number;
}

export interface PieOptions<R> extends SeriesOptions {
  /** Each row's slice name, text or a finite number. A row without one draws no slice and has no table row. */
  readonly category: Field<R, Category>;
  /** Each row's value, 0 or more. A row whose value is not a finite number draws no slice and reads "no value" in the table. */
  readonly value: Field<R, number>;
  /** Default 0 for one series; several series split the radius into rings, the first innermost. */
  readonly innerRadius?: PieRadius;
  /** Default `'100%'` for one series; several series split the radius into rings. */
  readonly outerRadius?: PieRadius;
  /** Degrees of gap between neighbouring slices, even in width from the inner to the outer edge. Default 0. */
  readonly padAngle?: number;
  /** px. Rounds each slice's corners, shrunk to fit a thin slice. Default 0. */
  readonly cornerRadius?: number;
  /** Degrees, 0 at 12 o'clock, clockwise. Default 0. */
  readonly startAngle?: number;
  /** Degrees. Default 360. Less than `startAngle` runs counter-clockwise; at most a full turn from it. */
  readonly endAngle?: number;
  /** Text on each slice: its value, its share, its category, or a function's text. Default none. */
  readonly labels?: 'value' | 'percent' | 'category' | ((slice: PieSlice) => string);
  /** Degrees. A slice whose value spans less draws no label; the table still holds it. Default 10. */
  readonly minLabelAngle?: number;
  readonly messages?: Partial<PieMessages>;
}

type Row = Record<string, unknown>;

interface PieSeries {
  readonly spec: Spec<PieOptions<Row>>;
  /** Per point, in row order: its category, its category's text, its index among every ring's categories, its value. */
  readonly categories: readonly Category[];
  readonly names: readonly string[];
  readonly at: readonly number[];
  /** Per point, its place among the series' rows with a category, hidden ones included: its `hidden` index. */
  readonly rowAt: readonly number[];
  /** Per point, its row in the plot's `dataset`, which skips the rows without a category. */
  readonly rows: readonly number[];
  readonly values: readonly (number | null)[];
  readonly colors: readonly string[];
  readonly total: number;
  /** The series' ring, from 0 innermost, among `rings`. */
  readonly ring: number;
  readonly rings: number;
  /** The categories that first appear in this ring, so a legend shows each category once, hidden ones included. */
  readonly legend: readonly PlotLegendEntry[];
  readonly percent: (share: number) => string;
  readonly messages: PieMessages;
  readonly plot: PlotMessages;
  readonly drawn: WeakMap<Frame, Geometry>;
}

interface Geometry {
  readonly cx: number;
  readonly cy: number;
  readonly inner: number;
  readonly outer: number;
  /** Per point, the angles it takes, padding included; equal for a point without a slice. */
  readonly angles: readonly (readonly [number, number])[];
  /** Degrees each value unit spans, padding excluded. */
  readonly scale: number;
  readonly paths: readonly PathData[];
}

/** px kept free around the largest radius, for the slice outline and the keyboard cursor. */
const PAD = 4;
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#fff))';

const px = (r: PieRadius | undefined, max: number): number | undefined => (r === undefined ? undefined : typeof r === 'number' ? r : (parseFloat(r) / 100) * max);

function geometry(s: PieSeries, f: Frame): Geometry {
  const known = s.drawn.get(f);
  if (known) return known;
  const o = s.spec.options;
  const { area } = f;
  const max = Math.max(0, Math.min(area.width, area.height) / 2 - PAD);
  const inner = Math.max(0, px(o.innerRadius, max) ?? (max * s.ring) / s.rings);
  const outer = Math.max(inner, px(o.outerRadius, max) ?? (max * (s.ring + 1)) / s.rings);
  const start = o.startAngle ?? 0;
  const span = Math.max(-360, Math.min(360, (o.endAngle ?? 360) - start));
  const filled = s.values.filter((v) => v !== null && v > 0).length;
  // As d3's pie: each slice takes its pad, and the values share what is left.
  const pad = filled > 1 ? Math.min(Math.max(0, o.padAngle ?? 0), Math.abs(span) / filled) : 0;
  const scale = s.total > 0 ? (Math.abs(span) - filled * pad) / s.total : 0;
  const turn = span < 0 ? -1 : 1;
  let a = start;
  const angles = s.values.map((v): [number, number] => {
    const from = a;
    if (v !== null && v > 0) a += turn * (v * scale + pad);
    return [from, a];
  });
  const [cx, cy] = [area.x + area.width / 2, area.y + area.height / 2];
  const paths = angles.map(([a0, a1]) => (a0 === a1 ? [] : roundedSector(cx, cy, inner, outer, a0, a1, Math.max(0, o.cornerRadius ?? 0), pad)));
  const g = { cx, cy, inner, outer, angles, scale, paths };
  s.drawn.set(f, g);
  return g;
}

/** The slice outline, or for a point without a slice a spoke where it would start, so the cursor still shows the place. */
const outline = (g: Geometry, i: number): PathData => (g.paths[i]!.length > 0 ? g.paths[i]! : ['M', ...polar(g.cx, g.cy, g.inner, g.angles[i]![0]), 'L', ...polar(g.cx, g.cy, g.outer, g.angles[i]![0])]);

/** The box around the slice of point `i` before padding and rounding: its corners and the outer arc's leftmost, top, rightmost, and bottom points. */
function bounds(g: Geometry, i: number): Box {
  const [a0, a1] = g.angles[i]!;
  const [from, to] = a0 <= a1 ? [a0, a1] : [a1, a0];
  const points = [polar(g.cx, g.cy, g.inner, from), polar(g.cx, g.cy, g.inner, to), polar(g.cx, g.cy, g.outer, from), polar(g.cx, g.cy, g.outer, to)];
  for (let a = Math.ceil(from / 90) * 90; a < to; a += 90) points.push(polar(g.cx, g.cy, g.outer, a));
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

const PIE: Kind<PieOptions<Row>, PieSeries> = {
  name: 'pie',
  coords: 'none',
  hit: 'shape',
  prepare(specs, rows, ctx) {
    const number = new Intl.NumberFormat(ctx.locale);
    const percent = new Intl.NumberFormat(ctx.locale, { style: 'percent', maximumFractionDigits: 1 });
    const all = new Map<Category, number>();
    const rings = specs.map((spec) => {
      const o = spec.options;
      const seen = new Set<Category>();
      const categories: Category[] = [];
      const values: (number | null)[] = [];
      const from: number[] = [];
      rows.forEach((row, i) => {
        const c = read(o.category, row as Row, i);
        if (typeof c !== 'string' && numberOf(c) === null) return;
        const category = c as Category;
        if (seen.has(category)) throw new RangeError(`pie ${spec.id} has two rows for category ${category}`);
        seen.add(category);
        const v = numberOf(read(o.value, row as Row, i));
        if (v !== null && v < 0) throw new RangeError(`pie ${spec.id} has a negative value for category ${category}`);
        categories.push(category);
        values.push(v);
        from.push(i);
      });
      const at = categories.map((c) => {
        if (!all.has(c)) all.set(c, all.size);
        return all.get(c)!;
      });
      return { categories, values, at, from };
    });
    // A hidden slice hides its category in every ring, as its legend entry stands for all of them.
    const off = new Set(rings.flatMap((r, ring) => [...(specs[ring]!.hidden ?? [])].map((i) => r.at[i]!)));
    const listed = new Set<number>();
    return specs.map((spec, ring) => {
      const o = spec.options;
      const r = rings[ring]!;
      const legend: PlotLegendEntry[] = [];
      r.at.forEach((k, i) => {
        if (listed.has(k)) return;
        listed.add(k);
        const c = r.categories[i]!;
        legend.push({ text: typeof c === 'number' ? number.format(c) : c, fill: o.color ?? seriesColor(k), point: i });
      });
      const rowAt = r.at.flatMap((k, i) => (off.has(k) ? [] : [i]));
      const categories = rowAt.map((i) => r.categories[i]!);
      const values = rowAt.map((i) => r.values[i]!);
      const at = rowAt.map((i) => r.at[i]!);
      const names = categories.map((c) => (typeof c === 'number' ? number.format(c) : c));
      const colors = at.map((k) => o.color ?? seriesColor(k));
      const total = values.reduce<number>((sum, v) => sum + (v ?? 0), 0);
      return {
        spec,
        categories,
        names,
        at,
        rowAt,
        rows: rowAt.map((i) => r.from[i]!),
        values,
        colors,
        total,
        ring,
        rings: specs.length,
        legend,
        percent: (share: number) => percent.format(share),
        messages: { ...DEFAULT_PIE_MESSAGES, ...o.messages },
        plot: ctx.messages,
        drawn: new WeakMap(),
      };
    });
  },
  extent: () => null,
  draw(s, f) {
    return geometry(s, f).paths.flatMap((d, i) => (d.length === 0 ? [] : [{ kind: 'path' as const, d, fill: s.colors[i]!, stroke: SURFACE, strokeWidth: 1, item: { series: s.spec.slot, index: i } }]));
  },
  labels(s, f) {
    const how = s.spec.options.labels;
    if (!how) return [];
    const g = geometry(s, f);
    const min = s.spec.options.minLabelAngle ?? 10;
    const middle = (g.inner + g.outer) / 2;
    return s.values.flatMap((v, i): PlotText[] => {
      if (v === null || v <= 0 || v * g.scale < min || g.paths[i]!.length === 0) return [];
      const slice = { category: s.categories[i]!, value: v, share: v / s.total };
      const text = how === 'value' ? s.spec.format(v) : how === 'percent' ? s.percent(slice.share) : how === 'category' ? s.names[i]! : how(slice);
      const [a0, a1] = g.angles[i]!;
      const [x, y] = polar(g.cx, g.cy, middle, (a0 + a1) / 2);
      return text ? [{ kind: 'text', x, y, text, anchor: 'middle', baseline: 'central', fill: ink(f.color(s.colors[i]!)) }] : [];
    });
  },
  points(s, f): SeriesPoints {
    const g = geometry(s, f);
    const { spec, plot } = s;
    const text = (i: number): string[] => {
      const v = s.values[i]!;
      return v === null ? [plot.noValue, plot.noValue] : [spec.format(v), s.percent(v / s.total)];
    };
    const shape = (i: number): PathData => outline(g, i);
    return {
      // A series without a total draws nothing, so it reads as empty.
      length: s.total > 0 ? s.values.length : 0,
      head: [spec.label, s.messages.share],
      label: (i) => s.names[i]!,
      values: (i) => {
        const v = s.values[i]!;
        return v === null ? [null, null] : [v, v / s.total];
      },
      text,
      say: (i) => plot.point(spec.label, s.names[i]!, text(i)),
      box: (i) => bounds(g, i),
      shape,
      category: (i) => s.at[i]!,
      key: (i) => s.rowAt[i]!,
      item: (i) => s.rowAt[i]!,
      row: (i) => s.rows[i]!,
    };
  },
  legend: (s) => s.legend,
  describe(s) {
    const filled = s.values.filter((v) => v !== null).length;
    if (s.total === 0) return s.messages.describe(s.spec.label, 0, '', '', '');
    const top = s.values.reduce<number>((best, v, i) => ((v ?? -1) > (s.values[best] ?? -1) ? i : best), 0);
    return s.messages.describe(s.spec.label, filled, s.spec.format(s.total), s.names[top]!, s.percent(s.values[top]! / s.total));
  },
};

/**
 * Pie and donut slices: one per row, angles proportional to values over the span from `startAngle` to `endAngle`,
 * colored by category. Several pie series in one plot are rings, the first innermost, sharing category colors.
 */
export const pie = <R>(options: PieOptions<R>): Series<R> => series(PIE, options as unknown as PieOptions<Row>);
