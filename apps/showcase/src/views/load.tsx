import type { Id } from '@flowact/data';
import { TimelineView } from '@flowact/react';
import { assignmentLanes } from '@flowact/timeline';
import { assigned, calendar, color, ofTask, store, TEAMS, TODAY, wall, type Task } from './plan-data.ts';

const fields = { start: ofTask('start'), end: ofTask('end') };
const lanes = { records: { ids: () => TEAMS.map((team) => team.id), get: (id: Id) => TEAMS.find((team) => team.id === id) }, name: (team: { name: string }) => team.name, field: assignmentLanes(assigned), capacity: () => 1 };
const load = { assignments: assigned };
const messages = { lane: 'Team', none: 'No team yet' };
const now = () => wall(TODAY);
const title = (task: Task) => task.name;

export default function PlanLoad() {
  return <TimelineView<Task, { id: string; name: string }> store={store} fields={fields} title={title} lanes={lanes} load={load} calendar={calendar} hideNonWorking toolbar={false} preset="month" date={wall(TODAY + 9 * 1440)} now={now} zone="UTC" locale="en-US" undated={false} itemColor={color} messages={messages} label="Work of each team" />;
}
