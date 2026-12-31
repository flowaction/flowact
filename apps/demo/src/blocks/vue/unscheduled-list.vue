<!-- Work without a date waits in a list. Drag it onto a person and a day. -->
<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
import { TimelineView } from '@flowact/vue';
import { Badge, Stack, Text } from '@flowact/ui-vue';
import {
  calendar,
  DAY,
  isTask,
  lanes,
  makePlan,
  type Person,
  START,
  type Task,
  times,
  titleOf,
  wall,
} from './plan.ts';

const WAITING: readonly Task[] = [
  'Paint the door',
  'Fit the gutters',
  'Lay the path',
  'Move the benches',
].map((name, i) => ({
  id: `later-${i}`,
  name,
  kind: 'task',
  duration: (1 + (i % 3)) * DAY,
}));
const length = (one: Task) => one.duration ?? DAY;
const TEXT = { lane: 'Person', none: 'Nobody yet' };

const { store } = makePlan(WAITING);
const version = ref(0);
onUnmounted(
  store.subscribe(() => {
    version.value++;
  })
);
// The store as it is now: what reads it here is drawn again when it changes.
const live = () => (void version.value, store);
const left = computed(
  () =>
    live()
      .ids()
      .filter((id) => live().get(id)!.start === undefined).length
);
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="2" align="center">
      <Badge :tone="left ? 'warning' : 'success'">
        {{ left ? `${left} without a date` : 'All planned' }}
      </Badge>
      <Text tone="muted" size="sm">
        Drag one onto the plan, or open it with F2 and give it a day.
      </Text>
    </Stack>
    <div style="height: 300px">
      <TimelineView
        :store="store"
        :fields="times"
        :title="titleOf"
        :filter="isTask"
        :lanes="lanes"
        :calendar="calendar"
        hide-non-working
        :default-duration="length"
        :toolbar="false"
        preset="month"
        :date="wall(START)"
        zone="UTC"
        locale="en-US"
        :messages="TEXT"
        label="Work by person"
      />
    </div>
  </Stack>
</template>
