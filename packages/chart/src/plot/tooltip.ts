/**
 * The plot tooltip: a box over the plot with the point under the pointer, or every series at the category
 * under it, the point the keyboard is on, or the point `setTooltipItem` gives. Only `plotTooltip` reaches this module,
 * so a plot without it carries none of it.
 */
import { placeTooltip } from '@flowact/dom/internal';
import { adoptStyle } from '../adopt-style.ts';
import { mirrorBox, type Box, type Mark } from './draw.ts';
import { sharedFinder, type PointerSearch } from './hit.ts';
import type { Drawn, Prepared } from './layout.ts';
import type { PlotMessages } from './messages.ts';
import { atOf, type At, type PlotItem } from './points.ts';
import { categoryAt, pointsAt, sharedAxis, svgPoint, type SharedAxis } from './pointer.ts';

export interface TooltipOptions {
  /**
   * `item`: the point under the pointer or the keyboard. `axis`: every series at that point's category. `none`: no
   * pointer or key opens it, only `tooltipItem` and `setTooltipItem`, with the default's rows. Default `axis` where every
   * shown series has its points on one band or point axis, as in one wide data table, else `item`; `axis` without such
   * an axis acts as `item`.
   */
  readonly trigger?: 'item' | 'axis' | 'none';
  /**
   * `pointer`: beside the pointer. `item`: beside the point, or the points of the category. `plot`: at the top of the
   * plot area beside the middle of the point, or of the category's points. Without a pointer, from the keyboard or
   * `setTooltipItem`, `pointer` goes beside the point. Default `pointer`.
   */
  readonly position?: 'pointer' | 'item' | 'plot';
  /** Orders the rows by their first value; rows without a value go last. Default `none`: series order. */
  readonly sort?: 'none' | 'ascending' | 'descending';
  /** Ids of series the tooltip leaves out. Their points open no tooltip. */
  readonly exclude?: readonly string[];
}

/** One series' line of a tooltip: the values of its point, as its data table cells show them. */
export interface TooltipRow {
  /** The series' id. */
  readonly series: string;
  /** The point's `PlotItem` index, or null where the series has no point at the category. */
  readonly index: number | null;
  /** The series' name. */
  readonly label: string;
  /** The point's drawn color, else the series' color. */
  readonly color: string;
  /** The value heads, one per value: `[label]` for a series of one value a point. */
  readonly head: readonly string[];
  /** The values, null for none. */
  readonly values: readonly (number | null)[];
  /** The values as text, `messages.noValue` for none. */
  readonly text: readonly string[];
}

/** What `tooltipContent` gets. */
export interface TooltipContext {
  /**
   * The item the tooltip is for: the pointer's or the keyboard's point, which the highlight lights too. With the `axis`
   * trigger and no such point among the rows, the point of the first row with one.
   */
  readonly item: PlotItem;
  /** The point's category or x as text: its data table row head. */
  readonly label: string;
  /** One row for the point, or with the `axis` trigger one per series in order. */
  readonly rows: readonly TooltipRow[];
}

declare const TOOLTIP: unique symbol;
/** A plot tooltip, made by `plotTooltip`. Pass it as the plot's `tooltip`; it has no members to read. */
export interface PlotTooltip {
  readonly [TOOLTIP]: true;
}

/** What `createPlot` gives its tooltip. */
export interface TooltipHost {
  /** The svg's positioned parent, which the tooltip goes in. */
  readonly box: HTMLElement;
  readonly svg: SVGSVGElement;
  readonly messages: PlotMessages;
  readonly content: ((ctx: TooltipContext) => Node | string | null) | undefined;
  /** Called when the pointer, the keyboard, or Escape shows the tooltip of another item or hides it. */
  readonly change: ((item: PlotItem | null) => void) | undefined;
  /** The item to show from the start. */
  readonly item: PlotItem | null;
  /** What the last draw read. */
  from(): Prepared;
  /** The pointer search the plot's highlight uses too, so both name the same point. */
  readonly pointer: PointerSearch;
}

/** What `createPlot` holds of its tooltip. */
export interface TooltipLayer {
  /** After each draw, with what it drew: shows the item again with its new values, or hides it when it is gone. */
  draw(d: Drawn | undefined): void;
  /** Shows the tooltip of `item`, or hides it, without calling `change`. */
  set(item: PlotItem | null): void;
  /** The keyboard moved to shown point `at`. */
  focus(at: At): void;
  /** Escape: hides an open tooltip and returns true, else returns false. */
  close(): boolean;
  destroy(): void;
}

/** What the container reads of a tooltip. */
export interface TooltipPlug {
  /** Called once, before the first draw. */
  mount(host: TooltipHost): TooltipLayer;
}

const TRIGGERS = ['item', 'axis', 'none'];
const POSITIONS = ['pointer', 'item', 'plot'];
const SORTS = ['none', 'ascending', 'descending'];

/** A tooltip for a plot's `tooltip`. Throws RangeError for a `trigger`, `position`, or `sort` it does not know. */
export function plotTooltip(options: TooltipOptions = {}): PlotTooltip {
  const { trigger, position, sort } = options;
  for (const [name, value, known] of [['trigger', trigger, TRIGGERS], ['position', position, POSITIONS], ['sort', sort, SORTS]] as const) {
    if (value !== undefined && !known.includes(value)) throw new RangeError(`unknown tooltip ${name} ${String(value)}`);
  }
  const tooltip: TooltipPlug = { mount: (host) => tooltipLayer(host, options) };
  return tooltip as unknown as PlotTooltip;
}

const paints = new WeakMap<Drawn, Map<string, string>>();
/** A mark's color: its fill, or its stroke for a line and for an outline on the surface color, such as a line's marker. */
const colorOf = (m: Mark): string | undefined =>
  m.kind === 'dots' || m.kind === 'clip' || m.kind === 'text' ? undefined : m.kind === 'line' || !m.fill || m.fill.startsWith('var(--fs-chart-surface') ? m.stroke : m.fill;
/** The color of the first mark `d` drew for point `index` of the series in slot `slot`. */
function paint(d: Drawn, slot: number, index: number): string | undefined {
  let map = paints.get(d);
  if (!map) {
    paints.set(d, (map = new Map()));
    for (const m of d.marks) {
      const color = m.item && colorOf(m);
      const key = m.item && `${m.item.series} ${m.item.index}`;
      if (key && color && !map.has(key)) map.set(key, color);
    }
  }
  return map.get(`${slot} ${index}`);
}

/**
 * The tooltip of shown point `at` of `d`: its row, or with a shared `axis` the row of every series at its category.
 * Null when the point's series, or with `axis` every series with a point there, is left out.
 */
export function tooltipContext(d: Drawn, at: At, axis: SharedAxis | undefined, options: TooltipOptions, messages: PlotMessages): TooltipContext | null {
  const listed = (s: number): boolean => !options.exclude?.includes(d.shown[s]!.id);
  const row = (s: number, i: number | null): TooltipRow => {
    const { id, label, points, entry } = d.shown[s]!;
    return {
      series: id,
      index: i === null ? null : (points.item?.(i) ?? i),
      label,
      color: (i !== null && paint(d, entry.slot, i)) || entry.color,
      head: points.head,
      values: i === null ? points.head.map(() => null) : points.values(i),
      text: i === null ? points.head.map(() => messages.noValue) : points.text(i),
    };
  };
  const c = axis && d.shown[at.series]!.points.category?.(at.index);
  let rows: TooltipRow[];
  let label: string;
  if (axis && c !== undefined) {
    rows = pointsAt(d, c).flatMap((i, s) => (listed(s) ? [row(s, i)] : []));
    label = axis.info.text(axis.info.categories[c]!);
  } else {
    rows = listed(at.series) ? [row(at.series, at.index)] : [];
    label = d.shown[at.series]!.points.label(at.index);
  }
  const first = rows.find((r) => r.index !== null);
  if (!first) return null;
  if (options.sort === 'ascending' || options.sort === 'descending') {
    const sign = options.sort === 'ascending' ? 1 : -1;
    rows.sort((a, b) => {
      const [x, y] = [a.values[0] ?? null, b.values[0] ?? null];
      return x === null || y === null ? Number(x === null) - Number(y === null) : sign * (x - y);
    });
  }
  const { id, points } = d.shown[at.series]!;
  const index = points.item?.(at.index) ?? at.index;
  const own = rows.find((r) => r.series === id && r.index === index) ?? first;
  return { item: { series: own.series, index: own.index! }, label, rows };
}

// A popover surface: the fallbacks are the `clean` tokens of @flowact/ui-css, which this plug does
// not import to stay in its bundle budget.
const STYLE = `
.fs-chart-tooltip{position:absolute;left:0;top:0;z-index:1;box-sizing:border-box;max-width:100%;display:grid;gap:4px;padding:8px 10px;border:var(--fs-pop-border-width,1px) solid var(--fs-border,#d9d9d9);border-radius:var(--fs-radius-popover,8px);background:var(--fs-pop-bg,var(--fs-bg,#fdfdfd));color:var(--fs-fg,#262626);font:calc(12px * var(--fs-text-scale,1))/1.35 var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing);box-shadow:var(--fs-elev-popover,0 0 0 1px #00000005,0 4px 12px #00000014,0 2px 4px #0000000d)}
.fs-chart-tooltip[hidden]{display:none}
.fs-chart-tooltip-title{font-weight:600}
.fs-chart-tooltip-row{display:flex;align-items:center;gap:8px;white-space:nowrap;color:var(--fs-muted-fg,#636363)}
.fs-chart-tooltip .fs-chart-swatch{width:8px;height:8px;border-radius:50%}
.fs-chart-tooltip-value{margin-inline-start:auto;padding-inline-start:16px;color:var(--fs-fg,#262626);font-weight:500;font-variant-numeric:tabular-nums}
`;

/** The default content: the label, then a line a value with the series' swatch, name, and value text. */
function defaultContent(doc: Document, ctx: TooltipContext, messages: PlotMessages): Node {
  const span = (className: string, text: string): HTMLElement => {
    const e = doc.createElement('span');
    e.className = className;
    e.dir = 'auto';
    e.textContent = text;
    return e;
  };
  const title = doc.createElement('div');
  title.className = 'fs-chart-tooltip-title';
  title.dir = 'auto';
  title.textContent = ctx.label;
  const lines = ctx.rows.flatMap((r) =>
    r.head.map((head, k) => {
      const line = doc.createElement('div');
      line.className = 'fs-chart-tooltip-row';
      const swatch = doc.createElement('span');
      swatch.className = 'fs-chart-swatch';
      swatch.style.background = r.color;
      line.append(swatch, span('', r.head.length > 1 ? messages.part(r.label, head) : r.label), span('fs-chart-tooltip-value', r.text[k]!));
      return line;
    }),
  );
  const all = doc.createDocumentFragment();
  all.append(title, ...lines);
  return all;
}

const same = (a: PlotItem | null, b: PlotItem | null): boolean => a?.series === b?.series && a?.index === b?.index;

function tooltipLayer(host: TooltipHost, options: TooltipOptions): TooltipLayer {
  const { box, svg, messages } = host;
  const doc = box.ownerDocument;
  adoptStyle(box, STYLE);
  const tip = doc.createElement('div');
  tip.className = 'fs-chart-tooltip';
  // The live region says the keyboard's point; the tooltip repeats what the screen shows.
  tip.setAttribute('aria-hidden', 'true');
  tip.hidden = true;
  box.append(tip);

  let d: Drawn | undefined;
  let axis: SharedAxis | undefined;
  /** The rows' shape; under the `none` trigger no pointer or key opens the tooltip, which keeps the default shape. */
  let mode: 'item' | 'axis' = 'item';
  const opens = options.trigger !== 'none';
  /** The item shown, or the one to show once drawn. */
  let item = host.item;
  /** What showed it, and the pointer px for a pointer. */
  let by: 'pointer' | 'key' | 'set' = 'set';
  let pointer: [number, number] | null = null;
  /** The draw the content was made for, so a pointer move over the same item only moves the tooltip. */
  let made: Drawn | undefined;
  /** Escape hid the tooltip of this item: the pointer reopens it only once it is over another. */
  let dismissed: PlotItem | null = null;
  let anchor: Box | null = null;

  const place = (): void => {
    if (tip.hidden || !anchor) return;
    const { x, y } = placeTooltip(anchor, tip.offsetWidth, tip.offsetHeight, box.clientWidth, box.clientHeight, d?.layout.rtl ?? false);
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  };
  // Content a framework renders after the call has its size only then.
  const resize = new ResizeObserver(place);
  resize.observe(tip);

  /** The visible box of shown point `at`, or of every row's point. */
  const boxOf = (draw: Drawn, rows: readonly TooltipRow[]): Box => {
    const boxes = rows.flatMap((r) => {
      const at = r.index === null ? null : atOf(draw.shown, r as PlotItem);
      const b = at && draw.shown[at.series]!.points.box(at.index);
      return b ? [draw.layout.rtl ? mirrorBox(b, draw.width) : b] : [];
    });
    const [x0, y0] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
    return { x: x0, y: y0, width: Math.max(...boxes.map((b) => b.x + b.width)) - x0, height: Math.max(...boxes.map((b) => b.y + b.height)) - y0 };
  };
  const anchorOf = (draw: Drawn, ctx: TooltipContext): Box => {
    const position = options.position ?? 'pointer';
    if (position === 'pointer' && pointer) return { x: pointer[0], y: pointer[1], width: 0, height: 0 };
    const b = boxOf(draw, ctx.rows);
    if (position !== 'plot') return b;
    const area = draw.layout.rtl ? mirrorBox(draw.layout.area, draw.width) : draw.layout.area;
    return { x: b.x + b.width / 2, y: area.y, width: 0, height: area.height };
  };

  /** Shows the tooltip of shown point `at`, or hides it; calls `change` for a user's move to another item. */
  const show = (at: At | null, source: typeof by, user: boolean): void => {
    const ctx = at && d ? tooltipContext(d, at, mode === 'axis' ? axis : undefined, options, messages) : null;
    if (ctx && source === 'pointer' && dismissed && same(dismissed, ctx.item)) return;
    dismissed = null;
    const was = item;
    by = source;
    if (ctx && d && (made !== d || !same(was, ctx.item) || tip.hidden)) {
      const content = host.content ? host.content(ctx) : defaultContent(doc, ctx, messages);
      if (content === null) return show(null, source, user);
      if (typeof content === 'string') tip.textContent = content;
      else if (tip.childNodes.length !== 1 || tip.firstChild !== content) tip.replaceChildren(content);
      made = d;
    }
    item = ctx?.item ?? null;
    tip.hidden = !ctx;
    anchor = ctx && d ? anchorOf(d, ctx) : null;
    place();
    if (user && !same(was, item)) host.change?.(item);
  };
  /**
   * The point a pointer at (x, y) shows: the point the shared search hits, which the highlight lights too. Under the
   * `axis` trigger the category's rows show, for the hit point when it is at the category and else for its first point.
   */
  const pointAt = (x: number, y: number): At | null => {
    if (!d || d.empty) return null;
    const find = sharedFinder(host.pointer, host.from(), d, d.width);
    const hit = find(x, y);
    if (mode !== 'axis' || !axis) return hit;
    const c = categoryAt(d, axis, x, y, find);
    if (c === null) return null;
    const points = pointsAt(d, c);
    if (hit && points[hit.series] === hit.index) return hit;
    const at = points.findIndex((i) => i !== null);
    return at < 0 ? null : { series: at, index: points[at]! };
  };

  const move = (e: PointerEvent): void => {
    if (!opens || tip.contains(e.target as Node)) return;
    pointer = svgPoint(svg, e);
    show(pointAt(...pointer), 'pointer', true);
  };
  const leave = (e: PointerEvent): void => {
    // A touch leaves when the finger lifts; its tooltip stays until a tap elsewhere.
    if (e.pointerType !== 'touch' && by === 'pointer') show(null, 'pointer', true);
  };
  const blur = (): void => {
    if (by === 'key') show(null, 'key', true);
  };
  const close = (): boolean => {
    if (tip.hidden) return false;
    const was = item;
    show(null, by, true);
    dismissed = was;
    return true;
  };
  // WCAG 1.4.13: Escape dismisses a hover tooltip wherever the focus is; the focused plot's own Escape comes first.
  const escape = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && by === 'pointer') close();
  };
  box.addEventListener('pointermove', move);
  box.addEventListener('pointerdown', move);
  box.addEventListener('pointerleave', leave);
  svg.addEventListener('blur', blur);
  doc.addEventListener('keydown', escape);

  return {
    draw(next) {
      d = next;
      axis = d && sharedAxis(d);
      mode = options.trigger === 'item' || !axis ? 'item' : 'axis';
      show(d ? atOf(d.shown, item) : null, by, false);
    },
    set(next) {
      // A controlled page passes back the item `change` gave it: the tooltip already shows it, beside the pointer.
      if (same(next, item)) return;
      pointer = null;
      if (d) show(atOf(d.shown, next), 'set', false);
      else item = next;
    },
    focus(at) {
      if (!opens) return;
      pointer = null;
      show(at, 'key', true);
    },
    close,
    destroy() {
      resize.disconnect();
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerdown', move);
      box.removeEventListener('pointerleave', leave);
      svg.removeEventListener('blur', blur);
      doc.removeEventListener('keydown', escape);
      tip.remove();
    },
  };
}
