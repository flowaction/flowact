# @flowact/time-editor API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export declare const DEFAULT_MESSAGES: Required<Omit<TimeEditorMessages, keyof RecurrenceMessages>>;

export type DateGrid = (context: DateGridContext) => readonly HTMLElement[];

export interface DateGridContext {
    readonly input: HTMLInputElement;
    readonly label: string;
    readonly calendar: WorkCalendar | undefined;
    readonly locale: string | undefined;
    readonly calendarSystem: string | undefined;
    readonly weekStart: number | undefined;
    readonly weekNumbering: WeekNumbering | undefined;
    readonly decorate?: DayDecorator | undefined;
    readonly messages: Required<Omit<TimeEditorMessages, keyof RecurrenceMessages>>;
    readonly zone: string;
    readonly id: string;
    readonly range?: {
        readonly end: HTMLInputElement;
        readonly months: number;
    } | undefined;
    readonly icons?: IconMap | undefined;
    readonly limits?: (() => DateGridLimits) | undefined;
    readonly watchLimits?: ((changed: () => void) => void) | undefined;
    readonly weekNumbers?: boolean | undefined;
    readonly unit?: 'day' | 'week' | undefined;
}

export interface DateGridLimits {
    readonly min?: TimeValue | undefined;
    readonly max?: TimeValue | undefined;
    readonly unavailable?: ((day: TimeValue) => boolean) | undefined;
    readonly unbroken?: boolean | undefined;
    readonly disabled?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
}

export type DayDecorator = (day: TimeValue) => DayMark | undefined | PromiseLike<DayMark | undefined>;

export interface DayMark {
    readonly className?: string | undefined;
    readonly label?: string | undefined;
}

export type DurationBasis = {
    readonly basis: 'work';
    readonly hoursPerDay: number;
    readonly daysPerWeek: number;
} | {
    readonly basis: 'elapsed';
};

export interface DurationEditor {
    readonly element: HTMLElement;
    read(): number | null | undefined;
    focus(): void;
    destroy(): void;
}

export type DurationEditorOptions = DurationBasis & {
    readonly label: string;
    readonly value: number | null;
    readonly readOnly?: boolean | undefined;
    readonly messages?: Partial<TimeEditorMessages>;
    readonly onChange?: ((value: number | null) => void) | undefined;
};

export type DurationUnits = Readonly<Record<'w' | 'd' | 'h' | 'm', string>>;

export interface ElapsedText {
    readonly units?: DurationUnits;
    readonly elapsed?: string;
}

export type IconMap = Partial<Record<IconName, string>>;

export type IconName = 'chevron-down' | 'chevron-up' | 'chevron-left' | 'chevron-right' | 'more-vertical' | 'more-horizontal' | 'x' | 'plus' | 'minus' | 'check' | 'calendar' | 'clock' | 'search' | 'filter' | 'sort-asc' | 'sort-desc' | 'arrow-up' | 'arrow-down' | 'zoom-in' | 'zoom-out' | 'reset' | 'today' | 'repeat' | 'settings' | 'grip-vertical' | 'trash' | 'pencil' | 'link' | 'alert' | 'info' | 'maximize' | 'download';

export interface InlineDateGrid {
    readonly element: HTMLElement;
    update(limits?: DateGridLimits): void;
    focus(): void;
    destroy(): void;
}

export interface InlineDateGridOptions extends DateGridLimits, Partial<Pick<DateGridContext, 'calendar' | 'locale' | 'calendarSystem' | 'weekStart' | 'weekNumbering' | 'weekNumbers' | 'unit' | 'decorate' | 'zone' | 'id' | 'icons'>> {
    readonly input: HTMLInputElement;
    readonly label: string;
    readonly end?: HTMLInputElement | undefined;
    readonly months?: number | undefined;
    readonly messages?: Partial<TimeEditorMessages> | undefined;
}

export interface Lag {
    readonly lag: number;
    readonly lagUnit: LagUnit;
}

export interface LagText extends ElapsedText {
    readonly hoursPerDay: number;
    readonly daysPerWeek: number;
}

export declare const RECURRENCE_MESSAGES: Required<RecurrenceMessages>;

export interface RecurrenceEditor {
    readonly element: HTMLElement;
    read(): RecurrenceValue | undefined;
    focus(): void;
    destroy(): void;
}

export interface RecurrenceEditorOptions {
    readonly label: string;
    readonly value: RecurrenceValue;
    readonly start: TimeValue;
    readonly zone?: string;
    readonly floating?: 'date-time' | undefined;
    readonly calendar?: WorkCalendar | undefined;
    readonly dateGrid?: DateGrid | undefined;
    readonly segmentedInput?: SegmentedInput | undefined;
    readonly icons?: IconMap | undefined;
    readonly locale?: string | undefined;
    readonly calendarSystem?: string | undefined;
    readonly weekStart?: number | undefined;
    readonly readOnly?: boolean | undefined;
    readonly messages?: Partial<TimeEditorMessages>;
    readonly onChange?: ((value: RecurrenceValue) => void) | undefined;
}

export interface RecurrenceMessages {
    readonly repeat: string;
    frequency(freq: Frequency | null): string;
    interval(freq: Frequency): string;
    readonly weekdays: string;
    weekday(day: Weekday): string;
    readonly month: string;
    monthName(month: number): string;
    readonly repeatsOn: string;
    repeatsOnKind(kind: 'day' | 'weekday'): string;
    readonly monthDay: string;
    readonly occurrence: string;
    ordinal(nth: 1 | 2 | 3 | 4 | -1): string;
    readonly weekdayOfMonth: string;
    readonly noSuchDay: string;
    readonly ends: string;
    ending(kind: 'never' | 'count' | 'until'): string;
    readonly count: string;
    readonly until: string;
    readonly wholeNumber: string;
    readonly noWeekday: string;
    readonly untilBeforeStart: string;
    keptParts(parts: string, freq: Frequency): string;
    readonly exceptions: string;
    readonly exceptionDate: string;
    readonly addException: string;
    removeException(date: string): string;
    readonly pickUntil: string;
    readonly pickException: string;
}

export interface RecurrenceValue {
    readonly rrule: string | null;
    readonly exdate: readonly WallTime[];
}

export type SegmentedInput = (context: SegmentedInputContext) => HTMLElement | undefined;

export interface SegmentedInputContext extends Pick<DateGridContext, 'input' | 'label' | 'locale' | 'calendarSystem' | 'zone'> {
    readonly hourCycle: NonNullable<DateTextOptions['hourCycle']> | undefined;
    readonly messages: DateGridContext['messages'];
    readonly dayStep?: number | undefined;
}

export interface TimeEditor {
    readonly element: HTMLElement;
    read(): TimeValue | null | undefined;
    focus(): void;
    destroy(): void;
}

export interface TimeEditorMessages extends RecurrenceMessages {
    zone(name: string, offset: string): string;
    recordZone(name: string, offset: string): string;
    readonly incomplete: string;
    readonly emptySegment: string;
    readonly floating: string;
    gap(time: string): string;
    start(label: string): string;
    end(label: string): string;
    readonly endBeforeStart: string;
    ambiguousTime(zone: string): string;
    ambiguousDelete(zone: string): string;
    rangeDays(days: number): string;
    rangeTime(hours: number, minutes: number): string;
    readonly nonWorking: string;
    workTotal(hours: number, minutes: number, hoursPerDay: number): string;
    readonly elapsed: string;
    elapsedTotal(hours: number, minutes: number): string;
    readonly units: DurationUnits;
    readonly invalidWork: string;
    readonly invalidElapsed: string;
    readonly tooLarge: string;
    readonly tooEarly: string;
    pickTime(label: string): string;
    readonly hours: string;
    readonly minutes: string;
    readonly dayPeriod: string;
    readonly setTime: string;
    shortcuts(label: string): string;
    pickDate(label: string): string;
    pickRange(label: string): string;
    readonly pickEnd: string;
    picked(date: string): string;
    pickedRange(first: string, last: string): string;
    readonly previousMonth: string;
    readonly nextMonth: string;
    readonly weekNumber: string;
    week(week: number): string;
    readonly loading: string;
    pickMonth(month: string): string;
    pickYear(year: string): string;
    readonly showMonth: string;
    readonly showYear: string;
    clear(label: string): string;
}

export interface TimeEditorOptions {
    readonly label: string;
    readonly value: TimeValue | null;
    readonly dateOnly?: boolean | undefined;
    readonly zone?: string;
    readonly recordZone?: string | undefined;
    readonly readOnly?: boolean | undefined;
    readonly floating?: 'date-time' | 'time' | undefined;
    readonly step?: number | undefined;
    readonly picker?: TimePicker | undefined;
    readonly dateGrid?: DateGrid | undefined;
    readonly decorate?: DayDecorator | undefined;
    readonly segmentedInput?: SegmentedInput | undefined;
    readonly icons?: IconMap | undefined;
    readonly shortcuts?: readonly TimeShortcut<TimeValue | null>[] | undefined;
    readonly calendar?: WorkCalendar | undefined;
    readonly locale?: string | undefined;
    readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']> | undefined;
    readonly calendarSystem?: string | undefined;
    readonly weekStart?: number | undefined;
    readonly weekNumbering?: WeekNumbering | undefined;
    readonly messages?: Partial<TimeEditorMessages>;
    readonly onChange?: ((value: TimeValue | null) => void) | undefined;
}

export type TimePicker = 'list' | 'clock';

export interface TimeRange {
    readonly start: TimeValue | null;
    readonly end: TimeValue | null;
}

export interface TimeRangeEditor {
    readonly element: HTMLElement;
    read(): TimeRange | undefined;
    focus(): void;
    destroy(): void;
}

export interface TimeRangeEditorOptions extends Omit<TimeEditorOptions, 'value' | 'recordZone' | 'floating' | 'shortcuts' | 'onChange'> {
    readonly label: string;
    readonly start: TimeValue | null;
    readonly end: TimeValue | null;
    readonly dateOnly?: boolean | undefined;
    readonly recordZone?: string | {
        readonly start?: string | undefined;
        readonly end?: string | undefined;
    } | undefined;
    readonly floating?: TimeEditorOptions['floating'] | {
        readonly start?: TimeEditorOptions['floating'];
        readonly end?: TimeEditorOptions['floating'];
    };
    readonly shortcuts?: readonly TimeShortcut<TimeRange>[] | undefined;
    readonly months?: number | undefined;
    readonly onChange?: ((value: TimeRange) => void) | undefined;
}

export interface TimeShortcut<T> {
    readonly label: string;
    readonly value: (now: WallTime) => T;
}

export declare const WORK_CALENDAR_MESSAGES: Required<WorkCalendarMessages>;

export interface WeekNumbering {
    readonly firstDay: number;
    readonly minimalDays: number;
}

export interface WorkCalendarEditor {
    readonly element: HTMLElement;
    read(): CalendarSpec | undefined;
    focus(): void;
    destroy(): void;
}

export interface WorkCalendarEditorOptions extends Pick<TimeEditorOptions, 'readOnly' | 'locale' | 'hourCycle' | 'calendarSystem' | 'weekStart' | 'weekNumbering' | 'dateGrid' | 'segmentedInput' | 'icons'> {
    readonly label: string;
    readonly value: CalendarSpec;
    readonly messages?: WorkCalendarMessages;
    readonly onChange?: ((value: CalendarSpec) => void) | undefined;
}

export interface WorkCalendarMessages {
    readonly week?: string;
    readonly exceptions?: string;
    readonly ranges?: string;
    readonly dayOff?: string;
    readonly add?: string;
    readonly remove?: string;
    readonly edit?: string;
    readonly set?: string;
    readonly cancel?: string;
    readonly start?: string;
    readonly end?: string;
    readonly from?: string;
    readonly to?: string;
    readonly name?: string;
    readonly also?: string;
    readonly addException?: string;
    readonly addRange?: string;
    readonly working?: string;
    readonly year?: string;
    readonly total?: (hours: string) => string;
    readonly action?: (verb: string, what: string) => string;
    readonly incomplete?: string;
    readonly incompleteDate?: string;
    readonly emptyHours?: string;
    readonly overnight?: (start: string, midnight: string, end: string) => string;
    readonly overlapHours?: string;
    readonly overlap?: (what: string) => string;
    readonly backwards?: string;
    readonly tooLong?: string;
    readonly tooLongRange?: string;
    readonly pending?: string;
    readonly noWork?: string;
    readonly yearly?: string;
    readonly untilYear?: string;
    readonly writes?: (years: string, days: string) => string;
    readonly removeYearly?: string;
    readonly badYear?: string;
}

export declare function changedCalendar(value: CalendarSpec, was: CalendarSpec): CalendarSpec | undefined;

export declare function changedValue<T extends TimeValue | number | RecurrenceValue | TimeRange>(value: T | null | undefined, was: T | null): T | null | undefined;

export declare function createDurationEditor(container: HTMLElement, options: DurationEditorOptions): DurationEditor;

export declare function createInlineDateGrid(container: HTMLElement, options: InlineDateGridOptions): InlineDateGrid;

export declare function createPlainRangeEditor(container: HTMLElement, options: Omit<TimeRangeEditorOptions, 'picker'>): TimeRangeEditor;

export declare function createPlainTimeEditor(container: HTMLElement, options: Omit<TimeEditorOptions, 'picker'>): TimeEditor;

export declare function createRangeEditor(container: HTMLElement, options: TimeRangeEditorOptions): TimeRangeEditor;

export declare function createRecurrenceEditor(container: HTMLElement, options: RecurrenceEditorOptions): RecurrenceEditor;

export declare function createTimeEditor(container: HTMLElement, options: TimeEditorOptions): TimeEditor;

export declare function createWorkCalendarEditor(container: HTMLElement, options: WorkCalendarEditorOptions): WorkCalendarEditor;

export declare const dateGrid: DateGrid;

export declare function formatDuration(minutes: number, b: DurationBasis, units?: DurationUnits): string;

export declare function formatElapsed(minutes: number, how?: ElapsedText): string;

export declare function formatLag({ lag, lagUnit }: Lag, how: LagText): string;

export declare function formatSignedDuration(minutes: number, perDay?: number, units?: DurationUnits): string;

export declare function lagOf(link: {
    readonly lag?: number;
    readonly lagUnit?: LagUnit;
}): Lag;

export declare function parseDuration(text: string, b: DurationBasis, units?: DurationUnits): number | null | undefined;

export declare function parseElapsed(text: string, how?: ElapsedText): number | undefined;

export declare function parseLag(text: string, how: LagText): Lag | null | undefined;

export declare const segmentedInput: SegmentedInput;

export declare function weekRows(weekStart?: number, numbering?: WeekNumbering): {
    row: (day: number) => number;
    week(day: number): {
        start: number;
        number: number;
        year: number;
    };
};
```
