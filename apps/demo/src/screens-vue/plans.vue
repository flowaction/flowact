<!--
  The plans of five projects on one store: a Gantt, a board by team, a table and a calendar in tabs, and the load of the
  teams under them. One filter reaches every tab, one record is open beside them, and one undo takes back an edit
  wherever it was made.
-->
<script setup lang="ts">
import type { Id } from '@flowact/data';
import type { Minute } from '@flowact/scheduling';
import {
  Badge, Button, CommandDialog, Field, FieldGroup, Heading, Input, NumberInput, Resizable, ResizableHandle, ResizablePanel, SearchInput, Select, Stack, Stat, StatLabel, StatValue, Text, toast, ToggleGroup,
} from '@flowact/ui-vue';
import { Gantt, Grid, Kanban, Scheduler, TimelineView } from '@flowact/vue';
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import {
  BY_START, calendar, CALENDAR_GROUPS, CALENDAR_VIEWS, columnFilters, COLUMNS_BY_TEAM, day, DAY, edit, EVENTS, eventsOf, fields, GANTT_COLUMNS, giveTeam, GROUP, isLate, LANES, LOAD, LOAD_FIELDS, LOAD_TEXT, nameOf, PROJECT_ITEMS, projectColor, PROJECTS,
  scheduler, showing, span, SPAN_TEXT, store, summary, TABLE_COLUMNS, TEAM_COLUMN, TEAM_ITEMS, teamOf, title, TODAY, today, VIEWS, ZOOM, ZOOMS, type Plan,
} from '../screens/plans-data.ts';
import RecordPanel from './record-panel.vue';

const write = (id: Id, change: Partial<Plan>) => void (edit(id, change) || toast.danger('That change does not fit the plan'));

/** A phone shows the task names; the other columns scroll. */
const GRID_WIDTH = innerWidth < 720 ? 170 : 404;

const view = ref(['gantt']);
const zoom = ref(['week']);
const search = ref('');
const project = ref<string | null>(null);
const team = ref<string | null>(null);
const open = ref<Id | null>(null);
const month = ref(today());
const gantt = ref<InstanceType<typeof Gantt>>();

// The store is not reactive, so what the screen shows of it is read again on every change.
const read = () => ({ ...summary(), canUndo: store.canUndo, canRedo: store.canRedo });
const plan = shallowRef(read());
onUnmounted(store.subscribe(() => (plan.value = read())));
const current = computed(() => {
  void plan.value;
  return open.value === null ? undefined : store.get(open.value);
});
const before = computed(() => {
  void plan.value;
  return (current.value?.preds ?? []).map(({ source }) => store.get(source)?.name).filter(Boolean);
});

const narrowed = computed(() => ({ search: search.value, project: project.value, team: team.value }));
const shown = computed(() => showing(narrowed.value));
const query = computed(() => ({ filter: shown.value, groupBy: GROUP }));
const events = computed(() => eventsOf(shown.value));
// The Gantt filters by its columns.
watch(narrowed, (next) => {
  const engine = gantt.value?.engine;
  engine?.setColumnState({ ...engine.getColumnState(), filters: columnFilters(next) });
});
// Two weeks back, so the late tasks are on screen beside today.
onMounted(() => gantt.value?.engine?.scrollToTime((TODAY - 16 * 1440) as Minute));

/** A double click or Ctrl/Cmd+Enter in any view opens the record here, in place of what the view itself does with it. */
const openRecord = ({ id, event }: { readonly id: Id; readonly event: Event }) => {
  event.preventDefault();
  open.value = id;
};
const rename = (event: FocusEvent) => {
  const name = (event.currentTarget as HTMLInputElement).value;
  if (name.trim() && name !== current.value!.name) write(current.value!.id, { name: name.trim() });
};
</script>

<template>
  <Stack direction="row" justify="between" align="center" :gap="4" wrap>
    <Stack direction="row" :gap="3" align="center">
      <Heading as="h1" :size="1">Plans</Heading>
      <CommandDialog label="Go to a task" shortcut="mod+k" :items="plan.entries" @select="(id) => (open = id)">
        <template #trigger="props"><Button v-bind="props">Go to</Button></template>
      </CommandDialog>
    </Stack>
    <Stack direction="row" :gap="6" align="center" wrap class="work-stats">
      <Stat><StatLabel>Last finish</StatLabel><StatValue id="plans-end">{{ plan.end }}</StatValue></Stat>
      <Stat><StatLabel>Later than planned</StatLabel><StatValue id="plans-late">{{ plan.late }}</StatValue></Stat>
      <Stat><StatLabel>Double booked</StatLabel><StatValue id="plans-clash">{{ plan.clashes.size }}</StatValue></Stat>
      <Stat><StatLabel>No team yet</StatLabel><StatValue id="plans-open">{{ plan.unassigned }}</StatValue></Stat>
    </Stack>
  </Stack>
  <Stack direction="row" :gap="2" align="center" wrap>
    <ToggleGroup v-model="view" label="View" :items="VIEWS" variant="segmented" :emptiable="false" />
    <SearchInput v-model="search" class="work-search" aria-label="Search tasks" placeholder="Search tasks" />
    <Select v-model="project" aria-label="Project" :items="PROJECT_ITEMS" placeholder="Every project" clearable />
    <Select v-model="team" aria-label="Team" :items="TEAM_ITEMS" placeholder="Every team" clearable />
    <span class="work-space" />
    <ToggleGroup v-if="view[0] === 'gantt'" v-model="zoom" label="Zoom" :items="ZOOMS" variant="segmented" :emptiable="false" />
    <Button :disabled="!plan.canUndo" @press="store.undo()">Undo</Button>
    <Button :disabled="!plan.canRedo" @press="store.redo()">Redo</Button>
  </Stack>
  <div class="screen-fill work-body">
    <div class="work-views">
      <Resizable orientation="vertical">
        <ResizablePanel :default-size="64" :min-size="25">
          <div class="plans-view" :hidden="view[0] !== 'gantt'">
            <Gantt @open="openRecord" ref="gantt" :store="store" :fields="fields" :calendar="calendar" :scheduler="scheduler" :columns="GANTT_COLUMNS" :group-by="GROUP" :grid-width="GRID_WIDTH" :row-height="28" :zoom="zoom[0]!" :zoom-levels="ZOOM" hide-non-working :bar-color="projectColor" :now="() => TODAY" zone="UTC" locale="en-US" label="Schedule" :messages="SPAN_TEXT" @zoom-change="(next) => (zoom = [next])">
              <template #cell-name="{ record }"><button type="button" class="work-open" @click="open = record.id">{{ record.name }}</button></template>
            </Gantt>
          </div>
          <div class="plans-view" :hidden="view[0] !== 'board'">
            <Kanban @open="openRecord" :store="store" :column="TEAM_COLUMN" :columns="COLUMNS_BY_TEAM" rank="rank" :sort="BY_START" :filter="shown" :card-height="92" :column-width="232" label="Tasks by team">
              <template #card="{ record }">
                <div class="plans-card" :style="{ borderInlineStartColor: projectColor(record) }">
                  <strong>{{ record.name }}</strong>
                  <Text size="sm" tone="muted">{{ nameOf(PROJECTS, record.project) }}</Text>
                  <Stack direction="row" :gap="2" align="center">
                    <Text size="sm">{{ span(record) }}</Text>
                    <Badge v-if="plan.clashes.has(record.id)" tone="danger" size="sm">Double booked</Badge>
                    <Badge v-else-if="isLate(record)" tone="warning" size="sm">Late</Badge>
                  </Stack>
                </div>
              </template>
            </Kanban>
          </div>
          <div class="plans-view" :hidden="view[0] !== 'table'">
            <Grid @open="openRecord" :source="store" :columns="TABLE_COLUMNS" :query="query" :row-height="32" zone="UTC" locale="en-US" label="Tasks">
              <template #cell-name="{ record }"><button type="button" class="work-open" @click="open = record.id">{{ record.name }}</button></template>
              <template #cell-late="{ value }"><Badge v-if="value" tone="warning" size="sm">{{ value }} days later</Badge></template>
            </Grid>
          </div>
          <div class="plans-view" :hidden="view[0] !== 'calendar'">
            <Scheduler @open="openRecord" v-model:date="month" :store="store" :fields="events" :writer="EVENTS" :groups="CALENDAR_GROUPS" :title="title" :views="CALENDAR_VIEWS" view="month" :now="today" :calendar="calendar" zone="UTC" locale="en-US" label="Calendar" />
          </div>
        </ResizablePanel>
        <ResizableHandle label="Height of the team load" grip />
        <ResizablePanel :default-size="36" :min-size="15">
          <TimelineView @open="openRecord" :store="store" :fields="LOAD_FIELDS" :title="title" :lanes="LANES" :load="LOAD" :calendar="calendar" :toolbar="false" preset="month" :date="today()" :now="today" zone="UTC" locale="en-US" :undated="false" :item-color="projectColor" label="Team load" :messages="LOAD_TEXT" />
        </ResizablePanel>
      </Resizable>
    </div>
    <RecordPanel :title="current?.name" :note="nameOf(PROJECTS, current?.project ?? null)" @close="open = null">
      <!-- Every field writes at once, so the views behind it follow while it is open. -->
      <FieldGroup v-if="current" :key="current.id">
        <Stack direction="row" :gap="2" wrap>
          <Badge>{{ span(current) }}</Badge>
          <Badge v-if="isLate(current)" tone="warning">Planned for {{ day(current.plannedEnd) }}</Badge>
          <Badge v-if="plan.clashes.has(current.id)" tone="danger">Double booked</Badge>
        </Stack>
        <Field label="Name"><Input :default-value="current.name" @blur="rename" /></Field>
        <template v-if="current.kind === 'task'">
          <Field label="Team"><Select :items="TEAM_ITEMS" placeholder="No team yet" clearable :model-value="teamOf(current)" @update:model-value="(next) => giveTeam(current!.id, next)" /></Field>
          <Field label="Working days"><NumberInput :min="1" :max="60" :model-value="current.duration / DAY" @update:model-value="(days) => days && write(current!.id, { duration: days * DAY })" /></Field>
          <Field label="Done, %"><NumberInput :min="0" :max="100" :step="5" :model-value="Math.round(current.progress * 100)" @update:model-value="(done) => done !== null && write(current!.id, { progress: done / 100 })" /></Field>
        </template>
        <Text v-if="before.length" size="sm" tone="muted">Starts after: {{ before.join(', ') }}</Text>
      </FieldGroup>
    </RecordPanel>
  </div>
</template>
