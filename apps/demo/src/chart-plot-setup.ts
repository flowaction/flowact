/**
 * The plot pages' rows, options, and the next values of each prop with a setter: hours logged per week by three teams
 * as grouped bars (series ids `bar-1` on), with a dashed 30 hour target line that `overlay` draws, a toggle legend whose
 * presses `onHiddenChange` and `onLegendClick` record in `window.plotEvents`, where `onPress` records each press on a
 * mark too, and a tooltip open on the first bar. The
 * vanilla page passes `options` to `createPlot`, each wrapper page to its `Plot` with a tooltip template that reads a
 * value provided above the plot; `window.demo` is the page's `PlotDemo`, `window.plot` the instance, `window.overlays`
 * the area of each overlay call, `window.highlights` the item of each `onHighlightChange` call, `window.tooltipItems`
 * each item `onTooltipItemChange` brings, and `window.tipLog` the template's mounts and unmounts.
 */
import { bar, plotAnimation, plotCursor, plotDrill, plotHighlight, plotOverview, plotLegend, plotTooltip, plotZoom, referenceLine, type DrillStep, type PlotItem, type PlotLayout, type PlotMark, type PlotOptions, type PlotRange, type MarkMenuInfo, type PressInfo } from '@flowact/chart';

export interface Week {
  readonly week: string;
  readonly design: number;
  readonly build: number;
  readonly test: number;
  readonly review: number;
}

const weeks: readonly Week[] = [
  { week: 'Week 1', design: 12, build: 30, test: 6, review: 3 },
  { week: 'Week 2', design: 9, build: 34, test: 10, review: 4 },
  { week: 'Week 3', design: 15, build: 28, test: 8, review: 2 },
  { week: 'Week 4', design: 6, build: 38, test: 14, review: 5 },
  { week: 'Week 5', design: 4, build: 25, test: 20, review: 6 },
];
const series = [bar<Week>({ value: 'design', label: 'Design' }), bar<Week>({ value: 'build', label: 'Build' }), bar<Week>({ value: 'test', label: 'Test' })];

export const overlays: PlotLayout['area'][] = [];
export const plotEvents: unknown[][] = [];
/** One object for every render, since a new `legend` recreates the plot. */
const legend = plotLegend({ toggle: true });
/** A dashed line at 30 hours across the plot area. */
function target(layout: PlotLayout): readonly PlotMark[] {
  overlays.push(layout.area);
  const y = layout.y()(30);
  const { x, width } = layout.area;
  return [{ kind: 'line', x1: x, y1: y, x2: x + width, y2: y, stroke: '#44546f', dash: [4, 3] }];
}

/** Each `onZoomChange` and `onBrush` payload. */
export const zooms: (readonly PlotRange[])[] = [];
export const brushes: (PlotRange | null)[] = [];
export const highlights: (PlotItem | null)[] = [];
export const tooltipItems: (PlotItem | null)[] = [];
export const tipLog = { mounted: 0, unmounted: 0 };

export const options = {
  label: 'Hours logged per week',
  dataset: weeks,
  x: [{ field: 'week', label: 'Week', zoom: true, brush: true }],
  y: [{ label: 'Hours' }],
  series,
  overlay: target,
  zoom: plotZoom(),
  highlight: plotHighlight(),
  animation: plotAnimation(),
  legend,
  onHiddenChange: (hidden) => void plotEvents.push(['hidden', hidden]),
  onLegendClick: (item) => void plotEvents.push(['legendClick', item]),
  onZoomChange: (zoom: readonly PlotRange[]) => void zooms.push(zoom),
  onBrush: (range: PlotRange | null) => void brushes.push(range),
  onHighlightChange: (item: PlotItem | null) => void highlights.push(item),
  tooltip: plotTooltip(),
  tooltipItem: { series: 'bar-1', index: 0 } as PlotItem | null,
  onTooltipItemChange: (item: PlotItem | null) => void tooltipItems.push(item),
  /** Only Week 5 has a level under it, so a press on another bar still goes to `onPress`. */
  drill: plotDrill<Week>({
    into: ({ row }, path) => (path.length === 0 && row?.week === 'Week 5' ? { id: row.week, label: row.week } : null),
    load: () => ({ dataset: ['Monday', 'Tuesday'].map((day, i) => ({ day, hours: 20 + i })), x: [{ field: 'day' }], series: [bar({ value: 'hours', label: 'Hours' })] }),
  }),
  onDrillChange: (path: readonly DrillStep[]) => void plotEvents.push(['drill', path]),
  onPress: (press: PressInfo<Week>) => void plotEvents.push(['press', { series: press.series, index: press.index, week: press.row?.week ?? null }]),
  onMenu: (menu: MarkMenuInfo<Week>) => void plotEvents.push(['menu', { series: menu.series, index: menu.index, week: menu.row?.week ?? null, type: menu.event.type, x: menu.x, y: menu.y }]),
} satisfies PlotOptions<Week>;

/** The next value of each prop with a setter, which the pages' `PlotDemo` actions pass. */
export const next = {
  dataset: [...weeks, { week: 'Week 6', design: 7, build: 31, test: 12, review: 4 }],
  series: [...series, bar<Week>({ value: 'review', label: 'Review' })],
  x: [{ field: 'week', label: 'Calendar week', zoom: { slider: plotOverview() }, brush: true }],
  y: [{ label: 'Hours spent' }],
  /** Polar axis lists, which only polar series draw: a bar plot keeps them and draws as before. */
  rotation: [{ id: 'turn', field: 'week' }],
  radius: [{ id: 'reach', min: 0 }],
  /** Test, so Build stays drawn for `highlighted`. */
  hidden: ['bar-3'],
  /** Weeks 2 and 3 of the band x axis. */
  zoomed: [{ axis: 'x', from: 1, to: 3 }],
  /** Build in Week 2. */
  highlighted: { series: 'bar-2', index: 1 },
  references: [referenceLine({ y: 20, label: 'Floor' })],
  tooltipItem: { series: 'bar-2', index: 3 },
  cursor: plotCursor(),
  drilled: [{ id: 'Week 5', label: 'Week 5' }],
} satisfies Partial<PlotOptions<Week>>;

/**
 * A second y axis with a series on it (`on`), and the page's own y axis and series (`off`): one change of both props adds
 * the axis and its series, the other removes them, which neither order of separate axis and series setters can do.
 */
export const twin = {
  on: { y: [{ label: 'Hours' }, { id: 'share', position: 'end', label: 'Share' }], series: [...series, bar<Week>({ value: 'review', label: 'Review', y: 'share' })] },
  off: { y: options.y, series: options.series },
} satisfies Record<'on' | 'off', Partial<PlotOptions<Week>>>;

/** What the wrapper contract test calls: one action per prop with a setter, a recreating `label`, and unmount. */
export interface PlotDemo {
  dataset(): void;
  series(): void;
  x(): void;
  y(): void;
  rotation(): void;
  radius(): void;
  tooltipItem(): void;
  cursor(): void;
  drilled(): void;
  loading(): void;
  hidden(): void;
  zoomed(): void;
  highlighted(): void;
  references(): void;
  /** Turns the change animation off: `animation` undefined. */
  animation(): void;
  /** Applies `twin.on` or `twin.off` in one render. */
  twin(on: boolean): void;
  label(name: string): void;
  unmount(): void;
}
