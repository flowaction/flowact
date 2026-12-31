import { gridPivot, type GridPivot } from '@flowact/grid';
import { Grid, type GridColumn } from '@flowact/react';
import { daysOf, isTask, projectName, store, teamName, teamOf, type Task } from './plan-data.ts';

const columns: GridColumn<Task>[] = [
  { id: 'team', header: 'Team', width: 150, value: (task) => teamName(teamOf(task)) },
  { id: 'project', header: 'Project', width: 150, value: projectName },
  { id: 'days', header: 'Days', type: 'number', width: 130, align: 'end', value: daysOf, aggregate: 'sum' },
  { id: 'done', header: 'Done', type: 'number', width: 130, align: 'end', value: (task) => Math.round(daysOf(task) * (task.progress ?? 0) * 10) / 10, aggregate: 'sum' },
];
const pivot: GridPivot = { rows: ['team'], columns: ['project'], values: [{ column: 'days', fn: 'sum' }, { column: 'done', fn: 'sum' }] };
const query = { filter: isTask };
const messages = { aggregate: () => '' };

export default function PlanPivot() {
  return <Grid<Task> source={store} columns={columns} query={query} pivot={pivot} pivotEngine={gridPivot} rowHeight={52} messages={messages} zone="UTC" locale="en-US" label="Days by team and project" />;
}
