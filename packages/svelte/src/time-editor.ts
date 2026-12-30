/** The Svelte time value editors' props and exports, and the props whose change recreates each editor. */
import type { DurationEditorOptions, RecurrenceEditorOptions, TimeEditorOptions, TimeRange, TimeRangeEditorOptions, WorkCalendarEditorOptions } from '@flowact/time-editor';
import type { Props } from './grid.ts';
import { DURATION_EDITOR, keysOf, RECURRENCE_EDITOR, TIME_EDITOR, TIME_RANGE_EDITOR, WORK_CALENDAR_EDITOR } from './options.ts';

/** The core options; `value` binds with `bind:value`. */
export type TimeEditorProps = Props<TimeEditorOptions>;
/** The range as one `value`, so it binds with one `bind:value`; the core options' `start` and `end`. */
export interface TimeRangeEditorProps extends Props<Omit<TimeRangeEditorOptions, 'start' | 'end'>> {
  readonly value: TimeRange;
}
export type DurationEditorProps = Props<DurationEditorOptions>;
export type RecurrenceEditorProps = Props<RecurrenceEditorOptions>;
export type WorkCalendarEditorProps = Props<WorkCalendarEditorOptions>;

export interface EditorExports<E> {
  /** The editor instance, from the first effect run until destroy. */
  engine(): E | null;
}

export const CREATE = {
  time: keysOf(TIME_EDITOR, 'recreate'),
  range: keysOf(TIME_RANGE_EDITOR, 'recreate'),
  duration: keysOf(DURATION_EDITOR, 'recreate'),
  recurrence: keysOf(RECURRENCE_EDITOR, 'recreate'),
  workCalendar: keysOf(WORK_CALENDAR_EDITOR, 'recreate'),
};
