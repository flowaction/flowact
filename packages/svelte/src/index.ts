import type { Component, ComponentConstructorOptions, SvelteComponent } from 'svelte';
import ChartSource from './Chart.svelte';
import GanttSource from './Gantt.svelte';
import GraphSource from './Graph.svelte';
import GridSource from './Grid.svelte';
import ColumnPanelSource from './ColumnPanel.svelte';
import FilterPanelSource from './FilterPanel.svelte';
import PivotPanelSource from './PivotPanel.svelte';
import KanbanSource from './Kanban.svelte';
import LanguageSource from './Language.svelte';
import PlotSource from './Plot.svelte';
import SchedulerSource from './Scheduler.svelte';
import TimelineViewSource from './TimelineView.svelte';
import DurationEditorComponent from './DurationEditor.svelte';
import RecurrenceEditorComponent from './RecurrenceEditor.svelte';
import TimeEditorComponent from './TimeEditor.svelte';
import TimeRangeEditorComponent from './TimeRangeEditor.svelte';
import WorkCalendarEditorComponent from './WorkCalendarEditor.svelte';
import type { ChartExports, ChartProps } from './chart.ts';
import type { GanttExports, GanttProps } from './gantt.ts';
import type { GraphExports, GraphProps } from './graph.ts';
import type { ColumnPanelExports, ColumnPanelProps, FilterPanelExports, FilterPanelProps, GridExports, GridProps, PivotPanelExports, PivotPanelProps } from './grid.ts';
import type { KanbanExports, KanbanProps } from './kanban.ts';
import type { LanguageProps } from './language.ts';
import type { PlotExports, PlotProps } from './plot.ts';
import type { SchedulerExports, SchedulerProps } from './scheduler.ts';
import type { TimelineViewExports, TimelineViewProps } from './timeline-view.ts';
import type { DurationEditorProps, EditorExports, RecurrenceEditorProps, TimeEditorProps, TimeRangeEditorProps, WorkCalendarEditorProps } from './time-editor.ts';
import type { DurationEditor as DurationEngine, RecurrenceEditor as RecurrenceEngine, TimeEditor as TimeEngine, TimeRangeEditor as RangeEngine, WorkCalendarEditor as WorkCalendarEngine } from '@flowact/time-editor';

export type { ChartExports, ChartProps } from './chart.ts';
export type { GanttExports, GanttProps } from './gantt.ts';
export type { GraphExports, GraphNodeArgs, GraphProps } from './graph.ts';
export type { ColumnPanelExports, ColumnPanelProps, FilterPanelExports, FilterPanelProps, GridCellArgs, GridEditor, GridExports, GridProps, PivotPanelExports, PivotPanelProps } from './grid.ts';
export type { KanbanCardArgs, KanbanExports, KanbanProps } from './kanban.ts';
export type { LanguageProps } from './language.ts';
export type { PlotExports, PlotProps } from './plot.ts';
export type { SchedulerExports, SchedulerProps } from './scheduler.ts';
export type { TimelineViewExports, TimelineViewProps } from './timeline-view.ts';
export type { DurationEditorProps, EditorExports, RecurrenceEditorProps, TimeEditorProps, TimeRangeEditorProps, WorkCalendarEditorProps } from './time-editor.ts';

type Internals = Parameters<Component>[0];
/** An instance in a template: `bind:this` gives its exports, and no prop takes a `bind:`. */
type Instance<Props extends Record<string, any>, Exports> = SvelteComponent<Props> & Exports & { $$bindings?: '' };

/*
 * The view components, generic over the record type the way `generics` on their source is. Written out because tsc
 * does not read a `.svelte` file. A template goes by the constructor, so its props have to agree on one record type. The
 * last signature is what `mount(Grid, ...)` infers from, which cannot carry a type parameter: any record there, and the
 * record type with `mount(Grid<Task>, ...)`.
 */
export interface ChartComponent {
  new <R>(options: ComponentConstructorOptions<ChartProps<R>>): Instance<ChartProps<R>, ChartExports<R>>;
  <R>(this: void, internals: Internals, props: ChartProps<R>): ChartExports<R>;
  (this: void, internals: Internals, props: ChartProps): ChartExports;
}
export interface GanttComponent {
  new <R, U = unknown>(options: ComponentConstructorOptions<GanttProps<R, U>>): Instance<GanttProps<R, U>, GanttExports<R>>;
  <R, U = unknown>(this: void, internals: Internals, props: GanttProps<R, U>): GanttExports<R>;
  (this: void, internals: Internals, props: GanttProps): GanttExports;
}
export interface GraphComponent {
  new <R>(options: ComponentConstructorOptions<GraphProps<R>>): Instance<GraphProps<R>, GraphExports<R>>;
  <R>(this: void, internals: Internals, props: GraphProps<R>): GraphExports<R>;
  (this: void, internals: Internals, props: GraphProps): GraphExports;
}
export interface GridComponent {
  new <R>(options: ComponentConstructorOptions<GridProps<R>>): Instance<GridProps<R>, GridExports<R>>;
  <R>(this: void, internals: Internals, props: GridProps<R>): GridExports<R>;
  (this: void, internals: Internals, props: GridProps): GridExports;
}
export interface PivotPanelComponent {
  new <R>(options: ComponentConstructorOptions<PivotPanelProps<R>>): Instance<PivotPanelProps<R>, PivotPanelExports<R>>;
  <R>(this: void, internals: Internals, props: PivotPanelProps<R>): PivotPanelExports<R>;
  (this: void, internals: Internals, props: PivotPanelProps): PivotPanelExports;
}
export interface FilterPanelComponent {
  new <R>(options: ComponentConstructorOptions<FilterPanelProps<R>>): Instance<FilterPanelProps<R>, FilterPanelExports<R>>;
  <R>(this: void, internals: Internals, props: FilterPanelProps<R>): FilterPanelExports<R>;
  (this: void, internals: Internals, props: FilterPanelProps): FilterPanelExports;
}
export interface ColumnPanelComponent {
  new <R>(options: ComponentConstructorOptions<ColumnPanelProps<R>>): Instance<ColumnPanelProps<R>, ColumnPanelExports<R>>;
  <R>(this: void, internals: Internals, props: ColumnPanelProps<R>): ColumnPanelExports<R>;
  (this: void, internals: Internals, props: ColumnPanelProps): ColumnPanelExports;
}
export interface KanbanComponent {
  new <R>(options: ComponentConstructorOptions<KanbanProps<R>>): Instance<KanbanProps<R>, KanbanExports<R>>;
  <R>(this: void, internals: Internals, props: KanbanProps<R>): KanbanExports<R>;
  (this: void, internals: Internals, props: KanbanProps): KanbanExports;
}
export interface PlotComponent {
  new <R>(options: ComponentConstructorOptions<PlotProps<R>>): Instance<PlotProps<R>, PlotExports<R>>;
  <R>(this: void, internals: Internals, props: PlotProps<R>): PlotExports<R>;
  (this: void, internals: Internals, props: PlotProps): PlotExports;
}
export interface SchedulerComponent {
  new <R, U = unknown>(options: ComponentConstructorOptions<SchedulerProps<R, U>>): Instance<SchedulerProps<R, U>, SchedulerExports<R>>;
  <R, U = unknown>(this: void, internals: Internals, props: SchedulerProps<R, U>): SchedulerExports<R>;
  (this: void, internals: Internals, props: SchedulerProps): SchedulerExports;
}
export interface TimelineViewComponent {
  new <R, L = unknown, P = unknown>(options: ComponentConstructorOptions<TimelineViewProps<R, L, P>>): Instance<TimelineViewProps<R, L, P>, TimelineViewExports<R>>;
  <R, L = unknown, P = unknown>(this: void, internals: Internals, props: TimelineViewProps<R, L, P>): TimelineViewExports<R>;
  (this: void, internals: Internals, props: TimelineViewProps): TimelineViewExports;
}

// tsc sees a `.svelte` import as Svelte's untyped `*.svelte` module; each component declares its props and exports `engine`.
export const Chart = ChartSource as unknown as ChartComponent;
export const Gantt = GanttSource as unknown as GanttComponent;
export const Graph = GraphSource as unknown as GraphComponent;
export const Grid = GridSource as unknown as GridComponent;
export const PivotPanel = PivotPanelSource as unknown as PivotPanelComponent;
export const FilterPanel = FilterPanelSource as unknown as FilterPanelComponent;
export const ColumnPanel = ColumnPanelSource as unknown as ColumnPanelComponent;
export const Kanban = KanbanSource as unknown as KanbanComponent;
export const Language = LanguageSource as unknown as Component<LanguageProps>;
export const Plot = PlotSource as unknown as PlotComponent;
export const Scheduler = SchedulerSource as unknown as SchedulerComponent;
export const TimelineView = TimelineViewSource as unknown as TimelineViewComponent;
export const TimeEditor = TimeEditorComponent as unknown as Component<TimeEditorProps, EditorExports<TimeEngine>, 'value'>;
export const TimeRangeEditor = TimeRangeEditorComponent as unknown as Component<TimeRangeEditorProps, EditorExports<RangeEngine>, 'value'>;
export const DurationEditor = DurationEditorComponent as unknown as Component<DurationEditorProps, EditorExports<DurationEngine>, 'value'>;
export const RecurrenceEditor = RecurrenceEditorComponent as unknown as Component<RecurrenceEditorProps, EditorExports<RecurrenceEngine>, 'value'>;
export const WorkCalendarEditor = WorkCalendarEditorComponent as unknown as Component<WorkCalendarEditorProps, EditorExports<WorkCalendarEngine>, 'value'>;
