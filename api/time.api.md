# @flowact/time API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { type WallTime } from '@flowact/recurrence';

export declare class AmbiguousTimeError extends RangeError {
    readonly zone: string;
    constructor(zone: string);
}

export type DateFields = Omit<Intl.DateTimeFormatOptions, 'timeZone' | 'calendar' | 'hourCycle' | 'hour12'>;

export interface DateTextOptions {
    readonly locale?: string;
    readonly hourCycle?: 'h11' | 'h12' | 'h23' | 'h24';
    readonly calendarSystem?: string;
    readonly timeZone?: string;
}

export interface DurationField<R> {
    readonly basis: 'work' | 'elapsed';
    read(record: R): number | null | undefined;
    write(record: R, minutes: number | null): R;
}

export interface DurationFormat<Raw> {
    parse(raw: Raw): number | null | undefined;
    format(minutes: number, prev: Raw | undefined): Raw;
}

export interface KeyFieldOptions {
    readonly zone?: Path;
}

export interface TimeField<R> {
    readonly dateOnly?: boolean;
    read(record: R, zone: string): TimeValue | null | undefined;
    write(record: R, value: TimeValue | null, zone: string): R;
    zone?(record: R): string | undefined;
    floating?(record: R): boolean;
}

export interface TimeFormat<Raw> {
    readonly dateOnly?: boolean;
    readonly recordZone?: true;
    readonly floating?: true;
    parse(raw: Raw, zone: string, recordZone?: string): TimeValue | null | undefined;
    format(value: TimeValue, zone: string, prev: Raw | undefined, recordZone?: string): Raw;
}

export interface TimeValue {
    readonly wall: WallTime;
    readonly dateOnly: boolean;
}

export declare function dateText(options: DateTextOptions, fields: DateFields): Intl.DateTimeFormat;

export declare const epochMs: TimeFormat<string | number>;

export declare function instantIn(wall: WallTime, zone: string, before: Instant | undefined): Instant;

export declare function isFloating<R>(field: TimeField<R>, record: R): boolean;

export declare const isoDate: TimeFormat<string>;

export declare const isoDateTime: TimeFormat<string>;

export declare const isoLocalDateTime: TimeFormat<string>;

export declare function keyDuration<R>(path: Path, format: DurationFormat<any>, basis: 'work' | 'elapsed'): DurationField<R>;

export declare function keyField<R>(path: Path, format: TimeFormat<any>, options?: KeyFieldOptions): TimeField<R>;

export declare const milliseconds: DurationFormat<string | number>;

export declare const minutes: TimeFormat<number>;

export declare const readBound: (v: TimeValue, end: boolean) => WallTime;

export declare const seconds: DurationFormat<string | number>;

export declare const toDateOnly: (v: TimeValue) => TimeValue;

export declare function workUnits(o: {
    readonly hoursPerDay: number;
    readonly daysPerWeek: number;
}): DurationFormat<string>;

export declare function writeBound(now: TimeValue | undefined, t: number, end: boolean, fieldDateOnly?: boolean): TimeValue | undefined;

export declare function zoneName(name: string): string | undefined;

export declare function zonesDiffer(a: string, b: string): boolean;
```
