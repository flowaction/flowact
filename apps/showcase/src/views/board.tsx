import { Kanban } from '@flowact/react';
import { color, dayText, isTask, store, TEAM_FIELD, TEAMS, type Task } from './plan-data.ts';

const columns = [{ id: '', label: 'No team yet' }, ...TEAMS.map((team) => ({ id: team.id, label: team.name }))];

export default function PlanBoard() {
  return (
    <Kanban<Task>
      store={store} column={TEAM_FIELD} columns={columns} rank="rank" filter={isTask} cardHeight={60} columnWidth={192} label="Tasks by team"
      renderCard={(task) => <div className="plan-card" style={{ borderInlineStartColor: color(task) }}><strong>{task.name}</strong><span>{`${dayText(task.start)} to ${dayText(task.end)}`}</span></div>}
    />
  );
}
