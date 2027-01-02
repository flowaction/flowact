/**
 * The Timeline view's shown range as one `@flowact/export` scene, for `paginate`, `toSvg` and
 * `toPdf`. It draws from the screen's own layout of the last draw (scale, lane layouts, dependency lines, load cells),
 * so every box sits where the screen draws it, without the screen's scrolling: every lane and the whole range.
 */
import { paintedColor, sceneColor, screenTextWidth } from '@flowact/dom/internal';
import { cssStripes, layoutText, textDirection, type Font, type MissingGlyph, type Scene, type SceneItem, type SceneOptions, type SceneText } from '@flowact/export';
import { overAllocated, type Minute } from '@flowact/scheduling';
import { cellsIn, nonWorkingRuns, scaleWidth, spanX, type TickCell } from '@flowact/timeline';
import { bandItems, MIN_ITEM_PX, NARROW_PX, placeLanes, stackRows, type ItemTimes, type MoreGroup, type PlacedItem } from './layout.ts';
import { timelineViewState } from './state.ts';
import type { ItemContentContext, TimelineView } from './view.ts';

/** Where the scene draws an item: its box on the page, the time axis offset already in `x`. */
export interface TimelineViewSceneBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface TimelineViewSceneItemContext<R = unknown> extends ItemContentContext<R> {
  readonly box: TimelineViewSceneBox;
}

/**
 * `timelineViewScene` options. `theme` names are the screen's `--fs-tl-*` CSS variables. `title` defaults to the view's
 * accessible name, its `label` or `messages.timeline`. `visible` is refused with `RangeError`: the scene is always the
 * whole range.
 */
export interface TimelineViewSceneOptions<R = unknown> extends SceneOptions {
  /** Draws an item's content in its box in place of its title, as `itemContent` does on screen. */
  readonly item?: (ctx: TimelineViewSceneItemContext<R>) => readonly SceneItem[];
}

/** The screen's sizes (view.ts) that its CSS holds as numbers. */
const MINUTE = 60_000;
const NAME_PX = 160;
const TICKS_PX = 28;
const LOAD_PX = 18;
const MORE_MIN_PX = 24;

/** The screen's CSS variables and their values when the page sets none. */
const THEME = {
  '--fs-tl-line': '#d0d7de',
  '--fs-tl-accent': '#2563eb',
  '--fs-tl-bg': '#ffffff',
  '--fs-tl-load': '#9ca3af',
  '--fs-tl-capacity': '#eef2f7',
  '--fs-tl-over': '#f87171',
  '--fs-tl-assigned': '#1d4ed8',
  '--fs-tl-shade': 'rgba(87,96,106,.12)',
  '--fs-tl-free': 'rgba(22,163,74,.12)',
  '--fs-tl-link': '#57606a',
} as const;
type ThemeName = keyof typeof THEME;
/**
 * The shared theme token each variable falls back to on screen, then its value above. `--fs-tl-line`
 * and `--fs-tl-accent` are set on the root, so they read resolved; the rest are read through their token here.
 */
const TOKEN: Record<ThemeName, string> = {
  '--fs-tl-line': '--fs-border',
  '--fs-tl-accent': '--fs-primary',
  '--fs-tl-bg': '--fs-bg',
  '--fs-tl-load': '--fs-border-strong',
  '--fs-tl-capacity': '--fs-muted',
  '--fs-tl-over': '--fs-time-overallocated',
  '--fs-tl-assigned': '--fs-accent',
  '--fs-tl-shade': '--fs-time-nonworking',
  '--fs-tl-free': '--fs-success',
  '--fs-tl-link': '--fs-time-dependency',
};

/** A path number with no exponent form, which `ScenePath.d` does not take. */
const num = (n: number): string => String(+n.toFixed(3));
/** `a` mixed `p` (0 to 1) into `b`, both `#rrggbb`, as the screen's `color-mix(in srgb, a p, b)`; else `a` as given. */
const mix = (a: string, b: string, p: number): string => {
  const hex = /^#[0-9a-f]{6}$/i;
  if (!hex.test(a) || !hex.test(b)) return a;
  return `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p)).toString(16).padStart(2, '0')).join('')}`;
};

/**
 * The view's shown range as a scene: the time axis head, the band row of period groups, and every lane with its items,
 * "+K" buttons, shading, free time and load cells, then the dependency lines and the today line, each where the screen draws it at its
 * last draw (the same zoom), without virtualization. Items, "+K" buttons, bands and load cells are figures named as
 * the screen names them. In an `rtl` view the scene mirrors as the screen does. The toolbar, the undated list, drag
 * shadows, resize handles, popups and focus rings are not drawn. Must be called where the view is, in a browser.
 */
export function timelineViewScene<R>(view: TimelineView<R>, options: TimelineViewSceneOptions<R>): Scene {
  const state = timelineViewState.get(view)?.();
  if (!state) throw new TypeError('timelineViewScene needs a view made by createTimelineView');
  const [font] = options.fonts as [Font | undefined];
  if (!font) throw new RangeError('timelineViewScene needs at least one font');
  if (options.visible) throw new RangeError('timelineViewScene draws the whole range; visible is not supported');
  const [opts, msgs, fmt, scale, place, lanes, lines, loadCells, freeCells, assignedSpans, zone, rtl, root, todayX, columns, todayDay] = state;
  /** The scene draws one `R`; the state is read as `unknown`, so the app's own callbacks come back to their own type here. */
  const scene = options as TimelineViewSceneOptions;
  const theme = options.theme ?? 'screen';
  const css = theme === 'screen' ? root.ownerDocument.defaultView!.getComputedStyle(root) : null;
  const plain = sceneColor(root);
  const token = (name: string): string | undefined => (css && plain(css.getPropertyValue(name).trim())) || undefined;
  /** The screen's `--fs-tl-free` is its token at 12 %, as `color-mix` in the CSS; a theme token is `#rrggbb`. */
  const tokenOf = (name: ThemeName): string | undefined => {
    const v = token(TOKEN[name]);
    return name === '--fs-tl-free' && v && /^#[0-9a-f]{6}$/i.test(v) ? `${v}1f` : v;
  };
  const color = (name: ThemeName): string => (typeof theme === 'function' ? theme(name) : token(name) ?? tokenOf(name)) || THEME[name];
  // Colours the screen's CSS writes as a token over a literal: text, an item's and a band's color, "+K" fill and text.
  const TEXT = token('--fs-fg') ?? '#1f2328';
  const ITEM_C = token('--fs-item-blue') ?? '#2563eb';
  const BAND_C = token('--fs-item-violet') ?? '#7c3aed';
  const MORE_BG = token('--fs-muted') ?? '#eef2f7';
  const MILESTONE = token('--fs-time-milestone');
  /** The item height the view drew with, `--fs-density` applied. */
  const ITEM_PX = place.size.itemHeight;
  const line = color('--fs-tl-line');
  const accent = color('--fs-tl-accent');
  // The event rule as the interface style sets it: the fill mix into the card surface, the leading
  // bar, the outline ring, the dot before the text, and the corner.
  const px = (name: string, fallback: number): number => {
    const v = parseFloat(token(name) ?? '');
    return Number.isFinite(v) ? v : fallback;
  };
  const CARD = token('--fs-card-bg') ?? token('--fs-bg') ?? '#ffffff';
  const EVENT_MIX = px('--fs-event-mix', 16) / 100;
  const EVENT_BAR = px('--fs-event-bar', 3);
  const EVENT_OUTLINE = px('--fs-event-outline', 0);
  const EVENT_DOT = (token('--fs-event-dot') ?? 'none') !== 'none';
  const EVENT_RADIUS = px('--fs-radius-event', 4);
  const bg = color('--fs-tl-bg');
  // `itemColor` as the screen paints it over the card, in the `#rrggbb` that the mix and the PDF writer read.
  const paint = paintedColor(root);
  const painted = new Map<string, string>();
  const colorOf = (record: unknown): string | undefined => {
    const own = opts.itemColor?.(record);
    if (own === undefined) return undefined;
    let made = painted.get(own);
    if (made === undefined) {
      const c = /^[a-z]+$/.test(own) ? token(`--fs-item-${own}`) ?? own : own;
      painted.set(own, (made = paint?.(c, CARD) ?? c));
    }
    return made;
  };
  const locale = opts.locale;
  const missing: MissingGlyph[] = [];
  const k = 1 / font.unitsPerEm;

  const W = scaleWidth(scale);
  /** The whole lane header, as the screen's `headWidth`: the name cell and the lane header columns. */
  const HEAD_W = NAME_PX + columns.reduce((w, c) => w + c.width, 0);
  const width = HEAD_W + W;
  /** The x of time-axis x 0: the lane header sits at the inline start, so in rtl it is at the end. */
  const off = rtl ? 0 : HEAD_W;
  /** The x of a lane header cell `d` px from the header's inline start, as the screen's sticky stops place it. */
  const headAt = (d: number, w: number): number => (rtl ? W + HEAD_W - d - w : d);
  /** Where each column starts in the header, past the name cell. */
  const colAt: number[] = [];
  for (const [k, c] of columns.entries()) colAt.push(k === 0 ? NAME_PX : colAt[k - 1]! + columns[k - 1]!.width);
  /** The x a box's text starts at, `pad` in from its inline start edge. */
  const startX = (x: number, w: number, pad: number): number => (rtl ? x + w - pad : x + pad);

  /** Text widths in the screen's font, so a line starts where the screen starts it whatever the scene's font. */
  const screenWidth = screenTextWidth(root);
  /**
   * One line of `s` from `top`, at most `maxWidth` wide with an ellipsis, as CSS `text-overflow` cuts it. The baseline
   * is centred in a `lineHeight` line box, or under the font's ascent in a `normal` one. A line the screen cuts starts
   * at the start of its own direction, `maxWidth` from `x` when that is the view's end: the screen's text boxes are
   * `dir="auto"`, and CSS starts a line too long for its box at the box's start.
   */
  const text = (s: string, x: number, top: number, size: number, st: { fill?: string; weight?: SceneText['weight']; anchor?: SceneText['anchor']; maxWidth?: number; lineHeight?: number; screenWeight?: number } = {}): SceneText[] => {
    if (st.maxWidth !== undefined && st.maxWidth <= 0) return [];
    const { lines: laid, missing: m, ellipsis } = layoutText(s, options.fonts, { size, maxLines: 1, ...(st.maxWidth !== undefined && { maxWidth: st.maxWidth }), ...(locale !== undefined && { locale }) });
    missing.push(...m);
    const l = laid[0];
    if (!l?.text) return [];
    const content = (font.ascent - font.descent) * k * size;
    const y = top + (st.lineHeight === undefined ? 0 : (st.lineHeight - content) / 2) + font.ascent * k * size;
    const cut = st.maxWidth !== undefined && (screenWidth ? screenWidth(s, size, st.screenWeight ?? st.weight ?? 400) > st.maxWidth : ellipsis);
    const flip = cut && (textDirection(s) === 'rtl') !== rtl;
    const at = flip ? (rtl ? x - st.maxWidth! : x + st.maxWidth!) : x;
    return [{ kind: 'text', x: at, y, text: l.text, size, weight: st.weight ?? 400, fill: st.fill ?? TEXT, anchor: flip ? 'end' : (st.anchor ?? 'start'), width: l.width, runs: l.runs }];
  };
  const rect = (x: number, y: number, w: number, h: number, fill: string): SceneItem => ({ kind: 'rect', x, y, width: w, height: h, fill });
  /** A box with a 1 px border inside its edges, as CSS `box-sizing: border-box` draws one. */
  const boxed = (x: number, y: number, w: number, h: number, fill: string, stroke: string, dash?: readonly number[]): SceneItem => ({ kind: 'rect', x: x + 0.5, y: y + 0.5, width: w - 1, height: h - 1, radius: EVENT_RADIUS, fill, stroke, strokeWidth: 1, ...(dash && { dash }) });
  /**
   * An item or band box in color `c`: the fill mixed into the card surface, the outline ring when the style draws one,
   * then the leading bar at the inline start. The box is the figure's first rect, the bar comes after it.
   */
  const event = (x: number, y: number, w: number, h: number, c: string): SceneItem[] => [
    EVENT_OUTLINE > 0 ? boxed(x, y, w, h, mix(c, CARD, EVENT_MIX), c) : { kind: 'rect', x, y, width: w, height: h, radius: EVENT_RADIUS, fill: mix(c, CARD, EVENT_MIX) },
    ...(EVENT_BAR > 0 ? [{ kind: 'clip', x, y, width: w, height: h, items: [rect(rtl ? x + w - EVENT_BAR : x, y, EVENT_BAR, h, c)] } as SceneItem] : []),
  ];
  /** The dot the style puts in an event box's start padding: 5 px, 2 px in; the text then takes 10 px at the start and 3 px at the end. */
  const dot = (x: number, y: number, w: number, c: string): SceneItem[] =>
    EVENT_DOT ? [{ kind: 'rect', x: rtl ? x + w - 7 : x + 2, y: y + ITEM_PX / 2 - 2.5, width: 5, height: 5, radius: 2.5, fill: c }] : [];

  /** The lane background's cell lines: a 1 px line every first-cell width from the first cell's x, as the CSS gradient. */
  const [first] = cellsIn(scale, scale.rows.at(-1)!, 0, 1);
  const cellLines = (top: number, h: number): SceneItem[] => {
    if (!first || first.width <= 0) return [];
    let d = '';
    for (let x = first.x; x < W; x += first.width) {
      const at = off + (rtl ? W - x - 1 : x) + 0.5;
      d += `${d ? ' ' : ''}M ${num(at)} ${num(top)} L ${num(at)} ${num(top + h)}`;
    }
    return d ? [{ kind: 'path', d, stroke: line, strokeWidth: 1 }] : [];
  };

  const decor: SceneItem[] = [];
  const rows: SceneItem[] = [];
  /** A lane header cell's text: 8 px in from its inline start, before its 1 px inline end border. */
  const headText = (s: string, d: number, w: number, top: number, weight: number): SceneText[] => text(s, startX(headAt(d, w), w, 8), top + 4, 12, { maxWidth: w - 17, screenWeight: weight });
  /** A name cell's text; 500 on the screen. */
  const nameText = (s: string, top: number): SceneText[] => headText(s, 0, NAME_PX, top, 500);
  /** The lane header column cells of one row, each its own group, as the screen draws one element per column. */
  const colCells = (texts: readonly string[], top: number, role: 'header' | 'cell', weight = 400): SceneItem[] =>
    columns.map((c, k) => ({ kind: 'group', role, items: headText(texts[k] ?? '', colAt[k]!, c.width, top, weight) }) as SceneItem);
  /** A row of the screen's grid: its name cell, its lane header columns, its time cell, and the bottom border under them. */
  const row = (top: number, h: number, name: string, cols: readonly string[], cell: SceneItem[]): void => {
    decor.push(rect(0, top + h - 1, width, 1, line));
    rows.push({ kind: 'group', role: 'row', items: [{ kind: 'group', role: 'header', items: nameText(name, top) }, ...colCells(cols, top, 'cell'), { kind: 'group', role: 'cell', items: cell }] });
  };

  // The head: the lane column head, the upper row's cells (month and quarter) with their bottom border, and a tick cell
  // per bottom unit, each with its inline start border, its text clipped. An upper label sits at its cell's start, as
  // on the screen scrolled to the range's start.
  const up = scale.rows.length > 1 ? scale.rows[0]! : undefined;
  const headPx = TICKS_PX * scale.rows.length;
  const cellItem = (c: TickCell, y: number, s: string, weight: SceneText['weight'], held = false): SceneItem => {
    const x = off + c.x;
    decor.push(rect(rtl ? x + c.width - 1 : x, y, 1, TICKS_PX - 1, line));
    return { kind: 'clip', ...(held && { held }), x, y, width: c.width, height: TICKS_PX - 1, items: text(s, startX(x, c.width, 5), y + 6, 11, { weight }) };
  };
  const ticks = cellsIn(scale, scale.rows.at(-1)!, 0, W);
  const tickItems = [
    ...(up ? cellsIn(scale, up, 0, W).map((c) => cellItem({ ...c, ...spanX(scale, Math.max(c.start, scale.origin), Math.min(c.end, scale.end)) }, 0, fmt.upper(up, c), 600, true)) : []),
    ...ticks.map((c) => cellItem(c, headPx - TICKS_PX, fmt.cell(view.getPreset(), scale.rows.at(-1)!, c), 400)),
  ];
  if (up) decor.push(rect(off, TICKS_PX - 1, W, 1, line));
  rows.push({ kind: 'group', role: 'row', items: [{ kind: 'group', role: 'header', items: nameText(msgs.lane, 0) }, ...colCells(columns.map((c) => c.header), 0, 'header', 500), { kind: 'group', role: 'header', name: fmt.title(view.getPreset(), view.getRange()), items: tickItems }] });
  decor.push(rect(0, headPx - 1, width, 1, line));
  const bottoms = [headPx];

  /** A box's text, `lead` in from its inline start and 5 px from its end, centred in its line. */
  const boxText = (s: string, x: number, y: number, w: number, st: { fill?: string; weight?: SceneText['weight']; centred?: boolean; lead?: number; end?: number } = {}): SceneText[] =>
    st.centred
      ? text(s, x + w / 2, y + 1, 12, { ...st, anchor: 'middle', lineHeight: ITEM_PX - 2 })
      : text(s, startX(x, w, st.lead ?? 5), y + 1, 12, { ...st, maxWidth: w - (st.lead ?? 5) - (st.end ?? 5), lineHeight: ITEM_PX - 2 });
  /** An event box's text: after the leading bar or the dot, in 600. */
  const eventText = (s: string, x: number, y: number, w: number): SceneText[] =>
    boxText(s, x, y, w, EVENT_DOT ? { weight: 600, lead: 10, end: 3 } : { weight: 600, lead: EVENT_BAR + 5 });
  const clipIn = (x: number, y: number, w: number, h: number, items: SceneItem[]): SceneItem => ({ kind: 'clip', x: x + 1, y: y + 1, width: Math.max(0, w - 2), height: Math.max(0, h - 2), items });
  /** A "+K" button over `m`, at least `MORE_MIN_PX` wide and growing toward the inline end, named as the screen names it. */
  const more = <T>(m: MoreGroup<T>, top: number, laneName: string): SceneItem => {
    const w = Math.max(MORE_MIN_PX, m.width);
    const x = off + (rtl ? m.x + m.width - w : m.x);
    const y = top + m.top;
    const times: ItemTimes = { start: Math.min(...m.items.map((it) => it.times.start)) as Minute, end: Math.max(...m.items.map((it) => it.times.end)) as Minute, shape: 'bar', dateOnly: m.items.every((it) => it.times.dateOnly) };
    return { kind: 'group', role: 'figure', name: msgs.more(m.items.length, laneName, fmt.when(times)), items: [{ kind: 'rect', x, y, width: w, height: ITEM_PX, radius: EVENT_RADIUS, fill: MORE_BG }, clipIn(x, y, w, ITEM_PX, boxText(`+${m.items.length}`, x, y, w, { weight: 600, centred: true }))] };
  };

  // The band row of period groups, placed as the screen's bandRow places it.
  const periods = opts.periods;
  let top = headPx;
  if (periods) {
    const bands = bandItems(periods.records, periods.start, periods.end, zone);
    const [layout] = placeLanes(bands, stackRows(bands, place.x, MIN_ITEM_PX), 1, place);
    const h = layout!.height + 1;
    decor.push(...cellLines(top, h - 1));
    const cell: SceneItem[] = layout!.items.map((b) => {
      const s = msgs.period(periods.name(b.item.record) || msgs.untitled, fmt.when(b.item.times));
      const [x, y] = [off + b.x, top + b.top];
      return { kind: 'group', role: 'figure', name: s, items: [...event(x, y, b.width, ITEM_PX, BAND_C), clipIn(x, y, b.width, ITEM_PX, [...dot(x, y, b.width, BAND_C), ...eventText(s, x, y, b.width)])] };
    });
    for (const m of layout!.more) cell.push(more(m, top, msgs.periods));
    row(top, h, msgs.periods, [], cell);
    top += h;
    bottoms.push(top);
  }

  // The lanes, each its item rows and, in Workload mode, its load cell row.
  const lanesTop = top;
  // The screen paints `--fs-time-nonworking-pattern` over the shade.
  const stripes = cssStripes(token('--fs-time-nonworking-pattern'));
  // `--fs-status-pattern` over an over-allocated load cell, as the screen draws it: the cell is not told by color alone.
  const status = cssStripes(token('--fs-status-pattern'));
  const load = opts.load;
  for (const lane of lanes) {
    const cellH = lane.layout.height + (load && lane.i > 0 ? LOAD_PX : 0);
    decor.push(...cellLines(top, cellH));
    if (lane.calendar) {
      for (const run of nonWorkingRuns(scale, lane.calendar, 0, W, scale.rows.at(-1))) {
        const box = { x: off + run.x, y: top, width: run.width, height: cellH };
        decor.push({ kind: 'rect', ...box, fill: color('--fs-tl-shade') }, ...(stripes ? [stripes(box)] : []));
      }
    }
    if (load?.slots && lane.i > 0) for (const run of freeCells(lane, 0, W)) decor.push(rect(off + run.x, top, run.width, cellH, color('--fs-tl-free')));
    const cell: SceneItem[] = lane.layout.items.map((p) => item(p, lane, top));
    for (const m of lane.layout.more) cell.push(more(m, top, lane.name));
    if (load && lane.i > 0) {
      const strip = top + cellH - LOAD_PX;
      cell.push({ kind: 'line', x1: off, y1: strip - 0.5, x2: off + W, y2: strip - 0.5, stroke: line, strokeWidth: 1, dash: [3, 3] });
      for (const c of loadCells(lane)) cell.push(loadCell(c, strip + 2, lane.name));
    }
    row(top, cellH + 1, lane.name, lane.cols, cell);
    top += cellH + 1;
    bottoms.push(top);
  }

  /** An item box as drawItem draws it: a bar, a dashed point, or a milestone diamond, with its assigned spans. */
  function item(p: PlacedItem<unknown>, lane: (typeof lanes)[number], laneTop: number): SceneItem {
    const t = p.item.times;
    const s = opts.title(p.item.record) || msgs.untitled;
    const [x, y, w] = [off + p.x, laneTop + p.top, p.width];
    const own = colorOf(p.item.record);
    const c = own ?? ITEM_C;
    const assigned = assignedSpans(p.item, lane);
    const name = [msgs.item(s, fmt.when(t), lane.name), ...assigned.map((a) => msgs.assigned(fmt.when({ ...t, ...a, dateOnly: false })))].join(', ');
    if (t.shape === 'milestone') {
      const [cx, cy, r] = [x + w / 2, y + ITEM_PX / 2, 5 * Math.SQRT2];
      return { kind: 'group', role: 'figure', name, items: [{ kind: 'path', d: `M ${num(cx)} ${num(cy - r)} L ${num(cx + r)} ${num(cy)} L ${num(cx)} ${num(cy + r)} L ${num(cx - r)} ${num(cy)} Z`, fill: own ?? MILESTONE ?? accent }] };
    }
    const inner = assigned.map((a) => {
      const at = spanX(scale, a.start, a.end);
      // Placed in the box's padding box: inside the 1 px border of a point, at the edge of a bar.
      const b = t.shape === 'point' ? 1 : 0;
      return rect(off + at.x + b, y + ITEM_PX - b - 4, Math.max(1, at.width), 3, color('--fs-tl-assigned'));
    });
    // A point is a dashed outline of its color on the card surface, its text after the 1 px border.
    // A box narrower than NARROW_PX shows no name, as on the screen.
    const narrow = w < NARROW_PX;
    /**
     * The app's own content in place of the title, as `itemContent` draws it on screen, the dot and the assigned spans
     * kept: nothing at all in a box too narrow for a word, where the screen hides both, and null for the title.
     */
    const drawn = narrow ? [] : (scene.item?.({ record: p.item.record, item: p.item, box: { x, y, width: w, height: ITEM_PX } }) ?? null);
    if (t.shape === 'point') return { kind: 'group', role: 'figure', name, items: [boxed(x, y, w, ITEM_PX, CARD, c, [3, 3]), clipIn(x, y, w, ITEM_PX, [...(drawn ?? boxText(s, x, y, w, { weight: 600, lead: 6 })), ...inner])] };
    return { kind: 'group', role: 'figure', name, items: [...event(x, y, w, ITEM_PX, c), clipIn(x, y, w, ITEM_PX, [...dot(x, y, w, c), ...(drawn ?? eventText(s, x, y, w)), ...inner])] };
  }

  /** A load cell as drawLoad draws it: capacity under the load filled from the bottom, all red when over; or its sum. */
  function loadCell(c: ReturnType<typeof loadCells>[number], y: number, laneName: string): SceneItem {
    const x = off + c.x;
    const h = LOAD_PX - 4;
    const when = fmt.cell(view.getPreset(), scale.rows.at(-1)!, c);
    if ('sum' in c) {
      const s = fmt.number(c.sum);
      return { kind: 'group', role: 'figure', name: msgs.sum(laneName, when, s), items: [rect(x, y, c.width, h, color('--fs-tl-capacity')), { kind: 'clip', x, y, width: c.width, height: h, items: text(s, x + c.width / 2, y, 11, { anchor: 'middle', lineHeight: 14 }) }] };
    }
    const over = overAllocated(c.load, c.available);
    const fill = c.available > 0 ? Math.min(1, c.load / c.available) : 1;
    const items = over
      ? [rect(x, y, c.width, h, color('--fs-tl-over')), ...(status ? [status({ x, y, width: c.width, height: h })] : [])]
      : [rect(x, y, c.width, h, color('--fs-tl-capacity')), ...(fill > 0 ? [rect(x, y + h * (1 - fill), c.width, h * fill, color('--fs-tl-load'))] : [])];
    return { kind: 'group', role: 'figure', name: msgs.load(laneName, when, c.load, c.available, over), items };
  }

  // The inline end border of the name cell and of each lane header column.
  for (const [d, w] of [[0, NAME_PX] as const, ...columns.map((c, k) => [colAt[k]!, c.width] as const)]) {
    const x = headAt(d, w);
    decor.push(rect(rtl ? x : x + w - 1, 0, 1, top, line));
  }
  // The day band over the shades, then the today line under the boxes and its dot on the head's bottom edge, as the
  // screen draws them. A 0 px line (`time.today` 'none') draws neither line nor dot, and a transparent band nothing.
  if (todayDay && todayDay.width > 0) {
    const tint = token('--fs-time-today-band');
    if (tint && !/^#[0-9a-f]{6}00$/i.test(tint)) decor.push(rect(off + todayDay.x, headPx, todayDay.width, top - headPx, tint));
  }
  if (todayX !== null) {
    const today = token('--fs-time-today') ?? '#dc2626';
    // Unset reads as the stylesheet's own 2 px fallback; `0px` is the theme asking for no line.
    const own = css ? parseFloat(css.getPropertyValue('--fs-time-today-width')) : NaN;
    const w = Number.isFinite(own) ? own : 2;
    if (w > 0) decor.push(rect(off + todayX - w / 2, headPx, w, top - headPx, today), { kind: 'rect', x: off + todayX - w * 2, y: headPx - w * 2, width: w * 4, height: w * 4, radius: w * 2, fill: today });
  }
  const links: SceneItem[] = lines.map((l) => {
    let d = '';
    for (let i = 0; i < l.points.length; i += 2) d += `${i ? ' L' : 'M'} ${num(off + l.points[i]!)} ${num(lanesTop + l.points[i + 1]!)}`;
    return { kind: 'path', d, stroke: color('--fs-tl-link'), strokeWidth: 1.5, arrow: true };
  });

  return {
    width,
    height: top,
    direction: rtl ? 'rtl' : 'ltr',
    lang: locale ?? new Intl.DateTimeFormat().resolvedOptions().locale,
    title: options.title ?? opts.label ?? msgs.timeline,
    fonts: options.fonts,
    items: [
      { kind: 'group', role: 'artifact', items: [rect(0, 0, width, top, bg), ...decor] },
      { kind: 'group', role: 'table', name: fmt.title(view.getPreset(), view.getRange()), items: rows },
      // The screen's line layer covers the lane area only, so a line routed past the range's start is cut there.
      ...(links.length > 0 ? [{ kind: 'group', role: 'artifact', items: [{ kind: 'clip', x: off, y: lanesTop, width: W, height: top - lanesTop, items: links }] } as const] : []),
    ],
    bands: { rows: bottoms, columns: [...new Set(ticks.map((c) => off + c.x))].filter((x) => x > 0 && x < width).sort((a, b) => a - b) },
    repeat: { top: headPx, start: HEAD_W },
    missing,
  };
}
