<!--
  The plans of five projects on one store: a Gantt, a board by team, a table and a calendar in tabs, and the load of the
  teams under them. One filter reaches every tab, one record is open beside them, and one undo takes back an edit
  wherever it was made.
-->
<script lang="ts">
  import type { Id, Scalar } from '@flowact/data';
  import type { Minute } from '@flowact/scheduling';
  import { Gantt, Grid, Kanban, Scheduler, TimelineView, type GanttExports } from '@flowact/svelte';
  import {
    Badge, Button, CommandDialog, Field, FieldGroup, Heading, Input, NumberInput, Resizable, ResizableHandle, ResizablePanel, SearchInput, Select, Stack, Stat, StatLabel, StatValue, Text, toast, ToggleGroup,
  } from '@flowact/ui-svelte';
  import { onMount } from 'svelte';
  import { createSubscriber } from 'svelte/reactivity';
  import {
    BY_START, calendar, CALENDAR_GROUPS, CALENDAR_VIEWS, columnFilters, COLUMNS_BY_TEAM, day, DAY, edit, EVENTS, eventsOf, fields, GANTT_COLUMNS, giveTeam, GROUP, isLate, LANES, LOAD, LOAD_FIELDS, LOAD_TEXT, nameOf, PROJECT_ITEMS, projectColor, PROJECTS,
    scheduler, showing, span, SPAN_TEXT, store, summary, TABLE_COLUMNS, TEAM_COLUMN, TEAM_ITEMS, teamOf, title, TODAY, today, VIEWS, ZOOM, ZOOMS, type Plan,
  } from '../screens/plans-data.ts';
  import RecordPanel from './record-panel.svelte';

  const write = (id: Id, change: Partial<Plan>) => void (edit(id, change) || toast.danger('That change does not fit the plan'));

  /** A phone shows the task names; the other columns scroll. */
  const GRID_WIDTH = innerWidth < 720 ? 170 : 404;

  let view = $state('gantt');
  let zoom = $state('week');
  let search = $state('');
  let project = $state<string | null>(null);
  let team = $state<string | null>(null);
  let open = $state<Id | null>(null);
  let month = $state(today());
  let gantt = $state<GanttExports>();

  const followStore = createSubscriber((changed) => store.subscribe(changed));
  /** `read` again after every change of the store. */
  const live = <T,>(read: () => T): T => {
    followStore();
    return read();
  };
  const now = $derived(live(summary));
  const current = $derived(live(() => (open === null ? undefined : store.get(open))));

  const narrowed = $derived({ search, project, team });
  const shown = $derived(showing(narrowed));
  const query = $derived({ filter: shown, groupBy: GROUP });
  const events = $derived(eventsOf(shown));
  // The Gantt filters by its columns.
  $effect(() => {
    const filters = columnFilters(narrowed);
    const engine = gantt?.engine();
    engine?.setColumnState({ ...engine.getColumnState(), filters });
  });
  // Two weeks back, so the late tasks are on screen beside today.
  onMount(() => gantt?.engine()?.scrollToTime((TODAY - 16 * 1440) as Minute));

  /** A double click or Ctrl/Cmd+Enter in any view opens the record here, in place of what the view itself does with it. */
  const openRecord = ({ id, event }: { readonly id: Id; readonly event: Event }) => {
    event.preventDefault();
    open = id;
  };
</script>

{#snippet nameCell({ record: plan }: { record: Plan })}<button type="button" class="work-open" onclick={() => (open = plan.id)}>{plan.name}</button>{/snippet}
{#snippet lateCell({ value }: { value: Scalar })}{#if value}<Badge tone="warning" size="sm">{`${value} days later`}</Badge>{/if}{/snippet}

{#snippet card({ record: plan }: { record: Plan })}
  <div class="plans-card" style:border-inline-start-color={projectColor(plan)}>
    <strong>{plan.name}</strong>
    <Text size="sm" tone="muted">{nameOf(PROJECTS, plan.project)}</Text>
    <Stack direction="row" gap={2} align="center">
      <Text size="sm">{span(plan)}</Text>
      {#if now.clashes.has(plan.id)}<Badge tone="danger" size="sm">Double booked</Badge>{:else if isLate(plan)}<Badge tone="warning" size="sm">Late</Badge>{/if}
    </Stack>
  </div>
{/snippet}

<!-- The open record. Every field writes at once, so the views behind it follow while it is open. -->
{#snippet details(plan: Plan)}
  {@const before = live(() => (plan.preds ?? []).map(({ source }) => store.get(source)?.name).filter(Boolean))}
  <FieldGroup>
    <Stack direction="row" gap={2} wrap>
      <Badge>{span(plan)}</Badge>
      {#if isLate(plan)}<Badge tone="warning">{`Planned for ${day(plan.plannedEnd)}`}</Badge>{/if}
      {#if now.clashes.has(plan.id)}<Badge tone="danger">Double booked</Badge>{/if}
    </Stack>
    <Field label="Name"><Input defaultValue={plan.name} onblur={(event) => event.currentTarget.value.trim() && event.currentTarget.value !== plan.name && write(plan.id, { name: event.currentTarget.value.trim() })} /></Field>
    {#if plan.kind === 'task'}
      <Field label="Team"><Select items={TEAM_ITEMS} placeholder="No team yet" clearable bind:value={() => teamOf(plan), (team) => giveTeam(plan.id, team)} /></Field>
      <Field label="Working days"><NumberInput min={1} max={60} bind:value={() => plan.duration / DAY, (days) => days && write(plan.id, { duration: days * DAY })} /></Field>
      <Field label="Done, %"><NumberInput min={0} max={100} step={5} bind:value={() => Math.round(plan.progress * 100), (done) => done !== null && write(plan.id, { progress: done / 100 })} /></Field>
    {/if}
    {#if before.length}<Text size="sm" tone="muted">{`Starts after: ${before.join(', ')}`}</Text>{/if}
  </FieldGroup>
{/snippet}

<Stack direction="row" justify="between" align="center" gap={4} wrap>
  <Stack direction="row" gap={3} align="center">
    <Heading as="h1" size={1}>Plans</Heading>
    <CommandDialog label="Go to a task" shortcut="mod+k" onSelect={(id) => void (open = id)} items={now.entries}>
      {#snippet trigger(props)}<Button {...props}>Go to</Button>{/snippet}
    </CommandDialog>
  </Stack>
  <Stack direction="row" gap={6} align="center" wrap class="work-stats">
    <Stat><StatLabel>Last finish</StatLabel><StatValue id="plans-end">{now.end}</StatValue></Stat>
    <Stat><StatLabel>Later than planned</StatLabel><StatValue id="plans-late">{now.late}</StatValue></Stat>
    <Stat><StatLabel>Double booked</StatLabel><StatValue id="plans-clash">{now.clashes.size}</StatValue></Stat>
    <Stat><StatLabel>No team yet</StatLabel><StatValue id="plans-open">{now.unassigned}</StatValue></Stat>
  </Stack>
</Stack>
<Stack direction="row" gap={2} align="center" wrap>
  <ToggleGroup label="View" items={VIEWS} bind:value={() => [view], ([next]) => next && (view = next)} variant="segmented" emptiable={false} />
  <SearchInput class="work-search" aria-label="Search tasks" placeholder="Search tasks" bind:value={search} />
  <Select aria-label="Project" items={PROJECT_ITEMS} placeholder="Every project" clearable bind:value={project} />
  <Select aria-label="Team" items={TEAM_ITEMS} placeholder="Every team" clearable bind:value={team} />
  <span class="work-space"></span>
  {#if view === 'gantt'}<ToggleGroup label="Zoom" items={ZOOMS} bind:value={() => [zoom], ([next]) => next && (zoom = next)} variant="segmented" emptiable={false} />{/if}
  <Button disabled={!live(() => store.canUndo)} onPress={() => void store.undo()}>Undo</Button>
  <Button disabled={!live(() => store.canRedo)} onPress={() => void store.redo()}>Redo</Button>
</Stack>
<div class="screen-fill work-body">
  <div class="work-views">
    <Resizable orientation="vertical">
      <ResizablePanel defaultSize={64} minSize={25}>
        <div class="plans-view" hidden={view !== 'gantt'}>
          <Gantt onOpen={openRecord} bind:this={gantt} {store} {fields} {calendar} {scheduler} columns={GANTT_COLUMNS} cells={{ name: nameCell }} groupBy={GROUP} gridWidth={GRID_WIDTH} rowHeight={28} {zoom} zoomLevels={ZOOM} onZoomChange={(next) => (zoom = next)} hideNonWorking barColor={projectColor} now={() => TODAY} zone="UTC" locale="en-US" label="Schedule" messages={SPAN_TEXT} />
        </div>
        <div class="plans-view" hidden={view !== 'board'}>
          <Kanban onOpen={openRecord} {store} column={TEAM_COLUMN} columns={COLUMNS_BY_TEAM} rank="rank" sort={BY_START} filter={shown} cardHeight={92} columnWidth={232} label="Tasks by team" {card} />
        </div>
        <div class="plans-view" hidden={view !== 'table'}>
          <Grid onOpen={openRecord} source={store} columns={TABLE_COLUMNS} cells={{ name: nameCell, late: lateCell }} {query} rowHeight={32} zone="UTC" locale="en-US" label="Tasks" />
        </div>
        <div class="plans-view" hidden={view !== 'calendar'}>
          <Scheduler onOpen={openRecord} {store} fields={events} writer={EVENTS} groups={CALENDAR_GROUPS} {title} views={CALENDAR_VIEWS} view="month" date={month} onDateChange={(next) => (month = next)} now={today} {calendar} zone="UTC" locale="en-US" label="Calendar" />
        </div>
      </ResizablePanel>
      <ResizableHandle label="Height of the team load" grip />
      <ResizablePanel defaultSize={36} minSize={15}>
        <TimelineView onOpen={openRecord} {store} fields={LOAD_FIELDS} {title} lanes={LANES} load={LOAD} {calendar} toolbar={false} preset="month" date={today()} now={today} zone="UTC" locale="en-US" undated={false} itemColor={projectColor} label="Team load" messages={LOAD_TEXT} />
      </ResizablePanel>
    </Resizable>
  </div>
  <RecordPanel title={current?.name} note={nameOf(PROJECTS, current?.project ?? null)} onClose={() => (open = null)}>
    {#if current}{#key current.id}{@render details(current)}{/key}{/if}
  </RecordPanel>
</div>
