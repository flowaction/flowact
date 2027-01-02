/**
 * The small month of the `'month-list'` view: days to press or step over, each with a mark for its events. The list of
 * the chosen day under it is the agenda's. Apart from view.ts and passed as the `monthList` option, so a scheduler
 * without the view does not bundle it.
 */
import { adoptStyle } from '@flowact/ui-css';

const DAY = 86_400_000;
/** Dots a day shows; a day with more events shows "+" after them. */
const DOTS = 3;
const CELL_PX = 44;
/** Part of the event color in the lightest and the darkest shade, in percent. The day number on a shade is black or white, whichever the theme's text is nearer to. */
const SHADES = [12, 42] as const;

const STYLE = `
.fs-sched-mlist{display:flex;flex-direction:column;height:100%;overflow-y:auto}
.fs-sched-mgrid{flex:none;padding:4px;border-bottom:1px solid var(--fs-sched-line)}
.fs-sched-mrow{display:flex}
.fs-sched-mrow>*{flex:1 1 0;min-width:0;box-sizing:border-box}
.fs-sched-mrow>[role=columnheader]{overflow:hidden;text-align:center;font-size:12px;line-height:24px;color:var(--fs-muted-fg,#57606a)}
.fs-sched-mday{position:relative;height:${CELL_PX}px;padding-top:2px;border-radius:var(--fs-radius-sm,4px);display:flex;flex-direction:column;align-items:center;font-size:13px}
.fs-sched-mday[data-day]{cursor:pointer}
.fs-sched-mday:focus-visible{outline:var(--fs-focus-width,2px) solid var(--fs-ring,var(--fs-sched-ev-line));outline-offset:calc(-1 * var(--fs-focus-width,2px))}
.fs-sched-mnum{min-width:24px;padding:0 4px;box-sizing:border-box;border-radius:12px;line-height:24px;text-align:center}
.fs-sched-mday[aria-current=date] .fs-sched-mnum{font-weight:700;color:var(--fs-primary,var(--fs-sched-ev-line))}
.fs-sched-mday[aria-selected=true] .fs-sched-mnum{font-weight:700;background:var(--fs-primary,var(--fs-sched-ev-line));color:var(--fs-on-primary,var(--fs-bg,#fff))}
.fs-sched-marks{display:flex;align-items:center;gap:3px;height:14px;font-size:11px;line-height:14px;color:var(--fs-muted-fg,#57606a)}
.fs-sched-marks>i{width:6px;height:6px;border-radius:50%;background:var(--fs-sched-ev-line)}
.fs-sched-marks>b{min-width:16px;padding:0 4px;box-sizing:border-box;border-radius:7px;text-align:center;font-weight:600;background:var(--fs-muted,#eaeef2);color:var(--fs-fg,#1f2328)}
.fs-sched-mday[data-shade]{background:color-mix(in srgb,var(--fs-sched-ev-line) var(--fs-sched-shade),var(--fs-sched-bg,var(--fs-bg,#fff)));background-clip:content-box;padding:2px 1px 0;color:oklch(from var(--fs-fg,#1f2328) round(l,1) 0 0)}
.fs-sched-mgrid[data-marks=shade] .fs-sched-mday{justify-content:center}
.fs-sched-mday[data-shade][aria-current=date] .fs-sched-mnum{color:inherit;text-decoration:underline}
.fs-sched-mday[data-shade][aria-selected=true] .fs-sched-mnum{color:var(--fs-on-primary,var(--fs-bg,#fff))}
.fs-sched-mday[data-shade] .fs-sched-marks{display:none}
.fs-sched-mbody{flex:1 0 ${CELL_PX * 4}px;min-height:0}
@media (forced-colors:active){.fs-sched-marks>i{forced-color-adjust:none;background:CanvasText}.fs-sched-mday[data-shade] .fs-sched-marks{display:flex}.fs-sched-mday[aria-selected=true] .fs-sched-mnum{forced-color-adjust:none;background:Highlight;color:HighlightText}}
`;

/** How `schedulerMonthList` marks the days that have events. */
export interface SchedulerMonthListOptions {
  /**
   * `'dots'`: up to three, in the events' colors, and "+" when there are more. `'count'`: the number of events.
   * `'shade'`: the day is shaded, darker with more events. Default `'dots'`.
   */
  readonly marks?: 'dots' | 'count' | 'shade';
  /** The number of events each shade begins at, lightest first: whole numbers from 1, rising, else RangeError. Default `[1, 3, 6, 10]`. */
  readonly steps?: readonly number[];
}

/** One day of the small month, as the scheduler hands it over. */
export interface SchedulerMonthListDay {
  readonly day: number;
  /** Its number in the month. */
  readonly text: string;
  /** What a screen reader says: the day and how many events it has. */
  readonly name: string;
  readonly count: number;
  /** A CSS color for each of its first events, null for the theme's. */
  readonly colors: readonly (string | null)[];
}

/** What the scheduler hands its month list. Called by the scheduler, not by apps: it may gain and lose members in any release. */
export interface SchedulerMonthListContext {
  readonly root: HTMLElement;
  readonly rtl: boolean;
  readonly labelledBy: string;
  readonly help: string;
  /** Midnight of the first day of the month's first week. */
  readonly start: number;
  readonly weekdays: readonly { readonly text: string; readonly name: string; readonly hidden: boolean }[];
  readonly days: readonly SchedulerMonthListDay[];
  readonly chosen: number;
  readonly today: number;
  /** `date` a month back or on, as the view's own step. */
  month(day: number, dir: 1 | -1): number;
  choose(day: number): void;
  /** Goes into the list of the chosen day. */
  enter(): void;
}

/** What `schedulerMonthList` gives and `SchedulerOptions.monthList` takes. */
export type SchedulerMonthList = (context: SchedulerMonthListContext) => HTMLElement;

/**
 * The view of a month small enough for a phone, with the events of the chosen day under it: pass what it returns as
 * `SchedulerOptions.monthList`, and the scheduler has the `'month-list'` view and its button.
 */
export function schedulerMonthList(options: SchedulerMonthListOptions = {}): SchedulerMonthList {
  const { marks = 'dots', steps = [1, 3, 6, 10] } = options;
  if (!steps.length || !steps.every((n, i) => Number.isInteger(n) && n > (i ? steps[i - 1]! : 0))) throw new RangeError('steps must be whole numbers from 1, each above the one before');
  return (c) => {
    const doc = c.root.ownerDocument;
    adoptStyle(c.root, STYLE);
    const el = (tag: string, cls: string, role?: string, text?: string): HTMLElement => {
      const e = doc.createElement(tag);
      e.className = cls;
      if (role) e.setAttribute('role', role);
      if (text !== undefined) e.textContent = text;
      return e;
    };
    const box = el('div', 'fs-sched-mlist');
    const help = el('span', 'fs-sched-sr', undefined, c.help);
    help.id = `${c.labelledBy}-month`;
    help.hidden = true;
    const grid = el('div', 'fs-sched-mgrid', 'grid');
    grid.dataset.marks = marks;
    grid.setAttribute('aria-labelledby', c.labelledBy);
    grid.setAttribute('aria-describedby', help.id);
    const head = el('div', 'fs-sched-mrow', 'row');
    for (const w of c.weekdays) {
      const h = el('div', '', 'columnheader', w.text);
      h.setAttribute('aria-label', w.name);
      h.hidden = w.hidden;
      head.append(h);
    }
    grid.append(head);

    const mark = (cell: HTMLElement, { count, colors }: SchedulerMonthListDay): void => {
      const box = el('div', 'fs-sched-marks');
      box.setAttribute('aria-hidden', 'true');
      if (marks === 'dots') {
        for (const color of colors.slice(0, DOTS)) {
          const dot = el('i', '');
          if (color) dot.style.background = color;
          box.append(dot);
        }
        if (count > DOTS) box.append('+');
      } else box.append(el('b', '', undefined, String(count)));
      cell.append(box);
      const level = marks === 'shade' ? steps.findLastIndex((n) => count >= n) : -1;
      if (level < 0) return;
      cell.dataset.shade = String(level + 1);
      cell.style.setProperty('--fs-sched-shade', `${SHADES[0] + (steps.length > 1 ? (level / (steps.length - 1)) * (SHADES[1] - SHADES[0]) : 0)}%`);
    };
    const byDay = new Map(c.days.map((d) => [d.day, d]));
    const last = c.days.at(-1)!.day;
    for (let w = c.start; w <= last; w += 7 * DAY) {
      const row = el('div', 'fs-sched-mrow', 'row');
      for (let i = 0; i < 7; i++) {
        const cell = el('div', 'fs-sched-mday', 'gridcell');
        const d = byDay.get(w + i * DAY);
        cell.hidden = c.weekdays[i]!.hidden;
        if (d) {
          const num = el('span', 'fs-sched-mnum', undefined, d.text);
          cell.append(num);
          cell.dataset.day = String(d.day);
          cell.setAttribute('aria-label', d.name);
          cell.setAttribute('aria-selected', String(d.day === c.chosen));
          cell.tabIndex = d.day === c.chosen ? 0 : -1;
          if (d.day === c.today) cell.setAttribute('aria-current', 'date');
          if (d.count) mark(cell, d);
        }
        row.append(cell);
      }
      grid.append(row);
    }

    const dayOf = (e: Event): number | undefined => {
      const day = (e.target as Element).closest<HTMLElement>('.fs-sched-mday')?.dataset.day;
      return day === undefined ? undefined : Number(day);
    };
    grid.addEventListener('click', (e) => {
      const day = dayOf(e);
      if (day !== undefined) c.choose(day);
    });
    /** The first shown day from `t` on in direction `dir`. */
    const from = (t: number, dir: 1 | -1): number => {
      while (c.weekdays[(((t - c.start) / DAY) % 7 + 7) % 7]!.hidden) t += dir * DAY;
      return t;
    };
    grid.addEventListener('keydown', (e) => {
      const day = dayOf(e);
      if (day === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
      const back = c.rtl ? 'ArrowRight' : 'ArrowLeft';
      const week = day - (((day - c.start) / DAY) % 7) * DAY;
      const to: Record<string, () => number> = {
        [back]: () => from(day - DAY, -1),
        [c.rtl ? 'ArrowLeft' : 'ArrowRight']: () => from(day + DAY, 1),
        ArrowUp: () => day - 7 * DAY,
        ArrowDown: () => day + 7 * DAY,
        Home: () => from(week, 1),
        End: () => from(week + 6 * DAY, -1),
        PageUp: () => c.month(day, -1),
        PageDown: () => c.month(day, 1),
      };
      const go = to[e.key];
      if (!go && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      e.stopPropagation();
      if (go) c.choose(go());
      else c.enter();
    });
    box.append(help, grid);
    return box;
  };
}
