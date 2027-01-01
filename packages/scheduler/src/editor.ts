/**
 * Event editors, in the shape of Kanban's card editors. The scheduler owns the dialog, the keys that open and close it,
 * the recurring scope, the write, and delete; an editor fills the element it is given and reads its draft.
 */
import { activeIn } from '@flowact/dom/internal';
import type { WallTime } from '@flowact/recurrence';
import type { WorkCalendar } from '@flowact/scheduling';
import { isFloating, readBound, type TimeValue } from '@flowact/time';
import { changedValue, createPlainRangeEditor, createRecurrenceEditor, createPlainTimeEditor, type RecurrenceValue, type TimeEditorMessages, type TimeEditorOptions, type TimeRange } from '@flowact/time-editor';
import type { EventWrite } from './edit.ts';
import { eventBuffers, type EventFields, type EventTime, type Occurrence } from './events.ts';
import type { SchedulerMessages } from './messages.ts';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

export interface EventEditorContext<R> {
  /** The record as the event shows it: for an instance of a series, the series record with the instance's times. */
  readonly record: R;
  readonly occurrence: Occurrence;
}

export interface EventEditor<R> {
  /**
   * The draft as a patch of `record`, read on save. A throw refuses the draft and shows its message. The scheduler
   * writes only the keys whose value differs from `record`: Dates compare by time, arrays and plain objects by their
   * entries, anything else by `Object.is`.
   */
  read(): Partial<R>;
  /** Called once when the editor closes: saved, deleted, cancelled, or the scheduler destroyed. */
  destroy?(): void;
}

/**
 * Fills `el`, already in the open dialog, with the editor of one event. The dialog focuses the first focusable
 * control, or the one with `autofocus`.
 */
export type EventEditorFactory<R> = (el: HTMLElement, ctx: EventEditorContext<R>) => EventEditor<R>;

/** The series whose rule the default editor edits, as the recurrence editor takes it. */
export interface EditedSeries {
  readonly value: RecurrenceValue;
  /** The series start (DTSTART) in `zone`. */
  readonly start: TimeValue;
  /** The series zone the start and the exceptions are wall clocks in. */
  readonly zone: string;
  /** No original zone and not all-day: the series expands on the display zone's wall clock and cuts with a local UNTIL. */
  readonly floating: boolean;
}

/** What the default editor reads and writes beyond its context; the scheduler's options of the time editor's names, `weekStart` as a number. */
export interface DefaultEditorIo<R> extends Pick<TimeEditorOptions, 'dateGrid' | 'segmentedInput' | 'locale' | 'hourCycle' | 'calendarSystem' | 'weekStart'> {
  readonly title: string;
  readonly fields: EventFields<R>;
  /** The display zone the times are shown and written in. */
  readonly zone: string;
  /** Whether the all-day switch shows: only when `allDay` is read by a function and so written by the writer. */
  readonly allDaySwitch: boolean;
  /** The series to edit the rule of, when `fields.rrule` is read. */
  readonly series: EditedSeries | undefined;
  readonly calendar: WorkCalendar | undefined;
  readonly messages: Pick<SchedulerMessages, 'titleField' | 'startField' | 'endField' | 'dateField' | 'timeField' | 'allDayField' | 'recurrenceField' | 'bufferBeforeField' | 'bufferAfterField'>;
  readonly timeEditorMessages: Partial<TimeEditorMessages> | undefined;
  /** Where the event can move to without a drag; none when the scheduler has no resources and no other member. */
  readonly places: readonly EditorPlace<R>[];
  /** The context's record with `fields` written through the scheduler's time fields and writer. */
  write(fields: EventWrite): R;
}

/**
 * Somewhere the event can go without being dragged: a resource row, or another scheduler on the same store. The editor
 * shows one select per place and moves the event on save, through the same write as a drop.
 */
export interface EditorPlace<R> {
  readonly label: string;
  /** The select's `name`. */
  readonly name: string;
  /** Where it can go, the one it is in now named by `value`. */
  readonly options: readonly { readonly id: string; readonly name: string }[];
  readonly value: string;
  /** `record` moved to the chosen place. A throw refuses the save and shows its message, as `read` does. */
  move(record: R, to: string): R;
}

/** The default editor also gives the series' new rule, which the scheduler writes by the edit scope. */
export interface DefaultEditor<R> extends EventEditor<R> {
  /** The edited rule and exceptions; undefined when unchanged. Read after `read`, which refuses an invalid one. */
  repeat(): RecurrenceValue | undefined;
}

/**
 * `record`'s times as the range editor takes them: each as its field reads it in `zone`, a date-only end inclusive (an
 * `endInclusive: false` end moves back a day), and a function time from the occurrence. Null for an empty field.
 */
export function shownRange<R>(f: EventFields<R>, record: R, o: Occurrence, zone: string): TimeRange {
  const one = (t: EventTime<R>, end: boolean): TimeValue | null => {
    if (typeof t === 'function') return { wall: (end ? o.end - (o.allDay ? DAY : 0) : o.start) as WallTime, dateOnly: o.allDay };
    const v = t.read(record, zone) ?? null;
    return v && end && v.dateOnly && f.endInclusive === false ? { wall: (v.wall - DAY) as WallTime, dateOnly: true } : v;
  };
  return { start: one(f.start, false), end: one(f.end, true) };
}

/**
 * The times of `entered` to write over `was`, as exclusive wall times for `EventTimes.write`: those that differ, and
 * the end with a changed start, which `EventTimes.write` keeps where an end derived from the start would move.
 */
export function writtenRange(entered: TimeRange, was: TimeRange): Pick<EventWrite, 'start' | 'end'> {
  const start = changedValue(entered.start, was.start);
  const end = start ? entered.end : changedValue(entered.end, was.end);
  return { ...(start && { start: start.wall }), ...(end && { end: readBound(end, true) }) };
}

/** `{ [key]: value }`, or nothing when the field is unchanged; `exactOptionalPropertyTypes` refuses an undefined value. */
const each = <K extends keyof EventWrite>(key: K, value: EventWrite[K] | undefined): Partial<EventWrite> => (value === undefined ? {} : { [key]: value });

const date = (wall: number): TimeValue => ({ wall: (Math.floor(wall / DAY) * DAY) as WallTime, dateOnly: true });
const timed = (wall: number): TimeValue => ({ wall: wall as WallTime, dateOnly: false });

/**
 * Title, the times on the shared time editor (`@flowact/time-editor`), all-day, and the series rule. A record with
 * one time shows that time alone.
 */
export function defaultEditor<R>(el: HTMLElement, { record, occurrence: o }: EventEditorContext<R>, io: DefaultEditorIo<R>): DefaultEditor<R> {
  const doc = el.ownerDocument;
  const { messages: msgs, fields } = io;
  /** `control` under `label`, in a `@flowact/ui-css` input group unless it is a switch. */
  const labeled = (label: string, control: HTMLElement, group: boolean): void => {
    const span = doc.createElement('span');
    span.className = 'fs-label';
    span.textContent = label;
    const wrap = doc.createElement('label');
    if (!group) wrap.append(span, control);
    else {
      const box = doc.createElement('div');
      box.className = 'fs-field';
      box.append(control);
      wrap.append(span, box);
    }
    el.append(wrap);
  };
  const field = (label: string, name: string, type: string): HTMLInputElement => {
    const input = doc.createElement('input');
    input.name = name;
    input.type = type;
    labeled(label, input, type !== 'checkbox');
    return input;
  };
  const title = field(msgs.titleField, 'title', 'text');
  title.value = io.title;
  const was = shownRange(fields, record, o, io.zone);
  const slot = doc.createElement('div');
  // The scheduler marks these fields when the times are refused.
  slot.className = 'fs-sched-time-fields';
  el.append(slot);
  const allDay = io.allDaySwitch ? field(msgs.allDayField, 'allDay', 'checkbox') : null;
  if (allDay) allDay.checked = o.allDay;
  const t = was.start ? fields.start : fields.end;
  const zoneOf = (f: EventTime<R>) => (typeof f === 'function' ? undefined : f.zone?.(record));
  // The scheduler never moves a function time between zones.
  const floating = (f: EventTime<R>) => (typeof f === 'function' || isFloating(f, record) ? ('date-time' as const) : undefined);
  const options = {
    zone: io.zone,
    calendar: io.calendar,
    dateGrid: io.dateGrid,
    segmentedInput: io.segmentedInput,
    locale: io.locale,
    hourCycle: io.hourCycle,
    calendarSystem: io.calendarSystem,
    weekStart: io.weekStart,
    messages: { start: () => msgs.startField, end: () => msgs.endField, ...io.timeEditorMessages },
  };

  let day = o.allDay;
  let times: { readonly element: HTMLElement; read(): TimeRange | undefined; destroy(): void };
  /** Shows `range` as dates when `day`, else as times. */
  const show = (range: TimeRange): void => {
    times?.destroy();
    const label = day ? msgs.dateField : msgs.timeField;
    if (o.single) {
      const one = createPlainTimeEditor(slot, { ...options, recordZone: zoneOf(t), floating: floating(t), label, value: range[o.single] });
      const end = o.single === 'end';
      const read = (): TimeRange | undefined => {
        const v = one.read();
        return v === undefined ? undefined : { start: end ? null : v, end: end ? v : null };
      };
      times = { element: one.element, read, destroy: one.destroy };
    } else times = createPlainRangeEditor(slot, { ...options, recordZone: { start: zoneOf(fields.start), end: zoneOf(fields.end) }, floating: { start: floating(fields.start), end: floating(fields.end) }, label, ...range });
    // An event keeps its times: an emptied input stops the save, as the browser's required check does.
    // Not the sections of `segmentedInput`: the input behind them holds the value.
    for (const input of times.element.querySelectorAll<HTMLInputElement>('input:not([role=spinbutton])')) input.required = true;
  };
  show(was);
  allDay?.addEventListener('change', () => {
    const r = times.read();
    const s = (r?.start ?? was.start!).wall;
    const e = readBound(r?.end ?? was.end!, true);
    day = allDay.checked;
    // Limit: an event made timed gets 9:00 to 10:00 on its first day; keep its last timed range if people expect that.
    show(day ? { start: date(s), end: date(Math.max(s, e - MINUTE)) } : { start: timed(date(s).wall + 9 * HOUR), end: timed(date(s).wall + 10 * HOUR) });
  });

  // Minutes held around the event, one input per mapped field. An all-day event holds none, so it shows neither.
  const heldWas = eventBuffers(fields, record, o.allDay);
  const minutes = (read: unknown, label: string, name: string, value: number): HTMLInputElement | null => {
    if (read === undefined || o.allDay) return null;
    const input = field(label, name, 'number');
    input.min = '0';
    input.step = '1';
    input.value = String(value);
    return input;
  };
  const before = minutes(fields.bufferBefore, msgs.bufferBeforeField, 'bufferBefore', heldWas[0]);
  const after = minutes(fields.bufferAfter, msgs.bufferAfterField, 'bufferAfter', heldWas[1]);

  // Where the event sits. Changing one moves the event there on save, through the same write a drop makes.
  const places = io.places.map((p) => {
    const select = doc.createElement('select');
    select.name = p.name;
    for (const o of p.options) select.add(new Option(o.name, o.id, false, o.id === p.value));
    labeled(p.label, select, true);
    return { place: p, read: () => select.value };
  });

  const s = io.series;
  const rule = s && createRecurrenceEditor(el, { label: msgs.recurrenceField, value: s.value, start: s.start, zone: s.zone, floating: s.floating ? 'date-time' : undefined, calendar: io.calendar, dateGrid: io.dateGrid, segmentedInput: io.segmentedInput, locale: io.locale, calendarSystem: io.calendarSystem, weekStart: io.weekStart, messages: options.messages });

  return {
    read() {
      const entered = times.read();
      if (entered === undefined || (rule && rule.read() === undefined)) {
        // The shared editors mark a wrong value when focus leaves it; Enter saves without leaving the input.
        activeIn(el)?.dispatchEvent(new FocusEvent('blur'));
        const bad = el.querySelector<HTMLInputElement>(':invalid');
        bad?.focus();
        throw new Error(bad?.validationMessage);
      }
      const write: { -readonly [K in keyof EventWrite]: EventWrite[K] } = writtenRange(entered, was);
      if (title.value !== io.title) write.title = title.value;
      if (day !== o.allDay) write.allDay = day;
      // An emptied input writes 0, which holds nothing: the scheduler writes the keys that differ, so a cleared field
      // has to carry a value. A writer that would rather drop the key takes `null` from its own caller.
      const held = (input: HTMLInputElement | null, i: 0 | 1): number | undefined => {
        if (!input) return undefined;
        const n = Math.max(0, Math.round(Number(input.value) || 0));
        return n === heldWas[i] ? undefined : n;
      };
      let next = io.write({ ...write, ...each('bufferBefore', held(before, 0)), ...each('bufferAfter', held(after, 1)) });
      // The times are written first, so a place judges the move by the times the save is about to write.
      for (const { place, read } of places) if (read() !== place.value) next = place.move(next, read());
      return next;
    },
    repeat: () => (rule && s ? (changedValue(rule.read(), s.value) ?? undefined) : undefined),
  };
}
