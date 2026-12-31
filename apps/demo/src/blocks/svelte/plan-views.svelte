<!-- One set of tasks as a plan, a table, and a board. A change in one is there in the others. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Gantt, Grid, Kanban } from '@flowact/svelte';
  import type { ColumnDef } from '@flowact/grid';
  import type { RecordField, Scalar } from '@flowact/data';
  import { Button, Stack, Tabs } from '@flowact/ui-svelte';
  import {
    calendar,
    columns,
    DAY,
    dayText,
    fields,
    isTask,
    makePlan,
    nameOf,
    PEOPLE,
    type Task,
  } from './plan.ts';

  const VIEWS = [
    { value: 'plan', label: 'Plan' },
    { value: 'table', label: 'Table' },
    { value: 'board', label: 'Board' },
  ];
  const whoOf = (task: Task) => String(task.who?.[0]?.resource ?? '');
  const WHO: RecordField<Task, Scalar> = {
    read: whoOf,
    write: (task, who) => ({ ...task, who: who ? [{ resource: String(who) }] : [] }),
  };
  const BOARD = [
    { id: '', label: 'Nobody yet' },
    ...PEOPLE.map((one) => ({ id: one.id, label: one.name })),
  ];
  const TABLE: ColumnDef<Task>[] = [
    {
      id: 'name',
      header: 'Task',
      width: 240,
      value: (task) => task.name,
      set: (task, name) => ({ ...task, name: String(name) }),
    },
    { id: 'who', header: 'Who', width: 160, value: (task) => nameOf(whoOf(task)) },
    {
      id: 'start',
      header: 'Start',
      width: 100,
      value: (task) => task.start ?? null,
      format: (start) => dayText(Number(start)),
    },
    {
      id: 'days',
      header: 'Days',
      width: 80,
      align: 'end',
      value: (task) => (task.duration ?? 0) / DAY,
    },
    {
      id: 'done',
      header: 'Done',
      width: 80,
      align: 'end',
      value: (task) => Math.round((task.progress ?? 0) * 100),
      format: (done) => `${done}%`,
    },
  ];
  const QUERY = { filter: isTask };

  const { store, scheduler } = makePlan();
  let view = $state('plan');
  let version = $state(0);
  onMount(() =>
    store.subscribe(() => {
      version++;
    })
  );
  // The store as it is now: what reads it here is drawn again when it changes.
  const live = () => (void version, store);
</script>

<Stack gap={3}>
  <Stack direction="row" justify="between" align="center" gap={3} wrap>
    <Tabs
      label="View"
      items={VIEWS}
      value={view}
      onChange={(next: string) => {
        view = next;
      }}
    />
    <Button disabled={!live().canUndo} onPress={() => void store.undo()}>Undo</Button>
  </Stack>
  <div style="height: 380px">
    {#if view === 'plan'}
      <Gantt
        {store}
        {fields}
        {scheduler}
        {calendar}
        {columns}
        treeColumn="name"
        gridWidth={180}
        zone="UTC"
        locale="en-US"
        label="Plan"
      />
    {/if}
    {#if view === 'table'}
      <Grid
        source={store}
        columns={TABLE}
        query={QUERY}
        rowHeight={38}
        locale="en-US"
        label="Tasks"
      />
    {/if}
    {#if view === 'board'}
      <Kanban
        {store}
        column={WHO}
        columns={BOARD}
        rank="rank"
        filter={isTask}
        cardHeight={64}
        columnWidth={190}
        label="Tasks by person"
      >
        {#snippet card({ record: task })}
          <Stack gap={1} style="padding: 10px">
            <strong>{task.name}</strong>
            <span>{dayText(task.start)} to {dayText(task.end)}</span>
          </Stack>
        {/snippet}
      </Kanban>
    {/if}
  </div>
</Stack>
