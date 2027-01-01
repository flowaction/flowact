<!--
  A week of shifts: people as rows and days as columns, the hours of every person and role as a pivot, and the people
  planned against the people needed as a chart. All three read one store, so a shift given to somebody changes the
  hours, the chart and the counts at the top in one step.
-->
<script setup lang="ts">
import { gridPivot } from '@flowact/grid';
import {
  AlertDialog, Avatar, Badge, Button, Field, FieldGroup, Heading, NumberInput, Popover, Resizable, ResizableHandle, ResizablePanel, Stack, Stat, StatLabel, StatUnit, StatValue, Text, toast, ToggleGroup,
} from '@flowact/ui-vue';
import { Grid, Plot, Scheduler } from '@flowact/vue';
import { computed, onUnmounted, ref, shallowRef } from 'vue';
import {
  AXES, chartRows, COLUMNS, dayName, DAYS, FIELDS, GROUPS, HOURS_TEXT, MONDAY, NEEDED, now, PICK, PIVOT, REST, roleName, ROWS, SERIES, store, summary, TEXT, tightText, title, VIEWS, withNeeded, WORKED, WRITER,
} from '../screens/roster-data.ts';

const picked = ref(['']);
const role = computed(() => picked.value[0]!);
const needed = shallowRef(NEEDED);
const published = ref<number | null>(null);

// The store is not reactive, so what the screen shows of it is read again on every change.
const read = () => ({ version: store.version, canUndo: store.canUndo, canRedo: store.canRedo });
const shifts = shallowRef(read());
onUnmounted(store.subscribe(() => (shifts.value = read())));
const week = computed(() => {
  void shifts.value;
  return summary(needed.value);
});
const days = computed(() => {
  void shifts.value;
  return chartRows(needed.value, role.value);
});

const publish = () => {
  published.value = store.version;
  toast.success('Roster published');
};
</script>

<template>
  <Stack direction="row" justify="between" align="center" :gap="4" wrap>
    <Stack direction="row" :gap="3" align="center">
      <Heading as="h1" :size="1">Roster</Heading>
      <Badge v-if="published === null">Draft</Badge>
      <Badge v-else-if="published === shifts.version" tone="success">Published</Badge>
      <Badge v-else tone="warning">Changed since it was published</Badge>
    </Stack>
    <Stack direction="row" :gap="6" align="center" wrap class="work-stats">
      <Stat><StatLabel>Nobody yet</StatLabel><StatValue id="roster-open">{{ week.open }}</StatValue></Stat>
      <Stat><StatLabel>People missing</StatLabel><StatValue id="roster-short">{{ week.short }}</StatValue></Stat>
      <Stat><StatLabel>Rests too short</StatLabel><StatValue id="roster-tight">{{ week.tight.length }}</StatValue></Stat>
      <Stat><StatLabel>Planned</StatLabel><StatValue id="roster-hours">{{ week.hours }}<StatUnit>h</StatUnit></StatValue></Stat>
    </Stack>
  </Stack>
  <Stack direction="row" :gap="2" align="center" wrap>
    <Text>Drag a shift to another person or day. Double click one to change its hours.</Text>
    <span class="work-space" />
    <Popover v-if="week.tight.length" :title="`Rests under ${REST} hours`" close-button>
      <template #trigger="props"><Button v-bind="props" id="roster-rests">{{ week.tight.length }} short rests</Button></template>
      <Stack :gap="3">
        <Stack v-for="one in week.tight" :key="one.after.id" direction="row" :gap="2" align="center">
          <Avatar :name="one.person.name" size="sm" />
          <Text size="sm">{{ tightText(one) }}</Text>
        </Stack>
      </Stack>
    </Popover>
    <Button :disabled="!shifts.canUndo" @press="store.undo()">Undo</Button>
    <Button :disabled="!shifts.canRedo" @press="store.redo()">Redo</Button>
    <AlertDialog title="Publish this week?" :description="week.warnings || 'Every shift has somebody and nobody is missing.'" :messages="{ confirm: week.warnings ? 'Publish anyway' : 'Publish' }" @confirm="publish">
      <template #trigger="props"><Button v-bind="props" variant="primary" :disabled="published === shifts.version">Publish</Button></template>
    </AlertDialog>
  </Stack>
  <div class="screen-fill roster-body">
    <Resizable orientation="vertical">
      <ResizablePanel :default-size="60" :min-size="25">
        <Scheduler :store="store" :fields="FIELDS" :writer="WRITER" :title="title" :resources="ROWS" :groups="GROUPS" :views="VIEWS" view="resource-week" :date="MONDAY" :now="now" :week-start="1" zone="UTC" locale="en-US" hour-cycle="h23" label="Shifts by person" :messages="TEXT" />
      </ResizablePanel>
      <ResizableHandle label="Height of the hours" grip />
      <ResizablePanel :default-size="40" :min-size="15">
        <div class="roster-under">
          <Grid :source="store" :columns="COLUMNS" :query="WORKED" :pivot="PIVOT" :pivot-engine="gridPivot" :row-height="30" :messages="HOURS_TEXT" zone="UTC" locale="en-US" label="Hours by role and person" />
          <div class="roster-chart">
            <Stack direction="row" :gap="2" align="center" justify="between" wrap>
              <ToggleGroup v-model="picked" label="Role" :items="PICK" variant="segmented" size="sm" :emptiable="false" />
              <Popover v-if="role" :title="`${roleName(role)}, people needed`" close-button>
                <template #trigger="props"><Button v-bind="props" size="sm">People needed</Button></template>
                <FieldGroup>
                  <Field v-for="(d, day) in DAYS" :key="d" :label="dayName(d)">
                    <NumberInput :min="0" :max="20" :model-value="needed[role]![day]!" @update:model-value="(n) => n !== null && (needed = withNeeded(needed, role, day, n))" />
                  </Field>
                </FieldGroup>
              </Popover>
            </Stack>
            <Plot :dataset="days" :series="SERIES" v-bind="AXES" label="People planned and needed by day" locale="en-US" />
          </div>
        </div>
      </ResizablePanel>
    </Resizable>
  </div>
</template>
