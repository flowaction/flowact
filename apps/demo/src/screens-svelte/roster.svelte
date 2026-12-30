<!--
  A week of shifts: people as rows and days as columns, the hours of every person and role as a pivot, and the people
  planned against the people needed as a chart. All three read one store, so a shift given to somebody changes the
  hours, the chart and the counts at the top in one step.
-->
<script lang="ts">
  import { gridPivot } from '@flowact/grid';
  import { Grid, Plot, Scheduler } from '@flowact/svelte';
  import {
    AlertDialog, Avatar, Badge, Button, Field, FieldGroup, Heading, NumberInput, Popover, Resizable, ResizableHandle, ResizablePanel, Stack, Stat, StatLabel, StatUnit, StatValue, Text, toast, ToggleGroup,
  } from '@flowact/ui-svelte';
  import { createSubscriber } from 'svelte/reactivity';
  import {
    AXES, chartRows, COLUMNS, dayName, DAYS, FIELDS, GROUPS, HOURS_TEXT, MONDAY, NEEDED, now, PICK, PIVOT, REST, roleName, ROWS, SERIES, store, summary, TEXT, tightText, title, VIEWS, withNeeded, WORKED, WRITER,
  } from '../screens/roster-data.ts';

  let role = $state('');
  let needed = $state.raw(NEEDED);
  let published = $state<number | null>(null);

  const followStore = createSubscriber((changed) => store.subscribe(changed));
  /** `read` again after every change of the store. */
  const live = <T,>(read: () => T): T => {
    followStore();
    return read();
  };
  const version = $derived(live(() => store.version));
  const week = $derived(live(() => summary(needed)));
  const days = $derived(live(() => chartRows(needed, role)));
  const publish = () => {
    published = store.version;
    toast.success('Roster published');
  };
</script>

<Stack direction="row" justify="between" align="center" gap={4} wrap>
  <Stack direction="row" gap={3} align="center">
    <Heading as="h1" size={1}>Roster</Heading>
    {#if published === null}<Badge>Draft</Badge>{:else if published === version}<Badge tone="success">Published</Badge>{:else}<Badge tone="warning">Changed since it was published</Badge>{/if}
  </Stack>
  <Stack direction="row" gap={6} align="center" wrap class="work-stats">
    <Stat><StatLabel>Nobody yet</StatLabel><StatValue id="roster-open">{week.open}</StatValue></Stat>
    <Stat><StatLabel>People missing</StatLabel><StatValue id="roster-short">{week.short}</StatValue></Stat>
    <Stat><StatLabel>Rests too short</StatLabel><StatValue id="roster-tight">{week.tight.length}</StatValue></Stat>
    <Stat><StatLabel>Planned</StatLabel><StatValue id="roster-hours">{week.hours}<StatUnit>h</StatUnit></StatValue></Stat>
  </Stack>
</Stack>
<Stack direction="row" gap={2} align="center" wrap>
  <Text>Drag a shift to another person or day. Double click one to change its hours.</Text>
  <span class="work-space"></span>
  {#if week.tight.length}
    <Popover title={`Rests under ${REST} hours`} closeButton>
      {#snippet trigger(props)}<Button {...props} id="roster-rests">{`${week.tight.length} short rests`}</Button>{/snippet}
      <Stack gap={3}>
        {#each week.tight as one (one.after.id)}
          <Stack direction="row" gap={2} align="center">
            <Avatar name={one.person.name} size="sm" />
            <Text size="sm">{tightText(one)}</Text>
          </Stack>
        {/each}
      </Stack>
    </Popover>
  {/if}
  <Button disabled={!live(() => store.canUndo)} onPress={() => void store.undo()}>Undo</Button>
  <Button disabled={!live(() => store.canRedo)} onPress={() => void store.redo()}>Redo</Button>
  <AlertDialog title="Publish this week?" description={week.warnings || 'Every shift has somebody and nobody is missing.'} messages={{ confirm: week.warnings ? 'Publish anyway' : 'Publish' }} onConfirm={publish}>
    {#snippet trigger(props)}<Button {...props} variant="primary" disabled={published === version}>Publish</Button>{/snippet}
  </AlertDialog>
</Stack>
<div class="screen-fill roster-body">
  <Resizable orientation="vertical">
    <ResizablePanel defaultSize={60} minSize={25}>
      <Scheduler {store} fields={FIELDS} writer={WRITER} {title} resources={ROWS} groups={GROUPS} views={VIEWS} view="resource-week" date={MONDAY} {now} weekStart="MO" zone="UTC" locale="en-US" hourCycle="h23" label="Shifts by person" messages={TEXT} />
    </ResizablePanel>
    <ResizableHandle label="Height of the hours" grip />
    <ResizablePanel defaultSize={40} minSize={15}>
      <div class="roster-under">
        <Grid source={store} columns={COLUMNS} query={WORKED} pivot={PIVOT} pivotEngine={gridPivot} rowHeight={30} messages={HOURS_TEXT} zone="UTC" locale="en-US" label="Hours by role and person" />
        <div class="roster-chart">
          <Stack direction="row" gap={2} align="center" justify="between" wrap>
            <ToggleGroup label="Role" items={PICK} bind:value={() => [role], ([next]) => next !== undefined && (role = next)} variant="segmented" size="sm" emptiable={false} />
            {#if role}
              <Popover title={`${roleName(role)}, people needed`} closeButton>
                {#snippet trigger(props)}<Button {...props} size="sm">People needed</Button>{/snippet}
                <FieldGroup>
                  {#each DAYS as d, day (d)}
                    <Field label={dayName(d)}>
                      <NumberInput min={0} max={20} bind:value={() => needed[role]![day]!, (n) => n !== null && (needed = withNeeded(needed, role, day, n))} />
                    </Field>
                  {/each}
                </FieldGroup>
              </Popover>
            {/if}
          </Stack>
          <Plot dataset={days} series={SERIES} {...AXES} label="People planned and needed by day" locale="en-US" />
        </div>
      </div>
    </ResizablePanel>
  </Resizable>
</div>
