import { parseRule, toWall, type Frequency, type Instant, type Weekday } from '@flowact/recurrence';
import type { WorkCalendar } from '@flowact/scheduling';
import { instantIn, zonesDiffer, type DateTextOptions, type TimeValue, type WallTime } from '@flowact/time';
import { formatDuration, hoursAndMinutes, MAX_MINUTES, parseDuration, type DurationBasis } from './duration.ts';
import type { DateGrid, DayDecorator, WeekNumbering } from './date-grid.ts';
import { DEFAULT_MESSAGES, type TimeEditorMessages } from './messages.ts';
import { RECURRENCE_MESSAGES, type RecurrenceMessages } from './recurrence-messages.ts';
import { offsetAt, resolve } from './offset.ts';
import { fire, group, PICKER_STYLE, shortcutPicker } from './picker.ts';
import { timePicker, type TimePicker } from './time-picker.ts';
import { asKind, between, endBeforeStart, readRange, type TimeRange } from './range.ts';
import type { SegmentedInput } from './segments.ts';
import { beforeStart, draftOf, exceptionAt, keptParts, MONTH_DAYS, NTHS, readRecurrence, startOf, WEEKDAYS, type EndChoice, type MonthlyPattern, type Nth, type RecurrenceValue, type Series } from './recurrence.ts';
import { BASE_CSS, FIELD_CSS, MENU_CSS, SURFACE_CSS, TOKENS_CSS, adoptStyle } from '@flowact/ui-css';
import { icon, ICON_STYLE, type DrawnIcon, type IconMap } from './icons.ts';

/** A named value the shortcut list offers, such as Today, End of week or Next Monday 9:00. */
export interface TimeShortcut<T> {
  readonly label: string;
  /** The value, worked out at each pick from `now`: the wall clock now in the display zone, to the minute. */
  readonly value: (now: WallTime) => T;
}

export interface TimeEditorOptions {
  /** Accessible name of the input. */
  readonly label: string;
  /** The value to start from, as a `TimeField` reads it in `zone`; null for empty. */
  readonly value: TimeValue | null;
  /** Whether an empty value takes a date only; pass the field's `dateOnly`. A set value decides by its own `dateOnly`. */
  readonly dateOnly?: boolean | undefined;
  /** IANA display zone the value's wall clock is in, shown next to a timed input. Default: the runtime zone. */
  readonly zone?: string;
  /**
   * The value's original zone, the IANA zone its record keeps the wall clock in: the field's `zone(record)`. A zoned
   * input shows it with `messages.recordZone` after the display zone when it is another zone. Default: none.
   */
  readonly recordZone?: string | undefined;
  /**
   * Shows the value without taking input: the inputs are native `readonly`, so they stay focusable (except a date or time
   * input in Firefox, which takes no focus when read-only) and screen readers read the value and its texts, while keys,
   * paste and the picker change nothing and `onChange` is never called.
   */
  readonly readOnly?: boolean | undefined;
  /**
   * Set when the field holds a floating wall time that no zone moves, such as `isoLocalDateTime` without a record zone
   * or an iCalendar DATE-TIME without TZID or Z: 'date-time' for a date and time, 'time' for a time of day with `wall`
   * counted from 00:00 of 1970-01-01. The input shows `messages.floating` in place of the zone and offset. A date-only
   * value still takes a date input.
   */
  readonly floating?: 'date-time' | 'time' | undefined;
  /**
   * Seconds the arrow keys step a time by, as the native `step` of a time input: 900 for quarter hours, counted from
   * 00:00. A value off the step, read or typed, is kept as it is and not marked; an arrow key in the
   * section the step counts in moves it onto the step. A date input takes no step. Default: one minute.
   */
  readonly step?: number | undefined;
  /**
   * Adds a button after a timed input that opens a picker of the time of day: 'list' for the times at `step` (every 30
   * minutes without one), 'clock' for a clock face whose hands move by it. A pick sets the time of day on the date the
   * input shows, as typing it would. A read-only or date input takes none. Default: none, the native input alone.
   */
  readonly picker?: TimePicker | undefined;
  /**
   * Adds a button after a date or date-and-time input that opens a date grid: pass `dateGrid` from this package. A
   * pick sets the date, keeping the time of day, as typing it would; `calendar` marks its days off. A read-only or time
   * input takes none. Default: none, so the grid's code is left out of a bundle that does not import it.
   */
  readonly dateGrid?: DateGrid | undefined;
  /**
   * With `dateGrid`, called with each day the grid shows, a date-only value, once a day each time it opens; a mark's
   * `className` goes on the day's cell and its `label` into the day's description. A promise shows the day as
   * `messages.loading` and the grid as busy until it settles; a rejected one leaves the day unmarked. Default: none.
   */
  readonly decorate?: DayDecorator | undefined;
  /**
   * Replaces the browser's own date and time text with sections of this package's own: pass `segmentedInput`. They
   * follow `locale`, `hourCycle` and `calendarSystem`, so every browser shows the same text and takes the same keys,
   * while the native input stays as the hidden value store with its validity, its form and its own picker. A calendar
   * Intl does not write as numbers keeps the browser's input. Default: none, the browser's own, so the sections' code
   * is left out of a bundle that does not import them.
   */
  readonly segmentedInput?: SegmentedInput | undefined;
  /**
   * Replaces some of the editor's icons (picker buttons `calendar`, `clock`, `chevron-down`, date grid `chevron-left`
   * and `chevron-right`, exception `x`) with SVG path data or markup. Other icons follow the preset's icon set.
   */
  readonly icons?: IconMap | undefined;
  /**
   * Adds a button after the input that opens a list of these shortcuts by label. A pick sets the value the shortcut
   * gives as typing it would, in the input's kind by the suite's end rule: a date input takes the date of a time, a
   * timed input the 00:00 of a date, a time input the time of day. Null empties the input. A read-only editor takes
   * none. Default: none.
   */
  readonly shortcuts?: readonly TimeShortcut<TimeValue | null>[] | undefined;
  /**
   * The work calendar whose days off the Gantt shades: an entered date with no working time in it shows
   * `messages.nonWorking`. Default: none.
   */
  readonly calendar?: WorkCalendar | undefined;
  /** BCP 47 locale of the date grid's month, year, weekday and date text, and of the time picker's times. Default: the runtime's. */
  readonly locale?: string | undefined;
  /**
   * 12- or 24-hour times in the time picker. On a 12-hour cycle the clock's hour hand turns within the morning or the
   * afternoon and an AM/PM control switches between them. The native input's own time text stays the browser's.
   * Values do not change with it. Default: the cycle of `locale`.
   */
  readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']> | undefined;
  /**
   * `Intl` calendar id, such as `persian`, of the date grid's text and months: the grid shows a month of this calendar
   * and its month and year picks are this calendar's. Values stay Gregorian. An id Intl does not know throws RangeError
   * when a grid is made. Default: the default calendar of `locale`, so `fa-IR` shows Persian months.
   */
  readonly calendarSystem?: string | undefined;
  /**
   * First day of the date grid's rows, 0 Sunday to 6 Saturday, the number `@flowact/data` `bucketStart` and
   * `@flowact/timeline` take. Home and End go to the row's ends. Any other number throws RangeError when a grid is
   * made. Default: 1, Monday, as the other views start their weeks.
   */
  readonly weekStart?: number | undefined;
  /**
   * How the date grid numbers weeks: a week starts on `firstDay` (0 Sunday to 6 Saturday) and week 1 of a year is the
   * first with at least `minimalDays` (1 to 7) of its days in it. Each row shows the week that starts in it, and a week
   * pick takes that week, so with `firstDay` equal to `weekStart` each number names its row. The suite reads no locale
   * data; pass the rule, from `Intl.Locale` week info or elsewhere. Numbers outside those ranges throw RangeError when a
   * grid is made. Default: ISO 8601, `{ firstDay: 1, minimalDays: 4 }`.
   */
  readonly weekNumbering?: WeekNumbering | undefined;
  readonly messages?: Partial<TimeEditorMessages>;
  /**
   * Called after an edit with the entered value, as `read()` gives it, when it is complete and differs from the value
   * last reported, `value` at first. Framework wrappers bind their value to it. The editor never sets its own value; to
   * show another, create a new editor.
   */
  readonly onChange?: ((value: TimeValue | null) => void) | undefined;
}

export interface TimeEditor {
  /** The editor's root element, appended to the container. */
  readonly element: HTMLElement;
  /**
   * The entered value: date-only values keep `dateOnly` and no time, timed values are wall clock in the display zone,
   * floating ones the wall clock as entered.
   * Null when emptied, undefined while partly entered, past 9999-12-31 or before 0001-01-01, for a zoned value in the
   * display zone or in UTC. Write it with the field's `write` to keep the record's notation.
   */
  read(): TimeValue | null | undefined;
  focus(): void;
  /** Removes the element. */
  destroy(): void;
}

/**
 * The value to write in place of `was` (the value the editor started from): `value`, an editor's `read()`, when it is
 * complete and differs; undefined otherwise. Takes a `TimeValue`, a duration in minutes, a recurrence, which differs
 * when its rule text or its set of exceptions does, or a range, which differs when either end does. An instant notation such as `isoDateTime` would rewrite an
 * unchanged value with the display zone offset, and `workUnits` an unchanged `1.5h` as `1h 30m`, so a caller writes
 * only what this returns.
 */
export function changedValue<T extends TimeValue | number | RecurrenceValue | TimeRange>(value: T | null | undefined, was: T | null): T | null | undefined {
  return value === undefined || same(value, was) ? undefined : value;
}

/** A value one of the editors reads. */
type Value = TimeValue | number | RecurrenceValue | TimeRange;

function same(a: Value | null, b: Value | null): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if ('wall' in a) return 'wall' in b && a.wall === b.wall && a.dateOnly === b.dateOnly;
  if ('start' in a) return 'start' in b && same(a.start, b.start) && same(a.end, b.end);
  return 'rrule' in b && a.rrule === b.rrule && a.exdate.length === b.exdate.length && a.exdate.every((x) => b.exdate.includes(x));
}

/**
 * The editor's own rules over the `@flowact/ui-css` primitives: the input group of one value
 * or a range (lead icon, value cells, clear, separator, picker toggles), its help lines, and the recurrence rows. The
 * native date and time input stays as the keyboard field inside the group.
 */
const STYLE =
  '.fs-time-editor,.fs-time-range,.fs-recurrence{font-family:var(--fs-font);font-variant-numeric:var(--fs-numeric);letter-spacing:var(--fs-letter-spacing)}' +
  '.fs-time-editor,.fs-time-range{display:inline-grid;grid-template-columns:minmax(0,auto);justify-items:start;gap:4px;max-width:100%;vertical-align:middle}' +
  // A host hides a help line with `hidden` (Grid, in favor of its own message): over the help class's display.
  ':is(.fs-time-editor,.fs-time-range) [hidden]{display:none}' +
  '.fs-time-field{width:auto;max-width:100%;gap:6px}' +
  '.fs-time-field.is-readonly{background:var(--fs-muted);box-shadow:none}' +
  '.fs-time-field:has([aria-invalid=true]){border-color:var(--fs-danger);--_focus:0 0 #0000;--_shadow:var(--fs-field-invalid)}' +
  '.fs-time-field input{font-weight:500}' +
  // The browser's own picker indicator gives way to the group's one toggle, which opens the native picker when the
  // editor has none of its own (the pseudo-element of Chrome, Edge and WebKit; Firefox's own button has none).
  '.fs-time-field input::-webkit-calendar-picker-indicator{display:none}' +
  '.fs-time-field>.fs-btn:last-of-type{margin-inline-end:calc(4px - var(--fs-field-pad) / 2)}' +
  '.fs-time-field>.fs-btn{--_fg:var(--fs-muted-fg)}' +
  '.fs-time-field>.fs-btn:hover{--_fg:var(--fs-fg)}' +
  '.fs-time-field>.fs-time-picker-button[aria-expanded=true]{--_bg:var(--fs-primary-subtle,color-mix(in oklab,var(--fs-primary) 14%,var(--fs-bg)));--_fg:var(--fs-on-primary-subtle,var(--fs-accent))}' +
  '.fs-time-field>.fs-btn[hidden]{display:none}' +
  // A range: start cell, arrow and end cell, each as wide as its value; the arrow and end move to a new line when narrow.
  '.fs-time-range-field{flex-wrap:wrap;height:auto;min-height:var(--fs-control-md);padding-block:2px}' +
  '.fs-time-ends{display:flex;flex-wrap:wrap;align-items:center;gap:0 6px;flex:1 1 0%;min-width:0}' +
  '.fs-time-end,.fs-time-range .fs-time-editor{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%}' +
  '.fs-time-ends input{flex:0 1 auto;height:calc(var(--fs-control-md) - 8px)}' +
  '.fs-time-arrow{color:var(--fs-muted-fg)}' +
  '.fs-time-help{display:grid;gap:2px}.fs-time-help:not(:has(:not(:empty))){display:none}.fs-time-help>.is-same{display:none}' +
  ':is(.fs-time-editor,.fs-time-help,.fs-recurrence)>.fs-help:empty,.fs-recurrence .fs-help:empty{display:none}' +
  '.fs-help.is-error{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}';
/** The recurrence rows, for the recurrence editor alone. */
const RECURRENCE_STYLE =
  // Recurrence: one row per part, label above its control; fieldsets keep no frame of their own.
  '.fs-recurrence{display:grid;justify-items:start;gap:12px;min-width:0;border:0;margin:0;padding:0}' +
  '.fs-recurrence [hidden]{display:none}' +
  '.fs-recurrence fieldset{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0;border:0;margin:0;padding:0}' +
  '.fs-recurrence legend{float:left;width:100%;margin-bottom:6px;padding:0;font-size:var(--fs-label-size);font-weight:var(--fs-label-weight);color:var(--fs-fg)}' +
  '.fs-recurrence>legend{margin-bottom:0;font-size:15px;font-weight:600}' +
  '.fs-recurrence fieldset>.fs-help{flex-basis:100%}' +
  '.fs-recurrence-row:not([hidden]){display:grid;justify-items:start;gap:6px}' +
  '.fs-recurrence-row>.fs-field{min-width:160px}.fs-recurrence-row>.fs-field:has(select){width:max-content}' +
  '.fs-recurrence input[type=number]{width:7em;flex:none}' +
  '.fs-recurrence-pattern{display:grid;justify-items:start;gap:12px}.fs-recurrence-pair{display:flex;flex-wrap:wrap;gap:12px}' +
  '.fs-recurrence-add{display:flex;flex-wrap:wrap;align-items:center;gap:8px}' +
  // Weekdays: a toggle group. Each chip is the label of a native checkbox, which keeps Space, forms and screen readers;
  // the transparent checkbox lies over the chip's leading edge, so a click on either toggles it.
  '.fs-recurrence-day{position:relative;display:inline-flex}' +
  '.fs-recurrence-day>input{position:absolute;inset-block:0;inset-inline-start:0;z-index:2;width:24px;height:100%;margin:0;opacity:0;cursor:pointer}' +
  '.fs-recurrence-day>label{position:relative;z-index:1;cursor:pointer}' +
  '.fs-recurrence-day>label{display:inline-flex;align-items:center;gap:4px;height:var(--fs-control-sm);padding:0 var(--fs-control-pad-sm);border:var(--fs-control-border-width) solid var(--fs-outline-border);border-radius:var(--fs-radius-control);background:var(--fs-outline-bg);box-shadow:var(--fs-outline-shadow);color:var(--fs-fg);font-size:var(--fs-control-font-size);font-weight:var(--fs-control-weight);line-height:1;white-space:nowrap;user-select:none;transition:background-color var(--fs-duration) var(--fs-ease),color var(--fs-duration) var(--fs-ease)}' +
  '.fs-recurrence-day>label>.fs-icon{display:none;width:calc(var(--fs-icon-size) - 2px);height:calc(var(--fs-icon-size) - 2px);margin-inline-start:-4px}' +
  '.fs-recurrence-day>input:checked+label{border-color:transparent;background:var(--fs-primary-subtle,color-mix(in oklab,var(--fs-primary) 14%,var(--fs-bg)));color:var(--fs-on-primary-subtle,var(--fs-accent));box-shadow:none}' +
  '.fs-recurrence-day>input:checked+label>.fs-icon{display:block}' +
  '.fs-recurrence-day:hover>label{background-image:linear-gradient(color-mix(in oklab,var(--fs-layer-color) calc(var(--fs-hover-layer) * 100%),transparent) 0 0)}' +
  '.fs-recurrence-day>input:focus-visible+label{box-shadow:var(--fs-focus-ring)}' +
  '.fs-recurrence-day>input[aria-invalid=true]+label{border-color:var(--fs-danger)}' +
  '.fs-recurrence-day>input:disabled+label{opacity:.5;cursor:not-allowed}' +
  // Exceptions: a chip each, with its remove button.
  '.fs-recurrence ul{display:flex;flex-wrap:wrap;gap:4px;flex-basis:100%;margin:0;padding:0;list-style:none}' +
  '.fs-recurrence li{display:inline-flex;align-items:center;gap:2px;height:var(--fs-badge-h);padding-inline:var(--fs-badge-pad) 2px;border-radius:var(--fs-radius-badge);background:var(--fs-muted);color:var(--fs-fg);font-size:var(--fs-badge-font-size);font-weight:var(--fs-badge-weight);font-variant-numeric:tabular-nums;white-space:nowrap}' +
  '.fs-recurrence li:not(:has(button)){padding-inline-end:var(--fs-badge-pad)}' +
  '.fs-recurrence li>.fs-btn{--_h:calc(var(--fs-badge-h) - 4px);--_fg:var(--fs-muted-fg);border-radius:var(--fs-radius-badge)}' +
  '.fs-recurrence li>.fs-btn .fs-icon{width:12px;height:12px}' +
  '.fs-recurrence li>.fs-btn:hover{--_fg:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}' +
  '@media (forced-colors:active){.fs-recurrence-day>input{opacity:1;position:static;width:auto;height:auto}.fs-recurrence-day>label{border-color:ButtonText}.fs-recurrence-day>input:checked+label{background:Highlight;color:HighlightText}}';
let serial = 0;

type Kind = 'date' | 'zoned' | 'date-time' | 'time';
const INPUT_TYPE: Record<Kind, string> = { date: 'date', zoned: 'datetime-local', 'date-time': 'datetime-local', time: 'time' };
/** Native `max` of a date input. Without it Chrome's year section takes a fifth digit, a year the ISO formats cannot read back. */
const LAST_DATE = '9999-12-31';
/**
 * The first wall time past `LAST_DATE`, and the first instant. A date-and-time input is checked against it instead of
 * taking `max`: with one, Chrome moves on from a four-digit year to the hour, so the Tab typed after the year would skip
 * the hour. A zoned value is checked on its instant too, as a late 9999-12-31 west of UTC names one in year 10000.
 */
const PAST_LAST_DATE = Date.UTC(10_000, 0, 1);
/** 0001-01-01T00:00Z, the first instant `@flowact/time` reads. A zoned value east of UTC early on 0001-01-01 names one before it. */
const FIRST_INSTANT = -62_135_596_800_000;

/** Native `step` that keeps the seconds and milliseconds of `wall`; without it such a value fails the input's validity. */
const stepOf = (wall: number): string => (wall % 1000 ? '0.001' : wall % 60_000 ? '1' : '');
const MODIFIERS = new Set(['Control', 'Meta', 'Alt', 'AltGraph', 'Shift']);

export interface Env {
  readonly doc: Document;
  /** Where the editor is, which its styles go to. */
  readonly host: HTMLElement;
  readonly msgs: Required<Omit<TimeEditorMessages, keyof RecurrenceMessages>>;
  readonly zone: string;
  readonly calendar: WorkCalendar | undefined;
  /** The original zone, when it is not the display zone. */
  readonly recordZone: string | undefined;
  readonly readOnly: boolean;
  readonly step: number | undefined;
  readonly picker: TimePicker | undefined;
  /** Draws `picker`. Undefined in the plain editors. */
  readonly times: typeof timePicker | undefined;
  readonly dateGrid: DateGrid | undefined;
  readonly segmentedInput: SegmentedInput | undefined;
  readonly decorate: DayDecorator | undefined;
  readonly icons: IconMap | undefined;
  readonly locale: string | undefined;
  readonly hourCycle: DateTextOptions['hourCycle'];
  readonly calendarSystem: string | undefined;
  readonly weekStart: number | undefined;
  readonly weekNumbering: WeekNumbering | undefined;
  /**
   * The container's CSS direction when the editor is made, pinned on the editor's root. None for a container
   * not in the document, which has no computed direction yet: the editor then takes the direction of where it is put.
   */
  readonly dir: 'ltr' | 'rtl' | undefined;
}

/** `recordZone` when it names a zone other than `zone`, the one a zoned input shows; undefined otherwise. */
function savedIn(zone: string, recordZone: string | undefined): string | undefined {
  return recordZone && zonesDiffer(recordZone, zone) ? recordZone : undefined;
}

/** Adds the editor style to `container`'s document once and resolves the messages and zones. */
export function envOf(container: HTMLElement, options: Pick<TimeEditorOptions, 'zone' | 'messages' | 'calendar' | 'recordZone' | 'readOnly' | 'step' | 'picker' | 'dateGrid' | 'segmentedInput' | 'decorate' | 'icons' | 'locale' | 'hourCycle' | 'calendarSystem' | 'weekStart' | 'weekNumbering'>, times?: typeof timePicker): Env {
  const doc = container.ownerDocument;
  // The default tokens go on the document, the rules where the editor is; each text once per root. The icon rules
  // first, so the primitive icon size and stroke win, and the editor's own rules last, over the primitives.
  adoptStyle(doc.documentElement, TOKENS_CSS);
  for (const css of [ICON_STYLE, BASE_CSS, FIELD_CSS, MENU_CSS, SURFACE_CSS, STYLE, PICKER_STYLE]) adoptStyle(container, css);
  const zone = options.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    doc,
    msgs: { ...DEFAULT_MESSAGES, ...options.messages },
    zone,
    calendar: options.calendar,
    recordZone: savedIn(zone, options.recordZone),
    readOnly: options.readOnly === true,
    step: options.step,
    host: container,
    picker: options.picker,
    times,
    dateGrid: options.dateGrid,
    segmentedInput: options.segmentedInput,
    decorate: options.decorate,
    icons: options.icons,
    locale: options.locale,
    hourCycle: options.hourCycle,
    calendarSystem: options.calendarSystem,
    weekStart: options.weekStart,
    weekNumbering: options.weekNumbering,
    dir: container.isConnected ? (doc.defaultView?.getComputedStyle(container).direction === 'rtl' ? 'rtl' : 'ltr') : undefined,
  };
}

/**
 * `msgs.nonWorking` while the date of a date or date-and-time `input` has no working time in `calendar`; ''
 * otherwise. These are the days the Gantt shades at day zoom (`nonWorkingRuns`), as both read the same day hours.
 */
function offDay({ msgs, calendar }: Env, input: HTMLInputElement): string {
  const dated = input.type === 'date' || input.type === 'datetime-local';
  return calendar && dated && input.value && !calendar.dayHours(Math.floor(input.valueAsNumber / 86_400_000)).length ? msgs.nonWorking : '';
}

const DAY = 86_400_000;
const mod = (n: number, by: number) => ((n % by) + by) % by;

/**
 * The `valueAsNumber` an input of `kind` takes for `value`, in the input's kind by the end rule (`asKind`), a start or
 * an `end`, the time of day for a time input; null for empty.
 */
function entry(kind: Kind, value: TimeValue | null, end: boolean): number | null {
  if (!value) return null;
  const { wall } = asKind(value, end, kind === 'date');
  return kind === 'time' ? mod(wall, DAY) : wall;
}

/**
 * The shortcut button and list for `inputs`, one input or a range's start and end, named `label`; none without
 * shortcuts or read-only. `ends` gives a shortcut's value for each input. The list opens on the shortcut whose value
 * the inputs show. A pick focuses the first input, writes the value and fires `input` and `change` on each input, as
 * typing does. The step is not written, as a write drops the digits typed so far.
 */
function shortcutsFor<T>(env: Env, kinds: readonly Kind[], inputs: readonly HTMLInputElement[], label: string, shortcuts: readonly TimeShortcut<T>[] | undefined, ends: (value: T) => readonly (TimeValue | null)[]): readonly HTMLElement[] {
  if (!shortcuts?.length || env.readOnly) return [];
  const entries = (i: number, now = toWall(Date.now() as Instant, env.zone)) => ends(shortcuts[i]!.value((now - mod(now, 60_000)) as WallTime)).map((v, n) => entry(kinds[n]!, v, n === 1));
  const shows = (values: readonly (number | null)[]) =>
    values.every((v, n) => {
      const input = inputs[n]!;
      return v === null ? !input.value && !partlyEntered(input) : !!input.value && input.valueAsNumber === v;
    });
  const current = () => {
    const now = toWall(Date.now() as Instant, env.zone);
    return shortcuts.findIndex((_, i) => shows(entries(i, now)));
  };
  const choose = (i: number) => {
    inputs[0]!.focus();
    entries(i).forEach((v, n) => (v === null ? (inputs[n]!.value = '') : (inputs[n]!.valueAsNumber = v)));
    inputs.forEach(fire);
  };
  return shortcutPicker(env, inputs[0]!, label, shortcuts.map((s) => s.label), current, choose, `fs-time-editor${++serial}-shortcuts`);
}

/**
 * Whether `input` holds a value typed only in part: the browser's own `badInput` in its sections, or the mark a
 * `segmentedInput` group sets in place of it, which script cannot set on the input itself.
 */
export const partlyEntered = (input: HTMLInputElement): boolean => input.validity.badInput || input.hasAttribute('data-partial');

/**
 * The group of value sections to put right after `input` named `label`; none without `segmentedInput` or for a
 * calendar it cannot write as numbers, which keeps the browser's own input.
 */
export function segmentsFor(env: Env, input: HTMLInputElement, label: string): readonly HTMLElement[] {
  const group = env.segmentedInput?.({ input, label, locale: env.locale, hourCycle: env.hourCycle, calendarSystem: env.calendarSystem, zone: env.zone, messages: env.msgs });
  return group ? [group] : [];
}

/** The date grid's button, popover and live region for a date or date-and-time `input` named `label`; none without `dateGrid` or read-only. */
export function gridFor(env: Env, input: HTMLInputElement, label: string, id: string): readonly HTMLElement[] {
  if (!env.dateGrid || env.readOnly) return [];
  const { calendar, locale, calendarSystem, weekStart, weekNumbering, decorate, icons, msgs: messages, zone } = env;
  return env.dateGrid({ input, label, calendar, locale, calendarSystem, weekStart, weekNumbering, decorate, icons, messages, zone, id });
}

/** The texts that are not empty, as one note. */
const join = (...texts: string[]) => texts.filter(Boolean).join(' ');

const kindOf = (dateOnly: boolean, floating: TimeEditorOptions['floating']): Kind => (dateOnly ? 'date' : (floating ?? 'zoned'));

interface Input {
  readonly input: HTMLInputElement;
  /** The input and, with `segmentedInput`, the group of sections that shows its value: the group's one value cell. */
  readonly cell: readonly Node[];
  /** The input's own picker buttons, their popovers and live regions: the date grid's, then the time picker's. */
  readonly pickers: readonly HTMLElement[];
  /** The zone text of a timed input, then the note: help lines to put under the input group. */
  readonly help: readonly HTMLElement[];
  read(): TimeValue | null | undefined;
  /** Marks the input invalid, with the reason in its description, or clears the mark. */
  check(): void;
}

/**
 * One input of `kind` showing `value`, with its pickers, zone text and note, for the caller to lay out. `problem` names
 * what is wrong with a complete value, '' when nothing is; a partly entered value is always invalid.
 */
function timeInput(env: Env, kind: Kind, label: string, value: TimeValue | null, problem = () => ''): Input {
  const { doc, msgs, zone, recordZone } = env;
  const uid = `fs-time-editor${++serial}`;
  const input = doc.createElement('input');
  input.type = INPUT_TYPE[kind];
  input.readOnly = env.readOnly;
  // Chrome exposes a native readonly date or time input as settable; aria-readonly is what clears it.
  if (env.readOnly) input.setAttribute('aria-readonly', 'true');
  if (kind === 'date') input.max = LAST_DATE;
  input.setAttribute('aria-label', label);
  if (value) {
    input.step = stepOf(value.wall);
    // valueAsNumber of a date or datetime-local input counts ms on the same zone-free axis as WallTime; a time input's
    // counts from 00:00, the same axis on 1970-01-01.
    input.valueAsNumber = value.wall;
  }
  // Before the step listeners below: the sections stop the input's own focus and blur, and have to be heard first.
  const segments = segmentsFor(env, input, label);
  if (env.step && kind !== 'date' && !env.readOnly) {
    // Native validity fails a value off the step and stops the form's submit, so the step is on only while focused
    // for the arrow keys, and off from the keydown of Enter or of a key held with a modifier, so that Enter and a host
    // Ctrl/Cmd/Alt shortcut submit. Chrome reads the step when it lays out the field, so it cannot be set for one arrow
    // keydown alone. Any write to `step`, even of the same value, makes Chrome drop the digits typed so far in a
    // section: hence `set`, and no write on a modifier's own keydown, as one tapped between two digits drops the first.
    const set = (step: string) => input.step !== step && (input.step = step);
    const on = () => set(String(env.step));
    const off = () => set(stepOf(input.valueAsNumber));
    const modifier = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey;
    input.addEventListener('focus', on);
    input.addEventListener('blur', off);
    input.addEventListener('keydown', (e) => (e.key === 'Enter' || (modifier(e) && !MODIFIERS.has(e.key))) && off());
    input.addEventListener('keyup', (e) => !modifier(e) && on());
  }
  const span = (part: string) => {
    const s = doc.createElement('span');
    s.className = `fs-time-editor-${part} fs-help`;
    s.id = `${uid}-${part}`;
    return s;
  };
  const zoneText = kind === 'date' ? undefined : span('zone');
  const note = span('note');
  const picker = env.picker && env.times && kind !== 'date' && !env.readOnly ? env.times(env, input, label, env.picker, `${uid}-picker`) : [];
  const grid = kind !== 'time' ? gridFor(env, input, label, `${uid}-grid`) : [];
  input.classList.add('is-num');
  input.setAttribute('aria-describedby', zoneText ? `${zoneText.id} ${note.id}` : note.id);

  const dateOnly = kind === 'date';
  /** `msgs.tooLarge` past 9999-12-31, `msgs.tooEarly` before 0001-01-01T00:00Z, '' otherwise; a zoned value is checked on its instant too. */
  const outOfRange = () => {
    if (!input.value) return '';
    const wall = input.valueAsNumber as WallTime;
    const at = kind === 'zoned' ? instantIn(wall, zone, undefined) : wall;
    return wall >= PAST_LAST_DATE || at >= PAST_LAST_DATE ? msgs.tooLarge : at < FIRST_INSTANT ? msgs.tooEarly : '';
  };
  const read = (): TimeValue | null | undefined => {
    if (input.value) return outOfRange() ? undefined : { wall: input.valueAsNumber as WallTime, dateOnly };
    return partlyEntered(input) ? undefined : null;
  };
  /** Shows the zone and offset the value saves with, the error or a note for a skipped time, and a day off. */
  const show = (error: string) => {
    let gap = '';
    if (zoneText && kind !== 'zoned') zoneText.textContent = msgs.floating;
    else if (zoneText) {
      const wall = (input.value ? input.valueAsNumber : toWall(Date.now() as Instant, zone)) as WallTime;
      const at = resolve(wall, zone);
      const saved = recordZone ? msgs.recordZone(recordZone, offsetAt(instantIn(wall, zone, undefined), recordZone)) : '';
      zoneText.textContent = join(msgs.zone(zone, at.offset), saved);
      if (at.wall !== wall) gap = msgs.gap(new Date(at.wall).toISOString().slice(11, 16));
    }
    note.textContent = join(error || gap, offDay(env, input));
    note.classList.toggle('is-error', !!error);
  };
  const check = watch(input, () => outOfRange() || (read() === undefined ? msgs.incomplete : problem()), show);
  return { input, cell: [input, ...segments], pickers: [...grid, ...picker], help: [...(zoneText ? [zoneText] : []), note], read, check };
}

/** A `tag` element with `className`, in the editor's pinned direction when `pin`. */
export function part<K extends keyof HTMLElementTagNameMap>(env: Env, tag: K, className: string, pin = false): HTMLElementTagNameMap[K] {
  const el = env.doc.createElement(tag);
  el.className = className;
  if (pin && env.dir) el.dir = env.dir;
  return el;
}

/**
 * The clear button of an input group over `inputs`, shown while any of them holds text: a click empties them and fires
 * `input` and `change` on each, as typing does. Out of the Tab order, as the native field clears by keyboard; a press
 * keeps focus where it is, so a host that ends an edit on blur (a grid cell) keeps the editor. None when read-only.
 */
function clearButton(env: Env, inputs: readonly HTMLInputElement[], label: string): HTMLButtonElement[] {
  if (env.readOnly) return [];
  const button = part(env, 'button', 'fs-btn fs-time-clear');
  button.type = 'button';
  Object.assign(button.dataset, { variant: 'ghost', size: 'xs', icon: '' });
  button.tabIndex = -1;
  button.setAttribute('aria-label', env.msgs.clear(label));
  button.append(icon(inputs[0]!, 'x', env.icons));
  const sync = () => (button.hidden = inputs.every((i) => !i.value && !partlyEntered(i)));
  button.addEventListener('mousedown', (e) => e.preventDefault());
  button.addEventListener('click', () => {
    inputs[0]!.focus();
    for (const i of inputs) i.value = '';
    inputs.forEach(fire);
  });
  for (const i of inputs) i.addEventListener('input', sync);
  sync();
  return [button];
}


/**
 * A separator and the group's one toggle when the editor has no picker of its own: it opens the browser's picker of
 * the input of `inputs` last focused (the first before any), named `name` of it, through `showPicker` where the browser
 * has it, else by focusing the input. It looks and sits as the toggle of the editor's own popover, without
 * `aria-haspopup`, as the popup is the browser's. A press keeps focus where it is, as the clear button's does. None
 * when read-only.
 */
export function nativeToggle(env: Env, inputs: readonly HTMLInputElement[], name = (i: HTMLInputElement) => (i.type === 'time' ? env.msgs.pickTime : env.msgs.pickDate)(i.getAttribute('aria-label') ?? '')): HTMLElement[] {
  if (env.readOnly) return [];
  const button = part(env, 'button', 'fs-time-picker-button fs-btn');
  button.type = 'button';
  Object.assign(button.dataset, { variant: 'ghost', size: 'xs', icon: '' });
  button.append(icon(inputs[0]!, 'chevron-down', env.icons));
  let active = inputs[0]!;
  const named = () => button.setAttribute('aria-label', name(active));
  // `focus`, not `focusin`: WebKit fires only `focus` on a date or time input.
  for (const i of inputs) i.addEventListener('focus', () => ((active = i), named()));
  named();
  button.addEventListener('mousedown', (e) => e.preventDefault());
  button.addEventListener('click', () => {
    active.focus();
    // Older engines lack it; it throws without a user gesture or in a cross-origin frame.
    try {
      active.showPicker?.();
    } catch {
      // Focus is the way in.
    }
  });
  return [part(env, 'span', 'fs-field-sep'), button];
}

/**
 * The input group: `lead` icon, `cells`, the clear button over `inputs`, then a separator and the
 * one picker toggle: with its popover and the grids' live regions, `pickers`, when there are any, else the toggle of
 * the browser's own picker.
 */
function fieldOf(env: Env, lead: DrawnIcon, cells: readonly Node[], inputs: readonly HTMLInputElement[], label: string, pickers: readonly HTMLElement[]): HTMLElement {
  const field = part(env, 'div', `fs-field fs-time-field${env.readOnly ? ' is-readonly' : ''}`);
  // The group's pickers share one toggle and popover: each picker's list repeats them.
  const toggle = pickers.length ? [part(env, 'span', 'fs-field-sep'), ...new Set(pickers)] : nativeToggle(env, inputs);
  field.append(icon(inputs[0]!, lead, env.icons), ...cells, ...clearButton(env, inputs, label), ...toggle);
  return field;
}

/** Marks `input` invalid with `error`, or clears the mark for ''. Native form validation stops a submit while it is marked. */
export function mark(input: HTMLInputElement | HTMLSelectElement, error: string): void {
  input.setCustomValidity(error);
  if (error) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

/**
 * Marks `input` invalid with the text `problem` returns, '' when nothing is wrong: when focus leaves it, and on each
 * change while it is marked, so a fix clears the mark at once. `show` gets the current error on every change. Returns
 * the check, for marks that follow another input.
 */
function watch(input: HTMLInputElement, problem: () => string, show: (error: string) => void): () => void {
  let error = '';
  const check = () => {
    error = problem();
    mark(input, error);
    show(error);
  };
  input.addEventListener('input', () => (error ? check() : show(error)));
  input.addEventListener('blur', check);
  show(error);
  return check;
}

/**
 * Calls `onChange` with what `read` returns after each input event in `element`, when it is complete and differs from
 * the value last reported, `was` at first. Returns the report, for edits that fire no input event.
 */
function reporting<T extends Value | null>(element: HTMLElement, read: () => T | undefined, was: T, onChange: ((value: T) => void) | undefined): () => void {
  let last = was;
  const report = () => {
    const value = read();
    if (value !== undefined && !same(value, last)) onChange?.((last = value));
  };
  element.addEventListener('input', report);
  return report;
}

/**
 * A date, date-and-time or time input for one time value, appended to `container`. The browser's own input gives
 * keyboard entry by section; the editor maps it to `TimeValue` and shows the display zone and offset for a zoned value.
 */
export function createTimeEditor(container: HTMLElement, options: TimeEditorOptions): TimeEditor {
  return timeEditor(container, options, timePicker);
}

/** `createTimeEditor` without the time list and the clock of its `picker` option, so a bundle holds neither. */
export function createPlainTimeEditor(container: HTMLElement, options: Omit<TimeEditorOptions, 'picker'>): TimeEditor {
  return timeEditor(container, options);
}

function timeEditor(container: HTMLElement, options: TimeEditorOptions, times?: typeof timePicker): TimeEditor {
  const { value } = options;
  const kind = kindOf(value ? value.dateOnly : options.dateOnly === true, options.floating);
  const env = envOf(container, options, times);
  const done = group();
  const { input, cell, pickers, help, read } = timeInput(env, kind, options.label, value);
  const shortcuts = shortcutsFor(env, [kind], [input], options.label, options.shortcuts, (v) => [v]);
  done();
  const element = part(env, 'span', 'fs-time-editor', true);
  element.append(fieldOf(env, kind === 'time' ? 'clock' : 'calendar', cell, [input], options.label, [...pickers, ...shortcuts]), ...help);
  reporting(element, read, value, options.onChange);
  container.append(element);
  return { element, read, focus: () => input.focus(), destroy: () => element.remove() };
}

export interface TimeRangeEditorOptions extends Omit<TimeEditorOptions, 'value' | 'recordZone' | 'floating' | 'shortcuts' | 'onChange'> {
  /** Accessible name of the range's group; `messages.start` and `messages.end` name its two inputs from it. */
  readonly label: string;
  /** The start to begin from, as its `TimeField` reads it in `zone`; null for empty. */
  readonly start: TimeValue | null;
  /** The end to begin from; a date-only end is inclusive. */
  readonly end: TimeValue | null;
  /** Whether an empty range takes dates only. A set start, or else a set end, decides by its own `dateOnly`. */
  readonly dateOnly?: boolean | undefined;
  /**
   * As `TimeEditorOptions.recordZone`, one zone for both ends, or `{ start, end }` with each end's own: the start
   * field's `zone(record)` and the end field's, which may differ. Default: none.
   */
  readonly recordZone?: string | { readonly start?: string | undefined; readonly end?: string | undefined } | undefined;
  /**
   * As `TimeEditorOptions.floating`, one notation for both ends, or `{ start, end }` with each end's own: a floating
   * start and a zoned end each show their own zone text, original zone and DST gap note. Default: both zoned.
   */
  readonly floating?: TimeEditorOptions['floating'] | { readonly start?: TimeEditorOptions['floating']; readonly end?: TimeEditorOptions['floating'] };
  /**
   * As `TimeEditorOptions.shortcuts`, with the button after the group's length and a pick setting both ends, each in
   * the range's kind by the end rule: a date-only end is inclusive.
   */
  readonly shortcuts?: readonly TimeShortcut<TimeRange>[] | undefined;
  /**
   * With `dateGrid`, one grid for the whole range in place of one per input, showing this many months side by side
   * from the start's month: its button follows the end input, Alt+ArrowDown opens it from either input, the first pick
   * marks the start and the second the end, and both are written at once. A date-only end is the last day picked,
   * inclusive. An integer from 1. Default: none, a grid per input.
   */
  readonly months?: number | undefined;
  /**
   * Called after an edit with the entered value, as `read()` gives it, when it is complete and differs from the value
   * last reported, `{ start, end }` at first. Framework wrappers bind their value to it. The editor never sets its own value; to
   * show another, create a new editor.
   */
  readonly onChange?: ((value: TimeRange) => void) | undefined;
}

type PerEnd<T> = { readonly start?: T | undefined; readonly end?: T | undefined };
/** A range option as `{ start, end }`, from one value for both ends or each end's own. */
const perEnd = <T extends string>(v: T | PerEnd<T> | undefined): PerEnd<T> => (typeof v === 'object' ? v : { start: v, end: v });

export interface TimeRangeEditor {
  /** The group element holding both inputs, appended to the container. */
  readonly element: HTMLElement;
  /**
   * The entered range, each end as `TimeEditor.read` reads it. Undefined while either end is partly entered or the end
   * comes before the start, so a caller writes neither end; the end input then shows `messages.endBeforeStart`.
   */
  read(): TimeRange | undefined;
  /** Focuses the start input. */
  focus(): void;
  /** Removes the element. */
  destroy(): void;
}

/**
 * A start and an end input in a named group, appended to `container`. Both are dates or both timed, as the start is,
 * or the end when the start is empty, so an entered range never mixes a date with a date and time. An end read as the
 * other kind shows by the suite's end rule and reads as given until edited. A timed end is zoned or floating by its own
 * `floating`.
 */
export function createRangeEditor(container: HTMLElement, options: TimeRangeEditorOptions): TimeRangeEditor {
  return rangeEditor(container, options, timePicker);
}

/** `createRangeEditor` without the time list and the clock of its `picker` option, so a bundle holds neither. */
export function createPlainRangeEditor(container: HTMLElement, options: Omit<TimeRangeEditorOptions, 'picker'>): TimeRangeEditor {
  return rangeEditor(container, options);
}

function rangeEditor(container: HTMLElement, options: TimeRangeEditorOptions, times?: typeof timePicker): TimeRangeEditor {
  const { months } = options;
  if (months !== undefined && !(Number.isInteger(months) && months >= 1)) throw new RangeError(`months must be an integer from 1: ${months}`);
  const zones = perEnd(options.recordZone);
  const env = envOf(container, { ...options, recordZone: zones.start, ...(months && options.dateGrid && { dateGrid: undefined }) }, times);
  const { msgs } = env;
  const first = options.start ?? options.end;
  const dateOnly = first ? first.dateOnly : options.dateOnly === true;
  const floating = perEnd(options.floating);
  const kinds = [kindOf(dateOnly, floating.start), kindOf(dateOnly, floating.end)] as const;
  const given = { start: options.start, end: options.end };
  const shown = { start: given.start && asKind(given.start, false, dateOnly), end: given.end && asKind(given.end, true, dateOnly) };
  const element = env.doc.createElement('span');
  element.className = 'fs-time-range';
  if (env.dir) element.dir = env.dir;
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', options.label);
  // A floating end counts at its wall clock in the display zone, where the views draw it, against a zoned end's instant.
  const zone = kinds.includes('zoned') ? env.zone : undefined;
  const entered = () => ({ start: start.read(), end: end.read() });
  const reversed = () => {
    const { start: s, end: e } = entered();
    return !!s && !!e && endBeforeStart(s, e, zone);
  };
  const done = group();
  const start = timeInput(env, kinds[0], msgs.start(options.label), shown.start);
  const end = timeInput({ ...env, recordZone: savedIn(env.zone, zones.end) }, kinds[1], msgs.end(options.label), shown.end, () => (reversed() ? msgs.endBeforeStart : ''));
  // The end's mark follows the start too; a range read with its end first shows it at once.
  start.input.addEventListener('blur', end.check);
  start.input.addEventListener('input', () => end.input.hasAttribute('aria-invalid') && end.check());
  end.check();
  const length = part(env, 'span', 'fs-time-range-length fs-help');
  length.id = `fs-time-editor${++serial}-length`;
  element.setAttribute('aria-describedby', length.id);
  const showLength = () => {
    const { start: s, end: e } = entered();
    const ms = s && e ? between(s, e, zone) : -1;
    const hm = hoursAndMinutes(ms / 60_000);
    length.textContent = ms < 0 ? '' : dateOnly ? msgs.rangeDays(ms / 86_400_000 + 1) : msgs.rangeTime(hm.hours, hm.minutes);
  };
  element.addEventListener('input', showLength);
  showLength();
  // An end zone text equal to the start's shows once; both still describe their inputs.
  const zoneTexts = [start.help, end.help].map((h) => h.find((el) => el.classList.contains('fs-time-editor-zone')));
  const sameZone = () => zoneTexts[1]?.classList.toggle('is-same', zoneTexts[1].textContent === zoneTexts[0]?.textContent);
  element.addEventListener('input', sameZone);
  sameZone();
  const grid =
    months && options.dateGrid && !env.readOnly
      ? options.dateGrid({ input: start.input, label: options.label, calendar: env.calendar, locale: env.locale, calendarSystem: env.calendarSystem, weekStart: env.weekStart, weekNumbering: env.weekNumbering, decorate: env.decorate, icons: env.icons, messages: msgs, zone: env.zone, id: `fs-time-editor${++serial}-grid`, range: { end: end.input, months } })
      : [];
  const shortcuts = shortcutsFor(env, kinds, [start.input, end.input], options.label, options.shortcuts, (v) => [v.start, v.end]);
  done();
  const cell = (nodes: readonly Node[]) => {
    const el = part(env, 'span', 'fs-time-editor');
    el.append(...nodes);
    return el;
  };
  const ends = part(env, 'span', 'fs-time-ends');
  const last = part(env, 'span', 'fs-time-end');
  const arrow = icon(start.input, 'chevron-right', env.icons);
  arrow.classList.add('fs-time-arrow');
  last.append(arrow, cell(end.cell));
  ends.append(cell(start.cell), last);
  // One toggle for the range: its popover edits the end last focused.
  const field = fieldOf(env, 'calendar', [ends], [start.input, end.input], options.label, [...start.pickers, ...end.pickers, ...grid, ...shortcuts]);
  field.classList.add('fs-time-range-field');
  const help = part(env, 'div', 'fs-time-help');
  help.append(...start.help, ...end.help, length);
  element.append(field, help);
  container.append(element);
  const read = () => readRange(entered(), zone, { given, shown });
  reporting(element, read, given, options.onChange);
  return {
    element,
    read,
    focus: () => start.input.focus(),
    destroy: () => element.remove(),
  };
}

export type DurationEditorOptions = DurationBasis & {
  /** Accessible name of the input. */
  readonly label: string;
  /** The length to start from in minutes, as the field's `DurationField.read` gives it; null for empty. */
  readonly value: number | null;
  /** Shows the length without taking input, as `TimeEditorOptions.readOnly`. */
  readonly readOnly?: boolean | undefined;
  readonly messages?: Partial<TimeEditorMessages>;
  /**
   * Called after an edit with the entered value, as `read()` gives it, when it is complete and differs from the value
   * last reported, `value` at first. Framework wrappers bind their value to it. The editor never sets its own value; to
   * show another, create a new editor.
   */
  readonly onChange?: ((value: number | null) => void) | undefined;
};

export interface DurationEditor {
  /** The editor's root element, appended to the container. */
  readonly element: HTMLElement;
  /**
   * The entered length in whole minutes; write it with the field's `DurationField.write` to keep the record's notation.
   * Null when emptied, undefined while the text is not a length or one whose milliseconds pass the largest safe integer.
   * Text left as shown reads as the given `value`, so a length the text rounds (seconds, a fraction of a minute) is not
   * rewritten.
   */
  read(): number | null | undefined;
  focus(): void;
  /** Removes the element. */
  destroy(): void;
}

/**
 * A text input for one length, appended to `container`. `basis` is the field's: a `work` length takes working-time
 * units (`1d 4h`) read with `hoursPerDay` and `daysPerWeek`, the field format's own setting, and shows the length it
 * reads as in hours; an `elapsed` length takes clock-time hours and minutes, refuses days and weeks, and shows the
 * length it reads as to the minute.
 */
export function createDurationEditor(container: HTMLElement, options: DurationEditorOptions): DurationEditor {
  if (options.basis === 'work' && !(options.hoursPerDay > 0 && options.hoursPerDay <= 24 && options.daysPerWeek > 0 && options.daysPerWeek <= 7)) {
    throw new RangeError(`hoursPerDay must be in (0, 24] and daysPerWeek in (0, 7]: ${options.hoursPerDay}, ${options.daysPerWeek}`);
  }
  const env = envOf(container, options);
  const { doc, msgs, readOnly } = env;
  const element = part(env, 'span', 'fs-time-editor', true);
  const input = doc.createElement('input');
  input.className = 'is-num';
  input.type = 'text';
  input.readOnly = readOnly;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', options.label);
  const shown = options.value === null ? '' : formatDuration(options.value, options, msgs.units);
  input.value = shown;
  const note = doc.createElement('span');
  note.className = 'fs-time-editor-note fs-help';
  note.id = `fs-time-editor${++serial}-note`;
  input.setAttribute('aria-describedby', note.id);
  const field = part(env, 'div', `fs-field fs-time-field${readOnly ? ' is-readonly' : ''}`);
  field.append(icon(input, 'clock', env.icons), input);
  element.append(field, note);

  const invalid = options.basis === 'work' ? msgs.invalidWork : msgs.invalidElapsed;
  const problem = (): string => {
    if (input.value === shown) return '';
    const minutes = parseDuration(input.value, options, msgs.units);
    return minutes === undefined ? invalid : minutes !== null && minutes > MAX_MINUTES ? msgs.tooLarge : '';
  };
  const read = () => (input.value === shown ? options.value : problem() ? undefined : parseDuration(input.value, options, msgs.units));
  const meaning = (): string => {
    const minutes = read();
    if (typeof minutes !== 'number') return options.basis === 'elapsed' ? msgs.elapsed : '';
    const hm = hoursAndMinutes(minutes);
    return options.basis === 'elapsed' ? msgs.elapsedTotal(hm.hours, hm.minutes) : msgs.workTotal(hm.hours, hm.minutes, options.hoursPerDay);
  };
  watch(input, problem, (error) => {
    note.textContent = error || meaning();
    note.classList.toggle('is-error', !!error);
  });
  reporting(element, read, options.value, options.onChange);
  container.append(element);
  return { element, read, focus: () => input.focus(), destroy: () => element.remove() };
}

export interface RecurrenceEditorOptions {
  /** Name of the editor's group, shown as its legend. */
  readonly label: string;
  /**
   * The recurrence to start from: the record's RRULE text, null when it does not repeat, and its EXDATE wall clocks in
   * `zone`, as the Scheduler's `rrule` and `exdate` accessors read them. Throws RRuleError for an RRULE that does not
   * parse, as the Scheduler does.
   */
  readonly value: RecurrenceValue;
  /** The series start (DTSTART) as its field reads it in `zone`. Its kind sets the form of an UNTIL and of an exception. */
  readonly start: TimeValue;
  /**
   * The series zone the start and exceptions are wall clocks in: the start field's `zone(record)`, else the display
   * zone. A zoned start's UNTIL is written in UTC through it. Default: the runtime zone.
   */
  readonly zone?: string;
  /** 'date-time' for a floating start (iCalendar DATE-TIME without TZID or Z): its UNTIL is a local time. */
  readonly floating?: 'date-time' | undefined;
  /** The work calendar whose days off the last date and the exception date input show, as `TimeEditorOptions.calendar`. */
  readonly calendar?: WorkCalendar | undefined;
  /**
   * Adds a button after the last date input that opens a date grid, as `TimeEditorOptions.dateGrid`: pass `dateGrid`
   * from this package. A read-only editor takes none. Default: none.
   */
  readonly dateGrid?: DateGrid | undefined;
  /** Shows the last date and the exception date in sections of this package's own, as `TimeEditorOptions.segmentedInput`: pass `segmentedInput`. */
  readonly segmentedInput?: SegmentedInput | undefined;
  /** Replaces the exception remove icon (`x`) and the date grid's icons with SVG path data or markup, as `TimeEditorOptions.icons`. */
  readonly icons?: IconMap | undefined;
  /** BCP 47 locale of the date grid's text, as `TimeEditorOptions.locale`. Default: the runtime's. */
  readonly locale?: string | undefined;
  /** `Intl` calendar id of the date grid's text and months, as `TimeEditorOptions.calendarSystem`. Values stay Gregorian. */
  readonly calendarSystem?: string | undefined;
  /** First day of the date grid's rows, 0 Sunday to 6 Saturday, as `TimeEditorOptions.weekStart`. Default: 1, Monday. */
  readonly weekStart?: number | undefined;
  /**
   * Shows the recurrence without taking input, as `TimeEditorOptions.readOnly`: the number and date inputs are native
   * `readonly`, and the selects and checkboxes `aria-readonly` with the keys and clicks that would change them stopped,
   * so every control stays focusable; the exceptions show without the buttons and the date input that edit them.
   */
  readonly readOnly?: boolean | undefined;
  readonly messages?: Partial<TimeEditorMessages>;
  /**
   * Called after an edit with the entered value, as `read()` gives it, when it is complete and differs from the value
   * last reported, `value` at first. Framework wrappers bind their value to it. The editor never sets its own value; to
   * show another, create a new editor.
   */
  readonly onChange?: ((value: RecurrenceValue) => void) | undefined;
}

export interface RecurrenceEditor {
  /** The group element, appended to the container. */
  readonly element: HTMLElement;
  /**
   * The entered recurrence; write it with the record's writer (`icsWriter`, a Scheduler `EventWriter`) after
   * `changedValue`. A rule equal to the given one reads as the given text, so an unedited RRULE keeps its part order.
   * Undefined while an interval, a number of repeats or a last date is not valid, an exception date is partly entered
   * or past 9999-12-31, a weekly rule has no weekday, or a yearly rule's day of the month is not in its month.
   */
  read(): RecurrenceValue | undefined;
  /** Focuses the frequency choice, or the interval when the frequency is kept as read. */
  focus(): void;
  /** Removes the element. */
  destroy(): void;
}

/** Frequencies offered; HOURLY and MINUTELY only to a rule read with them. */
const FREQUENCIES: readonly Frequency[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];
const ENDS = ['never', 'count', 'until'] as const;

/**
 * A recurrence rule editor in a named group, appended to `container`: frequency, interval, a weekly rule's weekdays, a
 * monthly or yearly rule's day of the month or nth weekday and a yearly rule's month, an end after a number of repeats or on a last date, and the exception dates. Native selects, number and date inputs,
 * checkboxes and buttons give keyboard entry. Parts of the rule it does not edit are shown as read and kept; the
 * frequency is then fixed, as they mean something only with it.
 */
export function createRecurrenceEditor(container: HTMLElement, options: RecurrenceEditorOptions): RecurrenceEditor {
  const env = envOf(container, options);
  adoptStyle(container, RECURRENCE_STYLE);
  const { doc, zone, readOnly } = env;
  const msgs: Required<TimeEditorMessages> = { ...DEFAULT_MESSAGES, ...RECURRENCE_MESSAGES, ...options.messages };
  const given = options.value;
  const series: Series = { start: options.start.wall, form: options.start.dateOnly ? 'date' : options.floating ? 'floating' : 'zoned', zone };
  const rule = given.rrule === null ? undefined : parseRule(given.rrule);
  const draft = draftOf(rule, series);
  const kept = rule ? keptParts(rule, series) : '';
  const uid = `fs-time-editor${++serial}`;
  let ids = 0;
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] => {
    const el = Object.assign(doc.createElement(tag), props);
    el.id = `${uid}-${++ids}`;
    return el;
  };
  /** A note describing `controls`, for their errors. */
  const noteOf = (...controls: HTMLElement[]) => {
    const note = make('span', { className: 'fs-time-editor-note fs-help' });
    for (const c of controls) c.setAttribute('aria-describedby', note.id);
    return note;
  };
  /**
   * `control` in an input group under its visible label `text`, in one row, with a note when `problem` checks it: the
   * error, and a day off for a date input. `check` updates the note after the value is set.
   */
  const labelled = (text: string, control: HTMLInputElement | HTMLSelectElement, problem?: () => string) => {
    const label = make('label', { htmlFor: control.id, textContent: text, className: 'fs-label' });
    const box = part(env, 'div', `fs-field fs-time-field${readOnly ? ' is-readonly' : ''}`);
    box.append(control);
    if (control instanceof HTMLInputElement && control.type === 'date') box.append(...segmentsFor(env, control, text));
    if (control instanceof HTMLSelectElement) {
      const chevron = icon(container, 'chevron-down', env.icons);
      chevron.classList.add('fs-select-chev');
      box.append(chevron);
    }
    else control.classList.add('is-num');
    const row = make('span', { className: 'fs-recurrence-row' });
    row.append(label, box);
    let check = () => {};
    if (problem && control instanceof HTMLInputElement) {
      const note = noteOf(control);
      row.append(note);
      check = watch(control, problem, (error) => {
        note.textContent = join(error, offDay(env, control));
        note.classList.toggle('is-error', !!error);
      });
    }
    return { part: row, label, box, check };
  };
  /** Shows or hides `part`; its controls are disabled while hidden, so a hidden error does not stop a submit. */
  const show = (part: HTMLElement, on: boolean) => {
    part.hidden = !on;
    for (const c of part.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('input, select, button')) c.disabled = !on;
  };
  const number = (value: number | undefined) => make('input', { type: 'number', min: '1', step: '1', value: value === undefined ? '' : String(value) });
  // RFC 5545 writes INTERVAL and COUNT as digits, which a number past the safe integers does not keep.
  const whole = (input: HTMLInputElement) => () =>
    !/^\d+$/.test(input.value) || Number(input.value) < 1 ? msgs.wholeNumber : Number.isSafeInteger(Number(input.value)) ? '' : msgs.tooLarge;

  const element = make('fieldset', { className: 'fs-recurrence', ...(env.dir && { dir: env.dir }) });
  element.append(make('legend', { textContent: options.label }));

  const freq = make('select');
  for (const f of [null, ...new Set([...FREQUENCIES, ...(rule ? [rule.freq] : [])])]) freq.add(new Option(msgs.frequency(f), f ?? ''));
  freq.value = rule?.freq ?? '';
  const keptNote = make('p', { className: 'fs-recurrence-kept fs-help', textContent: rule && kept ? msgs.keptParts(kept, rule.freq) : '', hidden: !kept });
  if (kept) {
    freq.disabled = true;
    freq.setAttribute('aria-describedby', keptNote.id);
  }
  const freqPart = labelled(msgs.repeat, freq);

  const interval = number(draft.interval);
  const intervalPart = labelled(msgs.interval(draft.freq), interval, whole(interval));

  const days = make('fieldset', { className: 'fs-recurrence-days' });
  days.append(make('legend', { textContent: msgs.weekdays }));
  const wkst = WEEKDAYS.indexOf(rule?.wkst ?? 'MO');
  const boxes = [...WEEKDAYS.slice(wkst), ...WEEKDAYS.slice(0, wkst)].map((day) => {
    const box = make('input', { type: 'checkbox', value: day, checked: draft.weekdays.includes(day) });
    const label = make('label', { htmlFor: box.id, textContent: msgs.weekday(day) });
    label.prepend(icon(container, 'check', env.icons));
    const toggle = make('span', { className: 'fs-recurrence-day' });
    toggle.append(box, label);
    days.append(toggle);
    return box;
  });
  const daysNote = noteOf(...boxes);
  days.append(daysNote);
  // A checkbox has no partly entered state, so the mark follows each change at once.
  const checkDays = () => {
    const error = boxes.some((b) => b.checked) ? '' : msgs.noWeekday;
    for (const b of boxes) mark(b, error);
    daysNote.textContent = error;
  };
  for (const b of boxes) b.addEventListener('change', checkDays);

  const select = (values: readonly (string | number)[], text: (value: never) => string, value: string | number) => {
    const el = make('select');
    for (const v of values) el.add(new Option(text(v as never), String(v)));
    el.value = String(value);
    return el;
  };
  const start = startOf(series);
  const m = draft.monthly;
  const pattern = make('div', { className: 'fs-recurrence-pattern' });
  const month = select([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], msgs.monthName, draft.month);
  const monthPart = labelled(msgs.month, month).part;
  const on = select(['day', 'weekday'], msgs.repeatsOnKind, m.kind);
  const digits = new Intl.NumberFormat(env.locale);
  const monthDay = select(Array.from({ length: 31 }, (_, i) => i + 1), (d: number) => digits.format(d), m.kind === 'day' ? m.day : start.day);
  const monthDayPart = labelled(msgs.monthDay, monthDay).part;
  const nth = select(NTHS, msgs.ordinal, m.kind === 'weekday' ? m.nth : start.nth);
  const weekday = select([...WEEKDAYS.slice(wkst), ...WEEKDAYS.slice(0, wkst)], msgs.weekday, m.kind === 'weekday' ? m.weekday : start.weekday);
  const pair = make('span', { className: 'fs-recurrence-pair' });
  pair.append(labelled(msgs.occurrence, nth).part, labelled(msgs.weekdayOfMonth, weekday).part);
  pattern.append(monthPart, labelled(msgs.repeatsOn, on).part, monthDayPart, pair);
  const monthDayNote = noteOf(monthDay, month);
  monthDayPart.append(monthDayNote);
  // A yearly day the month never has would make no instance after the start (RFC 5545 3.3.10 ignores invalid dates).
  const noSuchDay = () => (freq.value === 'YEARLY' && on.value === 'day' && Number(monthDay.value) > MONTH_DAYS[Number(month.value) - 1]! ? msgs.noSuchDay : '');
  const checkMonthDay = () => {
    const error = noSuchDay();
    for (const c of [monthDay, month]) mark(c, error);
    monthDayNote.textContent = error;
  };

  const ends = make('select');
  for (const kind of ENDS) ends.add(new Option(msgs.ending(kind), kind));
  ends.value = draft.end.kind;
  const endPart = labelled(msgs.ends, ends).part;
  const count = number(draft.end.kind === 'count' ? draft.end.count : undefined);
  const countPart = labelled(msgs.count, count, whole(count)).part;
  const until = make('input', { type: 'date', max: LAST_DATE });
  if (draft.end.kind === 'until') until.valueAsNumber = draft.end.date;
  // WebKit lets a fifth year digit past the input's max; such a date would write a malformed UNTIL or EXDATE.
  const tooLarge = (input: HTMLInputElement) => input.valueAsNumber >= PAST_LAST_DATE;
  const untilProblem = () =>
    !until.value ? msgs.incomplete : tooLarge(until) ? msgs.tooLarge : beforeStart(until.valueAsNumber as WallTime, series) ? msgs.untilBeforeStart : '';
  const untilField = labelled(msgs.until, until, untilProblem);
  const untilPart = untilField.part;
  const untilGrid = gridFor({ ...env, msgs: { ...msgs, pickDate: () => msgs.pickUntil } }, until, msgs.until, `${uid}-grid`);
  // After the input group's own cells, the value sections among them, as in a time editor.
  untilField.box.append(...(untilGrid.length ? [part(env, 'span', 'fs-field-sep'), ...untilGrid] : nativeToggle(env, [until], () => msgs.pickUntil)));

  const skipped = make('fieldset', { className: 'fs-recurrence-exceptions' });
  skipped.append(make('legend', { textContent: msgs.exceptions }));
  const list = make('ul');
  const date = make('input', { type: 'date', max: LAST_DATE });
  const add = make('button', { type: 'button', textContent: msgs.addException, className: 'fs-btn' });
  Object.assign(add.dataset, { variant: 'outline', size: 'sm' });
  let exdate = [...given.exdate].sort((a, b) => a - b);
  const shown = (wall: WallTime) => {
    const iso = new Date(wall).toISOString();
    return series.form === 'date' ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
  };
  const render = () => {
    list.hidden = !exdate.length;
    list.replaceChildren(
      ...exdate.map((wall, i) => {
        const item = make('li');
        item.append(shown(wall));
        if (readOnly) return item;
        const remove = make('button', { type: 'button', className: 'fs-recurrence-remove fs-btn' });
        Object.assign(remove.dataset, { variant: 'ghost', size: 'xs', icon: '' });
        remove.append(icon(container, 'x', env.icons));
        remove.setAttribute('aria-label', msgs.removeException(shown(wall)));
        remove.addEventListener('click', () => {
          exdate = exdate.filter((x) => x !== wall);
          render();
          report();
          // Focus stays in the list: the next exception, else the one before, else the date input.
          (list.querySelectorAll('button')[Math.min(i, exdate.length - 1)] ?? date).focus();
        });
        item.append(' ', remove);
        return item;
      }),
    );
  };
  const dateProblem = () => (partlyEntered(date) ? msgs.incomplete : tooLarge(date) ? msgs.tooLarge : '');
  const addDate = () => {
    if (!date.value || tooLarge(date)) return dateCheck();
    const at = exceptionAt(date.valueAsNumber as WallTime, series);
    if (!exdate.includes(at)) exdate = [...exdate, at].sort((a, b) => a - b);
    date.value = '';
    dateCheck();
    render();
    report();
  };
  add.addEventListener('click', addDate);
  // Enter adds the date instead of submitting the form the editor is in.
  date.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    addDate();
  });
  const { part: datePart, box: dateBox, check: dateCheck } = labelled(msgs.exceptionDate, date, dateProblem);
  dateBox.append(...nativeToggle(env, [date], () => msgs.pickException));
  const addRow = make('span', { className: 'fs-recurrence-add' });
  dateBox.replaceWith(addRow);
  addRow.append(dateBox, add);
  skipped.append(list, ...(readOnly ? [] : [datePart]));
  render();

  const update = () => {
    const f = freq.value as Frequency | '';
    if (f) intervalPart.label.textContent = msgs.interval(f);
    show(intervalPart.part, !!f);
    show(days, f === 'WEEKLY');
    show(pattern, (f === 'MONTHLY' || f === 'YEARLY') && !kept);
    if (!pattern.hidden) {
      show(monthPart, f === 'YEARLY');
      show(monthDayPart, on.value === 'day');
      show(pair, on.value === 'weekday');
    }
    checkMonthDay();
    show(endPart, !!f);
    show(countPart, !!f && ends.value === 'count');
    show(untilPart, !!f && ends.value === 'until');
    show(skipped, !!f);
  };
  // On input, not change: the report that follows reads the parts this shows or hides.
  freq.addEventListener('input', update);
  ends.addEventListener('input', update);
  for (const c of [on, monthDay, month]) c.addEventListener('input', update);
  element.append(freqPart.part, keptNote, intervalPart.part, days, pattern, endPart, countPart, untilPart, skipped);
  update();
  if (readOnly) {
    for (const c of [interval, count, until]) c.readOnly = true;
    // aria-readonly as in `timeInput` for the date input; a select or checkbox has no native readonly.
    for (const c of [until, freq, ends, month, on, monthDay, nth, weekday, ...boxes]) c.setAttribute('aria-readonly', 'true');
    const select = (e: Event) => e.target instanceof HTMLSelectElement;
    element.addEventListener('keydown', (e) => select(e) && !e.ctrlKey && !e.metaKey && e.key !== 'Tab' && e.key !== 'Escape' && e.preventDefault(), true);
    element.addEventListener('mousedown', (e) => select(e) && e.preventDefault(), true);
    element.addEventListener('click', (e) => e.target instanceof HTMLInputElement && e.target.type === 'checkbox' && e.preventDefault(), true);
  }
  container.append(element);

  const problems: readonly (readonly [HTMLInputElement, () => string])[] = [
    [interval, whole(interval)],
    [count, whole(count)],
    [until, untilProblem],
    [date, dateProblem],
  ];
  const read = (): RecurrenceValue | undefined => {
    const f = freq.value as Frequency | '';
    if (!f) return readRecurrence(null, exdate, given, series);
    const weekdays = boxes.filter((b) => b.checked).map((b) => b.value as Weekday);
    if (problems.some(([c, problem]) => !c.disabled && problem()) || (f === 'WEEKLY' && !weekdays.length) || noSuchDay()) return undefined;
    const kind = ends.value as EndChoice['kind'];
    const end: EndChoice = kind === 'count' ? { kind, count: Number(count.value) } : kind === 'until' ? { kind, date: until.valueAsNumber as WallTime } : { kind };
    const monthly: MonthlyPattern =
      on.value === 'day' ? { kind: 'day', day: Number(monthDay.value) } : { kind: 'weekday', nth: Number(nth.value) as Nth, weekday: weekday.value as Weekday };
    return readRecurrence({ freq: f, interval: Number(interval.value), weekdays, monthly, month: Number(month.value), end }, exdate, given, series);
  };
  const report = reporting(element, read, given, options.onChange);
  return { element, read, focus: () => (freq.disabled ? interval : freq).focus(), destroy: () => element.remove() };
}
