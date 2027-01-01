# @flowact/chart API

Public surface of the package's `.` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run `node tools/check-api.mjs --update` and review the diff with the change that caused it.

```ts
export type AxisScaleType = 'band' | 'point' | 'linear' | 'log' | 'symlog' | 'sqrt';

export type BarLabels = 'value' | ((value: number, category: Category) => string | null | undefined);

export interface BarMessages {
    describe(series: string, count: number, first: string, last: string, low: string, high: string): string;
    readonly start: string;
    readonly end: string;
    range(start: string, end: string): string;
    step(low: string, high: string): string;
    below(high: string): string;
    above(low: string): string;
}

export interface BarOptions<R> extends CartesianOptions {
    readonly value: Field<R, number>;
    readonly messages?: Partial<BarMessages>;
    readonly stack?: string;
    readonly stackOffset?: StackOffset;
    readonly stackOrder?: StackOrder;
    readonly labels?: BarLabels | 'total';
    readonly labelPlacement?: 'center' | 'outside';
    readonly colorMap?: ColorMap<number>;
    readonly radius?: number;
    readonly minSize?: number;
    readonly error?: ErrorBars<R>;
}

export interface BoxPlotMessages {
    describe(series: string, count: number, lowest: string, highest: string): string;
    readonly low: string;
    readonly q1: string;
    readonly median: string;
    readonly q3: string;
    readonly high: string;
    readonly outliers: string;
    outliersOf(series: string): string;
    say(box: {
        readonly low: string;
        readonly q1: string;
        readonly median: string;
        readonly q3: string;
        readonly high: string;
        readonly outliers: readonly string[];
    }): string;
}

export type BoxPlotOptions<R> = BoxPlotBase & (BoxPlotSummary<R> | BoxPlotValues<R>);

export interface BoxPlotSummary<R> {
    readonly low: Field<R, number>;
    readonly high: Field<R, number>;
    readonly q1: Field<R, number>;
    readonly q3: Field<R, number>;
    readonly median: Field<R, number>;
    readonly outliers?: Field<R, readonly number[]>;
    readonly values?: undefined;
}

export interface BoxPlotValues<R> {
    readonly values: Field<R, number | readonly number[]>;
    readonly low?: undefined;
    readonly high?: undefined;
    readonly q1?: undefined;
    readonly q3?: undefined;
    readonly median?: undefined;
    readonly outliers?: undefined;
}

export interface BucketData extends BucketResult {
    readonly aggregate?: string;
}

export interface BulletMessages {
    describe(series: string, count: number, reached: number): string;
    readonly value: string;
    readonly target: string;
    say(value: string, target: string | null): string;
}

export interface BulletOptions<R> extends CartesianOptions {
    readonly value: Field<R, number>;
    readonly target?: Field<R, number>;
    readonly ranges?: readonly BulletRange<R>[];
    readonly messages?: Partial<BulletMessages>;
}

export interface BulletRange<R> {
    readonly to: Field<R, number>;
    readonly label: string;
    readonly color?: string;
}

export type CandlePart = 'start' | 'max' | 'min' | 'end';

export interface CandlestickMessages {
    readonly start: string;
    readonly max: string;
    readonly min: string;
    readonly end: string;
    value(head: string, text: string): string;
    rise(series: string): string;
    fall(series: string): string;
    describe(series: string, count: number, first: string, last: string, low: string, high: string): string;
}

export interface CandlestickOptions<R> extends Omit<CartesianOptions, 'format'> {
    readonly start: Field<R, number>;
    readonly max: Field<R, number>;
    readonly min: Field<R, number>;
    readonly end: Field<R, number>;
    readonly width?: number;
    readonly format?: (value: number, part: CandlePart) => string;
    readonly messages?: Partial<CandlestickMessages>;
}

export interface CanvasLimits {
    readonly points?: number;
    readonly sizedPoints?: number;
    readonly rects?: number;
}

export interface CartesianOptions extends SeriesOptions {
    readonly x?: string;
    readonly y?: string;
}

export type Category = string | number;

export interface ChangeData {
    readonly kind: 'changes';
    readonly changes: readonly FieldChange[];
    readonly field: string;
    readonly unit?: BucketUnit;
    readonly series?: (value: unknown) => string | null;
    readonly order?: readonly string[];
    readonly shape?: 'area' | 'line' | 'bar';
    readonly amount?: (id: Id) => number;
    readonly range?: WallRange;
}

export interface Chart<R> {
    setData(data: ChartData<R>): void;
    setAreas(areas: readonly ChartRange[]): void;
    setRangeButtons(buttons: readonly ChartRange[]): void;
    destroy(): void;
}

export type ChartData<R> = RecordData<R> | ChangeData | DurationData<R> | ValueData<R> | BucketData;

export interface ChartMessages {
    readonly chart: string;
    summary(name: string, count: number, from: string, to: string): string;
    empty(name: string): string;
    changes(name: string, from: string, to: string, counts: readonly {
        readonly series: string;
        readonly count: number;
    }[]): string;
    totals(name: string, from: string, to: string, counts: readonly {
        readonly series: string;
        readonly count: number;
    }[]): string;
    durations(name: string, count: number, bin: string, to: string): string;
    series(key: string): string;
    today(time: string): string;
    area(label: string, from: string, to: string): string;
    marked(summary: string, parts: readonly string[]): string;
    readonly ranges: string;
    cell(date: string, value: string | null): string;
    readonly noValue: string;
    level(from: string, to: string): string;
    readonly zoom: string;
    shown(from: string, to: string): string;
    readonly table: string;
    readonly time: string;
    readonly duration: string;
    readonly value: string;
    span(from: string, to: string): string;
    point(at: string, values: readonly {
        readonly series: string;
        readonly value: string;
    }[]): string;
    brushed(point: string, from: string, to: string): string;
    trend(count: number, first: string, last: string, low: string, high: string): string;
}

export interface ChartOptions<R> {
    readonly data: ChartData<R>;
    readonly zone?: string;
    readonly locale?: string;
    readonly hourCycle?: NonNullable<DateTextOptions['hourCycle']>;
    readonly calendarSystem?: string;
    readonly weekStart?: number;
    readonly label?: string;
    readonly messages?: Partial<ChartMessages>;
    readonly icons?: IconMap;
    readonly now?: () => WallTime;
    readonly today?: boolean;
    readonly areas?: readonly ChartRange[];
    readonly rangeButtons?: readonly ChartRange[];
    readonly zoom?: boolean;
    readonly brush?: boolean;
    readonly onBrush?: (range: WallRange | null) => void;
    readonly onPress?: (press: PressInfo<R>) => void;
    readonly onMenu?: (menu: MarkMenuInfo<R>) => void;
}

export interface ChartRange {
    readonly from: WallTime;
    readonly to: WallTime;
    readonly label: string;
}

export type ChartSceneOptions = SceneOptions;

export type ColorMap<C = unknown> = ContinuousColorMap | PiecewiseColorMap | OrdinalColorMap<C>;

export interface ContinuousColorMap {
    readonly type: 'continuous';
    readonly min: number;
    readonly max: number;
    readonly colors: readonly string[];
    readonly unknown?: string;
}

export declare const DEFAULT_BAR_MESSAGES: BarMessages;

export declare const DEFAULT_BOX_PLOT_MESSAGES: BoxPlotMessages;

export declare const DEFAULT_BULLET_MESSAGES: BulletMessages;

export declare const DEFAULT_CANDLESTICK_MESSAGES: CandlestickMessages;

export declare const DEFAULT_DRILL_MESSAGES: DrillMessages;

export declare const DEFAULT_ERROR_BAR_MESSAGES: ErrorBarMessages;

export declare const DEFAULT_FUNNEL_MESSAGES: FunnelMessages;

export declare const DEFAULT_GAUGE_MESSAGES: GaugeMessages;

export declare const DEFAULT_HEATMAP_MESSAGES: HeatmapMessages;

export declare const DEFAULT_HISTOGRAM_MESSAGES: HistogramMessages;

export declare const DEFAULT_LINE_MESSAGES: LineMessages;

export declare const DEFAULT_MESSAGES: Required<ChartMessages>;

export declare const DEFAULT_OVERVIEW_MESSAGES: OverviewMessages;

export declare const DEFAULT_PIE_MESSAGES: PieMessages;

export declare const DEFAULT_PLOT_MESSAGES: PlotMessages;

export declare const DEFAULT_RADAR_MESSAGES: RadarMessages;

export declare const DEFAULT_RADIAL_MESSAGES: RadialMessages;

export declare const DEFAULT_RANGE_AREA_MESSAGES: RangeAreaMessages;

export declare const DEFAULT_SANKEY_MESSAGES: SankeyMessages;

export declare const DEFAULT_SCATTER_MESSAGES: ScatterMessages;

export declare const DEFAULT_TOOLBAR_MESSAGES: ToolbarMessages;

export declare const DEFAULT_TREEMAP_MESSAGES: TreemapMessages;

export declare const DEFAULT_WATERFALL_MESSAGES: WaterfallMessages;

export interface DrillLevel {
    readonly series?: readonly Series<any>[];
    readonly dataset?: readonly any[];
    readonly x?: readonly (PlotAxis<any, 'bottom' | 'top'> | TimeAxis<any>)[];
    readonly y?: readonly PlotAxis<any, 'start' | 'end'>[];
    readonly rotation?: readonly RotationAxis<any>[];
    readonly radius?: readonly RadiusAxis<any>[];
    readonly references?: readonly PlotReference[];
}

export interface DrillMessages {
    readonly path: string;
    name(plot: string, labels: readonly string[]): string;
    opened(label: string, level: number): string;
    opens(point: string): string;
    failed(label: string, error: unknown): string;
    readonly retry: string;
}

export interface DrillStep {
    readonly id: string | number;
    readonly label: string;
}

export interface DurationData<R> {
    readonly kind: 'durations';
    readonly records: readonly R[];
    readonly start: Pick<TimeField<R>, 'read'>;
    readonly end: Pick<TimeField<R>, 'read'>;
    readonly bin: number;
    readonly measure?: 'wall' | 'elapsed' | Pick<WorkCalendar, 'workBetween'>;
}

export interface ErrorBarMessages {
    readonly value: string;
    readonly low: string;
    readonly high: string;
    say(point: string, low: string | null, high: string | null): string;
}

export type ErrorBarOptions<R> = ErrorBarBase & ({
    readonly margin: Field<R, number>;
    readonly low?: undefined;
    readonly high?: undefined;
} | {
    readonly margin?: undefined;
    readonly low?: Field<R, number>;
    readonly high?: Field<R, number>;
});

export interface ErrorBars<R> {
    readonly [ERRORS]: (row: R) => void;
}

export type Field<R, V> = (unknown extends R ? string : keyof R & string) | ((row: R, index: number) => V | null | undefined);

export type FunnelCurve = 'linear' | 'linear-sharp' | 'step' | 'pyramid' | 'step-pyramid';

export interface FunnelMessages {
    describe(series: string, count: number, first: string, last: string): string;
    readonly share: string;
}

export interface FunnelOptions<R> extends SeriesOptions {
    readonly category: Field<R, Category>;
    readonly value: Field<R, number>;
    readonly curve?: FunnelCurve;
    readonly gap?: number;
    readonly cornerRadius?: number;
    readonly variant?: 'filled' | 'outlined';
    readonly orientation?: 'vertical' | 'horizontal';
    readonly direction?: 'auto' | 'increasing' | 'decreasing';
    readonly labels?: false | 'value' | 'percent' | 'category' | ((section: FunnelSection) => string);
    readonly labelPlacement?: 'center' | 'outside';
    readonly messages?: Partial<FunnelMessages>;
}

export interface FunnelSection {
    readonly category: Category;
    readonly value: number;
    readonly share: number | null;
}

export type GaugeLength = number | `${number}%`;

export interface GaugeMessages {
    readonly measure: string;
    readonly value: string;
    readonly min: string;
    readonly max: string;
    valueText(value: string, place: -1 | 0 | 1, min: string, max: string): string;
    describe(series: string, value: string, min: string, max: string): string;
}

export interface GaugeOptions extends SeriesOptions {
    readonly value: number | null;
    readonly min?: number;
    readonly max?: number;
    readonly startAngle?: number;
    readonly endAngle?: number;
    readonly innerRadius?: GaugeLength;
    readonly outerRadius?: GaugeLength;
    readonly cornerRadius?: GaugeLength;
    readonly text?: (value: number, min: number, max: number) => string;
    readonly messages?: Partial<GaugeMessages>;
}

export interface HeatmapMessages {
    describe(series: string, cells: number, values: number, low: string, high: string): string;
    cell(x: string, y: string): string;
    step(low: string, high: string): string;
    below(high: string): string;
    above(low: string): string;
}

export interface HeatmapOptions<R> extends CartesianOptions {
    readonly value: Field<R, number>;
    readonly colorMap?: ContinuousColorMap | PiecewiseColorMap;
    readonly labels?: boolean;
    readonly messages?: Partial<HeatmapMessages>;
}

export interface HistogramMessages {
    describe(series: string, values: number, bins: number, from: string, to: string, most: {
        readonly from: string;
        readonly to: string;
        readonly count: string;
    }): string;
    range(from: string, to: string): string;
    readonly bin: string;
}

export interface HistogramOptions<R> extends Pick<BarOptions<R>, 'id' | 'label' | 'color' | 'format' | 'x' | 'y' | 'stack' | 'labelPlacement' | 'radius' | 'minSize'> {
    readonly value: Field<R, number>;
    readonly bins?: number;
    readonly binWidth?: number;
    readonly labels?: 'value' | ((count: number) => string | null | undefined);
    readonly messages?: Partial<HistogramMessages>;
}

export type IconMap = Partial<Record<IconName, string>>;

export type IconName = 'chevron-down' | 'chevron-up' | 'chevron-left' | 'chevron-right' | 'more-vertical' | 'more-horizontal' | 'x' | 'plus' | 'minus' | 'check' | 'calendar' | 'clock' | 'search' | 'filter' | 'sort-asc' | 'sort-desc' | 'arrow-up' | 'arrow-down' | 'zoom-in' | 'zoom-out' | 'reset' | 'today' | 'repeat' | 'settings' | 'grip-vertical' | 'trash' | 'pencil' | 'link' | 'alert' | 'info' | 'maximize' | 'download';

export type LineCurve = 'linear' | 'monotoneX' | 'natural' | 'step' | 'stepBefore' | 'stepAfter';

export interface LineMessages {
    describe(series: string, count: number, first: string, last: string, low: string, high: string): string;
}

export interface LineOptions<R> extends CartesianOptions {
    readonly value: Field<R, number>;
    readonly curve?: LineCurve;
    readonly marks?: boolean;
    readonly shape?: MarkerShape;
    readonly connectNulls?: boolean;
    readonly area?: boolean;
    readonly baseline?: number | 'min' | 'max';
    readonly stack?: string;
    readonly stackOffset?: StackOffset;
    readonly stackOrder?: StackOrder;
    readonly labels?: 'value' | ((value: number, index: number) => string);
    readonly error?: ErrorBars<R>;
    readonly messages?: Partial<LineMessages>;
}

export interface MarkMenuInfo<R> extends PressInfo<R> {
    readonly x: number;
    readonly y: number;
}

export type MarkerShape = 'circle' | 'square' | 'diamond' | 'triangle' | 'cross' | 'star';

export interface OverviewMessages {
    readonly zoomIn: string;
    readonly zoomOut: string;
}

export type PathData = readonly (number | 'M' | 'L' | 'C' | 'Z')[];

export interface PieMessages {
    describe(series: string, count: number, total: string, largest: string, share: string): string;
    readonly share: string;
}

export interface PieOptions<R> extends SeriesOptions {
    readonly category: Field<R, Category>;
    readonly value: Field<R, number>;
    readonly innerRadius?: PieRadius;
    readonly outerRadius?: PieRadius;
    readonly padAngle?: number;
    readonly cornerRadius?: number;
    readonly startAngle?: number;
    readonly endAngle?: number;
    readonly labels?: 'value' | 'percent' | 'category' | ((slice: PieSlice) => string);
    readonly minLabelAngle?: number;
    readonly messages?: Partial<PieMessages>;
}

export type PieRadius = number | `${number}%`;

export interface PieSlice {
    readonly category: Category;
    readonly value: number;
    readonly share: number;
}

export interface PiecewiseColorMap {
    readonly type: 'piecewise';
    readonly thresholds: readonly number[];
    readonly colors: readonly string[];
    readonly unknown?: string;
}

export interface Plot<R> {
    update(options: PlotUpdate<R>): void;
    setDataset(rows: readonly R[]): void;
    setSeries(series: readonly Series<R>[]): void;
    setAxes(axes: {
        readonly x?: readonly (PlotAxis<R, 'bottom' | 'top'> | TimeAxis<R>)[];
        readonly y?: readonly PlotAxis<R, 'start' | 'end'>[];
        readonly rotation?: readonly RotationAxis<R>[];
        readonly radius?: readonly RadiusAxis<R>[];
    }): void;
    setLoading(loading: boolean): void;
    setHidden(hidden: readonly (string | PlotItem)[]): void;
    setZoom(zoom: readonly PlotRange[]): void;
    setHighlight(item: PlotItem | null): void;
    setTooltipItem(item: PlotItem | null): void;
    setDrill(path: readonly DrillStep[]): void;
    layout(): PlotLayout | null;
    destroy(): void;
}

export interface PlotAnimation {
    readonly [ANIMATION]: true;
}

export interface PlotAxis<R, P extends string> {
    readonly id?: string;
    readonly scale?: AxisScaleType;
    readonly field?: Field<R, Category>;
    readonly categories?: readonly Category[];
    readonly min?: number;
    readonly max?: number;
    readonly domainLimit?: 'nice' | 'strict';
    readonly tickCount?: number;
    readonly tickInterval?: number;
    readonly reverse?: boolean;
    readonly position?: P | 'none';
    readonly label?: string;
    readonly format?: (value: Category) => string;
    readonly size?: number;
    readonly groups?: readonly ((category: Category) => Category)[];
    readonly zoom?: boolean | PlotAxisZoom;
    readonly brush?: boolean;
}

export interface PlotAxisZoom {
    readonly min?: number;
    readonly slider?: boolean | PlotOverview;
    readonly filter?: 'keep' | 'discard';
}

export interface PlotCursor {
    readonly [CURSOR]: true;
}

export interface PlotDrill<R> {
    readonly [DRILL]: (rows: readonly R[]) => void;
}

export interface PlotDrillOptions<R> {
    into(mark: Omit<PressInfo<R>, 'event'>, path: readonly DrillStep[]): DrillStep | null;
    load(path: readonly DrillStep[], from: {
        readonly rows: readonly R[];
        readonly signal: AbortSignal;
    }): DrillLevel | Promise<DrillLevel>;
    readonly messages?: Partial<DrillMessages>;
}

export interface PlotHighlight {
    readonly [HIGHLIGHT]: true;
}

export interface PlotHighlightOptions {
    readonly scope?: 'item' | 'series' | 'none';
    readonly fade?: 'series' | 'global' | 'none';
    readonly axis?: 'line' | 'band' | 'none';
}

export interface PlotItem {
    readonly series: string;
    readonly index: number;
}

export interface PlotLayout {
    readonly area: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
    };
    readonly center: {
        readonly x: number;
        readonly y: number;
    };
    readonly rtl: boolean;
    x(id?: string): (value: string | number) => number;
    y(id?: string): (value: string | number) => number;
    rotation(id?: string): (value: string | number) => number;
    radius(id?: string): (value: string | number) => number;
}

export interface PlotLegend {
    readonly [LEGEND]: true;
}

export interface PlotLegendClick {
    readonly series: string;
    readonly index: number;
    readonly label: string;
}

export interface PlotLegendOptions {
    readonly position?: 'top' | 'bottom' | 'start' | 'end';
    readonly direction?: 'row' | 'column';
    readonly toggle?: boolean;
}

export type PlotMark = (PlotPaint & {
    readonly kind: 'rect';
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly radius?: number;
}) | (PlotPaint & {
    readonly kind: 'line';
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
}) | (PlotPaint & {
    readonly kind: 'path';
    readonly d: PathData;
}) | (PlotPaint & {
    readonly kind: 'circle';
    readonly cx: number;
    readonly cy: number;
    readonly r: number;
}) | PlotText | {
    readonly kind: 'clip';
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly items: readonly PlotMark[];
};

export interface PlotMessages {
    readonly plot: string;
    summary(name: string, parts: readonly string[]): string;
    empty(name: string): string;
    readonly emptyText: string;
    loading(name: string): string;
    readonly loadingText: string;
    readonly table: string;
    readonly category: string;
    series(n: number): string;
    part(series: string, head: string): string;
    point(series: string, label: string, values: readonly string[]): string;
    readonly noValue: string;
    zoom(axis: string | undefined): string;
    shown(from: string, to: string): string;
    brushed(point: string, from: string, to: string): string;
}

export interface PlotOptions<R> {
    readonly series: readonly Series<R>[];
    readonly dataset?: readonly R[];
    readonly x?: readonly (PlotAxis<R, 'bottom' | 'top'> | TimeAxis<R>)[];
    readonly y?: readonly PlotAxis<R, 'start' | 'end'>[];
    readonly rotation?: readonly RotationAxis<R>[];
    readonly radius?: readonly RadiusAxis<R>[];
    readonly label?: string;
    readonly locale?: string;
    readonly messages?: Partial<PlotMessages>;
    readonly partMessages?: PlotPartMessages;
    readonly icons?: IconMap;
    readonly loading?: boolean;
    readonly legend?: boolean | PlotLegend;
    readonly hidden?: readonly (string | PlotItem)[];
    readonly onHiddenChange?: (hidden: readonly (string | PlotItem)[]) => void;
    readonly onLegendClick?: (item: PlotLegendClick) => void;
    readonly overlay?: (layout: PlotLayout) => readonly PlotMark[];
    readonly zoom?: PlotZoom;
    readonly zoomed?: readonly PlotRange[];
    readonly onZoomChange?: (zoom: readonly PlotRange[]) => void;
    readonly onBrush?: (range: PlotRange | null) => void;
    readonly references?: readonly PlotReference[];
    readonly toolbar?: PlotToolbar<R>;
    readonly renderer?: PlotRenderer;
    readonly highlight?: PlotHighlight;
    readonly highlighted?: PlotItem | null;
    readonly onHighlightChange?: (item: PlotItem | null) => void;
    readonly animation?: PlotAnimation;
    readonly tooltip?: PlotTooltip;
    readonly tooltipContent?: (ctx: TooltipContext) => Node | string | null;
    readonly tooltipItem?: PlotItem | null;
    readonly onTooltipItemChange?: (item: PlotItem | null) => void;
    readonly cursor?: PlotCursor;
    readonly onPress?: (press: PressInfo<R>) => void;
    readonly onMenu?: (menu: MarkMenuInfo<R>) => void;
    readonly drill?: PlotDrill<R>;
    readonly drilled?: readonly DrillStep[];
    readonly onDrillChange?: (path: readonly DrillStep[]) => void;
}

export interface PlotOverview {
    readonly [OVERVIEW]: true;
}

export interface PlotPaint {
    readonly fill?: string;
    readonly stroke?: string;
    readonly strokeWidth?: number;
    readonly dash?: readonly number[];
    readonly opacity?: number;
}

export interface PlotPartMessages {
    readonly bar?: Partial<BarMessages> | undefined;
    readonly boxPlot?: Partial<BoxPlotMessages> | undefined;
    readonly bullet?: Partial<BulletMessages> | undefined;
    readonly candlestick?: Partial<CandlestickMessages> | undefined;
    readonly drill?: Partial<DrillMessages> | undefined;
    readonly errorBars?: Partial<ErrorBarMessages> | undefined;
    readonly funnel?: Partial<FunnelMessages> | undefined;
    readonly gauge?: Partial<GaugeMessages> | undefined;
    readonly heatmap?: Partial<HeatmapMessages> | undefined;
    readonly histogram?: Partial<HistogramMessages> | undefined;
    readonly line?: Partial<LineMessages> | undefined;
    readonly pie?: Partial<PieMessages> | undefined;
    readonly radar?: Partial<RadarMessages> | undefined;
    readonly radial?: Partial<RadialMessages> | undefined;
    readonly rangeArea?: Partial<RangeAreaMessages> | undefined;
    readonly sankey?: Partial<SankeyMessages> | undefined;
    readonly scatter?: Partial<ScatterMessages> | undefined;
    readonly overview?: Partial<OverviewMessages> | undefined;
    readonly toolbar?: Partial<ToolbarMessages> | undefined;
    readonly treemap?: Partial<TreemapMessages> | undefined;
    readonly waterfall?: Partial<WaterfallMessages> | undefined;
}

export interface PlotRange {
    readonly axis: string;
    readonly from: number;
    readonly to: number;
}

export interface PlotReference {
    readonly [REFERENCE]: true;
}

export interface PlotRenderer {
    readonly [RENDERER]: true;
}

export type PlotSceneOptions = SceneOptions;

export interface PlotText {
    readonly kind: 'text';
    readonly x: number;
    readonly y: number;
    readonly text: string;
    readonly anchor: 'start' | 'middle' | 'end';
    readonly baseline?: 'alphabetic' | 'central';
    readonly size?: number;
    readonly weight?: 400 | 600 | 700;
    readonly fill?: string;
    readonly halo?: boolean;
}

export interface PlotTool<R> {
    readonly label: string;
    readonly icon?: PlotToolIcon;
    run(plot: Plot<R>): void;
}

export type PlotToolIcon = 'zoom-in' | 'zoom-out' | 'reset' | 'download';

export interface PlotToolbar<R> {
    readonly [TOOLBAR]: (plot: Plot<R>) => void;
}

export interface PlotToolbarOptions {
    readonly messages?: Partial<ToolbarMessages>;
    readonly icons?: IconMap;
}

export interface PlotTooltip {
    readonly [TOOLTIP]: true;
}

export type PlotUpdate<R> = {
    readonly [K in 'series' | 'dataset' | 'x' | 'y' | 'rotation' | 'radius' | 'loading' | 'hidden' | 'references' | 'animation' | 'highlighted' | 'zoomed' | 'tooltipItem' | 'cursor' | 'drilled']?: PlotOptions<R>[K] | undefined;
};

export interface PlotZoom {
    readonly [ZOOM]: true;
}

export interface PolarAxis<R> {
    readonly id?: string;
    readonly scale?: AxisScaleType;
    readonly field?: Field<R, Category>;
    readonly categories?: readonly Category[];
    readonly min?: number;
    readonly max?: number;
    readonly domainLimit?: 'nice' | 'strict';
    readonly tickCount?: number;
    readonly tickInterval?: number;
    readonly reverse?: boolean;
    readonly position?: 'none';
    readonly label?: string;
    readonly format?: (value: Category) => string;
}

export interface PolarOptions extends SeriesOptions {
    readonly rotation?: string;
    readonly radius?: string;
}

export interface PressInfo<R> {
    readonly series?: string;
    readonly index: number;
    readonly row?: R;
    readonly event: Event;
}

export interface RadarMessages {
    describe(series: string, count: number, metric: string, value: string, max: string): string;
}

export interface RadarOptions<R> extends PolarOptions {
    readonly value: Field<R, number>;
    readonly min?: number | Field<R, number>;
    readonly max?: number | Field<R, number>;
    readonly fill?: boolean;
    readonly marks?: boolean;
    readonly shape?: MarkerShape;
    readonly ticks?: boolean;
    readonly messages?: Partial<RadarMessages>;
}

export interface RadialBarOptions<R> extends PolarOptions {
    readonly value: Field<R, number>;
    readonly messages?: Partial<RadialMessages>;
    readonly stack?: string;
    readonly stackOffset?: StackOffset;
    readonly stackOrder?: StackOrder;
    readonly gap?: number;
    readonly cornerRadius?: number;
}

export interface RadialLineOptions<R> extends PolarOptions {
    readonly value: Field<R, number>;
    readonly messages?: Partial<RadialMessages>;
    readonly closed?: boolean;
    readonly area?: boolean;
    readonly curve?: 'linear' | 'natural';
    readonly marks?: boolean;
    readonly shape?: MarkerShape;
}

export interface RadialMessages {
    describe(series: string, count: number, first: string, last: string, low: string, high: string): string;
}

export interface RadiusAxis<R> extends PolarAxis<R> {
    readonly inner?: number;
    readonly outer?: number;
    readonly grid?: 'circle' | 'polygon';
}

export interface RangeAreaMessages {
    describe(series: string, count: number, low: string, high: string): string;
    readonly low: string;
    readonly high: string;
    range(low: string, high: string): string;
}

export interface RangeAreaOptions<R> extends CartesianOptions {
    readonly low: Field<R, number>;
    readonly high: Field<R, number>;
    readonly curve?: LineCurve;
    readonly connectNulls?: boolean;
    readonly messages?: Partial<RangeAreaMessages>;
}

export interface RangeBarOptions<R> extends Omit<BarOptions<R>, 'value' | 'stack' | 'stackOffset' | 'stackOrder' | 'labels' | 'error'> {
    readonly start: Field<R, number>;
    readonly end: Field<R, number>;
    readonly labels?: BarLabels;
}

export interface RecordData<R> {
    readonly kind: 'records';
    readonly records: readonly R[];
    readonly time: Pick<TimeField<R>, 'read'>;
    readonly shape?: 'axis' | 'calendar';
    amount?(record: R): number;
}

export type ReferenceAreaOptions = ({
    readonly x: readonly [
        Category,
        Category
    ];
    readonly y?: undefined;
} | {
    readonly y: readonly [
        Category,
        Category
    ];
    readonly x?: undefined;
}) & ReferenceText & {
    readonly axis?: string;
};

export type ReferenceLabelAt = 'start' | 'middle' | 'end';

export type ReferenceLineOptions = ({
    readonly x: Category;
    readonly y?: undefined;
} | {
    readonly y: Category;
    readonly x?: undefined;
}) & ReferenceText & {
    readonly axis?: string;
    readonly dash?: readonly number[];
};

export interface ReferencePointOptions extends ReferenceText {
    readonly x: Category;
    readonly y: Category;
    readonly xAxis?: string;
    readonly yAxis?: string;
}

export interface RotationAxis<R> extends PolarAxis<R> {
    readonly start?: number;
    readonly end?: number;
}

export type SankeyAlign = 'left' | 'right' | 'justify' | 'center';

export interface SankeyMessages {
    describe(series: string, nodes: number, links: number, total: string): string;
    link(source: string, target: string): string;
    flows(incoming: string, outgoing: string): string;
    label(name: string, value: string): string;
    nodeTable(series: string): string;
    linkTable(series: string): string;
    readonly node: string;
    readonly incoming: string;
    readonly outgoing: string;
    readonly source: string;
    readonly target: string;
}

export interface SankeyNode {
    readonly id: Category;
    readonly name: string;
    readonly incoming: number;
    readonly outgoing: number;
}

export interface SankeyOptions<R> extends SeriesOptions {
    readonly source: Field<R, Category>;
    readonly target: Field<R, Category>;
    readonly value: Field<R, number>;
    readonly nodes?: readonly Category[];
    readonly nodeLabel?: (node: Category) => string;
    readonly nodeWidth?: number;
    readonly nodeGap?: number;
    readonly align?: SankeyAlign;
    readonly iterations?: number;
    readonly linkColor?: 'source' | 'target';
    readonly labels?: 'name' | 'value' | 'both' | false | ((node: SankeyNode) => string);
    readonly messages?: Partial<SankeyMessages>;
}

export interface ScatterMessages {
    describe(series: string, count: number, xLow: string, xHigh: string, yLow: string, yHigh: string): string;
    readonly x: string;
    readonly y: string;
    readonly z: string;
    readonly color: string;
    point(series: string, parts: readonly (readonly [
        head: string,
        value: string
    ])[]): string;
    step(low: string, high: string): string;
    below(high: string): string;
    above(low: string): string;
}

export interface ScatterOptions<R> extends CartesianOptions {
    readonly xValue: Field<R, number>;
    readonly yValue: Field<R, number>;
    readonly z?: Field<R, number>;
    readonly colorValue?: Field<R, number | string>;
    readonly marker?: MarkerShape;
    readonly size?: number | ScatterSize;
    readonly colorMap?: ColorMap<number | string>;
    readonly hitRadius?: number;
    readonly error?: ErrorBars<R>;
    readonly messages?: Partial<ScatterMessages>;
}

export interface ScatterSize {
    readonly min?: number;
    readonly max?: number;
    readonly scale?: ScatterSizeScale;
}

export type ScatterSizeScale = 'area' | 'log' | 'linear';

export interface Series<R> {
    readonly [ROW]: (row: R) => void;
}

export interface SeriesOptions {
    readonly id?: string;
    readonly label?: string;
    readonly color?: string;
    readonly format?: (value: number) => string;
}

export interface SparkPoint {
    readonly at: number;
    readonly value: number;
}

export interface SparklineBox {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export interface SparklineColumn<R> {
    readonly id: string;
    readonly header: string;
    readonly minWidth: number;
    readonly type: 'number';
    value(record: R): number | null;
    render(el: HTMLElement, value: unknown, record: R): void;
}

export interface SparklineColumnOptions<R> extends SparklineOptions {
    readonly id: string;
    readonly header: string;
    points(record: R): readonly SparkPoint[];
}

export interface SparklineOptions {
    readonly width?: number;
    readonly height?: number;
    readonly locale?: string;
    readonly messages?: Partial<ChartMessages>;
    readonly shape?: 'line' | 'bar';
    readonly area?: boolean;
}

export interface SparklineSceneOptions {
    readonly direction?: 'ltr' | 'rtl';
    readonly theme?: Exclude<SceneOptions['theme'], 'screen'>;
    readonly locale?: string;
    readonly messages?: Partial<ChartMessages>;
    readonly shape?: SparklineOptions['shape'];
    readonly area?: boolean;
}

export type StackOffset = 'none' | 'expand' | 'diverging';

export type StackOrder = 'none' | 'reverse' | 'appearance' | 'ascending' | 'descending';

export interface SunburstOptions<R> extends Omit<TreemapOptions<R>, 'padding'> {
    readonly innerRadius?: PieRadius;
}

export interface TimeAxis<R> {
    readonly [TIME]: (row: R) => void;
}

export interface TimeAxisOptions<R> {
    readonly id?: string;
    readonly time: Pick<TimeField<R>, 'read'>;
    readonly zone?: string;
    readonly calendarSystem?: string;
    readonly hourCycle?: 'h11' | 'h12' | 'h23' | 'h24';
    readonly weekStart?: number;
    readonly position?: 'bottom' | 'top' | 'none';
    readonly label?: string;
    readonly min?: WallTime;
    readonly max?: WallTime;
    readonly size?: number;
    readonly zoom?: boolean | PlotAxisZoom;
    readonly brush?: boolean;
}

export interface ToolbarMessages {
    toolbar(plot: string): string;
}

export interface TooltipContext {
    readonly item: PlotItem;
    readonly label: string;
    readonly rows: readonly TooltipRow[];
}

export interface TooltipOptions {
    readonly trigger?: 'item' | 'axis' | 'none';
    readonly position?: 'pointer' | 'item' | 'plot';
    readonly sort?: 'none' | 'ascending' | 'descending';
    readonly exclude?: readonly string[];
}

export interface TooltipRow {
    readonly series: string;
    readonly index: number | null;
    readonly label: string;
    readonly color: string;
    readonly head: readonly string[];
    readonly values: readonly (number | null)[];
    readonly text: readonly string[];
}

export interface TreemapMessages {
    describe(series: string, leaves: number, total: string, largest: string): string;
    trail(names: readonly string[]): string;
    readonly path: string;
    step(low: string, high: string): string;
    below(high: string): string;
    above(low: string): string;
}

export interface TreemapNode {
    readonly id: Category;
    readonly name: string;
    readonly value: number | null;
    readonly depth: number;
    readonly leaf: boolean;
}

export interface TreemapOptions<R> extends SeriesOptions {
    readonly node: Field<R, Category>;
    readonly parent: Field<R, Category>;
    readonly value: Field<R, number>;
    readonly category?: Field<R, Category>;
    readonly padding?: number | readonly number[];
    readonly labels?: boolean | ((node: TreemapNode) => string);
    readonly colorMap?: ContinuousColorMap | PiecewiseColorMap;
    readonly messages?: Partial<TreemapMessages>;
}

export interface TrendLineOptions<R> extends CartesianOptions {
    readonly value: Field<R, number>;
    readonly window?: number;
    readonly connectNulls?: boolean;
    readonly messages?: Partial<LineMessages>;
}

export interface ValueData<R> {
    readonly kind: 'values';
    readonly records: readonly R[];
    readonly time: Pick<TimeField<R>, 'read'>;
    readonly series: readonly ValueSeries<R>[];
}

export interface ValueSeries<R> {
    readonly label: string;
    value(record: R): number | null;
}

export interface WaterfallMessages {
    describe(series: string, count: number, start: string, end: string): string;
    readonly change: string;
    readonly sum: string;
    say(change: string | null, sum: string): string;
    readonly rise: string;
    readonly fall: string;
    readonly total: string;
}

export interface WaterfallOptions<R> extends CartesianOptions {
    readonly value: Field<R, number>;
    readonly total?: Field<R, boolean>;
    readonly riseColor?: string;
    readonly fallColor?: string;
    readonly labels?: 'value' | ((value: number, category: Category) => string | null | undefined);
    readonly connectors?: boolean;
    readonly radius?: number;
    readonly minSize?: number;
    readonly messages?: Partial<WaterfallMessages>;
}

export declare const bar: <R>(options: BarOptions<R>) => Series<R>;

export declare const boxPlot: <R>(options: BoxPlotOptions<R>) => Series<R>;

export declare const bullet: <R>(options: BulletOptions<R>) => Series<R>;

export declare const candlestick: <R>(options: CandlestickOptions<R>) => Series<R>;

export declare function chartScene<R>(chart: Chart<R>, options: ChartSceneOptions): Scene;

export declare function chartSheet<R>(chart: Chart<R>, image?: Omit<SheetImage, 'row' | 'col'>): Sheet;

export declare function createChart<R>(container: HTMLElement, options: ChartOptions<R>): Chart<R>;

export declare function createPlot<R>(container: HTMLElement, options: PlotOptions<R>): Plot<R>;

export declare const errorBars: <R>(options: ErrorBarOptions<R>) => ErrorBars<R>;

export declare const funnel: <R>(options: FunnelOptions<R>) => Series<R>;

export declare const gauge: <R = unknown>(options: GaugeOptions) => Series<R>;

export declare const heatmap: <R>(options: HeatmapOptions<R>) => Series<R>;

export declare const histogram: <R>(options: HistogramOptions<R>) => Series<R>;

export declare function historyPoints(changes: readonly FieldChange[], field: string): Map<Id, SparkPoint[]>;

export declare const line: <R>(options: LineOptions<R>) => Series<R>;

export declare const pie: <R>(options: PieOptions<R>) => Series<R>;

export declare function plotAnimation(): PlotAnimation;

export declare function plotCanvas(limits?: CanvasLimits): PlotRenderer;

export declare function plotCursor(): PlotCursor;

export declare function plotDrill<R>(options: PlotDrillOptions<R>): PlotDrill<R>;

export declare function plotHighlight(options?: PlotHighlightOptions): PlotHighlight;

export declare function plotLegend(options?: PlotLegendOptions): PlotLegend;

export declare function plotOverview(options?: {
    readonly messages?: Partial<OverviewMessages>;
}): PlotOverview;

export declare function plotScene<R>(plot: Plot<R>, options: PlotSceneOptions): Scene;

export declare function plotSheet<R>(plot: Plot<R>, image?: Omit<SheetImage, 'row' | 'col'>): Sheet;

export declare function plotToolbar<R>(tools: readonly PlotTool<R>[], options?: PlotToolbarOptions): PlotToolbar<R>;

export declare function plotTooltip(options?: TooltipOptions): PlotTooltip;

export declare function plotZoom(): PlotZoom;

export declare const radar: <R>(options: RadarOptions<R>) => Series<R>;

export declare const radialBar: <R>(options: RadialBarOptions<R>) => Series<R>;

export declare const radialLine: <R>(options: RadialLineOptions<R>) => Series<R>;

export declare const rangeArea: <R>(options: RangeAreaOptions<R>) => Series<R>;

export declare const rangeBar: <R>(options: RangeBarOptions<R>) => Series<R>;

export declare function referenceArea(options: ReferenceAreaOptions): PlotReference;

export declare function referenceLine(options: ReferenceLineOptions): PlotReference;

export declare function referencePoint(options: ReferencePointOptions): PlotReference;

export declare const sankey: <R>(options: SankeyOptions<R>) => Series<R>;

export declare const scatter: <R>(options: ScatterOptions<R>) => Series<R>;

export declare function sparkline(el: Element, points: readonly SparkPoint[], options?: SparklineOptions): void;
export declare function sparkline(el: Element, values: readonly number[], options?: SparklineOptions): void;

export declare function sparklineColumn<R>(options: SparklineColumnOptions<R>): SparklineColumn<R>;

export declare function sparklineScene(points: readonly SparkPoint[], box: SparklineBox, options?: SparklineSceneOptions): SceneItem[];

export declare const sunburst: <R>(options: SunburstOptions<R>) => Series<R>;

export declare function timeAxis<R>(options: TimeAxisOptions<R>): TimeAxis<R>;

export declare const treemap: <R>(options: TreemapOptions<R>) => Series<R>;

export declare const trendLine: <R>(options: TrendLineOptions<R>) => Series<R>;

export declare const waterfall: <R>(options: WaterfallOptions<R>) => Series<R>;
```
