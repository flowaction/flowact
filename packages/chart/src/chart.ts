import { dateText, isoDateTime, type DateFields, type DateTextOptions, type TimeField, type TimeValue, type WallTime } from '@flowact/time';
import type { WallRange } from '@flowact/recurrence';
import { announce as sayIn, watchMenu } from '@flowact/dom/internal';
import { axisOf, chartCalendar, countScale, type Axis, type Tick } from './axis.ts';
import { barsOf, type Bars, type BucketData } from './bucket.ts';
import { calendarOf, HEAT, heatScale, readDays, type DayValue } from './calendar.ts';
import { countsOf, durationsOf, type DurationData, type Durations } from './histogram.ts';
import { DEFAULT_MESSAGES, type ChartMessages } from './messages.ts';
import { bandColumns, linePoints, type BandColumn } from './sample.ts';
import { cellsOf, checkUnit, stackOf, type ChangeData, type Stack } from './stack.ts';
import { readValues, type ValueData, type ValueRow } from './values.ts';
import { brushRange, bucketCell, edgeView, panView, tickCell, zoomView } from './zoom.ts';
import type { MarkMenuInfo, PressInfo } from './parts/press.ts';
import { STATE, type Layer, type Placed, type Plot, type Points } from './state.ts';
import { seriesColor } from './parts/color.ts';
import { keepCursor, liveRegion, moveCursor, placeBox, visibleKey, type Box } from './parts/cursor.ts';
import { fillLegend, legendList } from './parts/legend.ts';
import { watchPinch } from './parts/pinch.ts';
import { PAN_KEYS, placeSlider, trackScale, zoomSlider } from './parts/slider.ts';
import { PARTS_STYLE } from './parts/style.ts';
import { BASE_CSS, TABS_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { adoptStyle, onThemeChange } from './adopt-style.ts';
import { icon, ICON_STYLE, type IconMap } from './icons.ts';
import { dataTable } from './parts/table.ts';

/** What a chart draws, one form per `kind`. */
export type ChartData<R> = RecordData<R> | ChangeData | DurationData<R> | ValueData<R> | BucketData;

/** Records placed by one time each. */
export interface RecordData<R> {
  readonly kind: 'records';
  /** In any order. */
  readonly records: readonly R[];
  /**
   * Each record's time. Only `read` is called, with the chart's `zone`: an instant lands on its wall clock in `zone`, a
   * date-only value on its date in every zone. A record whose time is empty or unreadable is left out.
   */
  readonly time: Pick<TimeField<R>, 'read'>;
  /**
   * What is drawn. `'axis'` places the records on the time axis. `'calendar'` draws a calendar heatmap: a cell for each
   * whole day from the first value's through the last's, in week columns of 7 rows from `weekStart`, colored by the sum
   * of the day's values. Default `'axis'`.
   */
  readonly shape?: 'axis' | 'calendar';
  /**
   * What each record adds to its day in a calendar, a finite number of at least 0, read once for each record with a
   * time. Default 1, a count.
   */
  amount?(record: R): number;
}

/**
 * A labelled half-open range [from, to) on the wall clock in the chart's `zone`. A record's time is inside when its
 * wall clock in `zone` is, so both instants of a repeated DST hour fall on the same side of an edge in that hour, and
 * an edge in a skipped hour holds no instant. A date-only period that ends on its last day ends at the next day's 00:00
 * (`readBound(end, true)` of `@flowact/time`).
 */
export interface ChartRange {
  readonly from: WallTime;
  readonly to: WallTime;
  readonly label: string;
}

export interface ChartOptions<R> {
  readonly data: ChartData<R>;
  /** The IANA zone whose wall clock the axis is. Default: the runtime's zone. */
  readonly zone?: string;
  /** BCP 47 locale of tick and summary text. Default: the runtime's. */
  readonly locale?: string;
  /** Hour cycle of tick and summary text. Default: the locale's. */
  readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
  /**
   * `Intl` calendar id such as `persian`: month and year ticks start where its months and years do, and all text is in
   * it. Values stay Gregorian. Default: the `locale`'s calendar, so `fa-IR` alone gives `persian` ticks.
   */
  readonly calendarSystem?: string;
  /** First day of a week tick. 0 is Sunday. Default 1. */
  readonly weekStart?: number;
  /** The chart's name, which starts the image's summary name. Default: `messages.chart`. */
  readonly label?: string;
  /** Replaces some or all of `DEFAULT_MESSAGES`. */
  readonly messages?: Partial<ChartMessages>;
  /** Replaces the data table toggle's `chevron-right` (turned down when open) with SVG path data or markup. */
  readonly icons?: IconMap;
  /** The current wall time, for the today line. Read again each minute. Default: the clock, in `zone`. */
  readonly now?: () => WallTime;
  /** `false` hides the today line. Default: true. */
  readonly today?: boolean;
  /** Reference areas, such as the periods records are grouped in. Drawn where they meet the axis; they never widen it. */
  readonly areas?: readonly ChartRange[];
  /**
   * One toggle button each above the plot. Pressing one sets the axis to its range until it is pressed again, across
   * `setData`.
   */
  readonly rangeButtons?: readonly ChartRange[];
  /**
   * Lets the reader zoom and pan a time axis inside its range (the values' range, or the pressed button's): a zoom
   * slider under the axis whose window is the part shown, `+` (`=`) and `-` on the focused image, which announce the part
   * shown, and ctrl+wheel or a pinch over the plot. A histogram's and a calendar's axes are not time axes and do not zoom.
   * Default false.
   */
  readonly zoom?: boolean;
  /**
   * Lets the reader drag over a time axis to select whole buckets of change data, or whole minor tick cells of records.
   * Escape on the focused image or a click on the plot clears the selection. Default false.
   */
  readonly brush?: boolean;
  /** Called with each new brush selection, half-open on the wall clock in `zone`, and with null when it is cleared. */
  readonly onBrush?: (range: WallRange | null) => void;
  /**
   * The reader pressed a point: a click in the box its mark is drawn in, the box the keyboard cursor outlines, or Enter
   * on the point the cursor is on. The Chart draws one mark a point of its own data table, so `series` is left out, and
   * `row` comes only where one point is one record: the `records` and `values` forms. A bucket, a bin and a calendar
   * day each add several records up, and report none.
   */
  readonly onPress?: (press: PressInfo<R>) => void;
  /**
   * The reader asks for a menu on a point: a right click, a long press lifted in place, or Shift+F10 or the menu key at the
   * keyboard cursor, once per gesture. It is found as `onPress` finds it. The app draws the menu at `x` and `y`.
   */
  readonly onMenu?: (menu: MarkMenuInfo<R>) => void;
}

export interface Chart<R> {
  /** Shows `data` instead, on the same element. */
  setData(data: ChartData<R>): void;
  /** Draws `areas` instead. */
  setAreas(areas: readonly ChartRange[]): void;
  /** Shows `buttons` instead. A pressed button stays pressed while one with its range and label remains. */
  setRangeButtons(buttons: readonly ChartRange[]): void;
  destroy(): void;
}

const SVG = 'http://www.w3.org/2000/svg';
/** Height of the tick rows under the plot. */
const AXIS_PX = 40;
/** Space kept between a tick label and its cell's edges. */
const PAD_PX = 4;
const DAY = 86_400_000;
const HOUR = 3_600_000;
const MINUTE = 60_000;
/** How far a pointer moves before a press on the plot is a brush and not a click. */
const DRAG_PX = 3;
/** The part of a bucket on each side of its bar. */
const BAR_INSET = 0.15;
/** Room above the highest count for area labels. */
const TOP_PX = 24;
/** A calendar's ramp color of `slot`, from 1. */
const heatColor = (slot: number): string => `var(--fs-chart-heat-${slot},var(--fs-seq-${2 * slot + 1},${HEAT[slot - 1]}))`;
/** Width a calendar keeps left of its cells for weekday labels. */
const GUTTER_PX = 36;
/** The part of a calendar's cell pitch a cell fills; the rest is the gap to the next cell. */
const CELL = 0.9;
/** Height a weekday label needs; at a smaller pitch only every second or third row is labelled. */
const ROW_LABEL_PX = 12;

/** The largest unit a histogram bin is a whole number of. A work calendar's day is not 1440 minutes, so it takes hours. */
const durationUnit = (bin: number, calendar: boolean): readonly [unit: string, minutes: number] =>
  ([['day', 1440], ['hour', 60]] as const).find(([u, m]) => (!calendar || u !== 'day') && bin % m === 0) ?? ['minute', 1];

/** Width a histogram's labelled cell needs: a short label such as `100 days` and its padding. */
const LABEL_PX = 60;
/** Bins per labelled cell of a histogram: the first of 1, 2, 5, 10, 20 ... whose cell is at least `LABEL_PX` wide. */
function labelStep(binPx: number): number {
  for (let p = 1; ; p *= 10) {
    for (const m of [1, 2, 5]) if (m * p * binPx >= LABEL_PX) return m * p;
  }
}

const at2 = (n: number): number => Math.round(n * 100) / 100;
/** Whole days from the day of `lo` through the day of `hi`, as a records axis draws them. */
const daySpan = (lo: number, hi: number): WallRange => ({ from: (Math.floor(lo / DAY) * DAY) as WallTime, to: (Math.floor(hi / DAY) * DAY + DAY) as WallTime });

const sameRange = (a: { readonly from: number; readonly to: number }, b: { readonly from: number; readonly to: number } | null): boolean => b !== null && a.from === b.from && a.to === b.to;
const sameRanges = (a: readonly ChartRange[], b: readonly ChartRange[]): boolean => a.length === b.length && a.every((r, i) => sameRange(r, b[i]!) && r.label === b[i]!.label);
/** 0001-01-01 and 10000-01-01 as wall times: the years a bucket and a tick cell can hold. */
const YEAR_1 = -62135596800000;
const YEAR_10000 = 253402300800000;
function checked<T extends WallRange>(ranges: readonly T[], name: string): readonly T[] {
  for (const r of ranges) {
    if (!(r.from < r.to)) throw new RangeError(`${name} range must have from < to: ${r.from}..${r.to}`);
    if (!(r.from >= YEAR_1 && r.to <= YEAR_10000)) throw new RangeError(`${name} range must lie in years 1 to 9999: ${r.from}..${r.to}`);
  }
  return ranges;
}

// The svg stays out of flow: in flow, its drawn width becomes the root's min-content width, and a grid or flex parent can no longer shrink the chart.
// The range buttons are a @flowact/ui-css segmented control whose pressed button takes the checked look.
const STYLE = `
.fs-chart{position:relative;display:flex;flex-direction:column;height:var(--fs-chart-height,240px);overflow:hidden}
.fs-chart-plot{position:relative;flex:1;min-height:0}
.fs-chart-svg{position:absolute;left:0;top:0}
.fs-chart-plot>svg{overflow:visible}
.fs-chart-ranges.fs-seg{flex:none;align-self:flex-start;max-width:100%;height:var(--fs-control-sm);margin-bottom:calc(4px * var(--fs-density,1));overflow-x:auto}
.fs-chart-ranges[hidden]{display:none}
.fs-chart-ranges .fs-seg-item{padding:0 var(--fs-control-pad-xs);font-size:calc(var(--fs-control-font-size) - 1px)}
.fs-chart-ranges .fs-seg-item[aria-pressed=true]{background:var(--fs-seg-active-bg);color:var(--fs-seg-active-fg);box-shadow:var(--fs-seg-active-shadow)}
@media (forced-colors:active){.fs-chart-ranges .fs-seg-item[aria-pressed=true]{forced-color-adjust:none;background:Highlight;color:HighlightText}}
.fs-chart-empty{fill:var(--fs-chart-surface,var(--fs-bg,#fff));stroke:var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))}
.fs-chart-band{stroke:var(--fs-chart-surface,var(--fs-bg,#fff));stroke-width:1}
.fs-chart-line{fill:none;stroke-width:2;stroke-linejoin:round}
.fs-chart-dot{stroke:var(--fs-chart-surface,var(--fs-bg,#fff));stroke-width:1}
.fs-chart-grid{stroke:var(--fs-chart-rule,var(--fs-border,#e2e8f0))}
.fs-chart-area{fill:var(--fs-chart-area,var(--fs-muted,#eef2ff))}
.fs-chart-today{stroke:var(--fs-chart-today,var(--fs-time-today,#ea580c));stroke-width:var(--fs-time-today-width,2px)}
.fs-chart text{font:11px var(--fs-font,system-ui,sans-serif);letter-spacing:var(--fs-letter-spacing);fill:var(--fs-chart-text,var(--fs-muted-fg,#44546f))}
.fs-chart .fs-chart-period{font-weight:600}
.fs-chart-rule{stroke:var(--fs-chart-rule,var(--fs-border,#e2e8f0))}
.fs-chart-rule.fs-chart-major,.fs-chart-base{stroke:var(--fs-chart-axis,var(--fs-border-strong,#94a3b8))}
.fs-chart-brushable .fs-chart-svg{cursor:crosshair;touch-action:pan-y;user-select:none}
.fs-chart-brush{fill:var(--fs-chart-brush,var(--fs-primary,#257de0));fill-opacity:.2;stroke:var(--fs-chart-brush,var(--fs-primary,#257de0));pointer-events:none}
`;

export function createChart<R>(container: HTMLElement, options: ChartOptions<R>): Chart<R> {
  const doc = container.ownerDocument;
  adoptStyle(doc.documentElement, TOKENS_CSS);
  adoptStyle(container, BASE_CSS);
  adoptStyle(container, TABS_CSS);
  adoptStyle(container, PARTS_STYLE + STYLE + ICON_STYLE);
  // Read once at creation, as the other components do: time and layout run right to left in an `rtl` host.
  const rtl = doc.defaultView?.getComputedStyle(container).direction === 'rtl';
  const weekStart = options.weekStart ?? 1;
  if (!Number.isInteger(weekStart) || weekStart < 0 || weekStart > 6) throw new RangeError(`weekStart must be 0..6: ${weekStart}`);
  const { locale, hourCycle } = options;
  // A zone or calendar id the runtime does not take throws here, before anything is mounted, not on the first data.
  const zone = new Intl.DateTimeFormat('en-US', options.zone === undefined ? {} : { timeZone: options.zone }).resolvedOptions().timeZone;
  const text = { ...(locale !== undefined && { locale }), ...(hourCycle !== undefined && { hourCycle }), calendarSystem: chartCalendar(locale, options.calendarSystem) };
  const msgs = { ...DEFAULT_MESSAGES, ...options.messages };
  const name = options.label ?? msgs.chart;
  const day = dateText(text, { dateStyle: 'medium' });
  const dayTime = dateText(text, { dateStyle: 'medium', timeStyle: 'short' });
  const written = (v: TimeValue): string => (v.dateOnly ? day : dayTime).format(v.wall);
  /** A range's ends as text: its first and last day when both edges are midnight, else its start and the end it leaves out. */
  const ends = (r: WallRange): [string, string] => (r.from % DAY === 0 && r.to % DAY === 0 ? [day.format(r.from), day.format(r.to - DAY)] : [dayTime.format(r.from), dayTime.format(r.to)]);
  const { today: marked = true, now } = options;
  if (typeof marked !== 'boolean') throw new TypeError('today is true or false: pass the time as now: () => time');
  const readToday = (): WallTime => (now ? now() : isoDateTime.parse(new Date().toISOString(), zone)!.wall);
  let today = marked ? readToday() : null;
  let areas = checked(options.areas ?? [], 'area');
  let buttons = checked(options.rangeButtons ?? [], 'rangeButtons');
  /** The pressed button's range, which the axis shows instead of the values' days. */
  let pressed: ChartRange | null = null;
  /** The part of the axis range zoomed to, inside it; null shows all of it. */
  let zoom: WallRange | null = null;
  /** The brush selection, kept across zoom and new data. */
  let brushed: WallRange | null = null;
  /** What the axis shows instead of the range the data gives. */
  const shown = (): WallRange | null => zoom ?? pressed;
  const bucketOptions = { weekStart, calendarSystem: text.calendarSystem };
  /**
   * What draws `d`. Throws for data a draw could not take, before it is mounted or replaces the data shown, not in a later
   * redraw.
   */
  const prepare = (d: ChartData<R>): Prepared => {
    if (d.kind === 'records') {
      if (d.shape === undefined || d.shape === 'axis') {
        // Read here once, like amounts below.
        const values: TimeValue[] = [];
        const records: R[] = [];
        let [lo, hi] = [Infinity, -Infinity];
        for (const r of d.records) {
          const v = d.time.read(r, zone);
          if (!v) continue;
          values.push(v);
          records.push(r);
          [lo, hi] = [Math.min(lo, v.wall), Math.max(hi, v.wall)];
        }
        return { layer: () => recordLayer(values, records), span: values.length === 0 ? undefined : daySpan(lo, hi), min: values.some((v) => !v.dateOnly) ? HOUR : DAY, cell: (t, axis) => tickCell(axis.minor)(t) };
      }
      if (d.shape !== 'calendar') throw new RangeError(`unknown records shape: ${String(d.shape)}`);
      // Read here once, like amounts below. The cells are made here too: a non-Gregorian month or year cell of a value
      // near year 1 or 9999 can reach past what buckets hold, and that must throw now, not in a redraw.
      const days = readDays(d, zone);
      calendarOf(days, bucketOptions);
      return { layer: () => calendarLayer(days), min: DAY };
    }
    if (d.kind === 'values') {
      // Read here once, like amounts below.
      const rows = readValues(d, zone);
      const labels = d.series.map((s) => s.label);
      const span = rows.length === 0 ? undefined : daySpan(rows[0]!.time.wall, rows.at(-1)!.time.wall);
      return { layer: () => valueLayer(rows, labels), span, min: rows.some((r) => !r.time.dateOnly) ? HOUR : DAY, cell: (t, axis) => tickCell(axis.minor)(t) };
    }
    if (d.kind === 'durations') {
      // Read here once, like amounts below.
      const durations = durationsOf(d, zone);
      const calendar = typeof d.measure === 'object';
      return { layer: () => durationLayer(durations, calendar), min: DAY };
    }
    if (d.kind === 'bucket') {
      // Read here once, like amounts below: what was sent is drawn, whatever the objects hold later.
      const bars = barsOf(d);
      const { buckets } = bars;
      checked(buckets, 'bucket');
      const span = buckets.length === 0 ? undefined : { from: buckets[0]!.from, to: buckets.at(-1)!.to };
      // A brush snaps to the bucket under it, else, between or past the buckets, to the tick cell.
      const cell = (t: WallTime, axis: Axis): WallRange => buckets.find((b) => b.from <= t && t < b.to) ?? tickCell(axis.minor)(t);
      return { layer: () => bucketLayer(bars), span, min: buckets.some((b) => b.to - b.from < DAY) ? HOUR : DAY, cell };
    }
    checkUnit(d, bucketOptions);
    if (d.range) checked([d.range], 'data');
    // Amounts are read here once, so a redraw draws and checks the values setData took, whatever `amount` returns later.
    const read = d.amount;
    const amounts = new Map<unknown, number>();
    if (read) for (const c of d.changes) if (c.field === d.field && !amounts.has(c.id)) amounts.set(c.id, read(c.id));
    const fixed: ChangeData = read ? { ...d, amount: (id) => amounts.get(id)! } : d;
    const all = stackOf(fixed, zone, bucketOptions);
    const cell = bucketCell(d.unit ?? 'day', bucketOptions);
    return { layer: () => changeLayer(fixed, all), span: all && { from: all.buckets[0]!.from, to: all.buckets.at(-1)!.to }, min: DAY, cell };
  };
  let prepared = prepare(options.data);
  /** The range zoom stays in: the pressed button's, else the data's; none where the axis is not a time axis. */
  const extent = (): WallRange | undefined => (options.zoom && prepared.span ? (pressed ?? prepared.span) : undefined);
  const count = new Intl.NumberFormat(locale);

  const root = doc.createElement('div');
  root.className = 'fs-chart';
  const group = doc.createElement('div');
  group.className = 'fs-chart-ranges fs-seg';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', msgs.ranges);
  const plot = doc.createElement('div');
  plot.className = 'fs-chart-plot';
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'fs-chart-svg');
  svg.setAttribute('role', 'img');
  plot.append(svg);
  const legend = legendList(doc);
  root.append(group, legend, plot);
  svg.setAttribute('tabindex', '0');
  if (options.brush) root.classList.add('fs-chart-brushable');
  const slider = zoomSlider(doc, msgs.zoom);
  const { thumb, grips } = slider;
  const live = liveRegion(doc);
  if (options.zoom) root.append(slider.track);
  root.append(live);
  /** The data table, outside the root so its fixed height does not clip it. */
  const table = dataTable(doc, icon(container, 'chevron-right', options.icons), msgs.table, name, () => current.points());
  container.append(root, table.details);

  const press = (): void => buttons.forEach((b, i) => group.children[i]!.setAttribute('aria-pressed', String(b === pressed)));
  const showButtons = (): void => {
    group.hidden = buttons.length === 0;
    group.replaceChildren(
      ...buttons.map((b) => {
        const e = doc.createElement('button');
        e.type = 'button';
        e.className = 'fs-seg-item';
        e.textContent = b.label;
        e.addEventListener('click', () => {
          pressed = b === pressed ? null : b;
          zoom = null;
          press();
          draw();
        });
        return e;
      }),
    );
    press();
  };

  const node = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, content?: string): SVGElementTagNameMap[K] => {
    const e = doc.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    if (content !== undefined) e.textContent = content;
    return e;
  };

  /** Data ready to draw, and what zoom and brush need of it. */
  interface Prepared {
    layer(): Layer;
    /** The time axis range the data gives, without zoom or a pressed button; none for a histogram, a calendar, or no values. */
    readonly span?: WallRange | undefined;
    /** The narrowest zoom in ms: an hour where some value has a time of day or a sent bucket is shorter than a day, else a day. */
    readonly min: number;
    /** The cell a brush snaps to at a wall time on `axis`: a bucket of change data, a minor tick cell of records. */
    cell?(t: WallTime, axis: Axis): WallRange;
  }
  /** A point at `x` on a time axis, as a thin box over the plot's height. */
  const pin = (x: number, base: number): Box => ({ x: x - 3, y: 0, width: 6, height: base });
  /** The left edge and width between two x, in either order. */
  const span = (a: number, b: number): { x: number; width: number } => ({ x: Math.min(a, b), width: at2(Math.abs(b - a)) });
  /** A bucket or a bin between x `a` and `b`, over the plot's height. */
  const column = (a: number, b: number, base: number): Box => ({ ...span(a, b), y: 0, height: base });
  /** The time axis over `values`, else `range`, unless a range button is pressed or the axis zoomed. */
  const timePlot = (
    values: readonly TimeValue[],
    range: WallRange | undefined,
    width: number,
    box: (axis: Axis, i: number, base: number) => Box,
    marks?: (axis: Axis, base: number) => SVGElement[],
  ): Plot | undefined => {
    const axis = axisOf(values, width, { weekStart, ...text, ...(rtl && { direction: 'rtl' as const }) }, shown() ?? range);
    return axis && { minor: axis.minor, major: axis.major, time: axis, marks: (base) => (marks ? marks(axis, base) : []), box: (i, base) => box(axis, i, base) };
  };
  const NONE: Points = { head: [], length: 0, row: () => [], say: () => '' };
  /** A bucket's first and last day, or one day. */
  const bucketText = (r: WallRange): string => {
    const [a, b] = ends(r);
    return a === b ? a : msgs.span(a, b);
  };
  /**
   * The count axis from `low` (0 or below) up to `peak`: its lowest value and highest, and the values of its gridlines
   * above the lowest. Below 0 it takes whole steps of the larger side's scale, so a gridline stays at 0.
   */
  const countLines = (peak: number, low: number) => {
    const { step, top } = countScale(Math.max(peak, -low));
    const [bottom, ceiling] = low < 0 ? [-Math.ceil(-low / step) * step, Math.max(0, Math.ceil(peak / step) * step)] : [0, top];
    return { bottom, ceiling, lines: Array.from({ length: (ceiling - bottom) / step }, (_, i) => bottom + (i + 1) * step) };
  };
  /**
   * The count axis of `countLines` over `width` px: the y of a count, the gridlines under the marks, and their numbers
   * centered on them in the gutter outside the svg at its inline start, clear of the marks. `end` follows the text
   * direction, so in `rtl` a number's left edge is at its x.
   */
  const countAxis = (peak: number, width: number, base: number, low = 0) => {
    const { bottom, ceiling, lines } = countLines(peak, low);
    const y = (n: number): number => at2(base - ((n - bottom) / (ceiling - bottom)) * (base - TOP_PX));
    return {
      y,
      grid: lines.map((n) => node('line', { class: 'fs-chart-grid', x1: 0, x2: width, y1: y(n), y2: y(n) })),
      numbers: lines.map((n) => node('text', { class: 'fs-chart-value', x: rtl ? width + PAD_PX : -PAD_PX, y: y(n), 'text-anchor': 'end', 'dominant-baseline': 'central' }, count.format(n))),
    };
  };

  const recordLayer = (values: readonly TimeValue[], records: readonly R[]): Layer => {
    const s = shown();
    let first: TimeValue | undefined;
    let last: TimeValue | undefined;
    let n = 0;
    for (const v of values) {
      if (s && !(s.from <= v.wall && v.wall < s.to)) continue;
      n++;
      if (!first || v.wall < first.wall) first = v;
      if (!last || v.wall > last.wall) last = v;
    }
    /** The points shown, as indices into `values` and `records`, in time order. */
    let sorted: number[] | undefined;
    const inside = (): number[] => (sorted ??= values.map((_, i) => i).filter((i) => !s || (s.from <= values[i]!.wall && values[i]!.wall < s.to)).sort((a, b) => values[a]!.wall - values[b]!.wall));
    return {
      summary: first && last ? msgs.summary(name, n, written(first), written(last)) : msgs.empty(name),
      legend: [],
      plot: (width) => timePlot(values, undefined, width, (axis, i, base) => pin(axis.x(values[inside()[i]!]!.wall), base)),
      points: () => {
        const at = inside();
        const v = at.map((i) => values[i]!);
        return { head: [msgs.time], length: v.length, row: (i) => [written(v[i]!)], say: (i) => written(v[i]!), at: (i) => v[i]!.wall, key: (i) => v[i]!.wall, record: (i) => records[at[i]!] };
      },
    };
  };

  const valueLayer = (rows: readonly ValueRow[], labels: readonly string[]): Layer => {
    const view = shown();
    const inside = view ? rows.filter((r) => view.from <= r.time.wall && r.time.wall < view.to) : rows;
    const n = inside.reduce((sum, r) => sum + r.values.filter((v) => v !== null).length, 0);
    const row = (i: number): string[] => [written(inside[i]!.time), ...inside[i]!.values.map((v) => (v === null ? msgs.noValue : count.format(v)))];
    let [low, high] = [0, 0];
    for (const r of inside) for (const v of r.values) if (v !== null) [low, high] = [Math.min(low, v), Math.max(high, v)];
    const peak = Math.max(low < 0 ? 0 : 1, high);
    const marks = (axis: Axis, base: number, width: number): SVGElement[] => {
      const { y, grid, numbers } = countAxis(peak, width, base, low);
      const lines = labels.flatMap((_, s): SVGElement[] => {
        const on = inside.filter((r) => r.values[s] !== null);
        const xs = on.map((r) => at2(axis.x(r.time.wall)));
        const vs = on.map((r) => r.values[s]!);
        const stroke = seriesColor(s);
        // A line per series even without points, so the lines stay in series order.
        const line = node('polyline', { class: 'fs-chart-line', points: linePoints(xs, vs, width, rtl).map((i) => `${xs[i]},${y(vs[i]!)}`).join(' '), stroke });
        // Limit: dots only where points are at least 8 px apart on average; past that the line alone shows them.
        const dots = on.length * 8 > width ? [] : xs.map((x, i) => node('circle', { class: 'fs-chart-dot', cx: x, cy: y(vs[i]!), r: 3, fill: seriesColor(s) }));
        return [line, ...dots];
      });
      return [...grid, ...lines, ...numbers];
    };
    return {
      summary: n === 0 ? msgs.empty(name) : msgs.summary(name, n, written(inside[0]!.time), written(inside.at(-1)!.time)),
      // A series without a point shown, such as a column of empty cells, keeps its color slot but has no entry: the legend names the lines drawn.
      legend: labels.flatMap((text, s) => (inside.some((r) => r.values[s] !== null) ? [{ text, fill: seriesColor(s) }] : [])),
      counts: [peak, low],
      plot: (width) =>
        timePlot(
          rows.map((r) => r.time),
          undefined,
          width,
          (axis, i, base) => pin(axis.x(inside[i]!.time.wall), base),
          (axis, base) => marks(axis, base, width),
        ),
      points: () => ({
        head: [msgs.time, ...labels],
        length: inside.length,
        row,
        values: (i) => inside[i]!.values,
        record: (i) => inside[i]!.record,
        say: (i) => msgs.point(written(inside[i]!.time), inside[i]!.values.flatMap((v, s) => (v === null ? [] : [{ series: labels[s]!, value: count.format(v) }]))),
        at: (i) => inside[i]!.time.wall,
        key: (i) => inside[i]!.time.wall,
      }),
    };
  };

  /** `all` is the stack of `d` over its whole range, which a draw without a shown range reuses. */
  const changeLayer = (d: ChangeData, all: Stack | undefined): Layer => {
    const s = shown();
    // Limit: a pressed or zoomed range of more than MAX_BUCKETS buckets draws nothing, as a wide calendar range does; zoom in or give the chart a coarser unit.
    const stack = s ? (cellsOf(d, bucketOptions, s) ? stackOf(d, zone, bucketOptions, s) : undefined) : all;
    const shape = d.shape ?? 'area';
    /** The sums drawn: at every bucket edge for a line, at each bucket's end for an area, the entries in each bucket for bars. */
    const drawn = stack ? (shape === 'line' ? [stack.start, ...stack.counts] : shape === 'bar' ? stack.entered : stack.counts) : [];
    if (!stack || !drawn.some((c) => c.some((n) => n > 0))) return { summary: msgs.empty(name), legend: [], plot: (width) => timePlot([], undefined, width, () => pin(0, 0)), points: () => NONE };
    const cells = stack.buckets;
    const series = stack.series.map((s) => msgs.series(s));
    const [from, to] = [day.format(cells[0]!.from), day.format(cells.at(-1)!.to - DAY)];
    const summary =
      shape === 'bar'
        ? msgs.totals(name, from, to, series.map((s, i) => ({ series: s, count: stack.entered.reduce((sum, e) => sum + e[i]!, 0) })))
        : msgs.changes(name, from, to, series.map((s, i) => ({ series: s, count: stack.counts.at(-1)![i]! })));
    /** `tops[i][s]`: the top of series `s` in bucket `i`, the sum of it and every series under it; `tops[i][s + 1]` is its bottom. */
    const tops = drawn.map((c) => {
      const t = [...c, 0];
      for (let s = c.length - 1; s >= 0; s--) t[s] = c[s]! + t[s + 1]!;
      return t;
    });
    const peak = shape === 'line' ? drawn.reduce((m, c) => c.reduce((a, n) => Math.max(a, n), m), 1) : tops.reduce((m, t) => Math.max(m, t[0]!), 1);
    const marks = (axis: Axis, base: number, width: number): SVGElement[] => {
      const { y, grid, numbers } = countAxis(peak, width, base);
      const x = cells.map((c) => [at2(axis.x(c.from)), at2(axis.x(c.to))] as const);
      /** Buckets narrower than 2 px on average: bands and bars are drawn per px column, as `bandColumns` covers them. */
      const dense = cells.length * 2 > width;
      const centers = dense ? x.map(([l, r]) => (l + r) / 2) : [];
      const shapes = stack.series.flatMap((_, s): SVGElement[] => {
        if (shape === 'line') {
          const edges = [x[0]![0], ...x.map(([, r]) => r)];
          const values = drawn.map((c) => c[s]!);
          const points = linePoints(edges, values, width, rtl).map((i) => `${edges[i]},${y(values[i]!)}`);
          return [node('polyline', { class: 'fs-chart-line', points: points.join(' '), stroke: seriesColor(s) })];
        }
        const fill = seriesColor(s);
        if (dense) {
          const kept = shape === 'bar' ? tops.flatMap((t, i) => (t[s] === t[s + 1] ? [] : [i])) : tops.map((_, i) => i);
          const columns = bandColumns(kept.map((i) => centers[i]!), kept.map((i) => tops[i]![s + 1]!), kept.map((i) => tops[i]![s]!), width, rtl);
          if (shape === 'bar') return columns.map((c) => node('rect', { class: 'fs-chart-band', x: c.x, y: y(c.hi), width: 1, height: at2(y(c.lo) - y(c.hi)), fill }));
          const edge = (c: BandColumn, v: number): string => `${c.x + 0.5},${y(v)}`;
          return [node('polygon', { class: 'fs-chart-band', points: [...columns.map((c) => edge(c, c.hi)), ...columns.reverse().map((c) => edge(c, c.lo))].join(' '), fill })];
        }
        if (shape === 'bar') {
          return x.flatMap(([a, b], i) => {
            if (drawn[i]![s] === 0) return [];
            const [l, r] = [Math.min(a, b), Math.max(a, b)];
            const inset = at2((r - l) * BAR_INSET);
            const [top, bottom] = [y(tops[i]![s]!), y(tops[i]![s + 1]!)];
            return [node('rect', { class: 'fs-chart-band', x: at2(l + inset), y: top, width: at2(r - l - 2 * inset), height: at2(bottom - top), fill })];
          });
        }
        const upper = x.flatMap(([l, r], i) => [`${l},${y(tops[i]![s]!)}`, `${r},${y(tops[i]![s]!)}`]);
        const lower = x.flatMap(([l, r], i) => [`${l},${y(tops[i]![s + 1]!)}`, `${r},${y(tops[i]![s + 1]!)}`]).reverse();
        return [node('polygon', { class: 'fs-chart-band', points: [...upper, ...lower].join(' '), fill })];
      });
      return [...grid, ...shapes, ...numbers];
    };
    /** A line's point `i` is at bucket edge `i`, before the first bucket's end; an area's or a bar's is bucket `i`. */
    const edge = (i: number): WallTime => (i === 0 ? cells[0]!.from : cells[i - 1]!.to);
    const label = (i: number): string => {
      if (shape !== 'line') return bucketText(cells[i]!);
      const t = edge(i);
      return (t % DAY === 0 ? day : dayTime).format(t);
    };
    const row = (i: number): string[] => [label(i), ...series.map((_, s) => count.format(drawn[i]![s]!))];
    return {
      summary,
      legend: series.map((text, i) => ({ text, fill: seriesColor(i) })),
      counts: [peak, 0],
      plot: (width) =>
        timePlot(
          [],
          { from: cells[0]!.from, to: cells.at(-1)!.to },
          width,
          (axis, i, base) => (shape === 'line' ? pin(axis.x(edge(i)), base) : column(axis.x(cells[i]!.from), axis.x(cells[i]!.to), base)),
          (axis, base) => marks(axis, base, width),
        ),
      points: () => ({
        head: [msgs.time, ...series],
        length: drawn.length,
        row,
        values: (i) => drawn[i]!,
        say: (i) => {
          const [at, ...values] = row(i);
          return msgs.point(at!, values.map((value, s) => ({ series: series[s]!, value })));
        },
        at: (i) => (shape === 'line' ? edge(i) : cells[i]!.from),
        key: (i) => (shape === 'line' ? edge(i) : cells[i]!.from),
        ...(shape === 'line' && { edges: true as const }),
      }),
    };
  };

  /** A bar per bucket the axis meets, of the value sent: nothing here is computed from records. */
  const bucketLayer = (all: Bars): Layer => {
    const s = shown();
    const kept = all.buckets.flatMap((b, i) => (!s || (b.from < s.to && b.to > s.from) ? [i] : []));
    const cells = kept.map((i) => all.buckets[i]!);
    const values = kept.map((i) => all.values[i]!);
    const n = values.filter((v) => v !== null).length;
    if (n === 0) return { summary: msgs.empty(name), legend: [], plot: (width) => timePlot([], undefined, width, () => pin(0, 0)), points: () => NONE };
    const peak = values.reduce<number>((m, v) => Math.max(m, v ?? 0), 1);
    const row = (i: number): string[] => [bucketText(cells[i]!), values[i] === null ? msgs.noValue : count.format(values[i]!)];
    const marks = (axis: Axis, base: number, width: number): SVGElement[] => {
      const { y, grid, numbers } = countAxis(peak, width, base);
      const fill = seriesColor(0);
      const x = cells.map((c) => [at2(axis.x(c.from)), at2(axis.x(c.to))] as const);
      const drawn = values.flatMap((v, i) => (v ? [i] : []));
      // Buckets narrower than 2 px on average are drawn per px column, as change data's bars are.
      const bars =
        cells.length * 2 > width
          ? bandColumns(drawn.map((i) => (x[i]![0] + x[i]![1]) / 2), drawn.map(() => 0), drawn.map((i) => values[i]!), width, rtl).map((c) =>
              node('rect', { class: 'fs-chart-band', x: c.x, y: y(c.hi), width: 1, height: at2(base - y(c.hi)), fill }),
            )
          : drawn.map((i) => {
              const [l, r] = [Math.min(...x[i]!), Math.max(...x[i]!)];
              const inset = at2((r - l) * BAR_INSET);
              const top = y(values[i]!);
              return node('rect', { class: 'fs-chart-band', x: at2(l + inset), y: top, width: at2(r - l - 2 * inset), height: at2(base - top), fill });
            });
      return [...grid, ...bars, ...numbers];
    };
    return {
      summary: msgs.summary(name, n, ...ends({ from: cells[0]!.from, to: cells.at(-1)!.to })),
      legend: [],
      counts: [peak, 0],
      plot: (width) =>
        timePlot(
          [],
          { from: cells[0]!.from, to: cells.at(-1)!.to },
          width,
          (axis, i, base) => column(axis.x(cells[i]!.from), axis.x(cells[i]!.to), base),
          (axis, base) => marks(axis, base, width),
        ),
      points: () => ({
        head: [msgs.time, msgs.value],
        length: cells.length,
        row,
        values: (i) => [values[i]!],
        say: (i) => {
          const [at, value] = row(i);
          return msgs.point(at!, [{ series: msgs.value, value: value! }]);
        },
        at: (i) => cells[i]!.from,
        key: (i) => cells[i]!.from,
      }),
    };
  };

  const calendarLayer = (days: readonly DayValue[]): Layer => {
    const cal = calendarOf(days, bucketOptions, shown() ?? undefined);
    if (!cal) return { summary: msgs.empty(name), legend: [], plot: () => undefined, points: () => NONE };
    const scale = heatScale(cal.peak);
    const valueText = (i: number): string | null => {
      const v = cal.days[i]!.value;
      return v === null ? null : count.format(v);
    };
    return {
      points: () => ({
        head: [msgs.time, msgs.value],
        length: cal.days.length,
        row: (i) => [day.format(cal.days[i]!.from), valueText(i) ?? msgs.noValue],
        values: (i) => [cal.days[i]!.value],
        say: (i) => msgs.cell(day.format(cal.days[i]!.from), valueText(i)),
        key: (i) => cal.days[i]!.from,
        column: { rows: 7, first: cal.days[0]!.row },
      }),
      summary: cal.first && cal.last ? msgs.summary(name, cal.count, written(cal.first), written(cal.last)) : msgs.empty(name),
      legend: [{ text: msgs.noValue }, ...scale.slots.map((slot, i) => ({ text: msgs.level(count.format(i * scale.step), count.format((i + 1) * scale.step)), fill: heatColor(slot) }))],
      plot(width, base) {
        const pitch = Math.min(base / 7, (width - GUTTER_PX) / cal.weeks);
        if (cal.weeks === 0 || !(pitch > 0)) return undefined;
        const top = base - 7 * pitch;
        const ltrX = (column: number): number => at2(GUTTER_PX + column * pitch);
        /** The left edge of a box `w` wide whose `ltr` left edge is at `column`: weeks and the weekday gutter mirror in `rtl`. */
        const x = (column: number, w: number): number => (rtl ? at2(width - ltrX(column) - w) : ltrX(column));
        const y = (row: number): number => at2(top + row * pitch);
        const ticks = (starts: typeof cal.months, fields: DateFields) => {
          const format = dateText(text, fields);
          return starts.map((s, i) => {
            const w = ltrX(starts[i + 1]?.column ?? cal.weeks) - ltrX(s.column);
            return { x: x(s.column, w), width: w, text: format.format(s.start) };
          });
        };
        const weekday = dateText(text, { weekday: 'short' });
        const every = Math.ceil(ROW_LABEL_PX / pitch);
        const size = at2(pitch * CELL);
        return {
          minor: ticks(cal.months, { month: 'short' }),
          major: ticks(cal.years, { year: 'numeric' }),
          atStart: true,
          frame: false,
          labels: Array.from({ length: Math.ceil(7 / every) }, (_, i) => ({
            text: node('text', { class: 'fs-chart-weekday', x: rtl ? width - PAD_PX : PAD_PX, y: y(i * every + 0.5), 'dominant-baseline': 'central' }, weekday.format(cal.start + i * every * DAY)),
            room: GUTTER_PX - 2 * PAD_PX,
          })),
          box: (i) => ({ x: x(cal.days[i]!.column, size), y: y(cal.days[i]!.row), width: size, height: size }),
          marks: () =>
            cal.days.map((d) => {
              const cell = node('rect', {
                class: d.value === null ? 'fs-chart-cell fs-chart-empty' : 'fs-chart-cell',
                x: x(d.column, size),
                y: y(d.row),
                width: size,
                height: size,
                rx: at2(Math.min(2, size / 4)),
                ...(d.value !== null && { fill: heatColor(scale.slots[scale.level(d.value) - 1]!) }),
              });
              cell.append(node('title', {}, msgs.cell(day.format(d.from), d.value === null ? null : count.format(d.value))));
              return cell;
            }),
        };
      },
    };
  };

  const durationLayer = (d: Durations, calendar: boolean): Layer => {
    const counts = countsOf(d, shown() ?? undefined);
    const n = counts.reduce((a, c) => a + c, 0);
    const [unit, per] = durationUnit(d.bin, calendar);
    const length = (unitDisplay: 'long' | 'short') => {
      const format = new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay });
      return (minutes: number): string => format.format(minutes / per);
    };
    const long = length('long');
    const row = (i: number): string[] => [msgs.span(long(i * d.bin), long((i + 1) * d.bin)), count.format(counts[i]!)];
    const peak = Math.max(1, ...counts);
    return {
      summary: n === 0 ? msgs.empty(name) : msgs.durations(name, n, long(d.bin), long(d.bins * d.bin)),
      legend: [],
      counts: [peak, 0],
      points: () => ({
        head: [msgs.duration, msgs.value],
        length: n === 0 ? 0 : d.bins,
        row,
        values: (i) => [counts[i]!],
        say: (i) => {
          const [at, value] = row(i);
          return msgs.point(at!, [{ series: msgs.value, value: value! }]);
        },
      }),
      plot(width) {
        if (d.bins === 0) return undefined;
        const short = length('short');
        /** Bin edge `i`'s x: bins grow from the inline start, the right in `rtl`. */
        const x = (i: number): number => {
          const at = at2((Math.min(i, d.bins) * width) / d.bins);
          return rtl ? at2(width - at) : at;
        };
        const step = labelStep(width / d.bins);
        return {
          minor: Array.from({ length: Math.ceil(d.bins / step) }, (_, j) => ({ ...span(x(j * step), x((j + 1) * step)), text: short(j * step * d.bin) })),
          major: [],
          atStart: true,
          box: (i, base) => column(x(i), x(i + 1), base),
          marks(base) {
            const { y, grid, numbers } = countAxis(peak, width, base);
            const bars = counts.flatMap((c, i) => (c === 0 ? [] : [node('rect', { class: 'fs-chart-band', ...span(x(i), x(i + 1)), y: y(c), height: at2(base - y(c)), fill: seriesColor(0) })]));
            return [...grid, ...bars, ...numbers];
          },
        };
      },
    };
  };

  /** The width of the count numbers' gutter the last draw kept beside the svg. */
  let gutter = 0;
  /** The axis last drawn, its width and its base line's y, which a brush is drawn and snapped on. */
  let frame: { readonly axis: Axis; readonly width: number; readonly base: number } | undefined;
  const brushEl = node('rect', { class: 'fs-chart-brush', y: 0 });
  /** Draws the brush selection where it meets the axis. */
  const placeBrush = (): void => {
    const r = frame && brushed && brushed.from < frame.axis.to && brushed.to > frame.axis.from ? brushed : null;
    if (!frame || !r) return placeBox(svg, brushEl, undefined);
    const [a, b] = [frame.axis.x(r.from), frame.axis.x(r.to)];
    const l = Math.max(Math.min(a, b), 0);
    placeBox(svg, brushEl, { x: l, y: 0, width: Math.min(Math.max(a, b), frame.width) - l, height: frame.base });
  };

  /** What the last draw drew, which the keyboard cursor and the table read. */
  let current: { readonly points: () => Points; readonly plot: Plot | undefined; readonly base: number } = { points: () => NONE, plot: undefined, base: 0 };
  /** The keyboard cursor's row in `current.points()`, and the time a Shift+arrow brush started from. */
  let cursor: number | null = null;
  let anchor: WallTime | null = null;
  const cursorEl = node('rect', { class: 'fs-chart-cursor' });
  const placeCursor = (): void => placeBox(svg, cursorEl, cursor === null ? undefined : current.plot?.box(cursor, current.base));

  const draw = (): void => {
    // First, so the plot is measured at the height the slider leaves it.
    if (options.zoom) {
      placeSlider(slider, extent(), zoom, rtl, (view) => msgs.shown(...ends(view)));
      // A finger scrolls the page along what it does not pan or brush, and two go to the pinch.
      svg.style.touchAction = options.brush || zoom ? 'pan-y' : extent() ? 'pan-x pan-y' : '';
    }
    const layer = prepared.layer();
    const before = current.points;
    let points: Points | undefined;
    current = { points: () => (points ??= layer.points()), plot: undefined, base: 0 };
    // A Shift+arrow brush starts afresh on a new axis.
    anchor = null;
    // The cursor stays on its time: the first point at or after it, else the last.
    if (cursor !== null) cursor = keepCursor(cursor, before(), current.points());
    table.fill();
    const { summary } = layer;
    svg.setAttribute('aria-label', summary);
    fillLegend(legend, layer.legend);
    // The count numbers' gutter, as wide as the widest number and its padding, measured in the svg as it draws them.
    const probes = layer.counts ? countLines(...layer.counts).lines.map((n) => node('text', { class: 'fs-chart-value' }, count.format(n))) : [];
    svg.append(...probes);
    gutter = probes.length > 0 ? Math.ceil(Math.max(...probes.map((p) => p.getComputedTextLength()))) + 2 * PAD_PX : 0;
    probes.forEach((p) => p.remove());
    svg.style.left = `${rtl ? 0 : gutter}px`;
    const width = Math.max(0, plot.clientWidth - gutter);
    const height = plot.clientHeight;
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    const base = Math.max(0, height - AXIS_PX);
    const plotted = width > 0 ? layer.plot(width, base) : undefined;
    current = { ...current, plot: plotted, base };
    const axis = plotted?.time;
    frame = axis && { axis, width, base };
    if (!plotted) return svg.replaceChildren();
    const drawn = axis ? areas.filter((a) => a.from < axis.to && a.to > axis.from) : [];
    const now = axis && today !== null && axis.from <= today && today < axis.to ? today : null;
    const parts = [
      ...drawn.map((a) => ({ at: a.from, text: msgs.area(a.label, ...ends(a)) })),
      ...(now === null ? [] : [{ at: now, text: msgs.today(dayTime.format(now)) }]),
    ].sort((a, b) => a.at - b.at);
    if (parts.length > 0) svg.setAttribute('aria-label', msgs.marked(summary, parts.map((p) => p.text)));
    const areaBoxes = drawn.map((a) => {
      const [from, to] = [axis!.x(a.from), axis!.x(a.to)];
      const l = Math.max(Math.min(from, to), 0);
      const r = Math.min(Math.max(from, to), width);
      return { a, l, r, rect: node('rect', { class: 'fs-chart-area', x: l, y: 0, width: r - l, height: base }) };
    });
    const rules = plotted.frame === false ? [] : [
      ...plotted.minor.filter((t) => t.x > 0).map((t) => node('line', { class: 'fs-chart-rule', x1: t.x, x2: t.x, y1: 0, y2: base })),
      ...plotted.major.filter((t) => t.x > 0).map((t) => node('line', { class: 'fs-chart-rule fs-chart-major', x1: t.x, x2: t.x, y1: 0, y2: height })),
    ];
    /** Each label in the part of its cell inside the plot, with the width it may take there. `start` follows the text direction. */
    const labels = (ticks: Plot['minor'], className: string, y: number, centered: boolean): Placed[] =>
      ticks.flatMap((t) => {
        const a = Math.max(t.x, 0);
        const b = Math.min(t.x + t.width, width);
        if (b <= a) return [];
        const text = node('text', { class: className, x: centered ? (a + b) / 2 : rtl ? b - PAD_PX : a + PAD_PX, y, 'text-anchor': centered ? 'middle' : 'start' }, t.text);
        return [{ text, room: b - a - 2 * PAD_PX }];
      });
    const placed: Placed[] = [
      ...labels(plotted.minor, 'fs-chart-tick', base + 15, !plotted.atStart),
      ...labels(plotted.major, 'fs-chart-period', base + 33, false),
      ...(plotted.labels ?? []),
      ...areaBoxes.map(({ a, l, r }) => ({ text: node('text', { class: 'fs-chart-area-label', x: rtl ? r - PAD_PX : l + PAD_PX, y: 14 }, a.label), room: r - l - 2 * PAD_PX })),
    ];
    svg.replaceChildren(
      ...areaBoxes.map((b) => b.rect),
      ...rules,
      ...plotted.marks(base),
      ...(plotted.frame === false ? [] : [node('line', { class: 'fs-chart-base', x1: 0, x2: width, y1: base, y2: base })]),
      ...(now === null ? [] : [node('line', { class: 'fs-chart-today', x1: axis!.x(now), x2: axis!.x(now), y1: 0, y2: base })]),
      ...placed.map((p) => p.text),
    );
    placeBrush();
    placeCursor();
    // Measured once laid out, all reads before any removal: a label wider than its room would run into the next cell's label or off the plot.
    for (const p of placed.filter((p) => p.text.getComputedTextLength() > p.room)) p.text.remove();
  };

  /** Zooms to `next`, or out to the whole range, and draws it. */
  const zoomTo = (next: WallRange | null): void => {
    zoom = next;
    draw();
  };
  const plotX = (e: MouseEvent): number => e.clientX - svg.getBoundingClientRect().left;
  svg.addEventListener('blur', () => (anchor = null));
  svg.addEventListener('keydown', (e) => {
    const points = current.points();
    const to = moveCursor(e, rtl, points, cursor);
    if (to !== undefined) {
      e.preventDefault();
      const from = cursor;
      cursor = to;
      placeCursor();
      let said = points.say(cursor!);
      if (e.shiftKey && options.brush && points.at && frame && prepared.cell) {
        const { axis } = frame;
        const clamp = (t: number): WallTime => Math.max(axis.from, Math.min(t, axis.to - MINUTE)) as WallTime;
        anchor ??= points.at(from ?? cursor!);
        const [lo, hi] = [anchor, points.at(cursor!)].sort((a, b) => a - b) as [WallTime, WallTime];
        const before = brushed;
        // Between two line points lie the buckets that end by the later one.
        brushed = brushRange(clamp(lo), clamp(points.edges && hi > lo ? hi - MINUTE : hi), (t) => prepared.cell!(t, axis));
        placeBrush();
        if (!(before !== null && sameRange(brushed, before))) options.onBrush?.(brushed);
        said = msgs.brushed(said, ...ends(brushed));
      } else anchor = null;
      sayIn(live, said);
      return;
    }
    // Enter presses the point the cursor is on; nothing else in the chart takes it.
    if (e.key === 'Enter' && cursor !== null && options.onPress && !(e.altKey || e.ctrlKey || e.metaKey)) return reportPress(cursor, e);
    if (e.key === 'Escape' && brushed) {
      e.preventDefault();
      anchor = null;
      brushed = null;
      placeBrush();
      options.onBrush?.(null);
      return;
    }
    const factor = e.altKey || e.ctrlKey || e.metaKey ? 0 : e.key === '+' || e.key === '=' ? 0.5 : e.key === '-' ? 2 : 0;
    const ext = extent();
    if (!factor || !ext) return;
    e.preventDefault();
    const view = zoom ?? ext;
    zoomTo(zoomView(view, ext, factor, (view.from + view.to) / 2, prepared.min));
    sayIn(live, msgs.shown(...ends(zoom ?? ext)));
  });
  // A non-passive wheel listener can hold back page scrolling, so a chart without zoom has none.
  if (options.zoom) svg.addEventListener(
    'wheel',
    (e) => {
      const ext = extent();
      if (!ext || !frame) return;
      // A line is about 16 px, as browsers scroll a page.
      const [dx, dy] = [e.deltaX, e.deltaY].map((d) => (e.deltaMode === 1 ? d * 16 : d)) as [number, number];
      if (e.ctrlKey) {
        e.preventDefault();
        zoomTo(zoomView(zoom ?? ext, ext, 2 ** (dy / 100), frame.axis.time(plotX(e)), prepared.min));
      } else if (zoom && Math.abs(dx) > Math.abs(dy)) {
        e.preventDefault();
        zoomTo(panView(zoom, ext, ((rtl ? -dx : dx) / frame.width) * (zoom.to - zoom.from)));
      }
    },
    { passive: false },
  );

  /** `view` after what it shows moved `px` to the right on the screen. */
  const panned = (view: WallRange, ext: WallRange, px: number): WallRange => panView(view, ext, ((rtl ? px : -px) / frame!.width) * (view.to - view.from));

  /** A pointer drag in progress: a brush over the plot, or the zoom slider's window or one of its edges. */
  type Drag =
    | { readonly kind: 'brush'; readonly x: number; readonly before: WallRange | null; moved: boolean }
    | { readonly kind: 'pan'; readonly x: number; readonly view: WallRange }
    /** A finger on the plot, which pans as it goes. */
    | { readonly kind: 'finger'; readonly x: number; readonly view: WallRange }
    | { readonly kind: 'from' | 'to' };
  let drag: Drag | null = null;
  /** Starts the drag `begin` gives for a primary press on `el`, follows it while `el` holds the pointer, and ends it. */
  const draggable = (el: HTMLElement | SVGSVGElement, begin: (e: PointerEvent) => Drag | null): void => {
    // Listeners typed by hand: `instanceof PointerEvent` is false for an event from a chart in another frame's document.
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
      dragEnd(d, e.type === 'pointercancel');
    };
    on('pointerup', end);
    on('pointercancel', end);
  };
  const dragTo = (d: Drag, e: PointerEvent): void => {
    if (d.kind === 'brush') {
      if (!frame || !prepared.cell) return;
      d.moved ||= Math.abs(plotX(e) - d.x) >= DRAG_PX;
      if (!d.moved) return;
      const { axis, width } = frame;
      const at = (x: number): WallTime => Math.min(axis.time(Math.max(0, Math.min(x, width))), axis.to - MINUTE) as WallTime;
      brushed = brushRange(at(d.x), at(plotX(e)), (t) => prepared.cell!(t, axis));
      return placeBrush();
    }
    const ext = extent();
    if (!ext) return;
    if (d.kind === 'finger') return zoomTo(panned(d.view, ext, e.clientX - d.x));
    const [per, at] = trackScale(slider, ext, rtl);
    if (d.kind === 'pan') zoomTo(panView(d.view, ext, (e.clientX - d.x) * per));
    else zoomTo(edgeView(zoom ?? ext, ext, d.kind, at(e.clientX), prepared.min));
  };
  const dragEnd = (d: Drag, cancelled: boolean): void => {
    // The page took the finger to scroll: what it moved on the way goes back.
    if (d.kind === 'finger' && cancelled) zoomTo(d.view);
    if (d.kind !== 'brush') return;
    anchor = null;
    if (cancelled) brushed = d.before;
    else if (!d.moved) brushed = null;
    placeBrush();
    const same = brushed === d.before || (brushed !== null && sameRange(brushed, d.before));
    if (!same) options.onBrush?.(brushed);
  };
  /** Reports a press on point `i`, with its record where one point is one record. */
  const reportPress = (i: number, e: Event): void => options.onPress!({ ...pointOf(i), event: e });
  const pointOf = (i: number): Omit<PressInfo<R>, 'event'> => {
    const record = current.points().record?.(i);
    return { index: i, ...(record !== undefined && { row: record as R }) };
  };
  /** The point at a place in client pixels, by the boxes the keyboard cursor outlines, so both read the same point. */
  const pointAt = (clientX: number, clientY: number): number | null => {
    const box = svg.getBoundingClientRect();
    const [x, y] = [clientX - box.left, clientY - box.top];
    const { length } = current.points();
    for (let i = 0; i < length; i++) {
      const b = current.plot?.box(i, current.base);
      if (b && x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height) return i;
    }
    return null;
  };
  if (options.onPress) {
    /** Where a press started, so a drag that brushes or pans is not a press on a mark. */
    let from: { readonly x: number; readonly y: number } | null = null;
    svg.addEventListener('pointerdown', (e) => void (from = (e as PointerEvent).button === 0 ? { x: e.clientX, y: e.clientY } : null));
    svg.addEventListener('click', (e) => {
      if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) >= DRAG_PX) return;
      const i = pointAt(e.clientX, e.clientY);
      if (i !== null) reportPress(i, e);
    });
  }
  const offMenu = options.onMenu && watchMenu<R, Omit<PressInfo<R>, 'event'>>(root, (target, at) => {
    const i = !svg.contains(target) ? null : at ? pointAt(at.x, at.y) : cursor;
    return i === null ? null : pointOf(i);
  }, options.onMenu, () => cursorEl);
  if (options.brush) draggable(svg, (e) => (frame && prepared.cell ? { kind: 'brush', x: plotX(e), before: brushed, moved: false } : null));
  if (options.zoom) {
    if (!options.brush) draggable(svg, (e) => (zoom && frame && e.pointerType === 'touch' ? { kind: 'finger', x: e.clientX, view: zoom } : null));
    watchPinch(plot, (x) => {
      const ext = extent();
      if (!ext || !frame) return null;
      // The first finger had begun to brush or pan; the pinch goes on from the view it left.
      if (drag?.kind === 'brush') {
        brushed = drag.before;
        placeBrush();
      }
      drag = null;
      const view = zoom ?? ext;
      const at = frame.axis.time(x - svg.getBoundingClientRect().left);
      return (factor, to) => {
        const next = zoomView(view, ext, factor, at, prepared.min);
        zoomTo(next && panned(next, ext, to - x));
      };
    });
    draggable(thumb, (e) => (zoom ? { kind: 'pan', x: e.clientX, view: zoom } : null));
    draggable(grips[0], () => ({ kind: 'from' }));
    draggable(grips[1], () => ({ kind: 'to' }));
  }
  thumb.addEventListener('keydown', (e) => {
    const step = PAN_KEYS[visibleKey(e.key, rtl)];
    const ext = extent();
    if (step === undefined || !ext) return;
    e.preventDefault();
    if (zoom) zoomTo(panView(zoom, ext, step * (zoom.to - zoom.from)));
  });

  showButtons();
  draw();
  const resize = new ResizeObserver(draw);
  resize.observe(plot);
  const tick = marked && setInterval(() => {
    const was = today;
    today = readToday();
    const on = (t: WallTime | null): boolean => !!frame && t !== null && frame.axis.from <= t && t < frame.axis.to;
    if (today === was || !(on(was) || on(today))) return;
    // The axis is the same, so a Shift+arrow brush goes on.
    const from = anchor;
    draw();
    anchor = from;
  }, 60_000);
  const unTheme = onThemeChange(container, draw);
  let destroyed = false;
  const chart: Chart<R> = {
    setData(next) {
      prepared = prepare(next);
      const ext = extent();
      zoom = zoom && ext ? zoomView(zoom, ext, 1, zoom.from, prepared.min) : null;
      draw();
    },
    setAreas(next) {
      if (sameRanges(areas, checked(next, 'area'))) return;
      areas = next;
      draw();
    },
    setRangeButtons(next) {
      if (sameRanges(buttons, checked(next, 'rangeButtons'))) return;
      buttons = next;
      const was = pressed;
      pressed = was && (buttons.find((b) => sameRange(b, was) && b.label === was.label) ?? null);
      if (was && !pressed) zoom = null;
      showButtons();
      draw();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (tick) clearInterval(tick);
      resize.disconnect();
      unTheme();
      offMenu?.();
      root.remove();
      table.details.remove();
    },
  };
  STATE.set(chart, () => [prepared.layer, areas, today, name, locale, rtl, root, svg, current.base, gutter]);
  return chart;
}
