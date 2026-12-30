# @flowact/icalendar API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export interface IcsComponent {
    readonly name: string;
    readonly properties: readonly string[];
    readonly components: readonly IcsComponent[];
}

export interface IcsEventWrite {
    readonly id?: string | number;
    readonly rrule?: string | null;
    readonly exdate?: readonly WallTime[] | null;
    readonly rdate?: readonly WallTime[];
    readonly recurrenceId?: {
        readonly series: string | number;
        readonly start: WallTime;
    } | null;
    readonly title?: string;
}

export interface IcsFile {
    readonly calendars: readonly IcsComponent[];
    readonly records: readonly IcsRecord[];
    readonly unreadable: readonly IcsUnreadable[];
}

export interface IcsRecord extends IcsComponent {
    readonly id: string;
    readonly timezones?: readonly IcsComponent[];
}

export interface IcsRelation {
    readonly source: string | number;
    readonly kind?: string;
}

export interface IcsTaskFields<R> {
    readonly start: keyof R | TimeField<R>;
    readonly end?: keyof R | TimeField<R>;
    readonly duration?: keyof R | {
        read(record: R): number | null | undefined;
    };
    readonly name?: keyof R | {
        read(record: R): string | undefined;
    };
}

export interface IcsTaskOptions<R> {
    uid(task: R): string;
    readonly zone?: string;
    readonly stamp?: number;
    readonly calendar?: IcsWorkCalendar | ((task: R) => IcsWorkCalendar);
}

export interface IcsTimeField extends TimeField<IcsRecord> {
    zone(record: IcsRecord): string | undefined;
}

export interface IcsUnreadable {
    readonly line: number;
    readonly text: string;
    readonly name: string | undefined;
    readonly component: IcsComponent;
}

export interface IcsWorkCalendar {
    add(start: number, work: number): number;
}

export declare const icsFields: {
    start: IcsTimeField;
    end: IcsTimeField;
    rrule: (c: IcsRecord) => string | undefined;
    exdate(c: IcsRecord, zone: string): readonly WallTime[] | undefined;
    rdate(c: IcsRecord, zone: string): readonly WallTime[] | undefined;
    recurrenceId(c: IcsRecord, zone: string): {
        readonly series: string;
        readonly start: WallTime;
    } | undefined;
    instanceRemoved: (c: IcsRecord) => boolean;
    instanceEnd(c: IcsRecord, start: WallTime, zone: string): WallTime | undefined;
};

export declare const icsRelations: {
    read(c: IcsRecord): IcsRelation[];
    write(c: IcsRecord, relations: readonly IcsRelation[]): IcsRecord;
};

export declare function icsTasks<R>(tasks: Iterable<R>, fields: IcsTaskFields<R>, options: IcsTaskOptions<R>): IcsRecord[];

export declare function icsText(component: IcsComponent, name: string): string | undefined;

export declare const icsWriter: {
    write(record: IcsRecord, w: IcsEventWrite, zone?: string): IcsRecord;
    newId: () => string;
};

export declare function readIcs(input: string | Uint8Array): IcsFile;

export declare function writeIcs(file: Pick<IcsFile, 'calendars'>, records: Iterable<IcsRecord>): string;
```
