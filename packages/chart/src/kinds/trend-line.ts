import { series, type CartesianOptions, type Field, type Kind, type Series } from '../plot/draw.ts';
import { LINE, type LineOptions, type LineSeries } from './line.ts';
import type { LineMessages } from './line-messages.ts';

export interface TrendLineOptions<R> extends CartesianOptions {
  /** The values the line is worked out from: the `value` of the series it goes with. A value that is not a finite number is empty. */
  readonly value: Field<R, number>;
  /**
   * How many places in a row, the last one included, each point is the mean of: a moving average. A place is a category of
   * a band or point x axis, else a row in x order. Empty values in the window are left out of the mean. Default none: one
   * straight line, the least squares fit of all values.
   */
  readonly window?: number;
  /** Joins the points on either side of an empty value. Default false: the line breaks there. */
  readonly connectNulls?: boolean;
  readonly messages?: Partial<LineMessages>;
}

type Row = Record<string, unknown>;
type Options = TrendLineOptions<Row>;

/** The straight line through the values of `s` with the least squared distance. NaN with fewer than two x. */
function fit(s: LineSeries): (slot: number) => number {
  const n = s.at.length;
  // From the means, so wall times of 13 digits lose nothing when squared.
  let [mx, my, xy, xx] = [0, 0, 0, 0];
  for (const j of s.at) [mx, my] = [mx + s.keys[j]! / n, my + s.values[j]! / n];
  for (const j of s.at) [xy, xx] = [xy + (s.keys[j]! - mx) * (s.values[j]! - my), xx + (s.keys[j]! - mx) ** 2];
  return (j) => (xx === 0 ? Number.NaN : my + (xy / xx) * (s.keys[j]! - mx));
}

/** The mean of the values in the `window` slots up to each one; NaN before the first full window. */
// ponytail: adds each window up again, rows times window steps; keep a running sum if windows of thousands show up.
const mean = (s: LineSeries, window: number) => (j: number): number => {
  if (j < window - 1) return Number.NaN;
  let [sum, n] = [0, 0];
  for (let i = j - window + 1; i <= j; i++) if (!Number.isNaN(s.values[i]!)) [sum, n] = [sum + s.values[i]!, n + 1];
  return sum / n;
};

const TREND_LINE: Kind<Options, LineSeries> = {
  ...(LINE as unknown as Kind<Options, LineSeries>),
  name: 'trendLine',
  prepare(specs, rows, ctx) {
    const own = (list: typeof specs, value: (k: number) => LineOptions<Row>['value']) =>
      LINE.prepare(list.map((spec, k) => ({ ...spec, options: { ...spec.options, value: value(k), marks: false } })), rows, ctx);
    const values = own(specs, (k) => specs[k]!.options.value);
    const trends = values.map((s, k) => {
      const { window } = specs[k]!.options;
      if (window !== undefined && !(Number.isInteger(window) && window > 1)) throw new RangeError(`trendLine ${s.spec.id} window is not a whole number above 1: ${window}`);
      const of = window === undefined ? fit(s) : mean(s, window);
      const out = new Float64Array(rows.length).fill(Number.NaN);
      // A log axis has no place for a fit that falls to 0 or below.
      for (const j of s.at) if (s.y.scale !== 'log' || of(j) > 0) out[s.rows[j]!] = of(j);
      return out;
    });
    return own(specs, (k) => (_, i) => trends[k]![i]!);
  },
  draw: (s, f) => LINE.draw(s, f).map((m) => (m.kind === 'path' && !m.item ? { ...m, dash: [6, 4] } : m)),
  // Each point comes from several rows.
  points: (s, f) => ({ ...LINE.points(s, f), row: () => undefined }),
};

/**
 * A dashed line worked out from the values of another series: their straight trend, or with `window` their moving
 * average. It has a point wherever the values have one, its own legend entry, and its own table column.
 */
export const trendLine = <R>(options: TrendLineOptions<R>): Series<R> => series(TREND_LINE, options as unknown as Options);
