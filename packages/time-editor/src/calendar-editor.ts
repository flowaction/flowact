import { WorkCalendar, type CalendarSpec, type DayHours } from '@flowact/scheduling';
import { dateText } from '@flowact/time';
import { adoptStyle } from '@flowact/ui-css';
import { WORK_CALENDAR_MESSAGES, type WorkCalendarMessages } from './calendar-messages.ts';
import { envOf, gridFor, mark, nativeToggle, part, segmentsFor, type TimeEditorOptions } from './editor.ts';

/** One day's exception: its hours and, when it has one, its name. */
type Exception = readonly [day: number, hours: DayHours, name?: string];
interface DateRange {
  readonly from: number;
  readonly to: number;
  readonly week: readonly DayHours[];
  readonly name?: string;
}
/** What the editor holds between edits, as the rows read it. */
interface Draft {
  week: readonly DayHours[];
  exceptions: readonly Exception[];
  weeks: readonly DateRange[];
}
/** Days in a row with the same hours and name, shown as one line. `to` is the last day, taken in. */
interface Run {
  from: number;
  to: number;
  readonly hours: DayHours;
  readonly name: string;
}

export interface WorkCalendarEditorOptions extends Pick<TimeEditorOptions, 'readOnly' | 'locale' | 'hourCycle' | 'calendarSystem' | 'weekStart' | 'weekNumbering' | 'dateGrid' | 'segmentedInput' | 'icons'> {
  /** Name of the editor's group, shown as its legend. */
  readonly label: string;
  /** The calendar to start from, as `WorkCalendar.spec` gives it. */
  readonly value: CalendarSpec;
  readonly messages?: WorkCalendarMessages;
  /**
   * Called after an edit with the entered calendar, as `read()` gives it. The editor never sets its own value; to show
   * another, create a new editor, which `changedCalendar` says when to do.
   */
  readonly onChange?: ((value: CalendarSpec) => void) | undefined;
}

export interface WorkCalendarEditor {
  /** The group element, appended to the container. */
  readonly element: HTMLElement;
  /**
   * The entered calendar, the `value` it was given while nothing has been set, so a caller writes on `read() !== value`.
   * Undefined while an open form holds an unfinished entry, so nothing a user typed is dropped without a word.
   */
  read(): CalendarSpec | undefined;
  focus(): void;
  /** Removes the element. */
  destroy(): void;
}

// Limit: one normalized text per spec object, kept while the object lives. A wrapper compares the same two objects
// on every render, and building a WorkCalendar expands every ranged week, so the text is worth keeping.
const texts = new WeakMap<CalendarSpec, string>();
const textOf = (spec: CalendarSpec): string => {
  let text = texts.get(spec);
  if (text === undefined) texts.set(spec, (text = JSON.stringify(new WorkCalendar(spec).spec)));
  return text;
};

/**
 * `value` when its hours, ranges or names differ from `was` (the calendar the editor was given), undefined otherwise,
 * as `changedValue` does for the other editors. Two specs that hold the same calendar, such as one read back from a
 * store, are not a change, so the editor is kept and with it its focus and any entry in progress.
 */
export function changedCalendar(value: CalendarSpec, was: CalendarSpec): CalendarSpec | undefined {
  return value === was || textOf(value) === textOf(was) ? undefined : value;
}

const MS = 86_400_000;
/** The last day a date input takes, 9999-12-31, as `@flowact/time` writes no wider year. */
const LAST = Date.UTC(9999, 11, 31) / MS;
/** The last day a range from `from` may reach: a hundred years on, the limit the MSPDI reader expands a rule to. */
const limitOf = (from: number): number => {
  const d = new Date(from * MS);
  return new Date(0).setUTCFullYear(d.getUTCFullYear() + 100, d.getUTCMonth(), d.getUTCDate()) / MS - 1;
};

const yearOf4 = (day: number): number => new Date(day * MS).getUTCFullYear();
/** The same month and day `years` on, or undefined where that year has no such day: 29 February. */
const yearOn = (day: number, years: number): number | undefined => {
  const d = new Date(day * MS);
  const at = new Date(0).setUTCFullYear(d.getUTCFullYear() + years, d.getUTCMonth(), d.getUTCDate()) / MS;
  return at <= LAST && new Date(at * MS).getUTCDate() === d.getUTCDate() ? at : undefined;
};
/** A day's month and day of the month, what two days of a yearly holiday share. */
const monthDay = (day: number): string => new Date(day * MS).toISOString().slice(5, 10);

/**
 * The editor's own rules over the `@flowact/ui-css` primitives: the three parts, their rows of text, and the entry
 * form a row opens. A row is text and buttons, so a page of them stays short in tab stops; the form holds the native
 * inputs.
 */
const STYLE =
  '.fs-workcal{display:grid;justify-items:start;gap:16px;min-width:0;border:0;margin:0;padding:0;font-family:var(--fs-font);font-variant-numeric:var(--fs-numeric)}.fs-workcal [hidden]{display:none}' +
  '.fs-workcal fieldset{border:0;margin:0;padding:0;min-width:0}.fs-workcal legend{padding:0;margin-bottom:6px;font-size:var(--fs-label-size);font-weight:var(--fs-label-weight)}' +
  '.fs-workcal>legend{margin-bottom:0;font-size:15px;font-weight:600}' +
  '.fs-workcal ul{display:grid;gap:2px;margin:0;padding:0;list-style:none}.fs-workcal li{display:grid;gap:8px}.fs-workcal ul ul{padding-inline-start:16px}' +
  '.fs-workcal-line{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;min-height:var(--fs-control-md)}.fs-workcal-line>:first-child{min-width:12em}' +
  '.fs-workcal-form{display:grid;justify-items:start;gap:8px;padding:8px 12px;border-inline-start:2px solid var(--fs-border)}' +
  '.fs-workcal-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}' +
  '.fs-workcal .fs-help:empty{display:none}' +
  '@media (forced-colors:active){.fs-workcal-form{border-inline-start-color:CanvasText}}';
let serial = 0;

const key = (hours: DayHours): string => JSON.stringify(hours);

/**
 * A work calendar editor in a named group, appended to `container`: the weekly hours, the holidays and other
 * exceptions, and the hours that hold for a date range. Each row is a line of text with an Edit button that opens the
 * entry form in its place, one form at a time. Native time, date, text and checkbox inputs give keyboard entry.
 */
export function createWorkCalendarEditor(container: HTMLElement, options: WorkCalendarEditorOptions): WorkCalendarEditor {
  const m = { ...WORK_CALENDAR_MESSAGES, ...options.messages };
  const { readOnly = false } = options;
  let value: CalendarSpec = options.value;
  let built = new WorkCalendar(value);
  const draft: Draft = { week: [], exceptions: [], weeks: [] };
  /** Reads the calendar the engine holds back into the rows, so what they show is what it keeps: hours merged, days ascending. */
  const seed = (spec: CalendarSpec): void => {
    const named = new Map(spec.exceptionNames);
    draft.week = spec.week;
    draft.exceptions = [...(spec.exceptions ?? [])].map(([day, hours]): Exception => (named.has(day) ? [day, hours, named.get(day)!] : [day, hours]));
    draft.weeks = [...(spec.weeks ?? [])];
  };
  seed(built.spec);

  const base = envOf(container, {
    readOnly,
    locale: options.locale,
    hourCycle: options.hourCycle,
    calendarSystem: options.calendarSystem,
    weekStart: options.weekStart,
    weekNumbering: options.weekNumbering,
    dateGrid: options.dateGrid,
    segmentedInput: options.segmentedInput,
    icons: options.icons,
  });
  // The date grid marks the days off of the calendar being edited, so it follows each Set.
  const env = {
    ...base,
    get calendar() {
      return built;
    },
  };
  adoptStyle(container, STYLE);
  const uid = `fs-workcal${++serial}`;
  let ids = 0;
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] => {
    const el = Object.assign(env.doc.createElement(tag), props);
    el.id = `${uid}-${++ids}`;
    el.append(...children);
    return el;
  };
  const button = (text: string, name: string, act: () => void, variant = 'ghost'): HTMLButtonElement => {
    const b = make('button', { type: 'button', textContent: text, className: 'fs-btn', onclick: act });
    Object.assign(b.dataset, { variant, size: 'sm' });
    if (name !== text) b.setAttribute('aria-label', name);
    return b;
  };
  /** A run of text the line's direction must not reorder, such as a time range next to a comma. */
  const bdi = (text: string): HTMLElement => {
    const el = env.doc.createElement('bdi');
    el.textContent = text;
    return el;
  };

  const text = {
    ...(options.locale !== undefined && { locale: options.locale }),
    ...(options.hourCycle !== undefined && { hourCycle: options.hourCycle }),
    ...(options.calendarSystem !== undefined && { calendarSystem: options.calendarSystem }),
  };
  const dates = dateText(text, { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short' });
  const clock = dateText(text, { hour: '2-digit', minute: '2-digit' });
  const weekdays = dateText(text, { weekday: 'long' });
  const years = dateText(text, { year: 'numeric' });
  const digits = new Intl.NumberFormat(options.locale);
  const dayName = (weekday: number): string => weekdays.format(((weekday + 3) % 7) * MS);
  const yearOf = (day: number): string => years.format(day * MS);
  /** A minute of the day as text; 1440 is the midnight that ends it. One time at a time: `formatRange` dates a 24:00. */
  const time = (minute: number): string => clock.format(minute * 60_000);
  const pair = ([from, to]: readonly [number, number]): string => `${time(from)} – ${time(to)}`;
  const total = (hours: DayHours): string => m.total(digits.format(hours.reduce((sum, [a, b]) => sum + b - a, 0) / 60));
  const hoursLine = (hours: DayHours): (Node | string)[] =>
    hours.length ? [...hours.flatMap((iv, i) => (i ? [', ', bdi(pair(iv))] : [bdi(pair(iv))])), ` (${total(hours)})`] : [m.dayOff];
  const span = (from: number, to: number): string => (from === to ? dates.format(from * MS) : dates.formatRange(from * MS, to * MS));
  const title = (r: { from: number; to: number; name?: string }, last = r.to): string => (r.name ? `${r.name}, ` : '') + span(r.from, last);
  const titleLine = (r: { from: number; to: number; name?: string }, last = r.to): (Node | string)[] => (r.name ? [bdi(r.name), ', ', bdi(span(r.from, last))] : [bdi(span(r.from, last))]);
  /** The exception days as lines: days in a row with the same hours and name are one. */
  const runs = (): Run[] => {
    const out: Run[] = [];
    for (const [day, hours, name = ''] of draft.exceptions) {
      const last = out.at(-1);
      if (last && last.to === day - 1 && last.name === name && key(last.hours) === key(hours)) last.to = day;
      else out.push({ from: day, to: day, hours, name });
    }
    return out;
  };

  /**
   * The runs of one yearly holiday, `r` among them: the stored days hold no group, so a repeat is the runs that share
   * a name, hours, length, month and day of the month. Two days that match all of those are the same holiday.
   */
  const seriesOf = (r: Run, all: readonly Run[]): Run[] =>
    r.name === ''
      ? [r]
      : all.filter((x) => x.name === r.name && key(x.hours) === key(r.hours) && x.to - x.from === r.to - r.from && monthDay(x.from) === monthDay(r.from));

  /** The open entry form, at most one: a page of rows then keeps few tab stops. */
  let open: { readonly dirty: () => boolean; readonly close: (refocus?: boolean) => void; readonly first: HTMLInputElement } | undefined;
  const warn = make('p', { className: 'fs-help is-error' });
  warn.setAttribute('role', 'status');
  const warned = (): void => {
    warn.textContent = built.week.some((h) => h.length) || built.exceptionDays.some((d) => built.dayHours(d).length) ? '' : m.noWork;
  };
  /** Takes the draft: the engine normalizes it, the rows read it back, and the caller hears it. */
  const commit = (): void => {
    built = new WorkCalendar({
      week: draft.week,
      ...(draft.exceptions.length > 0 && { exceptions: draft.exceptions.map(([day, hours]) => [day, hours] as const) }),
      ...(draft.exceptions.some((e) => e[2]) && { exceptionNames: draft.exceptions.flatMap((e) => (e[2] === undefined ? [] : [[e[0], e[2]] as const])) }),
      ...(draft.weeks.length > 0 && { weeks: draft.weeks }),
    });
    value = built.spec;
    seed(value);
    warned();
    options.onChange?.(value);
  };

  /** The hours of one day: working or off, and a pair of native time inputs per interval. `read` gives them or the reason it cannot. */
  const hoursPart = (given: DayHours) => {
    const box = make('div', { className: 'fs-workcal-form' });
    const on = make('input', { type: 'checkbox', checked: given.length > 0 });
    const list = make('div');
    const note = make('span', { className: 'fs-help' });
    const rows: { a: HTMLInputElement; b: HTMLInputElement }[] = [];
    // Adding or removing a pair is an edit, but it is a click. The form watches `input`, so say it in that language.
    const edited = (): void => void box.dispatchEvent(new Event('input', { bubbles: true }));
    const add = (from?: number, to?: number, focus = false): void => {
      const field = (label: string, value?: number): HTMLInputElement => {
        const i = make('input', { type: 'time', className: 'is-num' });
        i.setAttribute('aria-label', label);
        i.setAttribute('aria-describedby', note.id);
        if (value !== undefined) i.valueAsNumber = (value % 1440) * 60_000;
        // Not on blur: a note that comes or goes between pointerdown and pointerup moves Set out from under the pointer.
        i.addEventListener('input', () => note.textContent && check());
        return i;
      };
      const a = field(m.start, from);
      const b = field(m.end, to);
      const row = { a, b };
      const el = make('span', { className: 'fs-workcal-row' });
      const group = part(env, 'span', 'fs-field fs-time-field');
      group.append(a, ...segmentsFor(env, a, m.start), '–', b, ...segmentsFor(env, b, m.end));
      el.append(
        group,
        button(m.remove, m.action(m.remove, `${m.start} – ${m.end}`), () => {
          rows.splice(rows.indexOf(row), 1);
          el.remove();
          more.focus();
          check();
          edited();
        }),
      );
      rows.push(row);
      list.append(el);
      if (focus) a.focus();
    };
    const more = button(m.add, m.add, () => (add(undefined, undefined, true), edited()), 'outline');
    for (const [from, to] of given) add(from, to);
    const sync = (): void => {
      list.hidden = more.hidden = !on.checked;
      if (on.checked && rows.length === 0) add();
    };
    on.addEventListener('input', sync);
    const read = (): DayHours | string => {
      if (!on.checked) return [];
      const out: (readonly [number, number])[] = [];
      for (const { a, b } of rows) {
        mark(a, '');
        mark(b, '');
        const bad = (error: string): string => (mark(a, error), mark(b, error), error);
        if (!a.value || !b.value) return bad(m.incomplete);
        const from = a.valueAsNumber / 60_000;
        // A day ends at its 24:00, which the input writes as 00:00, so that end joins the next day's 00:00 in the engine.
        const to = b.valueAsNumber / 60_000 || 1440;
        if (from === to) return bad(m.emptyHours);
        if (to < from) return bad(m.overnight(time(from), time(0), time(to)));
        if (out.some(([x, y]) => from < y && x < to)) return bad(m.overlapHours);
        out.push([from, to]);
      }
      return out.sort((x, y) => x[0] - y[0]);
    };
    const check = (): DayHours | string => {
      const r = read();
      const why = typeof r === 'string' ? r : '';
      note.textContent = why;
      note.classList.toggle('is-error', why !== '');
      return r;
    };
    box.append(make('span', { className: 'fs-workcal-row' }, on, make('label', { htmlFor: on.id, textContent: m.working })), list, more, note);
    sync();
    return { box, check, first: on };
  };

  /**
   * Opens the entry form of `parts` under `host`, named `name`. Set runs `save`, which gives the reason it refused or
   * '' and takes the entry. Enter sets and Escape cancels, neither leaving the form, so a host dialog stays open.
   */
  /** True when an entry is unfinished: it is marked and pointed at, and the caller must leave the rows as they are. */
  const busy = (): boolean => {
    if (!open?.dirty()) return false;
    mark(open.first, m.pending);
    open.first.reportValidity();
    return true;
  };
  const form = (host: HTMLElement, name: string, opener: () => HTMLElement | null, parts: readonly Node[], first: HTMLInputElement, save: () => string): void => {
    if (busy()) return;
    open?.close(false);
    const err = make('span', { className: 'fs-help is-error' });
    err.setAttribute('role', 'alert');
    const el = make('div', { className: 'fs-workcal-form' });
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', name);
    let touched = false;
    const close = (refocus = true): void => {
      mark(first, '');
      el.remove();
      open = undefined;
      if (refocus) opener()?.focus();
    };
    const apply = (): void => {
      const error = save();
      err.textContent = error;
      if (error) {
        (el.querySelector<HTMLInputElement>('[aria-invalid]') ?? first).focus();
        return;
      }
      mark(first, '');
      open = undefined;
      render();
      opener()?.focus();
    };
    el.append(...parts, err, make('span', { className: 'fs-workcal-row' }, button(m.set, m.set, apply, 'primary'), button(m.cancel, m.cancel, () => close())));
    // An entry in progress holds the form's first control invalid, so a submit cannot leave it behind unsaved.
    el.addEventListener('input', () => {
      if (touched) return;
      touched = true;
      mark(first, m.pending);
    });
    el.addEventListener('keydown', (e) => {
      // The key that ends a composition arrives as Enter or Escape; it belongs to the input method, not to the form.
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
      if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
        e.preventDefault();
        e.stopPropagation();
        apply();
      }
    });
    host.append(el);
    open = { dirty: () => touched, close, first };
    first.focus();
  };

  const order = Array.from({ length: 7 }, (_, i) => (i + (options.weekStart ?? 1)) % 7);
  /** The seven day rows of `week()`. Set writes the day being edited and every other weekday ticked with it. */
  const weekList = (week: () => readonly DayHours[], put: (week: readonly DayHours[]) => void, live: () => Element | null = () => null) => {
    const ul = make('ul');
    const draw = (): void => {
      ul.replaceChildren(
        ...order.map((day) => {
          const li = make('li');
          li.dataset.day = String(day);
          const line = make('span', { className: 'fs-workcal-line' }, make('span', { textContent: dayName(day) }), make('span', {}, ...hoursLine(week()[day]!)));
          if (!readOnly) {
            line.append(
              button(m.edit, m.action(m.edit, dayName(day)), () => {
                const hours = hoursPart(week()[day]!);
                const boxes = order.filter((x) => x !== day).map((x) => ({ day: x, box: make('input', { type: 'checkbox' }) }));
                const also = make('fieldset', {}, make('legend', { textContent: m.also }), ...boxes.flatMap(({ day: x, box }) => [box, make('label', { htmlFor: box.id, textContent: dayName(x) })]));
                form(li, dayName(day), () => (live() ?? ul).querySelector<HTMLElement>(`li[data-day="${day}"] button`), [hours.box, also], hours.first, () => {
                  const entered = hours.check();
                  if (typeof entered === 'string') return entered;
                  put(week().map((old, i) => (i === day || boxes.some((b) => b.day === i && b.box.checked) ? entered : old)));
                  draw();
                  return '';
                });
              }),
            );
          }
          li.append(line);
          return li;
        }),
      );
    };
    draw();
    return { ul, draw };
  };

  const dateInput = (label: string, day?: number) => {
    const input = make('input', { type: 'date', max: '9999-12-31', className: 'is-num' });
    if (day !== undefined) input.valueAsNumber = day * MS;
    input.setAttribute('aria-label', label);
    const field = part(env, 'div', 'fs-field fs-time-field');
    field.append(input, ...segmentsFor(env, input, label));
    const grid = gridFor(env, input, label, `${input.id}-grid`);
    field.append(...(grid.length ? grid : nativeToggle(env, [input])));
    const row = make('span', { className: 'fs-workcal-row' }, make('label', { htmlFor: input.id, textContent: label, className: 'fs-label' }), field);
    return { input, row, read: () => (input.value && input.valueAsNumber / MS <= LAST ? input.valueAsNumber / MS : undefined) };
  };
  /** The first day, last day and name of an exception or a date range; `read` gives them with the last day taken in. */
  const spanPart = (given?: { from: number; to: number; name?: string }) => {
    const from = dateInput(m.from, given?.from);
    const to = dateInput(m.to, given?.to);
    from.input.addEventListener('change', () => {
      if (!to.input.value) to.input.value = from.input.value;
    });
    const name = make('input', { type: 'text', value: given?.name ?? '' });
    const nameRow = make('span', { className: 'fs-workcal-row' }, make('label', { htmlFor: name.id, textContent: m.name, className: 'fs-label' }), make('span', { className: 'fs-field' }, name));
    const read = (): { from: number; to: number; name: string } | string => {
      const a = from.read();
      const b = to.read();
      mark(from.input, a === undefined ? m.incompleteDate : '');
      mark(to.input, b === undefined ? m.incompleteDate : '');
      if (a === undefined || b === undefined) return m.incompleteDate;
      if (b < a) return mark(to.input, m.backwards), m.backwards;
      return { from: a, to: b, name: name.value.trim() };
    };
    /** The two days as they stand, marking nothing: what a part that redraws on every key may read. */
    const span = (): { from: number; to: number } | undefined => {
      const [a, b] = [from.read(), to.read()];
      return a === undefined || b === undefined || b < a ? undefined : { from: a, to: b };
    };
    return { parts: [from.row, to.row, nameRow], read, span, first: from.input };
  };

  /**
   * The yearly repeat: a checkbox, the year it runs to, and a line saying what Set would write. `read` gives the days
   * of one span repeated over the years, or the reason it cannot, and `[]` when the repeat is off.
   */
  const repeatPart = (span: () => { from: number; to: number } | undefined, until?: number, had: readonly number[] = []) => {
    const on = make('input', { type: 'checkbox', checked: until !== undefined });
    const year = make('input', { type: 'number', min: '1', max: '9999', step: '1', className: 'is-num', value: until === undefined ? '' : String(until) });
    year.setAttribute('aria-label', m.untilYear);
    const note = make('span', { className: 'fs-help' });
    /** The first day in each year the repeat writes, or why it cannot: the year entered, those it already holds, then those a later last year adds. */
    const starts = (): readonly number[] | string => {
      const at = span();
      if (!on.checked || !at) return [];
      const entered = yearOf4(at.from);
      const tail = had.at(-1) ?? entered;
      const last = Number(year.value);
      if (!year.value || !Number.isInteger(last) || last < entered || last > 9999) return m.badYear;
      const over = new Set([entered, ...had, ...Array.from({ length: Math.max(0, last - tail) }, (_, i) => tail + 1 + i)]);
      return [...over].filter((y) => y <= last).map((y) => yearOn(at.from, y - entered)).filter((d) => d !== undefined);
    };
    const days = (): readonly number[] | string => {
      const [at, from] = [span(), starts()];
      if (typeof from === 'string') return from;
      if (!at) return [];
      // A span of a whole year reaches the next year's, so a day the two share is written once.
      return [...new Set(from.flatMap((d) => Array.from({ length: at.to - at.from + 1 }, (_, i) => d + i)))].filter((d) => d <= LAST);
    };
    const draw = (): void => {
      year.disabled = !on.checked;
      const [out, from] = [days(), starts()];
      note.textContent = !on.checked || typeof out === 'string' || typeof from === 'string' || out.length === 0 ? '' : m.writes(digits.format(from.length), digits.format(out.length));
    };
    const row = make('span', { className: 'fs-workcal-row' }, on, make('label', { htmlFor: on.id, textContent: m.yearly }), make('span', { className: 'fs-field' }, year), note);
    row.addEventListener('input', draw);
    draw();
    return { row, draw, read: days, on };
  };

  const exList = make('ul');
  const rangeList = make('ul');
  const year = make('select');
  year.setAttribute('aria-label', m.year);
  const addEx = button(m.addException, m.addException, () => exForm(exTail), 'outline');
  const addRange = button(m.addRange, m.addRange, () => rangeForm(rangeTail), 'outline');
  const exTail = make('div', {}, addEx);
  const rangeTail = make('div', {}, addRange);
  let shownYear = draft.exceptions.length ? yearOf((draft.exceptions.find(([day]) => day * MS >= Date.now()) ?? draft.exceptions.at(-1)!)[0]) : '';

  const exForm = (host: HTMLElement, editing?: Run, series: readonly Run[] = []): void => {
    const where = spanPart(editing);
    const hours = hoursPart(editing?.hours ?? []);
    // Editing one of a repeat starts on the whole repeat; turning the box off writes the one year and leaves the rest.
    const repeat = repeatPart(where.span, series.length > 1 ? yearOf4(series.at(-1)!.from) : undefined, series.length > 1 ? series.map((r) => yearOf4(r.from)) : []);
    const opener = () => (editing ? exList.querySelector<HTMLElement>(`[data-from="${editing.from}"] button`) ?? addEx : addEx);
    form(host, editing ? title(editing) : m.addException, opener, [...where.parts, repeat.row, hours.box], where.first, () => {
      const at = where.read();
      if (typeof at === 'string') return at;
      const entered = hours.check();
      if (typeof entered === 'string') return entered;
      if (at.to - at.from >= 366) return m.tooLong;
      const over = repeat.read();
      if (typeof over === 'string') return over;
      const one = Array.from({ length: at.to - at.from + 1 }, (_, i) => at.from + i);
      const days = over.length ? over : one;
      // The days this save takes away: the run being edited, and the rest of its repeat while the box stays on.
      const gone = new Set((repeat.on.checked && series.length > 1 ? series : editing ? [editing] : []).flatMap((r) => Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i)));
      const rest = draft.exceptions.filter(([day]) => !gone.has(day));
      const taken = new Set(rest.map(([day]) => day));
      const clash = days.find((day) => taken.has(day));
      if (clash !== undefined) return m.overlap(title(runs().find((r) => r.from <= clash && clash <= r.to)!));
      const added = days.map((day): Exception => (at.name ? [day, entered, at.name] : [day, entered]));
      draft.exceptions = [...rest, ...added].sort((x, y) => x[0] - y[0]);
      shownYear = yearOf(at.from);
      commit();
      return '';
    });
  };
  const rangeForm = (host: HTMLElement, editing?: DateRange): void => {
    const where = spanPart(editing && { from: editing.from, to: editing.to - 1, ...(editing.name !== undefined && { name: editing.name }) });
    const opener = () => (editing ? rangeList.querySelector<HTMLElement>(`[data-from="${editing.from}"] button`) ?? addRange : addRange);
    form(host, editing ? title(editing, editing.to - 1) : m.addRange, opener, where.parts, where.first, () => {
      const at = where.read();
      if (typeof at === 'string') return at;
      if (at.to > limitOf(at.from)) return m.tooLongRange;
      const hit = draft.weeks.find((w) => w !== editing && w.from <= at.to && at.from < w.to);
      if (hit) return m.overlap(title(hit, hit.to - 1));
      const next: DateRange = { from: at.from, to: at.to + 1, week: editing?.week ?? draft.week, ...(at.name && { name: at.name }) };
      draft.weeks = [...draft.weeks.filter((w) => w !== editing), next].sort((x, y) => x.from - y.from);
      commit();
      return '';
    });
  };

  const actions = (what: string, edit: () => void, remove: () => void): HTMLElement[] =>
    readOnly ? [] : [button(m.edit, m.action(m.edit, what), edit), button(m.remove, m.action(m.remove, what), remove)];
  const render = (): void => {
    const all = runs();
    const shown = [...new Set(all.flatMap((r) => [yearOf(r.from), yearOf(r.to)]))];
    if (!shown.includes(shownYear)) shownYear = shown.at(-1) ?? '';
    year.replaceChildren(...shown.map((y) => new Option(y, y, false, y === shownYear)));
    year.hidden = shown.length < 2;
    exList.replaceChildren(
      ...all
        .filter((r) => yearOf(r.from) === shownYear || yearOf(r.to) === shownYear)
        .map((r, i) => {
          const li = make('li');
          li.dataset.from = String(r.from);
          const series = seriesOf(r, all);
          const drop = (of: readonly Run[]): void => {
            if (busy()) return;
            draft.exceptions = draft.exceptions.filter(([day]) => !of.some((x) => day >= x.from && day <= x.to));
            commit();
            render();
            (exList.children[Math.min(i, exList.children.length - 1)]?.querySelector('button') ?? addEx).focus();
          };
          li.append(
            make(
              'span',
              { className: 'fs-workcal-line' },
              make('span', {}, ...titleLine(r)),
              make('span', {}, ...hoursLine(r.hours)),
              ...actions(title(r), () => exForm(li, r, series), () => drop([r])),
              ...(series.length > 1 && !readOnly ? [button(m.removeYearly, m.action(m.removeYearly, title(r)), () => drop(series))] : []),
            ),
          );
          return li;
        }),
    );
    rangeList.replaceChildren(
      ...draft.weeks.map((w, i) => {
        const li = make('li');
        li.dataset.from = String(w.from);
        const current = () => draft.weeks[i]!;
        const remove = (): void => {
          if (busy()) return;
          draft.weeks = draft.weeks.filter((x) => x !== current());
          commit();
          render();
          (rangeList.children[Math.min(i, rangeList.children.length - 1)]?.querySelector('button') ?? addRange).focus();
        };
        li.append(
          make('span', { className: 'fs-workcal-line' }, make('span', {}, ...titleLine(w, w.to - 1)), ...actions(title(w, w.to - 1), () => rangeForm(li, current()), remove)),
          weekList(
            () => current().week,
            (week) => {
              draft.weeks = draft.weeks.map((x, k) => (k === i ? { ...x, week } : x));
              commit();
            },
            () => rangeList.querySelector(`li[data-from="${current().from}"] ul`),
          ).ul,
        );
        return li;
      }),
    );
    exTail.replaceChildren(...(readOnly ? [] : [addEx]));
    rangeTail.replaceChildren(...(readOnly ? [] : [addRange]));
  };
  year.addEventListener('change', () => {
    if (busy()) {
      year.value = shownYear;
      return;
    }
    shownYear = year.value;
    open?.close(false);
    render();
  });

  const element = make(
    'fieldset',
    { className: 'fs-workcal', ...(env.dir && { dir: env.dir }) },
    make('legend', { textContent: options.label }),
    make(
      'fieldset',
      {},
      make('legend', { textContent: m.week }),
      weekList(
        () => draft.week,
        (week) => {
          draft.week = week;
          commit();
        },
      ).ul,
    ),
    make('fieldset', {}, make('legend', { textContent: m.exceptions }), year, exList, exTail),
    make('fieldset', {}, make('legend', { textContent: m.ranges }), rangeList, rangeTail),
    warn,
  );
  warned();
  render();
  container.append(element);
  return {
    element,
    read: () => {
      if (!open?.dirty()) return value;
      mark(open.first, m.pending);
      return undefined;
    },
    focus: () => element.querySelector<HTMLElement>('button, select:not([hidden])')?.focus(),
    destroy: () => element.remove(),
  };
}
