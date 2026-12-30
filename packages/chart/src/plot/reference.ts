/**
 * Reference lines, areas, and points: factory values, so a plot without references never carries this file. The
 * container reads them through `ReferencePlug`: it checks their axes when it reads the options and draws areas under
 * the grid, and lines, points, and labels over the series.
 */
import type { AxisModel } from './axes.ts';
import { at2, type AxisScale, type Category, type Frame, type PlotMark } from './draw.ts';

/** Where a reference's label sits along it: a horizontal one's left, middle, or right, a vertical one's top, middle, or bottom. Mirrored in a right-to-left host. */
export type ReferenceLabelAt = 'start' | 'middle' | 'end';

interface ReferenceText {
  /** Text drawn with the reference; left out where it does not fit the plot area. */
  readonly label?: string;
  /** Default `end` for a line or area, `middle` for a point. */
  readonly labelAt?: ReferenceLabelAt;
  /** CSS color of the line, area, or point. Defaults: `--fs-chart-text` for lines and points, `--fs-chart-area` for areas. */
  readonly color?: string;
}

/** One value on an x axis (a vertical line) or a y axis (a horizontal line): a number, a time's wall value, or a category, drawn at its band's middle. */
export type ReferenceLineOptions = ({ readonly x: Category; readonly y?: undefined } | { readonly y: Category; readonly x?: undefined }) &
  ReferenceText & {
    /** The axis id. Default the first axis of that direction. */
    readonly axis?: string;
    /** Dash and gap lengths in px. Default solid. */
    readonly dash?: readonly number[];
  };

/** A span between two values of one axis, ends in either order. A category end covers its whole band and half the gap on each side. */
export type ReferenceAreaOptions = (
  | { readonly x: readonly [Category, Category]; readonly y?: undefined }
  | { readonly y: readonly [Category, Category]; readonly x?: undefined }
) &
  ReferenceText & {
    /** The axis id. Default the first axis of that direction. */
    readonly axis?: string;
  };

/** A point at an x and a y value. */
export interface ReferencePointOptions extends ReferenceText {
  readonly x: Category;
  readonly y: Category;
  /** Axis ids. Default the first axis of each direction. */
  readonly xAxis?: string;
  readonly yAxis?: string;
}

declare const REFERENCE: unique symbol;
/** A reference `referenceLine`, `referenceArea`, or `referencePoint` makes. Pass it in `references`; it has no members to read. */
export interface PlotReference {
  readonly [REFERENCE]: true;
}

/** What the container reads of a reference. */
export interface ReferencePlug {
  /** Throws RangeError when an axis it is on is not among `axes`. A plot without axes draws nothing and checks nothing. */
  check(axes: readonly AxisModel[]): void;
  /** Marks in the plot area, left to right, none outside it: those under the grid, then those over the series. */
  marks(frame: Frame): readonly [under: readonly PlotMark[], over: readonly PlotMark[]];
}

type XY = 'x' | 'y';
const TEXT = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';
const AREA = 'var(--fs-chart-area,var(--fs-muted,#eef2ff))';
const GAP = 5;
const SIZE = 12;

/** The px span a value covers on `s`: a band's whole step, else one px value. Empty for a value not on the axis. */
function span(s: AxisScale, v: Category): readonly number[] {
  if (s.type === 'band') {
    const lo = s.map(v);
    if (lo === undefined) return [];
    const pad = (Math.abs(s.step) - s.bandwidth) / 2;
    return [lo - pad, lo + s.bandwidth + pad];
  }
  const px = s.type === 'point' ? s.map(v) : s.type === 'time' ? s.map(Number(v) as never) : s.map(Number(v));
  return px === undefined || Number.isNaN(px) ? [] : [px];
}
/** A value's px: a band's middle. Undefined off the axis. */
const pxOf = (s: AxisScale, v: Category): number | undefined => {
  const p = span(s, v);
  return p.length === 0 ? undefined : (p[0]! + p.at(-1)!) / 2;
};

function plug(axes: readonly (readonly [XY, string | undefined])[], marks: ReferencePlug['marks']): PlotReference {
  const p: ReferencePlug = {
    check: (models) => {
      for (const [dir, id] of axes)
        if (models.length > 0 && !models.some((a) => a.dir === dir && (id === undefined || a.info.id === id))) throw new RangeError(`no ${dir} axis ${id ?? ''} for a reference`.replace('  ', ' '));
    },
    marks,
  };
  return p as unknown as PlotReference;
}

/**
 * `o.label` along a side from `lo` to `hi` px on axis `along`, at `cross` px on the other axis. `room` is the px across
 * an area the label must fit in, centered; a line's or point's label sits beside it instead, a vertical line's on its
 * right or, at the area's right edge, its left. Left out where it does not fit.
 */
function labelOf(o: ReferenceText, f: Frame, along: XY, lo: number, hi: number, cross: number, room?: number): PlotMark[] {
  if (!o.label) return [];
  const at = o.labelAt ?? 'end';
  const { area } = f;
  const w = f.measure(o.label, SIZE);
  if (along === 'x') {
    if (w > hi - lo - 2 * GAP || (room !== undefined && SIZE > room)) return [];
    const [x, anchor] = at === 'start' ? [lo + GAP, 'start' as const] : at === 'end' ? [hi - GAP, 'end' as const] : [(lo + hi) / 2, 'middle' as const];
    return [{ kind: 'text', x: at2(x), y: at2(cross), text: o.label, anchor, baseline: room === undefined ? 'alphabetic' : 'central', size: SIZE, fill: TEXT }];
  }
  if (room === undefined ? w + GAP > area.width : w > room) return [];
  const [y, baseline] = at === 'start' ? [lo + GAP + SIZE / 2, 'central' as const] : at === 'end' ? [hi - GAP, 'alphabetic' as const] : [(lo + hi) / 2, 'central' as const];
  const [x, anchor] = room !== undefined ? [cross, 'middle' as const] : cross + w <= area.x + area.width ? [cross, 'start' as const] : [cross - 2 * GAP, 'end' as const];
  return [{ kind: 'text', x: at2(x), y: at2(y), text: o.label, anchor, baseline, size: SIZE, fill: TEXT }];
}

/** The baseline of a label above `y`, or below it where the area's top would cut it. */
const besideY = (f: Frame, y: number, gap: number): number => (y - gap - SIZE >= f.area.y ? y - gap : y + gap + SIZE);

const dirOf = (o: { readonly x?: unknown }): XY => (o.x === undefined ? 'y' : 'x');
const scaleOf = (f: Frame, dir: XY, id: string | undefined): AxisScale => f[dir](id as string);

/** A line across the plot area at one axis value. Throws RangeError, when the plot reads it, for an axis id not there. Not drawn outside the area. */
export function referenceLine(options: ReferenceLineOptions): PlotReference {
  const dir = dirOf(options);
  return plug([[dir, options.axis]], (f) => {
    const px = pxOf(scaleOf(f, dir, options.axis), (options.x ?? options.y)!);
    const { area } = f;
    const [lo, hi] = dir === 'x' ? [area.x, area.x + area.width] : [area.y, area.y + area.height];
    if (px === undefined || px < lo - 0.5 || px > hi + 0.5) return [[], []];
    const p = at2(px);
    const stroke = options.color ?? TEXT;
    const paint = { stroke, strokeWidth: 1, ...(options.dash && { dash: options.dash }) };
    const over: PlotMark[] =
      dir === 'x'
        ? [{ kind: 'line', x1: p, y1: area.y, x2: p, y2: area.y + area.height, ...paint }, ...labelOf(options, f, 'y', area.y, area.y + area.height, p + GAP)]
        : [{ kind: 'line', x1: area.x, y1: p, x2: area.x + area.width, y2: p, ...paint }, ...labelOf(options, f, 'x', area.x, area.x + area.width, besideY(f, p, GAP))];
    return [[], over];
  });
}

/** A band between two values of one axis, cut to the plot area, under the grid and series; its label is over the series. Throws RangeError, when the plot reads it, for an axis id not there. */
export function referenceArea(options: ReferenceAreaOptions): PlotReference {
  const dir = dirOf(options);
  return plug([[dir, options.axis]], (f) => {
    const s = scaleOf(f, dir, options.axis);
    const ends = (options.x ?? options.y)!.flatMap((v) => span(s, v));
    if (ends.length < 2) return [[], []];
    const { area } = f;
    const [a0, a1] = dir === 'x' ? [area.x, area.x + area.width] : [area.y, area.y + area.height];
    const [lo, hi] = [Math.max(a0, Math.min(...ends)), Math.min(a1, Math.max(...ends))];
    if (!(hi > lo)) return [[], []];
    const fill = options.color ?? AREA;
    const rect: PlotMark =
      dir === 'x'
        ? { kind: 'rect', x: at2(lo), y: area.y, width: at2(hi - lo), height: area.height, fill }
        : { kind: 'rect', x: area.x, y: at2(lo), width: area.width, height: at2(hi - lo), fill };
    const mid = (lo + hi) / 2;
    return [[rect], dir === 'x' ? labelOf(options, f, 'y', area.y, area.y + area.height, mid, hi - lo) : labelOf(options, f, 'x', area.x, area.x + area.width, mid, hi - lo)];
  });
}

/** A dot at an x and a y value, its label above it. Throws RangeError, when the plot reads it, for an axis id not there. Not drawn outside the area. */
export function referencePoint(options: ReferencePointOptions): PlotReference {
  return plug(
    [
      ['x', options.xAxis],
      ['y', options.yAxis],
    ],
    (f) => {
      const [x, y] = [pxOf(scaleOf(f, 'x', options.xAxis), options.x), pxOf(scaleOf(f, 'y', options.yAxis), options.y)];
      const { area } = f;
      if (x === undefined || y === undefined || x < area.x - 0.5 || x > area.x + area.width + 0.5 || y < area.y - 0.5 || y > area.y + area.height + 0.5) return [[], []];
      const color = options.color ?? TEXT;
      const dot: PlotMark = { kind: 'circle', cx: at2(x), cy: at2(y), r: 4, fill: color, stroke: 'var(--fs-chart-surface,var(--fs-bg,#fff))', strokeWidth: 1 };
      const at = options.labelAt ?? 'middle';
      // The label's box starting at the dot, ending there, or centered on it, along x.
      const w = options.label ? f.measure(options.label, SIZE) : 0;
      const [lo, hi] = at === 'start' ? [x - GAP, x + w + GAP] : at === 'end' ? [x - w - GAP, x + GAP] : [x - w / 2 - GAP, x + w / 2 + GAP];
      const fits = lo >= area.x - GAP && hi <= area.x + area.width + GAP;
      return [[], [dot, ...(fits ? labelOf({ ...options, labelAt: at }, f, 'x', lo, hi, besideY(f, y, 2 * GAP)) : [])]];
    },
  );
}
