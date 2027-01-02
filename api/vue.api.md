# @flowact/vue API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export declare const Chart: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    data: {
        type: PropType<Options["data"]>;
        required: true;
    };
    zone: {
        type: StringConstructor;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<Options["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    weekStart: {
        type: NumberConstructor;
    };
    label: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Options["messages"]>;
    };
    icons: {
        type: PropType<Options["icons"]>;
    };
    now: {
        type: PropType<Options["now"]>;
    };
    today: {
        type: BooleanConstructor;
        default: undefined;
    };
    areas: {
        type: PropType<Options["areas"]>;
    };
    rangeButtons: {
        type: PropType<Options["rangeButtons"]>;
    };
    zoom: {
        type: BooleanConstructor;
    };
    brush: {
        type: BooleanConstructor;
    };
}>, {
    engine: import("vue").ShallowRef<ChartEngine<any> | null, ChartEngine<any> | null>;
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    brush: (_: Parameters<NonNullable<Options["onBrush"]>>[0]) => true;
    press: (_: Parameters<NonNullable<Options["onPress"]>>[0]) => true;
    menu: (_: Parameters<NonNullable<Options["onMenu"]>>[0]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    data: {
        type: PropType<Options["data"]>;
        required: true;
    };
    zone: {
        type: StringConstructor;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<Options["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    weekStart: {
        type: NumberConstructor;
    };
    label: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Options["messages"]>;
    };
    icons: {
        type: PropType<Options["icons"]>;
    };
    now: {
        type: PropType<Options["now"]>;
    };
    today: {
        type: BooleanConstructor;
        default: undefined;
    };
    areas: {
        type: PropType<Options["areas"]>;
    };
    rangeButtons: {
        type: PropType<Options["rangeButtons"]>;
    };
    zoom: {
        type: BooleanConstructor;
    };
    brush: {
        type: BooleanConstructor;
    };
}>> & Readonly<{
    onMenu?: (_: import("@flowact/chart").MarkMenuInfo<any>) => any;
    onBrush?: (_: import("@flowact/recurrence").WallRange | null) => any;
    onPress?: (_: import("@flowact/chart").PressInfo<any>) => any;
}>, {
    zoom: boolean;
    today: boolean;
    brush: boolean;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const ColumnPanel: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    columns: {
        type: PropType<readonly ColumnDef<AnyRecord>[]>;
        required: true;
    };
    columnState: {
        type: PropType<ColumnState>;
    };
    firstState: {
        type: PropType<ColumnState>;
    };
    messages: {
        type: PropType<Partial<ColumnPanelMessages>>;
    };
    icons: {
        type: PropType<IconMap>;
    };
}>, {
    engine: import("vue").ShallowRef<ColumnPanelEngine<any> | null, ColumnPanelEngine<any> | null>;
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    columnStateChange: (_: ColumnState) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    columns: {
        type: PropType<readonly ColumnDef<AnyRecord>[]>;
        required: true;
    };
    columnState: {
        type: PropType<ColumnState>;
    };
    firstState: {
        type: PropType<ColumnState>;
    };
    messages: {
        type: PropType<Partial<ColumnPanelMessages>>;
    };
    icons: {
        type: PropType<IconMap>;
    };
}>> & Readonly<{
    onColumnStateChange?: (_: ColumnState) => any;
}>, {}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const DurationEditor: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<DurationEditorOptions["value"]>;
        required: true;
    };
    label: {
        readonly type: StringConstructor;
        readonly required: true;
    };
    basis: {
        type: PropType<DurationEditorOptions["basis"]>;
        required: true;
    };
    hoursPerDay: {
        type: NumberConstructor;
    };
    daysPerWeek: {
        type: NumberConstructor;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    messages: {
        type: PropType<Partial<TimeEditorMessages>>;
    };
}>, {
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    engine: import("vue").ShallowRef<Engine | null, Engine | null>;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_: DurationEditorOptions["value"]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<DurationEditorOptions["value"]>;
        required: true;
    };
    label: {
        readonly type: StringConstructor;
        readonly required: true;
    };
    basis: {
        type: PropType<DurationEditorOptions["basis"]>;
        required: true;
    };
    hoursPerDay: {
        type: NumberConstructor;
    };
    daysPerWeek: {
        type: NumberConstructor;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    messages: {
        type: PropType<Partial<TimeEditorMessages>>;
    };
}>> & Readonly<{
    "onUpdate:modelValue"?: (_: number | null) => any;
}>, {
    readOnly: boolean | undefined;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const FilterPanel: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    columns: {
        type: PropType<readonly ColumnDef<AnyRecord>[]>;
        required: true;
    };
    where: {
        type: PropType<FilterNode>;
    };
    support: {
        type: PropType<QuerySupport>;
    };
    apply: {
        type: BooleanConstructor;
    };
    locale: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Partial<FilterPanelMessages>>;
    };
    icons: {
        type: PropType<IconMap>;
    };
}>, {
    engine: import("vue").ShallowRef<FilterPanelEngine<any> | null, FilterPanelEngine<any> | null>;
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    whereChange: (_: FilterNode | undefined) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    columns: {
        type: PropType<readonly ColumnDef<AnyRecord>[]>;
        required: true;
    };
    where: {
        type: PropType<FilterNode>;
    };
    support: {
        type: PropType<QuerySupport>;
    };
    apply: {
        type: BooleanConstructor;
    };
    locale: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Partial<FilterPanelMessages>>;
    };
    icons: {
        type: PropType<IconMap>;
    };
}>> & Readonly<{
    onWhereChange?: (_: FilterNode | undefined) => any;
}>, {
    apply: boolean;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Gantt: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    firstView: {
        type: PropType<boolean | FirstViewOptions>;
    };
    store: {
        type: PropType<Store<AnyRecord>>;
        required: true;
    };
    fields: {
        type: PropType<GanttFields<AnyRecord>>;
        required: true;
    };
    calendar: {
        type: PropType<Options["calendar"]>;
        required: true;
    };
    calendars: {
        type: PropType<Options["calendars"]>;
    };
    columns: {
        type: PropType<readonly ColumnDef<AnyRecord>[]>;
        required: true;
    };
    treeColumn: {
        type: StringConstructor;
    };
    headerFilters: {
        type: BooleanConstructor;
    };
    columnState: {
        type: PropType<ColumnState>;
    };
    calculatedColumns: {
        type: PropType<Options["calculatedColumns"]>;
    };
    bands: {
        type: PropType<Options["bands"]>;
    };
    selection: {
        type: PropType<readonly Id[]>;
    };
    collapsed: {
        type: PropType<CollapsedRows>;
    };
    label: {
        type: StringConstructor;
    };
    rowHeight: {
        type: NumberConstructor;
    };
    zoom: {
        type: StringConstructor;
    };
    zoomLevels: {
        type: PropType<Options["zoomLevels"]>;
    };
    scaleText: {
        type: PropType<Options["scaleText"]>;
    };
    fiscalYearStart: {
        type: NumberConstructor;
    };
    weekStart: {
        type: NumberConstructor;
    };
    dateGrid: {
        type: PropType<Options["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<Options["segmentedInput"]>;
    };
    hideNonWorking: {
        type: BooleanConstructor;
    };
    progressLine: {
        type: BooleanConstructor;
    };
    statusDates: {
        type: PropType<Options["statusDates"]>;
    };
    rowShading: {
        type: BooleanConstructor;
    };
    stickyParents: {
        type: BooleanConstructor;
    };
    linkSelection: {
        type: BooleanConstructor;
    };
    loadSelection: {
        type: BooleanConstructor;
    };
    timeRange: {
        type: PropType<Options["timeRange"]>;
    };
    decimalDuration: {
        type: PropType<Options["decimalDuration"]>;
    };
    workDay: {
        type: PropType<Options["workDay"]>;
    };
    gridWidth: {
        type: NumberConstructor;
    };
    critical: {
        type: PropType<Options["critical"]>;
    };
    slack: {
        type: BooleanConstructor;
    };
    constraints: {
        type: BooleanConstructor;
    };
    unloaded: {
        type: PropType<Options["unloaded"]>;
    };
    conflictChoices: {
        type: BooleanConstructor;
    };
    project: {
        type: PropType<Options["project"]>;
    };
    now: {
        type: PropType<Options["now"]>;
    };
    today: {
        type: BooleanConstructor;
        default: undefined;
    };
    statusDate: {
        type: PropType<Options["statusDate"]>;
    };
    markers: {
        type: PropType<Options["markers"]>;
    };
    layers: {
        type: PropType<Options["layers"]>;
    };
    alternative: {
        type: PropType<Options["alternative"]>;
    };
    baselines: {
        type: PropType<Options["baselines"]>;
    };
    zone: {
        type: StringConstructor;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<Options["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Partial<GanttMessages>>;
    };
    icons: {
        type: PropType<Options["icons"]>;
    };
    gridMessages: {
        type: PropType<Options["gridMessages"]>;
    };
    timeEditorMessages: {
        type: PropType<Options["timeEditorMessages"]>;
    };
    readOnly: {
        type: PropType<Options["readOnly"]>;
    };
    canDrop: {
        type: PropType<Options["canDrop"]>;
    };
    dropIn: {
        type: PropType<Options["dropIn"]>;
    };
    scheduler: {
        type: PropType<GanttPreviewer<AnyRecord>>;
    };
    summaryDates: {
        type: PropType<Options["summaryDates"]>;
    };
    groupBy: {
        type: PropType<Options["groupBy"]>;
    };
    resources: {
        type: PropType<Options["resources"]>;
    };
    inheritCalendar: {
        type: BooleanConstructor;
    };
    defaultDuration: {
        type: NumberConstructor;
    };
    create: {
        type: PropType<Options["create"]>;
    };
    editor: {
        type: PropType<Options["editor"]>;
    };
    barJumps: {
        type: PropType<Options["barJumps"]>;
    };
    stickyContent: {
        type: BooleanConstructor;
    };
    overview: {
        type: PropType<Options["overview"]>;
    };
    totals: {
        type: PropType<Options["totals"]>;
    };
    clipboard: {
        type: PropType<Options["clipboard"]>;
    };
    createCopy: {
        type: PropType<Options["createCopy"]>;
    };
    connection: {
        type: PropType<Options["connection"]>;
    };
    barColor: {
        type: PropType<Options["barColor"]>;
    };
}>, {
    filled: Options;
    engine: import("vue").ShallowRef<GanttEngine<any> | null, GanttEngine<any> | null>;
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    cells: import("./teleports.ts").Teleports;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    columnStateChange: (_: ColumnState) => true;
    zoomChange: (_: string) => true;
    selectionChange: (_: SelectionChange) => true;
    collapsedChange: (_: CollapsedRows) => true;
    linkSelectionChange: (_: SelectionChange) => true;
    loadSelectionChange: (_: LoadSelection | null) => true;
    open: (_: OpenInfo<AnyRecord>) => true;
    menu: (_: MenuInfo<AnyRecord>) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    firstView: {
        type: PropType<boolean | FirstViewOptions>;
    };
    store: {
        type: PropType<Store<AnyRecord>>;
        required: true;
    };
    fields: {
        type: PropType<GanttFields<AnyRecord>>;
        required: true;
    };
    calendar: {
        type: PropType<Options["calendar"]>;
        required: true;
    };
    calendars: {
        type: PropType<Options["calendars"]>;
    };
    columns: {
        type: PropType<readonly ColumnDef<AnyRecord>[]>;
        required: true;
    };
    treeColumn: {
        type: StringConstructor;
    };
    headerFilters: {
        type: BooleanConstructor;
    };
    columnState: {
        type: PropType<ColumnState>;
    };
    calculatedColumns: {
        type: PropType<Options["calculatedColumns"]>;
    };
    bands: {
        type: PropType<Options["bands"]>;
    };
    selection: {
        type: PropType<readonly Id[]>;
    };
    collapsed: {
        type: PropType<CollapsedRows>;
    };
    label: {
        type: StringConstructor;
    };
    rowHeight: {
        type: NumberConstructor;
    };
    zoom: {
        type: StringConstructor;
    };
    zoomLevels: {
        type: PropType<Options["zoomLevels"]>;
    };
    scaleText: {
        type: PropType<Options["scaleText"]>;
    };
    fiscalYearStart: {
        type: NumberConstructor;
    };
    weekStart: {
        type: NumberConstructor;
    };
    dateGrid: {
        type: PropType<Options["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<Options["segmentedInput"]>;
    };
    hideNonWorking: {
        type: BooleanConstructor;
    };
    progressLine: {
        type: BooleanConstructor;
    };
    statusDates: {
        type: PropType<Options["statusDates"]>;
    };
    rowShading: {
        type: BooleanConstructor;
    };
    stickyParents: {
        type: BooleanConstructor;
    };
    linkSelection: {
        type: BooleanConstructor;
    };
    loadSelection: {
        type: BooleanConstructor;
    };
    timeRange: {
        type: PropType<Options["timeRange"]>;
    };
    decimalDuration: {
        type: PropType<Options["decimalDuration"]>;
    };
    workDay: {
        type: PropType<Options["workDay"]>;
    };
    gridWidth: {
        type: NumberConstructor;
    };
    critical: {
        type: PropType<Options["critical"]>;
    };
    slack: {
        type: BooleanConstructor;
    };
    constraints: {
        type: BooleanConstructor;
    };
    unloaded: {
        type: PropType<Options["unloaded"]>;
    };
    conflictChoices: {
        type: BooleanConstructor;
    };
    project: {
        type: PropType<Options["project"]>;
    };
    now: {
        type: PropType<Options["now"]>;
    };
    today: {
        type: BooleanConstructor;
        default: undefined;
    };
    statusDate: {
        type: PropType<Options["statusDate"]>;
    };
    markers: {
        type: PropType<Options["markers"]>;
    };
    layers: {
        type: PropType<Options["layers"]>;
    };
    alternative: {
        type: PropType<Options["alternative"]>;
    };
    baselines: {
        type: PropType<Options["baselines"]>;
    };
    zone: {
        type: StringConstructor;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<Options["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Partial<GanttMessages>>;
    };
    icons: {
        type: PropType<Options["icons"]>;
    };
    gridMessages: {
        type: PropType<Options["gridMessages"]>;
    };
    timeEditorMessages: {
        type: PropType<Options["timeEditorMessages"]>;
    };
    readOnly: {
        type: PropType<Options["readOnly"]>;
    };
    canDrop: {
        type: PropType<Options["canDrop"]>;
    };
    dropIn: {
        type: PropType<Options["dropIn"]>;
    };
    scheduler: {
        type: PropType<GanttPreviewer<AnyRecord>>;
    };
    summaryDates: {
        type: PropType<Options["summaryDates"]>;
    };
    groupBy: {
        type: PropType<Options["groupBy"]>;
    };
    resources: {
        type: PropType<Options["resources"]>;
    };
    inheritCalendar: {
        type: BooleanConstructor;
    };
    defaultDuration: {
        type: NumberConstructor;
    };
    create: {
        type: PropType<Options["create"]>;
    };
    editor: {
        type: PropType<Options["editor"]>;
    };
    barJumps: {
        type: PropType<Options["barJumps"]>;
    };
    stickyContent: {
        type: BooleanConstructor;
    };
    overview: {
        type: PropType<Options["overview"]>;
    };
    totals: {
        type: PropType<Options["totals"]>;
    };
    clipboard: {
        type: PropType<Options["clipboard"]>;
    };
    createCopy: {
        type: PropType<Options["createCopy"]>;
    };
    connection: {
        type: PropType<Options["connection"]>;
    };
    barColor: {
        type: PropType<Options["barColor"]>;
    };
}>> & Readonly<{
    onOpen?: (_: OpenInfo<any>) => any;
    onMenu?: (_: MenuInfo<any>) => any;
    onSelectionChange?: (_: SelectionChange) => any;
    onCollapsedChange?: (_: CollapsedRows) => any;
    onColumnStateChange?: (_: ColumnState) => any;
    onZoomChange?: (_: string) => any;
    onLinkSelectionChange?: (_: SelectionChange) => any;
    onLoadSelectionChange?: (_: LoadSelection | null) => any;
}>, {
    slack: boolean;
    hideNonWorking: boolean;
    today: boolean;
    headerFilters: boolean;
    progressLine: boolean;
    constraints: boolean;
    conflictChoices: boolean;
    rowShading: boolean;
    linkSelection: boolean;
    loadSelection: boolean;
    inheritCalendar: boolean;
    stickyParents: boolean;
    stickyContent: boolean;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Graph: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    store: {
        type: PropType<Store<AnyRecord>>;
        required: true;
    };
    fields: {
        type: PropType<Options["fields"]>;
        required: true;
    };
    nodeSize: {
        type: PropType<Options["nodeSize"]>;
    };
    maxNodeSize: {
        type: PropType<Options["maxNodeSize"]>;
    };
    label: {
        type: StringConstructor;
    };
    fit: {
        type: BooleanConstructor;
    };
    readOnly: {
        type: PropType<Options["readOnly"]>;
    };
    locale: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Options["messages"]>;
    };
    icons: {
        type: PropType<Options["icons"]>;
    };
    kinds: {
        type: PropType<Options["kinds"]>;
    };
    marks: {
        type: PropType<Options["marks"]>;
    };
    edgeEditor: {
        type: PropType<Options["edgeEditor"]>;
    };
    nodeEditor: {
        type: PropType<Options["nodeEditor"]>;
    };
    palette: {
        type: PropType<Options["palette"]>;
    };
    nodeText: {
        type: PropType<Options["nodeText"]>;
    };
    undrawn: {
        type: PropType<Options["undrawn"]>;
    };
    container: {
        type: PropType<Options["container"]>;
    };
    layout: {
        type: PropType<Options["layout"]>;
    };
    edgeLabel: {
        type: PropType<Options["edgeLabel"]>;
    };
    minimap: {
        type: PropType<Options["minimap"]>;
    };
    resizeHandles: {
        type: PropType<Options["resizeHandles"]>;
    };
    ports: {
        type: PropType<Options["ports"]>;
    };
    minNodeSize: {
        type: PropType<Options["minNodeSize"]>;
    };
    canResize: {
        type: PropType<Options["canResize"]>;
    };
    history: {
        type: PropType<Options["history"]>;
    };
    removal: {
        type: PropType<Options["removal"]>;
    };
    canRemove: {
        type: PropType<Options["canRemove"]>;
    };
    clipboard: {
        type: PropType<Options["clipboard"]>;
    };
    reconnect: {
        type: PropType<Options["reconnect"]>;
    };
    snap: {
        type: PropType<Options["snap"]>;
    };
    nodeToolbar: {
        type: PropType<Options["nodeToolbar"]>;
    };
    insert: {
        type: PropType<Options["insert"]>;
    };
    animation: {
        type: PropType<Options["animation"]>;
    };
    canConnect: {
        type: PropType<Options["canConnect"]>;
    };
    selection: {
        type: PropType<readonly Id[]>;
    };
    collapsed: {
        type: PropType<CollapsedRows>;
    };
    boxSelection: {
        type: BooleanConstructor;
    };
    filter: {
        type: PropType<Options["filter"]>;
    };
    view: {
        type: PropType<GraphView>;
    };
}>, {
    engine: import("vue").ShallowRef<GraphEngine<any> | null, GraphEngine<any> | null>;
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    nodes: import("./teleports.ts").Teleports;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    selectionChange: (_: SelectionChange) => true;
    collapsedChange: (_: CollapsedRows) => true;
    viewChange: (_: GraphView) => true;
    open: (_: OpenInfo<AnyRecord>) => true;
    menu: (_: MenuInfo<AnyRecord>) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    store: {
        type: PropType<Store<AnyRecord>>;
        required: true;
    };
    fields: {
        type: PropType<Options["fields"]>;
        required: true;
    };
    nodeSize: {
        type: PropType<Options["nodeSize"]>;
    };
    maxNodeSize: {
        type: PropType<Options["maxNodeSize"]>;
    };
    label: {
        type: StringConstructor;
    };
    fit: {
        type: BooleanConstructor;
    };
    readOnly: {
        type: PropType<Options["readOnly"]>;
    };
    locale: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Options["messages"]>;
    };
    icons: {
        type: PropType<Options["icons"]>;
    };
    kinds: {
        type: PropType<Options["kinds"]>;
    };
    marks: {
        type: PropType<Options["marks"]>;
    };
    edgeEditor: {
        type: PropType<Options["edgeEditor"]>;
    };
    nodeEditor: {
        type: PropType<Options["nodeEditor"]>;
    };
    palette: {
        type: PropType<Options["palette"]>;
    };
    nodeText: {
        type: PropType<Options["nodeText"]>;
    };
    undrawn: {
        type: PropType<Options["undrawn"]>;
    };
    container: {
        type: PropType<Options["container"]>;
    };
    layout: {
        type: PropType<Options["layout"]>;
    };
    edgeLabel: {
        type: PropType<Options["edgeLabel"]>;
    };
    minimap: {
        type: PropType<Options["minimap"]>;
    };
    resizeHandles: {
        type: PropType<Options["resizeHandles"]>;
    };
    ports: {
        type: PropType<Options["ports"]>;
    };
    minNodeSize: {
        type: PropType<Options["minNodeSize"]>;
    };
    canResize: {
        type: PropType<Options["canResize"]>;
    };
    history: {
        type: PropType<Options["history"]>;
    };
    removal: {
        type: PropType<Options["removal"]>;
    };
    canRemove: {
        type: PropType<Options["canRemove"]>;
    };
    clipboard: {
        type: PropType<Options["clipboard"]>;
    };
    reconnect: {
        type: PropType<Options["reconnect"]>;
    };
    snap: {
        type: PropType<Options["snap"]>;
    };
    nodeToolbar: {
        type: PropType<Options["nodeToolbar"]>;
    };
    insert: {
        type: PropType<Options["insert"]>;
    };
    animation: {
        type: PropType<Options["animation"]>;
    };
    canConnect: {
        type: PropType<Options["canConnect"]>;
    };
    selection: {
        type: PropType<readonly Id[]>;
    };
    collapsed: {
        type: PropType<CollapsedRows>;
    };
    boxSelection: {
        type: BooleanConstructor;
    };
    filter: {
        type: PropType<Options["filter"]>;
    };
    view: {
        type: PropType<GraphView>;
    };
}>> & Readonly<{
    onOpen?: (_: OpenInfo<any>) => any;
    onMenu?: (_: MenuInfo<any>) => any;
    onSelectionChange?: (_: SelectionChange) => any;
    onCollapsedChange?: (_: CollapsedRows) => any;
    onViewChange?: (_: GraphView) => any;
}>, {
    fit: boolean;
    boxSelection: boolean;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Grid: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    firstView: {
        type: PropType<boolean | FirstViewOptions>;
    };
    source: {
        type: PropType<GridSource<AnyRecord>>;
        required: true;
    };
    connection: {
        type: PropType<Connection<AnyRecord>>;
    };
    support: {
        type: PropType<QuerySupport>;
    };
    pivot: {
        type: PropType<GridOptions<AnyRecord>["pivot"]>;
    };
    pivotResize: {
        type: BooleanConstructor;
    };
    pivotEngine: {
        type: PropType<GridOptions<AnyRecord>["pivotEngine"]>;
    };
    loadComputed: {
        type: PropType<GridOptions<AnyRecord>["loadComputed"]>;
    };
    view: {
        type: PropType<GridOptions<AnyRecord>["view"]>;
    };
    columns: {
        type: PropType<readonly ColumnDef<AnyRecord>[]>;
        required: true;
    };
    query: {
        type: PropType<RowQuery<AnyRecord>>;
    };
    rowHeight: {
        type: NumberConstructor;
    };
    headerWrap: {
        type: BooleanConstructor;
    };
    label: {
        type: StringConstructor;
    };
    treeColumn: {
        type: StringConstructor;
    };
    headerFilters: {
        type: BooleanConstructor;
    };
    rowClass: {
        type: PropType<GridOptions<AnyRecord>["rowClass"]>;
    };
    rowHeights: {
        type: PropType<GridOptions<AnyRecord>["rowHeights"]>;
    };
    search: {
        type: PropType<GridSearch>;
    };
    columnState: {
        type: PropType<ColumnState>;
    };
    rowSelection: {
        type: BooleanConstructor;
        default: undefined;
    };
    checkboxSelection: {
        type: BooleanConstructor;
    };
    cellSelection: {
        type: BooleanConstructor;
    };
    clipboard: {
        type: PropType<GridOptions<AnyRecord>["clipboard"]>;
    };
    selectionSummary: {
        type: BooleanConstructor;
    };
    selectAll: {
        type: PropType<NonNullable<GridOptions<AnyRecord>["selectAll"]>>;
    };
    selection: {
        type: PropType<GridOptions<AnyRecord>["selection"]>;
    };
    page: {
        type: PropType<GridOptions<AnyRecord>["page"]>;
    };
    openDetails: {
        type: PropType<GridOptions<AnyRecord>["openDetails"]>;
    };
    stickyGroups: {
        type: BooleanConstructor;
    };
    rowEditing: {
        type: BooleanConstructor;
    };
    rowNumbers: {
        type: BooleanConstructor;
    };
    flashChanges: {
        type: BooleanConstructor;
    };
    notes: {
        type: PropType<GridOptions<AnyRecord>["notes"]>;
    };
    calculatedColumns: {
        type: PropType<GridOptions<AnyRecord>["calculatedColumns"]>;
    };
    formatRules: {
        type: PropType<GridOptions<AnyRecord>["formatRules"]>;
    };
    bands: {
        type: PropType<GridOptions<AnyRecord>["bands"]>;
    };
    groupTotals: {
        type: PropType<GridOptions<AnyRecord>["groupTotals"]>;
    };
    autoHeight: {
        type: BooleanConstructor;
    };
    pinnedRows: {
        type: PropType<GridOptions<AnyRecord>["pinnedRows"]>;
    };
    rowOrder: {
        type: PropType<GridOptions<AnyRecord>["rowOrder"]>;
    };
    zone: {
        type: StringConstructor;
    };
    calendar: {
        type: PropType<GridOptions<AnyRecord>["calendar"]>;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<GridOptions<AnyRecord>["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    timeEditorMessages: {
        type: PropType<GridOptions<AnyRecord>["timeEditorMessages"]>;
    };
    dateGrid: {
        type: PropType<GridOptions<AnyRecord>["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<GridOptions<AnyRecord>["segmentedInput"]>;
    };
    weekStart: {
        type: NumberConstructor;
    };
    messages: {
        type: PropType<Partial<GridMessages>>;
    };
    icons: {
        type: PropType<IconMap>;
    };
    editors: {
        type: PropType<Readonly<Record<string, GridEditor>>>;
    };
}>, {
    filled: GridOptions<AnyRecord>;
    engine: import("vue").ShallowRef<GridEngine<any> | null, GridEngine<any> | null>;
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    teleports: Teleports;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    focusChange: (_: GridFocus) => true;
    columnStateChange: (_: ColumnState) => true;
    selectionChange: (_: GridSelection | GridQuerySelection) => true;
    open: (_: OpenInfo<AnyRecord>) => true;
    menu: (_: MenuInfo<AnyRecord>) => true;
    paste: (_: PasteResult) => true;
    selectionSummaryChange: (_: SelectionSummary | null) => true;
    pageChange: (_: GridPageInfo) => true;
    openDetailsChange: (_: readonly Id[]) => true;
    rowsChange: (_: DerivedRows) => true;
    queryChange: (_: RowQuery<AnyRecord>) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    firstView: {
        type: PropType<boolean | FirstViewOptions>;
    };
    source: {
        type: PropType<GridSource<AnyRecord>>;
        required: true;
    };
    connection: {
        type: PropType<Connection<AnyRecord>>;
    };
    support: {
        type: PropType<QuerySupport>;
    };
    pivot: {
        type: PropType<GridOptions<AnyRecord>["pivot"]>;
    };
    pivotResize: {
        type: BooleanConstructor;
    };
    pivotEngine: {
        type: PropType<GridOptions<AnyRecord>["pivotEngine"]>;
    };
    loadComputed: {
        type: PropType<GridOptions<AnyRecord>["loadComputed"]>;
    };
    view: {
        type: PropType<GridOptions<AnyRecord>["view"]>;
    };
    columns: {
        type: PropType<readonly ColumnDef<AnyRecord>[]>;
        required: true;
    };
    query: {
        type: PropType<RowQuery<AnyRecord>>;
    };
    rowHeight: {
        type: NumberConstructor;
    };
    headerWrap: {
        type: BooleanConstructor;
    };
    label: {
        type: StringConstructor;
    };
    treeColumn: {
        type: StringConstructor;
    };
    headerFilters: {
        type: BooleanConstructor;
    };
    rowClass: {
        type: PropType<GridOptions<AnyRecord>["rowClass"]>;
    };
    rowHeights: {
        type: PropType<GridOptions<AnyRecord>["rowHeights"]>;
    };
    search: {
        type: PropType<GridSearch>;
    };
    columnState: {
        type: PropType<ColumnState>;
    };
    rowSelection: {
        type: BooleanConstructor;
        default: undefined;
    };
    checkboxSelection: {
        type: BooleanConstructor;
    };
    cellSelection: {
        type: BooleanConstructor;
    };
    clipboard: {
        type: PropType<GridOptions<AnyRecord>["clipboard"]>;
    };
    selectionSummary: {
        type: BooleanConstructor;
    };
    selectAll: {
        type: PropType<NonNullable<GridOptions<AnyRecord>["selectAll"]>>;
    };
    selection: {
        type: PropType<GridOptions<AnyRecord>["selection"]>;
    };
    page: {
        type: PropType<GridOptions<AnyRecord>["page"]>;
    };
    openDetails: {
        type: PropType<GridOptions<AnyRecord>["openDetails"]>;
    };
    stickyGroups: {
        type: BooleanConstructor;
    };
    rowEditing: {
        type: BooleanConstructor;
    };
    rowNumbers: {
        type: BooleanConstructor;
    };
    flashChanges: {
        type: BooleanConstructor;
    };
    notes: {
        type: PropType<GridOptions<AnyRecord>["notes"]>;
    };
    calculatedColumns: {
        type: PropType<GridOptions<AnyRecord>["calculatedColumns"]>;
    };
    formatRules: {
        type: PropType<GridOptions<AnyRecord>["formatRules"]>;
    };
    bands: {
        type: PropType<GridOptions<AnyRecord>["bands"]>;
    };
    groupTotals: {
        type: PropType<GridOptions<AnyRecord>["groupTotals"]>;
    };
    autoHeight: {
        type: BooleanConstructor;
    };
    pinnedRows: {
        type: PropType<GridOptions<AnyRecord>["pinnedRows"]>;
    };
    rowOrder: {
        type: PropType<GridOptions<AnyRecord>["rowOrder"]>;
    };
    zone: {
        type: StringConstructor;
    };
    calendar: {
        type: PropType<GridOptions<AnyRecord>["calendar"]>;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<GridOptions<AnyRecord>["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    timeEditorMessages: {
        type: PropType<GridOptions<AnyRecord>["timeEditorMessages"]>;
    };
    dateGrid: {
        type: PropType<GridOptions<AnyRecord>["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<GridOptions<AnyRecord>["segmentedInput"]>;
    };
    weekStart: {
        type: NumberConstructor;
    };
    messages: {
        type: PropType<Partial<GridMessages>>;
    };
    icons: {
        type: PropType<IconMap>;
    };
    editors: {
        type: PropType<Readonly<Record<string, GridEditor>>>;
    };
}>> & Readonly<{
    onPaste?: (_: PasteResult) => any;
    onOpen?: (_: OpenInfo<any>) => any;
    onMenu?: (_: MenuInfo<any>) => any;
    onSelectionChange?: (_: GridSelection | GridQuerySelection) => any;
    onFocusChange?: (_: GridFocus) => any;
    onColumnStateChange?: (_: ColumnState) => any;
    onSelectionSummaryChange?: (_: SelectionSummary | null) => any;
    onPageChange?: (_: GridPageInfo) => any;
    onOpenDetailsChange?: (_: readonly Id[]) => any;
    onRowsChange?: (_: DerivedRows) => any;
    onQueryChange?: (_: RowQuery<any>) => any;
}>, {
    rowEditing: boolean;
    selectionSummary: boolean;
    headerWrap: boolean;
    headerFilters: boolean;
    rowSelection: boolean;
    checkboxSelection: boolean;
    stickyGroups: boolean;
    rowNumbers: boolean;
    flashChanges: boolean;
    autoHeight: boolean;
    cellSelection: boolean;
    pivotResize: boolean;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export interface GridEditor {
    readonly component: Component;
    readonly ownsKey?: (e: KeyboardEvent) => boolean;
    readonly ownsFocus?: (el: Element) => boolean;
}

export declare const Kanban: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    firstView: {
        type: PropType<KanbanFirstView<AnyRecord>>;
    };
    store: {
        type: PropType<Store<AnyRecord>>;
        required: true;
    };
    column: {
        type: PropType<KanbanOptions<AnyRecord>["column"]>;
        required: true;
    };
    columns: {
        type: PropType<readonly KanbanColumn[]>;
        required: true;
    };
    lane: {
        type: PropType<KanbanOptions<AnyRecord>["lane"]>;
    };
    lanes: {
        type: PropType<readonly KanbanLane[]>;
    };
    rank: {
        type: PropType<KanbanOptions<AnyRecord>["rank"]>;
        required: true;
    };
    filter: {
        type: PropType<(record: AnyRecord) => boolean>;
    };
    sort: {
        type: PropType<KanbanOptions<AnyRecord>["sort"]>;
    };
    cardHeight: {
        type: PropType<KanbanOptions<AnyRecord>["cardHeight"]>;
        required: true;
    };
    laneHeight: {
        type: NumberConstructor;
    };
    columnWidth: {
        type: NumberConstructor;
    };
    label: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<KanbanOptions<AnyRecord>["messages"]>;
    };
    icons: {
        type: PropType<IconMap>;
    };
    fields: {
        type: PropType<readonly CardField<AnyRecord>[]>;
    };
    zone: {
        type: StringConstructor;
    };
    calendar: {
        type: PropType<KanbanOptions<AnyRecord>["calendar"]>;
    };
    timeEditorMessages: {
        type: PropType<KanbanOptions<AnyRecord>["timeEditorMessages"]>;
    };
    dateGrid: {
        type: PropType<KanbanOptions<AnyRecord>["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<KanbanOptions<AnyRecord>["segmentedInput"]>;
    };
    weekStart: {
        type: NumberConstructor;
    };
    cardDate: {
        type: PropType<KanbanOptions<AnyRecord>["cardDate"]>;
    };
    cardEnd: {
        type: PropType<KanbanOptions<AnyRecord>["cardEnd"]>;
    };
    overdue: {
        type: PropType<KanbanOptions<AnyRecord>["overdue"]>;
    };
    readOnly: {
        type: PropType<KanbanOptions<AnyRecord>["readOnly"]>;
    };
    canDrop: {
        type: PropType<KanbanOptions<AnyRecord>["canDrop"]>;
    };
    columnEdit: {
        type: PropType<KanbanOptions<AnyRecord>["columnEdit"]>;
    };
    canChangeColumn: {
        type: PropType<KanbanOptions<AnyRecord>["canChangeColumn"]>;
    };
    now: {
        type: PropType<KanbanOptions<AnyRecord>["now"]>;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<KanbanOptions<AnyRecord>["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    relations: {
        type: PropType<KanbanOptions<AnyRecord>["relations"]>;
    };
    editor: {
        type: PropType<Component>;
    };
    selection: {
        type: PropType<readonly Id[]>;
    };
    collapsed: {
        type: PropType<KanbanCollapsed>;
    };
}>, {
    filled: KanbanOptions<AnyRecord>;
    engine: import("vue").ShallowRef<KanbanEngine<any> | null, KanbanEngine<any> | null>;
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    cards: Teleports;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    selectionChange: (_: KanbanEvents["selectionChange"]) => true;
    focusChange: (_: KanbanEvents["focusChange"]) => true;
    dragStart: (_: KanbanEvents["dragStart"]) => true;
    dragCancel: (_: KanbanEvents["dragCancel"]) => true;
    move: (_: KanbanEvents["move"]) => true;
    moveRefused: (_: KanbanEvents["moveRefused"]) => true;
    collapsedChange: (_: KanbanEvents["collapsedChange"]) => true;
    columnChange: (_: KanbanEvents["columnChange"]) => true;
    open: (_: OpenInfo<AnyRecord>) => true;
    menu: (_: MenuInfo<AnyRecord>) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    firstView: {
        type: PropType<KanbanFirstView<AnyRecord>>;
    };
    store: {
        type: PropType<Store<AnyRecord>>;
        required: true;
    };
    column: {
        type: PropType<KanbanOptions<AnyRecord>["column"]>;
        required: true;
    };
    columns: {
        type: PropType<readonly KanbanColumn[]>;
        required: true;
    };
    lane: {
        type: PropType<KanbanOptions<AnyRecord>["lane"]>;
    };
    lanes: {
        type: PropType<readonly KanbanLane[]>;
    };
    rank: {
        type: PropType<KanbanOptions<AnyRecord>["rank"]>;
        required: true;
    };
    filter: {
        type: PropType<(record: AnyRecord) => boolean>;
    };
    sort: {
        type: PropType<KanbanOptions<AnyRecord>["sort"]>;
    };
    cardHeight: {
        type: PropType<KanbanOptions<AnyRecord>["cardHeight"]>;
        required: true;
    };
    laneHeight: {
        type: NumberConstructor;
    };
    columnWidth: {
        type: NumberConstructor;
    };
    label: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<KanbanOptions<AnyRecord>["messages"]>;
    };
    icons: {
        type: PropType<IconMap>;
    };
    fields: {
        type: PropType<readonly CardField<AnyRecord>[]>;
    };
    zone: {
        type: StringConstructor;
    };
    calendar: {
        type: PropType<KanbanOptions<AnyRecord>["calendar"]>;
    };
    timeEditorMessages: {
        type: PropType<KanbanOptions<AnyRecord>["timeEditorMessages"]>;
    };
    dateGrid: {
        type: PropType<KanbanOptions<AnyRecord>["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<KanbanOptions<AnyRecord>["segmentedInput"]>;
    };
    weekStart: {
        type: NumberConstructor;
    };
    cardDate: {
        type: PropType<KanbanOptions<AnyRecord>["cardDate"]>;
    };
    cardEnd: {
        type: PropType<KanbanOptions<AnyRecord>["cardEnd"]>;
    };
    overdue: {
        type: PropType<KanbanOptions<AnyRecord>["overdue"]>;
    };
    readOnly: {
        type: PropType<KanbanOptions<AnyRecord>["readOnly"]>;
    };
    canDrop: {
        type: PropType<KanbanOptions<AnyRecord>["canDrop"]>;
    };
    columnEdit: {
        type: PropType<KanbanOptions<AnyRecord>["columnEdit"]>;
    };
    canChangeColumn: {
        type: PropType<KanbanOptions<AnyRecord>["canChangeColumn"]>;
    };
    now: {
        type: PropType<KanbanOptions<AnyRecord>["now"]>;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<KanbanOptions<AnyRecord>["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    relations: {
        type: PropType<KanbanOptions<AnyRecord>["relations"]>;
    };
    editor: {
        type: PropType<Component>;
    };
    selection: {
        type: PropType<readonly Id[]>;
    };
    collapsed: {
        type: PropType<KanbanCollapsed>;
    };
}>> & Readonly<{
    onOpen?: (_: OpenInfo<any>) => any;
    onMenu?: (_: MenuInfo<any>) => any;
    onMove?: (_: import("@flowact/kanban").DragInfo & {
        readonly from: readonly import("@flowact/kanban").CardPlace[];
        readonly to: import("@flowact/kanban").CardPlace;
    }) => any;
    onMoveRefused?: (_: import("@flowact/kanban").DragInfo & {
        readonly to: import("@flowact/kanban").CardPlace;
        readonly refusal: import("@flowact/kanban").MoveRefusal;
    }) => any;
    onSelectionChange?: (_: import("@flowact/dom").SelectionChange) => any;
    onFocusChange?: (_: {
        readonly id: Id | null;
    }) => any;
    onDragStart?: (_: import("@flowact/kanban").DragInfo) => any;
    onDragCancel?: (_: import("@flowact/kanban").DragInfo) => any;
    onCollapsedChange?: (_: KanbanCollapsed) => any;
    onColumnChange?: (_: import("@flowact/kanban").KanbanColumnChange) => any;
}>, {}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Language: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    pack: {
        type: PropType<LanguageState["pack"]>;
    };
    locale: {
        type: StringConstructor;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    pack: {
        type: PropType<LanguageState["pack"]>;
    };
    locale: {
        type: StringConstructor;
    };
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const PivotPanel: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    columns: {
        type: PropType<readonly ColumnDef<AnyRecord>[]>;
        required: true;
    };
    pivot: {
        type: PropType<GridPivot>;
        required: true;
    };
    columnState: {
        type: PropType<ColumnState>;
    };
    locale: {
        type: StringConstructor;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    moreValues: {
        type: BooleanConstructor;
    };
    topMembers: {
        type: PropType<PivotPanelOptions<AnyRecord>["topMembers"]>;
    };
    calculatedColumns: {
        type: PropType<GridOptions<AnyRecord>["calculatedColumns"]>;
    };
    messages: {
        type: PropType<Partial<PivotPanelMessages>>;
    };
    icons: {
        type: PropType<IconMap>;
    };
}>, {
    engine: import("vue").ShallowRef<PivotPanelEngine<any> | null, PivotPanelEngine<any> | null>;
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    pivotChange: (_: GridPivot) => true;
    columnStateChange: (_: ColumnState) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    columns: {
        type: PropType<readonly ColumnDef<AnyRecord>[]>;
        required: true;
    };
    pivot: {
        type: PropType<GridPivot>;
        required: true;
    };
    columnState: {
        type: PropType<ColumnState>;
    };
    locale: {
        type: StringConstructor;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    moreValues: {
        type: BooleanConstructor;
    };
    topMembers: {
        type: PropType<PivotPanelOptions<AnyRecord>["topMembers"]>;
    };
    calculatedColumns: {
        type: PropType<GridOptions<AnyRecord>["calculatedColumns"]>;
    };
    messages: {
        type: PropType<Partial<PivotPanelMessages>>;
    };
    icons: {
        type: PropType<IconMap>;
    };
}>> & Readonly<{
    onColumnStateChange?: (_: ColumnState) => any;
    onPivotChange?: (_: GridPivot) => any;
}>, {
    moreValues: boolean;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Plot: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    series: {
        type: PropType<Options["series"]>;
        required: true;
    };
    dataset: {
        type: PropType<Options["dataset"]>;
    };
    x: {
        type: PropType<Options["x"]>;
    };
    y: {
        type: PropType<Options["y"]>;
    };
    rotation: {
        type: PropType<Options["rotation"]>;
    };
    radius: {
        type: PropType<Options["radius"]>;
    };
    label: {
        type: StringConstructor;
    };
    locale: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Options["messages"]>;
    };
    partMessages: {
        type: PropType<Options["partMessages"]>;
    };
    icons: {
        type: PropType<Options["icons"]>;
    };
    loading: {
        type: BooleanConstructor;
    };
    legend: {
        type: PropType<boolean | PlotLegend>;
        default: undefined;
    };
    hidden: {
        type: PropType<Options["hidden"]>;
    };
    overlay: {
        type: PropType<Options["overlay"]>;
    };
    references: {
        type: PropType<Options["references"]>;
    };
    toolbar: {
        type: PropType<Options["toolbar"]>;
    };
    renderer: {
        type: PropType<Options["renderer"]>;
    };
    zoom: {
        type: PropType<Options["zoom"]>;
    };
    zoomed: {
        type: PropType<Options["zoomed"]>;
    };
    highlight: {
        type: PropType<Options["highlight"]>;
    };
    highlighted: {
        type: PropType<PlotItem | null>;
    };
    animation: {
        type: PropType<Options["animation"]>;
    };
    tooltip: {
        type: PropType<Options["tooltip"]>;
    };
    tooltipItem: {
        type: PropType<Options["tooltipItem"]>;
    };
    cursor: {
        type: PropType<Options["cursor"]>;
    };
    drill: {
        type: PropType<Options["drill"]>;
    };
    drilled: {
        type: PropType<Options["drilled"]>;
    };
}>, {
    engine: import("vue").ShallowRef<PlotEngine<any> | null, PlotEngine<any> | null>;
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    tips: import("./teleports.ts").Teleports;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'hidden-change': (_: readonly (string | PlotItem)[]) => true;
    'legend-click': (_: PlotLegendClick) => true;
    zoomChange: (_: Parameters<NonNullable<Options["onZoomChange"]>>[0]) => true;
    brush: (_: Parameters<NonNullable<Options["onBrush"]>>[0]) => true;
    highlightChange: (_: PlotItem | null) => true;
    tooltipItemChange: (_: PlotItem | null) => true;
    drillChange: (_: Parameters<NonNullable<Options["onDrillChange"]>>[0]) => true;
    press: (_: Parameters<NonNullable<Options["onPress"]>>[0]) => true;
    menu: (_: Parameters<NonNullable<Options["onMenu"]>>[0]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    series: {
        type: PropType<Options["series"]>;
        required: true;
    };
    dataset: {
        type: PropType<Options["dataset"]>;
    };
    x: {
        type: PropType<Options["x"]>;
    };
    y: {
        type: PropType<Options["y"]>;
    };
    rotation: {
        type: PropType<Options["rotation"]>;
    };
    radius: {
        type: PropType<Options["radius"]>;
    };
    label: {
        type: StringConstructor;
    };
    locale: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Options["messages"]>;
    };
    partMessages: {
        type: PropType<Options["partMessages"]>;
    };
    icons: {
        type: PropType<Options["icons"]>;
    };
    loading: {
        type: BooleanConstructor;
    };
    legend: {
        type: PropType<boolean | PlotLegend>;
        default: undefined;
    };
    hidden: {
        type: PropType<Options["hidden"]>;
    };
    overlay: {
        type: PropType<Options["overlay"]>;
    };
    references: {
        type: PropType<Options["references"]>;
    };
    toolbar: {
        type: PropType<Options["toolbar"]>;
    };
    renderer: {
        type: PropType<Options["renderer"]>;
    };
    zoom: {
        type: PropType<Options["zoom"]>;
    };
    zoomed: {
        type: PropType<Options["zoomed"]>;
    };
    highlight: {
        type: PropType<Options["highlight"]>;
    };
    highlighted: {
        type: PropType<PlotItem | null>;
    };
    animation: {
        type: PropType<Options["animation"]>;
    };
    tooltip: {
        type: PropType<Options["tooltip"]>;
    };
    tooltipItem: {
        type: PropType<Options["tooltipItem"]>;
    };
    cursor: {
        type: PropType<Options["cursor"]>;
    };
    drill: {
        type: PropType<Options["drill"]>;
    };
    drilled: {
        type: PropType<Options["drilled"]>;
    };
}>> & Readonly<{
    onMenu?: (_: import("@flowact/chart").MarkMenuInfo<any>) => any;
    onBrush?: (_: import("@flowact/chart").PlotRange | null) => any;
    onPress?: (_: import("@flowact/chart").PressInfo<any>) => any;
    onZoomChange?: (_: readonly import("@flowact/chart").PlotRange[]) => any;
    "onHidden-change"?: (_: readonly (string | PlotItem)[]) => any;
    "onLegend-click"?: (_: PlotLegendClick) => any;
    onHighlightChange?: (_: PlotItem | null) => any;
    onTooltipItemChange?: (_: PlotItem | null) => any;
    onDrillChange?: (_: readonly import("@flowact/chart").DrillStep[]) => any;
}>, {
    legend: boolean | PlotLegend;
    loading: boolean;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const RecurrenceEditor: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<RecurrenceValue>;
        required: true;
    };
    label: {
        readonly type: StringConstructor;
        readonly required: true;
    };
    start: {
        type: PropType<RecurrenceEditorOptions["start"]>;
        required: true;
    };
    zone: {
        type: StringConstructor;
    };
    floating: {
        type: PropType<RecurrenceEditorOptions["floating"]>;
    };
    calendar: {
        type: PropType<TimeEditorOptions["calendar"]>;
    };
    dateGrid: {
        type: PropType<TimeEditorOptions["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<TimeEditorOptions["segmentedInput"]>;
    };
    locale: {
        type: PropType<string | undefined>;
    };
    calendarSystem: {
        type: PropType<string | undefined>;
    };
    weekStart: {
        type: PropType<number | undefined>;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    messages: {
        type: PropType<Partial<TimeEditorMessages>>;
    };
    icons: {
        type: PropType<TimeEditorOptions["icons"]>;
    };
}>, {
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    engine: import("vue").ShallowRef<Engine | null, Engine | null>;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_: RecurrenceValue) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<RecurrenceValue>;
        required: true;
    };
    label: {
        readonly type: StringConstructor;
        readonly required: true;
    };
    start: {
        type: PropType<RecurrenceEditorOptions["start"]>;
        required: true;
    };
    zone: {
        type: StringConstructor;
    };
    floating: {
        type: PropType<RecurrenceEditorOptions["floating"]>;
    };
    calendar: {
        type: PropType<TimeEditorOptions["calendar"]>;
    };
    dateGrid: {
        type: PropType<TimeEditorOptions["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<TimeEditorOptions["segmentedInput"]>;
    };
    locale: {
        type: PropType<string | undefined>;
    };
    calendarSystem: {
        type: PropType<string | undefined>;
    };
    weekStart: {
        type: PropType<number | undefined>;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    messages: {
        type: PropType<Partial<TimeEditorMessages>>;
    };
    icons: {
        type: PropType<TimeEditorOptions["icons"]>;
    };
}>> & Readonly<{
    "onUpdate:modelValue"?: (_: RecurrenceValue) => any;
}>, {
    readOnly: boolean | undefined;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const Scheduler: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    firstView: {
        type: PropType<boolean | FirstViewOptions>;
    };
    store: {
        type: PropType<Store<AnyRecord>>;
        required: true;
    };
    fields: {
        type: PropType<EventFields<AnyRecord>>;
        required: true;
    };
    writer: {
        type: PropType<EventWriter<AnyRecord>>;
        required: true;
    };
    title: {
        type: PropType<Options["title"]>;
        required: true;
    };
    create: {
        type: PropType<Options["create"]>;
    };
    view: {
        type: PropType<SchedulerView>;
    };
    views: {
        type: PropType<Options["views"]>;
    };
    date: {
        type: PropType<Options["date"]>;
    };
    weekStart: {
        type: NumberConstructor;
    };
    hiddenWeekdays: {
        type: PropType<Options["hiddenWeekdays"]>;
    };
    period: {
        type: PropType<Options["period"]>;
    };
    resourcePeriod: {
        type: PropType<Options["resourcePeriod"]>;
    };
    unitsPeriod: {
        type: PropType<Options["unitsPeriod"]>;
    };
    zone: {
        type: StringConstructor;
    };
    now: {
        type: PropType<Options["now"]>;
    };
    snapMinutes: {
        type: NumberConstructor;
    };
    hourHeight: {
        type: NumberConstructor;
    };
    minEventWidth: {
        type: NumberConstructor;
    };
    scrollHour: {
        type: NumberConstructor;
    };
    hours: {
        type: PropType<Options["hours"]>;
    };
    narrow: {
        type: PropType<Options["narrow"]>;
    };
    calendar: {
        type: PropType<Options["calendar"]>;
    };
    blocked: {
        type: PropType<Options["blocked"]>;
    };
    readOnly: {
        type: PropType<Options["readOnly"]>;
    };
    canDrop: {
        type: PropType<Options["canDrop"]>;
    };
    canLink: {
        type: PropType<Options["canLink"]>;
    };
    dropIn: {
        type: PropType<Options["dropIn"]>;
    };
    maxLanes: {
        type: NumberConstructor;
    };
    maxAllDayLanes: {
        type: NumberConstructor;
    };
    agendaDays: {
        type: NumberConstructor;
    };
    monthWeeks: {
        type: NumberConstructor;
    };
    turnAtEdge: {
        type: PropType<Options["turnAtEdge"]>;
        default: undefined;
    };
    gridView: {
        type: PropType<Options["gridView"]>;
    };
    monthList: {
        type: PropType<Options["monthList"]>;
    };
    monthScroll: {
        type: PropType<Options["monthScroll"]>;
    };
    links: {
        type: PropType<Options["links"]>;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<Options["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    toolbar: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    label: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Options["messages"]>;
    };
    icons: {
        type: PropType<IconMap>;
    };
    timeEditorMessages: {
        type: PropType<Options["timeEditorMessages"]>;
    };
    dateGrid: {
        type: PropType<Options["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<Options["segmentedInput"]>;
    };
    resources: {
        type: PropType<Options["resources"]>;
    };
    collapsed: {
        type: PropType<CollapsedRows>;
    };
    groups: {
        type: PropType<Options["groups"]>;
    };
    member: {
        type: PropType<Options["member"]>;
    };
    filter: {
        type: PropType<Options["filter"]>;
    };
    editor: {
        type: PropType<Component>;
    };
    editorFactory: {
        type: PropType<Options["editor"]>;
    };
    connection: {
        type: PropType<Connection<AnyRecord>>;
    };
    selection: {
        type: PropType<readonly Id[]>;
    };
}>, {
    filled: Options;
    engine: import("vue").ShallowRef<SchedulerEngine<any> | null, SchedulerEngine<any> | null>;
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    contents: Teleports;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    viewChange: (_: SchedulerView) => true;
    dateChange: (_: ReturnType<SchedulerEngine["getDate"]>) => true;
    selectionChange: (_: SelectionChange) => true;
    linkSelectionChange: (_: {
        readonly ids: readonly string[];
    }) => true;
    collapsedChange: (_: CollapsedRows) => true;
    open: (_: OpenInfo<AnyRecord>) => true;
    menu: (_: MenuInfo<AnyRecord>) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    firstView: {
        type: PropType<boolean | FirstViewOptions>;
    };
    store: {
        type: PropType<Store<AnyRecord>>;
        required: true;
    };
    fields: {
        type: PropType<EventFields<AnyRecord>>;
        required: true;
    };
    writer: {
        type: PropType<EventWriter<AnyRecord>>;
        required: true;
    };
    title: {
        type: PropType<Options["title"]>;
        required: true;
    };
    create: {
        type: PropType<Options["create"]>;
    };
    view: {
        type: PropType<SchedulerView>;
    };
    views: {
        type: PropType<Options["views"]>;
    };
    date: {
        type: PropType<Options["date"]>;
    };
    weekStart: {
        type: NumberConstructor;
    };
    hiddenWeekdays: {
        type: PropType<Options["hiddenWeekdays"]>;
    };
    period: {
        type: PropType<Options["period"]>;
    };
    resourcePeriod: {
        type: PropType<Options["resourcePeriod"]>;
    };
    unitsPeriod: {
        type: PropType<Options["unitsPeriod"]>;
    };
    zone: {
        type: StringConstructor;
    };
    now: {
        type: PropType<Options["now"]>;
    };
    snapMinutes: {
        type: NumberConstructor;
    };
    hourHeight: {
        type: NumberConstructor;
    };
    minEventWidth: {
        type: NumberConstructor;
    };
    scrollHour: {
        type: NumberConstructor;
    };
    hours: {
        type: PropType<Options["hours"]>;
    };
    narrow: {
        type: PropType<Options["narrow"]>;
    };
    calendar: {
        type: PropType<Options["calendar"]>;
    };
    blocked: {
        type: PropType<Options["blocked"]>;
    };
    readOnly: {
        type: PropType<Options["readOnly"]>;
    };
    canDrop: {
        type: PropType<Options["canDrop"]>;
    };
    canLink: {
        type: PropType<Options["canLink"]>;
    };
    dropIn: {
        type: PropType<Options["dropIn"]>;
    };
    maxLanes: {
        type: NumberConstructor;
    };
    maxAllDayLanes: {
        type: NumberConstructor;
    };
    agendaDays: {
        type: NumberConstructor;
    };
    monthWeeks: {
        type: NumberConstructor;
    };
    turnAtEdge: {
        type: PropType<Options["turnAtEdge"]>;
        default: undefined;
    };
    gridView: {
        type: PropType<Options["gridView"]>;
    };
    monthList: {
        type: PropType<Options["monthList"]>;
    };
    monthScroll: {
        type: PropType<Options["monthScroll"]>;
    };
    links: {
        type: PropType<Options["links"]>;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<Options["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    toolbar: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    label: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Options["messages"]>;
    };
    icons: {
        type: PropType<IconMap>;
    };
    timeEditorMessages: {
        type: PropType<Options["timeEditorMessages"]>;
    };
    dateGrid: {
        type: PropType<Options["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<Options["segmentedInput"]>;
    };
    resources: {
        type: PropType<Options["resources"]>;
    };
    collapsed: {
        type: PropType<CollapsedRows>;
    };
    groups: {
        type: PropType<Options["groups"]>;
    };
    member: {
        type: PropType<Options["member"]>;
    };
    filter: {
        type: PropType<Options["filter"]>;
    };
    editor: {
        type: PropType<Component>;
    };
    editorFactory: {
        type: PropType<Options["editor"]>;
    };
    connection: {
        type: PropType<Connection<AnyRecord>>;
    };
    selection: {
        type: PropType<readonly Id[]>;
    };
}>> & Readonly<{
    onOpen?: (_: OpenInfo<any>) => any;
    onMenu?: (_: MenuInfo<any>) => any;
    onSelectionChange?: (_: SelectionChange) => any;
    onCollapsedChange?: (_: CollapsedRows) => any;
    onLinkSelectionChange?: (_: {
        readonly ids: readonly string[];
    }) => any;
    onViewChange?: (_: SchedulerView) => any;
    onDateChange?: (_: import("@flowact/recurrence").WallTime) => any;
}>, {
    toolbar: boolean | undefined;
    turnAtEdge: boolean | {
        readonly delay?: number;
    } | undefined;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const TimeEditor: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<TimeEditorOptions["value"]>;
        required: true;
    };
    label: {
        readonly type: StringConstructor;
        readonly required: true;
    };
    dateOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    zone: {
        type: StringConstructor;
    };
    recordZone: {
        type: PropType<string | undefined>;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    step: {
        type: PropType<number | undefined>;
    };
    picker: {
        type: PropType<TimeEditorOptions["picker"]>;
    };
    dateGrid: {
        type: PropType<TimeEditorOptions["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<TimeEditorOptions["segmentedInput"]>;
    };
    decorate: {
        type: PropType<TimeEditorOptions["decorate"]>;
    };
    shortcuts: {
        type: PropType<TimeEditorOptions["shortcuts"]>;
    };
    floating: {
        type: PropType<TimeEditorOptions["floating"]>;
    };
    calendar: {
        type: PropType<TimeEditorOptions["calendar"]>;
    };
    locale: {
        type: PropType<string | undefined>;
    };
    hourCycle: {
        type: PropType<TimeEditorOptions["hourCycle"]>;
    };
    calendarSystem: {
        type: PropType<string | undefined>;
    };
    weekStart: {
        type: PropType<number | undefined>;
    };
    weekNumbering: {
        type: PropType<TimeEditorOptions["weekNumbering"]>;
    };
    messages: {
        type: PropType<Partial<TimeEditorMessages>>;
    };
    icons: {
        type: PropType<TimeEditorOptions["icons"]>;
    };
}>, {
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    engine: import("vue").ShallowRef<Engine | null, Engine | null>;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_: TimeEditorOptions["value"]) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<TimeEditorOptions["value"]>;
        required: true;
    };
    label: {
        readonly type: StringConstructor;
        readonly required: true;
    };
    dateOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    zone: {
        type: StringConstructor;
    };
    recordZone: {
        type: PropType<string | undefined>;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    step: {
        type: PropType<number | undefined>;
    };
    picker: {
        type: PropType<TimeEditorOptions["picker"]>;
    };
    dateGrid: {
        type: PropType<TimeEditorOptions["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<TimeEditorOptions["segmentedInput"]>;
    };
    decorate: {
        type: PropType<TimeEditorOptions["decorate"]>;
    };
    shortcuts: {
        type: PropType<TimeEditorOptions["shortcuts"]>;
    };
    floating: {
        type: PropType<TimeEditorOptions["floating"]>;
    };
    calendar: {
        type: PropType<TimeEditorOptions["calendar"]>;
    };
    locale: {
        type: PropType<string | undefined>;
    };
    hourCycle: {
        type: PropType<TimeEditorOptions["hourCycle"]>;
    };
    calendarSystem: {
        type: PropType<string | undefined>;
    };
    weekStart: {
        type: PropType<number | undefined>;
    };
    weekNumbering: {
        type: PropType<TimeEditorOptions["weekNumbering"]>;
    };
    messages: {
        type: PropType<Partial<TimeEditorMessages>>;
    };
    icons: {
        type: PropType<TimeEditorOptions["icons"]>;
    };
}>> & Readonly<{
    "onUpdate:modelValue"?: (_: import("@flowact/time").TimeValue | null) => any;
}>, {
    dateOnly: boolean | undefined;
    readOnly: boolean | undefined;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const TimeRangeEditor: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<TimeRange>;
        required: true;
    };
    label: {
        readonly type: StringConstructor;
        readonly required: true;
    };
    dateOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    zone: {
        type: StringConstructor;
    };
    recordZone: {
        type: PropType<TimeRangeEditorOptions["recordZone"]>;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    step: {
        type: PropType<number | undefined>;
    };
    picker: {
        type: PropType<TimeEditorOptions["picker"]>;
    };
    dateGrid: {
        type: PropType<TimeEditorOptions["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<TimeEditorOptions["segmentedInput"]>;
    };
    decorate: {
        type: PropType<TimeEditorOptions["decorate"]>;
    };
    months: {
        type: PropType<number | undefined>;
    };
    shortcuts: {
        type: PropType<TimeRangeEditorOptions["shortcuts"]>;
    };
    floating: {
        type: PropType<TimeRangeEditorOptions["floating"]>;
    };
    calendar: {
        type: PropType<TimeEditorOptions["calendar"]>;
    };
    locale: {
        type: PropType<string | undefined>;
    };
    hourCycle: {
        type: PropType<TimeEditorOptions["hourCycle"]>;
    };
    calendarSystem: {
        type: PropType<string | undefined>;
    };
    weekStart: {
        type: PropType<number | undefined>;
    };
    weekNumbering: {
        type: PropType<TimeEditorOptions["weekNumbering"]>;
    };
    messages: {
        type: PropType<Partial<TimeEditorMessages>>;
    };
    icons: {
        type: PropType<TimeEditorOptions["icons"]>;
    };
}>, {
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    engine: import("vue").ShallowRef<Engine | null, Engine | null>;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_: TimeRange) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<TimeRange>;
        required: true;
    };
    label: {
        readonly type: StringConstructor;
        readonly required: true;
    };
    dateOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    zone: {
        type: StringConstructor;
    };
    recordZone: {
        type: PropType<TimeRangeEditorOptions["recordZone"]>;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    step: {
        type: PropType<number | undefined>;
    };
    picker: {
        type: PropType<TimeEditorOptions["picker"]>;
    };
    dateGrid: {
        type: PropType<TimeEditorOptions["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<TimeEditorOptions["segmentedInput"]>;
    };
    decorate: {
        type: PropType<TimeEditorOptions["decorate"]>;
    };
    months: {
        type: PropType<number | undefined>;
    };
    shortcuts: {
        type: PropType<TimeRangeEditorOptions["shortcuts"]>;
    };
    floating: {
        type: PropType<TimeRangeEditorOptions["floating"]>;
    };
    calendar: {
        type: PropType<TimeEditorOptions["calendar"]>;
    };
    locale: {
        type: PropType<string | undefined>;
    };
    hourCycle: {
        type: PropType<TimeEditorOptions["hourCycle"]>;
    };
    calendarSystem: {
        type: PropType<string | undefined>;
    };
    weekStart: {
        type: PropType<number | undefined>;
    };
    weekNumbering: {
        type: PropType<TimeEditorOptions["weekNumbering"]>;
    };
    messages: {
        type: PropType<Partial<TimeEditorMessages>>;
    };
    icons: {
        type: PropType<TimeEditorOptions["icons"]>;
    };
}>> & Readonly<{
    "onUpdate:modelValue"?: (_: TimeRange) => any;
}>, {
    dateOnly: boolean | undefined;
    readOnly: boolean | undefined;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const TimelineView: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    firstView: {
        type: PropType<boolean | FirstViewOptions>;
    };
    store: {
        type: PropType<Store<AnyRecord>>;
        required: true;
    };
    fields: {
        type: PropType<Options["fields"]>;
        required: true;
    };
    title: {
        type: PropType<Options["title"]>;
        required: true;
    };
    lanes: {
        type: PropType<Options["lanes"]>;
        required: true;
    };
    periods: {
        type: PropType<Options["periods"]>;
    };
    preset: {
        type: PropType<TimelinePreset>;
    };
    date: {
        type: PropType<Options["date"]>;
    };
    scaleText: {
        type: PropType<Options["scaleText"]>;
    };
    fiscalYearStart: {
        type: NumberConstructor;
    };
    weekStart: {
        type: NumberConstructor;
    };
    zone: {
        type: StringConstructor;
    };
    now: {
        type: PropType<Options["now"]>;
    };
    calendar: {
        type: PropType<Options["calendar"]>;
    };
    hideNonWorking: {
        type: BooleanConstructor;
    };
    load: {
        type: PropType<Options["load"]>;
    };
    maxStack: {
        type: NumberConstructor;
    };
    defaultDuration: {
        type: PropType<Options["defaultDuration"]>;
    };
    itemColor: {
        type: PropType<Options["itemColor"]>;
    };
    readOnly: {
        type: PropType<Options["readOnly"]>;
    };
    canDrop: {
        type: PropType<Options["canDrop"]>;
    };
    dropIn: {
        type: PropType<Options["dropIn"]>;
    };
    filter: {
        type: PropType<Options["filter"]>;
    };
    undated: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    connection: {
        type: PropType<Connection<AnyRecord>>;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<Options["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    toolbar: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    label: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Options["messages"]>;
    };
    timeEditorMessages: {
        type: PropType<Options["timeEditorMessages"]>;
    };
    dateGrid: {
        type: PropType<Options["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<Options["segmentedInput"]>;
    };
    icons: {
        type: PropType<Options["icons"]>;
    };
    selection: {
        type: PropType<readonly Id[]>;
    };
}>, {
    filled: Options;
    engine: import("vue").ShallowRef<TimelineEngine<any> | null, TimelineEngine<any> | null>;
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    contents: import("./teleports.ts").Teleports;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    presetChange: (_: TimelinePreset) => true;
    dateChange: (_: ReturnType<TimelineEngine["getDate"]>) => true;
    selectionChange: (_: SelectionChange) => true;
    open: (_: OpenInfo<AnyRecord>) => true;
    menu: (_: MenuInfo<AnyRecord>) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    firstView: {
        type: PropType<boolean | FirstViewOptions>;
    };
    store: {
        type: PropType<Store<AnyRecord>>;
        required: true;
    };
    fields: {
        type: PropType<Options["fields"]>;
        required: true;
    };
    title: {
        type: PropType<Options["title"]>;
        required: true;
    };
    lanes: {
        type: PropType<Options["lanes"]>;
        required: true;
    };
    periods: {
        type: PropType<Options["periods"]>;
    };
    preset: {
        type: PropType<TimelinePreset>;
    };
    date: {
        type: PropType<Options["date"]>;
    };
    scaleText: {
        type: PropType<Options["scaleText"]>;
    };
    fiscalYearStart: {
        type: NumberConstructor;
    };
    weekStart: {
        type: NumberConstructor;
    };
    zone: {
        type: StringConstructor;
    };
    now: {
        type: PropType<Options["now"]>;
    };
    calendar: {
        type: PropType<Options["calendar"]>;
    };
    hideNonWorking: {
        type: BooleanConstructor;
    };
    load: {
        type: PropType<Options["load"]>;
    };
    maxStack: {
        type: NumberConstructor;
    };
    defaultDuration: {
        type: PropType<Options["defaultDuration"]>;
    };
    itemColor: {
        type: PropType<Options["itemColor"]>;
    };
    readOnly: {
        type: PropType<Options["readOnly"]>;
    };
    canDrop: {
        type: PropType<Options["canDrop"]>;
    };
    dropIn: {
        type: PropType<Options["dropIn"]>;
    };
    filter: {
        type: PropType<Options["filter"]>;
    };
    undated: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    connection: {
        type: PropType<Connection<AnyRecord>>;
    };
    locale: {
        type: StringConstructor;
    };
    hourCycle: {
        type: PropType<Options["hourCycle"]>;
    };
    calendarSystem: {
        type: StringConstructor;
    };
    toolbar: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    label: {
        type: StringConstructor;
    };
    messages: {
        type: PropType<Options["messages"]>;
    };
    timeEditorMessages: {
        type: PropType<Options["timeEditorMessages"]>;
    };
    dateGrid: {
        type: PropType<Options["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<Options["segmentedInput"]>;
    };
    icons: {
        type: PropType<Options["icons"]>;
    };
    selection: {
        type: PropType<readonly Id[]>;
    };
}>> & Readonly<{
    onOpen?: (_: OpenInfo<any>) => any;
    onMenu?: (_: MenuInfo<any>) => any;
    onSelectionChange?: (_: SelectionChange) => any;
    onDateChange?: (_: import("@flowact/recurrence").WallTime) => any;
    onPresetChange?: (_: TimelinePreset) => any;
}>, {
    toolbar: boolean | undefined;
    undated: boolean | undefined;
    hideNonWorking: boolean;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;

export declare const VirtualList: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    count: {
        type: NumberConstructor;
        required: true;
    };
    rowHeight: {
        type: NumberConstructor;
        required: true;
    };
    item: {
        type: PropType<(index: number) => unknown>;
        required: true;
    };
    renderRow: {
        type: PropType<(item: unknown, index: number) => VNodeChild>;
        required: true;
    };
}>, () => import("vue").VNode<import("vue").RendererNode, import("vue").RendererElement, {
    [key: string]: any;
}>, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    count: {
        type: NumberConstructor;
        required: true;
    };
    rowHeight: {
        type: NumberConstructor;
        required: true;
    };
    item: {
        type: PropType<(index: number) => unknown>;
        required: true;
    };
    renderRow: {
        type: PropType<(item: unknown, index: number) => VNodeChild>;
        required: true;
    };
}>> & Readonly<{}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, true, {}, any>;

export declare const WorkCalendarEditor: import("vue").DefineComponent<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<CalendarSpec>;
        required: true;
    };
    label: {
        readonly type: StringConstructor;
        readonly required: true;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    locale: {
        type: PropType<string | undefined>;
    };
    hourCycle: {
        type: PropType<TimeEditorOptions["hourCycle"]>;
    };
    calendarSystem: {
        type: PropType<string | undefined>;
    };
    weekStart: {
        type: PropType<number | undefined>;
    };
    weekNumbering: {
        type: PropType<TimeEditorOptions["weekNumbering"]>;
    };
    dateGrid: {
        type: PropType<TimeEditorOptions["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<TimeEditorOptions["segmentedInput"]>;
    };
    icons: {
        type: PropType<TimeEditorOptions["icons"]>;
    };
    messages: {
        type: PropType<WorkCalendarMessages>;
    };
}>, {
    host: import("vue").Ref<HTMLElement | null, HTMLElement | null>;
    engine: import("vue").ShallowRef<Engine | null, Engine | null>;
}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    'update:modelValue': (_: CalendarSpec) => true;
}, string, import("vue").PublicProps, Readonly<import("vue").ExtractPropTypes<{
    modelValue: {
        type: PropType<CalendarSpec>;
        required: true;
    };
    label: {
        readonly type: StringConstructor;
        readonly required: true;
    };
    readOnly: {
        type: PropType<boolean | undefined>;
        default: undefined;
    };
    locale: {
        type: PropType<string | undefined>;
    };
    hourCycle: {
        type: PropType<TimeEditorOptions["hourCycle"]>;
    };
    calendarSystem: {
        type: PropType<string | undefined>;
    };
    weekStart: {
        type: PropType<number | undefined>;
    };
    weekNumbering: {
        type: PropType<TimeEditorOptions["weekNumbering"]>;
    };
    dateGrid: {
        type: PropType<TimeEditorOptions["dateGrid"]>;
    };
    segmentedInput: {
        type: PropType<TimeEditorOptions["segmentedInput"]>;
    };
    icons: {
        type: PropType<TimeEditorOptions["icons"]>;
    };
    messages: {
        type: PropType<WorkCalendarMessages>;
    };
}>> & Readonly<{
    "onUpdate:modelValue"?: (_: import("@flowact/scheduling").CalendarSpec) => any;
}>, {
    readOnly: boolean | undefined;
}, {}, {}, {}, "engine", import("vue").ComponentProvideOptions, true, {}, any>;
```
