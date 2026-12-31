<!-- A board you can group by person or by how far the work is, and narrow to what is late. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { Kanban } from '@flowact/vue';
import type { RecordField, Scalar } from '@flowact/data';
import {
  Avatar,
  Badge,
  SearchInput,
  Stack,
  Switch,
  ToggleGroup,
} from '@flowact/ui-vue';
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
      write: (task, who) => ({ ...task, who: who ? [{ resource: String(who) }] : [] }),
    },
    columns: PEOPLE.map(({ id, name }) => ({ id, label: name })),
  },
};
const GROUPS = [
  { value: 'state', label: 'By state' },
  { value: 'who', label: 'By person' },
];

const { store } = makePlan();
const by = ref('state');
const word = ref('');
const only = ref(false);
const shown = computed(() => {
  const look = word.value.trim().toLowerCase();
  const wanted = only.value ? late : isTask;
  return (task: Task) =>
    isTask(task) && wanted(task) && task.name.toLowerCase().includes(look);
});
const field = computed(() => BY[by.value]!.field);
const columns = computed(() => BY[by.value]!.columns);
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="3" align="center" wrap>
      <div style="inline-size: 220px">
        <SearchInput
          aria-label="Search tasks"
          placeholder="Search tasks"
          v-model="word"
        />
      </div>
      <ToggleGroup
        label="Columns"
        :items="GROUPS"
        :model-value="[by]"
        @update:model-value="
          ([next]) => {
            if (next) by = next;
          }
        "
        variant="segmented"
        :emptiable="false"
      />
      <Switch label="Ends this week" v-model="only" />
    </Stack>
    <div style="height: 340px">
      <Kanban
        :store="store"
        :column="field"
        :columns="columns"
        rank="rank"
        :filter="shown"
        :card-height="76"
        :column-width="by === 'who' ? 200 : 260"
        label="Tasks"
        :key="by"
      >
        <template #card="{ record: task }">
          <Stack
            direction="row"
            :gap="2"
            justify="between"
            align="center"
            style="padding: 10px; inline-size: 100%; box-sizing: border-box"
          >
            <Stack :gap="1" style="min-inline-size: 0">
              <strong>{{ task.name }}</strong>
              <span>To {{ dayText(task.end) }}</span>
            </Stack>
            <Stack :gap="1" align="end">
              <Avatar v-if="whoOf(task)" :name="nameOf(whoOf(task))" size="xs" />
              <Badge v-if="late(task)" size="sm" tone="warning">Soon</Badge>
            </Stack>
          </Stack>
        </template>
      </Kanban>
    </div>
  </Stack>
</template>
