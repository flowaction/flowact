# @flowact/recurrence API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export interface DailyRule extends RuleBase {
    readonly freq: 'DAILY';
    readonly byMonthDay?: readonly number[];
    readonly byDay?: readonly Weekday[];
}

export type End = {
    readonly count: number;
} | {
    readonly until: Until;
};

export type Frequency = Rule['freq'];

export type Instant = number & {
    readonly __brand: 'Instant';
};

export interface MonthlyRule extends RuleBase {
    readonly freq: 'MONTHLY';
    readonly byMonthDay?: readonly number[];
    readonly byDay?: readonly NthWeekday[];
}

export interface NthWeekday {
    readonly day: Weekday;
    readonly nth?: number;
}

export declare class RRuleError extends Error {
    name: string;
}

export interface Recurrence {
    readonly start: WallTime;
    readonly rule?: Rule;
    readonly rdate?: readonly WallTime[];
    readonly exdate?: readonly WallTime[];
}

export type Rule = YearlyRule | MonthlyRule | WeeklyRule | DailyRule | SubDailyRule;

export interface SubDailyRule extends RuleBase {
    readonly freq: 'HOURLY' | 'MINUTELY';
    readonly byYearDay?: readonly number[];
    readonly byMonthDay?: readonly number[];
    readonly byDay?: readonly Weekday[];
}

export type Until = {
    readonly kind: 'date';
    readonly at: WallTime;
} | {
    readonly kind: 'local';
    readonly at: WallTime;
} | {
    readonly kind: 'utc';
    readonly at: Instant;
};

export interface WallFields {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
}

export interface WallRange {
    readonly from: WallTime;
    readonly to: WallTime;
}

export type WallTime = number & {
    readonly __brand: 'WallTime';
};

export type Weekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU';

export interface WeeklyRule extends RuleBase {
    readonly freq: 'WEEKLY';
    readonly byDay?: readonly Weekday[];
}

export interface YearlyRule extends RuleBase {
    readonly freq: 'YEARLY';
    readonly byWeekNo?: readonly number[];
    readonly byYearDay?: readonly number[];
    readonly byMonthDay?: readonly number[];
    readonly byDay?: readonly NthWeekday[];
}

export declare function occurrences(recurrence: Recurrence, range: WallRange, zone?: string): Generator<WallTime>;

export declare function parseRule(text: string): Rule;

export declare function serializeRule(rule: Rule): string;

export declare function toInstant(wall: WallTime, zone: string): Instant;

export declare function toWall(instant: Instant, zone: string): WallTime;

export declare function wallFields(t: WallTime): WallFields;

export declare function wallTime(year: number, month: number, day: number, hour?: number, minute?: number, second?: number): WallTime;
```
