<!-- What people do to a plan most, in one row over it. -->
<script setup lang="ts">
import { onUnmounted, ref, useTemplateRef } from 'vue';
import { Gantt } from '@flowact/vue';
import type { Minute } from '@flowact/scheduling';
import {
  Stack,
  toast,
  ToggleGroup,
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarSeparator,
} from '@flowact/ui-vue';
import { at, calendar, columns, DAY, fields, makePlan, START } from './plan.ts';

const ZOOMS = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];
const TODAY = at(1, 19, 8) as Minute;

const { store, scheduler } = makePlan();
const zoom = ref('day');
const gantt = useTemplateRef<InstanceType<typeof Gantt>>('gantt');
const version = ref(0);
onUnmounted(
  store.subscribe(() => {
    version.value++;
  })
);
// The store as it is now: what reads it here is drawn again when it changes.
const live = () => (void version.value, store);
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

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="3" justify="between" align="center" wrap>
      <Toolbar label="Plan" style="inline-size: fit-content">
        <ToolbarGroup label="Change">
          <ToolbarButton variant="primary" @press="add">Add task</ToolbarButton>
          <ToolbarButton :disabled="!live().canUndo" @press="store.undo()">
            Undo
          </ToolbarButton>
          <ToolbarButton :disabled="!live().canRedo" @press="store.redo()">
            Redo
          </ToolbarButton>
        </ToolbarGroup>
        <ToolbarSeparator />
        <ToolbarButton @press="gantt?.engine?.scrollToTime(TODAY)">Today</ToolbarButton>
      </Toolbar>
      <ToggleGroup
        label="Zoom"
        :items="ZOOMS"
        :model-value="[zoom]"
        @update:model-value="
          ([next]) => {
            if (next) zoom = next;
          }
        "
        variant="segmented"
        :emptiable="false"
      />
    </Stack>
    <div style="height: 340px">
      <Gantt
        ref="gantt"
        :store="store"
        :fields="fields"
        :scheduler="scheduler"
        :calendar="calendar"
        :columns="columns"
        tree-column="name"
        :grid-width="180"
        :zoom="zoom"
        :now="() => TODAY"
        zone="UTC"
        locale="en-US"
        label="Greenhouse retrofit"
      />
    </div>
  </Stack>
</template>
