/**
 * Options and a size to a draw list, without the DOM: `prepare` checks and reads the options once per change, `drawPlot`
 * places the axes and series at a size. `createPlot` and the output scene both draw through these.
 */
import { seriesColor } from '../parts/color.ts';
import { axisKey, axisMarks, domainOf, gridMarks, readAxes, scaleOf, type AxisModel, type AxisPlug, type PlotAxis } from './axes.ts';
import { made, mirror, type AxisIds, type AxisInfo, type AxisScale, type Box, type Category, type Coords, type Dir, type Extent, type Frame, type Kind, type Mark, type PlotLegendEntry, type PlotMark, type Series } from './draw.ts';
import type { WallTime } from '@flowact/time';
import type { PlotMessages } from './messages.ts';
import type { PlotPartMessages } from './part-messages.ts';
import type { PlotItem, ShownPoints } from './points.ts';
import type { RadiusAxis, RotationAxis } from './polar.ts';
import type { ZoomAxis, ZoomPlug } from './zoom.ts';
import type { ErrorPlug } from '../kinds/error-bars.ts';
import type { ReferencePlug } from './reference.ts';

/** The axis lists of a plot: x and y for series on those axes, rotation and radius for polar series. A time axis (`timeAxis`) is an `AxisPlug`. */
export interface PlotAxes<R> {
  readonly x?: readonly (PlotAxis<R, 'bottom' | 'top'> | AxisPlug)[] | undefined;
  readonly y?: readonly (PlotAxis<R, 'start' | 'end'> | AxisPlug)[] | undefined;
  readonly rotation?: readonly RotationAxis<R>[] | undefined;
  readonly radius?: readonly RadiusAxis<R>[] | undefined;
}

/** A series as prepared: its kind, what the kind read, and the axes it is on. */
export interface Entry {
  readonly kind: Kind<AxisIds, unknown>;
  readonly state: unknown;
  readonly id: string;
  readonly label: string;
  readonly slot: number;
  /** `color` of its options, else its slot color. */
  readonly color: string;
  /** Axis ids of a series on axes: x and y, or rotation and radius. */
  readonly x?: string;
  readonly y?: string;
  readonly rotation?: string;
  readonly radius?: string;
}

/** A legend entry with what it hides and shows: its series, or one point of it; `toggle` false for a color map's. */
export interface LegendItem {
  readonly entry: PlotLegendEntry;
  readonly series: string;
  readonly point: number | undefined;
  readonly toggle: boolean;
  readonly shown: boolean;
}

export interface Prepared {
  /** Undefined without series. */
  readonly coords: Coords | undefined;
  readonly axes: readonly AxisModel[];
  /** Number axes' domains by `axisKey`. */
  readonly domains: ReadonlyMap<string, Extent>;
  /** The series drawn: every one `hidden` does not name. */
  readonly entries: readonly Entry[];
  /** Every series' legend entries in series order, a hidden series' included. */
  readonly legend: readonly LegendItem[];
}

/**
 * Checks `list` and reads `rows` through its kinds and the axes. Throws RangeError, before anything changes, for
 * series ids or axis ids that repeat or are missing, series of different coordinates, and rows a kind cannot draw.
 * A series `hidden` names is left out before its kind reads the others, so stacks, shares, and domains are of the rest;
 * it is read alone only for its legend entries. An id that names no series hides nothing.
 */
export function prepare(list: readonly Series<never>[], rows: readonly unknown[], axes: PlotAxes<never>, number: Intl.NumberFormat, messages: PlotMessages, hidden: readonly (string | PlotItem)[] = [], parts?: PlotPartMessages): Prepared {
  const items = list.map(made);
  const coords = new Set(items.map((m) => m.kind.coords));
  if (coords.size > 1) throw new RangeError(`series on ${[...coords].map((c) => (typeof c === 'string' ? c : c.name)).join(' and ')} coordinates cannot share a plot`);
  const kinds = new Set(items.map((m) => m.kind));
  const coord = items[0]?.kind.coords;
  const polar = typeof coord === 'object' ? coord : undefined;
  if (coord === 'none' && kinds.size > 1) throw new RangeError(`${[...kinds].map((k) => k.name).join(' and ')} series cannot share a plot`);
  const models =
    coord === 'cartesian' ? [...readAxes('x', axes.x, rows, number), ...readAxes('y', axes.y, rows, number)] : polar ? polar.read(axes.rotation, axes.radius, rows, number) : [];
  const axis = (dir: Dir, id: string | undefined): AxisModel => {
    const found = models.find((a) => a.dir === dir && (id === undefined || a.info.id === id));
    if (!found) throw new RangeError(`no ${dir} axis ${id ?? ''}`.trimEnd());
    return found;
  };
  const ids = new Set<string>();
  const specs = items.map(({ kind, options }, slot) => {
    const id = options.id ?? `${kind.name}-${slot + 1}`;
    if (ids.has(id)) throw new RangeError(`two series have the id ${id}`);
    ids.add(id);
    const points = new Set(hidden.flatMap((h) => (typeof h === 'object' && h.series === id ? [h.index] : [])));
    return {
      options,
      slot,
      id,
      label: options.label ?? messages.series(slot + 1),
      color: options.color ?? seriesColor(slot),
      format: options.format ?? ((v: number) => number.format(v)),
      ...(points.size > 0 && { hidden: points }),
    };
  });
  const off = (id: string): boolean => hidden.includes(id);
  const states: unknown[] = [];
  const ctx = { messages, parts, locale: number.resolvedOptions().locale, axis: (dir: Dir, id: string | undefined): AxisInfo => axis(dir, id).info };
  for (const kind of kinds) {
    const mine = specs.filter((s) => items[s.slot]!.kind === kind && !off(s.id));
    const read = kind.prepare(mine, rows, ctx);
    mine.forEach((s, k) => (states[s.slot] = read[k]));
  }
  const legend = specs.flatMap((spec): LegendItem[] => {
    const { kind } = items[spec.slot]!;
    const shown = !off(spec.id);
    const state = shown ? states[spec.slot] : kind.prepare([spec], rows, ctx)[0];
    return kind.legend(state).map((entry) => ({ entry, series: spec.id, point: entry.point, toggle: !entry.fixed, shown: shown && !(entry.point !== undefined && spec.hidden?.has(entry.point)) }));
  });
  const entries: Entry[] = specs.filter((s) => !off(s.id)).map(({ options, slot, id, label, color }) => ({
    // A series with error bars has its kind with the whiskers on it.
    kind: (options as { readonly error?: ErrorPlug }).error?.on(items[slot]!.kind, specs[slot]!, rows, ctx) ?? items[slot]!.kind,
    state: states[slot],
    id,
    label,
    slot,
    color,
    ...(coord === 'cartesian' && { x: axis('x', options.x).info.id, y: axis('y', options.y).info.id }),
    ...(polar && { rotation: axis('rotation', options.rotation).info.id, radius: axis('radius', options.radius).info.id }),
  }));
  const domains = new Map<string, Extent>();
  for (const a of models) {
    const extents = entries.flatMap((e) => (e[a.dir] === a.info.id ? [e.kind.extent(e.state, a.dir)].filter((x) => x !== null) : []));
    const domain = domainOf(a, extents);
    if (domain) domains.set(axisKey(a.dir, a.info.id), domain);
  }
  return { coords: coord, axes: models, domains, entries, legend };
}

/** What overlay code reads of the last draw: the plot area and each axis's value-to-px function, before any rtl mirror. */
export interface PlotLayout {
  /** In px of the plot's svg. A polar plot's is the square around its outer circle. */
  readonly area: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  /** The area's middle: a polar plot's center. */
  readonly center: { readonly x: number; readonly y: number };
  /** True when the drawn plot is mirrored for a right-to-left host; the px here are not. */
  readonly rtl: boolean;
  /** The px of a value on x axis `id` (default the first): a band's middle, a point, or a number. Throws RangeError for an id not there. */
  x(id?: string): (value: string | number) => number;
  y(id?: string): (value: string | number) => number;
  /** The angle of a value on rotation axis `id` (default the first), in degrees from 12 o'clock, clockwise: a band's middle, a point, or a number. */
  rotation(id?: string): (value: string | number) => number;
  /** The px from `center` of a value on radius axis `id` (default the first). */
  radius(id?: string): (value: string | number) => number;
}

export interface DrawOptions {
  readonly width: number;
  readonly height: number;
  readonly rtl: boolean;
  readonly measure: (text: string, size?: number) => number;
  /** A mark color as the renderer paints it, its variables read: `Frame.color`. Default the color as given. */
  readonly color?: ((value: string) => string) | undefined;
  readonly overlay?: ((layout: PlotLayout) => readonly PlotMark[]) | undefined;
  /** Views of zoomed axes by axis key, in axis values. */
  readonly views?: ReadonlyMap<string, { readonly from: number; readonly to: number }> | undefined;
  /** Places the axes with `zoom` or `brush`: the plot's `plotZoom`. Default none: every axis whole. */
  readonly zoomAxes?: ZoomPlug['axes'] | undefined;
  /** What zoom extents come from when `p` holds only the rows in view. Default `p`. */
  readonly base?: Prepared | undefined;
  readonly references?: readonly ReferencePlug[] | undefined;
}

export interface Drawn {
  readonly layout: PlotLayout;
  /** The svg's width: in `rtl`, `marks` are mirrored in it, and the points' left-to-right boxes are mirrored into it to match. */
  readonly width: number;
  /** The area and scales the series were drawn with, left to right: what a pointer reads values back through. */
  readonly frame: Frame;
  /** Each series with its points, in series order. */
  readonly shown: readonly (ShownPoints & { readonly entry: Entry })[];
  /** True when no series has a point: nothing is drawn. */
  readonly empty: boolean;
  /** The draw list, bottom to top, mirrored in `rtl`. */
  readonly marks: readonly Mark[];
  /** The axes with `zoom` or `brush`. */
  readonly zoom: readonly ZoomAxis[];
  /** `marks[from, to)` is the series layer: what a canvas renderer may draw in place of the svg. */
  readonly layer: readonly [from: number, to: number];
}

/** px around the area on a side without an axis, so edge labels are not cut. */
const PAD = 8;
/** px above the area for horizontal y axis titles. */
const TITLE = 16;

/** The area inside the axes, and each drawn axis's line position: y for an x axis, x for a y axis. */
function place(axes: readonly AxisModel[], width: number, height: number): { area: Box; edges: Map<AxisModel, number> } {
  const drawn = axes.filter((a) => a.position !== 'none');
  const side = (p: string): number => drawn.filter((a) => a.position === p).reduce((s, a) => s + a.size, 0) || PAD;
  const titled = drawn.some((a) => a.dir === 'y' && a.option.label !== undefined);
  const [left, right, top, bottom] = [side('start'), side('end'), side('top') + (titled ? TITLE : 0), side('bottom')];
  const area = { x: left, y: top, width: Math.max(0, width - left - right), height: Math.max(0, height - top - bottom) };
  const edges = new Map<AxisModel, number>();
  const offset: Record<string, number> = {};
  for (const a of drawn) {
    const o = offset[a.position] ?? 0;
    offset[a.position] = o + a.size;
    edges.set(a, a.position === 'bottom' ? area.y + area.height + o : a.position === 'top' ? area.y - o : a.position === 'start' ? area.x - o : area.x + area.width + o);
  }
  return { area, edges };
}

const pxOf = (s: AxisScale) => (v: Category): number =>
  s.type === 'band' ? (s.map(v) ?? Number.NaN) + s.bandwidth / 2 : s.type === 'point' ? (s.map(v) ?? Number.NaN) : s.type === 'time' ? s.map(Number(v) as WallTime) : s.map(Number(v));

/** `p` drawn at a size: the reference areas, the axes, the series' marks, the reference lines and points, the labels, and the overlay, in layer order. */
export function drawPlot(p: Prepared, o: DrawOptions): Drawn {
  const { width, height, rtl, measure } = o;
  const domain = (a: AxisModel): Extent | undefined => p.domains.get(axisKey(a.dir, a.info.id));
  const polar = typeof p.coords === 'object' ? p.coords.place(p.axes, domain, width, height, measure) : undefined;
  const { area, edges } = p.coords === 'cartesian' ? place(p.axes, width, height) : { area: polar?.area ?? { x: 0, y: 0, width, height }, edges: new Map<AxisModel, number>() };
  const zoomed = p.coords === 'cartesian' && o.zoomAxes ? o.zoomAxes(p, o.base ?? p, area, o.views) : new Map<AxisModel, ZoomAxis>();
  const scales = polar?.scales ?? new Map(p.axes.map((a) => [a, zoomed.get(a)?.scale ?? scaleOf(a, a.dir === 'x' ? [area.x, area.x + area.width] : [area.y + area.height, area.y], domain(a))] as const));
  const scale = (dir: Dir, id: string | undefined): AxisScale => {
    const a = p.axes.find((m) => m.dir === dir && (id === undefined || m.info.id === id));
    if (!a) throw new RangeError(`no ${dir} axis ${id ?? ''}`.trimEnd());
    return scales.get(a)!;
  };
  const center = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
  const frame: Frame = { area, center, x: (id) => scale('x', id), y: (id) => scale('y', id), rotation: (id) => scale('rotation', id), radius: (id) => scale('radius', id), measure, color: o.color ?? ((v) => v) };
  const layout: PlotLayout = {
    area,
    center,
    rtl,
    x: (id) => pxOf(scale('x', id)),
    y: (id) => pxOf(scale('y', id)),
    rotation: (id) => pxOf(scale('rotation', id)),
    radius: (id) => pxOf(scale('radius', id)),
  };
  const categorical = (id: string | undefined, dir: Dir): AxisInfo | undefined => {
    const info = id === undefined ? undefined : p.axes.find((a) => a.dir === dir && a.info.id === id)?.info;
    return info && (info.scale === 'band' || info.scale === 'point') ? info : undefined;
  };
  const shown = p.entries.map((entry) => ({
    entry,
    id: entry.id,
    label: entry.label,
    points: entry.kind.points(entry.state, frame),
    axis: categorical(entry.x, 'x') ?? categorical(entry.y, 'y') ?? categorical(entry.rotation, 'rotation') ?? categorical(entry.radius, 'radius'),
    tables: entry.kind.tables && (() => entry.kind.tables!(entry.state)),
  }));
  const empty = shown.every((s) => s.points.length === 0);
  const zoom = [...zoomed.values()];
  if (empty) return { layout, width, frame, shown, empty, marks: [], layer: [0, 0], zoom };
  // Series, their labels, and references stay inside the area along a zoomed direction.
  const cut = (dir: Dir): boolean => zoom.some((z) => z.view && z.dir === dir);
  const clip = (items: readonly Mark[]): readonly Mark[] =>
    items.length > 0 && (cut('x') || cut('y'))
      ? [{ kind: 'clip', ...(cut('x') ? { x: area.x, width: area.width } : { x: 0, width }), ...(cut('y') ? { y: area.y, height: area.height } : { y: 0, height }), items: items as PlotMark[] }]
      : items;
  const firsts = ['x', 'y'].map((dir) => p.axes.find((a) => a.dir === dir));
  const withDomain = (a: AxisModel): boolean => (a.plug ? !a.plug.empty : a.info.scale === 'band' || a.info.scale === 'point' || p.domains.has(axisKey(a.dir, a.info.id)));
  const refs = (o.references ?? []).map((r) => r.marks(frame));
  const under = clip(refs.flatMap((r) => r[0]));
  const grid = [...firsts.flatMap((a) => (a && withDomain(a) ? gridMarks(a, scales.get(a)!, area) : [])), ...(polar?.grid ?? [])];
  // Every series mark names its series, for highlight and fade.
  const series = clip(p.entries.flatMap((e, k) => e.kind.draw(e.state, frame).map((m) => (m.item || m.series !== undefined ? m : { ...m, series: k }))));
  const marks: Mark[] = [
    ...under,
    ...grid,
    ...series,
    ...clip(refs.flatMap((r) => r[1])),
    ...p.axes.flatMap((a) => (edges.has(a) && withDomain(a) ? axisMarks(a, scales.get(a)!, edges.get(a)!, area, width, height, measure) : [])),
    ...(polar?.marks ?? []),
    ...clip(p.entries.flatMap((e) => e.kind.labels(e.state, frame))),
    ...(o.overlay?.(layout) ?? []),
  ];
  return { layout, width, frame, shown, empty, marks: rtl ? mirror(marks, width) : marks, layer: [under.length + grid.length, under.length + grid.length + series.length], zoom };
}
