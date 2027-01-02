# @flowact/gantt API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export { type FirstViewOptions } from '@flowact/dom';

export interface AssignmentListColumnOptions {
    readonly header?: string;
    readonly messages?: Partial<GanttMessages>;
}

export interface BarContent<R> {
    update(ctx: BarContentContext<R>): void;
    destroy(): void;
}

export interface BarContentContext<R> {
    readonly record: R;
    readonly info: BarInfo;
}

export type BarContentFactory<R> = (el: HTMLElement, ctx: BarContentContext<R>) => BarContent<R>;

export interface BarInfo {
    readonly name: string;
    readonly kind: TaskSpan['kind'];
    readonly start: Minute;
    readonly end: Minute;
    readonly single?: TaskSpan['single'];
    readonly dateOnly?: boolean;
    readonly duration: number;
    readonly elapsed?: boolean;
    readonly hidden?: number;
    readonly segments?: number;
    readonly critical: boolean;
    readonly manual?: boolean;
    readonly inactive?: boolean;
    readonly progress?: number;
    readonly actualStart?: Minute;
    readonly actualEnd?: Minute;
    readonly remaining?: number;
    readonly deadline?: Minute;
    readonly baselineStart?: Minute;
    readonly baselineEnd?: Minute;
    readonly baselines?: readonly BaselineInfo[];
    readonly alternativeStart?: Minute;
    readonly alternativeEnd?: Minute;
    readonly late: boolean;
    readonly constraint?: Constraint;
    readonly secondConstraint?: Constraint;
    readonly conflict?: boolean;
    readonly selected: boolean;
    readonly rollup?: readonly RollupInfo[];
    readonly unloaded?: readonly UnloadedInfo[];
}

export interface BaselineColumnOptions {
    readonly side: BaselineSide;
    readonly calendar: WorkCalendar;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
    readonly zone?: string;
    readonly inheritCalendar?: boolean;
    readonly baseline?: GanttBaseline;
    readonly workDay?: WorkDay;
    readonly header?: string;
    readonly messages?: Partial<GanttMessages>;
}

export interface BaselineInfo {
    readonly key?: Id;
    readonly start: Minute;
    readonly end: Minute;
    readonly name?: string;
}

export type BaselineSide = 'start' | 'end' | 'duration';

export type CalendarColumn<R> = ColumnDef<R> & {
    setCalendars(next: ScheduleCalendars): void;
};

export interface CollapsedRows {
    readonly ids: readonly Id[];
    readonly groups?: readonly string[];
}

export declare const DEFAULT_JUMP_MESSAGES: GanttJumpMessages;

export declare const DEFAULT_MESSAGES: Required<GanttMessages>;

export declare const DEFAULT_OVERVIEW_MESSAGES: GanttOverviewMessages;

export declare const DEFAULT_PLAN_MESSAGES: PlanMessages;

export declare const DEFAULT_TOTAL_MESSAGES: GanttTotalMessages;

export type DurationColumn<R> = ColumnDef<R> & {
    sortValue(record: R): number | null;
};

export interface DurationColumnOptions {
    readonly header?: string;
    readonly workDay?: WorkDay;
    readonly messages?: Partial<GanttMessages>;
}

export interface Gantt<R = unknown> {
    update(next?: GanttUpdate<R>): void;
    setZoom(name: string, clientX?: number): void;
    zoomIn(clientX?: number): void;
    zoomOut(clientX?: number): void;
    getZoom(): string;
    fit(ids?: readonly Id[]): boolean;
    setCollapsed(id: Id, collapsed: boolean): void;
    setCollapsed(rows: CollapsedRows): void;
    isCollapsed(id: Id): boolean;
    getCollapsed(): CollapsedRows;
    collapseAll(): void;
    expandAll(): void;
    focusBar(id: Id): boolean;
    scrollToRecord(id: Id): boolean;
    openEditor(id: Id): boolean;
    dropIn(item: DragItem): boolean;
    copyTasks(copy?: TaskCopy): number;
    pasteTasks(at?: TaskPlace): number;
    duplicateTasks(ids?: readonly Id[]): number;
    xOf(t: Minute): number;
    timeAt(x: number): number;
    scrollToTime(t: Minute): void;
    getColumnState(): ColumnState;
    setColumnState(state: ColumnState): void;
    getSelection(): readonly Id[];
    setSelection(ids: readonly Id[]): void;
    getLinkSelection(): readonly string[];
    setLinkSelection(ids: readonly string[]): void;
    getLoadSelection(): LoadSelection | null;
    setLoadSelection(period: Pick<LoadSelection, 'resource' | 'start' | 'end'> | null): void;
    setStatusDate(at: Minute | null, projectKey?: string | number): void;
    setMarkers(markers: readonly GanttMarker[]): void;
    setLayers(layers: readonly GanttLayer[]): void;
    setAlternative(tasks: ReadonlyMap<Id, {
        readonly start: Minute;
        readonly end: Minute;
    }> | null): void;
    setBaselines(list: readonly GanttBaseline[] | undefined): void;
    setCalendars(next: ScheduleCalendars): void;
    getSchedule(): ScheduleResult<Id, string> | null;
    recalculate(): number;
    destroy(): void;
}

export type GanttBarJumps = (context: GanttBarJumpsContext) => GanttBarJumpsPart;

export interface GanttBaseline {
    readonly key?: Id;
    readonly name?: string;
    readonly color?: string;
}

export interface GanttDropIn extends DropIn {
    readonly row: {
        readonly id: Id;
        readonly place: RowPlace;
    } | null;
}

export type GanttFields<R> = TaskFieldMap<R> & {
    readonly name?: FieldOf<R, string | undefined> | RecordField<R, string>;
    readonly progress?: FieldOf<R, number | undefined> | RecordField<R, number>;
    readonly baselineStart?: DateField<R> | TimeField<R>;
    readonly baselineEnd?: DateField<R> | TimeField<R>;
    readonly baselines?: FieldOf<R, readonly TaskBaseline[] | undefined> | RecordField<R, readonly TaskBaseline[]> | ((record: R, zone: string) => readonly TaskBaseline[] | undefined);
    readonly deadline?: DateField<R> | TimeField<R>;
    readonly rollup?: FieldOf<R, boolean | undefined> | ((r: R) => boolean | undefined);
    readonly hasUnloadedChildren?: FieldOf<R, boolean | undefined> | ((r: R) => boolean | undefined);
};

export interface GanttJumpMessages {
    jumpTo(name: string, from: string): string;
    jumped(name: string, from: string, to: string): string;
}

export interface GanttLayer {
    readonly after?: GanttLayerName;
    render(ctx: GanttLayerContext): void;
}

export interface GanttLayerContext {
    readonly el: HTMLElement;
    readonly tasks: readonly GanttLayerTask[];
    readonly range: {
        readonly from: Minute;
        readonly to: Minute;
    };
    xOf(t: Minute): number;
}

export type GanttLayerName = 'shading' | 'lines' | 'baselines' | 'slacks' | 'bars' | 'deadlines' | 'edit' | 'links' | 'markers';

export interface GanttLayerTask {
    readonly id: Id;
    readonly x: number;
    readonly width: number;
    readonly barTop: number;
    readonly barHeight: number;
    readonly rowTop: number;
}

export interface GanttLink {
    readonly id: string;
    readonly source: Id;
    readonly target: Id;
    readonly type: LinkType;
    readonly lag: number;
    readonly lagUnit?: 'elapsed' | 'percent';
}

export interface GanttMarker {
    readonly at: Minute;
    readonly end?: Minute;
    readonly label?: string;
    readonly description?: string;
    readonly className?: string;
}

export interface GanttMessages {
    readonly timeline: string;
    readonly splitter: string;
    bar(info: BarInfo, lengths?: LengthText): string;
    segment?(info: SegmentInfo, lengths?: LengthText): string;
    links(predecessors: readonly LinkInfo[], successors: readonly LinkInfo[], lengths?: LengthText): string;
    affected(count: number): string;
    moveMode(bar: BarInfo): string;
    editAt(bar: BarInfo, affected: number, mode: ItemDragMode, lengths?: LengthText): string;
    saved(bar: BarInfo, affected: number): string;
    finishMoved?(before: string, after: string): string;
    linked(source: string, target: string, type: GanttLink['type']): string;
    linkSelected?(source: string, target: string, type: GanttLink['type']): string;
    loadSelected?(tasks: readonly string[], info: LoadInfo): string;
    unlinked?(count: number, source: string, target: string, type: GanttLink['type']): string;
    readonly unlink?: string;
    legend?(part: LegendPart): string;
    cancelled(name: string): string;
    linkMode?(source: string): string;
    linkAt?(source: string, target: string, type: GanttLink['type']): string;
    statusDate?(at: Minute, project?: string | number): string;
    progressMode?(bar: BarInfo, progress: number): string;
    progressAt?(progress: number): string;
    progressSaved?(name: string, progress: number): string;
    moved?(name: string, place: RowPlace, target: string): string;
    copied?(count: number): string;
    cut?(count: number): string;
    pasted?(count: number, links: number): string;
    readonly pasteNothing?: string;
    history?(kind: 'undo' | 'redo'): string;
    zoom?(level: string): string;
    cannotSplit?(name: string): string;
    alternativeShown?(count: number): string;
    readonly alternativeCleared?: string;
    recalculated?(count: number): string;
    loadPanel?: string;
    load?(info: LoadInfo, lengths?: LengthText): string;
    quarter?(quarter: string, year: string): string;
    groupDates?(start: Minute, end: Minute, dateOnly?: boolean): string;
    readonly resourceColumn?: string;
    readonly wbsColumn?: string;
    readonly predecessorColumn?: string;
    readonly durationColumn?: string;
    notDuration?(text: string): string;
    notElapsed?(text: string): string;
    baselineColumn?(side: BaselineSide, name: string | undefined): string;
    readonly newTask?: string;
    readonly branchLoading?: string;
    readonly branchFailed?: string;
    notPredecessor?(item: number, text: string, problem: PredecessorProblem): string;
    unknownResource?(name: string): string;
    notUnits?(text: string): string;
    readonly units?: DurationUnits;
    readonly elapsed?: string;
    refused(refusal: GanttRefusal, name: (id: Id) => string): string;
    readOnly(name: string): string;
    cannotDrop(name: string): string;
    overlap?(task: string, resource: string, start: Minute, end: Minute): string;
    readonly conflictTitle?: string;
    conflictText?(task: string, constraint: {
        readonly type: DatedConstraintType;
        readonly date: Minute;
    }, to: Minute): string;
    readonly conflictCancel?: string;
    conflictRemove?(count: number): string;
    conflictMove?(count: number): string;
    editTask?(name: string): string;
    readonly save?: string;
    readonly nameField?: string;
    readonly datesField?: string;
    readonly progressField?: string;
    readonly constraintField?: string;
    readonly noConstraint?: string;
    readonly constraintDate?: string;
    readonly secondConstraintField?: string;
    readonly secondConstraintDate?: string;
    constraintName?(type: Constraint['type']): string;
    editSaved?(name: string, affected: number): string;
    readonly generalSection?: string;
    readonly assignmentSection?: string;
    readonly linkSection?: string;
    readonly calendarSection?: string;
    readonly unitsField?: string;
    readonly workField?: string;
    readonly totalWork?: string;
    readonly taskField?: string;
    readonly linkTypeField?: string;
    readonly lagField?: string;
    linkTypeName?(type: GanttLink['type']): string;
    readonly successorField?: string;
    readonly addAssignment?: string;
    readonly addPredecessor?: string;
    readonly addSuccessor?: string;
    removeRow?(name: string): string;
    readonly calendarField?: string;
    readonly ownCalendarNone?: string;
    calendarName?(key: string): string;
    saveEffect?(effect: SaveEffect): string;
    notHours?(text: string): string;
}

export interface GanttOptions<R, U = unknown> {
    readonly store: Store<R>;
    readonly fields: GanttFields<R>;
    readonly calendar: WorkCalendar;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
    readonly resources?: GanttResources<U>;
    readonly inheritCalendar?: boolean;
    readonly columns: readonly ColumnDef<R>[];
    readonly icons?: GridOptions<R>['icons'];
    readonly treeColumn?: string;
    readonly headerFilters?: boolean;
    readonly columnState?: ColumnState;
    readonly calculatedColumns?: GridOptions<R>['calculatedColumns'];
    readonly bands?: GridOptions<R>['bands'];
    readonly onColumnStateChange?: (state: ColumnState) => void;
    readonly selection?: readonly Id[];
    readonly onSelectionChange?: (change: SelectionChange) => void;
    readonly linkSelection?: boolean;
    readonly onLinkSelectionChange?: (change: SelectionChange) => void;
    readonly loadSelection?: boolean;
    readonly onLoadSelectionChange?: (change: LoadSelection | null) => void;
    readonly stickyParents?: boolean;
    readonly collapsed?: CollapsedRows;
    readonly onCollapsedChange?: (collapsed: CollapsedRows) => void;
    readonly onOpen?: (open: OpenInfo<R>) => void;
    readonly onMenu?: (menu: MenuInfo<R>) => void;
    readonly editor?: TaskEditorFactory<R>;
    readonly label?: string;
    readonly rowHeight?: number;
    readonly zoom?: string;
    readonly zoomLevels?: readonly ZoomLevel[];
    readonly onZoomChange?: (zoom: string) => void;
    readonly scaleText?: (cell: ScaleTextCell) => string | undefined;
    readonly fiscalYearStart?: number;
    readonly weekStart?: number;
    readonly dateGrid?: TimeEditorOptions['dateGrid'];
    readonly segmentedInput?: TimeEditorOptions['segmentedInput'];
    readonly hideNonWorking?: boolean;
    readonly gridWidth?: number;
    readonly critical?: boolean | CriticalMeasure;
    readonly barColor?: (record: R) => string | undefined;
    readonly barContent?: BarContentFactory<R>;
    readonly tooltip?: TooltipFactory<GanttTooltipContext<R>>;
    readonly slack?: boolean;
    readonly constraints?: boolean;
    readonly unloaded?: UnloadedReader;
    readonly conflictChoices?: boolean;
    readonly project?: ProjectAnchor;
    readonly now?: () => Minute;
    readonly today?: boolean;
    readonly statusDate?: Minute | null;
    readonly statusDates?: ReadonlyMap<string | number, Minute>;
    readonly progressLine?: boolean;
    readonly rowShading?: boolean;
    readonly timeRange?: {
        readonly from?: Minute;
        readonly to?: Minute;
    };
    readonly markers?: readonly GanttMarker[];
    readonly layers?: readonly GanttLayer[];
    readonly alternative?: ReadonlyMap<Id, {
        readonly start: Minute;
        readonly end: Minute;
    }> | null;
    readonly baselines?: readonly GanttBaseline[];
    readonly zone?: string;
    readonly locale?: string;
    readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
    readonly calendarSystem?: string;
    readonly decimalDuration?: 'd' | 'h';
    readonly workDay?: WorkDay;
    readonly messages?: Partial<GanttMessages & GanttTotalMessages & GanttOverviewMessages & GanttJumpMessages>;
    readonly gridMessages?: GridOptions<R>['messages'];
    readonly timeEditorMessages?: GridOptions<R>['timeEditorMessages'];
    readonly readOnly?: ReadOnly<R>;
    readonly canDrop?: (drop: DropQuery<R>) => boolean;
    readonly dropIn?: (drop: GanttDropIn) => R | null;
    readonly scheduler?: GanttPreviewer<R>;
    readonly summaryDates?: 'stored' | 'rollup';
    readonly defaultDuration?: number;
    readonly groupBy?: readonly GroupLevel<R>[];
    readonly create?: (values: Partial<R>) => R | null;
    readonly totals?: GanttTotals<R>;
    readonly overview?: GanttOverview<R>;
    readonly barJumps?: GanttBarJumps;
    readonly stickyContent?: boolean;
    readonly clipboard?: TaskClipboard<R>;
    readonly createCopy?: (task: R) => R | null;
    readonly connection?: Connection<R>;
}

export type GanttOverview<R> = (context: GanttOverviewContext<R>) => GanttOverviewPart;

export interface GanttOverviewMessages {
    readonly shownRange: string;
    shown(from: string, to: string): string;
    readonly zoomIn: string;
    readonly zoomOut: string;
}

export interface GanttOverviewOptions<R> {
    marks?(record: R): boolean | string;
    bars?(records: readonly R[], range: TimeSpan): number;
    readonly height?: number;
}

export interface GanttPreviewer<R> {
    preview(write: (draft: Pick<Draft<R>, 'get' | 'update'>) => void): Preview | PromiseLike<Preview>;
}

export type GanttRefusal = Refusal | {
    readonly kind: 'duplicate';
} | {
    readonly kind: 'self';
} | {
    readonly kind: 'subtree';
};

export interface GanttResources<U> extends ResourceSource<U> {
    name?(resource: U): string;
}

export interface GanttSceneBarContext<R = unknown> extends BarContentContext<R> {
    readonly box: GanttSceneBox;
}

export interface GanttSceneBox {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export interface GanttSceneOptions<R = unknown> extends SceneOptions {
    readonly bar?: (ctx: GanttSceneBarContext<R>) => readonly SceneItem[];
    readonly rows?: {
        readonly from: number;
        readonly to: number;
    };
    readonly time?: {
        readonly from: Minute;
        readonly to: Minute;
    };
    readonly zoom?: string;
    readonly load?: boolean;
}

export interface GanttTooltipContext<R> extends BarContentContext<R> {
    readonly anchor: HTMLElement;
}

export interface GanttTotal<R> {
    readonly label: string;
    value(records: readonly R[], range: TimeSpan): number | string | null;
    readonly need?: number | ((range: TimeSpan) => number | null);
    format?(value: number): string;
}

export interface GanttTotalMessages {
    readonly totals: string;
    total(info: TotalInfo): string;
    readonly totalFrom: string;
    readonly totalTo: string;
    totalNeed(label: string): string;
}

export interface GanttTotals<R> {
    readonly rows: readonly GanttTotal<R>[];
    mount(context: GanttTotalsContext<R>): GanttTotalsPart;
}

export type GanttUpdate<R = unknown> = {
    readonly [K in 'critical' | 'slack' | 'constraints' | 'unloaded' | 'conflictChoices' | 'hideNonWorking' | 'progressLine' | 'statusDates' | 'rowShading' | 'timeRange' | 'linkSelection' | 'loadSelection' | 'readOnly' | 'today' | 'project']?: GanttOptions<R>[K] | undefined;
};

export type LegendPart = 'task' | 'critical' | 'summary' | 'milestone' | 'progress' | 'actual' | 'baseline' | 'alternative' | 'slack' | 'deadline' | 'link' | 'today' | 'statusDate' | 'progressLine';

export interface LengthText {
    work(minutes: number): string;
    clock(minutes: number): string;
}

export interface LinkInfo {
    readonly name: string;
    readonly type: GanttLink['type'];
    readonly lag: number;
    readonly lagUnit?: GanttLink['lagUnit'];
    readonly unscheduled?: boolean;
}

export interface LoadInfo {
    readonly resource: string;
    readonly start: Minute;
    readonly end: Minute;
    readonly load: number;
    readonly available: number;
    readonly over: boolean;
}

export interface LoadSelection {
    readonly resource: Id;
    readonly start: Minute;
    readonly end: Minute;
    readonly load: number;
    readonly available: number;
    readonly over: boolean;
    readonly ids: readonly Id[];
}

export interface PlanChange<R> {
    readonly id: Id;
    readonly kind: PlanChangeKind;
    readonly before?: R;
    readonly after?: R;
    readonly from?: TaskSpan;
    readonly to?: TaskSpan;
    readonly fields: readonly PlanFieldChange[];
}

export type PlanChangeKind = 'added' | 'removed' | 'moved' | 'changed';

export type PlanField = 'name' | 'kind' | 'parent' | 'dates' | 'duration' | 'segments' | 'progress' | 'constraint' | 'secondConstraint' | 'calendar' | 'deadline' | 'manual' | 'active' | 'actualStart' | 'actualEnd' | 'remaining' | 'work' | 'fixed' | 'projectKey' | 'predecessors' | 'assignments';

export interface PlanFieldChange {
    readonly field: PlanField | (string & {});
    readonly before?: unknown;
    readonly after?: unknown;
}

export type PlanLeft = {
    readonly task: Id;
    readonly text: string;
} & ({
    readonly kind: 'link';
    readonly source: Id;
} | {
    readonly kind: 'assignment';
    readonly resource: Id;
} | {
    readonly kind: 'parent';
    readonly parent: Id;
} | {
    readonly kind: 'loop';
    readonly parent: Id;
} | {
    readonly kind: 'children';
} | {
    readonly kind: 'locked';
} | {
    readonly kind: 'schedule';
    readonly fields: readonly PlanFieldChange['field'][];
});

export interface PlanLeftText {
    readonly kind: PlanLeft['kind'];
    readonly task: string;
    readonly other?: string;
    readonly fields?: readonly string[];
}

export interface PlanMessages {
    planChange(kind: PlanChangeKind): string;
    planColumn(column: 'change' | 'before' | 'after'): string;
    planField(field: PlanField): string;
    planFlag(on: boolean): string;
    planRestored(count: number, moved: number, left: number): string;
    planLeft(left: PlanLeftText): string;
    levelReason(reason: LevelReason, task: string): string;
}

export interface PlanOptions<R, U = unknown> extends Omit<DateTextOptions, 'timeZone'> {
    readonly fields: GanttFields<R>;
    readonly getId: (record: R) => Id;
    readonly calendar: WorkCalendar;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
    readonly inheritCalendar?: boolean;
    readonly resources?: GanttResources<U>;
    readonly zone?: string;
    readonly columns?: readonly Pick<ColumnDef<R>, 'id' | 'header' | 'value' | 'format'>[];
    readonly workDay?: WorkDay;
    readonly messages?: Partial<GanttMessages & PlanMessages>;
}

export type PlanRefusal = Refusal | {
    readonly kind: 'overlap';
    readonly task: Id;
    readonly resource: Id;
    readonly start: Minute;
    readonly end: Minute;
} | {
    readonly kind: 'locked';
    readonly task: Id;
};

export interface PlanRestoreOptions<R> {
    readonly ids?: Iterable<Id>;
    readonly readOnly?: boolean | ((record: R) => boolean);
    readonly merge?: (kept: R, now: R) => R;
}

export type PlanRestoreResult = {
    readonly ok: true;
    readonly restored: readonly Id[];
    readonly moved: readonly Id[];
    readonly left: readonly PlanLeft[];
    readonly text: string;
} | {
    readonly ok: false;
    readonly refusal: PlanRefusal;
    readonly text: string;
};

export interface PlanRow {
    readonly id: Id;
    readonly task: Id;
    readonly parent?: Id;
    readonly field?: PlanFieldChange['field'];
    readonly kind: PlanChangeKind;
    readonly name: string;
    readonly before: string;
    readonly after: string;
}

export interface PlanTable<R> {
    readonly changes: readonly PlanChange<R>[];
    readonly rows: readonly PlanRow[];
    readonly source: GridSource<PlanRow>;
    readonly query: RowQuery<PlanRow>;
    readonly columns: readonly ColumnDef<PlanRow>[];
}

export interface PredecessorColumnOptions {
    readonly header?: string;
    readonly refs?: 'wbs' | PredecessorRefs;
    readonly workDay?: WorkDay;
    readonly messages?: Partial<GanttMessages>;
    readonly unloaded?: UnloadedReader;
}

export type PredecessorProblem = 'task' | 'type' | 'lag';

export interface PredecessorRefs {
    of(id: Id): string | undefined;
    id(ref: string): Id | undefined;
}

export interface RollupInfo {
    readonly name: string;
    readonly kind: TaskSpan['kind'];
    readonly start: Minute;
    readonly end: Minute;
}

export type RowPlace = 'before' | 'after' | 'into';

export interface SaveEffect {
    readonly dates?: {
        readonly start: string;
        readonly end: string;
    };
    readonly finish?: {
        readonly before: string;
        readonly after: string;
    };
    readonly moves: readonly string[];
    readonly writes: readonly string[];
}

export interface SegmentInfo {
    readonly index: number;
    readonly count: number;
    readonly start: Minute;
    readonly end: Minute;
    readonly duration: number;
    readonly elapsed?: boolean;
}

export interface TaskBaseline {
    readonly key: Id;
    readonly start: Minute;
    readonly end: Minute;
}

export type TaskClipboard<R> = (context: TaskClipboardContext<R>) => TaskClipboardPart;

export interface TaskCopy {
    readonly ids?: readonly Id[];
    readonly cut?: boolean;
}

export interface TaskEditor<R> {
    read(): Partial<R>;
    related?(): ReadonlyMap<Id, (record: R) => R>;
    destroy?(): void;
}

export interface TaskEditorContext<R> {
    readonly record: R;
    readonly bar: BarInfo | null;
}

export type TaskEditorFactory<R> = (el: HTMLElement, ctx: TaskEditorContext<R>) => TaskEditor<R>;

export declare class TaskFieldError extends Error {
    readonly field: HTMLElement | undefined;
    constructor(message: string, field?: HTMLElement);
}

export interface TaskPlace {
    readonly id: Id;
    readonly place: RowPlace;
}

export type TaskSection<R> = (el: HTMLElement, ctx: TaskEditorContext<R>) => TaskSectionView<R> | null;

export interface TaskSectionView<R> {
    readonly title: string;
    summary?(): string;
    write(record: R): R;
    related?(): ReadonlyMap<Id, (record: R) => R>;
    destroy?(): void;
}

export interface TaskSpan {
    readonly kind: TaskKind;
    readonly start: Minute;
    readonly end: Minute;
    readonly single?: 'start' | 'end';
    readonly segments?: readonly Segment[];
}

export interface TotalInfo {
    readonly label: string;
    readonly from: string;
    readonly to?: string;
    readonly value: string;
    readonly need?: string;
    readonly short?: string;
}

export interface UnloadedInfo extends UnloadedTask {
    readonly id: Id;
    readonly type: LinkType;
    readonly lag: number;
    readonly lagUnit?: Predecessor['lagUnit'];
}

export type UnloadedReader = (id: Id) => UnloadedTask | undefined;

export interface UnloadedTask {
    readonly name?: string;
    readonly start?: Minute;
    readonly end?: Minute;
    readonly limit?: boolean;
}

export interface WorkDay {
    readonly hoursPerDay: number;
    readonly daysPerWeek: number;
}

export interface WorkGrid {
    readonly source: GridSource<WorkRow>;
    readonly query: RowQuery<WorkRow>;
    columns(periods: WorkPeriods): ColumnDef<WorkRow>[];
    setCalendars(next: ScheduleCalendars): void;
}

export interface WorkGridOptions<R, U> {
    readonly store: Store<R>;
    readonly fields: GanttFields<R>;
    readonly calendar: WorkCalendar;
    readonly calendars?: ReadonlyMap<string, WorkCalendar>;
    readonly inheritCalendar?: boolean;
    readonly resources: GanttResources<U>;
    readonly zone?: string;
    readonly locale?: string;
    readonly calendarSystem?: string;
    readonly weekStart?: number;
    readonly workDay?: WorkDay;
    readonly readOnly?: boolean | ((record: R) => boolean);
    readonly scheduler?: GanttPreviewer<R>;
    readonly messages?: Partial<GanttMessages>;
}

export interface WorkPeriods {
    readonly unit: 'day' | 'week' | 'month';
    readonly from: Minute;
    readonly to: Minute;
}

export interface WorkRow {
    readonly id: Id;
    readonly task: Id;
    readonly resource?: Id;
    readonly name: string;
    readonly parent?: Id;
}

export declare function assignmentColumn<R, U>(fields: GanttFields<R>, resources: GanttResources<U>, options?: {
    readonly header?: string;
}): ColumnDef<R>;

export declare function assignmentListColumn<R, U>(fields: Pick<GanttFields<R>, 'assignments'>, resources: GanttResources<U>, options?: AssignmentListColumnOptions): ColumnDef<R>;

export declare function assignmentSection<R>(el: HTMLElement, ctx: TaskEditorContext<R>): TaskSectionView<R> | null;

export declare function baselineColumn<R>(store: Store<R>, fields: GanttFields<R>, options: BaselineColumnOptions): CalendarColumn<R>;

export declare function calendarSection<R>(el: HTMLElement, ctx: TaskEditorContext<R>): TaskSectionView<R> | null;

export declare function createGantt<R, U = unknown>(container: HTMLElement, options: GanttOptions<R, U>): Gantt<R>;

export declare function durationColumn<R>(fields: GanttFields<R>, options?: DurationColumnOptions): DurationColumn<R>;

export declare function formatDecimalDuration(work: number, unit: 'd' | 'h', minutesPerDay?: number, units?: DurationUnits): string;

export declare function formatMinute(t: Minute): string;

export declare function formatWorkDuration(work: number, minutesPerDay?: number, units?: DurationUnits): string;

export declare const ganttBarJumps: GanttBarJumps;

export declare function ganttFirstView<R, U = unknown>(options: GanttOptions<R, U>, first?: boolean | FirstViewOptions): string;

export declare function ganttOverview<R>(options?: GanttOverviewOptions<R>): GanttOverview<R>;

export declare function ganttScene<R>(gantt: Gantt<R>, options: GanttSceneOptions<R>): Scene;

export declare function ganttSheet<R>(gantt: Gantt<R>, options?: SheetOptions<R>): Sheet;

export declare function ganttTotals<R>(rows: readonly GanttTotal<R>[], { all }?: {
    readonly all?: boolean;
}): GanttTotals<R>;

export declare function ganttTotalsSheet<R>(gantt: Gantt<R>): Sheet;

export declare function generalSection<R>(el: HTMLElement, ctx: TaskEditorContext<R>): TaskSectionView<R>;

export declare function linkSection<R>(el: HTMLElement, ctx: TaskEditorContext<R>): TaskSectionView<R> | null;

export declare function planDiff<R, U = unknown>(before: readonly R[], after: readonly R[], options: PlanOptions<R, U>): readonly PlanChange<R>[];

export declare function planRestore<R, U = unknown>(store: Store<R>, version: readonly R[], options: PlanOptions<R, U> & PlanRestoreOptions<R>): PlanRestoreResult;

export declare function planSpans<R, U = unknown>(version: readonly R[], options: PlanOptions<R, U>): ReadonlyMap<Id, TaskSpan>;

export declare function planTable<R, U = unknown>(before: readonly R[], after: readonly R[], options: PlanOptions<R, U>): PlanTable<R>;

export declare function predecessorColumn<R>(store: Store<R>, fields: Pick<GanttFields<R>, 'predecessors' | 'parent'>, options?: PredecessorColumnOptions): ColumnDef<R>;

export declare function taskClipboard<R>(core: TaskClipboardContext<R>): TaskClipboardPart;

export declare function taskEditor<R>(el: HTMLElement, ctx: TaskEditorContext<R>): TaskEditor<R>;

export declare function taskSections<R>(sections: readonly TaskSection<R>[]): TaskEditorFactory<R>;

export declare function wbsCodes<R>(source: RowSource<R>, fields: Pick<GanttFields<R>, 'parent'>): Map<Id, string>;

export declare function wbsColumn<R>(store: Store<R>, fields: Pick<GanttFields<R>, 'parent'>, options?: {
    readonly header?: string;
}): ColumnDef<R>;

export declare function workGrid<R, U>(options: WorkGridOptions<R, U>): WorkGrid;
```
