import { colorLegend } from '../parts/legend.ts';
import { ink } from '../parts/color.ts';
import { colorScale, type ContinuousColorMap, type PiecewiseColorMap } from '../plot/color.ts';
import { numberOf, read, series, type AxisInfo, type Box, type CartesianOptions, type Field, type Frame, type Kind, type PlotLegendEntry, type PlotText, type Series, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { linearTicks, niceLinear } from '../plot/ticks.ts';
import { DEFAULT_HEATMAP_MESSAGES, type HeatmapMessages } from './heatmap-messages.ts';

export interface HeatmapOptions<R> extends CartesianOptions {
  /** Each row's value, in the cell of its x and y categories. A row whose value is not a finite number leaves its cell without a value. */
  readonly value: Field<R, number>;
  /** The cell colors. Default four steps from the lowest to the highest value in `--fs-chart-heat-1` to `--fs-chart-heat-4`. */
  readonly colorMap?: ContinuousColorMap | PiecewiseColorMap;
  /** Writes each value in its cell, where it fits. Default false. */
  readonly labels?: boolean;
  readonly messages?: Partial<HeatmapMessages>;
}

type Row = Record<string, unknown>;

interface HeatSeries {
  readonly spec: Spec<HeatmapOptions<Row>>;
  readonly x: AxisInfo;
  readonly y: AxisInfo;
  /** x categories: cell `i` is in column `i % cols` and row `floor(i / cols)` of the y categories. */
  readonly cols: number;
  /** One per cell, row by row; NaN for a cell without a value. */
  readonly values: Float64Array;
  /** Each cell's row in the plot's `dataset`, -1 for a cell no row names. */
  readonly rows: Int32Array;
  /** One per cell; undefined for a cell without a value. */
  readonly fills: readonly (string | undefined)[];
  readonly count: number;
  readonly min: number;
  readonly max: number;
  readonly legend: readonly PlotLegendEntry[];
  readonly messages: HeatmapMessages;
  readonly plot: PlotMessages;
  /**
   * The category index step of one cell to the right and one up on screen, as the last draw's scales place them
   * (reversed and y axes run high to low). The keyboard reads it between draws.
   */
  steps: { right: number; up: number };
}

/** createChart's calendar ramp (`calendar.ts` `HEAT`), not imported: that file brings the time modules. */
const HEAT = ['#c8e1fb', '#85b6e9', '#3f83cb', '#135298'];
const heat = (k: number): string => `var(--fs-chart-heat-${k + 1},var(--fs-seq-${2 * k + 3},${HEAT[k]}))`;
const EMPTY = { fill: 'var(--fs-chart-surface,var(--fs-bg,#fff))', stroke: 'var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))', strokeWidth: 1 };
/** px between neighbouring cells, half on each side. */
const INSET = 0.5;

/** Up to four steps on the nice grid of an axis from `min` to `max`, the darkest colors when fewer; one value takes the darkest. */
function defaultMap(count: number, min: number, max: number): PiecewiseColorMap {
  if (count === 0) return { type: 'piecewise', thresholds: [0, 1], colors: [heat(0)] };
  const thresholds = [...linearTicks(...niceLinear(min, max, HEAT.length), HEAT.length)];
  if (thresholds.length === 1) thresholds.push(Infinity);
  const skip = HEAT.length - thresholds.length + 1;
  return { type: 'piecewise', thresholds, colors: HEAT.slice(skip).map((_, k) => heat(skip + k)) };
}

/** Cell `i`'s box: the full step of its x and y categories, less `INSET` on each side. */
function cells(s: HeatSeries, f: Frame): (i: number) => Box {
  const xs = f.x(s.x.id);
  const ys = f.y(s.y.id);
  if (xs.type !== 'band' || ys.type !== 'band') throw new TypeError('heatmap axes changed after prepare');
  const [w, h] = [Math.abs(xs.step), Math.abs(ys.step)];
  s.steps = { right: xs.step < 0 ? -1 : 1, up: ys.step < 0 ? 1 : -1 };
  return (i) => {
    const c = i % s.cols;
    const r = (i - c) / s.cols;
    return {
      x: xs.map(s.x.categories[c]!)! + (xs.bandwidth - w) / 2 + INSET,
      y: ys.map(s.y.categories[r]!)! + (ys.bandwidth - h) / 2 + INSET,
      width: Math.max(0, w - 2 * INSET),
      height: Math.max(0, h - 2 * INSET),
    };
  };
}


const HEATMAP: Kind<HeatmapOptions<Row>, HeatSeries> = {
  name: 'heatmap',
  coords: 'cartesian',
  hit: 'shape',
  prepare: (specs, rows, ctx) =>
    specs.map((spec) => {
      const x = ctx.axis('x', spec.options.x);
      const y = ctx.axis('y', spec.options.y);
      if (x.scale !== 'band' || y.scale !== 'band') throw new RangeError(`heatmap ${spec.id} needs band x and y axes`);
      const cols = x.categories.length;
      const values = new Float64Array(cols * y.categories.length).fill(Number.NaN);
      const rowOf = new Int32Array(values.length).fill(-1);
      rows.forEach((row, i) => {
        const [c, r] = [x.category(i), y.category(i)];
        if (c < 0 || r < 0) return;
        const at = r * cols + c;
        if (rowOf[at]! >= 0) throw new RangeError(`heatmap ${spec.id} has two rows for cell ${x.text(x.categories[c]!)}, ${y.text(y.categories[r]!)}`);
        rowOf[at] = i;
        values[at] = numberOf(read(spec.options.value, row as Row, i)) ?? Number.NaN;
      });
      let [count, min, max] = [0, Infinity, -Infinity];
      for (const v of values) if (!Number.isNaN(v)) [count, min, max] = [count + 1, Math.min(min, v), Math.max(max, v)];
      const messages = { ...DEFAULT_HEATMAP_MESSAGES, ...ctx.parts?.heatmap, ...spec.options.messages };
      const map = spec.options.colorMap ?? defaultMap(count, min, max);
      const color = colorScale(map);
      const fills = Array.from(values, (v) => (Number.isNaN(v) ? undefined : (color(v) ?? spec.color)));
      const legend = [...colorLegend(map, color, spec.format, messages), ...(count < values.length ? [{ text: ctx.messages.noValue, fixed: true as const }] : [])];
      return { spec, x, y, cols, values, rows: rowOf, fills, count, min, max, legend, messages, plot: ctx.messages, steps: { right: 1, up: 1 } };
    }),
  extent: () => null,
  draw(s, f) {
    const box = cells(s, f);
    return s.fills.map((fill, i) => ({ kind: 'rect', ...box(i), ...(fill === undefined ? EMPTY : { fill }), item: { series: s.spec.slot, index: i } }));
  },
  labels(s, f) {
    if (!s.spec.options.labels) return [];
    const box = cells(s, f);
    return s.fills.flatMap((fill, i): PlotText[] => {
      if (fill === undefined) return [];
      const b = box(i);
      const text = s.spec.format(s.values[i]!);
      return b.height < 13 || f.measure(text) + 4 > b.width ? [] : [{ kind: 'text', x: b.x + b.width / 2, y: b.y + b.height / 2, text, anchor: 'middle', baseline: 'central', fill: ink(f.color(fill)) }];
    });
  },
  points(s, f): SeriesPoints {
    const { spec } = s;
    const label = (i: number): string => {
      const c = i % s.cols;
      return s.messages.cell(s.x.text(s.x.categories[c]!), s.y.text(s.y.categories[(i - c) / s.cols]!));
    };
    const value = (i: number): number | null => (Number.isNaN(s.values[i]!) ? null : s.values[i]!);
    const text = (i: number): string[] => [Number.isNaN(s.values[i]!) ? s.plot.noValue : spec.format(s.values[i]!)];
    return {
      length: s.values.length,
      head: [spec.label],
      label,
      values: (i) => [value(i)],
      text,
      say: (i) => s.plot.point(spec.label, label(i), text(i)),
      box: cells(s, f),
      // The cell's categories: new rows can reorder an axis's categories, and the cursor stays on its cell.
      key: (i) => JSON.stringify([s.x.categories[i % s.cols], s.y.categories[Math.floor(i / s.cols)]]),
      row: (i) => (s.rows[i]! < 0 ? undefined : s.rows[i]!),
    };
  },
  tables(s) {
    const { x, y } = s;
    return [
      {
        caption: s.spec.label,
        rows: {
          head: [y.label ?? s.plot.category, ...x.categories.map((c) => x.text(c))],
          length: y.categories.length,
          row: (r) => [y.text(y.categories[r]!), ...Array.from({ length: s.cols }, (_, c) => (Number.isNaN(s.values[r * s.cols + c]!) ? s.plot.noValue : s.spec.format(s.values[r * s.cols + c]!)))],
        },
        values: (r) => [y.categories[r]!, ...Array.from({ length: s.cols }, (_, c) => (Number.isNaN(s.values[r * s.cols + c]!) ? null : s.values[r * s.cols + c]!))],
      },
    ];
  },
  move(s, from, key) {
    const { right, up } = s.steps;
    const [dc, dr] = key === 'ArrowRight' ? [right, 0] : key === 'ArrowLeft' ? [-right, 0] : key === 'ArrowUp' ? [0, up] : key === 'ArrowDown' ? [0, -up] : [];
    if (dc === undefined || dr === undefined) return undefined;
    const c = (from % s.cols) + dc;
    const r = Math.floor(from / s.cols) + dr;
    return c < 0 || c >= s.cols || r < 0 || r * s.cols >= s.values.length ? from : r * s.cols + c;
  },
  legend: (s) => s.legend,
  describe: (s) => s.messages.describe(s.spec.label, s.values.length, s.count, s.count ? s.spec.format(s.min) : '', s.count ? s.spec.format(s.max) : ''),
};

/** A category heatmap: a cell for each x and y category of two band axes, colored by its row's value. */
export const heatmap = <R>(options: HeatmapOptions<R>): Series<R> => series(HEATMAP, options as unknown as HeatmapOptions<Row>);
