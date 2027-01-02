# @flowact/scheduler API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { type FirstViewOptions } from '@flowact/dom';

export { type IconMap, type IconName } from '@flowact/time-editor/icons';

export interface AgendaDay {
    readonly day: WallTime;
    readonly occurrences: readonly Occurrence[];
}

export interface CollapsedRows {
    readonly ids: readonly Id[];
}

export declare const DEFAULT_LINK_MESSAGES: SchedulerLinkMessages;

export declare const DEFAULT_MESSAGES: Required<SchedulerMessages>;

export interface DaySegment {
    readonly occurrence: Occurrence;
    readonly day: number;
    readonly span: number;
    readonly lane: number;
    readonly continuesBefore: boolean;
    readonly continuesAfter: boolean;
}

export type EditScope = 'this' | 'following' | 'all';

export interface EventContent<R> {
    update(ctx: EventContentContext<R>): void;
    destroy(): void;
}

export interface EventContentContext<R> {
    readonly record: R;
    readonly occurrence: Occurrence;
    readonly surface: EventSurface;
}

export type EventContentFactory<R> = (el: HTMLElement, ctx: EventContentContext<R>) => EventContent<R>;

export interface EventEditor<R> {
    read(): Partial<R>;
    destroy?(): void;
}

export interface EventEditorContext<R> {
    readonly record: R;
    readonly occurrence: Occurrence;
}

export type EventEditorFactory<R> = (el: HTMLElement, ctx: EventEditorContext<R>) => EventEditor<R>;

export interface EventFields<R> {
    readonly start: EventTime<R>;
    readonly end: EventTime<R>;
    readonly endInclusive?: boolean;
    allDay?(record: R): boolean;
    rrule?(record: R): string | undefined;
    exdate?(record: R, zone: string): readonly WallTime[] | undefined;
    rdate?(record: R, zone: string): readonly WallTime[] | undefined;
    instanceEnd?(record: R, start: WallTime, zone: string): WallTime | undefined;
    recurrenceId?(record: R, zone: string): RecurrenceId | undefined;
    instanceRemoved?(record: R): boolean;
    bufferBefore?(record: R): number | undefined;
    bufferAfter?(record: R): number | undefined;
    readonly predecessors?: FieldOf<R, readonly Predecessor[] | undefined> | RecordField<R, readonly Predecessor[]> | ((record: R) => readonly Predecessor[] | undefined);
}

export interface EventRange {
    readonly start: WallTime;
    readonly end: WallTime;
    readonly allDay: boolean;
}

export interface EventSource<R> {
    readonly records: RowSource<R>;
    readonly fields: EventFields<R>;
    readonly zone?: string;
}

export type EventSurface = 'time' | 'days' | 'agenda' | 'timeline';

export type EventTime<R> = ((record: R) => WallTime) | TimeField<R>;

export interface EventWrite {
    readonly id?: Id;
    readonly start?: WallTime;
    readonly end?: WallTime;
    readonly rrule?: string | null;
    readonly exdate?: readonly WallTime[] | null;
    readonly rdate?: readonly WallTime[];
    readonly recurrenceId?: RecurrenceId | null;
    readonly title?: string;
    readonly allDay?: boolean;
    readonly bufferBefore?: number | null;
    readonly bufferAfter?: number | null;
}

export interface EventWriter<R> {
    write(record: R, fields: EventWrite, zone?: string): R;
    newId(): Id;
}

export interface LaneBuffer {
    readonly occurrence: Occurrence;
    readonly side: 'before' | 'after';
    readonly lane: number;
    readonly x: number;
    readonly width: number;
}

export interface LaneItem {
    readonly occurrence: Occurrence;
    readonly lane: number;
    readonly x: number;
    readonly width: number;
}

export interface LaneMore {
    readonly x: number;
    readonly width: number;
    readonly items: readonly Occurrence[];
}

export type MonthGridOptions = {
    readonly weekStart?: number;
    readonly maxLanes?: number;
    readonly hiddenWeekdays?: readonly number[];
} & ({
    readonly year: number;
    readonly month: number;
} | {
    readonly date: WallTime;
    readonly calendarSystem?: string;
    readonly weeks?: number;
});

export interface MonthWeek {
    readonly start: WallTime;
    readonly segments: readonly DaySegment[];
    readonly more: readonly number[];
}

export interface MoveKeys {
    readonly layout: 'time' | 'month' | 'days';
    readonly lane: boolean;
    readonly snap: number;
    readonly resize: boolean;
    readonly rows: boolean;
    readonly units: boolean;
    readonly columns?: boolean;
    readonly days: boolean;
}

export interface Occurrence {
    readonly id: Id;
    readonly start: WallTime;
    readonly end: WallTime;
    readonly allDay: boolean;
    readonly instance?: RecurrenceId;
    readonly single?: 'start' | 'end';
    readonly heldFrom?: WallTime;
    readonly heldTo?: WallTime;
}

export type PatchOp<R> = {
    readonly op: 'add';
    readonly record: R;
} | {
    readonly op: 'update';
    readonly id: Id;
    readonly record: R;
} | {
    readonly op: 'remove';
    readonly id: Id;
};

export interface RangeOptions {
    readonly weekStart?: number;
    readonly agendaDays?: number;
    readonly monthWeeks?: number;
    readonly period?: SchedulerPeriod;
    readonly resourcePeriod?: SchedulerResourcePeriod;
    readonly unitsPeriod?: SchedulerUnitsPeriod;
    readonly calendarSystem?: string;
}

export interface RecordGroup {
    readonly key: Id;
    readonly name: string;
    readonly color?: string;
    readonly readOnly?: boolean;
}

export interface RecurrenceId {
    readonly series: Id;
    readonly start: WallTime;
}

export interface RepeatInfo {
    readonly freq: Rule['freq'];
    readonly interval: number;
    readonly days: readonly {
        readonly name: string;
        readonly nth?: number;
    }[];
    readonly monthDays: readonly number[];
    readonly count?: number;
    readonly until?: string;
}

export interface ResourceRow {
    readonly items: readonly LaneItem[];
    readonly lanes: number;
    readonly more: readonly LaneMore[];
    readonly buffers?: readonly LaneBuffer[];
}

export interface ResourceRowsOptions {
    readonly rows: number;
    rowsOf(o: Occurrence): readonly number[];
    x(t: number): number;
    readonly width: number;
    readonly minWidth: number;
    readonly maxLanes: number;
    readonly fill?: number;
}

export interface Scheduler<R = unknown> {
    getView(): SchedulerView;
    getDate(): WallTime;
    getRange(): WallRange;
    getRangeTitle(): string;
    update(): void;
    setView(view: SchedulerView): void;
    setDate(date: WallTime): void;
    setCalendars(next: SchedulerCalendars): void;
    setFilter(filter: ((record: R) => boolean) | undefined): void;
    getSelection(): readonly Id[];
    setSelection(ids: readonly Id[]): void;
    getLinkSelection(): readonly string[];
    setLinkSelection(ids: readonly string[]): void;
    today(): void;
    next(): void;
    previous(): void;
    createEvent(range?: EventRange): boolean;
    setCollapsed(id: Id, collapsed: boolean): void;
    setCollapsed(rows: CollapsedRows): void;
    isCollapsed(id: Id): boolean;
    getCollapsed(): CollapsedRows;
    dropIn(item: DragItem): boolean;
    copyEvents(): number;
    pasteEvents(): number;
    destroy(): void;
}

export interface SchedulerCalendars {
    readonly calendar?: WorkCalendar;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
}

export type SchedulerGridView<R> = (context: SchedulerGridViewContext<R>) => Grid<R>;

export interface SchedulerGridViewContext<R> {
    readonly container: HTMLElement;
    readonly source: GridSource<R>;
    readonly fields: EventFields<R>;
    readonly title: (r: R) => string;
    readonly writer: EventWriter<R>;
    readonly messages: SchedulerMessages;
    readonly zone: string;
    readonly label: string;
    readonly columnState: ColumnState | undefined;
    readonly timeEditorMessages: Partial<TimeEditorMessages> | undefined;
    readonly dateGrid: TimeEditorOptions['dateGrid'];
    readonly segmentedInput: TimeEditorOptions['segmentedInput'];
    readonly locale: string | undefined;
    readonly hourCycle: TimeEditorOptions['hourCycle'];
    readonly calendarSystem: string | undefined;
    readonly weekStart: number;
}

export interface SchedulerGroups<R> {
    readonly field: LaneField<R, Id>;
    readonly list: readonly RecordGroup[];
    readonly hidden?: readonly Id[];
    readonly color?: (record: R) => string | undefined;
    readonly onHiddenChange?: (hidden: readonly Id[]) => void;
}

export interface SchedulerLinkMessages {
    links(before: readonly string[], after: readonly string[]): string;
    readonly linkKeys: string;
    linkMode(source: string): string;
    linkAt(source: string, target: string, type: LinkType): string;
    linkRefused(reason: SchedulerLinkRefusal, source: string, target: string, circle: readonly string[]): string;
    readonly linkCancelled: string;
    linked(source: string, target: string, type: LinkType): string;
    linkSelected(source: string, target: string, type: LinkType): string;
    unlinked(count: number, source: string, target: string, type: LinkType): string;
    readonly unlink: string;
}

export interface SchedulerLinkQuery<R> {
    readonly source: R;
    readonly target: R;
    readonly type: LinkType;
}

export type SchedulerLinkRefusal = 'self' | 'duplicate' | 'cycle' | 'app';

export type SchedulerLinks<R> = (context: SchedulerLinksContext<R>) => SchedulerLinkPart;

export interface SchedulerMember<R> {
    readonly field: LaneField<R, Id>;
    readonly key: Id;
}

export interface SchedulerMessages {
    readonly scheduler: string;
    readonly viewGroup: string;
    readonly groups: string;
    readonly readOnlyGroup: string;
    readOnly(title: string): string;
    cannotDrop(title: string): string;
    repeating(title: string): string;
    readonly today: string;
    view(view: SchedulerView): string;
    previous(view: SchedulerView, agendaDays: number): string;
    next(view: SchedulerView, agendaDays: number): string;
    weeks?(count: number, part: 'view' | 'previous' | 'next'): string;
    weeksEdge?(side: 'start' | 'end', count: number, title: string, when: string): string;
    viewShown(view: SchedulerView, title: string): string;
    help(layout: 'time' | 'month' | 'year' | 'timeline' | 'units' | 'units-period' | 'day-timeline' | 'agenda', snap: number, create: boolean): string;
    readonly time: string;
    readonly times: string;
    readonly allDay: string;
    period(from: string, to: string): string;
    allDayPeriod(days: string): string;
    readonly selected: string;
    slot(when: string, resource?: string): string;
    total(when: string, total: string): string;
    folded(resource: string, collapsed: boolean, count: number): string;
    readonly foldKeys: string;
    more(count: number): string;
    moreEvents(count: number, when: string): string;
    moreOnDay(count: number, day: string): string;
    yearDay(day: string, count: number): string;
    monthListKeys?: string;
    monthScrollKeys?: string;
    noEvents?: string;
    until(time: string): string;
    continues(day: string, before: boolean, after: boolean): string;
    ends(day: string): string;
    readonly unassigned: string;
    readonly resource: string;
    repeats(rule: RepeatInfo | null): string;
    readonly newEvent: string;
    keys(keys: MoveKeys): string;
    moving(title: string, keys: string): string;
    creating(when: string, keys: string, resource?: string): string;
    edge(side: 'start' | 'end', view: SchedulerView, title: string, when: string): string;
    readonly createCancelled: string;
    readonly moveCancelled: string;
    keepsResources(title: string): string;
    created(when: string, resource?: string, refused?: string): string;
    moved(title: string, when: string, resource?: string): string;
    copied(count: number): string;
    pasted(count: number): string;
    readonly pasteNothing: string;
    group(title: string, others: number): string;
    notMoved(title: string, resource: string): string;
    overlap(title: string, resource: string, when: string): string;
    blocked(when: string): string;
    refused(title: string): string;
    recurring(action: 'edit' | 'delete'): string;
    scopePrompt(action: 'edit' | 'delete', title: string): string;
    scope(scope: EditScope): string;
    scopeRefused(label: string): string;
    rdateRefused(label: string): string;
    exceptionsLost(label: string, count: number): string;
    editEvent(title: string): string;
    saved(title: string): string;
    deleted(title: string): string;
    readonly delete: string;
    readonly cancel: string;
    readonly save: string;
    readonly loading: string;
    loadError(message: string): string;
    readonly retry: string;
    readonly titleField: string;
    readonly startField: string;
    readonly endField: string;
    readonly dateField: string;
    readonly timeField: string;
    readonly allDayField: string;
    readonly resourceField: string;
    readonly memberField: string;
    readonly recurrenceField: string;
    buffers(before: number, after: number): string;
    readonly bufferBeforeField: string;
    readonly bufferAfterField: string;
    readonly zoneField: string;
}

export type SchedulerMonthList = (context: SchedulerMonthListContext) => HTMLElement;

export interface SchedulerMonthListContext {
    readonly root: HTMLElement;
    readonly rtl: boolean;
    readonly labelledBy: string;
    readonly help: string;
    readonly start: number;
    readonly weekdays: readonly {
        readonly text: string;
        readonly name: string;
        readonly hidden: boolean;
    }[];
    readonly days: readonly SchedulerMonthListDay[];
    readonly chosen: number;
    readonly today: number;
    month(day: number, dir: 1 | -1): number;
    choose(day: number): void;
    enter(): void;
}

export interface SchedulerMonthListDay {
    readonly day: number;
    readonly text: string;
    readonly name: string;
    readonly count: number;
    readonly colors: readonly (string | null)[];
}

export interface SchedulerMonthListOptions {
    readonly marks?: 'dots' | 'count' | 'shade';
    readonly steps?: readonly number[];
}

export type SchedulerMonthScroll = (context: SchedulerMonthScrollContext) => SchedulerMonthScroller;

export interface SchedulerMonthScrollContext {
    readonly root: HTMLElement;
    readonly options: RangeOptions;
    date(): number;
    shown(t: number): boolean;
    stepShown(t: number, dir: 1 | -1): number;
    readonly text: {
        dayNumber(day: number): string;
        dayInWeeks(day: number, first: number): string;
        title(view: 'month', month: WallRange): string;
    };
    events(range: WallRange): readonly Occurrence[];
    least(): number;
    moving(): void;
    follow(date: number): void;
    draw(): void;
    load(range: WallRange): void;
    busy(): boolean;
    rest(changed: boolean): void;
}

export interface SchedulerMonthScrollOptions {
    readonly weeks?: number;
}

export interface SchedulerMonthScrollWeek {
    readonly first: number;
    readonly el: HTMLElement;
    readonly contents: readonly {
        destroy(): void;
    }[];
}

export interface SchedulerMonthScroller {
    readonly element: HTMLElement;
    row(): number;
    top(): number;
    window(): WallRange;
    shown(): WallRange;
    ask(): WallRange;
    go(date: number): void;
    reveal(day: number): void;
    beyond(dir: number): boolean;
    restore(top: number): void;
    told(): boolean;
    measure(): boolean;
    weeks<W extends SchedulerMonthScrollWeek>(weeks: readonly MonthWeek[], lanes: number, draw: (week: MonthWeek, tag: number, label: (day: number, cell: HTMLElement) => string) => W): W[];
    clear(): void;
    destroy(): void;
}

export interface SchedulerOptions<R, U = unknown> {
    readonly store: Store<R>;
    readonly fields: EventFields<R>;
    readonly writer: EventWriter<R>;
    readonly title: (record: R) => string;
    readonly editor?: EventEditorFactory<R>;
    readonly timeEditorMessages?: Partial<TimeEditorMessages>;
    readonly eventContent?: EventContentFactory<R>;
    readonly resourceContent?: SchedulerResourceContentFactory<U>;
    readonly tooltip?: TooltipFactory<SchedulerTooltipContext<R>>;
    readonly create?: (range: EventRange, copied?: R) => R | null;
    readonly dropIn?: (drop: DropIn) => R | null;
    readonly view?: SchedulerView;
    readonly narrow?: {
        readonly width: number;
        readonly view: SchedulerView;
    };
    readonly views?: readonly SchedulerView[];
    readonly date?: WallTime;
    readonly weekStart?: number;
    readonly hiddenWeekdays?: readonly number[];
    readonly period?: SchedulerPeriod;
    readonly resourcePeriod?: SchedulerResourcePeriod;
    readonly unitsPeriod?: SchedulerUnitsPeriod;
    readonly zone?: string;
    readonly now?: () => WallTime;
    readonly snapMinutes?: number;
    readonly hourHeight?: number;
    readonly minEventWidth?: number;
    readonly scrollHour?: number;
    readonly hours?: {
        readonly from: number;
        readonly to: number;
    };
    readonly calendar?: WorkCalendar;
    readonly blocked?: (range: WallRange) => readonly WallRange[];
    readonly readOnly?: ReadOnly<R>;
    readonly canDrop?: (drop: DropQuery<R>) => boolean;
    readonly maxLanes?: number;
    readonly maxAllDayLanes?: number;
    readonly agendaDays?: number;
    readonly monthWeeks?: number;
    readonly turnAtEdge?: boolean | {
        readonly delay?: number;
    };
    readonly gridView?: SchedulerGridView<R>;
    readonly monthList?: SchedulerMonthList;
    readonly monthScroll?: SchedulerMonthScroll;
    readonly links?: SchedulerLinks<R>;
    readonly canLink?: (link: SchedulerLinkQuery<R>) => boolean;
    readonly onLinkSelectionChange?: (change: {
        readonly ids: readonly string[];
    }) => void;
    readonly dateGrid?: TimeEditorOptions['dateGrid'];
    readonly segmentedInput?: TimeEditorOptions['segmentedInput'];
    readonly locale?: string;
    readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
    readonly calendarSystem?: string;
    readonly toolbar?: boolean;
    readonly label?: string;
    readonly messages?: Partial<SchedulerMessages & SchedulerLinkMessages>;
    readonly icons?: IconMap;
    readonly resources?: SchedulerResources<R, U>;
    readonly collapsed?: CollapsedRows;
    readonly onCollapsedChange?: (collapsed: CollapsedRows) => void;
    readonly groups?: SchedulerGroups<R>;
    readonly member?: SchedulerMember<R>;
    readonly filter?: (record: R) => boolean;
    readonly connection?: Connection<R>;
    readonly selection?: readonly Id[];
    readonly onSelectionChange?: (change: SelectionChange) => void;
    readonly onOpen?: (open: OpenInfo<R>) => void;
    readonly onMenu?: (menu: MenuInfo<R>) => void;
    readonly onViewChange?: (view: SchedulerView) => void;
    readonly onDateChange?: (date: WallTime) => void;
}

export type SchedulerPeriod = (date: WallTime, weekStart: number) => WallRange;

export interface SchedulerRefusal {
    readonly kind: 'unshiftable-rule' | 'rdate';
}

export interface SchedulerResourceColumn<U> {
    readonly header: string;
    readonly width?: number;
    text(resource: U): string;
}

export interface SchedulerResourceContent<U> {
    update(ctx: SchedulerResourceContext<U>): void;
    destroy(): void;
}

export type SchedulerResourceContentFactory<U> = (el: HTMLElement, ctx: SchedulerResourceContext<U>) => SchedulerResourceContent<U>;

export interface SchedulerResourceContext<U> {
    readonly resource: U;
    readonly id: Id;
    readonly surface: 'timeline' | 'units';
}

export interface SchedulerResourcePeriod {
    readonly range: SchedulerPeriod;
    readonly step: UnitStep;
    readonly minCellWidth?: number;
}

export interface SchedulerResources<R, U> extends ResourceSource<U> {
    readonly records: RowSource<U> & {
        subscribe?(listener: () => void): () => void;
    };
    readonly assignments: FieldOf<R, readonly Assignment[] | undefined> | AssignmentField<R>;
    name(resource: U): string;
    readonly columns?: readonly SchedulerResourceColumn<U>[];
    readonly minRowHeight?: number;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
    readonly slots?: boolean;
    readonly refuseOverlap?: boolean;
    readonly need?: number;
    readonly fillDays?: boolean;
    parent?(resource: U): Id | null | undefined;
    total?(records: readonly R[], range: WallRange): string;
}

export interface SchedulerSceneBox {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export interface SchedulerSceneEventContext<R = unknown> extends EventContentContext<R> {
    readonly box: SchedulerSceneBox;
}

export interface SchedulerSceneOptions<R = unknown> extends SceneOptions {
    readonly event?: (ctx: SchedulerSceneEventContext<R>) => readonly SceneItem[];
    readonly resource?: (ctx: SchedulerSceneResourceContext) => readonly SceneItem[];
}

export interface SchedulerSceneResourceContext<U = unknown> extends SchedulerResourceContext<U> {
    readonly box: SchedulerSceneBox;
}

export interface SchedulerTooltipContext<R> extends EventContentContext<R> {
    readonly anchor: HTMLElement;
}

export interface SchedulerUnitsPeriod {
    readonly range?: SchedulerPeriod;
    readonly showDay?: (day: WallTime) => boolean;
    readonly order?: 'date' | 'resource';
    readonly hideEmpty?: boolean;
    readonly minColumnWidth?: number;
}

export type SchedulerView = 'day' | 'week' | 'week-agenda' | 'day-timeline' | 'month' | 'month-list' | 'year' | 'agenda' | 'grid' | 'resource-day' | 'resource-week' | 'resource-two-weeks' | 'resource-month' | 'resource-period' | 'units' | 'units-period' | 'period';

export interface TimeGrid {
    readonly allDay: readonly DaySegment[];
    readonly allDayLanes: number;
    readonly allDayMore: readonly number[];
    readonly columns: readonly (readonly TimedItem[])[];
    readonly more: readonly (readonly TimedMore[])[];
    readonly buffers?: readonly (readonly TimedBuffer[])[];
}

export interface TimeGridOptions {
    readonly start: WallTime;
    readonly days: number;
    readonly minDuration?: number;
    readonly maxColumns?: number;
    readonly hiddenWeekdays?: readonly number[];
    readonly hours?: {
        readonly from: number;
        readonly to: number;
    };
    readonly maxAllDayLanes?: number;
}

export interface TimedBuffer {
    readonly occurrence: Occurrence;
    readonly side: 'before' | 'after';
    readonly start: WallTime;
    readonly end: WallTime;
    readonly column: number;
    readonly columns: number;
}

export interface TimedItem {
    readonly occurrence: Occurrence;
    readonly start: WallTime;
    readonly end: WallTime;
    readonly column: number;
    readonly columns: number;
}

export interface TimedMore {
    readonly start: WallTime;
    readonly end: WallTime;
    readonly column: number;
    readonly columns: number;
    readonly items: readonly TimedItem[];
}

export declare function agenda(occs: readonly Occurrence[], range: WallRange): AgendaDay[];

export declare function applyPatch<R>(draft: Draft<R>, ops: readonly PatchOp<R>[]): void;

export declare function createScheduler<R, U = unknown>(container: HTMLElement, options: SchedulerOptions<R, U>): Scheduler<R>;

export declare function deleteOccurrence<R>(source: EventSource<R>, writer: EventWriter<R>, occurrence: Occurrence, scope: 'this' | 'all'): PatchOp<R>[];
export declare function deleteOccurrence<R>(source: EventSource<R>, writer: EventWriter<R>, occurrence: Occurrence, scope: EditScope): PatchOp<R>[] | SchedulerRefusal;

export declare function editOccurrence<R>(source: EventSource<R>, writer: EventWriter<R>, occurrence: Occurrence, scope: EditScope, change: (record: R) => R, repeat?: {
    readonly rrule: string | null;
    readonly exdate: readonly WallTime[];
}): PatchOp<R>[] | SchedulerRefusal;

export declare function eventOccurrences<R>(source: EventSource<R>, window: WallRange, options?: {
    readonly held?: boolean;
}): Occurrence[];

export declare function monthGrid(occs: readonly Occurrence[], options: MonthGridOptions): MonthWeek[];

export declare function resourceRows(occs: readonly Occurrence[], options: ResourceRowsOptions): ResourceRow[];

export declare function schedulerFirstView<R, U = unknown>(options: Omit<SchedulerOptions<R, U>, 'editor'>, first?: boolean | FirstViewOptions): string;

export declare function schedulerGridView<R>(columns?: readonly ColumnDef<R>[]): SchedulerGridView<R>;

export declare function schedulerLinks<R>(core: SchedulerLinksContext<R>): SchedulerLinkPart;

export declare function schedulerMonthList(options?: SchedulerMonthListOptions): SchedulerMonthList;

export declare function schedulerMonthScroll(options?: SchedulerMonthScrollOptions): SchedulerMonthScroll;

export declare function schedulerScene<R>(scheduler: Scheduler<R>, options: SchedulerSceneOptions<R>): Scene;

export declare function schedulerSheet<R>(scheduler: Scheduler<R>, options?: Omit<SheetOptions<R>, 'format' | 'autoFilter' | 'lists' | 'currency'>): Sheet;

export declare function startOfWeek(t: WallTime, weekStart?: number): WallTime;

export declare function stepDate(view: SchedulerView, date: WallTime, dir: 1 | -1, options?: RangeOptions): WallTime;

export declare function timeGrid(occs: readonly Occurrence[], options: TimeGridOptions): TimeGrid;

export declare function viewRange(view: SchedulerView, date: WallTime, options?: RangeOptions): WallRange;
```
