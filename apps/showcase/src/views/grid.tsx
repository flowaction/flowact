import { Grid, type GridColumn } from '@flowact/react';
import { at, isTask, projectName, store, teamName, teamOf, type Task } from './plan-data.ts';

const columns: GridColumn<Task>[] = [
  { id: 'name', header: 'Task', width: 300, value: (task) => task.name, set: (task, name) => ({ ...task, name: String(name) }) },
  { id: 'project', header: 'Project', width: 200, value: projectName },
  { id: 'team', header: 'Team', width: 160, value: (task) => teamName(teamOf(task)) },
  ...(['start', 'end'] as const).map((key): GridColumn<Task> => ({ id: key, header: key === 'start' ? 'Start' : 'End', width: 120, time: at(key), dateFormat: { month: 'short', day: 'numeric' } })),
  { id: 'done', header: 'Done', width: 96, align: 'end', value: (task) => Math.round((task.progress ?? 0) * 100), format: (value) => `${value}%` },
];
const query = { filter: isTask };

export default function PlanGrid() {
  return <Grid<Task> source={store} columns={columns} query={query} rowHeight={34} zone="UTC" locale="en-US" label="Tasks" />;
}
