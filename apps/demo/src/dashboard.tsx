/**
 * A dashboard whose cards the user arranges: a Plot, a Grid and a Gantt over one store in a TileLayout, React. Each view
 * fills its card, so it draws itself anew when the card gets another size. The page keeps the layout in the browser.
 */
import { bar } from '@flowact/chart';
import { createStore } from '@flowact/data';
import type { GanttFields } from '@flowact/gantt';
import { Gantt, Grid, Plot, type GridColumn } from '@flowact/react';
import type { TilePlace } from '@flowact/ui';
import { Button, TileLayout } from '@flowact/ui-react';
import { type ReactNode, useMemo, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { calendar, DAY, dayText, PROJECTS, TASKS, TEAMS, TODAY, weeksOf, type Task, type Week } from './showcase-data.ts';

const store = createStore<Task>({ getId: (t) => t.id, records: TASKS, historyLimit: 50 });
const fields: GanttFields<Task> = { name: 'name', start: 'start', end: 'end', duration: 'duration', progress: 'progress', parent: 'parent', kind: 'kind', predecessors: 'preds' };
const series = PROJECTS.map(({ id, name }) => bar<Week>({ value: id, label: name, stack: 'all' }));
const taskColumns: readonly GridColumn<Task>[] = [
  { id: 'name', header: 'Task', value: (t) => t.name, width: 180 },
  { id: 'team', header: 'Team', value: (t) => TEAMS.find((one) => one.id === t.team?.[0]?.resource)?.name ?? '', width: 110 },
  { id: 'end', header: 'Ends', value: (t) => t.end ?? null, format: (v) => dayText(Number(v)), width: 90 },
  { id: 'days', header: 'Days', type: 'number', value: (t) => (t.duration ?? 0) / DAY, width: 80 },
];
const query = { filter: (t: Task) => t.kind === 'task' };
const ganttColumns: readonly GridColumn<Task>[] = [{ id: 'name', header: 'Task', value: (t) => t.name, width: 190 }];

function Work() {
  const version = useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const weeks = useMemo(() => weeksOf(store.ids().map((id) => store.get(id)!)), [version]);
  return <Plot<Week> label="Working days by week" dataset={weeks} x={[{ label: 'Week', field: 'week' }]} y={[{ label: 'Days' }]} series={series} locale="en-US" />;
}
const VIEWS: Readonly<Record<string, () => ReactNode>> = {
  work: () => <Work />,
  tasks: () => <Grid<Task> source={store} columns={taskColumns} query={query} label="Tasks" locale="en-US" />,
  plan: () => <Gantt<Task> store={store} fields={fields} calendar={calendar} columns={ganttColumns} treeColumn="name" gridWidth={190} zoom="week" summaryDates="rollup" now={() => TODAY} label="Plan" locale="en-US" />,
};
const CARDS = [
  { id: 'work', label: 'Working days by week', minWidth: 3, minHeight: 3 },
  { id: 'tasks', label: 'Tasks', minWidth: 3, minHeight: 3 },
  { id: 'plan', label: 'Plan', minWidth: 4, minHeight: 3 },
];
const START: readonly TilePlace[] = [
  { id: 'work', x: 0, y: 0, width: 7, height: 4 },
  { id: 'tasks', x: 7, y: 0, width: 5, height: 4 },
  { id: 'plan', x: 0, y: 4, width: 12, height: 5 },
];
const KEY = 'demo-dashboard';

function Dashboard() {
  const [layout, setLayout] = useState<readonly TilePlace[]>(() => JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? START);
  const [editing, setEditing] = useState(true);
  const keep = (next: readonly TilePlace[]) => {
    localStorage.setItem(KEY, JSON.stringify(next));
    setLayout(next);
  };
  return (
    <main className="dashboard">
      <header>
        <h1>Projects</h1>
        <Button onPress={() => keep(START)}>Reset the layout</Button>
        <Button variant="primary" onPress={() => setEditing(!editing)}>{editing ? 'Done' : 'Arrange'}</Button>
      </header>
      <TileLayout label="Dashboard" items={CARDS} layout={layout} onLayoutChange={keep} readOnly={!editing}>
        {(card) => <div className="dashboard-view" id={card.id}>{VIEWS[card.id]?.()}</div>}
      </TileLayout>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<Dashboard />);
performance.mark('fs:first-render');
