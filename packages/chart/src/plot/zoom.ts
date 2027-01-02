/**
 * Zoom, pan, and brush of a plot's x and y axes. `zoomAxes` places each axis with `zoom` or `brush` for one draw;
 * `zoomControl` keeps the views and the selection and runs the reader's controls: keys, wheel, drags, and zoom sliders.
 * Views move through `src/zoom.ts`, whose grid is 60,000 steps: a category is one step, so band views snap to whole
 * categories, and a number axis spreads `STEPS` steps over its domain as drawn, so a log, symlog, or sqrt axis zooms and
 * pans in even steps of its drawn length.
 */
import { announce as sayIn } from '@flowact/dom/internal';
import { watchPinch, type Pinch } from '../parts/pinch.ts';
import { placeBox, visibleKey, type Box } from '../parts/cursor.ts';
import { PAN_KEYS, placeSlider, trackScale, zoomSlider, type Range as Span, type Slider } from '../parts/slider.ts';
import { brushRange, edgeView, panView, zoomView } from '../zoom.ts';
import { axisKey, scaleOf, type AxisModel } from './axes.ts';
import { mirrorBox, numericScale, type AxisScale, type Dir } from './draw.ts';
import type { Drawn, PlotAxes, Prepared } from './layout.ts';
import type { PlotMessages } from './messages.ts';
import type { OverviewControl, OverviewPlug, OverviewStrip, PlotOverview } from './overview.ts';
import type { PlotPartMessages } from './part-messages.ts';
import type { IconMap } from '../icons.ts';
import { bandScale, pointScale, scaleSpace, type Range } from './scale.ts';

/**
 * A part of axis `axis` (an x axis id, else a y axis id), in its values: category places, half-open `[from, to)`, on a
 * band or point axis; wall times in ms on a time axis; numbers on a number axis.
 */
export interface PlotRange {
  readonly axis: string;
  readonly from: number;
  readonly to: number;
}

/** An axis's `zoom` option beyond `true`. */
export interface PlotAxisZoom {
  /**
   * The narrowest view, in axis values. Default 1 category (2 on a point axis), an hour on a time axis, a hundredth of a
   * number axis as drawn. On a log, symlog, or sqrt axis the narrowest view is as long as `min` is drawn at the axis's low
   * end. A value not above 0 is the default.
   */
  readonly min?: number;
  /** Shows a zoom slider under an x axis: `true`, or `plotOverview()` for one with the whole plot drawn small in it. Default true. */
  readonly slider?: boolean | PlotOverview;
  /**
   * `discard` leaves the rows outside the view out of the other axes' domains, the table, and the keyboard path. A row's
   * place is its category, its `field` number, or its time on the axis; an axis without one keeps every row. Default `keep`.
   */
  readonly filter?: 'keep' | 'discard';
}

/** The step of `src/zoom.ts`'s grid. */
const STEP = 60_000;
/** Grid steps over a number axis's domain. */
const STEPS = 1e6;
const HOUR = 3_600_000;

/** An axis with `zoom` or `brush`, as one draw placed it. */
export interface ZoomAxis {
  readonly key: string;
  readonly id: string;
  readonly dir: Dir;
  /** `min` is a length in `space`. */
  readonly zoom: { readonly min: number; readonly slider: boolean; readonly filter: 'keep' | 'discard' } | undefined;
  readonly brush: boolean;
  /** A band or point axis: its values are category places. */
  readonly categorical: boolean;
  /** All of the axis, unzoomed: `[0, categories)`, the time domain, or the number domain. */
  readonly extent: Span;
  /** The part shown; null for all of it. */
  readonly view: Span | null;
  readonly scale: AxisScale;
  /** The value at `px` along the axis, left to right before the mirror for x: a category place on a band or point axis. */
  at(px: number): number;
  px(value: number): number;
  /** The cell a selection snaps to around `value`: a category, a tick cell, or the value itself. */
  cell(value: number): Span;
  /** The first and last value of `range` as text. */
  ends(range: Span): readonly [string, string];
  /** Axis values into the space the axis draws evenly, and back: the identity except on a log, symlog, or sqrt axis. */
  readonly space: { to(v: number): number; from(s: number): number };
  /** The grid value of axis value `v` is `(space.to(v) - origin) * per`. */
  readonly grid: readonly [origin: number, per: number];
}

/** `r` in the space `a` draws evenly, and back. */
const drawnSpan = ({ space }: ZoomAxis, r: Span): Span => ({ from: space.to(r.from), to: space.to(r.to) });
const valueSpan = ({ space }: ZoomAxis, r: Span): Span => ({ from: space.from(r.from), to: space.from(r.to) });
const gridOf = ({ space, grid: [o, per] }: ZoomAxis, v: number): number => (space.to(v) - o) * per;
const toGrid = (a: ZoomAxis, r: Span): Span => ({ from: gridOf(a, r.from), to: gridOf(a, r.to) });
const fromGrid = (a: ZoomAxis, r: Span | null): Span | null => r && valueSpan(a, { from: r.from / a.grid[1] + a.grid[0], to: r.to / a.grid[1] + a.grid[0] });

/** The view of `a` scaled by `factor` around value `at` (default the view's drawn middle); null for all of the axis. */
export function zoomed(a: ZoomAxis, factor: number, at?: number): Span | null {
  const view = a.view ?? a.extent;
  const d = drawnSpan(a, view);
  return fromGrid(a, zoomView(toGrid(a, view), toGrid(a, a.extent), factor, gridOf(a, at ?? a.space.from((d.from + d.to) / 2)), (a.zoom?.min ?? 0) * a.grid[1]));
}

/** `view` moved by `by`, a length in `space`, stopping at the ends; null without a view. */
export const panned = (a: ZoomAxis, by: number, view = a.view): Span | null => view && fromGrid(a, panView(toGrid(a, view), toGrid(a, a.extent), by * a.grid[1]));

/** The signed length in `space` from value `from` to value `to`: what `panned` takes. */
const drawnBy = ({ space }: ZoomAxis, from: number, to: number): number => space.to(to) - space.to(from);

/** The view with edge `edge` moved to value `at`; null for all of the axis. */
export function edged(a: ZoomAxis, edge: 'from' | 'to', at: number): Span | null {
  return fromGrid(a, edgeView(toGrid(a, a.view ?? a.extent), toGrid(a, a.extent), edge, gridOf(a, at), (a.zoom?.min ?? 0) * a.grid[1]));
}

/** The selection from the cell of `v` to the cell of `w`. */
export const brushOf = (a: ZoomAxis, v: number, w: number): Span => brushRange(v, w, a.cell);

/** `whole`, the unzoomed scale on `range`, over `view` instead. */
function zoomScale(a: AxisModel, whole: AxisScale, range: Range, view: Span): AxisScale {
  if (whole.type === 'band' || whole.type === 'point') {
    const [r0, r1] = whole.range;
    // Bands keep their gap; points keep the view's first and last point at the ends.
    const pad = whole.type === 'band' ? whole.gap : -1;
    const step = (r1 - r0) / (view.to - view.from + pad);
    const start = r0 - step * view.from;
    const scaled: Range = [start, start + step * (whole.domain.length + pad)];
    return whole.type === 'band' ? bandScale({ domain: whole.domain, range: scaled, gap: whole.gap }) : pointScale({ domain: whole.domain, range: scaled });
  }
  if (a.plug) return a.plug.scale(range, view);
  return scaleOf({ ...a, option: { ...a.option, domainLimit: 'strict' } }, range, { min: view.from, max: view.to });
}

/**
 * The axes of `p` with `zoom` or `brush`, placed on `area` and zoomed to `views` (by axis key). Extents come from
 * `base`, which holds every row when `p` holds only the rows in view.
 */
export function zoomAxes(p: Prepared, base: Prepared, area: Box, views: ReadonlyMap<string, Span> | undefined): Map<AxisModel, ZoomAxis> {
  const out = new Map<AxisModel, ZoomAxis>();
  for (const a of p.axes) {
    const { zoom, brush = false } = a.option;
    if (!zoom && !brush) continue;
    const key = axisKey(a.dir, a.info.id);
    const range: Range = a.dir === 'x' ? [area.x, area.x + area.width] : [area.y + area.height, area.y];
    const b = base.axes.find((m) => m.dir === a.dir && m.info.id === a.info.id) ?? a;
    const whole = scaleOf(b, range, base.domains.get(key));
    const categorical = whole.type === 'band' || whole.type === 'point';
    const extent: Span = categorical ? { from: 0, to: whole.domain.length } : whole.type === 'time' ? whole.domain : { from: whole.domain[0], to: whole.domain[1] };
    const space = scaleSpace(numericScale(whole) ? whole.type : 'linear');
    const [s0, s1] = [space.to(extent.from), space.to(extent.to)];
    const grid = categorical ? ([0, STEP] as const) : whole.type === 'time' ? ([0, 1] as const) : ([s0, (STEPS * STEP) / (s1 - s0)] as const);
    const given = typeof zoom === 'object' ? zoom : {};
    const fallback = categorical ? 1 : whole.type === 'time' ? HOUR : (s1 - s0) / 100;
    const asked = given.min !== undefined && given.min > 0 && numericScale(whole) && whole.type !== 'linear' ? space.to(extent.from + given.min) - s0 : given.min;
    const min = Math.max(whole.type === 'point' ? 2 : 0, asked !== undefined && asked > 0 ? asked : fallback);
    const z = zoom ? { min, slider: given.slider !== false, filter: given.filter ?? 'keep' } : undefined;
    const want = z && views?.get(key);
    const draft: ZoomAxis = { key, id: a.info.id, dir: a.dir, zoom: z, brush, categorical, extent, view: null, scale: whole, at: () => 0, px: () => 0, cell: (v) => ({ from: v, to: v }), ends: () => ['', ''], space, grid };
    // A view inside the extent and at least `min` wide stays as given; factor 1 moves another one in and widens it to `min`.
    const fits = (w: Span): boolean =>
      w.from >= extent.from && w.to <= extent.to && space.to(w.to) - space.to(w.from) >= min && w.to - w.from < extent.to - extent.from && (!categorical || (Number.isInteger(w.from) && Number.isInteger(w.to)));
    // A view a log axis cannot draw, from 0 or below, is all of it.
    const view = !want || !(want.to > want.from) || !Number.isFinite(space.to(want.from)) ? null : fits(want) ? { from: want.from, to: want.to } : zoomed({ ...draft, view: want }, 1, want.from);
    const scale = view ? zoomScale(a, whole, range, view) : a === b ? whole : scaleOf(a, range, p.domains.get(key));
    out.set(a, { ...draft, view, scale, ...reading(a, scale, extent) });
  }
  return out;
}

/** How `scale` reads px and values, cells, and text. */
function reading(a: AxisModel, scale: AxisScale, extent: Span): Pick<ZoomAxis, 'at' | 'px' | 'cell' | 'ends'> {
  const clamp = (v: number): number => Math.max(extent.from, Math.min(v, extent.to));
  if (scale.type === 'band' || scale.type === 'point') {
    const off = scale.type === 'band' ? -scale.gap / 2 : 0.5;
    const last = scale.domain.length - 1;
    const text = (i: number): string => a.info.text(scale.domain[Math.max(0, Math.min(i, last))]!);
    return {
      at: (px) => (scale.step === 0 ? 0 : (px - scale.range[0]) / scale.step + off),
      px: (v) => scale.range[0] + scale.step * (v - off),
      cell: (v) => {
        const c = Math.max(0, Math.min(Math.floor(v), last));
        return { from: c, to: c + 1 };
      },
      ends: (r) => [text(r.from), text(r.to - 1)],
    };
  }
  const ends = (r: Span): readonly [string, string] => [a.info.text(r.from), a.info.text(r.to)];
  if (scale.type === 'time') {
    return {
      at: (px) => scale.invert(px),
      px: (v) => scale.map(v as never),
      cell: (v) => {
        const t = Math.max(extent.from, Math.min(v, extent.to - 1));
        const tick = scale.ticks.find((k) => k.start <= t && t < k.end);
        return tick ? { from: Math.max(tick.start, extent.from), to: Math.min(tick.end, extent.to) } : { from: t, to: t };
      },
      ends,
    };
  }
  return { at: (px) => scale.invert(px), px: (v) => scale.map(v), cell: (v) => ({ from: clamp(v), to: clamp(v) }), ends };
}

/**
 * The rows `p` keeps in `views` of its `discard` axes and the axes to read them with, which keep their categories and
 * each row's place; undefined when no such axis is zoomed.
 */
export function inView(p: Prepared, views: ReadonlyMap<string, Span>, rows: readonly unknown[], axes: PlotAxes<never>): { rows: unknown[]; axes: PlotAxes<never> } | undefined {
  const cut = p.axes.flatMap((a) => {
    const view = views.get(axisKey(a.dir, a.info.id));
    return typeof a.option.zoom === 'object' && a.option.zoom.filter === 'discard' && view ? [{ a, view }] : [];
  });
  if (cut.length === 0) return undefined;
  const categorical = (a: AxisModel): boolean => a.info.scale === 'band' || a.info.scale === 'point';
  const keep = rows.flatMap((_, i) =>
    cut.every(({ a, view }) => {
      if (categorical(a)) {
        const c = a.info.category(i);
        return c < 0 || (c >= view.from && c < view.to);
      }
      const v = a.plug ? a.info.time(i) : a.info.value(i);
      return v === null || (v >= view.from && (a.plug ? v < view.to : v <= view.to));
    })
      ? [i]
      : [],
  );
  const pin = (dir: 'x' | 'y'): PlotAxes<never>['x'] => {
    const models = p.axes.filter((a) => a.dir === dir);
    const given = axes[dir]?.length ? axes[dir]! : [{}];
    return given.map((o, n) => {
      const { info, plug } = models[n]!;
      if (plug) return o;
      if (categorical(models[n]!)) return { ...o, categories: info.categories, field: (_: unknown, j: number) => info.categories[info.category(keep[j]!)] };
      return 'field' in o && o.field !== undefined ? { ...o, field: (_: unknown, j: number) => info.value(keep[j]!) } : o;
    }) as PlotAxes<never>['x'];
  };
  return { rows: keep.map((i) => rows[i]), axes: { ...axes, x: pin('x'), y: pin('y') as PlotAxes<never>['y'] } };
}

/** The views of the zoomable axes of `p` that `ranges` name, by axis key: an x axis first for an id both lists use. */
export function viewsOf(p: Prepared, ranges: readonly PlotRange[]): Map<string, Span> {
  const out = new Map<string, Span>();
  for (const r of ranges) {
    const a = p.axes.find((m) => m.info.id === r.axis && m.option.zoom);
    if (a && !out.has(axisKey(a.dir, a.info.id))) out.set(axisKey(a.dir, a.info.id), { from: r.from, to: r.to });
  }
  return out;
}

const sameRanges = (a: readonly PlotRange[], b: readonly PlotRange[]): boolean => a.length === b.length && a.every((r, i) => r.axis === b[i]!.axis && r.from === b[i]!.from && r.to === b[i]!.to);
/** How far a pointer moves before a press on the plot is a drag and not a click. */
const DRAG_PX = 3;

export interface ZoomHost {
  readonly doc: Document;
  readonly root: HTMLElement;
  /** The element the sliders go before. */
  readonly live: HTMLElement;
  readonly svg: SVGSVGElement;
  readonly rtl: boolean;
  readonly msgs: PlotMessages;
  readonly options: {
    readonly onZoomChange?: ((zoom: readonly PlotRange[]) => void) | undefined;
    readonly onBrush?: ((range: PlotRange | null) => void) | undefined;
    readonly icons?: IconMap | undefined;
    readonly partMessages?: PlotPartMessages | undefined;
  };
  drawn(): Drawn | undefined;
  /** The views asked for: the `zoom` option, `setZoom`, or the reader's last change. */
  ranges(): readonly PlotRange[];
  /** Keeps `ranges` as the views asked for and draws. */
  zoomTo(ranges: readonly PlotRange[]): void;
}

export interface ZoomControl {
  /** The views to draw `p` with, by axis key. Shows the sliders first, so the draw measures the room they leave. */
  views(p: Prepared): ReadonlyMap<string, Span>;
  /** After a draw `width` px wide: places the sliders and the selection. */
  place(width: number): void;
  /** The overview strips, top to bottom, as an output draws them. */
  strips(): readonly OverviewStrip[];
  /** Runs `+` (`=`), `-`, `0`, and Escape on the focused plot; true when it took the key. */
  key(e: KeyboardEvent): boolean;
  /**
   * After the keyboard cursor moved from the point drawn in `from` to the one in `to`: with `shift`, selects from where
   * the Shift moves began; pans a zoomed axis to the point. Gives what to announce in place of `said`.
   */
  moved(shift: boolean, from: Box | undefined, to: Box, said: string): string;
}

type Drag =
  | { readonly kind: 'brush'; readonly axis: ZoomAxis; readonly px: number; readonly start: number; readonly before: { key: string; range: Span } | null; moved: boolean }
  | { readonly kind: 'pan'; readonly axes: readonly ZoomAxis[]; readonly px: readonly number[] }
  | { readonly kind: 'slide'; readonly axis: ZoomAxis; readonly slider: Slider; readonly x: number }
  | { readonly kind: 'from' | 'to'; readonly axis: ZoomAxis; readonly slider: Slider };

/** The overview in the axis's `zoom.slider`. */
const overOf = ({ option: { zoom } }: AxisModel): OverviewPlug | undefined => (typeof zoom === 'object' && typeof zoom.slider === 'object' ? (zoom.slider as unknown as OverviewPlug) : undefined);

/** The zoom and brush state of a plot and the controls that change it. */
export function zoomControl(h: ZoomHost): ZoomControl {
  const { doc, svg, rtl, msgs, options } = h;
  let brushed: { readonly key: string; readonly range: Span } | null = null;
  /** The value a run of Shift moves started from. */
  let anchor: number | null = null;
  const sliders = new Map<string, Slider & { readonly over: OverviewControl | undefined }>();
  /** The plot the last draw was of, unzoomed. */
  let whole: Prepared;
  const brushEl = doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
  const paint = { class: 'fs-plot-brush', fill: 'var(--fs-chart-brush,var(--fs-primary,#257de0))', 'fill-opacity': '0.2', stroke: 'var(--fs-chart-brush,var(--fs-primary,#257de0))', 'pointer-events': 'none' };
  for (const [k, v] of Object.entries(paint)) brushEl.setAttribute(k, v);

  const axes = (): readonly ZoomAxis[] => h.drawn()?.zoom ?? [];
  const find = (key: string): ZoomAxis | undefined => axes().find((a) => a.key === key);
  const zoomable = (): readonly ZoomAxis[] => axes().filter((a) => a.zoom);
  const viewList = (next: ReadonlyMap<string, Span | null> = new Map()): PlotRange[] =>
    zoomable().flatMap((a) => {
      const v = next.has(a.key) ? next.get(a.key) : a.view;
      return v ? [{ axis: a.id, from: v.from, to: v.to }] : [];
    });
  /** Sets the views in `next` (null for all of an axis), draws, and reports them; false when nothing changed. */
  const apply = (next: ReadonlyMap<string, Span | null>): boolean => {
    const list = viewList(next);
    if (sameRanges(list, viewList())) return false;
    h.zoomTo(list);
    options.onZoomChange?.(list);
    return true;
  };
  const along = (e: Pick<MouseEvent, 'clientX' | 'clientY'>, dir: Dir): number => {
    const r = svg.getBoundingClientRect();
    return dir === 'x' ? (rtl ? r.right - e.clientX : e.clientX - r.left) : e.clientY - r.top;
  };

  const placeBrush = (width: number): void => {
    const a = brushed && find(brushed.key);
    const area = h.drawn()?.layout.area;
    if (!brushed || !a?.brush || !area) return placeBox(svg, brushEl, undefined);
    const [p, q] = [a.px(brushed.range.from), a.px(brushed.range.to)];
    const [lo, hi] = a.dir === 'x' ? [area.x, area.x + area.width] : [area.y, area.y + area.height];
    const [s, e] = [Math.max(Math.min(p, q), lo), Math.min(Math.max(p, q), hi)];
    if (e < s) return placeBox(svg, brushEl, undefined);
    const box = a.dir === 'x' ? { x: s, y: area.y, width: e - s, height: area.height } : { x: area.x, y: s, width: area.width, height: e - s };
    placeBox(svg, brushEl, rtl ? mirrorBox(box, width) : box);
  };
  let width = 0;
  const setBrush = (next: { readonly key: string; readonly range: Span } | null): void => {
    const same = next === brushed || (next && brushed && next.key === brushed.key && next.range.from === brushed.range.from && next.range.to === brushed.range.to);
    brushed = next;
    placeBrush(width);
    if (same) return;
    const a = next && find(next.key);
    options.onBrush?.(a && next ? { axis: a.id, from: next.range.from, to: next.range.to } : null);
  };

  let drag: Drag | null = null;
  /** Follows a primary press on `el` that `begin` makes a drag of, while `el` holds the pointer. */
  const draggable = (el: Element, begin: (e: PointerEvent) => Drag | null): void => {
    // Typed by hand: `instanceof PointerEvent` is false for an event from a plot in another frame's document.
    const on = (type: string, listener: (e: PointerEvent) => void): void => el.addEventListener(type, (e) => listener(e as PointerEvent));
    on('pointerdown', (e) => {
      if (e.button !== 0 || drag) return;
      const d = begin(e);
      if (!d) return;
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      drag = d;
    });
    on('pointermove', (e) => {
      if (drag && el.hasPointerCapture(e.pointerId)) dragTo(drag, e);
    });
    const end = (e: PointerEvent): void => {
      if (!drag || !el.hasPointerCapture(e.pointerId)) return;
      const d = drag;
      drag = null;
      // The page took the finger to scroll: what it moved on the way goes back.
      if (d.kind === 'pan' && e.type === 'pointercancel') apply(new Map(d.axes.map((a) => [a.key, a.view])));
      if (d.kind !== 'brush') return;
      anchor = null;
      if (e.type === 'pointercancel') setBrush(d.before);
      else if (!d.moved) setBrush(null);
      // A drag set the selection as it moved; report it once, at the end.
      else {
        const now = brushed;
        brushed = d.before;
        setBrush(now);
      }
    };
    on('pointerup', end);
    on('pointercancel', end);
  };
  const dragTo = (d: Drag, e: PointerEvent): void => {
    if (d.kind === 'brush') {
      const px = along(e, d.axis.dir);
      d.moved ||= Math.abs(px - d.px) >= DRAG_PX;
      if (!d.moved) return;
      brushed = { key: d.axis.key, range: brushOf(d.axis, d.start, d.axis.at(px)) };
      return placeBrush(width);
    }
    // The axes as the press found them, so each move pans from the view and scale it started on.
    if (d.kind === 'pan') return void apply(new Map(d.axes.map((a, i) => [a.key, panned(a, drawnBy(a, a.at(along(e, a.dir)), a.at(d.px[i]!)))])));
    const [per, at] = trackScale(d.slider, drawnSpan(d.axis, d.axis.extent), rtl);
    apply(new Map([[d.axis.key, d.kind === 'slide' ? panned(d.axis, (e.clientX - d.x) * per) : edged(d.axis, d.kind, d.axis.space.from(at(e.clientX)))]]));
  };
  draggable(svg, (e) => {
    const b = axes().find((a) => a.brush);
    if (b) return { kind: 'brush', axis: b, px: along(e, b.dir), start: b.at(along(e, b.dir)), before: brushed, moved: false };
    const shown = zoomable().filter((a) => a.view);
    return shown.length > 0 ? { kind: 'pan', axes: shown, px: shown.map((a) => along(e, a.dir)) } : null;
  });

  /** Two fingers at (x, y), from the views and scales they found, so the values under them stay under them. */
  const pinch = (x: number, y: number): Pinch | null => {
    const list = zoomable().map((a) => ({ a, at: a.at(along({ clientX: x, clientY: y }, a.dir)) }));
    if (list.length === 0) return null;
    // The first finger had begun to brush or pan; the pinch goes on from the view it left.
    if (drag?.kind === 'brush') {
      brushed = drag.before;
      placeBrush(width);
    }
    drag = null;
    const length = (a: ZoomAxis, v: Span): number => drawnBy(a, v.from, v.to);
    return (factor, clientX, clientY) =>
      void apply(new Map(list.map(({ a, at }) => {
        const v = zoomed(a, factor, at);
        const by = drawnBy(a, a.at(along({ clientX, clientY }, a.dir)), at);
        return [a.key, v && panned(a, (by * length(a, v)) / length(a, a.view ?? a.extent), v)];
      })));
  };

  const say = (a: ZoomAxis | undefined): void => a && sayIn(h.live, msgs.shown(...a.ends(a.view ?? a.extent)));
  /** A slider for the x axis `key`: its window pans with arrow keys and a drag, its grips move one edge. */
  const slider = (key: string, label: string | undefined, plug: OverviewPlug | undefined) => {
    const s = zoomSlider(doc, msgs.zoom(label));
    s.thumb.addEventListener('keydown', (e) => {
      const step = PAN_KEYS[visibleKey(e.key, rtl)];
      const a = find(key);
      if (step === undefined || !a?.zoom) return;
      e.preventDefault();
      if (!a.view) return;
      let by = step * drawnBy(a, a.view.from, a.view.to);
      if (a.categorical && Math.abs(by) < 1) by = Math.sign(by);
      apply(new Map([[key, panned(a, by)]]));
    });
    const begin = (kind: 'slide' | 'from' | 'to') => (e: PointerEvent): Drag | null => {
      const a = find(key);
      if (!a?.zoom || (kind === 'slide' && !a.view)) return null;
      return kind === 'slide' ? { kind, axis: a, slider: s, x: e.clientX } : { kind, axis: a, slider: s };
    };
    draggable(s.thumb, begin('slide'));
    draggable(s.grips[0], begin('from'));
    draggable(s.grips[1], begin('to'));
    return { ...s, over: plug?.mount(h, s, () => find(key), (view) => apply(new Map([[key, view]])) && say(find(key))) };
  };

  let pend = { zoom: 0, pan: 0 };
  let wheel = false;
  const onWheel = (e: WheelEvent): void => {
    const list = zoomable();
    if (list.length === 0) return;
    // A line is about 16 px, as browsers scroll a page.
    const [dx, dy] = [e.deltaX, e.deltaY].map((d) => (e.deltaMode === 1 ? d * 16 : d)) as [number, number];
    // Deltas add up until they move a view: a band view moves only by whole categories.
    if (e.ctrlKey) {
      e.preventDefault();
      pend.zoom += dy;
      if (apply(new Map(list.map((a) => [a.key, zoomed(a, 2 ** (pend.zoom / 100), a.at(along(e, a.dir)))])))) pend.zoom = 0;
    } else if (Math.abs(dx) > Math.abs(dy)) {
      const xs = list.filter((a) => a.dir === 'x' && a.view);
      if (xs.length === 0) return;
      e.preventDefault();
      pend.pan += rtl ? -dx : dx;
      const px = along(e, 'x');
      if (apply(new Map(xs.map((a) => [a.key, panned(a, drawnBy(a, a.at(px), a.at(px + pend.pan)))])))) pend.pan = 0;
    }
  };
  svg.addEventListener('blur', () => (anchor = null));

  return {
    views(p) {
      whole = p;
      const want = p.axes.filter((a) => a.dir === 'x' && a.option.zoom && (typeof a.option.zoom !== 'object' || a.option.zoom.slider !== false));
      for (const [key, s] of sliders) if (!want.some((a) => axisKey(a.dir, a.info.id) === key && !overOf(a) === !s.over)) {
        s.track.remove();
        sliders.delete(key);
      }
      for (const a of want) {
        const key = axisKey(a.dir, a.info.id);
        const s = sliders.get(key) ?? slider(key, a.option.label, overOf(a));
        sliders.set(key, s);
        s.track.hidden = false;
        s.over?.room(p);
        // Moved only when new: moving the focused window would blur it.
        if (!s.track.isConnected) h.root.insertBefore(s.track, h.live);
      }
      return viewsOf(p, h.ranges());
    },
    place(w) {
      width = w;
      const area = h.drawn()?.layout.area;
      for (const [key, s] of sliders) {
        const a = find(key);
        placeSlider(s, a?.zoom && area ? drawnSpan(a, a.extent) : undefined, a?.view ? drawnSpan(a, a.view) : null, rtl, (v) => msgs.shown(...a!.ends(valueSpan(a!, v))));
        if (!a || !area) continue;
        // `area` is before the mirror, so its x is from the inline start in both directions.
        s.track.style.marginInlineStart = `${area.x}px`;
        s.track.style.width = `${area.width}px`;
        s.over?.draw(whole, a, w, area);
      }
      placeBrush(w);
      const brushing = axes().some((a) => a.brush);
      // A finger scrolls the page along every axis it does not pan or brush, and two go to `pinch`.
      const free = ['x', 'y'].filter((dir) => !zoomable().some((a) => a.view && a.dir === dir)).map((dir) => `pan-${dir}`);
      svg.style.touchAction = brushing ? 'pan-y' : zoomable().length === 0 ? '' : free.join(' ') || 'none';
      svg.style.cursor = brushing ? 'crosshair' : '';
      // A non-passive wheel listener can hold back page scrolling, so a plot without a zoomable axis has none. The same goes for touch.
      if (!wheel && zoomable().length > 0) {
        wheel = true;
        svg.addEventListener('wheel', onWheel, { passive: false });
        watchPinch(svg.parentElement!, pinch);
      }
    },
    strips: () => [...sliders.values()].flatMap(({ over }) => over?.strip() ?? []),
    key(e) {
      if (e.key === 'Escape' && brushed) {
        e.preventDefault();
        anchor = null;
        setBrush(null);
        return true;
      }
      const factor = e.key === '+' || e.key === '=' ? 0.5 : e.key === '-' ? 2 : e.key === '0' ? 0 : undefined;
      const list = zoomable();
      if (factor === undefined || list.length === 0) return false;
      e.preventDefault();
      apply(new Map(list.map((a) => [a.key, factor === 0 ? null : zoomed(a, factor)])));
      say(find(list[0]!.key));
      return true;
    },
    moved(shift, from, to, said) {
      const mid = (b: Box, dir: Dir): number => (dir === 'x' ? b.x + b.width / 2 : b.y + b.height / 2);
      const b = axes().find((a) => a.brush);
      let text = said;
      if (shift && b) {
        anchor ??= b.at(mid(from ?? to, b.dir));
        setBrush({ key: b.key, range: brushOf(b, anchor, b.at(mid(to, b.dir))) });
        text = msgs.brushed(said, ...b.ends(brushed!.range));
      } else anchor = null;
      const pan = new Map<string, Span | null>();
      for (const a of zoomable()) {
        if (!a.view) continue;
        const c = a.cell(a.at(mid(to, a.dir)));
        const by = c.from < a.view.from ? drawnBy(a, a.view.from, c.from) : c.to > a.view.to ? drawnBy(a, a.view.to, c.to) : 0;
        if (by !== 0) pan.set(a.key, panned(a, by));
      }
      if (pan.size > 0) apply(pan);
      return text;
    },
  };
}

declare const ZOOM: unique symbol;
/** A zoom `plotZoom` makes. Pass it in the plot's `zoom`; it has no members to read. */
export interface PlotZoom {
  readonly [ZOOM]: true;
}

/** What the container reads of a zoom. */
export interface ZoomPlug {
  readonly axes: typeof zoomAxes;
  readonly inView: typeof inView;
  control(h: ZoomHost): ZoomControl;
}

/**
 * Runs the `zoom` and `brush` options of the plot's x and y axes: the keys, wheel, drags, and zoom sliders, the views in
 * `zoomed`, and the selection. A factory value, so a plot without it never carries this file; an axis with `zoom` or
 * `brush` in a plot without it is a RangeError.
 */
export function plotZoom(): PlotZoom {
  const plug: ZoomPlug = { axes: zoomAxes, inView, control: zoomControl };
  return plug as unknown as PlotZoom;
}
