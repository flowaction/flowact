/** A board you can group by person or by how far the work is, and narrow to what is late. */
import { Kanban } from '@flowact/react';
import type { RecordField, Scalar } from '@flowact/data';
import { Avatar, Badge, SearchInput, Stack, Switch, ToggleGroup } from '@flowact/ui-react';
import { useMemo, useState } from 'react';
import { at, dayText, isTask, makePlan, nameOf, PEOPLE, type Task } from './plan.ts';

const TODAY = at(1, 19, 8);
const whoOf = (task: Task) => String(task.who?.[0]?.resource ?? '');
const late = (task: Task) => (task.end ?? 0) < TODAY + 3 * 1440 && (task.progress ?? 0) < 1;
const stateOf = (task: Task) => ((task.progress ?? 0) >= 1 ? 'done' : (task.progress ?? 0) > 0 ? 'now' : 'next');
const BY: Readonly<Record<string, { field: RecordField<Task, Scalar>; columns: { id: string; label: string }[] }>> = {
  state: { field: { read: stateOf, write: (task, to) => ({ ...task, progress: to === 'done' ? 1 : to === 'now' ? 0.5 : 0 }) }, columns: [{ id: 'next', label: 'Next' }, { id: 'now', label: 'Now' }, { id: 'done', label: 'Done' }] },
  who: { field: { read: whoOf, write: (task, who) => ({ ...task, who: who ? [{ resource: String(who) }] : [] }) }, columns: PEOPLE.map(({ id, name }) => ({ id, label: name })) },
};
const GROUPS = [{ value: 'state', label: 'By state' }, { value: 'who', label: 'By person' }];

export default function BoardToolbar() {
  const [{ store }] = useState(makePlan);
  const [by, setBy] = useState('state');
  const [word, setWord] = useState('');
  const [only, setOnly] = useState(false);
  const shown = useMemo(() => {
    const look = word.trim().toLowerCase();
    const wanted = only ? late : isTask;
    return (task: Task) => isTask(task) && wanted(task) && task.name.toLowerCase().includes(look);
  }, [only, word]);
  const { field, columns } = BY[by]!;
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={3} align="center" wrap>
        <div style={{ inlineSize: 220 }}><SearchInput aria-label="Search tasks" placeholder="Search tasks" value={word} onChange={setWord} /></div>
        <ToggleGroup label="Columns" items={GROUPS} value={[by]} onChange={([next]) => next && setBy(next)} variant="segmented" emptiable={false} />
        <Switch label="Ends this week" checked={only} onChange={setOnly} />
      </Stack>
      <div style={{ height: 340 }}>
        <Kanban<Task> key={by} store={store} column={field} columns={columns} rank="rank" filter={shown} cardHeight={76} columnWidth={by === 'who' ? 200 : 260} label="Tasks" renderCard={(task) => (
          <Stack direction="row" gap={2} justify="between" align="center" style={{ padding: 10, inlineSize: '100%', boxSizing: 'border-box' }}><Stack gap={1} style={{ minInlineSize: 0 }}><strong>{task.name}</strong><span>To {dayText(task.end)}</span></Stack><Stack gap={1} align="end">{whoOf(task) && <Avatar name={nameOf(whoOf(task))} size="xs" />}{late(task) && <Badge size="sm" tone="warning">Soon</Badge>}</Stack></Stack>
        )} />
      </div>
    </Stack>
  );
}
