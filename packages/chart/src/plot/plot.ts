import { announce as sayIn, watchMenu } from '@flowact/dom/internal';
import { adoptStyle, onThemeChange } from '../adopt-style.ts';
import { icon, ICON_STYLE, type IconMap } from '../icons.ts';
import type { AnimationPlug, Drawing, PlotAnimation } from './animate.ts';
import { colors } from '../parts/color.ts';
import { liveRegion, placeBox, visibleKey } from '../parts/cursor.ts';
import { fillLegend, legendList } from '../parts/legend.ts';
import { PARTS_STYLE } from '../parts/style.ts';
import { dataTables } from '../parts/tables.ts';
import type { PlotAxis } from './axes.ts';
import type { PlotRenderer, Renderer } from './canvas.ts';
import type { CursorLink, CursorPlug, PlotCursor } from './cursor.ts';
import { made, mirrorBox, mirrorPath, type Mark, type PlotMark, type Series } from './draw.ts';
import type { DrillPlug, DrillStep, PlotDrill } from './drill.ts';
import type { HighlightPlug, PlotHighlight } from './highlight.ts';
import { drawPlot, prepare, type Drawn, type PlotAxes, type PlotLayout, type Prepared } from './layout.ts';
import type { LegendPlug, PlotLegend } from './legend.ts';
import { DEFAULT_PLOT_MESSAGES, type PlotMessages } from './messages.ts';
import type { PlotPartMessages } from './part-messages.ts';
import type { MarkMenuInfo, PressInfo } from '../parts/press.ts';
import { itemOf, keepAt, moveAt, tablesOf, type At, type PlotItem } from './points.ts';
import type { RadiusAxis, RotationAxis } from './polar.ts';
import type { PlotReference, ReferencePlug } from './reference.ts';
import { PLOT_STATE } from './state.ts';
import type { TimeAxis } from './time-axis.ts';
import type { PlotToolbar, ToolbarPlug } from './toolbar.ts';
import type { PlotTooltip, TooltipContext, TooltipPlug } from './tooltip.ts';
import { pathText, svgMarks } from './svg.ts';
import type { PlotRange, PlotZoom, ZoomControl, ZoomPlug } from './zoom.ts';

export interface PlotOptions<R> {
  /** What to draw, made by kind factories such as `bar`. Series of one plot share its axes. */
  readonly series: readonly Series<R>[];
  /** The rows every series reads through its fields. Default none. */
  readonly dataset?: readonly R[];
  /** x axes. Default one band axis at the bottom for series on axes. */
  readonly x?: readonly (PlotAxis<R, 'bottom' | 'top'> | TimeAxis<R>)[];
  /** y axes. Default one linear axis at the start for series on axes. */
  readonly y?: readonly PlotAxis<R, 'start' | 'end'>[];
  /** Rotation axes. Default one band axis over a whole turn for polar series. */
  readonly rotation?: readonly RotationAxis<R>[];
  /** Radius axes. Default one linear axis from the center to the outer circle for polar series. */
  readonly radius?: readonly RadiusAxis<R>[];
  /** The plot's name: the start of the image's name and the table caption. Default `messages.plot`. */
  readonly label?: string;
  /** BCP 47 tag for number text. Default the runtime's. */
  readonly locale?: string;
  readonly messages?: Partial<PlotMessages>;
  /** Texts of the series kinds and the toolbar, under the `messages` each of them has itself. */
  readonly partMessages?: PlotPartMessages;
  /** Replaces the data table toggle's `chevron-right` (turned down when open) with SVG path data or markup. */
  readonly icons?: IconMap;
  /** Shows `messages.loadingText` instead of the plot. Default false. */
  readonly loading?: boolean;
  /** Shows the legend: `true` a plain row of items above the plot, `plotLegend(options)` placed, with a color map's ramp and toggles. Default true. */
  readonly legend?: boolean | PlotLegend;
  /** Series ids and points of a kind colored by category (pie, funnel) not drawn. They keep their legend items. Default none. */
  readonly hidden?: readonly (string | PlotItem)[];
  /** Called with the new hidden list when a legend toggle hides or shows a series or point; `setHidden` does not call it. */
  readonly onHiddenChange?: (hidden: readonly (string | PlotItem)[]) => void;
  /** Called when an item of a `plotLegend` legend is pressed. Setting it makes every item a button. */
  readonly onLegendClick?: (item: PlotLegendClick) => void;
  /** Marks drawn above the series and axes on each draw, in px of the layout given, mirrored with the plot in a right-to-left host. */
  readonly overlay?: (layout: PlotLayout) => readonly PlotMark[];
  /** `plotZoom()`: runs the `zoom` and `brush` options of the x and y axes. Default none, and an axis with either is a RangeError. */
  readonly zoom?: PlotZoom;
  /** The views of axes with `zoom`, in axis values. A range of another axis is left out. Default none: every axis whole. */
  readonly zoomed?: readonly PlotRange[];
  /** Called when the reader zooms or pans, with the view of every zoomed axis; not called by `setZoom`. */
  readonly onZoomChange?: (zoom: readonly PlotRange[]) => void;
  /** Called with each new selection of the axis with `brush`, and with null when the reader clears it. */
  readonly onBrush?: (range: PlotRange | null) => void;
  /** Lines, areas, and points at axis values, made by `referenceLine`, `referenceArea`, and `referencePoint`. Default none. */
  readonly references?: readonly PlotReference[];
  /** A row of buttons above the legend, made by `plotToolbar`. Default none. */
  readonly toolbar?: PlotToolbar<R>;
  /** `plotCanvas()`: draws the series' marks on one canvas once they pass its limits. Default svg at every size. */
  readonly renderer?: PlotRenderer;
  /** `plotHighlight(options)`: lights the point under the pointer or the keyboard cursor and fades the rest. Default none. */
  readonly highlight?: PlotHighlight;
  /** The highlighted point under `highlight`; `update` or `setHighlight` changes it. Default none. */
  readonly highlighted?: PlotItem | null;
  /** Called when the pointer or the keyboard highlights a point, with null when it leaves; not for `update` or `setHighlight`. */
  readonly onHighlightChange?: (item: PlotItem | null) => void;
  /** `plotAnimation()`: animates the first draw and each change of rows, series, axes, or loading. Default none. */
  readonly animation?: PlotAnimation;
  /** `plotTooltip()`: shows the values under the pointer and at the keyboard's point. Default none. */
  readonly tooltip?: PlotTooltip;
  /** The tooltip's content in place of the label and one line a value: a node, text, or null for no tooltip there. */
  readonly tooltipContent?: (ctx: TooltipContext) => Node | string | null;
  /** The item whose tooltip shows, without a pointer or the keyboard; null shows none. Default null. */
  readonly tooltipItem?: PlotItem | null;
  /** Called when the pointer, the keyboard, or Escape shows the tooltip of another item or hides it. Not called for `tooltipItem`. */
  readonly onTooltipItemChange?: (item: PlotItem | null) => void;
  /**
   * `plotCursor()`: the same one in several plots shows where the reader is in one of them in all, with a line and their
   * tooltips. Default none.
   */
  readonly cursor?: PlotCursor;
  /**
   * The reader pressed a mark: a click on it, or Enter on the point the keyboard cursor is on. The press reads the
   * mark element under the pointer, so a slice or a ribbon answers for its own shape; a kind that draws its points
   * in bulk, and a `plotCanvas` layer, leave no element per point, and a click on those reports nothing.
   */
  readonly onPress?: (press: PressInfo<R>) => void;
  /**
   * The reader asks for a menu on a mark: a right click, a long press lifted in place, or Shift+F10 or the menu key at the
   * keyboard cursor, once per gesture. It is found as `onPress` finds it. The app draws the menu at `x` and `y`.
   */
  readonly onMenu?: (menu: MarkMenuInfo<R>) => void;
  /**
   * `plotDrill(options)`: a press on a mark, or Enter, opens the level under it, and a path above the plot or Backspace
   * goes back. A press that opens a level does not go to `onPress`. Default none.
   */
  readonly drill?: PlotDrill<R>;
  /** The path to the level shown under `drill`, such as one `onDrillChange` gave. Default none: the first level, which is the plot's own options. */
  readonly drilled?: readonly DrillStep[];
  /** Called with the new path when the reader opens a level or goes back, before a level that loads has come; not by `setDrill`. */
  readonly onDrillChange?: (path: readonly DrillStep[]) => void;
}

/** A pressed legend item. */
export interface PlotLegendClick {
  /** The id of the series the item belongs to. */
  readonly series: string;
  /** The item's place among the series' legend items: a category, or a color map's step. */
  readonly index: number;
  readonly label: string;
}

/** The options `update` takes, each optional. A key given as undefined goes back to its default, as if left out at creation. */
// A new key is its name here and its line in PREPARES; `update` merges it into the state that draw reads.
export type PlotUpdate<R> = { readonly [K in 'series' | 'dataset' | 'x' | 'y' | 'rotation' | 'radius' | 'loading' | 'hidden' | 'references' | 'animation' | 'highlighted' | 'zoomed' | 'tooltipItem' | 'cursor' | 'drilled']?: PlotOptions<R>[K] | undefined };

export interface Plot<R> {
  /**
   * Applies the options given as one change: checks the next series, rows, and axes together, then draws once. Throws
   * RangeError for a combination it cannot draw and changes nothing. A series list of the same kinds with shallowly equal
   * options keeps the old one; an update with nothing else draws nothing new.
   */
  update(options: PlotUpdate<R>): void;
  /** Draws new rows with the same series and axes. Throws RangeError for rows a series cannot draw, and keeps the old ones. */
  setDataset(rows: readonly R[]): void;
  /** Draws new series. A list of the same kinds with shallowly equal options draws nothing new. */
  setSeries(series: readonly Series<R>[]): void;
  /** Replaces the axis lists given. */
  setAxes(axes: {
    readonly x?: readonly (PlotAxis<R, 'bottom' | 'top'> | TimeAxis<R>)[];
    readonly y?: readonly PlotAxis<R, 'start' | 'end'>[];
    readonly rotation?: readonly RotationAxis<R>[];
    readonly radius?: readonly RadiusAxis<R>[];
  }): void;
  setLoading(loading: boolean): void;
  /** Replaces the hidden series and points, without calling `onHiddenChange`. */
  setHidden(hidden: readonly (string | PlotItem)[]): void;
  /** Zooms to `zoom` as the `zoomed` option does, without calling `onZoomChange`. */
  setZoom(zoom: readonly PlotRange[]): void;
  /** Highlights `item`, or nothing for null, without calling `onHighlightChange`. A point not drawn highlights nothing. */
  setHighlight(item: PlotItem | null): void;
  /** Shows the tooltip of `item`, or hides it with null, as `tooltipItem` does. An item the plot does not show hides it. */
  setTooltipItem(item: PlotItem | null): void;
  /** Shows the level at `path`, loaded anew even when it shows now, without calling `onDrillChange`. Without `drill` it does nothing. */
  setDrill(path: readonly DrillStep[]): void;
  /** The last draw's area and scales, or null before a draw with a size. */
  layout(): PlotLayout | null;
  /** Removes the plot and its table. Calling it again does nothing. */
  destroy(): void;
}

// The svg stays out of flow: in flow, its drawn width becomes the root's min-content width, and a grid or flex parent can no longer shrink the plot.
// The draw list is already mirrored, so its svg is left to right and each text takes the direction of its first strong letter, as `dir=auto` does.
const STYLE = `
.fs-plot{position:relative;display:flex;flex-direction:column;height:var(--fs-chart-height,240px);overflow:hidden}
.fs-plot-box{position:relative;flex:1;min-height:0}
.fs-plot .fs-chart-svg{position:absolute;left:0;top:0;font:11px var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing)}
.fs-plot svg{direction:ltr}
.fs-plot text{unicode-bidi:plaintext}
.fs-plot-note{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:calc(12px * var(--fs-text-scale,1)) var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing);color:var(--fs-chart-text,var(--fs-muted-fg,#44546f));pointer-events:none}
.fs-plot-note[hidden]{display:none}
`;
/** How far, in px, a press may travel and still be a press on the mark and not a drag that brushed or panned. */
const PRESS_SLOP = 4;
const shallow = (a: object, b: object): boolean => {
  const keys = Object.keys(a);
  // `error` holds error bars, options of their own that an app makes anew with the series.
  return keys.length === Object.keys(b).length && keys.every((k) => {
    const [x, y] = [(a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]];
    return Object.is(x, y) || (k === 'error' && !!x && !!y && shallow(x, y));
  });
};
/** Whether a change of each `update` key reads the series, rows, and axes again, or only draws. */
const PREPARES: Readonly<Record<keyof PlotUpdate<unknown>, boolean>> = { series: true, dataset: true, x: true, y: true, rotation: true, radius: true, loading: false, hidden: true, references: true, animation: false, highlighted: false, zoomed: false, tooltipItem: false, cursor: false, drilled: false };
const refsOf = (s: { readonly references?: readonly PlotReference[] | undefined }): readonly ReferencePlug[] => (s.references ?? []) as unknown as readonly ReferencePlug[];
const sameSeries = (a: readonly Series<never>[], b: readonly Series<never>[]): boolean =>
  a.length === b.length && a.every((s, i) => made(s).kind === made(b[i]!).kind && shallow(made(s).options, made(b[i]!).options));

/**
 * A plot of `series` over `dataset` in `container`: one svg image with the axes and series, a legend, and a data table
 * after it. Throws RangeError for options or rows it cannot draw, before anything is mounted.
 */
export function createPlot<R>(container: HTMLElement, options: PlotOptions<R>): Plot<R> {
  const doc = container.ownerDocument;
  // Read once at creation, as the other components do: the plot is mirrored in an `rtl` host.
  const rtl = doc.defaultView?.getComputedStyle(container).direction === 'rtl';
  const msgs = { ...DEFAULT_PLOT_MESSAGES, ...options.messages };
  const name = options.label ?? msgs.plot;
  /** The name with the path of a drill down. */
  const title = (): string => drill?.name() ?? name;
  const number = new Intl.NumberFormat(options.locale);
  let state: PlotUpdate<R> = options;
  const zoomPlug = options.zoom as unknown as ZoomPlug | undefined;
  /** Throws for options or rows it cannot draw, before anything changes. */
  const read = (s: PlotUpdate<R>): Prepared => {
    const p = prepare((s.series ?? []) as readonly Series<never>[], s.dataset ?? [], s as unknown as PlotAxes<never>, number, msgs, s.hidden, options.partMessages);
    if (!zoomPlug && p.axes.some((a) => a.option.zoom || a.option.brush)) throw new RangeError('an axis with zoom or brush needs the plot option zoom: plotZoom()');
    for (const ref of refsOf(s)) ref.check(p.axes);
    return p;
  };
  let prepared = read(state);
  /** What the last draw read: `prepared`, or the rows in view under a `discard` zoom. */
  let shownFrom = prepared;
  // Constructed sheets, not a `<style>` element or `style` attributes, which a strict content security policy blocks.
  adoptStyle(container, PARTS_STYLE);
  adoptStyle(container, STYLE + ICON_STYLE);

  const root = doc.createElement('div');
  root.className = 'fs-plot';
  const legend = legendList(doc);
  const box = doc.createElement('div');
  box.className = 'fs-plot-box';
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'fs-chart-svg');
  svg.setAttribute('tabindex', '0');
  const note = doc.createElement('div');
  note.className = 'fs-plot-note';
  note.setAttribute('aria-hidden', 'true');
  box.append(svg, note);
  const live = liveRegion(doc);
  root.append(legend, box, live);
  const legendPlug = typeof options.legend === 'object' ? (options.legend as unknown as LegendPlug) : undefined;
  const fillPlug = legendPlug?.mount({
    ...{ container, root, list: legend, rtl, click: options.onLegendClick !== undefined },
    items: () => prepared.legend,
    hidden: () => state.hidden ?? [],
    clicked: (item, index) => options.onLegendClick?.({ series: item.series, index, label: item.entry.text }),
    hide(next) {
      plot.update({ hidden: next });
      options.onHiddenChange?.(next);
    },
  });
  if (options.toolbar) root.prepend((options.toolbar as unknown as ToolbarPlug).mount(container, name, () => plot, options.partMessages?.toolbar));
  const layer = (options.renderer as Renderer | undefined)?.mount(svg);
  /** The pointer plugs' shared search, so the highlight and the tooltip name the same point. */
  const pointer = {};
  const tip = (options.tooltip as unknown as TooltipPlug | undefined)?.mount({
    ...{ box, svg, pointer, messages: msgs, content: options.tooltipContent, change: options.onTooltipItemChange },
    item: options.tooltipItem ?? null,
    from: () => shownFrom,
  });
  let drawn: Drawn | undefined;
  let size = { width: 0, height: 0 };
  /** Outside the root, whose fixed height would clip it open. */
  const table = dataTables(doc, icon(container, 'chevron-right', options.icons), msgs.table, () => tables());
  const tables = () => tablesOf(drawn?.empty === false ? drawn.shown : [], title(), msgs);
  container.append(root, table.details);

  const context = doc.createElement('canvas').getContext('2d');
  let family = 'sans-serif';
  /**
   * Text width in the svg's font and letter spacing, measured before drawing so a draw list never holds text that does
   * not fit. A canvas without `letterSpacing` measures without the spacing.
   */
  const measure = (text: string, px = 11): number => {
    if (!context) return text.length * px * 0.6;
    context.font = `${px}px ${family}`;
    return context.measureText(text).width;
  };

  let cursor: At | null = null;
  const cursorRect = doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
  const cursorPath = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
  for (const e of [cursorRect, cursorPath]) e.setAttribute('class', 'fs-chart-cursor');
  const placeCursor = (): void => {
    const points = cursor && drawn?.shown[cursor.series]?.points;
    const shape = cursor && points?.shape?.(cursor.index);
    if (shape) {
      cursorPath.setAttribute('d', pathText(rtl ? mirrorPath(shape, size.width) : shape));
      svg.append(cursorPath);
    } else cursorPath.remove();
    const b = cursor && !shape ? points?.box(cursor.index) : undefined;
    placeBox(svg, cursorRect, b && (rtl ? mirrorBox(b, size.width) : b));
  };

  const zoom: ZoomControl | undefined = zoomPlug?.control({
    ...{ doc, root, live, svg, rtl, msgs, options },
    drawn: () => drawn,
    ranges: () => state.zoomed ?? [],
    zoomTo(ranges) {
      state = { ...state, zoomed: ranges };
      draw();
    },
  });
  /** The zoomed axes' views of the last draw, in axis values. */
  let views: ReturnType<ZoomControl['views']> = new Map();
  /** A mark color as the screen paints it: its variables read on the root now, then spelled as a canvas spells it. */
  const screenColor = (): ((value: string) => string) => {
    const read = colors('screen', root);
    return (value) => {
      const c = read(value);
      if (!context) return c;
      context.fillStyle = '#000';
      context.fillStyle = c;
      return String(context.fillStyle);
    };
  };
  /**
   * The draw at the last size with text widths from `m` and mark colors read by `c`: the screen's, and the output
   * scene's with its fonts and theme, zoomed as the screen.
   */
  const drawAt = (m: (text: string, px?: number) => number, c = screenColor()): Drawn | undefined =>
    state.loading ? undefined : drawPlot(shownFrom, { ...size, rtl, measure: m, color: c, overlay: options.overlay, zoomAxes: zoomPlug?.axes, views, base: prepared, references: refsOf(state) });
  /** The svg elements of the last draw list, one per mark while the series layer is in the svg. */
  let els: SVGElement[] = [];
  let onCanvas = false;
  const paintHighlight = (options.highlight as unknown as HighlightPlug | undefined)?.mount({
    ...{ doc, svg, box, measure },
    drawn: () => drawn,
    from: () => shownFrom,
    els: () => els,
    onCanvas: () => onCanvas,
    width: () => size.width,
    item: () => state.highlighted,
    cursor: () => cursor,
    point: (at) => userHighlight(at),
    pointer,
  });
  /** A highlight the pointer or the keyboard made: drawn, and reported when it changed. */
  const userHighlight = (at: At | null): void => {
    if (!paintHighlight) return;
    const next = at && drawn ? itemOf(drawn.shown, at) : null;
    const item = state.highlighted;
    if (next?.series === item?.series && next?.index === item?.index) return;
    state = { ...state, highlighted: next };
    paintHighlight();
    options.onHighlightChange?.(next);
  };

  /** The child of `parent` that holds `el`, or null for an `el` outside it. */
  const childOf = (parent: Element, el: Element | null): Element | null => {
    for (; el; el = el.parentElement) if (el.parentNode === parent) return el;
    return null;
  };
  /**
   * The point the mark element under the pointer draws, or null off the marks: the browser's own hit test, so a
   * slice or a ribbon answers for its own shape. A zoomed plot draws its series inside one clip mark, whose elements
   * are that element's children (layout.ts).
   */
  const markAt = (target: Element): At | null => {
    const top = drawn && !drawn.empty ? childOf(svg, target) : null;
    const at = top ? els.indexOf(top as SVGElement) : -1;
    const mark = at < 0 ? undefined : last.marks[at];
    const inner = mark?.kind === 'clip' ? (mark.items as readonly Mark[])[[...top!.children].indexOf(childOf(top!, target)!)] : mark;
    const slot = inner?.item?.series;
    const series = slot === undefined ? -1 : drawn!.shown.findIndex((s) => s.entry.slot === slot);
    return series < 0 ? null : { series, index: inner!.item!.index };
  };
  /**
   * Shown point `at`: its public item, and the dataset row its kind read it from. Null for a series or a point that a
   * draw between the press and the click dropped.
   */
  const pointOf = (at: At): Omit<PressInfo<R>, 'event'> | null => {
    const points = drawn?.shown[at.series]?.points;
    if (!points || at.index >= points.length) return null;
    const item = itemOf(drawn!.shown, at);
    const row = points.row?.(at.index);
    return { series: item.series, index: item.index, ...(row !== undefined && { row: (state.dataset ?? [])[row] }) };
  };
  const pressed = (at: At, e: Event): void => {
    const point = pointOf(at);
    if (point && !drill?.press(point as never)) options.onPress?.({ ...point, event: e });
  };

  let last: Drawing = { marks: [], shown: [] };
  /** `moved`: a change to animate, not a resize. */
  const draw = (moved = false): void => {
    const loading = state.loading ?? false;
    // First, so the svg is measured at the height the legend and the zoom sliders leave it.
    const items = options.legend === false || loading ? [] : prepared.legend;
    if (fillPlug) fillPlug(items);
    else fillLegend(legend, items.map((l) => l.entry));
    views = zoom?.views(prepared) ?? views;
    size = { width: box.clientWidth, height: box.clientHeight };
    svg.setAttribute('width', String(size.width));
    svg.setAttribute('height', String(size.height));
    const cs = doc.defaultView?.getComputedStyle(svg);
    family = cs?.fontFamily || family;
    if (context) context.letterSpacing = `${parseFloat(cs?.letterSpacing ?? '') || 0}px`;
    const before = drawn?.shown ?? [];
    const inside = loading || !zoomPlug ? undefined : zoomPlug.inView(prepared, views, state.dataset ?? [], state as unknown as PlotAxes<never>);
    shownFrom = inside ? read({ ...state, ...(inside.axes as object), dataset: inside.rows as R[] }) : prepared;
    drawn = drawAt(measure);
    const shown = drawn?.empty === false ? drawn.shown : [];
    const marks = drawn?.marks ?? [];
    const kept = layer ? layer.draw(marks, drawn?.layer ?? [0, 0], size.width, size.height) : marks;
    onCanvas = kept !== marks;
    els = svgMarks(doc, kept);
    svg.replaceChildren(...els);
    const drawing = { marks: kept, shown };
    if (moved && !onCanvas) (state.animation as unknown as AnimationPlug | undefined)?.play(svg, els, drawing, last);
    // Limit: a draw while a change plays starts from the last draw's end, not the frame on screen; start from computed styles if fast updates jump.
    last = drawing;
    note.hidden = shown.length > 0;
    note.textContent = loading ? msgs.loadingText : msgs.emptyText;
    const meter = shown[0]?.entry.kind.role === 'meter' ? shown[0].points : undefined;
    svg.setAttribute('role', meter ? 'meter' : 'img');
    const [now, min, max] = meter?.values(0) ?? [];
    const valued = { 'aria-valuenow': now, 'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuetext': meter?.text(0)[0] };
    for (const [k, v] of Object.entries(valued)) if (v === undefined || v === null) svg.removeAttribute(k);
    else svg.setAttribute(k, String(v));
    svg.setAttribute('aria-label', loading ? msgs.loading(title()) : shown.length === 0 ? msgs.empty(title()) : msgs.summary(title(), shown.map((s) => s.entry.kind.describe(s.entry.state))));
    cursor = cursor && keepAt(cursor, before, shown);
    zoom?.place(size.width);
    placeCursor();
    paintHighlight?.();
    table.fill();
    tip?.draw(drawn);
    link?.draw();
  };
  let link: CursorLink | undefined;
  const join = (): void => {
    link?.leave();
    link = (state.cursor as unknown as CursorPlug | undefined)?.join({ box, svg, rtl, drawn: () => drawn, from: () => shownFrom, tip: (item) => tip?.set(item ?? state.tooltipItem ?? null) });
  };

  svg.addEventListener('keydown', (e) => {
    if (drill?.key(e)) return;
    // One Escape closes an open tooltip and clears a brush; either takes the key.
    const closed = e.key === 'Escape' && tip?.close();
    const ctrl = e.ctrlKey && (e.key === 'Home' || e.key === 'End');
    if (e.altKey || e.metaKey || (e.ctrlKey && !ctrl) || !drawn || drawn.empty || (!ctrl && zoom?.key(e)) || closed) return void (closed && e.preventDefault());
    // Enter presses the point the cursor is on; nothing else in the plot takes it.
    if (e.key === 'Enter') return void (cursor && pressed(cursor, e));
    const key = ctrl ? `Ctrl+${e.key}` : visibleKey(e.key, rtl);
    const lists = drawn.shown.map((s) => s.points);
    const at = cursor && drawn.shown[cursor.series];
    const own = cursor && at ? at.entry.kind.move?.(at.entry.state, cursor.index, key) : undefined;
    const to = cursor && own !== undefined ? { series: cursor.series, index: own } : moveAt(key, cursor, lists);
    if (!to) return;
    e.preventDefault();
    const from = cursor && lists[cursor.series]!.box(cursor.index);
    cursor = to;
    placeCursor();
    userHighlight(to);
    let said = lists[to.series]!.say(to.index);
    if (drill) said = drill.say(pointOf(to) as never, said);
    sayIn(live, zoom ? zoom.moved(e.shiftKey, from ?? undefined, lists[to.series]!.box(to.index), said) : said);
    tip?.focus(to);
    link?.focus(to);
  });

  if (options.onPress || options.drill) {
    /** The point a press went down on, with where it started: a drag that brushes or pans is not a press on a mark. */
    let from: { readonly x: number; readonly y: number; readonly at: At | null } | null = null;
    // Read at the press, not at the click: a capture the zoom plug takes retargets the click to the svg itself.
    svg.addEventListener('pointerdown', (e) => void (from = e.button === 0 ? { x: e.clientX, y: e.clientY, at: markAt(e.target as Element) } : null));
    svg.addEventListener('click', (e) => {
      if (from?.at && drawn && Math.hypot(e.clientX - from.x, e.clientY - from.y) <= PRESS_SLOP) pressed(from.at, e);
    });
  }

  const drill = (options.drill as unknown as DrillPlug | undefined)?.mount({
    ...{ container, root, box, svg, live, name, icons: options.icons, messages: options.partMessages?.drill, loading: msgs.loading, options },
    state: () => state as never,
    apply: (change) => apply(change as PlotUpdate<R>),
    point(is) {
      cursor = (drawn?.shown ?? []).flatMap(({ points }, series) => Array.from({ length: points.length }, (_, index) => ({ series, index }))).find((at) => is(pointOf(at) as never)) ?? null;
      placeCursor();
    },
    mark(target) {
      const at = markAt(target);
      return at && (pointOf(at) as never);
    },
  });

  const offMenu = options.onMenu && watchMenu<R, Omit<PressInfo<R>, 'event'>>(root, (target, place) => {
    const at = place ? markAt(target) : svg.contains(target) ? cursor : null;
    return at && pointOf(at);
  }, options.onMenu, () => [cursorPath, cursorRect].find((e) => e.isConnected) ?? null);

  const apply = (change: PlotUpdate<R>): void => {
    const keep = change.series !== undefined && sameSeries((state.series ?? []) as readonly Series<never>[], change.series as readonly Series<never>[]);
    const keys = (Object.keys(change) as (keyof PlotUpdate<R>)[]).filter((k) => !(keep && k === 'series'));
    if (keys.length === 0) return;
    const next = { ...state, ...change, ...(keep && { series: state.series }) };
    if (keys.some((k) => PREPARES[k])) prepared = read(next);
    state = next;
    // A highlight or a tooltip item alone needs no new draw list; a zoom alone follows the pointer or a linked plot, so
    // it does not animate.
    const drawing = keys.filter((k) => k !== 'highlighted' && k !== 'tooltipItem' && k !== 'cursor');
    if (drawing.length > 0) draw(drawing.some((k) => k !== 'zoomed'));
    else if (keys.includes('highlighted')) paintHighlight?.();
    if (keys.includes('tooltipItem')) tip?.set(next.tooltipItem ?? null);
    if (keys.includes('cursor')) join();
  };

  if (!drill?.start()) draw(true);
  join();
  // Only a new size draws again: the observer's first call, at the size just drawn, would cut the first animation short.
  const resize = new ResizeObserver(() => {
    if (box.clientWidth !== size.width || box.clientHeight !== size.height) draw();
  });
  resize.observe(box);
  // A preset change can bring new fonts and colors: measure the labels again and repaint a canvas layer.
  const unTheme = onThemeChange(container, () => draw());
  let destroyed = false;
  const plot: Plot<R> = {
    update: (change) => (drill ? drill.update(change as never) : apply(change)),
    setZoom: (zoomed) => plot.update({ zoomed }),
    setDataset: (dataset) => plot.update({ dataset }),
    setSeries: (series) => plot.update({ series }),
    setAxes: (axes) => plot.update(axes),
    setLoading: (loading) => plot.update({ loading }),
    setHidden: (hidden) => plot.update({ hidden }),
    setHighlight: (highlighted) => plot.update({ highlighted }),
    setDrill: (drilled) => (drill ? drill.update({ drilled }, true) : undefined),
    setTooltipItem: (tooltipItem) => plot.update({ tooltipItem }),
    layout: () => (drawn && size.width > 0 && size.height > 0 ? drawn.layout : null),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      resize.disconnect();
      unTheme();
      layer?.destroy();
      link?.leave();
      tip?.destroy();
      offMenu?.();
      drill?.destroy();
      root.remove();
      table.details.remove();
    },
  };
  PLOT_STATE.set(plot, () => ({
    ...size,
    rtl,
    name: title(),
    summary: svg.getAttribute('aria-label') ?? name,
    locale: number.resolvedOptions().locale,
    root,
    legend: options.legend === false || state.loading ? [] : prepared.legend,
    legendPlug,
    draw: drawAt,
    tables,
    strips: zoom?.strips,
  }));
  return plot;
}
