/**
 * The month view as weeks that go on: the pane the Scheduler draws its weeks in when this is passed as `monthScroll`.
 *
 * What is virtual. Every week has the same height, and the pane scrolls over a canvas of `CANVAS` weeks (about 20
 * years) whose height never changes. Only the weeks in view and `OVER` more on each side are in the DOM, each placed at
 * its own offset, so drawing one moves no other. Near an end of the canvas the weeks are placed anew around the middle
 * and the scroll goes with them, so there is no end but the years 1 and 9999.
 *
 * What one range means. There are three, and none of them is another:
 * - drawn: the weeks in the DOM, the Scheduler's own `range`. Keys, gestures and layout work in it.
 * - shown: the month the title names, which has a day in the week in the middle of the view. `getDate` is in it, and
 *   `getRange`, the scene, the sheet and the title are its weeks, as in a month view that does not scroll.
 * - asked: the months with a week in view and one more on each side, for `connection`.
 *
 * Who does what. This part owns the scroll position and says when the date, the weeks drawn and the weeks in view
 * change. The Scheduler draws the weeks with the month view's own code, asks for the records, and reports the date once
 * the scroll has come to rest.
 */
import type { WallRange, WallTime } from '@flowact/recurrence';
import { adoptStyle } from '@flowact/ui-css';
import type { Occurrence } from './events.ts';
import { calendarCell, checkedWeeks, startOfWeek, type MonthWeek } from './layout.ts';
import { stepDate, viewRange, type RangeOptions } from './nav.ts';

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const YEAR = 366 * DAY;
/** Weeks the canvas holds: at the height of a usual week, one px of the scrollbar is about two of them. */
const CANVAS = 1040;
/** Weeks drawn past the view on each side, and by how many the view moves before they are drawn again. */
const OVER = 4;
const STEP = 2;
/** How long the scroll is still before it is at rest, and how often weeks going by are asked for, in ms. */
const REST_MS = 150;

// Safari, which alone knows `-apple-system-body`, paints every week again when one is added, so each is a layer there:
// without it a draw takes about 60 ms.
const STYLE = `
.fs-sched-weeks[data-scroll]{display:block;overflow-anchor:none}
.fs-sched-canvas{position:relative}
.fs-sched-canvas>.fs-sched-week{position:absolute;inset-inline:0;height:var(--fs-sched-wh);min-height:0;box-sizing:border-box}
@supports (font:-apple-system-body){.fs-sched-canvas>.fs-sched-week{will-change:transform}}
.fs-sched-cell[data-month] .fs-sched-num{font-size:14px;font-weight:700}
.fs-sched-row>.fs-sched-cell[data-month]:not(:first-child){border-inline-start-color:var(--fs-muted-fg,#57606a)}
.fs-sched-cell[data-above]::before{content:'';position:absolute;inset-inline:-1px 0;top:-1px;border-top:2px solid var(--fs-muted-fg,#57606a);pointer-events:none}
`;

/** What `schedulerMonthScroll` takes. */
export interface SchedulerMonthScrollOptions {
  /** Weeks that fill the height of the view: a whole number from 1, else RangeError. A week stays high enough for one event. Default 6. */
  readonly weeks?: number;
}

/** What the scheduler hands its scrolling month. Called by the scheduler, not by apps: it may gain and lose members in any release. */
export interface SchedulerMonthScrollContext {
  readonly root: HTMLElement;
  /** The week start and the calendar of the months. */
  readonly options: RangeOptions;
  date(): number;
  /** Whether the day that holds `t` is on a weekday that is shown, and the nearest such day after it or before it. */
  shown(t: number): boolean;
  stepShown(t: number, dir: 1 | -1): number;
  /** The texts of a day: its number, its number with the month when it is also `first`, and the title of a month. */
  readonly text: { dayNumber(day: number): string; dayInWeeks(day: number, first: number): string; title(view: 'month', month: WallRange): string };
  /** The occurrences of `range` that are not hidden, by start. */
  events(range: WallRange): readonly Occurrence[];
  /** The least height of a week, in px. */
  least(): number;
  /** Called before the user or a key moves the view. */
  moving(): void;
  /** Another month is in the middle of the view. */
  follow(date: number): void;
  /** Other weeks are to be drawn: those of `window()`. */
  draw(): void;
  /** Other months came near the view: `range` is to be asked for. */
  load(range: WallRange): void;
  /** Whether a gesture goes on, which the rest waits for. */
  busy(): boolean;
  /** The view has come to rest, on another month than the one last said or asked for when `changed`. */
  rest(changed: boolean): void;
}

/** A week drawn by the scheduler, and what in it is to be destroyed with it. Made by the scheduler, not by apps. */
export interface SchedulerMonthScrollWeek {
  readonly first: number;
  readonly el: HTMLElement;
  readonly contents: readonly { destroy(): void }[];
}

/** The pane of the weeks. Called by the scheduler, not by apps: it may gain and lose members in any release. */
export interface SchedulerMonthScroller {
  readonly element: HTMLElement;
  /** The height of a week in px. */
  row(): number;
  /** Where the top of the view is, as a time. */
  top(): number;
  /** The weeks to draw, which then count as drawn. */
  window(): WallRange;
  /** The weeks that are wholly in view, at least one. */
  shown(): WallRange;
  /** The months in view and one more on each side, which then count as asked for. */
  ask(): WallRange;
  /** Shows the month of `date`, with its day in view, at the next `measure`. */
  go(date: number): void;
  /** Moves as little as brings the week of `day` into view. */
  reveal(day: number): void;
  /** Moves past the weeks drawn to the next event in direction `dir`, at most a year away; false when there is none. */
  beyond(dir: number): boolean;
  /** Puts the top of the view back to what `top` gave. */
  restore(top: number): void;
  /** Counts the date as said, and returns whether it was not yet. */
  told(): boolean;
  /** Reads the height of the pane; whether that changed the height of a week or the view. */
  measure(): boolean;
  /** Puts `weeks` into the DOM in `lanes` lanes. A week that is there keeps its element, and `draw` makes the others. */
  weeks<W extends SchedulerMonthScrollWeek>(weeks: readonly MonthWeek[], lanes: number, draw: (week: MonthWeek, tag: number, label: (day: number, cell: HTMLElement) => string) => W): W[];
  /** Takes every week out, as they are to be drawn anew. */
  clear(): void;
  destroy(): void;
}

/** What `schedulerMonthScroll` gives and `SchedulerOptions.monthScroll` takes. */
export type SchedulerMonthScroll = (context: SchedulerMonthScrollContext) => SchedulerMonthScroller;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The top of the view that shows a month from its first week, or from as much later as puts the week of the date in view. `view` is the height of the view in weeks. */
export function topFor(monthWeek: number, dateWeek: number, view: number): number {
  return Math.max(monthWeek, Math.min(dateWeek, dateWeek + WEEK - view * WEEK));
}

/** The first week of a canvas around the week `at`, inside the weeks from `first` to `end`. */
export function canvasFrom(at: number, first: number, end: number): number {
  return clamp(at - (CANVAS / 2) * WEEK, first, end - CANVAS * WEEK);
}

/** The weeks to draw for a view of `view` weeks from `top`, inside the weeks from `first` to `end`. */
export function weeksAround(top: number, view: number, first: number, end: number): { readonly from: number; readonly to: number } {
  const at = (top - first) / WEEK;
  return { from: first + Math.max(0, Math.floor(at + 1e-6) - OVER) * WEEK, to: Math.min(end, first + (Math.ceil(at + view - 1e-6) + OVER) * WEEK) };
}

/**
 * Makes the month view scroll on from month to month: pass what it returns as `SchedulerOptions.monthScroll`. In a
 * wrapper, call it once outside the component.
 */
export function schedulerMonthScroll(options: SchedulerMonthScrollOptions = {}): SchedulerMonthScroll {
  const weeks = checkedWeeks(options.weeks ?? 6);
  return (c) => {
    const win = c.root.ownerDocument.defaultView as Window;
    adoptStyle(c.root, STYLE);
    const pane = c.root.ownerDocument.createElement('div');
    pane.className = 'fs-sched-weeks';
    pane.dataset.scroll = '';
    pane.setAttribute('role', 'rowgroup');
    // Arrow keys reach every day, so the pane is no Tab stop of its own, which Firefox makes of what scrolls.
    pane.tabIndex = -1;
    const canvas = c.root.ownerDocument.createElement('div');
    canvas.className = 'fs-sched-canvas';
    canvas.setAttribute('role', 'presentation');
    pane.append(canvas);

    const week = (t: number): number => startOfWeek(t as WallTime, c.options.weekStart);
    const month = (t: number): WallRange => calendarCell('month', t as WallTime, c.options.calendarSystem);
    let drawnWeeks = new Map<number, SchedulerMonthScrollWeek>();
    // Whole weeks inside the years 1 to 9999, which is where a date has a month on each side.
    const first = week(new Date(0).setUTCFullYear(1, 0, 7));
    const end = week(new Date(0).setUTCFullYear(9999, 11, 31));
    let base = NaN;
    let row = 0;
    let height = 0;
    let top = 0;
    /** `scrollTop` as this part last set or read it, so its own scrolls are told from the user's. */
    let at = 0;
    /** The date to show until the user scrolls, so a pane that gets another height still shows its month from the top. */
    let target: number | null = null;
    let due = false;
    let drawn = { from: 0, to: 0 };

    const view = (): number => height / row;
    const put = (): void => {
      top = clamp(top, first, end - view() * WEEK);
      const inside = top - base >= (OVER + STEP) * WEEK || base === first;
      const before = base + CANVAS * WEEK - top - view() * WEEK >= (OVER + STEP) * WEEK || base + CANVAS * WEEK === end;
      if (!(inside && before)) base = canvasFrom(week(top), first, end);
      const to = ((top - base) / WEEK) * row;
      if (Math.abs(pane.scrollTop - to) >= 1) pane.scrollTop = to;
      at = pane.scrollTop;
    };
    /** Takes the scroll position over from the pane. */
    const read = (): void => {
      at = pane.scrollTop;
      top = base + (at / row) * WEEK;
    };

    const shown = (): WallRange => {
      const from = first + Math.ceil((top - first) / WEEK - 0.05) * WEEK;
      const to = first + Math.floor((top - first) / WEEK + view() + 0.05) * WEEK;
      const middle = week(top + (view() / 2) * WEEK);
      return (to > from ? { from, to } : { from: middle, to: middle + WEEK }) as WallRange;
    };
    let asked: WallRange | undefined;
    const ask = (): WallRange => {
      const { from, to } = shown();
      const near = (t: number, dir: 1 | -1): WallRange => viewRange('month', stepDate('month', t as WallTime, dir, c.options), c.options);
      return (asked = { from: near(from, -1).from, to: near(to - DAY, 1).to });
    };

    /** The date last said: one that was set, or one the view came to rest on. */
    let told = 0;
    const say = (): boolean => told !== (told = c.date());
    let timer = 0;
    let still = true;
    const tick = (): void => {
      timer = 0;
      const was = asked;
      const now = ask();
      if (was?.from !== now.from || was.to !== now.to) c.load(now);
      if (still && !c.busy()) {
        return c.rest(say());
      }
      still = true;
      timer = win.setTimeout(tick, REST_MS);
    };
    const moved = (): void => {
      const was = base;
      put();
      const middle = week(top + (view() / 2) * WEEK);
      const now = month(c.date());
      if (now.from >= middle + WEEK || now.to <= middle) c.follow(month(middle + 3 * DAY).from);
      const next = weeksAround(top, view(), first, end);
      if (base !== was || drawn.from - next.from >= STEP * WEEK || next.to - drawn.to >= STEP * WEEK) c.draw();
      still = false;
      timer ||= win.setTimeout(tick, REST_MS);
    };
    pane.addEventListener('scroll', () => {
      // A pane that is hidden or gets another height scrolls by itself; `measure` puts it back.
      if (!height || pane.clientHeight !== height || Math.abs(pane.scrollTop - at) < 1) return;
      c.moving();
      target = null;
      read();
      moved();
    });

    const reveal = (day: number): void => {
      const start = week(day);
      if (Math.abs(pane.scrollTop - at) >= 1) read();
      const to = start < top || view() < 1 ? start : Math.max(top, start + WEEK - view() * WEEK);
      if (Math.abs(to - top) * row < WEEK) return;
      c.moving();
      target = null;
      top = to;
      moved();
    };
    /** The text of a day, whose cell is marked at the start of a month: a line over its first days, and its name on the first that is shown. */
    const label = (day: number, cell: HTMLElement): string => {
      const of = month(day);
      if (day - WEEK < of.from) cell.dataset.above = '';
      if (!c.shown(day) || c.stepShown(day, -1) >= of.from) return c.text.dayNumber(day);
      cell.dataset.month = c.text.title('month', of);
      return c.text.dayInWeeks(day, day);
    };

    const remove = (r: SchedulerMonthScrollWeek): void => {
      r.el.remove();
      for (const x of r.contents) x.destroy();
    };

    return {
      element: pane,
      row: () => row,
      top: () => top,
      window() {
        drawn = weeksAround(top, view(), first, end);
        return drawn as WallRange;
      },
      shown,
      ask,
      go(date) {
        target = told = date;
        due = true;
      },
      reveal,
      beyond(dir) {
        const range = (dir > 0 ? { from: drawn.to, to: drawn.to + YEAR } : { from: drawn.from - YEAR, to: drawn.from }) as WallRange;
        const next = c.events(range).filter((o) => c.shown(o.start) && o.start >= range.from && o.start < range.to);
        const o = dir > 0 ? next[0] : next.at(-1);
        if (o) reveal(o.start);
        return !!o;
      },
      restore(to) {
        target = null;
        top = to;
        put();
      },
      measure() {
        const h = pane.clientHeight;
        const r = Math.max(c.least(), Math.floor(h / weeks));
        const changed = h !== height || r !== row;
        if (!changed && !due) return false;
        due = false;
        height = h;
        row = r;
        canvas.style.height = `${CANVAS * row}px`;
        canvas.style.setProperty('--fs-sched-wh', `${row}px`);
        if (target !== null) top = topFor(week(month(target).from), week(target), view());
        put();
        return changed;
      },
      told: say,
      weeks<W extends SchedulerMonthScrollWeek>(list: readonly MonthWeek[], lanes: number, draw: (week: MonthWeek, tag: number, label: (day: number, cell: HTMLElement) => string) => W): W[] {
        canvas.style.setProperty('--fs-sched-mlanes', String(lanes));
        const rows = list.map((w) => (drawnWeeks.get(w.start) as W | undefined) ?? draw(w, w.start / WEEK, label));
        const old = drawnWeeks;
        drawnWeeks = new Map(rows.map((r) => [r.first, r]));
        for (const r of old.values()) if (drawnWeeks.get(r.first) !== r) remove(r);
        let next = canvas.firstElementChild;
        for (const r of rows) {
          r.el.style.top = `${((r.first - base) / WEEK) * row}px`;
          if (r.el === next) next = next.nextElementSibling;
          else canvas.insertBefore(r.el, next);
        }
        return rows;
      },
      clear() {
        for (const r of drawnWeeks.values()) remove(r);
        drawnWeeks.clear();
      },
      destroy: () => win.clearTimeout(timer),
    };
  };
}
