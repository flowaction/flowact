/**
 * The scheduler's shown view as one `@flowact/export` scene, for `paginate`, `toSvg` and `toPdf`.
 * It draws from the screen's own layout functions, texts and last measured widths, so events sit where the screen
 * draws them, without the screen's scrolling: the time grid runs 0 to 24 h, every units column and resource row is
 * drawn, a month week or week agenda box grows to hold every event of its days, and the agenda lists every row. Each
 * view family has its own drawing function in `DRAW`.
 */
import { cssStripes, layoutText, paginate, textDirection, type Font, type MissingGlyph, type Scene, type SceneBands, type SceneItem, type SceneOptions, type SceneRepeat, type SceneText } from '@flowact/export';
import type { Id } from '@flowact/data';
import { paintedColor, sceneColor, screenTextWidth } from '@flowact/dom/internal';
import { gridScene } from '@flowact/grid';
import type { WallRange, WallTime } from '@flowact/recurrence';
import { assignmentField } from '@flowact/scheduling';
import { assignmentLanes } from '@flowact/timeline';
import { axisExtent, itemStart } from '@flowact/virtual';
import { eventBuffers, eventOccurrences, type Occurrence } from './events.ts';
import { agenda, calendarCell, columnShade, cutSides, monthGrid, offDay, shownHours, startOfWeek, timeGrid, type DaySegment, type TimeGrid } from './layout.ts';
import { drawsBuffers, type SchedulerView } from './nav.ts';
import { gridViews, ITEM_COLORS, schedulerState } from './state.ts';
import type { EventContentContext, Scheduler, SchedulerResourceContext, SchedulerState } from './view.ts';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const NAME_PX = 160;
const TICKS_PX = 28;
const MORE_PX = 18;
const NUM_PX = 22;
/** The screen's solid corner triangle of a month day and of a year day that holds a blocked span. */
const MARK_PX = 12;
const YEAR_MARK_PX = 8;
const ITEM_PX = 20;
/** Year view: padding, gap and least width of its month boxes, and its day cell line. */
const YEAR_PAD = 8;
const YEAR_GAP = 12;
const YEAR_MIN = 200;
const YEAR_CELL = 24;
/** A time-grid event's text line, and the height under which it keeps to one line. */
const EVENT_LINE = 16;
const TWO_LINES_PX = 33;
/** A resource timeline bar narrower than this shows its colour only, as on screen. */
const MIN_TEXT_PX = 48;
/** Line box of text the screen sets in `line-height: normal`, as a factor of the font size. */
const NORMAL_LINE = 1.25;
/** Agenda rows: height, inline padding and gap, and the width of the time text. */
const AGENDA_ROW = 40;
const AGENDA_PAD = 12;
const WHEN_PX = 160;

/** The screen's CSS variables and their values when the page sets none. */
const THEME = {
  // The `@flowact/ui-css` default tokens the scheduler adds to its document.
  '--fs-sched-fg': '#262626',
  '--fs-sched-bg': '#fdfdfd',
  '--fs-sched-line': '#d9d9d9',
  '--fs-sched-ev': '#fdfdfd',
  '--fs-sched-ev-fg': '#262626',
  '--fs-sched-ev-line': '#276ee1',
  '--fs-sched-free': 'rgba(22,163,74,.12)',
  '--fs-sched-link': '#57606a',
} as const;
type ThemeName = keyof typeof THEME;
/** The shared tokens the screen's CSS reads for the variables it does not set on its root. */
const ROOT_TOKEN: Partial<Record<ThemeName, string>> = { '--fs-sched-fg': '--fs-fg', '--fs-sched-bg': '--fs-bg', '--fs-sched-link': '--fs-time-dependency' };
/** Colours the screen's CSS writes as token fallbacks: gutter text, the now line, a resource's non-working time. */
const MUTED = '#636363';
const NOW = '#d1242f';
const SHADE = 'rgba(87,96,106,.12)';
/** Month days outside the month, and year days an event overlaps. */
const OUT = '#f2f2f2';
const OUT_FG = '#636363';
/** The screen's `.fs-sched-blocked` hatch in `color`. */
const hatchCss = (color: string): string => `repeating-linear-gradient(45deg, ${color} 0 1px, transparent 1px 6px)`;
/** The screen's `.fs-sched-buffer` strip in `color`. */
const stripCss = (color: string): string => `repeating-linear-gradient(-45deg, ${color} 0 1px, transparent 1px 5px)`;
/** How much of its line colour an event's surface takes, as `--fs-event-mix` without a theme. */
const EVENT_MIX = 0.16;
const MARKED = '#dbeafe';
/** Agenda day rows. */
const DAY_ROW = '#f6f8fa';

/** An event's box in scene px. */
export interface SchedulerSceneBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface SchedulerSceneEventContext<R = unknown> extends EventContentContext<R> {
  readonly box: SchedulerSceneBox;
}

/** A resource of the scene, its id, and the box of its header. */
export interface SchedulerSceneResourceContext<U = unknown> extends SchedulerResourceContext<U> {
  readonly box: SchedulerSceneBox;
}

/**
 * `theme` names are the screen's `--fs-sched-*` CSS variables, and the grid's `--fs-grid-*` ones in the grid view.
 * `title` defaults to the toolbar title. `visible` keeps the part of the view its scrolling pane shows.
 */
export interface SchedulerSceneOptions<R = unknown> extends SceneOptions {
  /** Draws an event's content in its box in place of its title and time, as `eventContent` does on screen. */
  readonly event?: (ctx: SchedulerSceneEventContext<R>) => readonly SceneItem[];
  /** Draws a resource in its row or column header in place of its name, as `resourceContent` does on screen. */
  readonly resource?: (ctx: SchedulerSceneResourceContext) => readonly SceneItem[];
}

type Timeline = NonNullable<SchedulerState[13]>;
type LaneRow = Timeline['rows'][number];
/** `auto`: the screen box is `dir="auto"`, so a line cut to `maxWidth` starts at the start of its own direction, as CSS starts a line too long for its box. */
type TextStyle = { readonly size: number; readonly weight?: 400 | 600 | 700; readonly fill: string; readonly anchor?: SceneText['anchor']; readonly maxWidth?: number; readonly maxLines?: number; readonly line?: number; readonly auto?: boolean };

/** What every view family draws with: the scheduler's state, its shown occurrences, texts and colours. */
interface Ctx {
  readonly state: SchedulerState;
  readonly view: SchedulerView;
  readonly date: WallTime;
  readonly range: WallRange;
  readonly occs: readonly Occurrence[];
  readonly color: (name: ThemeName) => string;
  /** A shared theme token as the screen computes it, `fallback` when unset or the theme is not `'screen'`. */
  readonly token: (name: string, fallback: string) => string;
  /** An event's own line colour: its record's or its group's, else the theme's. */
  readonly lineOf: (o: Occurrence) => string;
  /** The surface an event or "+K" of this line colour fills: the line mixed into `--fs-sched-ev` as the screen does. */
  readonly fillOf: (line: string) => string;
  readonly title: (o: Occurrence) => string;
  /** The screen's accessible name of an event. */
  readonly label: (o: Occurrence) => string;
  readonly options: SchedulerSceneOptions;
  readonly locale: string | undefined;
  /** Characters no font has, once each, as text is laid out. */
  readonly missing: Map<number, MissingGlyph>;
  /** `--fs-time-nonworking-pattern` on screen as stripes over a box, when it is stripes `cssStripes` reads. */
  readonly stripes: ReturnType<typeof cssStripes>;
  /** The screen's hatch of a blocked span over a box. */
  readonly hatch: NonNullable<ReturnType<typeof cssStripes>>;
  /** The screen's buffer strip over a box, striped in an event's own line colour. */
  readonly strip: (line: string, box: SchedulerSceneBox) => SceneItem;
}

/**
 * The part a view family returns: its size and items, drawn in scene px, and where pages may cut. `pane` is the view's
 * scrolling element on screen and the height of the sticky header at its top, for `visible`.
 */
interface Body {
  readonly width: number;
  readonly height: number;
  readonly items: readonly SceneItem[];
  readonly bands: SceneBands;
  readonly repeat: SceneRepeat;
  readonly pane?: readonly [el: HTMLElement, head: number];
}

/**
 * Draws into a scene `width` px wide in the screen's direction: a box given from the inline start edge lands where
 * CSS inset-inline-start puts it, mirrored in an RTL scene, and text anchors at its inline start edge.
 */
function painter(c: Ctx, width: number) {
  const rtl = c.state[18];
  const [font] = c.options.fonts as [Font];
  const x = (at: number, w = 0): number => (rtl ? width - at - w : at);
  /** Text widths in the screen's font: an `auto` line the screen cuts starts at the start of its own direction. */
  const screenWidth = screenTextWidth(c.state[19]);
  const rect = (at: number, y: number, w: number, h: number, fill: string, more: { radius?: number; stroke?: string; opacity?: number } = {}): SceneItem => ({ kind: 'rect', x: x(at, w), y, width: w, height: h, fill, ...more });
  /** Lines of `s` from `top`, each `line` px tall, the baseline centred as CSS centres the font's ascent and descent. */
  const text = (s: string, at: number, top: number, st: TextStyle): SceneText[] => {
    if (st.maxWidth !== undefined && st.maxWidth <= 0) return [];
    const line = st.line ?? st.size * NORMAL_LINE;
    const k = st.size / font.unitsPerEm;
    const base = top + (line - (font.ascent - font.descent) * k) / 2 + font.ascent * k;
    const { lines, missing, ellipsis } = layoutText(s, c.options.fonts, { size: st.size, maxLines: st.maxLines ?? 1, ...(st.maxWidth !== undefined && { maxWidth: st.maxWidth }), ...(c.locale !== undefined && { locale: c.locale }) });
    for (const m of missing) if (!c.missing.has(m.codePoint)) c.missing.set(m.codePoint, m);
    const cut = st.auto && st.maxWidth !== undefined && (screenWidth ? screenWidth(s, st.size, st.weight ?? 400) > st.maxWidth : ellipsis);
    const anchor = cut ? ((textDirection(s) === 'rtl') === rtl ? 'start' : 'end') : (st.anchor ?? 'start');
    const ax = cut && anchor === 'end' ? at + st.maxWidth! : at;
    return lines.map((l, i) => ({ kind: 'text', x: x(ax), y: base + i * line, text: l.text, size: st.size, weight: st.weight ?? 400, fill: st.fill, anchor, width: l.width, runs: l.runs }));
  };
  /** An event's figure: its box, the line at its start, and its content or the template's. */
  const event = (o: Occurrence, box: SchedulerSceneBox, surface: 'time' | 'days' | 'timeline', content: () => SceneItem[], name = c.label(o), edges: { before?: boolean; after?: boolean; above?: boolean; below?: boolean } = {}): SceneItem => {
    const line = c.lineOf(o);
    const { y, width: w, height: h } = box;
    const items: SceneItem[] = [rect(box.x, y, w, h, c.fillOf(line), { radius: 3 })];
    if (edges.before) items.push({ kind: 'line', x1: x(box.x + 1.5), y1: y, x2: x(box.x + 1.5), y2: y + h, stroke: line, strokeWidth: 3, dash: [3, 3] });
    else items.push(rect(box.x, y, 3, h, line));
    if (edges.after) items.push({ kind: 'line', x1: x(box.x + w - 1.5), y1: y, x2: x(box.x + w - 1.5), y2: y + h, stroke: line, strokeWidth: 3, dash: [3, 3] });
    if (edges.above) items.push({ kind: 'line', x1: x(box.x), y1: y + 1, x2: x(box.x + w), y2: y + 1, stroke: line, strokeWidth: 2, dash: [3, 3] });
    if (edges.below) items.push({ kind: 'line', x1: x(box.x), y1: y + h - 1, x2: x(box.x + w), y2: y + h - 1, stroke: line, strokeWidth: 2, dash: [3, 3] });
    const record = c.state[1].records.get(o.id);
    const own = c.options.event?.({ record, occurrence: o, surface, box: { ...box, x: x(box.x, w) } });
    items.push({ kind: 'clip', x: x(box.x, w), y, width: w, height: h, items: own ? [...own] : content() });
    return { kind: 'group', role: 'figure', name, items };
  };
  /**
   * A "+K" control over the occurrences a full cluster or lane set hides, filled as an event. Its text stays inside its
   * box, as the screen's overflow does, so a control at 0:00 does not reach into the headers a page repeats.
   */
  const more = (n: number, box: SchedulerSceneBox, name: string): SceneItem => ({
    kind: 'group',
    role: 'figure',
    name,
    items: [
      rect(box.x, box.y, box.width, box.height, c.fillOf(c.color('--fs-sched-ev-line')), { radius: 3 }),
      { kind: 'clip', x: x(box.x, box.width), y: box.y, width: box.width, height: box.height, items: text(`+${n}`, box.x + box.width / 2, box.y, { size: 12, weight: 600, fill: c.color('--fs-sched-ev-fg'), anchor: 'middle', line: EVENT_LINE }) },
    ],
  });
  /** A recurring occurrence's text starts with the screen's repeat mark. */
  const mark = (o: Occurrence, s: string): string => (o.instance ? `\u21bb ${s}` : s);
  /** Non-working time: its shade, striped as the screen stripes it. */
  const shade = (at: number, y: number, w: number, h: number): SceneItem[] => {
    const box = { x: x(at, w), y, width: w, height: h };
    return [{ kind: 'rect', ...box, fill: c.token('--fs-time-nonworking', SHADE) }, ...(c.stripes ? [c.stripes(box)] : [])];
  };
  /** Today's day, when the theme tints it. */
  const today = (at: number, y: number, w: number, h: number): SceneItem[] => {
    const fill = c.token('--fs-time-today-band', 'transparent');
    return fill === 'transparent' ? [] : [rect(at, y, w, h, fill)];
  };
  /** A blocked span: the screen's hatch. */
  const blocked = (at: number, y: number, w: number, h: number): SceneItem => c.hatch({ x: x(at, w), y, width: w, height: h });
  /** An event's buffer: the time it holds before or after itself, striped in its own line colour. */
  const buffer = (o: Occurrence, at: number, y: number, w: number, h: number): SceneItem => c.strip(c.lineOf(o), { x: x(at, w), y, width: w, height: h });
  /** The solid corner triangle, `px` wide, of a day cell from `at` `w` wide that holds a blocked span, as an artifact. */
  const blockedMark = (at: number, y: number, w: number, px: number): SceneItem => {
    const [a, b] = [x(at + w - px), x(at + w)];
    const d = `M ${a} ${y} L ${b} ${y} L ${b} ${y + px} Z`;
    return { kind: 'group', role: 'artifact', items: [{ kind: 'clip', x: x(at + w - px, px), y, width: px, height: px, items: [{ kind: 'path', d, fill: c.token('--fs-muted-fg', OUT_FG) }] }] };
  };
  /** A resource's header in `box`, from `SchedulerSceneOptions.resource`, else `content`. */
  const resource = (key: unknown, surface: 'timeline' | 'units', box: SchedulerSceneBox, content: () => SceneItem[]): SceneItem[] => {
    const record = key === null || key === undefined || !c.options.resource ? undefined : c.state[0].resources?.records.get(key as Id);
    if (record === undefined) return content();
    const at = { ...box, x: x(box.x, box.width) };
    return [{ kind: 'clip', ...at, items: [...c.options.resource!({ resource: record, id: key as Id, surface, box: at })] }];
  };
  return { x, rect, text, resource, event, more, mark, shade, today, blocked, blockedMark, buffer };
}

/**
 * Time grid columns: day, week and period (a column per day), units (a column per resource on one day) and units-period
 * (one per resource on each day, under its own header rows). Header row,
 * all-day row and the shown hours, the widths of the screen's last draw: its column width, or the units view's fixed column
 * width once its columns overflow the pane.
 */
function timeColumns(c: Ctx): Body {
  const [options, , , , fmt, msgs, , hh, , , shown, minDuration, fit, , unitRows, over, unit, now, , , lane, gutter] = c.state;
  const { range, occs } = c;
  const days = (range.to - range.from) / DAY;
  const cols = unitRows?.length ?? days;
  const colDay = (d: number): number => (unitRows ? (unitRows[d]?.day ?? range.from) : range.from + d * DAY);
  const tg = paneOf(c, '.fs-sched-tg');
  const pane = tg.clientWidth;
  const wide = unitRows !== null && cols * unit > pane - gutter;
  const drawn = Array.from({ length: cols }, (_, d) => d).filter((d) => shown(colDay(d)));
  const width = wide ? gutter + cols * unit : pane;
  const colW = wide ? unit : (width - gutter) / drawn.length;
  const left = new Map(drawn.map((d, i) => [d, gutter + i * colW]));
  const hours = shownHours(options.hours);
  const [lo, hi] = hours;
  const rows = (hi - lo) / HOUR;
  /** px below the 0:00 line of `ms` after midnight. */
  const yAt = (ms: number): number => ((ms - lo) / HOUR) * hh;
  const maxAllDay = options.maxAllDayLanes ?? Infinity;
  const layout: TimeGrid = unitRows ? unitsGrid(c, unitRows, fit) : timeGrid(occs, { start: range.from, days, minDuration, maxColumns: fit, maxAllDayLanes: maxAllDay, ...(options.hours && { hours: options.hours }), ...((c.view === 'week' || c.view === 'period') && options.hiddenWeekdays && { hiddenWeekdays: options.hiddenWeekdays }) });
  const p = painter(c, width);
  const fg = c.color('--fs-sched-fg');
  const lineColor = c.color('--fs-sched-line');
  // A head the app draws is as high as on screen.
  const headPx = [...tg.querySelectorAll<HTMLElement>('.fs-sched-head>.fs-sched-row:not(.fs-sched-allday)')].map((row) => (unitRows && options.resourceContent && row.offsetHeight) || 8 + 12 * NORMAL_LINE + 1);
  /** Where each header row starts, the last one's bottom included. */
  const headY = [0];
  for (const px of headPx) headY.push(headY.at(-1)! + px);
  const headH = headY.at(-1)!;
  const leafY = headY.at(-2)!;
  const first = c.token('--fs-muted-fg', MUTED);
  const allH = Math.max(1, Math.min(layout.allDayLanes, maxAllDay)) * lane + (layout.allDayMore.some(Boolean) ? MORE_PX : 0) + 2;
  const top = headH + allH + 2;
  const height = top + rows * hh;
  const today = Math.floor(now() / DAY) * DAY;

  const blocks = options.blocked?.(range) ?? [];
  const decor: SceneItem[] = [p.rect(0, 0, width, height, c.color('--fs-sched-bg')), p.rect(gutter, headH - 1, width - gutter, 1, lineColor), p.rect(0, headH + allH, width, 2, lineColor)];
  for (let h = 0; h < rows; h++) decor.push(p.rect(gutter, top + h * hh, width - gutter, 1, lineColor));
  for (const d of drawn) {
    const at = left.get(d)!;
    decor.push(unitRows?.[d]?.first ? p.rect(at, 0, 1, height, first) : p.rect(at, leafY, 1, height - leafY, lineColor));
    const shade = unitRows ? unitRows[d]?.shade : options.calendar && columnShade(options.calendar, colDay(d), hours, hh, { unit: 'minute', step: options.snapMinutes ?? 15 });
    for (const s of shade ?? []) decor.push(...p.shade(at + 1, top + s.x, colW - 1, s.width));
    if (c.view !== 'units' && colDay(d) === today) decor.push(...p.today(at + 1, top, colW - 1, rows * hh));
    for (const r of unitRows?.[d]?.free?.() ?? []) {
      const a = Math.max(r.start * MINUTE - colDay(d), lo);
      const b = Math.min(r.end * MINUTE - colDay(d), hi);
      if (b > a) decor.push(p.rect(at + 1, top + yAt(a), colW - 1, yAt(b) - yAt(a), c.color('--fs-sched-free')));
    }
    for (const s of blocks) {
      const a = Math.max(s.from - colDay(d), lo);
      const b = Math.min(s.to - colDay(d), hi);
      if (b > a) decor.push(p.blocked(at + 1, top + yAt(a), colW - 1, yAt(b) - yAt(a)));
    }
    const inner = colW - 1;
    for (const b of layout.buffers?.[d] ?? []) {
      const [a, z] = [yAt(b.start - colDay(d)), yAt(b.end - colDay(d))];
      decor.push(p.buffer(b.occurrence, at + 1 + (b.column * inner) / b.columns, top + a, inner / b.columns - 2, z - a));
    }
  }
  const t = now();
  if (t >= range.from && t < range.to && t - today >= lo && t - today < hi) for (const d of drawn) if (colDay(d) === today) decor.push(p.rect(left.get(d)! + 1, top + yAt(t - today), colW - 1, parseFloat(c.token('--fs-time-today-width', '2')), c.token('--fs-time-today', NOW)));

  const heads: SceneItem[] = drawn.map((d) => {
    const row = unitRows?.[d];
    const own = row?.head ?? { text: row?.name ?? fmt.dayHead(colDay(d)), label: row ? undefined : fmt.dayFull(colDay(d)), today: !row && colDay(d) === today };
    const current = own.today === true;
    return { kind: 'group', role: 'header', name: own.label ?? own.text, items: p.resource(own.today === undefined || !row?.head ? row?.key : undefined, 'units', { x: left.get(d)! + 5, y: leafY + 6, width: colW - 9, height: headH - leafY - 13 }, () => p.text(own.text, left.get(d)! + colW / 2, leafY + 4, { size: 12, weight: current ? 700 : 400, fill: current ? c.color('--fs-sched-ev-line') : fg, anchor: 'middle', maxWidth: colW - 8 })) };
  });

  /** The header rows over the columns, each head at the start of its columns. */
  const overs = over.map((row, i): SceneItem => ({
    kind: 'group',
    role: 'row',
    items: row.map((g): SceneItem => {
      const [at, w] = [gutter + g.from * colW, (g.to - g.from) * colW];
      decor.push(p.rect(at, headY[i]!, 1, headPx[i]!, unitRows![g.from]!.first ? first : lineColor), p.rect(at, headY[i + 1]! - 1, w, 1, lineColor));
      const box = { x: at + 5, y: headY[i]! + 6, width: w - 9, height: headPx[i]! - 13 };
      return { kind: 'group', role: 'header', name: g.label ?? g.text, items: p.resource(g.key, 'units', box, () => p.text(g.text, at + 5, headY[i]! + 4, { size: 12, weight: g.today ? 700 : 400, fill: g.today ? c.color('--fs-sched-ev-line') : fg, maxWidth: w - 9 })) };
    }),
  }));

  /** Whole-day segments by the column of their first day, `span` columns wide as the screen's `spanStyle`. */
  const allDay = new Map<number, SceneItem[]>();
  for (const s of layout.allDay) {
    if (s.lane >= maxAllDay) continue;
    const o = s.occurrence;
    const span = unitRows ? 1 : drawn.filter((d) => d >= s.day && d < s.day + s.span).length;
    const box = { x: left.get(s.day)! + 2, y: headH + 1 + s.lane * lane, width: span * colW - 4, height: lane - 2 };
    const text = o.allDay || o.end - o.start >= DAY ? c.title(o) : `${fmt.time(o.start)} ${c.title(o)}`;
    const name = unitRows ? `${c.label(o)}, ${unitRows[s.day]!.name}` : c.label(o);
    const list = allDay.get(s.day) ?? [];
    list.push(p.event(o, box, 'days', () => p.text(p.mark(o, text), box.x + 7, box.y + (box.height - EVENT_LINE) / 2, { size: 12, fill: c.color('--fs-sched-ev-fg'), maxWidth: box.width - 11, line: EVENT_LINE, auto: true }), name));
    allDay.set(s.day, list);
  }
  for (const d of drawn) {
    const n = layout.allDayMore[d] ?? 0;
    const name = unitRows?.[d]?.name;
    if (n) allDay.set(d, [...(allDay.get(d) ?? []), p.more(n, { x: left.get(d)! + 2, y: headH + 1 + maxAllDay * lane, width: colW - 4, height: MORE_PX - 2 }, `${msgs.moreOnDay(n, fmt.dayLong(colDay(d)))}${name === undefined ? '' : `, ${name}`}`)]);
  }

  const columns = drawn.map((d): SceneItem => {
    const at = left.get(d)!;
    const dayStart = colDay(d);
    const name = unitRows?.[d]?.name;
    const inner = colW - 1;
    const box = (item: { start: number; end: number; column: number; columns: number }): SchedulerSceneBox => ({
      x: at + 1 + (item.column * inner) / item.columns,
      y: top + yAt(item.start - dayStart),
      width: inner / item.columns - 2,
      height: (Math.max(item.end - item.start, minDuration) / HOUR) * hh,
    });
    const items: SceneItem[] = [];
    for (const item of layout.columns[d] ?? []) {
      const o = item.occurrence;
      const b = box(item);
      const [above, below] = cutSides(o, dayStart, hours);
      items.push(p.event(o, b, 'time', () => timedText(c, p, o, b), name === undefined ? c.label(o) : `${c.label(o)}, ${name}`, { above, below }));
    }
    for (const m of layout.more[d] ?? []) {
      const span = msgs.period(fmt.time(m.start), fmt.time(m.end));
      items.push(p.more(m.items.length, box(m), msgs.moreEvents(m.items.length, `${name === undefined ? '' : `${name}, `}${fmt.dayLong(dayStart)}, ${span}`)));
    }
    return { kind: 'group', role: 'cell', name: unitRows?.[d]?.head?.label ?? name ?? fmt.dayFull(dayStart), items };
  });

  const muted = { size: 11, fill: c.token('--fs-muted-fg', MUTED), anchor: 'end' } as const;
  const labels: SceneItem[] = [];
  for (let h = lo; h < hi; h += HOUR) labels.push(...p.text(fmt.time(h), gutter - 6, top + yAt(h) + 2, muted));
  const table: SceneItem = {
    kind: 'group',
    role: 'table',
    name: fmt.title(c.view, range),
    items: [
      ...overs,
      { kind: 'group', role: 'row', items: [{ kind: 'group', role: 'header', name: msgs.time, items: [] }, ...heads] },
      { kind: 'group', role: 'row', items: [{ kind: 'group', role: 'header', items: p.text(msgs.allDay, gutter - 6, headH, muted) }, ...drawn.map((d): SceneItem => ({ kind: 'group', role: 'cell', items: allDay.get(d) ?? [] }))] },
      { kind: 'group', role: 'row', items: [{ kind: 'group', role: 'header', name: msgs.times, items: labels }, ...columns] },
    ],
  };
  return {
    width,
    height,
    items: [{ kind: 'group', role: 'artifact', items: decor }, table],
    bands: { rows: Array.from({ length: rows - 1 }, (_, h) => top + (h + 1) * hh), columns: drawn.slice(1).map((d) => p.x(left.get(d)!)) },
    repeat: { top, start: gutter },
    pane: [tg, tg.querySelector<HTMLElement>('.fs-sched-times')!.offsetTop],
  };
}

/**
 * A time-grid event's bold title and start time as the screen sets them, one run of text: the time follows the title
 * on its last line when it fits there. Wrapped over the lines its height holds, or on one line under two lines' height,
 * where the screen cuts it in a `dir="auto"` box as other event text.
 */
function timedText(c: Ctx, p: ReturnType<typeof painter>, o: Occurrence, box: SchedulerSceneBox): SceneItem[] {
  const at = box.x + 5;
  const room = box.width - 7;
  const title = p.mark(o, c.title(o)).replace(/\s+/g, ' ').trim();
  const lines = box.height < TWO_LINES_PX ? 1 : Math.max(1, Math.floor((box.height - 1) / EVENT_LINE));
  const style = { size: 12, fill: c.color('--fs-sched-ev-fg'), line: EVENT_LINE } as const;
  // The lines are `run` with a line break taking the space it broke at: `pos` is where a line starts in it.
  const run = `${title} ${c.state[4].time(o.start)}`;
  let pos = 0;
  return p.text(run, at, box.y + 1, { ...style, maxWidth: room, maxLines: lines, auto: lines === 1 }).flatMap((l, i) => {
    const bold = Math.min(Math.max(0, title.length - pos), l.text.length);
    pos += l.text.length + (run[pos + l.text.length] === ' ' ? 1 : 0);
    if (bold === l.text.length) return [{ ...l, weight: 700 as const }];
    if (!bold) return [l];
    // A line holding the title's end and the time: each part where it is in the line.
    const top = box.y + 1 + i * EVENT_LINE;
    const time = l.text.slice(bold + 1);
    const timeWidth = layoutText(time, c.options.fonts, { size: 12 }).lines[0]!.width;
    return [...p.text(l.text.slice(0, bold), at, top, { ...style, weight: 700 }), ...p.text(time, at + l.width - timeWidth, top, style)];
  });
}

/** The units view's layout as the screen makes it: one day's `timeGrid` per resource column, all-day segments in theirs. */
function unitsGrid(c: Ctx, rows: readonly LaneRow[], fit: number): TimeGrid {
  const [options, source, , , , , , , , , , minDuration] = c.state;
  const lanes = options.resources && assignmentLanes(assignmentField(options.resources.assignments));
  const at = new Map<Id | null, number[]>();
  rows.forEach((r, i) => void (at.get(r.key)?.push(i) ?? at.set(r.key, [i])));
  const byCol: Occurrence[][] = rows.map(() => []);
  for (const o of c.occs) {
    const r = source.records.get(o.id);
    const keys = r === undefined || !lanes ? [] : lanes.read(r);
    const cols = keys.flatMap((k) => at.get(k) ?? []);
    // `hideEmpty` leaves out the column of a resource whose events are all on days not shown.
    if (!cols.length && keys.some((k) => options.resources!.records.get(k) !== undefined)) continue;
    // `timeGrid` takes the events of the column's own day.
    for (const i of cols.length ? cols : (at.get(null) ?? [])) byCol[i]?.push(o);
  }
  const grids = byCol.map((list, i) => timeGrid(list, { start: (rows[i]!.day ?? c.range.from) as WallTime, days: 1, minDuration, maxColumns: fit, maxAllDayLanes: options.maxAllDayLanes ?? Infinity, ...(options.hours && { hours: options.hours }) }));
  return {
    allDay: grids.flatMap((g, i) => g.allDay.map((s): DaySegment => ({ ...s, day: i }))),
    allDayLanes: Math.max(0, ...grids.map((g) => g.allDayLanes)),
    allDayMore: grids.map((g) => g.allDayMore[0] ?? 0),
    columns: grids.map((g) => g.columns[0] ?? []),
    more: grids.map((g) => g.more[0] ?? []),
    ...(grids.some((g) => g.buffers?.[0]?.length) && { buffers: grids.map((g) => g.buffers?.[0] ?? []) }),
  };
}

/**
 * Timeline rows: a row per resource (over the cells of the view) or per shown day (day timeline, each
 * across its own day by hours). The screen's last row layout, lane width and row height, every row drawn.
 */
function laneRows(c: Ctx): Body {
  const [, , , , fmt, msgs] = c.state;
  const tl = c.state[13];
  const lane = c.state[20];
  const days = c.view === 'day-timeline';
  if (!tl || !tl.days !== !days) throw new RangeError('schedulerScene needs the timeline drawn on screen');
  const { range } = c;
  const { top: head, lead } = tl;
  const width = lead + tl.width;
  const height = head + axisExtent(tl.axis);
  const p = painter(c, width);
  const fg = c.color('--fs-sched-fg');
  const lineColor = c.color('--fs-sched-line');
  const { ticks, upper } = tl;
  /** Top of the row of the cells' own labels, under the row that says their day or month. */
  const cellsY = head - TICKS_PX;

  const blocks = c.state[0].blocked?.(range) ?? [];
  const decor: SceneItem[] = [p.rect(0, 0, width, height, c.color('--fs-sched-bg')), p.rect(0, head - 1, width, 1, lineColor)];
  for (const t of ticks) decor.push(p.rect(lead + t.x, cellsY, 1, TICKS_PX - 1, lineColor));
  for (const t of upper) decor.push(p.rect(lead + t.x, 0, 1, TICKS_PX, lineColor), p.rect(lead + t.x, TICKS_PX - 1, t.width, 1, lineColor));
  const rows = tl.rows.map((row, i): SceneItem => {
    const y = head + itemStart(tl.axis, i);
    const rowHeight = itemStart(tl.axis, i + 1) - itemStart(tl.axis, i);
    const top = y + 2 + tl.head(i);
    if (tl.head(i)) decor.push(p.rect(0, y, width, rowHeight - 1, c.token('--fs-surface-1', DAY_ROW)));
    decor.push(p.rect(0, y + rowHeight - 1, width, 1, lineColor));
    for (const t of ticks) decor.push(p.rect(lead + t.x, y, 1, rowHeight - 1, lineColor));
    for (const s of row.shade) decor.push(...p.shade(lead + s.x, y, s.width, rowHeight - 1));
    for (const f of row.free?.() ?? []) decor.push(p.rect(lead + tl.x(f.start * MINUTE), y, tl.x(f.end * MINUTE) - tl.x(f.start * MINUTE), rowHeight - 1, c.color('--fs-sched-free')));
    const indent = (row.group?.level ?? 0) * 14;
    const r = tl.layout[i]!;
    const from = tl.days?.[i] ?? range.from;
    const to = days ? from + DAY : range.to;
    for (const s of blocks) {
      const [a, b] = [tl.x(Math.max(s.from, from) - from + range.from), tl.x(Math.min(s.to, to) - from + range.from)];
      if (b > a) decor.push(p.blocked(lead + a, y, b - a, rowHeight - 1));
    }
    for (const b of r.buffers ?? []) decor.push(p.buffer(b.occurrence, lead + b.x, top + b.lane * lane, b.width, lane - 2));
    const cell: SceneItem[] = r.items.map((item) => {
      const o = item.occurrence;
      const before = o.start < from;
      const after = o.end > to;
      const box = { x: lead + item.x, y: top + item.lane * lane, width: item.width, height: lane - 2 };
      const text = p.mark(o, o.allDay || (days && before) ? c.title(o) : `${fmt.time(o.start)} ${c.title(o)}`);
      const name = !days ? `${c.label(o)}, ${row.name}` : before || after ? `${c.label(o)}, ${msgs.continues(fmt.dayLong(from), before, after)}` : c.label(o);
      return p.event(o, box, 'timeline', () => (box.width < MIN_TEXT_PX ? [] : p.text(text, box.x + 7, box.y + (box.height - EVENT_LINE) / 2, { size: 12, fill: c.color('--fs-sched-ev-fg'), maxWidth: box.width - 11 - (after ? 3 : 0), line: EVENT_LINE, auto: true })), name, { before, after });
    });
    for (const t of tl.totals(i)) cell.push(...p.text(t.text, lead + t.x + 5, y + 5, { size: 11, fill: c.token('--fs-muted-fg', MUTED), maxWidth: t.width - 9 }));
    for (const m of r.more) {
      const span = `${row.name}, ${when(c, Math.min(...m.items.map((o) => o.start)), Math.max(...m.items.map((o) => o.end)), false)}`;
      cell.push(p.more(m.items.length, { x: lead + m.x, y: top + tl.lanes * lane, width: m.width, height: MORE_PX - 2 }, msgs.moreEvents(m.items.length, span)));
    }
    return { kind: 'group', role: 'row', items: [{ kind: 'group', role: 'header', items: p.resource(days ? null : row.key, 'timeline', { x: 8 + indent, y: y + 4, width: NAME_PX - 16 - indent, height: rowHeight - 9 }, () => p.text(row.name, 8 + indent, y + 4, { size: 12, fill: fg, maxWidth: NAME_PX - 16 - indent, auto: true })) }, ...tl.columns.map((col): SceneItem => ({ kind: 'group', role: 'cell', items: p.text(col.text(row.key as Id | null), col.x + 8, y + 4, { size: 12, fill: fg, maxWidth: col.width - 17 }) })), { kind: 'group', role: 'cell', items: cell }] };
  });
  for (const l of tl.links?.() ?? []) {
    let d = '';
    // Cut at the sides of the time axis, as the screen clips a line to its row.
    for (let k = 0; k < l.points.length; k += 2) d += `${k ? ' L' : 'M'} ${p.x(lead + Math.min(Math.max(l.points[k]!, 0), tl.width))} ${head + l.points[k + 1]!}`;
    decor.push({ kind: 'path', d, stroke: c.color('--fs-sched-link'), strokeWidth: 1.5, arrow: true });
  }
  for (const at of [NAME_PX, ...tl.columns.map((col) => col.x + col.width)]) decor.push(p.rect(at - 1, 0, 1, height, lineColor));
  const headRow: SceneItem = {
    kind: 'group',
    role: 'row',
    items: [
      { kind: 'group', role: 'header', items: p.text(days ? msgs.view('day') : msgs.resource, 8, 4, { size: 12, fill: fg, maxWidth: NAME_PX - 16 }) },
      ...tl.columns.map((col): SceneItem => ({ kind: 'group', role: 'header', items: p.text(col.header, col.x + 8, 4, { size: 12, fill: fg, maxWidth: col.width - 17 }) })),
      { kind: 'group', role: 'header', name: fmt.title(c.view, range), items: [...upper.flatMap((t) => p.text(t.text, lead + t.x + 5, 6, { size: 11, weight: 600, fill: fg, maxWidth: t.width - 9 })), ...ticks.flatMap((t) => p.text(t.text, lead + t.x + 5, cellsY + 6, { size: 11, fill: fg, maxWidth: t.width - 9 }))] },
    ],
  };
  return {
    width,
    height,
    items: [{ kind: 'group', role: 'artifact', items: decor }, { kind: 'group', role: 'table', name: fmt.title(c.view, range), items: [headRow, ...rows] }],
    bands: { rows: tl.rows.map((_, i) => head + itemStart(tl.axis, i + 1)).slice(0, -1), columns: ticks.slice(1).map((t) => p.x(lead + t.x)) },
    repeat: { top: head, start: lead },
    pane: [c.state[19].querySelector('.fs-sched-lhead')!.parentElement!, head],
  };
}

/** The screen's words for an event's time: "Monday, March 16, 9:00 AM to 10:00 AM", or the days of an all-day event. */
function when(c: Ctx, start: number, end: number, allDay: boolean): string {
  const [, , , , fmt, msgs] = c.state;
  const midnight = (t: number): number => Math.floor(t / DAY) * DAY;
  if (allDay) {
    const last = Math.max(start, end - DAY);
    return msgs.allDayPeriod(midnight(last) > midnight(start) ? msgs.period(fmt.dayLong(start), fmt.dayLong(last)) : fmt.dayLong(start));
  }
  if (start === end) return `${fmt.dayLong(start)}, ${fmt.time(start)}`;
  if (midnight(end - 1) === midnight(start)) return `${fmt.dayLong(start)}, ${msgs.period(fmt.time(start), fmt.time(end))}`;
  return msgs.period(`${fmt.dayLong(start)}, ${fmt.time(start)}`, `${fmt.dayLong(end)}, ${fmt.time(end)}`);
}

/** The view element `sel` of the last draw, whose width the scene takes. */
function paneOf(c: Ctx, sel: string): HTMLElement {
  const el = c.state[19].querySelector<HTMLElement>(sel);
  if (!el?.clientWidth) throw new RangeError('schedulerScene needs the scheduler shown on screen, with a width');
  return el;
}

/** An event in a row of day cells: `slot` is its lane in a month week, or its place in a week agenda box. */
interface DayItem {
  readonly o: Occurrence;
  readonly day: number;
  readonly span: number;
  readonly slot: number;
  readonly text: string;
}

/** How a row of day cells draws: an item is `inset` px in from its cell's start, `span` cells less `trim` px wide, `pitch` px below the one before and `tall` px tall. */
interface DayCells {
  readonly head: boolean;
  readonly num: (day: number) => string;
  readonly out?: (day: number) => boolean;
  readonly inset: number;
  readonly trim: number;
  readonly pitch: number;
  readonly tall: number;
  /** Midnights of the days that hold a blocked span. */
  readonly blocked?: ReadonlySet<number>;
}

/** Midnights of the shown days a blocked span overlaps, as the screen marks them. */
function blockedDays(c: Ctx): Set<number> {
  const out = new Set<number>();
  for (const s of c.state[0].blocked?.(c.range) ?? []) for (let d = Math.floor(s.from / DAY) * DAY; d < s.to; d += DAY) out.add(d);
  return out;
}

/**
 * Rows of seven day cells (month weeks, the week agenda's one row) at the screen's column widths and row heights, each
 * row grown to hold every event of its days, as print hides none behind "+K".
 */
function dayCells(c: Ctx, rows: readonly { start: number; items: readonly DayItem[] }[], cell: DayCells): Body {
  const [{ calendar }, , , , fmt, , , , , , shown] = c.state;
  const root = c.state[19];
  const pane = paneOf(c, '.fs-sched-month');
  const width = pane.clientWidth;
  const drawn = [0, 1, 2, 3, 4, 5, 6].filter((d) => shown(c.range.from + d * DAY));
  const colW = width / drawn.length;
  const left = new Map(drawn.map((d, i) => [d, i * colW]));
  const screen = [...root.querySelectorAll('.fs-sched-week')].map((r) => r.getBoundingClientRect());
  const headH = cell.head ? root.querySelector('.fs-sched-month>.fs-sched-row')!.getBoundingClientRect().height : 0;
  const heights = rows.map((r, i) => Math.max(screen[i]?.height ?? 0, NUM_PX + Math.max(0, ...r.items.map((t) => t.slot + 1)) * cell.pitch + 3));
  const tops = heights.map((_, i) => headH + heights.slice(0, i).reduce((a, b) => a + b, 0));
  const height = headH + heights.reduce((a, b) => a + b, 0);
  const today = Math.floor(c.state[17]() / DAY) * DAY;
  const p = painter(c, width);
  const fg = c.color('--fs-sched-fg');
  const lineColor = c.color('--fs-sched-line');

  const decor: SceneItem[] = [p.rect(0, 0, width, height, c.color('--fs-sched-bg'))];
  if (headH) decor.push(p.rect(0, headH - 1, width, 1, lineColor));
  const table: SceneItem[] = [];
  const weekday = (d: number) => c.range.from + d * DAY;
  if (cell.head) table.push({ kind: 'group', role: 'row', items: drawn.map((d): SceneItem => ({ kind: 'group', role: 'header', name: fmt.weekdayLong(weekday(d)), items: p.text(fmt.weekdayShort(weekday(d)), left.get(d)! + colW / 2, 4, { size: 12, fill: fg, anchor: 'middle', maxWidth: colW - 8 }) })) });
  rows.forEach((row, w) => {
    const top = tops[w]!;
    const h = heights[w]!;
    const byDay = new Map<number, SceneItem[]>();
    for (const t of row.items) {
      const span = drawn.filter((d) => d >= t.day && d < t.day + t.span).length;
      const box = { x: left.get(t.day)! + cell.inset, y: top + NUM_PX + t.slot * cell.pitch, width: span * colW - cell.trim, height: cell.tall };
      const list = byDay.get(t.day) ?? [];
      list.push(p.event(t.o, box, 'days', () => p.text(p.mark(t.o, t.text), box.x + 7, box.y + (box.height - EVENT_LINE) / 2, { size: 12, fill: c.color('--fs-sched-ev-fg'), maxWidth: box.width - 11, line: EVENT_LINE, auto: true })));
      byDay.set(t.day, list);
    }
    decor.push(p.rect(0, top + h - 1, width, 1, lineColor));
    table.push({
      kind: 'group',
      role: 'row',
      items: drawn.map((d): SceneItem => {
        const day = row.start + d * DAY;
        const out = cell.out?.(day) ?? false;
        if (out) decor.push(p.rect(left.get(d)!, top, colW, h - 1, c.token('--fs-muted', OUT)));
        if (calendar && offDay(calendar, day)) decor.push(...p.shade(left.get(d)! + 1, top, colW - 1, h - 1));
        if (day === today) decor.push(...p.today(left.get(d)! + 1, top, colW - 1, h - 1));
        const mark = cell.blocked?.has(day) ? [p.blockedMark(left.get(d)!, top, colW, MARK_PX)] : [];
        return { kind: 'group', role: 'cell', name: fmt.dayLong(day), items: [...p.text(cell.num(day), left.get(d)! + 7, top, { size: 12, fill: out ? c.token('--fs-muted-fg', OUT_FG) : fg, maxWidth: colW - 13, line: NUM_PX }), ...mark, ...(byDay.get(d) ?? [])] };
      }),
    });
  });
  for (const d of drawn) decor.push(p.rect(left.get(d)!, 0, 1, height, lineColor));
  return {
    width,
    height,
    items: [{ kind: 'group', role: 'artifact', items: decor }, { kind: 'group', role: 'table', name: fmt.title(c.view, c.range), items: table }],
    bands: { rows: tops.slice(1), columns: drawn.slice(1).map((d) => p.x(left.get(d)!)) },
    repeat: { top: headH, start: 0 },
    pane: [pane, 0],
  };
}

/** Month weeks with every event: segments in lanes past the screen's "+K" are drawn too. */
function month(c: Ctx): Body {
  const [options, , , calendarSystem, fmt, , rangeOptions, , , , shown] = c.state;
  const lane = c.state[20];
  const weeksOf = rangeOptions.monthWeeks;
  const m = weeksOf === undefined ? calendarCell('month', c.date, calendarSystem) : c.range;
  const weeks = monthGrid(c.occs, { date: c.date, ...(weeksOf !== undefined && { weeks: weeksOf }), ...(calendarSystem !== undefined && { calendarSystem }), ...(rangeOptions.weekStart !== undefined && { weekStart: rangeOptions.weekStart }), ...(options.hiddenWeekdays && { hiddenWeekdays: options.hiddenWeekdays }) });
  const text = (o: Occurrence) => (o.allDay || o.end - o.start >= DAY ? c.title(o) : `${fmt.time(o.start)} ${c.title(o)}`);
  const rows = weeks.map((w) => ({ start: w.start, items: w.segments.map((s): DayItem => ({ o: s.occurrence, day: s.day, span: s.span, slot: s.lane, text: text(s.occurrence) })) }));
  return dayCells(c, rows, { head: true, num: (day) => (weeksOf === undefined ? fmt.dayNumber(day) : fmt.dayInWeeks(day, c.range.from + [0, 1, 2, 3, 4, 5, 6].find((d) => shown(c.range.from + d * DAY))! * DAY)), out: (day) => day < m.from || day >= m.to, inset: 2, trim: 4, pitch: lane, tall: lane - 2, blocked: blockedDays(c) });
}

/** The week agenda's day boxes, each listing every event of its day as the screen's list does, unscrolled. */
function weekAgenda(c: Ctx): Body {
  const [, , , , fmt, msgs, , , , , shown] = c.state;
  const byDay = new Map<number, readonly Occurrence[]>(agenda(c.occs, c.range).map((d) => [d.day, d.occurrences]));
  const items = [0, 1, 2, 3, 4, 5, 6].flatMap((d) => {
    const day = c.range.from + d * DAY;
    return (shown(day) ? (byDay.get(day) ?? []) : []).map((o, i): DayItem => ({ o, day: d, span: 1, slot: i, text: o.allDay ? c.title(o) : `${o.start < day ? msgs.until(fmt.time(o.end)) : fmt.time(o.start)} ${c.title(o)}` }));
  });
  return dayCells(c, [{ start: c.range.from, items }], { head: false, num: fmt.dayHead, inset: 3, trim: 5, pitch: ITEM_PX, tall: ITEM_PX - 2 });
}

/**
 * The year's month boxes in the screen's grid columns (as many 200 px boxes as fit, sharing the rest), each a grid of
 * day cells. A day an event overlaps is a figure named as the screen names it, with its event count.
 */
function year(c: Ctx): Body {
  const [, , , calendarSystem, fmt, msgs, rangeOptions, , , , shown, , , , , , , now] = c.state;
  const root = c.state[19];
  const pane = paneOf(c, '.fs-sched-year');
  const width = pane.clientWidth;
  const headH = root.querySelector('.fs-sched-yhead')!.getBoundingClientRect().height;
  const counts = new Map<number, number>(agenda(c.occs, c.range).map((d) => [d.day, d.occurrences.length]));
  const blocked = blockedDays(c);
  const inner = width - 2 * YEAR_PAD;
  const cols = Math.max(1, Math.floor((inner + YEAR_GAP) / (YEAR_MIN + YEAR_GAP)));
  const boxW = (inner - (cols - 1) * YEAR_GAP) / cols;
  const today = Math.floor(now() / DAY) * DAY;
  // A week whose shown days all fall outside the month has no text, so the screen's row is 0 px tall.
  const months: { first: number; end: number; start: number; weeks: boolean[] }[] = [];
  for (let first = c.range.from; first < c.range.to; ) {
    const end = calendarCell('month', first, calendarSystem).to;
    const start = startOfWeek(first, rangeOptions.weekStart);
    const weeks = Array.from({ length: Math.ceil((end - start) / (7 * DAY)) }, (_, w) => [0, 1, 2, 3, 4, 5, 6].some((d) => {
      const day = start + (w * 7 + d) * DAY;
      return day >= first && day < end && shown(day);
    }));
    months.push({ first, end, start, weeks });
    first = end;
  }
  const rowH = Array.from({ length: Math.ceil(months.length / cols) }, (_, r) => headH + 4 + (1 + Math.max(...months.slice(r * cols, (r + 1) * cols).map((m) => m.weeks.filter(Boolean).length))) * YEAR_CELL);
  const rowTop = rowH.map((_, r) => YEAR_PAD + rowH.slice(0, r).reduce((a, b) => a + b + YEAR_GAP, 0));
  const height = rowTop.at(-1)! + rowH.at(-1)! + YEAR_PAD;
  const p = painter(c, width);
  const fg = c.color('--fs-sched-fg');
  const line = c.color('--fs-sched-ev-line');

  const boxes = months.map((m, i): SceneItem => {
    const x0 = YEAR_PAD + (i % cols) * (boxW + YEAR_GAP);
    const y0 = rowTop[Math.floor(i / cols)]!;
    const drawn = [0, 1, 2, 3, 4, 5, 6].filter((d) => shown(m.start + d * DAY));
    const cw = boxW / drawn.length;
    const at = (d: number) => x0 + drawn.indexOf(d) * cw;
    const label = (s: string, d: number, y: number, weight: 400 | 600 = 400) => p.text(s, at(d) + cw / 2, y, { size: 12, weight, fill: fg, anchor: 'middle', maxWidth: cw, line: YEAR_CELL });
    const top = y0 + headH + 4;
    const rows: SceneItem[] = [{ kind: 'group', role: 'row', items: drawn.map((d): SceneItem => ({ kind: 'group', role: 'header', name: fmt.weekdayLong(m.start + d * DAY), items: label(fmt.weekdayShort(m.start + d * DAY).slice(0, 2), d, top) })) }];
    let y = top;
    for (const [w, filled] of m.weeks.entries()) {
      if (filled) y += YEAR_CELL;
      rows.push({
        kind: 'group',
        role: 'row',
        items: drawn.map((d): SceneItem => {
          const day = m.start + (w * 7 + d) * DAY;
          if (day < m.first || day >= m.end) return { kind: 'group', role: 'cell', items: [] };
          const n = counts.get(day) ?? 0;
          const name = msgs.yearDay(fmt.dayLong(day), n);
          const text = label(fmt.dayNumber(day), d, y, n ? 600 : 400);
          const items: SceneItem[] = n ? [{ kind: 'group', role: 'figure', name, items: [p.rect(at(d), y, cw, YEAR_CELL, c.token('--fs-surface-2', MARKED), { radius: 3 }), ...text] }] : text;
          if (blocked.has(day)) items.push(p.blockedMark(at(d), y, cw, YEAR_MARK_PX));
          if (day === today) items.push({ kind: 'rect', x: p.x(at(d) - 0.5, cw + 1), y: y - 0.5, width: cw + 1, height: YEAR_CELL + 1, radius: 3, stroke: line });
          return { kind: 'group', role: 'cell', name, items };
        }),
      });
    }
    return { kind: 'group', role: 'table', name: fmt.monthName(m.first), items: [...p.text(fmt.monthName(m.first), x0, y0, { size: 13, weight: 700, fill: fg, maxWidth: boxW, line: headH }), ...rows] };
  });
  return {
    width,
    height,
    items: [{ kind: 'group', role: 'artifact', items: [p.rect(0, 0, width, height, c.color('--fs-sched-bg'))] }, ...boxes],
    bands: { rows: rowTop.slice(1).map((y) => y - YEAR_GAP / 2), columns: Array.from({ length: cols - 1 }, (_, i) => p.x(YEAR_PAD + (i + 1) * (boxW + YEAR_GAP) - YEAR_GAP / 2)) },
    repeat: { top: 0, start: 0 },
    pane: [pane, 0],
  };
}

/**
 * The agenda list's rows, every one its virtual list holds: a row per day with events, then one per event with its time
 * text and title, at the screen's row height and pane width.
 */
function agendaRows(c: Ctx): Body {
  const [, , , , fmt, msgs] = c.state;
  const pane = paneOf(c, '.fs-sched-main [role=list]');
  const width = pane.clientWidth;
  const p = painter(c, width);
  const fg = c.color('--fs-sched-fg');
  const bg = c.color('--fs-sched-bg');
  const lineColor = c.color('--fs-sched-line');
  const midnight = (t: number): number => Math.floor(t / DAY) * DAY;
  const style = { size: 13, fill: fg, line: AGENDA_ROW - 1 } as const;
  const at = AGENDA_PAD + WHEN_PX + AGENDA_PAD;
  const rows: SceneItem[] = [];
  let y = 0;
  // The month list has the chosen day's rows on screen; a picture of it lists the month, as a mark says nothing on paper.
  const range = c.view === 'month-list' && c.options.visible ? c.state[22]() : c.range;
  for (const { day, occurrences: list } of agenda(c.occs, range)) {
    rows.push({ kind: 'group', role: 'row', items: [{ kind: 'group', role: 'header', items: [p.rect(0, y, width, AGENDA_ROW, c.token('--fs-surface-1', DAY_ROW)), p.rect(0, y + AGENDA_ROW - 1, width, 1, lineColor), ...p.text(fmt.dayFull(day), AGENDA_PAD, y, { ...style, weight: 600, maxWidth: width - 2 * AGENDA_PAD })] }] });
    y += AGENDA_ROW;
    for (const o of list) {
      const span = o.allDay ? (midnight(o.end - 1) > midnight(o.start) ? msgs.ends(fmt.dayShort(o.end - DAY)) : msgs.allDay) : midnight(o.start) < day ? msgs.until(fmt.time(o.end)) : msgs.period(fmt.time(o.start), fmt.time(o.end));
      const box = { x: at, y, width: width - at - AGENDA_PAD, height: AGENDA_ROW - 1 };
      const own = c.options.event?.({ record: c.state[1].records.get(o.id), occurrence: o, surface: 'agenda', box: { ...box, x: p.x(at, box.width) } });
      const figure: SceneItem = {
        kind: 'group',
        role: 'figure',
        name: c.label(o),
        items: [
          p.rect(0, y, width, AGENDA_ROW, bg),
          p.rect(0, y + AGENDA_ROW - 1, width, 1, lineColor),
          ...p.text(span, AGENDA_PAD, y, { ...style, fill: c.token('--fs-muted-fg', MUTED), maxWidth: WHEN_PX }),
          { kind: 'clip', x: p.x(at, box.width), y, width: box.width, height: box.height, items: own ? [...own] : p.text(c.title(o), at, y, { ...style, maxWidth: box.width }) },
        ],
      };
      rows.push({ kind: 'group', role: 'row', items: [{ kind: 'group', role: 'cell', items: [figure] }] });
      y += AGENDA_ROW;
    }
  }
  return {
    width,
    height: y,
    items: [{ kind: 'group', role: 'table', name: fmt.title(c.view, c.range), items: rows }],
    bands: { rows: Array.from({ length: Math.max(0, y / AGENDA_ROW - 1) }, (_, i) => (i + 1) * AGENDA_ROW), columns: [] },
    repeat: { top: 0, start: 0 },
    pane: [pane, 0],
  };
}

/** The grid view: the scene `gridScene` draws of the grid `schedulerGridView` put in it, `visible` included. */
function gridRows(c: Ctx): Body {
  const box = c.state[19].querySelector<HTMLElement>('.fs-sched-gridview');
  const grid = box && gridViews.get(box);
  if (!grid) throw new RangeError('schedulerScene draws the grid view of schedulerGridView only');
  const { fonts, theme, visible } = c.options;
  if (visible && !box.clientWidth) throw new RangeError('schedulerScene needs the scheduler shown on screen for visible');
  const scene = gridScene(grid, { fonts, ...(theme && { theme }), ...(visible && { visible }) });
  for (const m of scene.missing) if (!c.missing.has(m.codePoint)) c.missing.set(m.codePoint, m);
  return scene;
}

/** The drawing function of each view. */
const DRAW: Record<SchedulerView, (c: Ctx) => Body> = {
  day: timeColumns,
  week: timeColumns,
  period: timeColumns,
  units: timeColumns,
  'units-period': timeColumns,
  'resource-day': laneRows,
  'resource-week': laneRows,
  'resource-two-weeks': laneRows,
  'resource-month': laneRows,
  'resource-period': laneRows,
  'day-timeline': laneRows,
  month,
  'week-agenda': weekAgenda,
  year,
  agenda: agendaRows,
  'month-list': agendaRows,
  grid: gridRows,
};

/**
 * `scene` cut to what the screen's scrolling pane `el` shows, as `visible` asks. The sticky header (`repeat.top`) and
 * start column (`repeat.start`) stay; the rest is the window scrolled to, `head` px of header above it on screen. A pane
 * that does not scroll along an axis keeps the whole scene along it. `paginate` cuts the window out: a page the
 * window's size, the scene ending at the window's bottom, and cut marks a window apart up to its start, so the window
 * is the last row strip of its column strip.
 */
function crop(scene: Scene, el: HTMLElement, head: number): Scene {
  if (!el.clientWidth || !el.clientHeight) throw new RangeError('schedulerScene needs the scheduler shown on screen for visible');
  const { width: W, height: H, repeat } = scene;
  const { top, start } = repeat;
  const rtl = scene.direction === 'rtl';
  const across = el.scrollWidth > el.clientWidth;
  const down = el.scrollHeight > el.clientHeight;
  const w = across ? Math.min(el.clientWidth, W) - start : W - start;
  const h = down ? Math.min(el.clientHeight - head, H - top) : H - top;
  const sx = across ? Math.round(Math.min(Math.abs(el.scrollLeft), W - start - w)) : 0;
  const sy = down ? Math.round(Math.min(el.scrollTop, H - top - h)) : 0;
  const marks = (from: number, off: number, room: number): number[] => {
    const out: number[] = [];
    for (let v = from + off; v > from; v -= room) out.push(v);
    return out;
  };
  const xs = marks(start, sx, w);
  const ys = marks(top, sy, h);
  const physical = (u: number, width: number): number => (rtl ? width - u : u);
  const pages = paginate({ ...scene, height: top + sy + h, bands: { rows: ys, columns: xs.map((u) => physical(u, W)) } }, { size: { width: start + w, height: top + h }, margin: 0 });
  const inside = (v: number, from: number, room: number): boolean => v > from && v < from + room;
  return {
    ...pages[xs.length * (ys.length + 1) + ys.length]!,
    bands: {
      rows: scene.bands.rows.map((y) => y - sy).filter((y) => inside(y, top, h)),
      columns: scene.bands.columns.map((x) => physical(x, W) - sx).filter((u) => inside(u, start, w)).map((u) => physical(u, start + w)),
    },
    repeat,
  };
}

/**
 * The view `scheduler` shows now, its date and range, as a scene: the occurrences the screen draws (hidden groups,
 * other `member` keys and the records `filter` hides left out, "+K" where a time grid or timeline row has one), at the screen's positions in px from
 * the top left of the view, without its toolbar. The time grid is drawn 0 to 24 h; every column of a wide units view,
 * every timeline row and every agenda row is drawn. The month list is drawn as the agenda of its month. Month and week agenda days list every event: a week grows past
 * the screen's row height when its events need it, and later weeks move down. The grid view is its grid's
 * `gridScene`. `visible: true` keeps what the view's scrolling pane shows. RTL hosts give an RTL scene mirrored as the
 * screen is. Text is the screen's, in its locale. A hidden scheduler (`display: none` or detached host) draws what it
 * stored at its last draw where that is enough: the timeline views and the grid view. Throws `TypeError` for a
 * scheduler not made by `createScheduler`, `RangeError` where the scene reads a 0 width from a hidden scheduler (the
 * time-grid, day-cell, year and agenda views, and `visible` in every view), for a grid view `schedulerGridView` did not
 * draw and without fonts.
 */
export function schedulerScene<R>(scheduler: Scheduler<R>, options: SchedulerSceneOptions<R>): Scene {
  const state = schedulerState.get(scheduler)?.();
  if (!state) throw new TypeError('schedulerScene needs a scheduler made by createScheduler');
  if (!options.fonts.length) throw new RangeError('schedulerScene needs at least one font');
  const [opts, source, shows, , fmt, , , , , , , , , , , , , , rtl, root] = state;
  const view = scheduler.getView();
  const { groups } = opts;
  const store = source.records;
  const groupOf = (o: Occurrence) => {
    const r = store.get(o.id);
    return r === undefined || !groups ? undefined : groups.list.find((g) => groups.field.read(r).includes(g.key));
  };
  // As on screen: a view that draws strips also takes the events the range holds through a buffer alone. They reach
  // only `timeGrid`, which gives them a strip and no box; the timeline scene reads the layout the screen made.
  const held = drawsBuffers(view) && (source.fields.bufferBefore !== undefined || source.fields.bufferAfter !== undefined);
  const occs = eventOccurrences(source, scheduler.getRange(), { held }).filter(shows);
  const theme = options.theme ?? 'screen';
  const css = theme === 'screen' ? root.ownerDocument.defaultView!.getComputedStyle(root) : null;
  const plain = sceneColor(root);
  const token = (name: string, fallback: string): string => (css && plain(css.getPropertyValue(name).trim())) || fallback;
  const color = (name: ThemeName): string => (typeof theme === 'function' ? theme(name) : token(name, '') || token(ROOT_TOKEN[name] ?? name, '')) || THEME[name];
  const title = (o: Occurrence): string => {
    const r = store.get(o.id);
    return r === undefined ? '' : opts.title(r);
  };
  // `color-mix(in srgb, line p, --fs-sched-ev)` in bytes, an event's own color in any CSS syntax.
  const painted = paintedColor(root);
  const bytes = (v: string): number[] | null => {
    const hex = painted?.(v, color('--fs-sched-ev'));
    return hex ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : null;
  };
  /** The buffer strip of a line colour, built once per colour; `cssStripes` reads only `#rrggbb`, which `bytes` gives. */
  const strips = new Map<string, (box: SchedulerSceneBox) => SceneItem>();
  const strip = (line: string, box: SchedulerSceneBox): SceneItem => {
    let paint = strips.get(line);
    if (!paint) {
      const rgb = bytes(line);
      const hex = rgb ? `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}` : OUT_FG;
      strips.set(line, (paint = (cssStripes(stripCss(hex)) ?? cssStripes(stripCss(OUT_FG)))!));
    }
    return paint(box);
  };
  const mixPart = parseFloat(token('--fs-event-mix', '')) / 100;
  const part = Number.isFinite(mixPart) ? mixPart : EVENT_MIX;
  const fills = new Map<string, string>();
  const fillOf = (line: string): string => {
    const base = color('--fs-sched-ev');
    const key = `${line} ${base}`;
    let out = fills.get(key);
    if (out === undefined) {
      const [a, b] = [bytes(line), bytes(base)];
      out = a && b ? `#${a.map((v, i) => Math.round(v * part + b[i]! * (1 - part)).toString(16).padStart(2, '0')).join('')}` : base;
      fills.set(key, out);
    }
    return out;
  };
  const c: Ctx = {
    state,
    view,
    date: scheduler.getDate(),
    range: scheduler.getRange(),
    occs,
    color,
    token,
    fillOf,
    lineOf: (o) => {
      const r = store.get(o.id);
      const own = (r !== undefined && groups?.color?.(r)) || groupOf(o)?.color;
      return own ? plain(ITEM_COLORS.has(own) ? token(`--fs-item-${own}`, own) : own) : color('--fs-sched-ev-line');
    },
    title,
    label: (o) => {
      const series = o.instance && store.get(o.instance.series);
      const rule = series === undefined ? undefined : opts.fields.rrule?.(series);
      const r = store.get(o.id);
      const [before, after] = r === undefined ? [0, 0] : eventBuffers(opts.fields, r, o.allDay);
      return [title(o), when(c, o.start, o.end, o.allDay), rule ? fmt.rule(rule) : '', before || after ? state[5].buffers(before, after) : ''].filter(Boolean).join(', ');
    },
    options: options as SchedulerSceneOptions,
    locale: opts.locale,
    missing: new Map(),
    stripes: cssStripes(token('--fs-time-nonworking-pattern', '')),
    hatch: (cssStripes(hatchCss(token('--fs-muted-fg', OUT_FG))) ?? cssStripes(hatchCss(OUT_FG)))!,
    strip,
  };
  const { width, height, items, bands, repeat, pane } = DRAW[view](c);
  const scene: Scene = {
    width,
    height,
    items,
    bands,
    repeat,
    direction: rtl ? 'rtl' : 'ltr',
    lang: opts.locale ?? new Intl.DateTimeFormat().resolvedOptions().locale,
    title: options.title ?? fmt.title(view, scheduler.getRange()),
    fonts: options.fonts,
    missing: [...c.missing.values()],
  };
  return options.visible && pane ? crop(scene, ...pane) : scene;
}
