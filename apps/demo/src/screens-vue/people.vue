<!-- Who works on what: a row for each person, work dragged between them, and the filter and the week beside it. -->
<script setup lang="ts">
import { Badge, Heading, Select, Stack } from '@flowact/ui-vue';
import { Scheduler } from '@flowact/vue';
import { computed, onUnmounted, ref, shallowRef } from 'vue';
import { eventFields } from '../screens/events.ts';
import { calendar, create, MONDAY, openCount, rowsOf, store, TEAMS, title, writer } from '../screens/people-data.ts';

// Not in the template: a new array there makes the Scheduler again.
const VIEWS = ['resource-day', 'resource-week'] as const;
const team = ref<string | null>(null);
const resources = computed(() => rowsOf(team.value));
const open = shallowRef(openCount());
onUnmounted(store.subscribe(() => (open.value = openCount())));
</script>

<template>
  <Stack direction="row" justify="between" align="center" :gap="4" wrap>
    <Stack direction="row" :gap="3" align="center">
      <Heading as="h1" :size="1">People</Heading>
      <Badge id="people-open" :tone="open ? 'warning' : 'success'">{{ open ? `${open} without a person` : 'All assigned' }}</Badge>
    </Stack>
    <Select v-model="team" aria-label="Team" :items="TEAMS" placeholder="Every team" clearable />
  </Stack>
  <div class="screen-fill">
    <Scheduler :store="store" :fields="eventFields" :writer="writer" :title="title" :create="create" :calendar="calendar" :resources="resources" :views="VIEWS" view="resource-day" :date="MONDAY" locale="en-US" label="Work by person" />
  </div>
</template>
