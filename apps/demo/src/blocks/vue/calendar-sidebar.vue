<!-- A small calendar and a list of people beside the large one. Both narrow what it shows. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { Scheduler } from '@flowact/vue';
import type { EventWriter } from '@flowact/scheduler';
import { Calendar, CheckboxGroup, Column, Columns, Stack } from '@flowact/ui-vue';
import {
  at,
  isTask,
  makePlan,
  PEOPLE,
  type Task,
  times,
  titleOf,
  wall,
} from './plan.ts';

const VIEWS = ['month', 'agenda'] as const;
const now = () => wall(at(1, 19, 10));
const writer: EventWriter<Task> = {
  newId: () => crypto.randomUUID(),
  write: (task, { title }) => (title ? { ...task, name: title } : task),
};
const WHO = PEOPLE.map((one) => ({ value: one.id, label: one.name }));

const { store } = makePlan();
const day = ref<string | null>('2027-01-19');
const who = shallowRef<readonly string[]>(WHO.map(({ value }) => value));
const shown = computed(() => {
  const seen = new Set(who.value);
  return (task: Task) => isTask(task) && seen.has(String(task.who?.[0]?.resource));
});
</script>

<template>
  <Columns :columns="{ base: 1, md: 4 }" :gap="6">
    <Column>
      <Stack :gap="5">
        <Calendar aria-label="Go to a day" v-model="day" />
        <CheckboxGroup label="People" :items="WHO" v-model="who" select-all />
      </Stack>
    </Column>
    <Column :span="{ base: 1, md: 3 }">
      <div style="height: 520px">
        <Scheduler
          :store="store"
          :fields="times"
          :writer="writer"
          :title="titleOf"
          :filter="shown"
          :views="VIEWS"
          view="month"
          :date="Date.parse(day ?? '2027-01-19') as never"
          :now="now"
          zone="UTC"
          locale="en-US"
          label="Calendar"
        />
      </div>
    </Column>
  </Columns>
</template>
