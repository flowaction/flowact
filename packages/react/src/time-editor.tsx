'use client';

/**
 * React wrappers over the framework-free time value editors. Props are the core options, with `value` and `onChange`
 * as a controlled pair: an edit calls `onChange` with the entered value once it is complete and differs, and a `value`
 * that differs from the one the editor holds (by `changedValue`) recreates the editor to show it. Passing back what
 * `onChange` gave keeps the editor, its focus, and any partly entered text. A change of any other option recreates it.
 */
import {
  changedCalendar,
  changedValue,
  createDurationEditor,
  createRangeEditor,
  createRecurrenceEditor,
  createTimeEditor,
  createWorkCalendarEditor,
  type DurationEditor as DurationEngine,
  type DurationEditorOptions,
  type RecurrenceEditor as RecurrenceEngine,
  type RecurrenceEditorOptions,
  type RecurrenceValue,
  type TimeEditor as TimeEngine,
  type TimeEditorOptions,
  type TimeRange,
  type TimeRangeEditor as RangeEngine,
  type TimeRangeEditorOptions,
  type WorkCalendarEditor as WorkCalendarEngine,
  type WorkCalendarEditorOptions,
} from '@flowact/time-editor';
import { useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { useInLanguage } from './language.tsx';
import { DURATION_EDITOR, keysOf, RECURRENCE_EDITOR, TIME_EDITOR, TIME_RANGE_EDITOR, WORK_CALENDAR_EDITOR } from './options.ts';
import { useRecreate } from './recreate.ts';
import { takesRef, useLayoutEffect } from './ref.ts';

interface HostProps<E> {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<E>;
}

export interface TimeEditorProps extends TimeEditorOptions, HostProps<TimeEngine> {}
/** The range as one `value`, so it binds as one controlled pair; the core options' `start` and `end`. */
export interface TimeRangeEditorProps extends Omit<TimeRangeEditorOptions, 'start' | 'end'>, HostProps<RangeEngine> {
  readonly value: TimeRange;
}
export type DurationEditorProps = DurationEditorOptions & HostProps<DurationEngine>;
export interface RecurrenceEditorProps extends RecurrenceEditorOptions, HostProps<RecurrenceEngine> {}
export interface WorkCalendarEditorProps extends WorkCalendarEditorOptions, HostProps<WorkCalendarEngine> {}

const TIME = keysOf(TIME_EDITOR, 'recreate');
const RANGE = keysOf(TIME_RANGE_EDITOR, 'recreate');
const DURATION = keysOf(DURATION_EDITOR, 'recreate');
const RECURRENCE = keysOf(RECURRENCE_EDITOR, 'recreate');
const WORK_CALENDAR = keysOf(WORK_CALENDAR_EDITOR, 'recreate');

type Value = TimeEditorOptions['value'] | TimeRange | DurationEditorOptions['value'] | RecurrenceValue;
/** The work calendar the calendar editor binds, taken from its options so the wrapper needs no scheduling import. */
type CalendarSpec = WorkCalendarEditorOptions['value'];
/** Whether a `value` prop is one the editor does not hold, so it must be made again to show it. */
const byValue = (value: Value, was: Value): boolean => changedValue<NonNullable<Value>>(value, was) !== undefined;
const byCalendar = (value: CalendarSpec, was: CalendarSpec): boolean => changedCalendar(value, was) !== undefined;

/**
 * Mounts the editor `create` makes in the returned host, and makes it again when one of `options` holds another
 * value (by `same`, so an object or array written inline and built again with the content it had is no change) or
 * `value` differs from the value it holds: the last `value` shown or reported.
 */
function useEditor<V extends Value | CalendarSpec, E extends { destroy(): void }, H extends HTMLElement = HTMLSpanElement>(
  props: { readonly value: V; readonly onChange?: ((value: V) => void) | undefined; readonly ref?: Ref<E> | undefined },
  options: readonly unknown[],
  create: (host: HTMLElement, value: V, onChange: (value: V) => void) => E,
  differs: (value: V, was: V) => boolean,
) {
  const host = useRef<H>(null);
  const engine = useRef<E | null>(null);
  const onChange = useRef(props.onChange);
  onChange.current = props.onChange;
  const held = useRef({ value: props.value, version: 0 });
  if (differs(props.value, held.current.value)) held.current = { value: props.value, version: held.current.version + 1 };
  const deps = [...useRecreate(options), held.current.version];

  useLayoutEffect(() => {
    const editor = create(host.current as H, held.current.value, (value) => {
      held.current = { ...held.current, value };
      onChange.current?.(value);
    });
    engine.current = editor;
    return () => {
      engine.current = null;
      editor.destroy();
    };
  }, deps);
  useImperativeHandle(props.ref, () => engine.current as E, deps);
  return host;
}

export const TimeEditor = /* @__PURE__ */ takesRef(function TimeEditor(asked: TimeEditorProps): ReactNode {
  const props = useInLanguage('timeEditor', asked);
  const { className, style, ref: _r, value: _v, onChange: _o, ...options } = props;
  const host = useEditor(props, TIME.map((k) => options[k]), (el, value, onChange) => createTimeEditor(el, { ...options, value, onChange }), byValue);
  return <span ref={host} className={className} style={style} />;
});

export const TimeRangeEditor = /* @__PURE__ */ takesRef(function TimeRangeEditor(asked: TimeRangeEditorProps): ReactNode {
  const props = useInLanguage('timeEditor', asked);
  const { className, style, ref: _r, value: _v, onChange: _o, ...options } = props;
  const host = useEditor(props, RANGE.map((k) => options[k]), (el, value, onChange) => createRangeEditor(el, { ...options, ...value, onChange }), byValue);
  return <span ref={host} className={className} style={style} />;
});

export const DurationEditor = /* @__PURE__ */ takesRef(function DurationEditor(asked: DurationEditorProps): ReactNode {
  const props = useInLanguage('timeEditor', asked);
  const { className, style, ref: _r, value: _v, onChange: _o, ...options } = props;
  const host = useEditor(props, DURATION.map((k) => (props as Partial<Record<(typeof DURATION)[number], unknown>>)[k]), (el, value, onChange) =>
    createDurationEditor(el, { ...options, value, onChange } as DurationEditorOptions), byValue,
  );
  return <span ref={host} className={className} style={style} />;
});

export const RecurrenceEditor = /* @__PURE__ */ takesRef(function RecurrenceEditor(asked: RecurrenceEditorProps): ReactNode {
  const props = useInLanguage('timeEditor', asked);
  const { className, style, ref: _r, value: _v, onChange: _o, ...options } = props;
  const host = useEditor<RecurrenceValue, RecurrenceEngine, HTMLDivElement>(props, RECURRENCE.map((k) => options[k]), (el, value, onChange) => createRecurrenceEditor(el, { ...options, value, onChange }), byValue);
  return <div ref={host} className={className} style={style} />;
});

export const WorkCalendarEditor = /* @__PURE__ */ takesRef(function WorkCalendarEditor(asked: WorkCalendarEditorProps): ReactNode {
  const props = useInLanguage('workCalendar', asked);
  const { className, style, ref: _r, value: _v, onChange: _o, ...options } = props;
  const host = useEditor<CalendarSpec, WorkCalendarEngine, HTMLDivElement>(props, WORK_CALENDAR.map((k) => options[k]), (el, value, onChange) => createWorkCalendarEditor(el, { ...options, value, onChange }), byCalendar);
  return <div ref={host} className={className} style={style} />;
});
