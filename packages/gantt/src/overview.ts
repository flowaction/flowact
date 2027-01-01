/** The whole plan small over the time axis (`GanttOptions.overview`). */
import { adoptStyle } from '@flowact/dom/internal';
import type { Minute } from '@flowact/scheduling';
import { scaleWidth, spanX, ticks, timeAt, timeScale, xOf, type TimeScale, type TimeSpan, type TimeUnit, type UnitStep } from '@flowact/timeline';
import { periodRecords, same, type PeriodSource } from './periods.ts';
import { DEFAULT_OVERVIEW_MESSAGES, type GanttOverviewMessages } from './strip-messages.ts';
import { formatMinute } from './tasks.ts';

export interface GanttOverviewOptions<R> {
  /** The tasks and summaries to mark at their dates: true in the color of a milestone, or a CSS color. Default none. */
  marks?(record: R): boolean | string;
  /** The height of the bar of one period, as `GanttTotal.value` is the value of one: the strip picks days, weeks, months or years, whichever it has room for. */
  bars?(records: readonly R[], range: TimeSpan): number;
  /** Px. Default 48. */
  readonly height?: number;
}

/** What the Gantt hands its overview. */
export interface GanttOverviewContext<R> extends PeriodSource<R> {
  readonly root: HTMLElement;
  readonly right: HTMLElement;
  readonly rtl: boolean;
  readonly messages: Partial<GanttOverviewMessages> | undefined;
  announce(text: string): void;
  readonly range: () => { readonly from?: Minute; readonly to?: Minute } | undefined;
  today(): Minute | null;
  scale(): TimeScale;
  /** The widest density of the zoom levels. */
  readonly finest: number;
  headText(unit: UnitStep, cell: TimeSpan): string;
  /** The content x at the left edge of the timeline, and the scroll that puts one there. */
  viewX(): number;
  scrollTo(x: number): void;
  /** Shows the time across the whole timeline. */
  show(start: Minute, end: Minute): void;
}

/** What the Gantt calls of its overview. */
export interface GanttOverviewPart {
  /** Follows the scale, the tasks and the scroll. */
  paint(): void;
  reset(): void;
  destroy(): void;
}

/** The `overview` option's type; `ganttOverview` makes one. */
export type GanttOverview<R> = (context: GanttOverviewContext<R>) => GanttOverviewPart;

const DAY = 1440;
/** px of a period's label, and what the narrowest one and the narrowest bar take. */
const LABEL = 14;
const LABEL_MIN = 56;
const BAR_MIN = 5;
const UNITS: readonly TimeUnit[] = ['day', 'week', 'month', 'year'];
const KEYS: Readonly<Record<string, number>> = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1, PageDown: -1, PageUp: 1, Home: -Infinity, End: Infinity };
const LINE = 'var(--fs-grid-line,var(--fs-border,#e4e4e7))';
const WINDOW = 'var(--fs-gantt-overview,var(--fs-primary,#2563eb))';
const RING = 'outline:var(--fs-focus-width,2px) solid var(--fs-grid-focus,var(--fs-ring,#2563eb))';
// Out of the flow, over a padding of the Gantt, so the panes keep their places in its grid.
const STYLE = `
.fs-gantt-has-overview{position:relative;box-sizing:border-box;padding-top:var(--fs-gantt-overview-h)}
.fs-gantt-overview{position:absolute;inset:0 0 auto;height:var(--fs-gantt-overview-h);box-sizing:border-box;display:flex;align-items:center;gap:8px;padding:4px 8px 4px 12px;border-bottom:1px solid ${LINE};background:var(--fs-grid-bg,var(--fs-bg,#fff))}
.fs-gantt[dir=rtl] .fs-gantt-overview{padding:4px 12px 4px 8px}
.fs-gantt-overview-track{position:relative;flex:1;min-width:0;height:100%;cursor:pointer}
.fs-gantt-overview svg{display:block;position:absolute;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none}
.fs-gantt-overview text{font-size:calc(11px * var(--fs-text-scale,1));fill:var(--fs-muted-fg,#475569)}
.fs-gantt-overview line{stroke:${LINE}}
.fs-gantt-overview-bars{fill:var(--fs-gantt-load,var(--fs-primary,#60a5fa));opacity:.55}
.fs-gantt-overview-today{fill:var(--fs-gantt-today,var(--fs-time-today,#ea580c))}
.fs-gantt-overview-thumb{position:absolute;inset-block:0;box-sizing:border-box;min-width:8px;border:1px solid ${WINDOW};border-radius:4px;background:color-mix(in srgb,${WINDOW} 14%,transparent);cursor:grab;touch-action:none}
.fs-gantt-overview-thumb:active{cursor:grabbing}
.fs-gantt-overview-thumb:focus-visible{${RING};outline-offset:1px}
.fs-gantt-overview-thumb>div{position:absolute;inset-block:0;inset-inline-start:-6px;width:12px;cursor:ew-resize;touch-action:none}
.fs-gantt-overview-thumb>div:last-child{inset-inline:auto -6px}
.fs-gantt-overview-thumb>div::after{content:'';position:absolute;inset:8px 4px;border-radius:2px;background:${WINDOW};outline:1px solid var(--fs-grid-bg,var(--fs-bg,#fff))}
@media (pointer:coarse){.fs-gantt-overview-thumb>div{inset-inline-start:-12px;width:24px}.fs-gantt-overview-thumb>div:last-child{inset-inline:auto -12px}.fs-gantt-overview-thumb>div::after{inset:8px 10px}}
.fs-gantt-overview-buttons{flex:none;display:flex}
.fs-gantt-overview button{position:relative;width:24px;height:24px;padding:0;border:0;border-radius:var(--fs-radius-item,4px);background:none;color:var(--fs-muted-fg,#475569);cursor:pointer}
.fs-gantt-overview button::before,.fs-gantt-overview button+button::after{content:'';position:absolute;left:6px;top:11px;width:12px;height:2px;background:currentColor}
.fs-gantt-overview button+button::after{rotate:90deg}
.fs-gantt-overview button:hover{background:color-mix(in srgb,currentColor 10%,transparent)}
.fs-gantt-overview button[aria-disabled=true]{opacity:.4;cursor:default}
.fs-gantt-overview button:focus-visible{${RING};outline-offset:-2px}
@media (forced-colors:active){.fs-gantt-overview-thumb{border:2px solid Highlight}.fs-gantt-overview-thumb>div::after,.fs-gantt-overview button::before,.fs-gantt-overview button+button::after{background:ButtonText;forced-color-adjust:none}}
`;

/**
 * The `overview` option: a strip over the chart with the whole plan in it, and a box around the part on the screen that
 * a drag, a press beside it, keys and two buttons move and resize. A separate export, so a Gantt without it does not
 * bundle it.
 */
export function ganttOverview<R>(options: GanttOverviewOptions<R> = {}): GanttOverview<R> {
  return (core) => mount(options, core);
}

function mount<R>({ marks, bars, height = 48 }: GanttOverviewOptions<R>, core: GanttOverviewContext<R>): GanttOverviewPart {
  const { root, right, rtl, store } = core;
  const msg = { ...DEFAULT_OVERVIEW_MESSAGES, ...core.messages };
  const doc = root.ownerDocument;
  const div = (cls = ''): HTMLDivElement => Object.assign(doc.createElement('div'), { className: cls });
  const svgEl = <K extends 'svg' | 'path' | 'line' | 'text' | 'rect'>(name: K, attrs: Readonly<Record<string, string | number>> = {}): SVGElementTagNameMap[K] => {
    const el = doc.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };
  adoptStyle(root, STYLE);
  root.classList.add('fs-gantt-has-overview');
  root.style.setProperty('--fs-gantt-overview-h', `${height}px`);
  const box = div('fs-gantt-overview');
  const track = div('fs-gantt-overview-track');
  const picture = svgEl('svg', { 'aria-hidden': 'true' });
  const thumb = div('fs-gantt-overview-thumb');
  thumb.tabIndex = 0;
  for (const [k, v] of [['role', 'slider'], ['aria-label', msg.shownRange], ['aria-valuemin', '0'], ['aria-valuemax', '100']] as const) thumb.setAttribute(k, v);
  const grips = [div(), div()] as const;
  thumb.append(...grips);
  track.append(picture, thumb);
  const buttons = div('fs-gantt-overview-buttons');
  buttons.setAttribute('role', 'group');
  buttons.setAttribute('aria-label', msg.shownRange);
  box.append(track, buttons);
  root.prepend(box);

  /** All the strip covers: the plan with a little room, inside `timeRange`. */
  let whole: { readonly of: unknown; readonly start: Minute; readonly end: Minute } | undefined;
  const wholeNow = (): TimeSpan => {
    const spans = core.spans();
    const given = core.range();
    const of = [spans, given?.from, given?.to];
    if (!whole || !same(whole.of as readonly unknown[], of)) {
      let [lo, hi] = [Infinity, -Infinity];
      for (const s of spans.values()) [lo, hi] = [Math.min(lo, s.start), Math.max(hi, s.end)];
      if (!(hi >= lo)) [lo, hi] = [core.scale().origin, core.scale().end];
      const room = Math.max(DAY, (hi - lo) * 0.02);
      const [start, end] = [Math.max(given?.from ?? -Infinity, lo - room), Math.min(given?.to ?? Infinity, hi + room)];
      whole = { of, start: Math.floor(start) as Minute, end: Math.ceil(Math.max(end, start + 1)) as Minute };
    }
    return whole;
  };
  /** The part on the screen, inside the strip. */
  const view = (): TimeSpan => {
    const [scale, { start, end }, x] = [core.scale(), wholeNow(), core.viewX()];
    const ends = [timeAt(scale, Math.max(0, x)), timeAt(scale, Math.min(scaleWidth(scale), x + right.clientWidth))].sort((a, b) => a - b) as [Minute, Minute];
    const from = Math.min(Math.max(ends[0], start), end - 1);
    return { start: from as Minute, end: Math.max(from + 1, Math.min(ends[1], end)) as Minute };
  };
  /** Moves the view so that it starts at `t`. */
  const moveTo = (t: number): void => {
    const [scale, { start, end }] = [core.scale(), wholeNow()];
    const x = xOf(scale, Math.min(Math.max(t, start), end));
    core.scrollTo(rtl ? x - right.clientWidth : x);
  };
  const text = ({ start, end }: TimeSpan): string => {
    const short = end - start < 2 * DAY;
    const write = (t: number): string => formatMinute(t as Minute).slice(0, short ? undefined : 10);
    // The last day shown, not the minute after it.
    return msg.shown(write(start), write(short ? end : end - 1));
  };
  const zoom = (factor: number): void => {
    const [{ start, end }, all] = [view(), wholeNow()];
    const half = ((end - start) * factor) / 2;
    const [a, b] = factor === 0 || half * 2 >= all.end - all.start ? [all.start, all.end] : [(start + end) / 2 - half, (start + end) / 2 + half];
    // A wider view that reaches an end keeps its length.
    const by = Math.max(0, all.start - a) - Math.max(0, b - all.end);
    core.show(Math.round(a + by) as Minute, Math.round(b + by) as Minute);
    core.announce(text(view()));
  };
  const button = (label: string, factor: number): HTMLButtonElement => {
    const b = Object.assign(doc.createElement('button'), { type: 'button', title: label });
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => b.ariaDisabled !== 'true' && zoom(factor));
    buttons.append(b);
    return b;
  };
  const [out, into] = [button(msg.zoomOut, 2), button(msg.zoomIn, 0.5)];

  /** The time at a place along the strip. */
  const timeOf = (clientX: number, { start, end }: TimeSpan): number => {
    const r = track.getBoundingClientRect();
    return start + ((rtl ? r.right - clientX : clientX - r.left) / r.width) * (end - start);
  };
  /** A press moves the view by what it travels, or one edge to where the pointer is, in the strip as the press found it. */
  const drag = (el: HTMLElement, move: (from: TimeSpan, all: TimeSpan, e: PointerEvent, down: PointerEvent) => void): void => {
    el.addEventListener('pointerdown', (down) => {
      if (down.button !== 0) return;
      down.preventDefault();
      down.stopPropagation();
      thumb.focus({ preventScroll: true });
      el.setPointerCapture(down.pointerId);
      const [from, all] = [view(), { ...wholeNow() }];
      const on = (e: PointerEvent): void => void (e.pointerId === down.pointerId && move(from, all, e, down));
      const end = (e: PointerEvent): void => {
        if (e.pointerId !== down.pointerId) return;
        el.removeEventListener('pointermove', on);
        el.removeEventListener('pointerup', end);
        el.removeEventListener('pointercancel', end);
      };
      el.addEventListener('pointermove', on);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    });
  };
  drag(thumb, (from, all, e, down) => moveTo(Math.min(from.start + timeOf(e.clientX, all) - timeOf(down.clientX, all), all.end - (from.end - from.start))));
  // Never narrower than the finest zoom shows.
  const least = (): number => (right.clientWidth / core.finest) * DAY;
  drag(grips[0], (from, all, e) => core.show(Math.round(Math.max(all.start, Math.min(timeOf(e.clientX, all), from.end - least()))) as Minute, from.end));
  drag(grips[1], (from, all, e) => core.show(from.start, Math.round(Math.min(all.end, Math.max(timeOf(e.clientX, all), from.start + least()))) as Minute));
  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const { start, end } = view();
    moveTo(timeOf(e.clientX, wholeNow()) - (end - start) / 2);
  });
  thumb.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const factor = e.key === '+' || e.key === '=' ? 0.5 : e.key === '-' ? 2 : e.key === '0' ? 0 : undefined;
    const step = KEYS[rtl && e.key === 'ArrowLeft' ? 'ArrowRight' : rtl && e.key === 'ArrowRight' ? 'ArrowLeft' : e.key];
    if (factor === undefined && step === undefined) return;
    e.preventDefault();
    if (factor !== undefined) return zoom(factor);
    const { start, end } = view();
    moveTo(Math.min(start + step! * (end - start), wholeNow().end - (end - start)));
  });

  const records = periodRecords(core, false);
  let of: readonly unknown[] = [];
  /** As the observer last read it, so a scroll measures nothing. */
  let width = track.clientWidth;
  const draw = (): void => {
    const all = wholeNow();
    const now = [...records.now(), all, width, core.today()];
    if (!width || same(of, now)) return;
    of = now;
    const H = height - 9;
    picture.setAttribute('viewBox', `0 0 ${width} ${H}`);
    const { weekStart, calendarSystem } = core.scale();
    /** The strip's own axis in cells of `unit`. */
    const axis = (unit: TimeUnit): TimeScale =>
      timeScale({ ...all, zoom: { name: unit, rows: [{ unit }], pxPerDay: (width * DAY) / (all.end - all.start) }, weekStart, ...(calendarSystem !== undefined && { calendarSystem }), ...(rtl && { direction: 'rtl' as const }) });
    /** The cells of the smallest unit that are `min` px wide. */
    const cells = (min: number, units: readonly TimeUnit[]) => {
      const days: Partial<Record<TimeUnit, number>> = { day: 1, week: 7, month: 30, year: 365 };
      const unit = units.find((u) => (days[u]! * DAY * width) / (all.end - all.start) >= min) ?? 'year';
      return { unit, list: ticks(axis(unit), 0, width)[0]!.cells };
    };
    const out: SVGElement[] = [];
    const heads = cells(LABEL_MIN, UNITS.slice(1));
    for (const c of heads.list) {
      const edge = rtl ? c.x + c.width : c.x;
      if (edge > 0 && edge < width) out.push(svgEl('line', { x1: edge, x2: edge, y1: 0, y2: H }));
      const [l, r] = [Math.max(0, c.x), Math.min(width, c.x + c.width)];
      if (r - l < LABEL_MIN - 8) continue;
      const t = svgEl('text', { x: rtl ? r - 4 : l + 4, y: LABEL - 3 });
      t.textContent = core.headText({ unit: heads.unit }, c);
      out.push(t);
    }
    const top = LABEL + 2;
    const scale = axis('day');
    if (bars) {
      const sums = cells(BAR_MIN, UNITS).list.map((c) => ({ c, n: Math.max(0, bars(records.in(c), { start: c.start, end: c.end }) || 0) }));
      const most = Math.max(...sums.map((s) => s.n));
      const room = H - top - (marks ? 7 : 0);
      const d = sums.flatMap(({ c, n }) => (n > 0 ? [`M${c.x + 0.5} ${H}v${(-room * n) / most}h${c.width - 1}v${(room * n) / most}z`] : []));
      if (d.length) out.push(svgEl('path', { d: d.join(''), class: 'fs-gantt-overview-bars' }));
    }
    if (marks) {
      // One path per color, so ten thousand marks are a few elements.
      const paths = new Map<string, string[]>();
      const filter = core.filter();
      const [y, h] = bars ? [top, 5] : [top + (H - top) / 2 - 4, 8];
      for (const [id, s] of core.spans()) {
        const r = store.get(id);
        const color = r !== undefined && (!filter || filter(r)) && marks(r);
        if (!color) continue;
        const at = spanX(scale, s.start, s.end);
        const w = Math.max(3, at.width);
        const key = color === true ? 'var(--fs-gantt-milestone,var(--fs-time-milestone,#7c3aed))' : color;
        const d = `M${at.x + (at.width - w) / 2} ${y}h${w}v${h}h${-w}z`;
        const list = paths.get(key);
        if (list) list.push(d);
        else paths.set(key, [d]);
      }
      for (const [color, d] of paths) {
        const p = svgEl('path', { d: d.join('') });
        p.style.fill = color;
        out.push(p);
      }
    }
    const today = core.today();
    if (today !== null && today >= all.start && today <= all.end) out.push(svgEl('rect', { x: xOf(scale, today) - 1, y: 0, width: 2, height: H, class: 'fs-gantt-overview-today' }));
    picture.replaceChildren(...out);
  };
  const paint = (): void => {
    draw();
    const [{ start, end }, all] = [view(), wholeNow()];
    const at = (t: number): number => ((t - all.start) / (all.end - all.start)) * 100;
    thumb.style[rtl ? 'right' : 'left'] = `${at(start)}%`;
    thumb.style.width = `${at(end) - at(start)}%`;
    thumb.setAttribute('aria-valuenow', String(Math.round(at(start))));
    thumb.setAttribute('aria-valuetext', text({ start, end }));
    // The view lands on whole px, so it may miss an end by less than one.
    const px = (all.end - all.start) / (width || 1);
    out.ariaDisabled = String(start <= all.start + px && end >= all.end - px);
    into.ariaDisabled = String(core.scale().pxPerMinute * DAY >= core.finest - 1e-6);
  };
  const resize = new ResizeObserver(() => {
    width = track.clientWidth;
    paint();
  });
  resize.observe(track);
  return {
    paint,
    reset: () => void (of = []),
    destroy: () => resize.disconnect(),
  };
}
