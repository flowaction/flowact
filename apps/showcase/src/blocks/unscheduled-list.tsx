/** Work without a date waits in a list. Drag it onto a person and a day. */
import { TimelineView } from '@flowact/react';
import { Badge, Stack, Text } from '@flowact/ui-react';
import { useState, useSyncExternalStore } from 'react';
import { calendar, DAY, isTask, lanes, makePlan, START, times, titleOf, wall, type Person, type Task } from './plan.ts';

const WAITING: readonly Task[] = ['Paint the door', 'Fit the gutters', 'Lay the path', 'Move the benches'].map((name, i) => ({ id: `later-${i}`, name, kind: 'task', duration: (1 + (i % 3)) * DAY }));
const length = (one: Task) => one.duration ?? DAY;
const TEXT = { lane: 'Person', none: 'Nobody yet' };

export default function UnscheduledList() {
  const [{ store }] = useState(() => makePlan(WAITING));
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version, () => 0);
  const left = store.ids().filter((id) => store.get(id)!.start === undefined).length;
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={2} align="center"><Badge tone={left ? 'warning' : 'success'}>{left ? `${left} without a date` : 'All planned'}</Badge><Text tone="muted" size="sm">Drag one onto the plan, or open it with F2 and give it a day.</Text></Stack>
      <div style={{ height: 300 }}><TimelineView<Task, Person> store={store} fields={times} title={titleOf} filter={isTask} lanes={lanes} calendar={calendar} hideNonWorking defaultDuration={length} toolbar={false} preset="month" date={wall(START)} zone="UTC" locale="en-US" messages={TEXT} label="Work by person" /></div>
    </Stack>
  );
}
