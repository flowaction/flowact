# @flowact/virtual API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export type Axis = {
    readonly kind: 'fixed';
    readonly count: number;
    readonly size: number;
} | {
    readonly kind: 'measured';
    readonly count: number;
    readonly offsets: Float64Array;
};

export declare const COLUMN_OVERSCAN_PX = 150;

export interface CellFocus {
    readonly row: number;
    readonly col: number;
}

export interface IndexRange {
    readonly start: number;
    readonly end: number;
}

export interface Interval<Id> {
    readonly id: Id;
    readonly lo: number;
    readonly hi: number;
}

export interface IntervalIndex<Id> {
    readonly size: number;
    query(window: IndexRange): readonly Id[];
}

export declare const MAX_EXTENT_PX = 16777216;

export type NavKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End' | 'PageUp' | 'PageDown' | 'CtrlHome' | 'CtrlEnd';

export declare const ROW_OVERSCAN_PX = 400;

export interface ScrollAxis {
    readonly axis: Axis;
    readonly scroll: number;
    readonly viewport: number;
    range(): IndexRange;
    setAxis(axis: Axis): void;
    setScroll(px: number): void;
    setViewport(px: number): void;
    subscribe(listener: () => void): () => void;
}

export interface ScrollCap {
    readonly extent: number;
    readonly offset: number;
    readonly position: number;
    readonly element: number;
    resize(extent: number, viewport: number): void;
    read(scrollTop: number): void;
    go(y: number): void;
}

export declare function axisExtent(axis: Axis): number;

export declare function createScrollAxis(axis: Axis, overscanPx: number): ScrollAxis;

export declare function createScrollCap(maxExtent?: number): ScrollCap;

export declare function fixedAxis(count: number, size: number): Axis;

export declare function indexIntervals<Id>(spans: readonly Interval<Id>[]): IntervalIndex<Id>;

export declare function itemAt(axis: Axis, px: number): number;

export declare function itemStart(axis: Axis, index: number): number;

export declare function measuredAxis(sizes: ArrayLike<number>): Axis;

export declare function mountIndices(range: IndexRange, keep: readonly number[]): readonly number[];

export declare function moveFocus(focus: CellFocus, key: NavKey, dims: {
    readonly rows: number;
    readonly cols: number;
    readonly pageRows: number;
}): CellFocus;

export declare function resizeItem(axis: Axis, index: number, size: number): Axis;
```
