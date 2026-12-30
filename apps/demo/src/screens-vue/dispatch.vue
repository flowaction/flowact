<!--
  Service visits given to technicians: the visits nobody has beside a timeline with a lane for each technician, the
  load under every lane, and the same records as a table. A visit dropped on a lane gets its technician and its times
  in one edit, so one undo puts it back in the list.
-->
<script setup lang="ts">
import type { Id } from '@flowact/data';
import { Avatar, Badge, Button, Empty, EmptyTitle, Field, FieldGroup, Heading, NumberInput, Resizable, ResizableHandle, ResizablePanel, SearchInput, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Switch, Text, ToggleGroup } from '@flowact/ui-vue';
import { Grid, TimelineView } from '@flowact/vue';
import { computed, onUnmounted, ref, shallowRef } from 'vue';
import {
  AREA_ITEMS, calendar, color, COLUMNS, DAY, dayName, FIELDS, give, isLate, lanesOf, LOAD, now, PRESETS, queryOf, release, setMinutes, store, summary, takes, TECHNICIAN_ITEMS, TEXT, time, title, today, wall, whoOf, type Visit,
} from '../screens/dispatch-data.ts';
import RecordPanel from './record-panel.vue';

const day = ref(today);
const preset = ref(['day']);
const region = ref<string | null>(null);
const search = ref('');
const lateOnly = ref(false);
const open = ref<Id | null>(null);

// The store is not reactive, so what the screen shows of it is read again on every change.
const history = () => ({ canUndo: store.canUndo, canRedo: store.canRedo });
const version = shallowRef(history());
onUnmounted(store.subscribe(() => (version.value = history())));
const plan = computed(() => {
  void version.value;
  return summary(day.value);
});
const current = computed(() => {
  void version.value;
  return open.value === null ? undefined : store.get(open.value);
});
const who = computed(() => current.value && whoOf(current.value));

const lanes = computed(() => lanesOf(region.value));
const inArea = computed(() => {
  const area = region.value;
  return area ? (visit: Visit) => visit.area === area : undefined;
});
const query = computed(() => queryOf(region.value, search.value, lateOnly.value));
const clear = () => {
  search.value = '';
  lateOnly.value = false;
};

/** A double click or Ctrl/Cmd+Enter in any view opens the record here, in place of what the view itself does with it. */
const openRecord = ({ id, event }: { readonly id: Id; readonly event: Event }) => {
  event.preventDefault();
  open.value = id;
};
const jump = (by: number) => (day.value += by * (preset.value[0] === 'day' ? DAY : 7 * DAY));
</script>

<template>
  <Stack direction="row" justify="between" align="center" :gap="4" wrap>
    <Heading as="h1" :size="1">Dispatch</Heading>
    <Stack direction="row" :gap="6" align="center" wrap class="work-stats">
      <Stat><StatLabel>Nobody yet</StatLabel><StatValue id="dispatch-waiting">{{ plan.waiting }}</StatValue></Stat>
      <Stat><StatLabel>Urgent among them</StatLabel><StatValue>{{ plan.urgent }}</StatValue></Stat>
      <Stat><StatLabel>Free this day</StatLabel><StatValue id="dispatch-free">{{ plan.free }}<StatUnit>h</StatUnit></StatValue></Stat>
      <Stat><StatLabel>Later than promised</StatLabel><StatValue id="dispatch-late">{{ plan.late }}</StatValue></Stat>
    </Stack>
  </Stack>
  <Stack direction="row" :gap="2" align="center" wrap>
    <Button aria-label="Earlier" @press="jump(-1)">‹</Button>
    <Button @press="day = today">Today</Button>
    <Button aria-label="Later" @press="jump(1)">›</Button>
    <Text id="dispatch-day">{{ dayName(day) }}</Text>
    <ToggleGroup v-model="preset" label="Range" :items="PRESETS" variant="segmented" :emptiable="false" />
    <Select v-model="region" aria-label="Area" :items="AREA_ITEMS" placeholder="Every area" clearable />
    <span class="work-space" />
    <Button :disabled="!version.canUndo" @press="store.undo()">Undo</Button>
    <Button :disabled="!version.canRedo" @press="store.redo()">Redo</Button>
  </Stack>
  <div class="screen-fill work-body">
    <div class="work-views">
      <Resizable orientation="vertical">
        <ResizablePanel :default-size="62" :min-size="25">
          <TimelineView @open="openRecord" :store="store" :fields="FIELDS" :title="title" :lanes="lanes" :load="LOAD" :calendar="calendar" hide-non-working :default-duration="takes" :item-color="color" :filter="inArea" :toolbar="false" :preset="preset[0]" :date="wall(day)" :now="now" zone="UTC" locale="en-US" hour-cycle="h23" label="Visits by technician" :messages="TEXT" />
        </ResizablePanel>
        <ResizableHandle label="Height of the table" grip />
        <ResizablePanel :default-size="38" :min-size="15">
          <div class="work-table">
            <Stack direction="row" :gap="3" align="center" wrap>
              <SearchInput v-model="search" class="work-search" aria-label="Search visits" placeholder="Search visits" />
              <Switch v-model="lateOnly">Late only</Switch>
            </Stack>
            <Grid @open="openRecord" v-if="plan.visits.some(query.filter)" :source="store" :columns="COLUMNS" :query="query" :row-height="34" zone="UTC" locale="en-US" label="Visits">
              <template #cell-name="{ record }"><button type="button" class="work-open" @click="open = record.id">{{ record.name }}</button></template>
              <template #cell-who="{ value }">
                <Stack v-if="value" direction="row" :gap="2" align="center"><Avatar :name="String(value)" size="sm" />{{ value }}</Stack>
                <Badge v-else tone="warning" size="sm">Nobody yet</Badge>
              </template>
              <template #cell-marks="{ record }"><Badge v-if="record.urgent" tone="danger" size="sm">Urgent</Badge>&#32;<Badge v-if="isLate(record)" tone="warning" size="sm">Late</Badge></template>
            </Grid>
            <Empty v-else><EmptyTitle>No visit matches</EmptyTitle><Button @press="clear">Clear the filters</Button></Empty>
          </div>
        </ResizablePanel>
      </Resizable>
    </div>
    <RecordPanel :title="current?.name" :note="current ? `${current.site}, ${current.area}` : ''" @close="open = null">
      <FieldGroup v-if="current">
        <Stack direction="row" :gap="2" wrap>
          <Badge>{{ current.start === undefined ? 'No time yet' : `${time(current.start)} to ${time(current.end!)}` }}</Badge>
          <Badge v-if="current.urgent" tone="danger">Urgent</Badge>
          <Badge v-if="isLate(current)" tone="warning">Promised by {{ time(current.due) }}</Badge>
        </Stack>
        <Stack v-if="who" direction="row" :gap="2" align="center"><Avatar :name="who.name" /><Text>{{ who.name }}</Text></Stack>
        <Field v-if="who" label="Technician">
          <Select :items="TECHNICIAN_ITEMS" :model-value="who.id" @update:model-value="(id) => id && give(current!.id, id)" />
        </Field>
        <Field label="Minutes">
          <NumberInput :min="15" :max="480" :step="15" :model-value="current.minutes" @update:model-value="(m) => m && setMinutes(current!.id, m)" />
        </Field>
        <Button v-if="current.start !== undefined" @press="release(current.id)">Take off the schedule</Button>
      </FieldGroup>
    </RecordPanel>
  </div>
</template>
