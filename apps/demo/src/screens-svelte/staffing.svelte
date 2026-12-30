<!--
  A company as a tree, its people as a table, and the work they are booked on as a timeline with a load for each
  person. A press on a unit narrows the table and the timeline to it. Giving somebody another team moves them in all
  three, and moving a booking to somebody else moves the load.
-->
<script lang="ts">
  import type { Id, Scalar } from '@flowact/data';
  import { Graph, Grid, TimelineView, type GraphExports } from '@flowact/svelte';
  import { Avatar, Badge, Breadcrumb, BreadcrumbItem, BreadcrumbList, Button, Empty, EmptyTitle, Heading, HoverCard, Resizable, ResizableHandle, ResizablePanel, SearchInput, Stack, Stat, StatLabel, StatValue, Switch, Text } from '@flowact/ui-svelte';
  import { onMount } from 'svelte';
  import { createSubscriber } from 'svelte/reactivity';
  import {
    calendar, columnsOf, everyone, FIELDS, homeOf, inLanesOf, isOver, lanesOf, layout, LOAD, loads, now, pathOf, people, queryOf, ROOT, SIZE, TEXT, title, TREE, undo, units, unitText, within, work, type Person, type Unit,
  } from '../screens/staffing-data.ts';

  let unit = $state(ROOT);
  let search = $state('');
  let overOnly = $state(false);
  let chart = $state<GraphExports>();
  // The panel around it has its size a frame later.
  onMount(() => void requestAnimationFrame(() => chart?.engine()?.fit()));

  const followStores = createSubscriber((changed) => {
    const stops = [people, work].map((store) => store.subscribe(changed));
    return () => stops.forEach((stop) => stop());
  });
  /** `read` again after every change of either store. */
  const live = <T,>(read: () => T): T => {
    followStores();
    return read();
  };
  const all = $derived(live(everyone));
  const load = $derived(live(loads));
  const over = (person: Person) => isOver(person, load);
  const inUnit = $derived(all.filter((person) => within(person.unit, unit)));

  const query = $derived(queryOf(unit, search, overOnly, load));
  const shown = $derived(all.filter(query.filter));
  const lanes = $derived(lanesOf(shown));
  const inLanes = $derived(inLanesOf(shown));
  const columns = $derived(columnsOf(load));

  /** A press, Space or Ctrl/Cmd+Enter on a unit. The unit shown stays picked, so the new id is the other one. */
  const show = (ids: readonly Id[]) => {
    const next = ids.find((id) => id !== unit);
    if (next !== undefined) unit = String(next);
  };
</script>

{#snippet nameCell({ value: name, record: person }: { value: Scalar; record: Person })}
  <HoverCard>
    {#snippet trigger(props)}<button type="button" class="work-open" {...props}><Stack direction="row" gap={2} align="center"><Avatar name={String(name)} size="sm" />{String(name)}</Stack></button>{/snippet}
    <Stack direction="row" gap={3} align="center">
      <Avatar name={person.name} size="lg" />
      <Stack gap={1}>
        <Heading as="h3" size={4}>{person.name}</Heading>
        <Text size="sm" tone="muted">{homeOf(person)}</Text>
        <Text size="sm">{`${person.office}, works ${person.share * 100}% of a week`}</Text>
      </Stack>
    </Stack>
  </HoverCard>
{/snippet}
{#snippet loadCell({ value: share }: { value: Scalar })}<Badge size="sm" {...Number(share) > 1.001 ? { tone: 'danger' as const } : {}}>{`${Math.round(Number(share) * 100)}%`}</Badge>{/snippet}

{#snippet node({ record: one }: { record: Unit })}
  {@const of = all.filter((person) => within(person.unit, one.id))}
  {@const busy = of.filter(over).length}
  <div class="staffing-unit">
    <span>{one.name}</span>
    <Text as="span" size="xs" tone="muted">{busy ? `${of.length}, ${busy} over` : `${of.length}`}</Text>
  </div>
{/snippet}

<Stack direction="row" justify="between" align="center" gap={4} wrap>
  <Stack gap={1}>
    <Heading as="h1" size={1}>Staffing</Heading>
    <Breadcrumb aria-label="Units above">
      <BreadcrumbList>
        {#each pathOf(unit) as one, i (one.id)}
          <BreadcrumbItem>{#if i === pathOf(unit).length - 1}<span aria-current="page">{one.name}</span>{:else}<button type="button" class="work-open" onclick={() => (unit = one.id)}>{one.name}</button>{/if}</BreadcrumbItem>
        {/each}
      </BreadcrumbList>
    </Breadcrumb>
  </Stack>
  <Stack direction="row" gap={6} align="center" wrap class="work-stats">
    <Stat><StatLabel>People</StatLabel><StatValue id="staffing-people">{inUnit.length}</StatValue></Stat>
    <Stat><StatLabel>Full weeks</StatLabel><StatValue>{Math.round(inUnit.reduce((sum, person) => sum + person.share, 0) * 10) / 10}</StatValue></Stat>
    <Stat><StatLabel>Booked too much</StatLabel><StatValue id="staffing-over">{inUnit.filter(over).length}</StatValue></Stat>
  </Stack>
</Stack>
<Stack direction="row" gap={3} align="center" wrap>
  <SearchInput class="work-search" aria-label="Search people" placeholder="Search people" bind:value={search} />
  <Switch bind:checked={overOnly}>Booked too much only</Switch>
  <span class="work-space"></span>
  <Button disabled={!live(() => people.canUndo || work.canUndo)} onPress={undo}>Undo</Button>
</Stack>
<div class="screen-fill staffing-body">
  <Graph bind:this={chart} selection={[unit]} onSelectionChange={({ ids }) => show(ids)} onOpen={({ id }) => show([id])} store={units} fields={TREE} nodeSize={SIZE} {layout} nodeText={unitText} locale="en-US" label="Units of the company" {node} />
  <Resizable orientation="vertical">
    <ResizablePanel defaultSize={50} minSize={25}>
      <div class="staffing-top">
        {#if shown.length}
          <Grid source={people} {columns} cells={{ name: nameCell, load: loadCell }} {query} rowHeight={34} zone="UTC" locale="en-US" label="People" />
        {:else}
          <Empty><EmptyTitle>Nobody matches</EmptyTitle><Button onPress={() => { search = ''; overOnly = false; }}>Clear the filters</Button></Empty>
        {/if}
      </div>
    </ResizablePanel>
    <ResizableHandle label="Height of the bookings" grip />
    <ResizablePanel defaultSize={50} minSize={25}>
      <TimelineView store={work} fields={FIELDS} {title} {lanes} load={LOAD} {calendar} filter={inLanes} preset="month" date={now()} {now} zone="UTC" locale="en-US" label="Bookings by person" messages={TEXT} />
    </ResizablePanel>
  </Resizable>
</div>
