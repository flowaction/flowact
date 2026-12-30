<!--
  Four weeks of deliveries: a chart by day, the causes, the hours of the week, a pivot, and the records under them. A
  press on a bar, a slice or a cell narrows the table and the pivot, and an edited cell changes every chart.
-->
<script setup lang="ts">
import { gridPivot } from '@flowact/grid';
import { Button, Empty, EmptyTitle, Heading, SearchInput, Select, Stack, Stat, StatLabel, StatUnit, StatValue, Tag, ToggleGroup } from '@flowact/ui-vue';
import { Grid, Plot } from '@flowact/vue';
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue';
import {
  all, BY_CAUSE, BY_DAY, BY_HOUR, CARRIER_ITEMS, COLUMNS, COUNT_Y, DAY_X, DEPOT_ITEMS, HIGHLIGHT, HOUR_X, HOUR_Y, lastDays, PERIODS, pickHour, pickText, PIVOT, PIVOT_TEXT, queryOf, store, summary, TOOLTIP, viewOf, type Pick,
} from '../screens/analysis-data.ts';
import ChartPanel from './chart-panel.vue';

const loading = ref(true);
const weeks = ref(['4']);
const depot = ref<string | null>(null);
const carrier = ref<string | null>(null);
const search = ref('');
const pick = shallowRef<Pick | null>(null);
watch(weeks, () => (pick.value = null));
// Stands in for a request, to show the page while it waits.
const wait = setTimeout(() => (loading.value = false), 600);
onUnmounted(() => clearTimeout(wait));

// The store is not reactive, so what the screen shows of it is read again on every change.
const history = () => ({ canUndo: store.canUndo, canRedo: store.canRedo });
const version = shallowRef(history());
onUnmounted(store.subscribe(() => (version.value = history())));

const days = computed(() => lastDays(Number(weeks.value[0])));
const inView = computed(() => viewOf(days.value, depot.value, carrier.value));
const query = computed(() => queryOf(inView.value, pick.value, search.value));
const now = computed(() => {
  void version.value;
  return summary(inView.value, days.value);
});
const rows = computed(() => {
  void version.value;
  return all().filter(query.value.filter).length;
});

/** The same press again takes it back. */
const toggle = (next: Pick) => (pick.value = pick.value && pickText(pick.value) === pickText(next) ? null : next);
const pickCause = (index: number) => {
  const row = now.value.byCause[index];
  if (row) toggle({ by: 'cause', cause: row.cause });
};
const clear = () => {
  pick.value = null;
  search.value = '';
  depot.value = null;
  carrier.value = null;
};
</script>

<template>
  <Stack direction="row" justify="between" align="center" :gap="4" wrap>
    <Heading as="h1" :size="1">Deliveries</Heading>
    <Stack direction="row" :gap="6" align="center" wrap class="work-stats">
      <Stat><StatLabel>Deliveries</StatLabel><StatValue id="analysis-count">{{ now.count }}</StatValue></Stat>
      <Stat><StatLabel>In time</StatLabel><StatValue id="analysis-time">{{ now.inTime }}<StatUnit>%</StatUnit></StatValue></Stat>
      <Stat><StatLabel>Average delay</StatLabel><StatValue id="analysis-delay">{{ now.delay }}<StatUnit>min</StatUnit></StatValue></Stat>
      <Stat><StatLabel>Cost each</StatLabel><StatValue id="analysis-cost">{{ now.cost }}</StatValue></Stat>
    </Stack>
  </Stack>
  <Stack direction="row" :gap="2" align="center" wrap>
    <ToggleGroup v-model="weeks" label="Period" :items="PERIODS" variant="segmented" :emptiable="false" />
    <Select v-model="depot" aria-label="Depot" :items="DEPOT_ITEMS" placeholder="Every depot" clearable />
    <Select v-model="carrier" aria-label="Carrier" :items="CARRIER_ITEMS" placeholder="Every carrier" clearable />
    <Tag v-if="pick" id="analysis-pick" :label="pickText(pick)" removable @remove="pick = null" />
    <span class="work-space" />
    <Button :disabled="!version.canUndo" @press="store.undo()">Undo</Button>
    <Button :disabled="!version.canRedo" @press="store.redo()">Redo</Button>
  </Stack>
  <div class="analysis-charts" :aria-busy="loading">
    <ChartPanel id="by-day" title="By day" note="Press a bar to see that day" :loading="loading">
      <Plot :dataset="now.byDay" :series="BY_DAY" :x="DAY_X" :y="COUNT_Y" :highlight="HIGHLIGHT" :tooltip="TOOLTIP" label="Deliveries by day" locale="en-US" @press="({ index }) => toggle({ by: 'day', day: days[index]! })" />
    </ChartPanel>
    <ChartPanel id="by-cause" title="Why late" note="Press a part to see its deliveries" :loading="loading">
      <Plot v-if="now.byCause.length" :dataset="now.byCause" :series="BY_CAUSE" :highlight="HIGHLIGHT" :tooltip="TOOLTIP" label="Late deliveries by cause" locale="en-US" @press="({ index }) => pickCause(index)" />
      <Empty v-else><EmptyTitle>Nothing was late</EmptyTitle></Empty>
    </ChartPanel>
    <ChartPanel id="by-hour" title="When late" note="Share of late deliveries, by promised hour" :loading="loading">
      <Plot :dataset="now.byHour" :series="BY_HOUR" :x="HOUR_X" :y="HOUR_Y" :highlight="HIGHLIGHT" :tooltip="TOOLTIP" label="Share of late deliveries by weekday and hour" locale="en-US" @press="({ index }) => toggle(pickHour(index))" />
    </ChartPanel>
  </div>
  <div class="screen-fill analysis-under">
    <div class="analysis-table">
      <Stack direction="row" :gap="3" align="center" wrap>
        <SearchInput v-model="search" class="work-search" aria-label="Search deliveries" placeholder="Search deliveries" />
        <span id="analysis-rows">{{ rows }} deliveries</span>
      </Stack>
      <Grid v-if="rows" :source="store" :columns="COLUMNS" :query="query" :row-height="30" zone="UTC" locale="en-US" label="Deliveries" />
      <Empty v-else><EmptyTitle>No delivery matches</EmptyTitle><Button @press="clear">Clear the filters</Button></Empty>
    </div>
    <div v-if="rows" class="analysis-table">
      <Heading as="h2" :size="4">Average minutes late</Heading>
      <Grid :source="store" :columns="COLUMNS" :query="query" :pivot="PIVOT" :pivot-engine="gridPivot" :row-height="30" :messages="PIVOT_TEXT" zone="UTC" locale="en-US" label="Average minutes late by carrier and depot" />
    </div>
  </div>
</template>
