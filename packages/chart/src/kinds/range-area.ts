import { numberOf, read, series, type CartesianOptions, type Field, type Kind, type Mark, type PathData, type Series, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { curvePath, type LineCurve } from './line-curve.ts';
import { areaOf, geometry, LINE, type LineOptions, type LineSeries } from './line.ts';
import { DEFAULT_RANGE_AREA_MESSAGES, type RangeAreaMessages } from './range-area-messages.ts';

export interface RangeAreaOptions<R> extends CartesianOptions {
  /** Each row's two ends, at the x a line has it. The smaller one is the low end whichever field holds it. A row without both is empty. */
  readonly low: Field<R, number>;
  readonly high: Field<R, number>;
  /** How both edges run between points. Default `linear`. */
  readonly curve?: LineCurve;
  /** Joins the ranges on either side of an empty one. Default false: the band breaks there. */
  readonly connectNulls?: boolean;
  readonly messages?: Partial<RangeAreaMessages>;
}

type Row = Record<string, unknown>;

interface RangeSeries {
  readonly spec: Spec<RangeAreaOptions<Row>>;
  /** The band as a line at its high end whose stack ends at its low end. */
  readonly line: LineSeries;
  readonly lows: Float64Array;
  readonly highs: Float64Array;
  readonly messages: RangeAreaMessages;
  readonly plot: PlotMessages;
}

const RANGE_AREA: Kind<RangeAreaOptions<Row>, RangeSeries> = {
  name: 'rangeArea',
  coords: 'cartesian',
  hit: 'x',
  prepare(specs, rows, ctx) {
    const ends = ({ options: o }: Spec<RangeAreaOptions<Row>>, row: Row, i: number): readonly [number, number] | null => {
      const [a, b] = [numberOf(read(o.low, row, i)), numberOf(read(o.high, row, i))];
      return a === null || b === null ? null : [Math.min(a, b), Math.max(a, b)];
    };
    const lines = LINE.prepare(
      specs.map((spec): Spec<LineOptions<Row>> => {
        const { x, y, curve, connectNulls } = spec.options;
        return { ...spec, options: { ...(x !== undefined && { x }), ...(y !== undefined && { y }), ...(curve !== undefined && { curve }), ...(connectNulls !== undefined && { connectNulls }), area: true, value: (row, i) => ends(spec, row, i)?.[1] } };
      }),
      rows,
      ctx,
    );
    return specs.map((spec, k): RangeSeries => {
      const line = lines[k]!;
      const lows = Float64Array.from(line.rows, (r) => (r < 0 ? Number.NaN : (ends(spec, rows[r] as Row, r)?.[0] ?? Number.NaN)));
      return { spec, line: { ...line, bases: lows, ranged: true }, lows, highs: line.values, messages: { ...DEFAULT_RANGE_AREA_MESSAGES, ...ctx.parts?.rangeArea, ...spec.options.messages }, plot: ctx.messages };
    });
  },
  extent(s, dir) {
    const own = LINE.extent(s.line, dir);
    // A log axis leaves a line's base out of its domain, and this base is a value.
    return own && dir === 'y' ? { min: s.line.at.reduce((m, j) => Math.min(m, s.lows[j]!), own.min), max: own.max } : own;
  },
  draw(s, f) {
    const g = geometry(s.line, f);
    const edges = g.runs.flatMap((r) => {
      const [x, high, low] = [r.xs[0]!, r.ys[0]!, r.bs![0]!];
      // A range on its own between empty ones has no width to fill.
      return r.xs.length === 1 ? ['M', x, high, 'L', x, low] : [...curvePath(g.curve, r.xs, r.ys), ...curvePath(g.curve, r.xs, r.bs!)];
    }) as PathData;
    const marks: Mark[] = [...areaOf(s.line, f)];
    if (edges.length > 0) marks.push({ kind: 'path', d: edges, stroke: s.spec.color, strokeWidth: 1 });
    return marks;
  },
  labels: () => [],
  points(s, f): SeriesPoints {
    const own = LINE.points(s.line, f);
    const values = (i: number): [number, number] => {
      const j = s.line.at[i]!;
      return [s.lows[j]!, s.highs[j]!];
    };
    const text = (i: number): string[] => values(i).map(s.spec.format);
    return { ...own, head: [s.messages.low, s.messages.high], values, text, say: (i) => s.plot.point(s.spec.label, own.label(i), [s.messages.range(...(text(i) as [string, string]))]) };
  },
  legend: (s) => [{ text: s.spec.label, fill: s.spec.color }],
  describe(s) {
    const n = s.line.at.length;
    const low = s.line.at.reduce((m, j) => Math.min(m, s.lows[j]!), Infinity);
    return s.messages.describe(s.spec.label, n, n === 0 ? '' : s.spec.format(low), n === 0 ? '' : s.spec.format(s.line.max));
  },
};

/**
 * A band between a low and a high value, on the axes a line takes: one range per category of a band or point x axis, or
 * per row at its x on a number or time x axis. Listed before a line, it is drawn behind it.
 */
export const rangeArea = <R>(options: RangeAreaOptions<R>): Series<R> => series(RANGE_AREA, options as unknown as RangeAreaOptions<Row>);
