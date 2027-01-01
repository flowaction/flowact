/**
 * The Gantt's task detail editor, in the shape of the scheduler's event editor and the Kanban's card editor: the
 * Gantt owns the dialog, the gestures that open and close it, the write, the refusal and the focus, and an editor
 * fills the element it is handed and reads its draft. `taskEditor` is the one this package ships; it is a separate
 * export, so a Gantt that does not pass it leaves its code out of the bundle.
 */
import type { Id, Store } from '@flowact/data';
import { activeIn } from '@flowact/dom/internal';
import type { ColumnDef } from '@flowact/grid';
import { readField, writeField, type Constraint, type DatedConstraintType, type Minute, type TaskDates, type TaskKind } from '@flowact/scheduling';
import { readBound, type TimeValue, type WallTime } from '@flowact/time';
import { changedValue, createDurationEditor, createPlainRangeEditor, createPlainTimeEditor, type TimeEditorMessages, type TimeEditorOptions } from '@flowact/time-editor';
import type { BarInfo, GanttPreviewer } from './gantt.ts';
import type { GanttResources } from './load.ts';
import type { GanttMessages } from './messages.ts';
import type { GanttFields, TaskReader, TaskSpan, UnloadedReader } from './tasks.ts';

export interface TaskEditorContext<R> {
  /** The record as the Gantt holds it now. */
  readonly record: R;
  /** The bar as the Gantt draws it; null for a task with no dates. */
  readonly bar: BarInfo | null;
}

export interface TaskEditor<R> {
  /**
   * The draft as a patch of `record`, read on save. A throw refuses the draft and shows its message in the dialog.
   * The Gantt writes only the keys whose value differs from `record`, in the one transaction a drag writes.
   */
  read(): Partial<R>;
  /**
   * Other records the save changes, such as a successor that gets a link, each with the function that writes it. Asked
   * after `read`, and written in the same transaction, so one undo takes all of it back. A locked one refuses the save.
   */
  related?(): ReadonlyMap<Id, (record: R) => R>;
  /** Called once when the dialog closes: saved, cancelled, or the Gantt destroyed. */
  destroy?(): void;
}

/**
 * Fills `el`, already in the open dialog, with the editor of one task. The dialog focuses the first focusable
 * control, or the one with `autofocus`.
 */
export type TaskEditorFactory<R> = (el: HTMLElement, ctx: TaskEditorContext<R>) => TaskEditor<R>;

/**
 * What the Gantt hands `taskEditor` on the context, under the shared `Symbol.for` key. Not part of the public API:
 * the Gantt sets it and `taskEditor` reads it, which is why `taskEditor` called anywhere else throws.
 */
export interface TaskEditorIo<R> extends Pick<TimeEditorOptions, 'dateGrid' | 'segmentedInput' | 'locale' | 'hourCycle' | 'calendarSystem' | 'weekStart' | 'zone' | 'calendar'> {
  readonly fields: GanttFields<R>;
  readonly kind: TaskKind;
  /**
   * The task's own times, read from its fields and not from the bar: a summary's bar may be rolled up from its
   * children and a task with one date draws a bar at that date, and neither is what the record holds.
   */
  readonly start: Minute | undefined;
  readonly end: Minute | undefined;
  /** The task's own length in minutes, as the duration field reads it; undefined where it has none. */
  readonly duration: number | undefined;
  /** Whether the start field holds a date only, so the dates take date inputs. */
  readonly dateOnly: boolean;
  /** Whether the task keeps its length in clock minutes (`fields.durationUnit` reads `elapsed`). */
  readonly elapsed: boolean;
  /** The work day a work length's `d` and `w` count with, as the grid's duration cells use. */
  readonly workDay: { readonly hoursPerDay: number; readonly daysPerWeek: number };
  readonly messages: Required<GanttMessages>;
  readonly timeEditorMessages: Partial<TimeEditorMessages> | undefined;
  /**
   * The Gantt's predecessor column, when its `columns` hold one that writes. The dialog reads and writes the links
   * through it, so the cell and the dialog name the same tasks; without one the dialog shows no predecessor field.
   */
  readonly predecessors: ColumnDef<R> | undefined;
  /** `onto`, which the record is unless given, with these times written through the Gantt's own fields, as a drag writes them. */
  write(at: TaskDates, onto?: R): R;
}

/** What the sections of `taskSections` need beyond that. The Gantt passes both as one object. */
export interface TaskSectionIo<R> extends TaskEditorIo<R> {
  /** The task's id; undefined for a record that is not in the store yet. */
  readonly id: Id | undefined;
  readonly reader: TaskReader<R>;
  /** The time the task works in; undefined where it has none to work in. */
  readonly span: TaskSpan | undefined;
  readonly store: Store<R>;
  readonly resources: GanttResources<unknown> | undefined;
  readonly scheduler: GanttPreviewer<R> | undefined;
  readonly unloaded: UnloadedReader | undefined;
  nameOf(id: Id): string;
  editable(id: Id): boolean;
  /** How the project finish moves with these dates; undefined where it does not. */
  finish(tasks: ReadonlyMap<Id, { readonly end: Minute }>): { readonly before: Minute; readonly after: Minute } | undefined;
}

/**
 * The context key the Gantt puts its `TaskEditorIo` on. Shared by name rather than by import, as the grid's
 * `cancelEdit` hook is, so `createGantt` does not pull this module into a bundle that never passes `taskEditor`.
 */
const PORT: symbol = Symbol.for('flowact.gantt.taskEditor');
/** What the Gantt put on `ctx`; `name` is the editor that asks. */
export function ioOf<R>(ctx: TaskEditorContext<R>, name: string): TaskSectionIo<R> {
  const io = (ctx as unknown as Record<symbol, TaskSectionIo<R> | undefined>)[PORT];
  if (!io) throw new TypeError(`${name} is the Gantt editor option: pass it as GanttOptions.editor`);
  return io;
}

const MS = 60_000;
const DAY = 1440 * MS;
/** A minute as the time editors take it: a date-only end is the last day it covers, so it steps back one day. */
const shown = (m: Minute | undefined, dateOnly: boolean, end: boolean): TimeValue | null =>
  m === undefined ? null : { wall: (m * MS - (dateOnly && end ? DAY : 0)) as WallTime, dateOnly };
/** An entered value back as a minute, an inclusive date-only end as the exclusive one the fields hold. */
const entered = (v: TimeValue | null | undefined, end: boolean): Minute | undefined => (v == null ? undefined : ((readBound(v, end) / MS) as Minute));

const DATED: readonly DatedConstraintType[] = ['SNET', 'SNLT', 'FNET', 'FNLT', 'MSO', 'MFO'];
const TYPES: readonly Constraint['type'][] = ['ASAP', 'ALAP', ...DATED];
const isDated = (t: string): t is DatedConstraintType => (DATED as readonly string[]).includes(t);
/** Whether the constraint's date is the task's end, so a date-only one reads inclusive as the end field does. */
const onEnd = (t: DatedConstraintType): boolean => t === 'FNET' || t === 'FNLT' || t === 'MFO';
/** Whether the date a type of any name stands for is a finish, so a date-only field shows it a day earlier. */
const endsOn = (t: string): boolean => isDated(t) && onEnd(t);
/**
 * What changed from `record` to `next`, by key. A field write that cleared a value removes its key, which a caller
 * spreading the patch over the record would not see, so a key gone from `next` is stated as undefined: the editor
 * contract reads a missing key as unchanged and an undefined one as cleared. Keys a field's own `set` wrote beside
 * the one asked for, as an accessor pair does, come along.
 */
export const changedKeys = <R>(record: R, next: R): Partial<R> => {
  const was = record as Record<string, unknown>;
  const now = next as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) if (!Object.is(was[key], now[key])) out[key] = now[key];
  return out as Partial<R>;
};

/** A part of the dialog: its controls, and `next` with what they hold where the person changed it. */
export interface TaskPart<R> {
  /** A throw refuses the draft: `Unread` for a control the browser or a shared editor refuses. */
  write(next: R): R;
  destroy(): void;
}
/** A control holds what cannot be read. `invalidIn` finds it and its message, once the save wants it said. */
export class Unread extends Error {}

/** Marks what the browser or a shared editor refuses inside `el`, puts the focus on it, and gives its message. */
export function invalidIn(el: HTMLElement): Error {
  // The shared editors mark a wrong value when focus leaves it; Enter saves without leaving the input.
  activeIn(el)?.dispatchEvent(new FocusEvent('blur'));
  const bad = el.querySelector<HTMLInputElement>(':invalid');
  bad?.focus();
  return new Error(bad?.validationMessage);
}

/** `control` under its label in `el`, in a `@flowact/ui-css` input group. */
export function labeled<E extends HTMLElement>(el: HTMLElement, label: string, control: E): E {
  const doc = el.ownerDocument;
  const span = doc.createElement('span');
  span.className = 'fs-label';
  span.textContent = label;
  const box = doc.createElement('div');
  box.className = 'fs-field';
  box.append(control);
  const wrap = doc.createElement('label');
  wrap.className = 'fs-gantt-field';
  wrap.append(span, box);
  el.append(wrap);
  return control;
}
export function input(el: HTMLElement, label: string, name: string, type: string): HTMLInputElement {
  const field = el.ownerDocument.createElement('input');
  field.name = name;
  field.type = type;
  return labeled(el, label, field);
}
/** A field the Gantt can write: a key or an accessor pair, never a read-only function. */
export const writable = <R, F>(f: F | ((r: R) => unknown) | undefined): Exclude<F, (r: R) => unknown> | undefined =>
  f === undefined || typeof f === 'function' ? undefined : (f as Exclude<F, (r: R) => unknown>);

/** What the shared time editors take from the Gantt. */
const timeOptions = <R>(io: TaskEditorIo<R>): Pick<TimeEditorOptions, 'zone' | 'calendar' | 'dateGrid' | 'segmentedInput' | 'locale' | 'hourCycle' | 'calendarSystem' | 'weekStart' | 'dateOnly' | 'messages'> => ({
  ...(io.zone !== undefined && { zone: io.zone }),
  ...(io.calendar !== undefined && { calendar: io.calendar }),
  ...(io.dateGrid !== undefined && { dateGrid: io.dateGrid }),
  ...(io.segmentedInput !== undefined && { segmentedInput: io.segmentedInput }),
  ...(io.locale !== undefined && { locale: io.locale }),
  ...(io.hourCycle !== undefined && { hourCycle: io.hourCycle }),
  ...(io.calendarSystem !== undefined && { calendarSystem: io.calendarSystem }),
  ...(io.weekStart !== undefined && { weekStart: io.weekStart }),
  dateOnly: io.dateOnly,
  messages: { ...io.timeEditorMessages },
});

/** The name, the dates, the length and the progress, each where the Gantt can write it. */
export function taskPart<R>(el: HTMLElement, record: R, io: TaskEditorIo<R>): TaskPart<R> {
  const { fields, messages: msg } = io;
  const doc = el.ownerDocument;

  // Name.
  const nameField = writable(fields.name);
  const wasName = nameField === undefined ? undefined : readField<R, string>(record, nameField as keyof R);
  const name = nameField === undefined ? null : input(el, msg.nameField, 'name', 'text');
  if (name) name.value = wasName ?? '';

  // Dates: the range editor where the task maps both ends, one input where it maps one. A milestone has one date.
  // A summary has none to type: a drag never writes a summary's own dates either, it moves the children instead.
  const hasStart = fields.start !== undefined && io.kind !== 'summary';
  const hasEnd = fields.end !== undefined && io.kind === 'task';
  const times = timeOptions(io);
  const slot = doc.createElement('div');
  slot.className = 'fs-gantt-time-fields';
  if (hasStart || hasEnd) el.append(slot);
  // What each date field was given, to write back only what the user changed: a date input cannot show the minutes
  // of a timed value, so reading one back and writing it would move a task nobody touched.
  const wasFrom = shown(io.start, io.dateOnly, false);
  const wasTo = shown(io.end, io.dateOnly, true);
  const span = hasStart && hasEnd ? createPlainRangeEditor(slot, { ...times, label: msg.datesField, start: wasFrom, end: wasTo }) : null;
  const one = !span && (hasStart || hasEnd) ? createPlainTimeEditor(slot, { ...times, label: msg.datesField, value: hasStart ? wasFrom : wasTo }) : null;

  // Length, written with the dates through the task's own field. A milestone has none and a summary takes its children's.
  const hasDuration = io.kind === 'task' && fields.duration !== undefined && typeof fields.duration !== 'function';
  const duration = !hasDuration
    ? null
    : createDurationEditor(el, {
          label: msg.durationColumn,
          value: io.duration ?? null,
          ...(io.elapsed ? { basis: 'elapsed' as const } : { basis: 'work' as const, ...io.workDay }),
          messages: { ...io.timeEditorMessages },
      });
  duration?.element.classList.add('fs-gantt-field');

  // Progress, as whole percent, the unit the bar's name and the live region read it in. Only a task has its own: a
  // summary's is rolled up from its children, as the P key sees it.
  const progressField = io.kind === 'task' ? writable(fields.progress) : undefined;
  const wasProgress = progressField === undefined ? undefined : readField<R, number>(record, progressField);
  const progress = progressField === undefined ? null : input(el, msg.progressField, 'progress', 'number');
  // The text it was given, not the number: 1/3 shows as 33, and reading 33 back would write 0.33 over an untouched
  // value. Every field with a rounded display is compared the same way.
  const wasPercent = wasProgress === undefined ? '' : String(Math.round(wasProgress * 100));
  if (progress) {
    progress.min = '0';
    progress.max = '100';
    progress.step = '1';
    progress.value = wasPercent;
  }

  return {
    write(next) {
      const at: { -readonly [K in keyof TaskDates]: TaskDates[K] } = {};
      if (span) {
        const value = span.read();
        if (value === undefined) throw new Unread();
        const start = entered(changedValue(value.start, wasFrom), false);
        const end = entered(changedValue(value.end, wasTo), true);
        if (start !== undefined) at.start = start;
        if (end !== undefined) at.end = end;
      } else if (one) {
        const value = one.read();
        if (value === undefined) throw new Unread();
        const m = entered(changedValue(value, hasStart ? wasFrom : wasTo), !hasStart);
        if (m !== undefined) at[hasStart ? 'start' : 'end'] = m;
      }
      if (duration) {
        // The editor reads text it was given back as the value it was given, so a rounded length is never rewritten.
        const value = duration.read();
        if (value === undefined) throw new Unread();
        if (value !== null && value !== io.duration) at.duration = value;
      }
      // The times go through the Gantt's own fields, so a date-only or ISO record keeps its notation.
      next = io.write(at, next);
      if (name && nameField !== undefined && name.value !== (wasName ?? '')) next = writeField<R, string>(next, nameField, name.value);
      if (progress && progressField !== undefined && progress.value !== wasPercent) {
        if (!progress.checkValidity()) throw new Unread();
        next = writeField<R, number>(next, progressField, progress.value.trim() === '' ? undefined : Math.round(Number(progress.value)) / 100);
      }
      return next;
    },
    destroy() {
      span?.destroy();
      one?.destroy();
      duration?.destroy();
    },
  };
}

/** The constraint of the task and the second one, each where the Gantt can write it; null for neither. */
export function constraintPart<R>(el: HTMLElement, record: R, io: TaskEditorIo<R>): TaskPart<R> | null {
  const { fields, messages: msg } = io;
  const doc = el.ownerDocument;
  const times = timeOptions(io);
  // A summary takes none, as the engine does not hold one to it.
  const constraintInput = (mapped: GanttFields<R>['constraint'], id: string, types: readonly Constraint['type'][], label: string, dateLabel: string) => {
    const field = io.kind === 'summary' ? undefined : writable(mapped);
    if (field === undefined) return null;
    const was = readField<R, Constraint>(record, field);
    const picked = doc.createElement('select');
    picked.name = id;
    const dateSlot = doc.createElement('div');
    dateSlot.className = 'fs-gantt-field';
    let when: ReturnType<typeof createPlainTimeEditor> | null = null;
    /** The minute the date field was given and the value it showed for it, read back the way the dates are. */
    let whenWas: { readonly minute: Minute | undefined; readonly value: TimeValue | null } = { minute: undefined, value: null };
    /** Shows the date input for a dated type and takes it away for the rest, since only a dated type holds a date. */
    const showDate = (type: string, at: Minute | undefined): void => {
      when?.destroy();
      whenWas = { minute: at, value: shown(at, io.dateOnly, isDated(type) && onEnd(type)) };
      when = !isDated(type) ? null : createPlainTimeEditor(dateSlot, { ...times, label: dateLabel, value: whenWas.value });
    };
    picked.add(new Option(msg.noConstraint, '', false, was === undefined));
    // A stored type that is not offered is listed too, so opening and saving the task does not drop it.
    for (const t of was && !types.includes(was.type) ? [was.type, ...types] : types) picked.add(new Option(msg.constraintName(t), t, false, was?.type === t));
    labeled(el, label, picked);
    el.append(dateSlot);
    showDate(picked.value, was && 'date' in was ? was.date : undefined);
    // A type change keeps the date already entered, so switching SNET to SNLT does not make the user type it again.
    // Read for the type picked now, not the one the field was built for: a date-only field shows an inclusive finish
    // date a day before the minute it stands for, so reading it any other way steps the date on screen back a day.
    picked.addEventListener('change', () => showDate(picked.value, when === null ? whenWas.minute : (entered(when.read(), endsOn(picked.value)) ?? whenWas.minute)));
    return {
      /** `next` with the constraint as entered, or `next` itself where it was not changed. */
      write(next: R): R {
        const type = picked.value;
        let value: Constraint | undefined;
        if (type === 'ASAP' || type === 'ALAP') value = { type };
        else if (isDated(type)) {
          const typed = when?.read();
          if (typed === undefined || typed === null) throw new Unread();
          // The date it was shown, where the input holds what it was given: a date input cannot show a time.
          const date = changedValue(typed, whenWas.value) === undefined && whenWas.minute !== undefined ? whenWas.minute : entered(typed, onEnd(type));
          if (date === undefined) throw new Unread();
          value = { type, date };
        }
        const changed = value?.type !== was?.type || (value && was && 'date' in value && 'date' in was && value.date !== was.date);
        return changed ? writeField<R, Constraint>(next, field, value) : next;
      },
      destroy: () => when?.destroy(),
    };
  };
  const constraints = [
    constraintInput(fields.constraint, 'constraint', TYPES, msg.constraintField, msg.constraintDate),
    // ASAP and ALAP do nothing as the second one, so it offers the dated types.
    constraintInput(fields.secondConstraint, 'secondConstraint', DATED, msg.secondConstraintField, msg.secondConstraintDate),
  ];
  if (!constraints.some(Boolean)) return null;
  return {
    write(next) {
      for (const c of constraints) if (c) next = c.write(next);
      return next;
    },
    destroy() {
      for (const c of constraints) c?.destroy();
    },
  };
}

/**
 * The task editor this package ships: the name, the dates on the shared time editor (`@flowact/time-editor`), the
 * length, the progress, the constraints, and the predecessors where the Gantt has a column for them. It shows a field
 * only where `fields` maps one the Gantt can write, so a Gantt that maps dates alone shows dates alone. Pass it as
 * `GanttOptions.editor`; calling it anywhere else throws `TypeError`.
 */
export function taskEditor<R>(el: HTMLElement, ctx: TaskEditorContext<R>): TaskEditor<R> {
  const io = ioOf(ctx, 'taskEditor');
  const { record } = ctx;
  const parts = [taskPart(el, record, io), constraintPart(el, record, io)];

  // Predecessors, through the Gantt's own column, so the cell and the dialog name the tasks the same way.
  const links = io.predecessors?.set === undefined ? null : io.predecessors;
  const wasLinks = links === null ? '' : String(links.value?.(record) ?? '');
  const predecessors = links === null ? null : input(el, links.header ?? io.messages.predecessorColumn, 'predecessors', 'text');
  if (predecessors) predecessors.value = wasLinks;

  return {
    read() {
      let next = record;
      try {
        for (const part of parts) if (part) next = part.write(next);
      } catch (err) {
        throw err instanceof Unread ? invalidIn(el) : err;
      }
      // The column throws its own refusal (a duplicate, a cycle, a link to itself), which the dialog shows.
      if (predecessors && links?.set && predecessors.value !== wasLinks) next = links.set(next, predecessors.value);
      return changedKeys(record, next);
    },
    destroy() {
      for (const part of parts) part?.destroy();
    },
  };
}
