# @flowact/react API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export declare const Chart: <R>(asked: ChartProps<R>) => ReactNode;

export interface ChartProps<R> extends ChartOptions<R> {
    readonly className?: string;
    readonly style?: CSSProperties;
    readonly ref?: Ref<ChartEngine<R>>;
}

export declare const ColumnPanel: <R>(asked: ColumnPanelProps<R>) => ReactNode;

export interface ColumnPanelProps<R> extends ColumnPanelOptions<R> {
    readonly className?: string;
    readonly style?: CSSProperties;
    readonly ref?: Ref<ColumnPanelEngine<R>>;
}

export declare const DurationEditor: (asked: DurationEditorProps) => ReactNode;

export type DurationEditorProps = DurationEditorOptions & HostProps<DurationEngine>;

export declare const FilterPanel: <R>(asked: FilterPanelProps<R>) => ReactNode;

export interface FilterPanelProps<R> extends FilterPanelOptions<R> {
    readonly className?: string;
    readonly style?: CSSProperties;
    readonly ref?: Ref<FilterPanelEngine<R>>;
}

export declare const Gantt: <R>(asked: GanttProps<R>) => ReactNode;

export interface GanttProps<R> extends Omit<GanttOptions<R>, 'columns' | 'barContent' | 'tooltip'> {
    readonly columns: readonly GridColumn<R>[];
    readonly renderBar?: (ctx: BarContentContext<R>) => ReactNode;
    readonly renderTooltip?: (ctx: GanttTooltipContext<R>) => ReactNode;
    readonly firstView?: boolean | FirstViewOptions | undefined;
    readonly className?: string;
    readonly style?: CSSProperties;
    readonly ref?: Ref<GanttEngine<R>>;
}

export declare const Graph: <R>(asked: GraphProps<R>) => ReactNode;

export interface GraphProps<R> extends Omit<GraphOptions<R>, 'node'> {
    readonly renderNode: (record: R, index: number) => ReactNode;
    readonly className?: string;
    readonly style?: CSSProperties;
    readonly ref?: Ref<GraphEngine<R>>;
}

export declare const Grid: <R>(asked: GridProps<R>) => ReactNode;

export interface GridColumn<R> extends ColumnDef<R> {
    readonly cell?: (value: Scalar, record: R) => ReactNode;
}

export interface GridEditor<R> {
    readonly component: ComponentType<GridEditorProps<R>>;
    readonly ownsKey?: (e: KeyboardEvent) => boolean;
    readonly ownsFocus?: (el: Element) => boolean;
}

export interface GridEditorProps<R> {
    readonly value: Scalar;
    readonly typed: string | null;
    readonly column: ColumnDef<R>;
    readonly record: R;
    readonly onChange: (draft: Scalar) => void;
    readonly aria: Readonly<Record<string, string>>;
}

export interface GridProps<R> extends Omit<GridOptions<R>, 'columns' | 'editors' | 'rowDetail'> {
    readonly columns: readonly GridColumn<R>[];
    readonly editors?: Readonly<Record<string, GridEditor<R>>>;
    readonly rowDetail?: (record: R, id: Id) => ReactNode;
    readonly firstView?: boolean | FirstViewOptions | undefined;
    readonly className?: string;
    readonly style?: CSSProperties;
    readonly ref?: Ref<GridEngine<R>>;
}

export declare const Kanban: <R>(asked: KanbanProps<R>) => ReactNode;

export interface KanbanEditorProps<R> {
    readonly record: R;
    readonly fields: readonly CardField<R>[];
    readonly onChange: (draft: Partial<R>) => void;
}

export interface KanbanProps<R> extends Omit<KanbanOptions<R>, 'card' | 'editor'> {
    readonly renderCard: (record: R, index: number) => ReactNode;
    readonly editor?: ComponentType<KanbanEditorProps<R>>;
    readonly firstView?: KanbanFirstView<R> | undefined;
    readonly className?: string;
    readonly style?: CSSProperties;
    readonly ref?: Ref<KanbanEngine<R>>;
}

export declare function Language({ pack, locale, className, children, ...rest }: LanguageProps): ReactNode;

export interface LanguageProps extends LanguageState, Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
    readonly children?: ReactNode;
}

export declare const PivotPanel: <R>(asked: PivotPanelProps<R>) => ReactNode;

export interface PivotPanelProps<R> extends PivotPanelOptions<R> {
    readonly className?: string;
    readonly style?: CSSProperties;
    readonly ref?: Ref<PivotPanelEngine<R>>;
}

export declare const Plot: <R>(asked: PlotProps<R>) => ReactNode;

export interface PlotProps<R> extends Omit<PlotOptions<R>, 'tooltipContent'> {
    readonly renderTooltip?: (ctx: TooltipContext) => ReactNode;
    readonly className?: string;
    readonly style?: CSSProperties;
    readonly ref?: Ref<PlotEngine<R>>;
}

export declare const RecurrenceEditor: (asked: RecurrenceEditorProps) => ReactNode;

export interface RecurrenceEditorProps extends RecurrenceEditorOptions, HostProps<RecurrenceEngine> {
}

export declare const Scheduler: <R, U = unknown>(asked: SchedulerProps<R, U>) => ReactNode;

export interface SchedulerEditorProps<R> {
    readonly record: R;
    readonly occurrence: Occurrence;
    readonly onChange: (draft: Partial<R>) => void;
}

export interface SchedulerProps<R, U = unknown> extends Omit<SchedulerOptions<R, U>, 'editor' | 'eventContent' | 'resourceContent' | 'tooltip'> {
    readonly editor?: ComponentType<SchedulerEditorProps<R>>;
    readonly editorFactory?: EventEditorFactory<R>;
    readonly renderEvent?: (ctx: EventContentContext<R>) => ReactNode;
    readonly renderResource?: (ctx: SchedulerResourceContext<U>) => ReactNode;
    readonly renderTooltip?: (ctx: SchedulerTooltipContext<R>) => ReactNode;
    readonly firstView?: boolean | FirstViewOptions | undefined;
    readonly className?: string;
    readonly style?: CSSProperties;
    readonly ref?: Ref<SchedulerEngine<R>>;
}

export declare const TimeEditor: (asked: TimeEditorProps) => ReactNode;

export interface TimeEditorProps extends TimeEditorOptions, HostProps<TimeEngine> {
}

export declare const TimeRangeEditor: (asked: TimeRangeEditorProps) => ReactNode;

export interface TimeRangeEditorProps extends Omit<TimeRangeEditorOptions, 'start' | 'end'>, HostProps<RangeEngine> {
    readonly value: TimeRange;
}

export declare const TimelineView: <R, L = unknown, P = unknown>(asked: TimelineViewProps<R, L, P>) => ReactNode;

export interface TimelineViewProps<R, L = unknown, P = unknown> extends Omit<TimelineViewOptions<R, L, P>, 'itemContent' | 'tooltip'> {
    readonly renderItem?: (ctx: ItemContentContext<R>) => ReactNode;
    readonly renderTooltip?: (ctx: TimelineViewTooltipContext<R>) => ReactNode;
    readonly firstView?: boolean | FirstViewOptions | undefined;
    readonly className?: string;
    readonly style?: CSSProperties;
    readonly ref?: Ref<TimelineEngine<R>>;
}

export declare function VirtualList<T>(props: VirtualListProps<T>): ReactNode;

export interface VirtualListProps<T> {
    readonly count: number;
    readonly rowHeight: number;
    readonly item: (index: number) => T;
    readonly renderRow: (item: T, index: number) => ReactNode;
    readonly className?: string;
    readonly style?: CSSProperties;
}

export declare const WorkCalendarEditor: (asked: WorkCalendarEditorProps) => ReactNode;

export interface WorkCalendarEditorProps extends WorkCalendarEditorOptions, HostProps<WorkCalendarEngine> {
}
```
