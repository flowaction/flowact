# @flowact/mspdi API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export interface MspdiActuals {
    readonly actualStart: TimeField<MspdiTask>;
    readonly actualEnd: TimeField<MspdiTask>;
    readonly remaining: WorkDuration<MspdiTask>;
}

export interface MspdiBaseline {
    readonly key: string;
    readonly start: Minute;
    readonly end: Minute;
}

export interface MspdiCalendars {
    readonly calendar: WorkCalendar;
    readonly calendars: ReadonlyMap<string, WorkCalendar>;
    readonly resources: Required<Pick<ResourceSource<MspdiRecord>, 'calendar' | 'capacity'>>;
}

export interface MspdiEdits {
    readonly tasks?: readonly MspdiTask[];
    readonly resources?: readonly MspdiRecord[];
    readonly statusDate?: Minute | null;
    readonly calendars?: ReadonlyMap<string, CalendarSpec>;
}

export interface MspdiEffort {
    readonly work: WorkDuration<MspdiTask>;
    readonly fixed: (task: MspdiTask) => FixedValue | undefined;
}

export interface MspdiElement {
    readonly name: string;
    readonly text?: string;
    readonly children?: readonly MspdiElement[];
    readonly raw?: MspdiRaw;
}

export declare class MspdiError extends Error {
    readonly name = "MspdiError";
    readonly code: MspdiErrorCode;
    constructor(code: MspdiErrorCode, message: string);
}

export type MspdiErrorCode = 'not-mspdi' | 'bad-uid' | 'duplicate-uid';

export interface MspdiField<V> {
    read(task: MspdiTask): V | undefined;
    write(task: MspdiTask, value: V): MspdiTask;
}

export interface MspdiFields {
    readonly start: TimeField<MspdiTask>;
    readonly end: TimeField<MspdiTask>;
    readonly duration: WorkDuration<MspdiTask>;
    readonly durationUnit: 'durationUnit';
    readonly kind: MspdiField<TaskKind>;
    readonly parent: 'parent';
    readonly constraint: MspdiField<Constraint>;
    readonly calendar: MspdiField<string>;
    readonly predecessors: 'predecessors';
    readonly assignments: AssignmentField<MspdiTask>;
    readonly segments: SegmentField<MspdiTask>;
    readonly name: MspdiField<string>;
    readonly progress: MspdiField<number>;
    readonly manual: (task: MspdiTask) => boolean;
    readonly active: (task: MspdiTask) => boolean;
    readonly baselines: MspdiField<readonly MspdiBaseline[]>;
}

export interface MspdiFile {
    readonly project: MspdiElement;
    readonly tasks: readonly MspdiTask[];
    readonly resources: readonly MspdiRecord[];
    readonly calendars: readonly MspdiRecord[];
    readonly trailing: string;
}

export interface MspdiRaw {
    readonly before: string;
    readonly open: string;
    readonly inner?: string;
    readonly close: string;
    readonly after?: string;
}

export interface MspdiRecord extends MspdiElement {
    readonly id: string;
    readonly children: readonly MspdiElement[];
}

export interface MspdiTask extends MspdiRecord {
    readonly parent?: string;
    readonly predecessors: readonly Predecessor[];
    readonly assignments: readonly MspdiRecord[];
    readonly durationUnit?: TaskDurationUnit;
}

export type MspdiTaskFields<R> = TaskFieldMap<R> & {
    readonly name?: keyof R | {
        read(task: R): string | undefined;
    };
    readonly progress?: keyof R | {
        read(task: R): number | undefined;
    };
    readonly baselineStart?: DateField<R> | TimeField<R>;
    readonly baselineEnd?: DateField<R> | TimeField<R>;
    readonly baselines?: keyof R | {
        read(task: R): readonly SavedPlan[] | undefined;
    } | ((task: R, zone: string) => readonly SavedPlan[] | undefined);
};

export interface MspdiTaskOptions<R, U = unknown> {
    id(task: R): Predecessor['source'];
    readonly zone?: string;
    readonly calendar?: WorkCalendar;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
    readonly inheritCalendar?: boolean;
    readonly resources?: ResourceSource<U> & {
        name?(resource: U): string;
    };
    readonly baselines?: readonly {
        readonly key?: Predecessor['source'];
    }[];
    readonly dates?: 'manual' | 'scheduled';
}

export declare class XerError extends Error {
    readonly name = "XerError";
    readonly code: XerErrorCode;
    readonly line: number;
    constructor(code: XerErrorCode, line: number, message: string);
}

export type XerErrorCode = 'not-xer' | 'bad-encoding' | 'bad-line';

export interface XerFile {
    readonly version: string;
    readonly encoding?: string;
    readonly projects: readonly XerProject[];
    readonly unread: readonly XerUnread[];
    readonly problems: readonly XerProblem[];
}

export interface XerOptions {
    readonly encoding?: string;
}

export interface XerProblem {
    readonly line: number;
    readonly message: string;
}

export interface XerProject {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly baselineOf?: string;
    readonly file: MspdiFile;
}

export interface XerUnread {
    readonly table: string;
    readonly rows: number;
    readonly fields?: readonly string[];
}

export declare function mspdiCalendars(file: MspdiFile): MspdiCalendars;

export declare function mspdiFields(file: MspdiFile, options: {
    zone?: string;
    actuals: true;
    effort: true;
}): MspdiFields & MspdiActuals & MspdiEffort;
export declare function mspdiFields(file: MspdiFile, options: {
    zone?: string;
    actuals?: false;
    effort: true;
}): MspdiFields & MspdiEffort;
export declare function mspdiFields(file: MspdiFile, options: {
    zone?: string;
    actuals: true;
    effort?: false;
}): MspdiFields & MspdiActuals;
export declare function mspdiFields(file: MspdiFile, options?: {
    zone?: string;
    actuals?: false;
    effort?: false;
}): MspdiFields;

export declare function mspdiStatusDate(file: MspdiFile): Minute | undefined;

export declare function mspdiTasks<R, U = unknown>(tasks: Iterable<R>, fields: MspdiTaskFields<NoInfer<R>>, options: MspdiTaskOptions<NoInfer<R>, U>): MspdiFile;

export declare const mspdiText: (element: MspdiElement, name: string) => string | undefined;

export declare function newMspdiTask(file: MspdiFile, tasks: readonly MspdiRecord[], options?: {
    name?: string;
}): MspdiTask;

export declare function readMspdi(input: string | Uint8Array): MspdiFile;

export declare function readXer(input: string | Uint8Array, options?: XerOptions): XerFile;

export declare function setMspdiCapacity(r: MspdiRecord, capacity: Capacity): MspdiRecord;

export declare function writeMspdi(file: MspdiFile, edits?: MspdiEdits): string;
```
