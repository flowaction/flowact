import { bucketEnd, bucketStart, type BucketOptions } from '@flowact/data';
import { activeIn } from '@flowact/dom/internal';
import { toWall, type Instant } from '@flowact/recurrence';
import type { WorkCalendar } from '@flowact/scheduling';
import { dateText, type DateTextOptions, type TimeValue, type WallTime } from '@flowact/time';
import { DEFAULT_MESSAGES, type TimeEditorMessages } from './messages.ts';
import type { RecurrenceMessages } from './recurrence-messages.ts';
import { fire, PICKER_STYLE, popover } from './picker.ts';
import { BASE_CSS, CALENDAR_CSS, SURFACE_CSS, TOKENS_CSS, adoptStyle } from '@flowact/ui-css';
import { icon, ICON_STYLE, type IconMap } from './icons.ts';

/** A date grid day's mark: `className` goes on the day's cell, `label` into its accessible description. */
export interface DayMark {
  readonly className?: string | undefined;
  readonly label?: string | undefined;
}

/**
 * Gives the mark of one day shown in a date grid, a date-only value, or none; a promise of it while the data loads.
 * Called once a day each time the grid opens.
 */
export type DayDecorator = (day: TimeValue) => DayMark | undefined | PromiseLike<DayMark | undefined>;

/**
 * What a date grid refuses. A day outside `min` or `max`, or one `unavailable` names, is marked and cannot be picked,
 * though the keys still move over it. A range may run over it, since only the two days a pick writes have to be free,
 * unless the range is `unbroken`.
 */
export interface DateGridLimits {
  /** The first day that can be picked, a date-only value; the previous month button stops at the month holding it. */
  readonly min?: TimeValue | undefined;
  /** The last day that can be picked, a date-only value. */
  readonly max?: TimeValue | undefined;
  /**
   * Says for one day, a date-only value, that it cannot be picked. Called for each day drawn, before each pick, and on
   * each update, which draws again only when an answer changed, so a function written inline costs no draw.
   */
  readonly unavailable?: ((day: TimeValue) => boolean) | undefined;
  /**
   * For a range: every day of it has to be free. Once its first day is picked, the days behind a refused one are refused
   * too until the second pick or Escape, and a week, month or year holding a refused day is not taken.
   */
  readonly unbroken?: boolean | undefined;
  /** Marks every day `aria-disabled` and takes no pick. */
  readonly disabled?: boolean | undefined;
  /** Marks each month `aria-readonly` and takes no pick; the keys still move and the days read as they are. */
  readonly readOnly?: boolean | undefined;
}

/** What the editor hands a date grid for one date or date-and-time input. */
export interface DateGridContext {
  /**
   * The value store: a date or date-and-time input, whose `valueAsNumber` a pick writes before firing `input` and
   * `change` so that they bubble, and whose `focus()` it calls. It need not be the element the user sees: with
   * `segmentedInput` it is hidden behind the sections that show the value.
   */
  readonly input: HTMLInputElement;
  /** The input's accessible name. */
  readonly label: string;
  readonly calendar: WorkCalendar | undefined;
  /** BCP 47 locale of the grid's text, the editor's `locale`. Undefined is the runtime's. */
  readonly locale: string | undefined;
  /** `Intl` calendar id of the grid's text and months, the editor's `calendarSystem`. Undefined is the locale's. */
  readonly calendarSystem: string | undefined;
  /** First day of a row, the editor's `weekStart`: 0 is Sunday. Undefined is Monday. */
  readonly weekStart: number | undefined;
  /** How rows are numbered, the editor's `weekNumbering`. Undefined is ISO 8601. */
  readonly weekNumbering: WeekNumbering | undefined;
  readonly decorate?: DayDecorator | undefined;
  readonly messages: Required<Omit<TimeEditorMessages, keyof RecurrenceMessages>>;
  /** IANA display zone, for today. */
  readonly zone: string;
  /** Id of the grid's dialog. */
  readonly id: string;
  /**
   * For a range editor's `months`: one grid for the range, `input` being its start and `end` its end, showing `months`
   * months side by side. The first pick marks the start and the second the end, earlier one first.
   */
  readonly range?: { readonly end: HTMLInputElement; readonly months: number } | undefined;
  /** The editor's `icons`: replaces the grid's `calendar`, `chevron-left`, and `chevron-right` icons. */
  readonly icons?: IconMap | undefined;
  /**
   * The days the grid refuses, read again on each draw and before each pick, so a host whose limits change while the
   * grid stands hands a function rather than values. Without it the grid refuses no day.
   */
  readonly limits?: (() => DateGridLimits) | undefined;
  /**
   * Called once, as the grid is made, with the function a host calls when what `limits` returns has changed. It draws
   * the open grid again in place, and does nothing while the grid is closed or when no day shown changed.
   */
  readonly watchLimits?: ((changed: () => void) => void) | undefined;
  /** Whether each row starts with its week number. Default: it does. */
  readonly weekNumbers?: boolean | undefined;
  /**
   * What a pick takes in a grid of one date. With `'week'` any day of a row takes the numbered week holding it, whose
   * first day is the value, so `weekStart` has to be the `firstDay` of `weekNumbering`. The limits are asked about that
   * first day. Default: `'day'`.
   */
  readonly unit?: 'day' | 'week' | undefined;
}

/**
 * How a date grid numbers weeks: a numbered week starts on `firstDay` (0 is Sunday, as `weekStart`), and week 1 of a
 * year is the first week with at least `minimalDays` (1 to 7) of its days in that year. ISO 8601 is `{ firstDay: 1,
 * minimalDays: 4 }`, a week numbered from the week of January 1 `minimalDays: 1`.
 */
export interface WeekNumbering {
  readonly firstDay: number;
  readonly minimalDays: number;
}

/** Makes the elements to put after the input, its button, popover and live region; `dateGrid` is the suite's. */
export type DateGrid = (context: DateGridContext) => readonly HTMLElement[];

const DAY = 86_400_000;
/** Epoch day of `y`-`m`-`d` for any year, with `m` and `d` running past their range as `Date.UTC` takes them. */
const dayOf = (y: number, m: number, d: number) => Math.round(new Date(0).setUTCFullYear(y, m, d) / DAY);
const FIRST_DAY = dayOf(1, 0, 1);
const LAST_DAY = dayOf(9999, 11, 31);

/**
 * The grid over `@flowact/ui-css` `.fs-cal`: head with month and year lists, weekday heads, the
 * week number column, and a `.fs-day` face in each day cell, which stays the focusable grid cell.
 */
const STYLE =
  '.fs-date-grid{padding:12px;outline:none}.fs-date-grid-months{display:flex;gap:24px;align-items:start}.fs-date-grid-months>div{display:grid;gap:8px;align-content:start}@media (max-width:520px){.fs-date-grid-months{flex-wrap:wrap}}' +
  '.fs-date-grid .fs-cal-title{margin:0}' +
  // Each month's title centered over its table, whether a navigation button sits on its left, its right, both or neither.
  '.fs-date-grid-months .fs-date-grid-head{display:grid;grid-template-columns:1fr auto 1fr}.fs-date-grid-months .fs-date-grid-head>:is(h2,.fs-cal-caption){grid-area:1/2;text-align:center}' +
  '.fs-date-grid-months .fs-date-grid-head>button:first-child{grid-area:1/1;justify-self:start}.fs-date-grid-months .fs-date-grid-head>button:last-child{grid-area:1/3;justify-self:end}' +
  '.fs-date-grid-list{position:relative;display:inline-flex;align-items:center}' +
  '.fs-date-grid-list>select{flex:none;min-width:0;appearance:none;height:var(--fs-control-sm);margin:0;padding-block:0;padding-inline:var(--fs-control-pad-xs) calc(var(--fs-icon-size) + 10px);border:0;border-radius:var(--fs-radius-control);background:transparent;color:var(--fs-fg);font:inherit;font-size:var(--fs-control-font-size);font-weight:600;cursor:pointer;outline:none;transition:background-color var(--fs-duration) var(--fs-ease)}' +
  '.fs-date-grid-list>select:hover{background:var(--fs-muted)}.fs-date-grid-list>select:focus-visible{box-shadow:var(--fs-focus-ring)}' +
  '.fs-date-grid-list>select option{background:var(--fs-bg);color:var(--fs-fg)}' +
  '.fs-date-grid-list>.fs-icon{position:absolute;inset-inline-end:6px;color:var(--fs-muted-fg)}' +
  '.fs-date-grid-head>.fs-btn[aria-disabled="true"]{opacity:.5;cursor:not-allowed}' +
  // A refused day that is also the value keeps the text color its fill needs.
  '.fs-date-grid td.is-disabled:is(.is-selected,.is-start,.is-end) .fs-day{color:var(--fs-on-primary);opacity:.7}' +
  '.fs-date-grid td[data-day]{cursor:pointer;outline:none}.fs-date-grid td[data-day]:focus-visible .fs-day{--_focus:var(--fs-focus-ring);z-index:1}' +
  '.fs-date-grid-weeks th[scope=row]{cursor:pointer}.fs-date-grid-weeks th[scope=row]:hover{color:var(--fs-fg)}' +
  '.fs-date-grid td.fs-off:not(.in-range,.is-selected,.is-today) .fs-day{background:var(--fs-time-nonworking,var(--fs-muted));background-image:var(--fs-time-nonworking-pattern,none);color:var(--fs-muted-fg)}' +
  // The foot: the whole month or year of the focused day.
  '.fs-date-grid>.fs-date-grid-head{display:flex;gap:8px;padding-top:12px;margin-top:12px;border-top:1px solid var(--fs-border)}' +
  // A field holding the grid's toggle, also outside a time editor, drops the browser's own picker button.
  '.fs-field:has(>.fs-time-picker-button) ::-webkit-calendar-picker-indicator{display:none}' +
  '.fs-date-grid td.is-ahead:not(.is-start,.is-end,.is-selected) .fs-day{outline:1px dashed var(--fs-primary);outline-offset:-3px}' +
  '.fs-date-grid-sr,.fs-date-grid-status{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}' +
  // A grid in the page holds its own live region, which is placed against the grid rather than against the page.
  '.fs-date-grid[role=group]{position:relative}' +
  // The calendar group's day fills come after the base group's forced colors rule; the picked day takes the system pair.
  '@media (forced-colors:active){td:is(.is-start,.is-end,.is-selected) .fs-day{forced-color-adjust:none;background:Highlight;color:HighlightText}' +
  '.fs-date-grid td.is-ahead .fs-day{outline:1px dashed CanvasText;outline-offset:-3px}}';

const weekday = (day: number) => new Date(day * DAY).getUTCDay();
const clamp = (day: number) => Math.max(FIRST_DAY, Math.min(LAST_DAY, day));

type CellUnit = 'month' | 'year';
/**
 * The month and year cells of `calendarSystem` over the grid's epoch days, 0001-01-01 to 9999-12-31, from
 * `@flowact/data` `bucketStart`; a cell running past either end is cut there. Throws RangeError for an id Intl does
 * not know.
 */
export function calendarCells(calendarSystem: string) {
  const options: BucketOptions = { calendarSystem };
  bucketStart('month', 0 as WallTime, options);
  const edge = (f: typeof bucketStart, unit: CellUnit, day: number) => {
    try {
      return Math.max(FIRST_DAY, Math.min(LAST_DAY + 1, f(unit, (day * DAY) as WallTime, options) / DAY));
    } catch (e) {
      // The id is checked above, so only a cell edge before year 1 or after 9999 throws.
      if (!(e instanceof RangeError)) throw e;
      return f === bucketStart ? FIRST_DAY : LAST_DAY + 1;
    }
  };
  /** The first day of the `unit` holding `day`. */
  const start = (unit: CellUnit, day: number) => edge(bucketStart, unit, day);
  /** The first day after the `unit` holding `day`. */
  const end = (unit: CellUnit, day: number) => edge(bucketEnd, unit, day);
  /** The first day of the `unit` `n` units from the one holding `day`; undefined past the first or last day. */
  const from = (unit: CellUnit, day: number, n: number) => {
    let at = start(unit, day);
    for (let i = n; i; i -= Math.sign(i)) {
      const to = i > 0 ? end(unit, at) : start(unit, at - 1);
      if (to === at || to > LAST_DAY) return undefined;
      at = to;
    }
    return at;
  };
  /** `day`'s place in its month, in the month from `month`, on that month's last day when it is shorter. */
  const into = (day: number, month: number) => Math.min(month + day - start('month', day), end('month', month) - 1);
  return {
    start,
    end,
    /** `day` moved by `n` months, or the first or last day when that runs past it. */
    addMonths(day: number, n: number): number {
      const month = from('month', day, n);
      return month === undefined ? (n > 0 ? LAST_DAY : FIRST_DAY) : into(day, month);
    },
    /** `day` moved by `n` years, in the month at the same place in its year, or that year's last month when it has fewer. */
    addYears(day: number, n: number): number {
      const year = from('year', day, n);
      if (year === undefined) return n > 0 ? LAST_DAY : FIRST_DAY;
      const [month, last] = [start('month', day), end('year', year)];
      let to = year;
      for (let m = start('year', day); m < month && end('month', to) < last; m = end('month', m)) to = end('month', to);
      return into(day, to);
    },
  };
}
const ISO_WEEKS: WeekNumbering = { firstDay: 1, minimalDays: 4 };
const checked = (name: string, n: number, min: number, max: number) => {
  if (!Number.isInteger(n) || n < min || n > max) throw new RangeError(`${name} must be ${min}..${max}: ${n}`);
  return n;
};
/**
 * The grid's rows from `weekStart`, Monday by default as the other views start their weeks, and its week numbers by
 * `numbering` over epoch days. Throws RangeError for a
 * `weekStart` or `firstDay` that is not an integer 0 to 6, as `@flowact/data` `bucketStart` does, or a `minimalDays`
 * that is not an integer 1 to 7.
 */
export function weekRows(weekStart = 1, numbering: WeekNumbering = ISO_WEEKS) {
  checked('weekStart', weekStart, 0, 6);
  const firstDay = checked('weekNumbering.firstDay', numbering.firstDay, 0, 6);
  const minimalDays = checked('weekNumbering.minimalDays', numbering.minimalDays, 1, 7);
  const back = (day: number, to: number) => day - ((weekday(day) - to + 7) % 7);
  return {
    /** The first day of the row holding `day`. */
    row: (day: number) => back(day, weekStart),
    /** The numbered week holding `day`: its first day and its number in `year`, the one holding its `8 - minimalDays`th day. */
    week(day: number) {
      const start = back(day, firstDay);
      const counted = start + 7 - minimalDays;
      const year = new Date(counted * DAY).getUTCFullYear();
      return { start, number: Math.floor((counted - dayOf(year, 0, 1)) / 7) + 1, year };
    },
  };
}
const pending = (mark: ReturnType<DayDecorator>): mark is PromiseLike<DayMark | undefined> => typeof (mark as PromiseLike<unknown> | undefined)?.then === 'function';

/**
 * The marks `decorate` gives the days of one opening of a grid, by epoch day: one call a day, its promise while
 * pending, no mark for a throw or a rejection, and `settled` once a promised mark comes. `clear` starts the next
 * opening, whose marks a late result of the last one never replaces.
 */
export function dayMarks(decorate: DayDecorator, settled: () => void) {
  const marks = new Map<number, ReturnType<DayDecorator>>();
  const of = (day: number) => {
    if (!marks.has(day)) {
      let mark: ReturnType<DayDecorator>;
      try {
        mark = decorate({ wall: (day * DAY) as WallTime, dateOnly: true });
      } catch {
        mark = undefined;
      }
      marks.set(day, mark);
      if (pending(mark)) {
        const done = (m: DayMark | undefined) => {
          if (marks.get(day) !== mark) return;
          marks.set(day, m);
          settled();
        };
        mark.then(done, () => done(undefined));
      }
    }
    return marks.get(day);
  };
  return { of, clear: () => marks.clear() };
}
const dayIn = (input: HTMLInputElement) => (input.value ? Math.floor(input.valueAsNumber / DAY) : undefined);
const dayValue = (day: number): TimeValue => ({ wall: (day * DAY) as WallTime, dateOnly: true });

/**
 * What `limits` refuses, over epoch days: `min` and `max` as days, `blocked` for one day, `reach` for the days an
 * `unbroken` range from a picked day can end on, `frozen` while no pick is taken at all, and `takes` for the two days
 * one pick writes. Read anew on each draw, so the limits may change under a
 * grid that stands.
 */
export function dayLimits(limits: DateGridLimits) {
  const day = (value: TimeValue | undefined) => (value === undefined ? undefined : Math.floor(value.wall / DAY));
  const [min, max] = [day(limits.min), day(limits.max)];
  const frozen = limits.disabled === true || limits.readOnly === true;
  const blocked = (n: number) => (min !== undefined && n < min) || (max !== undefined && n > max) || limits.unavailable?.(dayValue(n)) === true;
  /** The last day from `from` towards `to` that an `unbroken` range can run to; `to` itself for any other range. */
  const reach = (from: number, to: number) => {
    if (limits.unbroken !== true) return to;
    const way = Math.sign(to - from);
    let day = from;
    while (day !== to && !blocked(day + way)) day += way;
    return day;
  };
  return {
    min,
    max,
    frozen,
    blocked,
    reach,
    disabled: limits.disabled === true,
    readOnly: limits.readOnly === true,
    /** Whether a pick that writes `first` and `last` is taken; what lies between has to be free only when `unbroken`. */
    takes: (first: number, last: number) => !frozen && !blocked(first) && !blocked(last) && reach(first, last) === last,
  };
}
/** Everything one grid draws from, whichever host holds it. */
interface GridSpec extends Partial<Omit<DateGridContext, 'range' | 'messages'>> {
  readonly input: HTMLInputElement;
  readonly label: string;
  readonly id: string;
  readonly zone: string;
  /** The end of a range, which makes the grid a range grid; none for a grid of one date. */
  readonly end: HTMLInputElement | undefined;
  /** Months side by side. */
  readonly months: number;
  readonly messages: Required<Omit<TimeEditorMessages, keyof RecurrenceMessages>>;
  /** The grid root's accessible name, or none when the host names it. */
  readonly name: string | undefined;
}

/** What the grid's surroundings decide: a popover that opens and closes, or the page the grid sits in. */
interface GridHost {
  /**
   * In a popover the grid is a modal dialog and marks its Tab stop `autofocus`, which the show moves focus to; in the
   * page it is a group and no draw of its own moves focus.
   */
  readonly popover: boolean;
  /** Whether the grid is on screen, so a `decorate` mark that arrives late draws it again. */
  shown(): boolean;
  /** Ends a pick of `day`: `commit` writes the value into the inputs, says what was picked and fires the events. */
  picked(day: number, commit: () => void): void;
  /** Escape in the grid. `cancel` drops a range's first pick, and is absent while there is none. */
  escaped(event: KeyboardEvent, cancel?: (() => void) | undefined): void;
}

/**
 * The grid itself: its root, its live region, `open` to draw it from its value as a host that opens shows it, `draw`
 * to draw it again in place, `show` to draw it with `focus` as the Tab stop, and `focus` to move focus there.
 */
function buildGrid(spec: GridSpec, host: GridHost) {
  const { input, end, months, label, calendar, locale, calendarSystem, weekStart, weekNumbering, decorate, messages: msgs, zone, id, icons, name } = spec;
  const weekNumbers = spec.weekNumbers !== false;
  const doc = input.ownerDocument;
  const limits = () => dayLimits(spec.limits?.() ?? {});
  const text: DateTextOptions = { ...(locale !== undefined && { locale }), ...(calendarSystem !== undefined && { calendarSystem }) };
  const cells = calendarCells(calendarSystem ?? dateText(text, {}).resolvedOptions().calendar);
  const monthOf = (day: number) => cells.start('month', day);
  const sameMonth = (a: number, b: number) => monthOf(a) === monthOf(b);
  const { addMonths, addYears } = cells;
  const weeks = weekRows(weekStart, weekNumbering);
  const byWeek = spec.unit === 'week' && !end;
  /** The day a pick of `day` writes, and the one the limits are asked about. */
  const taken = (day: number) => (byWeek ? clamp(weeks.week(day).start) : day);
  /**
   * The day ArrowRight moves by: the next day, or in a right-to-left grid, whose rows run from the right, the day
   * before. Read at the key press, since a page can change its direction while the grid stands.
   */
  const ahead = () => (doc.defaultView!.getComputedStyle(dialog).direction === 'rtl' ? -1 : 1);
  const MOVES: Record<string, (day: number, shift: boolean) => number> = {
    ArrowLeft: (n) => n - ahead(),
    ArrowRight: (n) => n + ahead(),
    ArrowUp: (n) => n - 7,
    ArrowDown: (n) => n + 7,
    Home: (n) => weeks.row(n),
    End: (n) => weeks.row(n) + 6,
    PageUp: (n, shift) => (shift ? addYears(n, -1) : addMonths(n, -1)),
    PageDown: (n, shift) => (shift ? addYears(n, 1) : addMonths(n, 1)),
  };
  const fullDate = dateText(text, { dateStyle: 'full' });
  const monthName = dateText(text, { year: 'numeric', month: 'long' });
  const yearName = dateText(text, { year: 'numeric' });
  const longDay = dateText(text, { weekday: 'long' });
  const shortDay = dateText(text, { weekday: 'short' });
  const dayNumber = dateText(text, { day: 'numeric' });

  const el = (tag: string, attrs: Record<string, string> = {}, text = '') => {
    const e = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.textContent = text;
    return e;
  };
  const dialog = el('div', {
    class: 'fs-date-grid',
    role: host.popover ? 'dialog' : 'group',
    ...(host.popover && { 'aria-modal': 'true', id }),
    ...(name !== undefined && { 'aria-label': name }),
  });
  dialog.tabIndex = -1;
  const quiet = { type: 'button', class: 'fs-btn', 'data-variant': 'ghost', 'data-size': 'sm', 'data-icon': '' };
  const prev = el('button', { ...quiet, 'aria-label': msgs.previousMonth });
  const next = el('button', { ...quiet, 'aria-label': msgs.nextMonth });
  prev.append(icon(input, 'chevron-left', icons));
  next.append(icon(input, 'chevron-right', icons));
  const offNote = el('span', { id: `${id}-off`, hidden: '' }, msgs.nonWorking);
  const loadingNote = el('span', { id: `${id}-loading`, hidden: '' }, msgs.loading);
  const markNotes = el('div', { hidden: '' });
  // In a popover, outside it, which hides its content as it closes, so the pick that closes it is still announced.
  const status = el('div', { role: 'status', class: 'fs-date-grid-status' });
  const from = el('span', { id: `${id}-from`, hidden: '' }, msgs.start(label));
  const to = el('span', { id: `${id}-to`, hidden: '' }, msgs.end(label));
  const days = el('tr');
  if (weekNumbers) days.append(el('th', { scope: 'col', class: 'fs-cal-week' }, msgs.weekNumber));
  // Epoch days 3 to 9 are Sunday 1970-01-04 to Saturday 1970-01-10, so the row holding day 9 starts within them.
  const head = weeks.row(9);
  for (let n = head; n < head + 7; n++) days.append(el('th', { scope: 'col', 'aria-label': longDay.format(n * DAY) }, shortDay.format(n * DAY)));
  const grids = el('div', { class: 'fs-date-grid-months' });
  const active = () => activeIn(dialog);
  /** A one-month grid's caption: lists of the shown year's months and of nearby years, in place of the title text. */
  const lists =
    months === 1
      ? ([msgs.showMonth, msgs.showYear].map((name) => {
          const select = el('select', { 'aria-label': name }) as HTMLSelectElement;
          const wrap = el('span', { class: 'fs-date-grid-list' });
          wrap.append(select, icon(input, 'chevron-down', icons));
          return select;
        }) as [HTMLSelectElement, HTMLSelectElement])
      : undefined;
  const monthOnly = dateText(text, { month: 'long' });
  const shown = Array.from({ length: months }, (_, i) => {
    const title = el('h2', { id: `${id}-title${i || ''}`, 'aria-live': 'polite', class: lists ? 'fs-cal-title fs-date-grid-sr' : 'fs-cal-title' });
    const head = el('div', { class: 'fs-date-grid-head fs-cal-head' });
    const caption = el('div', { class: 'fs-cal-caption' });
    if (lists) caption.append(...lists.map((l) => l.parentElement!));
    head.append(...(i === 0 ? [prev] : []), title, ...(lists ? [caption] : []), ...(i === months - 1 ? [next] : []));
    const table = el('table', { role: 'grid', 'aria-labelledby': title.id, class: 'fs-cal-grid' });
    if (end || byWeek) {
      table.setAttribute('aria-multiselectable', 'true');
      if (end) table.setAttribute('aria-keyshortcuts', 'Shift+Enter');
      table.classList.add('fs-date-grid-weeks');
    }
    const thead = el('thead');
    thead.append(days.cloneNode(true));
    const body = el('tbody');
    table.append(thead, body);
    const month = el('div');
    month.append(head, table);
    grids.append(month);
    return { title, body };
  });
  const outline = { type: 'button', class: 'fs-btn', 'data-variant': 'outline', 'data-size': 'xs' };
  const monthPick = el('button', outline);
  const yearPick = el('button', outline);
  const foot = el('div', { class: 'fs-date-grid-head' });
  foot.append(monthPick, yearPick);
  dialog.append(grids, foot, ...(end ? [from, to] : []), offNote, loadingNote, markNotes, ...(host.popover ? [] : [status]));

  const today = () => Math.floor(toWall(Date.now() as Instant, zone) / DAY);
  const selected = () => dayIn(input);
  /** The grid's one Tab stop in the month of `day`: the selected day there, else today there, else the 1st. */
  const stop = (day: number) => {
    const sel = anchor ?? selected();
    if (sel !== undefined && sameMonth(sel, day)) return sel;
    return sameMonth(today(), day) ? today() : monthOf(day);
  };
  /**
   * The day a grid opens on: the selected one, else today, brought inside the limits so that a grid whose days are all
   * years away does not open on a month of refused days. A value outside them still shows its own month.
   */
  const start = () => {
    const sel = selected();
    if (sel !== undefined) return stop(sel);
    const { min, max } = limits();
    const inside = (day: number) => Math.min(Math.max(day, min ?? FIRST_DAY), max ?? LAST_DAY);
    return inside(stop(inside(today())));
  };
  /** The first and last selected day: the start picked while the end is to pick, else the start to the end. */
  const span = () => {
    const first = anchor ?? selected();
    if (byWeek) return first === undefined ? undefined : { first: taken(first), last: weeks.week(first).start + 6, ends: true };
    const last = end && anchor === undefined ? dayIn(end) : undefined;
    return first === undefined ? undefined : { first, last: last ?? first, ends: !!end && last !== undefined };
  };
  /** The value in the inputs, to tell a write from outside from a draw that leaves it as it is. */
  const value = () => `${selected()}/${end && dayIn(end)}`;
  /**
   * Whether the grid refuses a day from `first` to `last`: what the limits block, and past where an `unbroken` range from
   * the day already marked can run.
   */
  const refusal = (limit: ReturnType<typeof dayLimits>, first: number, last: number) => {
    const low = anchor !== undefined && first < anchor ? limit.reach(anchor, first) : -Infinity;
    const high = anchor !== undefined && last > anchor ? limit.reach(anchor, last) : Infinity;
    return (day: number) => day < low || day > high || limit.blocked(taken(day));
  };
  /**
   * What a draw reads besides the months: an update that changes none of it leaves the grid as it stands. `unavailable`
   * is compared by its answers for the days shown, since an app may write it inline or load what it answers from.
   */
  const reads = (): readonly unknown[] => {
    const limit = limits();
    const [first, last] = [view, cells.end('month', lastShown()) - 1];
    const refused = refusal(limit, first, last);
    const days = Array.from({ length: last - first + 1 }, (_, i) => (refused(first + i) ? 1 : 0)).join('');
    return [value(), limit.min, limit.max, days, limit.disabled, limit.readOnly];
  };

  /** What the year list last held, so a redraw of the same years leaves it alone. */
  let yearShape = '';
  /** The 1st of the first month shown. */
  let view = 0;
  /** The day the first of a range's two picks marked, until the second. */
  let anchor: number | undefined;
  let focused = 0;
  /** What the last draw read. */
  let drawn: readonly unknown[] = [];
  const marks =
    decorate &&
    dayMarks(decorate, () => {
      if (host.shown()) render(focused, grids.contains(active()));
    });
  const lastShown = () => addMonths(view, months - 1);
  /** The latest first month, whose months end with the month of 9999-12-31. */
  const lastView = addMonths(monthOf(LAST_DAY), 1 - months);
  const mark = (el: Element, on: boolean) => (on ? el.setAttribute('aria-disabled', 'true') : el.removeAttribute('aria-disabled'));
  /**
   * Draws the months from `view`, moved the least to show `focus`, with `focus` as the Tab stop, and moves focus there
   * when `move`.
   */
  function render(focus: number, move: boolean) {
    focused = focus;
    if (focus < view) view = monthOf(focus);
    else if (focus >= addMonths(lastShown(), 1)) view = monthOf(addMonths(focus, 1 - months));
    view = Math.min(view, lastView);
    drawn = reads();
    const now = today();
    const sel = span();
    const limit = limits();
    const refuses = refusal(limit, view, cells.end('month', lastShown()) - 1);
    // Focus waits on the dialog while the focused day is replaced, or its loss would close the popover.
    if (move) dialog.focus();
    markNotes.replaceChildren();
    let loading = false;
    shown.forEach(({ title, body }, i) => {
      const first = monthOf(addMonths(view, i));
      const last = cells.end('month', first) - 1;
      const month = monthName.format(first * DAY);
      // A live region speaks on each write, so only a new month is written.
      if (title.textContent !== month) title.textContent = month;
      const rows: HTMLElement[] = [];
      for (let week = weeks.row(first); week <= last; week += 7) {
        const row = el('tr');
        if (weekNumbers) {
          // The numbered week holding the row's fourth day holds at least 4 of its 7 days.
          const { start, number } = weeks.week(week + 3);
          row.append(el('th', { scope: 'row', class: 'fs-cal-week', 'aria-label': msgs.week(number), 'data-week': String(start) }, String(number)));
        }
        for (let n = week; n < week + 7; n++) {
          const cell = el('td');
          if (n >= first && n <= last) {
            cell.append(el('span', { class: 'fs-day' }, dayNumber.formatToParts(n * DAY).find((p) => p.type === 'day')!.value));
            cell.dataset.day = String(n);
            cell.setAttribute('aria-label', fullDate.format(n * DAY));
            cell.tabIndex = n === focus ? 0 : -1;
            if (host.popover) cell.autofocus = n === focus;
            if (sel && n >= sel.first && n <= sel.last) {
              cell.setAttribute('aria-selected', 'true');
              // A span of days draws as a band with filled ends; one day alone as a filled day.
              if (sel.last > sel.first || sel.ends) cell.classList.add('in-range', ...(n === sel.first ? ['is-start'] : []), ...(n === sel.last ? ['is-end'] : []));
              else cell.classList.add('is-selected');
            }
            if (n === now) {
              cell.setAttribute('aria-current', 'date');
              cell.classList.add('is-today');
            }
            const off = calendar && !calendar.dayHours(n).length;
            if (off) cell.classList.add('fs-off');
            // A day the limits refuse is marked; with the whole grid off, every day reads as disabled.
            const refused = refuses(n);
            if (refused) cell.classList.add('is-disabled');
            mark(cell, refused || limit.disabled);
            const mk = marks?.of(n);
            let markNote = '';
            if (pending(mk)) loading = true;
            else if (mk) {
              cell.classList.add(...(mk.className?.split(/\s+/).filter(Boolean) ?? []));
              if (mk.label) {
                markNote = `${id}-mark${n}`;
                markNotes.append(el('span', { id: markNote }, mk.label));
              }
            }
            const notes = [end && n === sel?.first && from.id, end && sel?.ends && n === sel.last && to.id, off && offNote.id, markNote, pending(mk) && loadingNote.id].filter(Boolean);
            if (notes.length) cell.setAttribute('aria-describedby', notes.join(' '));
          }
          row.append(cell);
        }
        rows.push(row);
      }
      body.replaceChildren(...rows);
    });
    for (const { body } of shown) {
      const table = body.parentElement!;
      if (loading) table.setAttribute('aria-busy', 'true');
      else table.removeAttribute('aria-busy');
      if (limit.readOnly) table.setAttribute('aria-readonly', 'true');
      else table.removeAttribute('aria-readonly');
    }
    // The month buttons stop where the limits do: the first day shown is at or before `min`, the last at or after `max`.
    mark(prev, limit.min !== undefined && view <= limit.min);
    mark(next, limit.max !== undefined && cells.end('month', lastShown()) - 1 >= limit.max);
    if (lists) {
      const [monthList, yearList] = lists;
      const option = (day: number, label: string) => Object.assign(el('option', { value: String(day) }, label) as HTMLOptionElement, { selected: day === view });
      const own: HTMLOptionElement[] = [];
      for (let m = cells.start('year', view); m < cells.end('year', view); m = cells.end('month', m)) own.push(option(m, monthOnly.format(m * DAY)));
      monthList.replaceChildren(...own);
      // Fifty years either side, so a year a lifetime away is one step, and of those only the years the limits allow.
      const near = [...new Set(Array.from({ length: 101 }, (_, k) => monthOf(clamp(addYears(view, k - 50)))))].filter(
        (m) =>
          m === view ||
          ((limit.min === undefined || cells.end('year', m) - 1 >= limit.min) && (limit.max === undefined || cells.start('year', m) <= limit.max)),
      );
      // The list is long and the same for every day of a year: it is written again only when the years or the pick change.
      const shape = `${near[0]}/${near.at(-1)}/${near.length}/${view}`;
      if (shape !== yearShape) {
        yearShape = shape;
        yearList.replaceChildren(...near.map((m) => option(m, yearName.format(m * DAY))));
      }
    }
    // The visible text says what a pick takes, the whole month or year, not only which: the caption already names it.
    monthPick.textContent = msgs.pickMonth(monthName.format(focus * DAY));
    monthPick.setAttribute('aria-label', monthPick.textContent);
    yearPick.textContent = msgs.pickYear(yearName.format(focus * DAY));
    yearPick.setAttribute('aria-label', yearPick.textContent);
    if (move) (grids.querySelector('[tabindex="0"]') as HTMLElement).focus();
    hint(focused);
  }
  /**
   * Paints the days a second pick would take, between the day already marked and the day under the pointer or the
   * focus, or the week a pick there would take. A hint, not a selection: it writes no ARIA and no status, and it moves class names rather than redraw.
   */
  function hint(to: number | undefined) {
    const start = byWeek && to !== undefined ? weeks.week(to).start : anchor;
    const last = byWeek && start !== undefined ? start + 6 : to;
    for (const cell of grids.querySelectorAll<HTMLElement>('td[data-day]')) {
      const day = Number(cell.dataset.day);
      cell.classList.toggle('is-ahead', start !== undefined && last !== undefined && day >= Math.min(start, last) && day <= Math.max(start, last));
    }
  }

  const timeOf = (of: HTMLInputElement | undefined) => (of && of.type !== 'date' && of.value ? ((of.valueAsNumber % DAY) + DAY) % DAY : undefined);
  /** Writes `day` into `to`, at its time of day, else at `other`'s, else at 00:00. */
  const write = (to: HTMLInputElement, day: number, other?: HTMLInputElement) => {
    to.valueAsNumber = day * DAY + (timeOf(to) ?? timeOf(other) ?? 0);
  };
  const pick = (day: number) => {
    const limit = limits();
    if (limit.frozen || refusal(limit, day, day)(day)) return;
    if (end && anchor === undefined) {
      anchor = day;
      status.textContent = msgs.pickEnd;
      render(day, true);
      return;
    }
    const first = anchor === undefined ? day : Math.min(anchor, day);
    const last = anchor === undefined ? day : Math.max(anchor, day);
    anchor = undefined;
    host.picked(day, () => {
      if (!end) {
        const start = taken(day);
        write(input, start);
        status.textContent = byWeek ? msgs.pickedRange(fullDate.format(start * DAY), fullDate.format(clamp(weeks.week(day).start + 6) * DAY)) : msgs.picked(fullDate.format(day * DAY));
        fire(input);
        return;
      }
      write(input, first, end);
      write(end, last, input);
      status.textContent = msgs.pickedRange(fullDate.format(first * DAY), fullDate.format(last * DAY));
      fire(input);
      fire(end);
    });
  };

  /** Picks the days `first` to `last` as the range, or `first` alone in a single date grid. */
  const pickSpan = (first: number, last: number) => {
    if (!end) return pick(first);
    if (!limits().takes(first, last)) return;
    anchor = first;
    pick(last);
  };
  /** Picks the numbered week from `start`, all seven days whichever month or row shows them, as the range. */
  const pickWeek = (start: number) => pickSpan(clamp(start), clamp(start + 6));
  monthPick.addEventListener('click', () => pickSpan(monthOf(focused), cells.end('month', focused) - 1));
  yearPick.addEventListener('click', () => pickSpan(cells.start('year', focused), cells.end('year', focused) - 1));

  // What takes focus scrolls into a popover lower than the grid: Firefox does not for autofocus or Tab there.
  dialog.addEventListener('focusin', (e) => (e.target as HTMLElement).scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  dialog.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    host.escaped(
      e,
      anchor === undefined
        ? undefined
        : () => {
            anchor = undefined;
            render(focused, grids.contains(active()));
          },
    );
  });
  grids.addEventListener('keydown', (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('td[data-day]');
    if (!cell) return;
    const day = Number(cell.dataset.day);
    const move = MOVES[e.key];
    if (move) render(clamp(move(day, e.shiftKey)), true);
    else if (end && e.shiftKey && e.key === 'Enter') pickWeek(weeks.week(day).start);
    else if (e.key === 'Enter' || e.key === ' ') pick(day);
    else return;
    // A move replaces the focused cell, so an enclosing grid cell editor would no longer see the key as its own.
    e.preventDefault();
    e.stopPropagation();
  });
  grids.addEventListener('pointerover', (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('td[data-day]');
    if (cell) hint(Number(cell.dataset.day));
  });
  // The pointer leaving puts the hint back on the day the keys are on.
  grids.addEventListener('pointerleave', () => hint(focused));
  grids.addEventListener('click', (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('td[data-day]');
    if (cell) pick(Number(cell.dataset.day));
    const week = (e.target as HTMLElement).closest<HTMLElement>('th[data-week]');
    if (week && end) pickWeek(Number(week.dataset.week));
    else if (week && byWeek) pick(clamp(Number(week.dataset.week)));
  });
  /** Shows the months from `by` months later, keeping the Tab stop when it stays in view. */
  const page = (by: number) => {
    if ((by < 0 ? prev : next).getAttribute('aria-disabled') === 'true') return;
    view = Math.min(addMonths(view, by), lastView);
    render(focused >= view && focused < addMonths(lastShown(), 1) ? focused : stop(by > 0 ? view : lastShown()), false);
  };
  for (const list of lists ?? []) {
    list.addEventListener('change', () => {
      // The redraw drops a focused day, which would close the popover: focus goes to the list that moves the view first.
      list.focus();
      view = Math.min(monthOf(Number(list.value)), lastView);
      render(stop(view), false);
    });
  }
  prev.addEventListener('click', () => page(-1));
  next.addEventListener('click', () => page(1));
  return {
    dialog,
    status,
    active,
    /** Draws the grid from its value, as a host that opens shows it: nothing picked, the months on the value's. */
    open() {
      anchor = undefined;
      status.textContent = '';
      marks?.clear();
      view = monthOf(start());
      render(start(), false);
    },
    /**
     * Draws it again where it stands, and not at all when nothing it reads has changed: the months stay, the Tab stop
     * follows a value written from outside, and focus that was on the day being replaced goes back to the Tab stop.
     */
    draw() {
      const now = reads();
      if (now.every((read, i) => read === drawn[i])) return;
      render(now[0] === drawn[0] ? focused : (selected() ?? focused), grids.contains(active()));
    },
    /** Draws it with `day` as the Tab stop, moving focus there when `move`. */
    show: render,
    focus: () => (grids.querySelector('[tabindex="0"]') as HTMLElement | null)?.focus(),
  };
}

/**
 * The WAI-ARIA date picker dialog for a date or date-and-time input: a button and Alt+ArrowDown on the input
 * open a grid of the month, the arrow keys, Home, End, PageUp and PageDown (with Shift a year) move the focused day
 * across months, Enter, Space or a click picks it and Escape closes without a change, focus back on the input. A pick
 * writes the date into the input, keeping a date-and-time input's time of day, fires `input` and `change` as typing
 * does, and announces `messages.picked` in a status region after the popover. ArrowDown alone stays the native input's
 * section step, and the input keeps its native role, which a date input may not replace with `combobox`. Days with no
 * working time in `calendar`, the days the Gantt shades, carry `messages.nonWorking` as their description.
 * Its text is `locale`'s and its months, month text, day numbers and month and year picks are `calendarSystem`'s, else
 * the locale's default calendar; PageUp and PageDown move by that calendar's months and years. With `range`, the grid shows
 * `range.months` months from the start's, the keys move across them, and the second pick writes both ends at once, so
 * the range reports one change, announcing `messages.pickEnd` after the first pick and `messages.pickedRange` after
 * the second; a date-only end is the last day of the range, inclusive. Rows start on `weekStart`, Sunday by default,
 * and Home and End go to the row's first and last day. Each row starts with the number of the week `weekNumbering`
 * (ISO 8601 by default) starts in it, the week holding the row's last day: with Sunday rows and ISO weeks the week of
 * its Monday, so its Sunday is the last day of the week before, unless `weekNumbers` is false, which leaves the column
 * out. In a range grid a click on the number picks that week,
 * its seven days whichever rows show them, and Shift+Enter on a day picks the week holding that day, as the range.
 * With `decorate`, each day's mark adds its class and description, and a
 * mark still loading describes the day as `messages.loading` with the grid busy. Two buttons under the
 * grid pick the focused day's month or year: in a range grid as the range, its first to its last day, else as its first
 * day. There is no month-only value; the pick is the date-only days it names. `limits` refuses days and picks as
 * `createInlineDateGrid` does, and `watchLimits` hands the host the function that draws them again while the grid is open.
 */
export const dateGrid: DateGrid = (context) => {
  const { input, label, messages: msgs, id, range, icons } = context;
  const doc = input.ownerDocument;
  for (const css of [ICON_STYLE, BASE_CSS, SURFACE_CSS, CALENDAR_CSS, STYLE, PICKER_STYLE]) adoptStyle(input, css);
  const name = range ? msgs.pickRange(label) : msgs.pickDate(label);
  const { button, popup, body } = popover(doc, range ? undefined : input, () => icon(input, 'chevron-down', icons), 'grid', name, 'dialog', id, () => grid.open());
  /** Where focus goes back to when the grid closes: the input that opened it. */
  let back = input;
  /** Closes the grid, focus back on the input: on its first section after a pick, else on the section it left. */
  const close = (picked = false) => {
    // A hide while the grid has focus returns it to what had it at the show, the section Alt+ArrowDown was pressed in;
    // focus moved out first, from outside the input, lands on the first section.
    if (picked) back.focus();
    popup.hidePopover();
    back.focus();
  };
  const grid = buildGrid(
    { ...context, end: range?.end, months: range?.months ?? 1, name },
    {
      popover: true,
      shown: () => popup.matches(':popover-open'),
      picked: (_day, commit) => {
        close(true);
        commit();
      },
      escaped: (e) => {
        // Handled here, so an enclosing cell or dialog editor does not take the Escape as its own cancel.
        e.preventDefault();
        e.stopPropagation();
        close();
      },
    },
  );
  body.append(grid.dialog);
  context.watchLimits?.(() => {
    if (popup.matches(':popover-open')) grid.draw();
  });
  for (const opener of range ? [input, range.end] : [input]) {
    opener.addEventListener('keydown', (e) => {
      if (e.altKey && e.key === 'ArrowDown' && !popup.matches(':popover-open')) {
        e.preventDefault();
        back = opener;
        popup.showPopover();
      }
    });
  }
  // A show without the button, by Alt+ArrowDown, still puts focus on the Tab stop.
  popup.addEventListener('toggle', (e) => {
    if ((e as ToggleEvent).newState === 'closed') back = input;
    else if (!popup.contains(grid.active())) grid.focus();
  });
  return [button, popup, grid.status];
};

/** What `createInlineDateGrid` takes. Only `input` and `label` have no default. */
export interface InlineDateGridOptions
  extends DateGridLimits,
    Partial<Pick<DateGridContext, 'calendar' | 'locale' | 'calendarSystem' | 'weekStart' | 'weekNumbering' | 'weekNumbers' | 'unit' | 'decorate' | 'zone' | 'id' | 'icons'>> {
  /**
   * The value store, a date or date-and-time input, whose `valueAsNumber` a pick writes before firing `input` and
   * `change` so that they bubble. The grid never moves focus to it, so an app that shows the grid alone hides it and
   * reads the value from it, and one in a form lets it carry the name.
   */
  readonly input: HTMLInputElement;
  /** The grid's accessible name. The app puts `id` and `aria-describedby` on `element` itself. */
  readonly label: string;
  /** With it the grid picks a range: `input` holds its start and this its end, the last day included. */
  readonly end?: HTMLInputElement | undefined;
  /** Months side by side. Default 1. */
  readonly months?: number | undefined;
  /** Texts over `DEFAULT_MESSAGES`. */
  readonly messages?: Partial<TimeEditorMessages> | undefined;
}

/** A date grid drawn in the page, from `createInlineDateGrid`. */
export interface InlineDateGrid {
  /** The grid's root, a `group` named `label`: the app puts its `id` and `aria-describedby` here. */
  readonly element: HTMLElement;
  /**
   * Draws the value in the inputs and `limits`, or the limits last given, again, and does nothing at all when neither
   * has changed. The months in view stay, except that a value written from outside brings its own month into view.
   * Focus does not move, beyond going back to the Tab stop when the day holding it is redrawn. What only a new grid
   * can show (`months`, `end`, `weekStart`, the calendar and the texts) is not read again.
   */
  update(limits?: DateGridLimits): void;
  /** Moves focus to the grid's one Tab stop. */
  focus(): void;
  /** Takes the grid out of the page. */
  destroy(): void;
}

let serial = 0;

/**
 * The same date grid as `dateGrid` drawn straight in the page, for a calendar that is always open: one `group` element
 * named `label`, with the same months, keys, text, week numbers, `decorate` marks and screen reader wording, and the
 * same `input` as its value store. It is a `group`, not a modal dialog, and no draw of its own moves focus: the first
 * draw and every `update` leave focus where it is, and only a key or a pick made with focus inside the grid moves it.
 * A pick keeps the months in view and leaves focus on the day picked, for a range the one picked second, where the
 * popover's grid would close and go back to its input. Escape drops a range's first pick and stops there; with none to
 * drop the key is left to the page, so a dialog around the grid still takes it. `limits` refuses days and picks: a day
 * outside `min` or `max` or named by `unavailable` is `aria-disabled` with the `is-disabled` class and takes no click,
 * Enter or Space, while the keys still move over it; the month buttons are `aria-disabled` and do nothing once the
 * first day shown is at or before `min` or the last at or after `max`; a week, month or year pick needs its own first
 * and last day free, a range running over a refused day in between unless it is `unbroken`; `disabled` marks every day and `readOnly` marks
 * each month `aria-readonly`, and both take no pick at all.
 */
export function createInlineDateGrid(container: HTMLElement, options: InlineDateGridOptions): InlineDateGrid {
  const doc = container.ownerDocument;
  adoptStyle(doc.documentElement, TOKENS_CSS);
  for (const css of [ICON_STYLE, BASE_CSS, SURFACE_CSS, CALENDAR_CSS, STYLE]) adoptStyle(container, css);
  let limits: DateGridLimits = options;
  let live = true;
  const grid = buildGrid(
    {
      ...options,
      end: options.end,
      months: options.months ?? 1,
      messages: { ...DEFAULT_MESSAGES, ...options.messages },
      zone: options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      id: options.id ?? `fs-date-grid${++serial}`,
      name: options.label,
      limits: () => limits,
    },
    {
      popover: false,
      shown: () => live,
      picked: (day, commit) => {
        // A pick made with a key or on a day cell keeps focus on the day picked; one made from outside leaves it there.
        const inside = grid.dialog.contains(grid.active());
        commit();
        grid.show(day, inside);
      },
      escaped: (e, cancel) => {
        if (!cancel) return;
        cancel();
        e.preventDefault();
        e.stopPropagation();
      },
    },
  );
  container.append(grid.dialog);
  grid.open();
  return {
    element: grid.dialog,
    update(next) {
      limits = next ?? limits;
      grid.draw();
    },
    focus: grid.focus,
    destroy() {
      live = false;
      grid.dialog.remove();
    },
  };
}
