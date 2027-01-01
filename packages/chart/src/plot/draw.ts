/**
 * The draw list and the kind contract. A kind is a value of `Kind`; its factory (`bar`) wraps options with `series()`.
 * The container imports no kind file: a series carries its kind. This contract is internal to the package.
 */
import type { Box } from '../parts/cursor.ts';
import type { LegendEntry } from '../parts/legend.ts';
import type { Table, TableValue } from '../parts/tables.ts';
import type { PlotMessages } from './messages.ts';
import type { PlotPartMessages } from './part-messages.ts';
import type { PolarSystem } from './polar.ts';
import type { WallTime } from '@flowact/time';
import type { BandScale, NumberScale, PointScale, TimeScale } from './scale.ts';

export type { Box, LegendEntry, Table };

/** A kind's legend entry: a series, a category of a kind colored by category, or a color map's colors. */
export interface PlotLegendEntry extends LegendEntry {
  /** `line` draws the swatch as a short line, for a series drawn as one. Default a filled square. */
  readonly swatch?: 'line';
  /** The point of the series the entry hides and shows, for a kind colored by category. Default the whole series. */
  readonly point?: number;
  /** A color map's entry, which names colors and hides nothing. */
  readonly fixed?: true;
  /** A continuous color map: a ramp through `colors`, low to high, with `ticks` spread evenly under it from end to end. */
  readonly ramp?: { readonly colors: readonly string[]; readonly ticks: readonly string[] };
}

/** Absolute `M`, `L`, `C` and `Z` commands with their numbers: the output scene's path grammar. */
export type PathData = readonly (number | 'M' | 'L' | 'C' | 'Z')[];

/** Colors are CSS color text or one `var(--name, fallback)`; a renderer resolves the variable. */
export interface PlotPaint {
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly dash?: readonly number[];
  readonly opacity?: number;
}

export interface PlotText {
  readonly kind: 'text';
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly anchor: 'start' | 'middle' | 'end';
  /** `alphabetic` by default: `y` is the baseline. `central` centers the text on `y`. */
  readonly baseline?: 'alphabetic' | 'central';
  /** px. Default 11. */
  readonly size?: number;
  readonly weight?: 400 | 600 | 700;
  /** Default `--fs-chart-text`. */
  readonly fill?: string;
  /** Rings the glyphs in the surface color, so text over marks stays legible. The screen only: a scene has no text stroke. */
  readonly halo?: boolean;
}

/** One item of a draw list, in px of the plot's svg, left to right. */
export type PlotMark =
  | (PlotPaint & { readonly kind: 'rect'; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly radius?: number })
  | (PlotPaint & { readonly kind: 'line'; readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number })
  | (PlotPaint & { readonly kind: 'path'; readonly d: PathData })
  | (PlotPaint & { readonly kind: 'circle'; readonly cx: number; readonly cy: number; readonly r: number })
  | PlotText
  | { readonly kind: 'clip'; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly items: readonly PlotMark[] };

/** Bulk points of one series, which only a kind emits: one svg path, canvas rects, or a scene item per point. */
export interface Dots {
  readonly kind: 'dots';
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  /** px diameter, one for all or one per point. */
  readonly size: number | Float32Array;
  readonly shape: 'circle' | 'square';
  readonly fill: string;
  readonly opacity?: number;
}

/**
 * A mark a kind draws. `item` names the point it draws: its series' place in the series list and its point index.
 * `series` names the series of a mark that draws no one point, such as a line: the container sets it to the series
 * whose `draw` returned the mark, unless the kind set it.
 */
export type Mark = (PlotMark | Dots) & { readonly item?: { readonly series: number; readonly index: number }; readonly series?: number };

/** Coordinates to 0.01 px, so the svg, a canvas, and a scene get the same numbers. */
export const at2 = (v: number): number => Math.round(v * 100) / 100;

/** `marks` mirrored left to right in a plot `width` px wide. Text keeps its letters and swaps `start` and `end`. */
export function mirror<M extends Mark>(marks: readonly M[], width: number): M[] {
  const flip = (x: number): number => width - x;
  const one = (m: Mark): Mark => {
    switch (m.kind) {
      case 'rect':
        return { ...m, x: width - m.x - m.width };
      case 'clip':
        return { ...m, x: width - m.x - m.width, items: m.items.map((i) => one(i) as PlotMark) };
      case 'line':
        return { ...m, x1: flip(m.x1), x2: flip(m.x2) };
      case 'circle':
        return { ...m, cx: flip(m.cx) };
      case 'path':
        return { ...m, d: mirrorPath(m.d, width) };
      case 'text':
        return { ...m, x: flip(m.x), anchor: m.anchor === 'start' ? 'end' : m.anchor === 'end' ? 'start' : 'middle' };
      case 'dots':
        return { ...m, xs: m.xs.map(flip) };
    }
  };
  return marks.map((m) => one(m) as M);
}

/** Every x of `d`, the first number after each command and every second one after it, mirrored. */
export function mirrorPath(d: PathData, width: number): PathData {
  let n = 0;
  return d.map((v) => (typeof v === 'string' ? ((n = 0), v) : n++ % 2 === 0 ? width - v : v));
}

/** `box` mirrored left to right in a plot `width` px wide. */
export const mirrorBox = (box: Box, width: number): Box => ({ ...box, x: width - box.x - box.width });

/**
 * A row key, or a function of the row and its index. A key reads `row[key]`. Keys are checked against `R` when it is
 * known, as in `bar<Row>(...)`; a factory called inside `series` without a type argument takes any key.
 */
export type Field<R, V> = (unknown extends R ? string : keyof R & string) | ((row: R, index: number) => V | null | undefined);

/** What `field` reads of row `i`. */
export const read = <R>(field: Field<R, unknown>, row: R, i: number): unknown =>
  typeof field === 'function' ? field(row, i) : row !== null && typeof row === 'object' ? (row as Record<string, unknown>)[field] : undefined;
/** A finite number, else null: the empty value. */
export const numberOf = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** A category: text, or a finite number. */
export type Category = string | number;

/** Options every series takes. */
export interface SeriesOptions {
  /** Unique in the plot. Default the kind's name and the series' place in the list, from 1 (`bar-1`). */
  readonly id?: string;
  /** In the legend, the table head, and the image's name. Default `messages.series(n)`. */
  readonly label?: string;
  /** CSS color or `var(--name, fallback)`. Default the series' slot color, `--fs-chart-series-*`. */
  readonly color?: string;
  /** Value text in the table and announcements. Default `Intl.NumberFormat(locale)`. */
  readonly format?: (value: number) => string;
}

/** Options of a series on x and y axes. */
export interface CartesianOptions extends SeriesOptions {
  /** The x axis's id. Default the first x axis. */
  readonly x?: string;
  /** The y axis's id. Default the first y axis. */
  readonly y?: string;
}

declare const ROW: unique symbol;
/** A series a kind factory such as `bar` makes. Pass it in `series`; it has no members to read. */
export interface Series<R> {
  readonly [ROW]: (row: R) => void;
}

/** Options of a series on a rotation axis and a radius axis. */
export interface PolarOptions extends SeriesOptions {
  /** The rotation axis's id. Default the first rotation axis. */
  readonly rotation?: string;
  /** The radius axis's id. Default the first radius axis. */
  readonly radius?: string;
}

/** The axis ids a series of any coordinates may name. */
export type AxisIds = CartesianOptions & PolarOptions;

/** What a `Series` holds. */
export interface Made {
  readonly kind: Kind<AxisIds, unknown>;
  readonly options: AxisIds;
}

/** The series of `options` drawn by `kind`: what a kind factory returns. */
export const series = <R, O extends SeriesOptions>(kind: Kind<O, unknown>, options: O): Series<R> => ({ kind, options }) as unknown as Series<R>;
export const made = (s: Series<never>): Made => s as unknown as Made;

export type AxisScaleType = 'band' | 'point' | 'linear' | 'log' | 'symlog' | 'sqrt';
export type AxisScale = BandScale<Category> | PointScale<Category> | NumberScale | TimeScale;
/** True for a `linear`, `log`, `symlog`, or `sqrt` axis: one a value field can stand on. */
export const numeric = (type: AxisScaleType | 'time'): boolean => type !== 'band' && type !== 'point' && type !== 'time';
export const numericScale = (s: AxisScale): s is NumberScale => numeric(s.type);
/**
 * A kind's coordinates. Polar is the value `POLAR` of `polar.ts`, not a name, so the container reaches the polar code
 * only through a polar kind and a plot of other kinds does not carry it.
 */
export type Coords = 'cartesian' | 'none' | PolarSystem;
export type Dir = 'x' | 'y' | 'rotation' | 'radius';

/** An axis as a kind reads rows against it. */
export interface AxisInfo {
  readonly id: string;
  /** `time` for a `timeAxis`. */
  readonly scale: AxisScaleType | 'time';
  /** A band or point axis's categories in order; empty for a number axis. */
  readonly categories: readonly Category[];
  /** Row `i`'s index in `categories`, -1 for a row not on the axis or a number axis. */
  category(i: number): number;
  /** Row `i`'s number from a number axis's `field`, null without one. */
  value(i: number): number | null;
  /** Row `i`'s wall-clock time on a time axis, null without one or on another axis. */
  time(i: number): WallTime | null;
  /** A value's text: the axis `format`, else the category itself or the number in the plot's locale. */
  text(value: Category): string;
  /** The axis title. */
  readonly label: string | undefined;
}

/** One series of a kind as `prepare` gets it, with the container's defaults applied. */
export interface Spec<O> {
  readonly options: O;
  /** The series' place in the series list, from 0: its color slot and `Mark.item.series`. */
  readonly slot: number;
  readonly id: string;
  readonly label: string;
  /** `options.color`, else the slot color. */
  readonly color: string;
  /** `options.format`, else the plot's number format. */
  readonly format: (value: number) => string;
  /** The points the plot's `hidden` hides, for a kind colored by category: it reads the rest as if these had no row. */
  readonly hidden?: ReadonlySet<number>;
}

export interface PrepareContext {
  readonly messages: PlotMessages;
  /** `PlotOptions.partMessages`. */
  readonly parts?: PlotPartMessages | undefined;
  /** The plot's resolved BCP 47 locale, for text a kind writes beyond `Spec.format`, such as a pie slice's share. */
  readonly locale: string;
  /** The axis `id` names in direction `dir`, or the first one without `id`. Throws RangeError for an id not there. */
  axis(dir: Dir, id: string | undefined): AxisInfo;
}

/**
 * Where a draw puts things: the plot area and the axis scales, in left-to-right px of the svg. A polar plot's area is
 * the square around its outer circle.
 */
export interface Frame {
  readonly area: Box;
  /** The area's middle: a polar plot's center. */
  readonly center: { readonly x: number; readonly y: number };
  x(id: string): AxisScale;
  y(id: string): AxisScale;
  /** A polar plot's rotation axis `id`: values to degrees, 0 at 12 o'clock, clockwise. Pair with `shape.ts` `polar`. */
  rotation(id: string): AxisScale;
  /** A polar plot's radius axis `id`: values to px from `center`. */
  radius(id: string): AxisScale;
  /** px width of `text` at `size` px (default 11) in the plot's font. */
  measure(text: string, size?: number): number;
  /**
   * `value` (CSS color text or a `var()`) as this draw's renderer paints it: the screen reads the variables on the plot
   * root, a scene through its theme; `#rrggbb` when opaque. Without a renderer, `value` as given. For text on a mark.
   */
  color(value: string): string;
}

/** The low and high values a series puts on a number axis. */
export interface Extent {
  readonly min: number;
  readonly max: number;
}

/**
 * The points of a series that the keyboard, the table, the announcements, and hit testing read: the data's values, not
 * the drawn shapes. Rows are made on demand, so a large series costs nothing until read.
 */
export interface SeriesPoints {
  readonly length: number;
  /** The value column heads: `[label]` for one value a point, one per value otherwise. */
  readonly head: readonly string[];
  /** Point `i`'s category or x as text: its table row head. */
  label(i: number): string;
  /** Point `i`'s x before it becomes `label`, on a number or time axis: its sheet row head. Default its category, else `label`. */
  at?(i: number): TableValue;
  /** Point `i`'s values, as the table's numbers. */
  values(i: number): readonly (number | null)[];
  /** The same values as text, one per `head`. */
  text(i: number): readonly string[];
  /** What moving to point `i` announces. */
  say(i: number): string;
  /** Where point `i` is drawn, left to right: what the keyboard cursor outlines. */
  box(i: number): Box;
  /** An outline that does not fit a box, such as an arc, for the cursor and hit tests. */
  shape?(i: number): PathData;
  /** Point `i`'s index on the series' band or point axis: one row of a shared table, and ArrowUp and ArrowDown. */
  category?(i: number): number;
  /**
   * Point `i`'s identity, which keeps the cursor on its point across a redraw: the same key, else for a number key the
   * first point at or past it. A place in data order, or text, such as a node's id, where the drawing order moves.
   */
  key?(i: number): number | string;
  /** Point `i`'s `PlotItem` index, where it differs from `i`: its place among the series' points with hidden ones counted. */
  item?(i: number): number;
  /**
   * The index in the plot's `dataset` of the row point `i` was read from; undefined for a point a kind draws from
   * several rows or from none. `onPress` passes the row itself.
   */
  row?(i: number): number | undefined;
  /** px from a box center that a `nearest` point still answers to, such as a scatter's `hitRadius`. Default half the box's longer side, plus 8. */
  readonly radius?: number;
}

/** A series kind. `O` is its options, `S` what `prepare` reads of one series. */
export interface Kind<O, S> {
  /** `bar`: the default id's prefix and the name in error messages. */
  readonly name: string;
  readonly coords: Coords;
  /**
   * Reads all series of this kind in one call, so they can group or stack. Throws RangeError for rows it cannot draw,
   * before the plot changes.
   */
  prepare(specs: readonly Spec<O>[], rows: readonly unknown[], ctx: PrepareContext): readonly S[];
  /** What the series adds to the domain of its number axis in direction `dir`; null for a band or point axis. */
  extent(s: S, dir: Dir): Extent | null;
  /** Its marks in left-to-right px. */
  draw(s: S, f: Frame): readonly Mark[];
  /** Its value labels, drawn above every series' marks and the axes. */
  labels(s: S, f: Frame): readonly PlotText[];
  points(s: S, f: Frame): SeriesPoints;
  /** Its legend entries: one for the series, one per category for a kind colored by category, or a color map's. */
  legend(s: S): readonly PlotLegendEntry[];
  /** Its part of the image's name. */
  describe(s: S): string;
  /** How a pointer finds its points: inside the shape, the nearest within a radius, or the nearest x. */
  readonly hit: 'shape' | 'nearest' | 'x';
  /**
   * Tables of its own, in place of the one the container makes from its points: a heatmap's matrix, a sankey's node and
   * link tables. A series with them is never part of a wide table.
   */
  tables?(s: S): readonly Table[];
  /** A key move of its own, from point `from`, that replaces the default; undefined keeps the default. */
  move?(s: S, from: number, key: string): number | undefined;
  /** `meter` for a single value: the first point's values are the value, the low end, and the high end, and its first text the value's text. */
  readonly role?: 'meter';
}
