<!-- Closer, further, or everything at once: the controls that stand under a plan. -->
<script lang="ts">
  import { Gantt, type GanttExports } from '@flowact/svelte';
  import type { Minute } from '@flowact/scheduling';
  import { Button, Slider, Stack, Text } from '@flowact/ui-svelte';
  import { at, calendar, columns, fields, makePlan } from './plan.ts';

  const LEVELS = [
    { value: 'day', label: 'Days' },
    { value: 'week', label: 'Weeks' },
    { value: 'all', label: 'Everything' },
  ] as const;
  /** How wide a day is on each level. Make the last one fit your plan. */
  const ZOOMS = [
    { name: 'day', rows: [{ unit: 'month' }, { unit: 'day' }], pxPerDay: 72 },
    { name: 'week', rows: [{ unit: 'month' }, { unit: 'week' }], pxPerDay: 40 },
    { name: 'all', rows: [{ unit: 'month' }, { unit: 'week' }], pxPerDay: 21 },
  ] as const;

  const { store, scheduler } = makePlan();
  let level = $state(1);
  let gantt = $state<GanttExports>();
  const { value, label } = $derived(LEVELS[level]!);
  $effect(() => {
    void level;
    gantt?.engine()?.scrollToTime(at(1, 11, 0) as Minute);
  });
</script>

<Stack gap={3}>
  <div style="height: 360px">
    <Gantt
      bind:this={gantt}
      {store}
      {fields}
      {scheduler}
      {calendar}
      {columns}
      treeColumn="name"
      gridWidth={180}
      zoomLevels={ZOOMS}
      zoom={value}
      hideNonWorking
      zone="UTC"
      locale="en-US"
      label="Greenhouse retrofit"
    />
  </div>
  <Stack direction="row" gap={3} align="center" justify="end" wrap>
    <Text role="status" size="sm" tone="muted" style="margin-inline-end: auto">
      You see {label.toLowerCase()}
    </Text>
    <Button
      size="sm"
      variant="ghost"
      disabled={level === 2}
      onPress={() => {
        level = 2;
      }}
    >
      All of it
    </Button>
    <Button
      size="sm"
      disabled={level === 2}
      onPress={() => {
        level = level + 1;
      }}
    >
      Further
    </Button>
    <div style="inline-size: 110px">
      <Slider
        aria-label="How close"
        min={0}
        max={2}
        value={2 - level}
        format={(at) => LEVELS[2 - at]?.label ?? ''}
        onChange={(at) => {
          level = 2 - at;
        }}
      />
    </div>
    <Button
      size="sm"
      disabled={level === 0}
      onPress={() => {
        level = level - 1;
      }}
    >
      Closer
    </Button>
  </Stack>
</Stack>
