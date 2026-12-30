/** Who works on what: a row for each person, work dragged between them, and the filter and the week beside it. */
import { Scheduler } from '@flowact/react';
import { Badge, Heading, Select, Stack } from '@flowact/ui-react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { eventFields } from './events.ts';
import { calendar, create, MONDAY, openCount, rowsOf, store, TEAMS, title, writer, type Shift } from './people-data.ts';

// Outside the component: a list made anew in every render makes the Scheduler again.
const VIEWS = ['resource-day', 'resource-week'] as const;

export function People() {
  const [team, setTeam] = useState<string | null>(null);
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const open = openCount();
  const resources = useMemo(() => rowsOf(team), [team]);
  return (
    <>
      <Stack direction="row" justify="between" align="center" gap={4} wrap>
        <Stack direction="row" gap={3} align="center">
          <Heading as="h1" size={1}>People</Heading>
          <Badge id="people-open" tone={open ? 'warning' : 'success'}>{open ? `${open} without a person` : 'All assigned'}</Badge>
        </Stack>
        <Select aria-label="Team" items={TEAMS} placeholder="Every team" clearable value={team} onChange={setTeam} />
      </Stack>
      <div className="screen-fill">
        <Scheduler<Shift> store={store} fields={eventFields} writer={writer} title={title} create={create} calendar={calendar} resources={resources} views={VIEWS} view="resource-day" date={MONDAY} locale="en-US" label="Work by person" />
      </div>
    </>
  );
}
