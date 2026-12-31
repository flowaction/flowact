<!-- A small calendar and a list of people beside the large one. Both narrow what it shows. -->
<script lang="ts">
  import { Scheduler } from '@flowact/svelte';
  import type { EventWriter } from '@flowact/scheduler';
  import { Calendar, CheckboxGroup, Column, Columns, Stack } from '@flowact/ui-svelte';
  import {
    at,
    isTask,
    makePlan,
    PEOPLE,
    type Task,
    times,
    titleOf,
    wall,
  } from './plan.ts';

  const VIEWS = ['month', 'agenda'] as const;
  const now = () => wall(at(1, 19, 10));
  const writer: EventWriter<Task> = {
    newId: () => crypto.randomUUID(),
    write: (task, { title }) => (title ? { ...task, name: title } : task),
  };
  const WHO = PEOPLE.map((one) => ({ value: one.id, label: one.name }));

  const { store } = makePlan();
  let day = $state<string | null>('2027-01-19');
  let who = $state.raw<readonly string[]>(WHO.map(({ value }) => value));
  const shown = $derived.by(() => {
    const seen = new Set(who);
    return (task: Task) => isTask(task) && seen.has(String(task.who?.[0]?.resource));
  });
</script>

<Columns columns={{ base: 1, md: 4 }} gap={6}>
  <Column>
    <Stack gap={5}>
      <Calendar
        aria-label="Go to a day"
        value={day}
        onChange={(next) => {
          day = next;
        }}
      />
      <CheckboxGroup
        label="People"
        items={WHO}
        value={who}
        onChange={(next) => {
          who = next;
        }}
        selectAll
      />
    </Stack>
  </Column>
  <Column span={{ base: 1, md: 3 }}>
    <div style="height: 520px">
      <Scheduler
        {store}
        fields={times}
        {writer}
        title={titleOf}
        filter={shown}
        views={VIEWS}
        view="month"
        date={Date.parse(day ?? '2027-01-19') as never}
        {now}
        zone="UTC"
        locale="en-US"
        label="Calendar"
      />
    </div>
  </Column>
</Columns>
