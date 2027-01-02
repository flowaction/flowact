/**
 * Cell editors by name. A column picks one with `editor`, or gets the default for its `type`; apps
 * add or replace entries through the grid's `editors` option. An editor only builds the control
 * and reads its draft; the grid owns the edit session, keys, validation, and the write.
 */
import type { Scalar } from '@flowact/data';
import { toDateOnly } from '@flowact/time';
import { createDurationEditor, createPlainTimeEditor, type DurationBasis, type TimeEditorMessages, type TimeEditorOptions } from '@flowact/time-editor';
import { optionText, timeOf, timeText, type ColumnDef, type ColumnType } from './columns.ts';

/** What the time editors take from the grid and the column's field besides the value: `@flowact/time-editor` options. */
export interface TimeEditing {
  /** The grid's `zone`: the wall clock time cells show and their editor takes. */
  readonly zone: string;
  /** The grid's `calendar`. */
  readonly calendar: TimeEditorOptions['calendar'];
  /** The grid's `timeEditorMessages`. */
  readonly messages: Partial<TimeEditorMessages>;
  /** True when the record's time is floating: a wall clock that is the same in every zone. */
  readonly floating: boolean;
  /** The record's original zone, the IANA zone its time field keeps the wall clock in (`TimeField.zone`); undefined for none. */
  readonly recordZone: string | undefined;
  /** A `duration` column's units; undefined for any other column. */
  readonly duration: DurationBasis | undefined;
  /** The grid's `dateGrid`. */
  readonly dateGrid: TimeEditorOptions['dateGrid'];
  /** The grid's `segmentedInput`. */
  readonly segmentedInput: TimeEditorOptions['segmentedInput'];
  /** The grid's `locale`, `hourCycle`, `calendarSystem` and `weekStart`, for the date grid and time picker. */
  readonly locale: string | undefined;
  readonly hourCycle: TimeEditorOptions['hourCycle'];
  readonly calendarSystem: string | undefined;
  readonly weekStart: number | undefined;
}

/** How an editor of numbers writes one and reads it back: in the grid's `locale`, or plain without one. */
export interface NumberEditing {
  /** Every digit, with the decimal sign of the locale and no group separators. */
  write(value: number): string;
  /** The number, null for empty text, or an Error with `messages.notNumber` for text that is none or that can be read in two ways. */
  read(text: string): Scalar | Error;
}

export interface EditorContext<R> {
  readonly doc: Document;
  readonly column: ColumnDef<R>;
  readonly record: R;
  /** The value the editor starts from: the cell's value, or its toggle for a checkbox Space press. */
  readonly value: Scalar;
  /** The printable key that started the edit, which replaces the value; '' for Backspace or Delete. Null for Enter, F2, or a double-click. */
  readonly typed: string | null;
  /** Call after every change of the draft. */
  readonly changed: () => void;
  /** Numbers as the grid's cells show and read them. */
  readonly numbers: NumberEditing;
  /** What the time editors take besides the value; a custom time editor passes it on to `@flowact/time-editor`. */
  readonly time: TimeEditing;
}

export interface CellEditor {
  /** The element the grid puts in the cell. Without `focus` and `aria` it is the focusable control, and the grid gives it an accessible name and its invalid and busy states. */
  readonly el: HTMLElement;
  /**
   * The draft, read on commit. Text goes through the column's `parse`; any other value is written as it is. Undefined
   * while the value is partly entered, such as a date without its year: the commit keeps the editor open with
   * `messages.incomplete`. A throw refuses the draft: the editor stays open with the thrown error's message.
   */
  read(): Scalar | undefined;
  /** True for a key the editor uses itself, so it neither commits nor cancels the edit. */
  ownsKey?(e: KeyboardEvent): boolean;
  /**
   * True for an element outside `el` that is part of this editor, such as a list its kit draws under the body: focus
   * there does not end the edit. An element that a control of the editor names with `aria-controls` or `aria-owns`
   * needs no such answer. Asked while the edit is open, on every focus change.
   */
  ownsFocus?(el: Element): boolean;
  /** Focuses the control, also when the grid gives focus back to the editor. Default: `el.focus()`. An editor that renders its control later focuses it once it exists. */
  focus?(): void;
  /** Takes the accessible name and the invalid, busy, and description attributes on every change, for an editor that puts them on its own control. Without it the grid sets them on `el`. */
  aria?(attributes: Readonly<Record<string, string>>): void;
  /** Called once when the edit ends: written, cancelled, discarded because its cell went away, or the grid destroyed. */
  destroy?(): void;
}

export type EditorFactory<R> = (ctx: EditorContext<R>) => CellEditor;

/** The editor a column gets by its `type` when it names none. */
export const DEFAULT_EDITOR: Readonly<Record<ColumnType, string>> = { text: 'text', number: 'number', date: 'date', set: 'select' };

const show = (v: Scalar): string => (v === null ? '' : String(v));

function textInput<R>(ctx: EditorContext<R>, start = show(ctx.value)) {
  const el = ctx.doc.createElement('input');
  el.type = 'text';
  el.addEventListener('input', ctx.changed);
  el.value = ctx.typed ?? start;
  return { el, read: (): Scalar => el.value };
}

/** A number as the cells show it. A column with a `parse` or `options` of its own gets the plain text it has always had. */
function number<R>(ctx: EditorContext<R>): CellEditor {
  const { column, value, typed, numbers } = ctx;
  const own = column.parse !== undefined || column.options !== undefined;
  const start = typeof value === 'number' && !own ? numbers.write(value) : show(value);
  const cell = textInput(ctx, start);
  cell.el.inputMode = 'decimal';
  if (own) return cell;
  return {
    el: cell.el,
    read() {
      const text = cell.el.value;
      // A draft nobody changed is the value itself, whatever it is.
      if (typed === null && text === start) return value;
      const n = numbers.read(text);
      if (n instanceof Error) throw n;
      return n;
    },
  };
}

/**
 * A `@flowact/time-editor` editor as a cell editor. The input keeps the editor's own description (zone, note) and
 * mark of a partly entered value; the grid's name, busy and error states and its message join them. A value the editor
 * refuses with a reason, such as a day of clock time, is refused with that reason, which the grid then shows in place
 * of the editor's own description.
 */
function shared<R>(ctx: EditorContext<R>, editor: { readonly element: HTMLElement; focus(): void; destroy(): void }, read: () => Scalar | undefined): CellEditor {
  const input = editor.element.querySelector('input') as HTMLInputElement;
  const own = input.getAttribute('aria-describedby');
  input.addEventListener('input', ctx.changed);
  const put = (name: string, v: string | undefined) => (v === undefined ? input.removeAttribute(name) : input.setAttribute(name, v));
  let states: Readonly<Record<string, string>> = {};
  const sync = () => {
    const refused = input.validity.customError && states['aria-describedby'] !== undefined;
    for (const span of editor.element.querySelectorAll<HTMLElement>(':scope > span')) span.hidden = refused;
    put('aria-label', states['aria-label'] ?? ctx.column.header);
    put('aria-busy', states['aria-busy']);
    put('aria-invalid', states['aria-invalid'] ?? (input.validity.customError ? 'true' : undefined));
    input.setAttribute('aria-describedby', [refused ? null : own, states['aria-describedby']].filter(Boolean).join(' '));
  };
  // The editor marks its input on blur and input; these run after its own handlers, so the grid's error stays marked.
  input.addEventListener('blur', sync);
  input.addEventListener('input', sync);
  return {
    el: editor.element,
    read() {
      const v = read();
      if (v !== undefined) return v;
      // The editor marks a refused value with its reason when focus leaves it; Enter commits without leaving the input.
      input.dispatchEvent(new FocusEvent('blur'));
      if (input.validity.customError) throw new Error(input.validationMessage);
      return undefined;
    },
    focus: () => editor.focus(),
    // Tab goes through the sections of `segmentedInput` as the browser moves it; past the last (Shift: the first) it is the grid's.
    ownsKey(e) {
      if (e.key !== 'Tab') return false;
      const sections = [...editor.element.querySelectorAll('.fs-segments>input')];
      const at = sections.indexOf(e.target as Element);
      return at >= 0 && sections[at + (e.shiftKey ? -1 : 1)] !== undefined;
    },
    destroy: () => editor.destroy(),
    aria(a) {
      states = a;
      sync();
    },
  };
}

/** A date input, or a date and time input unless `dateOnly` or the value is a date. A printable key keeps the value: a date input has no free text to type into; Backspace clears. */
function time<R>(ctx: EditorContext<R>, dateOnly: boolean): CellEditor {
  const start = ctx.typed === '' || typeof ctx.value !== 'string' ? null : (timeOf(ctx.value) ?? null);
  const { zone, recordZone, calendar, messages, floating, dateGrid, segmentedInput, locale, hourCycle, calendarSystem, weekStart } = ctx.time;
  const editor = createPlainTimeEditor(ctx.doc.createElement('div'), {
    label: ctx.column.header,
    value: start && dateOnly ? toDateOnly(start) : start,
    dateOnly,
    zone,
    recordZone,
    calendar,
    dateGrid,
    segmentedInput,
    locale,
    hourCycle,
    calendarSystem,
    weekStart,
    // The grid reports a partly entered value itself, once: its message, mark and announcement (`messages.incomplete`).
    messages: { ...messages, incomplete: '' },
    floating: floating ? 'date-time' : undefined,
  });
  return shared(ctx, editor, () => {
    const v = editor.read();
    // `2/15/27` is the year 27 to most browsers. Nobody means that, and the century is not guessed at.
    if (v === undefined || (v && new Date(v.wall).getUTCFullYear() < 100 && v.wall !== start?.wall)) return undefined;
    return timeText(v);
  });
}

/** A length in a `duration` column's units, clock time in any other column. A printable key replaces the text. */
function duration<R>(ctx: EditorContext<R>): CellEditor {
  const editor = createDurationEditor(ctx.doc.createElement('div'), {
    ...(ctx.time.duration ?? { basis: 'elapsed' }),
    label: ctx.column.header,
    value: typeof ctx.value === 'number' ? ctx.value : null,
    messages: ctx.time.messages,
  });
  const cell = shared(ctx, editor, () => editor.read());
  const input = editor.element.querySelector('input') as HTMLInputElement;
  if (ctx.typed !== null) {
    input.value = ctx.typed;
    input.dispatchEvent(new Event('input'));
  }
  return cell;
}

function select<R>(ctx: EditorContext<R>): CellEditor {
  const el = ctx.doc.createElement('select');
  const label = (v: Scalar): string => optionText(ctx.column, v, ctx.record);
  const options = ctx.column.options ?? [];
  const values = options.includes(ctx.value) ? options : [ctx.value, ...options];
  for (const v of values) el.add(new Option(label(v)));
  const typed = ctx.typed?.toLowerCase();
  const match = typed ? values.findIndex((v) => label(v).toLowerCase().startsWith(typed)) : -1;
  el.selectedIndex = match >= 0 ? match : values.indexOf(ctx.value);
  el.addEventListener('change', ctx.changed);
  return { el, read: () => values[el.selectedIndex] ?? null };
}

function checkbox<R>(ctx: EditorContext<R>): CellEditor {
  const el = ctx.doc.createElement('input');
  el.type = 'checkbox';
  el.checked = ctx.value === true;
  el.addEventListener('change', ctx.changed);
  return { el, read: () => el.checked };
}

function multiline<R>(ctx: EditorContext<R>): CellEditor {
  const el = ctx.doc.createElement('textarea');
  el.value = ctx.typed ?? show(ctx.value);
  el.addEventListener('input', ctx.changed);
  return { el, read: () => el.value, ownsKey: (e) => e.key === 'Enter' && e.shiftKey };
}

/**
 * Built-in editors. Number text is parsed by the column's `parse`, or read in the grid's `locale`. `date`,
 * `datetime` and `duration` are the `@flowact/time-editor` editors: `datetime` edits a `time` column that can hold
 * timed values, a date and time input or a date input for a date-only value; `duration` a `duration` column's length.
 */
export const EDITORS: Readonly<Record<string, <R>(ctx: EditorContext<R>) => CellEditor>> = {
  text: (ctx) => textInput(ctx),
  number,
  date: (ctx) => time(ctx, true),
  datetime: (ctx) => time(ctx, false),
  duration,
  select,
  checkbox,
  multiline,
};
