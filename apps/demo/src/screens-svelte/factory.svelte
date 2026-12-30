<!--
  A week on ten machines: a timeline with a lane and a load for each machine, the orders with their steps as a tree, and
  the machines as a diagram of what feeds what. A step moved to another machine changes the load, the warnings, the
  order's end and the hours in the diagram in one undo step.
-->
<script lang="ts">
  import type { Id, Scalar } from '@flowact/data';
  import { Graph, Grid, TimelineView, type GraphExports } from '@flowact/svelte';
  import {
    Alert, AlertActions, AlertDescription, AlertTitle, Badge, Button, Field, FieldGroup, Heading, NumberInput, Progress, Resizable, ResizableHandle, ResizablePanel, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Switch, Text, toast, ToggleGroup,
  } from '@flowact/ui-svelte';
  import { onMount } from 'svelte';
  import { createSubscriber } from 'svelte/reactivity';
  import {
    calendar, color, columnsOf, DAY, dayName, FIELDS, give, hours, isStep, KINDS, label, LANES, layout, LOAD, machineOf, MACHINES, machineText, now, PLANT, plant, PRESETS, queryOf, setMinutes, SIZE, store, summary, takes, TEXT, time, title, today, wall, WEEK_WORK,
    type Job, type Machine, type Step,
  } from '../screens/factory-data.ts';
  import RecordPanel from './record-panel.svelte';

  let day = $state(today);
  let preset = $state<'day' | 'week'>('day');
  let lateOnly = $state(false);
  let open = $state<Id | null>(null);
  let diagram = $state<GraphExports>();
  // The panel around it has its size a frame later.
  onMount(() => void requestAnimationFrame(() => diagram?.engine()?.fit()));

  const followStore = createSubscriber((changed) => store.subscribe(changed));
  /** `read` again after every change of the store. */
  const live = <T,>(read: () => T): T => {
    followStore();
    return read();
  };
  const plan = $derived(live(summary));
  // A row of an order shows its steps, so a new query each version draws them again.
  const query = $derived(queryOf(plan.late, lateOnly));
  const columns = $derived(columnsOf(plan));
  const step = $derived.by(() => {
    const record = live(() => (open === null ? undefined : store.get(open)));
    return record && isStep(record) ? record : undefined;
  });
  /** A double click or Ctrl/Cmd+Enter opens a step here. On an order the table does what it does by itself. */
  const openRecord = ({ id, event }: { readonly id: Id; readonly event: Event }) => {
    const job = store.get(id);
    if (!job || !isStep(job)) return;
    event.preventDefault();
    open = id;
  };
  const first = $derived(plan.clash[0]);
  const jump = $derived(preset === 'day' ? DAY : 7 * DAY);
  const show = (step: Step) => {
    day = Math.floor(step.start! / DAY) * DAY;
    preset = 'day';
    open = step.id;
  };
  const resolve = (step: Step, free: Machine) => {
    give(step, free.id);
    toast.success(`Moved to ${free.name}`, { action: { label: 'Undo', onPress: () => void store.undo() } });
  };
</script>

{#snippet nameCell({ value: name, record: job }: { value: Scalar; record: Job })}{#if isStep(job)}<button type="button" class="work-open" onclick={() => (open = job.id)}>{String(name)}</button>{:else}{String(name)}{/if}{/snippet}
{#snippet stateCell({ value: state }: { value: Scalar })}{#if state}<Badge size="sm" {...state === 'Late' ? { tone: 'danger' as const } : state === 'On time' ? { tone: 'success' as const } : {}}>{String(state)}</Badge>{/if}{/snippet}

{#snippet node({ record: m }: { record: Machine })}
  {@const twice = plan.clash.some((c) => c.machine === m)}
  <div class="factory-node" data-machine={m.id}>
    <span>{m.name}</span>
    <Progress label={`${m.name}, time used`} value={Math.round((plan.load.get(m.id)! / WEEK_WORK) * 100)} size="sm" hideLabel {...twice && { tone: 'danger' as const }} />
  </div>
{/snippet}

{#snippet details(step: Step, steps: readonly Step[])}
  <FieldGroup>
    <Badge>{step.start === undefined ? 'Not planned yet' : `${time(step.start)} to ${time(step.end!)}`}</Badge>
    {#if step.start !== undefined}
      <Field label="Machine">
        <Select items={MACHINES.filter((m) => m.kind === step.kind).map((m) => ({ value: m.id, label: m.name }))} bind:value={() => machineOf(step)?.id ?? null, (id) => id && give(step, id)} />
      </Field>
    {/if}
    <Field label="Minutes">
      <NumberInput min={15} max={960} step={15} bind:value={() => step.minutes, (m) => m && setMinutes(step, m)} />
    </Field>
    <Stack gap={2}>
      <Text size="sm" tone="muted">Steps of this order</Text>
      {#each steps as s (s.id)}
        <Stack direction="row" justify="between" gap={2}>
          <button type="button" class="work-open" aria-current={s.id === step.id ? 'step' : undefined} onclick={() => (open = s.id)}>{KINDS[s.kind]}</button>
          <Text size="sm" tone="muted">{s.start === undefined ? hours(s.minutes) : time(s.start)}</Text>
        </Stack>
      {/each}
    </Stack>
  </FieldGroup>
{/snippet}

<Stack direction="row" justify="between" align="center" gap={4} wrap>
  <Heading as="h1" size={1}>Factory</Heading>
  <Stack direction="row" gap={6} align="center" wrap class="work-stats">
    <Stat><StatLabel>Booked twice</StatLabel><StatValue id="factory-clash">{plan.clash.length}</StatValue></Stat>
    <Stat><StatLabel>Out of order</StatLabel><StatValue id="factory-early">{plan.early.length}</StatValue></Stat>
    <Stat><StatLabel>Late orders</StatLabel><StatValue id="factory-late">{plan.late.size}</StatValue></Stat>
    <Stat><StatLabel>Machine time used</StatLabel><StatValue id="factory-used">{plan.used}<StatUnit>%</StatUnit></StatValue></Stat>
  </Stack>
</Stack>
{#if first}
  {@const { free } = first}
  <Alert tone="warning" id="factory-alert">
    <AlertTitle>{`${first.machine.name} has two steps at once`}</AlertTitle>
    <AlertDescription>{`${label(first.step)} starts ${time(first.step.start!)}, while ${label(first.other)} runs until ${time(first.other.end!)}.`}</AlertDescription>
    <AlertActions>
      <Button size="sm" onPress={() => show(first.step)}>Show</Button>
      {#if free}<Button size="sm" variant="primary" onPress={() => resolve(first.step, free)}>{`Move to ${free.name}`}</Button>{/if}
    </AlertActions>
  </Alert>
{/if}
<Stack direction="row" gap={2} align="center" wrap>
  <Button aria-label="Earlier" onPress={() => (day -= jump)}>‹</Button>
  <Button onPress={() => (day = today)}>Today</Button>
  <Button aria-label="Later" onPress={() => (day += jump)}>›</Button>
  <Text id="factory-day">{dayName(day)}</Text>
  <ToggleGroup label="Range" items={PRESETS} bind:value={() => [preset], ([next]) => next && (preset = next as 'day' | 'week')} variant="segmented" emptiable={false} />
  <Switch bind:checked={lateOnly}>Late orders only</Switch>
  <span class="work-space"></span>
  <Button disabled={!live(() => store.canUndo)} onPress={() => void store.undo()}>Undo</Button>
  <Button disabled={!live(() => store.canRedo)} onPress={() => void store.redo()}>Redo</Button>
</Stack>
<div class="screen-fill work-body factory-body">
  <div class="work-views">
    <Resizable orientation="vertical">
      <ResizablePanel defaultSize={58} minSize={25}>
        <TimelineView onOpen={openRecord} {store} fields={FIELDS} {title} lanes={LANES} load={LOAD} {calendar} hideNonWorking defaultDuration={takes} itemColor={color} filter={isStep} toolbar={false} {preset} date={wall(day)} {now} zone="UTC" locale="en-US" hourCycle="h23" label="Steps by machine" messages={TEXT} />
      </ResizablePanel>
      <ResizableHandle label="Height of the orders" grip />
      <ResizablePanel defaultSize={42} minSize={15}>
        <div class="factory-under">
          <Grid onOpen={openRecord} source={store} {columns} cells={{ name: nameCell, state: stateCell }} {query} treeColumn="name" rowHeight={30} zone="UTC" locale="en-US" label="Orders and their steps" />
          <Graph bind:this={diagram} store={plant} fields={PLANT} nodeSize={SIZE} {layout} nodeText={machineText} locale="en-US" label="What feeds what" {node} />
        </div>
      </ResizablePanel>
    </Resizable>
  </div>
  <RecordPanel title={step && KINDS[step.kind]} note={step ? label(step) : ''} onClose={() => (open = null)}>
    {#if step}{@render details(step, plan.orders.get(step.order)!.steps)}{/if}
  </RecordPanel>
</div>
