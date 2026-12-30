import { bandGroups, bandScale, numberScale, pointScale, type Range } from './scale.ts';
import { fitLabels, LABEL_GAP } from './ticks.ts';
import type { WallTime } from '@flowact/time';
import type { PlotAxisZoom } from './zoom.ts';
import { numberOf, read, type AxisInfo, type AxisScale, type AxisScaleType, type Box, type Category, type Dir, type Extent, type Field, type Mark } from './draw.ts';

/** An x or y axis. `P` is where it may sit: `bottom` or `top` for x, `start` or `end` for y. */
export interface PlotAxis<R, P extends string> {
  /** Series name their axis by id. Default `x` or `y` for the first axis of a list; required for the others. */
  readonly id?: string;
  /** Default `band` for x and `linear` for y. */
  readonly scale?: AxisScaleType;
  /** A band or point axis's category of each row, a number axis's position of each row. Default for a band or point axis: the row's place, from 1. */
  readonly field?: Field<R, Category>;
  /** A band or point axis's categories and their order, instead of the field's values in order of first appearance. Rows of other categories are not drawn. */
  readonly categories?: readonly Category[];
  /** A number axis's ends, instead of the ends of its series' values. */
  readonly min?: number;
  readonly max?: number;
  /** `nice` widens a number axis to its outer ticks, `strict` keeps the ends. Default `nice`. */
  readonly domainLimit?: 'nice' | 'strict';
  /** At most this many tick intervals. Default one per 50 px. */
  readonly tickCount?: number;
  /** Ticks at multiples of this, on a `linear` or `sqrt` axis. */
  readonly tickInterval?: number;
  /** Runs the axis the other way: x right to left, y top to bottom. */
  readonly reverse?: boolean;
  /** `start` is the left in a left-to-right host. `none` draws no axis but keeps the scale. Default `bottom` for x, `start` for y. */
  readonly position?: P | 'none';
  /** The axis title, and the table's first column head for a category axis. */
  readonly label?: string;
  /** Tick, table, and announced text of a value. */
  readonly format?: (value: Category) => string;
  /** px for the ticks, labels, and title. Default 28 for x (44 with a title), 48 for y. */
  readonly size?: number;
  /** Outer rows of a band axis, nearest first: each groups neighbouring categories with the same key, as `['2026', 'Q1']` by year with `(c) => c.split(' ')[0]`. */
  readonly groups?: readonly ((category: Category) => Category)[];
  /**
   * Lets the reader zoom and pan the axis: `+` (`=`), `-`, and `0` on the focused plot, ctrl+wheel or a pinch, a
   * horizontal wheel, a drag over the plot when no axis brushes, and a zoom slider under an x axis. Default false.
   */
  readonly zoom?: boolean | PlotAxisZoom;
  /**
   * Lets the reader select a range of the axis by dragging over the plot, or Shift and an arrow, Home, or End key on the
   * focused plot. A band or point axis selects whole categories. One axis brushes: the first x axis with it, else the
   * first y axis. Default false.
   */
  readonly brush?: boolean;
}

export type Position = 'bottom' | 'top' | 'start' | 'end' | 'none';

/**
 * An axis that brings its own reading, scale, and marks: what `timeAxis` makes. The container reads it through this
 * interface, so it never imports the time modules.
 */
export interface AxisPlug {
  readonly id?: string;
  readonly position: Position;
  readonly label?: string;
  readonly size?: number;
  readonly zoom?: boolean | PlotAxisZoom;
  readonly brush?: boolean;
  /** The axis read against the rows, in the plot's locale. Throws RangeError for options it cannot take. */
  read(rows: readonly unknown[], locale: string): Plugged;
}

export interface Plugged {
  /** True without a value or a domain: the axis is not drawn. */
  readonly empty: boolean;
  time(i: number): WallTime | null;
  text(value: Category): string;
  /** The scale on `range`, over `view` when the axis is zoomed. */
  scale(range: Range, view?: { readonly from: number; readonly to: number }): AxisScale;
  grid(scale: AxisScale, area: Box): Mark[];
  marks(scale: AxisScale, edge: number, area: Box, width: number, measure: (text: string) => number): Mark[];
}

/** An axis's key in a plot: ids are unique in each direction. */
export const axisKey = (dir: Dir, id: string): string => `${dir} ${id}`;

const isPlug = (o: object): o is AxisPlug => typeof (o as AxisPlug).read === 'function';

/** An axis as the container uses it: read against the rows, with its place and size. */
export interface AxisModel {
  readonly dir: Dir;
  readonly info: AxisInfo;
  readonly position: Position;
  readonly size: number;
  readonly option: PlotAxis<never, string>;
  readonly plug?: Plugged;
}

const X_PX = 28;
const Y_PX = 48;
const TITLE_PX = 16;
const GROUP_PX = 18;
const TICK_PX = 4;
/** px a y tick label takes along the axis: one 11 px line. */
const LINE_PX = 13;
export const AXIS = 'var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))';
export const RULE = 'var(--fs-chart-rule,var(--fs-border,#e2e8f0))';
export const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';

const isCategory = (v: unknown): v is Category => typeof v === 'string' || numberOf(v) !== null;
const categorical = (scale: AxisScaleType | 'time'): boolean => scale === 'band' || scale === 'point';

/**
 * The axes of direction `dir`, read against `rows`: ids checked and defaulted, a band or point axis's categories found.
 * Throws RangeError for a repeated id or a missing one past the first axis.
 */
export function readAxes(dir: Dir, list: readonly (PlotAxis<never, string> | AxisPlug)[] | undefined, rows: readonly unknown[], number: Intl.NumberFormat): AxisModel[] {
  const given: readonly (PlotAxis<never, string> | AxisPlug)[] = list && list.length > 0 ? list : [{}];
  const seen = new Set<string>();
  return given.map((option, n) => {
    const id = option.id ?? (n === 0 ? dir : undefined);
    if (id === undefined) throw new RangeError(`${dir} axis ${n + 1} needs an id`);
    if (seen.has(id)) throw new RangeError(`two ${dir} axes have the id ${id}`);
    seen.add(id);
    if (isPlug(option)) {
      if (dir !== 'x') throw new RangeError(`time axis ${id} goes in the x list`);
      const plug = option.read(rows, number.resolvedOptions().locale);
      const info: AxisInfo = { id, scale: 'time', categories: [], category: () => -1, value: () => null, time: plug.time, text: plug.text, label: option.label };
      return { dir, info, position: option.position, size: option.position === 'none' ? 0 : (option.size ?? X_PX), option: { position: option.position, ...(option.label !== undefined && { label: option.label }), ...(option.zoom !== undefined && { zoom: option.zoom }), ...(option.brush !== undefined && { brush: option.brush }) }, plug };
    }
    const scale = option.scale ?? (dir === 'x' || dir === 'rotation' ? 'band' : 'linear');
    const format = option.format ?? ((v: Category) => (typeof v === 'number' ? number.format(v) : v));
    const field = option.field ?? (categorical(scale) ? (_: unknown, i: number) => i + 1 : undefined);
    let categories: readonly Category[] = [];
    let at: readonly number[] = [];
    if (categorical(scale)) {
      const index = new Map<Category, number>((option.categories ?? []).map((c, i) => [c, i]));
      const open = option.categories === undefined;
      at = rows.map((row, i) => {
        const c = read(field!, row as never, i);
        if (!isCategory(c)) return -1;
        if (open && !index.has(c)) index.set(c, index.size);
        return index.get(c) ?? -1;
      });
      categories = [...index.keys()];
    }
    const position = (option.position ?? (dir === 'x' ? 'bottom' : 'start')) as Position;
    const groups = option.groups?.length ?? 0;
    const size = position === 'none' ? 0 : (option.size ?? (dir === 'x' ? X_PX + (option.label === undefined ? 0 : TITLE_PX) + groups * GROUP_PX : Y_PX));
    const info: AxisInfo = {
      id,
      scale,
      categories,
      category: (i) => at[i] ?? -1,
      value: (i) => (field && !categorical(scale) ? numberOf(read(field, rows[i] as never, i)) : null),
      time: () => null,
      text: format,
      label: option.label,
    };
    return { dir, info, position, size, option };
  });
}

/**
 * A number axis's domain: its series' extents joined, its `min` and `max` in their place. Undefined for a band or
 * point axis, and without either end. Throws `ScaleError` for a domain or option its scale cannot take, such as a log
 * domain that reaches 0.
 */
export function domainOf(axis: AxisModel, extents: readonly Extent[]): Extent | undefined {
  const { option } = axis;
  if (axis.plug || categorical(axis.info.scale)) return undefined;
  const min = option.min ?? (extents.length > 0 ? Math.min(...extents.map((e) => e.min)) : undefined);
  const max = option.max ?? (extents.length > 0 ? Math.max(...extents.map((e) => e.max)) : undefined);
  const domain = min === undefined || max === undefined ? undefined : { min, max };
  scaleOf(axis, [0, 100], domain);
  return domain;
}

/** The scale of `axis` on `range`. A number axis without a domain spans 1 to 10, which every scale type takes. */
export function scaleOf(axis: AxisModel, range: Range, domain: Extent | undefined): AxisScale {
  const { option, info, plug } = axis;
  if (plug) return plug.scale(range);
  const r: Range = option.reverse ? [range[1], range[0]] : range;
  if (info.scale === 'band') return bandScale({ domain: info.categories, range: r });
  if (info.scale === 'point') return pointScale({ domain: info.categories, range: r });
  const base = { domain: domain ? ([domain.min, domain.max] as const) : ([1, 10] as const), range: r, ...(option.domainLimit && { domainLimit: option.domainLimit }), ...(option.tickCount !== undefined && { tickCount: option.tickCount }) };
  return info.scale === 'linear' || info.scale === 'sqrt'
    ? numberScale({ ...base, type: info.scale, ...(option.tickInterval !== undefined && { tickInterval: option.tickInterval }) })
    : numberScale({ ...base, type: info.scale as 'log' | 'symlog' });
}

/**
 * Tick places along the axis, in px (degrees on a rotation axis), and their text. With `size`, a band or point axis
 * keeps every `k`th category from the first, for the smallest `k` that puts labels at least `size` px long `LABEL_GAP`
 * apart: no closer pair could both be drawn, so the categories between are never formatted or measured.
 */
export function ticksOf(axis: AxisModel, scale: AxisScale, size?: number): { at: number; text: string }[] {
  if (scale.type === 'band' || scale.type === 'point') {
    const k = size === undefined ? 1 : Math.max(1, Math.ceil((size + LABEL_GAP) / Math.abs(scale.step) - 1e-9));
    const mid = scale.type === 'band' ? scale.bandwidth / 2 : 0;
    const ticks: { at: number; text: string }[] = [];
    for (let i = 0; i < scale.domain.length; i += k) ticks.push({ at: scale.map(scale.domain[i]!)! + mid, text: axis.info.text(scale.domain[i]!) });
    return ticks;
  }
  if (scale.type === 'time') return [];
  return scale.ticks.map((t) => ({ at: scale.map(t), text: axis.info.text(t) }));
}

/** Grid lines across `area` at the ticks of a number axis; none for a band or point axis. */
export function gridMarks(axis: AxisModel, scale: AxisScale, area: Box): Mark[] {
  if (axis.plug) return axis.plug.grid(scale, area);
  if (categorical(axis.info.scale)) return [];
  return ticksOf(axis, scale).map(({ at }) =>
    axis.dir === 'x' ? { kind: 'line', x1: at, x2: at, y1: area.y, y2: area.y + area.height, stroke: RULE, strokeWidth: 1 } : { kind: 'line', x1: area.x, x2: area.x + area.width, y1: at, y2: at, stroke: RULE, strokeWidth: 1 },
  );
}

/** `text` as drawn in `room` px: whole, or its first letters and an ellipsis, or empty when not even one letter fits. */
export function cut(text: string, room: number, measure: (text: string) => number): string {
  if (measure(text) <= room) return text;
  const letters = Array.from(text);
  for (let n = letters.length - 1; n > 0; n--) {
    const head = `${letters.slice(0, n).join('').trimEnd()}…`;
    if (measure(head) <= room) return head;
  }
  return '';
}

/**
 * The axis line, ticks, labels, group rows, and title of `axis`, whose line is at `edge` px (y for x, x for y) beside
 * `area`, in a plot `width` x `height` px. Labels that would overlap keep every kth one; x labels stay inside the plot, and
 * y labels wider than the axis are cut to it, keeping their first letters.
 */
export function axisMarks(axis: AxisModel, scale: AxisScale, edge: number, area: Box, width: number, height: number, measure: (text: string) => number): Mark[] {
  if (axis.plug) return axis.plug.marks(scale, edge, area, width, measure);
  const { dir, position, option } = axis;
  const out = position === 'bottom' || position === 'end' ? 1 : -1;
  // A zoomed band or point axis runs past the area; its ticks there are not drawn.
  const [lo, hi] = dir === 'x' ? [area.x, area.x + area.width] : [area.y, area.y + area.height];
  const ticks = ticksOf(axis, scale, dir === 'x' ? 0 : LINE_PX).filter((t) => t.at >= lo - 0.5 && t.at <= hi + 0.5);
  const sizes = ticks.map((t) => (dir === 'x' ? measure(t.text) : LINE_PX));
  const kept = fitLabels(ticks.map((t, i) => ({ at: t.at, size: sizes[i]! })));
  const marks: Mark[] = [];
  if (dir === 'x') {
    marks.push({ kind: 'line', x1: area.x, x2: area.x + area.width, y1: edge, y2: edge, stroke: AXIS, strokeWidth: 1 });
    for (const i of kept) {
      const { at, text } = ticks[i]!;
      const half = sizes[i]! / 2;
      marks.push(
        { kind: 'line', x1: at, x2: at, y1: edge, y2: edge + out * TICK_PX, stroke: AXIS, strokeWidth: 1 },
        { kind: 'text', x: Math.min(Math.max(at, half), width - half), y: edge + (out > 0 ? 16 : -7), text, anchor: 'middle', fill: TEXT },
      );
    }
    if (scale.type === 'band') {
      (option.groups ?? []).forEach((keyOf, level) => {
        const y = edge + out * (X_PX + level * GROUP_PX);
        const rule = (x: number): Mark => ({ kind: 'line', x1: x, x2: x, y1: y - out * TICK_PX, y2: y + out * GROUP_PX, stroke: AXIS, strokeWidth: 1 });
        for (const g of bandGroups(scale, keyOf)) {
          const [l, r] = [Math.max(Math.min(g.start, g.end), lo), Math.min(Math.max(g.start, g.end), hi)];
          if (r <= l) continue;
          marks.push(rule(l), rule(r));
          const text = axis.info.text(g.key);
          if (measure(text) <= r - l) marks.push({ kind: 'text', x: (l + r) / 2, y: y + (out > 0 ? 13 : -5), text, anchor: 'middle', fill: TEXT });
        }
      });
    }
    if (option.label !== undefined) {
      const y = edge + out * (axis.size - 4);
      marks.push({ kind: 'text', x: area.x + area.width / 2, y: out > 0 ? y : y + 11, text: option.label, anchor: 'middle', weight: 600, fill: TEXT });
    }
    return marks;
  }
  marks.push({ kind: 'line', x1: edge, x2: edge, y1: area.y, y2: area.y + area.height, stroke: AXIS, strokeWidth: 1 });
  for (const i of kept) {
    const { at } = ticks[i]!;
    const text = cut(ticks[i]!.text, axis.size - TICK_PX - 2, measure);
    if (!text) continue;
    marks.push(
      { kind: 'line', x1: edge, x2: edge + out * TICK_PX, y1: at, y2: at, stroke: AXIS, strokeWidth: 1 },
      { kind: 'text', x: edge + out * (TICK_PX + 2), y: Math.min(Math.max(at, LINE_PX / 2), height - LINE_PX / 2), text, anchor: out > 0 ? 'start' : 'end', baseline: 'central', fill: TEXT },
    );
  }
  if (option.label !== undefined) marks.push({ kind: 'text', x: edge + out * (axis.size - 4), y: area.y - 8, text: option.label, anchor: out > 0 ? 'end' : 'start', weight: 600, fill: TEXT });
  return marks;
}
