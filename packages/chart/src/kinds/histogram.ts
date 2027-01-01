import { numberOf, numeric, numericScale, read, series, type AxisInfo, type Field, type Frame, type Kind, type Series, type SeriesPoints, type Spec } from '../plot/draw.ts';
import { bandScale } from '../plot/scale.ts';
import { linearTicks } from '../plot/ticks.ts';
import { BAR, type BarOptions, type BarSeries, type Options as BarSpec } from './bar.ts';
import { DEFAULT_HISTOGRAM_MESSAGES, type HistogramMessages } from './histogram-messages.ts';

export interface HistogramOptions<R> extends Pick<BarOptions<R>, 'id' | 'label' | 'color' | 'format' | 'x' | 'y' | 'stack' | 'labelPlacement' | 'radius' | 'minSize'> {
  /** The number each row puts in a bin. A value that is not a finite number is not counted. */
  readonly value: Field<R, number>;
  /**
   * About how many bins: each is 1, 2, or 5 times a power of ten wide, so their edges are short numbers. Not with
   * `binWidth`. Default by how many values there are.
   */
  readonly bins?: number;
  /** How wide each bin is; the edges are multiples of it. Not with `bins`. */
  readonly binWidth?: number;
  /** Each bin's count past its bar's end, or a function's text of it (none for null, undefined, or ''). Default none. */
  readonly labels?: 'value' | ((count: number) => string | null | undefined);
  readonly messages?: Partial<HistogramMessages>;
}

type Row = Record<string, unknown>;
type Options = HistogramOptions<Row>;

interface Bins {
  /** One more than there are bins, low to high. */
  readonly edges: readonly number[];
  /** The bin of a value between the first edge and the last. */
  of(value: number): number;
}

interface HistogramSeries {
  readonly spec: Spec<Options>;
  /** The counts as bars on a band axis whose categories are the bins' places. */
  readonly bars: BarSeries;
  readonly x: AxisInfo;
  readonly edges: readonly number[];
  readonly counts: readonly number[];
  readonly messages: HistogramMessages;
}

/** As many as a duration histogram: each bin is one rect. */
const MAX_BINS = 10_000;

/** Bins of one width over `values`, which are not empty: `width` wide, or about `count` of them. */
export function binsOf(values: readonly number[], count: number | undefined, width: number | undefined): Bins {
  let [min, max, whole] = [Infinity, -Infinity, true];
  for (const v of values) [min, max, whole] = [Math.min(min, v), Math.max(max, v), whole && Number.isInteger(v)];
  const nice = (): number => {
    if (min === max) return 1;
    const most = count ?? Math.ceil(Math.log2(values.length)) + 1;
    // Two ticks give the step. A span within one step has one tick or none, and its step is the span's own size.
    const [a, b] = linearTicks(min, max, Math.max(2, most));
    const step = a === undefined || b === undefined ? max - min : Number((b - a).toPrecision(12));
    // Whole numbers never fall between two whole numbers: a narrower bin would stand empty.
    return whole ? Math.max(1, step) : step;
  };
  const step = width ?? nice();
  const edge = (i: number): number => Number.parseFloat((i * step).toPrecision(15));
  // The division may fall on the other side of an edge as written (0.3 / 0.1 is under 3).
  const place = (v: number): number => {
    const i = Math.floor(v / step);
    return edge(i + 1) <= v ? i + 1 : edge(i) > v ? i - 1 : i;
  };
  const [first, last] = [place(min), place(max)];
  const n = last - first + 1;
  if (!(n <= MAX_BINS)) throw new RangeError(`bins ${step} wide from ${min} to ${max} are ${n}, more than ${MAX_BINS}`);
  return { edges: Array.from({ length: n + 1 }, (_, i) => edge(first + i)), of: (v) => place(v) - first };
}

/** Where the bars draw: a band per bin between its edges on the number axis, 1 px apart. */
function bandFrame(s: HistogramSeries, f: Frame): Frame {
  const xs = f.x(s.x.id);
  if (!numericScale(xs)) throw new TypeError('histogram axes changed after prepare');
  const domain = s.counts.map((_, i) => i);
  const [a, b] = [xs.map(s.edges[0] ?? 0), xs.map(s.edges.at(-1) ?? 1)];
  const step = (b - a) / Math.max(1, domain.length);
  const gap = Math.min(0.2, 1 / Math.max(1, Math.abs(step)));
  // `bandScale` keeps one gap before the first band: half of it goes out of the first bin.
  const start = a - (step * gap) / 2;
  const scale = bandScale({ domain, range: [start, start + step * (domain.length + gap)], gap });
  return { ...f, x: () => scale };
}

const HISTOGRAM: Kind<Options, HistogramSeries> = {
  name: 'histogram',
  coords: 'cartesian',
  hit: 'shape',
  prepare(specs, rows, ctx) {
    const read1 = specs.map((spec) => {
      const { value, bins, binWidth, x, y } = spec.options;
      if (ctx.axis('x', x).scale !== 'linear') throw new RangeError(`histogram ${spec.id} needs a linear x axis`);
      if (!numeric(ctx.axis('y', y).scale)) throw new RangeError(`histogram ${spec.id} needs a number y axis`);
      if (bins !== undefined && binWidth !== undefined) throw new RangeError(`histogram ${spec.id} takes bins or binWidth, not both`);
      if (bins !== undefined && !(Number.isInteger(bins) && bins > 0)) throw new RangeError(`histogram ${spec.id} bins is not a whole number above 0: ${bins}`);
      if (binWidth !== undefined && !(Number.isFinite(binWidth) && binWidth > 0)) throw new RangeError(`histogram ${spec.id} binWidth is not a finite number above 0: ${binWidth}`);
      return { spec, x: ctx.axis('x', x), values: rows.flatMap((row, i) => numberOf(read(value, row as Row, i)) ?? []) };
    });
    const out: HistogramSeries[] = [];
    // Histograms on one x axis share their bins, so their bars compare. The first one's option sets them.
    for (const axis of new Set(read1.map((r) => r.x))) {
      const mine = read1.filter((r) => r.x === axis);
      const { bins, binWidth } = (mine.find(({ spec: { options: o } }) => o.bins !== undefined || o.binWidth !== undefined) ?? mine[0]!).spec.options;
      for (const { spec: { id, options: o } } of mine) {
        if ((o.bins ?? bins) !== bins || (o.binWidth ?? binWidth) !== binWidth) throw new RangeError(`histogram ${id} gives other bins than the histogram before it on x axis ${axis.id}`);
      }
      const all = mine.flatMap((r) => r.values);
      const { edges, of } = all.length > 0 ? binsOf(all, bins, binWidth) : { edges: [], of: () => 0 };
      const places = Array.from({ length: Math.max(0, edges.length - 1) }, (_, i) => i);
      const counts = mine.map(({ values }) => {
        const n = places.map(() => 0);
        for (const v of values) n[of(v)]!++;
        return values.length > 0 ? n : [];
      });
      const msgs = mine.map(({ spec }): HistogramMessages => ({ ...DEFAULT_HISTOGRAM_MESSAGES, ...ctx.parts?.histogram, ...spec.options.messages }));
      const band: AxisInfo = { ...axis, scale: 'band', categories: places, category: (i) => i, text: (i) => msgs[0]!.range(axis.text(edges[i as number]!), axis.text(edges[(i as number) + 1]!)) };
      const bars = BAR.prepare(
        mine.map(({ spec }, k): Spec<BarSpec> => {
          const { value: _v, bins: _b, binWidth: _w, messages: _m, labels, labelPlacement, ...rest } = spec.options;
          return { ...spec, options: { ...rest, value: (_, i) => counts[k]![i], ...(labels && { labels }), labelPlacement: labelPlacement ?? 'outside' } };
        }),
        places,
        { ...ctx, axis: (dir, id) => (dir === 'x' ? band : ctx.axis(dir, id)) },
      );
      mine.forEach(({ spec, x }, k) => (out[specs.indexOf(spec)] = { spec, bars: bars[k]!, x, edges, counts: counts[k]!, messages: msgs[k]! }));
    }
    return out;
  },
  extent: (s, dir) => (dir === 'y' ? BAR.extent(s.bars, 'y') : s.counts.length > 0 ? { min: s.edges[0]!, max: s.edges.at(-1)! } : null),
  draw: (s, f) => BAR.draw(s.bars, bandFrame(s, f)),
  labels: (s, f) => BAR.labels(s.bars, bandFrame(s, f)),
  // No row: a bin counts several.
  points: (s, f): SeriesPoints => ({ ...BAR.points(s.bars, bandFrame(s, f)), row: () => undefined }),
  tables(s) {
    const text = (i: number): string => s.bars.band.text(i);
    return s.counts.length === 0 ? [] : [{ caption: s.spec.label, rows: { head: [s.x.label ?? s.messages.bin, s.spec.label], length: s.counts.length, row: (i) => [text(i), s.spec.format(s.counts[i]!)] }, values: (i) => [text(i), s.counts[i]!] }];
  },
  legend: (s) => s.bars.legend,
  describe(s) {
    const edge = (i: number): string => (s.counts.length > 0 ? s.x.text(s.edges.at(i)!) : '');
    let most = 0;
    s.counts.forEach((c, i) => (most = c > s.counts[most]! ? i : most));
    return s.messages.describe(s.spec.label, s.counts.reduce((a, c) => a + c, 0), s.counts.length, edge(0), edge(-1), { from: edge(most), to: edge(most + 1), count: s.counts.length > 0 ? s.spec.format(s.counts[most]!) : '' });
  },
};

/**
 * How many rows have a value in each bin: bars side by side over a linear x axis, from edge to edge. Histograms on one x
 * axis share their bins. For lengths of time between two dates, `createChart` has `kind: 'durations'`.
 */
export const histogram = <R>(options: HistogramOptions<R>): Series<R> => series(HISTOGRAM, options as unknown as Options);
