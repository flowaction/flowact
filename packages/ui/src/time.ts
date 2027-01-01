// TimePicker and DateTimePicker: the date picker of date.ts with a time of day, over the same editor of
// @flowact/time-editor. Values are the wall clock as text. No time zone is read and none is converted.
import { createRangeEditor, createTimeEditor, DEFAULT_MESSAGES, segmentedInput, type TimeEditorMessages } from '@flowact/time-editor';
import { DATE_MESSAGES, guardOptions, mountPicker, type DateHandle, type DateMessages, type DateState, type PickerKind, type PickerPreset } from './date.ts';

/** Every word a TimePicker puts on screen or in the accessibility tree by itself. The times follow `locale`. */
export type TimeMessages = Pick<TimeEditorMessages, 'incomplete' | 'emptySegment' | 'clear' | 'pickTime' | 'hours' | 'minutes' | 'dayPeriod' | 'setTime' | 'shortcuts'> & {
  /** Names a picker nothing else names. */
  time: string;
  /** Shown, and keeps the form from being sent, while the entered time is one that cannot be picked. */
  unavailable: string;
};
export type DateTimeMessages = Omit<TimeMessages, 'time'> &
  Pick<DateMessages, 'pickDate' | 'picked' | 'previousMonth' | 'nextMonth' | 'showMonth' | 'showYear' | 'weekNumber' | 'week'> & {
    /** Names a picker nothing else names. */
    dateTime: string;
  };

interface Shared {
  /** Leave it out to let the component keep the value. Null for none. */
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string | null) => void;
  /** Minutes between the times of the list, and what the arrow keys move the minute by. The list takes 30 and the keys 1 unless said. Any minute can be typed. */
  step?: number;
  /** Seconds too, in the control and in the value. */
  seconds?: boolean;
  /** 12 or 24 hours, on screen only. Default: the way of `locale`. */
  hourCycle?: 12 | 24;
  /** What the button opens for the time: the `list` of times unless said, a `clock` face, or nothing. */
  picker?: 'list' | 'clock' | false;
  /** Listed beside the times. One that cannot be picked is off. */
  presets?: readonly PickerPreset<string | null>[];
  size?: 'sm' | 'md' | 'lg';
  /** The button that empties it. Default: shown while there is a value. */
  clearable?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  /** Name in a form. An empty value sends nothing. */
  name?: string;
  /** BCP 47 locale of the text and the order of the parts. Default: the browser's. */
  locale?: string;
}

/** Values are `HH:mm`, or `HH:mm:ss` with `seconds`. A text in another form, one with a time zone for instance, is taken for no value. */
export interface TimePickerProps extends Shared {
  /** The first and the last time that can be picked. A `max` before `min` runs past midnight. */
  min?: string;
  max?: string;
  /** Says for a time, written as the value is, whether it cannot be picked. */
  isTimeDisabled?: (time: string) => boolean;
  messages?: Partial<TimeMessages>;
}

/** Values are `YYYY-MM-DDTHH:mm`, or `YYYY-MM-DDTHH:mm:ss` with `seconds`. A text in another form, one with a time zone for instance, is taken for no value. */
export interface DateTimePickerProps extends Shared {
  /** The first and the last date and time that can be picked. A day alone is taken whole. */
  min?: string;
  max?: string;
  /** Says for a `YYYY-MM-DD` day whether it cannot be picked. */
  isDateDisabled?: (date: string) => boolean;
  /** Says for a time on a day whether it cannot be picked. */
  isTimeDisabled?: (time: string, date: string) => boolean;
  /** First day of a week, whatever the locale: 1 for Monday, 0 for Sunday, up to 6 for Saturday. Default: 1. */
  weekStart?: number;
  /** Shows ISO week numbers. */
  weekNumbers?: boolean;
  messages?: Partial<DateTimeMessages>;
}

/** The part of the state date.ts does not know. The wrappers hand every prop over as it is. */
type TimeState = DateState & Pick<Shared, 'step' | 'seconds' | 'hourCycle' | 'picker'> & { isTimeDisabled?: (time: string, date?: string) => boolean };
const timed = (state: DateState) => state as TimeState;

/** The editor's line about time zones says nothing here: these values have none. */
const UNZONED = { floating: '' };
export const TIME_MESSAGES: TimeMessages = { ...DEFAULT_MESSAGES, ...UNZONED, pickTime: (label) => `Choose ${label}`, time: 'Time', unavailable: 'This time is not available' };
export const DATE_TIME_MESSAGES: DateTimeMessages = { ...DATE_MESSAGES, ...DEFAULT_MESSAGES, ...UNZONED, dateTime: 'Date and time', unavailable: 'This date and time is not available' };

const MINUTE = 60_000;
/** To its end, so a time in UTC or with an offset is not taken for the time on the clock. */
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?$/;
const timeOf = (text: string, state: DateState): string | null => {
  const [time] = TIME.exec(text) ?? [];
  return time === undefined ? null : timed(state).seconds ? time.slice(0, 8).padEnd(8, ':00') : time.slice(0, 5);
};

function options(state: DateState): ReturnType<PickerKind['options']> {
  const { step, seconds, hourCycle, picker = 'list' } = timed(state);
  return {
    ...(step !== undefined && { step: step * 60 }),
    ...(hourCycle !== undefined && { hourCycle: hourCycle === 12 ? 'h12' : 'h23' }),
    ...(picker !== false && { picker }),
    segmentedInput: (context) => {
      // The editor's sections show seconds when the input's own step does.
      context.input.step = seconds ? '1' : '';
      return segmentedInput(context);
    },
  };
}
const shape = (state: DateState) => {
  const { step, seconds, hourCycle, picker } = timed(state);
  return [step, seconds, hourCycle, picker];
};
/** The time at an index of the editor's list. */
const listed = (state: DateState, index: number): string => timeOf(new Date(index * (timed(state).step ?? 30) * MINUTE).toISOString().slice(11, 19), state)!;
const timeList = (editor: HTMLElement) => editor.querySelector<HTMLElement>('[data-slot="time"] [role=listbox]');
/** The browser's own picker is behind the button when the editor has none. */
const toggle = (editor: HTMLElement, state: DateState) => editor.classList.toggle('fs-no-toggle', timed(state).picker === false && editor.querySelector('[data-slot]') === null);

const outside = (state: DateState, time: string): boolean => {
  const min = state.min === undefined ? null : timeOf(state.min, state);
  const max = state.max === undefined ? null : timeOf(state.max, state);
  const early = min !== null && time < min;
  const late = max !== null && time > max;
  return min !== null && max !== null && max < min ? early && late : early || late;
};
const TIME_KIND: PickerKind = {
  type: 'time',
  one: createTimeEditor,
  range: createRangeEditor,
  messages: TIME_MESSAGES,
  word: (state) => (state.messages as Partial<TimeMessages> | undefined)?.time ?? TIME_MESSAGES.time,
  check: (text, state) => (text ? timeOf(text, state) : null),
  form: 'HH:mm or HH:mm:ss',
  value: (iso) => Date.parse(`1970-01-01T${iso}Z`),
  blocked: (state, iso) => outside(state, iso) || timed(state).isTimeDisabled?.(iso) === true,
  options: (state) => ({ floating: 'time', ...options(state) }),
  shape,
  guard(editor, state) {
    guardOptions(timeList(editor), (index) => {
      const time = listed(state(), index);
      return outside(state(), time) ? 'hidden' : timed(state()).isTimeDisabled?.(time) === true && 'off';
    });
    return { mark: () => toggle(editor, state()) };
  },
};

const checkDateTime: PickerKind['check'] = (text, state) => {
  const [, date, rest] = /^(\d{4}-\d\d-\d\d)(?:T(.*))?$/.exec(text ?? '') ?? [];
  if (date === undefined) return null;
  const day = new Date(`${date}T00:00:00Z`);
  const time = rest === undefined ? null : timeOf(rest, state);
  return time === null || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date ? null : `${date}T${time}`;
};
const beyond = (state: DateState, iso: string): boolean => {
  const min = checkDateTime(state.min, state);
  const max = checkDateTime(state.max, state);
  return (min !== null && iso < min) || (max !== null && iso > max);
};
const localDay = (): string => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * MINUTE).toISOString().slice(0, 10);
};
const DATE_TIME_KIND: PickerKind = {
  type: 'datetime-local',
  one: createTimeEditor,
  range: createRangeEditor,
  messages: DATE_TIME_MESSAGES,
  word: (state) => (state.messages as Partial<DateTimeMessages> | undefined)?.dateTime ?? DATE_TIME_MESSAGES.dateTime,
  check: checkDateTime,
  form: 'YYYY-MM-DDTHH:mm or YYYY-MM-DDTHH:mm:ss',
  value: (iso) => Date.parse(`${iso}Z`),
  blocked: (state, iso) => {
    const [date, time] = iso.split('T') as [string, string];
    return beyond(state, iso) || state.isDateDisabled?.(date) === true || timed(state).isTimeDisabled?.(time, date) === true;
  },
  options: (state, dateGrid) => ({ floating: 'date-time', dateGrid, weekStart: state.weekStart ?? 1, ...options(state) }),
  shape: (state) => [state.weekStart, state.weekNumbers, ...shape(state)],
  guard(editor, state) {
    const input = editor.querySelector<HTMLInputElement>('input[type="datetime-local"]')!;
    guardOptions(timeList(editor), (index) => {
      const date = input.value.slice(0, 10) || localDay();
      const time = listed(state(), index);
      return beyond(state(), `${date}T${time}`) ? 'hidden' : timed(state()).isTimeDisabled?.(time, date) === true && 'off';
    });
    // A day is half of the value. The grid closes the popover on one, so it opens again on the times.
    const next = editor.querySelector<HTMLElement>('[data-slot="time"] :is([role=listbox],[role=slider])');
    const popup = next?.closest<HTMLElement>('[popover]');
    let day = false;
    const from = (e: Event) => (day = (e.target as HTMLElement).closest('td[data-day]') !== null);
    editor.addEventListener('click', from, true);
    editor.addEventListener('keydown', from, true);
    // A day without a time starts at midnight. Where that cannot be picked, it starts at the first time that can. Put in
    // on the way down to the input, so the app hears of one value only.
    const start = () => {
      if (!day) return;
      const [date] = input.value.split('T') as [string];
      const blocked = (time: string) => DATE_TIME_KIND.blocked(state(), `${date}T${time}`);
      if (!date || !blocked(timeOf(input.value.slice(11), state())!)) return;
      const free = Array.from({ length: Math.ceil(1440 / (timed(state()).step ?? 30)) }, (_, index) => listed(state(), index)).find((time) => !blocked(time));
      if (free !== undefined) input.value = `${date}T${free}`;
    };
    editor.addEventListener('input', start, true);
    input.addEventListener('change', () => {
      if (!day || !next || !popup) return;
      day = false;
      popup.showPopover();
      next.focus();
    });
    return { mark: () => toggle(editor, state()) };
  },
};

/** The browser writes a time on the minute without its seconds. The form sends what `onChange` said. */
function sendSeconds(root: HTMLElement, state: () => DateState, kind: PickerKind): () => void {
  const page = root.getRootNode();
  const onFormData = (event: Event) => {
    const input = root.querySelector<HTMLInputElement>(`input[type="${kind.type}"]`);
    if (!timed(state()).seconds || !input?.name || input.form !== event.target) return;
    const { formData } = event as FormDataEvent;
    const all = formData.getAll(input.name);
    const own = all.indexOf(input.value);
    const full = kind.check(input.value, state());
    if (own < 0 || full === null) return;
    formData.delete(input.name);
    all.forEach((one, index) => formData.append(input.name, index === own ? full : one));
  };
  page.addEventListener('formdata', onFormData);
  return () => page.removeEventListener('formdata', onFormData);
}

/** A limit that is a day alone holds from the start of that day, or to its end. */
const wholeDays = (state: DateState): DateState => {
  const alone = (text: string | undefined) => text !== undefined && /^\d{4}-\d\d-\d\d$/.test(text);
  return { ...state, ...(alone(state.min) && { min: `${state.min}T00:00` }), ...(alone(state.max) && { max: `${state.max}T23:59:59` }) };
};

const mountTimed =
  (kind: PickerKind, ready = (state: DateState) => state) =>
  (root: HTMLElement, first: DateState): DateHandle => {
    let state = first;
    const picker = mountPicker(root, ready(first), kind);
    const stop = sendSeconds(root, () => state, kind);
    return {
      ...picker,
      update(next) {
        state = next;
        picker.update(ready(next));
      },
      destroy() {
        stop();
        picker.destroy();
      },
    };
  };

/** Client only, as `mountDatePicker`. */
export const mountTimePicker = /* @__PURE__ */ mountTimed(TIME_KIND);
export const mountDateTimePicker = /* @__PURE__ */ mountTimed(DATE_TIME_KIND, wholeDays);
