# @flowact/svelte API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export declare const Chart: ChartComponent;

export interface ChartComponent {
    new <R>(options: ComponentConstructorOptions<ChartProps<R>>): Instance<ChartProps<R>, ChartExports<R>>;
    <R>(this: void, internals: Internals, props: ChartProps<R>): ChartExports<R>;
    (this: void, internals: Internals, props: ChartProps): ChartExports;
}

export interface ChartExports<R = AnyRecord> {
    engine(): ChartEngine<R> | null;
}

export type ChartProps<R = AnyRecord> = Props<ChartOptions<R>>;

export declare const ColumnPanel: ColumnPanelComponent;

export interface ColumnPanelComponent {
    new <R>(options: ComponentConstructorOptions<ColumnPanelProps<R>>): Instance<ColumnPanelProps<R>, ColumnPanelExports<R>>;
    <R>(this: void, internals: Internals, props: ColumnPanelProps<R>): ColumnPanelExports<R>;
    (this: void, internals: Internals, props: ColumnPanelProps): ColumnPanelExports;
}

export interface ColumnPanelExports<R = AnyRecord> {
    engine(): ColumnPanelEngine<R> | null;
}

export type ColumnPanelProps<R = AnyRecord> = Props<ColumnPanelOptions<R>>;

export declare const DurationEditor: Component<DurationEditorProps, EditorExports<DurationEngine>, "value">;

export type DurationEditorProps = Props<DurationEditorOptions>;

export interface EditorExports<E> {
    engine(): E | null;
}

export declare const FilterPanel: FilterPanelComponent;

export interface FilterPanelComponent {
    new <R>(options: ComponentConstructorOptions<FilterPanelProps<R>>): Instance<FilterPanelProps<R>, FilterPanelExports<R>>;
    <R>(this: void, internals: Internals, props: FilterPanelProps<R>): FilterPanelExports<R>;
    (this: void, internals: Internals, props: FilterPanelProps): FilterPanelExports;
}

export interface FilterPanelExports<R = AnyRecord> {
    engine(): FilterPanelEngine<R> | null;
}

export type FilterPanelProps<R = AnyRecord> = Props<FilterPanelOptions<R>>;

export declare const Gantt: GanttComponent;

export interface GanttComponent {
    new <R, U = unknown>(options: ComponentConstructorOptions<GanttProps<R, U>>): Instance<GanttProps<R, U>, GanttExports<R>>;
    <R, U = unknown>(this: void, internals: Internals, props: GanttProps<R, U>): GanttExports<R>;
    (this: void, internals: Internals, props: GanttProps): GanttExports;
}

export interface GanttExports<R = AnyRecord> {
    engine(): GanttEngine<R> | null;
}

export interface GanttProps<R = AnyRecord, U = AnyRecord> extends Props<Omit<GanttOptions<R, U>, 'barContent' | 'tooltip'>> {
    readonly firstView?: boolean | FirstViewOptions | undefined;
    readonly cells?: GridProps<R>['cells'];
    readonly bar?: Snippet<[
        BarContentContext<R>
    ]> | undefined;
    readonly tooltip?: Snippet<[
        GanttTooltipContext<R>
    ]> | undefined;
}

export declare const Graph: GraphComponent;

export interface GraphComponent {
    new <R>(options: ComponentConstructorOptions<GraphProps<R>>): Instance<GraphProps<R>, GraphExports<R>>;
    <R>(this: void, internals: Internals, props: GraphProps<R>): GraphExports<R>;
    (this: void, internals: Internals, props: GraphProps): GraphExports;
}

export interface GraphExports<R = AnyRecord> {
    engine(): GraphEngine<R> | null;
}

export interface GraphNodeArgs<R = AnyRecord> {
    readonly record: R;
    readonly index: number;
}

export interface GraphProps<R = AnyRecord> extends Props<Omit<GraphOptions<R>, 'node'>> {
    readonly node: Snippet<[
        GraphNodeArgs<R>
    ]>;
}

export declare const Grid: GridComponent;

export interface GridCellArgs<R = AnyRecord> {
    readonly value: Scalar;
    readonly record: R;
    readonly column: ColumnDef<R>;
}

export interface GridComponent {
    new <R>(options: ComponentConstructorOptions<GridProps<R>>): Instance<GridProps<R>, GridExports<R>>;
    <R>(this: void, internals: Internals, props: GridProps<R>): GridExports<R>;
    (this: void, internals: Internals, props: GridProps): GridExports;
}

export interface GridEditor {
    readonly component: Component<any>;
    readonly ownsKey?: (e: KeyboardEvent) => boolean;
    readonly ownsFocus?: (el: Element) => boolean;
}

export interface GridExports<R = AnyRecord> {
    engine(): GridEngine<R> | null;
}

export interface GridProps<R = AnyRecord> extends Props<Omit<GridOptions<R>, 'editors' | 'rowDetail'>> {
    readonly firstView?: boolean | FirstViewOptions | undefined;
    readonly rowDetail?: Snippet<[
        RowDetailContext<R>
    ]> | undefined;
    readonly cells?: Readonly<Record<string, Snippet<[
        GridCellArgs<R>
    ]>>> | undefined;
    readonly editors?: Readonly<Record<string, GridEditor>> | undefined;
}

export declare const Kanban: KanbanComponent;

export interface KanbanCardArgs<R = AnyRecord> {
    readonly record: R;
    readonly index: number;
}

export interface KanbanComponent {
    new <R>(options: ComponentConstructorOptions<KanbanProps<R>>): Instance<KanbanProps<R>, KanbanExports<R>>;
    <R>(this: void, internals: Internals, props: KanbanProps<R>): KanbanExports<R>;
    (this: void, internals: Internals, props: KanbanProps): KanbanExports;
}

export interface KanbanExports<R = AnyRecord> {
    engine(): KanbanEngine<R> | null;
}

export interface KanbanProps<R = AnyRecord> extends Props<Omit<KanbanOptions<R>, 'card' | 'editor'>> {
    readonly firstView?: KanbanFirstView<R> | undefined;
    readonly card: Snippet<[
        KanbanCardArgs<R>
    ]>;
    readonly editor?: Component<{
        record: R;
        fields: readonly CardField<R>[];
        onchange: (draft: Partial<R>) => void;
    }> | undefined;
}

export declare const Language: Component<LanguageProps>;

export interface LanguageProps extends LanguageState, Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    readonly children?: Snippet;
}

export declare const PivotPanel: PivotPanelComponent;

export interface PivotPanelComponent {
    new <R>(options: ComponentConstructorOptions<PivotPanelProps<R>>): Instance<PivotPanelProps<R>, PivotPanelExports<R>>;
    <R>(this: void, internals: Internals, props: PivotPanelProps<R>): PivotPanelExports<R>;
    (this: void, internals: Internals, props: PivotPanelProps): PivotPanelExports;
}

export interface PivotPanelExports<R = AnyRecord> {
    engine(): PivotPanelEngine<R> | null;
}

export type PivotPanelProps<R = AnyRecord> = Props<PivotPanelOptions<R>>;

export declare const Plot: PlotComponent;

export interface PlotComponent {
    new <R>(options: ComponentConstructorOptions<PlotProps<R>>): Instance<PlotProps<R>, PlotExports<R>>;
    <R>(this: void, internals: Internals, props: PlotProps<R>): PlotExports<R>;
    (this: void, internals: Internals, props: PlotProps): PlotExports;
}

export interface PlotExports<R = AnyRecord> {
    engine(): PlotEngine<R> | null;
}

export interface PlotProps<R = AnyRecord> extends Props<Omit<PlotOptions<R>, 'tooltipContent'>> {
    readonly tooltipContent?: Snippet<[
        TooltipContext
    ]> | undefined;
}

export declare const RecurrenceEditor: Component<RecurrenceEditorProps, EditorExports<RecurrenceEngine>, "value">;

export type RecurrenceEditorProps = Props<RecurrenceEditorOptions>;

export declare const Scheduler: SchedulerComponent;

export interface SchedulerComponent {
    new <R, U = unknown>(options: ComponentConstructorOptions<SchedulerProps<R, U>>): Instance<SchedulerProps<R, U>, SchedulerExports<R>>;
    <R, U = unknown>(this: void, internals: Internals, props: SchedulerProps<R, U>): SchedulerExports<R>;
    (this: void, internals: Internals, props: SchedulerProps): SchedulerExports;
}

export interface SchedulerExports<R = AnyRecord> {
    engine(): SchedulerEngine<R> | null;
}

export interface SchedulerProps<R = AnyRecord, U = AnyRecord> extends Props<Omit<SchedulerOptions<R, U>, 'editor' | 'eventContent' | 'resourceContent' | 'tooltip'>> {
    readonly firstView?: boolean | FirstViewOptions | undefined;
    readonly editor?: Component<{
        record: R;
        occurrence: Occurrence;
        onchange: (draft: Partial<R>) => void;
    }> | undefined;
    readonly editorFactory?: EventEditorFactory<R> | undefined;
    readonly event?: Snippet<[
        EventContentContext<R>
    ]> | undefined;
    readonly resource?: Snippet<[
        SchedulerResourceContext<U>
    ]> | undefined;
    readonly tooltip?: Snippet<[
        SchedulerTooltipContext<R>
    ]> | undefined;
}

export declare const TimeEditor: Component<TimeEditorProps, EditorExports<TimeEngine>, "value">;

export type TimeEditorProps = Props<TimeEditorOptions>;

export declare const TimeRangeEditor: Component<TimeRangeEditorProps, EditorExports<RangeEngine>, "value">;

export interface TimeRangeEditorProps extends Props<Omit<TimeRangeEditorOptions, 'start' | 'end'>> {
    readonly value: TimeRange;
}

export declare const TimelineView: TimelineViewComponent;

export interface TimelineViewComponent {
    new <R, L = unknown, P = unknown>(options: ComponentConstructorOptions<TimelineViewProps<R, L, P>>): Instance<TimelineViewProps<R, L, P>, TimelineViewExports<R>>;
    <R, L = unknown, P = unknown>(this: void, internals: Internals, props: TimelineViewProps<R, L, P>): TimelineViewExports<R>;
    (this: void, internals: Internals, props: TimelineViewProps): TimelineViewExports;
}

export interface TimelineViewExports<R = AnyRecord> {
    engine(): TimelineEngine<R> | null;
}

export interface TimelineViewProps<R = AnyRecord, L = AnyRecord, P = AnyRecord> extends Props<Omit<TimelineViewOptions<R, L, P>, 'itemContent' | 'tooltip'>> {
    readonly firstView?: boolean | FirstViewOptions | undefined;
    readonly item?: Snippet<[
        ItemContentContext<R>
    ]> | undefined;
    readonly tooltip?: Snippet<[
        TimelineViewTooltipContext<R>
    ]> | undefined;
}

export declare const WorkCalendarEditor: Component<WorkCalendarEditorProps, EditorExports<WorkCalendarEngine>, "value">;

export type WorkCalendarEditorProps = Props<WorkCalendarEditorOptions>;
```
