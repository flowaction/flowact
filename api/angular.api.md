# @flowact/angular API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export declare class Chart<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
    data: ChartOptions<R>['data'];
    zone?: string | undefined;
    locale?: string | undefined;
    hourCycle?: ChartOptions<R>['hourCycle'];
    calendarSystem?: string | undefined;
    weekStart?: number | undefined;
    label?: string | undefined;
    messages?: ChartOptions<R>['messages'];
    icons?: ChartOptions<R>['icons'];
    now?: ChartOptions<R>['now'];
    today?: boolean | undefined;
    areas?: ChartOptions<R>['areas'];
    rangeButtons?: ChartOptions<R>['rangeButtons'];
    zoom?: boolean | undefined;
    brush?: boolean | undefined;
    readonly brushed: EventEmitter<Parameters<NonNullable<ChartOptions<R>['onBrush']>>[0]>;
    readonly press: EventEmitter<Parameters<NonNullable<ChartOptions<R>['onPress']>>[0]>;
    readonly menu: EventEmitter<Parameters<NonNullable<ChartOptions<R>['onMenu']>>[0]>;
    engine: ChartEngine<R> | null;
    private readonly host;
    private readonly browser;
    private readonly filled;
    ngAfterViewInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    private make;
}

export declare class ColumnPanel<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
    columns: readonly ColumnDef<R>[];
    columnState?: ColumnState | undefined;
    firstState?: ColumnState | undefined;
    messages?: Partial<ColumnPanelMessages> | undefined;
    icons?: ColumnPanelOptions<R>['icons'];
    readonly columnStateChange: EventEmitter<ColumnState>;
    engine: ColumnPanelEngine<R> | null;
    private readonly host;
    private readonly browser;
    private readonly filled;
    ngAfterViewInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    private create;
}

export declare class DurationEditor extends EditorHost<DurationEditorOptions['value'], DurationEngine> {
    value: DurationEditorOptions['value'];
    label: string;
    basis: DurationEditorOptions['basis'];
    hoursPerDay?: number | undefined;
    daysPerWeek?: number | undefined;
    readOnly?: boolean | undefined;
    messages?: DurationEditorOptions['messages'] | undefined;
    private readonly filled;
    protected make(value: DurationEditorOptions['value'], onChange: (value: DurationEditorOptions['value']) => void): DurationEngine;
}

export declare class FilterPanel<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
    columns: readonly ColumnDef<R>[];
    where?: FilterNode | undefined;
    support?: QuerySupport | undefined;
    apply?: boolean | undefined;
    locale?: string | undefined;
    messages?: Partial<FilterPanelMessages> | undefined;
    icons?: FilterPanelOptions<R>['icons'];
    readonly whereChange: EventEmitter<FilterNode | undefined>;
    engine: FilterPanelEngine<R> | null;
    private readonly host;
    private readonly browser;
    private readonly filled;
    ngAfterViewInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    private create;
}

export declare class Gantt<R = unknown, U = unknown> implements AfterViewInit, OnChanges, OnDestroy {
    firstView?: boolean | FirstViewOptions | undefined;
    store: Store<R>;
    fields: GanttFields<R>;
    calendar: GanttOptions<R, U>['calendar'];
    calendars?: GanttOptions<R, U>['calendars'];
    resources?: GanttOptions<R, U>['resources'];
    inheritCalendar?: boolean | undefined;
    columns: readonly ColumnDef<R>[];
    treeColumn?: string | undefined;
    headerFilters?: boolean | undefined;
    columnState?: ColumnState | undefined;
    calculatedColumns?: GanttOptions<R, U>['calculatedColumns'];
    bands?: GanttOptions<R, U>['bands'];
    selection?: readonly Id[] | undefined;
    collapsed?: GanttOptions<R, U>['collapsed'];
    label?: string | undefined;
    rowHeight?: number | undefined;
    zoom?: string | undefined;
    zoomLevels?: GanttOptions<R, U>['zoomLevels'];
    scaleText?: GanttOptions<R>['scaleText'];
    fiscalYearStart?: number | undefined;
    weekStart?: number | undefined;
    dateGrid?: GanttOptions<R, U>['dateGrid'];
    segmentedInput?: GanttOptions<R, U>['segmentedInput'];
    hideNonWorking?: boolean | undefined;
    progressLine?: boolean | undefined;
    statusDates?: GanttOptions<R>['statusDates'] | undefined;
    stickyParents?: boolean | undefined;
    linkSelection?: boolean | undefined;
    loadSelection?: boolean | undefined;
    rowShading?: boolean | undefined;
    timeRange?: GanttOptions<R>['timeRange'] | undefined;
    decimalDuration?: GanttOptions<R, U>['decimalDuration'];
    workDay?: GanttOptions<R, U>['workDay'];
    gridWidth?: number | undefined;
    critical?: GanttOptions<R, U>['critical'];
    slack?: boolean | undefined;
    constraints?: boolean | undefined;
    unloaded?: GanttOptions<R, U>['unloaded'];
    conflictChoices?: boolean | undefined;
    project?: GanttOptions<R, U>['project'];
    now?: GanttOptions<R, U>['now'];
    today?: boolean | undefined;
    statusDate?: GanttOptions<R, U>['statusDate'];
    markers?: GanttOptions<R, U>['markers'];
    layers?: GanttOptions<R, U>['layers'];
    alternative?: GanttOptions<R, U>['alternative'];
    baselines?: GanttOptions<R, U>['baselines'];
    zone?: string | undefined;
    locale?: string | undefined;
    hourCycle?: GanttOptions<R, U>['hourCycle'];
    calendarSystem?: string | undefined;
    messages?: GanttOptions<R, U>['messages'];
    icons?: GanttOptions<R, U>['icons'];
    gridMessages?: GanttOptions<R, U>['gridMessages'];
    timeEditorMessages?: GanttOptions<R, U>['timeEditorMessages'];
    readOnly?: GanttOptions<R, U>['readOnly'];
    canDrop?: GanttOptions<R, U>['canDrop'];
    dropIn?: GanttOptions<R, U>['dropIn'];
    barColor?: GanttOptions<R, U>['barColor'];
    scheduler?: GanttOptions<R, U>['scheduler'];
    summaryDates?: GanttOptions<R, U>['summaryDates'];
    groupBy?: GanttOptions<R, U>['groupBy'];
    defaultDuration?: number | undefined;
    create?: GanttOptions<R, U>['create'];
    editor?: GanttOptions<R, U>['editor'];
    barJumps?: GanttOptions<R, U>['barJumps'];
    stickyContent?: boolean | undefined;
    overview?: GanttOptions<R, U>['overview'];
    totals?: GanttOptions<R, U>['totals'];
    clipboard?: GanttOptions<R, U>['clipboard'];
    createCopy?: GanttOptions<R, U>['createCopy'];
    connection?: GanttOptions<R, U>['connection'];
    readonly columnStateChange: EventEmitter<ColumnState>;
    readonly zoomChange: EventEmitter<string>;
    readonly selectionChange: EventEmitter<SelectionChange>;
    readonly linkSelectionChange: EventEmitter<SelectionChange>;
    readonly loadSelectionChange: EventEmitter<LoadSelection | null>;
    readonly collapsedChange: EventEmitter<CollapsedRows>;
    readonly open: EventEmitter<OpenInfo<R>>;
    readonly menu: EventEmitter<MenuInfo<R>>;
    cells?: QueryList<GridCell<R>>;
    bar?: GanttBar<R>;
    tooltip?: GanttTooltip<R>;
    engine: GanttEngine<R> | null;
    private readonly host;
    private readonly browser;
    private readonly filled;
    private readonly appRef;
    ngAfterViewInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    private make;
}

export declare class GanttBar<R = unknown> {
    readonly template: TemplateRef<GanttBarContext<R>>;
}

export interface GanttBarContext<R> extends BarContentContext<R> {
    readonly $implicit: R;
}

export declare class GanttTooltip<R = unknown> {
    readonly template: TemplateRef<GanttTooltipTemplateContext<R>>;
}

export interface GanttTooltipTemplateContext<R> extends GanttTooltipContext<R> {
    readonly $implicit: R;
}

export declare class Graph<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
    store: Store<R>;
    fields: GraphOptions<R>['fields'];
    nodeSize?: GraphOptions<R>['nodeSize'];
    maxNodeSize?: GraphOptions<R>['maxNodeSize'];
    label?: string | undefined;
    fit?: boolean | undefined;
    readOnly?: GraphOptions<R>['readOnly'];
    locale?: string | undefined;
    messages?: GraphOptions<R>['messages'];
    icons?: GraphOptions<R>['icons'];
    kinds?: GraphOptions<R>['kinds'];
    marks?: GraphOptions<R>['marks'];
    edgeEditor?: GraphOptions<R>['edgeEditor'];
    nodeEditor?: GraphOptions<R>['nodeEditor'];
    palette?: GraphOptions<R>['palette'];
    nodeText?: GraphOptions<R>['nodeText'];
    undrawn?: GraphOptions<R>['undrawn'];
    container?: GraphOptions<R>['container'];
    layout?: GraphOptions<R>['layout'];
    edgeLabel?: GraphOptions<R>['edgeLabel'];
    minimap?: GraphOptions<R>['minimap'];
    resizeHandles?: GraphOptions<R>['resizeHandles'];
    ports?: GraphOptions<R>['ports'];
    minNodeSize?: GraphOptions<R>['minNodeSize'];
    canResize?: GraphOptions<R>['canResize'];
    history?: GraphOptions<R>['history'];
    removal?: GraphOptions<R>['removal'];
    canRemove?: GraphOptions<R>['canRemove'];
    clipboard?: GraphOptions<R>['clipboard'];
    reconnect?: GraphOptions<R>['reconnect'];
    snap?: GraphOptions<R>['snap'];
    nodeToolbar?: GraphOptions<R>['nodeToolbar'];
    insert?: GraphOptions<R>['insert'];
    animation?: GraphOptions<R>['animation'];
    canConnect?: GraphOptions<R>['canConnect'];
    selection?: readonly Id[] | undefined;
    collapsed?: CollapsedRows | undefined;
    boxSelection?: boolean | undefined;
    filter?: GraphOptions<R>['filter'];
    view?: GraphView | undefined;
    readonly selectionChange: EventEmitter<SelectionChange>;
    readonly collapsedChange: EventEmitter<CollapsedRows>;
    readonly viewChange: EventEmitter<GraphView>;
    readonly open: EventEmitter<OpenInfo<R>>;
    readonly menu: EventEmitter<MenuInfo<R>>;
    node?: GraphNode<R>;
    engine: GraphEngine<R> | null;
    private readonly host;
    private readonly browser;
    private readonly filled;
    private readonly appRef;
    ngAfterViewInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    private create;
}

export declare class GraphNode<R = unknown> {
    readonly template: TemplateRef<GraphNodeContext<R>>;
}

export interface GraphNodeContext<R> {
    readonly $implicit: R;
    readonly record: R;
    readonly index: number;
}

export declare class Grid<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
    firstView?: boolean | FirstViewOptions | undefined;
    source: GridSource<R>;
    connection?: Connection<R> | undefined;
    support?: QuerySupport | undefined;
    pivot?: GridOptions<R>['pivot'];
    pivotResize?: GridOptions<R>['pivotResize'];
    pivotEngine?: GridOptions<R>['pivotEngine'];
    loadComputed?: GridOptions<R>['loadComputed'];
    view?: GridOptions<R>['view'];
    columns: readonly ColumnDef<R>[];
    query?: RowQuery<R> | undefined;
    rowHeight?: number | undefined;
    headerWrap?: boolean | undefined;
    label?: string | undefined;
    treeColumn?: string | undefined;
    headerFilters?: boolean | undefined;
    rowClass?: GridOptions<R>['rowClass'];
    rowHeights?: GridOptions<R>['rowHeights'];
    search?: GridSearch | undefined;
    columnState?: ColumnState | undefined;
    rowSelection?: boolean | undefined;
    checkboxSelection?: boolean | undefined;
    cellSelection?: boolean | undefined;
    clipboard?: GridOptions<R>['clipboard'];
    selectionSummary?: GridOptions<R>['selectionSummary'];
    selectAll?: GridOptions<R>['selectAll'];
    selection?: GridOptions<R>['selection'] | undefined;
    page?: GridOptions<R>['page'];
    openDetails?: GridOptions<R>['openDetails'];
    stickyGroups?: GridOptions<R>['stickyGroups'];
    rowEditing?: GridOptions<R>['rowEditing'];
    rowNumbers?: GridOptions<R>['rowNumbers'];
    flashChanges?: GridOptions<R>['flashChanges'];
    notes?: GridOptions<R>['notes'];
    calculatedColumns?: GridOptions<R>['calculatedColumns'];
    formatRules?: GridOptions<R>['formatRules'];
    bands?: GridOptions<R>['bands'];
    groupTotals?: GridOptions<R>['groupTotals'];
    autoHeight?: GridOptions<R>['autoHeight'];
    pinnedRows?: GridOptions<R>['pinnedRows'];
    rowOrder?: GridOptions<R>['rowOrder'];
    zone?: string | undefined;
    calendar?: GridOptions<R>['calendar'];
    locale?: string | undefined;
    hourCycle?: GridOptions<R>['hourCycle'];
    calendarSystem?: string | undefined;
    timeEditorMessages?: GridOptions<R>['timeEditorMessages'];
    dateGrid?: GridOptions<R>['dateGrid'];
    segmentedInput?: GridOptions<R>['segmentedInput'];
    weekStart?: number | undefined;
    messages?: Partial<GridMessages> | undefined;
    icons?: GridOptions<R>['icons'];
    editors?: Readonly<Record<string, GridEditor>> | undefined;
    readonly focusChange: EventEmitter<GridFocus>;
    readonly columnStateChange: EventEmitter<ColumnState>;
    readonly selectionChange: EventEmitter<GridSelection | GridQuerySelection>;
    readonly open: EventEmitter<OpenInfo<R>>;
    readonly menu: EventEmitter<MenuInfo<R>>;
    readonly pasted: EventEmitter<PasteResult>;
    readonly openDetailsChange: EventEmitter<readonly Id[]>;
    readonly selectionSummaryChange: EventEmitter<SelectionSummary | null>;
    readonly pageChange: EventEmitter<GridPageInfo>;
    readonly rowsChange: EventEmitter<DerivedRows>;
    readonly queryChange: EventEmitter<RowQuery<R>>;
    cells?: QueryList<GridCell<R>>;
    detail?: GridDetail<R>;
    engine: GridEngine<R> | null;
    private readonly host;
    private readonly browser;
    private readonly filled;
    private readonly appRef;
    private readonly injector;
    ngAfterViewInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    private create;
    private columnsOf;
}

export declare class GridCell<R = unknown> {
    column: string;
    readonly template: TemplateRef<GridCellContext<R>>;
}

export interface GridCellContext<R> {
    readonly $implicit: Scalar;
    readonly value: Scalar;
    readonly record: R;
    readonly column: ColumnDef<R>;
}

export declare class GridDetail<R = unknown> {
    readonly template: TemplateRef<GridDetailContext<R>>;
}

export interface GridDetailContext<R> extends RowDetailContext<R> {
    readonly $implicit: R;
}

export interface GridEditor {
    readonly component: Type<unknown>;
    readonly ownsKey?: (e: KeyboardEvent) => boolean;
    readonly ownsFocus?: (el: Element) => boolean;
}

export declare class Kanban<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
    firstView?: KanbanFirstView<R> | undefined;
    store: Store<R>;
    column: KanbanOptions<R>['column'];
    columns: readonly KanbanColumn[];
    lane?: KanbanOptions<R>['lane'];
    lanes?: readonly KanbanLane[] | undefined;
    rank: KanbanOptions<R>['rank'];
    filter?: ((record: R) => boolean) | undefined;
    sort?: KanbanOptions<R>['sort'];
    cardHeight: KanbanOptions<R>['cardHeight'];
    laneHeight?: number | undefined;
    columnWidth?: number | undefined;
    label?: string | undefined;
    messages?: KanbanOptions<R>['messages'];
    icons?: KanbanOptions<R>['icons'];
    fields?: KanbanOptions<R>['fields'];
    zone?: string | undefined;
    calendar?: KanbanOptions<R>['calendar'];
    timeEditorMessages?: KanbanOptions<R>['timeEditorMessages'];
    dateGrid?: KanbanOptions<R>['dateGrid'];
    segmentedInput?: KanbanOptions<R>['segmentedInput'];
    weekStart?: number | undefined;
    cardDate?: KanbanOptions<R>['cardDate'];
    cardEnd?: KanbanOptions<R>['cardEnd'];
    overdue?: KanbanOptions<R>['overdue'];
    readOnly?: KanbanOptions<R>['readOnly'];
    canDrop?: KanbanOptions<R>['canDrop'];
    columnEdit?: KanbanOptions<R>['columnEdit'];
    canChangeColumn?: KanbanOptions<R>['canChangeColumn'];
    now?: KanbanOptions<R>['now'];
    locale?: string | undefined;
    hourCycle?: KanbanOptions<R>['hourCycle'];
    calendarSystem?: string | undefined;
    relations?: KanbanOptions<R>['relations'];
    editor?: Type<unknown> | undefined;
    selection?: readonly Id[] | undefined;
    collapsed?: KanbanOptions<R>['collapsed'];
    readonly selectionChange: EventEmitter<KanbanEvents['selectionChange']>;
    readonly focusChange: EventEmitter<KanbanEvents['focusChange']>;
    readonly dragStart: EventEmitter<KanbanEvents['dragStart']>;
    readonly dragCancel: EventEmitter<KanbanEvents['dragCancel']>;
    readonly move: EventEmitter<KanbanEvents['move']>;
    readonly moveRefused: EventEmitter<KanbanEvents['moveRefused']>;
    readonly collapsedChange: EventEmitter<KanbanEvents['collapsedChange']>;
    readonly columnChange: EventEmitter<KanbanEvents['columnChange']>;
    readonly open: EventEmitter<OpenInfo<R>>;
    readonly menu: EventEmitter<MenuInfo<R>>;
    card?: KanbanCard<R>;
    engine: KanbanEngine<R> | null;
    private readonly host;
    private readonly browser;
    private readonly filled;
    private readonly appRef;
    private readonly injector;
    ngAfterViewInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    private create;
}

export declare class KanbanCard<R = unknown> {
    readonly template: TemplateRef<KanbanCardContext<R>>;
}

export interface KanbanCardContext<R> {
    readonly $implicit: R;
    readonly record: R;
    readonly index: number;
}

export declare class Language {
    readonly pack: import("@angular/core").InputSignal<import("@flowact/locales").LanguageTexts | undefined>;
    readonly locale: import("@angular/core").InputSignal<string | undefined>;
    private readonly around;
    readonly current: Signal<LanguageState>;
    constructor();
}

export declare class PivotPanel<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
    columns: readonly ColumnDef<R>[];
    pivot: GridPivot;
    columnState?: ColumnState | undefined;
    locale?: string | undefined;
    calendarSystem?: string | undefined;
    moreValues?: boolean | undefined;
    topMembers?: PivotPanelOptions<R>['topMembers'];
    calculatedColumns?: GridOptions<R>['calculatedColumns'];
    messages?: Partial<PivotPanelMessages> | undefined;
    icons?: PivotPanelOptions<R>['icons'];
    readonly pivotChange: EventEmitter<GridPivot>;
    readonly columnStateChange: EventEmitter<ColumnState>;
    engine: PivotPanelEngine<R> | null;
    private readonly host;
    private readonly browser;
    private readonly filled;
    ngAfterViewInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    private create;
}

export declare class Plot<R = unknown> implements AfterViewInit, OnChanges, OnDestroy {
    series: PlotOptions<R>['series'];
    dataset?: PlotOptions<R>['dataset'];
    x?: PlotOptions<R>['x'];
    y?: PlotOptions<R>['y'];
    rotation?: PlotOptions<R>['rotation'];
    radius?: PlotOptions<R>['radius'];
    label?: string | undefined;
    locale?: string | undefined;
    messages?: PlotOptions<R>['messages'];
    partMessages?: PlotOptions<R>['partMessages'];
    icons?: PlotOptions<R>['icons'];
    loading?: boolean | undefined;
    legend?: boolean | PlotLegend | undefined;
    overlay?: PlotOptions<R>['overlay'];
    hidden?: PlotOptions<R>['hidden'];
    readonly hiddenChange: EventEmitter<readonly (string | PlotItem)[]>;
    readonly legendClick: EventEmitter<PlotLegendClick>;
    references?: PlotOptions<R>['references'];
    toolbar?: PlotOptions<R>['toolbar'];
    renderer?: PlotOptions<R>['renderer'];
    zoom?: PlotOptions<R>['zoom'];
    zoomed?: PlotOptions<R>['zoomed'];
    readonly zoomedChanged: EventEmitter<Parameters<NonNullable<PlotOptions<R>['onZoomChange']>>[0]>;
    readonly brushed: EventEmitter<Parameters<NonNullable<PlotOptions<R>['onBrush']>>[0]>;
    highlight?: PlotOptions<R>['highlight'];
    highlighted?: PlotItem | null | undefined;
    readonly highlightChange: EventEmitter<PlotItem | null>;
    animation?: PlotOptions<R>['animation'];
    tooltip?: PlotOptions<R>['tooltip'];
    tooltipItem?: PlotItem | null | undefined;
    cursor?: PlotOptions<R>['cursor'];
    drill?: PlotOptions<R>['drill'];
    drilled?: PlotOptions<R>['drilled'];
    readonly drilledChange: EventEmitter<Parameters<NonNullable<PlotOptions<R>['onDrillChange']>>[0]>;
    readonly tooltipItemChange: EventEmitter<PlotItem | null>;
    readonly press: EventEmitter<Parameters<NonNullable<PlotOptions<R>['onPress']>>[0]>;
    readonly menu: EventEmitter<Parameters<NonNullable<PlotOptions<R>['onMenu']>>[0]>;
    tooltipTemplate?: PlotTooltip;
    engine: PlotEngine<R> | null;
    private readonly host;
    private readonly browser;
    private readonly filled;
    private readonly appRef;
    private tip;
    ngAfterViewInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    private make;
}

export declare class PlotTooltip {
    readonly template: TemplateRef<PlotTooltipContext>;
}

export interface PlotTooltipContext extends TooltipContext {
    readonly $implicit: TooltipContext;
}

export declare class RecurrenceEditor extends EditorHost<RecurrenceValue, RecurrenceEngine> {
    value: RecurrenceValue;
    label: string;
    start: RecurrenceEditorOptions['start'];
    zone?: string | undefined;
    floating?: RecurrenceEditorOptions['floating'];
    calendar?: RecurrenceEditorOptions['calendar'];
    dateGrid?: RecurrenceEditorOptions['dateGrid'];
    segmentedInput?: RecurrenceEditorOptions['segmentedInput'];
    locale?: string | undefined;
    calendarSystem?: string | undefined;
    weekStart?: number | undefined;
    readOnly?: boolean | undefined;
    messages?: RecurrenceEditorOptions['messages'] | undefined;
    icons?: RecurrenceEditorOptions['icons'];
    private readonly filled;
    protected make(value: RecurrenceValue, onChange: (value: RecurrenceValue) => void): RecurrenceEngine;
}

export declare class Scheduler<R = unknown, U = unknown> implements AfterViewInit, OnChanges, OnDestroy {
    firstView?: boolean | FirstViewOptions | undefined;
    store: Store<R>;
    fields: EventFields<R>;
    writer: EventWriter<R>;
    title: (record: R) => string;
    create?: SchedulerOptions<R, U>['create'];
    view?: SchedulerView | undefined;
    views?: SchedulerOptions<R, U>['views'];
    date?: SchedulerOptions<R, U>['date'];
    weekStart?: SchedulerOptions<R, U>['weekStart'];
    hiddenWeekdays?: SchedulerOptions<R, U>['hiddenWeekdays'];
    period?: SchedulerOptions<R, U>['period'];
    resourcePeriod?: SchedulerOptions<R, U>['resourcePeriod'];
    unitsPeriod?: SchedulerOptions<R, U>['unitsPeriod'];
    zone?: string | undefined;
    now?: SchedulerOptions<R, U>['now'];
    snapMinutes?: number | undefined;
    hourHeight?: number | undefined;
    minEventWidth?: number | undefined;
    scrollHour?: number | undefined;
    hours?: SchedulerOptions<R, U>['hours'];
    narrow?: SchedulerOptions<R, U>['narrow'];
    calendar?: SchedulerOptions<R, U>['calendar'];
    blocked?: SchedulerOptions<R, U>['blocked'];
    readOnly?: SchedulerOptions<R, U>['readOnly'];
    canDrop?: SchedulerOptions<R, U>['canDrop'];
    canLink?: SchedulerOptions<R, U>['canLink'];
    dropIn?: SchedulerOptions<R, U>['dropIn'];
    maxLanes?: number | undefined;
    maxAllDayLanes?: number | undefined;
    agendaDays?: number | undefined;
    monthWeeks?: number | undefined;
    turnAtEdge?: SchedulerOptions<R, U>['turnAtEdge'];
    gridView?: SchedulerOptions<R, U>['gridView'];
    monthList?: SchedulerOptions<R, U>['monthList'];
    monthScroll?: SchedulerOptions<R, U>['monthScroll'];
    links?: SchedulerOptions<R, U>['links'];
    locale?: string | undefined;
    hourCycle?: SchedulerOptions<R, U>['hourCycle'];
    calendarSystem?: string | undefined;
    toolbar?: boolean | undefined;
    label?: string | undefined;
    messages?: SchedulerOptions<R, U>['messages'];
    icons?: SchedulerOptions<R, U>['icons'];
    timeEditorMessages?: SchedulerOptions<R, U>['timeEditorMessages'];
    dateGrid?: SchedulerOptions<R, U>['dateGrid'];
    segmentedInput?: SchedulerOptions<R, U>['segmentedInput'];
    resources?: SchedulerOptions<R, U>['resources'];
    collapsed?: SchedulerOptions<R, U>['collapsed'];
    groups?: SchedulerOptions<R, U>['groups'];
    member?: SchedulerOptions<R, U>['member'];
    filter?: SchedulerOptions<R, U>['filter'];
    connection?: SchedulerOptions<R, U>['connection'];
    selection?: readonly Id[] | undefined;
    editor?: Type<unknown> | undefined;
    editorFactory?: EventEditorFactory<R> | undefined;
    readonly viewChange: EventEmitter<SchedulerView>;
    readonly dateChange: EventEmitter<ReturnType<SchedulerEngine['getDate']>>;
    readonly selectionChange: EventEmitter<SelectionChange>;
    readonly linkSelectionChange: EventEmitter<{
        readonly ids: readonly string[];
    }>;
    readonly collapsedChange: EventEmitter<CollapsedRows>;
    readonly open: EventEmitter<OpenInfo<R>>;
    readonly menu: EventEmitter<MenuInfo<R>>;
    event?: SchedulerEvent<R>;
    resource?: SchedulerResource<U>;
    tooltip?: SchedulerTooltip<R>;
    engine: SchedulerEngine<R> | null;
    private readonly host;
    private readonly browser;
    private readonly filled;
    private readonly appRef;
    private readonly injector;
    ngAfterViewInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    private make;
}

export declare class SchedulerEvent<R = unknown> {
    readonly template: TemplateRef<SchedulerEventContext<R>>;
}

export interface SchedulerEventContext<R> extends EventContentContext<R> {
    readonly $implicit: R;
}

export declare class SchedulerResource<U = unknown> {
    readonly template: TemplateRef<SchedulerResourceTemplateContext<U>>;
}

export interface SchedulerResourceTemplateContext<U> extends SchedulerResourceContext<U> {
    readonly $implicit: U;
}

export declare class SchedulerTooltip<R = unknown> {
    readonly template: TemplateRef<SchedulerTooltipTemplateContext<R>>;
}

export interface SchedulerTooltipTemplateContext<R> extends SchedulerTooltipContext<R> {
    readonly $implicit: R;
}

export declare class TimeEditor extends EditorHost<TimeEditorOptions['value'], TimeEngine> {
    value: TimeEditorOptions['value'];
    label: string;
    dateOnly?: boolean | undefined;
    zone?: string | undefined;
    recordZone?: string | undefined;
    readOnly?: boolean | undefined;
    step?: number | undefined;
    picker?: TimeEditorOptions['picker'];
    dateGrid?: TimeEditorOptions['dateGrid'];
    segmentedInput?: TimeEditorOptions['segmentedInput'];
    decorate?: TimeEditorOptions['decorate'];
    shortcuts?: TimeEditorOptions['shortcuts'];
    floating?: TimeEditorOptions['floating'];
    calendar?: TimeEditorOptions['calendar'];
    locale?: string | undefined;
    hourCycle?: TimeEditorOptions['hourCycle'];
    calendarSystem?: string | undefined;
    weekStart?: number | undefined;
    weekNumbering?: TimeEditorOptions['weekNumbering'];
    messages?: TimeEditorOptions['messages'] | undefined;
    icons?: TimeEditorOptions['icons'];
    private readonly filled;
    protected make(value: TimeEditorOptions['value'], onChange: (value: TimeEditorOptions['value']) => void): TimeEngine;
}

export declare class TimeRangeEditor extends EditorHost<TimeRange, RangeEngine> {
    value: TimeRange;
    label: string;
    dateOnly?: boolean | undefined;
    zone?: string | undefined;
    recordZone?: TimeRangeEditorOptions['recordZone'];
    readOnly?: boolean | undefined;
    step?: number | undefined;
    picker?: TimeEditorOptions['picker'];
    dateGrid?: TimeEditorOptions['dateGrid'];
    segmentedInput?: TimeEditorOptions['segmentedInput'];
    decorate?: TimeEditorOptions['decorate'];
    months?: number | undefined;
    shortcuts?: TimeRangeEditorOptions['shortcuts'];
    floating?: TimeRangeEditorOptions['floating'];
    calendar?: TimeEditorOptions['calendar'];
    locale?: string | undefined;
    hourCycle?: TimeEditorOptions['hourCycle'];
    calendarSystem?: string | undefined;
    weekStart?: number | undefined;
    weekNumbering?: TimeEditorOptions['weekNumbering'];
    messages?: TimeEditorOptions['messages'] | undefined;
    icons?: TimeRangeEditorOptions['icons'];
    private readonly filled;
    protected make(value: TimeRange, onChange: (value: TimeRange) => void): RangeEngine;
}

export declare class TimelineView<R = unknown, L = unknown, P = unknown> implements AfterViewInit, OnChanges, OnDestroy {
    firstView?: boolean | FirstViewOptions | undefined;
    store: Store<R>;
    fields: TimelineViewOptions<R, L, P>['fields'];
    title: (record: R) => string;
    lanes: TimelineViewOptions<R, L, P>['lanes'];
    periods?: TimelineViewOptions<R, L, P>['periods'];
    preset?: TimelinePreset | undefined;
    date?: TimelineViewOptions<R, L, P>['date'];
    scaleText?: TimelineViewOptions<R, L, P>['scaleText'];
    fiscalYearStart?: number | undefined;
    weekStart?: number | undefined;
    zone?: string | undefined;
    now?: TimelineViewOptions<R, L, P>['now'];
    calendar?: TimelineViewOptions<R, L, P>['calendar'];
    hideNonWorking?: boolean | undefined;
    load?: TimelineViewOptions<R, L, P>['load'];
    maxStack?: number | undefined;
    defaultDuration?: TimelineViewOptions<R, L, P>['defaultDuration'];
    itemColor?: TimelineViewOptions<R, L, P>['itemColor'];
    readOnly?: TimelineViewOptions<R, L, P>['readOnly'];
    canDrop?: TimelineViewOptions<R, L, P>['canDrop'];
    dropIn?: TimelineViewOptions<R, L, P>['dropIn'];
    filter?: TimelineViewOptions<R, L, P>['filter'];
    undated?: boolean | undefined;
    connection?: TimelineViewOptions<R, L, P>['connection'];
    locale?: string | undefined;
    hourCycle?: TimelineViewOptions<R, L, P>['hourCycle'];
    calendarSystem?: string | undefined;
    toolbar?: boolean | undefined;
    label?: string | undefined;
    messages?: TimelineViewOptions<R, L, P>['messages'];
    timeEditorMessages?: TimelineViewOptions<R, L, P>['timeEditorMessages'];
    dateGrid?: TimelineViewOptions<R, L, P>['dateGrid'];
    segmentedInput?: TimelineViewOptions<R, L, P>['segmentedInput'];
    icons?: TimelineViewOptions<R, L, P>['icons'];
    selection?: readonly Id[] | undefined;
    readonly presetChange: EventEmitter<TimelinePreset>;
    readonly dateChange: EventEmitter<ReturnType<TimelineEngine['getDate']>>;
    readonly selectionChange: EventEmitter<SelectionChange>;
    readonly open: EventEmitter<OpenInfo<R>>;
    readonly menu: EventEmitter<MenuInfo<R>>;
    item?: TimelineViewItem<R>;
    tooltip?: TimelineViewTooltip<R>;
    engine: TimelineEngine<R> | null;
    private readonly host;
    private readonly browser;
    private readonly filled;
    private readonly appRef;
    ngAfterViewInit(): void;
    ngOnChanges(changes: SimpleChanges): void;
    ngOnDestroy(): void;
    private make;
}

export declare class TimelineViewItem<R = unknown> {
    readonly template: TemplateRef<TimelineViewItemContext<R>>;
}

export interface TimelineViewItemContext<R> extends ItemContentContext<R> {
    readonly $implicit: R;
}

export declare class TimelineViewTooltip<R = unknown> {
    readonly template: TemplateRef<TimelineViewTooltipTemplateContext<R>>;
}

export interface TimelineViewTooltipTemplateContext<R> extends TimelineViewTooltipContext<R> {
    readonly $implicit: R;
}

export declare class WorkCalendarEditor extends EditorHost<CalendarSpec, WorkCalendarEngine> {
    value: CalendarSpec;
    label: string;
    readOnly?: boolean | undefined;
    locale?: string | undefined;
    hourCycle?: WorkCalendarEditorOptions['hourCycle'];
    calendarSystem?: string | undefined;
    weekStart?: number | undefined;
    weekNumbering?: WorkCalendarEditorOptions['weekNumbering'];
    dateGrid?: WorkCalendarEditorOptions['dateGrid'];
    segmentedInput?: WorkCalendarEditorOptions['segmentedInput'];
    icons?: WorkCalendarEditorOptions['icons'];
    messages?: WorkCalendarEditorOptions['messages'] | undefined;
    protected differs(value: CalendarSpec, was: CalendarSpec): boolean;
    private readonly filled;
    protected make(value: CalendarSpec, onChange: (value: CalendarSpec) => void): WorkCalendarEngine;
}
```
