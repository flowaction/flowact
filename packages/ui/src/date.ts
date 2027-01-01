// DatePicker and Calendar over the date editor of @flowact/time-editor, which the Gantt, the grid and the Scheduler
// open too, so there is one calendar in the product. What is added here is what a form control needs around it: ISO
// text values, the name in a form, a reset, dates that cannot be picked, and a value the app owns.
import { createInlineDateGrid, createPlainRangeEditor, createPlainTimeEditor, dateGrid, DEFAULT_MESSAGES, segmentedInput, type DateGrid, type DateGridLimits, type InlineDateGrid, type TimeEditorMessages, type TimeEditor, type TimeEditorOptions, type TimeRangeEditor, type TimeRangeEditorOptions } from '@flowact/time-editor';
import { FIELD_CLASS } from './field.ts';
import { FIELD_NAMES, focusInside } from './page.ts';
import { adoptWith } from './style.ts';
import type { Attrs } from './types.ts';
import { weekOf, weekRules } from './week.ts';

/** Both ends as `YYYY-MM-DD`, the last day included; null for an end that is not set. */
export interface DateRange {
  readonly start: string | null;
  readonly end: string | null;
}
/** `YYYY-MM-DD`, a range of them, or null for none. */
export type DateValue = string | DateRange | null;

/** Every word the two put on screen or in the accessibility tree by themselves. Month and day names follow `locale`. */
export type DateMessages = Pick<
  TimeEditorMessages,
  | 'incomplete' | 'emptySegment' | 'start' | 'end' | 'endBeforeStart' | 'rangeDays' | 'clear' | 'pickDate' | 'pickRange' | 'pickEnd' | 'picked' | 'pickedRange'
  | 'previousMonth' | 'nextMonth' | 'showMonth' | 'showYear' | 'weekNumber' | 'week' | 'shortcuts'
> & {
  /** Names a picker nothing else names. */
  date: string;
  /** Shown in a DatePicker of weeks, after the first day of the week. */
  weekOf: (week: number, year: number) => string;
  /** Shown, and keeps the form from being sent, while the entered date is one that cannot be picked. */
  unavailable: string;
};

/** What a DatePicker and a Calendar share, apart from the value. */
export interface DateOptions {
  /** The first and the last day that can be picked, `YYYY-MM-DD`. */
  min?: string;
  max?: string;
  /** Says for a `YYYY-MM-DD` day whether it cannot be picked. A range may still run over such a day, unless it is `unbroken`. */
  isDateDisabled?: (date: string) => boolean;
  /** With `range`: it may not run over a day that cannot be picked, as a stay in a room may not. */
  unbroken?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  /** Name in a form. An empty value sends nothing. A range sends its start under it. */
  name?: string;
  /** The name a range sends its end under. Default: `name`, which then comes twice, the start first. */
  endName?: string;
  /** BCP 47 locale of the texts, the order of the parts and the calendar. Default: the browser's. */
  locale?: string;
  /** First day of a week, whatever the locale: 1 for Monday, 0 for Sunday, up to 6 for Saturday. Default: 1, and with `unit="week"` the locale's. */
  weekStart?: number;
  /** Shows ISO week numbers. With `unit="week"` they are always there, and numbered as the locale does. */
  weekNumbers?: boolean;
  /** Months side by side, for a range only. Default: 2 in a DatePicker, 1 in a Calendar. */
  months?: number;
  messages?: Partial<DateMessages>;
}

/** The value of one date or, with `range`, of a start and an end. Leave `value` out to let the component keep it. */
export type DateBinding =
  | {
      range?: false;
      /**
       * With `'week'` a pick takes the whole week, as `locale` starts and numbers it. The value is the first day of that
       * week, and any other day of it is read as that one. `min` and `max` let in the weeks that hold them, and
       * `isDateDisabled` is asked about the first day. Default: `'day'`.
       */
      unit?: 'day' | 'week';
      value?: string | null; defaultValue?: string | null; onChange?: (value: string | null) => void;
    }
  | { range: true; unit?: undefined; value?: DateRange | null; defaultValue?: DateRange | null; onChange?: (value: DateRange | null) => void };

export interface DatePickerOptions extends DateOptions {
  size?: 'sm' | 'md' | 'lg';
  /** The button that empties it. Default: shown while there is a value. */
  clearable?: boolean;
}
/** A named value beside the calendar or the times, such as "Last 7 days". The function gets the time now, written as a value of the picker is, at each pick. */
export interface PickerPreset<V> {
  readonly label: string;
  readonly value: V | ((now: string) => V);
}
/** `presets` are listed beside the calendar. One that starts or ends on a day that cannot be picked is off. */
export type DatePickerProps = DatePickerOptions &
  ((Extract<DateBinding, { range: true }> & { presets?: readonly PickerPreset<DateRange | null>[] }) | (Exclude<DateBinding, { range: true }> & { presets?: readonly PickerPreset<string | null>[] }));
export type CalendarProps = DateOptions & DateBinding;

/** What a framework package hands over on every render. */
export interface DateState extends DatePickerOptions {
  range?: boolean;
  /** `'week'` in a DatePicker or a Calendar, `'quarter'` in a MonthPicker. */
  unit?: 'day' | 'week' | 'month' | 'quarter' | undefined;
  value?: DateValue | undefined;
  defaultValue?: DateValue | undefined;
  onChange?: ((value: DateValue) => void) | undefined;
  presets?: readonly PickerPreset<DateValue>[] | undefined;
  /** `id` and the ARIA attributes for the control. */
  aria?: Attrs | undefined;
}
export interface DateHandle {
  /** Takes what the last render said. Also puts back a value the app did not accept. */
  update(state: DateState): void;
  focus(): void;
  destroy(): void;
}

/** The props the wrappers read. The rest goes to the root element, `id` and ARIA to the control. */
export const DATE_PROPS = [
  'range', 'unit', 'value', 'defaultValue', 'onChange', 'min', 'max', 'isDateDisabled', 'unbroken', 'disabled', 'readOnly', 'required', 'name', 'endName', 'locale', 'weekStart', 'weekNumbers', 'months', 'messages', 'size', 'clearable', 'presets',
  // TimePicker, DateTimePicker and MonthPicker go through the same wrappers.
  'step', 'seconds', 'hourCycle', 'picker', 'isTimeDisabled', 'isMonthDisabled', 'placeholder',
] as const;

const OWN: Pick<DateMessages, 'date' | 'weekOf' | 'unavailable'> = { date: 'Date', weekOf: (week, year) => `Week ${week}, ${year}`, unavailable: 'This date is not available' };
export const DATE_MESSAGES: DateMessages = { ...DEFAULT_MESSAGES, ...OWN };

/** Splits what is left of the props into the control's (`id`, `aria-*`) and the root element's. */
export function splitControl(rest: Readonly<Record<string, unknown>>): { control: Attrs; root: Record<string, unknown> } {
  const control: Record<string, string | undefined> = {};
  const root: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(rest)) {
    if (name === 'id' || name.startsWith('aria-')) control[name] = value === undefined || value === null ? undefined : String(value);
    else root[name] = value;
  }
  return { control, root };
}

const DATE_CSS =
  '.fs-date-picker{display:inline-block;box-sizing:border-box;min-width:0;max-width:100%}' +
  '.fs-date-picker > :is(.fs-time-editor,.fs-time-range){display:grid;justify-items:stretch}.fs-date-picker .fs-time-field{width:100%}.fs-date-picker .fs-time-field > .fs-segments{flex:1 1 auto}' +
  '.fs-date-picker > [data-size="sm"]{--fs-control-md:var(--fs-control-sm)}.fs-date-picker > [data-size="lg"]{--fs-control-md:var(--fs-control-lg)}' +
  '.fs-date-picker .fs-date-fixed .fs-time-clear{display:none}.fs-date-picker .fs-time-field.is-disabled > .fs-btn:disabled{opacity:1}' +
  // The length of a range is read out with the group. As a line of text it would move what is below on every pick.
  '.fs-date-picker .fs-time-range-length{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}' +
  '.fs-date-note:empty{display:none}.fs-date-week{color:var(--fs-muted-fg);white-space:nowrap}.fs-date-week:empty{display:none}' +
  // The basic picker takes days. Picking a whole month belongs to the schedule views.
  ':is(.fs-date-picker,.fs-calendar) .fs-date-grid > .fs-date-grid-head{display:none}' +
  // The popover's lists: presets and times.
  '.fs-date-picker .fs-time-picker [role=option][hidden]{display:none}.fs-date-picker .fs-time-picker [role=option][aria-disabled="true"]{opacity:.5;cursor:not-allowed}' +
  '.fs-date-picker .fs-time-picker ul.fs-menu{min-width:140px}@media (max-width:640px){.fs-date-picker .fs-time-picker:popover-open{flex-wrap:wrap}.fs-date-picker .fs-time-section[data-slot="shortcuts"]{flex:1 0 100%}}' +
  '.fs-date-picker .fs-time-editor-zone:empty{display:none}' +
  '.fs-date-picker > .fs-no-toggle .fs-time-field > :is(.fs-time-picker-button,.fs-field-sep){display:none}' +
  '.fs-calendar{position:relative;display:inline-block;max-width:100%;overflow:auto;font-family:var(--fs-font);color:var(--fs-fg)}.fs-calendar.is-disabled td{opacity:.6}' +
  '.fs-calendar .fs-date-grid{padding:4px}.fs-calendar > .fs-date-store{position:absolute;inset-block-start:0;inset-inline-start:0;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none}';
/** Both look the same outside the popover, so they share one string. */
export const adoptDateStyle = adoptWith(DATE_CSS);

const DAY = 86_400_000;
const dayOf = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / DAY;
const isoOf = (day: number): string => new Date(day * DAY).toISOString().slice(0, 10);
/** A `YYYY-MM-DD` that names a day, else null: an app's value may be any text. */
const checked = (iso: string | null | undefined): string | null => (iso && /^\d{4}-\d\d-\d\d$/.test(iso) && !Number.isNaN(dayOf(iso)) && isoOf(dayOf(iso)) === iso ? iso : null);
const byWeek = (state: DateState): boolean => state.unit === 'week' && state.range !== true;
/** As `checked`, and with weeks the first day of the week that day is in. */
const dayText = (iso: string | null | undefined, state: DateState): string | null => {
  const day = checked(iso);
  return day !== null && byWeek(state) ? isoOf(weekOf(dayOf(day), weekRules(state.locale, state.weekStart)).start) : day;
};
/** What a grid of weeks takes more than one of days. */
const weekGrid = (state: DateState) => {
  if (!byWeek(state)) return { weekNumbers: state.weekNumbers === true };
  const weekNumbering = weekRules(state.locale, state.weekStart);
  return { unit: 'week', weekStart: weekNumbering.firstDay, weekNumbering } as const;
};
const EMPTY: DateRange = { start: null, end: null };
type Check = (text: string | null | undefined, state: DateState) => string | null;
declare const process: { env: Record<string, string | undefined> };
const told = new Set<string>();
/** Says once for a text, while the app is developed, that it is not read. A wrong time on screen would say nothing. */
function misread(text: string, form: string): void {
  try {
    if (process.env['NODE_ENV'] === 'production') return;
  } catch {
    // A page without a bundler has no `process`.
  }
  if (told.has(text)) return;
  told.add(text);
  console.warn(`flowact: "${text}" is not read as a value. Write it as ${form}, without a time zone.`);
}
const same = (a: DateRange, b: DateRange): boolean => a.start === b.start && a.end === b.end;

const unavailable = (state: DateState, iso: string): boolean => (state.min !== undefined && iso < state.min) || (state.max !== undefined && iso > state.max) || state.isDateDisabled?.(iso) === true;

/**
 * The last day a range from `from` towards `to` reaches with no day on the way that cannot be picked.
 * Limit: asks the app day by day, so a range over centuries is slow; cache by day if that is ever real.
 */
function reach(state: DateState, from: number, to: number): number {
  const way = Math.sign(to - from);
  let day = from;
  while (day !== to && !unavailable(state, isoOf(day + way))) day += way;
  return day;
}
/** Whether an `unbroken` range from `start` to `end` runs over a day that cannot be picked. */
const broken = (state: DateState, start: string | null | undefined, end: string | null | undefined): boolean =>
  state.unbroken === true && state.range === true && !!start && !!end && start < end && reach(state, dayOf(start), dayOf(end)) !== dayOf(end);

let serial = 0;

/** The text that names the control: its own ARIA name, the label element that points at it, the label of the Field around it, or the kit's word. */
export function nameOf(root: HTMLElement, state: DateState, word: string = state.messages?.date ?? OWN.date): string {
  const { aria = {} } = state;
  if (typeof aria['aria-label'] === 'string') return aria['aria-label'];
  const tree = root.getRootNode() as Document | ShadowRoot;
  const by = typeof aria['aria-labelledby'] === 'string' ? aria['aria-labelledby'].split(/\s+/).map((id) => tree.getElementById(id)) : [];
  const label = typeof aria['id'] === 'string' ? tree.querySelector(`label[for="${CSS.escape(aria['id'])}"]`) : null;
  // A label around the picker holds the picker's own text too.
  const words = (el: Element | null) => [...(el?.childNodes ?? [])].filter((node) => !node.contains(root)).map((node) => node.textContent).join('').trim();
  const field = root.closest(`.${FIELD_CLASS.root.split(' ')[1]}`)?.querySelector(`:scope > .${FIELD_CLASS.label}`) ?? null;
  const text = [...by, label ?? root.closest('label') ?? field].map(words).find(Boolean);
  return text ?? word;
}

/** The editor's table of texts. Functions look the app's up when called, so an inline one does not remake the editor. */
function messagesFor(state: () => DateState, defaults: object = DATE_MESSAGES): TimeEditorMessages {
  const entries = Object.entries({ ...defaults, ...given(state().messages) }).map(([key, value]) => [
    key,
    typeof value === 'function' ? (...args: never[]) => ((state().messages?.[key as keyof DateMessages] ?? value) as (...args: never[]) => string)(...args) : value,
  ]);
  return Object.fromEntries(entries) as TimeEditorMessages;
}
const given = <T extends object>(o: T | undefined): Partial<T> => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined)) as Partial<T>;

/** What the date grid refuses. A limit with a time counts by its day. */
function limitsOf({ min, max, isDateDisabled, disabled, readOnly, unbroken }: DateState): DateGridLimits {
  const day = (iso: string | undefined) => (iso === undefined ? undefined : ({ wall: dayOf(iso.slice(0, 10)) * DAY, dateOnly: true } as NonNullable<DateGridLimits['min']>));
  return { min: day(min), max: day(max), unavailable: isDateDisabled && (({ wall }) => isDateDisabled(isoOf(wall / DAY))), disabled, readOnly, unbroken };
}
/**
 * Marks the options of a list in the editor's popover that cannot be picked, takes the hidden ones out of the way of the
 * keys, and stops a press and Enter on the rest. `blocked` is asked for each index as the popover opens.
 */
export function guardOptions(list: HTMLElement | null, blocked: (index: number) => false | 'off' | 'hidden'): void {
  const popup = list?.closest<HTMLElement>('[popover]');
  if (!list || !popup) return;
  const items = [...list.children] as HTMLElement[];
  const active = () => items.find((item) => item.id !== '' && item.id === list.getAttribute('aria-activedescendant'));
  const press = (key: string) => {
    const from = active();
    list.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
    return active() !== from;
  };
  let settling = false;
  /** On from a hidden option the way the key went, and back when there is none that way. */
  const settle = (key: string) => {
    settling = true;
    for (const way of [key, key === 'ArrowUp' ? 'ArrowDown' : 'ArrowUp']) while (active()?.hidden && press(way));
    settling = false;
  };
  // After the editor's own listener, which moves to the option nearest the value.
  popup.addEventListener('beforetoggle', (e) => {
    if ((e as ToggleEvent).newState !== 'open') return;
    items.forEach((item, index) => {
      const why = blocked(index);
      item.hidden = why === 'hidden';
      if (why) item.setAttribute('aria-disabled', 'true');
      else item.removeAttribute('aria-disabled');
    });
    settle('ArrowDown');
  });
  list.addEventListener('keydown', (e) => {
    if (!settling) settle(['ArrowUp', 'PageUp', 'End'].includes(e.key) ? 'ArrowUp' : 'ArrowDown');
  });
  const stop = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const off = (item: Element | null | undefined) => item?.getAttribute('aria-disabled') === 'true';
  popup.addEventListener('click', (e) => off((e.target as HTMLElement).closest('[role=option]')) && list.contains(e.target as Node) && stop(e), true);
  popup.addEventListener('keydown', (e) => e.key === 'Enter' && e.target === list && off(active()) && stop(e), true);
}

/** The value both components keep over their native date inputs, the one a form reads. */
export function store(root: HTMLElement, first: DateState, written: (byApp: boolean) => void, accepted: () => DateRange | undefined, typing: () => boolean = () => false, valid: Check = dayText, form = 'YYYY-MM-DD') {
  const take = (text: string | null | undefined, of: DateState): string | null => {
    const taken = valid(text, of);
    if (text && taken === null) misread(text, form);
    return taken;
  };
  /** A limit that is no value is none. */
  const limited = ({ min, max, ...rest }: DateState): DateState => {
    const [from, to] = [take(min, rest), take(max, rest)];
    return { ...rest, ...(from !== null && { min: from }), ...(to !== null && { max: to }) };
  };
  let state = limited(first);
  const readAs = (value: DateValue | undefined): DateRange =>
    typeof value === 'string' ? { start: take(value, state), end: null } : value ? { start: take(value.start, state), end: take(value.end, state) } : EMPTY;
  let current = readAs(state.value ?? state.defaultValue);
  const initial = current;
  let inputs: readonly HTMLInputElement[] = [];
  let quiet = false;

  const out = (value: DateRange): DateValue => (!state.range ? value.start : value.start === null && value.end === null ? null : value);
  let fieldName: string | undefined;
  /** An empty native date input sends its name with no text, so the name is there only with a value. */
  const names = () =>
    inputs.forEach((input, i) => {
      const own = state.name ?? fieldName;
      const name = i === 0 ? own : (state.endName ?? own);
      if (!name || !input.value) input.removeAttribute('name');
      // Written again, even the same name is a change to the Field watching for one.
      else if (input.name !== name) input.name = name;
    });
  const write = (next: DateRange) => {
    current = next;
    quiet = true;
    inputs.forEach((input, i) => (input.value = (i === 0 ? next.start : next.end) ?? ''));
    for (const input of inputs) input.dispatchEvent(new Event('input', { bubbles: true }));
    quiet = false;
    names();
    written(true);
  };
  const onInput = (e: Event) => {
    if (!inputs.includes(e.target as HTMLInputElement)) return;
    // The app's own write is not an edit, so the form around does not hear of one.
    if (quiet) return e.stopPropagation();
    names();
    const next = accepted();
    if (next === undefined || same(next, current)) return;
    current = next;
    written(false);
    state.onChange?.(out(next));
  };
  const tree = root.getRootNode();
  const onReset = (e: Event) => {
    if (inputs[0]?.form !== e.target) return;
    // After the browser has emptied the inputs, and only when nothing stopped the reset.
    setTimeout(() => {
      if (e.defaultPrevented || !root.isConnected) return;
      const next = state.defaultValue === undefined ? initial : readAs(state.defaultValue);
      const changed = !same(next, current);
      write(next);
      if (changed) state.onChange?.(out(next));
    });
  };
  root.addEventListener('input', onInput);
  tree.addEventListener('reset', onReset);
  return {
    get state() {
      return state;
    },
    get current() {
      return current;
    },
    read: readAs,
    /** Writes the value where the text says another day of its week. */
    settle() {
      const text = inputs[0]?.value;
      if (text && text !== current.start && valid(text, state) === current.start) write(current);
    },
    /** Takes over new inputs that already show `current`. */
    adopt(next: readonly HTMLInputElement[]) {
      inputs = next;
      for (const input of inputs)
        FIELD_NAMES.set(input, (name) => {
          fieldName = name;
          // The name is the value's, not that of the month in it.
          for (const part of root.querySelectorAll<HTMLInputElement>('input[name],select[name]')) if (!inputs.includes(part)) part.removeAttribute('name');
          names();
        });
      names();
    },
    /** True when a value came from outside and was written. */
    update(next: DateState): boolean {
      state = limited(next);
      names();
      if (state.value === undefined) return false;
      const value = readAs(state.value);
      // A refused value goes back once the user has left the field: under the next key it would mix with it.
      if (same(value, current) || typing()) return false;
      write(value);
      return true;
    },
    destroy() {
      root.removeEventListener('input', onInput);
      tree.removeEventListener('reset', onReset);
    },
  };
}

const textsOf = (state: DateState): string => JSON.stringify(state.messages ?? null);

/** What tells a time or a date and time from a date. */
export interface PickerKind {
  /** The `type` of the editor's native input. */
  readonly type: 'date' | 'time' | 'datetime-local';
  /** The editors of one value and of a range. Those of a date have no list of times. */
  readonly one: (root: HTMLElement, options: TimeEditorOptions) => TimeEditor;
  readonly range: (root: HTMLElement, options: TimeRangeEditorOptions) => TimeRangeEditor;
  readonly messages: { readonly unavailable: string };
  /** The word that names it when nothing else does. */
  word(state: DateState): string;
  /** The value as the picker writes it, null for a text that is none. */
  readonly check: Check;
  /** How a value is written, for the note about one that is none. */
  readonly form: string;
  /** On the editor's axis: ms of the wall clock. */
  value(iso: string): number;
  blocked(state: DateState, iso: string): boolean;
  /** More of the editor's options, and what of the state only a new editor can show. */
  options(state: DateState, dateGrid: DateGrid): Partial<Omit<TimeEditorOptions, 'value' | 'recordZone' | 'shortcuts' | 'onChange'>>;
  shape(state: DateState): readonly unknown[];
  /** Keeps what cannot be picked out of the popover. */
  guard?(editor: HTMLElement, state: () => DateState): { mark(): void };
}
const DATE: PickerKind = {
  type: 'date',
  one: createPlainTimeEditor,
  range: createPlainRangeEditor,
  messages: DATE_MESSAGES,
  word: (state) => state.messages?.date ?? OWN.date,
  check: dayText,
  form: 'YYYY-MM-DD',
  value: (iso) => dayOf(iso) * DAY,
  blocked: unavailable,
  options: (state, dateGrid) => ({ dateOnly: true, dateGrid, weekStart: state.weekStart ?? 1 }),
  shape: (state) => [state.unit, state.weekStart, state.weekNumbers, state.months],
};

/** Fills `root` with the date editor. Client only: the server draws the root empty. */
export const mountDatePicker = (root: HTMLElement, first: DateState): DateHandle => mountPicker(root, first, DATE);

export function mountPicker(root: HTMLElement, first: DateState, kind: PickerKind): DateHandle {
  adoptDateStyle(root);
  let editor: TimeEditor | TimeRangeEditor;
  let guard: { mark(): void } | undefined;
  let limitsChanged: (() => void) | undefined;
  const grid: DateGrid = (context) =>
    dateGrid({ ...context, ...weekGrid(kept.state), limits: () => limitsOf(kept.state), watchLimits: (changed) => void (limitsChanged = changed) });
  let inputs: HTMLInputElement[] = [];
  let notes: HTMLElement[] = [];
  /** The number of the week, after the date in a picker of weeks. */
  let week: HTMLElement | undefined;
  let flagged: string[] = [];
  let shape = '';
  /** From the first key in the text of the date until focus leaves that text. */
  let typing = false;
  /** What only a new editor can show. */
  const shapeOf = (s: DateState) => JSON.stringify([s.range, s.locale, s.readOnly, nameOf(root, s, kind.word(s)), textsOf(s), s.presets?.map((preset) => preset.label), kind.shape(s)]);

  const kept = store(root, first, () => check(), () => {
    const value = editor.read();
    if (value === undefined) return undefined;
    // Read from the inputs: the editor gives a range as it was handed in until an end is edited.
    return { start: kind.check(inputs[0]!.value, kept.state), end: kind.check(inputs[1]?.value, kept.state) };
  }, () => typing, kind.check, kind.form);

  /** Marks a complete date that cannot be picked. A part-typed one is the editor's own business. */
  function check() {
    const text = kept.state.messages?.unavailable ?? kind.messages.unavailable;
    if (week) {
      const first = kind.check(inputs[0]!.value, kept.state);
      const { number, year } = first === null ? { number: 0, year: 0 } : weekOf(dayOf(first), weekRules(kept.state.locale, kept.state.weekStart));
      const words = first === null ? '' : (kept.state.messages?.weekOf ?? OWN.weekOf)(number, year);
      if (week.textContent !== words) week.textContent = words;
    }
    inputs.forEach((input, i) => {
      const iso = kind.check(input.value, kept.state);
      const bad = iso !== null && (kind.blocked(kept.state, iso) || (i === 1 && broken(kept.state, kind.check(inputs[0]!.value, kept.state), iso)));
      if (bad) {
        input.setCustomValidity(text);
        input.setAttribute('aria-invalid', 'true');
      } else if (flagged[i]) {
        // Only its own mark: the editor may have put another there since.
        if (input.validationMessage === flagged[i]) input.setCustomValidity('');
        if (!input.validity.customError) input.removeAttribute('aria-invalid');
      }
      const invalid = kept.state.aria?.['aria-invalid'];
      if (!bad && invalid !== undefined && invalid !== 'false') input.setAttribute('aria-invalid', invalid === true ? 'true' : invalid);
      flagged[i] = bad ? text : '';
      if (notes[i]!.textContent !== flagged[i]) notes[i]!.textContent = flagged[i]!;
    });
  }
  let marked = false;
  /** Whether this put `required` on the inputs: a Field around puts its own there, which has to stay. */
  let required = false;

  const dress = () => {
    const { state } = kept;
    const el = editor.element;
    const aria = state.aria ?? {};
    const size = state.size === 'sm' || state.size === 'lg' ? state.size : undefined;
    if (size) el.dataset['size'] = size;
    else delete el.dataset['size'];
    el.classList.toggle('fs-date-fixed', state.clearable === false);
    const off = state.disabled === true;
    const field = el.querySelector('.fs-time-field')!;
    field.classList.toggle('is-disabled', off);
    for (const button of field.querySelectorAll<HTMLButtonElement>(':scope > button')) button.disabled = off;
    if (typeof aria['id'] === 'string') inputs[0]!.id = aria['id'];
    else inputs[0]!.removeAttribute('id');
    const described = typeof aria['aria-describedby'] === 'string' ? aria['aria-describedby'] : '';
    inputs.forEach((input, i) => {
      if (state.required === true || required) input.required = state.required === true;
      input.disabled = off;
      input.min = kind.check(state.min, state) ?? '';
      input.max = kind.check(state.max, state) ?? (kind.type === 'date' ? '9999-12-31' : '');
      const own = input.dataset['fsNote'] ??= input.getAttribute('aria-describedby') ?? '';
      const ids = [described, own, week?.id, notes[i]!.id].filter(Boolean).join(' ');
      if (input.getAttribute('aria-describedby') !== ids) input.setAttribute('aria-describedby', ids);
      // The app took its mark back.
      if (marked && aria['aria-invalid'] === undefined && !flagged[i] && !input.validity.customError) input.removeAttribute('aria-invalid');
    });
    marked = aria['aria-invalid'] !== undefined;
    required = state.required === true;
    check();
    guard?.mark();
    limitsChanged?.();
  };

  const build = () => {
    editor?.destroy();
    const { state, current } = kept;
    shape = shapeOf(state);
    const at = (iso: string | null) => (iso === null ? null : ({ wall: kind.value(iso), dateOnly: kind.type === 'date' } as TimeEditorOptions['value']));
    const options = {
      label: nameOf(root, state, kind.word(state)),
      segmentedInput: kind === DATE && byWeek(state) ? (context: Parameters<typeof segmentedInput>[0]) => segmentedInput({ ...context, dayStep: 7 }) : segmentedInput,
      readOnly: state.readOnly === true,
      locale: state.locale,
      messages: messagesFor(() => kept.state, kind.messages),
      ...kind.options(state, grid),
    };
    /** What a preset gives now. */
    const preset = (index: number, now = Date.now()): DateRange => {
      const { value } = kept.state.presets![index]!;
      const local = new Date(now - new Date(now).getTimezoneOffset() * 60_000).toISOString();
      const text = kind.type === 'date' ? local.slice(0, 10) : kind.type === 'time' ? local.slice(11, 19) : local.slice(0, 19);
      return kept.read(typeof value === 'function' ? value(kind.check(text, kept.state)!) : value);
    };
    const shortcuts = <T>(of: (range: DateRange) => T) => state.presets?.map(({ label }, index) => ({ label, value: () => of(preset(index)) }));
    editor = state.range
      ? kind.range(root, { ...options, start: at(current.start), end: at(current.end), months: state.months ?? 2, shortcuts: shortcuts(({ start, end }) => ({ start: at(start), end: at(end) })) })
      : kind.one(root, { ...options, value: at(current.start), shortcuts: shortcuts(({ start }) => at(start)) });
    guardOptions(editor.element.querySelector('[data-slot="shortcuts"] [role=listbox]'), (index) => {
      const { start, end } = preset(index);
      return ([start, end].some((iso) => iso !== null && kind.blocked(kept.state, iso)) || broken(kept.state, start, end)) && 'off';
    });
    // The editor pins the direction it was made in. Without the pin it follows the page when that changes.
    editor.element.removeAttribute('dir');
    inputs = [...editor.element.querySelectorAll<HTMLInputElement>(`input[type="${kind.type}"]`)];
    flagged = inputs.map(() => '');
    marked = false;
    required = false;
    notes = inputs.map(() => {
      const note = root.ownerDocument.createElement('span');
      note.className = 'fs-help is-error fs-date-note';
      note.id = `fs-date${++serial}-note`;
      editor.element.append(note);
      return note;
    });
    week = undefined;
    if (kind === DATE && byWeek(state)) {
      week = root.ownerDocument.createElement('span');
      week.className = 'fs-date-week';
      week.id = `fs-date${++serial}-week`;
      editor.element.querySelector('.fs-segments')!.after(week);
    }
    kept.adopt(inputs);
    guard = kind.guard?.(editor.element, () => kept.state);
    dress();
  };
  // After the editor's own check of an input it leaves, which clears every mark.
  const onLeave = (e: FocusEvent) => {
    const text = (e.target as HTMLElement).closest('.fs-segments');
    if (typing && text && !text.contains(e.relatedTarget as Node | null)) {
      typing = false;
      if (!kept.update(kept.state) && week) kept.settle();
    }
    check();
  };
  const onKey = (e: KeyboardEvent) => {
    // Enter may send the form with the text as it stands, and an arrow goes on from the first day of the week.
    if (week && ['Enter', 'ArrowUp', 'ArrowDown'].includes(e.key)) kept.settle();
    if (e.key !== 'Tab' && (e.target as HTMLElement).closest('.fs-segments')) typing = true;
  };
  // WebKit does not focus a button that was clicked, and a popover that closes gives focus back to whatever had it.
  const onPress = (e: MouseEvent) => (e.target as Element).closest('button')?.focus();
  /** A press beside the parts goes to the nearest one, as in a native date input. The parts alone are low and narrow targets. */
  const onBeside = (e: MouseEvent) => {
    const target = e.target as Element;
    if (e.button !== 0 || target.closest('input,button,[popover]')) return;
    const parts = [...(target.closest('.fs-time-field')?.querySelectorAll<HTMLElement>('.fs-segments > input:not(:disabled)') ?? [])];
    const away = (part: HTMLElement) => {
      const { left, right } = part.getBoundingClientRect();
      return Math.max(left - e.clientX, e.clientX - right);
    };
    if (parts.length === 0) return;
    // The browser would take focus away again.
    e.preventDefault();
    parts.reduce((near, part) => (away(part) < away(near) ? part : near)).focus();
  };
  root.addEventListener('mousedown', onBeside);
  root.addEventListener('focusout', onLeave);
  root.addEventListener('keydown', onKey, true);
  root.addEventListener('click', onPress, true);
  build();
  const free = focusInside(root, () => editor.focus());
  return {
    update(next) {
      const wrote = kept.update(next);
      if (shapeOf(next) !== shape) build();
      else dress();
      if (wrote) check();
    },
    focus: () => editor.focus(),
    destroy() {
      free();
      root.removeEventListener('mousedown', onBeside);
      root.removeEventListener('focusout', onLeave);
      root.removeEventListener('keydown', onKey, true);
      root.removeEventListener('click', onPress, true);
      kept.destroy();
      editor.destroy();
    },
  };
}

/** Fills `root` with the date editor's calendar, open on the page instead of in a popover. */
export function mountCalendar(root: HTMLElement, first: DateState): DateHandle {
  adoptDateStyle(root);
  let inputs: HTMLInputElement[] = [];
  let grid: InlineDateGrid | undefined;
  let shape = '';
  const shapeOf = (s: DateState) => JSON.stringify([s.range, s.unit, s.locale, s.weekStart, s.weekNumbers, s.months, nameOf(root, s), textsOf(s)]);
  const kept = store(
    root,
    first,
    (byApp) => {
      if (byApp) grid?.update();
    },
    () => ({ start: dayText(inputs[0]!.value, kept.state), end: dayText(inputs[1]?.value, kept.state) }),
  );

  const dress = () => {
    const { state } = kept;
    root.classList.toggle('is-disabled', state.disabled === true);
    for (const name of ['id', 'aria-describedby'] as const) {
      const value = state.aria?.[name];
      if (typeof value === 'string') grid!.element.setAttribute(name, value);
      else grid!.element.removeAttribute(name);
    }
    for (const input of inputs) {
      input.required = state.required === true;
      input.disabled = state.disabled === true;
    }
    grid!.update(limitsOf(state));
  };

  const build = () => {
    grid?.destroy();
    const { state, current } = kept;
    shape = shapeOf(state);
    inputs = (state.range ? [current.start, current.end] : [current.start]).map((value) => {
      const input = root.ownerDocument.createElement('input');
      input.type = 'date';
      input.className = 'fs-date-store';
      input.tabIndex = -1;
      input.setAttribute('aria-hidden', 'true');
      input.value = value ?? '';
      // The browser takes focus there for a missing required value.
      input.addEventListener('focus', () => grid?.focus());
      return input;
    });
    root.replaceChildren(...inputs);
    grid = createInlineDateGrid(root, {
      ...limitsOf(state),
      input: inputs[0]!,
      end: inputs[1],
      label: nameOf(root, state),
      locale: state.locale,
      weekStart: state.weekStart ?? 1,
      ...weekGrid(state),
      months: state.months ?? 1,
      messages: messagesFor(() => kept.state),
    });
    kept.adopt(inputs);
    dress();
  };
  build();
  const free = focusInside(root, () => grid?.focus());
  return {
    update(next) {
      kept.update(next);
      if (shapeOf(next) !== shape) build();
      else dress();
    },
    focus: () => grid?.focus(),
    destroy() {
      free();
      kept.destroy();
      grid?.destroy();
      root.replaceChildren();
    },
  };
}
