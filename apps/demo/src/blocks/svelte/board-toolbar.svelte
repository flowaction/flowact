<!-- A board you can group by person or by how far the work is, and narrow to what is late. -->
<script lang="ts">
  import { Kanban } from '@flowact/svelte';
  import type { RecordField, Scalar } from '@flowact/data';
  import {
    Avatar,
    Badge,
    SearchInput,
    Stack,
    Switch,
    ToggleGroup,
  } from '@flowact/ui-svelte';
  import { at, dayText, isTask, makePlan, nameOf, PEOPLE, type Task } from './plan.ts';

  const TODAY = at(1, 19, 8);
  const whoOf = (task: Task) => String(task.who?.[0]?.resource ?? '');
  const late = (task: Task) =>
    (task.end ?? 0) < TODAY + 3 * 1440 && (task.progress ?? 0) < 1;
  const stateOf = (task: Task) =>
    (task.progress ?? 0) >= 1 ? 'done' : (task.progress ?? 0) > 0 ? 'now' : 'next';
  const BY: Readonly<
    Record<
      string,
      { field: RecordField<Task, Scalar>; columns: { id: string; label: string }[] }
    >
  > = {
    state: {
      field: {
        read: stateOf,
        write: (task, to) => ({
          ...task,
          progress: to === 'done' ? 1 : to === 'now' ? 0.5 : 0,
        }),
      },
      columns: [
        { id: 'next', label: 'Next' },
        { id: 'now', label: 'Now' },
        { id: 'done', label: 'Done' },
      ],
    },
    who: {
      field: {
        read: whoOf,
        write: (task, who) => ({
          ...task,
          who: who ? [{ resource: String(who) }] : [],
        }),
      },
      columns: PEOPLE.map(({ id, name }) => ({ id, label: name })),
    },
  };
  const GROUPS = [
    { value: 'state', label: 'By state' },
    { value: 'who', label: 'By person' },
  ];

  const { store } = makePlan();
  let by = $state('state');
  let word = $state('');
  let only = $state(false);
  const shown = $derived.by(() => {
    const look = word.trim().toLowerCase();
    const wanted = only ? late : isTask;
    return (task: Task) =>
      isTask(task) && wanted(task) && task.name.toLowerCase().includes(look);
  });
  const { field, columns } = $derived(BY[by]!);
</script>

<Stack gap={3}>
  <Stack direction="row" gap={3} align="center" wrap>
    <div style="inline-size: 220px">
      <SearchInput
        aria-label="Search tasks"
        placeholder="Search tasks"
        value={word}
        onChange={(next: string) => {
          word = next;
        }}
      />
    </div>
    <ToggleGroup
      label="Columns"
      items={GROUPS}
      value={[by]}
      onChange={([next]) => {
        if (next) by = next;
      }}
      variant="segmented"
      emptiable={false}
    />
    <Switch
      label="Ends this week"
      checked={only}
      onChange={(next: boolean) => {
        only = next;
      }}
    />
  </Stack>
  <div style="height: 340px">
    {#key by}
      <Kanban
        {store}
        column={field}
        {columns}
        rank="rank"
        filter={shown}
        cardHeight={76}
        columnWidth={by === 'who' ? 200 : 260}
        label="Tasks"
      >
        {#snippet card({ record: task })}
          <Stack
            direction="row"
            gap={2}
            justify="between"
            align="center"
            style="padding: 10px; inline-size: 100%; box-sizing: border-box"
          >
            <Stack gap={1} style="min-inline-size: 0">
              <strong>{task.name}</strong>
              <span>To {dayText(task.end)}</span>
            </Stack>
            <Stack gap={1} align="end">
              {#if whoOf(task)}
                <Avatar name={nameOf(whoOf(task))} size="xs" />
              {/if}
              {#if late(task)}
                <Badge size="sm" tone="warning">Soon</Badge>
              {/if}
            </Stack>
          </Stack>
        {/snippet}
      </Kanban>
    {/key}
  </div>
</Stack>
