import { numberOf, read, series, type CartesianOptions, type Extent, type Field, type Kind, type Mark, type PrepareContext, type Series, type SeriesPoints, type Spec, type Table } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { BAR, geometry, type BarSeries, type Options } from './bar.ts';
import { DEFAULT_BOX_PLOT_MESSAGES, type BoxPlotMessages } from './box-plot-messages.ts';

interface BoxPlotBase extends CartesianOptions {
  readonly messages?: Partial<BoxPlotMessages>;
}

/** Five numbers the app has: one row per category. */
export interface BoxPlotSummary<R> {
  /** The ends of the whiskers. */
  readonly low: Field<R, number>;
  readonly high: Field<R, number>;
  /** The ends of the box. */
  readonly q1: Field<R, number>;
  readonly q3: Field<R, number>;
  /** The line in the box. */
  readonly median: Field<R, number>;
  /** Values past the whiskers, each drawn as a point. */
  readonly outliers?: Field<R, readonly number[]>;
  readonly values?: undefined;
}

/** Raw values the box plot works the five numbers out from. */
export interface BoxPlotValues<R> {
  /** Each row's value, or a list of them. The values of every row of a category make its box. */
  readonly values: Field<R, number | readonly number[]>;
  readonly low?: undefined;
  readonly high?: undefined;
  readonly q1?: undefined;
  readonly q3?: undefined;
  readonly median?: undefined;
  readonly outliers?: undefined;
}

export type BoxPlotOptions<R> = BoxPlotBase & (BoxPlotSummary<R> | BoxPlotValues<R>);

type Row = Record<string, unknown>;
const PARTS = ['low', 'q1', 'median', 'q3', 'high'] as const;

/** One box: its five numbers from low to high, and the values past them in order. */
export interface Five {
  readonly five: readonly [low: number, q1: number, median: number, q3: number, high: number];
  readonly outliers: readonly number[];
}

interface BoxSeries {
  readonly spec: Spec<BoxPlotOptions<Row>>;
  /** The boxes' places, as a range bar from the lowest value of a box to its highest, its outliers among them. */
  readonly bars: BarSeries;
  readonly boxes: readonly Five[];
  /** Each box's row in the plot's `dataset`; undefined for one made from several. */
  readonly rows: readonly (number | undefined)[];
  /** A count of outliers as text. */
  readonly count: (n: number) => string;
  readonly messages: BoxPlotMessages;
  readonly plot: PlotMessages;
}

const SURFACE = 'var(--fs-chart-surface,var(--fs-bg,#fff))';
/** The share of the slot the caps of the whiskers take, and an outlier's px radius. */
const CAP = 0.5;
const DOT = 3;
/** How far past the box, in heights of the box, a value is still within a whisker's reach. */
const REACH = 1.5;

const sorted = (values: readonly number[]): number[] => [...values].sort((a, b) => a - b);

/**
 * The box of `values`, at least one finite number. A quartile is the value at `(n - 1) * p` of the sorted values, counted
 * from 0 and taken in a straight line between the two beside it: the rule of a spreadsheet's `QUARTILE.INC`. A whisker
 * ends at the last value within 1.5 heights of the box from it, and every value past that is an outlier.
 */
export function boxOf(values: readonly number[]): Five {
  const v = sorted(values);
  const at = (p: number): number => {
    const k = (v.length - 1) * p;
    const [a, b] = [v[Math.floor(k)]!, v[Math.ceil(k)]!];
    return a + (b - a) * (k - Math.floor(k));
  };
  const [q1, median, q3] = [at(0.25), at(0.5), at(0.75)];
  const reach = (q3 - q1) * REACH;
  const near = v.filter((x) => x >= q1 - reach && x <= q3 + reach);
  // A quartile between two values can lie past the last value in reach; the whisker then ends at the box.
  return { five: [Math.min(near[0] ?? q1, q1), q1, median, q3, Math.max(near.at(-1) ?? q3, q3)], outliers: v.filter((x) => x < q1 - reach || x > q3 + reach) };
}

const numbers = (v: unknown): number[] => (Array.isArray(v) ? v : [v]).filter((x) => numberOf(x) !== null);

/** The boxes of one series by category, and the rows they came from. */
function readBoxes(spec: Spec<BoxPlotOptions<Row>>, rows: readonly unknown[], ctx: PrepareContext): Map<number, { box: Five; row: number | undefined }> {
  const o = spec.options;
  const [x, y] = [ctx.axis('x', o.x), ctx.axis('y', o.y)];
  const band = y.scale === 'band' ? y : x;
  if (band.scale !== 'band') throw new RangeError(`boxPlot ${spec.id} needs a band axis and a number axis`);
  const from = new Map<number, number[]>();
  rows.forEach((_, i) => {
    const c = band.category(i);
    const at = from.get(c);
    if (at) at.push(i);
    else if (c >= 0) from.set(c, [i]);
  });
  const out = new Map<number, { box: Five; row: number | undefined }>();
  for (const [c, at] of from) {
    const row = at.length === 1 ? at[0] : undefined;
    if (o.values !== undefined) {
      const values = at.flatMap((i) => numbers(read(o.values, rows[i] as Row, i)));
      if (values.length > 0) out.set(c, { box: boxOf(values), row });
      continue;
    }
    if (row === undefined) throw new RangeError(`boxPlot ${spec.id} has two rows for category ${band.text(band.categories[c]!)}`);
    const five = PARTS.map((part) => numberOf(read(o[part], rows[row] as Row, row)));
    if (five.includes(null)) continue;
    // In order, so numbers given the wrong way round still make a box.
    out.set(c, { box: { five: sorted(five as number[]) as unknown as Five['five'], outliers: o.outliers === undefined ? [] : sorted(numbers(read(o.outliers, rows[row] as Row, row))) }, row });
  }
  return out;
}

const least = ({ five, outliers }: Five): number => Math.min(five[0], outliers[0] ?? five[0]);
const most = ({ five, outliers }: Five): number => Math.max(five[4], outliers.at(-1) ?? five[4]);

const BOX: Kind<BoxPlotOptions<Row>, BoxSeries> = {
  name: 'boxPlot',
  coords: 'cartesian',
  hit: 'shape',
  prepare(specs, rows, ctx) {
    const found = specs.map((spec) => readBoxes(spec, rows, ctx));
    // The bars read a row per category, whatever number of rows made its box.
    const perCategory: PrepareContext = {
      ...ctx,
      axis(dir, id) {
        const info = ctx.axis(dir, id);
        return { ...info, category: (c) => (c < info.categories.length ? c : -1) };
      },
    };
    const length = found.reduce((n, boxes) => [...boxes.keys()].reduce((m, c) => Math.max(m, c + 1), n), 0);
    const bars = BAR.prepare(
      specs.map((spec, k): Spec<Options> => {
        const { x, y } = spec.options;
        const of = (c: number): Five | undefined => found[k]!.get(c)?.box;
        return { ...spec, options: { ...(x !== undefined && { x }), ...(y !== undefined && { y }), start: (_, c) => of(c) && least(of(c)!), end: (_, c) => of(c) && most(of(c)!) } };
      }),
      Array.from({ length }),
      perCategory,
    );
    const whole = new Intl.NumberFormat(ctx.locale);
    return specs.map((spec, k): BoxSeries => {
      const mine = bars[k]!.rows.map((c) => found[k]!.get(c)!);
      return { spec, bars: bars[k]!, boxes: mine.map((m) => m.box), rows: mine.map((m) => m.row), count: (n) => whole.format(n), messages: { ...DEFAULT_BOX_PLOT_MESSAGES, ...ctx.parts?.boxPlot, ...spec.options.messages }, plot: ctx.messages };
    });
  },
  extent: (s, dir): Extent | null => BAR.extent(s.bars, dir),
  draw(s, f) {
    const g = geometry(s.bars, f);
    if (g.width < 1) return BAR.draw(s.bars, f);
    const { color: stroke, slot } = s.spec;
    return s.boxes.flatMap(({ five: [low, q1, median, q3, high], outliers }, index): Mark[] => {
      const item = { series: slot, index };
      /** A line across the slot at `v`, `share` of it long. */
      const across = (v: number, share: number, strokeWidth: number): Mark => {
        const b = g.span(index, v, v).box;
        const pad = (g.width * (1 - share)) / 2;
        return s.bars.horizontal ? { kind: 'line', x1: b.x, y1: b.y + pad, x2: b.x, y2: b.y + b.height - pad, stroke, strokeWidth, item } : { kind: 'line', x1: b.x + pad, y1: b.y, x2: b.x + b.width - pad, y2: b.y, stroke, strokeWidth, item };
      };
      const whisker = (a: number, b: number): Mark[] => {
        if (a === b) return [];
        const { x, y, width, height } = g.span(index, a, b).box;
        const [cx, cy] = [x + width / 2, y + height / 2];
        return [s.bars.horizontal ? { kind: 'line', x1: x, y1: cy, x2: x + width, y2: cy, stroke, item } : { kind: 'line', x1: cx, y1: y, x2: cx, y2: y + height, stroke, item }, across(a, CAP, 1)];
      };
      return [
        ...whisker(low, q1),
        ...whisker(high, q3),
        { kind: 'rect', ...g.span(index, q1, q3).box, fill: SURFACE, stroke, strokeWidth: 1.5, item },
        across(median, 1, 3),
        ...outliers.map((v): Mark => {
          const b = g.span(index, v, v).box;
          return { kind: 'circle', cx: b.x + b.width / 2, cy: b.y + b.height / 2, r: DOT, fill: SURFACE, stroke, strokeWidth: 1.5, item };
        }),
      ];
    });
  },
  labels: () => [],
  points(s, f): SeriesPoints {
    const { spec, messages, plot, boxes } = s;
    const own = BAR.points(s.bars, f);
    return {
      ...own,
      head: [...PARTS.map((part) => messages[part]), messages.outliers],
      values: (i) => [...boxes[i]!.five, boxes[i]!.outliers.length],
      text: (i) => textOf(s, i),
      say(i) {
        const [low, q1, median, q3, high] = boxes[i]!.five.map(spec.format) as [string, string, string, string, string];
        return plot.point(spec.label, own.label(i), [messages.say({ low, q1, median, q3, high, outliers: boxes[i]!.outliers.map(spec.format) })]);
      },
      row: (i) => s.rows[i],
    };
  },
  tables(s): Table[] {
    const { band } = s.bars;
    const first = band.label ?? s.plot.category;
    const category = (i: number) => band.categories[s.bars.at[i]!]!;
    const out = s.boxes.flatMap(({ outliers }, i) => outliers.map((v) => [i, v] as const));
    return [
      {
        caption: s.spec.label,
        rows: { head: [first, ...PARTS.map((part) => s.messages[part]), s.messages.outliers], length: s.boxes.length, row: (i) => [band.text(category(i)), ...textOf(s, i)] },
        values: (i) => [category(i), ...s.boxes[i]!.five, s.boxes[i]!.outliers.length],
      },
      ...(out.length === 0
        ? []
        : [
            {
              caption: s.messages.outliersOf(s.spec.label),
              rows: { head: [first, s.spec.label], length: out.length, row: (k: number) => [band.text(category(out[k]![0])), s.spec.format(out[k]![1])] },
              values: (k: number) => [category(out[k]![0]), out[k]![1]],
            },
          ]),
    ];
  },
  legend: (s) => [{ text: s.spec.label, fill: s.spec.color }],
  describe(s) {
    const medians = sorted(s.boxes.map((b) => b.five[2]));
    const f = (v: number | undefined): string => (v === undefined ? '' : s.spec.format(v));
    return s.messages.describe(s.spec.label, medians.length, f(medians[0]), f(medians.at(-1)));
  },
};

/** Box `i`'s cells: its five numbers, and how many outliers it has. */
const textOf = (s: BoxSeries, i: number): string[] => [...s.boxes[i]!.five.map(s.spec.format), s.count(s.boxes[i]!.outliers.length)];

/**
 * Box plots: per category of a band axis a box from the lower quartile to the upper with a line at the median, whiskers
 * to the low and high ends, and a point per outlier. From five numbers the app has, or worked out from raw `values`. On a
 * band x axis the boxes stand up; on a band y axis they lie along x.
 */
export const boxPlot = <R>(options: BoxPlotOptions<R>): Series<R> => series(BOX, options as unknown as BoxPlotOptions<Row>);
