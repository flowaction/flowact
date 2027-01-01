<!-- What people do to a plan most, in one row over it. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Gantt, type GanttExports } from '@flowact/svelte';
  import type { Minute } from '@flowact/scheduling';
  import {
    Stack,
    toast,
    ToggleGroup,
    Toolbar,
    ToolbarButton,
    ToolbarGroup,
    ToolbarSeparator,
  } from '@flowact/ui-svelte';
  import { at, calendar, columns, DAY, fields, makePlan, START } from './plan.ts';

  const ZOOMS = [
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
  ];
  const TODAY = at(1, 19, 8) as Minute;

  const { store, scheduler } = makePlan();
  let zoom = $state('day');
  let gantt = $state<GanttExports>();
  let version = $state(0);
  onMount(() =>
    store.subscribe(() => {
      version++;
    })
  );
  // The store as it is now: what reads it here is drawn again when it changes.
  const live = () => (void version, store);
  const add = () => {
    store.transact((draft) =>
      draft.add({
        id: crypto.randomUUID(),
        name: 'New task',
        kind: 'task',
        parent: 'build',
        start: START,
        end: START,
        duration: 2 * DAY,
        preds: [{ source: 'frames' }],
      })
    );
    toast.success('New task added under Build');
  };
</script>

<Stack gap={3}>
  <Stack direction="row" gap={3} justify="between" align="center" wrap>
    <Toolbar label="Plan" style="inline-size: fit-content">
      <ToolbarGroup label="Change">
        <ToolbarButton variant="primary" onPress={add}>Add task</ToolbarButton>
        <ToolbarButton disabled={!live().canUndo} onPress={() => void store.undo()}>
          Undo
        </ToolbarButton>
        <ToolbarButton disabled={!live().canRedo} onPress={() => void store.redo()}>
          Redo
        </ToolbarButton>
      </ToolbarGroup>
      <ToolbarSeparator />
      <ToolbarButton onPress={() => gantt?.engine()?.scrollToTime(TODAY)}>
        Today
      </ToolbarButton>
    </Toolbar>
    <ToggleGroup
      label="Zoom"
      items={ZOOMS}
      value={[zoom]}
      onChange={([next]) => {
        if (next) zoom = next;
      }}
      variant="segmented"
      emptiable={false}
    />
  </Stack>
  <div style="height: 340px">
    <Gantt
      bind:this={gantt}
      {store}
      {fields}
      {scheduler}
      {calendar}
      {columns}
      treeColumn="name"
      gridWidth={180}
      {zoom}
      now={() => TODAY}
      zone="UTC"
      locale="en-US"
      label="Greenhouse retrofit"
    />
  </div>
</Stack>
