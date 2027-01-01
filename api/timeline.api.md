# @flowact/timeline API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { type LinkType } from '@flowact/scheduling';

export interface Bar<T, Id> {
    readonly id: Id;
    readonly item: T;
    readonly row: number;
    readonly x: number;
    readonly width: number;
    readonly y: number;
    readonly height: number;
}

export type BarSide = 'start' | 'end';

export type Direction = 'ltr' | 'rtl';

export type DragChange<Id> = {
    readonly kind: 'item';
    readonly mode: ItemDragMode;
    readonly id: Id;
    readonly start: Minute;
    readonly end: Minute;
    readonly row: number;
} | {
    readonly kind: 'link';
    readonly source: Id;
    readonly target: Id;
    readonly type: LinkType;
};

export interface DragConfig {
    readonly scale: TimeScale;
    readonly snap?: UnitStep;
    readonly calendar?: WorkCalendar;
    readonly threshold?: number;
}

export type DragEvent<Id> = {
    readonly type: 'down';
    readonly x: number;
    readonly y: number;
    readonly grab: Grab<Id>;
} | {
    readonly type: 'grab';
    readonly grab: ItemGrab<Id>;
} | {
    readonly type: 'move';
    readonly x: number;
    readonly y: number;
    readonly row?: number;
    readonly over?: LinkHandle<Id> | null;
} | {
    readonly type: 'up';
    readonly x: number;
    readonly y: number;
    readonly row?: number;
    readonly over?: LinkHandle<Id> | null;
} | {
    readonly type: 'key';
    readonly key: DragKey;
} | {
    readonly type: 'cancel';
};

export type DragKey = 'Escape' | 'Enter' | 'ArrowLeft' | 'ArrowRight';

export type DragState<Id> = {
    readonly kind: 'idle';
} | {
    readonly kind: 'pending';
    readonly grab: Grab<Id>;
    readonly x: number;
    readonly y: number;
} | {
    readonly kind: 'dragging';
    readonly grab: Grab<Id>;
    readonly x: number;
    readonly preview: ItemPreview | LinkPreview<Id>;
} | {
    readonly kind: 'cancelled';
    readonly grab: Grab<Id>;
} | {
    readonly kind: 'committed';
    readonly grab: Grab<Id>;
    readonly change: DragChange<Id>;
};

export type Grab<Id> = {
    readonly mode: ItemDragMode;
    readonly id: Id;
    readonly start: Minute;
    readonly end: Minute;
    readonly row: number;
} | {
    readonly mode: 'link';
    readonly id: Id;
    readonly side: BarSide;
};

export interface HiddenSpan extends TimeSpan {
    readonly shift: number;
}

export declare const IDLE: DragState<never>;

export interface ItemAccess<T, Id> {
    id(item: T): Id;
    start(item: T): Minute;
    end(item: T): Minute;
    row(item: T): number;
}

export type ItemDragMode = 'move' | 'resize-start' | 'resize-end';

export type ItemGrab<Id> = Extract<Grab<Id>, {
    mode: ItemDragMode;
}>;

export interface ItemIndex<T, Id> {
    readonly access: ItemAccess<T, Id>;
    readonly rows: ReadonlyMap<number, IntervalIndex<T>>;
}

export interface ItemPreview {
    readonly kind: 'item';
    readonly start: Minute;
    readonly end: Minute;
    readonly row: number;
}

export declare const LINK_SEP_PX = 8;

export declare const LINK_STUB_PX = 10;

export interface LaneField<R, K> {
    read(record: R): readonly K[];
    move?(record: R, from: K | null, to: K | null): R | undefined;
}

export interface Lanes {
    readonly lane: readonly number[];
    readonly count: number;
}

export interface Link<Id, ItemId> {
    readonly id: Id;
    readonly source: ItemId;
    readonly target: ItemId;
    readonly type: LinkType;
}

export interface LinkEnd {
    readonly x: number;
    readonly width: number;
    readonly rowTop: number;
    readonly rowHeight: number;
    readonly y?: number;
}

export interface LinkHandle<Id> {
    readonly id: Id;
    readonly side: BarSide;
}

export interface LinkIndex<L> {
    readonly size: number;
    query(rows: IndexRange): readonly L[];
}

export interface LinkItem {
    readonly start: Minute;
    readonly end: Minute;
    readonly row: number;
    readonly reach?: number;
}

export interface LinkPreview<Id> {
    readonly kind: 'link';
    readonly x: number;
    readonly y: number;
    readonly over: LinkHandle<Id> | null;
}

export interface RoutedLink<L> {
    readonly link: L;
    readonly points: readonly number[];
}

export interface ScaleOptions {
    readonly start: Minute;
    readonly end: Minute;
    readonly zoom: ZoomLevel;
    readonly weekStart?: number;
    readonly calendarSystem?: string;
    readonly hideNonWorking?: WorkCalendar;
    readonly direction?: Direction;
}

export interface ScaleTextCell extends UnitStep, TimeSpan {
    readonly text: string;
}

export interface TickCell extends TimeSpan {
    readonly x: number;
    readonly width: number;
}

export interface TickRow extends UnitStep {
    readonly cells: readonly TickCell[];
}

export interface TimeScale {
    readonly origin: Minute;
    readonly end: Minute;
    readonly pxPerMinute: number;
    readonly rows: readonly UnitStep[];
    readonly weekStart: number;
    readonly calendarSystem?: string;
    readonly hidden?: readonly HiddenSpan[];
    readonly direction?: Direction;
}

export interface TimeSpan {
    readonly start: Minute;
    readonly end: Minute;
}

export type TimeUnit = 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface UnitStep {
    readonly unit: TimeUnit;
    readonly step?: number;
    readonly fiscalYearStart?: number;
}

export interface Viewport {
    readonly rows: IndexRange;
    readonly left: number;
    readonly right: number;
}

export declare const ZOOM_LEVELS: readonly ZoomLevel[];

export interface ZoomLevel {
    readonly name: string;
    readonly rows: readonly UnitStep[];
    readonly pxPerDay: number;
}

export declare function addUnits(u: UnitStep, t: Minute, n: number, calendarSystem?: string): Minute;

export declare function assignmentLanes<R>(field: AssignmentField<R>): LaneField<R, Assignment['resource']>;

export declare function barVisible(x: number, width: number, left: number, right: number): boolean;

export declare function barsInView<T, Id>(index: ItemIndex<T, Id>, scale: TimeScale, rowAxis: Axis, viewport: Viewport): Bar<T, Id>[];

export declare function cellsIn(scale: TimeScale, u: UnitStep, left: number, right: number): readonly TickCell[];

export declare function dragStep<Id>(state: DragState<Id>, event: DragEvent<Id>, config: DragConfig): DragState<Id>;

export declare function fitZoom(name: string, rows: readonly UnitStep[], minCellPx: number, days: number, paneWidth: number, hidden?: number): ZoomLevel;

export declare function indexItems<T, Id>(items: Iterable<T>, access: ItemAccess<T, Id>): ItemIndex<T, Id>;

export declare function indexLinks<L extends Link<unknown, unknown>>(links: Iterable<L>, rowOf: (item: L['source']) => number): LinkIndex<L>;

export declare function linksInView<L extends Link<unknown, unknown>>(index: LinkIndex<L>, rows: IndexRange, itemOf: (id: L['source']) => LinkItem | undefined, scale: TimeScale, rowAxis: Axis, stub?: number): RoutedLink<L>[];

export declare function minuteAt(scale: TimeScale, x: number): number;

export declare function nonWorkingRuns(scale: TimeScale, calendar: WorkCalendar, left: number, right: number, cell?: UnitStep): readonly TickCell[];

export declare function packLanes<T>(items: readonly T[], start: (item: T) => number, end: (item: T) => number): Lanes;

export declare function parentLanes<R, K>(field: FieldOf<R, K | undefined> | RecordField<R, K | undefined>, records: {
    get(key: K): R | undefined;
}, id: (record: R) => K): LaneField<R, K>;

export declare function roundTo(u: UnitStep, t: Minute, weekStart?: number, calendarSystem?: string): Minute;

export declare function routeLink(type: LinkType, from: LinkEnd, to: LinkEnd, stub?: number, gaps?: boolean): number[];

export declare function routeLinks<L extends Link<unknown, unknown>>(links: Iterable<L>, itemOf: (id: L['source']) => LinkItem | undefined, scale: TimeScale, rowAxis: Axis, stub?: number): Map<L, number[]>;

export declare function scaleWidth(scale: TimeScale): number;

export declare function spanX(scale: TimeScale, start: number, end: number): {
    readonly x: number;
    readonly width: number;
};

export declare function spreadRuns(routes: readonly number[][], sep?: number, stub?: number): void;

export declare function ticks(scale: TimeScale, left: number, right: number): readonly TickRow[];

export declare function timeAt(scale: TimeScale, x: number): Minute;

export declare function timeScale({ start, end, zoom, weekStart, calendarSystem, hideNonWorking, direction }: ScaleOptions): TimeScale;

export declare function unitStart(u: UnitStep, t: Minute, weekStart?: number, calendarSystem?: string): Minute;

export declare function valueLanes<R, K>(field: FieldOf<R, K | undefined> | RecordField<R, K | undefined>): LaneField<R, K>;

export declare function xOf(scale: TimeScale, t: number): number;
```
