<!--
  A company as a tree, its people as a table, and the work they are booked on as a timeline with a load for each
  person. A press on a unit narrows the table and the timeline to it. Giving somebody another team moves them in all
  three, and moving a booking to somebody else moves the load.
-->
<script setup lang="ts">
import { Avatar, Badge, Breadcrumb, BreadcrumbItem, BreadcrumbList, Button, Empty, EmptyTitle, Heading, HoverCard, Resizable, ResizableHandle, ResizablePanel, SearchInput, Stack, Stat, StatLabel, StatValue, Switch, Text } from '@flowact/ui-vue';
import { Graph, Grid, TimelineView } from '@flowact/vue';
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import {
  calendar, columnsOf, everyone, FIELDS, homeOf, inLanesOf, isOver, lanesOf, layout, LOAD, loads, now, pathOf, people, queryOf, ROOT, SIZE, TEXT, title, TREE, undo, units, unitText, within, work, type Person,
} from '../screens/staffing-data.ts';

const unit = ref(ROOT);
const search = ref('');
const overOnly = ref(false);
const graph = ref<InstanceType<typeof Graph>>();
// The panel around it has its size a frame later.
onMounted(() => requestAnimationFrame(() => graph.value?.engine?.fit()));

// The stores are not reactive, so what the screen shows of them is read again on every change.
const read = () => ({ all: everyone(), load: loads(), canUndo: people.canUndo || work.canUndo });
const staff = shallowRef(read());
for (const store of [people, work]) onUnmounted(store.subscribe(() => (staff.value = read())));

const over = (person: Person) => isOver(person, staff.value.load);
const inUnit = computed(() => staff.value.all.filter((person) => within(person.unit, unit.value)));
const path = computed(() => pathOf(unit.value));
const query = computed(() => queryOf(unit.value, search.value, overOnly.value, staff.value.load));
const shown = computed(() => staff.value.all.filter(query.value.filter));
const lanes = computed(() => lanesOf(shown.value));
const inLanes = computed(() => inLanesOf(shown.value));
const columns = computed(() => columnsOf(staff.value.load));
/** How many people a unit of the tree has, and how many of them are booked too much. */
const sizeOf = (id: string) => {
  const of = staff.value.all.filter((person) => within(person.unit, id));
  const busy = of.filter(over).length;
  return busy ? `${of.length}, ${busy} over` : `${of.length}`;
};

/** A press, Space or Ctrl/Cmd+Enter on a unit. The unit shown stays picked, so the new id is the other one. */
const show = (ids: readonly Id[]) => {
  const next = ids.find((id) => id !== unit.value);
  if (next !== undefined) unit.value = String(next);
};
const clear = () => {
  search.value = '';
  overOnly.value = false;
};
</script>

<template>
  <Stack direction="row" justify="between" align="center" :gap="4" wrap>
    <Stack :gap="1">
      <Heading as="h1" :size="1">Staffing</Heading>
      <Breadcrumb aria-label="Units above">
        <BreadcrumbList>
          <BreadcrumbItem v-for="(one, i) in path" :key="one.id">
            <span v-if="i === path.length - 1" aria-current="page">{{ one.name }}</span>
            <button v-else type="button" class="work-open" @click="unit = one.id">{{ one.name }}</button>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </Stack>
    <Stack direction="row" :gap="6" align="center" wrap class="work-stats">
      <Stat><StatLabel>People</StatLabel><StatValue id="staffing-people">{{ inUnit.length }}</StatValue></Stat>
      <Stat><StatLabel>Full weeks</StatLabel><StatValue>{{ Math.round(inUnit.reduce((sum, person) => sum + person.share, 0) * 10) / 10 }}</StatValue></Stat>
      <Stat><StatLabel>Booked too much</StatLabel><StatValue id="staffing-over">{{ inUnit.filter(over).length }}</StatValue></Stat>
    </Stack>
  </Stack>
  <Stack direction="row" :gap="3" align="center" wrap>
    <SearchInput v-model="search" class="work-search" aria-label="Search people" placeholder="Search people" />
    <Switch v-model="overOnly">Booked too much only</Switch>
    <span class="work-space" />
    <Button :disabled="!staff.canUndo" @press="undo">Undo</Button>
  </Stack>
  <div class="screen-fill staffing-body">
    <Graph ref="graph" :selection="[unit]" @selection-change="({ ids }) => show(ids)" @open="({ id }) => show([id])" :store="units" :fields="TREE" :node-size="SIZE" :layout="layout" :node-text="unitText" locale="en-US" label="Units of the company">
      <template #node="{ record }">
        <div class="staffing-unit">
          <span>{{ record.name }}</span>
          <Text as="span" size="xs" tone="muted">{{ sizeOf(record.id) }}</Text>
        </div>
      </template>
    </Graph>
    <Resizable orientation="vertical">
      <ResizablePanel :default-size="50" :min-size="25">
        <div class="staffing-top">
          <Grid v-if="shown.length" :source="people" :columns="columns" :query="query" :row-height="34" zone="UTC" locale="en-US" label="People">
            <template #cell-name="{ record }">
              <HoverCard>
                <template #trigger="props">
                  <button v-bind="props" type="button" class="work-open"><Stack direction="row" :gap="2" align="center"><Avatar :name="record.name" size="sm" />{{ record.name }}</Stack></button>
                </template>
                <Stack direction="row" :gap="3" align="center">
                  <Avatar :name="record.name" size="lg" />
                  <Stack :gap="1">
                    <Heading as="h3" :size="4">{{ record.name }}</Heading>
                    <Text size="sm" tone="muted">{{ homeOf(record) }}</Text>
                    <Text size="sm">{{ record.office }}, works {{ record.share * 100 }}% of a week</Text>
                  </Stack>
                </Stack>
              </HoverCard>
            </template>
            <template #cell-load="{ value }"><Badge size="sm" :tone="Number(value) > 1.001 ? 'danger' : undefined">{{ Math.round(Number(value) * 100) }}%</Badge></template>
          </Grid>
          <Empty v-else><EmptyTitle>Nobody matches</EmptyTitle><Button @press="clear">Clear the filters</Button></Empty>
        </div>
      </ResizablePanel>
      <ResizableHandle label="Height of the bookings" grip />
      <ResizablePanel :default-size="50" :min-size="25">
        <TimelineView :store="work" :fields="FIELDS" :title="title" :lanes="lanes" :load="LOAD" :calendar="calendar" :filter="inLanes" preset="month" :date="now()" :now="now" zone="UTC" locale="en-US" label="Bookings by person" :messages="TEXT" />
      </ResizablePanel>
    </Resizable>
  </div>
</template>
