<!--
  Four weeks of deliveries: a chart by day, the causes, the hours of the week, a pivot, and the records under them. A
  press on a bar, a slice or a cell narrows the table and the pivot, and an edited cell changes every chart.
-->
<script lang="ts">
  import { gridPivot } from '@flowact/grid';
  import { Grid, Plot } from '@flowact/svelte';
  import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Empty, EmptyTitle, Heading, SearchInput, Select, Skeleton, Stack, Stat, StatLabel, StatUnit, StatValue, Tag, ToggleGroup } from '@flowact/ui-svelte';
  import { onMount, type Snippet } from 'svelte';
  import { createSubscriber } from 'svelte/reactivity';
  import {
    all, BY_CAUSE, BY_DAY, BY_HOUR, CARRIER_ITEMS, COLUMNS, COUNT_Y, DAY_X, DEPOT_ITEMS, HIGHLIGHT, HOUR_X, HOUR_Y, lastDays, PERIODS, pickHour, pickText, PIVOT, PIVOT_TEXT, queryOf, store, summary, TOOLTIP, viewOf, type Pick,
  } from '../screens/analysis-data.ts';

  let loading = $state(true);
  let weeks = $state('4');
  let depot = $state<string | null>(null);
  let carrier = $state<string | null>(null);
  let search = $state('');
  let pick = $state.raw<Pick | null>(null);
  // Stands in for a request, to show the page while it waits.
  onMount(() => {
    const wait = setTimeout(() => (loading = false), 600);
    return () => clearTimeout(wait);
  });

  const followStore = createSubscriber((changed) => store.subscribe(changed));
  /** `read` again after every change of the store. */
  const live = <T,>(read: () => T): T => {
    followStore();
    return read();
  };
  const days = $derived(lastDays(Number(weeks)));
  const inView = $derived(viewOf(days, depot, carrier));
  const query = $derived(queryOf(inView, pick, search));
  const now = $derived(live(() => summary(inView, days)));
  const rows = $derived(live(all).filter(query.filter).length);
  /** The same press again takes it back. */
  const toggle = (next: Pick) => (pick = pick && pickText(pick) === pickText(next) ? null : next);
  const clear = () => {
    pick = null;
    search = '';
    depot = null;
    carrier = null;
  };
</script>

<!-- A chart in a card. -->
{#snippet panel(id: string, title: string, note: string, chart: Snippet)}
  <Card size="sm" {id}>
    <CardHeader><CardTitle as="h2">{title}</CardTitle><CardDescription>{note}</CardDescription></CardHeader>
    <CardContent class="analysis-chart">
      {#if loading}<Skeleton style="height: 100%" />{:else}{@render chart()}{/if}
    </CardContent>
  </Card>
{/snippet}

{#snippet dayChart()}
  <Plot dataset={now.byDay} series={BY_DAY} x={DAY_X} y={COUNT_Y} highlight={HIGHLIGHT} onPress={({ index }) => toggle({ by: 'day', day: days[index]! })} tooltip={TOOLTIP} label="Deliveries by day" locale="en-US" />
{/snippet}
{#snippet causeChart()}
  {#if now.byCause.length}
    <Plot dataset={now.byCause} series={BY_CAUSE} highlight={HIGHLIGHT} onPress={({ index }) => now.byCause[index] && toggle({ by: 'cause', cause: now.byCause[index].cause })} tooltip={TOOLTIP} label="Late deliveries by cause" locale="en-US" />
  {:else}
    <Empty><EmptyTitle>Nothing was late</EmptyTitle></Empty>
  {/if}
{/snippet}
{#snippet hourChart()}
  <Plot dataset={now.byHour} series={BY_HOUR} x={HOUR_X} y={HOUR_Y} highlight={HIGHLIGHT} onPress={({ index }) => toggle(pickHour(index))} tooltip={TOOLTIP} label="Share of late deliveries by weekday and hour" locale="en-US" />
{/snippet}

<Stack direction="row" justify="between" align="center" gap={4} wrap>
  <Heading as="h1" size={1}>Deliveries</Heading>
  <Stack direction="row" gap={6} align="center" wrap class="work-stats">
    <Stat><StatLabel>Deliveries</StatLabel><StatValue id="analysis-count">{now.count}</StatValue></Stat>
    <Stat><StatLabel>In time</StatLabel><StatValue id="analysis-time">{now.inTime}<StatUnit>%</StatUnit></StatValue></Stat>
    <Stat><StatLabel>Average delay</StatLabel><StatValue id="analysis-delay">{now.delay}<StatUnit>min</StatUnit></StatValue></Stat>
    <Stat><StatLabel>Cost each</StatLabel><StatValue id="analysis-cost">{now.cost}</StatValue></Stat>
  </Stack>
</Stack>
<Stack direction="row" gap={2} align="center" wrap>
  <ToggleGroup label="Period" items={PERIODS} bind:value={() => [weeks], ([next]) => { if (next) { weeks = next; pick = null; } }} variant="segmented" emptiable={false} />
  <Select aria-label="Depot" items={DEPOT_ITEMS} placeholder="Every depot" clearable bind:value={depot} />
  <Select aria-label="Carrier" items={CARRIER_ITEMS} placeholder="Every carrier" clearable bind:value={carrier} />
  {#if pick}<Tag id="analysis-pick" label={pickText(pick)} removable onRemove={() => (pick = null)} />{/if}
  <span class="work-space"></span>
  <Button disabled={!live(() => store.canUndo)} onPress={() => void store.undo()}>Undo</Button>
  <Button disabled={!live(() => store.canRedo)} onPress={() => void store.redo()}>Redo</Button>
</Stack>
<div class="analysis-charts" aria-busy={loading}>
  {@render panel('by-day', 'By day', 'Press a bar to see that day', dayChart)}
  {@render panel('by-cause', 'Why late', 'Press a part to see its deliveries', causeChart)}
  {@render panel('by-hour', 'When late', 'Share of late deliveries, by promised hour', hourChart)}
</div>
<div class="screen-fill analysis-under">
  <div class="analysis-table">
    <Stack direction="row" gap={3} align="center" wrap>
      <SearchInput class="work-search" aria-label="Search deliveries" placeholder="Search deliveries" bind:value={search} />
      <span id="analysis-rows">{`${rows} deliveries`}</span>
    </Stack>
    {#if rows}
      <Grid source={store} columns={COLUMNS} {query} rowHeight={30} zone="UTC" locale="en-US" label="Deliveries" />
    {:else}
      <Empty><EmptyTitle>No delivery matches</EmptyTitle><Button onPress={clear}>Clear the filters</Button></Empty>
    {/if}
  </div>
  {#if rows}
    <div class="analysis-table">
      <Heading as="h2" size={4}>Average minutes late</Heading>
      <Grid source={store} columns={COLUMNS} {query} pivot={PIVOT} pivotEngine={gridPivot} rowHeight={30} messages={PIVOT_TEXT} zone="UTC" locale="en-US" label="Average minutes late by carrier and depot" />
    </div>
  {/if}
</div>
