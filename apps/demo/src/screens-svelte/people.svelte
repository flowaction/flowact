<!-- Who works on what: a row for each person, work dragged between them, and the filter and the week beside it. -->
<script lang="ts">
  import type { EventFields } from '@flowact/scheduler';
  import { Scheduler } from '@flowact/svelte';
  import { Badge, Heading, Select, Stack } from '@flowact/ui-svelte';
  import { createSubscriber } from 'svelte/reactivity';
  import { eventFields } from '../screens/events.ts';
  import { calendar, create, MONDAY, openCount, rowsOf, store, TEAMS, title, writer, type Shift } from '../screens/people-data.ts';

  let team = $state<string | null>(null);
  const followStore = createSubscriber((changed) => store.subscribe(changed));
  const open = $derived.by(() => {
    followStore();
    return openCount();
  });
  // The fields are written for every booking; the Scheduler takes its record type from its props, so they are named for a shift.
  const fields: EventFields<Shift> = eventFields;
  const resources = $derived(rowsOf(team));
</script>

<Stack direction="row" justify="between" align="center" gap={4} wrap>
  <Stack direction="row" gap={3} align="center">
    <Heading as="h1" size={1}>People</Heading>
    <Badge id="people-open" tone={open ? 'warning' : 'success'}>{open ? `${open} without a person` : 'All assigned'}</Badge>
  </Stack>
  <Select aria-label="Team" items={TEAMS} placeholder="Every team" clearable bind:value={team} />
</Stack>
<div class="screen-fill">
  <Scheduler {store} {fields} {writer} {title} {create} {calendar} {resources} views={['resource-day', 'resource-week']} view="resource-day" date={MONDAY} locale="en-US" label="Work by person" />
</div>
