<!--
  Service visits given to technicians: the visits nobody has beside a timeline with a lane for each technician, the
  load under every lane, and the same records as a table. A visit dropped on a lane gets its technician and its times
  in one edit, so one undo puts it back in the list.
-->
<script lang="ts">
  import type { Id, Scalar } from '@flowact/data';
  import { Grid, TimelineView } from '@flowact/svelte';
  import { Avatar, Badge, Button, Empty, EmptyTitle, Field, FieldGroup, Heading, NumberInput, Resizable, ResizableHandle, ResizablePanel, SearchInput, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Switch, Text, ToggleGroup } from '@flowact/ui-svelte';
  import { createSubscriber } from 'svelte/reactivity';
  import {
    AREA_ITEMS, calendar, color, COLUMNS, DAY, dayName, FIELDS, give, isLate, lanesOf, LOAD, now, PRESETS, queryOf, release, setMinutes, store, summary, takes, TECHNICIAN_ITEMS, TEXT, time, title, today, wall, whoOf, type Visit,
  } from '../screens/dispatch-data.ts';
  import RecordPanel from './record-panel.svelte';

  let day = $state(today);
  let preset = $state<'day' | 'week'>('day');
  let region = $state<string | null>(null);
  let search = $state('');
  let lateOnly = $state(false);
  let open = $state<Id | null>(null);

  const followStore = createSubscriber((changed) => store.subscribe(changed));
  /** `read` again after every change of the store. */
  const live = <T,>(read: () => T): T => {
    followStore();
    return read();
  };
  const plan = $derived(live(() => summary(day)));
  const current = $derived(live(() => (open === null ? undefined : store.get(open))));
  const step = $derived(preset === 'day' ? DAY : 7 * DAY);

  const lanes = $derived(lanesOf(region));
  const inArea = $derived.by(() => {
    const only = region;
    return only ? (visit: Visit) => visit.area === only : undefined;
  });
  const query = $derived(queryOf(region, search, lateOnly));

  /** A double click or Ctrl/Cmd+Enter in any view opens the record here, in place of what the view itself does with it. */
  const openRecord = ({ id, event }: { readonly id: Id; readonly event: Event }) => {
    event.preventDefault();
    open = id;
  };
</script>

{#snippet nameCell({ record: visit }: { record: Visit })}<button type="button" class="work-open" onclick={() => (open = visit.id)}>{visit.name}</button>{/snippet}
{#snippet whoCell({ value: name }: { value: Scalar })}{#if name}<Stack direction="row" gap={2} align="center"><Avatar name={String(name)} size="sm" />{name}</Stack>{:else}<Badge tone="warning" size="sm">Nobody yet</Badge>{/if}{/snippet}
{#snippet marksCell({ record: visit }: { record: Visit })}{#if visit.urgent}<Badge tone="danger" size="sm">Urgent</Badge>{/if} {#if isLate(visit)}<Badge tone="warning" size="sm">Late</Badge>{/if}{/snippet}

{#snippet details(visit: Visit)}
  {@const who = whoOf(visit)}
  <FieldGroup>
    <Stack direction="row" gap={2} wrap>
      <Badge>{visit.start === undefined ? 'No time yet' : `${time(visit.start)} to ${time(visit.end!)}`}</Badge>
      {#if visit.urgent}<Badge tone="danger">Urgent</Badge>{/if}
      {#if isLate(visit)}<Badge tone="warning">{`Promised by ${time(visit.due)}`}</Badge>{/if}
    </Stack>
    {#if who}
      <Stack direction="row" gap={2} align="center"><Avatar name={who.name} /><Text>{who.name}</Text></Stack>
      <Field label="Technician">
        <Select items={TECHNICIAN_ITEMS} bind:value={() => who.id, (id) => id && give(visit.id, id)} />
      </Field>
    {/if}
    <Field label="Minutes">
      <NumberInput min={15} max={480} step={15} bind:value={() => visit.minutes, (m) => m && setMinutes(visit.id, m)} />
    </Field>
    {#if visit.start !== undefined}<Button onPress={() => release(visit.id)}>Take off the schedule</Button>{/if}
  </FieldGroup>
{/snippet}

<Stack direction="row" justify="between" align="center" gap={4} wrap>
  <Heading as="h1" size={1}>Dispatch</Heading>
  <Stack direction="row" gap={6} align="center" wrap class="work-stats">
    <Stat><StatLabel>Nobody yet</StatLabel><StatValue id="dispatch-waiting">{plan.waiting}</StatValue></Stat>
    <Stat><StatLabel>Urgent among them</StatLabel><StatValue>{plan.urgent}</StatValue></Stat>
    <Stat><StatLabel>Free this day</StatLabel><StatValue id="dispatch-free">{plan.free}<StatUnit>h</StatUnit></StatValue></Stat>
    <Stat><StatLabel>Later than promised</StatLabel><StatValue id="dispatch-late">{plan.late}</StatValue></Stat>
  </Stack>
</Stack>
<Stack direction="row" gap={2} align="center" wrap>
  <Button aria-label="Earlier" onPress={() => (day -= step)}>‹</Button>
  <Button onPress={() => (day = today)}>Today</Button>
  <Button aria-label="Later" onPress={() => (day += step)}>›</Button>
  <Text id="dispatch-day">{dayName(day)}</Text>
  <ToggleGroup label="Range" items={PRESETS} bind:value={() => [preset], ([next]) => next && (preset = next as 'day' | 'week')} variant="segmented" emptiable={false} />
  <Select aria-label="Area" items={AREA_ITEMS} placeholder="Every area" clearable bind:value={region} />
  <span class="work-space"></span>
  <Button disabled={!live(() => store.canUndo)} onPress={() => void store.undo()}>Undo</Button>
  <Button disabled={!live(() => store.canRedo)} onPress={() => void store.redo()}>Redo</Button>
</Stack>
<div class="screen-fill work-body">
  <div class="work-views">
    <Resizable orientation="vertical">
      <ResizablePanel defaultSize={62} minSize={25}>
        <TimelineView onOpen={openRecord} {store} fields={FIELDS} {title} {lanes} load={LOAD} {calendar} hideNonWorking defaultDuration={takes} itemColor={color} filter={inArea} toolbar={false} {preset} date={wall(day)} {now} zone="UTC" locale="en-US" hourCycle="h23" label="Visits by technician" messages={TEXT} />
      </ResizablePanel>
      <ResizableHandle label="Height of the table" grip />
      <ResizablePanel defaultSize={38} minSize={15}>
        <div class="work-table">
          <Stack direction="row" gap={3} align="center" wrap>
            <SearchInput class="work-search" aria-label="Search visits" placeholder="Search visits" bind:value={search} />
            <Switch bind:checked={lateOnly}>Late only</Switch>
          </Stack>
          {#if plan.visits.some(query.filter)}
            <Grid onOpen={openRecord} source={store} columns={COLUMNS} cells={{ name: nameCell, who: whoCell, marks: marksCell }} {query} rowHeight={34} zone="UTC" locale="en-US" label="Visits" />
          {:else}
            <Empty><EmptyTitle>No visit matches</EmptyTitle><Button onPress={() => { search = ''; lateOnly = false; }}>Clear the filters</Button></Empty>
          {/if}
        </div>
      </ResizablePanel>
    </Resizable>
  </div>
  <RecordPanel title={current?.name} note={current ? `${current.site}, ${current.area}` : ''} onClose={() => (open = null)}>
    {#if current}{@render details(current)}{/if}
  </RecordPanel>
</div>
