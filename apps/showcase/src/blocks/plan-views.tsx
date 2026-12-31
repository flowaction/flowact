/** One set of tasks as a plan, a table, and a board. A change in one is there in the others. */
import { Gantt, Grid, Kanban, type GridColumn } from '@flowact/react';
import type { RecordField, Scalar } from '@flowact/data';
import { Button, Stack, Tabs } from '@flowact/ui-react';
import { useState, useSyncExternalStore } from 'react';
import { calendar, columns, DAY, dayText, fields, isTask, makePlan, nameOf, PEOPLE, type Task } from './plan.ts';

const VIEWS = [{ value: 'plan', label: 'Plan' }, { value: 'table', label: 'Table' }, { value: 'board', label: 'Board' }];
const whoOf = (task: Task) => String(task.who?.[0]?.resource ?? '');
const WHO: RecordField<Task, Scalar> = { read: whoOf, write: (task, who) => ({ ...task, who: who ? [{ resource: String(who) }] : [] }) };
const BOARD = [{ id: '', label: 'Nobody yet' }, ...PEOPLE.map((one) => ({ id: one.id, label: one.name }))];
const TABLE: GridColumn<Task>[] = [
  { id: 'name', header: 'Task', width: 240, value: (task) => task.name, set: (task, name) => ({ ...task, name: String(name) }) },
  { id: 'who', header: 'Who', width: 160, value: (task) => nameOf(whoOf(task)) },
  { id: 'start', header: 'Start', width: 100, value: (task) => task.start ?? null, format: (start) => dayText(Number(start)) },
  { id: 'days', header: 'Days', width: 80, align: 'end', value: (task) => (task.duration ?? 0) / DAY },
  { id: 'done', header: 'Done', width: 80, align: 'end', value: (task) => Math.round((task.progress ?? 0) * 100), format: (done) => `${done}%` },
];
const QUERY = { filter: isTask };

export default function PlanViews() {
  const [{ store, scheduler }] = useState(makePlan);
  const [view, setView] = useState('plan');
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version, () => 0);
  return (
    <Stack gap={3}>
      <Stack direction="row" justify="between" align="center" gap={3} wrap><Tabs label="View" items={VIEWS} value={view} onChange={setView} /><Button disabled={!store.canUndo} onPress={() => void store.undo()}>Undo</Button></Stack>
      <div style={{ height: 380 }}>
        {view === 'plan' && <Gantt<Task> store={store} fields={fields} scheduler={scheduler} calendar={calendar} columns={columns} treeColumn="name" gridWidth={180} zone="UTC" locale="en-US" label="Plan" />}
        {view === 'table' && <Grid<Task> source={store} columns={TABLE} query={QUERY} rowHeight={38} locale="en-US" label="Tasks" />}
        {view === 'board' && <Kanban<Task> store={store} column={WHO} columns={BOARD} rank="rank" filter={isTask} cardHeight={64} columnWidth={190} label="Tasks by person" renderCard={(task) => <Stack gap={1} style={{ padding: 10 }}><strong>{task.name}</strong><span>{dayText(task.start)} to {dayText(task.end)}</span></Stack>} />}
      </div>
    </Stack>
  );
}
