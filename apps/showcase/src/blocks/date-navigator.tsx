/** Steps through the weeks, jumps to a day, and comes back to today. */
import { Scheduler } from '@flowact/react';
import { Button, ButtonGroup, DatePicker, Heading, IconButton, Stack, ToggleGroup } from '@flowact/ui-react';
import type { EventWriter } from '@flowact/scheduler';
import { useState } from 'react';
import { at, isTask, makePlan, times, titleOf, type Task, wall } from './plan.ts';

const TODAY = '2027-01-19';
const DAY = 86_400_000;
const VIEWS = ['week', 'month'] as const;
const NAMES = [{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }];
const now = () => wall(at(1, 19, 10));
const writer: EventWriter<Task> = { newId: () => crypto.randomUUID(), write: (task, { title }) => (title ? { ...task, name: title } : task) };
const text = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const Arrow = ({ back }: { back?: boolean }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d={back ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>;

export default function DateNavigator() {
  const [{ store }] = useState(makePlan);
  const [day, setDay] = useState(TODAY);
  const [view, setView] = useState<(typeof VIEWS)[number]>('month');
  const step = (by: number) => {
    const next = new Date(`${day}T00:00Z`);
    if (view === 'week') next.setUTCDate(next.getUTCDate() + by * 7);
    else next.setUTCMonth(next.getUTCMonth() + by, 1);
    setDay(next.toISOString().slice(0, 10));
  };
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={3} align="center" justify="between" wrap>
        <Stack direction="row" gap={2} align="center">
          <ButtonGroup aria-label="Step"><IconButton variant="outline" label={`Previous ${view}`} onPress={() => step(-1)}><Arrow back /></IconButton><Button onPress={() => setDay(TODAY)}>Today</Button><IconButton variant="outline" label={`Next ${view}`} onPress={() => step(1)}><Arrow /></IconButton></ButtonGroup>
          <Heading as="h3" size={3} aria-live="polite">{text.format(Date.parse(day))}</Heading>
        </Stack>
        <Stack direction="row" gap={2} align="center">
          <DatePicker aria-label="Go to a day" value={day} clearable={false} onChange={(next) => next && setDay(next)} />
          <ToggleGroup label="Length" items={NAMES} value={[view]} onChange={([next]) => next && setView(next as typeof view)} variant="segmented" emptiable={false} />
        </Stack>
      </Stack>
      <div style={{ height: 420 }}><Scheduler<Task> store={store} fields={times} writer={writer} title={titleOf} filter={isTask} views={VIEWS} view={view} date={(Math.floor(Date.parse(day) / DAY) * DAY) as never} toolbar={false} now={now} zone="UTC" locale="en-US" label="Work of the month" /></div>
    </Stack>
  );
}
