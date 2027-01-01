/**
 * The Grid to chart pages' store, grid options, and link. The vanilla page and its React, Vue, Angular, and Svelte pages
 * (`grid-chart.html`, `grid-chart-<fw>.html`) show the same grid and chart from this module: Jira issues from the
 * service fixture with their estimate, time spent, and remaining estimate in hours. A cell range over the
 * hour columns becomes a line per column on a chart under the grid, each point at the issue's creation time.
 * `selectedSeries` of `@flowact/grid` reads the selection; each page calls `link` on the grid's selection, rows, and
 * column state events and passes the result to the chart's `data`. The grid has no chart code and the chart no grid code.
 */
import type { ChartOptions, ValueData } from '@flowact/chart';
import { createStore } from '@flowact/data';
import { selectedSeries, type ColumnDef, type Grid, type GridOptions } from '@flowact/grid';
import { isoDateTime, keyField } from '@flowact/time';
import raw from '../../../fixtures/contracts/jira/issues.json?raw';

export interface Issue {
  readonly id: string;
  readonly key: string;
  readonly fields: Readonly<Record<string, unknown>>;
}

export const ZONE = 'UTC';
const data = JSON.parse(raw) as { readonly issues: readonly Issue[] };
const status = (r: Issue): string => (r.fields.status as { readonly name: string }).name;
/** A `timetracking` value in hours, or null where the issue has none. */
const hours = (key: string) => (r: Issue): number | null => {
  const seconds = (r.fields.timetracking as Readonly<Record<string, unknown>> | undefined)?.[key];
  return typeof seconds === 'number' ? seconds / 3600 : null;
};
const created = keyField<Issue>(['fields', 'created'], isoDateTime);

const columns: readonly ColumnDef<Issue>[] = [
  { id: 'key', header: 'Key', value: (r) => r.key, width: 100, pin: 'start' },
  { id: 'summary', header: 'Summary', value: (r) => String(r.fields.summary), width: 240 },
  { id: 'status', header: 'Status', value: status, width: 120 },
  { id: 'created', header: 'Created', time: created, width: 180 },
  { id: 'estimate', header: 'Estimate h', value: hours('originalEstimateSeconds'), type: 'number' },
  { id: 'spent', header: 'Spent h', value: hours('timeSpentSeconds'), type: 'number' },
  { id: 'remaining', header: 'Remaining h', value: hours('remainingEstimateSeconds'), type: 'number' },
];
export const store = createStore<Issue>({ getId: (r) => r.id, records: data.issues });

export const gridOptions = { source: store, columns, zone: ZONE, label: 'Issues', headerFilters: true, cellSelection: true } satisfies GridOptions<Issue>;

/** The chart's data for the grid's selection now. */
export const link = (grid: Grid<Issue>): ValueData<Issue> => ({ kind: 'values', ...selectedSeries(grid, gridOptions, 'created') });

export const chartOptions = {
  data: { kind: 'values', records: [], time: created, series: [] } as ValueData<Issue>,
  zone: ZONE,
  label: 'Selected cells',
  today: false,
} satisfies ChartOptions<Issue>;
