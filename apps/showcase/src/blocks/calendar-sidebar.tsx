/** A small calendar and a list of people beside the large one. Both narrow what it shows. */
import { Scheduler } from '@flowact/react';
import type { EventWriter } from '@flowact/scheduler';
import { Calendar, CheckboxGroup, Column, Columns, Stack } from '@flowact/ui-react';
import { useMemo, useState } from 'react';
import { at, isTask, makePlan, PEOPLE, times, titleOf, type Task, wall } from './plan.ts';

const VIEWS = ['month', 'agenda'] as const;
const now = () => wall(at(1, 19, 10));
const writer: EventWriter<Task> = { newId: () => crypto.randomUUID(), write: (task, { title }) => (title ? { ...task, name: title } : task) };
const WHO = PEOPLE.map((one) => ({ value: one.id, label: one.name }));

export default function CalendarSidebar() {
  const [{ store }] = useState(makePlan);
  const [day, setDay] = useState<string | null>('2027-01-19');
  const [who, setWho] = useState<readonly string[]>(WHO.map(({ value }) => value));
  const shown = useMemo(() => {
    const seen = new Set(who);
    return (task: Task) => isTask(task) && seen.has(String(task.who?.[0]?.resource));
  }, [who]);
  return (
    <Columns columns={{ base: 1, md: 4 }} gap={6}>
      <Column>
        <Stack gap={5}>
          <Calendar aria-label="Go to a day" value={day} onChange={setDay} />
          <CheckboxGroup label="People" items={WHO} value={who} onChange={setWho} selectAll />
        </Stack>
      </Column>
      <Column span={{ base: 1, md: 3 }}>
        <div style={{ height: 520 }}><Scheduler<Task> store={store} fields={times} writer={writer} title={titleOf} filter={shown} views={VIEWS} view="month" date={Date.parse(day ?? '2027-01-19') as never} now={now} zone="UTC" locale="en-US" label="Calendar" /></div>
      </Column>
    </Columns>
  );
}
