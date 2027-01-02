<!--
  Type test, read by `svelte-check` only: a template infers each view's record type from its props, so a field the
  record does not have is an error in a column, a callback and a snippet. Each `@ts-expect-error` fails the check once
  the mistake under it passes.
-->
<script lang="ts">
  import { Chart, ColumnPanel, FilterPanel, Gantt, Graph, Grid, Kanban, PivotPanel, Plot, Scheduler, TimelineView } from '../src/index.ts';
  import type { ChartProps, ColumnPanelProps, FilterPanelProps, GanttProps, GraphNodeArgs, GraphProps, GridCellArgs, GridProps, KanbanCardArgs, KanbanProps, PivotPanelProps, PlotProps, SchedulerProps, TimelineViewProps } from '../src/index.ts';

  interface Task {
    readonly id: string;
    readonly name: string;
  }
  interface Person {
    readonly id: string;
    readonly label: string;
  }
  interface Props {
    source: GridProps<Task>['source'];
    chart: ChartProps<Task>;
    columnPanel: ColumnPanelProps<Task>;
    filterPanel: FilterPanelProps<Task>;
    gantt: GanttProps<Task>;
    graph: GraphProps<Task>;
    kanban: KanbanProps<Task>;
    pivotPanel: PivotPanelProps<Task>;
    plot: PlotProps<Task>;
    scheduler: SchedulerProps<Task>;
    timeline: TimelineViewProps<Task>;
  }
  const { source, chart, columnPanel, filterPanel, gantt, graph, kanban, pivotPanel, plot, scheduler, timeline }: Props = $props();

  let grid: ReturnType<typeof Grid<Task>> | undefined = $state();
  export const engine = () => grid?.engine()?.focusCell(0, 0);
  // Props written without the record type take any record.
  export const loose: GridProps['columns'] = [{ id: 'x', header: 'X', value: (r) => r.whatever }];
</script>

{#snippet name({ record }: GridCellArgs<Task>)}{record.name}{/snippet}
{#snippet card({ record }: KanbanCardArgs<Task>)}{record.name}{/snippet}
{#snippet node({ record }: GraphNodeArgs<Task>)}{record.name}{/snippet}
{#snippet person({ record }: { readonly record: Person })}{record.label}{/snippet}

<Grid bind:this={grid} {source} label="Tasks" columns={[{ id: 'name', header: 'Name', value: (r) => r.name }]} cells={{ name }} />
<!-- prettier-ignore -->
<Grid {source} label="Tasks" columns={[{ id: 'name', header: 'Name',
  // @ts-expect-error Task has no `nam`
  value: (r) => r.nam }]} />

<Gantt {...gantt} barColor={(t) => t.name} />
<Gantt {...gantt} barColor={(t) =>
  // @ts-expect-error Task has no `nam`
  t.nam} />

<Kanban {...kanban} {card} overdue={(t) => t.name === ''} />
<Kanban {...kanban} {card} filter={(t) =>
  // @ts-expect-error Task has no `nam`
  t.nam === ''} />
<Kanban {...kanban}
  // @ts-expect-error a card of another record type
  card={person} />

<Scheduler {...scheduler} title={(t) => t.name} />
<Scheduler {...scheduler} title={(t) =>
  // @ts-expect-error Task has no `nam`
  t.nam} />

<TimelineView {...timeline} title={(t) => t.name} />
<TimelineView {...timeline} title={(t) =>
  // @ts-expect-error Task has no `nam`
  t.nam} />

<Graph {...graph} {node} />
<Graph {...graph}
  // @ts-expect-error a node of another record type
  node={person} />

<Chart {...chart} onPress={(p) => p.row?.name} />
<Plot {...plot} onPress={(p) => p.row?.name} />
<ColumnPanel {...columnPanel} />
<FilterPanel {...filterPanel} />
<PivotPanel {...pivotPanel} />
