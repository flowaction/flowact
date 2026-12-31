# @flowact/timeline-view API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { type FirstViewOptions } from '@flowact/dom';

export declare const DEFAULT_MESSAGES: Required<TimelineViewMessages>;

export type IconMap = Partial<Record<IconName, string>>;

export type IconName = 'chevron-down' | 'chevron-up' | 'chevron-left' | 'chevron-right' | 'more-vertical' | 'more-horizontal' | 'x' | 'plus' | 'minus' | 'check' | 'calendar' | 'clock' | 'search' | 'filter' | 'sort-asc' | 'sort-desc' | 'arrow-up' | 'arrow-down' | 'zoom-in' | 'zoom-out' | 'reset' | 'today' | 'repeat' | 'settings' | 'grip-vertical' | 'trash' | 'pencil' | 'link' | 'alert' | 'info' | 'maximize' | 'download';

export interface Item<R> {
    readonly id: Id;
    readonly record: R;
    readonly lane: number;
    readonly times: ItemTimes;
}

export interface ItemContent<R> {
    update(ctx: ItemContentContext<R>): void;
    destroy(): void;
}

export interface ItemContentContext<R> {
    readonly record: R;
    readonly item: Item<R>;
}

export type ItemContentFactory<R> = (el: HTMLElement, ctx: ItemContentContext<R>) => ItemContent<R>;

export interface TimelineCalendars {
    readonly calendar?: WorkCalendar;
}

export interface TimelineFields<R> {
    readonly start: TimeField<R>;
    readonly end?: TimeField<R>;
    readonly endInclusive?: boolean;
    readonly predecessors?: FieldOf<R, readonly Predecessor[] | undefined> | RecordField<R, readonly Predecessor[]> | ((r: R) => readonly Predecessor[] | undefined);
}

export interface TimelineLaneColumn<L> {
    readonly header: string;
    readonly width?: number;
    text(lane: L): string;
}

export interface TimelineLanes<R, L> {
    readonly records: RowSource<L> | Store<L>;
    name(lane: L): string;
    readonly field: LaneField<R, Id>;
    readonly columns?: readonly TimelineLaneColumn<L>[];
    calendar?(lane: L): WorkCalendar | undefined;
    capacity?(lane: L): number | undefined;
}

export interface TimelineLoad<R> {
    readonly assignments: AssignmentField<R>;
    calendar?(record: R): WorkCalendar | undefined;
    readonly slots?: boolean;
    readonly refuseOverlap?: boolean;
    readonly need?: number;
    readonly sum?: (record: R) => number | null;
}

export interface TimelinePeriods<P, R = unknown> {
    readonly records: RowSource<P> | Store<P>;
    name(period: P): string;
    readonly start: TimeField<P>;
    readonly end: TimeField<P>;
    readonly member?: LaneField<R, Id>;
}

export type TimelinePreset = 'day' | 'week' | 'month' | 'quarter';

export interface TimelineView {
    readonly preset: TimelinePreset;
    readonly date: WallTime;
    readonly range: WallRange;
    readonly rangeTitle: string;
    update(next?: TimelineViewUpdate): void;
    setPreset(preset: TimelinePreset): void;
    setDate(date: WallTime): void;
    setCalendars(next: TimelineCalendars): void;
    setFilter<T>(filter: ((record: T) => boolean) | undefined): void;
    getSelection(): readonly Id[];
    setSelection(ids: readonly Id[]): void;
    dropIn(item: DragItem): boolean;
    today(): void;
    next(): void;
    previous(): void;
    destroy(): void;
}

export interface TimelineViewMessages {
    readonly timeline: string;
    readonly lane: string;
    readonly none: string;
    readonly today: string;
    previous(preset: TimelinePreset): string;
    next(preset: TimelinePreset): string;
    preset(preset: TimelinePreset): string;
    readonly presets: string;
    item(title: string, when: string, lane: string): string;
    readonly selected: string;
    predecessors(titles: readonly string[]): string;
    readonly untitled: string;
    more(count: number, lane: string, when: string): string;
    readonly periods: string;
    period(name: string, when: string): string;
    readonly keys: string;
    moving(title: string, periods: boolean): string;
    edge(side: 'start' | 'end', preset: TimelinePreset, title: string, when: string): string;
    endUnchanged(title: string, when: string): string;
    startUnchanged(title: string, when: string): string;
    readonly undated: string;
    readonly moveCancelled: string;
    moved(title: string, when: string, to: string): string;
    notMoved(title: string, to: string): string;
    readOnly(title: string): string;
    cannotDrop(title: string): string;
    readonly unschedule: string;
    unscheduled(title: string): string;
    cannotClear(title: string): string;
    refused(title: string, to: string): string;
    ambiguousTime(zone: string): string;
    overlap(title: string, lane: string, when: string): string;
    load(lane: string, when: string, load: number, available: number, over: boolean): string;
    sum(lane: string, when: string, sum: string): string;
    overCount(lane: string, count: number): string;
    assigned(when: string): string;
    editItem(title: string): string;
    readonly dateField: string;
    readonly timeField: string;
    readonly save: string;
    readonly cancel: string;
    readonly loading: string;
    loadError(message: string): string;
    readonly retry: string;
}

export interface TimelineViewOptions<R, L = unknown, P = unknown> {
    readonly store: Store<R>;
    readonly fields: TimelineFields<R>;
    readonly title: (record: R) => string;
    readonly itemContent?: ItemContentFactory<R>;
    readonly tooltip?: TooltipFactory<TimelineViewTooltipContext<R>>;
    readonly lanes: TimelineLanes<R, L>;
    readonly periods?: TimelinePeriods<P, R>;
    readonly preset?: TimelinePreset;
    readonly date?: WallTime;
    readonly weekStart?: number;
    readonly zone?: string;
    readonly now?: () => WallTime;
    readonly calendar?: WorkCalendar;
    readonly hideNonWorking?: boolean;
    readonly load?: TimelineLoad<R>;
    readonly maxStack?: number;
    readonly defaultDuration?: number | ((record: R) => number);
    readonly itemColor?: (record: R) => string | undefined;
    readonly undated?: boolean;
    readonly filter?: (record: R) => boolean;
    readonly connection?: Connection<R>;
    readonly locale?: string;
    readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
    readonly calendarSystem?: string;
    readonly toolbar?: boolean;
    readonly label?: string;
    readonly messages?: Partial<TimelineViewMessages>;
    readonly timeMessages?: Partial<TimeEditorMessages>;
    readonly dateGrid?: TimeEditorOptions['dateGrid'];
    readonly segmentedInput?: TimeEditorOptions['segmentedInput'];
    readonly icons?: IconMap;
    readonly selection?: readonly Id[];
    readonly onSelectionChange?: (change: SelectionChange) => void;
    readonly onOpen?: (open: OpenInfo<R>) => void;
    readonly onMenu?: (menu: MenuInfo<R>) => void;
    readonly readOnly?: ReadOnly<R>;
    readonly canDrop?: (drop: DropQuery<R>) => boolean;
    readonly dropIn?: (drop: DropIn) => R | null;
    readonly onPresetChange?: (preset: TimelinePreset) => void;
    readonly onDateChange?: (date: WallTime) => void;
}

export interface TimelineViewSceneBox {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export interface TimelineViewSceneItemContext<R = unknown> extends ItemContentContext<R> {
    readonly box: TimelineViewSceneBox;
}

export interface TimelineViewSceneOptions<R = unknown> extends SceneOptions {
    readonly item?: (ctx: TimelineViewSceneItemContext<R>) => readonly SceneItem[];
}

export interface TimelineViewTooltipContext<R> extends ItemContentContext<R> {
    readonly anchor: HTMLElement;
}

export type TimelineViewUpdate = {
    readonly [K in 'hideNonWorking']?: TimelineViewOptions<unknown>[K] | undefined;
};

export declare function createTimelineView<R, L = unknown, P = unknown>(container: HTMLElement, options: TimelineViewOptions<R, L, P>): TimelineView;

export declare function timelineViewFirstView<R, L = unknown, P = unknown>(options: TimelineViewOptions<R, L, P>, first?: boolean | FirstViewOptions): string;

export declare function timelineViewScene<R = unknown>(view: TimelineView, options: TimelineViewSceneOptions<R>): Scene;
```
