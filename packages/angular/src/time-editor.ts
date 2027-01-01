/**
 * Angular wrappers over the framework-free time value editors. Inputs are the core options, with `value` and the
 * `valueChange` output as a two-way pair (`[(value)]`): an edit emits `valueChange` with the entered value once it is
 * complete and differs, and a `value` that differs from the one the editor holds (by `changedValue`) recreates the
 * editor to show it. Passing back what was emitted keeps the editor, its focus, and any partly entered text. A change
 * of any other input recreates it. The editor instance is `engine`.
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
import { Component, Directive, ElementRef, EventEmitter, Input, Output, PLATFORM_ID, inject, type AfterViewInit, type OnChanges, type OnDestroy, type SimpleChanges } from '@angular/core';
import { useInLanguage } from './in-language.ts';
import { defined, DURATION_EDITOR, keysOf, RECURRENCE_EDITOR, same, TIME_EDITOR, TIME_RANGE_EDITOR, WORK_CALENDAR_EDITOR } from './options.ts';

type Value = TimeEditorOptions['value'] | TimeRange | DurationEditorOptions['value'] | RecurrenceValue;
/** The work calendar the calendar editor binds, taken from its options so the wrapper needs no scheduling import. */
type CalendarSpec = WorkCalendarEditorOptions['value'];

/** The lifecycle the four editors share: made after view init in the host element, made again on an input change. */
@Directive()
abstract class EditorHost<V extends Value | CalendarSpec, E extends { destroy(): void }> implements AfterViewInit, OnChanges, OnDestroy {
  abstract value: V;
  @Output() readonly valueChange: EventEmitter<V> = new EventEmitter();
  /** The editor instance, from view init until destroy. */
  engine: E | null = null;

  protected readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly browser = inject(PLATFORM_ID) === 'browser';
  /** The last `value` shown or emitted. */
  private held: V | undefined;

  protected abstract make(value: V, onChange: (value: V) => void): E;
  /** Whether `value` is one the editor does not hold. The work calendar editor compares another shape, so it overrides this. */
  protected differs(value: V, was: V): boolean {
    return changedValue<NonNullable<Value>>(value as Value, was as Value) !== undefined;
  }

  ngAfterViewInit(): void {
    if (!this.browser) return;
    this.held = this.value;
    this.create();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.engine) return;
    // An option built again with the content it had is no change (`same`), so an app that writes one in its template keeps the editor.
    const options = Object.entries(changes).some(([k, c]) => k !== 'value' && !same(c.previousValue, c.currentValue));
    if (changes['value']) {
      if (!this.differs(this.value, this.held as V) && !options) return;
      this.held = this.value;
    } else if (!options) return;
    this.ngOnDestroy();
    this.create();
  }

  ngOnDestroy(): void {
    this.engine?.destroy();
    this.engine = null;
  }

  /** Makes the editor again in another language. */
  protected remake(): void {
    if (!this.engine) return;
    this.ngOnDestroy();
    this.create();
  }

  private create(): void {
    this.engine = this.make(this.held as V, (value) => {
      this.held = value;
      this.valueChange.emit(value);
    });
  }
}

const TIME = keysOf(TIME_EDITOR, 'recreate');
const RANGE = keysOf(TIME_RANGE_EDITOR, 'recreate');
const DURATION = keysOf(DURATION_EDITOR, 'recreate');
const RECURRENCE = keysOf(RECURRENCE_EDITOR, 'recreate');
const WORK_CALENDAR = keysOf(WORK_CALENDAR_EDITOR, 'recreate');

@Component({ selector: 'fs-time-editor', template: '' })
export class TimeEditor extends EditorHost<TimeEditorOptions['value'], TimeEngine> {
  @Input({ required: true }) value!: TimeEditorOptions['value'];
  @Input({ required: true }) label!: string;
  @Input() dateOnly?: boolean | undefined;
  @Input() zone?: string | undefined;
  @Input() recordZone?: string | undefined;
  @Input() readOnly?: boolean | undefined;
  @Input() step?: number | undefined;
  @Input() picker?: TimeEditorOptions['picker'];
  @Input() dateGrid?: TimeEditorOptions['dateGrid'];
  @Input() segmentedInput?: TimeEditorOptions['segmentedInput'];
  @Input() decorate?: TimeEditorOptions['decorate'];
  @Input() shortcuts?: TimeEditorOptions['shortcuts'];
  @Input() floating?: TimeEditorOptions['floating'];
  @Input() calendar?: TimeEditorOptions['calendar'];
  @Input() locale?: string | undefined;
  /** 12- or 24-hour times in the time picker. See `TimeEditorOptions.hourCycle`. A change recreates the editor. */
  @Input() hourCycle?: TimeEditorOptions['hourCycle'];
  /** `Intl` calendar id of the date grid's text and months. See `TimeEditorOptions.calendarSystem`. A change recreates the editor. */
  @Input() calendarSystem?: string | undefined;
  /** First day of the date grid's rows, 0 Sunday. See `TimeEditorOptions.weekStart`. A change recreates the editor. */
  @Input() weekStart?: number | undefined;
  /** How the date grid numbers weeks. See `TimeEditorOptions.weekNumbering`. A change recreates the editor. */
  @Input() weekNumbering?: TimeEditorOptions['weekNumbering'];
  @Input() messages?: TimeEditorOptions['messages'] | undefined;
  @Input() icons?: TimeEditorOptions['icons'];

  private readonly filled = useInLanguage('timeEditor', this, () => this.remake());

  protected make(value: TimeEditorOptions['value'], onChange: (value: TimeEditorOptions['value']) => void): TimeEngine {
    return createTimeEditor(this.host, { ...defined(this.filled, TIME), label: this.label, value, onChange });
  }
}

/** The range as one `value`, so it binds as one two-way pair; the core options' `start` and `end`. */
@Component({ selector: 'fs-time-range-editor', template: '' })
export class TimeRangeEditor extends EditorHost<TimeRange, RangeEngine> {
  @Input({ required: true }) value!: TimeRange;
  @Input({ required: true }) label!: string;
  @Input() dateOnly?: boolean | undefined;
  @Input() zone?: string | undefined;
  @Input() recordZone?: TimeRangeEditorOptions['recordZone'];
  @Input() readOnly?: boolean | undefined;
  @Input() step?: number | undefined;
  @Input() picker?: TimeEditorOptions['picker'];
  @Input() dateGrid?: TimeEditorOptions['dateGrid'];
  @Input() segmentedInput?: TimeEditorOptions['segmentedInput'];
  @Input() decorate?: TimeEditorOptions['decorate'];
  @Input() months?: number | undefined;
  @Input() shortcuts?: TimeRangeEditorOptions['shortcuts'];
  @Input() floating?: TimeRangeEditorOptions['floating'];
  @Input() calendar?: TimeEditorOptions['calendar'];
  @Input() locale?: string | undefined;
  /** 12- or 24-hour times in the time picker. See `TimeEditorOptions.hourCycle`. A change recreates the editor. */
  @Input() hourCycle?: TimeEditorOptions['hourCycle'];
  /** `Intl` calendar id of the date grid's text and months. See `TimeEditorOptions.calendarSystem`. A change recreates the editor. */
  @Input() calendarSystem?: string | undefined;
  /** First day of the date grid's rows, 0 Sunday. See `TimeEditorOptions.weekStart`. A change recreates the editor. */
  @Input() weekStart?: number | undefined;
  /** How the date grid numbers weeks. See `TimeEditorOptions.weekNumbering`. A change recreates the editor. */
  @Input() weekNumbering?: TimeEditorOptions['weekNumbering'];
  @Input() messages?: TimeEditorOptions['messages'] | undefined;
  @Input() icons?: TimeRangeEditorOptions['icons'];

  private readonly filled = useInLanguage('timeEditor', this, () => this.remake());

  protected make(value: TimeRange, onChange: (value: TimeRange) => void): RangeEngine {
    return createRangeEditor(this.host, { ...defined(this.filled, RANGE), label: this.label, ...value, onChange });
  }
}

@Component({ selector: 'fs-duration-editor', template: '' })
export class DurationEditor extends EditorHost<DurationEditorOptions['value'], DurationEngine> {
  @Input({ required: true }) value!: DurationEditorOptions['value'];
  @Input({ required: true }) label!: string;
  @Input({ required: true }) basis!: DurationEditorOptions['basis'];
  /** Required with `basis` 'work', as in the core options. */
  @Input() hoursPerDay?: number | undefined;
  @Input() daysPerWeek?: number | undefined;
  @Input() readOnly?: boolean | undefined;
  @Input() messages?: DurationEditorOptions['messages'] | undefined;

  private readonly filled = useInLanguage('timeEditor', this, () => this.remake());

  protected make(value: DurationEditorOptions['value'], onChange: (value: DurationEditorOptions['value']) => void): DurationEngine {
    return createDurationEditor(this.host, { ...defined(this.filled, DURATION), label: this.label, basis: this.basis, value, onChange } as DurationEditorOptions);
  }
}

@Component({ selector: 'fs-recurrence-editor', template: '', host: { '[style.display]': "'block'" } })
export class RecurrenceEditor extends EditorHost<RecurrenceValue, RecurrenceEngine> {
  @Input({ required: true }) value!: RecurrenceValue;
  @Input({ required: true }) label!: string;
  @Input({ required: true }) start!: RecurrenceEditorOptions['start'];
  @Input() zone?: string | undefined;
  @Input() floating?: RecurrenceEditorOptions['floating'];
  @Input() calendar?: RecurrenceEditorOptions['calendar'];
  @Input() dateGrid?: RecurrenceEditorOptions['dateGrid'];
  @Input() segmentedInput?: RecurrenceEditorOptions['segmentedInput'];
  @Input() locale?: string | undefined;
  /** `Intl` calendar id of the last date's grid. See `RecurrenceEditorOptions.calendarSystem`. A change recreates the editor. */
  @Input() calendarSystem?: string | undefined;
  /** First day of the last date's grid rows, 0 Sunday. See `RecurrenceEditorOptions.weekStart`. A change recreates the editor. */
  @Input() weekStart?: number | undefined;
  @Input() readOnly?: boolean | undefined;
  @Input() messages?: RecurrenceEditorOptions['messages'] | undefined;
  @Input() icons?: RecurrenceEditorOptions['icons'];

  private readonly filled = useInLanguage('timeEditor', this, () => this.remake());

  protected make(value: RecurrenceValue, onChange: (value: RecurrenceValue) => void): RecurrenceEngine {
    return createRecurrenceEditor(this.host, { ...defined(this.filled, RECURRENCE), label: this.label, start: this.start, value, onChange });
  }
}

@Component({ selector: 'fs-work-calendar-editor', template: '', host: { '[style.display]': "'block'" } })
export class WorkCalendarEditor extends EditorHost<CalendarSpec, WorkCalendarEngine> {
  @Input({ required: true }) value!: CalendarSpec;
  @Input({ required: true }) label!: string;
  @Input() readOnly?: boolean | undefined;
  @Input() locale?: string | undefined;
  /** 12- or 24-hour times in the rows. See `WorkCalendarEditorOptions.hourCycle`. A change recreates the editor. */
  @Input() hourCycle?: WorkCalendarEditorOptions['hourCycle'];
  /** `Intl` calendar id of the dates and weekday names. See `WorkCalendarEditorOptions.calendarSystem`. A change recreates the editor. */
  @Input() calendarSystem?: string | undefined;
  /** First weekday of the rows, 0 Sunday. See `WorkCalendarEditorOptions.weekStart`. A change recreates the editor. */
  @Input() weekStart?: number | undefined;
  /** How a date grid numbers weeks. See `WorkCalendarEditorOptions.weekNumbering`. A change recreates the editor. */
  @Input() weekNumbering?: WorkCalendarEditorOptions['weekNumbering'];
  @Input() dateGrid?: WorkCalendarEditorOptions['dateGrid'];
  @Input() segmentedInput?: WorkCalendarEditorOptions['segmentedInput'];
  @Input() icons?: WorkCalendarEditorOptions['icons'];
  @Input() messages?: WorkCalendarEditorOptions['messages'] | undefined;

  protected override differs(value: CalendarSpec, was: CalendarSpec): boolean {
    return changedCalendar(value, was) !== undefined;
  }

  private readonly filled = useInLanguage('workCalendar', this, () => this.remake());

  protected make(value: CalendarSpec, onChange: (value: CalendarSpec) => void): WorkCalendarEngine {
    return createWorkCalendarEditor(this.host, { ...defined(this.filled, WORK_CALENDAR), label: this.label, value, onChange });
  }
}
