import { Scheduler } from '@flowact/react';
import type { EventWriter } from '@flowact/scheduler';
import { valueLanes } from '@flowact/timeline';
import { calendar, isTask, ofTask, PROJECTS, store, TODAY, wall, type Task } from './plan-data.ts';

const fields = { start: ofTask('start'), end: ofTask('end') };
const writer: EventWriter<Task> = { newId: () => crypto.randomUUID(), write: (task, { title }) => (title ? { ...task, name: title } : task) };
const groups = { field: valueLanes<Task, string>('project'), list: PROJECTS.map((project, i) => ({ key: project.id, name: project.name, color: `var(--fs-chart-${i + 1})` })) };
const views = ['month', 'agenda'] as const;
const now = () => wall(TODAY);

export default function PlanCalendar() {
  return <Scheduler<Task> store={store} fields={fields} writer={writer} groups={groups} title={(task) => (isTask(task) ? task.name : `${task.name}, done`)} views={views} view="month" date={wall(TODAY + 9 * 1440)} now={now} calendar={calendar} zone="UTC" locale="en-US" label="Calendar of the plan" />;
}
