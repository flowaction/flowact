# @flowact/scheduling API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export type Actual = {
    readonly start: Minute;
    readonly end: Minute;
    readonly remaining?: undefined;
} | {
    readonly start: Minute;
    readonly end?: undefined;
    readonly remaining?: number;
};

export interface Assignee {
    readonly resource: Id;
    readonly start: Minute;
    readonly end: Minute;
    readonly over: number;
    readonly free: number;
    readonly moved: readonly Id[];
}

export interface AssigneeRequest<R, U> {
    readonly store: Store<R>;
    readonly fields: TaskFieldMap<R>;
    readonly scheduler: AutoScheduler<R>;
    readonly resources: ResourceSource<U>;
    readonly calendar: WorkCalendar;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
    readonly zone?: string;
    readonly task: Id;
    readonly from: Id;
    readonly periods: readonly {
        readonly start: Minute;
        readonly end: Minute;
    }[];
    readonly eligible?: (resource: U, task: R) => boolean;
    readonly score?: (assignee: Assignee, resource: U, task: R) => number;
}

export type Assignment = TaskAssignment | LengthAssignment | DatesAssignment;

export interface AssignmentBase {
    readonly resource: Id;
    readonly units?: number;
    readonly phases?: readonly AssignmentPhase[];
}

export interface AssignmentField<R> {
    read(record: R): readonly Assignment[];
    write(record: R, assignments: readonly Assignment[]): R;
    readonly max?: number;
}

export interface AssignmentPhase {
    readonly duration: number;
    readonly units: number;
}

export interface AutoScheduleOptions<U = unknown> {
    readonly project: ProjectAnchor;
    readonly calendar: WorkCalendar;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
    readonly resources?: ResourceSource<U>;
    readonly inheritCalendar?: boolean;
    readonly conflicts?: 'flexible' | 'strict';
    readonly gaps?: 'preserve' | 'compress';
    readonly statusDate?: Minute;
    readonly statusDates?: ReadonlyMap<string | number, Minute>;
    readonly outOfSequence?: 'retain' | 'override';
    readonly onConflict?: 'refuse' | 'accept';
    readonly zone?: string;
    readonly onCalendarsChange?: (now: ScheduleCalendars) => void;
}

export interface AutoScheduler<R> {
    setCalendars(next: ScheduleCalendars, options?: {
        readonly origin?: 'user' | 'load';
    }): CalendarResult;
    preview(write: (draft: Pick<Draft<R>, 'get' | 'update'>) => void): Preview;
    calendarOf(record: R): WorkCalendar;
    planLevel(request: LevelRequest<R>): LevelPlan;
    level(request: LevelRequest<R>): LevelResult;
    setStatusDate(at: Minute | null, projectKey?: string | number): void;
    dispose(): void;
}

export interface CalendarChange {
    readonly from: ScheduleCalendars;
    readonly to: ScheduleCalendars;
}

export declare class CalendarError extends Error {
    readonly code: CalendarErrorCode;
    constructor(code: CalendarErrorCode, message: string);
}

export type CalendarErrorCode = 'invalid-calendar' | 'no-working-time';

export type CalendarResult = {
    readonly ok: true;
    readonly moved: readonly Id[];
    readonly conflicts: readonly Conflict<Id, string>[];
} | {
    readonly ok: false;
    readonly refusal: Refusal;
};

export type CalendarRule = {
    readonly cycle: readonly DayHours[];
    readonly start: Minute;
} | {
    readonly calendar: CalendarSpec;
    readonly zone: string;
    readonly to: string;
};

export interface CalendarSpec {
    readonly week: readonly DayHours[];
    readonly exceptions?: Iterable<readonly [
        day: number,
        hours: DayHours
    ]>;
    readonly exceptionNames?: Iterable<readonly [
        day: number,
        name: string
    ]>;
    readonly weeks?: Iterable<{
        readonly from: number;
        readonly to: number;
        readonly week: readonly DayHours[];
        readonly name?: string;
    }>;
}

export type Capacity = number | readonly CapacityInterval[];

export interface CapacityInterval {
    readonly start?: Minute;
    readonly end?: Minute;
    readonly units: number;
}

export type Cause<LinkId> = {
    readonly kind: 'link';
    readonly link: LinkId;
} | {
    readonly kind: 'constraint';
} | {
    readonly kind: 'project';
} | {
    readonly kind: 'fixed';
} | {
    readonly kind: 'children';
} | {
    readonly kind: 'actual';
} | {
    readonly kind: 'statusDate';
} | {
    readonly kind: 'current';
};

export interface CivilTime {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    readonly hour?: number;
    readonly minute?: number;
}

export interface Conflict<Id, LinkId> {
    readonly task: Id;
    readonly violated: Cause<LinkId>;
    readonly by: Cause<LinkId>;
}

export type Constraint = {
    readonly type: 'ASAP' | 'ALAP';
} | {
    readonly type: DatedConstraintType;
    readonly date: Minute;
};

export type CriticalMeasure = {
    readonly slack: number;
} | 'longest-path';

export interface Cycle<Id, LinkId> {
    readonly tasks: readonly Id[];
    readonly links: readonly LinkId[];
}

export type DateField<R> = FieldOf<R, number | undefined>;

export type DatedConstraintType = 'SNET' | 'SNLT' | 'FNET' | 'FNLT' | 'MSO' | 'MFO';

export interface DatesAssignment extends AssignmentBase {
    readonly start: Minute;
    readonly end: Minute;
    readonly delay?: never;
    readonly duration?: never;
}

export type DayHours = readonly (readonly [
    start: number,
    end: number
])[];

export type DurationUnit = 'minute' | 'hour' | 'day';

export type FixedValue = 'duration' | 'units' | 'work';

export type LagUnit = 'work' | 'elapsed' | 'percent';

export interface LengthAssignment extends AssignmentBase {
    readonly delay?: number;
    readonly duration: number;
    readonly start?: never;
    readonly end?: never;
}

export interface LevelLeft {
    readonly overloads: readonly LevelOverload[];
    readonly reasons: ReadonlyMap<Id, LevelReason>;
}

export interface LevelOverload {
    readonly resource: Id;
    readonly start: Minute;
    readonly end: Minute;
    readonly load: number;
    readonly available: number;
    readonly tasks: readonly Id[];
}

export type LevelPlan = ({
    readonly ok: true;
    readonly tasks: ReadonlyMap<Id, Span>;
    readonly unresolved: readonly Id[];
} & Partial<LevelLeft>) | {
    readonly ok: false;
    readonly refusal: LevelRefusal;
};

export type LevelReason = 'started' | 'pinned' | 'split' | 'early' | 'capacity' | 'slack' | 'schedule' | 'range' | 'pushed';

export type LevelRefusal = {
    readonly kind: 'partial-data';
} | {
    readonly kind: 'unsupported';
    readonly need: 'resources' | 'forward' | 'gaps-preserve';
} | {
    readonly kind: 'periods';
} | {
    readonly kind: 'unknown-resources';
    readonly resources: readonly Id[];
} | {
    readonly kind: 'schedule';
    readonly refusal: Refusal;
};

export interface LevelRequest<R> {
    readonly periods: readonly Span[];
    readonly resources?: readonly Id[];
    readonly priority?: (record: R) => number | undefined;
    readonly connection?: {
        readonly complete: boolean;
    };
    readonly withinSlack?: boolean;
    readonly explain?: (run: LevelRun) => LevelLeft;
}

export type LevelResult = ({
    readonly ok: true;
    readonly moved: readonly Id[];
    readonly unresolved: readonly Id[];
} & Partial<LevelLeft>) | {
    readonly ok: false;
    readonly refusal: LevelRefusal;
};

export interface LevelRun {
    readonly facts: unknown;
}

export type LinkType = 'FS' | 'SS' | 'FF' | 'SF';

export interface LoadItem {
    readonly units: number;
    readonly start: Minute;
    readonly end: Minute;
    readonly calendar: WorkCalendar;
}

export declare const MINUTES_PER_DAY = 1440;

export type Minute = number & {
    readonly [minuteBrand]: true;
};

export interface OverlapOptions<R, U> {
    readonly resources: ResourceSource<U>;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
    readonly assignments: FieldOf<R, readonly Assignment[] | undefined> | AssignmentField<R>;
    span(record: R): {
        readonly start: Minute;
        readonly end: Minute;
        readonly segments?: readonly Segment[];
    } | undefined;
    calendar?(record: R): WorkCalendar | undefined;
}

export declare class OverlapRefusal extends Error {
    readonly code = "overlap";
    readonly record: Id;
    readonly resource: Id;
    readonly start: Minute;
    readonly end: Minute;
    constructor(record: Id, resource: Id, start: Minute, end: Minute);
}

export interface Predecessor {
    readonly source: Id;
    readonly type?: LinkType;
    readonly lag?: number;
    readonly lagUnit?: LagUnit;
}

export type Preview = {
    readonly ok: true;
    readonly tasks: ReadonlyMap<Id, {
        readonly start: Minute;
        readonly end: Minute;
    }>;
    readonly conflicts?: readonly Conflict<Id, string>[];
} | {
    readonly ok: false;
    readonly refusal: Refusal;
};

export type ProjectAnchor = {
    readonly start: Minute;
} | {
    readonly end: Minute;
};

export type Refusal = {
    readonly kind: 'cycle';
    readonly cycles: readonly Cycle<Id, string>[];
} | {
    readonly kind: 'conflict';
    readonly conflicts: readonly Conflict<Id, string>[];
} | {
    readonly kind: 'end-before-start';
    readonly tasks: readonly Id[];
} | {
    readonly kind: 'no-working-time';
    readonly tasks: readonly Id[];
} | {
    readonly kind: 'actual';
    readonly tasks: readonly Id[];
};

export interface ResourceSource<U> {
    readonly records: RowSource<U>;
    calendar?(resource: U): string | undefined;
    capacity?(resource: U): Capacity | undefined;
}

export interface ScheduleCalendars {
    readonly calendar: WorkCalendar;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
}

export declare class ScheduleError extends Error {
    readonly code = "invalid-input";
    constructor(message: string);
}

export interface ScheduleInput<Id, LinkId> {
    readonly tasks: Iterable<ScheduleTask<Id>>;
    readonly links: Iterable<ScheduleLink<Id, LinkId>>;
    readonly project: ProjectAnchor;
    readonly calendar: WorkCalendar;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
    readonly conflicts?: 'flexible' | 'strict';
    readonly gaps?: 'preserve' | 'compress';
    readonly statusDate?: Minute;
    readonly statusDates?: ReadonlyMap<string | number, Minute>;
    readonly outOfSequence?: 'retain' | 'override';
    readonly criticalPath?: boolean;
    readonly critical?: CriticalMeasure;
}

export interface ScheduleLink<Id, LinkId> {
    readonly id: LinkId;
    readonly source: Id;
    readonly target: Id;
    readonly type: LinkType;
    readonly lag?: number;
    readonly lagUnit?: LagUnit;
}

export declare class ScheduleRefusal extends Error {
    readonly code = "refused";
    readonly refusal: Refusal;
    constructor(refusal: Refusal);
}

export type ScheduleResult<Id, LinkId> = {
    readonly ok: true;
    readonly tasks: ReadonlyMap<Id, ScheduledTask<LinkId>>;
    readonly changed: readonly Id[];
    readonly conflicts: readonly Conflict<Id, LinkId>[];
    readonly criticalLinks: ReadonlySet<LinkId>;
    readonly start: Minute;
    readonly finish: Minute;
} | {
    readonly ok: false;
    readonly cycles: readonly Cycle<Id, LinkId>[];
};

export type ScheduleTask<Id> = TaskFields<Id> & ({
    readonly kind: 'task';
    readonly duration: number;
    readonly segments?: undefined;
    readonly durationUnit?: TaskDurationUnit;
} | {
    readonly kind: 'task';
    readonly segments: readonly WorkSegment[];
    readonly duration?: undefined;
    readonly durationUnit?: TaskDurationUnit;
} | {
    readonly kind: 'milestone';
} | {
    readonly kind: 'summary';
    readonly duration?: number;
});

export interface ScheduledTask<LinkId> {
    readonly start: Minute;
    readonly end: Minute;
    readonly cause: Cause<LinkId>;
    readonly totalSlack: number;
    readonly freeSlack: number;
    readonly critical: boolean;
    readonly earlyStart?: Minute;
    readonly earlyEnd?: Minute;
    readonly lateStart?: Minute;
    readonly lateEnd?: Minute;
    readonly segments?: readonly Segment[];
}

export interface Segment {
    readonly start: Minute;
    readonly end: Minute;
}

export interface SegmentField<R, E = any> {
    readonly dateOnly?: boolean;
    elements(record: R): readonly E[] | null | undefined;
    read(element: E, zone: string): SegmentValue | null | undefined;
    write(element: E | undefined, value: Partial<SegmentValue>, zone: string, endFrom?: E): E;
    set(record: R, elements: readonly E[]): R;
}

export interface SegmentSpan {
    readonly start: Minute;
    readonly end: Minute;
    readonly duration: number;
    readonly kept: readonly Segment[];
    readonly segments?: readonly WorkSegment[];
}

export interface SegmentValue {
    readonly start: TimeValue;
    readonly end: TimeValue;
}

export interface SegmentWrite {
    readonly segments: readonly Segment[];
    readonly from?: readonly {
        readonly start: number;
        readonly end: number;
    }[];
}

export interface TaskAssignment extends AssignmentBase {
    readonly delay?: number;
    readonly duration?: never;
    readonly start?: never;
    readonly end?: never;
}

export interface TaskCalendars {
    readonly calendars: ReadonlyMap<string, WorkCalendar>;
    key(calendar: string | undefined, assignments: readonly Assignment[]): string | undefined;
    hasWork(key: string | undefined): boolean;
}

export interface TaskDates {
    readonly start?: Minute;
    readonly end?: Minute;
    readonly duration?: number;
    readonly segments?: SegmentWrite;
}

export type TaskDurationUnit = 'work' | 'elapsed';

export type TaskFieldMap<R> = {
    readonly start: DateField<R> | TimeField<R>;
    readonly kind?: FieldOf<R, TaskKind | undefined> | RecordField<R, TaskKind>;
    readonly parent?: FieldOf<R, Id | undefined> | RecordField<R, Id | undefined>;
    readonly constraint?: FieldOf<R, Constraint | undefined> | RecordField<R, Constraint>;
    readonly secondConstraint?: FieldOf<R, Constraint | undefined> | RecordField<R, Constraint>;
    readonly projectKey?: FieldOf<R, string | number | undefined> | ((r: R) => string | number | undefined);
    readonly calendar?: FieldOf<R, string | undefined> | RecordField<R, string>;
    readonly durationUnit?: FieldOf<R, TaskDurationUnit | undefined> | RecordField<R, TaskDurationUnit>;
    readonly assignments?: FieldOf<R, readonly Assignment[] | undefined> | AssignmentField<R>;
    readonly predecessors?: FieldOf<R, readonly Predecessor[] | undefined> | RecordField<R, readonly Predecessor[]> | ((r: R) => readonly Predecessor[] | undefined);
    readonly segments?: FieldOf<R, readonly Segment[] | undefined> | SegmentField<R>;
    readonly manual?: FieldOf<R, boolean | undefined> | ((r: R) => boolean | undefined);
    readonly active?: FieldOf<R, boolean | undefined> | ((r: R) => boolean | undefined);
    readonly actualStart?: DateField<R> | TimeField<R> | ((r: R) => Minute | undefined);
    readonly actualEnd?: DateField<R> | TimeField<R> | ((r: R) => Minute | undefined);
    readonly remaining?: FieldOf<R, number | undefined> | WorkDuration<R> | ((r: R) => number | undefined);
    readonly work?: FieldOf<R, number | undefined> | WorkDuration<R>;
    readonly fixed?: FieldOf<R, FixedValue | undefined> | ((r: R) => FixedValue | undefined);
} & ({
    readonly duration: FieldOf<R, number | undefined> | WorkDuration<R>;
    readonly end?: DateField<R> | TimeField<R>;
} | {
    readonly duration?: undefined;
    readonly end: DateField<R> | TimeField<R>;
});

export type TaskKind = 'task' | 'milestone' | 'summary';

export interface TaskTimes<R> {
    start(r: R): Minute | undefined;
    end(r: R): Minute | undefined;
    duration(r: R): number | undefined;
    segments(r: R): SegmentSpan | undefined;
    minute(field: DateField<R> | TimeField<R> | undefined, r: R, end?: boolean): Minute | undefined;
    write(r: R, at: TaskDates): R;
    differs(r: R, at: TaskDates): boolean;
    changed(before: R, after: R): boolean;
    segmentsChanged(before: R, after: R): boolean;
    predecessors(r: R): readonly Predecessor[] | undefined;
    manual(r: R): boolean;
    active(r: R, get?: (id: Id) => R | undefined): boolean;
    actual(r: R): Actual | undefined;
}

export declare class WorkCalendar {
    #private;
    readonly week: readonly DayHours[];
    readonly spec: CalendarSpec;
    readonly exceptionDays: readonly number[];
    constructor(spec: CalendarSpec);
    dayHours(day: number): DayHours;
    isWorking(t: Minute): boolean;
    next(t: Minute): Minute;
    previous(t: Minute): Minute;
    add(t: Minute, work: number): Minute;
    workBetween(a: Minute, b: Minute): number;
    workingIntervals(start: Minute, end: Minute): readonly (readonly [
        start: Minute,
        end: Minute
    ])[];
}

export type WorkDuration<R> = DurationField<R> & {
    readonly basis: 'work';
};

export interface WorkSegment {
    readonly offset: number;
    readonly duration: number;
}

export declare function asMinute(value: number): Minute;

export declare function assignmentField<R>(field: FieldOf<R, readonly Assignment[] | undefined> | AssignmentField<R>): AssignmentField<R>;

export declare function assignmentSpan(task: Span, assignment: Assignment, calendar: WorkCalendar): Span;

export declare function autoSchedule<R, U = unknown>(store: Store<R>, fields: TaskFieldMap<R>, options: AutoScheduleOptions<U>): AutoScheduler<R>;

export declare function civilFromMinute(t: Minute): Required<CivilTime>;

export declare const elapsedCalendar: WorkCalendar;

export declare function epochDayOf(t: Minute): number;

export declare function expandCalendar(rule: CalendarRule, period: {
    readonly start: Minute;
    readonly end: Minute;
}): CalendarSpec;

export declare function explainLevel(run: LevelRun): LevelLeft;

export declare function freeRuns(items: readonly LoadItem[], calendar: WorkCalendar, capacity: Capacity, need: number, range: Span): readonly Span[];

export declare function fromWorkMinutes(minutes: number, unit: DurationUnit, minutesPerDay?: number): number;

export declare function isUnscheduled(kind: TaskKind, start: number | undefined, end: number | undefined, duration: number | undefined): boolean;

export declare function joinSegments(cal: WorkCalendar, list: readonly Segment[], gap: number): SegmentWrite;

export declare function keySegments<R>(key: keyof R, format: TimeFormat<any>): SegmentField<R, {
    readonly start?: unknown;
    readonly end?: unknown;
}>;

export declare function loadItems(span: Span & {
    readonly segments?: readonly Segment[];
}, assignment: Assignment, calendar: WorkCalendar): readonly LoadItem[];

export declare function mergeCalendars(calendars: readonly WorkCalendar[]): WorkCalendar;

export declare function minuteFromCivil(c: CivilTime): Minute;

export declare function moveSegment(cal: WorkCalendar, list: readonly Segment[], index: number, start: Minute): SegmentWrite;

export declare function overAllocated(load: number, available: number): boolean;

export declare function overlapOf(items: readonly LoadItem[], added: readonly LoadItem[], calendar: WorkCalendar, capacity: Capacity): Span | undefined;

export declare function placeSegments(cal: WorkCalendar, start: Minute, segments: readonly WorkSegment[]): Segment[];

export declare function readField<R, V>(r: R, field: keyof R | RecordField<R, V | undefined> | undefined): V | undefined;

export declare function refuseOverlap<R, U>(store: Store<R>, options: OverlapOptions<R, U>): () => void;

export declare function resizeSegment(cal: WorkCalendar, list: readonly Segment[], index: number, side: 'start' | 'end', at: Minute): SegmentWrite;

export declare function resourceLoad(items: readonly LoadItem[], periods: readonly {
    readonly start: Minute;
    readonly end: Minute;
}[], calendar: WorkCalendar, capacity?: Capacity): readonly {
    readonly load: number;
    readonly available: number;
}[];

export declare function schedule<Id, LinkId = Id>(input: ScheduleInput<Id, LinkId>): ScheduleResult<Id, LinkId>;

export declare function setPeriodWork(span: Span & {
    readonly segments?: readonly Segment[];
}, assignment: Assignment, calendar: WorkCalendar, period: Span, work: number): Assignment;

export declare function shiftSegments(cal: WorkCalendar, list: readonly Segment[], work: number): Segment[];

export declare function splitSegment(cal: WorkCalendar, list: readonly Segment[], at: Minute, rearStart: Minute): SegmentWrite | null;

export declare function startOfEpochDay(day: number): Minute;

export declare function suggestAssignees<R, U>(request: AssigneeRequest<R, U>): readonly Assignee[];

export declare function taskCalendars<U>(calendar: WorkCalendar, calendars?: ReadonlyMap<string, WorkCalendar>, resources?: ResourceSource<U>): TaskCalendars;

export declare function taskTimes<R>(fields: TaskFieldMap<R>, zone: string, calendar?: (r: R) => WorkCalendar): TaskTimes<R>;

export declare function toWorkMinutes(amount: number, unit: DurationUnit, minutesPerDay?: number): number;

export declare function weekdayOf(day: number): number;

export declare function workSegments(cal: WorkCalendar, list: readonly Segment[]): SegmentSpan | undefined;

export declare function writeField<R, V>(r: R, field: keyof R | RecordField<R, V | undefined>, value: V | undefined): R;
```
