import { colorLegend } from '../parts/legend.ts';
import { colorScale, type ColorMap } from '../plot/color.ts';
import { numberOf, numeric, numericScale, read, series, type AxisInfo, type Box, type CartesianOptions, type Category, type Extent, type Field, type Frame, type Kind, type Mark, type PlotLegendEntry, type PlotText, type Series, type SeriesPoints, type Spec } from '../plot/draw.ts';
import type { PlotMessages } from '../plot/messages.ts';
import { roundedRect } from '../plot/shape.ts';
import { stack, type StackOffset, type StackOrder } from '../plot/stacking.ts';
import { bandColumns } from '../sample.ts';
import { barLabel, type BarEnd } from './bar-label.ts';
import { DEFAULT_BAR_MESSAGES, type BarMessages } from './bar-messages.ts';
import type { ErrorBars } from './error-bars.ts';

/** A bar's label: its value written by the series' `format`, or a function's text of it (none for null, undefined, or ''). */
export type BarLabels = 'value' | ((value: number, category: Category) => string | null | undefined);

export interface BarOptions<R> extends CartesianOptions {
  /** Each row's value. A row whose value is not a finite number draws no bar. */
  readonly value: Field<R, number>;
  readonly messages?: Partial<BarMessages>;
  /** Bar series on one band axis with the same `stack` share one slot, stacked. */
  readonly stack?: string;
  /** How the stack sits on the value axis. Set by the stack's first series; another value on a later one is a RangeError. Default `diverging`. */
  readonly stackOffset?: StackOffset;
  /** Which series of the stack is at its base. Set like `stackOffset`. Default `none`, series order. */
  readonly stackOrder?: StackOrder;
  /** Value labels. `total`: the stack's sum at each category the series has a value, past the stack's end. */
  readonly labels?: BarLabels | 'total';
  /** `center`: in the bar's middle. `outside`: past the value end, inside by it when that leaves the plot. A label that fits nowhere is not drawn. Default `center`. */
  readonly labelPlacement?: 'center' | 'outside';
  /** Each bar's fill from its value (a range bar's end minus start); a value the map does not name keeps the series color. */
  readonly colorMap?: ColorMap<number>;
  /** px corner radius of the value end (a stack's outer end, both ends of a range bar). Default 0. */
  readonly radius?: number;
  /** px a bar is at least long, so a small value stays visible. Not for a value of 0 or a stacked bar. Default 0. */
  readonly minSize?: number;
  /** `errorBars()`: a whisker at each bar from the low end of what the value may be to the high end. Default none. Not with a `stack`. */
  readonly error?: ErrorBars<R>;
}

/** A range bar takes a bar's options but `value`, the stack, `total` labels, and error bars. */
export interface RangeBarOptions<R> extends Omit<BarOptions<R>, 'value' | 'stack' | 'stackOffset' | 'stackOrder' | 'labels' | 'error'> {
  /** Each row's start and end. A row without both draws no bar; a start after its end is a RangeError. */
  readonly start: Field<R, number>;
  readonly end: Field<R, number>;
  /** Labels of both ends: `outside` puts each past its end, `center` inside by it. */
  readonly labels?: BarLabels;
}

type Row = Record<string, unknown>;
export type Options = BarOptions<Row> | RangeBarOptions<Row>;
const isRange = (o: Options): o is RangeBarOptions<Row> => 'start' in o;

export interface BarSeries {
  readonly spec: Spec<Options>;
  readonly band: AxisInfo;
  readonly value: AxisInfo;
  /** True on a band y axis: bars run along x. */
  readonly horizontal: boolean;
  readonly range: boolean;
  readonly stacked: boolean;
  /** Category indices with a value, in category order, and their values: `[value]`, or `[start, end]` for a range bar. */
  readonly at: readonly number[];
  readonly cells: readonly (readonly number[])[];
  /** Each bar's row in the plot's `dataset`. */
  readonly rows: readonly number[];
  /** Each bar's value-axis ends: its base and its value end. */
  readonly from: readonly number[];
  readonly to: readonly number[];
  /** True where the value end is the stack's outer end, which `radius` rounds. */
  readonly outer: readonly boolean[];
  /** A stacked bar's stack sum and the stack's low and high end at its category, for `total` labels. */
  readonly totals: readonly (readonly [total: number, low: number, high: number])[] | undefined;
  readonly fills: readonly string[] | undefined;
  readonly extent: Extent | null;
  /** The lowest value and the highest (a range bar's lowest start and highest end), for the image's name. */
  readonly low: number;
  readonly high: number;
  /** The series' slot among the bars on its band axis, and how many slots there are. */
  readonly group: number;
  readonly of: number;
  readonly messages: BarMessages;
  readonly plot: PlotMessages;
  readonly legend: readonly PlotLegendEntry[];
}

/** The space between neighbouring bars of one category, as a share of a bar's width. */
const GAP = 0.1;

const CORNERS: Readonly<Record<BarEnd | 'all', readonly [boolean, boolean, boolean, boolean]>> = {
  top: [true, true, false, false],
  bottom: [false, false, true, true],
  right: [false, true, true, false],
  left: [true, false, false, true],
  all: [true, true, true, true],
};
export const OPPOSITE: Readonly<Record<BarEnd, BarEnd>> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

/** The half of `box` by its `end` edge. */
function half(box: Box, end: BarEnd): Box {
  const [w, h] = [box.width / 2, box.height / 2];
  if (end === 'top' || end === 'bottom') return { ...box, y: end === 'top' ? box.y : box.y + h, height: h };
  return { ...box, x: end === 'left' ? box.x : box.x + w, width: w };
}

interface Geometry {
  /** px width of one bar across its band. */
  readonly width: number;
  /** Where bar `i` is drawn, `minSize` applied. */
  box(i: number): Box;
  /** The edge of `box(i)` its value end (a range bar's end) is on. */
  end(i: number): BarEnd;
  /** The box of bar `i`'s slot from value `a` to value `b`, and the edge `b` is on. */
  span(i: number, a: number, b: number): { box: Box; end: BarEnd };
}

/** Where `s` draws: each bar in its slot of its category's band, from its base to its value end on the value axis. */
export function geometry(s: BarSeries, f: Frame): Geometry {
  const bs = s.horizontal ? f.y(s.band.id) : f.x(s.band.id);
  const vs = s.horizontal ? f.x(s.value.id) : f.y(s.value.id);
  if (bs.type !== 'band' || !numericScale(vs)) throw new TypeError('bar axes changed after prepare');
  const width = bs.bandwidth / (s.of + (s.of - 1) * GAP);
  const offset = s.group * width * (1 + GAP);
  const [lo, hi] = vs.domain;
  // Values past the domain, such as 0 on a log axis or a value over a given `max`, stop at its end.
  const px = (v: number): number => vs.map(Math.min(Math.max(v, lo), hi));
  const up = Math.sign(vs.map(hi) - vs.map(lo)) || 1;
  const min = s.stacked ? 0 : (s.spec.options.minSize ?? 0);
  const place = (i: number, a: number, b: number): { box: Box; end: BarEnd } => {
    const start = bs.map(s.band.categories[s.at[i]!]!)! + offset;
    const [p, q] = [Math.min(a, b), Math.abs(b - a)];
    const box = s.horizontal ? { x: p, y: start, width: q, height: width } : { x: start, y: p, width, height: q };
    return { box, end: s.horizontal ? (b >= a ? 'right' : 'left') : b <= a ? 'top' : 'bottom' };
  };
  const ends = (i: number): [number, number] => {
    const [a, b] = [px(s.from[i]!), px(s.to[i]!)];
    if (Math.abs(b - a) >= min || (!s.range && s.to[i] === s.from[i])) return [a, b];
    const d = Math.sign(b - a) || up * (Math.sign(s.to[i]! - s.from[i]!) || 1);
    if (!s.range) return [a, a + d * min];
    const mid = (a + b) / 2;
    return [mid - (d * min) / 2, mid + (d * min) / 2];
  };
  return {
    width,
    box: (i) => place(i, ...ends(i)).box,
    end: (i) => place(i, ...ends(i)).end,
    span: (i, a, b) => place(i, px(a), px(b)),
  };
}

/** Bars narrower than 1 px as px columns: in each, one 1 px rect from the lowest base to the highest value end there. */
function columns(s: BarSeries, f: Frame, g: Geometry): Mark[] {
  const [start, length] = s.horizontal ? [f.area.y, f.area.height] : [f.area.x, f.area.width];
  const [centers, los, his] = [[], [], []] as [number[], number[], number[]];
  s.cells.forEach((_, i) => {
    const b = g.box(i);
    centers.push((s.horizontal ? b.y + b.height / 2 : b.x + b.width / 2) - start);
    los.push(s.horizontal ? b.x : b.y);
    his.push(s.horizontal ? b.x + b.width : b.y + b.height);
  });
  return bandColumns(centers, los, his, Math.max(1, Math.floor(length))).map((c) =>
    s.horizontal ? { kind: 'rect', x: c.lo, y: start + c.x, width: c.hi - c.lo, height: 1, fill: s.spec.color } : { kind: 'rect', x: start + c.x, y: c.lo, width: 1, height: c.hi - c.lo, fill: s.spec.color },
  );
}

/** Reads one series' rows: its axes, its direction, and its values by category. */
function readSeries(spec: Spec<Options>, rows: readonly unknown[], ctx: Parameters<Kind<Options, BarSeries>['prepare']>[2]) {
  const o = spec.options;
  const x = ctx.axis('x', o.x);
  const y = ctx.axis('y', o.y);
  const horizontal = y.scale === 'band' && numeric(x.scale);
  if (!horizontal && !(x.scale === 'band' && numeric(y.scale))) throw new RangeError(`bar ${spec.id} needs a band axis and a number axis`);
  const [band, value] = horizontal ? [y, x] : [x, y];
  const byCategory = new Array<readonly number[] | null>(band.categories.length);
  const rowOf = new Array<number>(band.categories.length);
  rows.forEach((row, i) => {
    const c = band.category(i);
    if (c < 0) return;
    if (byCategory[c] !== undefined) throw new RangeError(`bar ${spec.id} has two rows for category ${band.text(band.categories[c]!)}`);
    rowOf[c] = i;
    if (!isRange(o)) {
      const v = numberOf(read(o.value, row as Row, i));
      byCategory[c] = v === null ? null : [v];
      return;
    }
    const [a, b] = [numberOf(read(o.start, row as Row, i)), numberOf(read(o.end, row as Row, i))];
    if (a !== null && b !== null && a > b) throw new RangeError(`bar ${spec.id} starts after it ends at category ${band.text(band.categories[c]!)}`);
    byCategory[c] = a === null || b === null ? null : [a, b];
  });
  const at: number[] = [];
  const cells: (readonly number[])[] = [];
  const from: number[] = [];
  byCategory.forEach((cell, c) => {
    if (!cell) return;
    at.push(c);
    cells.push(cell);
    from.push(rowOf[c]!);
  });
  return { spec, band, value, horizontal, range: isRange(o), at, cells, rows: from, bandKey: `${horizontal ? 'y' : 'x'} ${band.id}` };
}

export const BAR: Kind<Options, BarSeries> = {
  name: 'bar',
  coords: 'cartesian',
  hit: 'shape',
  prepare(specs, rows, ctx) {
    const read1 = specs.map((spec) => readSeries(spec, rows, ctx));
    const from = read1.map((r) => r.cells.map((c) => (r.range ? c[0]! : 0)));
    const to = read1.map((r) => r.cells.map((c) => c.at(-1)!));
    const outer = read1.map((r) => r.cells.map(() => true));
    const totals: (readonly (readonly [number, number, number])[] | undefined)[] = read1.map(() => undefined);

    const stacks = new Map<string, { offset: StackOffset; order: StackOrder; value: string; members: number[] }>();
    const slots = new Map<string, Map<string, number>>();
    const group = read1.map((r, k) => {
      const o = r.spec.options;
      const name = isRange(o) ? undefined : o.stack;
      const key = name === undefined ? `series:${r.spec.id}` : `stack:${name}`;
      if (name !== undefined && !isRange(o)) {
        const s = stacks.get(`${r.bandKey} ${key}`);
        if (!s) stacks.set(`${r.bandKey} ${key}`, { offset: o.stackOffset ?? 'diverging', order: o.stackOrder ?? 'none', value: r.value.id, members: [k] });
        else {
          if ((o.stackOffset ?? s.offset) !== s.offset || (o.stackOrder ?? s.order) !== s.order) throw new RangeError(`bar ${r.spec.id} gives stack ${name} another offset or order than its first series`);
          if (r.value.id !== s.value) throw new RangeError(`bar ${r.spec.id} stacks on another value axis than stack ${name}`);
          s.members.push(k);
        }
      }
      const mine = slots.get(r.bandKey) ?? new Map<string, number>();
      slots.set(r.bandKey, mine);
      if (!mine.has(key)) mine.set(key, mine.size);
      return mine.get(key)!;
    });

    for (const s of stacks.values()) {
      const n = read1[s.members[0]!]!.band.categories.length;
      const full = s.members.map((k) => {
        const values = new Array<number>(n).fill(Number.NaN);
        read1[k]!.at.forEach((c, i) => (values[c] = read1[k]!.cells[i]![0]!));
        return values;
      });
      const { bands } = stack(full, { offset: s.offset, order: s.order });
      const [low, high, sum] = [new Array<number>(n).fill(0), new Array<number>(n).fill(0), new Array<number>(n).fill(0)];
      s.members.forEach((k, m) =>
        read1[k]!.at.forEach((c, i) => {
          const [a, b] = bands[m]![c]!;
          [from[k]![i], to[k]![i]] = [a, b];
          [low[c], high[c], sum[c]] = [Math.min(low[c]!, a, b), Math.max(high[c]!, a, b), sum[c]! + read1[k]!.cells[i]![0]!];
        }),
      );
      for (const k of s.members) {
        const [f, t] = [from[k]!, to[k]!];
        outer[k] = read1[k]!.at.map((c, i) => (t[i]! > f[i]! ? t[i] === high[c] : t[i]! < f[i]! && t[i] === low[c]));
        totals[k] = read1[k]!.at.map((c) => [sum[c]!, low[c]!, high[c]!] as const);
      }
    }

    return read1.map((r, k) => {
      const o = r.spec.options;
      const color = o.colorMap && ((o.colorMap.type === 'ordinal' ? colorScale(o.colorMap) : colorScale(o.colorMap)) as (v: number) => string | undefined);
      const messages = { ...DEFAULT_BAR_MESSAGES, ...ctx.parts?.bar, ...o.messages };
      const log = r.value.scale === 'log';
      // Loops, not Math.min(...values): spreading 100,000 arguments overflows the stack.
      let [min, max, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
      r.cells.forEach((cell, i) => {
        // A bar stands on 0, which a log axis cannot hold: there it stands on the axis's low end.
        for (const v of log && from[k]![i] === 0 && !r.range ? [to[k]![i]!] : [from[k]![i]!, to[k]![i]!]) [min, max] = [Math.min(min, v), Math.max(max, v)];
        [low, high] = [Math.min(low, cell[0]!), Math.max(high, cell.at(-1)!)];
      });
      return {
        spec: r.spec,
        band: r.band,
        value: r.value,
        horizontal: r.horizontal,
        range: r.range,
        stacked: totals[k] !== undefined,
        at: r.at,
        cells: r.cells,
        rows: r.rows,
        from: from[k]!,
        to: to[k]!,
        outer: outer[k]!,
        totals: totals[k],
        fills: color && r.cells.map((c) => color(r.range ? c[1]! - c[0]! : c[0]!) ?? r.spec.color),
        extent: min <= max ? { min, max } : null,
        low,
        high,
        group: group[k]!,
        of: slots.get(r.bandKey)!.size,
        messages,
        plot: ctx.messages,
        legend: o.colorMap ? colorLegend(o.colorMap, color!, r.spec.format, messages) : [{ text: r.spec.label, fill: r.spec.color }],
      };
    });
  },
  extent: (s, dir) => (dir === (s.horizontal ? 'x' : 'y') ? s.extent : null),
  draw(s, f) {
    const g = geometry(s, f);
    if (g.width < 1) return columns(s, f, g);
    const radius = s.spec.options.radius ?? 0;
    return s.cells.map((_, i): Mark => {
      const b = g.box(i);
      const paint = { fill: s.fills?.[i] ?? s.spec.color, item: { series: s.spec.slot, index: i } };
      if (radius > 0 && s.outer[i]) return { kind: 'path', d: roundedRect(b.x, b.y, b.width, b.height, radius, CORNERS[s.range ? 'all' : g.end(i)]), ...paint };
      return { kind: 'rect', ...b, ...paint };
    });
  },
  labels(s, f) {
    const { labels, labelPlacement = 'center' } = s.spec.options;
    if (labels === undefined) return [];
    const g = geometry(s, f);
    if (g.width < 1) return [];
    const text = (v: number, i: number): string | null => (typeof labels === 'function' ? labels(v, s.band.categories[s.at[i]!]!) || null : s.spec.format(v));
    const out: PlotText[] = [];
    const put = (t: string | null, box: Box, end: BarEnd, placement: 'center' | 'inside' | 'outside'): void => {
      const m = t && barLabel(t, f.measure(t), box, end, placement, f.area);
      if (m) out.push(m);
    };
    s.cells.forEach((cell, i) => {
      const [box, end] = [g.box(i), g.end(i)];
      if (s.range) {
        const placement = labelPlacement === 'outside' ? 'outside' : 'inside';
        put(text(cell[0]!, i), half(box, OPPOSITE[end]), OPPOSITE[end], placement);
        put(text(cell[1]!, i), half(box, end), end, placement);
      } else if (labels !== 'total') put(text(cell[0]!, i), box, end, labelPlacement);
      else if (!s.totals) put(text(cell[0]!, i), box, end, 'outside');
      else {
        const [total, low, high] = s.totals[i]!;
        const span = total >= 0 ? g.span(i, low, high) : g.span(i, high, low);
        put(text(total, i), span.box, span.end, 'outside');
      }
    });
    return out;
  },
  points(s, f): SeriesPoints {
    const { spec } = s;
    const label = (i: number): string => s.band.text(s.band.categories[s.at[i]!]!);
    const text = (i: number): string[] => s.cells[i]!.map(spec.format);
    return {
      length: s.cells.length,
      head: s.range ? [s.messages.start, s.messages.end] : [spec.label],
      label,
      values: (i) => s.cells[i]!,
      text,
      say: (i) => s.plot.point(spec.label, label(i), s.range ? [s.messages.range(...(text(i) as [string, string]))] : text(i)),
      box: geometry(s, f).box,
      category: (i) => s.at[i]!,
      key: (i) => s.at[i]!,
      row: (i) => s.rows[i]!,
    };
  },
  legend: (s) => s.legend,
  describe(s) {
    const f = (v: number | undefined): string => (s.cells.length ? s.spec.format(v!) : '');
    return s.messages.describe(s.spec.label, s.cells.length, f(s.cells[0]?.[0]), f(s.cells.at(-1)?.at(-1)), f(s.low), f(s.high));
  },
};

/**
 * Bars, one per category of a band axis, side by side with the other bar series on that axis or stacked with those of
 * the same `stack`. On a band x axis they stand up from the y axis; on a band y axis they run along x.
 */
export const bar = <R>(options: BarOptions<R>): Series<R> => series(BAR, options as unknown as Options);

/** Bars from a start value to an end value, one per category of a band axis, in slots with the bar series on that axis. */
export const rangeBar = <R>(options: RangeBarOptions<R>): Series<R> => series(BAR, options as unknown as Options);
