import { numberOf, numeric, numericScale, read, series, type AxisInfo, type Box, type CartesianOptions, type Field, type Frame, type Kind, type Mark, type Series, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { bandColumns } from '../sample.ts';
import { DEFAULT_CANDLESTICK_MESSAGES, type CandlestickMessages } from './candlestick-messages.ts';

/** The four values of a candle, in table column order. */
export type CandlePart = 'start' | 'max' | 'min' | 'end';
const PARTS = ['start', 'max', 'min', 'end'] as const satisfies readonly CandlePart[];

export interface CandlestickOptions<R> extends Omit<CartesianOptions, 'format'> {
  /**
   * Each row's four values. A row with any of them not a finite number draws no candle. Throws RangeError for a start or
   * end outside min and max.
   */
  readonly start: Field<R, number>;
  readonly max: Field<R, number>;
  readonly min: Field<R, number>;
  readonly end: Field<R, number>;
  /** The body's width as a share of the category band, over 0 and at most 1. Default 0.6. */
  readonly width?: number;
  /** Value text in the table, announcements, and the image's name, told which of the four values it writes. */
  readonly format?: (value: number, part: CandlePart) => string;
  readonly messages?: Partial<CandlestickMessages>;
}

type Row = Record<string, unknown>;
/** A candle's values in `PARTS` order. */
type Candle = readonly [start: number, max: number, min: number, end: number];

interface CandleSeries {
  readonly spec: Spec<CandlestickOptions<Row>>;
  readonly x: AxisInfo;
  readonly y: AxisInfo;
  /** Category indices with a candle, in category order, and their candles. */
  readonly at: readonly number[];
  readonly candles: readonly Candle[];
  /** Each candle's row in the plot's `dataset`. */
  readonly rows: readonly number[];
  readonly low: number;
  readonly high: number;
  readonly width: number;
  readonly format: (value: number, part: CandlePart) => string;
  readonly messages: CandlestickMessages;
  readonly plot: PlotMessages;
}

const RISE = 'var(--fs-chart-rise,var(--fs-success,#008a17))';
const FALL = 'var(--fs-chart-fall,var(--fs-danger,#ec4647))';
const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#fff))';

const falls = (c: Candle): boolean => c[3] < c[0];

/** Where candle `i` of `s` is drawn: its centre x, its body's left x and width, and the px of its four values. */
function places(s: CandleSeries, f: Frame) {
  const xs = f.x(s.x.id);
  const ys = f.y(s.y.id);
  if (xs.type !== 'band' || !numericScale(ys)) throw new TypeError('candlestick axes changed after prepare');
  const body = xs.bandwidth * s.width;
  return (i: number) => {
    const mid = xs.map(s.x.categories[s.at[i]!]!)! + xs.bandwidth / 2;
    const [start, max, min, end] = s.candles[i]!.map((v) => ys.map(v)) as unknown as Candle;
    return { mid, left: mid - body / 2, body, start, max, min, end };
  };
}

const CANDLESTICK: Kind<CandlestickOptions<Row>, CandleSeries> = {
  name: 'candlestick',
  coords: 'cartesian',
  hit: 'shape',
  prepare: (specs, rows, ctx) =>
    specs.map((spec) => {
      const { options } = spec;
      const x = ctx.axis('x', options.x);
      const y = ctx.axis('y', options.y);
      if (x.scale !== 'band' || !numeric(y.scale)) throw new RangeError(`candlestick ${spec.id} needs a band x axis and a number y axis`);
      const width = options.width ?? 0.6;
      if (!(width > 0 && width <= 1)) throw new RangeError(`candlestick ${spec.id} width ${width} is not over 0 and at most 1`);
      const byCategory = new Array<Candle | null>(x.categories.length);
      const rowOf = new Array<number>(x.categories.length);
      rows.forEach((row, i) => {
        const c = x.category(i);
        if (c < 0) return;
        const name = x.text(x.categories[c]!);
        if (byCategory[c] !== undefined) throw new RangeError(`candlestick ${spec.id} has two rows for category ${name}`);
        rowOf[c] = i;
        const v = PARTS.map((p) => numberOf(read(options[p], row as Row, i)));
        if (v.includes(null)) {
          byCategory[c] = null;
          return;
        }
        const candle = v as unknown as Candle;
        const [start, max, min, end] = candle;
        if (!(min <= Math.min(start, end) && Math.max(start, end) <= max)) throw new RangeError(`candlestick ${spec.id} category ${name} has a start or end outside min and max`);
        byCategory[c] = candle;
      });
      const at: number[] = [];
      const candles: Candle[] = [];
      const from: number[] = [];
      let [low, high] = [Infinity, -Infinity];
      byCategory.forEach((candle, c) => {
        if (!candle) return;
        at.push(c);
        candles.push(candle);
        from.push(rowOf[c]!);
        [low, high] = [Math.min(low, candle[2]), Math.max(high, candle[1])];
      });
      // The container's default number format takes one argument and ignores the part; a consumer's takes both.
      const format = spec.format as (value: number, part: CandlePart) => string;
      return { spec, x, y, at, candles, rows: from, low, high, width, format, messages: { ...DEFAULT_CANDLESTICK_MESSAGES, ...ctx.parts?.candlestick, ...options.messages }, plot: ctx.messages };
    }),
  extent: (s, dir) => (dir === 'y' && s.candles.length > 0 ? { min: s.low, max: s.high } : null),
  draw(s, f) {
    const place = places(s, f);
    const item = (index: number) => ({ series: s.spec.slot, index });
    if (s.candles.length > 0 && place(0).body < 1) {
      // Bodies under a px wide: per px column, one rect from the lowest min to the highest max of the candles centred in
      // it, rising and falling candles apart so each keeps its color.
      const { x, width } = f.area;
      const columns = (down: boolean, fill: string): Mark[] => {
        const ps = s.candles.flatMap((c, i) => (falls(c) === down ? [place(i)] : []));
        const cols = bandColumns(ps.map((p) => p.mid - x), ps.map((p) => p.max), ps.map((p) => p.min), Math.max(1, Math.floor(width)));
        return cols.map((c) => ({ kind: 'rect', x: x + c.x, y: c.lo, width: 1, height: c.hi - c.lo, fill }));
      };
      return [...columns(false, RISE), ...columns(true, FALL)];
    }
    return s.candles.flatMap((c, i): Mark[] => {
      const p = place(i);
      const color = falls(c) ? FALL : RISE;
      // A body with equal start and end is still a 1 px line.
      const gap = Math.abs(p.start - p.end);
      const h = Math.max(1, gap);
      const top = Math.min(p.start, p.end) - (h - gap) / 2;
      return [
        { kind: 'line', x1: p.mid, y1: p.max, x2: p.mid, y2: p.min, stroke: color, strokeWidth: 1, item: item(i) },
        { kind: 'rect', x: p.left, y: top, width: p.body, height: h, fill: falls(c) ? FALL : SURFACE, stroke: color, strokeWidth: 1, item: item(i) },
      ];
    });
  },
  labels: () => [],
  points(s, f): SeriesPoints {
    const { spec, messages } = s;
    const place = places(s, f);
    const head = PARTS.map((p) => messages[p]);
    const label = (i: number): string => s.x.text(s.x.categories[s.at[i]!]!);
    const text = (i: number): string[] => PARTS.map((p, k) => s.format(s.candles[i]![k]!, p));
    return {
      length: s.candles.length,
      head,
      label,
      values: (i) => s.candles[i]!,
      text,
      say: (i) => s.plot.point(spec.label, label(i), text(i).map((t, k) => messages.value(head[k]!, t))),
      box: (i): Box => {
        const p = place(i);
        return { x: p.left, y: p.max, width: p.body, height: p.min - p.max };
      },
      category: (i) => s.at[i]!,
      key: (i) => s.at[i]!,
      row: (i) => s.rows[i]!,
    };
  },
  legend: (s) => [
    { text: s.messages.rise(s.spec.label), fill: RISE },
    { text: s.messages.fall(s.spec.label), fill: FALL },
  ],
  describe: (s) => {
    const n = s.candles.length;
    const f = (v: number | undefined, p: CandlePart): string => (v === undefined ? '' : s.format(v, p));
    return s.messages.describe(s.spec.label, n, f(s.candles[0]?.[0], 'start'), f(s.candles[n - 1]?.[3], 'end'), n ? f(s.low, 'min') : '', n ? f(s.high, 'max') : '');
  },
};

/**
 * Candles: one per category of a band x axis, a wick from min to max and a body from start to end. A rising candle (end
 * at or above start) has a hollow body in `--fs-chart-rise`, a falling one a filled body in `--fs-chart-fall`.
 */
export const candlestick = <R>(options: CandlestickOptions<R>): Series<R> =>
  // `format` takes the part as a second argument, which the container's `SeriesOptions` does not name.
  series(CANDLESTICK as unknown as Kind<CartesianOptions, unknown>, options as unknown as CartesianOptions);
