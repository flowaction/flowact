import { AXIS, RULE, TEXT } from '../plot/axes.ts';
import { numberOf, read, series, type Box, type CartesianOptions, type Extent, type Field, type Kind, type Mark, type PlotLegendEntry, type Series, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { BAR, geometry, type BarSeries, type Options } from './bar.ts';
import { DEFAULT_BULLET_MESSAGES, type BulletMessages } from './bullet-messages.ts';

/** One of the grades behind a bullet's bar, such as poor, fair, and good. */
export interface BulletRange<R> {
  /** Where the grade ends. It starts where the one before it ends, the first at 0. */
  readonly to: Field<R, number>;
  /** In the legend and the table head. */
  readonly label: string;
  /** Default a grey of the theme, lighter with each grade. */
  readonly color?: string;
}

export interface BulletOptions<R> extends CartesianOptions {
  /** Each row's value, a bar from 0. A row whose value is not a finite number draws nothing. */
  readonly value: Field<R, number>;
  /** Each row's target, a line across the bar. */
  readonly target?: Field<R, number>;
  /** The grades behind the bar, from the lowest up. */
  readonly ranges?: readonly BulletRange<R>[];
  readonly messages?: Partial<BulletMessages>;
}

type Row = Record<string, unknown>;

interface BulletSeries {
  readonly spec: Spec<BulletOptions<Row>>;
  readonly bars: BarSeries;
  /** Per bar: its value, its target, and where each of its grades ends. */
  readonly values: readonly number[];
  readonly targets: readonly (number | null)[];
  readonly grades: readonly (readonly (number | null)[])[];
  readonly extent: Extent | null;
  readonly messages: BulletMessages;
  readonly plot: PlotMessages;
}

/** The share of the band the bar takes, and the target's line. */
const BAR_SHARE = 0.4;
const TARGET_SHARE = 0.7;

/** The default grades, darkest at the low end. Fewer than three take the lightest of them. */
const GRADES = [AXIS, RULE, 'var(--fs-chart-grade,var(--fs-muted,#f1f5f9))'];
const fillOf = (range: BulletRange<Row>, k: number, n: number): string => range.color ?? GRADES[Math.max(0, GRADES.length - n + k)] ?? GRADES[2]!;

const BULLET: Kind<BulletOptions<Row>, BulletSeries> = {
  name: 'bullet',
  coords: 'cartesian',
  hit: 'shape',
  prepare(specs, rows, ctx) {
    const bars = BAR.prepare(
      specs.map((spec): Spec<Options> => {
        const { x, y, value } = spec.options;
        return { ...spec, options: { ...(x !== undefined && { x }), ...(y !== undefined && { y }), value } };
      }),
      rows,
      ctx,
    );
    return specs.map((spec, k): BulletSeries => {
      const { target, ranges = [], messages } = spec.options;
      const of = bars[k]!.rows;
      const at = (field: Field<Row, number>, i: number): number | null => numberOf(read(field, rows[i] as Row, i));
      const values = bars[k]!.cells.map((c) => c[0]!);
      const targets = of.map((i) => (target === undefined ? null : at(target, i)));
      const grades = of.map((i) => ranges.map((range) => at(range.to, i)));
      let [min, max] = [0, 0];
      for (const v of [values, targets, ...grades].flat()) if (v !== null) [min, max] = [Math.min(min, v), Math.max(max, v)];
      return { spec, bars: bars[k]!, values, targets, grades, extent: values.length ? { min, max } : null, messages: { ...DEFAULT_BULLET_MESSAGES, ...ctx.parts?.bullet, ...messages }, plot: ctx.messages };
    });
  },
  extent: (s, dir) => (dir === (s.bars.horizontal ? 'x' : 'y') ? s.extent : null),
  draw(s, f) {
    const g = geometry(s.bars, f);
    const { ranges = [] } = s.spec.options;
    /** `b` at `share` of its width across the band, in the middle. */
    const thin = (b: Box, share: number): Box => (s.bars.horizontal ? { ...b, y: b.y + (b.height * (1 - share)) / 2, height: b.height * share } : { ...b, x: b.x + (b.width * (1 - share)) / 2, width: b.width * share });
    return s.values.flatMap((v, i): Mark[] => {
      const item = { series: s.spec.slot, index: i };
      const marks: Mark[] = [];
      let from = 0;
      s.grades[i]!.forEach((to, k) => {
        if (to === null) return;
        marks.push({ kind: 'rect', ...g.span(i, from, to).box, fill: fillOf(ranges[k]!, k, ranges.length), item });
        from = to;
      });
      marks.push({ kind: 'rect', ...thin(g.span(i, 0, v).box, BAR_SHARE), fill: s.spec.color, item });
      const target = s.targets[i];
      if (target !== null && target !== undefined) {
        const b = thin(g.span(i, target, target).box, TARGET_SHARE);
        marks.push({ kind: 'line', x1: b.x, y1: b.y, x2: b.x + b.width, y2: b.y + b.height, stroke: TEXT, strokeWidth: 3, item });
      }
      return marks;
    });
  },
  labels: () => [],
  points(s, f): SeriesPoints {
    const { spec, messages, plot } = s;
    const g = geometry(s.bars, f);
    const text = (v: number | null): string => (v === null ? plot.noValue : spec.format(v));
    const values = (i: number): (number | null)[] => [s.values[i]!, ...(spec.options.target === undefined ? [] : [s.targets[i]!]), ...s.grades[i]!];
    const own = BAR.points(s.bars, f);
    const beside = [...(spec.options.target === undefined ? [] : [messages.target]), ...(spec.options.ranges ?? []).map((range) => range.label)];
    return {
      ...own,
      // The table puts the label before each of several heads, so the label alone would stand there twice.
      head: [beside.length ? messages.value : spec.label, ...beside],
      values,
      text: (i) => values(i).map(text),
      say: (i) => plot.point(spec.label, own.label(i), [messages.say(spec.format(s.values[i]!), s.targets[i] === null ? null : spec.format(s.targets[i]!))]),
      box: (i) => g.span(i, Math.min(0, s.values[i]!), Math.max(0, s.values[i]!, s.targets[i] ?? 0, ...s.grades[i]!.map((v) => v ?? 0))).box,
    };
  },
  legend(s): PlotLegendEntry[] {
    const { target, ranges = [] } = s.spec.options;
    return [
      { text: s.spec.label, fill: s.spec.color },
      ...(target === undefined ? [] : [{ text: s.messages.target, fill: TEXT, swatch: 'line' as const, fixed: true as const }]),
      ...ranges.map((range, k) => ({ text: range.label, fill: fillOf(range, k, ranges.length), fixed: true as const })),
    ];
  },
  describe: (s) => s.messages.describe(s.spec.label, s.values.length, s.values.filter((v, i) => s.targets[i] !== null && v >= s.targets[i]!).length),
};

/**
 * Bullets: per category of a band axis a bar from 0, its target as a line across it, and grades behind it. On a band
 * y axis they run along x, on a band x axis they stand up.
 */
export const bullet = <R>(options: BulletOptions<R>): Series<R> => series(BULLET, options as unknown as BulletOptions<Row>);
