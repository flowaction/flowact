/**
 * The Gantt as an output scene: the task grid by `gridScene`, the splitter line,
 * and the timeline over every row and the whole time range, not only the drawn window: the time axis, non-working
 * shading, the grid lines, baselines, slack, task, summary, milestone, split, rollup, and group bars with their
 * progress, critical, and late marks, deadlines, unloaded predecessors, dependency lines, the today line, and markers,
 * then the load panel of a Gantt with resources. Selection, focus, edit previews, badges, handles, and consumer layers are left out, and `barContent` is drawn by the `bar` option.
 */
import type { Id } from '@flowact/data';
import { paintedColor, sceneColor } from '@flowact/dom/internal';
import { cssStripes, layoutText, type LegendEntry, type MissingGlyph, type Scene, type SceneGroup, type SceneItem, type SceneOptions, type SceneRole, type SceneText } from '@flowact/export';
import type { LegendPart } from './messages.ts';
import { gridScene } from '@flowact/grid';
import { overAllocated, type Actual, type Constraint, type Minute, type WorkCalendar } from '@flowact/scheduling';
import { addUnits, indexLinks, nonWorkingRuns, routeLinks, scaleWidth, spanX, ticks, timeAt, timeScale, unitStart, xOf, type TickCell, type TimeScale } from '@flowact/timeline';
import { fixedAxis } from '@flowact/virtual';
import { BASELINE_DIM, baselineTop, type GanttBaseline } from './baseline.ts';
import type { BarContentContext, Gantt } from './gantt.ts';
import { loadIn, type LoadRow } from './load.ts';
import { STATE, type GanttState } from './state.ts';
import { ACTUAL_MARK, actualReach, constraintSide, dayBox, fixedRange, progressLine, unloadedPredecessors, type TaskSpan } from './tasks.ts';
import type { GanttTotalsPart } from './totals.ts';

/** A bar's box in scene px. */
export interface GanttSceneBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface GanttSceneBarContext<R = unknown> extends BarContentContext<R> {
  readonly box: GanttSceneBox;
}

/**
 * `theme` names the Gantt's CSS variables (`--fs-gantt-bar`, `--fs-gantt-summary`, and the rest of `COLORS`) and the
 * grid's it shares; the task grid takes the same `theme`. `title` defaults to the Gantt's `label`. `visible` keeps the
 * rows and the time scrolled into view.
 */
export interface GanttSceneOptions<R = unknown> extends SceneOptions {
  /**
   * Draws a bar's content over its fill and cut to its box, as `barContent` does on screen, whose elements a scene
   * cannot read. A milestone's box is the square its diamond is turned from.
   */
  readonly bar?: (ctx: GanttSceneBarContext<R>) => readonly SceneItem[];
  /** Derived rows `from` (inclusive) to `to` (exclusive), by index into the task grid's rows. */
  readonly rows?: { readonly from: number; readonly to: number };
  /**
   * Default the project range: the earliest bar start to the latest bar end, widened to the zoom's bottom-row cells, and
   * by more cells on a side that a dependency line's stub, half a milestone, or a one-date bar reaches past: one, or
   * more where `hideNonWorking` hides the next.
   */
  readonly time?: { readonly from: Minute; readonly to: Minute };
  /** A zoom level name. Default the Gantt's `getZoom()`. */
  readonly zoom?: string;
  /** The load panel under the rows, for a Gantt with `resources`. Default true, as on screen; false leaves it out. */
  readonly load?: boolean;
}

/** The stylesheet's colour defaults, by CSS variable, as `#rrggbb`, which the PDF writer takes. */
const COLORS = {
  '--fs-grid-bg': '#ffffff',
  '--fs-grid-fg': '#1f2328',
  '--fs-grid-head-bg': '#f4f4f5',
  '--fs-grid-line': '#e4e4e7',
  '--fs-gantt-bar': '#60a5fa',
  '--fs-gantt-bar-line': '#60a5fa',
  '--fs-gantt-summary': '#334155',
  '--fs-gantt-milestone': '#7c3aed',
  '--fs-gantt-critical': '#dc2626',
  '--fs-gantt-critical-bg': '#fca5a5',
  '--fs-gantt-deadline': '#b91c1c',
  '--fs-gantt-constraint': '#475569',
  '--fs-gantt-inactive': '#1f2328',
  '--fs-gantt-group': '#9ca3af',
  '--fs-gantt-rollup': '#93c5fd',
  '--fs-gantt-progress': '#1d4ed8',
  '--fs-gantt-shade': '#f4f4f5',
  '--fs-gantt-baseline': '#f59e0b',
  '--fs-gantt-alternative': '#0d9488',
  '--fs-gantt-slack': '#64748b',
  '--fs-gantt-link': '#475569',
  '--fs-gantt-today': '#ea580c',
  '--fs-gantt-marker': '#0f766e',
  '--fs-gantt-marker-fg': '#ffffff',
  '--fs-gantt-new': '#475569',
  '--fs-gantt-unloaded': '#475569',
  '--fs-gantt-actual': '#15803d',
  '--fs-gantt-status': '#7c3aed',
  '--fs-gantt-progress-line': '#7c3aed',
  '--fs-gantt-load': '#60a5fa',
  '--fs-gantt-capacity': '#e2e8f0',
} as const;
type ColorName = keyof typeof COLORS;
const ITEM_COLOR = /^[a-z]+$/;
/** `--fs-gantt-bar-mix`: how much of a bar's own color its body takes over the page, as the stylesheet mixes it. */
const BAR_MIX = 0.38;
/** The colors a record's `barColor` replaces whole; `--fs-gantt-bar`, the body, takes the tint instead. */
const BAR_OWNED: ReadonlySet<string> = new Set(['--fs-gantt-bar-line', '--fs-gantt-milestone', '--fs-gantt-summary', '--fs-gantt-rollup', '--fs-gantt-progress']);
/**
 * The shared theme token each colour falls back to before its default, as the stylesheet's `var()` chains read them
 * A theme sets these as `#rrggbb` on an ancestor, so the scene gets the screen's colours.
 */
const TOKENS: Record<ColorName, string> = {
  '--fs-grid-bg': '--fs-bg',
  '--fs-grid-fg': '--fs-fg',
  '--fs-grid-head-bg': '--fs-surface-1',
  '--fs-grid-line': '--fs-border',
  '--fs-gantt-bar': '--fs-primary',
  '--fs-gantt-bar-line': '--fs-primary',
  '--fs-gantt-summary': '--fs-muted-fg',
  '--fs-gantt-milestone': '--fs-time-milestone',
  '--fs-gantt-critical': '--fs-time-critical',
  '--fs-gantt-critical-bg': '--fs-time-critical',
  '--fs-gantt-deadline': '--fs-danger',
  '--fs-gantt-constraint': '--fs-muted-fg',
  '--fs-gantt-inactive': '--fs-fg',
  '--fs-gantt-group': '--fs-border-strong',
  '--fs-gantt-rollup': '--fs-primary',
  '--fs-gantt-progress': '--fs-time-progress',
  '--fs-gantt-shade': '--fs-time-nonworking',
  '--fs-gantt-baseline': '--fs-time-baseline',
  '--fs-gantt-alternative': '--fs-info',
  '--fs-gantt-slack': '--fs-time-slack',
  '--fs-gantt-link': '--fs-time-dependency',
  '--fs-gantt-today': '--fs-time-today',
  '--fs-gantt-marker': '--fs-time-marker',
  '--fs-gantt-marker-fg': '--fs-on-info',
  '--fs-gantt-new': '--fs-muted-fg',
  '--fs-gantt-unloaded': '--fs-muted-fg',
  '--fs-gantt-actual': '--fs-time-actual',
  '--fs-gantt-status': '--fs-time-status',
  '--fs-gantt-progress-line': '--fs-time-status',
  '--fs-gantt-load': '--fs-primary',
  '--fs-gantt-capacity': '--fs-muted',
};
/**
 * Screen CSS: splitter width, scale row height, scale and marker label font size and padding, bar corner radius, group
 * bar height, a marker's start and end border widths, its label's line height, the link stroke width, and the grid's
 * cell inline padding and tree indent (the toggle is as wide).
 */
const SPLIT = 6;
const SCALE_ROW = 24;
const SCALE_SIZE = 12;
const PAD = 4;
/** `--fs-radius-event` unset: a bar's corner. */
const RADIUS = 4;
const GROUP_H = 6;
const MARKER_START = 2;
const MARKER_END = 1;
const LABEL_H = 16;
const LINK_W = 1.5;
const CELL_PAD = 8;
const INDENT = 16;
/** Spacing of an inactive bar's hatch lines along x: the screen's 6 px stripe period across 45 degree stripes. */
const HATCH = 6 * Math.SQRT2;

const group = (role: SceneRole, items: SceneItem[], name?: string): SceneGroup => ({ kind: 'group', role, ...(name === undefined ? {} : { name }), items });
const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;

/** `i` at 40% of its opacity, as the screen's `filter: opacity(.4)` on an inactive bar; a group's items each. */
function faded(i: SceneItem): SceneItem {
  if (i.kind === 'group' || i.kind === 'clip') return { ...i, items: i.items.map(faded) };
  return i.kind === 'rect' || i.kind === 'line' || i.kind === 'path' ? { ...i, opacity: (i.opacity ?? 1) * 0.4 } : i;
}

/** `items` moved by (`dx`, `dy`). */
function move(items: readonly SceneItem[], dx: number, dy: number): SceneItem[] {
  return items.map((i): SceneItem => {
    switch (i.kind) {
      case 'line':
        return { ...i, x1: i.x1 + dx, y1: i.y1 + dy, x2: i.x2 + dx, y2: i.y2 + dy };
      case 'path': {
        let k = 0;
        return { ...i, d: i.d.replace(NUMBER, (n) => String(+n + (k++ % 2 ? dy : dx))) };
      }
      case 'group':
        return { ...i, items: move(i.items, dx, dy) };
      case 'clip':
        return { ...i, x: i.x + dx, y: i.y + dy, items: move(i.items, dx, dy) };
      default:
        return { ...i, x: i.x + dx, y: i.y + dy };
    }
  });
}

/** What every timeline layer draws from. Scene x of timeline x `x` is `x0 + x`; row `i` starts at `top + (i - from) * rh`. */
interface Frame {
  readonly state: GanttState<unknown>;
  readonly scale: TimeScale;
  readonly x0: number;
  readonly top: number;
  readonly from: number;
  readonly to: number;
  readonly color: (name: ColorName) => string;
  /**
   * `color` as one record's `barColor` paints it: its own color is the bar's line, the body a tint of it, and the
   * milestone, summary, rollup, and progress colors are it. The Gantt's own `color` without the option or a value.
   */
  readonly paint: (record: unknown) => (name: ColorName) => string;
  /** `time.critical: 'outline'` on screen: a critical bar keeps its own fill and is marked by its border alone. */
  readonly outlined: boolean;
  /** `--fs-time-critical-width` on screen, the border of a critical bar in px; 1 when unset or not themed from the screen. */
  readonly criticalWidth: number;
  /** `--fs-time-baseline-opacity` on screen, 0 to 1; 1 when unset or not themed from the screen. */
  readonly baselineOpacity: number;
  /** `--fs-time-nonworking-pattern` on screen as stripes over a box, when it is stripes `cssStripes` reads. */
  readonly stripes: ReturnType<typeof cssStripes>;
  /** `--fs-time-today-width` in px, 2 when unset, and `--fs-time-today-band`, undefined when it is clear. */
  readonly todayStyle: { readonly width: number; readonly band: string | undefined };
  /** `--fs-gantt-status-width` in px, 2 when unset, as the screen reads it. */
  readonly statusWidth: number;
  /**
   * `s` as one line, 12 px unless `size` says, starting at `x`, centred in a line box `h` tall at `y`, cut with an ellipsis
   * past `maxWidth`; undefined when it lays out empty.
   */
  readonly text: (s: string, x: number, y: number, h: number, fill: string, size?: number, maxWidth?: number) => SceneText | undefined;
  readonly drawBar: GanttSceneOptions['bar'];
  /** By waiting task, the boxes of its unloaded predecessors that have both dates; empty when none has. */
  readonly waits: ReadonlyMap<Id, readonly { readonly start: Minute; readonly end: Minute }[]>;
}

/** The box of `[start, end)`, at least 2 px wide, growing from its start toward later times, as the screen's `spanBox`. */
function spanBox(scale: TimeScale, start: Minute, end: Minute): { x: number; width: number } {
  const s = spanX(scale, start, end);
  return s.width >= 2 ? s : { x: scale.direction === 'rtl' ? s.x + s.width - 2 : s.x, width: 2 };
}

/** What `draw` gives for each task row of the frame, from its id, record, and scene row top, as one decorative group. */
function perRow({ state, from, to, top }: Frame, draw: (id: Id, record: unknown, y: number) => SceneItem | readonly SceneItem[] | undefined): SceneItem[] {
  const [, rows, store] = state;
  const out: SceneItem[] = [];
  for (let i = from; i < to; i++) {
    const row = rows.rows[i];
    if (row?.kind !== 'record' || !store.has(row.id)) continue;
    const item = draw(row.id, store.get(row.id), top + (i - from) * state[23]);
    if (Array.isArray(item)) out.push(...(item as readonly SceneItem[]));
    else if (item) out.push(item as SceneItem);
  }
  return [group('artifact', out)];
}

/**
 * Runs of bottom-row cells with no working minute on the Gantt's `calendar`, over every row, as the `shading` layer,
 * striped when the screen stripes them, and over them the day of `today` when the theme tints it.
 */
function shading({ state, scale, x0, top, from, to, color, stripes, todayStyle }: Frame): SceneItem[] {
  const fill = color('--fs-gantt-shade');
  const { calendar, rowShading } = state[31];
  const [rows, store, reader, rh] = [state[1], state[2], state[4], state[23]];
  const height = (to - from) * rh;
  const cached = new Map<WorkCalendar, ReturnType<typeof nonWorkingRuns>>();
  const runs = (own: WorkCalendar, y: number, h: number): SceneItem[] => {
    if (!cached.has(own)) cached.set(own, nonWorkingRuns(scale, own, 0, scaleWidth(scale)));
    return cached.get(own)!.flatMap((r): SceneItem[] => {
      const box = { x: x0 + r.x, y, width: r.width, height: h };
      return [{ kind: 'rect', ...box, fill }, ...(stripes ? [stripes(box)] : [])];
    });
  };
  const items = runs(calendar, top, height);
  // A row on a calendar of its own, blank and then shaded by it, as on screen.
  for (let i = from; rowShading && i < to; i++) {
    const row = rows.rows[i];
    if (row?.kind !== 'record' || !store.has(row.id)) continue;
    const own = reader.calendarOf(store.get(row.id));
    const y = top + (i - from) * rh;
    if (own !== calendar) items.push({ kind: 'rect', x: x0, y, width: scaleWidth(scale), height: rh, fill: color('--fs-grid-bg') }, ...runs(own, y, rh));
  }
  const today = state[18];
  if (todayStyle.band && today !== null) {
    const { x, width } = dayBox(scale, today);
    if (width > 0) items.push({ kind: 'rect', x: x0 + x, y: top, width, height, fill: todayStyle.band });
  }
  return [group('artifact', items)];
}

/**
 * A bar under each task at each of its baseline dates, or one at its alternative schedule's while one is set, as the
 * `baselines` layer: the same list, order, colours and row limit as the screen, the ones under the active baseline fainter.
 */
function baselines(frame: Frame): SceneItem[] {
  const { state, scale, x0, color, baselineOpacity } = frame;
  const [, , , , , , , , , , , , , , , , , , , , , alternative, , , barH, barTop, , , , , , , , plans] = state;
  if (baselineOpacity === 0 || (!alternative && plans.list.length === 0)) return [];
  const token = color(alternative ? '--fs-gantt-alternative' : '--fs-gantt-baseline');
  const drawn: readonly (GanttBaseline | null)[] = alternative ? [null] : plans.list;
  const height = alternative ? 4 : plans.height;
  return perRow(frame, (id, r, y) =>
    drawn.flatMap((b, k): SceneItem[] => {
      const at = b === null ? alternative!.get(id) : plans.of(r, b);
      if (at === undefined) return [];
      const box = spanBox(scale, at.start, at.end);
      const opacity = baselineOpacity * (k > 0 ? BASELINE_DIM : 1);
      return [{ kind: 'rect', x: x0 + box.x, y: y + baselineTop(barTop, barH, height, k), width: box.width, height, radius: 2, fill: b?.color ?? token, ...(opacity < 1 && { opacity }) }];
    }),
  );
}

/**
 * What each task has done: a band along the bottom of its bar from the actual start to where the work reaches, as
 * the screen's `fs-gantt-actual`. A finished task reaches its actual end and is cut off at a slant on its end, so it
 * is told from one under way by shape and not by colour alone.
 */
function actuals(frame: Frame): SceneItem[] {
  const { state, scale, x0, color } = frame;
  const [, , , , reader, spans, , , , , , , , , , , , , , , , , , , barH, barTop, , , , rtl, , , info, , , status] = state;
  const fill = color('--fs-gantt-actual');
  return perRow(frame, (id, r, y) => {
    const span = spans.get(id);
    if (!span) return undefined;
    const bar = info(id, span);
    if (bar.actualStart === undefined) return undefined;
    const cal = reader.calendarOf(r);
    const act: Actual = bar.actualEnd !== undefined ? { start: bar.actualStart, end: bar.actualEnd } : { start: bar.actualStart, ...(bar.remaining !== undefined && { remaining: bar.remaining }) };
    const reach = actualReach(act, span, cal, status.of(id));
    const box = spanX(scale, bar.actualStart, Math.max(bar.actualStart, reach.to) as Minute);
    // Nothing says how far it has got: a mark at the start, not a band that would read as the whole bar done.
    const width = reach.known ? box.width : ACTUAL_MARK;
    const top = y + barTop + barH - 1;
    const left = x0 + (rtl ? box.x + box.width - width : box.x);
    if (bar.actualEnd === undefined) return { kind: 'rect', x: left, y: top, width, height: 4, radius: 2, fill };
    // The finished band is cut back by 4 px at its end, the shape that tells it from one still running: on the
    // right where time runs right, on the left where it runs left.
    const cut = Math.min(4, width);
    const [l, r2] = [left, left + width];
    const d = rtl ? `M${l} ${top}H${r2}V${top + 4}H${l + cut}Z` : `M${l} ${top}H${r2}L${r2 - cut} ${top + 4}H${l}Z`;
    return { kind: 'path', d, fill };
  });
}

/** A task's free slack after its bar, with `options.slack` once the critical path is computed, as the `slacks` layer. */
function slacks(frame: Frame): SceneItem[] {
  const { state, scale, x0, color } = frame;
  const [, , , , reader, spans, , , critical, , , , , , , , , , , , , , , , barH, barTop, , , , , , options] = state;
  if (!options.slack || !critical) return [];
  const fill = color('--fs-gantt-slack');
  return perRow(frame, (id, r, y) => {
    const t = critical.tasks.get(id);
    const span = spans.get(id);
    if (!t || span?.kind !== 'task' || t.freeSlack <= 0) return undefined;
    const s = spanX(scale, span.end, reader.calendarOf(r).add(span.end, t.freeSlack));
    return { kind: 'rect', x: x0 + s.x, y: y + barTop + barH - 2, width: s.width, height: 2, fill };
  });
}

/**
 * A 2 px tick at each task's deadline, and with `constraints` at each dated constraint's date with its head, as the
 * `deadlines` layer: a triangle on the side the constraint holds the task to, or a cap at each end of a fixed one.
 */
function deadlines(frame: Frame): SceneItem[] {
  const { state, scale, x0, color } = frame;
  const [, , , fields, reader, , , , , , , , , , , , , , , , , , , rh, , , , , , rtl, , options] = state;
  const fill = color('--fs-gantt-deadline');
  const ink = color('--fs-gantt-constraint');
  const out =
    fields.deadline === undefined
      ? []
      : perRow(frame, (_, r, y) => {
          const t = reader.times.minute(fields.deadline, r, true);
          return t === undefined ? undefined : { kind: 'rect', x: x0 + xOf(scale, t) - 1, y: y + 2, width: 2, height: rh - 4, fill };
        });
  if (!options.constraints) return out;
  for (const field of [fields.constraint, fields.secondConstraint]) {
    if (field === undefined) continue;
    out.push(
      ...perRow(frame, (_, r, y) => {
        const c = reader.read<Constraint>(r, field);
        if (!c || !('date' in c)) return undefined;
        const side = constraintSide(c);
        const x = x0 + xOf(scale, c.date);
        const [top, h] = [y + 2, rh - 4];
        const line: SceneItem = { kind: 'rect', x: x - 1, y: top, width: 2, height: h, fill: ink };
        if (side === 'fixed') return group('artifact', [line, { kind: 'rect', x: x - 4, y: top, width: 8, height: 2, fill: ink }, { kind: 'rect', x: x - 4, y: top + h - 2, width: 8, height: 2, fill: ink }]);
        // The head points toward later times for `after`, earlier for `before`; later is leftward right to left.
        const k = (side === 'after') !== rtl ? 1 : -1;
        return group('artifact', [line, { kind: 'path', d: `M ${x + k} ${top} L ${x + 6 * k} ${top + 4} L ${x + k} ${top + 8} Z`, fill: ink }]);
      }),
    );
  }
  return out;
}

/** The dashed box of each unloaded predecessor with dates, or one mark at the row's leading edge, as on screen. */
function unloaded(frame: Frame): SceneItem[] {
  const { state, scale, x0, color, waits } = frame;
  const [rh, rtl] = [state[23], state[29]];
  const ink = color('--fs-gantt-unloaded');
  return perRow(frame, (id, _, y) => {
    const dated = waits.get(id);
    if (!dated) return undefined;
    const [top, height] = [y + 2, rh - 4];
    if (!dated.length) return { kind: 'rect', x: rtl ? x0 + scaleWidth(scale) - 6 : x0, y: top, width: 3, height, fill: ink, opacity: 0.8 };
    return dated.flatMap(({ start, end }): SceneItem[] => {
      const b = spanBox(scale, start, end);
      const x = x0 + b.x;
      return [
        { kind: 'rect', x, y: top, width: b.width, height, radius: 3, fill: ink, opacity: 0.096 },
        { kind: 'rect', x: x + 0.5, y: top + 0.5, width: Math.max(0, b.width - 1), height: height - 1, radius: 2.5, stroke: ink, strokeWidth: 1, dash: [3, 3], opacity: 0.8 },
      ];
    });
  });
}

/** Every link's route on `scale`, as the screen routes the chart: spread over all links, a milestone's from its tips. */
function chartRoutes(state: GanttState<unknown>, scale: TimeScale) {
  const [, rows, , , , spans, , list, , , , , , , , , , , , , , , , rh, , , , ms] = state;
  const itemOf = (id: Id) => {
    const s = spans.get(id);
    const row = rows.indexOf(id);
    return s && row >= 0 ? { start: s.start, end: s.end, row, reach: s.kind === 'milestone' ? ms * Math.SQRT1_2 : 0 } : undefined;
  };
  return routeLinks(list, itemOf, scale, fixedAxis(rows.rows.length, rh));
}

/**
 * Dependency lines routed through the row middles as on screen, each with an arrow head at its target, as the `links`
 * layer. Routes are spread over every link of the chart, as on screen, so each page of a split output and the screen
 * place a run at one x.
 */
function links({ state, scale, x0, top, from, to, color }: Frame): SceneItem[] {
  const [, rows, , , , , , list, critical, , , , , , , , , , , , , , , rh, , , , , , , , options] = state;
  const y0 = top - from * rh;
  const routes = chartRoutes(state, scale);
  const paths = indexLinks(list, (id) => rows.indexOf(id)).query({ start: from, end: to }).flatMap((link): SceneItem[] => {
    const points = routes.get(link);
    if (!points) return [];
    let d = '';
    for (let k = 0; k < points.length; k += 2) d += `${k ? ' L' : 'M'} ${x0 + points[k]!} ${y0 + points[k + 1]!}`;
    const crit = !!options.critical && (critical?.links.has(link.id) ?? false);
    return [{ kind: 'path', d, stroke: color(crit ? '--fs-gantt-critical' : '--fs-gantt-link'), strokeWidth: LINK_W, arrow: true }];
  });
  return [group('artifact', paths)];
}

/** The progress line of `options.progressLine` down the status date, over the links as on screen. */
function progress({ state, scale, x0, top, from, to, color }: Frame): SceneItem[] {
  const [, rows, store, , reader, spans] = state;
  const [rh, info] = [state[23], state[32]];
  const runs = state[31].progressLine ? state[35].runs(from, to) : [];
  if (!runs.length) return [];
  const point: Parameters<typeof progressLine>[5] = (i) => {
    const row = rows.rows[i];
    if (row?.kind !== 'record') return undefined;
    const span = spans.get(row.id);
    return span && { point: { ...info(row.id, span), ...(span.segments && { parts: span.segments }) }, calendar: reader.calendarOf(store.get(row.id)) };
  };
  const lines = runs.map((run) => progressLine(scale, run.at, run.from, run.to, rh, point));
  const d = lines.flatMap((line) => line.map(([x, y], k) => `${k ? 'L' : 'M'} ${x0 + x} ${top - from * rh + y}`)).join(' ');
  return [group('artifact', [{ kind: 'path', d, stroke: color('--fs-gantt-progress-line'), strokeWidth: 2 }])];
}

/**
 * The today line, then each marker over every row: a line, or a band with a 12% fill and an end border, and its label
 * at the top of the rows, as the `markers` layer. A marker is a figure named by its label and description.
 */
function markers({ state, scale, x0, top, from, to, color, text, todayStyle, statusWidth }: Frame): SceneItem[] {
  const [, , , , , , , , , , , , , , , , , , today, list, , , , rh, , , , , , rtl] = state;
  const h = (to - from) * rh;
  const fill = color('--fs-gantt-marker');
  const out: SceneItem[] = [];
  const line = todayStyle.width;
  if (today !== null && line > 0) out.push(group('artifact', [{ kind: 'rect', x: x0 + xOf(scale, today) - line / 2, y: top, width: line, height: h, fill: color('--fs-gantt-today') }]));
  for (const run of statusWidth > 0 ? state[35].runs(from, to) : []) {
    const box = { x: x0 + xOf(scale, run.at) - statusWidth / 2, y: top + (run.from - from) * rh, width: statusWidth, height: (run.to - run.from) * rh };
    out.push(group('figure', [{ kind: 'rect', ...box, fill: color('--fs-gantt-status') }], state[17].statusDate(run.at, run.project)));
  }
  for (const m of list) {
    const { x, width: w } = m.end !== undefined && m.end > m.at ? spanX(scale, m.at, m.end) : { x: xOf(scale, m.at), width: 0 };
    // The screen's border box is at least as wide as its borders and sits 1 px before `left`, or after it for a band in `rtl`.
    const bw = w ? Math.max(w, MARKER_START + MARKER_END) : MARKER_START;
    const bx = x0 + (rtl && w ? x + w - bw + 1 : x - 1);
    const edge = rtl ? bx + bw - MARKER_START : bx;
    const items: SceneItem[] = [];
    if (w) items.push({ kind: 'rect', x: bx, y: top, width: bw, height: h, fill, opacity: 0.12 }, { kind: 'rect', x: rtl ? bx : bx + bw - MARKER_END, y: top, width: MARKER_END, height: h, fill });
    items.push({ kind: 'rect', x: edge, y: top, width: MARKER_START, height: h, fill });
    // The label starts past the start border, 2 px under the axis, with its end corners rounded.
    const t = m.label ? text(m.label, rtl ? edge - PAD : edge + MARKER_START + PAD, top + 2, LABEL_H, color('--fs-gantt-marker-fg')) : undefined;
    if (t) {
      const lw = t.width + 2 * PAD;
      const lx = rtl ? edge - lw : edge + MARKER_START;
      items.push({ kind: 'rect', x: lx, y: top + 2, width: lw, height: LABEL_H, radius: 2, fill }, { kind: 'rect', x: rtl ? lx + lw - 2 : lx, y: top + 2, width: 2, height: LABEL_H, fill }, t);
    }
    out.push(group('figure', items, [m.label, m.description].filter(Boolean).join(' ') || undefined));
  }
  return out;
}

/** A grid line at the start edge of each bottom-row cell, and one under each row, as the screen's `lines` layer. */
function lines({ state, scale, x0, top, from, to, color }: Frame): SceneItem[] {
  const rh = state[23];
  const rtl = state[29];
  const stroke = color('--fs-grid-line');
  const T = scaleWidth(scale);
  const bottom = top + (to - from) * rh;
  const out: SceneItem[] = [];
  // The screen's line is the start-side 1 px border of the cell, so it lies inside the cell: left of x in `rtl`.
  for (const c of ticks(scale, 0, T).at(-1)?.cells ?? []) {
    const x = x0 + xOf(scale, c.start) + (rtl ? -0.5 : 0.5);
    out.push({ kind: 'line', x1: x, y1: top, x2: x, y2: bottom, stroke, strokeWidth: 1 });
  }
  for (let y = top + rh - 0.5; y < bottom; y += rh) out.push({ kind: 'line', x1: x0, y1: y, x2: x0 + T, y2: y, stroke, strokeWidth: 1 });
  return [group('artifact', out)];
}

/** Task, summary, and milestone bars named as on screen, then summary rollups and group-row bars, as the `bars` layer. */
function bars({ state, scale, x0, top, from, to, color: themed, paint, outlined, criticalWidth, drawBar }: Frame): SceneItem[] {
  const [, rows, store, fields, reader, spans, rollups, , critical, groupSpan, , , , , , , , msgs, , , , , , rh, barH, , summaryH, ms, , rtl, , options, barInfo] = state;
  const at = (x: number) => x0 + x;
  /** As the screen's `barBox`: a milestone is a square around its time, a one-date task a mark reaching toward the date it lacks. */
  const box = (s: TaskSpan, y: number) => {
    const x = xOf(scale, s.start);
    if (s.kind === 'milestone') return { x: x - ms / 2, y: y + (rh - ms) / 2, width: ms, height: ms };
    if (s.single) return { x: (s.single === 'end') !== rtl ? x - ms : x, y: y + (rh - barH) / 2, width: ms, height: barH };
    const h = s.kind === 'summary' ? summaryH : barH;
    if (s.end > s.start && xOf(scale, s.end) === x) return { x: x - ms / 2, y: y + (rh - h) / 2, width: ms, height: h };
    return { ...spanBox(scale, s.start, s.end), y: y + (rh - h) / 2, height: h };
  };
  /**
   * The screen turns the milestone's square a quarter, so its corners reach half its diagonal from the centre.
   * A `w` px border of the square is a band of the same width inside the diamond's edges.
   */
  const diamond = (b: { x: number; y: number; width: number }, fill: string, stroke?: string, w = 1): SceneItem => {
    const [cx, cy] = [at(b.x) + b.width / 2, b.y + b.width / 2];
    const r = b.width * Math.SQRT1_2 - (stroke ? w * Math.SQRT1_2 : 0);
    const d = `M ${cx} ${cy - r} L ${cx + r} ${cy} L ${cx} ${cy + r} L ${cx - r} ${cy} Z`;
    return { kind: 'path', d, fill, ...(stroke && { stroke, strokeWidth: w }) };
  };
  /** A border-box rectangle with a `w` px border: the stroke runs half of it inside the box edge. */
  const framed = (b: { x: number; y: number; width: number; height: number }, fill: string, stroke: string, w = 1): SceneItem => ({
    kind: 'rect',
    x: at(b.x) + w / 2,
    y: b.y + w / 2,
    width: b.width - w,
    height: b.height - w,
    fill,
    stroke,
    strokeWidth: w,
    radius: RADIUS - w / 2,
  });
  /** The padding box of a bar: inside its `w` px border, or inside a one-date mark's 0 px side and 3 px edge at its date. */
  const inner = (b: { x: number; y: number; width: number; height: number }, single?: TaskSpan['single'], w = 1) => {
    const [l, r] = !single ? [w, w] : (single === 'end') !== rtl ? [0, 3] : [3, 0];
    return { x: b.x + l, y: b.y + w, width: b.width - l - r, height: b.height - 2 * w };
  };
  /** The progress fill of `share` (0 to 1) of a padding box, from its start edge. */
  let color = themed;
  /** The record of the row being drawn has a `barColor`, so its progress fill is that color whole, as on screen. */
  let own = false;
  const done = (p: { x: number; y: number; width: number; height: number }, share: number): SceneItem => {
    const w = p.width * Math.min(Math.max(share, 0), 1);
    return { kind: 'rect', x: at(rtl ? p.x + p.width - w : p.x), y: p.y, width: w, height: p.height, fill: color('--fs-gantt-progress'), opacity: own ? 1 : 0.45 };
  };

  /** An inactive bar's hatch, the screen's 1.5 px stripes rising to the right every 6 px; a milestone's middle line. */
  const hatch = (b: { x: number; y: number; width: number; height: number }, milestone = false): SceneItem => {
    const [x, fill] = [at(b.x), color('--fs-gantt-inactive')];
    if (milestone) return { kind: 'rect', x, y: b.y + (b.height - 2) / 2, width: b.width, height: 2, fill };
    let d = '';
    for (let c = x + b.y; c < x + b.width + b.y + b.height + HATCH; c += HATCH) d += `M ${c - b.y - b.height} ${b.y + b.height} L ${c - b.y} ${b.y} `;
    return { kind: 'clip', x, y: b.y, width: b.width, height: b.height, items: [{ kind: 'path', d: d.trimEnd(), stroke: fill, strokeWidth: 1.5 }] };
  };

  const out: SceneItem[] = [];
  const marks: SceneItem[] = [];
  for (let i = from; i < to; i++) {
    const row = rows.rows[i];
    const y = top + (i - from) * rh;
    if (row?.kind === 'group') {
      color = themed;
      const g = groupSpan(row.key);
      const s = g && spanBox(scale, g.start, g.end);
      if (s) marks.push({ kind: 'rect', x: at(s.x), y: y + (rh - GROUP_H) / 2, width: s.width, height: GROUP_H, radius: 3, fill: color('--fs-gantt-group') });
      continue;
    }
    const span = row && spans.get(row.id);
    if (!span) continue;
    const id = row.id;
    const record = store.get(id)!;
    color = paint(record);
    own = color !== themed;
    const info = barInfo(id, span);
    const crit = !!options.critical && (critical?.tasks.get(id)?.critical ?? false);
    const cw = crit ? criticalWidth : 1;
    const b = box(span, y);
    const items: SceneItem[] = [];
    const segments: SceneItem[] = [];
    if (span.segments) {
      // The whole bar is a 2 px line through its middle; over it a bar per segment, filled by its share of the segment work.
      const split = 2 * cw;
      items.push({ kind: 'rect', x: at(b.x) + 1, y: b.y + (b.height - split) / 2, width: b.width - 2, height: split, fill: color(crit ? '--fs-gantt-critical' : '--fs-gantt-bar-line') });
      const cal = reader.calendarOf(record);
      const work = span.segments.map((s) => cal.workBetween(s.start, s.end));
      const progress = reader.read<number>(record, fields.progress);
      let left = Math.min(Math.max(progress ?? 0, 0), 1) * work.reduce((a, w) => a + w, 0);
      span.segments.forEach((s, k) => {
        const sb = box({ kind: 'task', start: s.start, end: s.end }, y);
        const parts = [framed(sb, color(crit ? '--fs-gantt-critical-bg' : '--fs-gantt-bar'), color(crit ? '--fs-gantt-critical' : '--fs-gantt-bar-line'), cw)];
        if (progress !== undefined) parts.push(done(inner(sb, undefined, cw), left / work[k]! || 0));
        if (info.inactive) parts.push(hatch(sb));
        left -= work[k]!;
        segments.push(group('figure', parts, msgs.segment({ index: k + 1, count: work.length, start: s.start, end: s.end, duration: work[k]! })));
      });
    } else if (span.kind === 'milestone') {
      // A critical milestone is filled with the critical color, or, outlined, keeps its own fill behind a critical border.
      const fill = color(crit && !outlined ? '--fs-gantt-critical' : '--fs-gantt-milestone');
      items.push(diamond(b, fill, crit ? color('--fs-gantt-critical') : undefined, cw));
    }
    else if (span.single) {
      // The screen fades the mark in toward its date with a gradient and draws a 3 px edge at the date; the scene takes the gradient's middle.
      const edge = (span.single === 'end') !== rtl ? b.x + b.width - 3 : b.x;
      const line = color(crit ? '--fs-gantt-critical' : '--fs-gantt-bar-line');
      items.push(
        { kind: 'rect', x: at(b.x), y: b.y, width: b.width, height: b.height, fill: color('--fs-gantt-bar'), opacity: 0.5 },
        { kind: 'rect', x: at(b.x), y: b.y, width: b.width, height: cw, fill: line },
        { kind: 'rect', x: at(b.x), y: b.y + b.height - cw, width: b.width, height: cw, fill: line },
        { kind: 'rect', x: at(edge), y: b.y, width: 3, height: b.height, fill: line },
      );
      const progress = reader.read<number>(record, fields.progress);
      if (progress !== undefined) items.push(done(inner(b, span.single), progress));
    } else if (span.kind === 'summary') {
      // A 3 px band along the bottom with a 2 px mark at each end, as the screen's summary bar draws it; both grow
      // with the critical border width, which a summary has nowhere else to show.
      const fill = color(crit ? '--fs-gantt-critical' : '--fs-gantt-summary');
      const [band, cap] = [1 + 2 * cw, 2 * cw];
      items.push(
        { kind: 'rect', x: at(b.x), y: b.y + b.height - band, width: b.width, height: band, fill },
        { kind: 'rect', x: at(b.x), y: b.y, width: Math.min(cap, b.width), height: b.height, fill },
        { kind: 'rect', x: at(b.x + Math.max(0, b.width - cap)), y: b.y, width: Math.min(cap, b.width), height: b.height, fill },
      );
      // A summary has no border: its fill spans the whole box, over the band.
      if (info.progress !== undefined) items.push(done(b, info.progress));
    } else {
      items.push(framed(b, color(crit ? '--fs-gantt-critical-bg' : '--fs-gantt-bar'), color(crit ? '--fs-gantt-critical' : '--fs-gantt-bar-line'), cw));
      const progress = reader.read<number>(record, fields.progress);
      if (progress !== undefined) items.push(done(inner(b), progress));
    }
    const content = drawBar?.({ record, info, box: { x: at(b.x), y: b.y, width: b.width, height: b.height } });
    if (content?.length) {
      const cut: SceneItem = { kind: 'clip', x: at(b.x), y: b.y, width: b.width, height: b.height, items: content };
      // A split task's content crosses its segments, which are figures of their own after the bar's.
      if (span.segments) segments.push(group('artifact', [cut]));
      else items.push(cut);
    }
    if (info.conflict) {
      // The screen's 2 px background border with dashes over it, the strokes centred 1 px inside the box edge. The
      // background border covers a critical bar's own border, as the screen's does: the dashes carry both marks.
      for (const stroke of [{ stroke: color('--fs-grid-bg'), strokeWidth: 2 }, { stroke: color('--fs-gantt-critical'), strokeWidth: 2, dash: [6, 4] }]) {
        if (span.kind === 'milestone') {
          const [cx, cy, d] = [at(b.x) + b.width / 2, b.y + b.width / 2, (b.width - 2) * Math.SQRT1_2];
          items.push({ kind: 'path', d: `M ${cx} ${cy - d} L ${cx + d} ${cy} L ${cx} ${cy + d} L ${cx - d} ${cy} Z`, ...stroke });
        } else items.push({ kind: 'rect', x: at(b.x) + 1, y: b.y + 1, width: b.width - 2, height: b.height - 2, radius: RADIUS - 1, ...stroke });
      }
    }
    if (info.late && span.kind !== 'milestone') {
      const p = inner(b, span.single);
      items.push({ kind: 'rect', x: at(p.x), y: p.y + p.height - 3, width: p.width, height: 3, fill: color('--fs-gantt-deadline') });
    }
    if (info.inactive) {
      // As the screen: 40% opacity, and the hatch over each bar.
      if (!span.segments) items.push(hatch(b, span.kind === 'milestone'));
      for (const list of [items, segments]) list.splice(0, list.length, ...list.map(faded));
    }
    out.push(group('figure', items, msgs.bar({ ...info, selected: false })), ...segments);
    for (const k of rollups.get(id) ?? []) {
      const s = spans.get(k);
      if (!s) continue;
      const r = box(s, y);
      const rc = paint(store.get(k));
      marks.push(s.kind === 'milestone' ? diamond(r, rc('--fs-gantt-milestone')) : framed(r, rc('--fs-gantt-rollup'), rc('--fs-gantt-bar-line')));
    }
  }
  // Rollups and group bars are hidden from screen readers on screen; they sit over the bars.
  return [...out, group('artifact', marks)];
}

/**
 * The load panel of `list`, its first row at scene y `y`: each resource's name in the `names` box and one bucket per
 * cell of `cells`, filled from the bottom to its load over its available minutes, or whole in `over` past them.
 */
function loadPanel({ state, x0, scale, color, text }: Frame, list: readonly LoadRow[], y: number, cells: readonly TickCell[], names: { readonly x: number; readonly width: number }, over: string, stripes: Frame['stripes']): SceneItem[] {
  const [rh, rtl] = [state[23], state[29]];
  const [fill, room, edge] = [color('--fs-gantt-load'), color('--fs-gantt-capacity'), color('--fs-grid-line')];
  const buckets: SceneItem[] = [];
  const texts: SceneItem[] = [];
  list.forEach((row, i) => {
    const top = y + i * rh;
    const name = text(row.name, rtl ? names.x + names.width - CELL_PAD : names.x + CELL_PAD, top, rh, color('--fs-grid-fg'), SCALE_SIZE, names.width - 2 * CELL_PAD);
    if (name) texts.push(name);
    const values = loadIn(row, cells);
    cells.forEach((c, k) => {
      const { load, available } = values[k]!;
      if (load <= 0 && available <= 0) return;
      // Its start edge is a 1 px gap in the page color, as the screen's border is.
      const box = { x: x0 + c.x + (rtl ? 0 : 1), y: top + 2, width: c.width - 1, height: rh - 4 };
      if (box.width <= 0) return;
      if (overAllocated(load, available)) return void buckets.push({ kind: 'rect', ...box, fill: over }, ...(stripes ? [stripes(box)] : []));
      const h = box.height * (available > 0 ? Math.min(1, load / available) : 1);
      buckets.push({ kind: 'rect', ...box, fill: room });
      if (h > 0) buckets.push({ kind: 'rect', ...box, y: box.y + box.height - h, height: h, fill });
    });
  });
  const T = scaleWidth(scale);
  const h = list.length * rh;
  const lines = [names, { x: x0, width: T }].map((b): SceneItem => ({ kind: 'line', x1: b.x, y1: y + 0.5, x2: b.x + b.width, y2: y + 0.5, stroke: edge, strokeWidth: 1 }));
  return [group('figure', [group('artifact', [{ kind: 'clip', x: x0, y, width: T, height: h, items: buckets }, ...lines]), ...texts], state[17].loadPanel)];
}

/**
 * The rows of `options.totals` at scene y `y`: each label in the `names` box and a value per cell of `cells`, a shortage
 * bold, tinted and underlined as on screen.
 */
function totalRows({ state, x0, scale, color, text }: Frame, rows: ReturnType<GanttTotalsPart['read']>, y: number, cells: readonly TickCell[], names: { readonly x: number; readonly width: number }, short: string, title: string): SceneItem[] {
  const [rh, rtl] = [state[23], state[29]];
  const [fg, edge, bg] = [color('--fs-grid-fg'), color('--fs-grid-line'), color('--fs-grid-head-bg')];
  const T = scaleWidth(scale);
  const back: SceneItem[] = [names, { x: x0, width: T }].map((b): SceneItem => ({ kind: 'rect', x: b.x, y, width: b.width, height: rows.length * rh, fill: bg }));
  const lines = rows.map((row, i): SceneItem => {
    const top = y + i * rh;
    for (const b of [names, { x: x0, width: T }]) back.push({ kind: 'line', x1: b.x, y1: top + 0.5, x2: b.x + b.width, y2: top + 0.5, stroke: edge, strokeWidth: 1 });
    const label = text(row.label, rtl ? names.x + names.width - CELL_PAD : names.x + CELL_PAD, top, rh, fg, SCALE_SIZE, names.width - 2 * CELL_PAD);
    return group('row', [
      group('header', label ? [{ ...label, weight: 600 }] : []),
      ...cells.map((c, k): SceneItem => {
        const v = row.cells[k]!;
        const x = x0 + Math.max(c.x, 0);
        const w = x0 + Math.min(c.x + c.width, T) - x;
        const side = rtl ? x + w - 0.5 : x + 0.5;
        back.push({ kind: 'line', x1: side, y1: top, x2: side, y2: top + rh, stroke: edge, strokeWidth: 1 });
        if (v.short) back.push({ kind: 'rect', x, y: top + 1, width: w, height: rh - 1, fill: short, opacity: 0.16 }, { kind: 'rect', x, y: top + rh - 3, width: w, height: 3, fill: short });
        const t = w > 5 ? text(v.text, x + w / 2, top, rh, fg, SCALE_SIZE, w - 5) : undefined;
        return group('cell', t ? [{ ...t, anchor: 'middle', ...(v.short && { weight: 700 as const }) }] : []);
      }),
    ]);
  });
  return [group('artifact', back), group('table', lines, title)];
}

/** What the marks this scene draws mean, for the legend of a page frame. A mark the Gantt does not draw is left out. */
function legend({ state, scale, from, to, color }: Frame): LegendEntry[] {
  const [, rows, , fields, , spans, , list, , , , , , , , , , msgs, today, , , alternative] = state;
  const [options, plans] = [state[31], state[33]];
  const kinds = new Set(rows.rows.slice(from, to).map((r) => (r.kind === 'record' ? spans.get(r.id)?.kind : undefined)));
  const inside = (t: Minute | null): boolean => t !== null && t >= scale.origin && t <= scale.end;
  const reported = state[35].runs(from, to).some((run) => inside(run.at));
  const entry = (on: unknown, part: LegendPart, mark: LegendEntry['mark'], name: ColorName, border?: ColorName): LegendEntry[] =>
    on ? [{ label: msgs.legend(part), mark, color: color(name), ...(border && { border: color(border) }) }] : [];
  return [
    ...entry(kinds.has('task'), 'task', 'bar', '--fs-gantt-bar', '--fs-gantt-bar-line'),
    ...entry(options.critical, 'critical', 'bar', '--fs-gantt-critical-bg', '--fs-gantt-critical'),
    ...entry(kinds.has('summary'), 'summary', 'bar', '--fs-gantt-summary'),
    ...entry(kinds.has('milestone'), 'milestone', 'diamond', '--fs-gantt-milestone'),
    ...entry(fields.progress, 'progress', 'bar', '--fs-gantt-progress'),
    ...entry(fields.actualStart, 'actual', 'line', '--fs-gantt-actual'),
    ...entry(!alternative && plans.list.length, 'baseline', 'bar', '--fs-gantt-baseline'),
    ...entry(alternative, 'alternative', 'bar', '--fs-gantt-alternative'),
    ...entry(options.slack, 'slack', 'line', '--fs-gantt-slack'),
    ...entry(fields.deadline, 'deadline', 'line', '--fs-gantt-deadline'),
    ...entry(list.length, 'link', 'line', '--fs-gantt-link'),
    ...entry(inside(today), 'today', 'line', '--fs-gantt-today'),
    ...entry(reported, 'statusDate', 'line', '--fs-gantt-status'),
    ...entry(options.progressLine && reported, 'progressLine', 'line', '--fs-gantt-progress-line'),
  ];
}

/** Timeline layers bottom to top, in the screen's `LAYERS` order; its `edit` layer draws only interaction state. */
const LAYERS: readonly ((frame: Frame) => SceneItem[])[] = [shading, lines, baselines, slacks, bars, actuals, deadlines, unloaded, links, progress, markers];

/**
 * The Gantt's scene, for `paginate` and the writers. The task grid, as `gridScene` draws it, sits at the start edge
 * and repeats on every page (`repeat.start`) with the time axis (`repeat.top`) and the totals (`repeat.bottom`); pages cut between rows and at the
 * bottom-row time cells, and a bar across a cut shows on both pages. A right-to-left Gantt gives a mirrored scene, the
 * grid at the right and time running leftward. Throws for a Gantt `createGantt` did not make and an unknown zoom.
 */
export function ganttScene<R>(gantt: Gantt<R>, options: GanttSceneOptions<R>): Scene {
  const read = STATE.get(gantt);
  if (!read) throw new TypeError('ganttScene takes a Gantt that createGantt made');
  const state = read();
  const [grid, rows, store, , reader, spans, , , , , screen, headH, levels, zoomShown, , headText, , msgs, , , , , , rh, , , , ms, loads, rtl, root, settings, , , view, , totals, inputRow] = state;
  const { fonts, theme = 'screen' } = options;
  const font = fonts[0];
  if (!font) throw new RangeError('ganttScene needs at least one font');
  const zoom = options.zoom === undefined ? zoomShown : levels.find((z) => z.name === options.zoom);
  if (!zoom) throw new RangeError(`unknown zoom level ${options.zoom}`);
  const css = theme === 'screen' ? root.ownerDocument.defaultView?.getComputedStyle(root) : undefined;
  const plain = sceneColor(root);
  const prop = (name: string): string | undefined => css && plain(css.getPropertyValue(name).trim());
  // `time.critical: 'outline'` makes the critical fill transparent, so a critical bar keeps its own fill and is
  // marked by its border alone, as on screen.
  const outlined = (prop('--fs-gantt-critical-bg') || prop('--fs-time-critical-fill')) === 'transparent';
  // The border of a critical bar, which `time.critical: 'outline'` thickens. In a picture it is then the only mark.
  const criticalWidth = Math.max(1, Number.parseFloat(prop('--fs-time-critical-width') ?? '') || 1);
  // A bar's edge is the bar's own color unless `--fs-gantt-bar-line` is set, as the screen's `var()` chain reads it.
  const color = (name: ColorName): string =>
    name === '--fs-gantt-critical-bg' && outlined
      ? color('--fs-gantt-bar')
      : (typeof theme === 'function' ? theme(name) : prop(name) || (name === '--fs-gantt-bar-line' ? color('--fs-gantt-bar') : prop(TOKENS[name]))) || COLORS[name];
  const pane = root.querySelector<HTMLElement>('.fs-gantt-right')!;
  // `barColor` in the scene, as the stylesheet derives it on screen: painted over the page, in the `#rrggbb` that the
  // mix and the PDF writer both read.
  const onPage = paintedColor(root);
  const bytes = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const painted = new Map<string, (name: ColorName) => string>();
  const paint = (record: unknown): ((name: ColorName) => string) => {
    const own = record === undefined ? undefined : settings.barColor?.(record);
    if (own === undefined) return color;
    let made = painted.get(own);
    if (!made) {
      const hex = (v: number[]): string => `#${v.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
      const page = color('--fs-grid-bg');
      const css = ITEM_COLOR.test(own) ? prop(`--fs-item-${own}`) || own : own;
      const line = onPage?.(css, page) ?? css;
      const b = onPage && bytes(onPage(page, '#ffffff'));
      const tint = b ? hex(bytes(line).map((v, i) => Math.round(v * BAR_MIX + b[i]! * (1 - BAR_MIX)))) : line;
      made = (name) => (name === '--fs-gantt-bar' || (outlined && name === '--fs-gantt-critical-bg') ? tint : BAR_OWNED.has(name) ? line : color(name));
      painted.set(own, made);
    }
    return made;
  };

  let from = options.rows?.from ?? 0;
  // The input row is the last one and nothing to read on paper.
  const last = rows.rows.at(-1);
  const count = rows.rows.length - (last?.kind === 'record' && last.id === inputRow ? 1 : 0);
  let to = options.rows?.to ?? count;
  let time = options.time;
  if (options.visible) {
    // Content px, which past the length a browser lays out is not what the pane's `scrollTop` and `scrollLeft` read.
    from = Math.max(from, Math.floor(view.y / rh));
    to = Math.min(to, Math.ceil((view.y + pane.clientHeight - headH) / rh));
    const [a, b] = [timeAt(screen, view.x), timeAt(screen, view.x + pane.clientWidth)].sort((p, q) => p - q) as [Minute, Minute];
    time = { from: Math.max(time?.from ?? a, a) as Minute, to: Math.min(time?.to ?? b, b) as Minute };
  }
  const waits = new Map(
    [...unloadedPredecessors(store, reader)].map(([id, list]) => [
      id,
      list.flatMap(({ predecessor }) => {
        const u = settings.unloaded?.(predecessor.source);
        return u?.start !== undefined && u.end !== undefined ? [{ start: u.start, end: u.end }] : [];
      }),
    ]),
  );
  from = Math.max(0, from);
  to = Math.min(count, Math.max(from, to));
  const { weekStart, calendarSystem } = screen;
  const scaleOf = (start: Minute, end: Minute, direction?: 'rtl') =>
    timeScale({
      start,
      end,
      zoom,
      weekStart,
      ...(calendarSystem !== undefined && { calendarSystem }),
      ...(settings.hideNonWorking && { hideNonWorking: settings.calendar }),
      ...(direction && { direction }),
    });
  if (!time) {
    const unit = zoom.rows.at(-1) ?? { unit: 'day' as const };
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of [...spans.values(), ...[...waits.values()].flat()]) {
      lo = Math.min(lo, s.start);
      hi = Math.max(hi, s.end);
    }
    if (lo <= hi) {
      const start = unitStart(unit, lo as Minute, weekStart, calendarSystem);
      const last = unitStart(unit, hi as Minute, weekStart, calendarSystem);
      const end = last === hi && last > start ? last : addUnits(unit, last, 1, calendarSystem);
      // Marks reach past their times: a milestone's diamond, a one-date bar's mark, and a link route with half its stroke.
      const ltr = scaleOf(start, end);
      let [before, after] = [0, 0];
      for (const s of spans.values()) {
        const [a, b] = [xOf(ltr, s.start), xOf(ltr, s.end)];
        const reach = s.kind === 'milestone' ? ms * Math.SQRT1_2 : s.single ? ms : a === b ? ms / 2 : 0;
        before = Math.max(before, reach - a);
        after = Math.max(after, reach - (scaleWidth(ltr) - b));
      }
      for (const points of chartRoutes(state, ltr).values()) {
        for (let k = 0; k < points.length; k += 2) {
          before = Math.max(before, LINK_W / 2 - points[k]!);
          after = Math.max(after, points[k]! + LINK_W / 2 - scaleWidth(ltr));
        }
      }
      /** `edge` moved by whole cells in `step`'s direction until they are `need` px wide; a hidden cell is 0 px wide. */
      const widen = (edge: Minute, need: number, step: 1 | -1): Minute => {
        // At most 8 cells, past a week of hidden days; a longer hidden run still cuts the mark.
        for (let k = 0; need > 0 && k < 8; k++) {
          const next = addUnits(unit, edge, step, calendarSystem);
          need -= scaleWidth(step < 0 ? scaleOf(next, edge) : scaleOf(edge, next));
          edge = next;
        }
        return edge;
      };
      time = { from: widen(start, before, -1), to: widen(end, after, 1) };
    } else time = { from: screen.origin, to: screen.end };
    const { start, end } = fixedRange({ start: time.from, end: time.to }, settings.timeRange, unit, weekStart, calendarSystem);
    time = { from: start, to: end };
  }
  const scale = scaleOf(time.from, time.to, rtl ? 'rtl' : undefined);

  const missing = new Map<number, MissingGlyph>();
  const ascent = font.ascent / font.unitsPerEm;
  const em = (font.ascent - font.descent) / font.unitsPerEm;
  // The grid's text locale, as `gridScene` reads it.
  const lang = settings.locale ?? (root.ownerDocument.documentElement.lang || undefined);
  // CSS centres the font's ascent and descent in the line box.
  const text: Frame['text'] = (s, x, y, h, fill, size = SCALE_SIZE, maxWidth) => {
    const laid = layoutText(s, fonts, { size, ...(lang && { locale: lang }), ...(maxWidth !== undefined && { maxWidth, maxLines: 1 }) });
    const l = laid.lines[0];
    if (!l?.text) return undefined;
    for (const m of laid.missing) if (!missing.has(m.codePoint)) missing.set(m.codePoint, m);
    return { kind: 'text', x, y: y + (h - em * size) / 2 + ascent * size, text: l.text, size, weight: 400, fill, anchor: 'start', width: l.width, runs: l.runs };
  };

  // The task grid. The screen's grid header is the axis height less the pad above it; the scene grid leaves out the filter row.
  // A branch's loading row is no store record: the screen's tree cell shows the Gantt's own text in
  // it, where the grid puts a cell's text, past the padding, the tree indent, and the toggle.
  const gridRoot = root.querySelector<HTMLElement>('.fs-grid')!;
  const gridSize = (theme === 'screen' && parseFloat(root.ownerDocument.defaultView?.getComputedStyle(gridRoot).fontSize ?? '')) || 16;
  const toggle = gridRoot.getAttribute('role') === 'treegrid' ? 1 : 0;
  const tree = settings.treeColumn ?? settings.columns[0]?.id;
  // The screen swaps in the Gantt's text only for a plain value tree column (gantt.ts tree column `render`).
  const treeDef = settings.columns.find((c) => c.id === tree);
  const ownText = !!treeDef?.value && !treeDef.time && !treeDef.duration && !treeDef.mount;
  const g = gridScene(grid, {
    fonts,
    theme,
    rows: { from, to },
    ...(tree !== undefined && ownText && {
      cells: {
        [tree]: (row, _record, box) => {
          if (store.has(row.id)) return undefined;
          const u = CELL_PAD + ((row.group === null ? 0 : (settings.groupBy?.length ?? 0)) + row.level + toggle) * INDENT;
          const room = box.width - u - CELL_PAD;
          const t = room > 0 ? text(msgs.branchLoading, rtl ? box.x + box.width - u : box.x + u, box.y, rh - 1, color('--fs-gantt-new'), gridSize, room) : undefined;
          return t ? [t] : [];
        },
      },
    }),
    ...(options.visible && { visible: true }),
    ...(options.title !== undefined && { title: options.title }),
  });
  for (const m of g.missing) if (!missing.has(m.codePoint)) missing.set(m.codePoint, m);
  const gridHead = headH - (parseFloat(root.style.getPropertyValue('--fs-gantt-pad')) || 0);
  const head = Math.max(gridHead, zoom.rows.length * SCALE_ROW);
  const T = scaleWidth(scale);
  const G = g.width;
  const W = G + SPLIT + T;
  const H = head + Math.max((to - from) * rh, g.height - g.repeat.top);
  const x0 = rtl ? 0 : G + SPLIT;
  // The load panel sits under the rows, with the resources scrolled into view when `visible` asks for the screen's.
  const loadPane = options.visible ? root.querySelector<HTMLElement>('.fs-gantt-load') : null;
  const list = options.load === false ? [] : loadPane ? loads.slice(Math.floor(loadPane.scrollTop / rh), Math.ceil((loadPane.scrollTop + loadPane.clientHeight) / rh)) : loads;
  const sums = totals?.read(ticks(scale, 0, scaleWidth(scale)).at(-1)?.cells ?? []) ?? [];
  const all = H + (list.length + sums.length) * rh;
  const fg = color('--fs-grid-fg');
  const line = color('--fs-grid-line');
  const headBg = color('--fs-grid-head-bg');

  // The time axis: a row per zoom row, each cell with its start-side and bottom border and its label clipped to it.
  const tickRows = ticks(scale, 0, T);
  const rowH = head / tickRows.length;
  const borders: SceneItem[] = [];
  const labels = tickRows.map((row, ri) => {
    const y = ri * rowH;
    const texts: SceneItem[] = [];
    for (const c of row.cells) {
      // Cut to the timeline as the screen cuts a cell to its scale, so its label starts inside it.
      const x = x0 + Math.max(c.x, 0);
      const w = x0 + Math.min(c.x + c.width, T) - x;
      const edge = rtl ? x + w - 0.5 : x + 0.5;
      borders.push({ kind: 'line', x1: edge, y1: y, x2: edge, y2: y + rowH, stroke: line, strokeWidth: 1 }, { kind: 'line', x1: x, y1: y + rowH - 0.5, x2: x + w, y2: y + rowH - 0.5, stroke: line, strokeWidth: 1 });
      const s = headText(row, c);
      // A cell too narrow to show any of its label past the padding leaves it out, so the PDF's text and tags do too, and
      // so does a cell cut by the timeline that cannot show all of it, as on screen.
      const upper = ri < tickRows.length - 1;
      const laid = s && w - 1 > 1 + PAD ? text(s, rtl ? x + w - 1 - PAD : x + 1 + PAD, y, rowH, upper ? fg : color('--fs-gantt-new')) : undefined;
      // The two-tier head: the upper rows' periods in 600, the bottom row's units muted.
      const t = laid && upper ? { ...laid, weight: 600 as const } : laid;
      if (!t || (w < c.width && t.width > w - 1 - 2 * PAD)) continue;
      // Past the padding the cell clips, without an ellipsis. A period cut by a page keeps its name on the next one.
      texts.push(upper || t.width > w - 1 - 2 * PAD ? { ...(upper && { held: true }), kind: 'clip', x: x + (rtl ? 0 : 1), y, width: w - 1, height: rowH - 1, items: [t] } : t);
    }
    return group('header', texts);
  });

  // The head keeps to the timeline, as the screen's pane overflow does.
  const axis = (items: SceneItem[]): SceneItem => ({ kind: 'clip', x: x0, y: 0, width: T, height: head, items });
  const opacity = parseFloat(prop('--fs-time-baseline-opacity') ?? '');
  const baselineOpacity = Number.isNaN(opacity) ? 1 : Math.min(Math.max(opacity, 0), 1);
  const lineWidth = Number.parseFloat(prop('--fs-time-today-width') ?? '');
  const dayColor = prop('--fs-time-today-band');
  const todayStyle = { width: Number.isNaN(lineWidth) ? 2 : lineWidth, band: dayColor === 'transparent' ? undefined : dayColor || undefined };
  const statusLine = Number.parseFloat(prop('--fs-gantt-status-width') ?? '');
  const statusWidth = Number.isNaN(statusLine) ? 2 : statusLine;
  const frame: Frame = { state, scale, x0, top: head, from, to, color, paint, outlined, criticalWidth, baselineOpacity, stripes: cssStripes(prop('--fs-time-nonworking-pattern')), todayStyle, statusWidth, text, drawBar: options.bar as Frame['drawBar'], waits };
  // The bucket's own fallback, which is not a critical bar's.
  const over = typeof theme === 'function' ? color('--fs-gantt-critical') : prop('--fs-gantt-critical') || prop('--fs-time-overallocated') || COLORS['--fs-gantt-critical'];
  const cuts = new Set<number>();
  for (const c of tickRows.at(-1)?.cells ?? []) cuts.add(x0 + c.x).add(x0 + c.x + c.width);
  return {
    width: W,
    height: all,
    direction: rtl ? 'rtl' : 'ltr',
    lang: g.lang,
    title: g.title,
    fonts,
    items: [
      group('artifact', [
        { kind: 'rect', x: 0, y: 0, width: W, height: all, fill: color('--fs-grid-bg') },
        { kind: 'rect', x: x0, y: 0, width: T, height: head, fill: headBg },
        { kind: 'rect', x: rtl ? T + SPLIT : 0, y: 0, width: G, height: head - g.repeat.top, fill: headBg },
        { kind: 'rect', x: rtl ? T : G, y: 0, width: SPLIT, height: all, fill: line },
        axis(borders),
      ]),
      ...move(g.items, rtl ? T + SPLIT : 0, head - g.repeat.top),
      // The timeline pane clips its layers, as the screen's: link stubs and marks past the time range stay off the grid.
      group('figure', [axis(labels), { kind: 'clip', x: x0, y: head, width: T, height: (to - from) * rh, items: LAYERS.flatMap((layer) => layer(frame)) }], pane.getAttribute('aria-label') ?? undefined),
      ...(list.length ? loadPanel(frame, list, H, tickRows.at(-1)?.cells ?? [], { x: rtl ? T + SPLIT : 0, width: G }, over, cssStripes(prop('--fs-status-pattern'))) : []),
      ...(sums.length ? totalRows(frame, sums, H + list.length * rh, tickRows.at(-1)?.cells ?? [], { x: rtl ? T + SPLIT : 0, width: G }, over, root.querySelector('.fs-gantt-totals')!.getAttribute('aria-label')!) : []),
    ],
    bands: { rows: [...Array.from({ length: to - from + 1 }, (_, k) => head + k * rh), H, ...list.map((_, k) => H + (k + 1) * rh)], columns: [...cuts] },
    repeat: { top: head, start: G + SPLIT, ...(sums.length && { bottom: sums.length * rh }) },
    legend: legend(frame),
    missing: [...missing.values()],
  };
}
