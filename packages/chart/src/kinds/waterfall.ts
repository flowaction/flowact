import { AXIS } from '../plot/axes.ts';
import { numberOf, read, series, type CartesianOptions, type Category, type Field, type Frame, type Kind, type Mark, type PlotLegendEntry, type PlotText, type Series, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { barLabel, type BarEnd } from './bar-label.ts';
import { BAR, geometry, OPPOSITE, type BarSeries, type Options } from './bar.ts';
import { DEFAULT_WATERFALL_MESSAGES, type WaterfallMessages } from './waterfall-messages.ts';

export interface WaterfallOptions<R> extends CartesianOptions {
  /** Each row's change, added to the sum of the categories before it in the band axis's order. A row whose value is not a finite number changes nothing and draws no bar. */
  readonly value: Field<R, number>;
  /** True for a row that shows the sum so far, from 0; its `value` is not read. */
  readonly total?: Field<R, boolean>;
  /** Colors of a change above 0, one below 0, and a total. Default `--fs-chart-rise`, `--fs-chart-fall`, and the series color. */
  readonly riseColor?: string;
  readonly fallColor?: string;
  /** Text past each bar's end: its change or its sum for a total, or a function's text of it. Default none. */
  readonly labels?: 'value' | ((value: number, category: Category) => string | null | undefined);
  /** Lines from each bar's end to the next bar. Default true. */
  readonly connectors?: boolean;
  /** px radius of each bar's corners. Default 0. */
  readonly radius?: number;
  /** px a bar is at least long, so a small change stays visible. Default 0. */
  readonly minSize?: number;
  readonly messages?: Partial<WaterfallMessages>;
}

type Row = Record<string, unknown>;

interface WaterfallSeries {
  readonly spec: Spec<WaterfallOptions<Row>>;
  /** The bars, as a range bar from the lower end to the higher. */
  readonly bars: BarSeries;
  /** Per bar: its change, null for a total, and the sum after it. */
  readonly steps: readonly { readonly change: number | null; readonly sum: number }[];
  readonly fills: readonly string[];
  readonly legend: readonly PlotLegendEntry[];
  readonly messages: WaterfallMessages;
  readonly plot: PlotMessages;
}

const RISE = 'var(--fs-chart-rise,var(--fs-success,#008a17))';
const FALL = 'var(--fs-chart-fall,var(--fs-danger,#ec4647))';

const down = (s: WaterfallSeries, i: number): boolean => (s.steps[i]!.change ?? s.steps[i]!.sum) < 0;

const WATERFALL: Kind<WaterfallOptions<Row>, WaterfallSeries> = {
  name: 'waterfall',
  coords: 'cartesian',
  hit: 'shape',
  prepare(specs, rows, ctx) {
    const read1 = specs.map((spec) => {
      const o = spec.options;
      const [x, y] = [ctx.axis('x', o.x), ctx.axis('y', o.y)];
      const band = y.scale === 'band' ? y : x;
      if (band.scale !== 'band') throw new RangeError(`waterfall ${spec.id} needs a band axis and a number axis`);
      const order = rows.map((_, i) => i).filter((i) => band.category(i) >= 0).sort((a, b) => band.category(a) - band.category(b));
      const steps = new Map<number, { change: number | null; sum: number; low: number; high: number }>();
      let sum = 0;
      let peak = 0;
      for (const i of order) {
        const row = rows[i] as Row;
        const before = sum;
        if (o.total && read(o.total, row, i) === true) {
          steps.set(i, { change: null, sum, low: Math.min(0, sum), high: Math.max(0, sum) });
          continue;
        }
        const change = numberOf(read(o.value, row, i));
        if (change === null) continue;
        sum += change;
        peak = Math.max(peak, Math.abs(change), Math.abs(sum));
        // Changes that cancel out leave a rest such as -2.8e-17, which would read as -0.
        if (Math.abs(sum) < peak * 1e-12) sum = 0;
        steps.set(i, { change, sum, low: Math.min(before, sum), high: Math.max(before, sum) });
      }
      return { spec, steps };
    });
    const bars = BAR.prepare(
      read1.map(({ spec, steps }): Spec<Options> => {
        const { x, y, radius, minSize } = spec.options;
        return { ...spec, options: { ...(x !== undefined && { x }), ...(y !== undefined && { y }), radius: radius ?? 0, minSize: minSize ?? 0, start: (_, i) => steps.get(i)?.low, end: (_, i) => steps.get(i)?.high } };
      }),
      rows,
      ctx,
    );
    return read1.map(({ spec, steps: all }, k): WaterfallSeries => {
      const o = spec.options;
      const messages = { ...DEFAULT_WATERFALL_MESSAGES, ...ctx.parts?.waterfall, ...o.messages };
      const steps = bars[k]!.rows.map((i) => all.get(i)!);
      const [rise, fall] = [o.riseColor ?? RISE, o.fallColor ?? FALL];
      const entries = [
        [messages.rise, rise, steps.some((s) => s.change !== null && s.change >= 0)],
        [messages.fall, fall, steps.some((s) => s.change !== null && s.change < 0)],
        [messages.total, spec.color, steps.some((s) => s.change === null)],
      ] as const;
      return {
        spec,
        bars: bars[k]!,
        steps,
        fills: steps.map((s) => (s.change === null ? spec.color : s.change < 0 ? fall : rise)),
        legend: entries.flatMap(([text, fill, used]) => (used ? [{ text, fill, fixed: true as const }] : [])),
        messages,
        plot: ctx.messages,
      };
    });
  },
  extent: (s, dir) => BAR.extent(s.bars, dir),
  draw(s, f) {
    const marks: Mark[] = BAR.draw(s.bars, f).map((m) => (m.item && m.kind !== 'text' ? ({ ...m, fill: s.fills[m.item.index]! } as Mark) : m));
    const g = geometry(s.bars, f);
    if (s.spec.options.connectors === false || g.width < 1) return marks;
    for (let i = 1; i < s.steps.length; i++) {
      const { sum } = s.steps[i - 1]!;
      const [a, b] = [g.span(i - 1, sum, sum).box, g.span(i, sum, sum).box];
      marks.push(s.bars.horizontal ? { kind: 'line', x1: a.x, y1: a.y + a.height, x2: b.x, y2: b.y, stroke: AXIS } : { kind: 'line', x1: a.x + a.width, y1: a.y, x2: b.x, y2: b.y, stroke: AXIS });
    }
    return marks;
  },
  labels(s, f) {
    const { labels } = s.spec.options;
    const g = geometry(s.bars, f);
    if (!labels || g.width < 1) return [];
    return s.steps.flatMap(({ change, sum }, i): PlotText[] => {
      const v = change ?? sum;
      const text = typeof labels === 'function' ? labels(v, s.bars.band.categories[s.bars.at[i]!]!) : s.spec.format(v);
      const end: BarEnd = down(s, i) ? OPPOSITE[g.end(i)] : g.end(i);
      const label = text && barLabel(text, f.measure(text), g.box(i), end, 'outside', f.area);
      return label ? [label] : [];
    });
  },
  points(s, f): SeriesPoints {
    const { spec, messages, plot } = s;
    const change = (i: number): string | null => (s.steps[i]!.change === null ? null : spec.format(s.steps[i]!.change!));
    const own = BAR.points(s.bars, f);
    return {
      ...own,
      head: [messages.change, messages.sum],
      values: (i) => [s.steps[i]!.change, s.steps[i]!.sum],
      text: (i) => [change(i) ?? plot.noValue, spec.format(s.steps[i]!.sum)],
      say: (i) => plot.point(spec.label, own.label(i), [messages.say(change(i), spec.format(s.steps[i]!.sum))]),
    };
  },
  legend: (s) => s.legend,
  describe(s) {
    const first = s.steps[0];
    const f = (v: number | undefined): string => (v === undefined ? '' : s.spec.format(v));
    return s.messages.describe(s.spec.label, s.steps.length, f(first && first.sum - (first.change ?? 0)), f(s.steps.at(-1)?.sum));
  },
};

/**
 * A waterfall: a bar per category from the sum before it to the sum after it, so each change stands where the last one
 * ended. Rows marked `total` stand on 0. On a band x axis the bars stand up; on a band y axis they run along x.
 */
export const waterfall = <R>(options: WaterfallOptions<R>): Series<R> => series(WATERFALL, options as unknown as WaterfallOptions<Row>);
